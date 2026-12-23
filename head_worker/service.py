"""Loopback worker for avatar and garment jobs."""

import argparse
import fcntl
from pathlib import Path
import threading
import traceback

from flask import Flask, jsonify, request
from werkzeug.serving import make_server

if __package__:
    from .garment_pipeline import generate_3d_garment_glb
    from .portrait import PortraitError, model_loaded, preload
    from .job_queue import JobQueue
    from . import flux_head
else:
    from garment_pipeline import generate_3d_garment_glb
    from portrait import PortraitError, model_loaded, preload
    from job_queue import JobQueue
    import flux_head

ROOT = Path(__file__).resolve().parents[1]
app = Flask(__name__)

app.config["MAX_CONTENT_LENGTH"] = 16 * 1024
jobs: JobQueue


def set_job_state(job_id: str, **updates):
    jobs.update(job_id, **updates)


def execute_head_job(job_id: str, work_dir: Path, input_faces: dict[str, str]):
    # Rebuild from this job's own uploads even on retries. Never reuse an earlier portrait.
    try:
        def progress(step, message, *, preview_skin=None):
            set_job_state(job_id, status="running", step=step, message=message, previewSkinHex=preview_skin)

        result = flux_head.build_flux_head(work_dir, input_faces, progress)
        set_job_state(job_id, status="ready", step=3, message="Avatar ready", result=result)
        print(f"[head_worker] Completed head {job_id} in {result['timings']['totalSeconds']:.2f}s", flush=True)
    except PortraitError as exc:
        set_job_state(job_id, status="failed", errorCode=exc.code, message="Avatar build failed")
    except Exception:
        traceback.print_exc()
        set_job_state(job_id, status="failed", message="Avatar build failed")


def execute_garment_job(job_id: str, work_dir: Path, image_path: Path, filename_hint: str):
    try:
        work_dir.mkdir(parents=True, exist_ok=True)
        set_job_state(job_id, status="running", step=1, message="Normalizing the clothing photo")

        def report_cutout_ready():
            # Node can serve cutout.png while the worker fits both 3D garments.
            set_job_state(job_id, step=2, cutoutReady=True, message="Fitting the 3D garment")

        meta = generate_3d_garment_glb(
            src_image_path=image_path,
            work_dir=work_dir,
            filename_hint=filename_hint,
            on_cutout_ready=report_cutout_ready,
        )
        set_job_state(job_id, status="ready", step=3, message="Garment ready", result=meta)
        print(f"[head_worker] Completed 3D garment {job_id} in {meta['timings']['totalSeconds']:.2f}s", flush=True)
    except Exception:
        traceback.print_exc()
        set_job_state(job_id, status="failed", message="Garment 3D build failed")


@app.get("/health")
def health():
    return jsonify(ok=True, modelLoaded=model_loaded(), protocol=2, flux=flux_head.available())


@app.post("/jobs/<kind>")
def create_job(kind: str):
    if kind not in ("head", "garment"):
        return jsonify(error="Unknown job type"), 404
    try:
        job = jobs.submit(kind, request.get_json())
    except (ValueError, KeyError, TypeError, OSError):
        return jsonify(error="Invalid build request"), 400
    return jsonify(job), 202


@app.get("/jobs/<uuid:job_id>")
def get_job(job_id):
    job = jobs.get(str(job_id))
    if not job:
        return jsonify(error="Job not found"), 404
    return jsonify(job)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=7788)
    parser.add_argument("--preload", action="store_true", help="Load face models on startup")
    args = parser.parse_args()
    data_dir = ROOT / "server" / "data"
    data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    # A second process on another port must never claim or recover this worker's active job.
    with (data_dir / "worker.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.error("A Supergeil worker is already running for this checkout.")
        with make_server("127.0.0.1", args.port, app, threaded=True) as server:
            jobs = JobQueue(data_dir, execute_head_job, execute_garment_job)
            if args.preload:
                threading.Thread(target=preload, daemon=True).start()
            threading.Thread(target=jobs.run, daemon=True).start()
            print(f"[worker] Listening on http://127.0.0.1:{args.port}", flush=True)
            server.serve_forever()
