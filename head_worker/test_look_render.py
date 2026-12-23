"""Check the look-render prompt and image order without MLX or the weights."""

from pathlib import Path
import unittest

if __package__:
    from . import look_render
else:
    import look_render


class LookPromptTests(unittest.TestCase):
    garments = [
        {"slot": "shoes", "kind": "flat", "path": "shoes.png"},
        {"slot": "tops", "kind": "worn", "path": "tops.png"},
        {"slot": "outerwear", "kind": "flat", "path": "outerwear.png"},
    ]

    def test_person_is_image_one_and_garments_follow_in_slot_order(self):
        prompt = look_render.build_prompt("front", self.garments, with_person=True)
        self.assertTrue(prompt.startswith("The same person from image 1, same face"))
        self.assertLess(prompt.index("outerwear (jacket or coat) from image 2"), prompt.index("image 3"))
        self.assertIn("the top worn in image 3 (take only the clothing, not that person)", prompt)
        self.assertIn("the shoes from image 4", prompt)
        self.assertIn("plain light background", prompt)
        self.assertTrue(prompt.endswith("front view, facing the camera."))

    def test_without_a_person_the_garments_start_at_image_one(self):
        prompt = look_render.build_prompt("back", self.garments[:1], with_person=False)
        self.assertTrue(prompt.startswith("A fashion model shot of a person wearing the shoes from image 1"))
        self.assertNotIn("image 2", prompt)
        self.assertIn("back view, seen from behind", prompt)

    def test_side_angle_and_rejections(self):
        self.assertIn("side profile view", look_render.build_prompt("side", self.garments, with_person=False))
        with self.assertRaises(ValueError):
            look_render.build_prompt("top", self.garments, with_person=True)
        with self.assertRaises(ValueError):
            look_render.build_prompt("front", [], with_person=True)

    def test_sources_match_the_prompt_numbering(self):
        request = {"person": "me.jpg", "garments": self.garments}
        self.assertEqual(look_render.ordered_sources(request),
                         [Path("me.jpg"), Path("outerwear.png"), Path("tops.png"), Path("shoes.png")])
        self.assertEqual(look_render.ordered_sources({"person": None, "garments": self.garments[:1]}),
                         [Path("shoes.png")])


if __name__ == "__main__":
    unittest.main()
