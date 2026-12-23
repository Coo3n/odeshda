"""CPU orthographic rendering and visibility for script-only GLB processing."""

from dataclasses import dataclass

import cv2
import numpy as np
from scipy.spatial.transform import Rotation


SIZE = 512
VIEWS = (("front", 0), ("left", -35), ("right", 35))
BACKGROUND = (23, 25, 29)
LIGHT = np.array([-.27, .33, .90])


def sample(image, xy, interpolation=cv2.INTER_LINEAR):
    """Sample in pixel-center coordinates without OpenCV's large-axis limit."""
    xy = np.asarray(xy, dtype=np.float32)
    if not len(xy):
        return np.empty((0, *image.shape[2:]), dtype=image.dtype)
    parts = []
    for batch in np.array_split(xy, max(1, (len(xy)+16383)//16384)):
        result = cv2.remap(image, batch[:, :1], batch[:, 1:2], interpolation, borderMode=cv2.BORDER_REPLICATE)
        parts.append(result[:, 0])
    return np.concatenate(parts)


def linear_to_srgb(color):
    return np.where(color <= .0031308, 12.92*color, 1.055*np.maximum(color, 0)**(1/2.4)-.055)


def srgb_to_linear(color):
    return np.where(color <= .04045, color/12.92, ((color+.055)/1.055)**2.4)


@dataclass(frozen=True)
class Camera:
    center: np.ndarray
    rotation: np.ndarray
    scale: float
    principal: tuple[float, float] = (256, 255.5)

    def project(self, points):
        view = (points - self.center) @ self.rotation.T
        return view[:, :2]*[self.scale, -self.scale] + self.principal, view[:, 2]


def cameras(scene):
    rotations = [Rotation.from_euler('y', angle, degrees=True).as_matrix() for _, angle in VIEWS]
    vertices = np.vstack([mesh.vertices for mesh in scene.geometry.values()])
    width = max(np.ptp(vertices @ rotation[0]) for rotation in rotations)
    scale = .9*min(390/width, 475/np.ptp(vertices[:, 1]))
    return [Camera(scene.bounds.mean(axis=0), rotation, scale) for rotation in rotations]


def _fragments(triangles):
    """Yield covered pixel centres in mesh order, in bounded batches.

    Many triangles on the matched head cover just one pixel. Pack their
    screen rectangles into one range instead of building a grid per face.
    """
    low = np.maximum(0, np.ceil(triangles.min(axis=1)-.5).astype(int))
    high = np.minimum(SIZE-1, np.floor(triangles.max(axis=1)-.5).astype(int))
    start = triangles[:, 0]
    a, b = triangles[:, 1]-start, triangles[:, 2]-start
    area = a[:, 0]*b[:, 1] - a[:, 1]*b[:, 0]
    valid = np.flatnonzero((high >= low).all(axis=1) & (np.abs(area) >= 1e-8))
    if not len(valid):
        return
    width, height = (high[valid]-low[valid]+1).T
    counts = width*height
    ends = np.cumsum(counts)
    starts = ends - counts
    batch = 131_072
    for first in range(0, ends[-1], batch):
        offsets = np.arange(first, min(first+batch, ends[-1]))
        rect = np.searchsorted(ends, offsets, side='right')
        face = valid[rect]
        row, col = np.divmod(offsets-starts[rect], width[rect])
        x, y = low[face, 0]+col, low[face, 1]+row
        dx, dy = x+.5-start[face, 0], y+.5-start[face, 1]
        u = (dx*b[face, 1]-dy*b[face, 0])/area[face]
        v = (a[face, 0]*dy-a[face, 1]*dx)/area[face]
        inside = (u >= -1e-7) & (v >= -1e-7) & (u+v <= 1+1e-7)
        if inside.any():
            u, v = u[inside], v[inside]
            yield face[inside], y[inside], x[inside], np.column_stack((1-u-v, u, v))


def _interpolate(values, faces, bary):
    """Interpolate one vector per pixel from its triangle's three vertices."""
    return (bary[:, None, :] @ values[faces])[:, 0]


def rasterize(mesh, camera, depth, owners, part, image=None, *, unlit=False):
    xy, z = camera.project(mesh.vertices)
    faces = np.asarray(mesh.faces)
    texture = None
    if image is not None:
        if not unlit:
            normals = mesh.vertex_normals @ camera.rotation.T
        if mesh.visual.kind == 'texture':
            material = mesh.visual.material
            texture = np.asarray(material.baseColorTexture.convert('RGBA' if material.alphaMode == 'MASK' else 'RGB'))
        else:
            colors = 255*linear_to_srgb(mesh.visual.vertex_colors[:, :3]/255)

    for indices, ys, xs, bary in _fragments(xy[faces]):
        face = faces[indices]
        distance = _interpolate(z[:, None], face, bary)[:, 0]
        visible = distance > depth[ys, xs]
        if not visible.any():
            continue
        # Apply the mask before resolving depth, so holes reveal the next
        # surface. Depth-only renders use the complete geometry as before.
        if texture is not None:
            uv = _interpolate(mesh.visual.uv, face, bary)
            pixel = uv*[texture.shape[1], -texture.shape[0]] + [-.5, texture.shape[0]-.5]
            color = sample(texture, pixel)
            if texture.shape[2] == 4:
                cutoff = material.alphaCutoff if material.alphaCutoff is not None else .5
                visible &= color[:, 3] >= 255*cutoff
                color = color[:, :3]

        # A stable sort keeps the first face at equal depth, just like the
        # strict depth comparison between batches and between hair and skin.
        candidates = np.flatnonzero(visible)
        if not len(candidates):
            continue
        pixels = ys[candidates]*SIZE + xs[candidates]
        order = np.lexsort((-distance[candidates], pixels))
        first_per_pixel = np.r_[True, np.diff(pixels[order]) != 0]
        winners = candidates[order[first_per_pixel]]
        ys, xs = ys[winners], xs[winners]
        if image is not None:
            face, bary = face[winners], bary[winners]
            color = color[winners] if texture is not None else _interpolate(colors, face, bary)
            if not unlit:
                normal = _interpolate(normals, face, bary)
                normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-8)
                diffuse = np.maximum(0, normal @ LIGHT)
                ambient = .68 if part == 1 else .50
                color = color*(ambient + (1-ambient)*diffuse[:, None])
            image[ys, xs] = np.rint(color).clip(0, 255).astype(np.uint8)
        depth[ys, xs] = distance[winners]
        owners[ys, xs] = part


def render(head, hair, camera, *, color=False):
    depth = np.full((SIZE, SIZE), -np.inf)
    owners = np.zeros((SIZE, SIZE), dtype=np.uint8)
    image = np.full((SIZE, SIZE, 3), BACKGROUND, dtype=np.uint8) if color else None
    rasterize(head, camera, depth, owners, 1, image)
    if hair is not None:
        rasterize(hair, camera, depth, owners, 2, image)
    return depth, owners, image
