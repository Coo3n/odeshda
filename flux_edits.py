"""Run one stage's views in the local MFLUX Python environment."""

import gc
import json
from pathlib import Path
import sys


def main():
    import mlx.core as mx
    from mflux.models.flux2.variants import Flux2KleinEdit

    # MFLUX 0.24 re-encodes the same text on every view. Cache only the
    # prompt tensors for this stage and release the 2 GB encoder before
    # starting the image passes, as the single-image low-RAM CLI does.
    class ViewEditor(Flux2KleinEdit):
        def prepare_prompts(self, prompts):
            self.encodings = {}
            for prompt in dict.fromkeys(prompts):
                encoded = super()._encode_prompt_pair(prompt=prompt, negative_prompt=" ", guidance=1.0)
                mx.eval(*(tensor for tensor in encoded if tensor is not None))
                self.encodings[prompt] = encoded
            self.text_encoder = None
            gc.collect()
            mx.clear_cache()

        def _encode_prompt_pair(self, *, prompt, negative_prompt, guidance):
            return self.encodings[prompt]

    batch = json.load(sys.stdin)
    mx.set_cache_limit(1000**3)
    model = ViewEditor(model_path=batch["weights"])
    model.prepare_prompts(edit["prompt"] for edit in batch["edits"])
    size = batch["size"]
    for edit in batch["edits"]:
        result = model.generate_image(
            seed=edit["seed"], prompt=edit["prompt"],
            image_paths=[Path(source) for source in edit["sources"]],
            width=size, height=size, num_inference_steps=4, guidance=1.0,
        )
        # Save only the pixels. A failed edit must never leave a partial
        # reference for the next run or the low-memory fallback.
        output = Path(edit["output"])
        temporary = output.with_suffix(".partial.png")
        result.image.save(temporary)
        temporary.replace(output)
        del result
        mx.clear_cache()


if __name__ == "__main__":
    main()
