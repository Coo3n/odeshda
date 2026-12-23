"""Local photo to wearable GLBs. No accelerator, remote inference or cached meshes."""

import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import gaussian_filter1d
from trimesh.exchange.gltf import export_glb
from trimesh.visual.material import PBRMaterial

if __package__:
    from .garment_mesh import Draft
    from .garment_pattern import measure, silhouette
else:
    from garment_mesh import Draft
    from garment_pattern import measure, silhouette


def remove_background(rgb):
    """Preserve prints and buttons by removing only background touching the border."""
    h, w = rgb.shape[:2]
    border = np.vstack([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    background = np.median(border, axis=0)
    if np.percentile(np.max(np.abs(border - background), axis=1), 95) < 18:
        diff = np.max(np.abs(rgb.astype(np.float32) - background.astype(np.float32)), axis=2)
        _, labels = cv2.connectedComponents((diff < 18).astype(np.uint8))
        edges = np.unique(np.r_[labels[0], labels[-1], labels[:, 0], labels[:, -1]])
        foreground = ~np.isin(labels, edges[edges > 0])
        # Worn clothing often touches an edge together with legs/face. Give
        # the person segmenter a chance to remove them even on white sets.
        cropped = max(
            foreground[0].mean(), foreground[-1].mean(), foreground[:, 0].mean(), foreground[:, -1].mean()
        )
        if 0.06 < foreground.mean() < 0.9 and cropped < 0.05:
            return foreground

    # Cluttered photos containing people can use the same local segmenter as avatars.
    try:
        if __package__:
            from .portrait import segment_portrait
        else:
            from portrait import segment_portrait
        mask = segment_portrait(rgb)
    except (ImportError, ValueError, RuntimeError):
        mask = None
    if mask is not None and 0.04 < (mask == 4).mean() < 0.9 and np.any(mask == 3):
        return mask == 4

    # A flat lay without a person. Fit foreground and background colour distributions
    # at thumbnail resolution, then return to the original photo for texturing.
    scale = min(1.0, 640 / max(h, w))
    small = cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    sh, sw = small.shape[:2]
    rect = (int(0.03 * sw), int(0.03 * sh), int(0.94 * sw), int(0.94 * sh))
    labels, _bg, _fg = cv2.grabCut(small, None, rect, None, None, 4, cv2.GC_INIT_WITH_RECT)
    return cv2.resize(labels & 1, (w, h), interpolation=cv2.INTER_NEAREST) > 0


def normalize_clothing_cutout_if_needed(src_path, out_cutout_path):
    t0 = time.perf_counter()
    with Image.open(src_path) as source:
        im = ImageOps.exif_transpose(source)
        im.thumbnail((2048, 2048), Image.Resampling.LANCZOS)
        if min(im.size) < 32:
            raise ValueError("Use a larger garment photo.")
        rgba = np.array(im.convert("RGBA"))
    alpha = rgba[:, :, 3]
    if (alpha < 32).mean() < 0.03:
        mask = remove_background(rgba[:, :, :3].copy())
        rgba[:, :, 3] = cv2.GaussianBlur(mask.astype(np.uint8) * 255, (3, 3), 0.65)
    if src_path.resolve() != out_cutout_path.resolve():
        Image.fromarray(rgba).save(out_cutout_path, compress_level=2)
    return rgba, round(time.perf_counter() - t0, 3)


def smoothstep(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def stitch_back(image, pattern, photo_width):
    """Align the back waistband and, on jeans, topstitched pockets to the hip profile."""
    h, w = image.shape[:2]

    def pixel(x, y):
        # The reverse shares the photo coordinates of the front panel (see Draft.bottom).
        v = (1018 - y) / 201 * 0.25 + 0.014
        half = float(pattern.span(np.array([min(v, 0.25)]))[0]) / photo_width
        return [round((0.5 + x / 190 * half) * w), round(v * h)]

    seam = np.zeros((h, w), np.uint8)
    width = max(1, round(h / 580))
    for height in (980, 975):
        cv2.line(seam, pixel(-186, height), pixel(186, height), 200, width, cv2.LINE_AA)
    if pattern.material == "denim" and pattern.sub_type != "skirt":
        for side in (-1, 1):
            shape = [(36, 924), (139, 934), (146, 858), (109, 834), (50, 846)]
            pocket = np.array([pixel(x * side, y) for x, y in shape], np.int32)
            cv2.polylines(seam, [pocket], True, 255, 1, cv2.LINE_AA)
            cv2.line(seam, pixel(side * 38, 917), pixel(side * 139, 927), 190, 1, cv2.LINE_AA)
            cv2.line(seam, pixel(0, 940), pixel(side * 184, 966), 220, 1, cv2.LINE_AA)
        cv2.line(seam, pixel(0, 975), pixel(0, 819), 195, 1, cv2.LINE_AA)
    shadow = np.roll(seam, width, axis=0)
    image[:] = np.clip(image.astype(float) + seam[:, :, None] * 0.11 - shadow[:, :, None] * 0.125, 0, 255)


def reverse_side(front, pattern, grain):
    """Continue the photographed cloth around the side seams onto the back.

    The reverse uses the same photo coordinates as the front, so both panels meet in the same colour.
    Only the middle of the body is redrawn: it must not repeat prints, pockets, lapels or fasteners.
    """
    h, w = front.shape[:2]
    rng = np.random.default_rng(42)
    rows = np.arange(h) / h
    bottoms = pattern.category == "bottoms"
    pit = 0.0 if bottoms else float(np.clip(pattern.split, 0.32, 0.48)) if pattern.split < 1 else 0.4
    half = gaussian_filter1d(np.asarray(pattern.span(np.maximum(rows, pit)), float) / w, h / 60)
    half = np.maximum(half, 0.05)[:, None]
    across = ((np.arange(w) + 0.5) / w - 0.5)[None, :] / half
    photo = front.astype(np.float32)

    # The cloth colour next to each side seam, smoothed down the garment.
    sides = []
    for sign in (-1, 1):
        band = ((across * sign > 0.88) & (across * sign < 0.98)).astype(np.float32)[:, :, None]
        colour = (photo * band).sum(axis=1) / np.maximum(band.sum(axis=1), 1)
        sides.append(gaussian_filter1d(colour, h / 45, axis=0)[:, None])
    body = np.median(photo[:: 4, :: 4].reshape(-1, 3), axis=0)
    mix = smoothstep(across * 0.5 + 0.5)[:, :, None]
    cloth = sides[0] * (1 - mix) + sides[1] * mix
    centre = (1 - np.clip(abs(across), 0, 1) ** 2)[:, :, None]
    cloth += (body - cloth) * 0.45 * centre

    # Broad soft folds, without a visible repeat, and the fibre of the original photo.
    folds = cv2.GaussianBlur(rng.standard_normal((h // 8 + 1, w // 8 + 1)).astype(np.float32), (0, 0), 5, sigmaY=11)
    folds = cv2.resize(folds / max(float(folds.std()), 1e-6), (w, h), interpolation=cv2.INTER_CUBIC)
    shade = 1 + 0.016 * np.clip(folds, -2.5, 2.5)
    if pattern.category == "outerwear":
        shade -= 0.11 * np.exp(-((across / 0.012) ** 2))
    fibre = rng.choice(grain.ravel(), size=(h, w)) * 0.7
    cloth = cloth * shade[:, :, None] + fibre[:, :, None]

    keep = smoothstep((abs(across) - 0.86) / 0.11)
    if bottoms and pattern.sub_type != "skirt":
        # Below the front pockets a leg looks much the same from behind. Only the fly has to go.
        below_fly = smoothstep((rows[:, None] - 0.25) / 0.09)
        beside_fly = smoothstep((abs(across) - 0.20) / 0.22) * smoothstep((rows[:, None] - 0.11) / 0.07)
        keep = np.maximum(keep, np.maximum(below_fly, beside_fly))
    elif pattern.sub_type == "skirt":
        keep = np.ones_like(keep)
    keep = keep[:, :, None]
    return np.clip(photo * keep + cloth * (1 - keep), 0, 255).astype(np.uint8)


def hood_swatch(median, grain, h, w):
    """The hood has its own block: lining, turned welt and centre seam."""
    tile = np.random.default_rng(42).choice(grain.ravel(), size=(h, w))
    yy, xx = np.mgrid[:h, :w]
    y = yy / h
    x = xx / w - 0.5
    # In hood coordinates the horizontal axis follows the open rim and
    # the vertical runs from its lining down the back to the attachment.
    arc = (y - 0.71) / 0.28
    lining = np.clip((0.207 - arc) / 0.027, 0, 1)
    stitches = 0.55 + 0.45 * np.cos(2 * np.pi * xx / 3.5)
    welt = np.exp(-(((arc - 0.244) / 0.007) ** 2))
    seam = np.exp(-(((abs(x) - 0.006) / 0.004) ** 2))
    relief = 0.05 * np.sin(56 * arc + 7 * x) * np.exp(-(((arc - 0.32) / 0.14) ** 2))
    relief -= 0.24 * lining + 0.045 * seam
    relief += 0.22 * stitches * welt - 0.18 * np.exp(-(((arc - 0.25) / 0.006) ** 2))
    shading = 1 + np.where(arc > -0.015, relief, 0)
    return np.clip(median * shading[:, :, None] + tile[:, :, None], 0, 255).astype(np.uint8)


def make_material(crop, pattern):
    """Front photo, then the reverse at a third of its width, then a block for the hood if there is one."""
    h, w = crop.shape[:2]
    radius = max(1, min(w, h) // 220)
    solid = cv2.erode((crop[:, :, 3] > 195).astype(np.uint8), np.ones((2 * radius + 1,) * 2, np.uint8))
    if not solid.any():
        raise ValueError("Please use an opaque, front-facing garment photo.")
    # A nearest-interior colour apron prevents dark fringes at silhouette edges.
    _, labels = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    pixels = crop[:, :, :3][solid > 0]
    front = pixels[labels - 1]
    median = np.median(pixels[::4], axis=0)
    color = "#{:02x}{:02x}{:02x}".format(*median.astype(int))
    grain = cv2.cvtColor(front, cv2.COLOR_RGB2GRAY).astype(np.float32)
    grain = np.clip(grain - cv2.GaussianBlur(grain, (0, 0), 1.2), -9, 9)
    back = cv2.resize(reverse_side(front, pattern, grain), (w // 3, h), interpolation=cv2.INTER_AREA)
    if pattern.category == "bottoms":
        stitch_back(back, pattern, w)
    blocks = [front, back]
    if pattern.hood:
        blocks.append(hood_swatch(median, grain, h, w // 3))
    atlas = np.hstack(blocks)
    # Small-scale tangent-space normals come from actual seams and weave.
    grey = cv2.cvtColor(atlas, cv2.COLOR_RGB2GRAY).astype(np.float32)
    gx = cv2.Sobel(grey, cv2.CV_32F, 1, 0) * -0.21
    gy = cv2.Sobel(grey, cv2.CV_32F, 0, 1) * 0.21
    normal = np.clip(np.dstack((128 + gx, 128 + gy, np.full_like(gx, 255))), 0, 255).astype(np.uint8)
    texture = Image.fromarray(atlas)
    normal_map = Image.fromarray(normal)
    texture.format = normal_map.format = "JPEG"
    roughness = {"leather": 0.45, "knit": 0.94, "denim": 0.81, "wool": 0.92, "cotton": 0.84, "fleece": 0.96}
    return color, PBRMaterial(
        name=pattern.material,
        baseColorTexture=texture,
        normalTexture=normal_map,
        roughnessFactor=roughness[pattern.material],
        metallicFactor=0.0,
        doubleSided=True,
    )


def generate_3d_garment_glb(
    src_image_path: Path, work_dir: Path, filename_hint: str = "", on_cutout_ready=None
) -> dict:
    start = time.perf_counter()
    work_dir.mkdir(parents=True, exist_ok=True)
    cutout_path = work_dir / "cutout.png"
    rgba, norm_s = normalize_clothing_cutout_if_needed(src_image_path, cutout_path)
    crop = silhouette(rgba)
    if on_cutout_ready is not None:
        on_cutout_ready()
    pattern_start = time.perf_counter()
    p = measure(crop, filename_hint or src_image_path.name)
    bake = time.perf_counter()
    color, material = make_material(crop, p)
    meta = {
        "category": p.category,
        "color": color,
        "cutoutPath": str(cutout_path),
        "fit": p.fit,
        "subType": p.sub_type,
        "material": p.material,
    }
    for gender in ("male", "female"):
        scene = Draft(p, gender, material).build(crop)
        path = work_dir / f"garment_{gender}.glb"
        path.write_bytes(export_glb(scene, include_normals=True))
        meta[f"{gender}GlbPath"] = str(path)
    end = time.perf_counter()
    meta["timings"] = {
        "cutoutSeconds": norm_s,
        "patternSeconds": round(bake - pattern_start, 3),
        "pbrAndFitSeconds": round(end - bake, 3),
        "totalSeconds": round(end - start, 3),
    }
    return meta
