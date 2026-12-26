import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export type OptionalModelName = 'runner' | 'train' | 'car';

export interface MixamoRunnerAssets {
  model: THREE.Group;
  clips: {
    run?: THREE.AnimationClip;
    jump?: THREE.AnimationClip;
    roll?: THREE.AnimationClip;
  };
}

export const DEFAULT_SKY_HDR_PATH = './assets/env/sky.hdr';
export const MODELS_BASE_PATH = './assets/models';
export const MIXAMO_RUN_FBX_PATH = `${MODELS_BASE_PATH}/runner_run.fbx`;
export const MIXAMO_JUMP_FBX_PATH = `${MODELS_BASE_PATH}/runner_jump.fbx`;
export const MIXAMO_ROLL_FBX_PATH = `${MODELS_BASE_PATH}/runner_roll.fbx`;

const GLB_MAGIC_0 = 0x67; // 'g'
const GLB_MAGIC_1 = 0x6c; // 'l'
const GLB_MAGIC_2 = 0x54; // 'T'
const GLB_MAGIC_3 = 0x46; // 'F'
const FBX_BINARY_MAGIC = 'Kaydara FBX Binary';

function hasRenderableMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found = true;
    }
  });
  return found;
}

/**
 * Centralized offline-first asset loader for Rooftop Runner.
 * Loads real photographic HDRI environments (.hdr) via RGBELoader, optional
 * 3D models (.glb) via GLTFLoader, and Mixamo mocap runners (.fbx) via FBXLoader
 * with in-memory caching and silent fallbacks when files are missing or invalid.
 */
export class AssetLoader {
  private readonly rgbeLoader: RGBELoader;
  private readonly gltfLoader: GLTFLoader;
  private readonly fbxLoader: FBXLoader;

  private readonly hdrCache = new Map<string, Promise<THREE.DataTexture | null>>();
  private readonly hdrTextures = new Set<THREE.DataTexture>();
  private readonly gltfCache = new Map<string, Promise<GLTF | null>>();
  private readonly fbxCache = new Map<string, Promise<THREE.Group | null>>();

  constructor() {
    this.rgbeLoader = new RGBELoader();
    this.rgbeLoader.setDataType(THREE.HalfFloatType);
    this.gltfLoader = new GLTFLoader();
    this.fbxLoader = new FBXLoader();
  }

  /**
   * Loads a Radiance .hdr equirectangular environment map using a relative URL
   * compatible with both Vite dev/build and Capacitor Android/iOS WebView.
   */
  public loadHdrEnvironment(url: string = DEFAULT_SKY_HDR_PATH): Promise<THREE.DataTexture | null> {
    const cached = this.hdrCache.get(url);
    if (cached) return cached;

    const promise = (async (): Promise<THREE.DataTexture | null> => {
      try {
        const texture = await this.rgbeLoader.loadAsync(url);
        texture.mapping = THREE.EquirectangularReflectionMapping;
        texture.needsUpdate = true;
        this.hdrTextures.add(texture);
        return texture;
      } catch (err) {
        console.warn(`[AssetLoader] Could not load HDRI "${url}", keeping fallback sky.`, err);
        return null;
      }
    })();

    this.hdrCache.set(url, promise);
    return promise;
  }

  /**
   * Resolves an optional GLB asset from ./assets/models/<name>.glb (or an explicit
   * relative path). Returns null cleanly if the file is absent or not a valid
   * glTF/GLB binary (e.g. dev-server HTML 404 fallback), so callers can fall back
   * seamlessly to procedural geometry without runtime errors.
   */
  public loadOptionalGltf(nameOrPath: OptionalModelName | string): Promise<GLTF | null> {
    const url = nameOrPath.endsWith('.glb') || nameOrPath.endsWith('.gltf')
      ? nameOrPath
      : `${MODELS_BASE_PATH}/${nameOrPath}.glb`;

    const cached = this.gltfCache.get(url);
    if (cached) return cached;

    const promise = (async (): Promise<GLTF | null> => {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          return null;
        }

        const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
        if (contentType.includes('text/html')) {
          return null;
        }

        const buffer = await response.arrayBuffer();
        if (buffer.byteLength < 12) {
          return null;
        }

        const header = new Uint8Array(buffer, 0, 4);
        const isGlb =
          header[0] === GLB_MAGIC_0 &&
          header[1] === GLB_MAGIC_1 &&
          header[2] === GLB_MAGIC_2 &&
          header[3] === GLB_MAGIC_3;
        const isJsonGltf = url.endsWith('.gltf') && header[0] === 0x7b; // '{'

        if (!isGlb && !isJsonGltf) {
          return null;
        }

        const slashIdx = url.lastIndexOf('/');
        const resourcePath = slashIdx >= 0 ? url.slice(0, slashIdx + 1) : './';
        const gltf = await this.gltfLoader.parseAsync(buffer, resourcePath);

        gltf.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        return gltf;
      } catch {
        return null;
      }
    })();

    this.gltfCache.set(url, promise);
    return promise;
  }

  /**
   * Loads an optional FBX file from a relative path, rejecting HTML 404 fallbacks
   * and non-FBX payloads silently.
   */
  public loadOptionalFbx(url: string): Promise<THREE.Group | null> {
    const cached = this.fbxCache.get(url);
    if (cached) return cached;

    const promise = (async (): Promise<THREE.Group | null> => {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          return null;
        }

        const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
        if (contentType.includes('text/html')) {
          return null;
        }

        const buffer = await response.arrayBuffer();
        if (buffer.byteLength < 64) {
          return null;
        }

        const headerText = new TextDecoder('ascii').decode(
          new Uint8Array(buffer, 0, Math.min(256, buffer.byteLength))
        );
        const isBinaryFbx = headerText.startsWith(FBX_BINARY_MAGIC);
        const isAsciiFbx = headerText.includes('FBXHeaderExtension');
        if (!isBinaryFbx && !isAsciiFbx) {
          return null;
        }

        const slashIdx = url.lastIndexOf('/');
        const resourcePath = slashIdx >= 0 ? url.slice(0, slashIdx + 1) : './';
        return this.fbxLoader.parse(buffer, resourcePath);
      } catch {
        return null;
      }
    })();

    this.fbxCache.set(url, promise);
    return promise;
  }

  /**
   * Loads the Mixamo FBX runner bundle (run, jump, roll) from ./assets/models/.
   * Prefers whichever FBX contains a renderable SkinnedMesh/Mesh as `model`
   * (normally runner_run.fbx exported "With Skin"), returning null silently on failure.
   */
  public async loadMixamoRunner(): Promise<MixamoRunnerAssets | null> {
    try {
      const [runFbx, jumpFbx, rollFbx] = await Promise.all([
        this.loadOptionalFbx(MIXAMO_RUN_FBX_PATH),
        this.loadOptionalFbx(MIXAMO_JUMP_FBX_PATH),
        this.loadOptionalFbx(MIXAMO_ROLL_FBX_PATH)
      ]);

      const model =
        (runFbx && hasRenderableMesh(runFbx) ? runFbx : null) ??
        (jumpFbx && hasRenderableMesh(jumpFbx) ? jumpFbx : null) ??
        (rollFbx && hasRenderableMesh(rollFbx) ? rollFbx : null) ??
        runFbx ??
        jumpFbx ??
        rollFbx;

      if (!model) {
        return null;
      }

      const clips: MixamoRunnerAssets['clips'] = {
        run: runFbx?.animations[0],
        jump: jumpFbx?.animations[0],
        roll: rollFbx?.animations[0]
      };

      return { model, clips };
    } catch {
      return null;
    }
  }

  /**
   * Preloads all optional GLB models concurrently without failing if any are missing.
   */
  public async loadOptionalModels(): Promise<{
    runner: GLTF | null;
    train: GLTF | null;
    car: GLTF | null;
  }> {
    const [runner, train, car] = await Promise.all([
      this.loadOptionalGltf('runner'),
      this.loadOptionalGltf('train'),
      this.loadOptionalGltf('car')
    ]);
    return { runner, train, car };
  }

  public dispose(): void {
    for (const tex of this.hdrTextures) {
      tex.dispose();
    }
    this.hdrTextures.clear();
    this.hdrCache.clear();
    this.gltfCache.clear();
    this.fbxCache.clear();
  }
}
