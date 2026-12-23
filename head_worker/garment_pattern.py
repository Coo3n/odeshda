"""Measure a front cutout in image space before fitting it to either body."""

import re
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d


def runs(row):
    """Opaque intervals, ignoring thin stray threads and shadow pixels."""
    edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
    return [(lo, hi) for lo, hi in edges.reshape(-1, 2) if hi - lo > len(row) * 0.03]


@dataclass
class Pattern:
    category: str
    sub_type: str
    material: str
    fit: str
    hood: bool
    pleats: bool
    # Pixel-space half-widths of the central panel and the entire silhouette.
    width: np.ndarray
    outside: np.ndarray
    sleeve_inside: np.ndarray
    split: float
    hem: float
    cuff: float

    def span(self, y, full=False):
        widths = self.outside if full else self.width
        return np.interp(y * (len(widths) - 1), np.arange(len(widths)), widths)

    @property
    def boxiness(self):
        return self.span(0.6) * 2 / len(self.width) / self.hem


def silhouette(rgba):
    """Crop soft masks to the main garment. Keep the original cutout for the UI."""
    mask = (rgba[:, :, 3] > 145).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    if count < 2:
        raise ValueError("This image has no visible garment.")
    index = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    x, y, w, h, area = stats[index]
    if min(w, h) < 32 or area < 1500:
        raise ValueError("Use a larger photo of a single garment.")
    crop = rgba[y : y + h, x : x + w].copy()
    crop[labels[y : y + h, x : x + w] != index, 3] = 0
    return crop


def measure(crop: np.ndarray, filename: str) -> Pattern:
    mask = crop[:, :, 3] > 145
    h, w = mask.shape
    words = set(re.findall("[a-z]+", Path(filename).stem.lower()))

    def has(names):
        return bool(words.intersection(names.split()))

    # Average the left and right halves to handle modest asymmetry.
    outside = np.zeros(h)
    inner = np.zeros(h)
    sleeve_inside = np.zeros(h)
    sides = np.zeros(h, bool)
    center = np.zeros(h, bool)
    legs = np.zeros(h, bool)
    for i, row in enumerate(mask):
        parts = runs(row)
        if not parts:
            continue
        outside[i] = (parts[-1][1] - parts[0][0]) / 2
        for lo, hi in parts:
            if lo <= w / 2 <= hi:
                center[i] = True
                if len(parts) >= 3:
                    sides[i] = True
                    inner[i] = (hi - lo) / 2
                    sleeve_inside[i] = (parts[-1][0] - parts[0][1]) / 2
        legs[i] = len(parts) == 2 and not center[i] and outside[i] > 0.32 * w

    # A cropped jacket also ends in two columns. Look for an earlier
    # run of three panels (sleeves + torso) before counting it as trousers.
    bottom_split = legs[int(h * 0.68) : int(h * 0.91)].mean() > 0.5 and sides.mean() < 0.065
    pants = has("pant pants trouser trousers jean jeans shorts legging leggings chino chinos jogger joggers")
    bottom = pants or has("skirt")
    outer = has("coat jacket blazer parka trench cardigan gilet vest bomber biker leather")
    top = has("tank tee shirt tshirt hoodie sweater knit top polo sweatshirt blouse")
    if not (top or outer):
        bottom |= (
            bottom_split
            or has("denim")
            or (
                not sides.any()
                and outside[int(h * 0.12)] < outside[int(h * 0.91)] * 0.73
                and center[: int(0.08 * h)].mean() > 0.65
            )
        )

    # Exclude tiny isolated slits near the hem, collar or sleeve tags.
    outside = gaussian_filter1d(outside, 0.008 * h)
    good = np.flatnonzero(sides & (inner > 0.13 * w))
    split = good[0] / h if len(good) > 0.035 * h else 1.0
    hem = max(0.45, (np.where(center)[0][-1] + 1) / h) if center.any() else 1.0
    cuff = (good[-1] + 1) / h if split < 1 else 1.0
    # An elevated narrow crown that widens gradually into broad shoulders
    # suggests a hood. Lapels and a strongly pinched waist suggest tailoring.
    hood = has("hoodie hood hooded hoody") or (
        not bottom and 0.57 < split < 1 and outside[int(h * 0.15)] < 0.28 * w and hem > 0.85
    )
    if not top and not bottom:
        outer |= (hem < 0.8 and split < 0.5) or (
            0.2 < split < 0.55
            and cuff > 0.87
            and outside[int(h * 0.17)] < 0.34 * w
            and inner[int(h * 0.56)] > 0
            and inner[int(h * 0.56)] < 0.76 * inner[int(h * 0.82)]
        )
    shoulder_peak = outside[: int(h * 0.45)].max() > 1.28 * outside[int(h * 0.58)]

    if bottom:
        category = "bottoms"
        if has("skirt") or (not bottom_split and not pants and not has("denim")):
            sub = "skirt"
        else:
            sub = "shorts" if has("shorts") or h / w < 1.24 else "trousers"
    elif outer or (cuff < 0.8 and h / w > 1.22 and split < 0.44):
        category = "outerwear"
        if has("vest gilet sleeveless"):
            sub = "sleeveless_top"
        else:
            sub = "long_coat" if has("coat trench") or (cuff < 0.8 and h / w > 1.22) else "jacket"
    else:
        category = "tops"
        if has("tank sleeveless") or (
            split == 1 and w / h < 0.77 and not hood and not has("tee tshirt shirt sweater")
        ):
            sub = "sleeveless_top"
        elif has("tee tshirt short") or (
            not has("long hoodie sweatshirt sweater")
            and (cuff < 0.72 or (split == 1 and (w / h > 1.05 or shoulder_peak)))
        ):
            sub = "short_sleeve_top"
        else:
            sub = "long_sleeve_top"

    widths = outside.copy()
    if sub not in ("skirt", "trousers", "shorts", "sleeveless_top"):
        if split < 1:
            inner_smooth = gaussian_filter1d(np.interp(np.arange(h), good, inner[good]), 0.018 * h)
            widths = inner_smooth
            if cuff < hem - 0.05:
                # Outside counts the cuff until it vanishes completely.
                # Interpolate this brief transition instead of warping the hem.
                end = min(h - 1, good[-1] + int(0.035 * h))
                widths[end:] = outside[end:]
                widths[good[-1] : end + 1] = np.linspace(widths[good[-1]], widths[end], end - good[-1] + 1)
            else:
                widths[int(hem * h * 0.97) :] = widths[int(hem * h * 0.97)]
        else:
            # Sleeves can lie against the body in flat lays.
            widths = np.minimum(outside, (0.34 if sub == "long_sleeve_top" else 0.28) * w)
            if sub == "short_sleeve_top":
                widths[int(h * 0.5) :] = outside[int(h * 0.5) :]
                widths[: int(h * 0.5)] = widths[int(h * 0.5)]
                cuff = 0.43

    # Fallbacks for anonymous camera pictures. Highlights and dark folds are
    # evidence of a glossy material, while deep blue split legs suggest denim.
    pixels = crop[:, :, :3][mask][::5]
    r, g, b = np.median(pixels, axis=0)
    low, median, high = np.percentile(pixels.mean(axis=1), [10, 50, 95])
    inferred = "cotton"
    if hood:
        inferred = "fleece"
    elif category == "outerwear":
        inferred = "leather" if median < 95 and high - low > max(median, 54) else "wool"
    elif sub == "trousers" and b > r + 15 and b > g + 8:
        inferred = "denim"
    elif sub == "sleeveless_top":
        inferred = "knit"
    material = next(
        (
            name
            for name, keys in (
                ("leather", "leather biker"),
                ("denim", "denim jean jeans"),
                ("knit", "knit sweater merino rib tank"),
                ("wool", "wool blazer coat"),
                ("fleece", "fleece hoodie sweatshirt"),
            )
            if has(keys)
        ),
        inferred,
    )
    # Preserve the negative space between sleeve and side seam. Sampling
    # across that empty gap otherwise stretches the cuff into horizontal lines.
    inside = np.where(sleeve_inside > 0, sleeve_inside, np.minimum(widths, outside - 0.1 * w))
    sleeve = gaussian_filter1d(np.maximum(inside, 0), 0.008 * h)
    p = Pattern(
        category,
        sub,
        material,
        "regular",
        hood,
        has("pleat pleated"),
        widths,
        outside,
        sleeve,
        split,
        hem,
        cuff,
    )
    wide_leg = sub == "trousers" and outside[int(h * 0.92)] > 1.15 * outside[int(h * 0.2)]
    drop_sleeve = sub == "short_sleeve_top" and (
        0.53 < cuff < 0.76 and p.boxiness > 0.53 or p.boxiness > 0.81
    )
    if has("crop cropped") or (hem < 0.77 and category != "bottoms"):
        p.fit = "cropped"
    elif has("oversize oversized boxy loose baggy wide") or (
        (drop_sleeve or wide_leg) and not has("fitted slim")
    ):
        p.fit = "oversized"
    elif has("fitted slim skinny tight tank legging leggings") or (
        sub in ("sleeveless_top", "short_sleeve_top") and p.boxiness < 0.52
    ):
        p.fit = "fitted"
    return p
