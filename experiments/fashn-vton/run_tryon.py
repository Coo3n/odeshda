"""Run one FASHN VTON try-on and print how long it took on this machine.

Run it from this folder:

    .venv/bin/python run_tryon.py
    .venv/bin/python run_tryon.py --person me.jpg --garment shirt.jpg --category tops

Without arguments it uses the two example pictures that ship with FASHN VTON.
The dressed picture is saved in the outputs/ folder.
"""

import argparse
import resource
import time
from pathlib import Path

import torch
from fashn_vton import TryOnPipeline
from PIL import Image

EXPERIMENT_DIR = Path(__file__).resolve().parent
WEIGHTS_DIR = EXPERIMENT_DIR / "weights"
OUTPUTS_DIR = EXPERIMENT_DIR / "outputs"
EXAMPLES_DIR = EXPERIMENT_DIR / "vendor" / "fashn-vton-1.5" / "examples" / "data"

BYTES_PER_GB = 1024**3


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run one try-on and time it.")
    parser.add_argument(
        "--person",
        type=Path,
        default=EXAMPLES_DIR / "model.webp",
        help="Picture of the person to dress.",
    )
    parser.add_argument(
        "--garment",
        type=Path,
        default=EXAMPLES_DIR / "garment.webp",
        help="Picture of the garment.",
    )
    parser.add_argument("--category", choices=["tops", "bottoms", "one-pieces"], default="tops")
    parser.add_argument(
        "--garment-photo-type",
        choices=["model", "flat-lay"],
        default="model",
        help='"model" if someone wears the garment in the picture, "flat-lay" for a product shot.',
    )
    parser.add_argument(
        "--steps",
        type=int,
        default=30,
        help="Sampling steps. FASHN recommends 20 (fast), 30 (balanced) or 50 (quality).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=OUTPUTS_DIR / "tryon.png",
        help="Where to save the dressed picture.",
    )
    return parser.parse_args()


def peak_ram_gb_on_macos() -> float:
    # macOS reports ru_maxrss in bytes. Linux reports kilobytes, so this number
    # would be wrong there. This experiment only targets the Mac.
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / BYTES_PER_GB


def main() -> None:
    args = parse_args()

    load_start = time.perf_counter()
    pipeline = TryOnPipeline(weights_dir=str(WEIGHTS_DIR))
    load_seconds = time.perf_counter() - load_start

    person = Image.open(args.person).convert("RGB")
    garment = Image.open(args.garment).convert("RGB")

    tryon_start = time.perf_counter()
    result = pipeline(
        person_image=person,
        garment_image=garment,
        category=args.category,
        garment_photo_type=args.garment_photo_type,
        num_timesteps=args.steps,
    )
    tryon_seconds = time.perf_counter() - tryon_start

    args.output.parent.mkdir(parents=True, exist_ok=True)
    result.images[0].save(args.output)

    print()
    print(f"Device:             {pipeline.device} ({pipeline.inference_dtype})")
    print(f"Steps:              {args.steps}")
    print(f"Loading the models: {load_seconds:.1f} s (once per start)")
    print(f"One try-on:         {tryon_seconds:.1f} s")
    print(f"Peak RAM:           {peak_ram_gb_on_macos():.1f} GB")
    if pipeline.device.type == "mps":
        gpu_gb = torch.mps.driver_allocated_memory() / BYTES_PER_GB
        print(f"GPU memory held:    {gpu_gb:.1f} GB (at the end of the run)")
    print(f"Saved:              {args.output}")


if __name__ == "__main__":
    main()
