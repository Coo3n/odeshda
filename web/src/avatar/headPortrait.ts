// The small 3D face in the account button: the user's head model (.glb), drawn with three.js. It turns to look at the cursor.
// This file is separate from mannequinRig.ts on purpose. That file draws the whole body in the mirror; this one only fills an icon.

import {
  ACESFilmicToneMapping, Box3, CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { measurePortrait } from './portraitFit';

// The head turns at most this far, in radians. Further, the sides and the back of the head would show. They look less real.
const MAX_TURN_SIDEWAYS = 0.6; // about 34 degrees to the left and to the right
const MAX_TURN_UP_DOWN = 0.35; // about 20 degrees up and down
// With the cursor this many px away from the icon, the head has made half of its largest turn.
const HALF_TURN_DISTANCE_PX = 300;
// The part of the remaining turn that the head makes in one frame. A lower number is slower and smoother.
const TURN_EASING = 0.15;
// Below this difference, in radians, the head has arrived and the drawing stops.
const ARRIVED = 0.001;
// Width and height of the colour texture in px. The icon is tiny, so the full texture would only waste graphics memory.
const TEXTURE_SIZE_PX = 512;
// A narrow lens far away, like a portrait photo. A wide lens close to the face would make the nose look big.
const CAMERA_ANGLE_DEGREES = 20;
// How much of the model's height the icon shows. The model also has a neck and hair, so less than 1 moves closer to the face.
const VISIBLE_SHARE_OF_HEIGHT = 1.05;
// Where the middle of the face is on the model: 0 is the bottom of the neck, 1 is the top of the hair.
const FACE_MIDDLE_SHARE_OF_HEIGHT = 0.55;

export interface HeadPortrait {
  /** Stop drawing and free the WebGL resources. Call it when the host element goes away. */
  dispose(): void;
}

/**
 * How far the head turns for a cursor that is `distancePx` away, from -1 to 1.
 * The head turns fast while the cursor is near the icon and slower far away. It never passes the limit.
 */
function turnShare(distancePx: number): number {
  return (2 / Math.PI) * Math.atan(distancePx / HALF_TURN_DISTANCE_PX);
}

/** Free a material and its textures. */
function freeMaterial(material: MeshStandardMaterial): void {
  for (const texture of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap]) {
    if (!texture) continue;
    // A texture from a .glb file keeps its decoded picture in memory until the picture is closed.
    if (texture.image instanceof ImageBitmap) texture.image.close();
    texture.dispose();
  }
  material.dispose();
}

/** Free the shapes, materials and textures of a head model. */
function freeModel(model: Object3D): void {
  model.traverse(node => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    freeMaterial(node.material as MeshStandardMaterial);
  });
}

/** Swap the full material of the head for a light one: only the colour texture, made small. */
function useLightMaterial(mesh: Mesh): void {
  const original = mesh.material as MeshStandardMaterial;
  if (!original.map) return;

  const small = document.createElement('canvas');
  small.width = small.height = TEXTURE_SIZE_PX;
  const context = small.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(original.map.image as CanvasImageSource, 0, 0, TEXTURE_SIZE_PX, TEXTURE_SIZE_PX);

  const colorTexture = new CanvasTexture(small);
  colorTexture.colorSpace = SRGBColorSpace;
  // three.js turns canvas pictures upside down by default. The pictures in a .glb file are already the right way up.
  colorTexture.flipY = false;

  mesh.material = original instanceof MeshBasicMaterial ? new MeshBasicMaterial({
    map: colorTexture, side: original.side, toneMapped: false,
  }) : new MeshStandardMaterial({
    map: colorTexture, roughness: 0.8, side: original.side,
    transparent: original.transparent, depthWrite: original.depthWrite, alphaTest: original.alphaTest,
  });
  freeMaterial(original);
}

/**
 * Draw the head model from `headUrl` (.glb) inside `host` and keep it looking at the cursor.
 * `onFirstDraw` runs once, when the face is on screen. Until then the canvas is empty and see-through.
 * Throws when the browser has no WebGL.
 */
export function createHeadPortrait(host: HTMLElement, headUrl: string, onFirstDraw: () => void): HeadPortrait {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(canvas);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x4a423b, 1.6));
  const frontLight = new DirectionalLight(0xfff8f1, 2.2);
  frontLight.position.set(1, 1.5, 3);
  scene.add(frontLight);

  const camera = new PerspectiveCamera(CAMERA_ANGLE_DEGREES);

  // The head model hangs in this group, with the middle of the face on the group's centre. Turning the group turns the head.
  const neck = new Group();
  // Turn sideways first, then up or down, like a real neck.
  neck.rotation.order = 'YXZ';
  scene.add(neck);

  // --- State that changes while the portrait runs ---
  let model: Object3D | null = null;
  let disposed = false;
  // Where the head looks now and where it should look, in radians. Zero is straight at the viewer.
  let sideways = 0;
  let upDown = 0;
  let sidewaysTarget = 0;
  let upDownTarget = 0;
  let frameRequest = 0;

  function drawFrame() {
    frameRequest = 0;
    sideways += (sidewaysTarget - sideways) * TURN_EASING;
    upDown += (upDownTarget - upDown) * TURN_EASING;
    // A positive x angle looks down and a positive y angle looks to the right of the screen.
    neck.rotation.set(upDown, sideways, 0);
    renderer.render(scene, camera);

    const stillTurning = Math.abs(sidewaysTarget - sideways) > ARRIVED || Math.abs(upDownTarget - upDown) > ARRIVED;
    if (stillTurning) requestDraw();
  }

  /** Draw again on the next screen refresh. Calling it many times before that refresh still draws only once. */
  function requestDraw() {
    if (!frameRequest) frameRequest = requestAnimationFrame(drawFrame);
  }

  function fitToHost() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestDraw();
  }
  const resizeObserver = new ResizeObserver(fitToHost);
  resizeObserver.observe(host);
  fitToHost();

  // --- Follow the cursor ---
  function lookAtCursor(event: PointerEvent) {
    const icon = host.getBoundingClientRect();
    const pxToTheRight = event.clientX - (icon.left + icon.width / 2);
    const pxBelow = event.clientY - (icon.top + icon.height / 2);
    sidewaysTarget = MAX_TURN_SIDEWAYS * turnShare(pxToTheRight);
    upDownTarget = MAX_TURN_UP_DOWN * turnShare(pxBelow);
    requestDraw();
  }
  function lookStraightAhead() {
    sidewaysTarget = 0;
    upDownTarget = 0;
    requestDraw();
  }
  window.addEventListener('pointermove', lookAtCursor);
  // The cursor left the page, so there is nothing to look at.
  document.documentElement.addEventListener('pointerleave', lookStraightAhead);

  // --- Load the head ---
  new GLTFLoader().load(
    headUrl,
    gltf => {
      if (disposed) {
        freeModel(gltf.scene);
        return;
      }
      model = gltf.scene;
      model.traverse(node => {
        if (node instanceof Mesh) useLightMaterial(node);
      });

      // Put the middle of the face on the centre of the neck group, and the camera so far away that the face fills the icon.
      model.updateMatrixWorld(true);
      const box = model.userData.frontMatch ? measurePortrait(model).box : new Box3().setFromObject(model);
      const size = box.getSize(new Vector3());
      const centre = box.getCenter(new Vector3());
      model.position.set(-centre.x, -(box.min.y + size.y * FACE_MIDDLE_SHARE_OF_HEIGHT), -centre.z);
      neck.add(model);

      const visibleHeight = size.y * VISIBLE_SHARE_OF_HEIGHT;
      const distance = visibleHeight / 2 / Math.tan((CAMERA_ANGLE_DEGREES * Math.PI) / 360);
      camera.position.set(0, 0, distance);
      camera.near = distance / 10;
      camera.far = distance * 10;
      camera.updateProjectionMatrix();

      drawFrame();
      onFirstDraw();
    },
    undefined,
    error => console.error('Could not load the 3D head for the account button', error),
  );

  return {
    dispose() {
      disposed = true;
      window.removeEventListener('pointermove', lookAtCursor);
      document.documentElement.removeEventListener('pointerleave', lookStraightAhead);
      cancelAnimationFrame(frameRequest);
      resizeObserver.disconnect();
      if (model) freeModel(model);
      renderer.dispose();
      // A browser allows only a few WebGL canvases at a time. This gives ours back at once, without waiting for memory cleanup.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
