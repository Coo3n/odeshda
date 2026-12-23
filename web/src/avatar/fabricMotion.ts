import { BufferAttribute, BufferGeometry, type SkinnedMesh } from 'three';
import type { Garment } from '../types';
import type { RigPose } from './limbPose';

type Panel = 'skirt' | 'legs' | 'sleeve' | 'bodice' | 'wholeTop';

function fabricProperties(garment: Garment, material: string) {
  const hints = [material, garment.name, garment.description, ...(garment.tags ?? [])].join(' ').toLowerCase();
  // Angular spring frequency (rad/s), damping ratio, and the fraction of travel allowed by the weave.
  if (/leather|denim|jeans|leggings|fitted|skinny/.test(hints)) return { frequency: 23, damping: 0.79, travel: 0.36 };
  if (/wool|blazer|coat|fleece/.test(hints)) return { frequency: 12, damping: 0.71, travel: 0.7 };
  if (/knit|sweater|merino|ribbed/.test(hints)) return { frequency: 17, damping: 0.62, travel: 0.72 };
  if (/silk|chiffon|satin|pleat/.test(hints)) return { frequency: 13, damping: 0.41, travel: 1 };
  return { frequency: 16, damping: 0.52, travel: 0.93 };
}

function panelType(garment: Garment, name: string): Panel | null {
  if (/^(hood|waistband|collar)/.test(name)) return null;
  if (/^(sleeve|cuff)/.test(name)) return 'sleeve';
  if (/bodice/.test(name)) return 'bodice';
  if (/skirt/.test(name) || garment.cut === 'skirt' || garment.tags?.includes('skirt')) return 'skirt';
  return garment.category === 'bottoms' ? 'legs' : 'wholeTop';
}

function unit(t: number) {
  return Math.max(0, Math.min(1, t));
}

/**
 * Bake the two extremes of the swing once, before the first draw. Relative morph targets add
 * displacements to the fitted garment, so changing the layers underneath doesn't reset the motion.
 * All measurements are in the mannequin's unposed space, in metres.
 */
function bakeSwing(mesh: SkinnedMesh, panel: Panel, garment: Garment) {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const skin = geometry.getAttribute('skinIndex');
  const armBones = mesh.skeleton?.bones.map(bone => /Arm|Hand/.test(bone.name));
  const count = position.count;
  const leg = panel === 'legs';
  const skirt = panel === 'skirt';
  // Older, single-mesh tops already have separate arm weights below the armpit.
  const isSleeve = (i: number) => panel === 'sleeve' || (panel === 'wholeTop' && skin && armBones?.[skin.getX(i)]);

  // Measure each limb's centre line from horizontal slices of the fitted mesh. The ankles and
  // wrists are farther apart than the hips and shoulders, and the two body shapes differ.
  const slices = Array.from({ length: 42 }, () => ({ x: 0, z: 0, count: 0 }));
  const height = (y: number) => Math.max(0, Math.min(40, y / 0.04));
  let hem = Infinity;
  for (let i = 0; i < count; i++) {
    const y = position.getY(i);
    hem = Math.min(hem, y);
    if (!leg && !isSleeve(i)) continue;
    const slice = slices[Math.round(height(y))];
    slice.x += Math.abs(position.getX(i));
    slice.z += position.getZ(i);
    slice.count++;
  }
  for (const slice of slices) {
    if (slice.count) {
      slice.x /= slice.count;
      slice.z /= slice.count;
    }
  }

  const targets = [new BufferAttribute(new Float32Array(count * 3), 3), new BufferAttribute(new Float32Array(count * 3), 3)];
  for (let i = 0; i < count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const sleeve = isSleeve(i);
    const anchor = leg ? 0.79 : skirt ? 0.91 : 1.26;
    const end = sleeve && panel === 'wholeTop' ? Math.max(hem, 0.87) : hem;
    const drop = unit((anchor - y) / Math.max(0.13, anchor - end));
    const freedom = drop * drop * (2 - drop);

    // Use a tangent to the cross section, keeping the cloth outside the fitted oval. The
    // outward part of each fold is always positive, including when the swing reverses.
    const h = height(y);
    const lo = slices[Math.floor(h)];
    const hi = slices[Math.floor(h) + 1];
    const t = !hi.count ? 0 : !lo.count ? 1 : h % 1;
    const centerX = sleeve || leg ? lo.x + (hi.x - lo.x) * t : 0;
    const centerZ = sleeve || leg ? lo.z + (hi.z - lo.z) * t : 0;
    const depthRatio = sleeve || leg ? 1 : 0.72;
    const dx = x - Math.sign(x) * centerX;
    const dz = (z - centerZ) / depthRatio;
    const radius = Math.max(0.045, Math.hypot(dx, dz));
    const angle = Math.atan2(dx, dz);
    const travel = skirt ? 0.04 : leg || sleeve ? 0.008 : garment.length === 'long' || end < 0.72 ? 0.027 : 0.016;
    // Pin the sides where a hanging arm rests against the torso. A long coat can open
    // out again below the hands.
    const sideRoom = leg || sleeve || skirt ? 1 : Math.max(unit((0.2 - Math.abs(x)) / 0.06), unit((0.86 - y) / 0.16));
    const swing = travel * freedom * sideRoom;
    for (let j = 0; j < targets.length; j++) {
      const sign = j === 0 ? 1 : -1;
      const wave = Math.sin((leg || sleeve ? 4 : 7) * angle + sign * (anchor - y) * 11);
      const flare = swing * ((leg || sleeve || skirt ? 0.25 : 0.42) + 0.15 * wave);
      const twist = sign * swing;
      targets[j].setXYZ(i,
        x + (dz * twist + dx * flare) / radius,
        y + swing * (0.16 + 0.13 * wave),
        z + depthRatio * (dz * flare - dx * twist) / radius,
      );
    }
  }

  // Light follows the moving creases. Compute normal offsets only at load time, never per frame.
  const normals = targets.map(target => {
    const shape = new BufferGeometry();
    shape.setIndex(geometry.index);
    shape.setAttribute('position', target);
    shape.computeVertexNormals();
    const n = shape.getAttribute('normal');
    for (let i = 0; i < count; i++) {
      target.setXYZ(i, target.getX(i) - position.getX(i), target.getY(i) - position.getY(i), target.getZ(i) - position.getZ(i));
      n.setXYZ(i, n.getX(i) - normal.getX(i), n.getY(i) - normal.getY(i), n.getZ(i) - normal.getZ(i));
    }
    return n;
  });
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = targets;
  geometry.morphAttributes.normal = normals;
  mesh.updateMorphTargets();
}

function attachmentAngle(panel: Panel, side: number, pose: RigPose) {
  const { leftArm, rightArm, leftLeg, rightLeg } = pose.limbs;
  if (panel === 'sleeve') {
    const arm = side > 0 ? leftArm : rightArm;
    return pose.twist + 0.55 * arm.upper.x + side * (0.46 * arm.upper.z + 0.36 * arm.lower.z);
  }
  if (panel === 'legs' && side) {
    const leg = side > 0 ? leftLeg : rightLeg;
    return 0.4 * leg.upper.x + side * (0.5 * leg.upper.z + 0.32 * leg.lower.z);
  }
  if (panel === 'skirt' || panel === 'legs') {
    return 0.4 * pose.twist + 0.35 * (leftLeg.upper.z - rightLeg.upper.z + leftLeg.upper.x + rightLeg.upper.x);
  }
  return pose.twist - 0.75 * pose.lean + 0.2 * (leftArm.upper.z - rightArm.upper.z + leftArm.upper.x + rightArm.upper.x);
}

/** One damped spring per free panel. Only two numbers per mesh change on the GPU each frame. */
export function createFabricMotion() {
  const springs = new Map<SkinnedMesh, (dt: number, rotation: number, pose: RigPose, blend: number) => boolean>();
  const reduced = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
  let lastTime = 0;

  function attach(mesh: SkinnedMesh, garment: Garment, name = '', material = '') {
    const panel = panelType(garment, name.toLowerCase());
    if (!panel || reduced?.matches || Object.keys(mesh.geometry.morphAttributes).length) return;
    bakeSwing(mesh, panel, garment);
    const weights = mesh.morphTargetInfluences!;
    const side = /left/i.test(name) ? 1 : /right/i.test(name) ? -1 : 0;
    const { frequency, damping, travel } = fabricProperties(garment, material);
    let previous: number | undefined;
    let offset = 0;
    let speed = 0;
    springs.set(mesh, (dt, rotation, pose, blend) => {
      const angle = rotation + blend * attachmentAngle(panel, side, pose);
      const movement = previous === undefined ? 0 : angle - previous;
      previous = angle;
      if (!movement && !offset && !speed) return false;
      if (dt <= 0 || dt > 0.2 || reduced?.matches) {
        // Resume from the current pose after a tab has been in the background.
        offset = speed = 0;
      } else {
        const steps = Math.ceil(dt * 120);
        const h = dt / steps;
        const shift = Math.atan2(Math.sin(movement), Math.cos(movement)) / steps;
        for (let i = 0; i < steps; i++) {
          offset -= shift;
          speed -= h * frequency * (frequency * offset + 2 * damping * speed);
          offset += h * speed;
        }
        if (Math.abs(offset) < 0.0004 && Math.abs(speed) < 0.008) offset = speed = 0;
      }
      const amount = travel * Math.tanh(4 * offset);
      weights[0] = Math.max(0, amount);
      weights[1] = Math.max(0, -amount);
      return true;
    });
  }

  return {
    attach,
    detach(mesh: SkinnedMesh) {
      springs.delete(mesh);
    },
    update(now: number, rotation: number, pose: RigPose, liveBlend: number) {
      const dt = (now - lastTime) * 0.001;
      lastTime = now;
      let changed = false;
      for (const step of springs.values()) {
        if (step(dt, rotation, pose, liveBlend)) changed = true;
      }
      return changed;
    },
  };
}
