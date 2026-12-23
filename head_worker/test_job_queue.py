"""Offline restart, isolation and upload lifecycle tests. No models or photos needed."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

if __package__:
    from .job_queue import JobQueue
else:
    from job_queue import JobQueue


class JobQueueTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.calls = []
        self.queue = self.open_queue()

    def open_queue(self):
        def build(job_id, folder, *_):
            self.calls.append(job_id)
            (folder / "head.glb").write_bytes(b"finished")
            self.queue.update(job_id, step=3, status="ready", result={
                "neckSkinHex": "#abcdef", "headGlbPath": str(folder / "head.glb"),
            })

        jobs = JobQueue(self.root, build, build)
        self.addCleanup(jobs.db.close)
        return jobs

    def restart(self):
        self.queue.db.close()
        self.queue = self.open_queue()
        self.queue.recover()

    def head(self):
        job_id = str(uuid4())
        folder = self.root / "avatars" / "demo" / job_id
        uploads = folder / "uploads"
        uploads.mkdir(parents=True)
        faces = {}
        for role in ("front", "left", "right"):
            path = uploads / f"raw_{role}.jpg"
            path.write_bytes(b"photo")
            faces[role] = str(path)
        return {"jobId": job_id, "userDir": str(folder), "faces": faces}

    def garment(self):
        job_id = str(uuid4())
        folder = self.root / "garments_3d" / job_id
        folder.mkdir(parents=True)
        photo = folder / "source.png"
        photo.write_bytes(b"photo")
        return {"jobId": job_id, "workDir": str(folder), "imagePath": str(photo)}

    def test_flux_requires_three_views_and_survives_queue_restart(self):
        job = self.head()
        with self.assertRaises(ValueError):
            self.queue.submit("head", {**job, "faces": {"front": job["faces"]["front"]}})
        for disabled in (False, "false", 1):
            with self.assertRaises(ValueError):
                self.queue.submit("head", {**job, "flux": disabled})
        self.queue.submit("head", job)
        self.restart()
        build = Mock(wraps=self.queue.handlers["head"])
        with patch.dict(self.queue.handlers, head=build):
            self.assertTrue(self.queue.run_next())
        build.assert_called_once_with(job["jobId"], Path(job["userDir"]), job["faces"])
        self.assertFalse((Path(job["userDir"]) / "uploads").exists())

    def test_interrupted_flux_build_removes_its_private_guides(self):
        job = self.head()
        uploads = Path(job["userDir"]) / "uploads"
        self.queue.submit("head", job)
        self.queue.update(job["jobId"], status="running", step=2)
        guides = uploads / "flux-staged" / "views"
        guides.mkdir(parents=True)
        (guides / "front-generated.png").write_bytes(b"private")
        self.restart()
        self.assertFalse(uploads.exists())
        self.assertEqual(self.queue.get(job["jobId"])["errorCode"], "interrupted")

    def test_extra_views_are_rejected(self):
        job = self.head()
        for role in ("profile_left", "profile_right", "back"):
            path = Path(job["userDir"]) / "uploads" / f"raw_{role}.png"
            path.write_bytes(b"extra")
            job["faces"][role] = str(path)
            with self.assertRaises(ValueError):
                self.queue.submit("head", job)

    def test_interrupted_legacy_jobs_still_clear_private_files(self):
        job = self.head()
        uploads = Path(job["userDir"]) / "uploads"
        self.queue.submit("head", job)
        self.queue.update(job["jobId"], status="running")
        stage = uploads / "studio-temp"
        stage.mkdir()
        (stage / "surface.glb").write_bytes(b"private")
        self.restart()
        self.assertFalse(uploads.exists())
        self.assertEqual(self.queue.get(job["jobId"])["errorCode"], "interrupted")

    def test_duplicates_and_restarts_preserve_order_and_results(self):
        first, second = self.head(), self.head()
        with ThreadPoolExecutor(max_workers=8) as pool:
            states = list(pool.map(lambda _: self.queue.submit("head", first), range(12)))
        self.assertTrue(all(state == states[0] for state in states))
        self.queue.submit("head", second)
        self.restart()
        self.assertTrue(self.queue.run_next())
        self.restart()
        state = self.queue.submit("head", first)
        self.assertEqual(state["status"], "ready")
        self.assertEqual(state["result"], {"neckSkinHex": "#abcdef"})
        self.assertFalse(Path(first["faces"]["front"]).exists())
        self.assertTrue((Path(first["userDir"]) / "head.glb").exists())
        self.assertTrue(self.queue.run_next())
        self.assertFalse(self.queue.run_next())
        self.assertEqual(self.calls, [first["jobId"], second["jobId"]])

    def test_never_replay_claimed_garment_or_lose_its_cutout(self):
        payload = self.garment()
        job_id = payload["jobId"]
        self.queue.submit("garment", payload)
        cutout = Path(payload["workDir"]) / "cutout.png"
        cutout.write_bytes(b"cutout")
        self.queue.update(job_id, status="running", cutoutReady=True, step=2)
        self.restart()
        result = self.queue.get(job_id)
        self.assertEqual(result["status"], "failed")
        self.assertEqual(result["errorCode"], "interrupted")
        self.assertTrue(result["cutoutReady"])
        self.assertTrue(cutout.exists())
        self.assertFalse(Path(payload["imagePath"]).exists())
        self.assertFalse(self.queue.run_next())
        self.assertEqual(self.calls, [])

    def test_paths_must_belong_to_this_exact_upload(self):
        one, two = self.head(), self.head()
        with self.assertRaises(ValueError):
            self.queue.submit("head", {**one, "faces": two["faces"]})
        with self.assertRaises(ValueError):
            self.queue.submit("head", {**one, "jobId": "../escape"})
        front = Path(one["faces"]["front"])
        front.unlink()
        front.symlink_to(two["faces"]["front"])
        with self.assertRaises(ValueError):
            self.queue.submit("head", one)
        self.assertIsNone(self.queue.get(one["jobId"]))

    def test_failure_redacts_exceptions_and_cannot_be_overwritten(self):
        payload = self.head()
        job_id = payload["jobId"]
        self.queue.submit("head", payload)
        self.queue.update(job_id, status="failed", error="Private path", errorCode="no_face")
        self.queue.update(job_id, status="ready", message="late callback")
        self.restart()
        result = self.queue.get(job_id)
        self.assertEqual(result["status"], "failed")
        self.assertEqual(result["errorCode"], "no_face")
        self.assertIsNone(result["error"])
        self.assertFalse(Path(payload["faces"]["front"]).exists())

    def test_expiry_only_removes_queue_owned_head_files(self):
        old = self.head()
        payload = self.head()
        self.queue.submit("head", payload)
        self.queue.run_next()
        with patch("time.time", return_value=self.queue.get(payload["jobId"])["updatedAt"] + 86401):
            self.queue.expire_heads()
        self.assertIsNone(self.queue.get(payload["jobId"]))
        self.assertFalse(Path(payload["userDir"]).exists())
        self.assertTrue(Path(old["faces"]["front"]).exists())


if __name__ == "__main__":
    unittest.main()
