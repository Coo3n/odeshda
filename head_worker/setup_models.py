"""Install the two pinned MediaPipe models. No photos or other inputs are read."""

import hashlib
from pathlib import Path
from urllib.request import urlopen


MODELS = Path(__file__).resolve().parents[1] / "models"
BASE = "https://storage.googleapis.com/mediapipe-models"
ASSETS = {
    "face_landmarker.task": (
        "face_landmarker/face_landmarker/float16/1",
        "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    ),
    "selfie_multiclass_256x256.tflite": (
        "image_segmenter/selfie_multiclass_256x256/float32/1",
        "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
    ),
}


def install():
    MODELS.mkdir(parents=True, exist_ok=True)
    for name, (directory, digest) in ASSETS.items():
        path = MODELS / name
        if path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == digest:
            print(f"Verified {name}")
            continue
        with urlopen(f"{BASE}/{directory}/{name}", timeout=90) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Unexpected checksum for {name}. The model was not installed.")
        path.write_bytes(data)
        print(f"Installed {name}")


if __name__ == "__main__":
    install()
