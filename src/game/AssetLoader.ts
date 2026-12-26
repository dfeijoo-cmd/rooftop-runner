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
  meshCount?: number;
  boneCount?: number;
  error?: string;
}

export interface MixamoRunnerLoadResult {
  model: THREE.Group | null;
  clips: MixamoRunnerAssets['clips'];
  meshCount: number;
  boneCount: number;
  error?: string;
}

interface FbxLoadOutcome {
  group: THREE.Group | null;
  error?: string;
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

function inspectFbxStructure(root: THREE.Object3D): { meshCount: number; boneCount: number } {
  let meshCount = 0;
  let boneCount = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      meshCount++;
    }
    if ((obj as THREE.Bone).isBone || obj.type === 'Bone') {
      boneCount++;
    }
  });
  return { meshCount, boneCount };
}

function formatShortError(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message.slice(0, 72);
  }
  const str = String(err ?? 'error desconocido');
  return str.slice(0, 72);
}

/**
 * Centralized offline-first asset loader for Rooftop Runner.
 * Loads real photographic HDRI environments (.hdr) via RGBELoader, optional
 * 3D models (.glb) via GLTFLoader, and Mixamo mocap runners (.fbx) via FBXLoader
 * with in-memory caching and diagnostic reporting.
 */
export class AssetLoader {
  private readonly rgbeLoader: RGBELoader;
  private readonly gltfLoader: GLTFLoader;
  private readonly fbxManager: THREE.LoadingManager;
  private readonly fbxLoader: FBXLoader;

  private readonly hdrCache = new Map<string, Promise<THREE.DataTexture | null>>();
  private readonly hdrTextures = new Set<THREE.DataTexture>();
  private readonly gltfCache = new Map<string, Promise<GLTF | null>>();
  private readonly fbxCache = new Map<string, Promise<FbxLoadOutcome>>();

  constructor() {
    this.rgbeLoader = new RGBELoader();
    this.rgbeLoader.setDataType(THREE.HalfFloatType);
    this.gltfLoader = new GLTFLoader();

    // Fault-tolerant LoadingManager so missing external textures never abort FBX loading
    this.fbxManager = new THREE.LoadingManager();
    this.fbxManager.onError = (failedUrl) => {
      console.warn(`[AssetLoader] Ignored missing FBX sub-resource: ${failedUrl}`);
    };
    this.fbxManager.setURLModifier((url) => {
      if (!url) return url;
      // Preserve embedded Mixamo textures (blob:/data:) untouched
      if (url.startsWith('blob:') || url.startsWith('data:')) {
        return url;
      }
      // Rewrite stale absolute OS paths baked inside FBX files to ./assets/models/<basename>
      if (/^[a-zA-Z]:[\\/]/.test(url) || url.startsWith('file://')) {
        const clean = url.replace(/\\/g, '/');
        const base = clean.slice(clean.lastIndexOf('/') + 1);
        return base ? `${MODELS_BASE_PATH}/${base}` : url;
      }
      return url;
    });

    this.fbxLoader = new FBXLoader(this.fbxManager);
    this.fbxLoader.setResourcePath(`${MODELS_BASE_PATH}/`);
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
   * Loads an FBX file from a relative path with detailed diagnostics so callers
   * know whether it failed on HTTP status, HTML fallback, header, or FBXLoader parse.
   */
  private loadFbxWithDiagnostics(url: string): Promise<FbxLoadOutcome> {
    const cached = this.fbxCache.get(url);
    if (cached) return cached;

    const fileName = url.slice(url.lastIndexOf('/') + 1) || url;

    const promise = (async (): Promise<FbxLoadOutcome> => {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          const error = `HTTP ${response.status} ${fileName}`;
          console.warn(`[AssetLoader] FBX fetch failed: ${error}`);
          return { group: null, error };
        }

        const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
        if (contentType.includes('text/html')) {
          const error = `404 HTML ${fileName}`;
          console.warn(`[AssetLoader] FBX returned HTML instead of binary: ${url}`);
          return { group: null, error };
        }

        const buffer = await response.arrayBuffer();
        if (buffer.byteLength < 64) {
          const error = `FBX vacío (${fileName})`;
          console.warn(`[AssetLoader] ${error}`);
          return { group: null, error };
        }

        const headerText = new TextDecoder('ascii').decode(
          new Uint8Array(buffer, 0, Math.min(256, buffer.byteLength))
        );
        const isBinaryFbx = headerText.startsWith(FBX_BINARY_MAGIC);
        const isAsciiFbx = headerText.includes('FBXHeaderExtension');
        if (!isBinaryFbx && !isAsciiFbx) {
          const error = `Cabecera FBX inválida (${fileName})`;
          console.warn(`[AssetLoader] ${error}`);
          return { group: null, error };
        }

        const slashIdx = url.lastIndexOf('/');
        const resourcePath = slashIdx >= 0 ? url.slice(0, slashIdx + 1) : `${MODELS_BASE_PATH}/`;
        this.fbxLoader.setResourcePath(resourcePath);
        const group = this.fbxLoader.parse(buffer, resourcePath);
        return { group };
      } catch (err) {
        const error = `Parse ${fileName}: ${formatShortError(err)}`;
        console.warn(`[AssetLoader] FBXLoader.parse failed for "${url}":`, err);
        return { group: null, error };
      }
    })();

    this.fbxCache.set(url, promise);
    return promise;
  }

  /**
   * Loads an optional FBX file from a relative path, returning null if unavailable.
   */
  public async loadOptionalFbx(url: string): Promise<THREE.Group | null> {
    const outcome = await this.loadFbxWithDiagnostics(url);
    return outcome.group;
  }

  /**
   * Loads the Mixamo FBX runner bundle:
   * 1. Loads `runner_run.fbx` independently first so jump/roll issues never discard it.
   * 2. Loads `runner_jump.fbx` and `runner_roll.fbx` tolerantly with Promise.allSettled.
   * 3. Returns diagnostic `{ error?: string }` so Android WebView can display exact status.
   */
  public async loadMixamoRunner(): Promise<MixamoRunnerLoadResult> {
    try {
      // Step 1: Load runner_run.fbx independently first
      const runOutcome = await this.loadFbxWithDiagnostics(MIXAMO_RUN_FBX_PATH);
      if (runOutcome.error) {
        console.warn(`[AssetLoader] runner_run.fbx failed: ${runOutcome.error}`);
      }

      // Step 2: Load runner_jump.fbx and runner_roll.fbx fault-tolerantly
      const [jumpSettled, rollSettled] = await Promise.allSettled([
        this.loadFbxWithDiagnostics(MIXAMO_JUMP_FBX_PATH),
        this.loadFbxWithDiagnostics(MIXAMO_ROLL_FBX_PATH)
      ]);

      let jumpFbx: THREE.Group | null = null;
      if (jumpSettled.status === 'fulfilled') {
        jumpFbx = jumpSettled.value.group;
        if (jumpSettled.value.error) {
          console.warn(`[AssetLoader] runner_jump.fbx optional clip failed: ${jumpSettled.value.error}`);
        }
      } else {
        console.warn('[AssetLoader] runner_jump.fbx rejected:', jumpSettled.reason);
      }

      let rollFbx: THREE.Group | null = null;
      if (rollSettled.status === 'fulfilled') {
        rollFbx = rollSettled.value.group;
        if (rollSettled.value.error) {
          console.warn(`[AssetLoader] runner_roll.fbx optional clip failed: ${rollSettled.value.error}`);
        }
      } else {
        console.warn('[AssetLoader] runner_roll.fbx rejected:', rollSettled.reason);
      }

      const runFbx = runOutcome.group;
      const runStats = runFbx ? inspectFbxStructure(runFbx) : { meshCount: 0, boneCount: 0 };
      const jumpStats = jumpFbx ? inspectFbxStructure(jumpFbx) : { meshCount: 0, boneCount: 0 };
      const rollStats = rollFbx ? inspectFbxStructure(rollFbx) : { meshCount: 0, boneCount: 0 };

      const model =
        (runFbx && runStats.meshCount > 0 ? runFbx : null) ??
        (jumpFbx && jumpStats.meshCount > 0 ? jumpFbx : null) ??
        (rollFbx && rollStats.meshCount > 0 ? rollFbx : null) ??
        runFbx ??
        jumpFbx ??
        rollFbx;

      if (!model) {
        return {
          model: null,
          clips: {},
          meshCount: 0,
          boneCount: 0,
          error: runOutcome.error ?? 'runner_run.fbx no encontrado'
        };
      }

      const activeStats = inspectFbxStructure(model);
      const clips: MixamoRunnerAssets['clips'] = {
        run: runFbx?.animations[0],
        jump: jumpFbx?.animations[0],
        roll: rollFbx?.animations[0]
      };

      if (activeStats.meshCount === 0) {
        const reason = `FBX sin malla (${activeStats.boneCount} huesos, Without Skin)`;
        console.warn(`[AssetLoader] ${reason}. Re-export runner_run.fbx from Mixamo "With Skin".`);
        return {
          model,
          clips,
          meshCount: 0,
          boneCount: activeStats.boneCount,
          error: reason
        };
      }

      return {
        model,
        clips,
        meshCount: activeStats.meshCount,
        boneCount: activeStats.boneCount
      };
    } catch (err) {
      const error = formatShortError(err);
      console.warn('[AssetLoader] Unexpected error loading Mixamo runner:', err);
      return {
        model: null,
        clips: {},
        meshCount: 0,
        boneCount: 0,
        error
      };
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
