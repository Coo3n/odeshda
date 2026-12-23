// Full-body 3D mirror avatar drawn with three.js:
// - Loads sculpted, rigged Male & Female realistic 3D mannequins (/mannequins/{male,female}_realistic.glb)
//   with baked anatomical cavity shading, contact shadows, and a balanced standing pose.
// - Matches the body to the neck colour and fits the head and clothing to the same skeleton.

import {
  Bone, BufferAttribute, BufferGeometry, CanvasTexture, Color,
  DoubleSide, Euler, Float32BufferAttribute, Group, Matrix4, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry,
  Quaternion, RepeatWrapping, Scene, Skeleton, SkinnedMesh, SRGBColorSpace, TextureLoader,
  Uint16BufferAttribute, Uint32BufferAttribute, Vector2, Vector3,
} from 'three';
import { createStudioRenderer, type StudioRenderer, type StudioRendererOptions } from './studioRenderer';
import { createStudioLights } from './studioLights';
import { createFabricMotion } from './fabricMotion';
import { bindPortraitNeck, fitNeckRim, measurePortrait, smoothNeckNormals } from './portraitFit';
import { fitBodySkeleton } from './fitBodySkeleton';
import { fitGarmentLayer, measureBodyContour, standingArmSpread, type GarmentPanel, type LayerContour } from './garmentFit';
import { applyStandingPose, setBoneArmatureDelta, type Armature } from './bonePose';
import { bindFaceExpressions, applyFaceExpressions } from '../pose/faceRig';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LoadedAvatarHead } from '../services/avatar';
import type { BodyProfile, Gender } from '../services/bodyProfile';
import type { Category, Garment, LivePose, Mood } from '../types';
import { easePose, keepArmOutsideTorso, toRigPose, type LimbName, type TorsoTube } from './limbPose';
import { MANNEQUIN_NECK_META } from './mannequinNeckMeta';
import { createStudioSneakers } from './studioSneakers';
import { levelOnFloor, measureSoles, type SoleLine } from './standingFeet';

const FIGURE_TOTAL_HEIGHT = 1.84;

const DEFAULT_SKIN_COLOR = '#D2C4B7';
const FALLBACK_FABRIC_COLOR = '#9C958B';
const FADE_MS = 150;

const TORSO_HALF_WIDTH = 0.185;
const TORSO_HALF_DEPTH = 0.126;
const ARM_CLEARANCE = 0.055;
const UPPER_ARM_LENGTH = 0.28;
const FOREARM_LENGTH = 0.27;

interface SpatialSkinDonor {
  bucketMinY: number;
  bucketStepY: number;
  buckets: number[][];
  bucketsTorsoPure: number[][];
  bucketsArmLPure: number[][];
  bucketsArmRPure: number[][];
  bucketsLegLPure: number[][];
  bucketsLegRPure: number[][];
  bodySliceMinY: number;
  bodySliceStepY: number;
  torsoMaxXPos: Float32Array;
  torsoMaxXNeg: Float32Array;
  armMinXPos: Float32Array;
  armMinXNeg: Float32Array;
  positions: Float32Array;
  normals: Float32Array;
  skinIndices: Float32Array;
  skinWeights: Float32Array;
}

// Triangle occlusion bits on MannequinBody:
// bit 1 = torso core (covered by any top, sleeveless tank, or outerwear)
// bit 2 = arms & outer shoulders (covered by long/short-sleeve tops & outerwear, kept visible for sleeveless tanks!)
// bit 4 = legs (covered by full-length 3D trousers/jeans)
interface GenderMannequin extends Armature {
  gender: Gender;
  rootGroup: Group;
  bodyMesh: SkinnedMesh;
  defaultHeadMesh: SkinnedMesh | null;
  skeleton: Skeleton;
  restQuats: Record<string, Quaternion>;
  standingQuats: Record<string, Quaternion>;
  standingSoles: SoleLine;
  restWorldDirs: Record<string, Vector3>;
  restMinFootY: number;
  upperArmLength: number;
  forearmLength: number;
  shoulderPos: Record<'leftArm' | 'rightArm', Vector3>;
  headRestPos: Vector3;
  headRestWorldInv: Matrix4;
  origBodyPos: Float32Array;
  origBodyIndices: Uint32Array;
  triFlags: Uint8Array;
  currentBodyMask: number;
  insetVest: boolean;
  skinDonor: SpatialSkinDonor;
  contour: LayerContour;
  shellGeometries: Record<string, BufferGeometry>;
}

interface WornGarment {
  id: string;
  garment: Garment;
  has3dGlb: boolean;
  materials: MeshStandardMaterial[];
  records: GarmentPanel[];
  loadToken: number;
  fit?: { girth: number; bottoms?: LayerContour; top?: LayerContour; contour: LayerContour };
}

interface Fade {
  materials: MeshStandardMaterial[];
  startedAt: number;
}

export interface MannequinRig {
  setMood(mood: Mood): void;
  setRotation(degrees: number): void;
  setZoom(zoom: number): void;
  setDetail(close: boolean): void;
  setInsets(top: number, bottom: number): void;
  setPose(pose: LivePose | null): void;
  setGarments(garments: Garment[]): void;
  setHead(avatarHead: LoadedAvatarHead | null): void;
  setBodyProfile(profile: BodyProfile | null): void;
  /** Capture the dressed figure, including the current angle and pose, as a JPEG. */
  captureOutfit(signal: AbortSignal): Promise<Blob | null>;
  dispose(): void;
}

function createFloorShadowTexture(): CanvasTexture {
  const SIZE = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE / 2);
  gradient.addColorStop(0, 'rgba(0,0,0,0.58)');
  gradient.addColorStop(0.50, 'rgba(0,0,0,0.24)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, SIZE, SIZE);
  return new CanvasTexture(canvas);
}

function createWovenNormalTexture(): CanvasTexture {
  const SIZE = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const warp = Math.sin(((x + (y % 4)) / 4) * Math.PI * 2);
      const weft = Math.cos(((y + (x % 4)) / 4) * Math.PI * 2);
      const idx = (y * SIZE + x) * 4;
      img.data[idx] = Math.round(128 + warp * 18);
      img.data[idx + 1] = Math.round(128 + weft * 18);
      img.data[idx + 2] = 248;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

function normalizeVertexColorsToRgb(geom: BufferGeometry) {
  const col = geom.getAttribute('color');
  if (!col) return;
  if (col.itemSize === 3) return;
  const rgb = new Float32Array(col.count * 3);
  for (let i = 0; i < col.count; i += 1) {
    rgb[i * 3] = col.getX(i);
    rgb[i * 3 + 1] = col.getY(i);
    rgb[i * 3 + 2] = col.getZ(i);
  }
  geom.setAttribute('color', new Float32BufferAttribute(rgb, 3));
}

/**
 * A dark training vest and shorts remain under the wardrobe. A signed distance
 * in rest coordinates keeps the edges smooth and identical on both renderers.
 */
function addBaseLayer(mesh: SkinnedMesh, body: boolean, insetVest = false) {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  const indices = geo.getAttribute('skinIndex');
  const weights = geo.getAttribute('skinWeight');
  const arms = mesh.skeleton.bones.map(b => /Arm|Hand|Finger/.test(b.name));
  const layer = geo.getAttribute('aBaseLayer') ?? new BufferAttribute(new Float32Array(pos.count).fill(-1), 1);
  if (body) {
    for (let i = 0; i < pos.count; ++i) {
      const x = Math.abs(pos.getX(i));
      const y = pos.getY(i);
      let arm = 0;
      for (let c = 0; c < 4; ++c) {
        if (arms[indices.getComponent(i, c)]) arm += weights.getComponent(i, c);
      }
      const shorts = Math.min(y - .66, 1.005 - y);
      // Widen the vest neckline across the collarbones without lowering it
      // on the chest. The straps stay behind the open hoodie collar.
      const neck = Math.hypot(x * .72, (y - 1.51) * .65) - .085;
      // Keep the dark base vest inside the opening of sleeveless tops.
      const armhole = insetVest
        ? .177 - .076 * Math.min(1, Math.max(0, (y - 1.20) / .10)) - x
        : .177 - .044 * Math.min(1, Math.max(0, (y - 1.28) / .084)) - x;
      const tank = Math.min(y - .994, 1.53 - y, neck, armhole);
      layer.setX(i, Math.min((.4 - arm) * .1, Math.max(tank, shorts)));
    }
  }
  layer.needsUpdate = true;
  geo.setAttribute('aBaseLayer', layer);
}

function ensureCylindricalUvs(geom: BufferGeometry) {
  if (geom.getAttribute('uv')) return;
  const pos = geom.getAttribute('position');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uvs[i * 2] = Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2) + 0.5;
    uvs[i * 2 + 1] = pos.getY(i) * 0.8;
  }
  geom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
}

function resolveGarmentGlbUrl(meshUrl: string, gender: Gender): string {
  if (meshUrl.includes('{gender}')) {
    return meshUrl.replace('{gender}', gender);
  }
  return meshUrl.includes('?') ? `${meshUrl}&gender=${gender}` : `${meshUrl}?gender=${gender}`;
}

function lookupPolarProfile(profile: number[], angle: number): number {
  const nAng = profile.length;
  const u = ((angle + Math.PI) / (2 * Math.PI)) * nAng - 0.5;
  const uFloor = Math.floor(u);
  const i0 = ((uFloor % nAng) + nAng) % nAng;
  const i1 = (i0 + 1) % nAng;
  const fa = u - uFloor;
  return profile[i0] * (1 - fa) + profile[i1] * fa;
}

function smoothCircularProfile(values: number[], passes: number): number[] {
  let cur = values.slice();
  const n = cur.length;
  for (let p = 0; p < passes; p += 1) {
    const next = new Array<number>(n);
    for (let i = 0; i < n; i += 1) {
      next[i] = 0.25 * cur[(i - 1 + n) % n] + 0.5 * cur[i] + 0.25 * cur[(i + 1) % n];
    }
    cur = next;
  }
  return cur;
}

interface HeadSkinSample {
  skinHex: string;
  hasBeard: boolean;
}

function sampleSkinProfileFromHead(templateRoot: Object3D): HeadSkinSample | null {
  const { box, scale, neckCx, neckCz, skin } = measurePortrait(templateRoot);
  const minY = box.min.y;
  const spanY = Math.max(box.max.y - minY, 0.05);
  const maxZ = box.max.z;
  const unit = 1 / scale;
  const mesh = skin.find(node => (node.material as MeshStandardMaterial)?.map?.image);
  if (!mesh) return null;
  const map = (mesh.material as MeshStandardMaterial).map!;
  const imgSrc = map.image as CanvasImageSource | undefined;
  if (!imgSrc) return null;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  try {
    ctx.drawImage(imgSrc, 0, 0, S, S);
  } catch {
    return null;
  }
  const data = ctx.getImageData(0, 0, S, S).data;
  const pos = mesh.geometry.getAttribute('position');
  const uv = mesh.geometry.getAttribute('uv');
  if (!pos || !uv) return null;

  const vTmp = new Vector3();
  const faceSamples: Array<{ luma: number; r: number; g: number; b: number }> = [];
  const rawNeckSamples: Array<{ luma: number; r: number; g: number; b: number; isFrontJaw: boolean }> = [];

  for (let i = 0; i < pos.count; i += 1) {
    vTmp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const yRel = (vTmp.y - minY) / spanY;
    const ax = Math.abs(vTmp.x - neckCx) / unit;
    const zFront = (maxZ - vTmp.z) / unit;
    const rNeck = Math.hypot((vTmp.x - neckCx) / unit, (vTmp.z - neckCz) / unit);

    const inCheeks = yRel > 0.36 && yRel < 0.52 && ax > 0.022 && ax < 0.056 && zFront < 0.055;
    const inForehead = yRel > 0.64 && yRel < 0.76 && ax < 0.042 && zFront < 0.048;
    const inBareNeck = yRel > 0.02 && yRel < 0.22 && rNeck < 0.078;
    const inFrontJaw = yRel > 0.04 && yRel < 0.17 && ax < 0.048 && (vTmp.z - neckCz) / unit > 0.015;
    if (!inCheeks && !inForehead && !inBareNeck && !inFrontJaw) continue;

    const u = Math.max(0, Math.min(1, uv.getX(i)));
    const v = Math.max(0, Math.min(1, uv.getY(i)));
    const px = Math.round(u * (S - 1));
    const py = map.flipY ? Math.round((1 - v) * (S - 1)) : Math.round(v * (S - 1));
    const idx = (py * S + px) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;

    if ((inCheeks || inForehead) && luma > 45 && luma < 248) {
      faceSamples.push({ luma, r, g, b });
    }
    if (inBareNeck || inFrontJaw) {
      rawNeckSamples.push({ luma, r, g, b, isFrontJaw: inFrontJaw });
    }
  }

  if (faceSamples.length < 12) return null;
  faceSamples.sort((a, b) => a.luma - b.luma);
  const fLo = Math.floor(faceSamples.length * 0.50);
  const fHi = Math.max(fLo + 1, Math.floor(faceSamples.length * 0.62));
  let fr = 0;
  let fg = 0;
  let fb = 0;
  for (let i = fLo; i < fHi; i += 1) {
    fr += faceSamples[i].r;
    fg += faceSamples[i].g;
    fb += faceSamples[i].b;
  }
  const fn = fHi - fLo;
  fr /= fn;
  fg /= fn;
  fb /= fn;
  const faceLuma = 0.299 * fr + 0.587 * fg + 0.114 * fb;

  // Filter bare neck skin pixels strictly: reject dark beard hair, stubble, deep chin shadows, and dark hanging hair.
  const cleanNeck: Array<{ luma: number; r: number; g: number; b: number }> = [];
  let frontJawTotal = 0;
  let frontJawDark = 0;
  for (let i = 0; i < rawNeckSamples.length; i += 1) {
    const s = rawNeckSamples[i];
    if (s.isFrontJaw) {
      frontJawTotal += 1;
      if (s.luma < faceLuma * 0.52) frontJawDark += 1;
    }
    if (s.luma > faceLuma * 0.72 && s.luma < 245 && s.r > s.g * 1.03 && s.g >= s.b * 0.96) {
      const dist = Math.hypot(s.r - fr, s.g - fg, s.b - fb);
      if (dist < 65) {
        cleanNeck.push({ luma: s.luma, r: s.r, g: s.g, b: s.b });
      }
    }
  }

  const hasBeard = frontJawTotal >= 20 && frontJawDark / frontJawTotal >= 0.22;

  let outR = fr;
  let outG = fg;
  let outB = fb;
  if (cleanNeck.length >= 20) {
    cleanNeck.sort((a, b) => a.luma - b.luma);
    // Use upper-middle lit bare neck skin (56th to 74th percentile) so hair shadows on the side of the neck
    // do not darken the body while keeping the user's authentic warm bare neck tone.
    const nLo = Math.floor(cleanNeck.length * 0.56);
    const nHi = Math.max(nLo + 1, Math.floor(cleanNeck.length * 0.74));
    let nr = 0;
    let ng = 0;
    let nb = 0;
    for (let i = nLo; i < nHi; i += 1) {
      nr += cleanNeck[i].r;
      ng += cleanNeck[i].g;
      nb += cleanNeck[i].b;
    }
    const nn = nHi - nLo;
    nr /= nn;
    ng /= nn;
    nb /= nn;
    outR = nr * 0.72 + fr * 0.28;
    outG = ng * 0.72 + fg * 0.28;
    outB = nb * 0.72 + fb * 0.28;
  }

  const r = Math.min(244, Math.round(outR));
  const g = Math.min(240, Math.round(outG));
  const b = Math.min(236, Math.round(outB));
  const hex = (v: number) => Math.max(0, v).toString(16).padStart(2, '0');
  return { skinHex: `#${hex(r)}${hex(g)}${hex(b)}`, hasBeard };
}

function applyHeadSkinSSS(mesh: Mesh, bodySkinUniform: { value: Color }, maxAnisotropy: number, renderer: StudioRenderer) {
  const oldMat = mesh.material as MeshStandardMaterial | undefined;
  if (!oldMat || !oldMat.map) return;

  oldMat.map.anisotropy = maxAnisotropy;
  if (oldMat.normalMap) oldMat.normalMap.anisotropy = maxAnisotropy;

  // Match envMapIntensity (0.78) and specularIntensity (0.45) to skinMat so the neck join never glows lighter!
  const phys = renderer.headMaterial({
    map: oldMat.map,
    side: oldMat.side,
    normalMap: oldMat.normalMap ?? null,
    normalScale: new Vector2(0.86, 0.86),
    roughnessMap: oldMat.roughnessMap ?? null,
    aoMap: oldMat.aoMap ?? null,
    aoMapIntensity: 0.28,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.06,
    sheenRoughness: 0.58,
    sheenColor: new Color(0xffdfd4),
    specularIntensity: 0.45,
    envMapIntensity: 0.78,
    ior: 1.40,
  }, bodySkinUniform);

  phys.onBeforeCompile = shader => {
    shader.uniforms.uBodySkin = bodySkinUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aNeckRimDist;\nvarying float vNeckRimDist;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNeckRimDist = aNeckRimDist;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vNeckRimDist;\nuniform vec3 uBodySkin;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float texLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
         float bodyLuma = max(dot(uBodySkin, vec3(0.2126, 0.7152, 0.0722)), 0.01);
         // Keep dark beard bristles crisp while blending bare neck skin smoothly over 3.2 cm into uBodySkin.
         float skinMask = smoothstep(bodyLuma * 0.30, bodyLuma * 0.66, texLuma);
         float rawNeckBlend = 1.0 - smoothstep(0.001, 0.032, vNeckRimDist);
         float rimForce = 1.0 - smoothstep(0.000, 0.0045, vNeckRimDist);
         float neckBlend = max(rimForce, rawNeckBlend * skinMask);
         diffuseColor.rgb = mix(diffuseColor.rgb, uBodySkin, neckBlend * 0.98);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = mix(roughnessFactor, 0.64, 1.0 - smoothstep(0.001, 0.028, vNeckRimDist));`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
         #ifdef USE_AOMAP
           float rimAoFade = 1.0 - smoothstep(0.001, 0.026, vNeckRimDist);
           reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse / max(ambientOcclusion, 0.25), rimAoFade);
         #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         float neckNormalFade = 1.0 - smoothstep(0.000, 0.024, vNeckRimDist);
         normal = normalize(mix(normal, nonPerturbedNormal, neckNormalFade));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 sssTint = vec3(1.0, 0.35, 0.22);
         float dirLuma = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722));
         float wrap = clamp(1.0 - dirLuma * 1.4, 0.0, 1.0);
         float sssMask = smoothstep(0.001, 0.028, vNeckRimDist);
         outgoingLight += diffuseColor.rgb * sssTint * (0.020 * wrap * sssMask);
         #include <opaque_fragment>`,
      );
  };
  mesh.material = phys;
}

interface BuiltWeldedHead {
  group: Group;
  face: Group;
  neckProfile: number[];
}

function adaptMannequinNeckToProfile(gm: GenderMannequin, userProfile: number[] | null, bodyGirth: number) {
  const geom = gm.bodyMesh.geometry;
  const pos = geom.getAttribute('position');
  const orig = gm.origBodyPos;
  const count = pos.count;

  if (!userProfile) {
    for (let i = 0; i < count; i += 1) {
      pos.setXYZ(i, orig[i * 3], orig[i * 3 + 1], orig[i * 3 + 2]);
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
    return;
  }

  const meta = MANNEQUIN_NECK_META[gm.gender];
  const tcx = meta.neckCenterX;
  const tcz = meta.neckCenterZ;
  const yJoin = meta.neckWeldY;
  const rOuter = gm.gender === 'male' ? 0.095 : 0.084;
  const invGirth = 1 / Math.max(bodyGirth, 0.5);

  for (let i = 0; i < count; i += 1) {
    const x = orig[i * 3];
    const y = orig[i * 3 + 1];
    const z = orig[i * 3 + 2];
    if (y < 1.472) {
      pos.setXYZ(i, x, y, z);
      continue;
    }
    const dx = x - tcx;
    const dz = z - tcz;
    const r = Math.hypot(dx, dz);
    if (r < 1e-4 || r > rOuter + 0.024) {
      pos.setXYZ(i, x, y, z);
      continue;
    }
    const radRaw = Math.max(0, Math.min(1, (rOuter + 0.02 - r) / 0.024));
    const radW = radRaw * radRaw * (3 - 2 * radRaw);
    if (radW < 1e-4) {
      pos.setXYZ(i, x, y, z);
      continue;
    }
    const ang = Math.atan2(dz, dx);
    // Target radius in bodyMesh local space (girthGroup multiplies X and Z by bodyGirth)
    const rTarget = lookupPolarProfile(userProfile, ang) * invGirth;
    let rNew = r;
    if (y <= yJoin + 0.002) {
      const ty = Math.max(0, Math.min(1, (y - 1.472) / (yJoin + 0.002 - 1.472)));
      const sy = ty * ty * (3 - 2 * ty);
      rNew = r * (1 - sy * radW) + rTarget * (sy * radW);
    } else {
      rNew = Math.min(r, rTarget * 0.96);
    }
    pos.setXYZ(i, tcx + rNew * Math.cos(ang), y, tcz + rNew * Math.sin(ang));
  }

  pos.needsUpdate = true;
  geom.computeVertexNormals();
  smoothNeckNormals(geom, meta, 1);
}

function buildWeldedHeadForGender(
  templateRoot: Object3D,
  gender: Gender,
  bodySkinUniform: { value: Color },
  maxAnisotropy: number,
  bodyGirth: number,
  renderer: StudioRenderer,
  heightCm?: number,
): BuiltWeldedHead {
  const meta = MANNEQUIN_NECK_META[gender];
  const group = new Group();

  const face = new Group();
  group.add(face);
  const { box: rawBox, scale, neckCx, neckCz, skin, hair, flux } = measurePortrait(templateRoot, heightCm);
  const weldBaseY = meta.neckWeldY - 0.002;

  const worldCx = meta.neckCenterX * bodyGirth;
  const worldCz = meta.neckCenterZ * bodyGirth;
  const yJoin = meta.neckWeldY;

  const clonedMeshes: SkinnedMesh[] = [];
  const nAng = 36;
  const userBins: number[][] = Array.from({ length: nAng }, () => []);
  const rCap = gender === 'female' ? 0.068 : 0.076;

  const fit = new Matrix4().makeScale(scale, scale, scale).setPosition(
    worldCx - neckCx * scale, weldBaseY - rawBox.min.y * scale, worldCz - neckCz * scale,
  );
  for (const source of hair) {
    // Hair keeps its own material and rigid shape, independent of neck fitting and expressions.
    const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld).applyMatrix4(fit);
    const material = Array.isArray(source.material) ? source.material.map(m => m.clone()) : source.material.clone();
    const clone = new Mesh(geometry, material);
    clone.name = source.name;
    clone.castShadow = clone.receiveShadow = true;
    group.add(clone);
  }
  for (const srcMesh of skin) {
    const geom = srcMesh.geometry.clone();
    geom.applyMatrix4(srcMesh.matrixWorld).applyMatrix4(fit);
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i += 1) {
      const xw = pos.getX(i);
      const yw = pos.getY(i);
      const zw = pos.getZ(i);

      if (yw >= yJoin + 0.001 && yw <= yJoin + 0.016) {
        const dx = xw - worldCx;
        const dz = zw - worldCz;
        const r = Math.hypot(dx, dz);
        if (r > 0.035 && r < rCap) {
          const ang = Math.atan2(dz, dx);
          const bi = Math.floor((((ang + Math.PI) / (2 * Math.PI)) * nAng) % nAng);
          userBins[(bi + nAng) % nAng].push(r);
        }
      }
    }
    const clone = new SkinnedMesh(geom, srcMesh.material);
    clone.castShadow = clone.receiveShadow = true;
    clone.userData = srcMesh.userData;
    bindFaceExpressions(clone, srcMesh, scale, neckCx, neckCz, rawBox.min.y, worldCx, worldCz, weldBaseY);
    clonedMeshes.push(clone);
    face.add(clone);
  }

  // Compute smoothed 36-angle natural neck profile for this user, clamped gently around mannequin anatomy
  const metaTopRow = meta.profileRadii[meta.profileRadii.length - 1];
  const rawProfile: number[] = new Array<number>(nAng);
  for (let bi = 0; bi < nAng; bi += 1) {
    const ang = -Math.PI + (bi + 0.5) * ((2 * Math.PI) / nAng);
    const rMeta = lookupPolarProfile(metaTopRow, ang) * bodyGirth;
    const bin = userBins[bi];
    if (bin.length >= 3) {
      bin.sort((a, b) => a - b);
      const med = bin[Math.floor(bin.length * 0.5)];
      rawProfile[bi] = Math.max(rMeta * 0.78, Math.min(rMeta * 1.18, med));
    } else {
      rawProfile[bi] = rMeta;
    }
  }
  const neckProfile = smoothCircularProfile(rawProfile, 4);

  for (const mesh of clonedMeshes) {
    const geom = mesh.geometry;
    fitNeckRim(geom, meta, bodyGirth, angle => lookupPolarProfile(neckProfile, angle), flux, scale);
    if (!(geom.userData.features || mesh.userData.features) || !geom.getAttribute('normal')) geom.computeVertexNormals();
    smoothNeckNormals(geom, meta, bodyGirth);
    const material = mesh.material;
    if (flux && material instanceof MeshBasicMaterial && material.map) {
      // The export already cut the outline into the geometry. A second alpha
      // cutoff on the filtered texture opens holes along the curl edges.
      material.map.anisotropy = maxAnisotropy;
      mesh.material = renderer.bakedHeadMaterial(material.map, bodySkinUniform);
    } else {
      applyHeadSkinSSS(mesh, bodySkinUniform, maxAnisotropy, renderer);
    }
  }

  return { group, face, neckProfile };
}

const BODY_SLICE_MIN_Y = 0.84;
const BODY_SLICE_STEP_Y = 0.02;
const BODY_SLICE_COUNT = 25; // covers y = 0.84m .. 1.32m

function interpBodySlice(y: number, values: Float32Array): number {
  const f = (y - BODY_SLICE_MIN_Y) / BODY_SLICE_STEP_Y;
  if (f <= 0) return values[0];
  if (f >= values.length - 1) return values[values.length - 1];
  const k = Math.floor(f);
  const t = f - k;
  return values[k] * (1 - t) + values[k + 1] * t;
}

function buildSpatialSkinDonor(bodyMesh: SkinnedMesh): SpatialSkinDonor {
  const geom = bodyMesh.geometry;
  if (!geom.getAttribute('normal')) geom.computeVertexNormals();
  const pos = geom.getAttribute('position');
  const nrm = geom.getAttribute('normal');
  const si = geom.getAttribute('skinIndex');
  const sw = geom.getAttribute('skinWeight');
  const count = pos.count;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const skinIndices = new Float32Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const armLBones = new Set<number>();
  const armRBones = new Set<number>();
  const legLBones = new Set<number>();
  const legRBones = new Set<number>();
  const bones = bodyMesh.skeleton?.bones ?? [];
  for (let b = 0; b < bones.length; b += 1) {
    const key = normalizeBoneKey(bones[b].name);
    if (key === 'UpperArmL' || key === 'LowerArmL' || key === 'HandL') armLBones.add(b);
    else if (key === 'UpperArmR' || key === 'LowerArmR' || key === 'HandR') armRBones.add(b);
    else if (key === 'UpperLegL' || key === 'LowerLegL' || key === 'FootL') legLBones.add(b);
    else if (key === 'UpperLegR' || key === 'LowerLegR' || key === 'FootR') legRBones.add(b);
  }

  const bucketMinY = 0;
  const bucketStepY = 0.05;
  const numBuckets = 40;
  const makeBuckets = (): number[][] => Array.from({ length: numBuckets }, () => []);
  const buckets = makeBuckets();
  const bucketsTorsoPure = makeBuckets();
  const bucketsArmLPure = makeBuckets();
  const bucketsArmRPure = makeBuckets();
  const bucketsLegLPure = makeBuckets();
  const bucketsLegRPure = makeBuckets();

  const torsoMaxXPos = new Float32Array(BODY_SLICE_COUNT).fill(0);
  const torsoMaxXNeg = new Float32Array(BODY_SLICE_COUNT).fill(0);
  const armMinXPos = new Float32Array(BODY_SLICE_COUNT).fill(9);
  const armMinXNeg = new Float32Array(BODY_SLICE_COUNT).fill(9);

  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    normals[i * 3] = nrm.getX(i);
    normals[i * 3 + 1] = nrm.getY(i);
    normals[i * 3 + 2] = nrm.getZ(i);

    const i0 = si.getX(i);
    const i1 = si.getY(i);
    const i2 = si.getZ(i);
    const i3 = si.getW(i);
    const w0 = sw.getX(i);
    const w1 = sw.getY(i);
    const w2 = sw.getZ(i);
    const w3 = sw.getW(i);
    skinIndices[i * 4] = i0;
    skinIndices[i * 4 + 1] = i1;
    skinIndices[i * 4 + 2] = i2;
    skinIndices[i * 4 + 3] = i3;
    skinWeights[i * 4] = w0;
    skinWeights[i * 4 + 1] = w1;
    skinWeights[i * 4 + 2] = w2;
    skinWeights[i * 4 + 3] = w3;

    const bi = Math.max(0, Math.min(numBuckets - 1, Math.floor((y - bucketMinY) / bucketStepY)));
    buckets[bi].push(i);

    let wAL = 0;
    let wAR = 0;
    let wLL = 0;
    let wLR = 0;
    const idxArr = [i0, i1, i2, i3];
    const wgtArr = [w0, w1, w2, w3];
    for (let c = 0; c < 4; c += 1) {
      const bw = wgtArr[c];
      if (bw <= 0.001) continue;
      const bIdx = idxArr[c];
      if (armLBones.has(bIdx)) wAL += bw;
      else if (armRBones.has(bIdx)) wAR += bw;
      else if (legLBones.has(bIdx)) wLL += bw;
      else if (legRBones.has(bIdx)) wLR += bw;
    }

    const isPureArmL = wAL > 0.85;
    const isPureArmR = wAR > 0.85;
    if (isPureArmL) bucketsArmLPure[bi].push(i);
    else if (isPureArmR) bucketsArmRPure[bi].push(i);
    else if (wAL + wAR < 0.05) bucketsTorsoPure[bi].push(i);

    if (wLL > 0.85) bucketsLegLPure[bi].push(i);
    else if (wLR > 0.85) bucketsLegRPure[bi].push(i);

    if (y >= BODY_SLICE_MIN_Y - 0.025 && y <= BODY_SLICE_MIN_Y + (BODY_SLICE_COUNT - 1) * BODY_SLICE_STEP_Y + 0.025) {
      const isNonArm = wAL < 0.5 && wAR < 0.5;
      for (let s = 0; s < BODY_SLICE_COUNT; s += 1) {
        const ys = BODY_SLICE_MIN_Y + s * BODY_SLICE_STEP_Y;
        if (Math.abs(y - ys) >= 0.025) continue;
        if (isNonArm) {
          if (x > 0.08 && x > torsoMaxXPos[s]) torsoMaxXPos[s] = x;
          if (-x > 0.08 && -x > torsoMaxXNeg[s]) torsoMaxXNeg[s] = -x;
        }
        if (isPureArmL && x > 0.05 && x < armMinXPos[s]) armMinXPos[s] = x;
        if (isPureArmR && -x > 0.05 && -x < armMinXNeg[s]) armMinXNeg[s] = -x;
      }
    }
  }

  for (let s = 0; s < BODY_SLICE_COUNT; s += 1) {
    if (torsoMaxXPos[s] <= 0) torsoMaxXPos[s] = 0.155;
    if (torsoMaxXNeg[s] <= 0) torsoMaxXNeg[s] = 0.155;
    if (armMinXPos[s] > 5) armMinXPos[s] = torsoMaxXPos[s] + 0.05;
    if (armMinXNeg[s] > 5) armMinXNeg[s] = torsoMaxXNeg[s] + 0.05;
  }

  return {
    bucketMinY,
    bucketStepY,
    buckets,
    bucketsTorsoPure,
    bucketsArmLPure,
    bucketsArmRPure,
    bucketsLegLPure,
    bucketsLegRPure,
    bodySliceMinY: BODY_SLICE_MIN_Y,
    bodySliceStepY: BODY_SLICE_STEP_Y,
    torsoMaxXPos,
    torsoMaxXNeg,
    armMinXPos,
    armMinXNeg,
    positions,
    normals,
    skinIndices,
    skinWeights,
  };
}

const SLEEVE_CUT_TOP_Y = 1.245;
const SLEEVE_ISO_END_Y = 1.18;

/**
 * Separates any fused inner-sleeve-to-torso cloth bridge below the natural armpit gusset,
 * stitches a watertight rounded seam ribbon along each cut lip so raised arms never expose holes,
 * and returns a per-vertex limb region array (0 = torso, +1 = left arm, -1 = right arm).
 */
function separateFusedSleeveBridges(geom: BufferGeometry, donor: SpatialSkinDonor): Int8Array | null {
  const posAttr = geom.getAttribute('position');
  const origCount = posAttr.count;

  // Skip sleeveless tops/tanks (no fabric extending into the arm corridor)
  let maxArmX = 0;
  for (let i = 0; i < origCount; i += 1) {
    const gy = posAttr.getY(i);
    if (gy >= 0.9 && gy <= 1.3) {
      const ax = Math.abs(posAttr.getX(i));
      if (ax > maxArmX) maxArmX = ax;
    }
  }
  if (maxArmX < 0.22) return null;

  // Build per-side split curves sitting inside the garment's front-back Z-thickness valley
  // strictly between the mannequin torso surface and mannequin inner arm surface.
  const buildSplitCurve = (sgn: 1 | -1): Float32Array => {
    const torsoMax = sgn > 0 ? donor.torsoMaxXPos : donor.torsoMaxXNeg;
    const armMin = sgn > 0 ? donor.armMinXPos : donor.armMinXNeg;
    const raw = new Float32Array(BODY_SLICE_COUNT);

    // Pre-bin garment vertices into the 25 Y slices for fast O(N) valley scanning
    const sliceXs: number[][] = Array.from({ length: BODY_SLICE_COUNT }, () => []);
    const sliceZs: number[][] = Array.from({ length: BODY_SLICE_COUNT }, () => []);
    for (let i = 0; i < origCount; i += 1) {
      const gy = posAttr.getY(i);
      const sx = sgn * posAttr.getX(i);
      if (sx < 0.12 || gy < BODY_SLICE_MIN_Y - 0.022 || gy > BODY_SLICE_MIN_Y + (BODY_SLICE_COUNT - 1) * BODY_SLICE_STEP_Y + 0.022) {
        continue;
      }
      const gz = posAttr.getZ(i);
      const sCenter = Math.round((gy - BODY_SLICE_MIN_Y) / BODY_SLICE_STEP_Y);
      for (let ds = -1; ds <= 1; ds += 1) {
        const s = sCenter + ds;
        if (s < 0 || s >= BODY_SLICE_COUNT) continue;
        if (Math.abs(gy - (BODY_SLICE_MIN_Y + s * BODY_SLICE_STEP_Y)) < 0.022) {
          sliceXs[s].push(sx);
          sliceZs[s].push(gz);
        }
      }
    }

    for (let s = 0; s < BODY_SLICE_COUNT; s += 1) {
      const lo = torsoMax[s] + 0.012;
      const hi = Math.max(lo + 0.004, armMin[s] - 0.01);
      const defaultX = 0.5 * (lo + hi);
      const xs = sliceXs[s];
      const zs = sliceZs[s];
      if (xs.length >= 20 && hi > lo + 0.004) {
        let bestX = defaultX;
        let bestScore = Infinity;
        const steps = Math.max(2, Math.floor((hi - lo) / 0.005));
        for (let st = 0; st <= steps; st += 1) {
          const xc = lo + (hi - lo) * (st / steps);
          let zMin = Infinity;
          let zMax = -Infinity;
          let hits = 0;
          for (let k = 0; k < xs.length; k += 1) {
            if (Math.abs(xs[k] - xc) < 0.006) {
              const zv = zs[k];
              if (zv < zMin) zMin = zv;
              if (zv > zMax) zMax = zv;
              hits += 1;
            }
          }
          const thick = hits >= 2 ? zMax - zMin : 0;
          const score = thick + 0.25 * Math.abs(xc - defaultX);
          if (score < bestScore) {
            bestScore = score;
            bestX = xc;
          }
        }
        raw[s] = bestX;
      } else {
        raw[s] = defaultX;
      }
    }

    const smooth = new Float32Array(BODY_SLICE_COUNT);
    for (let s = 0; s < BODY_SLICE_COUNT; s += 1) {
      const a = raw[Math.max(0, s - 1)];
      const b = raw[s];
      const c = raw[Math.min(BODY_SLICE_COUNT - 1, s + 1)];
      smooth[s] = Math.max(torsoMax[s] + 0.01, Math.min((a + b + c) / 3, armMin[s] - 0.008));
    }
    return smooth;
  };

  const splitPos = buildSplitCurve(1);
  const splitNeg = buildSplitCurve(-1);

  const region = new Int8Array(origCount);
  for (let i = 0; i < origCount; i += 1) {
    const gx = posAttr.getX(i);
    const gy = posAttr.getY(i);
    if (gx > interpBodySlice(gy, splitPos)) region[i] = 1;
    else if (gx < -interpBodySlice(gy, splitNeg)) region[i] = -1;
  }

  const indexAttr = geom.getIndex();
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(origCount / 3);
  if (triCount === 0) return region;

  const keptTris: number[] = [];
  // Four cut lip vertex sets: [sidePos_arm, sidePos_torso, sideNeg_arm, sideNeg_torso]
  const lipSets: [Set<number>, Set<number>, Set<number>, Set<number>] = [
    new Set(), new Set(), new Set(), new Set(),
  ];
  let droppedCount = 0;

  for (let t = 0; t < triCount; t += 1) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const r0 = region[i0];
    const r1 = region[i1];
    const r2 = region[i2];
    if (r0 !== r1 || r1 !== r2) {
      const cy = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
      if (cy < SLEEVE_CUT_TOP_Y) {
        droppedCount += 1;
        const sideIsPos = r0 === 1 || r1 === 1 || r2 === 1;
        const baseSlot = sideIsPos ? 0 : 2;
        const triVerts = [i0, i1, i2];
        const triRegs = [r0, r1, r2];
        for (let k = 0; k < 3; k += 1) {
          lipSets[baseSlot + (triRegs[k] !== 0 ? 0 : 1)].add(triVerts[k]);
        }
        continue;
      }
    }
    keptTris.push(i0, i1, i2);
  }

  if (droppedCount === 0) return region;

  // Track which original vertices remain attached to at least one kept face
  const usedInKept = new Uint8Array(origCount);
  for (let k = 0; k < keptTris.length; k += 1) {
    usedInKept[keptTris[k]] = 1;
  }

  const uvAttr = geom.getAttribute('uv');
  const colAttr = geom.getAttribute('color');
  let hasDualAtlas = false;
  if (uvAttr) {
    const sampleStep = Math.max(1, Math.floor(uvAttr.count / 200));
    for (let i = 0; i < uvAttr.count; i += sampleStep) {
      if (uvAttr.getX(i) > 0.58) {
        hasDualAtlas = true;
        break;
      }
    }
  }

  const newPos: number[] = [];
  const newUvs: number[] = [];
  const newColors: number[] = [];
  const newRegs: number[] = [];
  const extraTris: number[] = [];
  const colItemSize = colAttr ? colAttr.itemSize : 0;

  const lipMeta: Array<{ side: 1 | -1; reg: number }> = [
    { side: 1, reg: 1 },
    { side: 1, reg: 0 },
    { side: -1, reg: -1 },
    { side: -1, reg: 0 },
  ];

  for (let slot = 0; slot < 4; slot += 1) {
    const { side, reg } = lipMeta[slot];
    const validVerts: number[] = [];
    for (const vi of lipSets[slot]) {
      if (usedInKept[vi]) validVerts.push(vi);
    }
    if (validVerts.length < 6) continue;

    // Split lip into front (+Z) and back (-Z) chains using local 2.5cm Y-slice midpoint
    const zMinByBin = new Map<number, number>();
    const zMaxByBin = new Map<number, number>();
    for (const vi of validVerts) {
      const bin = Math.round(posAttr.getY(vi) / 0.025);
      const zv = posAttr.getZ(vi);
      const curMin = zMinByBin.get(bin);
      const curMax = zMaxByBin.get(bin);
      if (curMin === undefined || zv < curMin) zMinByBin.set(bin, zv);
      if (curMax === undefined || zv > curMax) zMaxByBin.set(bin, zv);
    }

    const frontChain: number[] = [];
    const backChain: number[] = [];
    for (const vi of validVerts) {
      const bin = Math.round(posAttr.getY(vi) / 0.025);
      const zMid = 0.5 * ((zMinByBin.get(bin) ?? 0) + (zMaxByBin.get(bin) ?? 0));
      if (posAttr.getZ(vi) >= zMid) frontChain.push(vi);
      else backChain.push(vi);
    }
    if (frontChain.length < 2 || backChain.length < 2) continue;

    frontChain.sort((a, b) => posAttr.getY(a) - posAttr.getY(b));
    backChain.sort((a, b) => posAttr.getY(a) - posAttr.getY(b));

    const pairs: Array<[number, number]> = [];
    let fi = 0;
    let bi = 0;
    while (fi < frontChain.length && bi < backChain.length) {
      const f0 = frontChain[fi];
      const b0 = backChain[bi];
      if (Math.abs(posAttr.getY(f0) - posAttr.getY(b0)) <= 0.06) {
        pairs.push([f0, b0]);
      }
      if (fi === frontChain.length - 1 && bi === backChain.length - 1) break;
      if (
        bi === backChain.length - 1
        || (fi < frontChain.length - 1 && posAttr.getY(frontChain[fi + 1]) <= posAttr.getY(backChain[bi + 1]))
      ) {
        fi += 1;
      } else {
        bi += 1;
      }
    }
    if (pairs.length < 2) continue;

    const armMinArr = side > 0 ? donor.armMinXPos : donor.armMinXNeg;
    const torsoMaxArr = side > 0 ? donor.torsoMaxXPos : donor.torsoMaxXNeg;
    const midIndices: number[] = [];

    for (let k = 0; k < pairs.length; k += 1) {
      const [f0, b0] = pairs[k];
      const my = 0.5 * (posAttr.getY(f0) + posAttr.getY(b0));
      const mz = 0.5 * (posAttr.getZ(f0) + posAttr.getZ(b0));
      const baseX = 0.5 * (posAttr.getX(f0) + posAttr.getX(b0));
      const mx = reg !== 0
        ? side * Math.min(Math.abs(baseX), interpBodySlice(my, armMinArr) - 0.015)
        : side * Math.max(Math.abs(baseX), interpBodySlice(my, torsoMaxArr) + 0.012);

      const newIdx = origCount + newRegs.length;
      newPos.push(mx, my, mz);
      newRegs.push(reg);
      if (uvAttr) {
        if (hasDualAtlas) {
          // Sample seamless, shadow-free woven fabric from the back-atlas quadrant
          newUvs.push(0.75, 0.5);
        } else {
          newUvs.push(uvAttr.getX(f0), uvAttr.getY(f0));
        }
      }
      if (colAttr) {
        newColors.push(colAttr.getX(f0), colAttr.getY(f0), colAttr.getZ(f0));
        if (colItemSize === 4) newColors.push(colAttr.getW(f0));
      }
      midIndices.push(newIdx);
    }

    const getCoord = (vi: number, axis: 0 | 1 | 2): number => {
      if (vi < origCount) {
        return axis === 0 ? posAttr.getX(vi) : axis === 1 ? posAttr.getY(vi) : posAttr.getZ(vi);
      }
      return newPos[(vi - origCount) * 3 + axis];
    };

    const wantX = reg !== 0 ? -side : side;
    const emitRibbonTri = (v0: number, v1: number, v2: number) => {
      if (v0 === v1 || v1 === v2 || v0 === v2) return;
      const e1y = getCoord(v1, 1) - getCoord(v0, 1);
      const e1z = getCoord(v1, 2) - getCoord(v0, 2);
      const e2y = getCoord(v2, 1) - getCoord(v0, 1);
      const e2z = getCoord(v2, 2) - getCoord(v0, 2);
      const nx = e1y * e2z - e1z * e2y;
      if (nx * wantX < 0) extraTris.push(v0, v2, v1);
      else extraTris.push(v0, v1, v2);
    };

    for (let k = 0; k < pairs.length - 1; k += 1) {
      const [f0, b0] = pairs[k];
      const [f1, b1] = pairs[k + 1];
      if (Math.abs(posAttr.getY(f1) - posAttr.getY(f0)) > 0.055 || Math.abs(posAttr.getY(b1) - posAttr.getY(b0)) > 0.055) {
        continue;
      }
      const m0 = midIndices[k];
      const m1 = midIndices[k + 1];
      emitRibbonTri(f0, m0, m1);
      emitRibbonTri(f0, m1, f1);
      emitRibbonTri(m0, b0, b1);
      emitRibbonTri(m0, b1, m1);
    }
  }

  const addedVerts = newRegs.length;
  const totalVerts = origCount + addedVerts;
  const mergedReg = new Int8Array(totalVerts);
  mergedReg.set(region, 0);
  for (let i = 0; i < addedVerts; i += 1) mergedReg[origCount + i] = newRegs[i];

  if (addedVerts > 0) {
    const outPos = new Float32Array(totalVerts * 3);
    for (let i = 0; i < origCount; i += 1) {
      outPos[i * 3] = posAttr.getX(i);
      outPos[i * 3 + 1] = posAttr.getY(i);
      outPos[i * 3 + 2] = posAttr.getZ(i);
    }
    outPos.set(newPos, origCount * 3);
    geom.setAttribute('position', new Float32BufferAttribute(outPos, 3));

    if (uvAttr) {
      const outUv = new Float32Array(totalVerts * 2);
      for (let i = 0; i < origCount; i += 1) {
        outUv[i * 2] = uvAttr.getX(i);
        outUv[i * 2 + 1] = uvAttr.getY(i);
      }
      outUv.set(newUvs, origCount * 2);
      const uvBuf = new Float32BufferAttribute(outUv, 2);
      geom.setAttribute('uv', uvBuf);
      geom.setAttribute('uv1', uvBuf);
    }
    if (colAttr) {
      const outCol = new Float32Array(totalVerts * colItemSize);
      for (let i = 0; i < origCount; i += 1) {
        outCol[i * colItemSize] = colAttr.getX(i);
        outCol[i * colItemSize + 1] = colAttr.getY(i);
        outCol[i * colItemSize + 2] = colAttr.getZ(i);
        if (colItemSize === 4) outCol[i * colItemSize + 3] = colAttr.getW(i);
      }
      outCol.set(newColors, origCount * colItemSize);
      geom.setAttribute('color', new Float32BufferAttribute(outCol, colItemSize));
    }
    // Remove stale tangent or extra attributes whose length no longer matches totalVerts
    for (const attrName of Object.keys(geom.attributes)) {
      if (attrName !== 'position' && attrName !== 'uv' && attrName !== 'uv1' && attrName !== 'color' && attrName !== 'normal') {
        geom.deleteAttribute(attrName);
      }
    }
    geom.deleteAttribute('normal');
  }

  const finalIdx = new Uint32Array(keptTris.length + extraTris.length);
  finalIdx.set(keptTris, 0);
  finalIdx.set(extraTris, keptTris.length);
  geom.setIndex(new Uint32BufferAttribute(finalIdx, 1));
  return mergedReg;
}

/** Detect split trouser/shorts legs (not skirts) so left and right legs receive isolated bone weights below crotch. */
function detectSplitBottomLegs(geom: BufferGeometry): boolean {
  const pos = geom.getAttribute('position');
  let lowerCount = 0;
  let centerCount = 0;
  let minY = Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    const gy = pos.getY(i);
    if (gy < minY) minY = gy;
  }
  const probeLo = Math.max(minY + 0.04, 0.25);
  const probeHi = Math.min(probeLo + 0.22, 0.68);
  for (let i = 0; i < pos.count; i += 1) {
    const gy = pos.getY(i);
    if (gy < probeLo || gy > probeHi) continue;
    lowerCount += 1;
    if (Math.abs(pos.getX(i)) < 0.015) centerCount += 1;
  }
  return lowerCount > 40 && centerCount / lowerCount < 0.015;
}

function bindGarmentGeometryToSkeleton(
  srcGeom: BufferGeometry,
  worldMat: Matrix4,
  donor: SpatialSkinDonor,
  skeleton: Skeleton,
  material: MeshStandardMaterial,
  category: Category,
  panel: string,
): GarmentPanel {
  const geom = srcGeom.clone();
  geom.applyMatrix4(worldMat);
  const uv0 = geom.getAttribute('uv');
  if (uv0 && !geom.getAttribute('uv1')) {
    geom.setAttribute('uv1', uv0);
  }

  let sleeveRegion: Int8Array | null = null;
  let fusedSleeves: Int8Array | undefined;
  let splitLegs = false;
  // Pattern garments already have separate sleeves and legs. The seam cutter is only
  // needed for older saved garments made from a single surface.
  if (/^(bodice|sleeve|hood|collar|cuff)/i.test(panel)) {
    const arm = panel.match(/^(?:sleeve|cuff)_(left|right)/i);
    sleeveRegion = new Int8Array(geom.getAttribute('position').count).fill(arm ? (arm[1] === 'left' ? 1 : -1) : 0);
  } else if (panel === 'skirt' || panel === 'waistband') {
    // At hip height the closest body points may belong to the hands.
    sleeveRegion = new Int8Array(geom.getAttribute('position').count);
  } else if (panel.startsWith('leg_')) {
    splitLegs = true;
  } else if (category === 'tops' || category === 'outerwear') {
    sleeveRegion = separateFusedSleeveBridges(geom, donor);
    fusedSleeves = sleeveRegion ?? undefined;
  } else if (category === 'bottoms') {
    splitLegs = detectSplitBottomLegs(geom);
  }

  const pos = geom.getAttribute('position');
  const hip = skeleton.bones.findIndex(b => b.name === 'Hips');
  const joinedHem = panel === 'skirt' || panel === 'bodice';
  const vCount = pos.count;
  const pristinePos = new Float32Array(vCount * 3);
  const outIdx = new Uint16Array(vCount * 4);
  const outWgt = new Float32Array(vCount * 4);

  const {
    bucketMinY,
    bucketStepY,
    buckets,
    bucketsTorsoPure,
    bucketsArmLPure,
    bucketsArmRPure,
    bucketsLegLPure,
    bucketsLegRPure,
    positions,
    skinIndices,
    skinWeights,
  } = donor;
  const maxB = buckets.length - 1;
  const kTop = 10;
  const nearV = new Int32Array(kTop);
  const nearD2 = new Float64Array(kTop);
  const boneAccum = new Map<number, number>();

  const accumulateFromBuckets = (
    bucketSet: number[][],
    gx: number,
    gy: number,
    gz: number,
    blendWeight: number,
  ): number => {
    nearV.fill(-1);
    nearD2.fill(Infinity);
    const bCenter = Math.max(0, Math.min(maxB, Math.floor((gy - bucketMinY) / bucketStepY)));

    for (let db = -2; db <= 2; db += 1) {
      const bi = bCenter + db;
      if (bi < 0 || bi > maxB) continue;
      const list = bucketSet[bi];
      for (let k = 0; k < list.length; k += 1) {
        const vi = list[k];
        const dx = gx - positions[vi * 3];
        const dy = gy - positions[vi * 3 + 1];
        const dz = gz - positions[vi * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < nearD2[kTop - 1]) {
          let posIns = kTop - 1;
          while (posIns > 0 && d2 < nearD2[posIns - 1]) {
            nearD2[posIns] = nearD2[posIns - 1];
            nearV[posIns] = nearV[posIns - 1];
            posIns -= 1;
          }
          nearD2[posIns] = d2;
          nearV[posIns] = vi;
        }
      }
    }

    let found = 0;
    let localTotal = 0;
    for (let m = 0; m < kTop; m += 1) {
      const vi = nearV[m];
      if (vi < 0) continue;
      found += 1;
      const wSpatial = 1 / (nearD2[m] + 0.0025);
      for (let c = 0; c < 4; c += 1) {
        const bw = skinWeights[vi * 4 + c];
        if (bw > 0.001) localTotal += bw * wSpatial;
      }
    }
    if (found < 2 || localTotal <= 1e-9) return 0;

    const normScale = blendWeight / localTotal;
    for (let m = 0; m < kTop; m += 1) {
      const vi = nearV[m];
      if (vi < 0) continue;
      const wSpatial = (1 / (nearD2[m] + 0.0025)) * normScale;
      for (let c = 0; c < 4; c += 1) {
        const bw = skinWeights[vi * 4 + c];
        if (bw > 0.001) {
          const bi = skinIndices[vi * 4 + c];
          boneAccum.set(bi, (boneAccum.get(bi) ?? 0) + bw * wSpatial);
        }
      }
    }
    return found;
  };

  for (let i = 0; i < vCount; i += 1) {
    const gx = pos.getX(i);
    const gy = pos.getY(i);
    const gz = pos.getZ(i);
    pristinePos[i * 3] = gx;
    pristinePos[i * 3 + 1] = gy;
    pristinePos[i * 3 + 2] = gz;

    boneAccum.clear();
    if (sleeveRegion && gy < SLEEVE_CUT_TOP_Y) {
      const reg = sleeveRegion[i];
      const isoSet = reg === 1 ? bucketsArmLPure : reg === -1 ? bucketsArmRPure : bucketsTorsoPure;
      if (gy < SLEEVE_ISO_END_Y) {
        if (accumulateFromBuckets(isoSet, gx, gy, gz, 1) === 0) {
          accumulateFromBuckets(buckets, gx, gy, gz, 1);
        }
      } else {
        // Smoothly ramp from pure limb isolation into full-body donor right at SLEEVE_CUT_TOP_Y
        // so uncut armpit triangles never bridge a sudden jump in bone weights.
        const rawT = (gy - SLEEVE_ISO_END_Y) / (SLEEVE_CUT_TOP_Y - SLEEVE_ISO_END_Y);
        const t = rawT * rawT * (3 - 2 * rawT);
        const gotIso = accumulateFromBuckets(isoSet, gx, gy, gz, 1 - t);
        accumulateFromBuckets(buckets, gx, gy, gz, gotIso > 0 ? t : 1);
      }
    } else if (splitLegs && gy < 0.74) {
      const isLeft = panel.startsWith('leg_') ? panel.startsWith('leg_left') : gx >= 0;
      const isoSet = isLeft ? bucketsLegLPure : bucketsLegRPure;
      if (gy < 0.68) {
        if (accumulateFromBuckets(isoSet, gx, gy, gz, 1) === 0) {
          accumulateFromBuckets(buckets, gx, gy, gz, 1);
        }
      } else {
        const rawT = (gy - 0.68) / 0.06;
        const t = rawT * rawT * (3 - 2 * rawT);
        const gotIso = accumulateFromBuckets(isoSet, gx, gy, gz, 1 - t);
        accumulateFromBuckets(bucketsTorsoPure, gx, gy, gz, gotIso > 0 ? t : 1);
      }
    } else if (splitLegs) {
      // Use the same donors as the waistband at the shared hip seam.
      // A hanging hand must never pull a trouser leg out of shape.
      accumulateFromBuckets(bucketsTorsoPure, gx, gy, gz, 1);
    } else {
      accumulateFromBuckets(buckets, gx, gy, gz, 1);
    }

    // A tall hood or long cuff can be beyond the last donor slice.
    if (!boneAccum.size) accumulateFromBuckets(buckets, gx, Math.min(1.48, Math.max(.12, gy)), gz, 1);
    // A continuous skirt or coat spans both legs. Keep the centre on the pelvis
    // and blend the left and right sides into their leg as the hem gets longer.
    if (joinedHem && hip >= 0 && gy < 1.0) {
      const centre = 1 - Math.min(1, Math.abs(gx) / .16);
      const share = Math.min(1, (1.0 - gy) / .14) * (.35 + .65 * centre);
      for (const [index, weight] of boneAccum) boneAccum.set(index, weight * (1 - share));
      boneAccum.set(hip, (boneAccum.get(hip) ?? 0) + share);
    }
    const sortedBones = Array.from(boneAccum.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
    let wSum = 0;
    for (const [, w] of sortedBones) wSum += w;
    wSum = wSum || 1;
    for (let c = 0; c < 4; c += 1) {
      if (c < sortedBones.length) {
        outIdx[i * 4 + c] = sortedBones[c][0];
        outWgt[i * 4 + c] = sortedBones[c][1] / wSum;
      } else {
        outIdx[i * 4 + c] = 0;
        outWgt[i * 4 + c] = 0;
      }
    }
  }

  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.setAttribute('skinIndex', new Uint16BufferAttribute(outIdx, 4));
  geom.setAttribute('skinWeight', new Float32BufferAttribute(outWgt, 4));

  const skinned = new SkinnedMesh(geom, material);
  skinned.frustumCulled = false;
  skinned.bind(skeleton, new Matrix4());
  return { mesh: skinned, pristinePos, fusedSleeves };
}

const IDENTITY_QUAT = new Quaternion();

/** Three.js GLTFLoader strips dots from Blender bone names (e.g. `UpperArm.L` -> `UpperArmL`). Normalize all keys. */
function normalizeBoneKey(name: string): string {
  return name.replace(/\./g, '');
}

function parseGenderMannequinGlb(gender: Gender, gltfScene: Group, skinMat: ReturnType<StudioRenderer['bodyMaterial']>): GenderMannequin {
  gltfScene.updateMatrixWorld(true);
  const bones: Record<string, Bone> = {};
  const restQuats: Record<string, Quaternion> = {};
  const restWorldQuats: Record<string, Quaternion> = {};
  const restWorldPos: Record<string, Vector3> = {};
  const restWorldDirs: Record<string, Vector3> = {};

  let bodyMesh: SkinnedMesh | null = null;
  let defaultHeadMesh: SkinnedMesh | null = null;
  const shellGeometries: Record<string, BufferGeometry> = {};

  gltfScene.traverse(node => {
    if ((node as Bone).isBone) {
      const b = node as Bone;
      const key = normalizeBoneKey(b.name);
      bones[key] = b;
      restQuats[key] = b.quaternion.clone();
      restWorldQuats[key] = b.getWorldQuaternion(new Quaternion());
      restWorldPos[key] = b.getWorldPosition(new Vector3());
    }
    if ((node as SkinnedMesh).isSkinnedMesh) {
      const sm = node as SkinnedMesh;
      sm.frustumCulled = false;
      sm.castShadow = sm.receiveShadow = true;
      if (sm.name.startsWith('MannequinBody')) {
        normalizeVertexColorsToRgb(sm.geometry);
        addBaseLayer(sm, true);
        bodyMesh = sm;
        sm.material = skinMat;
      } else if (sm.name.startsWith('DefaultHead')) {
        normalizeVertexColorsToRgb(sm.geometry);
        addBaseLayer(sm, false);
        defaultHeadMesh = sm;
        sm.material = skinMat;
      } else if (sm.name.startsWith('Garment_')) {
        ensureCylindricalUvs(sm.geometry);
        shellGeometries[sm.name] = sm.geometry;
        sm.visible = false;
      }
    }
  });

  if (!bodyMesh) throw new Error(`MannequinBody missing in ${gender}_realistic.glb`);
  const bm = bodyMesh as SkinnedMesh;
  const shoes = createStudioSneakers(bm, gender);
  gltfScene.add(shoes);

  const childMap: Array<[string, string]> = [
    ['UpperArmL', 'LowerArmL'],
    ['LowerArmL', 'HandL'],
    ['UpperArmR', 'LowerArmR'],
    ['LowerArmR', 'HandR'],
    ['UpperLegL', 'LowerLegL'],
    ['LowerLegL', 'FootL'],
    ['UpperLegR', 'LowerLegR'],
    ['LowerLegR', 'FootR'],
  ];
  for (const [bName, cName] of childMap) {
    const pHead = restWorldPos[bName];
    const pChild = restWorldPos[cName];
    if (pHead && pChild) {
      restWorldDirs[bName] = pChild.clone().sub(pHead).normalize();
    }
  }

  const upperArmLength = restWorldPos.UpperArmL && restWorldPos.LowerArmL
    ? restWorldPos.UpperArmL.distanceTo(restWorldPos.LowerArmL)
    : UPPER_ARM_LENGTH;
  const forearmLength = restWorldPos.LowerArmL && restWorldPos.HandL
    ? restWorldPos.LowerArmL.distanceTo(restWorldPos.HandL)
    : FOREARM_LENGTH;
  const shoulderPos: Record<'leftArm' | 'rightArm', Vector3> = {
    // Keep z = 0 so keepArmOutsideTorso routes arms that cross the midline in front of the torso.
    leftArm: new Vector3(restWorldPos.UpperArmL?.x ?? 0.175, restWorldPos.UpperArmL?.y ?? 1.46, 0),
    rightArm: new Vector3(restWorldPos.UpperArmR?.x ?? -0.175, restWorldPos.UpperArmR?.y ?? 1.46, 0),
  };
  const restMinFootY = restWorldPos.FootL && restWorldPos.FootR
    ? Math.min(restWorldPos.FootL.y, restWorldPos.FootR.y)
    : 0.105;

  const headRestWorldInv = new Matrix4();
  const headRestPos = new Vector3();
  if (bones.Head) {
    bones.Head.updateWorldMatrix(true, false);
    headRestWorldInv.copy(bones.Head.matrixWorld).invert();
    headRestPos.setFromMatrixPosition(bones.Head.matrixWorld);
  }

  applyStandingPose({ armatureRoot: gltfScene, bones, restWorldQuats });
  const standingQuats: Record<string, Quaternion> = {};
  for (const [name, bone] of Object.entries(bones)) standingQuats[name] = bone.quaternion.clone();
  gltfScene.updateMatrixWorld(true);
  const standingSoles = measureSoles([shoes]);

  const geom = bm.geometry;
  const pos = geom.getAttribute('position');
  const origBodyPos = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    origBodyPos[i * 3] = pos.getX(i);
    origBodyPos[i * 3 + 1] = pos.getY(i);
    origBodyPos[i * 3 + 2] = pos.getZ(i);
  }
  const idxAttr = geom.getIndex();
  const origBodyIndices = idxAttr
    ? Uint32Array.from(idxAttr.array as ArrayLike<number>)
    : Uint32Array.from({ length: pos.count }, (_, i) => i);
  const nTris = Math.floor(origBodyIndices.length / 3);
  const triFlags = new Uint8Array(nTris);

  for (let t = 0; t < nTris; t += 1) {
    const i0 = origBodyIndices[t * 3];
    const i1 = origBodyIndices[t * 3 + 1];
    const i2 = origBodyIndices[t * 3 + 2];
    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;

    const inNeckClavicle = cy >= 1.440 && (cx / 0.076) ** 2 + ((cz - 0.020) / 0.062) ** 2 < 1.0;
    const inHipsOrLegs = cy <= 0.895 && Math.abs(cx) < 0.195;
    const inHands = cy <= 0.880 && Math.abs(cx) >= 0.195;

    let flags = 0;
    if (!(inNeckClavicle || inHipsOrLegs || inHands)) {
      if (Math.abs(cx) < 0.145 && cy < 1.445) {
        flags |= 1; // Central chest/abdomen (covered even by sleeveless tank tops)
      } else {
        flags |= 2; // Outer deltoids & arms (covered by sleeved tops/outerwear, kept visible for sleeveless tanks!)
      }
    }
    if (cy > 0.115 && cy <= 0.945 && Math.abs(cx) < 0.205) {
      flags |= 4; // Legs under full-length 3D trousers/jeans
    }
    triFlags[t] = flags;
  }

  const rootGroup = new Group();
  rootGroup.add(gltfScene);

  return {
    gender,
    rootGroup,
    armatureRoot: gltfScene,
    bodyMesh: bm,
    defaultHeadMesh,
    skeleton: bm.skeleton,
    bones,
    restQuats,
    restWorldQuats,
    standingQuats,
    standingSoles,
    restWorldDirs,
    restMinFootY,
    upperArmLength,
    forearmLength,
    shoulderPos,
    headRestPos,
    headRestWorldInv,
    origBodyPos,
    origBodyIndices,
    triFlags,
    currentBodyMask: -1,
    insetVest: false,
    skinDonor: buildSpatialSkinDonor(bm),
    contour: measureBodyContour(bm),
    shellGeometries,
  };
}

function updateBodyTriangleVisibility(gm: GenderMannequin, mask: number) {
  if (gm.currentBodyMask === mask) return;
  gm.currentBodyMask = mask;
  const { origBodyIndices, triFlags, bodyMesh } = gm;
  if (mask === 0) {
    bodyMesh.geometry.setIndex(new Uint32BufferAttribute(origBodyIndices, 1));
    return;
  }
  const nTris = triFlags.length;
  let keepCount = 0;
  for (let t = 0; t < nTris; t += 1) {
    if ((triFlags[t] & mask) === 0) keepCount += 1;
  }
  const filtered = new Uint32Array(keepCount * 3);
  let ptr = 0;
  for (let t = 0; t < nTris; t += 1) {
    if ((triFlags[t] & mask) === 0) {
      filtered[ptr] = origBodyIndices[t * 3];
      filtered[ptr + 1] = origBodyIndices[t * 3 + 1];
      filtered[ptr + 2] = origBodyIndices[t * 3 + 2];
      ptr += 3;
    }
  }
  bodyMesh.geometry.setIndex(new Uint32BufferAttribute(filtered, 1));
}

/**
 * Draw only the part of a top that shows outside the jacket over it: the neckline, the open front and the hem.
 * Folds in the covered part would otherwise poke through the jacket's seams.
 */
function hideCoveredTop(top: WornGarment | undefined, jacket: WornGarment | undefined) {
  if (!top) return;
  const isSleeve = (mesh: SkinnedMesh) => /^(sleeve|cuff)/.test(mesh.name);
  const covering = jacket?.has3dGlb && jacket.records.some(({ mesh }) => isSleeve(mesh)) ? jacket.records : null;
  let hem = Infinity;
  for (const { mesh, pristinePos } of covering ?? []) {
    if (isSleeve(mesh)) continue;
    for (let i = 1; i < pristinePos.length; i += 3) hem = Math.min(hem, pristinePos[i]);
  }
  for (const { mesh, pristinePos } of top.records) {
    if (isSleeve(mesh)) {
      mesh.visible = !covering;
      continue;
    }
    if (mesh.name !== 'bodice') continue;
    const full: BufferAttribute | null = mesh.userData.fullIndex ??= mesh.geometry.index;
    if (!full) continue;
    if (!covering) {
      if (mesh.geometry.index !== full) mesh.geometry.setIndex(full);
      continue;
    }
    const hidden = (i: number) => {
      const y = pristinePos[3 * i + 1];
      return Math.abs(pristinePos[3 * i]) > 0.11 && y > hem + 0.03 && y < 1.44;
    };
    const kept: number[] = [];
    for (let i = 0; i < full.count; i += 3) {
      const [a, b, c] = [full.getX(i), full.getX(i + 1), full.getX(i + 2)];
      if (!hidden(a) || !hidden(b) || !hidden(c)) kept.push(a, b, c);
    }
    mesh.geometry.setIndex(new Uint32BufferAttribute(kept, 1));
  }
}

function fitLayer(entry: WornGarment | undefined, body: LayerContour, girth: number,
  bottoms?: LayerContour, top?: LayerContour) {
  if (!entry?.records.length || !entry.has3dGlb) return;
  // Contour identity changes when an inner garment loads or is swapped.
  // Refit from original coordinates, including when restoring a cached look.
  const cached = entry.fit;
  if (cached && cached.girth === girth && cached.bottoms === bottoms && cached.top === top) return cached.contour;
  const contour = fitGarmentLayer(entry.garment.category, entry.records, body, girth, bottoms, top);
  entry.fit = { girth, bottoms, top, contour };
  return contour;
}

export async function createMannequinRig(host: HTMLElement, options: StudioRendererOptions): Promise<MannequinRig> {
  const renderer = await createStudioRenderer(options);
  const { maxAnisotropy, canvas } = renderer;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(canvas);
  const scene = new Scene();
  scene.environment = renderer.environment;
  const lights = createStudioLights(scene);
  const fabric = createFabricMotion();
  const camera = new PerspectiveCamera(17, 1, .1, 45);

  const bodySkinUniform = { value: new Color(DEFAULT_SKIN_COLOR) };
  const jawShadowUniform = { value: 0.0 };
  const jawNeckCenterZUniform = { value: MANNEQUIN_NECK_META.male.neckCenterZ };
  const skinMat = renderer.bodyMaterial({
    color: new Color(DEFAULT_SKIN_COLOR),
    vertexColors: true,
    roughness: 0.64,
    metalness: 0,
    sheen: 0.06,
    sheenRoughness: 0.58,
    sheenColor: new Color(0xffdfd4),
    specularIntensity: 0.45,
    envMapIntensity: 0.78,
    ior: 1.40,
    side: DoubleSide,
  }, jawShadowUniform, jawNeckCenterZUniform);
  skinMat.onBeforeCompile = shader => {
    shader.uniforms.uJawShadow = jawShadowUniform;
    shader.uniforms.uJawNeckCz = jawNeckCenterZUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodyRestPos;\nvarying float vLayer;\nattribute float aBaseLayer;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyRestPos = position;\nvLayer = aBaseLayer;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodyRestPos;\nvarying float vLayer;\nuniform float uJawShadow;\nuniform float uJawNeckCz;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         if (vLayer > 0.0) diffuseColor.rgb = vec3(0.022, 0.024, 0.032);
         if (uJawShadow > 0.001) {
           float yShade = smoothstep(1.495, 1.538, vBodyRestPos.y) * (1.0 - smoothstep(1.540, 1.555, vBodyRestPos.y));
           float frontShade = smoothstep(uJawNeckCz + 0.004, uJawNeckCz + 0.048, vBodyRestPos.z);
           float sideShade = 1.0 - smoothstep(0.036, 0.078, abs(vBodyRestPos.x));
           float jawAo = clamp(uJawShadow * yShade * frontShade * sideShade, 0.0, 0.35);
           diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.76, 0.71), jawAo);
         }`,
      );
  };

  const wovenNormalTex = createWovenNormalTexture();
  const floorShadowTex = createFloorShadowTexture();

  const floorShadow = new Mesh(
    new PlaneGeometry(1.02, .48),
    new MeshBasicMaterial({ map: floorShadowTex, transparent: true, depthWrite: false }),
  );
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = .001;
  scene.add(floorShadow);

  const root = new Group();
  scene.add(root);

  const girthGroup = new Group();
  root.add(girthGroup);

  const headCounterScaleGroup = new Group();
  girthGroup.add(headCounterScaleGroup);

  const headPoseGroup = new Bone();
  headPoseGroup.matrixAutoUpdate = false;
  headCounterScaleGroup.add(headPoseGroup);

  const garmentGroup = new Group();
  girthGroup.add(garmentGroup);

  const gltfLoader = new GLTFLoader();
  const genderRigs: Partial<Record<Gender, GenderMannequin>> = {};
  let activeGender: Gender = 'male';
  let bodyGirth = 1.0;
  let bodyProfile: BodyProfile | null = null;

  let templateHeadRoot: Object3D | null = null;
  let mountedHead: BuiltWeldedHead | null = null;
  let headLoadToken = 0;
  let garmentLoadCounter = 0;

  let rotation = 0;
  let rotationTarget = 0;
  let zoom = 1;
  let framing = 0;
  let framingFrom = 0;
  let framingStarted = 0;
  let framingTarget = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let insetTop = 64;
  let insetBottom = 196;
  let hasLivePose = false;
  let liveBlend = 0; // 0 = standing pose, 1 = live webcam pose
  let poseTarget = toRigPose(null);
  const pose = toRigPose(null);

  let fades: Fade[] = [];
  let wantedGarments: Garment[] = [];
  const worn: Partial<Record<Category, WornGarment>> = {};
  // Keep exactly one alternate fit per slot. Comparison loops need no extra
  // downloads, texture uploads or weight transfers after the first switch.
  const alternate: Partial<Record<Category, WornGarment>> = {};

  let disposed = false;
  let needsRender = true;
  let frameRequest = 0;
  let zoomTimer = 0;

  function disposeMountedHead() {
    if (!mountedHead) return;
    mountedHead.group.traverse(node => {
      if (node instanceof SkinnedMesh) node.skeleton.dispose();
      if ((node as Mesh).isMesh) {
        const m = node as Mesh;
        m.geometry.dispose();
        for (const material of Array.isArray(m.material) ? m.material : [m.material]) material.dispose();
      }
    });
    mountedHead.group.removeFromParent();
    mountedHead = null;
  }

  function disposeTemplateHead() {
    if (!templateHeadRoot) return;
    templateHeadRoot.traverse(node => {
      if ((node as Mesh).isMesh) {
        const m = node as Mesh;
        m.geometry.dispose();
        const mat = m.material as MeshStandardMaterial | undefined;
        if (mat) {
          mat.map?.dispose();
          mat.normalMap?.dispose();
          mat.roughnessMap?.dispose();
          mat.aoMap?.dispose();
          mat.dispose();
        }
      }
    });
    templateHeadRoot = null;
  }

  function refreshOcclusionAndLayering() {
    // Keep the existing piece on screen until its replacement has loaded.
    for (const entry of Object.values(alternate)) {
      const replacement = worn[entry.garment.category];
      for (const { mesh } of entry.records) mesh.visible = !!replacement && !replacement.records.length;
    }
    for (const g of ['male', 'female'] as Gender[]) {
      const gm = genderRigs[g];
      if (!gm) continue;
      gm.rootGroup.visible = g === activeGender;
      if (gm.defaultHeadMesh) {
        gm.defaultHeadMesh.visible = g === activeGender && !templateHeadRoot;
      }
    }

    const activeRig = genderRigs[activeGender];
    if (activeRig) {
      updateBodyTriangleVisibility(activeRig, 0);
      const insetVest = !!worn.tops?.records.length && worn.tops.garment.sleeve === 'none';
      if (insetVest !== activeRig.insetVest) {
        addBaseLayer(activeRig.bodyMesh, true, insetVest);
        activeRig.insetVest = insetVest;
      }
      const body = activeRig.contour;
      const bottoms = fitLayer(worn.bottoms, body, bodyGirth);
      const top = fitLayer(worn.tops, body, bodyGirth, bottoms);
      fitLayer(worn.outerwear, body, bodyGirth, bottoms, top);

      hideCoveredTop(worn.tops, worn.outerwear);

      // Measure once when the outfit or profile changes, independently of
      // the current webcam pose. Keep live tracking and its blend intact.
      for (const [name, rotation] of Object.entries(activeRig.restQuats)) {
        activeRig.bones[name].quaternion.copy(rotation);
      }
      applyStandingPose(activeRig);
      girthGroup.updateMatrixWorld(true);
      const panels = Object.values(worn).flatMap(entry => entry.records);
      const spread = standingArmSpread(activeRig.bodyMesh, panels, activeRig.shoulderPos.leftArm.y);
      applyStandingPose(activeRig, spread);
      for (const [name, rotation] of Object.entries(activeRig.standingQuats)) {
        rotation.copy(activeRig.bones[name].quaternion);
      }
      applyPose();
    }
  }

  function remountHeadForActiveGender() {
    disposeMountedHead();
    const activeRig = genderRigs[activeGender];
    jawNeckCenterZUniform.value = MANNEQUIN_NECK_META[activeGender].neckCenterZ;
    if (templateHeadRoot && activeRig) {
      const built = buildWeldedHeadForGender(templateHeadRoot, activeGender, bodySkinUniform, maxAnisotropy, bodyGirth, renderer, bodyProfile?.heightCm);
      mountedHead = built;
      adaptMannequinNeckToProfile(activeRig, built.neckProfile, bodyGirth);
      for (const mesh of built.face.children) {
        if (mesh instanceof SkinnedMesh) {
          bindPortraitNeck(mesh, activeRig.bodyMesh, headPoseGroup, MANNEQUIN_NECK_META[activeGender], bodyGirth);
        }
      }
      headPoseGroup.add(built.group);
    } else if (activeRig) {
      adaptMannequinNeckToProfile(activeRig, null, bodyGirth);
    }
    refreshOcclusionAndLayering();
    needsRender = true;
  }

  function chooseShellName(garment: Garment): string {
    if (garment.category === 'bottoms') {
      return garment.cut === 'short' || garment.cut === 'skirt' ? 'Garment_Bottom_Short' : 'Garment_Bottom_Trouser';
    }
    if (garment.category === 'outerwear') return 'Garment_Outerwear';
    return garment.sleeve === 'short' || garment.sleeve === 'none' ? 'Garment_Top_Short' : 'Garment_Top_Long';
  }

  function disposeWornEntry(entry: WornGarment) {
    entry.loadToken = -1;
    for (const rec of entry.records) {
      fabric.detach(rec.mesh);
      rec.mesh.geometry.dispose();
      rec.mesh.removeFromParent();
    }
    for (const mat of entry.materials) {
      mat.map?.dispose();
      if (mat.normalMap && mat.normalMap !== wovenNormalTex) mat.normalMap.dispose();
      mat.roughnessMap?.dispose();
      mat.aoMap?.dispose();
      mat.dispose();
    }
  }

  function wearGarmentOnActiveRig(garment: Garment): WornGarment {
    const activeRig = genderRigs[activeGender];
    garmentLoadCounter += 1;
    const token = garmentLoadCounter;
    const entry: WornGarment = {
      id: garment.id,
      garment,
      has3dGlb: Boolean(garment.meshUrl),
      materials: [],
      records: [],
      loadToken: token,
    };

    if (!activeRig) return entry;

    if (garment.meshUrl) {
      const resolvedUrl = resolveGarmentGlbUrl(garment.meshUrl, activeGender);
      // The cloth of a photographed garment is a separate picture. Without it the mesh keeps its plain colour.
      const cloth = garment.textureUrl
        ? new TextureLoader().loadAsync(garment.textureUrl).then(texture => {
            texture.flipY = false;
            return texture;
          }, () => null)
        : Promise.resolve(null);
      gltfLoader.load(
        resolvedUrl,
        async gltf => {
          const clothTexture = await cloth;
          if (disposed || entry.loadToken !== token || genderRigs[activeGender] !== activeRig) {
            clothTexture?.dispose();
            return;
          }
          gltf.scene.updateMatrixWorld(true);
          const createdMaterials: MeshStandardMaterial[] = [];

          gltf.scene.traverse(node => {
            if (!(node as Mesh).isMesh) return;
            const srcMesh = node as Mesh;
            const srcMat = srcMesh.material as MeshStandardMaterial;
            if (clothTexture) srcMat.map = clothTexture;
            if (srcMat.map) {
              srcMat.map.colorSpace = SRGBColorSpace;
              srcMat.map.anisotropy = maxAnisotropy;
            }
            if (srcMat.normalMap) srcMat.normalMap.anisotropy = maxAnisotropy;

            const layerIndex = garment.category === 'outerwear' ? 3 : garment.category === 'tops' ? 2 : 1;
            const leather = garment.tags?.includes('leather') || srcMat.roughness < .6;
            const pbrMat = new MeshPhysicalMaterial({
              map: srcMat.map ?? null,
              color: srcMat.map ? new Color(0xffffff) : new Color(garment.color ?? FALLBACK_FABRIC_COLOR),
              normalMap: srcMat.normalMap ?? null,
              normalScale: new Vector2(.48, .48),
              roughnessMap: srcMat.roughnessMap ?? null,
              aoMap: srcMat.aoMap ?? null,
              aoMapIntensity: 0.45,
              roughness: leather ? Math.max(.54, srcMat.roughness) : srcMat.roughness,
              metalness: 0.0,
              sheen: leather ? .01 : .065,
              sheenRoughness: 0.78,
              sheenColor: new Color(0xffffff),
              side: DoubleSide,
              polygonOffset: true,
              polygonOffsetFactor: -layerIndex,
              polygonOffsetUnits: -layerIndex * 2,
              transparent: true,
              opacity: 0,
            });

            const rec = bindGarmentGeometryToSkeleton(
              srcMesh.geometry,
              srcMesh.matrixWorld,
              activeRig.skinDonor,
              activeRig.skeleton,
              pbrMat,
              garment.category,
              srcMesh.name,
            );
            rec.mesh.name = srcMesh.name;
            rec.mesh.castShadow = rec.mesh.receiveShadow = true;
            fabric.attach(rec.mesh, garment, srcMesh.name, srcMat.name);
            rec.mesh.renderOrder = garment.category === 'outerwear' ? 3 : garment.category === 'tops' ? 2 : 1;
            garmentGroup.add(rec.mesh);
            entry.records.push(rec);
            createdMaterials.push(pbrMat);

            srcMesh.geometry.dispose();
            srcMat.dispose();
          });

          entry.materials.push(...createdMaterials);
          refreshOcclusionAndLayering();
          fades.push({ materials: entry.materials, startedAt: performance.now() });
          needsRender = true;
        },
        undefined,
        error => {
          console.warn(`Could not load 3D garment GLB (${resolvedUrl}), falling back to tailored shell`, error);
          if (disposed || entry.loadToken !== token) return;
          entry.has3dGlb = false;
          mountTailoredShell(entry, activeRig);
          refreshOcclusionAndLayering();
        },
      );
      return entry;
    }

    mountTailoredShell(entry, activeRig);
    return entry;
  }

  function mountTailoredShell(entry: WornGarment, activeRig: GenderMannequin) {
    const shellName = chooseShellName(entry.garment);
    const baseGeom = activeRig.shellGeometries[shellName];
    if (!baseGeom) return;

    const mat = new MeshPhysicalMaterial({
      color: new Color(entry.garment.color ?? FALLBACK_FABRIC_COLOR),
      normalMap: wovenNormalTex,
      normalScale: new Vector2(0.28, 0.28),
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.18,
      sheenRoughness: 0.72,
      sheenColor: new Color(0xf5f2ee),
      side: DoubleSide,
      transparent: true,
      opacity: 0,
    });

    const clonedGeom = baseGeom.clone();
    clonedGeom.computeVertexNormals();
    const pos = clonedGeom.getAttribute('position');
    const nrm = clonedGeom.getAttribute('normal');
    const pristinePos = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i) + nrm.getX(i) * 0.015;
      const py = pos.getY(i) + nrm.getY(i) * 0.015;
      const pz = pos.getZ(i) + nrm.getZ(i) * 0.015;
      pos.setXYZ(i, px, py, pz);
      pristinePos[i * 3] = px;
      pristinePos[i * 3 + 1] = py;
      pristinePos[i * 3 + 2] = pz;
    }
    pos.needsUpdate = true;

    const skinned = new SkinnedMesh(clonedGeom, mat);
    skinned.frustumCulled = false;
    skinned.castShadow = skinned.receiveShadow = true;
    skinned.bind(activeRig.skeleton, new Matrix4());
    garmentGroup.add(skinned);
    fabric.attach(skinned, entry.garment);

    entry.records.push({ mesh: skinned, pristinePos });
    entry.materials.push(mat);
    fades.push({ materials: entry.materials, startedAt: performance.now() });
    needsRender = true;
  }

  function clearAlternates() {
    for (const category of Object.keys(alternate) as Category[]) {
      disposeWornEntry(alternate[category]!);
      delete alternate[category];
    }
  }

  function rebuildAllGarmentsImmediately() {
    clearAlternates();
    fades = [];
    for (const cat of Object.keys(worn) as Category[]) {
      disposeWornEntry(worn[cat]!);
      delete worn[cat];
    }
    for (const g of wantedGarments) {
      worn[g.category] = wearGarmentOnActiveRig(g);
    }
    refreshOcclusionAndLayering();
    needsRender = true;
  }

  for (const g of ['male', 'female'] as Gender[]) {
    gltfLoader.load(
      `${import.meta.env.BASE_URL}mannequins/${g}_realistic.glb`,
      gltf => {
        if (disposed) return;
        const gm = parseGenderMannequinGlb(g, gltf.scene, skinMat);
        gm.rootGroup.visible = g === activeGender;
        girthGroup.add(gm.rootGroup);
        genderRigs[g] = gm;
        if (g === activeGender) {
          fitBodySkeleton(gm.skeleton, bodyProfile, bodyGirth);
          remountHeadForActiveGender();
          rebuildAllGarmentsImmediately();
          applyPose();
        }
        needsRender = true;
      },
      undefined,
      err => console.error(`Failed to load ${g} realistic mannequin`, err),
    );
  }

  function setHead(avatarHead: LoadedAvatarHead | null) {
    headLoadToken += 1;
    const token = headLoadToken;

    if (!avatarHead) {
      disposeMountedHead();
      disposeTemplateHead();
      skinMat.color.set(DEFAULT_SKIN_COLOR);
      bodySkinUniform.value.set(DEFAULT_SKIN_COLOR);
      jawShadowUniform.value = 0.0;
      const activeRig = genderRigs[activeGender];
      if (activeRig) adaptMannequinNeckToProfile(activeRig, null, bodyGirth);
      refreshOcclusionAndLayering();
      needsRender = true;
      return;
    }

    // Automatically tint the realistic mannequin body to match the user's sampled neck skin tone
    skinMat.color.set(avatarHead.neckSkinHex);
    bodySkinUniform.value.set(avatarHead.neckSkinHex);
    needsRender = true;

    gltfLoader.load(
      avatarHead.blobUrl,
      gltf => {
        if (disposed || token !== headLoadToken) return;
        disposeTemplateHead();
        templateHeadRoot = gltf.scene;
        // Sample real bare neck skin (filtering out dark beard hairs and hanging hair) and detect beard presence
        const sampled = sampleSkinProfileFromHead(templateHeadRoot);
        const neckSkinHex = sampled?.skinHex ?? avatarHead.neckSkinHex;
        skinMat.color.set(neckSkinHex);
        bodySkinUniform.value.set(neckSkinHex);
        jawShadowUniform.value = sampled?.hasBeard ? 0.24 : 0.09;
        remountHeadForActiveGender();
        applyPose();
      },
      undefined,
      error => {
        console.error('Could not load 3D head GLB', error);
      },
    );
  }

  function setBodyProfile(profile: BodyProfile | null) {
    const heightChanged = bodyProfile?.heightCm !== profile?.heightCm;
    bodyProfile = profile;
    const nextGender: Gender = profile?.gender ?? 'male';
    let nextGirth = 1.0;
    if (profile) {
      const heightM = profile.heightCm / 100;
      const bmi = profile.weightKg / (heightM * heightM);
      nextGirth = Math.max(0.86, Math.min(1.26, 1 + (bmi - 22) * 0.019));
    }

    const genderChanged = nextGender !== activeGender;
    const girthChanged = Math.abs(nextGirth - bodyGirth) > 0.004;
    activeGender = nextGender;
    bodyGirth = nextGirth;

    girthGroup.scale.set(bodyGirth, 1, bodyGirth);
    headCounterScaleGroup.scale.set(1 / bodyGirth, 1, 1 / bodyGirth);

    const current = genderRigs[activeGender];
    if (current) fitBodySkeleton(current.skeleton, profile, bodyGirth);
    if (genderChanged) {
      remountHeadForActiveGender();
      rebuildAllGarmentsImmediately();
    } else if (girthChanged || heightChanged) {
      remountHeadForActiveGender();
    } else {
      refreshOcclusionAndLayering();
    }
    applyPose();
    needsRender = true;
  }

  function setGarments(garments: Garment[]) {
    wantedGarments = garments;
    const wanted: Partial<Record<Category, Garment>> = {};
    for (const garment of garments) wanted[garment.category] = garment;

    for (const category of ['bottoms', 'tops', 'outerwear'] as const) {
      const current = worn[category];
      const next = wanted[category];
      const matches = (entry: WornGarment) => next && next.id === entry.id &&
        next.color === entry.garment.color && next.meshUrl === entry.garment.meshUrl && next.textureUrl === entry.garment.textureUrl;
      if (current && matches(current)) continue;
      const cached = alternate[category];
      const reuse = cached && matches(cached) ? cached : null;
      if (reuse) delete alternate[category];
      if (current) {
        fades = fades.filter(fade => fade.materials !== current.materials);
        if (current.records.length) {
          if (cached && !reuse) disposeWornEntry(cached);
          for (const mat of current.materials) {
            mat.opacity = 1;
            if (mat.transparent) {
              mat.transparent = false;
              mat.needsUpdate = true;
            }
          }
          alternate[category] = current;
        } else {
          disposeWornEntry(current);
        }
        delete worn[category];
      }
      if (reuse) {
        for (const { mesh } of reuse.records) mesh.visible = true;
        worn[category] = reuse;
      } else if (next) {
        worn[category] = wearGarmentOnActiveRig(next);
      }
    }

    refreshOcclusionAndLayering();
    needsRender = true;
  }

  function frameFigure() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * zoom, 4));
    renderer.setSize(width, height, false);

    positionCamera(camera, width, height, framing);
    needsRender = true;
  }

  function positionCamera(lens: PerspectiveCamera, width: number, height: number, close: number) {
    const freeHeight = Math.max(120, height - insetTop - insetBottom);
    const frameHeight = FIGURE_TOTAL_HEIGHT - close * .78;
    const metresPerPixel = Math.max(frameHeight / (freeHeight * .955), (.85 + .1 * close) / width);
    const distance = height * metresPerPixel / (2 * Math.tan(lens.fov * Math.PI / 360));
    // Keep an eye-level perspective on the portrait even with a tall dock.
    // The full look is framed from the waist, matching a fashion camera.
    const centre = 1.816 - frameHeight * .5 + (insetTop - insetBottom) * metresPerPixel * .5;
    const eye = 1.19 + close * .38;
    lens.position.set(0, eye, distance);
    lens.lookAt(0, eye, 0);
    lens.near = Math.max(.2, distance - 4);
    lens.far = distance + 8;
    // Reserve room beside the sleeve for the controls on narrow phones.
    const toolbar = Math.min(1, Math.max(0, (560 - width) / 160));
    lens.setViewOffset(width, height, toolbar * (14 + close * 14), (eye - centre) / metresPerPixel, width, height);
    lens.updateProjectionMatrix();
  }

  // Every frame in the transition uses the same drawing buffer.
  function advanceFraming(now: number) {
    if (framing === framingTarget || !host.clientWidth || !host.clientHeight) return;
    const t = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (now - framingStarted) / 360));
    framing = t === 1 ? framingTarget : framingFrom + (framingTarget - framingFrom) * t * t * (3 - 2 * t);
    positionCamera(camera, host.clientWidth, host.clientHeight, framing);
    needsRender = true;
  }

  const resizeObserver = new ResizeObserver(frameFigure);
  resizeObserver.observe(host);
  frameFigure();

  const qUpperHalf = new Quaternion();
  const qUpperFull = new Quaternion();
  const qUpperFullInv = new Quaternion();
  const qNeckLocal = new Quaternion();
  const qHeadLocal = new Quaternion();
  const qNeckFigure = new Quaternion();
  const qHeadFigure = new Quaternion();
  const qDeltaUpper = new Quaternion();
  const qDeltaJoint = new Quaternion();
  const qDeltaLower = new Quaternion();
  const qLiveTmp = new Quaternion();
  const eTmp = new Euler();
  const vCurLowerDir = new Vector3();
  const vFootL = new Vector3();
  const vFootR = new Vector3();
  const vHeadNow = new Vector3();
  const armatureInv = new Matrix4();

  function aimLimbChainInArmatureSpace(
    gm: GenderMannequin,
    upperKey: string,
    lowerKey: string,
    targetUpper: Vector3,
    targetLower: Vector3,
  ) {
    const restUpperDir = gm.restWorldDirs[upperKey];
    const restLowerDir = gm.restWorldDirs[lowerKey];
    if (!restUpperDir || !restLowerDir) return;

    // 1. Swing the upper limb from its rest direction to targetUpper.
    qDeltaUpper.setFromUnitVectors(restUpperDir, targetUpper);
    setBoneArmatureDelta(gm, upperKey, qDeltaUpper);

    // 2. Carry the lower limb with the upper limb, then bend cleanly at the elbow or knee to targetLower.
    // Chaining prevents axial skin twist when arms lift overhead or knees bend deeply.
    vCurLowerDir.copy(restLowerDir).applyQuaternion(qDeltaUpper).normalize();
    qDeltaJoint.setFromUnitVectors(vCurLowerDir, targetLower);
    qDeltaLower.copy(qDeltaJoint).multiply(qDeltaUpper);
    setBoneArmatureDelta(gm, lowerKey, qDeltaLower);
  }

  function applyPose() {
    const gm = genderRigs[activeGender];
    if (!gm) return;

    if (liveBlend <= 0.001) {
      for (const [name, rotation] of Object.entries(gm.standingQuats)) {
        gm.bones[name].quaternion.copy(rotation);
      }
    } else {
      // Calculate the live pose from the original bones before blending it with the standing pose.
      for (const [bName, rQuat] of Object.entries(gm.restQuats)) {
        gm.bones[bName]?.quaternion.copy(rQuat);
      }

      // Torso lean (around Z) and twist (around Y), split smoothly across Spine and Chest in armature space.
      eTmp.set(0, pose.twist * 0.5, pose.lean * 0.5, 'XYZ');
      qUpperHalf.setFromEuler(eTmp);
      setBoneArmatureDelta(gm, 'Spine', qUpperHalf);

      eTmp.set(0, pose.twist, pose.lean, 'XYZ');
      qUpperFull.setFromEuler(eTmp);
      setBoneArmatureDelta(gm, 'Chest', qUpperFull);

      // Head turns around Y, nods around X (sign flipped so positive nod lifts the face up), then tilts around Z.
      // Share 35% into Neck so the sculpted neck bends smoothly and stays aligned with the head rim.
      eTmp.set(-pose.headNod * 0.35, pose.headTurn * 0.35, pose.headTilt * 0.35, 'YXZ');
      qNeckLocal.setFromEuler(eTmp);
      qNeckFigure.copy(qUpperFull).multiply(qNeckLocal);
      setBoneArmatureDelta(gm, 'Neck', qNeckFigure);

      eTmp.set(-pose.headNod, pose.headTurn, pose.headTilt, 'YXZ');
      qHeadLocal.setFromEuler(eTmp);
      qHeadFigure.copy(qUpperFull).multiply(qHeadLocal);
      setBoneArmatureDelta(gm, 'Head', qHeadFigure);

      // Arms, elbows, and hands: keep elbows and hands outside the tilted/twisted torso tube.
      const torsoTube: TorsoTube = {
        halfWidth: (gm.gender === 'female' ? 0.158 : TORSO_HALF_WIDTH) * bodyGirth + ARM_CLEARANCE,
        halfDepth: TORSO_HALF_DEPTH * bodyGirth + ARM_CLEARANCE,
      };
      qUpperFullInv.copy(qUpperFull).invert();
      const armMap: Array<['leftArm' | 'rightArm', string, string]> = [
        ['leftArm', 'UpperArmL', 'LowerArmL'],
        ['rightArm', 'UpperArmR', 'LowerArmR'],
      ];
      for (const [limbKey, uKey, lKey] of armMap) {
        const dirs = {
          upper: pose.limbs[limbKey].upper.clone().applyQuaternion(qUpperFullInv).normalize(),
          lower: pose.limbs[limbKey].lower.clone().applyQuaternion(qUpperFullInv).normalize(),
        };
        keepArmOutsideTorso(dirs, gm.shoulderPos[limbKey], gm.upperArmLength, gm.forearmLength, torsoTube);
        dirs.upper.applyQuaternion(qUpperFull).normalize();
        dirs.lower.applyQuaternion(qUpperFull).normalize();
        aimLimbChainInArmatureSpace(gm, uKey, lKey, dirs.upper, dirs.lower);
      }

      // Legs, knees, and level feet.
      const legMap: Array<[LimbName, string, string, string]> = [
        ['leftLeg', 'UpperLegL', 'LowerLegL', 'FootL'],
        ['rightLeg', 'UpperLegR', 'LowerLegR', 'FootR'],
      ];
      for (const [limbKey, uKey, lKey, fKey] of legMap) {
        aimLimbChainInArmatureSpace(gm, uKey, lKey, pose.limbs[limbKey].upper, pose.limbs[limbKey].lower);
        setBoneArmatureDelta(gm, fKey, IDENTITY_QUAT);
      }

      if (liveBlend < 0.999) {
        for (const [name, rotation] of Object.entries(gm.standingQuats)) {
          const bone = gm.bones[name];
          qLiveTmp.copy(bone.quaternion);
          bone.quaternion.copy(rotation).slerp(qLiveTmp, liveBlend);
        }
      }
    }

    gm.armatureRoot.updateMatrixWorld(true);
    armatureInv.copy(gm.armatureRoot.matrixWorld).invert();

    // Both soles support the display stance. During tracking, follow the lower foot so the other can lift.
    levelOnFloor(girthGroup, gm.standingSoles, 1 - liveBlend);
    const footL = gm.bones.FootL;
    const footR = gm.bones.FootR;
    if (liveBlend > 0 && footL && footR) {
      vFootL.setFromMatrixPosition(footL.matrixWorld).applyMatrix4(armatureInv);
      vFootR.setFromMatrixPosition(footR.matrixWorld).applyMatrix4(armatureInv);
      const posedMinFootY = Math.min(vFootL.y, vFootR.y);
      girthGroup.position.y += liveBlend * Math.max(-0.55, Math.min(0.06, gm.restMinFootY - posedMinFootY));
    }

    if (gm.bones.Head) {
      headPoseGroup.matrix.copy(armatureInv).multiply(gm.bones.Head.matrixWorld).multiply(gm.headRestWorldInv);
      if (Math.abs(bodyGirth - 1) > 1e-4) {
        // Match the spine's horizontal movement after scaling the body so the neck stays aligned.
        vHeadNow.setFromMatrixPosition(gm.bones.Head.matrixWorld).applyMatrix4(armatureInv);
        headPoseGroup.matrix.elements[12] += (vHeadNow.x - gm.headRestPos.x) * (bodyGirth - 1);
        headPoseGroup.matrix.elements[14] += (vHeadNow.z - gm.headRestPos.z) * (bodyGirth - 1);
      }
      headPoseGroup.matrixWorldNeedsUpdate = true;
    } else {
      headPoseGroup.matrix.identity();
      headPoseGroup.matrixWorldNeedsUpdate = true;
    }

    girthGroup.updateMatrixWorld(true);
  }

  function tick(now: number) {
    advanceFraming(now);
    let changed = needsRender;
    needsRender = false;

    const rotationLeft = rotationTarget - rotation;
    if (Math.abs(rotationLeft) > 0.0004) {
      rotation += rotationLeft * 0.22;
      changed = true;
    }
    root.rotation.y = rotation;

    const targetBlend = hasLivePose ? 1 : 0;
    const blendDiff = targetBlend - liveBlend;
    let poseMoved = easePose(pose, poseTarget);
    if (Math.abs(blendDiff) > 0.001) {
      liveBlend += blendDiff * 0.14;
      poseMoved = true;
    } else if (liveBlend !== targetBlend) {
      liveBlend = targetBlend;
      poseMoved = true;
    }

    if (poseMoved) {
      applyPose();
      changed = true;
    }

    if (fades.length) {
      changed = true;
      fades = fades.filter(fade => {
        const progress = Math.max(0, Math.min(1, (now - fade.startedAt) / FADE_MS));
        for (const mat of fade.materials) mat.opacity = progress;
        if (progress < 1) return true;
        for (const mat of fade.materials) {
          mat.transparent = false;
          mat.needsUpdate = true;
        }
        return false;
      });
    }

    if (fabric.update(now, rotation, pose, liveBlend)) changed = true;
    if (lights.update(now)) changed = true;
    if (changed) renderer.render(scene, camera);
    frameRequest = requestAnimationFrame(tick);
  }
  frameRequest = requestAnimationFrame(tick);

  async function captureOutfit(signal: AbortSignal) {
    // Let any in-flight 3D garment GLBs finish loading and fading in, and let previous ones leave the scene.
    const waitDeadline = performance.now() + 3000;
    while (
      !signal.aborted &&
      performance.now() < waitDeadline &&
      (fades.length > 0 || Object.values(worn).some(w => w && w.has3dGlb && w.records.length === 0 && w.loadToken > 0))
    ) {
      await new Promise<number>(resolve => requestAnimationFrame(resolve));
    }
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (signal.aborted || !width || !height || renderer.isContextLost()) return null;

    // Crop around the same full figure the camera frames. Skip the empty side space and keep the whole
    // outfit in view even if the mirror's CSS zoom or pan has moved parts of it off-screen.
    const top = Math.max(0, insetTop - 16);
    const cropHeight = Math.min(height - top, Math.max(120, height - insetTop - insetBottom) + 32);
    if (cropHeight <= 0) return null;
    const cropWidth = Math.min(width, cropHeight);
    const left = (width - cropWidth) / 2;
    const resolution = Math.min(canvas.width / width, 768 / Math.max(cropWidth, cropHeight));
    const image = document.createElement('canvas');
    image.width = Math.max(1, Math.round(cropWidth * resolution));
    image.height = Math.max(1, Math.round(cropHeight * resolution));
    const context = image.getContext('2d');
    if (!context) return null;

    const scaleX = canvas.width / width;
    const scaleY = canvas.height / height;
    context.fillStyle = getComputedStyle(host).getPropertyValue('--paper').trim() || '#D8D9E2';
    context.fillRect(0, 0, image.width, image.height);
    // The WebGL buffer can be cleared after display. Copy it immediately after rendering the scene.
    const fullLook = camera.clone();
    positionCamera(fullLook, width, height, 0);
    renderer.render(scene, fullLook);
    needsRender = true;
    context.drawImage(canvas, left * scaleX, top * scaleY, cropWidth * scaleX, cropHeight * scaleY, 0, 0, image.width, image.height);
    return new Promise<Blob | null>(resolve => image.toBlob(resolve, 'image/jpeg', 0.9));
  }

  return {
    setMood: lights.setMood,
    setRotation(degrees) {
      rotationTarget = (degrees * Math.PI) / 180;
    },
    setDetail(close) {
      framingFrom = framing;
      framingStarted = performance.now();
      framingTarget = close ? 1 : 0;
    },
    setZoom(nextZoom) {
      zoom = nextZoom;
      clearTimeout(zoomTimer);
      zoomTimer = window.setTimeout(frameFigure, 180);
    },
    setInsets(top, bottom) {
      insetTop = top;
      insetBottom = bottom;
      frameFigure();
    },
    setPose(nextPose) {
      applyFaceExpressions(mountedHead?.face ?? null, nextPose?.face);
      hasLivePose = nextPose !== null;
      poseTarget = toRigPose(nextPose);
      needsRender = true;
    },
    setGarments,
    setHead,
    setBodyProfile,
    captureOutfit,
    dispose() {
      disposed = true;
      clearAlternates();
      headLoadToken += 1;
      disposeMountedHead();
      disposeTemplateHead();
      for (const cat of Object.keys(worn) as Category[]) {
        disposeWornEntry(worn[cat]!);
      }
      for (const gm of Object.values(genderRigs)) {
        gm?.rootGroup.traverse(node => {
          if ((node as Mesh).isMesh) (node as Mesh).geometry.dispose();
        });
      }
      lights.dispose();
      skinMat.dispose();
      wovenNormalTex.dispose();
      floorShadowTex.dispose();
      floorShadow.geometry.dispose();
      floorShadow.material.dispose();
      cancelAnimationFrame(frameRequest);
      clearTimeout(zoomTimer);
      resizeObserver.disconnect();
      renderer.dispose();
      canvas.remove();
    },
  };
}
