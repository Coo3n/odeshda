import { Mesh, Vector2, Vector3, type Object3D } from 'three';

/** The line touching both soles, seen from the front of the standing figure. */
export interface SoleLine {
  slope: number;
  centerY: number;
}

/** Measure once, with the standing pose applied and the figure facing forward at its original size. */
export function measureSoles(parts: Object3D[]): SoleLine {
  const points: Vector2[] = [];
  const vertex = new Vector3();
  let lowestY = Infinity;
  for (const part of parts) {
    part.updateWorldMatrix(true, true);
    part.traverse(mesh => {
      if (!(mesh instanceof Mesh)) return;
      const count = mesh.geometry.getAttribute('position').count;
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
        if (vertex.y > 0.1) continue; // Only the geometry below ankle height can touch the floor.
        points.push(new Vector2(vertex.x, vertex.y));
        lowestY = Math.min(lowestY, vertex.y);
      }
    });
  }

  // The bottom edge spanning the gap between the feet is tangent to both soles.
  points.sort((left, right) => left.x - right.x || left.y - right.y);
  const underside: Vector2[] = [];
  for (const point of points) {
    while (underside.length >= 2) {
      const start = underside[underside.length - 2];
      const end = underside[underside.length - 1];
      const turn = (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);
      if (turn > 0) break;
      underside.pop();
    }
    underside.push(point);
  }
  const rightIndex = underside.findIndex(point => point.x > 0);
  if (rightIndex <= 0) return { slope: 0, centerY: Number.isFinite(lowestY) ? lowestY : 0 };
  const left = underside[rightIndex - 1];
  const right = underside[rightIndex];
  const slope = (right.y - left.y) / (right.x - left.x);
  return { slope, centerY: left.y - slope * left.x };
}

export function levelOnFloor(figure: Object3D, soles: SoleLine, standingWeight = 1) {
  const roll = -Math.atan(soles.slope * figure.scale.y / figure.scale.x);
  figure.rotation.z = roll * standingWeight;
  figure.position.y = -soles.centerY * figure.scale.y * Math.cos(roll) * standingWeight;
}
