import {
  ACESFilmicToneMapping, PCFShadowMap, MeshBasicMaterial, MeshPhysicalMaterial, PMREMGenerator, SRGBColorSpace, WebGLRenderer,
  type Camera, type Color, type Material, type MeshPhysicalMaterialParameters, type RenderTarget, type Scene, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MeshPhysicalNodeMaterial, PMREMGenerator as WebGPUPMREMGenerator, WebGPURenderer } from 'three/webgpu';

type WebGPU = typeof import('three/webgpu');
type SkinMaterial = MeshPhysicalMaterial | MeshPhysicalNodeMaterial;

export interface StudioRendererOptions {
  forceWebGL?: boolean;
  onDeviceLost?: () => void;
  signal?: AbortSignal;
}

export interface StudioRenderer {
  canvas: HTMLCanvasElement;
  environment: Texture;
  maxAnisotropy: number;
  bodyMaterial(
    params: MeshPhysicalMaterialParameters, jawShadow: { value: number }, neckCenter: { value: number },
  ): SkinMaterial;
  headMaterial(params: MeshPhysicalMaterialParameters, skin: { value: Color }): SkinMaterial;
  bakedHeadMaterial(map: Texture, skin: { value: Color }): Material;
  setPixelRatio(ratio: number): void;
  setSize(width: number, height: number, updateStyle: boolean): void;
  render(scene: Scene, camera: Camera): void;
  isContextLost(): boolean;
  dispose(): void;
}

// WebGPU does not run the rig's GLSL onBeforeCompile hooks. Use Three's shading
// language here so both paths blend the same skin colors over the same distances.
function skinMaterials({ MeshPhysicalNodeMaterial, MeshBasicNodeMaterial, TSL }: WebGPU):
  Pick<StudioRenderer, 'bodyMaterial' | 'headMaterial' | 'bakedHeadMaterial'> {
  const {
    attribute, materialAO, materialColor, materialNormal, materialRoughness, mix, normalViewGeometry,
    output, positionGeometry, smoothstep, uniform, vec3, vec4,
  } = TSL;
  return {
    bodyMaterial(params, jawShadow, neckCenter) {
      const material = new MeshPhysicalNodeMaterial(params);
      const shadow = uniform(jawShadow.value).onRenderUpdate(() => jawShadow.value);
      const center = uniform(neckCenter.value).onRenderUpdate(() => neckCenter.value);
      // Use the rest position so that the shadow follows the neck through pose changes.
      const { x, y, z } = positionGeometry;
      const height = smoothstep(1.495, 1.538, y).mul(smoothstep(1.540, 1.555, y).oneMinus());
      const front = smoothstep(center.add(0.004), center.add(0.048), z);
      const side = smoothstep(0.036, 0.078, x.abs()).oneMinus();
      const shade = shadow.mul(height).mul(front).mul(side).clamp(0, 0.35);
      const base = attribute('aBaseLayer', 'float').greaterThan(0);
      const skin = materialColor.rgb.mul(mix(vec3(1), vec3(0.84, 0.76, 0.71), shade));
      material.colorNode = base.select(vec3(0.022, 0.024, 0.032), skin);
      return material;
    },
    bakedHeadMaterial(map, skin) {
      const material = new MeshBasicNodeMaterial({ map, toneMapped: false });
      const fade = smoothstep(0.013, 0.042, attribute('aNeckRimDist', 'float'));
      // The curls overlap the neck in the same texture. Keep dark strands intact.
      const bare = smoothstep(0.18, 0.58, materialColor.r.div(uniform(skin.value).r.max(0.01)));
      material.colorNode = mix(materialColor.rgb, uniform(skin.value).rgb, bare.mul(fade.oneMinus()));
      return material;
    },
    headMaterial(params, skin) {
      const material = new MeshPhysicalNodeMaterial(params);
      const distance = attribute('aNeckRimDist', 'float');
      const body = uniform(skin.value).rgb;
      const luma = vec3(0.2126, 0.7152, 0.0722);
      const bodyLuma = body.dot(luma).max(0.01);
      const skinMask = smoothstep(bodyLuma.mul(0.30), bodyLuma.mul(0.66), materialColor.rgb.dot(luma));
      const blend = smoothstep(0.001, 0.032, distance).oneMinus().mul(skinMask);
      const rim = smoothstep(0, 0.0045, distance).oneMinus();
      material.colorNode = mix(materialColor.rgb, body, rim.max(blend).mul(0.98));
      const fade = smoothstep(0.001, 0.028, distance);
      material.roughnessNode = mix(0.64, materialRoughness, fade);
      if (params.aoMap) material.aoNode = mix(1, materialAO, smoothstep(0.001, 0.026, distance));
      if (params.normalMap) {
        material.normalNode = mix(normalViewGeometry, materialNormal, smoothstep(0, 0.024, distance)).normalize();
      }
      // Approximate light scattering in shadow using the lit pixel before tone mapping.
      const wrap = output.rgb.dot(luma).mul(1.4).oneMinus().clamp();
      const tint = material.colorNode.mul(vec3(1, 0.35, 0.22)).mul(wrap.mul(0.020).mul(fade));
      material.outputNode = vec4(output.rgb.add(tint), output.a);
      return material;
    },
  };
}

function setupStudio(
  renderer: WebGLRenderer | WebGPURenderer,
  pmrem: PMREMGenerator | WebGPUPMREMGenerator,
  options: StudioRendererOptions,
  gpu?: WebGPU,
): StudioRenderer {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.outputColorSpace = SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.dataset.renderer = gpu ? 'webgpu' : 'webgl';

  let disposed = false;
  let lost = false;
  function recover(error: unknown) {
    if (disposed || lost) return;
    lost = true;
    console.warn('Mannequin: WebGPU rendering failed', error);
    options.onDeviceLost?.();
  }
  if (!(renderer instanceof WebGLRenderer)) {
    renderer.onDeviceLost = recover;
    renderer.onError = recover;
  }

  const room = new RoomEnvironment();
  let lighting: RenderTarget;
  try {
    lighting = pmrem.fromScene(room, 0.04);
  } finally {
    pmrem.dispose();
    room.dispose();
  }

  return {
    canvas,
    environment: lighting.texture,
    maxAnisotropy: renderer instanceof WebGLRenderer
      ? renderer.capabilities.getMaxAnisotropy() : renderer.getMaxAnisotropy(),
    ...(gpu ? skinMaterials(gpu) : {
      bodyMaterial: params => new MeshPhysicalMaterial(params),
      headMaterial: params => new MeshPhysicalMaterial(params),
      bakedHeadMaterial(map, skin) {
        const material = new MeshBasicMaterial({ map, toneMapped: false });
        material.onBeforeCompile = shader => {
          shader.uniforms.uBodySkin = skin;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aNeckRimDist;\nvarying float vNeckRimDist;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNeckRimDist = aNeckRimDist;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vNeckRimDist;\nuniform vec3 uBodySkin;')
            .replace('#include <map_fragment>', `#include <map_fragment>
              float bare = smoothstep(0.18, 0.58, diffuseColor.r / max(0.01, uBodySkin.r));
              float fade = smoothstep(0.013, 0.042, vNeckRimDist);
              diffuseColor.rgb = mix(diffuseColor.rgb, uBodySkin, bare * (1.0 - fade));`);
        };
        return material;
      },
    }),
    setPixelRatio: ratio => renderer.setPixelRatio(ratio),
    setSize: (width, height, updateStyle) => renderer.setSize(width, height, updateStyle),
    render(scene, camera) {
      if (disposed || lost) return;
      try {
        renderer.render(scene, camera);
      } catch (error) {
        if (!gpu || !options.onDeviceLost) throw error;
        recover(error);
      }
    },
    isContextLost: () => disposed || lost || (renderer instanceof WebGLRenderer && renderer.getContext().isContextLost()),
    dispose() {
      if (disposed) return;
      disposed = true;
      lighting.dispose();
      void renderer.dispose();
    },
  };
}

export async function createStudioRenderer(options: StudioRendererOptions = {}): Promise<StudioRenderer> {
  const { signal } = options;
  signal?.throwIfAborted();
  const settings = { antialias: true, alpha: true };
  if (!options.forceWebGL && navigator.gpu) {
    let renderer: WebGPURenderer | undefined;
    let timer: number | undefined;
    try {
      // Bound the entire startup, including the optional download and the graphics driver.
      const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('WebGPU initialization timed out')), 4000);
      });
      // Some browsers expose navigator.gpu without an available adapter. Avoid
      // loading the WebGPU bundle and creating a second WebGL context in that case.
      const adapter = await Promise.race([navigator.gpu.requestAdapter(), timeout]);
      if (adapter) {
        signal?.throwIfAborted();
        const gpu = await Promise.race([import('three/webgpu'), timeout]);
        signal?.throwIfAborted();
        renderer = new gpu.WebGPURenderer(settings);
        await Promise.race([renderer.init(), timeout]);
        signal?.throwIfAborted();
        if (renderer.backend instanceof gpu.WebGPUBackend) {
          return setupStudio(renderer, new gpu.PMREMGenerator(renderer), options, gpu);
        }
        // If Three switched to WebGL internally, use our original WebGL renderer and shaders.
        void renderer.dispose();
      }
    } catch (error) {
      // Three's dispose awaits init and rejects too when init failed.
      void renderer?.dispose().catch(() => undefined);
      signal?.throwIfAborted();
      console.warn('Mannequin: falling back to WebGL', error);
    } finally {
      clearTimeout(timer);
    }
  }

  signal?.throwIfAborted();
  const renderer = new WebGLRenderer(settings);
  try {
    return setupStudio(renderer, new PMREMGenerator(renderer), options);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
}
