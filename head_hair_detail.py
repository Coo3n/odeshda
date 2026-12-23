"""Use local FLUX profile and back views to improve a front-approved 3D head."""

import argparse
import io
import json
from pathlib import Path
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial.transform import Rotation
import trimesh

from head_front_match import LANDMARKS, as_photo_input, export, reference_matte, segmentation
from head_render import BACKGROUND, SIZE, Camera, sample
from head_side_refine import (
    Turn, align_hair_width, depth_grid, load_approved, masked_blur, rear_surface, rendered, side_limits,
)
from normalization import edit_views
from reconstruction import PreviewError, detect_photos


VIEWS = (('left', -60), ('right', 60), ('back', 180))
REAR_DETAIL = 3
PROMPT = (
    'Retouch image 1, the 3D head render, in precisely the same camera angle, crop and location. '
    'Use image 2 as the reference for this person’s hair colour, texture, length, part, hairline and density. '
    'Sharpen existing strands within the original hair silhouette. Preserve the cut, volume and exposed scalp. '
    'Keep the natural shading and lighting. No new hair or horizontal bands. '
    'Keep the charcoal background uniform, smooth, and in the same position. '
)
PROFILE_PROMPT = 'Leave the face and neck exactly as in image 1. Keep the same turned pose and gaze.'
BACK_PROMPT = (
    'This is the back of the same head, facing directly away. Follow the existing neckline and hair length. '
    'Show only the rear view without facial features.'
)


def camera_for(scale, angle):
    return Camera(np.zeros(3), Rotation.from_euler('y', angle, degrees=True).as_matrix(), scale, (256, 256))


def prepare_guides(folder, mesh, scale, styles):
    paths = [folder/f'{name}-flux.png' for name, _ in VIEWS]
    if all(path.is_file() for path in paths):
        return paths
    if styles is None:
        raise PreviewError('Provide --style-views LEFT RIGHT FRONT to generate the missing FLUX guides.')
    folder.mkdir(parents=True, exist_ok=True)
    edits = []
    for i, ((name, angle), path, style) in enumerate(zip(VIEWS, paths, styles)):
        if path.is_file():
            continue
        reference = folder/f'{name}-render.png'
        if not reference.is_file():
            _, _, image = rendered(mesh, camera_for(scale, angle))
            Image.fromarray(image).save(reference)
        edits.append(([reference, style], path, PROMPT + (BACK_PROMPT if name == 'back' else PROFILE_PROMPT), 64+i))
    edit_views(edits)
    return paths


def fit_outline(source_mask, target_mask):
    """Align the silhouette's robust bounds for a view with no facial landmarks."""
    bounds = []
    for mask in (source_mask, target_mask):
        y, x = np.nonzero(mask)
        if len(y) < 100:
            raise PreviewError('A guide did not contain a visible head.')
        bounds.append(np.quantile(np.column_stack((x, y)), [.01, .99], axis=0))
    source, target = bounds
    scale = np.clip(np.diff(target, axis=0)[0] / np.maximum(np.diff(source, axis=0)[0], 1), .75, 1.25)
    offset = target.mean(axis=0) - source.mean(axis=0)*scale
    return np.column_stack((np.diag(scale), offset))


def fit_guide(path, name, camera, before, covered, target, classes):
    matte = reference_matte(target, classes) >= .5
    if name != 'back':
        try:
            source, edited = detect_photos([as_photo_input(before), path])
            src, dst = source.points[LANDMARKS, :2], edited.points[LANDMARKS, :2]
            transform, inliers = cv2.estimateAffinePartial2D(src, dst, ransacReprojThreshold=6)
            if transform is not None and np.sum(inliers) >= 12:
                error = np.median(np.linalg.norm(src @ transform[:, :2].T + transform[:, 2]-dst, axis=1))
                if error <= 7:
                    return Turn(camera, target, classes[1], matte, transform)
        except PreviewError:
            pass
    return Turn(camera, target, classes[1], matte, fit_outline(covered, matte))


def sample_guide(points, normals, mesh_depth, covered, guide, eligible, guide_skin, model_skin):
    screen, depth = guide.camera.project(points)
    coords = align_hair_width(screen-.5, covered, guide)
    observed = sample(mesh_depth, screen-.5, cv2.INTER_NEAREST)
    gap = np.where(np.isfinite(observed), np.maximum(0, observed-depth), 1)
    distance, nearest = distance_transform_edt(guide.hair < .60, return_indices=True)
    # Sample actual curls near the guide boundary, where the generated hair
    # silhouette can differ slightly from the exported mesh.
    rgb = sample(guide.image[tuple(nearest)], coords)
    hair_weight = eligible*np.clip(1-sample(distance, coords)/12, 0, 1)
    if guide_skin is not None:
        # Skin uses the landmark alignment, independently of the curl-width warp.
        skin_pixels = (screen-.5) @ guide.transform[:, :2].T + guide.transform[:, 2]
        skin_weight = model_skin*np.clip((sample(guide_skin, skin_pixels)-.48)/.38, 0, 1)
        amount = skin_weight/np.maximum(hair_weight + skin_weight, 1e-8)
        rgb = rgb + amount[:, None]*(sample(guide.image, skin_pixels).astype(float)-rgb)
        hair_weight = np.maximum(hair_weight, skin_weight)
    facing = np.clip(normals @ guide.camera.rotation[2], 0, 1)
    weight = hair_weight*np.exp(-.5*(gap/.010)**2)*(.45+.55*facing**2)
    return rgb, weight


def load_guides(mesh, scale, paths):
    views = []
    for (name, angle), path in zip(VIEWS, paths):
        camera = camera_for(scale, angle)
        _, covered, before = rendered(mesh, camera)
        with Image.open(path) as image:
            if image.size != (SIZE, SIZE):
                raise PreviewError(f'{path.name} must be a native 512×512 FLUX guide.')
            target = np.asarray(image.convert('RGB'))
        classes = segmentation(target)
        if np.count_nonzero(classes[1] > .60) < 100:
            raise PreviewError(f'{path.name} did not contain a visible hairstyle.')
        guide = fit_guide(path, name, camera, before, covered, target, classes)
        guide_skin = None if name == 'back' else np.clip(classes[2]+classes[3]+classes[5], 0, 1)
        views.append((name, guide, guide_skin, before))
    return views


def refine_depth(mesh, grid, skin, chin, guide_views):
    """Reduce neck stretching and shape the rear curl silhouette from the profiles."""
    x, y = grid.T
    z = mesh.vertices[:, 2].copy()
    front = depth_grid(x, y, z, closest=True)
    rear = depth_grid(x, y, z, closest=False)
    valid = np.isfinite(front)
    thickness = front[y, x]-rear[y, x]
    fraction = (z-rear[y, x])/np.maximum(thickness, 1e-8)

    skin_grid = np.pad(skin, ((0, 1), (0, 1)), mode='edge')
    neckline = np.clip((np.arange(SIZE+1)-chin+5)/23, 0, 1)[:, None]
    neck = np.clip((skin_grid-.27)/.57, 0, 1)*neckline
    level = masked_blur(np.where(valid, front, 0), neck*valid, (6, 24))
    change = np.clip(level[y, x]-front[y, x], -.036, .036)
    move_front = gaussian_filter(neck, 3)[y, x]*change
    # Spread the depth transition into the curls beside the neck. A sharp step
    # at this junction stretches both the skin and the nearest lock on a turn.
    distance, nearest = distance_transform_edt(neck < .82, return_indices=True)
    if np.any(neck >= .82):
        rounded = np.clip(1-distance/44, 0, 1)**1.4 * (1-neck)*neckline
        edge_level = level[tuple(nearest)][y, x]
        move_front += rounded[y, x]*np.clip(edge_level-front[y, x]-move_front, -.048, .024)
    front_z = front[y, x]+move_front

    points = mesh.vertices.copy()
    points[:, 2] = rear[y, x]
    low, high = side_limits(points, guide_views)
    correction = np.where(high > low+.004, np.clip(points[:, 2], low, high)-points[:, 2], 0)
    correction = np.clip(correction, -.033, .033)
    delta = depth_grid(x, y, correction, closest=True)
    delta = np.clip(masked_blur(np.where(valid, delta, 0), valid, 2.2)[y, x], -.033, .033)
    reach = np.clip(thickness/.028, 0, 1)
    rear_z = rear[y, x] + (1-reach)*move_front + reach*delta
    rear_z = np.minimum(rear_z, front_z - .0003)
    refined = rear_z + fraction*(front_z-rear_z)
    if not np.all(np.isfinite(refined)) or np.max(np.abs(refined-z)) > .071:
        raise PreviewError('The depth adjustment exceeded the range for a local hair and skin refinement.')
    mesh.vertices[:, 2] = refined


def finish_texture(mesh, atlas, grid, scale, paths):
    front_bitmap = atlas[2:2+SIZE, 2:2+SIZE, :3]
    front_photo, = detect_photos([as_photo_input(front_bitmap)])
    classes = segmentation(front_bitmap)
    skin = np.clip(classes[2]+classes[3]+classes[5], 0, 1)
    hair = classes[1]
    fringe = np.clip(1-distance_transform_edt(hair < .60)/20, 0, 1)*np.clip(1-skin/.32, 0, 1)
    views = load_guides(mesh, scale, paths)
    refine_depth(mesh, grid, skin, front_photo.points[152, 1], [view[1] for view in views[:2]])

    shape = SIZE, SIZE*REAR_DETAIL
    points = rear_surface(mesh, grid, scale, REAR_DETAIL)
    dz_dy, dz_dx = np.gradient(points[..., 2])
    normals = np.stack((scale*REAR_DETAIL*dz_dx, -scale*dz_dy, -np.ones(shape)), axis=-1).reshape(-1, 3)
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    points = points.reshape(-1, 3)
    eligible = cv2.resize(np.maximum(hair, fringe), (shape[1], SIZE), interpolation=cv2.INTER_LINEAR).ravel()
    model_skin = cv2.resize(skin, (shape[1], SIZE), interpolation=cv2.INTER_LINEAR).ravel()
    colors = np.zeros_like(points)
    weights = np.zeros(len(points))
    comparisons = []
    for name, guide, guide_skin, before in views:
        depth, covered, _ = rendered(mesh, guide.camera)
        # A back view can cover the back of the skull even where the same ray
        # passed through face skin in the approved front view.
        use = 1 if name == 'back' else .35+.65*np.clip((eligible-.16)/.59, 0, 1)
        rgb, weight = sample_guide(points, normals, depth, covered, guide, use, guide_skin, model_skin)
        if name == 'back':
            weight *= 1-.86*np.clip(weights/.70, 0, 1)
        colors += rgb*weight[:, None]
        weights += weight
        comparisons.append((name, guide.camera, guide.image, before))
        print(f'{name.capitalize()} guide projected.', flush=True)

    # Keep portrait details within each guide and soften the blend at seams.
    support = gaussian_filter(weights.reshape(shape), (.50, .80))
    color = gaussian_filter(colors.reshape((*shape, 3)), (.50, .80, 0))
    color /= np.maximum(support[..., None], 1e-6)
    tile = SIZE+4
    left = 2*REAR_DETAIL
    rear = atlas[2:2+SIZE, tile+left:tile+left+shape[1]]
    blend = np.clip((support-.03)/.50, 0, 1)
    rear[..., :3] = np.rint(rear[..., :3] + blend[..., None]*(color-rear[..., :3])).clip(0, 255).astype(np.uint8)
    atlas[:, tile:] = np.pad(rear, ((2, 2), (left, left), (0, 0)), mode='edge')
    mesh.visual.material.baseColorTexture = Image.fromarray(atlas)
    repainted = int(np.count_nonzero((blend > .5) & (rear[..., 3] >= 128)))
    return comparisons, repainted


def comparison_image(path, comparisons, refined):
    height = SIZE+32
    sheet = Image.new('RGB', (SIZE*3, height*len(VIEWS)), BACKGROUND)
    label = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=16)
    for row, (name, camera, reference, before) in enumerate(comparisons):
        _, _, after = rendered(refined, camera)
        panels = ((f'FLUX {name} guide', reference), ('Previous GLB', before), ('Refined GLB', after))
        for column, (title, panel) in enumerate(panels):
            x, y = column*SIZE, row*height
            sheet.paste(Image.fromarray(panel), (x, y))
            label.text((x+SIZE/2, y+SIZE+16), title, anchor='mm', font=font, fill='white')
    sheet.save(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('head', type=Path, help='Approved GLB from head_side_refine.py.')
    parser.add_argument('--guides', type=Path, required=True, help='Directory for local FLUX guides.')
    parser.add_argument('--style-views', type=Path, nargs=3, metavar=('LEFT', 'RIGHT', 'FRONT'))
    parser.add_argument('-o', '--output', type=Path, required=True)
    args = parser.parse_args()
    sheet = args.output.with_name(args.output.stem+'-comparison.png')
    metrics = args.output.with_name(args.output.stem+'-metrics.json')
    try:
        if args.output.suffix.lower() != '.glb' or any(path.exists() for path in (args.output, sheet, metrics)):
            raise PreviewError('Choose a new .glb output path. Existing results are kept.')
        scene, mesh, atlas, grid, scale = load_approved(args.head, rear_detail=REAR_DETAIL)
        paths = prepare_guides(args.guides, mesh, scale, args.style_views)
        front_camera = camera_for(scale, 0)
        _, original_mask, original_front = rendered(mesh, front_camera)
        comparisons, repainted = finish_texture(mesh, atlas, grid, scale, paths)
        glb = export(scene, scale)
        result, = trimesh.load_scene(io.BytesIO(glb), file_type='glb').geometry.values()
        _, result_mask, result_front = rendered(result, front_camera)
        changed = np.count_nonzero(np.any(result_front != original_front, axis=2) | (result_mask != original_mask))
        if changed:
            raise PreviewError(f'The approved front changed at {changed} pixels. Result was not written.')
        args.output.parent.mkdir(exist_ok=True, parents=True)
        comparison_image(sheet, comparisons, result)
        args.output.write_bytes(glb)
        report = {'front_pixels_changed': int(changed), 'front_foreground_pixels': int(original_mask.sum()),
                  'profile_and_back_reference_texels': repainted}
        metrics.write_text(json.dumps(report, indent=2)+'\n')
        print(json.dumps(report), flush=True)
        print(f'Wrote {args.output}', flush=True)
    except (OSError, KeyError, PreviewError) as error:
        print(f'Error: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
