"""Pixel coverage and depth ordering for the offline FLUX guide renderer."""

from types import SimpleNamespace
import unittest

import numpy as np
from PIL import Image

from head_render import BACKGROUND, SIZE, Camera, rasterize, render


CAMERA = Camera(np.zeros(3), np.eye(3), 1, (0, 0))


def mesh(vertices, faces):
    vertices = np.asarray(vertices, dtype=float)
    colors = np.tile([255, 0, 0], (len(vertices), 1))
    return SimpleNamespace(vertices=vertices, faces=np.asarray(faces),
                           vertex_normals=np.tile([0., 0., -1.], (len(vertices), 1)),
                           visual=SimpleNamespace(kind="vertex", vertex_colors=colors))


class HeadRenderTests(unittest.TestCase):
    def test_mask_is_applied_before_depth_and_equal_depth_keeps_first_face(self):
        triangles = [[(0, 0, z), (2, 0, z), (0, -2, z)] for z in (1, 1, 2)]
        head = mesh(np.reshape(triangles, (-1, 3)), np.arange(9).reshape(3, 3))
        pixels = np.array([[[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 0]]], np.uint8)
        head.visual = SimpleNamespace(
            kind="texture", uv=np.repeat([[1/6, .5], [.5, .5], [5/6, .5]], 3, axis=0),
            material=SimpleNamespace(baseColorTexture=Image.fromarray(pixels), alphaMode="MASK", alphaCutoff=.49),
        )
        depth, owners, image = render(head, None, CAMERA, color=True)
        self.assertEqual(depth[0, 0], 1)
        self.assertEqual(owners.sum(), 3)
        np.testing.assert_array_equal(image[0, 0], [173, 0, 0])
        np.testing.assert_array_equal(image[1, 1], BACKGROUND)
        # Depth-only passes measure the complete surface, including masked pixels.
        self.assertEqual(render(head, None, CAMERA)[0][0, 0], 2)

    def test_visible_vertex_colors_and_depth_are_interpolated_at_pixel_centres(self):
        head = mesh([(0, 0, 0), (2.5, 0, 2), (0, -2.5, 3)], [[0, 1, 2]])
        head.visual.vertex_colors = np.eye(3)*255
        depth, owners, image = render(head, None, CAMERA, color=True)
        self.assertAlmostEqual(depth[0, 0], 1)
        np.testing.assert_array_equal(image[0, 0], [104, 35, 35])
        self.assertEqual(owners[0, 0], 1)

    def test_one_clipped_triangle_can_cross_batches_and_occlude_another_part(self):
        head = mesh([(-2, 2, 1), (2*SIZE+4, 2, 1), (-2, -2*SIZE-4, 1)], [[0, 1, 2]])
        hair = mesh([(0, 0, 0), (5, 0, 0), (0, -5, 0)], [[0, 1, 2]])
        depth, owners, _ = render(head, hair, CAMERA)
        np.testing.assert_allclose(depth, 1)
        self.assertTrue((owners == 1).all())
        hair.vertices[:, 2] = 2
        rasterize(hair, CAMERA, depth, owners, 2)
        self.assertEqual(owners[0, 0], 2)
        self.assertEqual(owners[-1, -1], 1)

    def test_empty_offscreen_and_degenerate_faces_leave_buffers_untouched(self):
        head = mesh([(-4, 2, 1), (-3, 1, 1), (-1, 2, 1), (3, -3, 1), (1, -1, 1)],
                    [[0, 1, 2], [3, 4, 3]])
        depth, owners, _ = render(head, None, CAMERA)
        self.assertTrue(np.isneginf(depth).all())
        self.assertFalse(owners.any())
        head.faces = head.faces[:0]
        rasterize(head, CAMERA, depth, owners, 1)
        self.assertFalse(owners.any())
