"""Normalize portrait lighting or build a textured FLAME head from the command line."""

import argparse
import os
from pathlib import Path
import sys

os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parent / "models" / "matplotlib"))

import normalization
from reconstruction import (
    FLAME_NAME, PreviewError, detect_photos, find_flame, fit_head, load_flame,
    read_photo, textured_head,
)


def require_editor():
    if not normalization.available():
        raise PreviewError("The local FLUX editor is missing. See docs/head-scripts.md for model setup.")


def prepare_output(output, suffix, inputs, overwrite):
    if output.suffix.lower() != suffix:
        raise PreviewError(f"The output filename must end in {suffix}.")
    if output.exists():
        if not output.is_file():
            raise PreviewError(f"{output} is not a file.")
        if not overwrite:
            raise PreviewError(f"{output} already exists. Use --overwrite or choose a new output path.")
        if any(source.exists() and output.samefile(source) for source in inputs):
            raise PreviewError("Choose a different output path to keep the input files.")
    output.parent.mkdir(parents=True, exist_ok=True)


def normalize_photo(args):
    require_editor()
    prepare_output(args.output, ".png", [args.photo], args.overwrite)
    print(f"Normalizing {args.photo.name} with local FLUX…", flush=True)
    _, image = normalization.normalize_portrait(args.photo)
    with args.output.open("wb" if args.overwrite else "xb") as output:
        image.save(output, format="PNG")


def build_head(args):
    if args.texture and len(args.texture) != len(args.photos):
        raise PreviewError("Supply one --texture per photo, in the same order.")
    flame = args.flame or find_flame()
    if flame is None:
        raise PreviewError("Put FLAME2023Open.zip in models/ or Downloads, or use --flame.")
    if flame.suffix != ".zip" and flame.name != FLAME_NAME:
        raise PreviewError(f"Use the official FLAME 2023 Open ZIP or {FLAME_NAME}.")
    if args.normalize:
        require_editor()
    prepare_output(args.output, ".glb", [*args.photos, *args.texture, flame], args.overwrite)

    neutral, faces, basis = load_flame(flame, flame.stat().st_mtime_ns)
    photos = detect_photos(args.photos)
    vertices, views = fit_head(neutral, faces, basis, photos)
    if args.normalize:
        for source, photo in zip(args.photos, photos):
            print(f"Normalizing {source.name} with local FLUX…", flush=True)
            photo.image = normalization.normalize_lighting(photo)
    for number, (photo, texture) in enumerate(zip(photos, args.texture), 1):
        image = read_photo(texture, number)
        if image.size != photo.image.size:
            raise PreviewError(f"Texture {number} must match photo {number}'s decoded dimensions ({photo.image.size}).")
        photo.image = image

    from head_imagegen import photo_hair
    hairstyle = photo_hair(vertices, faces, photos, views)
    head = textured_head(vertices, faces, photos, views, hair=hairstyle, blend_seams=args.blend_seams)
    with args.output.open("wb" if args.overwrite else "xb") as output:
        output.write(head)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    normalize = commands.add_parser("normalize", help="Save a lighting-normalized PNG for one portrait.")
    normalize.add_argument("photo", type=Path, help="Original portrait (JPEG, PNG, or HEIC).")
    normalize.set_defaults(run=normalize_photo)

    build = commands.add_parser("build", help="Fit a textured FLAME head and export GLB.")
    build.add_argument("photos", type=Path, nargs=3, metavar="PHOTO", help="Front, left and right portraits.")
    build.add_argument("--flame", type=Path, help="Path to the official FLAME 2023 Open model or ZIP.")
    build.add_argument("--hair", choices=["photo"], default="photo",
                       help="Fit hair from the three photos.")
    build.add_argument("--blend-seams", action="store_true", help="Blend the photographed skin into the scalp and neck.")
    textures = build.add_mutually_exclusive_group()
    textures.add_argument("--normalize", action="store_true", help="Use local FLUX to normalize the textures.")
    textures.add_argument("--texture", type=Path, action="append", default=[], help="Use a saved PNG for texturing. Repeat in photo order.")
    build.set_defaults(run=build_head)

    for command in (normalize, build):
        command.add_argument("-o", "--output", type=Path, required=True, help="Output file path.")
        command.add_argument("--overwrite", action="store_true", help="Replace an existing output file.")

    args = parser.parse_args()
    try:
        args.run(args)
    except (PreviewError, OSError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    print(f"Wrote {args.output.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
