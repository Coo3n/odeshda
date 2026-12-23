"""Build the plain garment shapes that the browser dresses with the user's own photos.

The website cuts a garment out of a photo and paints it onto one of these shapes
(web/src/studio/closet/photo/). The .glb files hold no texture. The JSON file says where each part of
a shape lies in its texture. All widths are half-widths, as a share of the texture's front block.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from trimesh.exchange.gltf import export_glb
from trimesh.visual.material import PBRMaterial

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from head_worker.garment_mesh import Draft
from head_worker.garment_pattern import measure, silhouette

DEMOS = ROOT / "web/public/demo-garments"
OUT = ROOT / "web/public/garment-templates"
# name: (demo cutout to take the proportions from, words for the pattern, overrides)
SHAPES = {
    "tee": ("fitted", "cotton tee", {"fit": "regular", "material": "cotton"}),
    "longsleeve": ("knit", "long sweater", {"material": "cotton"}),
    "hoodie": ("hoodie", "hoodie", {}),
    "tank": ("tank", "tank", {"fit": "regular"}),
    "jacket": ("knit", "jacket", {"material": "cotton", "fit": "regular"}),
    "trousers": ("denim", "jeans", {}),
    "shorts": ("denim", "denim shorts", {}),
    "skirt": ("skirt", "wool skirt", {}),
}
STEPS = 65


def main():
    specs = {}
    for name, (demo, words, overrides) in SHAPES.items():
        with Image.open(DEMOS / f"g-{demo}" / "cutout.png") as source:
            crop = silhouette(np.asarray(source.convert("RGBA")))
        pattern = measure(crop, words + ".png")
        for key, value in overrides.items():
            setattr(pattern, key, value)
        material = PBRMaterial(name=pattern.material, roughnessFactor=0.86, metallicFactor=0.0, doubleSided=True)
        folder = OUT / name
        folder.mkdir(parents=True, exist_ok=True)
        for gender in ("male", "female"):
            draft = Draft(pattern, gender, material)
            scene = draft.build(crop)
            (folder / f"garment_{gender}.glb").write_bytes(export_glb(scene, include_normals=True))
        width = crop.shape[1]
        rows = np.linspace(0, 1, STEPS)
        gap = getattr(draft, "leg_gap", np.zeros(crop.shape[0]))
        inside = np.interp(rows, np.linspace(0, 1, len(pattern.sleeve_inside)), pattern.sleeve_inside)

        def share(values):
            return np.round(np.asarray(values, float) / width, 4).tolist()

        specs[name] = {
            "category": pattern.category,
            "hood": bool(pattern.hood),
            "hem": round(float(pattern.hem), 3),
            "cuff": round(float(pattern.cuff), 3),
            "pit": 0.51 if pattern.hood else round(float(np.clip(pattern.split, 0.32, 0.48)), 3),
            "torso": share(pattern.span(rows)),
            "inside": share(inside),
            "outside": share(pattern.span(rows, True)),
            "gap": share(np.interp(rows, np.linspace(0, 1, len(gap)), gap)),
        }
        print(name, pattern.category, pattern.sub_type, pattern.fit, specs[name]["hem"], specs[name]["cuff"])
    target = ROOT / "web/src/studio/closet/photo/templates.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(specs) + "\n")


if __name__ == "__main__":
    main()
