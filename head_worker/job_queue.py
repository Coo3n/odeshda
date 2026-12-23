"""One local build at a time. SQLite commits the claim before any pipeline can run."""

import json
from pathlib import Path
import re
import shutil
import sqlite3
import threading
import time
import traceback
from uuid import UUID

FACE_ROLES = {"front", "left", "right"}


class JobQueue:
    def __init__(self, data_dir: Path, head, garment):
        self.root = data_dir.resolve()
        self.handlers = {"head": head, "garment": garment}
        self.wake = threading.Event()
        self.lock = threading.Lock()
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        path = self.root / "worker-jobs.sqlite"
        self.db = sqlite3.connect(path, check_same_thread=False)
        path.chmod(0o600)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            PRAGMA secure_delete=ON;
            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY, kind TEXT, owner TEXT, status TEXT,
                updated REAL, state TEXT, inputs TEXT
            );
            CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);
        """)

    def _folder(self, kind, owner, job_id):
        if str(UUID(job_id)) != job_id:
            raise ValueError("Invalid job id")
        if kind == "head" and re.fullmatch(r"demo|[a-f0-9]{24}", owner):
            folder = self.root / "avatars" / owner / job_id
        elif kind == "garment" and owner == "":
            folder = self.root / "garments_3d" / job_id
        else:
            raise ValueError("Invalid job folder")
        if folder.resolve() != folder:
            raise ValueError("Invalid job folder")
        return folder

    def _arguments(self, kind, owner, job_id, inputs):
        """Check the exact files staged by Node, including after a restart."""
        folder = self._folder(kind, owner, job_id)

        def upload(name, stem, extensions):
            source = stem.parent / name
            if (source.suffix not in extensions or source != stem.with_suffix(source.suffix)
                    or source.resolve() != source or not source.is_file()):
                raise ValueError("Invalid upload")
            return source

        if kind == "head":
            faces = inputs["faces"]
            # Older queued requests can explicitly opt out of FLUX. Never run
            # those photos through a different model after an upgrade.
            if not isinstance(faces, dict) or set(faces) != FACE_ROLES or inputs.get("flux", True) is not True:
                raise ValueError("Expected three FLAME + FLUX views")
            paths = {role: str(upload(name, folder / "uploads" / f"raw_{role}", {".jpg", ".png"}))
                     for role, name in faces.items()}
            return job_id, folder, paths
        source = upload(inputs["image"], folder / "source", {".jpg", ".png", ".webp"})
        return job_id, folder, source, inputs["filename"]

    def _inputs(self, kind, owner, job_id, payload):
        """Store only relative names while queued, so a checkout can move."""
        folder = self._folder(kind, owner, job_id)
        if kind == "head":
            faces = payload["faces"]
            if Path(payload["userDir"]) != folder or not isinstance(faces, dict):
                raise ValueError("Invalid face upload")
            return {"flux": payload.get("flux", True),
                    "faces": {role: str(Path(path).relative_to(folder / "uploads"))
                              for role, path in faces.items()}}
        if Path(payload["workDir"]) != folder:
            raise ValueError("Invalid garment upload")
        path = Path(payload["imagePath"])
        return {"image": str(path.relative_to(folder)), "filename": Path(payload.get("filename") or path.name).name}

    def submit(self, kind, payload):
        job_id = payload["jobId"]
        if not isinstance(job_id, str):
            raise ValueError("Invalid job id")
        owner = Path(payload["userDir"]).parent.name if kind == "head" else ""
        with self.lock, self.db:
            row = self.db.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
            if row:
                if row["kind"] != kind or row["owner"] != owner:
                    raise ValueError("Job id in use")
                return json.loads(row["state"])
            inputs = self._inputs(kind, owner, job_id, payload)
            self._arguments(kind, owner, job_id, inputs)
            now = time.time()
            state = dict(jobId=job_id, kind=kind, status="queued", step=0, message="Waiting to start",
                         createdAt=now, updatedAt=now, result=None, error=None)
            if kind == "garment":
                state["cutoutReady"] = False
            self.db.execute("INSERT INTO jobs VALUES (?,?,?,?,?,?,?)",
                            (job_id, kind, owner, "queued", now, json.dumps(state), json.dumps(inputs)))
        self.wake.set()
        return state

    def get(self, job_id):
        with self.lock:
            row = self.db.execute("SELECT state FROM jobs WHERE id=?", (job_id,)).fetchone()
            return json.loads(row["state"]) if row else None

    def update(self, job_id, **changes):
        with self.lock, self.db:
            row = self.db.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
            if not row or row["status"] in ("failed", "ready"):
                return
            state = json.loads(row["state"])
            state.update(changes, updatedAt=time.time())
            # Never persist raw exceptions, upload names or absolute paths in status responses.
            state["error"] = None
            if state["result"]:
                state["result"] = {key: value for key, value in state["result"].items()
                                   if key in {"neckSkinHex", "timings", "category", "color", "fit", "material", "subType"}}
            self.db.execute("UPDATE jobs SET status=?, updated=?, state=? WHERE id=?",
                            (state["status"], state["updatedAt"], json.dumps(state), job_id))
        if state["status"] in ("failed", "ready"):
            self._clear_inputs(row)

    def _clear_inputs(self, row):
        # Only touch uploads belonging to this queue. Never scan legacy folders.
        try:
            folder = self._folder(row["kind"], row["owner"], row["id"])
            inputs = json.loads(row["inputs"])
            if row["kind"] == "head":
                uploads = folder / "uploads"
                if uploads.is_dir() and not uploads.is_symlink():
                    # Clear private intermediates even for jobs interrupted before an upgrade.
                    for stage in uploads.iterdir():
                        if stage.name.startswith(("flux-", "studio-")) and stage.is_dir() and not stage.is_symlink():
                            shutil.rmtree(stage)
                    for name in inputs["faces"].values():
                        (uploads / name).unlink(missing_ok=True)
                    uploads.rmdir()
            else:
                (folder / inputs["image"]).unlink(missing_ok=True)
            with self.lock, self.db:
                self.db.execute("UPDATE jobs SET inputs=NULL WHERE id=?", (row["id"],))
        except (ValueError, OSError):
            print("[worker] Could not clear uploads, will retry after restart.", flush=True)

    def recover(self):
        # A claimed build may have written partial output. Never run the same claim twice.
        with self.lock:
            rows = self.db.execute("SELECT * FROM jobs WHERE status != 'queued' AND inputs IS NOT NULL").fetchall()
        for row in rows:
            if row["status"] == "running":
                self.update(row["id"], status="failed", message="Build interrupted. Please upload again.",
                            errorCode="interrupted")
            else:
                self._clear_inputs(row)

    def expire_heads(self):
        """Allow one day to collect a finished head. Account copies live in the Node database."""
        with self.lock:
            rows = self.db.execute("""SELECT * FROM jobs WHERE kind='head' AND inputs IS NULL
                                      AND updated < ?""", (time.time() - 86400,)).fetchall()
        for row in rows:
            try:
                folder = self._folder("head", row["owner"], row["id"])
                for name in ("head.glb", "submitted", "selfie_front_normalized.png",
                             "selfie_left_normalized.png", "selfie_right_normalized.png"):
                    (folder / name).unlink(missing_ok=True)
                if folder.exists():
                    folder.rmdir()
                with self.lock, self.db:
                    self.db.execute("DELETE FROM jobs WHERE id=?", (row["id"],))
            except (OSError, ValueError):
                print("[worker] Could not expire a temporary head build.", flush=True)

    def run_next(self):
        with self.lock:
            row = self.db.execute("SELECT * FROM jobs WHERE status='queued' ORDER BY rowid LIMIT 1").fetchone()
        if not row:
            return False
        job_id = row["id"]
        self.update(job_id, status="running", message="Starting build")
        try:
            args = self._arguments(row["kind"], row["owner"], job_id, json.loads(row["inputs"]))
            self.handlers[row["kind"]](*args)
        except Exception:
            traceback.print_exc()
        # A handler that exited without a final status also counts as failed.
        self.update(job_id, status="failed", message="Build failed")
        return True

    def run(self):
        self.recover()
        next_cleanup = 0
        while True:
            self.wake.clear()
            if time.monotonic() >= next_cleanup:
                self.expire_heads()
                next_cleanup = time.monotonic() + 3600
            if not self.run_next():
                self.wake.wait(timeout=3600)
