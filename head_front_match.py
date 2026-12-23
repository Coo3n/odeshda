"""Conform a rotatable head to a FLUX front reference and bake its appearance."""

import argparse
import io
import json
import os
from pathlib import Path
import sys

os.environ.setdefault('MPLCONFIGDIR', str(Path(__file__).resolve().parent / 'models' / 'matplotlib'))

import cv2
import mediapipe as mp
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, label
from scipy.spatial.transform import Rotation
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals

from head_imagegen import SEGMENTER
from head_render import BACKGROUND, SIZE, Camera, cameras, rasterize, render, sample
from reconstruction import PreviewError, Photo, detect_photos


LANDMARKS = [10, 168, 33, 263, 133, 362, 105, 334, 1, 4, 6, 98, 327, 61, 291, 0, 17, 152,
             234, 454, 172, 397, 199, 205, 425, 127, 356]


def segmentation(rgb):
    options = mp.tasks.vision.ImageSegmenterOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(SEGMENTER)),
        output_confidence_masks=True,
    )
    with mp.tasks.vision.ImageSegmenter.create_from_options(options) as segmenter:
        result = segmenter.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
        return np.stack([mask.numpy_view().copy().reshape(SIZE, SIZE) for mask in result.confidence_masks])


def reference_matte(rgb, classes):
    person = np.clip(classes[1] + classes[2] + classes[3] + classes[5], 0, 1)
    alpha = cv2.ximgproc.guidedFilter(rgb.astype(np.float32)/255, person.astype(np.float32), 4, .0008)
    alpha = np.clip((alpha - .08)/.81, 0, 1)
    # The classifier misses fine curls. The reference has a neutral backdrop, so
    # retain warm strands that differ from that backdrop near the hair outline.
    contrast = rgb.astype(np.float32) - reference_background(rgb, classes)
    distance = distance_transform_edt(classes[1] < .6)
    chroma = contrast[..., 0] - contrast[..., 2]
    strands = (distance < 33) & (chroma > 3.2) & (np.max(np.abs(contrast), axis=-1) > 5.5) & (rgb.max(axis=-1) < 152)
    alpha[strands] = np.maximum(alpha[strands], .60)
    islands, _ = label(alpha >= .5)
    counts = np.bincount(islands.ravel())
    counts[0] = 0
    alpha[(islands != 0) & (counts[islands] < 16)] = 0

    # A corner shared by two diagonal pixels would produce a non-manifold edge
    # when the outline is extruded. Join the pixels at the stronger matte sample.
    while True:
        inside = alpha >= .5
        top_left, top_right = inside[:-1, :-1], inside[:-1, 1:]
        bottom_left, bottom_right = inside[1:, :-1], inside[1:, 1:]
        y, x = np.nonzero((top_left == bottom_right) & (top_right == bottom_left) & (top_left != top_right))
        if not len(y):
            break
        right = top_left[y, x].astype(int)
        fill_top = alpha[y, x + right] >= alpha[y + 1, x + 1 - right]
        alpha[y[fill_top], x[fill_top] + right[fill_top]] = .5
        alpha[y[~fill_top] + 1, x[~fill_top] + 1 - right[~fill_top]] = .5
    return alpha


def reference_background(rgb, classes):
    y, x = np.indices(rgb.shape[:2], dtype=np.float32)/SIZE
    terms = np.stack((np.ones_like(x), x, y, x*y, x*x, y*y), axis=-1)
    far = (classes[0] > .985) & (distance_transform_edt(classes[1:4].sum(axis=0) < .35) > 37)
    if far.sum() < 64:
        return rgb[0, 0].astype(np.float32)
    fit, color = terms[far][::8], rgb[far][::8].astype(np.float32)
    initial = np.linalg.lstsq(fit,color,rcond=None)[0]
    residual = np.max(np.abs(fit @ initial-color),axis=-1)
    keep = residual <= np.quantile(residual,.86)
    coeff = np.linalg.lstsq(fit[keep],color[keep],rcond=None)[0]
    return terms @ coeff


def nearest_valid(field, valid):
    if not valid.any():
        raise PreviewError('A source depth layer is empty.')
    yy, xx = distance_transform_edt(~valid, return_distances=False, return_indices=True)
    return field[yy, xx]


def sample_grid(field, coords, interpolation=cv2.INTER_LINEAR):
    return cv2.remap(field.astype(np.float32), coords[..., 0].astype(np.float32),
                     coords[..., 1].astype(np.float32), interpolation, borderMode=cv2.BORDER_REPLICATE)


def register_depth(source, target, source_neck, target_neck):
    src, dst = source.points[LANDMARKS, :2], target.points[LANDMARKS, :2]
    affine, _ = cv2.estimateAffinePartial2D(src, dst, ransacReprojThreshold=4)
    if affine is None:
        raise PreviewError('The reference face could not be aligned to the source depth.')
    inverse = cv2.invertAffineTransform(affine)
    yy, xx = np.mgrid[:SIZE, :SIZE]
    target_pixels = np.stack((xx, yy), axis=-1).astype(float)
    mapping = target_pixels @ inverse[:, :2].T + inverse[:, 2]
    nominal = dst @ inverse[:, :2].T + inverse[:, 2]
    controls = np.vstack((dst, [[0, 0], [511, 0], [0, 511], [511, 511], [256, 511]]))
    residual = np.vstack((src - nominal, np.zeros((5, 2))))
    deformation = RBFInterpolator(controls/SIZE, residual, smoothing=.0015)
    inside = np.linalg.norm((target_pixels - dst.mean(axis=0))/[77, 94], axis=-1)
    amount = np.clip((1.85-inside)/.55, 0, 1)
    mapping += deformation(target_pixels.reshape(-1, 2)/SIZE).reshape(SIZE, SIZE, 2)*amount[..., None]

    # Stretch the existing neck depths down to the neckline in the reference.
    source_chin, target_chin = source.points[152, 1], target.points[152, 1]
    if source_neck < source_chin+8 or target_neck < target_chin+8:
        raise PreviewError('The front view must contain a visible neck below the chin.')
    neck = mapping.copy()
    extended = source_chin + (yy-target_chin)*(source_neck-source_chin)/(target_neck-target_chin)
    blend = np.clip((yy-target_chin)/14, 0, 1) * np.clip((.31*SIZE-np.abs(xx-target.points[1, 0]))/40, 0, 1)
    neck[..., 1] = neck[..., 1]*(1-blend)+extended*blend
    residual_error = np.linalg.norm(src @ affine[:, :2].T + affine[:, 2] - dst, axis=1)
    return mapping, neck, float(np.linalg.norm(affine[0, :2])), float(np.median(residual_error))


def neck_end(mask, nose):
    x = int(nose[0])
    rows = np.flatnonzero(mask[:, max(0, x-18):x+19].mean(axis=1) >= .5)
    if not len(rows):
        raise PreviewError('Could not locate the neckline in the front view.')
    return rows[-1]


def as_photo_input(rgb):
    raw = io.BytesIO()
    Image.fromarray(rgb).save(raw, format='PNG')
    raw.seek(0)
    return raw


def side_colors(base, mapping, z, front_camera, side_cameras, head, hair, references):
    """Use the generated turn colors where a rear surface is visible from a side."""
    points = np.column_stack(((mapping.reshape(-1, 2)-front_camera.principal)/[front_camera.scale,-front_camera.scale], z.ravel()))
    points = points @ front_camera.rotation + front_camera.center
    colors = np.zeros((len(points), 3))
    weight = np.zeros(len(points))
    for camera, path in zip(side_cameras, references):
        depth, owners, rendered = render(head, hair, camera, color=True)
        src, dst = detect_photos([as_photo_input(rendered), path])
        affine, inliers = cv2.estimateAffinePartial2D(src.points[LANDMARKS,:2], dst.points[LANDMARKS,:2], ransacReprojThreshold=7)
        if affine is None or np.sum(inliers) < 12:
            print(f'Could not align {path.name} reliably. Keeping the prior color for that view.', flush=True)
            continue
        image = np.asarray(dst.image)
        masks = segmentation(image)
        xy, depth_at_point = camera.project(points)
        target = xy @ affine[:,:2].T + affine[:,2]
        measured = sample(depth, xy-.5, cv2.INTER_NEAREST)
        part = sample(owners, xy-.5, cv2.INTER_NEAREST)
        skin = masks[2]+masks[3]+masks[5]
        semantic = np.where(part == 2, sample(masks[1],target), sample(skin,target))
        valid = np.isfinite(measured) & (part > 0) & ((target >= 0) & (target < SIZE-1)).all(axis=1)
        support = np.exp(-.5*((depth_at_point-measured)/.026)**2)*semantic*valid
        colors += support[:,None]*sample(image,target)
        weight += support
        print(f'{path.name}: aligned side texture.', flush=True)
    # Keep a soft blend in areas which neither reference sees clearly.
    strength = cv2.GaussianBlur(weight.reshape(SIZE,SIZE).astype(np.float32),(0,0),1.5)
    smooth = cv2.GaussianBlur(colors.reshape(SIZE,SIZE,3).astype(np.float32),(0,0),1.5)
    mixed = smooth/np.maximum(strength[...,None], .01)
    return base + (mixed-base)*np.clip(strength[...,None]/.60,0,.92)


def needs_hair_refinement(classes):
    """The volume pass needs a band of loose hair on each side of the jaw."""
    y, x = np.nonzero(classes[3] > .6)
    if not len(y):
        return False
    width = np.ptp(x)
    center = (x.max()+x.min())/2
    jaw = classes[1, int(y.min() + .66*np.ptp(y)):y.max()+1] > .6
    columns = np.arange(jaw.shape[1])
    return all(np.count_nonzero(jaw[:, (columns-center)*side > .28*width]) > .024*width**2
               for side in (-1, 1))


def compact_depth(front, back, classes, alpha, reference, landmarks, scale, rear_hair):
    """Round the exposed skull and neck without pulling tied hair over the cheeks."""
    yy, xx = np.indices(front.shape)
    brow, nose, chin = landmarks[[10, 1, 152], :2]
    h = max(chin[1]-brow[1], 1)
    mid = int(np.clip(nose[0], 8, SIZE-9))
    radius = max(abs(landmarks[454, 0]-landmarks[234, 0]) / 2, 1)
    side = np.abs(xx-mid)/radius
    tail = (classes[1] > .5) & (yy > nose[1]) & (side > .46)
    if np.count_nonzero(tail & (yy > chin[1]-.1*h)) < .02*radius**2:
        tail[:] = False
    tail_weight = gaussian_filter(tail.astype(float), 9)
    # Sample the rear through the middle of the skull. The ears and the
    # open base of the FLAME neck have discontinuous depths at the edges.
    spine = gaussian_filter(np.median(back[:, mid-8:mid+9], axis=1), 8)
    nape = int(np.clip(chin[1], 0, SIZE-1))
    spine[nape:] = spine[nape]
    profile = np.clip((yy-nose[1])/(.40*h), 0, 1)
    breadth = radius/scale * (1-.32*profile)
    arc = np.sqrt(np.maximum(0, 1-((xx-mid)/scale/breadth)**2))
    rear = spine[:, None] + breadth * (1-arc)
    lower = np.clip((yy-nose[1])/(.28*h), 0, 1)
    back = gaussian_filter(back*(1-lower)+rear*lower, 5)
    neck = np.clip((yy-chin[1]+.09*h)/(.15*h), 0, 1)
    neck_front = spine[:, None] + breadth*(1+arc)
    front = front*(1-neck) + neck_front*neck
    front = front*(1-tail_weight) + (spine[:, None]+.032)*tail_weight
    back = back*(1-tail_weight) + (spine[:, None]-.013)*tail_weight
    soft = np.maximum(lower, np.clip((side-.66)/.25, 0, 1))
    front += soft*(gaussian_filter(front, 9)-front)
    back = gaussian_filter(back, 6)
    back = np.minimum(back, front-.006)

    skin = (classes[2] > .85) & (alpha > .99)
    if not skin.any():
        skin = classes[3] > .7
    if not skin.any():
        raise PreviewError('The reference needs a visible face or neck.')
    shade = .98-.13*side-.12*np.exp(-((yy-chin[1])/(.2*h))**2)
    base = np.median(reference[skin], axis=0)*shade[...,None]
    hair = (classes[1] > .75) & (alpha > .99)
    if hair.any() and rear_hair.any():
        # Carry the actual crown's colour and part over the unseen scalp.
        crown = hair & (yy < brow[1]+.15*h)
        top = gaussian_filter(crown.argmax(axis=0).astype(float), 3)
        end = gaussian_filter(np.where(crown, yy, 0).max(axis=0).astype(float), 4)
        band = np.clip((yy-top)/np.maximum(chin[1]-top, 1), 0, 1)
        strand_y = top + band*np.maximum(0, end-top)
        strand_x = mid + (xx-mid)*(1+.25*band)
        texture = sample_grid(nearest_valid(reference, hair), np.stack((strand_x,strand_y), -1))
        texture = .7*texture + .3*np.median(reference[hair], axis=0)
        cover = gaussian_filter(rear_hair.astype(float), 12)
        if tail.any():
            left, tx, right = np.quantile(xx[tail], [.03, .5, .97])
            width = max((right-left)/2, 1)
            # Continue a visible lock behind the ear to the nape. Only
            # the photographed side determines its position and length.
            reach = np.clip((yy-nose[1])/max(yy[tail].max()-nose[1], 1), 0, 1)
            reach = reach*reach*(3-2*reach)
            center = mid+(tx-mid)*reach
            half = radius*(1-reach)+width*reach
            strand_x = tx+(xx-center)*(width/half)
            tail_rgb = sample_grid(nearest_valid(reference, tail), np.stack((strand_x, yy), -1))
            tail_mask = np.clip((half-np.abs(xx-center))/6, 0, 1)*(yy < yy[tail].max())
            cover = np.maximum(cover, tail_mask*np.clip((yy-nose[1])/(.10*h)+1, 0, 1))
            cover = gaussian_filter(cover, 4)
            texture += (tail_rgb-texture)*(reach*tail_mask)[...,None]
        texture *= (1-.18*side)[...,None]
        mix = np.maximum(np.clip((cover-.35)/.25, 0, 1), tail_weight)[...,None]
        base += mix*(texture-base)
    return front, back, base


def depth_maps(scene, views, reference, classes, alpha, side_references, refine_hair):
    camera = views[0]
    head = scene.geometry['FLAME 2023 Open head']
    hair = scene.geometry.get('Hair from FLUX view edits')
    skin_depth, _, _ = render(head, None, camera)
    _, _, original = render(head, hair, camera, color=True)
    back_camera = Camera(camera.center, np.diag([-1, 1, -1]) @ camera.rotation, camera.scale)
    back_z, back_owner, back_rgb = render(head, hair, back_camera, color=True)
    back_z, back_owner, back_rgb = -back_z[:, ::-1], back_owner[:, ::-1], back_rgb[:, ::-1]
    reference_photo, prior_photo = detect_photos([reference, as_photo_input(original)])
    target_neck = neck_end(classes[2] > .5, reference_photo.points[1])
    prior_neck = neck_end(np.isfinite(skin_depth), prior_photo.points[1])
    mapping, neck_map, zoom, alignment = register_depth(prior_photo, reference_photo, prior_neck, target_neck)
    print(f'Front landmark alignment: {alignment:.2f} px median; neckline: row {prior_neck} to {target_neck}.', flush=True)

    skin_valid = np.isfinite(skin_depth)
    skin = sample_grid(nearest_valid(skin_depth, skin_valid), neck_map)
    front = gaussian_filter(skin, sigma=.8)
    if refine_hair:
        hair_depth, _, _ = render(hair, None, camera)
        surface = sample_grid(nearest_valid(hair_depth, np.isfinite(hair_depth)), mapping)
        has_skin = sample_grid(skin_valid.astype(np.float32), neck_map) > .5
        surface = np.where(has_skin, np.maximum(surface, skin+.002), surface)
        hair_weight = np.clip((classes[1] - (classes[2]+classes[3])+.25)/.5, 0, 1)
        hair_weight = gaussian_filter(hair_weight, sigma=1.5)
        front += (gaussian_filter(surface, sigma=2.2) - front)*hair_weight
    back_valid = back_owner > 0
    back = sample_grid(nearest_valid(back_z, back_valid), neck_map)
    ref_rgb = np.asarray(reference_photo.image)
    if refine_hair:
        base_color = sample_grid(nearest_valid(back_rgb, back_valid), neck_map)
        back = gaussian_filter(np.minimum(back, front-.025), sigma=2.0)
    else:
        rear_hair = sample_grid((back_owner == 2).astype(float), neck_map) > .5
        front, back, base_color = compact_depth(front, back, classes, alpha, ref_rgb,
                                                reference_photo.points, camera.scale*zoom, rear_hair)

    domain = alpha >= .5
    extent = distance_transform_edt(domain)
    # Round off the sides before the fine outline. The hair texture retains the detailed silhouette.
    mid = .5*(front + back)
    distance = .7*extent+.3*gaussian_filter(extent,sigma=2)
    taper = np.sin(.5*np.pi*np.clip((distance-1)/18,0,1))
    half_depth = .5*(front-back)*taper
    if not refine_hair:
        # A linear taper at the very top leaves a point when seen in
        # profile. Round the crown along the measured outline instead.
        height = np.arange(SIZE)[:, None] - domain.any(axis=1).argmax()
        crown = np.clip((32-height)/20, 0, 1)
        arc = np.sqrt(np.clip((distance-1)/32, 0, 1))
        half_depth += crown*(np.maximum(half_depth, .055*arc)-half_depth)
    front = mid + half_depth
    back = mid - half_depth
    if side_references and refine_hair:
        base_color = side_colors(base_color, neck_map, back, camera, views[1:], head, hair, side_references)
    edge = np.exp(-extent/6)[..., None]
    edge_rgb = ref_rgb if refine_hair else nearest_valid(ref_rgb, extent > 4)
    base_color = np.rint(base_color*(1-edge)+edge_rgb*edge).clip(0,255).astype(np.uint8)
    return front, back, base_color, camera.scale*zoom, sample_grid(original,mapping)


def edge_samples(field, indices):
    y, x = np.indices((SIZE+1, SIZE+1), dtype=np.float32)
    return sample(field.astype(np.float32), np.column_stack((x.ravel()[indices]-.5, y.ravel()[indices]-.5)))


def build_mesh(front, back, reference, rear, alpha, scale, *, clean_rim=False):
    domain = alpha >= .5
    y, x = np.nonzero(domain)
    a = y*(SIZE+1)+x
    b, c, d = a+1, a+SIZE+2, a+SIZE+1
    front_faces = np.vstack((np.column_stack((a,d,b)), np.column_stack((b,d,c))))
    grid, faces = np.unique(front_faces, return_inverse=True)
    faces = faces.reshape(-1,3)
    count = len(grid)
    xy = np.column_stack((grid%(SIZE+1), grid//(SIZE+1)))
    positions = (xy-SIZE/2)*[1/scale,-1/scale]
    front_xyz = np.column_stack((positions, edge_samples(front,grid)))
    back_xyz = np.column_stack((positions, edge_samples(back,grid)))
    back_xyz[:, 2] = np.minimum(back_xyz[:, 2], front_xyz[:, 2]-.00035)

    edges = np.vstack((faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]))
    _, first, incidence = np.unique(np.sort(edges,axis=1),axis=0,return_index=True,return_counts=True)
    boundary = edges[first[incidence==1]]
    boundary_grid, links = np.unique(boundary,return_inverse=True)
    rim_depth = (front_xyz[boundary_grid,2]+back_xyz[boundary_grid,2])/2
    front_xyz[boundary_grid,2] = rim_depth+.000175
    back_xyz[boundary_grid,2] = rim_depth-.000175
    links = links.reshape(-1,2)
    side_start = 2*count
    side_a, side_b = links[:,0]+side_start, links[:,1]+side_start
    side_count = len(boundary_grid)
    sides = np.vstack((np.column_stack((side_b,side_a,side_a+side_count)),
                       np.column_stack((side_b,side_a+side_count,side_b+side_count))))
    vertices = np.vstack((front_xyz, back_xyz, front_xyz[boundary_grid],back_xyz[boundary_grid]))
    indices = np.vstack((faces,faces[:,::-1]+count,sides))

    # Separate front and rear charts by padding. UVs follow exact reference-pixel coordinates.
    if clean_rim:
        # A soft mask contains some background in the outermost texels.
        # At a turn that pixel becomes a dark seam down the exposed neck.
        rim = distance_transform_edt(domain)
        amount = np.clip((3-rim)/2, 0, 1)*np.clip((.97-alpha)/.25, 0, 1)
        # The triangles already trace the outline exactly. Give their
        # boundary a single texel of padding for bilinear sampling.
        border = cv2.dilate(domain.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        amount *= border
        alpha = np.where(border, np.maximum(alpha, .5), alpha)
        reference = np.rint(reference + (rear.astype(float)-reference)*amount[...,None]).astype(np.uint8)
    rgba = np.dstack((reference,np.rint(alpha*255).astype(np.uint8)))
    rear_rgba = np.dstack((rear,rgba[...,3]))
    pads = ((2,2),(2,2),(0,0))
    texture = np.hstack((np.pad(rgba,pads,mode='edge'),np.pad(rear_rgba,pads,mode='edge')))
    front_uv = (xy+[2,2])/[texture.shape[1],-texture.shape[0]] + [0,1]
    back_uv = front_uv + [.5,0]
    uv = np.vstack((front_uv,back_uv,front_uv[boundary_grid],front_uv[boundary_grid]))
    mesh = trimesh.Trimesh(vertices=vertices, faces=indices, process=False)
    mesh.visual = TextureVisuals(uv=uv, material=PBRMaterial(
        name='FLUX baked reference', baseColorTexture=Image.fromarray(texture), alphaMode='MASK', alphaCutoff=.49,
        roughnessFactor=.9, metallicFactor=0,
    ))
    return mesh


def export(scene, scale):
    def add_render_settings(tree):
        extensions = tree.setdefault('extensionsUsed', [])
        if 'KHR_materials_unlit' not in extensions:
            extensions.append('KHR_materials_unlit')
        for material in tree['materials']:
            material.setdefault('extensions', {})['KHR_materials_unlit'] = {}
        # Put the camera in its own node so mesh coordinates and the reference grid stay fixed.
        tree['cameras'] = [{'name':'FLUX front', 'type':'orthographic', 'orthographic': {
            'xmag': SIZE/(2*scale), 'ymag': SIZE/(2*scale), 'znear': .1, 'zfar': 4.0}}]
        node = {'name':'FLUX front', 'camera':0, 'translation':[0,0,1.3]}
        tree['scenes'][tree['scene']]['nodes'].append(len(tree['nodes']))
        tree['nodes'].append(node)
    return trimesh.exchange.gltf.export_glb(scene, tree_postprocessor=add_render_settings)


def render_export(path, scale, angle=0):
    scene = trimesh.load(path, force='scene')
    mesh = next(iter(scene.geometry.values()))
    camera = Camera(np.zeros(3), Rotation.from_euler('y', angle, degrees=True).as_matrix(), scale, (256,256))
    depth = np.full((SIZE,SIZE), -np.inf)
    part = np.zeros((SIZE,SIZE), dtype=np.uint8)
    rgb = np.full((SIZE,SIZE,3), BACKGROUND, dtype=np.uint8)
    rasterize(mesh,camera,depth,part,1,rgb,unlit=True)
    return rgb, part > 0


def save_evidence(output, reference, original, classification, alpha, scale, refine_hair):
    front, occupied = render_export(output, scale)
    target = alpha >= .5
    core = alpha >= .99
    delta = np.abs(front.astype(np.int16)-reference.astype(np.int16))
    hair = classification[1] > .6
    skin = classification[2]+classification[3] > .6
    transition = gaussian_filter(hair.astype(float), 3) * gaussian_filter(skin.astype(float), 3) > .08
    neck = classification[2] >= .75
    regions = {'foreground': target, 'opaque_subject': core, 'hairline': core & transition, 'neck': core & neck}
    evidence = {'silhouette_iou': float((target&occupied).sum()/(target|occupied).sum()), 'camera_scale': scale}
    evidence['refineHair'] = refine_hair
    for key, mask in regions.items():
        if not mask.any():
            evidence[key] = {'pixels': 0}
            continue
        evidence[key] = {'pixels': int(mask.sum()), 'prior_mean_absolute_rgb_error': float(np.abs(original[mask]-reference[mask]).mean()),
                         'mean_absolute_rgb_error': float(delta[mask].mean()),
                         'exact_rgb_fraction': float((delta[mask].max(axis=1)==0).mean())}
    print(json.dumps(evidence, indent=2), flush=True)
    output.with_name(output.stem+'-metrics.json').write_text(json.dumps(evidence, indent=2)+'\n')
    Image.fromarray(front).save(output.with_name(output.stem+'-front.png'))
    views = [('FLUX front reference',reference), ('Matched GLB front',front)]
    for name, angle in [('GLB left',-35), ('GLB right',35)]:
        rgb, _ = render_export(output, scale, angle)
        views.append((name,rgb))
    sheet = Image.new('RGB',(SIZE*2,(SIZE+28)*2), '#17191d')
    draw = ImageDraw.Draw(sheet)
    for index,(name,rgb) in enumerate(views):
        x,y = index%2*SIZE,index//2*(SIZE+28)
        sheet.paste(Image.fromarray(rgb),(x,y))
        draw.text((x+SIZE/2,y+SIZE+13),name,anchor='mm',fill='white',font=ImageFont.load_default(size=13))
    sheet.save(output.with_name(output.stem+'-comparison.png'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('head',type=Path,help='The textured head GLB with FLUX hair.')
    parser.add_argument('reference',type=Path,help='The 512×512 FLUX front reference.')
    parser.add_argument('--sides',type=Path,nargs=2,metavar=('LEFT','RIGHT'),help='Optional FLUX turn references for side surface color.')
    parser.add_argument('-o','--output',type=Path,required=True)
    args = parser.parse_args()
    try:
        outputs = [args.output, *(args.output.with_name(args.output.stem+ending)
                                  for ending in ('-front.png','-comparison.png','-metrics.json'))]
        if args.output.suffix.lower() != '.glb' or any(path.exists() for path in outputs):
            raise PreviewError('Choose a new .glb output path. Existing results are kept.')
        reference = Image.open(args.reference).convert('RGB')
        if reference.size != (SIZE,SIZE):
            raise PreviewError('Use the native 512×512 FLUX front reference.')
        colors = np.asarray(reference)
        classes = segmentation(colors)
        alpha = reference_matte(colors,classes)
        prior = trimesh.load(args.head, force='scene')
        refine_hair = 'Hair from FLUX view edits' in prior.geometry and needs_hair_refinement(classes)
        front, back, rear, scale, original = depth_maps(prior,cameras(prior),args.reference,classes,alpha,args.sides,refine_hair)
        mesh = build_mesh(front,back,colors,rear,alpha,scale,clean_rim=not refine_hair)
        scene = trimesh.Scene()
        scene.add_geometry(mesh, geom_name='Front-matched head')
        scene.metadata.update(prior.metadata)
        scene.metadata['frontMatch'] = 'Native FLUX front colors and outline on registered front and rear depth. FLUX front camera included.'
        args.output.parent.mkdir(exist_ok=True,parents=True)
        args.output.write_bytes(export(scene,scale))
        save_evidence(args.output, colors, original, classes, alpha, scale, refine_hair)
        print(f'Wrote {args.output}',flush=True)
    except (OSError, KeyError, PreviewError) as error:
        print(f'Error: {error}',file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
