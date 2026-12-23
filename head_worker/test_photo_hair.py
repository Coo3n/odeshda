"""Use synthetic silhouettes and colours so these tests need no personal photos."""

from importlib.util import find_spec
import unittest

import numpy as np
from scipy.spatial.transform import Rotation
import trimesh

from head_front_match import compact_depth, needs_hair_refinement
import head_hair_detail
import head_imagegen
from head_render import Camera, SIZE


class PhotoHairTests(unittest.TestCase):
    def test_prompts_leave_hair_style_and_colour_to_the_reference(self):
        for prompt in (head_imagegen.PROMPT, head_hair_detail.PROMPT + head_hair_detail.BACK_PROMPT):
            self.assertNotRegex(prompt.lower(), r'curl|chestnut|brown|woman|long hair')
            self.assertIn('hairline', prompt)
            self.assertIn('scalp', prompt)

    def test_only_hair_beside_both_jaws_needs_the_extra_volume_pass(self):
        masks = np.zeros((6, SIZE, SIZE), np.float32)
        masks[3, 100:340, 150:360] = 1
        self.assertFalse(needs_hair_refinement(masks))
        masks[1, 50:100, 145:365] = 1
        self.assertFalse(needs_hair_refinement(masks))
        masks[1, 230:400, 90:145] = 1
        self.assertFalse(needs_hair_refinement(masks))
        masks[1, 230:400, 365:420] = 1
        self.assertTrue(needs_hair_refinement(masks))

    def test_bare_scalp_keeps_skin_and_a_closed_neck(self):
        masks = np.zeros((6, SIZE, SIZE), np.float32)
        masks[3, 100:340, 150:360] = 1
        masks[2, 340:440, 190:320] = 1
        alpha = masks[2]+masks[3]
        landmarks = np.zeros((468, 2))
        landmarks[[10, 1, 152, 234, 454]] = [(255, 100), (255, 230), (255, 340), (145, 215), (365, 215)]
        rgb = np.full((SIZE, SIZE, 3), [181, 120, 102], np.uint8)
        front, back, rear = compact_depth(.09*alpha, -.08*alpha, masks, alpha, rgb,
                                          landmarks, 1300, np.zeros_like(alpha, bool))
        self.assertTrue(np.all(back < front))
        self.assertTrue(np.isfinite(rear).all())
        self.assertGreater(rear[100, 255, 0], 150)

    @unittest.skipUnless(find_spec('skimage'), 'optional FLUX mesh dependency')
    def test_changed_photos_change_both_hair_shape_and_colour(self):
        head = trimesh.creation.icosphere(radius=.03)
        y, x = np.indices((SIZE, SIZE))
        empty = np.zeros((SIZE, SIZE), np.float32)

        def guides(radius, rgb):
            mask = ((x-256)**2+(y-173)**2 < radius**2).astype(np.float32)
            image = np.full((SIZE, SIZE, 3), rgb, np.uint8)
            return [head_imagegen.Guide(
                Camera(np.zeros(3), Rotation.from_euler('y', angle, degrees=True).as_matrix(), 1000),
                image, mask, empty, np.full_like(empty, -np.inf), None, None,
            ) for angle in (0, -35, 35)]

        widths = []
        for radius, color, channel in [(27, [160, 50, 20], 0), (46, [20, 50, 160], 2)]:
            views = guides(radius, color)
            hair = head_imagegen.visible_hair_hull(views)
            self.assertTrue(head_imagegen.bake_hair(head, hair, views))
            widths.append(hair.extents[0])
            self.assertEqual(hair.visual.vertex_colors[:, :3].mean(axis=0).argmax(), channel)
        self.assertGreater(widths[1], 1.4*widths[0])
        self.assertIsNone(head_imagegen.visible_hair_hull(guides(0, [0, 0, 0])))
