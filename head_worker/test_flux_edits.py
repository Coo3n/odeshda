"""Exercise the local model handoff without loading the weights."""

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import normalization


class FluxEditTests(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.views = [([self.folder / "render.png", self.folder / "style.png"],
                       self.folder / f"{index}.png", prompt, 64 + index)
                      for index, prompt in enumerate(["profile", "profile", "back"])]

    def test_batch_keeps_view_order_and_retries_only_unfinished_edits(self):
        def editor(command, **options):
            self.assertEqual(command[1].name, "flux_edits.py")
            self.assertEqual(options["env"]["HF_HUB_OFFLINE"], "1")
            request = json.loads(options["input"])
            self.assertEqual(request["size"], 512)
            edits = request["edits"]
            for entry, (sources, _, prompt, seed) in zip(edits, self.views, strict=True):
                self.assertEqual(entry["sources"], list(map(str, sources)))
                self.assertEqual((entry["prompt"], entry["seed"]), (prompt, seed))
            for entry in edits[:2]:
                Path(entry["output"]).write_bytes(b"edited")
            raise subprocess.CalledProcessError(1, command)

        self.views[2][1].write_bytes(b"stale")
        with (patch.object(normalization.os, "sysconf", side_effect=[2**20, 2**14]),
              patch.object(normalization.subprocess, "run", side_effect=editor) as run,
              patch.object(normalization, "edit_image") as fallback):
            normalization.edit_views(self.views)
        run.assert_called_once()
        fallback.assert_called_once_with(*self.views[2][:3], seed=66)
        for _, output, _, _ in self.views[:2]:
            self.assertEqual(output.read_bytes(), b"edited")
        self.assertFalse(any(self.folder.glob(".edits-*")))

    def test_low_memory_and_single_view_keep_the_existing_cli(self):
        for views in (self.views[:1], self.views):
            with (patch.object(normalization.os, "sysconf", side_effect=[2**20, 2**13]),
                  patch.object(normalization.subprocess, "run") as run,
                  patch.object(normalization, "edit_image") as single):
                normalization.edit_views(views)
                run.assert_not_called()
                self.assertEqual(single.call_count, len(views))
