"""CPU photo-to-head fitting and texture baking for the local preview."""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import io
import pickle
import zipfile

import cv2
import mediapipe as mp
import numpy as np
import trimesh
from mediapipe.tasks.python.vision import FaceLandmarksConnections
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener
from scipy import sparse
from scipy.optimize import least_squares
from scipy.sparse.linalg import spsolve
from scipy.spatial.transform import Rotation
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals

register_heif_opener()

MODELS = Path(__file__).resolve().parent / "models"
LANDMARKER = MODELS / "face_landmarker.task"
EMBEDDING = MODELS / "mediapipe_landmark_embedding.npz"
FLAME_NAME = "flame2023_Open.pkl"
FLAME_ARCHIVE = "FLAME2023Open.zip"
MAX_MODEL_BYTES = 100 * 1024 * 1024
SHAPE_MODES = 40


class PreviewError(ValueError):
    """An input or setup issue the user can correct."""


@dataclass
class Photo:
    image: Image.Image
    points: np.ndarray


def read_photo(file, number):
    try:
        with Image.open(file) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            return image
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as error:
        raise PreviewError(f"Photo {number} could not be opened. Try a JPEG, PNG, or HEIC.") from error


def detect_photos(files):
    if not LANDMARKER.is_file():
        raise PreviewError("The MediaPipe model is missing. Run the setup command in the README.")
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(LANDMARKER)),
        num_faces=2,
    )
    photos = []
    with mp.tasks.vision.FaceLandmarker.create_from_options(options) as detector:
        for number, file in enumerate(files, 1):
            image = read_photo(file, number)
            result = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(image)))
            if len(result.face_landmarks) != 1:
                raise PreviewError(f"Photo {number} needs one clearly visible face. Try a closer photo in even light.")
            points = np.array([(p.x, p.y, p.z) for p in result.face_landmarks[0]])
            if np.ptp(points[:, 0]) * image.width < 65:
                raise PreviewError(f"The face in photo {number} is too small. Try a closer photo.")
            photos.append(Photo(image, points * [image.width, image.height, image.width]))
    return photos


class ModelUnpickler(pickle.Unpickler):
    """Only load array types used by the official model archive."""

    def find_class(self, module, name):
        legacy_modules = {
            "numpy.core.multiarray": "numpy._core.multiarray",
            "numpy.core.numeric": "numpy._core.numeric",
            "scipy.sparse.csc": "scipy.sparse._csc",
            "scipy.sparse.csr": "scipy.sparse._csr",
            "scipy.sparse.coo": "scipy.sparse._coo",
        }
        module = legacy_modules.get(module, module)
        allowed = {
            "numpy": {"ndarray", "dtype"},
            "numpy._core.multiarray": {"_reconstruct", "scalar"},
            "numpy._core.numeric": {"_frombuffer"},
            "scipy.sparse._csc": {"csc_matrix"},
            "scipy.sparse._csr": {"csr_matrix"},
            "scipy.sparse._coo": {"coo_matrix"},
            "_codecs": {"encode"},
            "collections": {"OrderedDict"},
        }
        if name not in allowed.get(module, set()):
            raise pickle.UnpicklingError(f"Unsupported model object {module}.{name}")
        return super().find_class(module, name)


def find_flame():
    for folder in (MODELS, Path.home() / "Downloads"):
        for filename in (FLAME_NAME, FLAME_ARCHIVE):
            candidate = folder / filename
            if candidate.is_file():
                return candidate
    return None


@lru_cache(maxsize=1)
def load_flame(path, modified_at):
    # The timestamp invalidates the cache when the local model file is replaced.
    del modified_at
    try:
        if path.stat().st_size > MAX_MODEL_BYTES:
            raise PreviewError("The FLAME file is larger than expected. Check the official download.")
        if path.suffix == ".zip":
            with zipfile.ZipFile(path) as archive:
                matches = [item for item in archive.infolist() if Path(item.filename).name == FLAME_NAME]
                if len(matches) != 1 or matches[0].file_size > MAX_MODEL_BYTES:
                    raise PreviewError(f"The FLAME archive should contain one {FLAME_NAME} file.")
                source = archive.read(matches[0])
        else:
            source = path.read_bytes()
        model = ModelUnpickler(io.BytesIO(source), encoding="latin1").load()
        vertices = np.asarray(model["v_template"], dtype=np.float64)
        faces = np.asarray(model["f"], dtype=np.int64)
        basis = np.asarray(model["shapedirs"], dtype=np.float64)[:, :, :SHAPE_MODES]
    except (OSError, EOFError, KeyError, TypeError, IndexError, pickle.UnpicklingError, zipfile.BadZipFile) as error:
        raise PreviewError(f"Could not load the official FLAME 2023 Open file. {error}") from error
    if (
        vertices.shape != (5023, 3) or basis.shape != (5023, 3, SHAPE_MODES)
        or faces.ndim != 2 or faces.shape[1] != 3 or not 1 <= len(faces) <= 12000
        or faces.min() < 0 or faces.max() >= len(vertices)
        or not np.isfinite(vertices).all() or not np.isfinite(basis).all()
    ):
        raise PreviewError("The file does not match the FLAME 2023 Open mesh layout.")
    return vertices, faces, basis


def project(points, rotation, scale, offset):
    return (points @ rotation.T)[..., :2] * [scale, -scale] + offset


def fit_head(vertices, faces, basis, photos):
    if not EMBEDDING.is_file():
        raise PreviewError("The FLAME landmark mapping is missing. Run the setup command in the README.")
    with np.load(EMBEDDING, allow_pickle=False) as mapping:
        corners = faces[mapping["lmk_face_idx"].astype(int).reshape(-1)]
        weights = mapping["lmk_b_coords"].reshape(-1, 3)
        indices = mapping["landmark_indices"].astype(int).reshape(-1)
    neutral = np.einsum("ij,ijk->ik", weights, vertices[corners])
    landmark_basis = np.einsum("ij,ijkm->ikm", weights, basis[corners])
    observations = [photo.points[indices, :2] for photo in photos]
    centers = [points.mean(axis=0) for points in observations]
    spans = [np.ptp(points, axis=0).max() for points in observations]
    targets = [(points - center) / span for points, center, span in zip(observations, centers, spans)]

    scale = 1 / np.ptp(neutral[:, :2], axis=0).max()
    start = [0, 0, 0, np.log(scale), *(-project(neutral.mean(axis=0), np.eye(3), scale, 0))]
    lower = [-0.9, -1.2, -0.75, np.log(scale / 2), -2, -2]
    upper = [0.9, 1.2, 0.75, np.log(scale * 2.5), 2, 2]

    def camera_error(camera, model, target):
        rotation = Rotation.from_rotvec(camera[:3]).as_matrix()
        return (project(model, rotation, np.exp(camera[3]), camera[4:]) - target).ravel()

    cameras = [
        least_squares(camera_error, start, bounds=(lower, upper), args=(neutral, target)).x
        for target in targets
    ]

    def joint_error(parameters):
        betas = parameters[:SHAPE_MODES]
        landmarks = neutral + landmark_basis @ betas
        residuals = [
            camera_error(camera, landmarks, target)
            for camera, target in zip(parameters[SHAPE_MODES:].reshape(-1, 6), targets)
        ]
        return np.concatenate([*residuals, 0.023 * np.sqrt(len(photos)) * betas])

    fit = least_squares(
        joint_error,
        np.concatenate([np.zeros(SHAPE_MODES), np.ravel(cameras)]),
        bounds=([-3] * SHAPE_MODES + lower * len(photos), [3] * SHAPE_MODES + upper * len(photos)),
        loss="soft_l1", f_scale=0.035, max_nfev=70,
    )
    fitted = vertices + basis @ fit.x[:SHAPE_MODES]
    views = []
    for camera, center, span in zip(fit.x[SHAPE_MODES:].reshape(-1, 6), centers, spans):
        views.append((Rotation.from_rotvec(camera[:3]).as_matrix(), np.exp(camera[3]) * span, camera[4:] * span + center))
    return fitted, views


def glb(vertices, faces, uv, image, *, normals=None, hair=None, blend_seams=False):
    material = PBRMaterial(baseColorTexture=image, roughnessFactor=0.92, metallicFactor=0, doubleSided=False)
    mesh = trimesh.Trimesh(
        vertices=vertices, faces=faces, vertex_normals=normals, process=False,
        visual=TextureVisuals(uv=uv, material=material),
    )
    scene = trimesh.Scene()
    scene.add_geometry(mesh, geom_name="FLAME 2023 Open head")
    if hair is not None:
        scene.add_geometry(hair, geom_name="Hair from photos")
    scene.metadata.update({
        "headModel": "FLAME 2023 Open, Li, Bolkart, Black, Li and Romero, Max Planck Institute for Intelligent Systems",
        "modelTerms": "https://flame.is.tue.mpg.de/modellicense.html",
        "changes": "Shape fitted to portrait landmarks and textured from the supplied photos",
    })
    if blend_seams:
        scene.metadata["changes"] += ", with blended skin transitions"
    if hair is not None:
        scene.metadata["changes"] += ", with hair fitted from photos"
    return trimesh.exchange.gltf.export_glb(scene)


def photo_mask(photo, *, inset=0, feather=0.05):
    edges = FaceLandmarksConnections.FACE_LANDMARKS_FACE_OVAL
    oval = photo.points[[edge.start for edge in edges], :2]
    mask = np.zeros((photo.image.height, photo.image.width), dtype=np.uint8)
    cv2.fillPoly(mask, [np.rint(oval).astype(np.int32)], 1)
    distance = cv2.distanceTransform(mask, cv2.DIST_L2, 3)
    width = np.ptp(oval[:, 0])
    return np.clip((distance - width * inset) / max(3, width * feather), 0, 1).astype(np.float32)


def projected_color(points, normals, views, view_pixels):
    color = np.zeros_like(points)
    total = np.zeros(points.shape[:2])
    for (rotation, scale, offset), (rgb, mask) in zip(views, view_pixels):
        coords = project(points, rotation, scale, offset).astype(np.float32)
        pixel_x, pixel_y = coords[..., 0], coords[..., 1]
        coverage = cv2.remap(mask, pixel_x, pixel_y, cv2.INTER_LINEAR)
        facing = np.clip((normals @ rotation[2] - 0.10) / 0.90, 0, 1)
        strength = coverage * facing**2
        sample = cv2.remap(rgb, pixel_x, pixel_y, cv2.INTER_LINEAR)
        color += sample * strength[..., None]
        total += strength
    return color, total


def skin_tone_field(mesh, views, view_pixels, skin):
    """Extend observed skin tones along the mesh, anchored to a robust skin median."""
    color, total = projected_color(mesh.vertices[:, None], mesh.vertex_normals[:, None], views, view_pixels)
    reliability = total[:, 0]
    observed = color[:, 0] / np.maximum(reliability[:, None], 1e-8)
    # Keep isolated highlights and dark hair at the edge out of the color extrapolation.
    observed = np.clip(observed, skin * 0.78, skin * 1.20)
    anchors = 0.5 * np.clip((reliability - 0.22) / 0.7, 0, 1)
    edge_start, edge_end = mesh.edges_unique.T
    rows = np.concatenate((edge_start, edge_end))
    columns = np.concatenate((edge_end, edge_start))
    count = len(mesh.vertices)
    adjacency = sparse.csr_matrix((np.ones(len(rows)), (rows, columns)), shape=(count, count))
    # The small prior also defines a tone on components with no visible photo samples.
    prior = 0.018
    laplacian = sparse.diags(np.asarray(adjacency.sum(axis=1)).ravel() + anchors + prior) - adjacency
    return spsolve(laplacian.tocsc(), anchors[:, None] * observed + prior * skin)


def textured_head(vertices, faces, photos, views, *, blend_seams=False, hair=None):
    """Bake each triangle into a padded atlas tile, preserving smooth normals across tiles."""
    mesh = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    corners = vertices[faces]
    corner_normals = mesh.vertex_normals[faces]
    feather = {"inset": 0.028, "feather": 0.135} if blend_seams else {}
    view_pixels = [(np.asarray(photo.image), photo_mask(photo, **feather)) for photo in photos]
    first_image, first_mask = view_pixels[0]
    skin = np.median(first_image[first_mask > 0.8], axis=0)
    if blend_seams:
        skin_corners = skin_tone_field(mesh, views, view_pixels, skin)[faces]

    tile = 16
    side = int(np.ceil(np.sqrt(len(faces))))
    atlas_size = side * tile
    atlas = np.zeros((atlas_size, atlas_size, 3), dtype=np.uint8)
    tile_origins = (np.column_stack(np.unravel_index(np.arange(len(faces)), (side, side))) * tile)[:, ::-1]
    uv = (tile_origins[:, None] + [[2, 2], [13, 2], [2, 13]] + 0.5) / atlas_size
    uv[..., 1] = 1 - uv[..., 1]

    # Extend edge colors two pixels beyond the UV triangle to keep bilinear filtering clean.
    yy, xx = np.mgrid[:tile, :tile]
    u = np.clip((xx.ravel() - 2) / 11, 0, 1)
    v = np.clip((yy.ravel() - 2) / 11, 0, 1)
    length = np.maximum(1, u + v)
    barycentric = np.column_stack([1 - (u + v) / length, u / length, v / length])

    for start in range(0, len(faces), 384):
        batch = slice(start, start + 384)
        points = np.einsum("ij,fjk->fik", barycentric, corners[batch])
        normals = np.einsum("ij,fjk->fik", barycentric, corner_normals[batch])
        color, total = projected_color(points, normals, views, view_pixels)
        if blend_seams:
            base = np.einsum("ij,fjk->fik", barycentric, skin_corners[batch])
            mix = np.clip((total - 0.04) / 0.66, 0, 1)[..., None]
            mix = mix**2 * (3 - 2*mix)
            detail = color / np.maximum(total[..., None], 1e-8)
            tile_colors = base + (detail - base) * mix
        else:
            fallback = np.maximum(0.10 - total, 0)
            tile_colors = (color + skin * fallback[..., None]) / (total + fallback)[..., None]
        origins = tile_origins[batch]
        atlas[origins[:, 1, None] + yy.ravel(), origins[:, 0, None] + xx.ravel()] = tile_colors.clip(0, 255).astype(np.uint8)

    return glb(
        corners.reshape(-1, 3), np.arange(len(faces) * 3).reshape(-1, 3), uv.reshape(-1, 2),
        Image.fromarray(atlas), normals=corner_normals.reshape(-1, 3), hair=hair, blend_seams=blend_seams,
    )
