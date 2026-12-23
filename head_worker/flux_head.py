"""Fit the current person's head and hair locally with FLAME and FLUX."""

from importlib.util import find_spec
import json
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]

if __package__:
    from .portrait import PortraitError, ROLES, _preview, _read_view
else:
    from portrait import PortraitError, ROLES, _preview, _read_view
    # service.py runs as a script. The FLAME and FLUX modules live in the project root.
    sys.path.append(str(ROOT))


def available():
    if sys.platform != "darwin" or platform.machine() != "arm64" or find_spec("skimage") is None:
        return False
    from normalization import available as editor_available
    from reconstruction import EMBEDDING, LANDMARKER, MODELS, find_flame

    return (editor_available() and find_flame() is not None and EMBEDDING.is_file()
            and LANDMARKER.is_file() and (MODELS / "selfie_multiclass_256x256.tflite").is_file())


def _run(script, *args):
    # Each stage releases its mesh and model memory before the next one starts.
    try:
        subprocess.run([sys.executable, ROOT / script, *args], cwd=ROOT, timeout=900, check=True)
    except (OSError, subprocess.SubprocessError) as exc:
        raise PortraitError("flux_failed", f"{script} could not finish.") from exc


def build_flux_head(work_dir: Path, files: dict[str, str], progress):
    start = time.perf_counter()
    if not available():
        raise PortraitError("flux_missing", "Set up FLAME and FLUX first.")
    if set(files) != set(ROLES):
        raise PortraitError("flux_views", "Choose front, left and right photos.")

    progress(0, "Checking all three photos")
    # Each job owns a private uploads directory. Use a known location so
    # the API can serve just the completed preview without following paths.
    stage = work_dir / "uploads" / "flux-head"
    stage.mkdir(mode=0o700)
    try:
        # A webcam asks for the person's left. The CLI means left in the
        # picture. Use the actual turn so mirrored phone shots work too.
        views = {role: _read_view(files[role]) for role in ROLES}
        if views["front"].facing < .85:
            raise PortraitError("need_front", "Include a clear front view.")
        skin = "#" + "".join(f"{round(c):02x}" for c in views["front"].skin)
        left_role, right_role = sorted(("left", "right"), key=lambda role: views[role].rotation[0, 2])
        if views[left_role].rotation[0, 2] >= 0 or views[right_role].rotation[0, 2] <= 0:
            raise PortraitError("flux_views", "Turn to opposite sides for the two side views.")
        order = ("front", left_role, right_role)
        photos = [files[role] for role in order]
        for role, source in zip(ROLES, order):
            _preview(views[source]).save(work_dir / f"selfie_{role}_normalized.png")
        del views

        progress(1, "Fitting the FLAME head")
        base, edited, matched, sides, final = (
            stage / f"{name}.glb" for name in ("base", "edited", "matched", "sides", "final")
        )
        _run("head_pipeline.py", "build", *photos, "--hair", "photo", "--blend-seams", "-o", base)
        progress(2, "Matching your face and hair with FLUX")
        guides = stage / "views"
        _run("head_imagegen.py", base, "--guides", guides, "--photos", *photos, "-o", edited)
        front, left, right = (guides / f"{role}-generated.png" for role in ROLES)
        _run("head_front_match.py", edited, front, "--sides", left, right, "-o", matched)
        metrics = json.loads((stage / "matched-metrics.json").read_text())
        if metrics["refineHair"]:
            _run("head_side_refine.py", matched, "--sides", left, right, "-o", sides)
            preview = sides.replace(stage / "preview.glb")
            preview_seconds = round(time.perf_counter() - start, 3)
            progress(3, "Refining the sides and back with FLUX", preview_skin=skin)
            _run("head_hair_detail.py", preview, "--guides", stage / "detail",
                 "--style-views", left, right, front, "-o", final)
        else:
            # A bare scalp needs no invented strands or extra image edits.
            preview_seconds = round(time.perf_counter() - start, 3)
            final = matched
        path = final.replace(work_dir / "head.glb")
    finally:
        shutil.rmtree(stage)
    return {
        "headGlbPath": str(path),
        "frontCutoutPath": str(work_dir / "selfie_front_normalized.png"),
        "neckSkinHex": skin,
        "timings": {"previewSeconds": preview_seconds, "totalSeconds": round(time.perf_counter() - start, 3)},
    }
