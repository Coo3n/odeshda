"""Offline regression checks for cutout recognition, pattern drafting and GLB export."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import trimesh
from PIL import Image

if __package__:
    from .garment_pattern import measure, silhouette
    from .garment_pipeline import generate_3d_garment_glb, remove_background
else:
    from garment_pattern import measure, silhouette
    from garment_pipeline import generate_3d_garment_glb, remove_background

DEMOS = Path(__file__).resolve().parents[1] / "web/public/demo-garments"


def demo_path(key):
    return DEMOS / f"g-{key}" / "cutout.png"


class GarmentTests(unittest.TestCase):
    def test_generic_camera_filenames(self):
        for kind, names in (
            ("bottoms", "denim trouser skirt"),
            ("outerwear", "blazer leather coat"),
            ("tops", "tank hoodie fitted oversized knit shirt"),
        ):
            for key in names.split():
                with self.subTest(key=key):
                    with Image.open(demo_path(key)) as source:
                        p = measure(silhouette(np.asarray(source)), "IMG_1031.png")
                    self.assertEqual(p.category, kind)
                    if key in ("fitted", "oversized"):
                        self.assertEqual(p.fit, key)
                    if key == "leather":
                        self.assertEqual(p.fit, "cropped")
                    if key == "hoodie":
                        self.assertTrue(p.hood)

    def test_studio_cutout_preserves_white_print(self):
        image = np.full((120, 100, 3), 255, np.uint8)
        image[20:100, 18:80] = [70, 90, 160]
        image[40:58, 45:65] = 255
        mask = remove_background(image)
        self.assertTrue(mask[44, 52])
        self.assertFalse(mask[0, 0])

    def test_no_visible_garment(self):
        with self.assertRaisesRegex(ValueError, "no visible garment"):
            silhouette(np.zeros((96, 96, 4), np.uint8))

    def test_handoff_and_print(self):
        with TemporaryDirectory() as work:
            folder = Path(work)
            cutouts = []

            def preview():
                self.assertFalse((folder / "garment_male.glb").exists())
                cutouts.append((folder / "cutout.png").is_file())

            meta = generate_3d_garment_glb(demo_path("hoodie"), folder, "hoodie.png", on_cutout_ready=preview)
            self.assertEqual(cutouts, [True])
            self.assertEqual(meta["material"], "fleece")
            meshes = []
            for gender in ("male", "female"):
                scene = trimesh.load(meta[f"{gender}GlbPath"], process=False)
                self.assertEqual(set(scene.geometry), {"bodice", "hood", "sleeve_left", "sleeve_right"})
                body = scene.geometry["bodice"]
                meshes.append(body.vertices)
                atlas = np.asarray(body.visual.material.baseColorTexture)
                yellow = (atlas[:, :, 0] > 200) & (atlas[:, :, 1] > 185) & (atlas[:, :, 2] < 100)
                self.assertGreater(yellow.mean(), 0.015)
                self.assertFalse(yellow[:, int(0.76 * atlas.shape[1]) :].any())
            self.assertFalse(np.array_equal(*meshes))

    def test_all_shipped_fits_have_valid_panels(self):
        for cutout in DEMOS.glob("*/cutout.png"):
            for gender in ("male", "female"):
                path = cutout.with_name(f"garment_{gender}.glb")
                with self.subTest(path=path):
                    scene = trimesh.load(path, process=False)
                    for panel in scene.geometry.values():
                        self.assertTrue(np.all(np.isfinite(panel.vertices)))
                        self.assertTrue(np.all(panel.area_faces > 0))
                        self.assertTrue(np.all((panel.visual.uv >= 0) & (panel.visual.uv <= 1)))
                        self.assertIsNotNone(panel.visual.material.normalTexture)
                    if "sleeve_left" in scene.geometry:
                        # Both sleeve caps were cut from the torso's armholes.
                        torso = set(map(tuple, scene.geometry["bodice"].vertices))
                        for arm in ("sleeve_left", "sleeve_right"):
                            self.assertGreaterEqual(
                                len(torso.intersection(map(tuple, scene.geometry[arm].vertices))), 48
                            )

    def test_layered_necklines_and_tapered_sleeves(self):
        for gender in ("male", "female"):
            hoodie, jacket = (
                trimesh.load(demo_path(key).with_name(f"garment_{gender}.glb"), process=False).geometry
                for key in ("hoodie", "leather")
            )
            hood = hoodie["hood"].vertices
            # The back falls down the shoulder blades. The lining stays above the print.
            self.assertLess(hood[hood[:, 2] < -0.1, 1].min(), 1.35)
            self.assertGreater(hood[hood[:, 2] > 0.1, 1].min(), 1.42)
            body = jacket["bodice"].vertices
            neck = body[(abs(body[:, 0]) < 0.01) & (body[:, 2] > 0.105)]
            self.assertLess(neck[:, 1].max(), 1.42)
            for name in ("sleeve_left", "sleeve_right"):
                sleeve = jacket[name].vertices
                wrist = sleeve[sleeve[:, 1] < sleeve[:, 1].min() + 0.01]
                self.assertLess(np.ptp(wrist[:, 0]), 0.084)
                self.assertLess(sleeve[:, 1].min(), hoodie[name].bounds[0, 1])

    def test_cut_affects_lengths_and_widths(self):
        for gender in ("male", "female"):

            def load(key, gender=gender):
                return trimesh.load(demo_path(key).with_name(f"garment_{gender}.glb"), process=False).geometry

            fitted, wide, jacket = (load(k) for k in ("fitted", "oversized", "leather"))
            self.assertGreater(wide["bodice"].extents[0], fitted["bodice"].extents[0] + 0.03)
            self.assertGreater(wide["bodice"].extents[1], fitted["bodice"].extents[1] + 0.07)
            self.assertLess(jacket["bodice"].extents[1], fitted["bodice"].extents[1] - 0.04)
            self.assertEqual(set(load("trouser")), {"waistband", "leg_left", "leg_right"})
            self.assertEqual(set(load("tank")), {"bodice"})
            self.assertEqual(set(load("skirt")), {"skirt"})
            self.assertLess(
                jacket["bodice"].visual.material.roughnessFactor,
                fitted["bodice"].visual.material.roughnessFactor,
            )


if __name__ == "__main__":
    unittest.main()
