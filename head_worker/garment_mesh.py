"""Draft paired front/back panels in mm for the relaxed Supergeil mannequins.

Profiles were measured from horizontal sections of web/public/mannequins.
Each sleeve starts on the actual armhole. Each leg starts on half the pelvis.
Duplicate boundary vertices allow independent UVs and skeleton weights.
"""

from functools import lru_cache
from pathlib import Path

import numpy as np
import trimesh
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from trimesh.visual.texture import TextureVisuals

# Y, half width, back, front. A little room across chest, seat and belly
# bridges the two sides of the body instead of following every concavity.
TORSO = {
    "male": [
        (480, 235, -120, 140),
        (760, 220, -109, 143),
        (840, 207, -110, 140),
        (920, 187, -123, 139),
        (1000, 176, -94, 147),
        (1100, 164, -75, 154),
        (1170, 161, -86, 158),
        (1260, 174, -108, 155),
        (1320, 182, -124, 162),
        (1380, 185, -129, 139),
        (1440, 188, -111, 101),
        (1490, 188, -87, 83),
        (1540, 180, -49, 90),
    ],
    "female": [
        (480, 220, -110, 144),
        (780, 211, -110, 130),
        (860, 205, -127, 123),
        (930, 192, -137, 117),
        (990, 181, -116, 144),
        (1060, 162, -68, 158),
        (1140, 133, -42, 162),
        (1210, 138, -56, 167),
        (1260, 151, -70, 174),
        (1310, 166, -83, 185),
        (1390, 170, -96, 131),
        (1450, 169, -91, 97),
        (1510, 166, -66, 86),
        (1540, 162, -48, 90),
    ],
}
# Y, centre X, centre Z, horizontal radius, depth radius.
ARM = {
    "male": [
        (870, 298, 23, 29, 39),
        (940, 294, 12, 32, 37),
        (1060, 269, -18, 50, 56),
        (1150, 250, -31, 47, 51),
        (1250, 224, -27, 55, 64),
        (1340, 202, -19, 57, 79),
        (1460, 196, -15, 54, 75),
    ],
    "female": [
        (870, 280, -8, 28, 44),
        (940, 269, -23, 27, 34),
        (1060, 231, -45, 45, 43),
        (1140, 207, -59, 50, 41),
        (1250, 189, -43, 44, 48),
        (1340, 182, -34, 49, 59),
        (1460, 175, -14, 49, 62),
    ],
}
LEG = {
    "male": [
        (65, 188, -43, 42, 65),
        (155, 180, -64, 38, 47),
        (344, 166, -56, 63, 66),
        (465, 149, -23, 60, 67),
        (565, 129, 4, 66, 79),
        (690, 116, 18, 91, 99),
        (795, 103, 30, 100, 106),
    ],
    "female": [
        (65, 137, -26, 39, 66),
        (153, 136, -45, 34, 45),
        (344, 133, -43, 62, 62),
        (465, 119, -16, 56, 62),
        (565, 112, 6, 66, 72),
        (690, 114, 15, 80, 93),
        (795, 108, 16, 96, 101),
    ],
}


def profile(points, y):
    table = np.array(points)
    return PchipInterpolator(table[:, 0], table[:, 1:])(y).T


def smooth(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def around_body(a):
    """Spread the photo over the arc of the hip. A flat projection smears its outer edge."""
    return 0.45 * a + 0.55 * np.arcsin(np.clip(a, -1, 1)) / (np.pi * 0.5)


def ring(n):
    angle = np.linspace(-np.pi / 2, np.pi / 2, n + 1)
    return np.sin(angle), np.maximum(0, np.cos(angle)) ** 0.81


def xyz(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), axis=-1)


@lru_cache(maxsize=2)
def body_surface(gender):
    """Match the actual rest pose used by the viewer, including the shoulder blades."""
    path = Path(__file__).resolve().parents[1] / "web/public/mannequins" / f"{gender}_realistic.glb"
    scene = trimesh.load(path, process=False)
    body = scene.geometry[f"MannequinBody_{gender}_Mesh"]
    return cKDTree(body.vertices), np.asarray(body.vertex_normals)


def clearance(scene, gender):
    """Resolve small intersections, sharing the adjustment across all stitched seams."""
    tree, normals = body_surface(gender)
    pieces = [part for key, part in scene.geometry.items() if key != "hood"]
    vertices = np.vstack([part.vertices for part in pieces])
    offsets = np.cumsum([0] + [len(part.vertices) for part in pieces])
    # Weld only in the working copy. Preserve the UV and animation splits on export.
    points, idx = np.unique(vertices.round(6), axis=0, return_inverse=True)
    faces = idx[np.vstack([part.faces + i for i, part in zip(offsets, pieces)])]
    edges = np.vstack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    adjacency = csr_matrix((np.ones(len(edges)), edges.T), shape=(len(points),) * 2)
    adjacency = adjacency + adjacency.T
    weights = np.asarray(adjacency.sum(axis=1))
    for _ in range(2):
        distances, nearest = tree.query(points)
        normal = normals[nearest]
        signed = np.sum((points - tree.data[nearest]) * normal, axis=1)
        # Exclude deep folds touching the opposite side of the armpit.
        lift = np.where(distances < 0.045, np.clip(0.006 - signed, 0, 0.022), 0)
        raw = normal * lift[:, None]
        delta = raw
        for _ in range(8):
            delta = 0.23 * raw + 0.77 * (adjacency @ delta) / weights
        points += delta
    for part, i, j in zip(pieces, offsets, offsets[1:]):
        part.vertices = points[idx[i:j]]


class Draft:
    def __init__(self, pattern, gender, material):
        self.p = pattern
        self.gender = gender
        self.mat = material
        self.scene = trimesh.Scene()
        self.ease = {"regular": 12, "fitted": 7, "oversized": 27, "cropped": 11}[pattern.fit]
        if pattern.category == "outerwear":
            self.ease += 7
        if pattern.hood:
            self.ease += 1

    def add(self, name, panels):
        """Map the front to the photograph and the reverse to its cleaned copy, in the same coordinates."""
        # Atlas columns: see make_material in garment_pipeline.py.
        front_width, back_width = (0.6, 0.2) if self.p.hood else (0.75, 0.25)
        vertices, uv, faces = [], [], []
        offset = 0
        for sign, points, u, v in panels:
            m, n = points.shape[:2]
            vertices.append(points.reshape(-1, 3))
            if name == "hood":
                u = np.linspace(0.805, 0.995, n)
                v = np.linspace(0.71, 0.99, m)[:, None]
            elif sign < 0:
                u = front_width + back_width * np.clip(u, 0.01, 0.99)
            else:
                u = front_width * np.clip(u, 0.004, 0.996)
            uv.append(np.stack(np.broadcast_arrays(u, 1 - np.clip(v, 0.004, 0.996)), -1).reshape(-1, 2))
            i = np.arange(m * n).reshape(m, n)[:-1, :-1].ravel() + offset
            f = np.vstack([np.column_stack([i, i + n, i + 1]), np.column_stack([i + 1, i + n, i + n + 1])])
            faces.append(f if sign > 0 else f[:, ::-1])
            offset += m * n
        mesh = trimesh.Trimesh(
            np.vstack(vertices) * 0.001,
            np.vstack(faces),
            process=False,
            visual=TextureVisuals(uv=np.vstack(uv), material=self.mat),
        )
        self.scene.add_geometry(mesh, node_name=name, geom_name=name)

    def top(self):
        p = self.p
        tank = p.sub_type == "sleeveless_top"
        coat = p.sub_type == "long_coat"
        biker = p.material == "leather" and p.sub_type == "jacket"
        tailored = p.material == "wool" and p.category == "outerwear" and not tank
        female = self.gender == "female"
        ease = self.ease
        hem = 514 if coat else 825 if p.sub_type == "jacket" else 927
        if p.fit == "cropped":
            hem = 1013 if biker else 1055
        elif p.fit == "oversized" and not coat:
            hem = 834
        elif p.fit == "fitted" and not coat:
            hem = 967
        hem += np.clip((p.boxiness - 0.58) * 120, -26, 24)
        # Underlayers finish below a jacket. Keep the sweatshirt's ribbed band high on the hip.
        if p.hood and p.category == "tops" and p.fit == "regular":
            hem = 939
        pit = 1260
        a, c = ring(112)
        # Neckline and shoulder line share their ends but curve differently at the front and back.
        shoulder = (177 if female else 183) + ease * 0.35
        collar = (97 if tank else 80) + 3 * female
        shoulder_y = 1494 + ease * 0.25
        neck = np.sqrt(np.clip(1 - (a * shoulder / collar) ** 2, 0, 1))
        opening = np.maximum(0, 1 - abs(a * shoulder / collar)) if biker or tailored else neck
        neck_drop = 154 if biker else 137 if tank else 58 if p.hood else 80
        if tailored:
            neck_drop = 184 if coat else 219
        t = np.linspace(0, 1, 25)[:, None]
        y = np.linspace(pit, hem, int((pit - hem) / (5 if biker else 7)) + 1)[:, None]
        r, rear, front = profile(TORSO[self.gender], y[:, 0])
        v_pit = np.clip(p.split, 0.32, 0.48) if p.split < 1 else 0.4
        if coat:
            v_pit = 0.29
        if tailored and not coat:
            v_pit = 0.49
        if biker:
            v_pit = 0.405
        if p.hood and not coat:
            v_pit = 0.51
        v = v_pit + (p.hem - 0.012 - v_pit) * (pit - y) / (pit - hem)
        # Measure taper and flare relative to the waist, then allow for body clearance.
        drape = gaussian_filter1d(np.clip((p.span(v[:, 0]) / max(p.span(0.55), 1) - 1) * 40, -3, 21), 2)
        if p.fit == "oversized" or p.hood or p.category == "outerwear":
            r = np.maximum(r, r[0] - 6)
        r += ease + drape
        if coat:
            # Let the skirt of a long coat hang outside the inner ribbing.
            r += 12 * smooth((1110 - y[:, 0]) / 102)
        if biker:
            r += 7 - 11 * smooth((y[:, 0] - hem) / 72)
            r = np.maximum(r, r[0] - 5)
        if p.hood:
            r -= 9 * smooth((hem + 65 - y[:, 0]) / 32)
        lo = []
        seams = {}
        for sign in (1, -1):
            edge = (front if sign > 0 else rear) + sign * (ease + drape * 0.6)
            mid = (front + rear) * 0.5 - (88 if female else 47) * np.exp(-(((y[:, 0] - 1270) / 76) ** 2))
            ripple = (2.1 * np.sin(23 * a + y / 72) + 1.6 * np.cos(17 * a - y / 39)) * smooth((pit - y) / 120)
            ripple += 1.8 * np.exp(-(((y - hem - 10) / 5) ** 2))
            ripple += 3 * np.sin(y / 11 + 4 * a) * np.exp(-(((y - hem - 80) / 60) ** 2))
            if biker:
                # The thick belt and the structured front of a leather jacket hold their shape.
                ripple = ripple * 0.34 + 3.2 * smooth((hem + 54 - y) / 9)
            if p.category == "outerwear":
                # Keep the belt clear of a layered waistband and pouch.
                edge += sign * 17 * smooth((1100 - y[:, 0]) / 88)
            x = (r[:, None] + ripple) * a
            z = mid[:, None] + ((edge - mid)[:, None] + sign * ripple) * c ** (0.68 if sign < 0 else 0.73)
            hem_curve = (14 * a**2 if biker else 2 * np.sin(10 * a)) * smooth((pit - y) / (pit - hem))
            if female and p.category == "outerwear":
                z -= (
                    24
                    * smooth((abs(a) - (0.45 if sign < 0 else 0.87)) / (0.42 if sign < 0 else 0.13))
                    * np.exp(-(((y - 1248) / 68) ** 2))
                )
            lower = xyz(x, y + hem_curve, z)
            # The open armhole follows a half ellipse in side view.
            top_y = shoulder_y + np.minimum((1 - abs(a)) * 66, 34)
            top_y = top_y - neck_drop * opening if sign > 0 else top_y - 11 * neck
            yu = (1 - t) * top_y + t * pit
            xu = a * (shoulder * (1 - t) + r[0] * t - (38 if tank else 14) * np.sin(t * np.pi))
            arc = np.sin(np.pi * t) ** 0.76
            arm_z = -17 * (1 - t) + t * mid[0] + sign * arc * ((88 if female else 98) + ease * 0.87)
            curve = PchipInterpolator(*np.array(TORSO[self.gender])[:, [0, 3 if sign > 0 else 2]].T)
            crown = curve(yu) + sign * ease
            # Open out from the collar into the chest, with the rim lifted for a stitched band.
            neck_z = 7 + sign * neck * (100 if sign > 0 else 88) - 22 * abs(a) ** 2
            if (biker or tailored) and sign > 0:
                neck_z = 7 + neck * (106 + (75 if tailored else 54) * opening) - 22 * abs(a) ** 2
            zu = arm_z + (crown - arm_z) * c ** (0.72 if sign < 0 else 0.78)
            zu += (neck_z - zu[0]) * np.maximum(0, 1 - t / 0.32) ** 2
            if sign < 0:
                zu -= (12 if female else 19) * np.sin(np.pi * t) ** 2 * c + 22 * np.exp(
                    -(((t - 0.15) / 0.12) ** 2)
                ) * c
            if sign > 0:
                zu += (
                    (28 if female else 8)
                    * np.exp(-(((t - 0.35) / 0.31) ** 2))
                    * a
                    * a
                    * np.sin(np.pi * t) ** 0.4
                )
            zu += sign * 2.6 * np.exp(-(((t - 0.05) / 0.028) ** 2))
            zu[0] = neck_z
            if sign < 0 and p.category == "outerwear":
                zu -= (5 + 6 * abs(a)) * np.sin(t * np.pi) ** 0.75
                if female:
                    # Cover the trailing edge of the inner sleeve where the
                    # narrower back meets the rear of the armhole.
                    zu -= 24 * smooth((abs(a) - 0.45) / 0.42) * np.exp(-(((yu - 1264) / 61) ** 2))
            upper = xyz(xu, yu, zu)
            upper[-1] = lower[0]
            points = np.vstack((upper[:-1], lower))
            start_v = (0.151 if p.hood else 0.06) + neck * (0.14 if tank else 0.02 if p.hood else 0.052)
            if tailored:
                start_v = (
                    0.035 + (0.16 if coat else 0.395) * opening + (0.047 if coat else 0.088) * abs(a) ** 3
                )
            if biker:
                # A rolled V collar. Keep the photographic centre and shoulders separately registered.
                start_v = 0.06 + 0.198 * opening + 0.061 * abs(a) ** 3
            vu = (1 - t) * start_v + t * v_pit
            width = p.span(v)
            uv_upper = 0.5 + xu / r[0] * p.span(v_pit) * 0.98 / self.photo_width
            uv_lower = 0.5 + a * width * 0.985 / self.photo_width
            if tailored:
                span = 0.283 if coat else 0.292
                uv_upper = 0.5 + a * (span * (1 - t) + t * p.span(v_pit) * 0.98 / self.photo_width)
            if biker:
                # In a zipped jacket the shoulder line is wider than the waist.
                uv_upper = 0.5 + a * (0.287 * (1 - t) + t * p.span(v_pit) * 0.98 / self.photo_width)
                uv_lower = 0.5 + a * p.span(np.minimum(v, p.hem - 0.045)) * 0.972 / self.photo_width
            if p.hood:
                # The spread arms and raised hood make a flat lay wider than a worn chest.
                # Correct the aspect on the central print while preserving peripheral seams.
                uv_upper -= 0.105 * (uv_upper - 0.5) * (1 - a * a)
                uv_lower -= 0.105 * (uv_lower - 0.5) * (1 - a * a)
            # Blend linear arc coordinates with projected X near the sides.
            # Pure projection collapses texels into a horizontal smear on a turned garment.
            side_arc = np.arcsin(a) / (np.pi * 0.5)
            side_coordinate = 0.68 * a + 0.32 * side_arc
            side_zone = smooth((abs(a) - 0.58) / 0.24)
            correction = np.ones_like(a)
            np.divide(side_coordinate, a, out=correction, where=abs(a) > 0.002)
            uv_lower = 0.5 + (uv_lower - 0.5) * (1 + (correction - 1) * side_zone)
            uv_upper = 0.5 + (uv_upper - 0.5) * (1 + (correction - 1) * side_zone)
            photo_u = np.vstack((uv_upper[:-1], uv_lower))
            photo_v = np.vstack((vu[:-1], v + 0 * a))
            if sign > 0:
                if tailored:
                    # Slightly rolled notched lapels on either side of the open neckline.
                    along = photo_v / (0.29 if coat else 0.49)
                    distance = abs(photo_u - 0.5) - 0.152 * (1 - along)
                    fold = np.exp(-((distance / 0.048) ** 2)) * smooth((1 - along) / 0.2)
                    points[..., 2] += 12 * fold * smooth((1 - abs(a)) / 0.12)
                if biker:
                    # Roll the lapels out from the chest and lift the diagonal fastening.
                    x_uv = abs(photo_u - 0.5)
                    roll = np.exp(-(((x_uv - 0.17 + 0.38 * photo_v) / 0.070) ** 2))
                    points[..., 2] += (
                        10 * roll * smooth((0.37 - photo_v) / 0.08) * smooth((1 - abs(a)) / 0.12)
                    )
                    zip_line = 0.595 - 0.147 * (photo_v - 0.37)
                    points[..., 2] += (
                        3 * np.exp(-(((photo_u - zip_line) / 0.013) ** 2)) * smooth((photo_v - 0.32) / 0.05)
                    )
                    points[..., 2] += self.lapel_relief(photo_u, photo_v) * smooth((1 - abs(a)) / 0.14)
                if p.hood:
                    pocket = smooth((photo_v - 0.59) / 0.02) * smooth((0.89 - photo_v) / 0.018)
                    points[..., 2] += (
                        5 * pocket * smooth((0.16 + 0.25 * (photo_v - 0.59) - abs(photo_u - 0.5)) / 0.02)
                    )
            # Keep front and back sleeve openings identical after adding relief.
            seams[sign] = points[: len(t)]
            lo.append((sign, points, photo_u, photo_v))
        self.add("bodice", lo)
        if not tank:
            for side in (-1, 1):
                self.sleeve(side, seams, v_pit)
        if p.hood:
            self.hood()

    @staticmethod
    def lapel_relief(u, v):
        # Four folded leaves. Signed distances to the pattern edges give
        # a rounded roll at the fold and a crisp raised outer welt.
        def leaf(vertices, height):
            distance = np.full_like(u, np.inf)
            for i, (x, y) in enumerate(vertices):
                dx, dy = np.subtract(vertices[(i + 1) % len(vertices)], (x, y))
                distance = np.minimum(distance, (dx * (v - y) - dy * (u - x)) / np.hypot(dx, dy))
            return height * smooth((distance + 0.006) / 0.012) + 1.8 * np.exp(
                -(((distance - 0.006) / 0.006) ** 2)
            )

        collar = [(0.403, 0.035), (0.42, 0.159), (0.283, 0.20)]
        lapel = [(0.413, 0.167), (0.56, 0.322), (0.338, 0.247)]
        left = leaf(collar, 8) + leaf(lapel, 10)
        right = leaf([(1 - x, y) for x, y in reversed(collar)], 8)
        return left + right + leaf([(0.584, 0.168), (0.682, 0.24), (0.570, 0.327), (0.509, 0.254)], 9)

    def sleeve(self, side, seams, v_pit):
        p = self.p
        short = p.sub_type == "short_sleeve_top"
        ease = self.ease
        outer = p.category == "outerwear"
        biker = outer and p.material == "leather"
        end = 1185 if short else 913 if outer else 935
        if short:
            end += np.clip((0.49 - p.cuff) * 240, -65, 63) - (70 if p.fit == "oversized" else 0)
        t = np.linspace(0, 1, 18 if short else 43)[:, None]
        # u runs from outer shoulder to armpit. Morph this loop into a round sleeve cap.
        u = np.linspace(0, 1, 25)
        b = np.cos(u * np.pi)
        a = np.sin(u * np.pi)
        band = smooth((t - 0.86) / 0.045)
        arm_y = (1 - t) * 1330 + t * end
        cx, cz, rx, rz = profile(ARM[self.gender], arm_y[:, 0])
        e = min(17, ease * 0.42 + (4 if short else 1))
        if p.hood:
            e = 6
        if outer:
            e = 11
        wave = (
            np.sin(t * 46 + 3 * b) * np.exp(-(((t - 0.5) / 0.26) ** 2)) * 2.8 + np.sin(12 * u + 4 * t) * 1.6
        )
        wave *= 0.56 if biker else 0.85
        extra = e + wave - band * (e * 0.35) + 2.4 * np.exp(-(((t - 0.85) / 0.03) ** 2))
        if not short:
            # Taper the cuff towards the actual wrist. A narrow adjustment
            # keeps the elbow folds from making the entire sleeve balloon.
            extra -= (2 if biker else 3) * smooth((t - 0.55) / 0.3)
            if biker:
                extra = e + wave - 4 * smooth((t - 0.36) / 0.5)
            # A straight taper from elbow to wrist, independent of the forearm muscle.
            forearm = smooth((t - 0.42) / 0.26)[:, 0]
            slope = np.clip((arm_y[:, 0] - end) / (1150 - end), 0, 1)
            rx = rx * (1 - forearm) + (30 + 18 * slope) * forearm
            rz = rz * (1 - forearm) + (37 + 16 * slope) * forearm
        if outer and self.gender == "female":
            # The relaxed female forearms swing further behind the torso.
            extra += 6 * np.exp(-(((arm_y - 1120) / 66) ** 2))
        x = cx[:, None] + b * (rx[:, None] + extra)
        y = arm_y + (1 - t) * (b * 22 - 14)
        # Different widths in the reference image at the shoulder and wrist.
        cap_y = 0.224 if p.hood else 0.14
        # On cropped jackets the last split row marks the body's hem, not the wrist.
        cuff = 0.975 if not short and p.hem < 0.84 else p.cuff - 0.012
        v = (1 - t) * (cap_y + (v_pit - cap_y) * u) + t * cuff
        inside = np.interp(v, np.linspace(0, 1, len(p.sleeve_inside)), p.sleeve_inside)
        outside = p.span(v, True)
        if not short and p.hem < 0.84:
            inside = np.where(v > p.hem - 0.015, outside - 0.118 * self.photo_width, inside)
        outside = np.maximum(outside, inside)
        pix = inside + (0.5 + (0.35 if biker else 0.413) * b) * (outside - inside)
        photo_u = 0.5 + side * pix / self.photo_width
        panels = []
        for sign in (1, -1):
            z = cz[:, None] + sign * a * (rz[:, None] + extra)
            tube = xyz(side * x, y, z)
            seam = seams[sign][:, 0 if side < 0 else -1]
            # Round the shoulder without pulling the underarm down into a point.
            blend = np.minimum(1, t / (0.77 if short else 0.44))
            tube += (seam - tube[0]) * (1 - blend[..., None]) ** 2
            bulge = np.sin(np.pi * blend) ** 0.82
            tube[:, :, 1] += (26 if self.gender == "female" else 17) * bulge * (1 + b)
            tube[:, :, 0] += side * bulge * (2 if self.gender == "male" else 17) * np.maximum(0, b)
            tube[:, :, 2] += bulge * a * (sign * 7 - 7)
            if sign > 0:
                tube[:, :, 2] += (36 if self.gender == "female" else 9) * bulge * a**0.67
            if sign < 0:
                tube[:, :, 2] -= (13 if outer else 8) * bulge * a**0.7
            if outer:
                # The outer shell must wrap under the inner sleeve at the
                # armpit, especially when draped laterally by the viewer.
                underarm = (
                    smooth(t / 0.065)
                    * np.exp(-(((tube[..., 1] - 1234) / 90) ** 2))
                    * smooth((0.48 - b) / 0.89)
                )
                tube[..., 0] -= side * underarm * (25 if self.gender == "female" else 18)
                tube[..., 2] += sign * underarm * a * (23 if self.gender == "female" else 15)

            if side > 0:
                panels.append((sign, tube[:, ::-1], photo_u[:, ::-1], v[:, ::-1]))
            else:
                panels.append((sign, tube, photo_u, v))
        self.add("sleeve_left" if side > 0 else "sleeve_right", panels)

    def hood(self):
        """Loft a folded hood from the open neck to a soft point between the shoulder blades."""
        # Horizontal rails run from one front corner, around the nape, to the other.
        # Each station supplies the opening, turned lip, bag and attachment seam.
        angle = np.linspace(-np.pi, np.pi, 89)
        lateral = np.sin(angle)
        back = np.maximum(0, np.cos(angle))
        front = np.maximum(0, -np.cos(angle))
        nape = np.maximum(0, 1 - front)
        # A small overlap of the two ends of the lip forms a natural V.
        overlap = -12 * (angle / np.pi) * front**4
        lip = xyz(98 * lateral + overlap, 1558 - 89 * front**2 + 18 * back, 142 * front - 99 * back + 8)
        rolled_edge = xyz(
            102 * lateral + overlap, 1557 - 92 * front**2 + 19 * back, 148 * front - 109 * back + 8
        )
        crest = xyz(
            116 * lateral + overlap, 1544 - 90 * front**2 + 24 * back, 150 * front - 140 * back**0.80 + 9
        )
        shoulder = xyz(
            137 * lateral + overlap, 1528 - 85 * front**2 - 74 * back, 132 * front - 186 * back**0.43 + 18
        )
        lower = xyz(
            159 * lateral + overlap, 1514 - 65 * front - 205 * back**2, 106 * front - 172 * back**0.42 + 4
        )
        attachment = xyz(
            90 * lateral + overlap, 1510 - 44 * front**2 - 16 * back, 108 * front - 86 * back + 4
        )
        rails = np.stack([attachment, lip, rolled_edge, crest, shoulder, lower, attachment])
        b = np.linspace(0, 1, 51)
        points = PchipInterpolator([0, 0.19, 0.22, 0.33, 0.50, 0.75, 1], rails)(b)
        drape = np.sin(np.pi * b[:, None]) ** 2
        points[..., 2] -= 18 * back**0.5 * np.sin(np.pi * b[:, None])
        points[..., 2] += (
            drape * (4 * np.sin(12 * angle + 3 * b[:, None]) + 3 * np.sin(24 * b[:, None])) * nape
        )
        self.add("hood", [(-1, points, None, None)])

    def bottom(self):
        p = self.p
        skirt = p.sub_type == "skirt"
        short = p.sub_type == "shorts"
        wide = p.fit == "oversized"
        end = 518 if skirt else 817
        a, c = ring(96)
        y = np.linspace(1018, end, 64 if skirt else 25)[:, None]
        r, rear, front = profile(TORSO[self.gender], y[:, 0])
        v = (1018 - y) / (1018 - end) * (0.963 if skirt else 0.25)
        # Waistband and pleats. The lower skirt is free of the body.
        band = 2 * np.tanh((y - 978) / 3)
        flare = np.clip((p.span(v) / max(p.span(0.1), 1) - 1) * 95, 0, 85) if skirt else 0
        pleat = (8 if p.pleats else 2) * np.cos(np.arcsin(a) * 28) * smooth((975 - y) / 180)
        radius = r[:, None] + 12 + flare + band + pleat
        panels = []
        start = {}
        for sign in (1, -1):
            mid = ((front + rear) * 0.5)[:, None]
            depth = (front if sign > 0 else rear)[:, None] + sign * (13 + band + pleat + flare * 0.66)
            seat = np.exp(-(((y - 862) / 100) ** 2))
            panel = xyz(a * radius, y, mid + c ** (1 - 0.43 * seat) * (depth - mid + sign * seat * 4))
            start[sign] = panel[-1]
            panels.append((sign, panel, 0.5 + around_body(a) * p.span(v) * (0.982 if skirt else 0.94) / self.photo_width, v + 0.014))
        self.add("skirt" if skirt else "waistband", panels)
        if skirt:
            return
        # Estimate short length from the aspect ratio. Full-length hems
        # stay just clear of the feet, except for explicit ankle crops.
        short_hem = np.clip(1018 - 455 * len(p.width) / self.photo_width, 478, 655)
        hem = short_hem if short else 215 if p.fit == "cropped" else 91
        y = np.linspace(end, hem, 32 if short else 85)[:, None]
        cx, cz, rx, rz = profile(LEG[self.gender], y[:, 0])
        a, c = ring(48)
        transition = smooth((end - y) / 104)
        v_start = v[-1, 0] + 0.014
        v = v_start + (end - y) / (end - hem) * (0.981 - v_start)
        gap = np.interp(v, np.linspace(0, 1, len(self.leg_gap)), self.leg_gap)
        # Follow the width of one leg, excluding the gap. A deep split or
        # a wide stance in the photo must not make the entire leg wider.
        ease = 6 if p.fit == "fitted" else 17 if wide else 11
        leg_width = gaussian_filter1d((p.span(v) - gap)[:, 0], 2)
        taper = leg_width[:, None] / max(leg_width[0], 1)
        flat_radius = np.clip(92 * taper, 52, 105)
        if wide:
            flat_radius = np.maximum(flat_radius, 94)
        elif p.fit == "fitted":
            flat_radius = np.minimum(flat_radius, 51)
        rx = np.maximum(rx[:, None] + ease, flat_radius)
        rz = np.maximum(rz[:, None] + ease, flat_radius)
        for side in (-1, 1):
            panels = []
            crease = np.sin(y / 10 + 4 * a) * np.exp(-(((y - 510) / 64) ** 2)) * 2.5
            crease += np.cos(y / 67 + 13 * a) * 2 + np.sin(y / 9 + 3 * a) * smooth((214 - y) / 83) * 2.5
            x = np.maximum(0, cx[:, None] + (rx + crease) * a)
            # Meet at the centreline until the inseam has rounded into two tubes.
            x[:, 0] *= smooth((end - y[:, 0] - 104) / 36)
            for sign in (1, -1):
                z = cz[:, None] + sign * c * (rz + crease)
                tube = xyz(side * x, y, z)
                half = slice(48, None) if side > 0 else slice(48, None, -1)
                seam, rim = start[sign][half], radius[-1][half]
                tube += (seam - tube[0]) * (1 - transition[..., None])
                u = 0.5 + side * (gap + (0.5 + 0.465 * around_body(a)) * (p.span(v) - gap)) / self.photo_width
                u += (0.5 + around_body(seam[:, 0] / rim) * p.span(0.25) * 0.94 / self.photo_width - u[0]) * (
                    1 - transition
                )
                if side < 0:
                    panels.append((sign, tube[:, ::-1], u[:, ::-1], v))
                else:
                    panels.append((sign, tube, u, v))
            self.add("leg_left" if side > 0 else "leg_right", panels)

    def build(self, crop):
        self.photo_width = crop.shape[1]
        if self.p.category == "bottoms":
            mid = self.photo_width // 2
            self.leg_gap = np.argmax(crop[:, mid:, 3] > 145, axis=1)
            self.bottom()
        else:
            self.top()
        clearance(self.scene, self.gender)
        return self.scene
