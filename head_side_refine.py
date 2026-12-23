"""Use two FLUX turn references to refine curls without changing the saved front."""

import argparse
from dataclasses import dataclass
import io
import json
from pathlib import Path
import struct
import sys

import cv2
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d
from scipy.spatial.transform import Rotation

from head_front_match import LANDMARKS, as_photo_input, export, reference_matte, segmentation
from head_render import BACKGROUND, SIZE, Camera, rasterize, sample
from reconstruction import PreviewError, detect_photos


@dataclass(frozen=True)
class Turn:
    camera: Camera
    image: np.ndarray
    hair: np.ndarray
    matte: np.ndarray
    transform: np.ndarray

    def reference_pixels(self, points):
        screen, _ = self.camera.project(points)
        return (screen - .5) @ self.transform[:, :2].T + self.transform[:, 2]


def rendered(mesh, camera):
    depth = np.full((SIZE, SIZE), -np.inf)
    occupied = np.zeros((SIZE, SIZE), dtype=np.uint8)
    image = np.full((SIZE, SIZE, 3), BACKGROUND, dtype=np.uint8)
    rasterize(mesh, camera, depth, occupied, 1, image, unlit=True)
    return depth, occupied.astype(bool), image


def align_turn(path, camera, baseline):
    with Image.open(path) as image:
        if image.size != (SIZE, SIZE):
            raise PreviewError('Use the native 512×512 FLUX turn images.')
    source, target = detect_photos([as_photo_input(baseline), path])
    src, dst = source.points[LANDMARKS, :2], target.points[LANDMARKS, :2]
    transform, inliers = cv2.estimateAffinePartial2D(src, dst, ransacReprojThreshold=6)
    if transform is None or np.sum(inliers) < 14:
        raise PreviewError(f'{path.name} did not align to its turn. Check the left and right input order.')
    error = np.linalg.norm(src @ transform[:, :2].T + transform[:, 2] - dst, axis=1)
    if np.median(error) > 5:
        raise PreviewError(f'{path.name} did not align closely enough to its turn.')
    image = np.asarray(target.image)
    classes = segmentation(image)
    print(f'{path.name}: {np.median(error):.2f} px median landmark alignment.', flush=True)
    return Turn(camera, image, classes[1], reference_matte(image, classes) >= .5, transform)


def load_approved(path, *, rear_detail=1):
    with path.open('rb') as file:
        header = file.read(20)
        if len(header) != 20:
            raise PreviewError('The approved head must be a GLB file.')
        magic, version, _, size, kind = struct.unpack('<4sIII4s', header)
        if (magic, version, kind) != (b'glTF', 2, b'JSON'):
            raise PreviewError('The approved head must be a GLB file.')
        gltf = json.loads(file.read(size))
    cameras = [camera for camera in gltf.get('cameras', [])
               if camera.get('name') == 'FLUX front' and camera.get('type') == 'orthographic']
    if len(cameras) != 1:
        raise PreviewError('Use a GLB with the saved FLUX front camera.')
    scale = SIZE / (2*cameras[0]['orthographic']['xmag'])
    scene = trimesh.load_scene(path)
    if len(scene.geometry) != 1:
        raise PreviewError('Use an approved GLB from head_front_match.py.')
    mesh, = scene.geometry.values()
    material = getattr(mesh.visual, 'material', None)
    texture = getattr(material, 'baseColorTexture', None)
    tile = SIZE + 4
    if texture is None or texture.size != ((1+rear_detail)*tile, tile):
        raise PreviewError('The approved GLB must contain the front and rear texture charts.')
    atlas = np.asarray(texture.convert('RGBA')).copy()
    chart = mesh.visual.uv * [texture.width, -tile] + [0, tile]
    rear = chart[:, 0] > tile
    chart[rear, 0] = (chart[rear, 0]-tile)/rear_detail
    chart -= 2
    expected = mesh.vertices[:, :2] * [scale, -scale] + SIZE/2
    if np.max(np.abs(chart - expected)) > .01:
        raise PreviewError('The GLB no longer has the original front texture layout.')
    return scene, mesh, atlas, np.rint(chart).astype(int), scale


def masked_blur(values, weight, sigma):
    weight = np.asarray(weight, dtype=float)
    support = gaussian_filter(weight, sigma)
    return gaussian_filter(values * weight, sigma) / np.maximum(support, 1e-6)


def depth_grid(x, y, z, *, closest):
    size = SIZE + 1
    depth = np.full((size, size), -np.inf if closest else np.inf)
    reducer = np.maximum if closest else np.minimum
    reducer.at(depth, (y, x), z)
    return depth


def side_limits(points, guides):
    """Find depth ranges supported by both turned silhouettes at each height."""
    low = np.full(len(points), -.20)
    high = np.full(len(points), .20)
    for guide in guides:
        xy = guide.reference_pixels(points)
        visible_y, = np.nonzero(np.any(guide.matte, axis=1))
        bounds = np.array([np.quantile(np.flatnonzero(guide.matte[y]), [.015, .985]) for y in visible_y])
        first = np.interp(xy[:, 1], visible_y, bounds[:, 0]) - 8
        last = np.interp(xy[:, 1], visible_y, bounds[:, 1]) + 8
        depth_to_x = guide.transform[0, 0] * guide.camera.scale * guide.camera.rotation[0, 2]
        z0, z1 = (first-xy[:, 0])/depth_to_x, (last-xy[:, 0])/depth_to_x
        low = np.maximum(low, points[:, 2] + np.minimum(z0, z1))
        high = np.minimum(high, points[:, 2] + np.maximum(z0, z1))
    return low, high


def reshape_curls(mesh, xy, hair, skin, guides):
    """Keep the texture facing forward and round the depth behind the curls."""
    x, y = xy.T
    hair_grid = np.pad(hair, ((0, 1), (0, 1)), mode='edge')
    skin_grid = np.pad(skin, ((0, 1), (0, 1)), mode='edge')
    z = mesh.vertices[:, 2].copy()
    near = depth_grid(x, y, z, closest=True)
    far = depth_grid(x, y, z, closest=False)
    valid = np.isfinite(near)
    extent = distance_transform_edt(valid)
    cols = np.arange(SIZE+1)[None, :]
    # Estimate depths from the body of the curls. Including their thin edges
    # introduces a steep ramp whose front image stretches when turned.
    core = (hair_grid > .7) & (extent > 9)
    if not core.any():
        return  # Keep the measured depth for very thin patches of hair.
    core_weights = core * np.clip((extent-9)/12, 0, 1)
    levels = []
    for side in (cols < SIZE/2, cols >= SIZE/2):
        support = core_weights * side
        weight = support.sum(axis=1)
        fitted = (np.where(valid, near, 0)*support).sum(axis=1)/np.maximum(weight, 1e-6)
        good = np.flatnonzero(weight > 2)
        if not len(good):
            good = np.flatnonzero(core.any(axis=1))
            fitted[good] = np.median(near[core])
        levels.append(gaussian_filter1d(np.interp(np.arange(SIZE+1), good, fitted[good]), 12))
    right = np.clip((cols-SIZE/2+28)/56, 0, 1)
    front_level = levels[0][:, None]*(1-right) + levels[1][:, None]*right
    local_depth = masked_blur(np.where(valid, near, 0), core_weights, (7, 10))
    smoothed_near = front_level + .16*np.clip(local_depth-front_level, -.02, .02)

    near_hair = distance_transform_edt(hair_grid < .52)
    fringe = np.clip((36-near_hair)/10, 0, 1)*np.clip(1-skin_grid/.32, 0, 1)
    curl_weight = np.maximum(np.clip((hair_grid-.38)/.44, 0, 1), fringe)
    keep = gaussian_filter(curl_weight, 1.8)[y, x]
    front_z = near[y, x] + keep*(smoothed_near[y, x]-near[y, x])

    # The perimeter still closes on the original front outline. A broad curve
    # behind it gives the turn photos room on the side without dragging the
    # front curls along the depth of the hairstyle.
    reach = np.sin(np.pi/2*np.clip((extent[y, x]-1)/37, 0, 1))
    rear_z = front_z - .205*reach
    old_thickness = near[y, x] - far[y, x]
    rim = old_thickness < .00036
    points = mesh.vertices.copy()
    points[:, 2] = rear_z
    low, high = side_limits(points, guides)
    bounded = np.clip(rear_z, low, high)
    rear_z += (high > low + .012)*.75*(bounded-rear_z)
    rear_z = far[y, x] + keep*(rear_z-far[y, x])
    rear_z[rim] = front_z[rim] - old_thickness[rim]
    rear_z = np.minimum(rear_z, front_z - .0003)
    front_fraction = (z-far[y, x])/np.maximum(old_thickness, 1e-8)
    mesh.vertices[:, 2] = rear_z + front_fraction*(front_z-rear_z)
    return mesh


def rear_surface(mesh, xy, scale, detail):
    """Return world positions at rear texture pixel centers."""
    z = depth_grid(*xy.T, mesh.vertices[:, 2], closest=False)
    valid = np.isfinite(z)
    nearest = distance_transform_edt(~valid, return_distances=False, return_indices=True)
    z = z[tuple(nearest)]
    rows, cols = np.indices((SIZE, SIZE*detail))
    u = (cols+.5)/detail
    cell = np.floor(u).astype(int)
    span = u-cell
    # The mesh splits each pixel cell along its bottom-left to top-right diagonal.
    a, b = z[rows, cell], z[rows, cell+1]
    d, c = z[rows+1, cell], z[rows+1, cell+1]
    depth = np.where(span <= .5, (.5-span)*a + span*b + .5*d, .5*b + (1-span)*d + (span-.5)*c)
    return np.stack(((u-SIZE/2)/scale, (SIZE/2-rows-.5)/scale, depth), axis=-1)


def align_hair_width(screen, model_hair, guide):
    """Align the hair's outer edges without moving the middle of the fitted face."""
    guide_hair = cv2.warpAffine(guide.hair, guide.transform, (SIZE, SIZE),
                               flags=cv2.WARP_INVERSE_MAP | cv2.INTER_LINEAR)
    dx = np.zeros_like(screen)
    for sign in (-1, 1):
        x = sign*(np.arange(SIZE)-SIZE/2)
        edge = np.maximum(0, x)[None, :]
        source = np.max(edge*(model_hair > .4), axis=1)
        target = np.max(edge*(guide_hair > .4), axis=1)
        valid = np.flatnonzero((source > 32) & (target > 32))
        if not len(valid):
            continue
        ratio = np.clip(target[valid]/source[valid], .67, 1.4)
        fitted = gaussian_filter1d(np.interp(np.arange(SIZE), valid, ratio), 6)
        scale = np.interp(screen[:, 1], np.arange(SIZE), fitted)
        side = sign*(screen[:, 0]-SIZE/2)
        dx[:, 0] += sign*np.maximum(0, side)*np.clip((side-24)/40, 0, 1)*(scale-1)
    return (screen + dx) @ guide.transform[:, :2].T + guide.transform[:, 2]


def outer_span(hair, direction, center):
    """Track the two edges of the primary curl band down the side of the head."""
    xs = direction*(np.arange(SIZE)-center)
    span_by_row = [(y, np.quantile(xs[row], [.03, .97]))
                   for y, row in enumerate((hair > .40) & (xs > 0)) if np.count_nonzero(row) >= 12]
    if not span_by_row:
        return None
    rows = np.array([y for y, _ in span_by_row])
    spans = np.array([span for _, span in span_by_row])
    return np.column_stack([gaussian_filter1d(np.interp(np.arange(SIZE), rows, edge), 6) for edge in spans.T])


def profile_coordinates(screen, model_hair, guide, direction):
    source = outer_span(model_hair, direction, SIZE/2)
    center = (np.array([SIZE/2, SIZE/2]) @ guide.transform[:, :2].T + guide.transform[:, 2])[0]
    target = outer_span(guide.hair, direction, center)
    if source is None or target is None:
        # A cropped side or asymmetric cut may have no hair to project here.
        return screen, 0
    inner, outer = (np.interp(screen[:, 1], np.arange(SIZE), edge) for edge in source.T)
    position = (direction*(screen[:, 0]-SIZE/2)-inner) / np.maximum(outer-inner, 12)
    ref_y = screen @ guide.transform[1, :2] + guide.transform[1, 2]
    start, end = (np.interp(ref_y, np.arange(SIZE), edge) for edge in target.T)
    ref_x = center + direction*(start + (end-start)*np.clip(position, 0, 1))
    confidence = np.clip((position+.15)/.20, 0, 1) * np.clip((1.15-position)/.20, 0, 1)
    return np.column_stack((ref_x, ref_y)), confidence


def project_curl_colors(mesh, points, guide, *, profile=False):
    camera = guide.camera
    direction = np.sign(camera.rotation[2, 0])
    if profile:
        camera = Camera(camera.center, Rotation.from_euler('y', -direction*72, degrees=True).as_matrix(),
                        camera.scale, camera.principal)
    depth_map, covered, model = rendered(mesh, camera)
    screen, depth = camera.project(points)
    model_hair = model[..., 0]/255*covered
    if profile:
        coords, confidence = profile_coordinates(screen-.5, model_hair, guide, direction)
    else:
        coords, confidence = align_hair_width(screen-.5, model_hair, guide), 1
    visible_depth = sample(depth_map, screen-.5, cv2.INTER_NEAREST)
    gap = np.where(np.isfinite(visible_depth), np.maximum(0, visible_depth-depth), 1)
    distance, nearest = distance_transform_edt(guide.hair < .62, return_indices=True)
    photo_rgb = guide.image[tuple(nearest)]
    confidence = confidence * np.clip(1 - sample(distance, coords)/20, 0, 1)
    weight = confidence * np.exp(-.5*(gap/.010)**2)
    return sample(photo_rgb, coords), weight


def bake_rear(mesh, atlas, xy, scale, hair, skin, guides):
    """Project curls onto a wider rear chart while retaining the original front chart."""
    detail = 3
    shape = SIZE, SIZE*detail
    points = rear_surface(mesh, xy, scale, detail).reshape(-1, 3)
    colors = np.zeros((len(points), 3))
    weights = np.zeros(len(points))
    half = SIZE + 4
    material = mesh.visual.material
    labels = atlas.copy()
    # Extend the hair label to fringe texels that contain backdrop in the front
    # reference. It is safe to replace their color on the rear chart.
    distance = distance_transform_edt(hair < .60)
    fringe = np.clip(1-distance/15, 0, 1)*np.clip(1-skin/.25, 0, 1)
    hair = np.maximum(hair, fringe)
    label = np.rint(255*np.pad(hair, 2, mode='edge')).astype(np.uint8)
    labels[:, :half, :3] = label[..., None]
    labels[:, half:, :3] = label[..., None]
    material.baseColorTexture = Image.fromarray(labels)
    for guide in guides:
        rgb, weight = project_curl_colors(mesh, points, guide)
        colors += weight[:, None]*rgb
        weights += weight
    # Reuse the outer curl bands on surfaces only exposed by a wider turn.
    # Keep direct projections dominant wherever a reference camera saw the hair.
    uncovered = np.clip(1-weights/.66, 0, 1)
    for guide in guides:
        rgb, weight = project_curl_colors(mesh, points, guide, profile=True)
        weight *= uncovered * .68
        colors += weight[:, None]*rgb
        weights += weight
    support = gaussian_filter(weights.reshape(shape), (.65, 1.2))
    rgb = gaussian_filter(colors.reshape((*shape, 3)), (.65, 1.2, 0))
    rgb /= np.maximum(support[..., None], 1e-6)
    rear_atlas = cv2.resize(atlas[:, half:], (half*detail, half), interpolation=cv2.INTER_LINEAR)
    left = 2*detail
    back = rear_atlas[2:2+SIZE, left:left+SIZE*detail]
    mask = cv2.resize(hair, (SIZE*detail, SIZE), interpolation=cv2.INTER_LINEAR)
    blend = np.clip(support/.46, 0, 1) * np.clip((mask-.14)/.48, 0, 1)
    back[..., :3] = np.rint(back[..., :3] + blend[..., None]*(rgb-back[..., :3])).clip(0, 255).astype(np.uint8)
    rear_atlas = np.pad(back, ((2, 2), (left, left), (0, 0)), mode='edge')
    texture = np.hstack((atlas[:, :half], rear_atlas))
    uv = mesh.visual.uv.copy()
    rear = uv[:, 0] > .5
    uv[:, 0] *= 2*half
    uv[rear, 0] = half + detail*(uv[rear, 0]-half)
    uv[:, 0] /= texture.shape[1]
    mesh.visual.uv = uv
    material.baseColorTexture = Image.fromarray(texture)
    return int(np.count_nonzero((blend > .5) & (back[..., 3] >= 128)))


def make_sheet(output, front, views, before, after):
    tile_height = SIZE + 28
    sheet = Image.new('RGB', (SIZE*3, tile_height*3), BACKGROUND)
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=15)
    for i, guide in enumerate(views):
        name = ('Left', 'Right')[i]
        for column, (label, frame) in enumerate(((f'FLUX {name}', guide.image),
                                                  ('Previous GLB', before[i]), ('Refined GLB', after[i]))):
            x, y = column*SIZE, i*tile_height
            sheet.paste(Image.fromarray(frame), (x, y))
            draw.text((x+SIZE/2, y+SIZE+14), label, font=font, anchor='mm', fill='white')
    sheet.paste(Image.fromarray(front), (SIZE, 2*tile_height))
    draw.text((SIZE*1.5, 2*tile_height+SIZE+14), 'Approved front preserved', font=font, anchor='mm', fill='white')
    sheet.save(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('head', type=Path, help='Approved GLB from head_front_match.py.')
    parser.add_argument('--sides', nargs=2, type=Path, required=True, metavar=('LEFT', 'RIGHT'))
    parser.add_argument('-o', '--output', type=Path, required=True)
    args = parser.parse_args()
    report = args.output.with_name(args.output.stem+'-metrics.json')
    sheet = args.output.with_name(args.output.stem+'-comparison.png')
    try:
        if args.output.suffix.lower() != '.glb' or any(path.exists() for path in (args.output, report, sheet)):
            raise PreviewError('Choose a new .glb output path. Existing results are kept.')
        scene, mesh, atlas, xy, scale = load_approved(args.head)
        angles = (0, -35, 35)
        views = [Camera(np.zeros(3), Rotation.from_euler('y', angle, degrees=True).as_matrix(), scale, (256, 256))
                 for angle in angles]
        _, front_mask, front = rendered(mesh, views[0])
        before = [rendered(mesh, camera)[2] for camera in views[1:]]
        guides = [align_turn(path, camera, pixels) for path, camera, pixels in zip(args.sides, views[1:], before)]
        classes = segmentation(atlas[2:2+SIZE, 2:2+SIZE, :3])
        skin = np.clip(classes[2] + classes[3] + classes[5], 0, 1)
        reshape_curls(mesh, xy, classes[1], skin, guides)
        repainted = bake_rear(mesh, atlas, xy, scale, classes[1], skin, guides)
        # Compare the exported model against the approved model before writing the new files.
        glb = export(scene, scale)
        refined = trimesh.load_scene(io.BytesIO(glb), file_type='glb')
        result, = refined.geometry.values()
        _, result_mask, result_front = rendered(result, views[0])
        differences = np.count_nonzero(np.any(result_front != front, axis=2) | (result_mask != front_mask))
        if differences:
            raise PreviewError(f'The approved front changed at {differences} pixels. Result was not written.')
        after = [rendered(result, camera)[2] for camera in views[1:]]
        args.output.parent.mkdir(exist_ok=True, parents=True)
        args.output.write_bytes(glb)
        make_sheet(sheet, result_front, guides, before, after)
        metrics = {'front_pixels_changed': int(differences), 'front_foreground_pixels': int(front_mask.sum()),
                   'side_reference_texels': repainted}
        report.write_text(json.dumps(metrics, indent=2)+'\n')
        print(json.dumps(metrics), flush=True)
        print(f'Wrote {args.output}', flush=True)
    except (OSError, KeyError, PreviewError) as error:
        print(f'Error: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
