# Experiment: FASHN VTON 1.5 on the Mac

This folder is a trial, not part of the app. It answers one question:
can [FASHN VTON 1.5](https://github.com/fashn-AI/fashn-vton-1.5) run on our M5 Mac, and how long does one try-on take?

FASHN VTON is a 2D virtual try-on model. It takes a picture of a person and a
picture of a garment, and it returns a new picture of the person wearing the garment.
The result is a flat picture (576 x 864 pixels). It is not a 3D garment.

## Result

Measured on 2026-12-05 on the Apple M5 (10 GPU cores, 32 GB), with the two example
pictures that ship with FASHN VTON.

| What | Value |
|---|---|
| One try-on, 30 steps (FASHN's "balanced" setting) | 111.7 s |
| One try-on, 20 steps (FASHN's "fast" setting) | 74.0 s |
| Time per step | about 3.4 s |
| Loading the models | 3 to 5 s, once per start |
| Peak RAM | 5.9 GB |
| GPU memory held at the end | 4.1 GB |
| Device | Apple GPU (`mps`), 16-bit floats |

Both pictures looked correct: the garment and its logo were transferred, and the
pose, face and background were kept. We saw no visible difference between the
20-step and the 30-step picture.

Not tested yet:

- a picture of our mannequin as the person
- a product photo without a person (`--garment-photo-type flat-lay`)
- bottoms and one-pieces

## How to run

From this folder:

```bash
.venv/bin/python run_tryon.py
```

With your own pictures:

```bash
.venv/bin/python run_tryon.py --person me.jpg --garment shirt.jpg --category tops
```

The dressed picture is saved in `outputs/`. Run `.venv/bin/python run_tryon.py --help` for all options.

## How this was set up

The folders `vendor/`, `.venv/`, `weights/` and `outputs/` are not in git.
These commands create them again. Run them from this folder.

```bash
git clone https://github.com/fashn-AI/fashn-vton-1.5.git vendor/fashn-vton-1.5
git -C vendor/fashn-vton-1.5 checkout 7c0f10af3f91ad4048fe9729c470a13ef905d25a
git -C vendor/fashn-vton-1.5 apply "$PWD/mac-mps-support.patch"
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -e vendor/fashn-vton-1.5
.venv/bin/python vendor/fashn-vton-1.5/scripts/download_weights.py --weights-dir ./weights
```

The download is about 2.1 GB into `weights/`. A further 256 MB (the body-parsing
model) goes into the shared Hugging Face cache in `~/.cache/huggingface`.

## Files

| File | Purpose |
|---|---|
| `run_tryon.py` | Runs one try-on and prints the timings. |
| `mac-mps-support.patch` | Makes FASHN VTON use the Apple GPU. See below. |

## About the Mac patch

FASHN VTON does not support the Apple GPU officially. `mac-mps-support.patch` is
the content of [pull request 6](https://github.com/fashn-AI/fashn-vton-1.5/pull/6)
in the FASHN repository. On 2026-12-05 that pull request was still open and not
reviewed by the FASHN team. We read the patch before using it: it only selects
the Apple GPU, switches to 16-bit floats and caches one table of positions.

If FASHN merges the pull request, delete the patch and the `git apply` line above.

## Licences

- FASHN VTON 1.5 code and weights: Apache-2.0.
- The body-parsing model (`fashn-human-parser`) has a different licence. Its README
  says it inherits the NVIDIA licence of SegFormer. Check that licence before any
  commercial use. The try-on pipeline always uses this model.
