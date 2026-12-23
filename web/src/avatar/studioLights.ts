import { Color, DirectionalLight, HemisphereLight, Vector3, type Scene } from 'three';
import type { Mood } from '../types';

// Photographic key, fill and edge lights. A common neutral fill keeps fabric colours readable.
const sets = {
  street: { sky: 0xdde8fd, floor: 0xc3b4a3, bounce: .78, environment: .31,
    key: [0xfff4e3, 1.74, -3.8, 3.4, 3.75], fill: [0xe1eaff, .69, 1.75, 1.4, 3.3], rim: [0xfff7f0, 1.96, 2.6, 3.1, -3] },
  club: { sky: 0x98a5e4, floor: 0x625276, bounce: .51, environment: .17,
    key: [0xf8faff, 2.65, 2.5, 4.7, 2.2], fill: [0xe3eaff, .81, -1.6, .5, 3], rim: [0xc4cdff, 3.8, -3, 1, -4] },
  gala: { sky: 0xfff3e5, floor: 0xd9bda4, bounce: .72, environment: .5,
    key: [0xffebdc, 1.6, -2, 2.5, 3], fill: [0xf6f7ff, .78, 3, 2, 3], rim: [0xffdfb8, 1.75, 2, 2, -3] },
} as const;

export function createStudioLights(scene: Scene) {
  const bounce = new HemisphereLight();
  const lights = [new DirectionalLight(), new DirectionalLight(), new DirectionalLight()];
  const key = lights[0];
  key.castShadow = true;
  key.target.position.y = .92;
  const { shadow } = key;
  shadow.mapSize.set(1024, 1024);
  Object.assign(shadow.camera, { left: -1.32, right: 1.32, top: 1.32, bottom: -1.32, near: .1, far: 10 });
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias = .004;
  shadow.bias = -.00025;
  shadow.radius = 5;
  shadow.intensity = .55;
  scene.add(bounce, ...lights, key.target);
  const target = new Vector3();
  const colour = new Color();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let mood: Mood = 'street';
  let previous = 0;
  let transition = 0;

  function update(now: number) {
    // At rest only the club spot moves. Limit that effect to 24 frames per second.
    const sweep = mood === 'club' && !reduce.matches;
    if (previous && now >= transition && (!sweep || now - previous < 1000 / 24)) return false;
    const t = !previous || reduce.matches || now >= transition - 30 ? 1 : 1 - Math.exp(-(now - previous) / 95);
    previous = now;
    const set = sets[mood];
    bounce.color.lerp(colour.set(set.sky), t);
    bounce.groundColor.lerp(colour.set(set.floor), t);
    bounce.intensity += (set.bounce - bounce.intensity) * t;
    scene.environmentIntensity += (set.environment - scene.environmentIntensity) * t;
    [set.key, set.fill, set.rim].forEach(([hex, power, x, y, z], i) => {
      const lamp = lights[i];
      const offset = sweep && i === 0 ? Math.sin(now / 1900) * 1.25 : 0;
      lamp.color.lerp(colour.set(hex), t);
      lamp.intensity += (power - lamp.intensity) * t;
      lamp.position.lerp(target.set(x + offset, y, z), t);
    });
    return true;
  }
  return {
    setMood(next: Mood) {
      mood = next;
      transition = performance.now() + 520;
    },
    update,
    dispose: () => key.dispose(),
  };
}
