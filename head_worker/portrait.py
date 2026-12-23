"""Read and validate portraits, and share the local segmenter with clothing uploads."""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from threading import RLock

import cv2
import mediapipe as mp
import numpy as np
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

register_heif_opener()
ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / "models"
ROLES = ("front", "left", "right")
LOCK = RLock()


class PortraitError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


@lru_cache(maxsize=1)
def _models():
    detector = MODEL_DIR / "face_landmarker.task"
    segmenter = MODEL_DIR / "selfie_multiclass_256x256.tflite"
    if not detector.is_file() or not segmenter.is_file():
        raise PortraitError("missing_models", "Run .venv/bin/python head_worker/setup_models.py before building a head.")
    vision = mp.tasks.vision
    return (
        vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(detector)),
            num_faces=2, output_facial_transformation_matrixes=True,
        )),
        vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(segmenter)),
            output_category_mask=True, output_confidence_masks=False,
        )),
    )


def model_loaded():
    return _models.cache_info().currsize > 0


def preload():
    try:
        with LOCK:
            _models()
    except PortraitError as error:
        # Keep the worker available for clothing jobs while the user sets up the models.
        print(f"[head_worker] {error}", flush=True)


def segment_portrait(rgb: np.ndarray) -> np.ndarray:
    """Return labels for background, hair, body, face, clothes and accessories (0–5)."""
    with LOCK:
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
        mask = _models()[1].segment(image).category_mask
        return mask.numpy_view().reshape(rgb.shape[:2]).copy()


@dataclass
class View:
    rgb: np.ndarray
    labels: np.ndarray
    points: np.ndarray
    rotation: np.ndarray
    skin: np.ndarray

    @property
    def facing(self):
        return self.rotation[2, 2]


def _read_view(path):
    try:
        with Image.open(path) as source:
            if source.width * source.height > 60_000_000:
                raise PortraitError("invalid_photo", "Please use a smaller photo.")
            source.thumbnail((2048, 2048), Image.Resampling.LANCZOS)
            rgb = np.array(ImageOps.exif_transpose(source).convert("RGB"))
    except (OSError, ValueError, Image.DecompressionBombError) as error:
        raise PortraitError("invalid_photo", "Use a JPEG, PNG or HEIC photo.") from error
    image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    with LOCK:
        detected = _models()[0].detect(image)
    if not detected.face_landmarks:
        raise PortraitError("no_face", "Use a photo with a clear view of your face.")
    if len(detected.face_landmarks) > 1:
        raise PortraitError("multiple_faces", "Use a photo with just one person.")
    h, w = rgb.shape[:2]
    points = np.array([(p.x, p.y, p.z) for p in detected.face_landmarks[0]]) * [w, h, w]
    if np.ptp(points[:, 0]) < 100:
        raise PortraitError("face_too_small", "Move closer to the camera.")
    labels = segment_portrait(rgb)
    face = rgb[labels == 3]
    if len(face) < 100:
        raise PortraitError("no_face", "The face is obscured. Try even lighting.")
    return View(rgb, labels, points, detected.facial_transformation_matrixes[0][:3, :3],
                np.percentile(face, 64, axis=0))


def _preview(view):
    centre = view.points[[10, 152], :2].mean(axis=0)
    size = max(np.ptp(view.points[:, :2], axis=0)) * 1.65
    x, y = np.round(centre - [size / 2, size * .565]).astype(int)
    visible = np.isin(view.labels, (1, 3))
    rgba = Image.fromarray(np.where(visible[..., None], view.rgb, 0))
    alpha = visible.astype(np.uint8) * 255
    rgba.putalpha(Image.fromarray(cv2.GaussianBlur(alpha, (5, 5), 1)))
    return rgba.crop((x, y, x + int(size), y + int(size))).resize((512, 512), Image.Resampling.LANCZOS)
