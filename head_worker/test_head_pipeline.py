"""Exercise the worker API without personal photos or model weights."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from uuid import uuid4

from PIL import Image

if __package__:
    from . import service
else:
    import service


class HeadTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)

    def submit(self):
        job_id = str(uuid4())
        root = self.folder.resolve()
        folder = root / "avatars" / "demo" / job_id
        uploads = folder / "uploads"
        uploads.mkdir(parents=True)
        Image.new("RGB", (200, 200)).save(folder / "selfie_front_normalized.png")
        faces = {}
        for angle in ("front", "left", "right"):
            photo = uploads / f"raw_{angle}.jpg"
            photo.write_bytes(b"invalid")
            faces[angle] = str(photo)
        queue = service.JobQueue(root, service.execute_head_job, service.execute_garment_job)
        self.addCleanup(queue.db.close)
        payload = {"jobId": job_id, "userDir": str(folder), "faces": faces}
        with patch.object(service, "jobs", queue, create=True), service.app.test_client() as client:
            response = client.post("/jobs/head", json=payload)
            self.assertEqual(response.status_code, 202)
            self.assertTrue(queue.run_next())
            state = client.get(f"/jobs/{job_id}").get_json()
        self.assertEqual(state["status"], "failed")
        self.assertIsNone(state["error"])
        self.assertNotIn(str(root), str(state))
        self.assertFalse(uploads.exists())
        self.assertFalse((folder / "head.glb").exists())
        return state["errorCode"]

    @patch.object(service.flux_head, "available", return_value=True)
    def test_bad_photo_never_reuses_an_existing_preview(self, _available):
        self.assertEqual(self.submit(), "invalid_photo")

    @patch.object(service.flux_head, "available", return_value=False)
    def test_missing_models_never_fall_back_to_another_builder(self, _available):
        with service.app.test_client() as client:
            health = client.get("/health").get_json()
            self.assertFalse(health["flux"])
            self.assertNotIn("studio", health)
        self.assertEqual(self.submit(), "flux_missing")
