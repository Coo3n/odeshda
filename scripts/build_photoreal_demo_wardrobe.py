"""Rebuild both mannequin fits from the checked-in demo cutouts, entirely offline."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from head_worker.garment_pipeline import generate_3d_garment_glb

SPECS = {
    "hoodie": "blue printed hoodie",
    "trouser": "wide ecru wool trousers",
    "leather": "cropped leather jacket",
    "denim": "washed indigo jeans",
    "fitted": "fitted black tee",
    "oversized": "oversized black tee",
    "coat": "camel wool coat",
    "knit": "charcoal knit sweater",
    "tank": "ivory rib tank",
    "blazer": "black blazer",
    "shirt": "oxford shirt",
    "skirt": "pleated wool skirt",
}

if __name__ == "__main__":
    for key in sys.argv[1:] or SPECS:
        directory = ROOT / "web/public/demo-garments" / f"g-{key}"
        meta = generate_3d_garment_glb(directory / "cutout.png", directory, filename_hint=SPECS[key])
        print(
            key,
            meta["category"],
            meta["color"],
            meta["subType"],
            meta["fit"],
            meta["timings"]["totalSeconds"],
        )
