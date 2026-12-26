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

const TEXTURE_DECODE_TIMEOUT_MS = 4000;

interface FbxMaterialTextures {
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  alphaMap?: THREE.Texture | null;
}

function collectModelTextures(root: THREE.Object3D): THREE.Texture[] {
  const unique = new Set<THREE.Texture>();
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      return;
    }
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      const m = mat as unknown as FbxMaterialTextures;
      const candidates = [m.map, m.normalMap, m.roughnessMap, m.alphaMap];
      for (const tex of candidates) {
        if (tex) {
          unique.add(tex);
        }
      }
    }
  });
  return Array.from(unique);
}

function waitWithTimeout(promise: Promise<unknown>, timeoutMs: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    promise.then(finish, finish);
  });
}

async function waitForSingleTextureDecoded(
  tex: THREE.Texture,
  timeoutMs: number = TEXTURE_DECODE_TIMEOUT_MS
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  // Wait briefly if TextureLoader's ImageLoader callback has not assigned tex.image yet
  while (!tex.image && Date.now() < deadline) {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 25));
  }

  const img = tex.image as (HTMLImageElement | ImageBitmap | HTMLCanvasElement | undefined | null);
  if (!img) {
    return;
  }

  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
    const remainingForLoad = Math.max(100, deadline - Date.now());
    if (!img.complete) {
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          img.removeEventListener('load', finish);
          img.removeEventListener('error', finish);
          resolve();
        };
        const timer = window.setTimeout(finish, remainingForLoad);
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
      });
    }

    if (img.naturalWidth > 0 && typeof img.decode === 'function') {
      const remainingForDecode = Math.max(250, deadline - Date.now());
      await waitWithTimeout(img.decode(), remainingForDecode);
    }
  }

  tex.needsUpdate = true;
}

async function waitForModelTexturesDecoded(
  root: THREE.Object3D,
  onTextureProgress?: (done: number, total: number) => void,
  timeoutMs: number = TEXTURE_DECODE_TIMEOUT_MS
): Promise<void> {
  const textures = collectModelTextures(root);
  const total = textures.length;
  if (total === 0) {
    onTextureProgress?.(1, 1);
    return;
  }

  let completed = 0;
  await Promise.all(
    textures.map(async (tex) => {
      try {
        await waitForSingleTextureDecoded(tex, timeoutMs);
      } finally {
        completed++;
        onTextureProgress?.(completed, total);
      }
    })
  );
}

async function readResponseArrayBufferWithProgress(
  response: Response,
  onRatio?: (ratio: number) => void
): Promise<ArrayBuffer> {
  if (!onRatio || !response.body || typeof response.body.getReader !== 'function') {
    const buf = await response.arrayBuffer();
    onRatio?.(1);
    return buf;
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        if (totalBytes > 0) {
          onRatio(Math.min(1, loadedBytes / totalBytes));
        } else {
          // Smooth asymptotic fallback if local asset server omits Content-Length
          const approxRatio = 1 - Math.exp(-loadedBytes / (24 * 1024 * 1024));
          onRatio(Math.min(0.95, approxRatio));
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onRatio(1);
  return merged.buffer;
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

  private readonly hdrCache = new Map<string, Promise<THREE.DataTexture | null>>();
  private readonly hdrTextures = new Set<THREE.DataTexture>();
  private readonly gltfCache = new Map<string, Promise<GLTF | null>>();
  private readonly fbxCache = new Map<string, Promise<FbxLoadOutcome>>();

  constructor() {
    this.rgbeLoader = new RGBELoader();
    this.rgbeLoader.setDataType(THREE.HalfFloatType);
    this.gltfLoader = new GLTFLoader();
  }

  /**
   * Creates an isolated fault-tolerant LoadingManager per FBX parse so embedded
   * blob:/data: textures are preserved and we can deterministically await every
   * ImageLoader sub-resource spawned during FBXLoader.parse().
   */
  private createFbxLoadingManager(): {
    manager: THREE.LoadingManager;
    waitForPendingImages: (onItemProgress?: (loaded: number, total: number) => void) => Promise<void>;
  } {
    const manager = new THREE.LoadingManager();
    let itemsStarted = 0;
    let itemsTotal = 0;
    let finished = false;
    let resolveDone: (() => void) | null = null;
    let itemProgressListener: ((loaded: number, total: number) => void) | undefined;

    const donePromise = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });

    const markFinished = () => {
      if (finished) return;
      finished = true;
      resolveDone?.();
    };

    manager.onStart = (_url, _loaded, total) => {
      itemsStarted++;
      itemsTotal = Math.max(itemsTotal, total);
    };
    manager.onProgress = (_url, loaded, total) => {
      itemsTotal = Math.max(itemsTotal, total);
      itemProgressListener?.(loaded, Math.max(1, total));
    };
    manager.onLoad = () => {
      markFinished();
    };
    manager.onError = (failedUrl) => {
      console.warn(`[AssetLoader] Ignored missing FBX sub-resource: ${failedUrl}`);
    };
    manager.setURLModifier((url) => {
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

    const waitForPendingImages = async (
      onItemProgress?: (loaded: number, total: number) => void
    ): Promise<void> => {
      itemProgressListener = onItemProgress;
      if (itemsStarted === 0 || finished) {
        return;
      }
      const timeoutMs = Math.max(TEXTURE_DECODE_TIMEOUT_MS, itemsTotal * TEXTURE_DECODE_TIMEOUT_MS);
      await waitWithTimeout(donePromise, timeoutMs);
    };

    return { manager, waitForPendingImages };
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
   * Explicitly waits for all embedded texture images to finish loading & decoding.
   */
  private loadFbxWithDiagnostics(
    url: string,
    hooks?: {
      onDownloadRatio?: (ratio: number) => void;
      onParseStart?: () => void;
      onTextureProgress?: (done: number, total: number) => void;
    }
  ): Promise<FbxLoadOutcome> {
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

        const buffer = await readResponseArrayBufferWithProgress(
          response,
          hooks?.onDownloadRatio
        );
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

        hooks?.onParseStart?.();

        const slashIdx = url.lastIndexOf('/');
        const resourcePath = slashIdx >= 0 ? url.slice(0, slashIdx + 1) : `${MODELS_BASE_PATH}/`;
        const { manager, waitForPendingImages } = this.createFbxLoadingManager();
        const loader = new FBXLoader(manager);
        loader.setResourcePath(resourcePath);
        const group = loader.parse(buffer, resourcePath);

        // Wait for TextureLoader/ImageLoader to populate texture.image on all embedded blobs
        await waitForPendingImages((loaded, total) => {
          hooks?.onTextureProgress?.(loaded * 0.5, Math.max(1, total));
        });

        // Explicitly wait for every material texture (map, normalMap, roughnessMap, alphaMap) to decode
        await waitForModelTexturesDecoded(group, (done, total) => {
          hooks?.onTextureProgress?.(total * 0.5 + done * 0.5, Math.max(1, total));
        });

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
   * 1. Loads `runner_run.fbx` independently first and waits for all textures to decode.
   * 2. Loads `runner_jump.fbx` and `runner_roll.fbx` tolerantly with Promise.allSettled.
   * 3. Ensures all textures on the final model are decoded before resolving.
   * 4. Reports granular progress via optional `onProgress(pct, label)`.
   */
  public async loadMixamoRunner(
    onProgress?: (pct: number, label: string) => void
  ): Promise<MixamoRunnerLoadResult> {
    const report = (pct: number, label: string) => {
      onProgress?.(Math.max(0, Math.min(100, Math.round(pct))), label);
    };

    try {
      report(5, 'Cargando personaje 3D...');

      // Step 1: Load runner_run.fbx independently first with download & texture decode progress
      const runOutcome = await this.loadFbxWithDiagnostics(MIXAMO_RUN_FBX_PATH, {
        onDownloadRatio: (ratio) => {
          report(5 + ratio * 48, 'Cargando personaje 3D...');
        },
        onParseStart: () => {
          report(56, 'Procesando modelo 3D...');
        },
        onTextureProgress: (done, total) => {
          const ratio = total > 0 ? Math.min(1, done / total) : 1;
          report(60 + ratio * 22, 'Decodificando texturas HD...');
        }
      });
      if (runOutcome.error) {
        console.warn(`[AssetLoader] runner_run.fbx failed: ${runOutcome.error}`);
      }

      report(84, 'Cargando animaciones...');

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

      // Final explicit guarantee: all textures on the active model are decoded before resolving
      await waitForModelTexturesDecoded(model);
      report(90, 'Preparando personaje y ciudad...');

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
