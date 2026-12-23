"""Use local FLUX view edits to build and texture a separate 3D hairstyle."""

import argparse
from dataclasses import dataclass
import os
from pathlib import Path
import sys

os.environ.setdefault('MPLCONFIGDIR', str(Path(__file__).resolve().parent / 'models' / 'matplotlib'))

import cv2
import mediapipe as mp
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter, label
from scipy.spatial import cKDTree

from head_render import BACKGROUND, SIZE, VIEWS, Camera, cameras, render, sample, srgb_to_linear
from normalization import ANCHORS, edit_views
from reconstruction import MODELS, PreviewError, detect_photos, photo_mask, read_photo

SEGMENTER = MODELS / 'selfie_multiclass_256x256.tflite'
PROMPT = (
    'Edit image 1, the 3D bust render, in the same camera view and exact framing. '
    'Match the person in photo 2. Preserve their exact hairline, length, part, colour, density, '
    'texture and silhouette, including any visible scalp. Keep naturally fine strands. '
    'Only show hair where this person has hair. '
    'Gently blend the skin tone at the face edges into the neck and temples. Preserve the exact facial features, '
    'expression, gaze, proportions and head angle of image 1. One centered 3D bust on the same plain charcoal background. '
    'Return the edited 3D bust from image 1.'
)


@dataclass
class Guide:
    camera: Camera
    image: np.ndarray
    hair: np.ndarray
    skin: np.ndarray
    head_depth: np.ndarray
    rim: np.ndarray
    skin_delta: np.ndarray


def align_guide(reference_path, edited_path, camera, head, segmenter):
    reference, edited = detect_photos([reference_path, edited_path])
    source = edited.points[ANCHORS, :2]
    target = reference.points[ANCHORS, :2]
    transform, inliers = cv2.estimateAffinePartial2D(source, target, ransacReprojThreshold=8)
    if transform is None or np.sum(inliers) < 7:
        raise PreviewError(f'{edited_path.name} shifted the pose too far to bake safely.')
    errors = np.linalg.norm(source @ transform[:, :2].T + transform[:, 2] - target, axis=1)
    if np.median(errors) > 10:
        raise PreviewError(f'{edited_path.name} does not align with the fitted face.')
    bitmap = np.asarray(edited.image)
    masks = segmenter.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=bitmap)).confidence_masks
    hair = masks[1].numpy_view()
    skin = np.clip(masks[2].numpy_view()+masks[3].numpy_view(), 0, 1)
    aligned_image = cv2.warpAffine(bitmap, transform, (SIZE, SIZE), borderMode=cv2.BORDER_REPLICATE)
    hair = cv2.warpAffine(hair, transform, (SIZE, SIZE))
    skin = cv2.warpAffine(skin, transform, (SIZE, SIZE))
    head_depth, _, _ = render(head, None, camera)

    outline = (photo_mask(reference) > 0).astype(np.uint8)
    signed = cv2.distanceTransform(outline, cv2.DIST_L2, 3) - cv2.distanceTransform(1-outline, cv2.DIST_L2, 3)
    rim = np.exp(-.5*((signed-1)/17)**2).astype(np.float32)
    brow = reference.points[[105, 334], 1].mean()
    forehead = np.clip((brow-7-np.arange(SIZE)[:, None])/16, 0, 1)
    rim = np.maximum(rim, forehead).astype(np.float32)
    source_skin = np.isfinite(head_depth) & (np.asarray(reference.image).max(axis=-1) > 96)
    valid = (skin * source_skin * (1-hair)).astype(np.float32)
    difference = aligned_image.astype(np.float32) - np.asarray(reference.image, dtype=np.float32)
    filtered = cv2.GaussianBlur(difference*valid[..., None], (0, 0), 3.2)
    normalization = cv2.GaussianBlur(valid, (0, 0), 3.2)
    delta = (filtered / np.maximum(normalization[..., None], .15)).clip(-48, 48)
    print(f'{edited_path.name}: median alignment {np.median(errors):.1f} px', flush=True)
    return Guide(camera, aligned_image, hair, skin, head_depth, rim*valid, delta)


def scalp_coverage(head, guides):
    """Keep close-cropped or tied hair on the skull when the fitted crown
    sits just outside the intersection of the three photographs."""
    vertices = head.vertices
    y = vertices[:, 1]
    crown = y.max()
    above_ears = y > crown - .115
    support = np.zeros(len(y))
    exposed = np.zeros(len(y))
    for guide in guides:
        xy, z = guide.camera.project(vertices)
        depth = sample(guide.head_depth, xy-.5, cv2.INTER_NEAREST)
        visible = (z >= depth-.005) & (head.vertex_normals @ guide.camera.rotation[2] > 0)
        distance = distance_transform_edt(guide.hair < .50).astype(np.float32)
        close = sample(distance, xy-.5) < .023*guide.camera.scale
        support += visible & close
        exposed += visible & (sample(guide.skin, xy-.5) > .55)
    covered = (support > 0) & (exposed == 0) & above_ears
    if covered.sum() < 12:
        return None
    # Continue a photographed crown only onto the unobserved rear scalp.
    rear = vertices[:, 2] < head.bounds.mean(axis=0)[2] - .015
    if np.any(covered & (y > crown-.025)):
        covered |= rear & (y > crown-.142) & (exposed == 0)
    cap = head.submesh([np.flatnonzero(covered[head.faces].sum(axis=1) >= 2)], append=True, repair=False)
    if cap.is_empty:
        return None
    cap.vertices += cap.vertex_normals * .0035
    return cap


def photo_hair(vertices, faces, photos, views):
    """Project this fit's three hair masks into FLAME coordinates before FLUX sees the head."""
    if not SEGMENTER.is_file():
        raise PreviewError('Install the local selfie segmenter as described in docs/head-scripts.md.')
    head = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    options = mp.tasks.vision.ImageSegmenterOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(SEGMENTER)),
        output_confidence_masks=True,
    )
    guides = []
    with mp.tasks.vision.ImageSegmenter.create_from_options(options) as segmenter:
        for photo, (rotation, scale, offset) in zip(photos, views, strict=True):
            rgb = np.asarray(photo.image)
            masks = segmenter.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)).confidence_masks
            # Keep each fitted camera's actual turn, roll and pitch. A common
            # scale lets depth tests and texture sampling use the same grid.
            camera = Camera(np.array([0, -.02, -.035]), rotation, 1040)
            origin, _ = camera.project(np.zeros((1, 3)))
            factor = camera.scale / scale
            transform = np.column_stack((np.eye(2)*factor, origin[0] - offset*factor))
            image = cv2.warpAffine(rgb, transform, (SIZE, SIZE), borderValue=BACKGROUND)
            hair = cv2.warpAffine(masks[1].numpy_view(), transform, (SIZE, SIZE))
            skin = cv2.warpAffine(masks[2].numpy_view()+masks[3].numpy_view(), transform, (SIZE, SIZE))
            depth, _, _ = render(head, None, camera)
            guides.append(Guide(camera, image, hair, skin, depth, None, None))
    if sum(np.count_nonzero(g.hair > .60) >= 150 for g in guides) < 2:
        return None
    parts = [piece for piece in (visible_hair_hull(guides), scalp_coverage(head, guides)) if piece is not None]
    if not parts:
        return None
    hair = trimesh.util.concatenate(parts)
    if not bake_hair(head, hair, guides):
        return None
    hair.metadata['source'] = 'photos'
    return hair


def visible_hair_hull(guides):
    """Intersect hair silhouettes while allowing hair behind skin occlusions."""
    try:
        from skimage.measure import marching_cubes
    except ImportError as error:
        raise PreviewError('Install scikit-image as described in docs/head-scripts.md.') from error

    pitch = .0032
    # Bound the search to the head and upper neck.
    lower, upper = [-.175, -.235, -.207], [.175, .21, .115]
    axes = [np.arange(low, high+pitch, pitch) for low, high in zip(lower, upper)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    support = np.ones(len(grid), dtype=np.float32)
    front_votes = np.zeros(len(grid), dtype=np.float32)
    for guide in guides:
        xy, z = guide.camera.project(grid)
        hair = sample(guide.hair, xy-.5)
        skin = sample(guide.skin, xy-.5)
        depth = sample(guide.head_depth, xy-.5, cv2.INTER_NEAREST)
        occluded = np.isfinite(depth) & (z < depth-.004)
        support = np.minimum(support, np.maximum(hair, occluded*skin*.8))
        front_votes = np.maximum(front_votes, hair)
    eligible = (support > .26) & (front_votes > .48)
    occupancy = np.pad(eligible.reshape([len(axis) for axis in axes]), 1)
    labels, count = label(occupancy)
    if not count:
        return None
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    minimum = max(45, sizes.max() * .025)
    occupancy = sizes[labels] > minimum
    field = gaussian_filter(occupancy.astype(np.float32), sigma=.85)
    if field.max() <= .37:
        return None
    vertices, faces, _, _ = marching_cubes(field, level=.37, spacing=(pitch,)*3, allow_degenerate=False)
    mesh = trimesh.Trimesh(vertices=vertices+lower-pitch, faces=faces, process=False)
    trimesh.repair.fix_normals(mesh, multibody=True)
    trimesh.smoothing.filter_taubin(mesh, iterations=4)
    return mesh


def bake_hair(head, hair, guides):
    rgb = np.zeros((len(hair.vertices), 3))
    weight = np.zeros(len(hair.vertices))
    palette = []
    for guide in guides:
        depth, owners, _ = render(head, hair, guide.camera)
        xy, z = guide.camera.project(hair.vertices)
        camera_depth = sample(depth, xy-.5, cv2.INTER_NEAREST)
        part = sample(owners, xy-.5, cv2.INTER_NEAREST)
        visible = (part == 2) & (z >= camera_depth - .006)
        normal = hair.vertex_normals @ guide.camera.rotation.T
        facing = np.clip((normal[:, 2]-.06)/.94, 0, 1)
        confidence = sample(guide.hair, xy-.5)
        strength = visible*facing**1.25*np.clip((confidence-.26)/.65, 0, 1)
        colors = sample(guide.image, xy-.5).astype(np.float32)
        # Lift the projected shadows slightly because the GLB will be lit again at render time.
        colors = np.clip(colors / np.maximum(.78, .68+.32*np.maximum(0, normal @ np.array([-.27, .33, .90])))[:, None], 0, 255)
        rgb += colors*strength[:, None]
        weight += strength
        if np.any(guide.hair > .70):
            palette.append(np.median(guide.image[guide.hair > .70], axis=0))
    observed = weight > .07
    if observed.sum() == 0:
        return False
    fitted = rgb[observed] / weight[observed, None]
    _, neighbors = cKDTree(hair.vertices[observed]).query(hair.vertices, k=min(6, len(fitted)))
    median = np.median(palette if palette else fitted, axis=0)
    nearest = fitted[neighbors].reshape(len(hair.vertices), -1, 3).mean(axis=1)
    base = .63*nearest + .37*median
    mix = np.clip(weight/.38, 0, 1)[:, None]
    final = base + (rgb / np.maximum(weight[:, None], 1e-8) - base)*mix
    start, end = hair.edges_unique.T
    rows = np.concatenate((start, end))
    columns = np.concatenate((end, start))
    surrounding = np.zeros_like(final)
    np.add.at(surrounding, rows, final[columns])
    average = surrounding / np.maximum(np.bincount(rows, minlength=len(final))[:, None], 1)
    linear = srgb_to_linear((.84*final+.16*average).clip(0, 255)/255)
    hair.visual.vertex_colors = np.column_stack((np.rint(255*linear).astype(np.uint8), np.full(len(hair.vertices), 255, np.uint8)))
    print(f'Generated hair colors applied to {observed.sum():,} visible vertices.', flush=True)
    return True


def bake_skin(head, guides):
    adjustments = np.zeros_like(head.vertices)
    weights = np.zeros(len(head.vertices))
    for guide in guides:
        xy, z = guide.camera.project(head.vertices)
        visible = z > sample(guide.head_depth, xy-.5, cv2.INTER_NEAREST) - .005
        facing = np.maximum(0, head.vertex_normals @ guide.camera.rotation[2])
        strength = visible*facing*sample(guide.rim, xy-.5)
        adjustments += strength[:, None]*sample(guide.skin_delta, xy-.5)
        weights += strength
    adjustments /= np.maximum(weights[:, None], .42)
    atlas = np.array(head.visual.material.baseColorTexture.convert('RGB'))
    if not np.array_equal(head.faces.ravel(), np.arange(len(head.vertices))):
        raise PreviewError('The skin bake expects the padded atlas produced by head_pipeline.py.')
    tile = 16
    height, width = atlas.shape[:2]
    uv = head.visual.uv[head.faces[:, 0]]
    origins = np.rint(uv*[width, -height]+[-2.5, height-2.5]).astype(int)
    if np.any(origins < 0) or np.any(origins + tile > [width, height]):
        raise PreviewError('The skin texture does not match the FLAME atlas layout.')
    yy, xx = np.mgrid[:tile, :tile]
    u, v = np.clip((xx.ravel()-2)/11, 0, 1), np.clip((yy.ravel()-2)/11, 0, 1)
    extent = np.maximum(1, u+v)
    bary = np.column_stack((1-(u+v)/extent, u/extent, v/extent))
    for start in range(0, len(origins), 384):
        batch = slice(start, start+384)
        bx = origins[batch, 0, None]+xx.ravel()
        by = origins[batch, 1, None]+yy.ravel()
        delta = np.einsum('ij,fjk->fik', bary, adjustments[head.faces[batch]])
        atlas[by, bx] = np.rint(atlas[by, bx] + .94*delta).clip(0, 255).astype(np.uint8)
    head.visual.material.baseColorTexture = Image.fromarray(atlas)


def prepare_guides(folder, photos, head, scaffold, views):
    edits = []
    for index, ((name, _), camera) in enumerate(zip(VIEWS, views)):
        reference = folder/f'{name}-render.png'
        edited = folder/f'{name}-generated.png'
        if reference.is_file() and edited.is_file():
            continue
        if not photos:
            raise PreviewError('Provide --photos FRONT LEFT RIGHT to generate missing FLUX views.')
        photo = read_photo(photos[index], index+1)
        photo.thumbnail((SIZE, SIZE))
        photo_path = folder/f'{name}-photo.jpg'
        photo.save(photo_path, quality=94)
        _, _, pixels = render(head, scaffold, camera, color=True)
        Image.fromarray(pixels).save(reference)
        edits.append(([reference, photo_path], edited, PROMPT, 42))
    edit_views(edits)


def preview_sheet(output, head, hair, views):
    sheet = Image.new('RGB', (SIZE*3, SIZE+32), '#17191d')
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=14)
    for index, ((name, _), camera) in enumerate(zip(VIEWS, views)):
        _, _, pixels = render(head, hair, camera, color=True)
        sheet.paste(Image.fromarray(pixels), (index*SIZE, 0))
        draw.text((index*SIZE+SIZE/2, SIZE+13), name.capitalize(), anchor='mm', fill='white', font=font)
    sheet.save(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scaffold', type=Path, help='GLB produced by head_pipeline.py with --hair photo.')
    parser.add_argument('--guides', type=Path, required=True, help='Directory for matching rendered and FLUX-edited views.')
    parser.add_argument('--photos', type=Path, nargs=3, metavar=('FRONT', 'LEFT', 'RIGHT'))
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--preview', type=Path, help='Optional rendered three-angle PNG.')
    args = parser.parse_args()
    try:
        if args.output.exists() or (args.preview and args.preview.exists()):
            raise PreviewError('Choose new output filenames. Existing results are kept.')
        scene = trimesh.load(args.scaffold, force='scene')
        head = scene.geometry['FLAME 2023 Open head']
        hair = scene.geometry.get('Hair from photos')
        views = cameras(scene)
        args.guides.mkdir(parents=True, exist_ok=True)
        prepare_guides(args.guides, args.photos, head, hair, views)
        options = mp.tasks.vision.ImageSegmenterOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(SEGMENTER)),
            output_confidence_masks=True,
        )
        with mp.tasks.vision.ImageSegmenter.create_from_options(options) as segmenter:
            guides = [align_guide(args.guides/f'{name}-render.png', args.guides/f'{name}-generated.png', camera, head, segmenter)
                      for (name, _), camera in zip(VIEWS, views)]
        # Keep the photo-derived shape and colour as the depth reference.
        if hair is not None:
            scene.delete_geometry('Hair from photos')
        bake_skin(head, guides)
        if hair is not None:
            scene.add_geometry(hair, geom_name='Hair from FLUX view edits')
        scene.metadata['imageEdits'] = 'FLUX.2 Klein 4B uses the three portrait views to refine the head.'
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open('xb') as file:
            file.write(trimesh.exchange.gltf.export_glb(scene))
        print(f'Wrote {args.output}', flush=True)
        if args.preview:
            preview_sheet(args.preview, head, hair, views)
            print(f'Wrote {args.preview}', flush=True)
    except (OSError, KeyError, PreviewError) as error:
        print(f'Error: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
