# Inspect a FLAME + FLUX build

For normal use, follow the [installation and capture guide](../head_worker/README.md#flame--flux) and choose **Build avatar**. Use these commands for a closer look at each stage. Run from the repository root. Set `photos` to a folder containing a front view and two turns, named for the direction the face points in each image.

Use a fresh private output folder per person. The command-line tools keep intermediates so you can inspect them. The app removes them when the job finishes.

## Fit the shape and hair

```sh
photos="$HOME/Pictures/portraits"
out="$(mktemp -d)"
py=.venv/bin/python
"$py" head_pipeline.py build "$photos/front.jpg" "$photos/left.jpg" "$photos/right.jpg" \
  --hair photo --blend-seams -o "$out/base.glb"
```

The original landmarks guide the FLAME fit. The fitted cameras project each photo’s hair mask onto the head. If fewer than two views show enough hair, the fit proceeds without a separate hair mesh.

## Generate three reference views

```sh
"$py" head_imagegen.py "$out/base.glb" --guides "$out/views" \
  --photos "$photos/front.jpg" "$photos/left.jpg" "$photos/right.jpg" \
  -o "$out/edited.glb" --preview "$out/preview.png"
```

Inspect the 512 × 512 images under `views/`. FLUX refines the lighting and edges. The visible hair supplies the shape and colour. On Macs with at least 16 GB of memory, the scripts can batch several edits. For smaller machines or an unfinished batch, MFLUX runs a low-memory command with the same weights.

## Match the front

```sh
front="$out/views/front-generated.png"
left="$out/views/left-generated.png"
right="$out/views/right-generated.png"
"$py" head_front_match.py "$out/edited.glb" "$front" --sides "$left" "$right" -o "$out/matched.glb"
cat "$out/matched-metrics.json"
```

The script maps the reference colours onto the fitted depth and saves the front camera. If `refineHair` is false, **matched.glb** is the final head. Otherwise, follow the next step.

## Refine loose hair

```sh
"$py" head_side_refine.py "$out/matched.glb" --sides "$left" "$right" -o "$out/sides.glb"
"$py" head_hair_detail.py "$out/sides.glb" --guides "$out/detail" \
  --style-views "$left" "$right" "$front" -o "$out/final.glb"
```

The side views guide hair depth and colour. Three further edits estimate the profiles and back. Inspect the front comparison and the turned views for changes to the hairline, face edges and neck. Open **final.glb** with **Edit avatar → Open .glb**. Restore the previous head to end the preview.
