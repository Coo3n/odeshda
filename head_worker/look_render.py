"""Draw a person wearing chosen garments with the local FLUX.2 Klein Edit model.

The server (server/src/lookRenderRoutes.ts) runs this script in the MFLUX environment
(models/normalizer-env) and sends one JSON request on stdin:

    {"weights": ".../flux2-klein-4b-q4", "output": ".../look.png", "angle": "front",
     "person": ".../me.jpg" | null, "garments": [{"slot": "tops", "kind": "flat", "path": "..."}],
     "width": 768, "height": 1024, "steps": 4, "seed": 7}

It prints "PROGRESS <0..1>" lines on stdout. Everything stays on this computer: the weights are
read from disk and Hugging Face runs offline. Importing this module loads no model, so the prompt
can be tested without MLX (test_look_render.py).
"""

import gc
import json
from pathlib import Path
import sys

SLOTS = ("outerwear", "tops", "bottoms", "shoes", "accessories")
ANGLES = {
    "front": "front view, facing the camera",
    "side": "side profile view, turned ninety degrees",
    "back": "back view, seen from behind",
}
GARMENT_NAMES = {
    "outerwear": "outerwear (jacket or coat)",
    "tops": "top",
    "bottoms": "bottoms (trousers, jeans or skirt)",
    "shoes": "shoes",
    "accessories": "accessories",
}
# Longest side of a reference image. Every reference adds image tokens, so large photos cost memory and time.
REFERENCE_SIDE = 768


def build_prompt(angle, garments, with_person):
    """English prompt for the edit. Images are numbered in the order they are passed to the model:
    the person photo first (when there is one), then the garments in slot order."""
    if angle not in ANGLES:
        raise ValueError(f"Unknown angle: {angle}")
    ordered = sorted(garments, key=lambda garment: SLOTS.index(garment["slot"]))
    if not ordered:
        raise ValueError("Choose at least one garment.")
    first = 2 if with_person else 1
    parts = []
    for index, garment in enumerate(ordered, start=first):
        name = GARMENT_NAMES[garment["slot"]]
        if garment.get("kind") == "worn":
            parts.append(f"the {name} worn in image {index} (take only the clothing, not that person)")
        else:
            parts.append(f"the {name} from image {index}")
    wearing = ", ".join(parts)
    keep = "keep the exact colors, prints, logos, fabric and cut of every garment"
    tail = f"full body from head to toe, studio photo, plain light background, soft even light, {ANGLES[angle]}"
    if with_person:
        return (f"The same person from image 1, same face, hair, skin tone, body shape and pose, "
                f"now wearing {wearing}; {keep}; {tail}.")
    return f"A fashion model shot of a person wearing {wearing}; {keep}; {tail}."


def ordered_sources(request):
    """Image paths in prompt order: person first, then garments in slot order."""
    garments = sorted(request["garments"], key=lambda garment: SLOTS.index(garment["slot"]))
    people = [request["person"]] if request.get("person") else []
    return [Path(path) for path in people + [garment["path"] for garment in garments]]


def report(share):
    print(f"PROGRESS {min(max(share, 0.0), 1.0):.3f}", flush=True)


def prepare_references(sources, folder):
    """Convert each upload to an RGB PNG no larger than REFERENCE_SIDE. Transparent cutouts go on white."""
    from PIL import Image, ImageOps

    prepared = []
    for index, source in enumerate(sources):
        with Image.open(source) as opened:
            image = ImageOps.exif_transpose(opened)
            image.thumbnail((REFERENCE_SIDE, REFERENCE_SIDE))
            if image.mode in ("RGBA", "LA", "P"):
                image = image.convert("RGBA")
                background = Image.new("RGB", image.size, "white")
                background.paste(image, mask=image.getchannel("A"))
                image = background
            else:
                image = image.convert("RGB")
            path = folder / f"ref_{index}.png"
            image.save(path)
            prepared.append(path)
    return prepared


def main():
    request = json.load(sys.stdin)
    prompt = build_prompt(request["angle"], request["garments"], bool(request.get("person")))
    output = Path(request["output"])
    report(0.02)
    references = prepare_references(ordered_sources(request), output.parent)

    import mlx.core as mx
    from mflux.models.flux2.variants import Flux2KleinEdit

    # Same memory handling as flux_edits.py: encode the one prompt, then release the 2 GB text encoder
    # before the image pass.
    class LookEditor(Flux2KleinEdit):
        def prepare_prompt(self, text):
            encoded = super()._encode_prompt_pair(prompt=text, negative_prompt=" ", guidance=1.0)
            mx.eval(*(tensor for tensor in encoded if tensor is not None))
            self.encoded = encoded
            self.text_encoder = None
            gc.collect()
            mx.clear_cache()

        def _encode_prompt_pair(self, *, prompt, negative_prompt, guidance):
            return self.encoded

    mx.set_cache_limit(1000**3)
    report(0.05)
    model = LookEditor(model_path=request["weights"])
    report(0.25)
    model.prepare_prompt(prompt)
    report(0.35)

    steps = int(request.get("steps", 4))

    class StepProgress:
        """Reports each denoising step when this MFLUX version offers in-loop callbacks."""
        def __init__(self):
            self.done = 0

        def call_in_loop(self, *_args, **_kwargs):
            self.done += 1
            report(0.35 + 0.55 * self.done / max(steps, 1))

    try:
        model.callbacks.register(StepProgress())
    except Exception:  # Older or newer MFLUX: only the coarse steps are reported.
        pass

    result = model.generate_image(
        seed=int(request.get("seed", 7)), prompt=prompt, image_paths=references,
        width=int(request["width"]), height=int(request["height"]), num_inference_steps=steps, guidance=1.0,
    )
    report(0.95)
    # Never leave a half-written picture where the server serves the result.
    temporary = output.with_suffix(".partial.png")
    result.image.save(temporary)
    temporary.replace(output)
    for path in references:
        path.unlink(missing_ok=True)
    del result
    mx.clear_cache()
    report(1.0)


if __name__ == "__main__":
    main()
