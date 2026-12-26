import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  emissiveMap?: THREE.Texture;
}

export interface BillboardTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export const LED_BILLBOARD_COUNT = 6;

const BILLBOARD_DEFS = [
  {
    id: 'kakas_crew',
    title: "LOS KAKA'S",
    sub: 'KITO · CARLOS · MIGUEL · JOAQUIN · CARTES',
    accentA: '#f2c12e',
    accentB: '#c81d4e',
    bgA: '#0a0814',
    bgB: '#1c0c24'
  },
  {
    id: 'visca_barca',
    title: 'VISCA EL BARÇA',
    sub: 'MÉS QUE UN CLUB',
    accentA: '#edbb00',
    accentB: '#a50044',
    bgA: '#04142b',
    bgB: '#2b0618'
  },
  {
    id: 'pizzas_burgers',
    title: 'PIZZAS & BURGERS',
    sub: "NOCHE DE PIZZAS & BURGERS — LOS KAKA'S",
    accentA: '#f5b82e',
    accentB: '#d94816',
    bgA: '#170a05',
    bgB: '#2b1208'
  },
  {
    id: 'kakas_cup',
    title: "KAKA'S CUP",
    sub: 'VOLEY & FÚTBOL',
    accentA: '#f2c21a',
    accentB: '#1273de',
    bgA: '#061124',
    bgB: '#0c2240'
  },
  {
    id: 'rooftop_surfers',
    title: "SURFERS KAKA'S EDITION",
    sub: '',
    accentA: '#f5b82e',
    accentB: '#e63917',
    bgA: '#0b0508',
    bgB: '#220810'
  },
  {
    id: 'camp_nou',
    title: 'FORÇA BARÇA',
    sub: 'CAMP NOU EXPRESS',
    accentA: '#edbb00',
    accentB: '#004d98',
    bgA: '#061228',
    bgB: '#280716'
  }
] as const;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

export type PhotoPbrName = 'asphalt' | 'concrete' | 'metal' | 'brick';

export class TextureFactory {
  public readonly maxAnisotropy: number;

  private readonly imageLoader = new THREE.TextureLoader();
  private readonly trackedTextures: THREE.Texture[] = [];
  private readonly photoPbrCache = new Map<string, PbrTextureSet>();
  private viaductConcrete?: PbrTextureSet;
  private trainSide?: PbrTextureSet;
  private trainFront?: PbrTextureSet;
  private trainRoof?: PbrTextureSet;
  private hvacGrille?: PbrTextureSet;
  private avenueAsphalt?: PbrTextureSet;
  private denimPbr?: PbrTextureSet;
  private footballPbr?: PbrTextureSet;
  private volleyballPbr?: PbrTextureSet;
  private readonly glassTowers = new Map<number, PbrTextureSet>();
  private readonly classicBuildings = new Map<number, PbrTextureSet>();
  private readonly shopfronts = new Map<number, PbrTextureSet>();
  private readonly avenueAsphaltComposite = new Map<boolean, PbrTextureSet>();
  private readonly hazardBarriers = new Map<'yellow' | 'red', PbrTextureSet>();
  private readonly billboards = new Map<number, BillboardTextureSet>();
  private readonly hoodies = new Map<string, PbrTextureSet>();
  private readonly trainDestinations = new Map<string, BillboardTextureSet>();
  private headlightGlowTex?: THREE.CanvasTexture;

  constructor(maxAnisotropy = 16) {
    this.maxAnisotropy = Math.min(Math.max(1, maxAnisotropy), 16);
  }

  public static fromRenderer(renderer: THREE.WebGLRenderer): TextureFactory {
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
    return new TextureFactory(maxAniso);
  }

  private loadPhotoTexture(
    url: string,
    isColor: boolean,
    repeatX: number,
    repeatY: number
  ): THREE.Texture {
    const tex = this.imageLoader.load(url);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
    this.trackedTextures.push(tex);
    return tex;
  }

  /**
   * Loads a real CC0 photographic PBR set (diff + nor + rough) from
   * ./assets/textures/<name>/ using relative URLs compatible with Vite & Capacitor WebView.
   */
  public getPhotoPbrSet(
    name: PhotoPbrName,
    repeatX = 1,
    repeatY = 1
  ): PbrTextureSet {
    const cacheKey = `${name}_${repeatX}_${repeatY}`;
    const cached = this.photoPbrCache.get(cacheKey);
    if (cached) return cached;

    const base = `./assets/textures/${name}`;
    const set: PbrTextureSet = {
      map: this.loadPhotoTexture(`${base}/diff.jpg`, true, repeatX, repeatY),
      normalMap: this.loadPhotoTexture(`${base}/nor.jpg`, false, repeatX, repeatY),
      roughnessMap: this.loadPhotoTexture(`${base}/rough.jpg`, false, repeatX, repeatY)
    };
    this.photoPbrCache.set(cacheKey, set);
    return set;
  }

  public getRealAsphaltPbr(repeatX = 3, repeatY = 5): PbrTextureSet {
    return this.getPhotoPbrSet('asphalt', repeatX, repeatY);
  }

  public getRealConcretePbr(repeatX = 2, repeatY = 6): PbrTextureSet {
    return this.getPhotoPbrSet('concrete', repeatX, repeatY);
  }

  public getRealMetalPbr(repeatX = 2, repeatY = 2): PbrTextureSet {
    return this.getPhotoPbrSet('metal', repeatX, repeatY);
  }

  public getRealBrickPbr(repeatX = 3, repeatY = 6): PbrTextureSet {
    return this.getPhotoPbrSet('brick', repeatX, repeatY);
  }

  private registerTexture(
    canvas: HTMLCanvasElement,
    isColor: boolean,
    wrapS: THREE.Wrapping = THREE.RepeatWrapping,
    wrapT: THREE.Wrapping = THREE.RepeatWrapping,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.wrapS = wrapS;
    tex.wrapT = wrapT;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    this.trackedTextures.push(tex);
    return tex;
  }

  /**
   * Derives a tangent-space normal map from a grayscale height canvas using a
   * toroidal 3x3 Sobel operator so tiled PBR textures remain seamless.
   */
  private createNormalMapFromHeight(
    heightCanvas: HTMLCanvasElement,
    strength = 2.6,
    wrapS: THREE.Wrapping = THREE.RepeatWrapping,
    wrapT: THREE.Wrapping = THREE.RepeatWrapping,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture {
    const w = heightCanvas.width;
    const h = heightCanvas.height;
    const hCtx = heightCanvas.getContext('2d')!;
    const src = hCtx.getImageData(0, 0, w, h).data;

    const { canvas: outCanvas, ctx: outCtx } = createCanvas(w, h);
    const outImg = outCtx.createImageData(w, h);
    const dst = outImg.data;

    const inv255 = 1 / 255;

    for (let y = 0; y < h; y++) {
      const yUp = (y - 1 + h) % h;
      const yDn = (y + 1) % h;
      const rowUp = yUp * w;
      const rowMid = y * w;
      const rowDn = yDn * w;

      for (let x = 0; x < w; x++) {
        const xL = (x - 1 + w) % w;
        const xR = (x + 1) % w;

        const tl = src[(rowUp + xL) << 2] * inv255;
        const tc = src[(rowUp + x) << 2] * inv255;
        const tr = src[(rowUp + xR) << 2] * inv255;

        const ml = src[(rowMid + xL) << 2] * inv255;
        const mr = src[(rowMid + xR) << 2] * inv255;

        const bl = src[(rowDn + xL) << 2] * inv255;
        const bc = src[(rowDn + x) << 2] * inv255;
        const br = src[(rowDn + xR) << 2] * inv255;

        const gx = tr + 2 * mr + br - (tl + 2 * ml + bl);
        const gy = bl + 2 * bc + br - (tl + 2 * tc + tr);

        let nx = -gx * strength;
        let ny = -gy * strength;
        const nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        nx *= invLen;
        ny *= invLen;
        const nzNorm = nz * invLen;

        const idx = (rowMid + x) << 2;
        dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nzNorm * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    return this.registerTexture(outCanvas, false, wrapS, wrapT, repeatX, repeatY);
  }

  /**
   * a) Viaduct concrete & ballast deck (1024x1024): worn dark gray concrete
   *    (#383d44-#4a5058), oil streaks, dark expansion joints, and 0.55-0.85 roughness.
   */
  public getViaductConcrete(): PbrTextureSet {
    if (this.viaductConcrete) return this.viaductConcrete;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(104729);

    // Worn dark architectural concrete base (#383d44 to #4a5058)
    const baseGrad = aCtx.createLinearGradient(0, 0, size, 0);
    baseGrad.addColorStop(0.0, '#383d44');
    baseGrad.addColorStop(0.28, '#464c54');
    baseGrad.addColorStop(0.5, '#4a5058');
    baseGrad.addColorStop(0.72, '#444a52');
    baseGrad.addColorStop(1.0, '#383d44');
    aCtx.fillStyle = baseGrad;
    aCtx.fillRect(0, 0, size, size);

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c4c4c4'; // ~0.77 base concrete roughness (within 0.55-0.85)
    rCtx.fillRect(0, 0, size, size);

    // Weathered concrete slab mottling & damp patches
    for (let i = 0; i < 480; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 18 + rand() * 78;
      const lighter = rand() > 0.54;
      aCtx.fillStyle = lighter ? 'rgba(92,98,108,0.065)' : 'rgba(18,21,26,0.085)';
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();

      hCtx.fillStyle = lighter ? 'rgba(210,210,210,0.045)' : 'rgba(42,42,42,0.05)';
      hCtx.beginPath();
      hCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      hCtx.fill();

      // Varied roughness pockets between 0.55 (140) and 0.85 (217)
      const rv = lighter ? 208 : 150;
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
      rCtx.beginPath();
      rCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Track ballast corridors & dark oil/grease streaks under the 3 lanes
    const laneCenters = [size * 0.21, size * 0.5, size * 0.79];
    for (const cx of laneCenters) {
      const bw = 196;
      aCtx.fillStyle = 'rgba(24, 27, 32, 0.52)';
      aCtx.fillRect(cx - bw / 2, 0, bw, size);

      // Centerline oil & brake-dust stain band (slightly lower roughness ~0.56)
      const oilGrad = aCtx.createLinearGradient(cx - 58, 0, cx + 58, 0);
      oilGrad.addColorStop(0, 'rgba(14,16,20,0)');
      oilGrad.addColorStop(0.5, 'rgba(12,14,18,0.58)');
      oilGrad.addColorStop(1, 'rgba(14,16,20,0)');
      aCtx.fillStyle = oilGrad;
      aCtx.fillRect(cx - 58, 0, 116, size);

      const wearGrad = rCtx.createLinearGradient(cx - 54, 0, cx + 54, 0);
      wearGrad.addColorStop(0, 'rgba(196,196,196,0)');
      wearGrad.addColorStop(0.5, 'rgba(142,142,142,0.78)'); // ~0.56 roughness
      wearGrad.addColorStop(1, 'rgba(196,196,196,0)');
      rCtx.fillStyle = wearGrad;
      rCtx.fillRect(cx - 54, 0, 108, size);

      // Irregular longitudinal oil drips along rails
      for (let d = 0; d < 28; d++) {
        const dx = cx + (rand() - 0.5) * 124;
        const dy = rand() * size;
        const dw = 4 + rand() * 14;
        const dh = 45 + rand() * 140;
        aCtx.fillStyle = `rgba(10, 12, 16, ${0.14 + rand() * 0.22})`;
        aCtx.fillRect(dx, dy, dw, dh);
        rCtx.fillStyle = 'rgba(140, 140, 140, 0.45)';
        rCtx.fillRect(dx, dy, dw, dh);
      }
    }

    // Fine concrete & dark gravel aggregate speckles
    for (let i = 0; i < 18000; i++) {
      const x = (rand() * size) | 0;
      const y = (rand() * size) | 0;
      const w = 1 + ((rand() * 3) | 0);
      const h = 1 + ((rand() * 3) | 0);
      const v = rand();
      if (v > 0.65) {
        aCtx.fillStyle = 'rgba(120, 126, 134, 0.16)';
        hCtx.fillStyle = 'rgba(215, 215, 215, 0.24)';
      } else if (v > 0.25) {
        aCtx.fillStyle = 'rgba(16, 18, 22, 0.24)';
        hCtx.fillStyle = 'rgba(52, 52, 52, 0.24)';
      } else {
        aCtx.fillStyle = 'rgba(54, 48, 42, 0.18)';
        hCtx.fillStyle = 'rgba(155, 155, 155, 0.2)';
      }
      aCtx.fillRect(x, y, w, h);
      hCtx.fillRect(x, y, w, h);
    }

    // Deep dark concrete expansion joints (horizontal & longitudinal)
    for (let y = 0; y < size; y += 256) {
      aCtx.fillStyle = 'rgba(10, 12, 16, 0.85)';
      aCtx.fillRect(0, y, size, 6);
      aCtx.fillStyle = 'rgba(95, 102, 112, 0.24)';
      aCtx.fillRect(0, y + 6, size, 3);

      hCtx.fillStyle = '#141414';
      hCtx.fillRect(0, y, size, 6);
      hCtx.fillStyle = '#c4c4c4';
      hCtx.fillRect(0, y + 6, size, 3);

      rCtx.fillStyle = '#d9d9d9'; // ~0.85 roughness inside joints
      rCtx.fillRect(0, y, size, 6);
    }

    for (const gx of [340, 684]) {
      aCtx.fillStyle = 'rgba(12, 14, 18, 0.68)';
      aCtx.fillRect(gx, 0, 5, size);
      hCtx.fillStyle = '#222222';
      hCtx.fillRect(gx, 0, 5, size);
      rCtx.fillStyle = '#d8d8d8';
      rCtx.fillRect(gx, 0, 5, size);
    }

    this.viaductConcrete = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 3),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.0,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        3
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        3
      )
    };
    return this.viaductConcrete;
  }

  /**
   * b) HD gunmetal steel train side (1024x512): metallic panels with dark joints,
   *    fine rivets, double sliding doors with black rubber gaskets, panoramic windows
   *    with interior depth (warm/cool gradient, handrails, diagonal glass reflections),
   *    slightly weathered Blaugrana livery, and realistic lower chassis grime.
   */
  public getTrainSidePbr(): PbrTextureSet {
    if (this.trainSide) return this.trainSide;

    const w = 1024;
    const h = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: heightC, ctx: hCtx } = createCanvas(w, h);
    const { canvas: roughC, ctx: rCtx } = createCanvas(w, h);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(w, h);
    const rand = makeRng(22911);

    // Brushed gunmetal steel body gradient (#2b313a -> #485260)
    const bodyGrad = aCtx.createLinearGradient(0, 0, 0, h);
    bodyGrad.addColorStop(0.0, '#485260');
    bodyGrad.addColorStop(0.18, '#3f4854');
    bodyGrad.addColorStop(0.56, '#353d48');
    bodyGrad.addColorStop(0.82, '#2b313a');
    bodyGrad.addColorStop(1.0, '#1a1f26');
    aCtx.fillStyle = bodyGrad;
    aCtx.fillRect(0, 0, w, h);

    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, w, h);

    // Calibrated roughnessMap (~0.38 brushed steel base, material.roughness ~0.92)
    rCtx.fillStyle = '#626262';
    rCtx.fillRect(0, 0, w, h);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, w, h);

    // Subtle tonal variation per vertical steel cladding sheet
    for (let i = 0; i < 8; i++) {
      const px = i * 128;
      const shade = i % 2 === 0 ? 'rgba(145, 160, 178, 0.035)' : 'rgba(10, 14, 20, 0.045)';
      aCtx.fillStyle = shade;
      aCtx.fillRect(px, 0, 128, h);
      const rTone = i % 2 === 0 ? 94 : 106;
      rCtx.fillStyle = `rgba(${rTone},${rTone},${rTone},0.35)`;
      rCtx.fillRect(px, 0, 128, h);
    }

    // Fine horizontal brushed steel micro-grain
    for (let y = 0; y < h; y += 2) {
      const alpha = 0.028 + rand() * 0.045;
      const bright = rand() > 0.52;
      aCtx.fillStyle = bright ? `rgba(154,168,186,${alpha})` : `rgba(8,12,18,${alpha * 1.25})`;
      aCtx.fillRect(0, y, w, 1);

      hCtx.fillStyle = bright ? 'rgba(162,162,162,0.22)' : 'rgba(92,92,92,0.24)';
      hCtx.fillRect(0, y, w, 1);

      rCtx.fillStyle = bright ? 'rgba(78,78,78,0.26)' : 'rgba(116,116,116,0.26)';
      rCtx.fillRect(0, y, w, 1);
    }

    // Lower ribbed stainless/gunmetal skirt corrugations (y = 382..474)
    for (let y = 382; y < 476; y += 10) {
      aCtx.fillStyle = 'rgba(128, 140, 156, 0.24)';
      aCtx.fillRect(0, y, w, 3);
      aCtx.fillStyle = 'rgba(8, 10, 15, 0.56)';
      aCtx.fillRect(0, y + 3, w, 4);

      hCtx.fillStyle = '#d4d4d4';
      hCtx.fillRect(0, y, w, 4);
      hCtx.fillStyle = '#323232';
      hCtx.fillRect(0, y + 4, w, 4);

      rCtx.fillStyle = '#585858';
      rCtx.fillRect(0, y, w, 3);
      rCtx.fillStyle = '#929292';
      rCtx.fillRect(0, y + 3, w, 4);
    }

    // Blaugrana Barça transit livery (y = 300..374) with metallic sheen & subtle urban wear
    const blueStripeGrad = aCtx.createLinearGradient(0, 304, 0, 336);
    blueStripeGrad.addColorStop(0, '#003a75');
    blueStripeGrad.addColorStop(0.5, '#004d98');
    blueStripeGrad.addColorStop(1, '#003266');
    aCtx.fillStyle = blueStripeGrad;
    aCtx.fillRect(0, 304, w, 32);

    const granaStripeGrad = aCtx.createLinearGradient(0, 338, 0, 370);
    granaStripeGrad.addColorStop(0, '#850036');
    granaStripeGrad.addColorStop(0.5, '#a50044');
    granaStripeGrad.addColorStop(1, '#6b002b');
    aCtx.fillStyle = granaStripeGrad;
    aCtx.fillRect(0, 338, w, 32);

    // Crisp gold metallic pinstripe dividers framing the blaugrana band
    aCtx.fillStyle = '#d8a61a';
    aCtx.fillRect(0, 299, w, 5);
    aCtx.fillRect(0, 335, w, 4);
    aCtx.fillRect(0, 370, w, 6);

    hCtx.fillStyle = '#989898';
    hCtx.fillRect(0, 299, w, 5);
    hCtx.fillRect(0, 335, w, 4);
    hCtx.fillRect(0, 370, w, 6);

    // Painted livery sits slightly smoother than raw brushed steel
    rCtx.fillStyle = '#4e4e4e';
    rCtx.fillRect(0, 299, w, 77);

    // Subtle urban scuffs, road chips & weathering streaks across the Blaugrana stripe
    for (let s = 0; s < 140; s++) {
      const sx = rand() * w;
      const sy = 299 + rand() * 76;
      const sw = 3 + rand() * 18;
      const sh = 1 + rand() * 3;
      const isScratch = rand() > 0.58;
      aCtx.fillStyle = isScratch
        ? `rgba(120, 132, 146, ${0.12 + rand() * 0.14})`
        : `rgba(14, 16, 20, ${0.14 + rand() * 0.18})`;
      aCtx.fillRect(sx, sy, sw, sh);
      rCtx.fillStyle = isScratch ? 'rgba(130,130,130,0.45)' : 'rgba(168,168,168,0.42)';
      rCtx.fillRect(sx, sy, sw, sh);
    }

    // Upper dark anodized charcoal window fascia band
    aCtx.fillStyle = '#151920';
    aCtx.fillRect(0, 82, w, 204);
    rCtx.fillStyle = '#484848';
    rCtx.fillRect(0, 82, w, 204);

    // Rain-streak weathering descending from roofline & fascia edge
    for (let s = 0; s < 110; s++) {
      const sx = rand() * w;
      const sh = 26 + rand() * 92;
      aCtx.fillStyle = `rgba(7, 9, 14, ${0.10 + rand() * 0.16})`;
      aCtx.fillRect(sx, 0, 1.5 + rand() * 3.5, sh);
      rCtx.fillStyle = `rgba(164, 164, 164, ${0.16 + rand() * 0.18})`;
      rCtx.fillRect(sx, 0, 2 + rand() * 3, sh);
    }

    // 4 carriage bays: panel joints, fine rivets, double sliding doors & panoramic windows
    for (let i = 0; i < 4; i++) {
      const bx = i * 256;

      // Deep dark vertical steel panel joint + subtle highlight edge
      aCtx.fillStyle = 'rgba(6, 9, 13, 0.88)';
      aCtx.fillRect(bx, 0, 4, h);
      aCtx.fillStyle = 'rgba(135, 148, 166, 0.24)';
      aCtx.fillRect(bx + 4, 0, 2, h);
      hCtx.fillStyle = '#141414';
      hCtx.fillRect(bx, 0, 4, h);
      rCtx.fillStyle = '#c8c8c8';
      rCtx.fillRect(bx, 0, 4, h);

      // Secondary mid-bay panel seam below window fascia
      const midSeamX = bx + 178;
      aCtx.fillStyle = 'rgba(8, 11, 16, 0.65)';
      aCtx.fillRect(midSeamX, 286, 2, h - 286);
      hCtx.fillStyle = '#282828';
      hCtx.fillRect(midSeamX, 286, 2, h - 286);

      // Fine metallic rivets flanking every vertical panel joint
      for (let ry = 18; ry < h - 18; ry += 18) {
        for (const rx of [bx + 10, bx + 246]) {
          aCtx.fillStyle = 'rgba(155, 168, 184, 0.56)';
          aCtx.beginPath();
          aCtx.arc(rx, ry, 1.8, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.fillStyle = 'rgba(10, 14, 18, 0.45)';
          aCtx.beginPath();
          aCtx.arc(rx + 0.8, ry + 0.8, 1.4, 0, Math.PI * 2);
          aCtx.fill();

          hCtx.fillStyle = '#f0f0f0';
          hCtx.beginPath();
          hCtx.arc(rx, ry, 2.2, 0, Math.PI * 2);
          hCtx.fill();
        }
      }

      // --- Double sliding doors with black rubber gaskets ---
      const dx = bx + 18;
      const dy = 66;
      const dw = 78;
      const dh = 414;

      // Brushed aluminum recessed overhead door track header
      aCtx.fillStyle = '#232933';
      aCtx.fillRect(dx - 4, dy - 10, dw + 8, 10);
      hCtx.fillStyle = '#363636';
      hCtx.fillRect(dx - 4, dy - 10, dw + 8, 10);

      // Outer black rubber perimeter gasket frame
      aCtx.fillStyle = '#0a0d12';
      aCtx.fillRect(dx - 4, dy - 3, dw + 8, dh + 6);
      hCtx.fillStyle = '#1e1e1e';
      hCtx.fillRect(dx - 4, dy - 3, dw + 8, dh + 6);
      rCtx.fillStyle = '#d6d6d6'; // matte black rubber gasket (~0.84)
      rCtx.fillRect(dx - 4, dy - 3, dw + 8, dh + 6);

      // Twin metallic sliding door leaves (slightly lighter recessed steel)
      const leafW = (dw - 6) / 2;
      for (let leaf = 0; leaf < 2; leaf++) {
        const lx = dx + leaf * (leafW + 6);
        const leafGrad = aCtx.createLinearGradient(lx, dy, lx, dy + dh);
        leafGrad.addColorStop(0.0, '#3e4754');
        leafGrad.addColorStop(0.52, '#343c47');
        leafGrad.addColorStop(0.84, '#293039');
        leafGrad.addColorStop(1.0, '#1e232a');
        aCtx.fillStyle = leafGrad;
        aCtx.fillRect(lx, dy, leafW, dh);

        // Blaugrana livery carried across door leaf with slight recess darkening
        aCtx.fillStyle = '#004285';
        aCtx.fillRect(lx, 304, leafW, 32);
        aCtx.fillStyle = '#91003b';
        aCtx.fillRect(lx, 338, leafW, 32);
        aCtx.fillStyle = '#c49616';
        aCtx.fillRect(lx, 299, leafW, 5);
        aCtx.fillRect(lx, 335, leafW, 4);
        aCtx.fillRect(lx, 370, leafW, 6);

        hCtx.fillStyle = '#767676';
        hCtx.fillRect(lx, dy, leafW, dh);
        rCtx.fillStyle = '#5c5c5c';
        rCtx.fillRect(lx, dy, leafW, dh);

        // Narrow door glass window with black rubber seal + interior cabin depth
        const gPad = 6;
        const gx = lx + gPad;
        const gy = dy + 34;
        const gw = leafW - gPad * 2;
        const gh = 166;

        aCtx.fillStyle = '#0b0e13';
        aCtx.fillRect(gx - 3, gy - 3, gw + 6, gh + 6);
        hCtx.fillStyle = '#242424';
        hCtx.fillRect(gx - 3, gy - 3, gw + 6, gh + 6);
        rCtx.fillStyle = '#cecece';
        rCtx.fillRect(gx - 3, gy - 3, gw + 6, gh + 6);

        const dGlassGrad = aCtx.createLinearGradient(gx, gy, gx, gy + gh);
        dGlassGrad.addColorStop(0.0, '#7eb4db');
        dGlassGrad.addColorStop(0.35, '#2b4d6d');
        dGlassGrad.addColorStop(0.75, '#152536');
        dGlassGrad.addColorStop(1.0, '#0b121b');
        aCtx.fillStyle = dGlassGrad;
        aCtx.fillRect(gx, gy, gw, gh);

        // Subtle interior vertical grab pole inside door glass
        aCtx.fillStyle = 'rgba(8, 12, 18, 0.55)';
        aCtx.fillRect(gx + gw * 0.45, gy, 3, gh);

        // Diagonal specular reflection across door glass
        aCtx.fillStyle = 'rgba(215, 238, 255, 0.18)';
        aCtx.beginPath();
        aCtx.moveTo(gx, gy);
        aCtx.lineTo(gx + gw * 0.72, gy);
        aCtx.lineTo(gx + gw * 0.18, gy + gh);
        aCtx.lineTo(gx, gy + gh);
        aCtx.closePath();
        aCtx.fill();

        // Low glass roughness (~0.09)
        rCtx.fillStyle = '#171717';
        rCtx.fillRect(gx, gy, gw, gh);

        // Subtle lit cabin emissive inside door window
        const doorGlow = eCtx.createLinearGradient(gx, gy, gx, gy + gh);
        doorGlow.addColorStop(0.0, '#5a94c2');
        doorGlow.addColorStop(0.45, '#22415e');
        doorGlow.addColorStop(1.0, '#0a1420');
        eCtx.fillStyle = doorGlow;
        eCtx.fillRect(gx + 2, gy + 4, gw - 4, gh - 8);
        eCtx.fillStyle = '#06090e';
        eCtx.fillRect(gx + gw * 0.45, gy, 3, gh);

        // Recessed chrome door pull handle
        aCtx.fillStyle = '#11161d';
        aCtx.fillRect(leaf === 0 ? lx + leafW - 7 : lx + 3, dy + 228, 4, 24);
        hCtx.fillStyle = '#202020';
        hCtx.fillRect(leaf === 0 ? lx + leafW - 7 : lx + 3, dy + 228, 4, 24);
      }

      // Center vertical black rubber weatherstrip gasket between sliding leaves
      const centerSplitX = dx + leafW;
      aCtx.fillStyle = '#080b0f';
      aCtx.fillRect(centerSplitX, dy, 6, dh);
      hCtx.fillStyle = '#141414';
      hCtx.fillRect(centerSplitX, dy, 6, dh);
      rCtx.fillStyle = '#dcdcdc';
      rCtx.fillRect(centerSplitX, dy, 6, dh);

      // Door status indicator LED & brushed bezel above double doors
      aCtx.fillStyle = '#1b222c';
      aCtx.fillRect(dx + dw / 2 - 11, dy + 8, 22, 9);
      eCtx.fillStyle = i % 2 === 0 ? '#28a8d8' : '#e0a024';
      eCtx.fillRect(dx + dw / 2 - 7, dy + 10, 14, 5);

      // --- Two wide panoramic passenger windows per bay with realistic interior depth ---
      for (let wp = 0; wp < 2; wp++) {
        const wx = bx + 110 + wp * 69;
        const wy = 98;
        const ww = 60;
        const wh = 170;
        const warmCabin = (i + wp) % 2 === 0;

        // Crisp aluminum outer trim + deep matte black rubber window gasket
        aCtx.fillStyle = '#687486';
        aCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        aCtx.fillStyle = '#0a0e14';
        aCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
        hCtx.fillStyle = '#a8a8a8';
        hCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        hCtx.fillStyle = '#222222';
        hCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
        rCtx.fillStyle = '#b4b4b4';
        rCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);

        // Multi-stop interior cabin gradient (warm tungsten or cool transit LED lighting)
        const glassGrad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (warmCabin) {
          glassGrad.addColorStop(0.0, '#ffd898');
          glassGrad.addColorStop(0.18, '#c8914e');
          glassGrad.addColorStop(0.48, '#543c26');
          glassGrad.addColorStop(0.78, '#261e18');
          glassGrad.addColorStop(1.0, '#121010');
        } else {
          glassGrad.addColorStop(0.0, '#b0dfff');
          glassGrad.addColorStop(0.18, '#5389b8');
          glassGrad.addColorStop(0.48, '#243c54');
          glassGrad.addColorStop(0.78, '#132130');
          glassGrad.addColorStop(1.0, '#0a111a');
        }
        aCtx.fillStyle = glassGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Upper ceiling fluorescent fixture highlight strip
        aCtx.fillStyle = warmCabin ? 'rgba(255, 240, 200, 0.55)' : 'rgba(210, 240, 255, 0.52)';
        aCtx.fillRect(wx + 6, wy + 5, ww - 12, 5);

        // Interior overhead handrail bar + hanging hand straps + vertical stanchion + seat backs
        aCtx.fillStyle = 'rgba(10, 14, 20, 0.62)';
        aCtx.fillRect(wx + 2, wy + 34, ww - 4, 4); // overhead handrail
        // Vertical stanchion pole
        aCtx.fillRect(wx + (wp === 0 ? 18 : ww - 22), wy + 12, 3, wh - 16);
        // Hanging transit loops
        for (const sx of [wx + 14, wx + 32, wx + 46]) {
          aCtx.fillRect(sx, wy + 38, 2, 12);
          aCtx.strokeStyle = 'rgba(12, 16, 22, 0.58)';
          aCtx.lineWidth = 1.6;
          aCtx.beginPath();
          aCtx.arc(sx + 1, wy + 54, 4, 0, Math.PI * 2);
          aCtx.stroke();
        }
        // Opposite interior window silhouettes & commuter seat backs
        aCtx.fillStyle = 'rgba(8, 12, 18, 0.52)';
        aCtx.fillRect(wx + 5, wy + wh - 46, ww * 0.38, 30);
        aCtx.fillRect(wx + ww * 0.54, wy + wh - 42, ww * 0.38, 26);

        // Crisp diagonal specular glass reflection (sky & urban streak)
        aCtx.fillStyle = 'rgba(218, 238, 255, 0.20)';
        aCtx.beginPath();
        aCtx.moveTo(wx, wy);
        aCtx.lineTo(wx + ww * 0.54, wy);
        aCtx.lineTo(wx + ww * 0.14, wy + wh);
        aCtx.lineTo(wx, wy + wh);
        aCtx.closePath();
        aCtx.fill();

        aCtx.fillStyle = 'rgba(185, 218, 248, 0.10)';
        aCtx.beginPath();
        aCtx.moveTo(wx + ww * 0.66, wy);
        aCtx.lineTo(wx + ww * 0.82, wy);
        aCtx.lineTo(wx + ww * 0.42, wy + wh);
        aCtx.lineTo(wx + ww * 0.28, wy + wh);
        aCtx.closePath();
        aCtx.fill();

        // Low reflective glass roughness (~0.09 -> 23/255)
        rCtx.fillStyle = '#171717';
        rCtx.fillRect(wx, wy, ww, wh);
        hCtx.fillStyle = '#3a3a3a';
        hCtx.fillRect(wx, wy, ww, wh);

        // Calibrated cabin interior emissive map with silhouette occlusion
        const cabGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (warmCabin) {
          cabGrad.addColorStop(0.0, '#f2c87e');
          cabGrad.addColorStop(0.28, '#966126');
          cabGrad.addColorStop(0.70, '#331f0e');
          cabGrad.addColorStop(1.0, '#100a05');
        } else {
          cabGrad.addColorStop(0.0, '#8cc8f2');
          cabGrad.addColorStop(0.28, '#356a99');
          cabGrad.addColorStop(0.70, '#142a40');
          cabGrad.addColorStop(1.0, '#08111a');
        }
        eCtx.fillStyle = cabGrad;
        eCtx.fillRect(wx + 3, wy + 4, ww - 6, wh - 10);
        eCtx.fillStyle = '#070a0f';
        eCtx.fillRect(wx + 2, wy + 34, ww - 4, 4);
        eCtx.fillRect(wx + (wp === 0 ? 18 : ww - 22), wy + 12, 3, wh - 16);
        eCtx.fillRect(wx + 5, wy + wh - 46, ww * 0.38, 30);
        eCtx.fillRect(wx + ww * 0.54, wy + wh - 42, ww * 0.38, 26);
      }
    }

    // Horizontal structural seam & fine rivet rails along roof gutter, beltline & skirt
    for (const ty of [40, 290, 480]) {
      aCtx.fillStyle = 'rgba(7, 10, 14, 0.84)';
      aCtx.fillRect(0, ty, w, 4);
      aCtx.fillStyle = 'rgba(140, 154, 172, 0.22)';
      aCtx.fillRect(0, ty + 4, w, 2);
      hCtx.fillStyle = '#1c1c1c';
      hCtx.fillRect(0, ty, w, 4);

      for (let rx = 12; rx < w; rx += 22) {
        aCtx.fillStyle = 'rgba(148, 160, 176, 0.44)';
        aCtx.fillRect(rx, ty - 5, 2, 2);
        hCtx.fillStyle = '#dcdcdc';
        hCtx.fillRect(rx, ty - 5, 2, 2);
      }
    }

    // Realistic urban lower chassis grime, brake dust & rail splash gradient
    const grimeGrad = aCtx.createLinearGradient(0, h * 0.72, 0, h);
    grimeGrad.addColorStop(0.0, 'rgba(18, 16, 14, 0.0)');
    grimeGrad.addColorStop(0.55, 'rgba(20, 17, 14, 0.32)');
    grimeGrad.addColorStop(1.0, 'rgba(12, 11, 10, 0.72)');
    aCtx.fillStyle = grimeGrad;
    aCtx.fillRect(0, h * 0.72, w, h * 0.28);

    const grimeRough = rCtx.createLinearGradient(0, h * 0.74, 0, h);
    grimeRough.addColorStop(0.0, 'rgba(205, 205, 205, 0.0)');
    grimeRough.addColorStop(1.0, 'rgba(222, 222, 222, 0.82)');
    rCtx.fillStyle = grimeRough;
    rCtx.fillRect(0, h * 0.74, w, h * 0.26);

    for (let g = 0; g < 360; g++) {
      const gx = rand() * w;
      const gy = h * 0.78 + rand() * (h * 0.22);
      const gw = 2 + rand() * 14;
      const gh = 1 + rand() * 5;
      aCtx.fillStyle = `rgba(24, 20, 16, ${0.12 + rand() * 0.22})`;
      aCtx.fillRect(gx, gy, gw, gh);
    }

    this.trainSide = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.4,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    return this.trainSide;
  }

  /**
   * Dark gunmetal train front face PBR (1024x1024) with amber LED destination
   * matrix, almost-black windshield (#0b0f14), and heavy vent louvers.
   */
  public getTrainFrontPbr(): PbrTextureSet {
    if (this.trainFront) return this.trainFront;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(size, size);

    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#444c57');
    grad.addColorStop(0.5, '#353c46');
    grad.addColorStop(1, '#242930');
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#525252';
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    // Top LED destination board housing
    aCtx.fillStyle = '#070a0f';
    aCtx.fillRect(152, 84, 720, 118);
    hCtx.fillStyle = '#323232';
    hCtx.fillRect(152, 84, 720, 118);
    rCtx.fillStyle = '#181818';
    rCtx.fillRect(152, 84, 720, 118);

    // Crisp amber LED matrix text (controlled bloom above threshold 1.45)
    const drawLedText = (ctx: CanvasRenderingContext2D, color: string) => {
      ctx.fillStyle = color;
      ctx.font = '900 62px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText("LOS KAKA'S", 512, 145);
    };
    drawLedText(aCtx, '#f5ba3b');
    drawLedText(eCtx, '#f0a922');

    // Deep almost-black panoramic windshield (#0b0f14, roughness 0.08)
    aCtx.fillStyle = '#0b0f14';
    aCtx.fillRect(96, 238, 832, 344);
    hCtx.fillStyle = '#2c2c2c';
    hCtx.fillRect(96, 238, 832, 344);
    rCtx.fillStyle = '#141414';
    rCtx.fillRect(96, 238, 832, 344);

    // Subtle sky reflection sheen & center mullion
    const wGrad = aCtx.createLinearGradient(110, 250, 910, 560);
    wGrad.addColorStop(0, 'rgba(130, 178, 224, 0.14)');
    wGrad.addColorStop(0.5, 'rgba(30, 50, 74, 0.08)');
    wGrad.addColorStop(1, 'rgba(8, 12, 18, 0.25)');
    aCtx.fillStyle = wGrad;
    aCtx.fillRect(112, 254, 800, 312);

    aCtx.fillStyle = '#141820';
    aCtx.fillRect(504, 248, 16, 326);
    hCtx.fillStyle = '#b4b4b4';
    hCtx.fillRect(504, 248, 16, 326);

    // Blaugrana & gold accent transit stripe across nose
    aCtx.fillStyle = '#d4a314';
    aCtx.fillRect(0, 610, size, 6);
    aCtx.fillStyle = '#004d98';
    aCtx.fillRect(0, 616, size, 40);
    aCtx.fillStyle = '#d4a314';
    aCtx.fillRect(0, 656, size, 6);
    aCtx.fillStyle = '#a50044';
    aCtx.fillRect(0, 662, size, 40);
    aCtx.fillStyle = '#d4a314';
    aCtx.fillRect(0, 702, size, 12);

    // Headlight recess housings
    for (const hx of [210, 814]) {
      aCtx.fillStyle = '#0f141c';
      aCtx.fillRect(hx - 82, 744, 164, 84);
      hCtx.fillStyle = '#2a2a2a';
      hCtx.fillRect(hx - 82, 744, 164, 84);
    }

    // Lower bumper vent louvers
    aCtx.fillStyle = '#161b22';
    aCtx.fillRect(190, 856, 644, 118);
    hCtx.fillStyle = '#323232';
    hCtx.fillRect(190, 856, 644, 118);
    rCtx.fillStyle = '#b0b0b0';
    rCtx.fillRect(190, 856, 644, 118);

    for (let x = 218; x < 808; x += 36) {
      aCtx.fillStyle = '#080b10';
      aCtx.fillRect(x, 876, 18, 78);
      hCtx.fillStyle = '#101010';
      hCtx.fillRect(x, 876, 18, 78);
    }

    this.trainFront = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.0,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    return this.trainFront;
  }

  /**
   * HD corrugated gunmetal train roof PBR (1024x1024): high-contrast steel corrugations,
   * longitudinal wear lines, riveted maintenance hatches, detailed inset louver grilles,
   * Sobel normalMap, and calibrated roughnessMap to reflect the HDRI without blowout.
   */
  public getTrainRoofPbr(): PbrTextureSet {
    if (this.trainRoof) return this.trainRoof;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(44197);

    // Brushed steel corrugated base (#444e5c)
    aCtx.fillStyle = '#444e5c';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    // Calibrated for material.roughness ~0.95 (steel ridges ~0.27, troughs ~0.50, walkway ~0.78)
    rCtx.fillStyle = '#6c6c6c';
    rCtx.fillRect(0, 0, size, size);

    // High-contrast lengthwise metallic steel corrugations catching sky reflections
    for (let x = 0; x < size; x += 22) {
      // Raised steel crest
      aCtx.fillStyle = 'rgba(164, 180, 200, 0.34)';
      aCtx.fillRect(x, 0, 8, size);
      // Bright specular chamfer edge
      aCtx.fillStyle = 'rgba(196, 210, 228, 0.16)';
      aCtx.fillRect(x + 1, 0, 3, size);
      // Deep shadowed groove
      aCtx.fillStyle = 'rgba(12, 16, 24, 0.48)';
      aCtx.fillRect(x + 9, 0, 10, size);

      hCtx.fillStyle = '#e0e0e0';
      hCtx.fillRect(x, 0, 9, size);
      hCtx.fillStyle = '#262626';
      hCtx.fillRect(x + 9, 0, 10, size);

      rCtx.fillStyle = '#464646'; // ~0.27 polished steel ridge
      rCtx.fillRect(x, 0, 9, size);
      rCtx.fillStyle = '#8c8c8c'; // ~0.55 shadowed trough
      rCtx.fillRect(x + 9, 0, 10, size);
    }

    // Longitudinal wear lines, rainwater streaks & soot weathering
    for (let i = 0; i < 165; i++) {
      const gx = rand() * size;
      const gw = 3 + rand() * 20;
      const isScuff = rand() > 0.68;
      aCtx.fillStyle = isScuff
        ? `rgba(148, 162, 178, ${0.07 + rand() * 0.10})`
        : `rgba(12, 16, 22, ${0.08 + rand() * 0.14})`;
      aCtx.fillRect(gx, 0, gw, size);
      rCtx.fillStyle = isScuff
        ? `rgba(92, 92, 92, ${0.24 + rand() * 0.2})`
        : `rgba(190, 190, 190, ${0.2 + rand() * 0.26})`;
      rCtx.fillRect(gx, 0, gw, size);
    }

    // Matte non-slip center runner walkway with subtle worn safety borders
    aCtx.fillStyle = '#2f3642';
    aCtx.fillRect(344, 0, 336, size);
    hCtx.fillStyle = '#929292';
    hCtx.fillRect(344, 0, 336, size);
    rCtx.fillStyle = '#cccbc8'; // ~0.80 non-slip grit walkway (never burns out under HDRI)
    rCtx.fillRect(344, 0, 336, size);

    // Subtle weathered yellow-gray grip border strips flanking the center walkway
    for (const bx of [344, 668]) {
      aCtx.fillStyle = 'rgba(206, 172, 74, 0.52)';
      aCtx.fillRect(bx, 0, 12, size);
      rCtx.fillStyle = '#b4b4b4';
      rCtx.fillRect(bx, 0, 12, size);
    }

    // Fine tread stippling & runner scuff tracks down the center walkway
    for (let i = 0; i < 5400; i++) {
      const x = 358 + ((rand() * 308) | 0);
      const y = (rand() * size) | 0;
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(104,116,132,0.22)' : 'rgba(10,13,18,0.28)';
      aCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = rand() > 0.5 ? '#b4b4b4' : '#585858';
      hCtx.fillRect(x, y, 2, 2);
    }
    for (const trackX of [442, 578]) {
      aCtx.fillStyle = 'rgba(130, 142, 158, 0.08)';
      aCtx.fillRect(trackX - 24, 0, 48, size);
      rCtx.fillStyle = 'rgba(148, 148, 148, 0.35)';
      rCtx.fillRect(trackX - 24, 0, 48, size);
    }

    // Helper: riveted maintenance hatch (escotilla de mantenimiento)
    const drawMaintenanceHatch = (hx: number, hy: number, hw: number, hh: number) => {
      // Recessed perimeter shadow seam
      aCtx.fillStyle = '#12161d';
      aCtx.fillRect(hx - 4, hy - 4, hw + 8, hh + 8);
      hCtx.fillStyle = '#181818';
      hCtx.fillRect(hx - 4, hy - 4, hw + 8, hh + 8);

      // Raised steel hatch lid
      const lidGrad = aCtx.createLinearGradient(hx, hy, hx + hw, hy + hh);
      lidGrad.addColorStop(0.0, '#4e5868');
      lidGrad.addColorStop(1.0, '#363f4c');
      aCtx.fillStyle = lidGrad;
      aCtx.fillRect(hx, hy, hw, hh);
      hCtx.fillStyle = '#bebebe';
      hCtx.fillRect(hx, hy, hw, hh);
      rCtx.fillStyle = '#787878';
      rCtx.fillRect(hx, hy, hw, hh);

      // Inner stamped reinforcement bezel
      aCtx.strokeStyle = 'rgba(18, 22, 28, 0.65)';
      aCtx.lineWidth = 4;
      aCtx.strokeRect(hx + 12, hy + 12, hw - 24, hh - 24);
      hCtx.strokeStyle = '#606060';
      hCtx.lineWidth = 4;
      hCtx.strokeRect(hx + 12, hy + 12, hw - 24, hh - 24);

      // Hinge bars on left edge + recessed latch on right edge
      for (const hgy of [hy + 22, hy + hh - 34]) {
        aCtx.fillStyle = '#202630';
        aCtx.fillRect(hx - 6, hgy, 14, 12);
        hCtx.fillStyle = '#e8e8e8';
        hCtx.fillRect(hx - 6, hgy, 14, 12);
      }
      aCtx.fillStyle = '#141920';
      aCtx.fillRect(hx + hw - 22, hy + hh * 0.5 - 14, 12, 28);
      hCtx.fillStyle = '#242424';
      hCtx.fillRect(hx + hw - 22, hy + hh * 0.5 - 14, 12, 28);

      // Corner fasteners/bolts
      for (const bx of [hx + 9, hx + hw - 9]) {
        for (const by of [hy + 9, hy + hh - 9]) {
          aCtx.fillStyle = '#8b99ab';
          aCtx.beginPath();
          aCtx.arc(bx, by, 3, 0, Math.PI * 2);
          aCtx.fill();
          hCtx.fillStyle = '#f8f8f8';
          hCtx.beginPath();
          hCtx.arc(bx, by, 3.5, 0, Math.PI * 2);
          hCtx.fill();
        }
      }
    };

    // Helper: detailed rooftop ventilation louver grille (rejilla detallada)
    const drawRoofGrille = (gx: number, gy: number, gw: number, gh: number) => {
      aCtx.fillStyle = '#181e26';
      aCtx.fillRect(gx - 5, gy - 5, gw + 10, gh + 10);
      hCtx.fillStyle = '#c8c8c8';
      hCtx.fillRect(gx - 5, gy - 5, gw + 10, gh + 10);

      aCtx.fillStyle = '#0c1016';
      aCtx.fillRect(gx, gy, gw, gh);
      hCtx.fillStyle = '#1c1c1c';
      hCtx.fillRect(gx, gy, gw, gh);
      rCtx.fillStyle = '#b0b0b0';
      rCtx.fillRect(gx, gy, gw, gh);

      // Slatted metal ventilation louvers
      for (let ly = gy + 6; ly < gy + gh - 5; ly += 10) {
        aCtx.fillStyle = '#38414e';
        aCtx.fillRect(gx + 4, ly, gw - 8, 4);
        aCtx.fillStyle = '#070a0f';
        aCtx.fillRect(gx + 4, ly + 4, gw - 8, 4);

        hCtx.fillStyle = '#d4d4d4';
        hCtx.fillRect(gx + 4, ly, gw - 8, 4);
        hCtx.fillStyle = '#161616';
        hCtx.fillRect(gx + 4, ly + 4, gw - 8, 4);

        rCtx.fillStyle = '#5c5c5c';
        rCtx.fillRect(gx + 4, ly, gw - 8, 4);
      }

      // Cross structural ribs
      aCtx.fillStyle = '#272e38';
      aCtx.fillRect(gx + gw * 0.5 - 3, gy, 6, gh);
      hCtx.fillStyle = '#dadada';
      hCtx.fillRect(gx + gw * 0.5 - 3, gy, 6, gh);
    };

    // Place maintenance hatches & louver grilles along roof bays
    drawMaintenanceHatch(96, 62, 168, 128);
    drawMaintenanceHatch(760, 574, 168, 128);
    drawMaintenanceHatch(422, 308, 180, 122);
    drawMaintenanceHatch(422, 816, 180, 122);

    drawRoofGrille(760, 66, 164, 118);
    drawRoofGrille(98, 576, 164, 118);

    // Transverse riveted panel seams with soot/rain weathering
    for (let y = 0; y < size; y += 256) {
      aCtx.fillStyle = 'rgba(10, 13, 18, 0.78)';
      aCtx.fillRect(0, y, size, 6);
      aCtx.fillStyle = 'rgba(165, 178, 196, 0.18)';
      aCtx.fillRect(0, y + 6, size, 2);
      aCtx.fillStyle = 'rgba(18, 22, 28, 0.30)';
      aCtx.fillRect(0, y + 8, size, 16);
      hCtx.fillStyle = '#181818';
      hCtx.fillRect(0, y, size, 6);
      rCtx.fillStyle = '#c4c4c4';
      rCtx.fillRect(0, y, size, 16);

      // Transverse rivet row along each roof joint
      for (let rx = 18; rx < size; rx += 28) {
        aCtx.fillStyle = 'rgba(160, 174, 190, 0.45)';
        aCtx.fillRect(rx, y + 10, 3, 3);
        hCtx.fillStyle = '#e6e6e6';
        hCtx.fillRect(rx, y + 10, 3, 3);
      }
    }

    this.trainRoof = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 3),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.4,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        3
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        3
      )
    };
    return this.trainRoof;
  }

  /**
   * Dark rooftop HVAC housing PBR (512x512) with recessed ventilation louvers,
   * maintenance panel seams, and industrial fasteners.
   */
  public getHvacGrillePbr(): PbrTextureSet {
    if (this.hvacGrille) return this.hvacGrille;

    const size = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);

    // Dark gunmetal casing
    aCtx.fillStyle = '#2b313a';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#6e6e6e';
    rCtx.fillRect(0, 0, size, size);

    // Outer frame bevel
    aCtx.strokeStyle = '#3d4550';
    aCtx.lineWidth = 18;
    aCtx.strokeRect(10, 10, size - 20, size - 20);
    hCtx.strokeStyle = '#d8d8d8';
    hCtx.lineWidth = 18;
    hCtx.strokeRect(10, 10, size - 20, size - 20);

    // Twin recessed rectangular ventilation louver bays
    for (const bayY of [38, 272]) {
      const bayX = 44;
      const bayW = size - 88;
      const bayH = 200;

      aCtx.fillStyle = '#0c0f14';
      aCtx.fillRect(bayX, bayY, bayW, bayH);
      hCtx.fillStyle = '#161616';
      hCtx.fillRect(bayX, bayY, bayW, bayH);
      rCtx.fillStyle = '#b4b4b4';
      rCtx.fillRect(bayX, bayY, bayW, bayH);

      // Slatted metal louver blades
      for (let ly = bayY + 10; ly < bayY + bayH - 8; ly += 16) {
        aCtx.fillStyle = '#323944';
        aCtx.fillRect(bayX + 6, ly, bayW - 12, 7);
        aCtx.fillStyle = '#090c10';
        aCtx.fillRect(bayX + 6, ly + 7, bayW - 12, 6);

        hCtx.fillStyle = '#c8c8c8';
        hCtx.fillRect(bayX + 6, ly, bayW - 12, 7);
        hCtx.fillStyle = '#181818';
        hCtx.fillRect(bayX + 6, ly + 7, bayW - 12, 6);

        rCtx.fillStyle = '#5a5a5a';
        rCtx.fillRect(bayX + 6, ly, bayW - 12, 7);
      }

      // Vertical reinforcement ribs across louver bay
      for (const rx of [bayX + bayW * 0.33, bayX + bayW * 0.66]) {
        aCtx.fillStyle = '#252b34';
        aCtx.fillRect(rx - 5, bayY, 10, bayH);
        hCtx.fillStyle = '#dadada';
        hCtx.fillRect(rx - 5, bayY, 10, bayH);
      }
    }

    // Center access seam & bolts
    aCtx.fillStyle = '#12161c';
    aCtx.fillRect(24, 252, size - 48, 8);
    hCtx.fillStyle = '#202020';
    hCtx.fillRect(24, 252, size - 48, 8);

    this.hvacGrille = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.4,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    return this.hvacGrille;
  }

  /**
   * Shared street-level commercial storefront renderer (toldos/awnings, brushed
   * aluminum mullions, warm legible interior glow & interior display silhouettes).
   */
  private drawBuildingStorefrontBand(
    aCtx: CanvasRenderingContext2D,
    hCtx: CanvasRenderingContext2D,
    rCtx: CanvasRenderingContext2D,
    eCtx: CanvasRenderingContext2D,
    size: number,
    storefrontTop: number,
    awningColors: readonly [string, string],
    frameMetal: string
  ): void {
    // Dark granite / brushed aluminum ground-floor facade base
    aCtx.fillStyle = '#181c22';
    aCtx.fillRect(0, storefrontTop, size, size - storefrontTop);
    hCtx.fillStyle = '#b4b4b4';
    hCtx.fillRect(0, storefrontTop, size, size - storefrontTop);
    rCtx.fillStyle = '#707070';
    rCtx.fillRect(0, storefrontTop, size, size - storefrontTop);

    // Architectural fascia cornice beam separating upper stories from street retail
    aCtx.fillStyle = '#12161c';
    aCtx.fillRect(0, storefrontTop, size, 14);
    aCtx.fillStyle = '#6f7c8e';
    aCtx.fillRect(0, storefrontTop + 14, size, 3);
    hCtx.fillStyle = '#f2f2f2';
    hCtx.fillRect(0, storefrontTop, size, 16);

    const shopCols = 4;
    const shopW = size / shopCols;
    for (let s = 0; s < shopCols; s++) {
      const sx = s * shopW + 14;
      const sy = storefrontTop + 20;
      const sw = shopW - 28;
      const sh = size - sy - 10;
      const awningH = 24;

      // Brushed aluminum outer storefront frame
      aCtx.fillStyle = frameMetal;
      aCtx.fillRect(sx - 5, sy - 4, sw + 10, sh + 8);
      hCtx.fillStyle = '#dcdcdc';
      hCtx.fillRect(sx - 5, sy - 4, sw + 10, sh + 8);
      rCtx.fillStyle = '#525252';
      rCtx.fillRect(sx - 5, sy - 4, sw + 10, sh + 8);

      // Warm interior storefront illumination readable from the viaduct
      const warmTint = s % 3 === 1;
      const shopGrad = aCtx.createLinearGradient(sx, sy + awningH, sx, sy + sh);
      if (warmTint) {
        shopGrad.addColorStop(0.0, '#ffe4a8');
        shopGrad.addColorStop(0.45, '#e0a54e');
        shopGrad.addColorStop(0.85, '#8a5822');
        shopGrad.addColorStop(1.0, '#462b10');
      } else {
        shopGrad.addColorStop(0.0, '#ffd48a');
        shopGrad.addColorStop(0.48, '#d4903c');
        shopGrad.addColorStop(0.85, '#7c4b1a');
        shopGrad.addColorStop(1.0, '#3e230c');
      }
      aCtx.fillStyle = shopGrad;
      aCtx.fillRect(sx, sy + awningH, sw, sh - awningH);

      const emGrad = eCtx.createLinearGradient(sx, sy + awningH, sx, sy + sh);
      emGrad.addColorStop(0.0, warmTint ? '#ffdca0' : '#ffcf82');
      emGrad.addColorStop(0.55, '#c88636');
      emGrad.addColorStop(1.0, '#4a2c0e');
      eCtx.fillStyle = emGrad;
      eCtx.fillRect(sx, sy + awningH, sw, sh - awningH);

      // Hanging pendant lamps & warm spotlight cones inside vitrine
      for (const lx of [sx + sw * 0.28, sx + sw * 0.72]) {
        aCtx.fillStyle = '#1d222a';
        aCtx.fillRect(lx - 1, sy + awningH, 2, 14);
        aCtx.fillStyle = '#fff0c8';
        aCtx.beginPath();
        aCtx.arc(lx, sy + awningH + 17, 5, 0, Math.PI * 2);
        aCtx.fill();
        eCtx.fillStyle = '#ffe8b0';
        eCtx.beginPath();
        eCtx.arc(lx, sy + awningH + 17, 5, 0, Math.PI * 2);
        eCtx.fill();
      }

      // Subtle interior counter / display shelving silhouettes
      aCtx.fillStyle = 'rgba(22, 16, 12, 0.42)';
      aCtx.fillRect(sx + 10, sy + sh - 32, sw * 0.34, 24);
      aCtx.fillRect(sx + sw * 0.56, sy + sh - 26, sw * 0.32, 18);
      eCtx.fillStyle = 'rgba(18, 12, 8, 0.55)';
      eCtx.fillRect(sx + 10, sy + sh - 32, sw * 0.34, 24);
      eCtx.fillRect(sx + sw * 0.56, sy + sh - 26, sw * 0.32, 18);

      // Diagonal glass vitrine highlight reflection
      aCtx.fillStyle = 'rgba(255, 250, 235, 0.14)';
      aCtx.beginPath();
      aCtx.moveTo(sx, sy + awningH);
      aCtx.lineTo(sx + sw * 0.44, sy + awningH);
      aCtx.lineTo(sx + sw * 0.16, sy + sh);
      aCtx.lineTo(sx, sy + sh);
      aCtx.closePath();
      aCtx.fill();

      // Low glass roughness (~0.10 -> 25/255)
      hCtx.fillStyle = '#363636';
      hCtx.fillRect(sx, sy + awningH, sw, sh - awningH);
      rCtx.fillStyle = '#191919';
      rCtx.fillRect(sx, sy + awningH, sw, sh - awningH);

      // Brushed aluminum window mullions, transom bar & bottom kickplate
      aCtx.fillStyle = frameMetal;
      eCtx.fillStyle = '#000000';
      aCtx.fillRect(sx + sw * 0.36, sy + awningH, 5, sh - awningH);
      eCtx.fillRect(sx + sw * 0.36, sy + awningH, 5, sh - awningH);
      aCtx.fillRect(sx + sw * 0.72, sy + awningH, 5, sh - awningH);
      eCtx.fillRect(sx + sw * 0.72, sy + awningH, 5, sh - awningH);
      aCtx.fillRect(sx, sy + sh - 10, sw, 10);
      eCtx.fillRect(sx, sy + sh - 10, sw, 10);

      hCtx.fillStyle = '#d4d4d4';
      hCtx.fillRect(sx + sw * 0.36, sy + awningH, 5, sh - awningH);
      hCtx.fillRect(sx + sw * 0.72, sy + awningH, 5, sh - awningH);
      rCtx.fillStyle = '#5a5a5a';
      rCtx.fillRect(sx + sw * 0.36, sy + awningH, 5, sh - awningH);
      rCtx.fillRect(sx + sw * 0.72, sy + awningH, 5, sh - awningH);

      // Striped architectural fabric awning (toldo) + cast shadow over vitrine top
      const stripes = 8;
      const stripeW = (sw + 8) / stripes;
      for (let st = 0; st < stripes; st++) {
        aCtx.fillStyle = st % 2 === 0 ? awningColors[0] : awningColors[1];
        aCtx.fillRect(sx - 4 + st * stripeW, sy, stripeW + 0.5, awningH);
      }
      // Scalloped bottom valance shadow of awning
      aCtx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      aCtx.fillRect(sx - 4, sy + awningH - 4, sw + 8, 4);
      aCtx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      aCtx.fillRect(sx, sy + awningH, sw, 9);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(sx - 4, sy, sw + 8, awningH + 2);

      hCtx.fillStyle = '#f0f0f0';
      hCtx.fillRect(sx - 4, sy, sw + 8, awningH);
      rCtx.fillStyle = '#d8d8d8'; // matte canvas awning fabric
      rCtx.fillRect(sx - 4, sy, sw + 8, awningH);
    }
  }

  /**
   * c) HD curtain-wall glass skyscraper PBR (1024x1024): 4 distinct architectural tints
   *    (graphite, cool blue glass, dark bronze, slate steel) with per-window interior
   *    variation (warm/cool office lights, semi-lowered blinds, 0.10 roughness dark
   *    reflective glass catching HDRI clouds, dark metallic frames, inter-floor wear),
   *    and street-level illuminated commercial vitrines with awnings & aluminum frames.
   */
  public getGlassTowerPbr(variant: number): PbrTextureSet {
    const key = ((variant % 4) + 4) % 4;
    const cached = this.glassTowers.get(key);
    if (cached) return cached;

    const palettes = [
      {
        // 0: Dark architectural graphite curtain-wall
        glassTop: '#242e3b',
        glassMid: '#171f2a',
        glassBot: '#0f151d',
        mullion: '#1b2028',
        spandrel: '#1d232c',
        sheenTint: 'rgba(135, 175, 215, 0.16)',
        awning: ['#1e3a5f', '#d8dee8'] as const,
        frameMetal: '#8b96a6'
      },
      {
        // 1: Cool urban blue-glass skyscraper
        glassTop: '#233b56',
        glassMid: '#16283d',
        glassBot: '#0e1b2b',
        mullion: '#18212d',
        spandrel: '#1a2736',
        sheenTint: 'rgba(128, 190, 240, 0.20)',
        awning: ['#004d98', '#a50044'] as const,
        frameMetal: '#9aa8b8'
      },
      {
        // 2: Warm bronze-tinted corporate tower
        glassTop: '#352e29',
        glassMid: '#241f1b',
        glassBot: '#161310',
        mullion: '#2c2520',
        spandrel: '#26201c',
        sheenTint: 'rgba(204, 168, 126, 0.16)',
        awning: ['#7c261c', '#e6d7be'] as const,
        frameMetal: '#9c8f7e'
      },
      {
        // 3: Deep steel-teal modern tower
        glassTop: '#22363e',
        glassMid: '#16252c',
        glassBot: '#0d171c',
        mullion: '#1b2429',
        spandrel: '#1c272d',
        sheenTint: 'rgba(126, 186, 204, 0.17)',
        awning: ['#1f4b44', '#dce6e2'] as const,
        frameMetal: '#8c9aa2'
      }
    ] as const;

    const p = palettes[key];
    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(size, size);
    const rand = makeRng(7001 + key * 913);

    aCtx.fillStyle = p.spandrel;
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#909090';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#8c8c8c'; // ~0.55 dark metallic spandrel base
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    const storefrontTop = 876;
    const cols = 8;
    const rows = 15;
    const cellW = size / cols;
    const cellH = storefrontTop / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;
      // Architectural spandrel slab band + inter-floor weathering streak
      aCtx.fillStyle = p.spandrel;
      aCtx.fillRect(0, y0, size, 15);
      aCtx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      aCtx.fillRect(0, y0, size, 2);
      aCtx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      aCtx.fillRect(0, y0 + 13, size, 3);
      hCtx.fillStyle = '#c8c8c8';
      hCtx.fillRect(0, y0, size, 15);
      rCtx.fillStyle = '#929292'; // ~0.57 metallic spandrel
      rCtx.fillRect(0, y0, size, 15);

      // Subtle inter-floor rainwater grime streaks beneath spandrel seam
      for (let g = 0; g < 16; g++) {
        const gx = rand() * size;
        const gh = 6 + rand() * 14;
        aCtx.fillStyle = `rgba(8, 10, 14, ${0.10 + rand() * 0.14})`;
        aCtx.fillRect(gx, y0 + 14, 2 + rand() * 5, gh);
      }

      for (let c = 0; c < cols; c++) {
        const x0 = c * cellW;
        const px = x0 + 6;
        const py = y0 + 16;
        const pw = cellW - 12;
        const ph = cellH - 20;

        // Per-pane dark reflective architectural glass base
        const gGrad = aCtx.createLinearGradient(px, py, px + pw, py + ph);
        gGrad.addColorStop(0.0, p.glassTop);
        gGrad.addColorStop(0.55, p.glassMid);
        gGrad.addColorStop(1.0, p.glassBot);
        aCtx.fillStyle = gGrad;
        aCtx.fillRect(px, py, pw, ph);

        // Per-window realistic office interior state (warm lit, cool lit, dim, or dark reflective)
        const stateRoll = rand();
        const isWarmLit = stateRoll > 0.72 && stateRoll <= 0.88;
        const isCoolLit = stateRoll > 0.88;
        const isDimOccupied = stateRoll > 0.50 && stateRoll <= 0.72;

        if (isWarmLit || isCoolLit) {
          const intGrad = aCtx.createLinearGradient(px, py, px, py + ph);
          if (isWarmLit) {
            intGrad.addColorStop(0.0, 'rgba(255, 218, 152, 0.72)');
            intGrad.addColorStop(0.55, 'rgba(184, 132, 68, 0.44)');
            intGrad.addColorStop(1.0, 'rgba(58, 42, 24, 0.36)');
          } else {
            intGrad.addColorStop(0.0, 'rgba(176, 224, 255, 0.66)');
            intGrad.addColorStop(0.55, 'rgba(84, 138, 184, 0.38)');
            intGrad.addColorStop(1.0, 'rgba(26, 46, 68, 0.34)');
          }
          aCtx.fillStyle = intGrad;
          aCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

          // Interior office desk / partition silhouette at bottom of room
          aCtx.fillStyle = 'rgba(10, 14, 20, 0.56)';
          const deskW = pw * (0.35 + rand() * 0.45);
          aCtx.fillRect(px + 4, py + ph - 12, deskW, 10);

          // Calibrated emissive office illumination (warm or cool)
          const emGrad = eCtx.createLinearGradient(px, py, px, py + ph);
          if (isWarmLit) {
            emGrad.addColorStop(0.0, 'rgba(255, 208, 132, 0.82)');
            emGrad.addColorStop(0.65, 'rgba(176, 118, 52, 0.42)');
            emGrad.addColorStop(1.0, 'rgba(48, 30, 14, 0.16)');
          } else {
            emGrad.addColorStop(0.0, 'rgba(154, 212, 255, 0.74)');
            emGrad.addColorStop(0.65, 'rgba(66, 118, 168, 0.36)');
            emGrad.addColorStop(1.0, 'rgba(18, 34, 54, 0.14)');
          }
          eCtx.fillStyle = emGrad;
          eCtx.fillRect(px + 3, py + 3, pw - 6, ph - 6);
          eCtx.fillStyle = '#000000';
          eCtx.fillRect(px + 4, py + ph - 12, deskW, 10);
        } else if (isDimOccupied) {
          // Faint recessed ceiling fixture behind dark tinted glass
          aCtx.fillStyle = 'rgba(145, 170, 196, 0.14)';
          aCtx.fillRect(px + 10, py + 4, pw - 20, 4);
        }

        // Semi-lowered Venetian blinds / roller shades on ~48% of windows
        if (rand() > 0.52) {
          const blindH = ph * (0.20 + rand() * 0.46);
          aCtx.fillStyle = isWarmLit ? 'rgba(68, 56, 42, 0.68)' : 'rgba(18, 24, 32, 0.62)';
          aCtx.fillRect(px, py, pw, blindH);
          // Fine horizontal Venetian blind slats
          aCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          for (let by = py + 3; by < py + blindH; by += 4) {
            aCtx.fillRect(px + 1, by, pw - 2, 1);
          }
          // Blinds partially block emissive office light
          eCtx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          eCtx.fillRect(px, py, pw, blindH);
        }

        // Crisp diagonal sky reflection sheen across dark glass panes
        if (rand() > 0.34) {
          aCtx.fillStyle = p.sheenTint;
          aCtx.beginPath();
          aCtx.moveTo(px, py);
          aCtx.lineTo(px + pw * 0.78, py);
          aCtx.lineTo(px + pw * 0.22, py + ph);
          aCtx.lineTo(px, py + ph);
          aCtx.closePath();
          aCtx.fill();
        }

        // Recessed glass height + exact low roughness (~0.10 -> 25/255) for HDRI cloud reflections
        hCtx.fillStyle = '#3c3c3c';
        hCtx.fillRect(px, py, pw, ph);

        const paneRough = 22 + ((rand() * 8) | 0); // ~0.09–0.12 roughness
        rCtx.fillStyle = `rgb(${paneRough},${paneRough},${paneRough})`;
        rCtx.fillRect(px, py, pw, ph);
      }
    }

    // Proud dark anodized metallic vertical mullions
    for (let c = 0; c <= cols; c++) {
      const mx = Math.max(0, Math.min(size - 9, c * cellW - 4));
      aCtx.fillStyle = p.mullion;
      aCtx.fillRect(mx, 0, 9, storefrontTop);
      aCtx.fillStyle = 'rgba(180, 198, 218, 0.12)';
      aCtx.fillRect(mx + 1, 0, 2, storefrontTop);
      hCtx.fillStyle = '#e8e8e8';
      hCtx.fillRect(mx, 0, 9, storefrontTop);
      rCtx.fillStyle = '#888888'; // ~0.53 satin anodized frame
      rCtx.fillRect(mx, 0, 9, storefrontTop);
    }

    // Enhanced street-level commercial vitrines with awnings & aluminum frames
    this.drawBuildingStorefrontBand(
      aCtx,
      hCtx,
      rCtx,
      eCtx,
      size,
      storefrontTop,
      p.awning,
      p.frameMetal
    );

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 1, 1),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.2,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping,
        1,
        1
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping,
        1,
        1
      ),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping,
        1,
        1
      )
    };
    this.glassTowers.set(key, set);
    return set;
  }

  /**
   * d) HD urban brick & architectural concrete facades (1024x1024): 3 variants
   *    (0: warm weathered urban brick, 1: dark board-formed concrete, 2: charcoal masonry),
   *    per-window variation (warm/cool lights, semi-lowered blinds, 0.10 roughness dark
   *    reflective glass), dark metallic frames, inter-floor wear, and street-level
   *    commercial vitrines with awnings & brushed aluminum framing.
   */
  public getClassicBuildingPbr(variant: number): PbrTextureSet {
    const key = ((variant % 3) + 3) % 3;
    const cached = this.classicBuildings.get(key);
    if (cached) return cached;

    const isBrick = key === 0;
    const isDarkConcrete = key === 1;
    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(size, size);
    const rand = makeRng(3319 + key * 491);

    // Base masonry / concrete tone
    aCtx.fillStyle = isBrick ? '#5c372b' : isDarkConcrete ? '#3d434c' : '#4a433d';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#9e9e9e';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = isBrick ? '#dcdcdc' : '#d0d0d0'; // ~0.82–0.86 matte wall
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    const storefrontTop = 876;

    if (isBrick) {
      // Warm weathered urban brick courses with tonal variation & recessed mortar
      const brickH = 14;
      const brickW = 44;
      for (let y = 0; y < storefrontTop; y += brickH) {
        const offset = ((y / brickH) % 2) * (brickW / 2);
        for (let x = -brickW; x < size + brickW; x += brickW) {
          const v = (rand() - 0.5) * 28;
          const r = Math.min(255, Math.max(0, 102 + v));
          const g = Math.min(255, Math.max(0, 58 + v * 0.62));
          const b = Math.min(255, Math.max(0, 44 + v * 0.48));
          aCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          aCtx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);

          const hv = 148 + ((rand() * 38) | 0);
          hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
          hCtx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);
        }
        // Recessed weathered mortar joint
        aCtx.fillStyle = 'rgba(28, 22, 20, 0.62)';
        aCtx.fillRect(0, y, size, 2);
        hCtx.fillStyle = '#4a4a4a';
        hCtx.fillRect(0, y, size, 2);
      }
    } else {
      // Dark architectural concrete panels with subtle aggregate, formwork seams & tie holes
      for (let i = 0; i < 11000; i++) {
        const x = (rand() * size) | 0;
        const y = (rand() * storefrontTop) | 0;
        const tint = isDarkConcrete
          ? rand() > 0.5
            ? 'rgba(110,120,134,0.14)'
            : 'rgba(14,18,24,0.22)'
          : rand() > 0.5
            ? 'rgba(116,104,92,0.14)'
            : 'rgba(18,16,14,0.22)';
        aCtx.fillStyle = tint;
        aCtx.fillRect(x, y, 3, 3);
      }
      for (let y = 0; y < storefrontTop; y += 56) {
        aCtx.fillStyle = 'rgba(14, 16, 20, 0.58)';
        aCtx.fillRect(0, y, size, 3);
        aCtx.fillStyle = 'rgba(160, 170, 182, 0.12)';
        aCtx.fillRect(0, y + 3, size, 1);
        hCtx.fillStyle = '#484848';
        hCtx.fillRect(0, y, size, 3);
      }
      for (let x = 0; x < size; x += 128) {
        aCtx.fillStyle = 'rgba(14, 16, 20, 0.45)';
        aCtx.fillRect(x, 0, 3, storefrontTop);
        hCtx.fillStyle = '#525252';
        hCtx.fillRect(x, 0, 3, storefrontTop);
      }
      // Concrete formwork tie-rod dimples
      for (let y = 28; y < storefrontTop; y += 56) {
        for (let x = 32; x < size; x += 64) {
          aCtx.fillStyle = 'rgba(12, 14, 18, 0.55)';
          aCtx.beginPath();
          aCtx.arc(x, y, 2.5, 0, Math.PI * 2);
          aCtx.fill();
          hCtx.fillStyle = '#383838';
          hCtx.beginPath();
          hCtx.arc(x, y, 3, 0, Math.PI * 2);
          hCtx.fill();
        }
      }
    }

    // Subtle vertical urban soot & rainwater weathering between floors
    for (let s = 0; s < 140; s++) {
      const sx = rand() * size;
      const sy = rand() * storefrontTop;
      const sh = 24 + rand() * 88;
      aCtx.fillStyle = `rgba(12, 14, 18, ${0.08 + rand() * 0.14})`;
      aCtx.fillRect(sx, sy, 2 + rand() * 6, sh);
    }

    // Recessed windows with varied warm/cool interiors, blinds & 0.10 roughness glass
    const cols = 6;
    const rows = 11;
    const cellW = size / cols;
    const cellH = storefrontTop / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;

      // Architectural cornice belt course every 2 floors + drip stain beneath
      if (r % 2 === 0) {
        aCtx.fillStyle = isBrick ? '#3c332d' : isDarkConcrete ? '#2c323b' : '#322e2b';
        aCtx.fillRect(0, y0, size, 11);
        aCtx.fillStyle = 'rgba(8, 10, 14, 0.52)';
        aCtx.fillRect(0, y0 + 11, size, 7);

        hCtx.fillStyle = '#ececec';
        hCtx.fillRect(0, y0, size, 11);
        hCtx.fillStyle = '#363636';
        hCtx.fillRect(0, y0 + 11, size, 6);
      }

      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 24;
        const wy = y0 + 17;
        const ww = cellW - 48;
        const wh = cellH - 29;

        // Deep dark metallic window reveal & frame
        aCtx.fillStyle = isBrick ? '#211c1a' : '#181d24';
        aCtx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
        hCtx.fillStyle = '#181818';
        hCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        rCtx.fillStyle = '#7c7c7c';
        rCtx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);

        // Dark reflective window glass base
        const winGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        winGrad.addColorStop(0.0, '#1f2e40');
        winGrad.addColorStop(0.45, '#111924');
        winGrad.addColorStop(1.0, '#090d13');
        aCtx.fillStyle = winGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Per-window interior lighting (warm apartment lamp, cool office glow, or dark)
        const lightRoll = rand();
        const isWarm = lightRoll > 0.68 && lightRoll <= 0.89;
        const isCool = lightRoll > 0.89;
        if (isWarm || isCool) {
          const roomGrad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
          if (isWarm) {
            roomGrad.addColorStop(0.0, 'rgba(255, 214, 144, 0.72)');
            roomGrad.addColorStop(0.55, 'rgba(182, 126, 58, 0.45)');
            roomGrad.addColorStop(1.0, 'rgba(54, 34, 16, 0.35)');
          } else {
            roomGrad.addColorStop(0.0, 'rgba(170, 218, 252, 0.64)');
            roomGrad.addColorStop(0.55, 'rgba(78, 126, 172, 0.38)');
            roomGrad.addColorStop(1.0, 'rgba(22, 38, 56, 0.30)');
          }
          aCtx.fillStyle = roomGrad;
          aCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

          const emGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          if (isWarm) {
            emGrad.addColorStop(0.0, 'rgba(255, 206, 126, 0.80)');
            emGrad.addColorStop(0.65, 'rgba(170, 112, 46, 0.40)');
            emGrad.addColorStop(1.0, 'rgba(42, 24, 10, 0.14)');
          } else {
            emGrad.addColorStop(0.0, 'rgba(150, 208, 250, 0.70)');
            emGrad.addColorStop(0.65, 'rgba(62, 112, 158, 0.34)');
            emGrad.addColorStop(1.0, 'rgba(16, 30, 48, 0.12)');
          }
          eCtx.fillStyle = emGrad;
          eCtx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
        }

        // Semi-lowered blinds / shades on varied windows
        if (rand() > 0.48) {
          const blindH = wh * (0.24 + rand() * 0.42);
          aCtx.fillStyle = isWarm ? 'rgba(72, 58, 44, 0.68)' : 'rgba(20, 24, 30, 0.66)';
          aCtx.fillRect(wx, wy, ww, blindH);
          aCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          for (let by = wy + 3; by < wy + blindH; by += 4) {
            aCtx.fillRect(wx + 1, by, ww - 2, 1);
          }
          eCtx.fillStyle = 'rgba(0, 0, 0, 0.74)';
          eCtx.fillRect(wx, wy, ww, blindH);
        }

        // Diagonal HDRI reflection cue on dark glass
        if (rand() > 0.38) {
          aCtx.fillStyle = 'rgba(168, 204, 236, 0.14)';
          aCtx.beginPath();
          aCtx.moveTo(wx, wy);
          aCtx.lineTo(wx + ww * 0.72, wy);
          aCtx.lineTo(wx + ww * 0.18, wy + wh);
          aCtx.lineTo(wx, wy + wh);
          aCtx.closePath();
          aCtx.fill();
        }

        // Dark metal sash mullion cross
        aCtx.fillStyle = '#1f242c';
        eCtx.fillStyle = '#000000';
        aCtx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
        aCtx.fillRect(wx, wy + wh * 0.48, ww, 4);
        eCtx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
        eCtx.fillRect(wx, wy + wh * 0.48, ww, 4);

        // Low reflective glass roughness (~0.10 -> 25/255)
        rCtx.fillStyle = '#191919';
        rCtx.fillRect(wx, wy, ww, wh);
        hCtx.fillStyle = '#383838';
        hCtx.fillRect(wx, wy, ww, wh);

        // Weathered architectural stone/concrete sill + slight under-sill stain
        aCtx.fillStyle = isBrick ? '#463d37' : '#353a42';
        aCtx.fillRect(wx - 10, wy + wh + 2, ww + 20, 8);
        aCtx.fillStyle = 'rgba(10, 12, 16, 0.34)';
        aCtx.fillRect(wx - 6, wy + wh + 10, ww + 12, 5);
        hCtx.fillStyle = '#ececec';
        hCtx.fillRect(wx - 10, wy + wh + 2, ww + 20, 8);
      }
    }

    // Street-level commercial vitrines with awnings & brushed aluminum framing
    const awningPalette = isBrick
      ? (['#8a2028', '#e6d6bc'] as const)
      : isDarkConcrete
        ? (['#183a5e', '#d6e0ea'] as const)
        : (['#254832', '#e4dcc8'] as const);
    this.drawBuildingStorefrontBand(
      aCtx,
      hCtx,
      rCtx,
      eCtx,
      size,
      storefrontTop,
      awningPalette,
      isBrick ? '#8a8278' : '#96a2b0'
    );

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, 1, 1),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.4,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping,
        1,
        1
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping,
        1,
        1
      ),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping,
        1,
        1
      )
    };
    this.classicBuildings.set(key, set);
    return set;
  }

  /**
   * HD street-level illuminated commercial shopfront vitrine PBR (512x256):
   * detailed striped awnings (toldos), brushed aluminum mullions, warm interior
   * lighting, pendant fixtures & display silhouettes legible from the viaduct.
   */
  public getShopfrontPbr(variant: number): PbrTextureSet {
    const key = ((variant % 3) + 3) % 3;
    const cached = this.shopfronts.get(key);
    if (cached) return cached;

    const w = 512;
    const h = 256;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: heightC, ctx: hCtx } = createCanvas(w, h);
    const { canvas: roughC, ctx: rCtx } = createCanvas(w, h);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(w, h);

    const themes = [
      {
        awningA: '#8e1b2c',
        awningB: '#ecdcc2',
        glowTop: '#ffe0a0',
        glowMid: '#d9933c',
        glowBot: '#5c3310',
        signText: 'CAFÉ · BISTRO',
        signBg: '#1d1210'
      },
      {
        awningA: '#004d98',
        awningB: '#a50044',
        glowTop: '#ffd994',
        glowMid: '#cc8836',
        glowBot: '#4a2a10',
        signText: 'BARÇA · SPORT',
        signBg: '#0c1628'
      },
      {
        awningA: '#1d4c3e',
        awningB: '#e6dec8',
        glowTop: '#ffe8b4',
        glowMid: '#d69c48',
        glowBot: '#543514',
        signText: 'PIZZA · BURGER',
        signBg: '#161b18'
      }
    ] as const;

    const t = themes[key];

    // Brushed aluminum perimeter frame
    aCtx.fillStyle = '#8b96a6';
    aCtx.fillRect(0, 0, w, h);
    hCtx.fillStyle = '#dcdcdc';
    hCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#565656';
    rCtx.fillRect(0, 0, w, h);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, w, h);

    // Top fascia signboard strip above awning
    aCtx.fillStyle = t.signBg;
    aCtx.fillRect(8, 6, w - 16, 28);
    aCtx.fillStyle = '#f2cf78';
    aCtx.font = '800 18px sans-serif';
    aCtx.textAlign = 'center';
    aCtx.textBaseline = 'middle';
    aCtx.fillText(t.signText, w / 2, 20);
    eCtx.fillStyle = '#d9a94e';
    eCtx.font = '800 18px sans-serif';
    eCtx.textAlign = 'center';
    eCtx.textBaseline = 'middle';
    eCtx.fillText(t.signText, w / 2, 20);

    // Interior illuminated vitrine window
    const vx = 14;
    const vy = 66;
    const vw = w - 28;
    const vh = h - 84;

    const vGrad = aCtx.createLinearGradient(vx, vy, vx, vy + vh);
    vGrad.addColorStop(0.0, t.glowTop);
    vGrad.addColorStop(0.55, t.glowMid);
    vGrad.addColorStop(1.0, t.glowBot);
    aCtx.fillStyle = vGrad;
    aCtx.fillRect(vx, vy, vw, vh);

    const eGrad = eCtx.createLinearGradient(vx, vy, vx, vy + vh);
    eGrad.addColorStop(0.0, t.glowTop);
    eGrad.addColorStop(0.6, '#c48030');
    eGrad.addColorStop(1.0, '#3e2208');
    eCtx.fillStyle = eGrad;
    eCtx.fillRect(vx, vy, vw, vh);

    // Warm interior ceiling lamps & shop shelves/display silhouettes
    for (const lx of [104, 256, 408]) {
      aCtx.fillStyle = '#202630';
      aCtx.fillRect(lx - 2, vy, 4, 22);
      aCtx.fillStyle = '#fff3d4';
      aCtx.beginPath();
      aCtx.arc(lx, vy + 26, 9, 0, Math.PI * 2);
      aCtx.fill();
      eCtx.fillStyle = '#ffe9b8';
      eCtx.beginPath();
      eCtx.arc(lx, vy + 26, 9, 0, Math.PI * 2);
      eCtx.fill();
    }

    aCtx.fillStyle = 'rgba(24, 16, 10, 0.44)';
    aCtx.fillRect(vx + 22, vy + vh - 54, 118, 54);
    aCtx.fillRect(vx + 206, vy + vh - 42, 102, 42);
    aCtx.fillRect(vx + 356, vy + vh - 60, 100, 60);
    eCtx.fillStyle = 'rgba(18, 10, 6, 0.62)';
    eCtx.fillRect(vx + 22, vy + vh - 54, 118, 54);
    eCtx.fillRect(vx + 206, vy + vh - 42, 102, 42);
    eCtx.fillRect(vx + 356, vy + vh - 60, 100, 60);

    // Diagonal glass reflection highlight
    aCtx.fillStyle = 'rgba(255, 252, 240, 0.16)';
    aCtx.beginPath();
    aCtx.moveTo(vx, vy);
    aCtx.lineTo(vx + 185, vy);
    aCtx.lineTo(vx + 72, vy + vh);
    aCtx.lineTo(vx, vy + vh);
    aCtx.closePath();
    aCtx.fill();

    // Recessed glass low roughness (~0.10)
    hCtx.fillStyle = '#363636';
    hCtx.fillRect(vx, vy, vw, vh);
    rCtx.fillStyle = '#191919';
    rCtx.fillRect(vx, vy, vw, vh);

    // Brushed aluminum vertical mullions + entrance door frame
    for (const mx of [174, 338]) {
      aCtx.fillStyle = '#8b96a6';
      aCtx.fillRect(mx, vy, 9, vh);
      aCtx.fillStyle = '#242a32';
      aCtx.fillRect(mx + 9, vy, 2, vh);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(mx, vy, 11, vh);
      hCtx.fillStyle = '#dcdcdc';
      hCtx.fillRect(mx, vy, 9, vh);
      rCtx.fillStyle = '#565656';
      rCtx.fillRect(mx, vy, 9, vh);
    }

    // Striped fabric awning (toldo) projecting over the vitrine
    const awningY = 34;
    const awningH = 34;
    const stripeCount = 14;
    const sw = (w - 12) / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      aCtx.fillStyle = i % 2 === 0 ? t.awningA : t.awningB;
      aCtx.fillRect(6 + i * sw, awningY, sw + 0.5, awningH);
    }
    aCtx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    aCtx.fillRect(6, awningY + awningH - 5, w - 12, 5);
    aCtx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    aCtx.fillRect(vx, vy, vw, 11);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(6, awningY, w - 12, awningH + 2);
    hCtx.fillStyle = '#f2f2f2';
    hCtx.fillRect(6, awningY, w - 12, awningH);
    rCtx.fillStyle = '#dcdcdc';
    rCtx.fillRect(6, awningY, w - 12, awningH);

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.8,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    this.shopfronts.set(key, set);
    return set;
  }

  /**
   * Real Poly Haven asphalt_04 photographic PBR composited with weathered yellow/white
   * road lane markings, crisp slightly-worn pedestrian crosswalk bars (when enabled),
   * and subtle semi-wet tire-track / puddle sheen variation in roughnessMap.
   * Aligns pixel-for-pixel with CityScenery's 27.6u x 32u lower avenue (y = -7.2).
   */
  public getAvenueAsphaltCompositePbr(withCrosswalk = false): PbrTextureSet {
    const cached = this.avenueAsphaltComposite.get(withCrosswalk);
    if (cached) return cached;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);

    const paintAlbedoOverlays = (photoImg?: HTMLImageElement) => {
      const rand = makeRng(withCrosswalk ? 90421 : 88421);

      if (photoImg) {
        // Tile real Poly Haven asphalt_04 diff.jpg (3x4) across the avenue segment
        const tileW = size / 3;
        const tileH = size / 4;
        for (let ty = 0; ty < 4; ty++) {
          for (let tx = 0; tx < 3; tx++) {
            aCtx.drawImage(photoImg, tx * tileW, ty * tileH, tileW, tileH);
          }
        }
        // Slightly deepen photographic asphalt so lane markings & wet sheen read richly
        aCtx.fillStyle = 'rgba(12, 16, 22, 0.34)';
        aCtx.fillRect(0, 0, size, size);
      } else {
        // Immediate synchronous dark asphalt fallback while JPG decodes
        aCtx.fillStyle = '#20252d';
        aCtx.fillRect(0, 0, size, size);
        for (let i = 0; i < 12000; i++) {
          const x = (rand() * size) | 0;
          const y = (rand() * size) | 0;
          aCtx.fillStyle = rand() > 0.5 ? 'rgba(92,98,108,0.12)' : 'rgba(8,10,14,0.22)';
          aCtx.fillRect(x, y, 2, 2);
        }
      }

      // Subtle damp asphalt darkening patches & wheel-track darkening along the 6 traffic lanes
      // Traffic lanes x = [-11.6, -8.6, -5.7, 5.7, 8.6, 11.6] -> u = (x + 13.8) / 27.6
      const laneUs = [0.08, 0.188, 0.293, 0.707, 0.812, 0.92];
      for (const lu of laneUs) {
        const lx = lu * size;
        const trackGrad = aCtx.createLinearGradient(lx - 26, 0, lx + 26, 0);
        trackGrad.addColorStop(0.0, 'rgba(8, 10, 14, 0)');
        trackGrad.addColorStop(0.5, 'rgba(8, 10, 14, 0.24)');
        trackGrad.addColorStop(1.0, 'rgba(8, 10, 14, 0)');
        aCtx.fillStyle = trackGrad;
        aCtx.fillRect(lx - 26, 0, 52, size);
      }

      for (let i = 0; i < 64; i++) {
        const px = rand() * size;
        const py = rand() * size;
        const rx = 24 + rand() * 72;
        const ry = 36 + rand() * 110;
        aCtx.fillStyle = 'rgba(8, 11, 16, 0.14)';
        aCtx.beginPath();
        aCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        aCtx.fill();
      }

      // Helper to stamp worn road paint with realistic micro-chipping & asphalt bleed-through
      const drawWornLine = (
        x: number,
        y: number,
        w: number,
        h: number,
        color: string,
        wearDensity: number
      ) => {
        aCtx.save();
        aCtx.fillStyle = color;
        aCtx.fillRect(x, y, w, h);
        // Asphalt micro-wear chipping across paint edges & tire paths
        const chips = Math.floor((w * h * wearDensity) / 24);
        aCtx.fillStyle = 'rgba(24, 28, 34, 0.52)';
        for (let k = 0; k < chips; k++) {
          const cx = x + rand() * w;
          const cy = y + rand() * h;
          const cw = 1 + rand() * 3.5;
          const ch = 1 + rand() * 5.0;
          aCtx.fillRect(cx, cy, cw, ch);
        }
        aCtx.restore();
      };

      // Subtle worn white road curb edge lines (x = ±13.15 -> u = 0.023, 0.977)
      drawWornLine(20, 0, 7, size, 'rgba(202, 210, 220, 0.72)', 0.18);
      drawWornLine(size - 27, 0, 7, size, 'rgba(202, 210, 220, 0.72)', 0.18);

      // Worn double yellow center divider (x = ±0.22 -> px = 500, 517)
      drawWornLine(500, 0, 7, size, 'rgba(222, 164, 30, 0.84)', 0.22);
      drawWornLine(517, 0, 7, size, 'rgba(222, 164, 30, 0.84)', 0.22);

      // Worn dashed white traffic lane dividers (x = -10.1, -7.15, +7.15, +10.1)
      const dashXs = [134, 244, 774, 884];
      for (const dx of dashXs) {
        for (let dy = 24; dy < size - 40; dy += 204) {
          if (withCrosswalk && dy < 200) continue;
          drawWornLine(dx, dy, 7, 94, 'rgba(210, 218, 228, 0.80)', 0.24);
        }
      }

      // Crisp slightly-worn white pedestrian zebra crosswalk bars on outer avenue flanks
      if (withCrosswalk) {
        const cwY = 58;
        const cwH = 104;
        // Stop lines flanking the crosswalk
        drawWornLine(34, cwY - 22, 308, 9, 'rgba(218, 224, 232, 0.78)', 0.16);
        drawWornLine(size - 342, cwY + cwH + 14, 308, 9, 'rgba(218, 224, 232, 0.78)', 0.16);

        // Zebra bars outside viaduct pier zone (x = ±4.2..±13.0)
        for (let cx = 42; cx < 330; cx += 52) {
          drawWornLine(cx, cwY, 30, cwH, 'rgba(228, 234, 242, 0.88)', 0.14);
        }
        for (let cx = 694; cx < size - 56; cx += 52) {
          drawWornLine(cx, cwY, 30, cwH, 'rgba(228, 234, 242, 0.88)', 0.14);
        }
      }
    };

    const paintRoughnessOverlays = (roughImg?: HTMLImageElement) => {
      const rand = makeRng(withCrosswalk ? 77421 : 75421);

      if (roughImg) {
        const tileW = size / 3;
        const tileH = size / 4;
        for (let ty = 0; ty < 4; ty++) {
          for (let tx = 0; tx < 3; tx++) {
            rCtx.drawImage(roughImg, tx * tileW, ty * tileH, tileW, tileH);
          }
        }
      } else {
        rCtx.fillStyle = '#c4c4c4';
        rCtx.fillRect(0, 0, size, size);
      }

      // Subtle semi-wet reflective patches (roughness ~0.28–0.44) blending smoothly over asphalt_04
      for (let i = 0; i < 95; i++) {
        const px = rand() * size;
        const py = rand() * size;
        const rx = 28 + rand() * 88;
        const ry = 42 + rand() * 128;
        const rv = 72 + ((rand() * 44) | 0); // ~0.28–0.45 semi-wet sheen
        const g = rCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
        g.addColorStop(0.0, `rgba(${rv},${rv},${rv},0.55)`);
        g.addColorStop(1.0, `rgba(${rv},${rv},${rv},0.0)`);
        rCtx.fillStyle = g;
        rCtx.beginPath();
        rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        rCtx.fill();
      }

      // Polished semi-wet tire sheen along the 6 traffic lanes (~0.32 roughness)
      const laneUs = [0.08, 0.188, 0.293, 0.707, 0.812, 0.92];
      for (const lu of laneUs) {
        const lx = lu * size;
        rCtx.fillStyle = 'rgba(82, 82, 82, 0.42)';
        rCtx.fillRect(lx - 20, 0, 14, size);
        rCtx.fillRect(lx + 6, 0, 14, size);
      }

      // Painted road markings carry slightly crisper satin roughness (~0.56)
      if (withCrosswalk) {
        rCtx.fillStyle = 'rgba(142, 142, 142, 0.55)';
        for (let cx = 42; cx < 330; cx += 52) {
          rCtx.fillRect(cx, 58, 30, 104);
        }
        for (let cx = 694; cx < size - 56; cx += 52) {
          rCtx.fillRect(cx, 58, 30, 104);
        }
      }
    };

    // Draw immediate fallback synchronously, then composite real Poly Haven asphalt_04 JPGs on load
    paintAlbedoOverlays();
    paintRoughnessOverlays();

    const mapTex = this.registerTexture(
      albedoC,
      true,
      THREE.ClampToEdgeWrapping,
      THREE.RepeatWrapping,
      1,
      1
    );
    const roughTex = this.registerTexture(
      roughC,
      false,
      THREE.ClampToEdgeWrapping,
      THREE.RepeatWrapping,
      1,
      1
    );
    const normalTex = this.loadPhotoTexture('./assets/textures/asphalt/nor.jpg', false, 3, 4);

    const diffImg = new Image();
    diffImg.decoding = 'async';
    diffImg.onload = () => {
      paintAlbedoOverlays(diffImg);
      mapTex.needsUpdate = true;
    };
    diffImg.src = './assets/textures/asphalt/diff.jpg';

    const roughImg = new Image();
    roughImg.decoding = 'async';
    roughImg.onload = () => {
      paintRoughnessOverlays(roughImg);
      roughTex.needsUpdate = true;
    };
    roughImg.src = './assets/textures/asphalt/rough.jpg';

    const set: PbrTextureSet = {
      map: mapTex,
      normalMap: normalTex,
      roughnessMap: roughTex
    };
    this.avenueAsphaltComposite.set(withCrosswalk, set);
    return set;
  }

  /**
   * Wet black avenue asphalt PBR (1024x1024): #151920 base with crisp white
   * crosswalk bars, yellow road dividers, and semi-wet reflective roughnessMap (0.22-0.55).
   */
  public getAvenueAsphaltPbr(): PbrTextureSet {
    if (this.avenueAsphalt) return this.avenueAsphalt;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(88421);

    // Wet dark black asphalt base (#151920)
    aCtx.fillStyle = '#151920';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#888888'; // ~0.53 damp asphalt base roughness
    rCtx.fillRect(0, 0, size, size);

    // Semi-wet reflective puddle & damp patches (roughness 0.22 [56] to 0.55 [140])
    for (let i = 0; i < 180; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rx = 26 + rand() * 88;
      const ry = 36 + rand() * 130;
      const isWetPuddle = rand() > 0.42;
      const rv = isWetPuddle ? 58 + ((rand() * 32) | 0) : 112 + ((rand() * 28) | 0);
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.48)`;
      rCtx.beginPath();
      rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      rCtx.fill();

      if (isWetPuddle) {
        aCtx.fillStyle = 'rgba(8, 10, 14, 0.22)';
        aCtx.beginPath();
        aCtx.ellipse(px, py, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
        aCtx.fill();
      }
    }

    // Fine dark asphalt aggregate grain
    for (let i = 0; i < 16000; i++) {
      const x = (rand() * size) | 0;
      const y = (rand() * size) | 0;
      const bright = rand() > 0.52;
      aCtx.fillStyle = bright ? 'rgba(90,98,112,0.12)' : 'rgba(6,8,12,0.22)';
      aCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = bright ? 'rgba(176,176,176,0.26)' : 'rgba(72,72,72,0.26)';
      hCtx.fillRect(x, y, 2, 2);
    }

    // Semi-wet glossy tire tracks along the 4 traffic lanes (~0.24 roughness)
    for (const lx of [145, 365, 659, 879]) {
      rCtx.fillStyle = 'rgba(62, 62, 62, 0.65)';
      rCtx.fillRect(lx - 38, 0, 28, size);
      rCtx.fillRect(lx + 10, 0, 28, size);
    }

    // Crisp outer edge white lines
    aCtx.fillStyle = '#cfd7e2';
    aCtx.fillRect(28, 0, 14, size);
    aCtx.fillRect(size - 42, 0, 14, size);

    // Vivid yellow double center divider
    aCtx.fillStyle = '#e8ab1c';
    aCtx.fillRect(492, 0, 14, size);
    aCtx.fillRect(518, 0, 14, size);

    // Crisp dashed lane markings
    aCtx.fillStyle = '#d4dce6';
    for (let y = 135; y < size - 70; y += 156) {
      aCtx.fillRect(256, y, 12, 82);
      aCtx.fillRect(756, y, 12, 82);
    }

    // Sharp pedestrian zebra crosswalk bars near top of tile
    aCtx.fillStyle = '#dfe5ee';
    rCtx.fillStyle = '#686868';
    for (let x = 72; x < size - 72; x += 66) {
      aCtx.fillRect(x, 22, 40, 92);
      rCtx.fillRect(x, 22, 40, 92);
      hCtx.fillStyle = '#9c9c9c';
      hCtx.fillRect(x, 22, 40, 92);
    }

    this.avenueAsphalt = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, 1, 1),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.2,
        THREE.ClampToEdgeWrapping,
        THREE.RepeatWrapping,
        1,
        1
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.ClampToEdgeWrapping,
        THREE.RepeatWrapping,
        1,
        1
      )
    };
    return this.avenueAsphalt;
  }

  /**
   * f) High-definition hazard barrier PBR (1024x512) with worn diagonal stripes,
   *    metallic rim scuffs & corner bolts.
   */
  public getHazardBarrierPbr(style: 'yellow' | 'red'): PbrTextureSet {
    const cached = this.hazardBarriers.get(style);
    if (cached) return cached;

    const w = 1024;
    const h = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: heightC, ctx: hCtx } = createCanvas(w, h);
    const { canvas: roughC, ctx: rCtx } = createCanvas(w, h);
    const rand = makeRng(style === 'yellow' ? 51123 : 91127);

    const colorA = style === 'yellow' ? '#d9a514' : '#c42424';
    const colorB = style === 'yellow' ? '#14171d' : '#bfc6d0';

    aCtx.fillStyle = colorB;
    aCtx.fillRect(0, 0, w, h);
    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#727272';
    rCtx.fillRect(0, 0, w, h);

    // Crisp diagonal stripes
    aCtx.fillStyle = colorA;
    for (let x = -h; x < w + h; x += 160) {
      aCtx.beginPath();
      aCtx.moveTo(x, h);
      aCtx.lineTo(x + 82, h);
      aCtx.lineTo(x + 82 + h * 0.65, 0);
      aCtx.lineTo(x + h * 0.65, 0);
      aCtx.closePath();
      aCtx.fill();
    }

    // Dark steel border bevel
    aCtx.strokeStyle = '#252d38';
    aCtx.lineWidth = 22;
    aCtx.strokeRect(11, 11, w - 22, h - 22);
    hCtx.strokeStyle = '#dcdcdc';
    hCtx.lineWidth = 24;
    hCtx.strokeRect(12, 12, w - 24, h - 24);

    // Corner rivets / bolts
    for (const bx of [54, w - 54]) {
      for (const by of [54, h - 54]) {
        aCtx.fillStyle = '#687382';
        aCtx.beginPath();
        aCtx.arc(bx, by, 14, 0, Math.PI * 2);
        aCtx.fill();
        hCtx.fillStyle = '#f8f8f8';
        hCtx.beginPath();
        hCtx.arc(bx, by, 16, 0, Math.PI * 2);
        hCtx.fill();
        rCtx.fillStyle = '#484848';
        rCtx.beginPath();
        rCtx.arc(bx, by, 14, 0, Math.PI * 2);
        rCtx.fill();
      }
    }

    // Realistic edge scratches & bottom grime wear
    for (let i = 0; i < 650; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sw = 4 + rand() * 24;
      const sh = 1 + rand() * 3;
      aCtx.fillStyle = rand() > 0.45 ? 'rgba(160,168,180,0.14)' : 'rgba(14,12,10,0.24)';
      aCtx.fillRect(sx, sy, sw, sh);
      rCtx.fillStyle = rand() > 0.5 ? '#c6c6c6' : '#4a4a4a';
      rCtx.fillRect(sx, sy, sw, sh);
    }

    const grimeGrad = aCtx.createLinearGradient(0, h * 0.7, 0, h);
    grimeGrad.addColorStop(0, 'rgba(20, 18, 16, 0)');
    grimeGrad.addColorStop(1, 'rgba(20, 18, 16, 0.48)');
    aCtx.fillStyle = grimeGrad;
    aCtx.fillRect(0, h * 0.7, w, h * 0.3);

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.6,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    this.hazardBarriers.set(style, set);
    return set;
  }

  /**
   * e) High-contrast 1024x512 LED billboards with deep saturated dark backgrounds,
   *    bespoke Kaka's / Barça / Pizzas & Burgers / Voley & Fútbol artwork, and
   *    sharp legible typography (calibrated so Bloom never blows out to white).
   */
  public getLedBillboard(index: number): BillboardTextureSet {
    const key = ((index % BILLBOARD_DEFS.length) + BILLBOARD_DEFS.length) % BILLBOARD_DEFS.length;
    const cached = this.billboards.get(key);
    if (cached) return cached;

    const def = BILLBOARD_DEFS[key];
    const w = 1024;
    const h = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(w, h);

    const drawPizzaGraphic = (ctx: CanvasRenderingContext2D, cx: number, cy: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.18);
      // Crust arc
      ctx.fillStyle = '#cf8428';
      ctx.beginPath();
      ctx.moveTo(-64, -46);
      ctx.quadraticCurveTo(0, -76, 64, -46);
      ctx.lineTo(54, -24);
      ctx.quadraticCurveTo(0, -48, -54, -24);
      ctx.closePath();
      ctx.fill();
      // Melted cheese wedge
      ctx.fillStyle = '#f2be22';
      ctx.beginPath();
      ctx.moveTo(-54, -24);
      ctx.quadraticCurveTo(0, -48, 54, -24);
      ctx.lineTo(0, 72);
      ctx.closePath();
      ctx.fill();
      // Pepperoni slices
      ctx.fillStyle = '#b81d18';
      for (const [px, py, r] of [
        [-18, -14, 12],
        [18, -10, 11],
        [0, 14, 12],
        [-10, 34, 9],
        [10, 26, 8]
      ]) {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawBurgerGraphic = (ctx: CanvasRenderingContext2D, cx: number, cy: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      // Top domed bun
      ctx.fillStyle = '#d98a2b';
      ctx.beginPath();
      ctx.arc(0, -14, 56, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Sesame seeds
      ctx.fillStyle = '#f5e4b8';
      for (const [sx, sy] of [
        [-26, -34],
        [-8, -44],
        [14, -42],
        [28, -30],
        [2, -26]
      ]) {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 5, 2.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Lettuce wave
      ctx.fillStyle = '#3da834';
      ctx.fillRect(-58, -12, 116, 12);
      // Melted cheddar
      ctx.fillStyle = '#f2b818';
      ctx.beginPath();
      ctx.moveTo(-56, 0);
      ctx.lineTo(56, 0);
      ctx.lineTo(52, 14);
      ctx.lineTo(24, 20);
      ctx.lineTo(0, 12);
      ctx.lineTo(-28, 20);
      ctx.lineTo(-52, 12);
      ctx.closePath();
      ctx.fill();
      // Seared patty
      ctx.fillStyle = '#5c2c18';
      ctx.fillRect(-56, 14, 112, 20);
      // Bottom bun
      ctx.fillStyle = '#cc7d22';
      ctx.fillRect(-54, 36, 108, 18);
      ctx.restore();
    };

    const drawSportCupArtwork = (ctx: CanvasRenderingContext2D) => {
      // Stylized football on left
      ctx.save();
      ctx.translate(132, 258);
      ctx.fillStyle = '#dce4ef';
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0e141f';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#141923';
      const drawPoly = (ox: number, oy: number, r: number) => {
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
          const x = ox + Math.cos(a) * r;
          const y = oy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      };
      drawPoly(0, 0, 18);
      drawPoly(-34, -22, 13);
      drawPoly(34, -22, 13);
      drawPoly(-24, 34, 13);
      drawPoly(24, 34, 13);
      ctx.restore();

      // Stylized volleyball net + yellow/blue volleyball on right
      ctx.save();
      ctx.translate(888, 258);
      ctx.strokeStyle = 'rgba(220, 232, 248, 0.55)';
      ctx.lineWidth = 2.5;
      for (let gx = -62; gx <= 62; gx += 18) {
        ctx.beginPath();
        ctx.moveTo(gx, -56);
        ctx.lineTo(gx, 56);
        ctx.stroke();
      }
      for (let gy = -48; gy <= 48; gy += 16) {
        ctx.beginPath();
        ctx.moveTo(-64, gy);
        ctx.lineTo(64, gy);
        ctx.stroke();
      }
      ctx.fillStyle = '#f2c21a';
      ctx.fillRect(-66, -60, 132, 8);
      // Volleyball emblem over net
      ctx.beginPath();
      ctx.arc(0, 4, 38, 0, Math.PI * 2);
      ctx.fillStyle = '#f0be18';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#0b4eb5';
      ctx.beginPath();
      ctx.arc(-22, -16, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dfe6f0';
      ctx.beginPath();
      ctx.arc(28, 22, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#0c1420';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 4, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const drawScreen = (ctx: CanvasRenderingContext2D, isEmissive: boolean) => {
      if (def.id === 'visca_barca' || def.id === 'camp_nou') {
        // Blaugrana vertical stripes + dark vignette gradient
        const stripeW = w / 6;
        for (let s = 0; s < 6; s++) {
          ctx.fillStyle =
            s % 2 === 0
              ? isEmissive
                ? '#041a38'
                : '#003872'
              : isEmissive
                ? '#2d0416'
                : '#7c0034';
          ctx.fillRect(s * stripeW, 0, stripeW + 1, h);
        }
        const vignette = ctx.createRadialGradient(w / 2, h / 2, 120, w / 2, h / 2, w * 0.65);
        vignette.addColorStop(0, 'rgba(6, 10, 20, 0.25)');
        vignette.addColorStop(1, 'rgba(4, 6, 14, 0.72)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, w, h);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, isEmissive ? '#050408' : def.bgA);
        grad.addColorStop(1, isEmissive ? '#0e0a16' : def.bgB);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Saturated diagonal kinetic accent slash
      const slashGrad = ctx.createLinearGradient(560, 0, w, h);
      slashGrad.addColorStop(0, def.accentA);
      slashGrad.addColorStop(1, def.accentB);
      ctx.save();
      ctx.globalAlpha = isEmissive ? 0.22 : 0.18;
      ctx.fillStyle = slashGrad;
      ctx.beginPath();
      ctx.moveTo(690, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(860, h);
      ctx.lineTo(540, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Custom graphic emblems for Pizzas & Burgers and Kaka's Cup
      if (def.id === 'pizzas_burgers') {
        drawPizzaGraphic(ctx, 128, 258);
        drawBurgerGraphic(ctx, 896, 260);
      } else if (def.id === 'kakas_cup') {
        drawSportCupArtwork(ctx);
      } else if (def.id === 'kakas_crew') {
        // Subtle blaugrana corner chevrons
        ctx.fillStyle = '#004d98';
        ctx.fillRect(36, 36, 160, 14);
        ctx.fillStyle = '#a50044';
        ctx.fillRect(w - 196, 36, 160, 14);
      }

      // Crisp outer neon border
      const borderGrad = ctx.createLinearGradient(0, 0, w, h);
      borderGrad.addColorStop(0, def.accentA);
      borderGrad.addColorStop(1, def.accentB);
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = 14;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (def.id === 'kakas_crew') {
        // Top tag + huge LOS KAKA'S + full 5-friend roster bar
        ctx.fillStyle = '#f2c12e';
        ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('CREW OFICIAL · BARÇA · VOLEY · FÚTBOL', w / 2, 108, w - 120);

        ctx.save();
        ctx.font = '900 112px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.shadowColor = '#a50044';
        ctx.shadowBlur = isEmissive ? 12 : 6;
        const textGrad = ctx.createLinearGradient(0, 165, 0, 290);
        textGrad.addColorStop(0, '#ffe38a');
        textGrad.addColorStop(0.5, '#f5b822');
        textGrad.addColorStop(1, '#e04218');
        ctx.fillStyle = textGrad;
        ctx.fillText(def.title, w / 2, 232, w - 110);
        ctx.restore();

        // Dark pill band for the 5 names
        ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
        ctx.fillRect(68, 326, w - 136, 72);
        ctx.strokeStyle = '#edbb00';
        ctx.lineWidth = 3;
        ctx.strokeRect(68, 326, w - 136, 72);

        ctx.fillStyle = '#e5edf8';
        ctx.font = '900 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(def.sub, w / 2, 362, w - 160);
      } else if (def.id === 'pizzas_burgers') {
        ctx.fillStyle = '#f5b82e';
        ctx.font = '900 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('NOCHE DE', w / 2, 128, 560);

        ctx.save();
        ctx.font = '900 78px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.shadowColor = '#d94816';
        ctx.shadowBlur = isEmissive ? 10 : 5;
        ctx.fillStyle = '#f5df9e';
        ctx.fillText('PIZZAS & BURGERS', w / 2, 248, 600);
        ctx.restore();

        ctx.fillStyle = '#f5b82e';
        ctx.font = '900 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText("— LOS KAKA'S —", w / 2, 358, 560);
      } else if (def.id === 'kakas_cup') {
        ctx.fillStyle = '#f2c21a';
        ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText('TORNEO OFICIAL', w / 2, 126, 560);

        ctx.save();
        ctx.font = '900 94px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.shadowColor = '#1273de';
        ctx.shadowBlur = isEmissive ? 12 : 6;
        ctx.fillStyle = '#e3eefc';
        ctx.fillText(def.title, w / 2, 248, 560);
        ctx.restore();

        ctx.fillStyle = '#f2c21a';
        ctx.font = '900 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(def.sub, w / 2, 362, 560);
      } else {
        // VISCA EL BARÇA, SURFERS KAKA'S EDITION, FORÇA BARÇA
        if (def.sub) {
          ctx.fillStyle = def.accentA;
          ctx.font = '900 38px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillText(def.sub, w / 2, 134, w - 120);
        }

        ctx.save();
        const titleFontPx = def.id === 'rooftop_surfers' ? 68 : 100;
        ctx.font = `900 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        ctx.shadowColor = def.accentB;
        ctx.shadowBlur = isEmissive ? 12 : 6;
        if (def.id === 'visca_barca' || def.id === 'camp_nou') {
          const goldGrad = ctx.createLinearGradient(0, 200, 0, 325);
          goldGrad.addColorStop(0, '#ffea94');
          goldGrad.addColorStop(0.55, '#edbb00');
          goldGrad.addColorStop(1, '#c98800');
          ctx.fillStyle = goldGrad;
        } else {
          const fireGrad = ctx.createLinearGradient(0, 200, 0, 325);
          fireGrad.addColorStop(0, '#ffe082');
          fireGrad.addColorStop(0.5, '#f5b01e');
          fireGrad.addColorStop(1, '#e03914');
          ctx.fillStyle = fireGrad;
        }
        ctx.fillText(def.title, w / 2, 268, w - 110);
        ctx.restore();

        ctx.fillStyle = borderGrad;
        ctx.fillRect(262, 376, 500, 14);
      }

      // Subtle LED dot-matrix horizontal scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
      for (let y = 0; y < h; y += 8) {
        ctx.fillRect(0, y, w, 2);
      }
    };

    drawScreen(aCtx, false);
    drawScreen(eCtx, true);

    const set: BillboardTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    this.billboards.set(key, set);
    return set;
  }

  /**
   * 1024x1024 cotton/fleece hoodie PBR texture set for Los Kaka's characters.
   * UV layout matches a LatheGeometry starting at phiStart = Math.PI:
   *  - u = 0.50 (x = 512) is the BACK facing the third-person chase camera (+Z)
   *  - u = 0.00 / 1.00 (x = 0 / 1024) is the FRONT chest zipper (-Z)
   *  - u = 0.10 (x = 102) is left chest (heart side) for the stylized Barça crest
   *  - v = 1 (y = 0) is collar/shoulders; v = 0 (y = 1024) is ribbed waist hem
   */
  public createHoodieTextures(name: string, number: string, style: string): PbrTextureSet {
    const cacheKey = `${name}_${number}_${style}`;
    const cached = this.hoodies.get(cacheKey);
    if (cached) return cached;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(
      Array.from(cacheKey).reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) >>> 0), 7919)
    );

    const palette = (() => {
      switch (style) {
        case 'carlos':
          return {
            base: '#004d98',
            secondary: '#a50044',
            trim: '#edbb00',
            collar: '#0c2244',
            textFill: '#f2c41a',
            textStroke: '#09111f'
          };
        case 'miguel':
          return {
            base: '#c41820',
            secondary: '#004d98',
            trim: '#edbb00',
            collar: '#003a75',
            textFill: '#e8edf5',
            textStroke: '#12080a'
          };
        case 'joaquin':
          return {
            base: '#0e2447',
            secondary: '#a50044',
            trim: '#f5c418',
            collar: '#091832',
            textFill: '#f5c418',
            textStroke: '#070e1c'
          };
        case 'cartes':
          return {
            base: '#7a0c34',
            secondary: '#004d98',
            trim: '#edbb00',
            collar: '#161a22',
            textFill: '#f2c41a',
            textStroke: '#0f0810'
          };
        case 'kito':
        default:
          return {
            base: '#b51422',
            secondary: '#004d98',
            trim: '#edbb00',
            collar: '#8a0f1c',
            textFill: '#f2c41a',
            textStroke: '#120608'
          };
      }
    })();

    // Base fleece albedo, height & matte cotton roughness (0.82 - 0.92)
    aCtx.fillStyle = palette.base;
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#dadada';
    rCtx.fillRect(0, 0, size, size);

    // Style-specific kit geometry & Barça-inspired stripes/panels
    if (style === 'carlos') {
      // Classic Barça vertical blaugrana stripes
      const stripeCount = 12;
      const sw = size / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        aCtx.fillStyle = i % 2 === 0 ? '#004d98' : '#a50044';
        aCtx.fillRect(i * sw, 0, sw + 1, size);
      }
      // Clean dark navy shoulder yoke & back name contrast plate
      aCtx.fillStyle = palette.collar;
      aCtx.fillRect(0, 0, size, 128);
      aCtx.fillStyle = palette.trim;
      aCtx.fillRect(0, 128, size, 12);
    } else if (style === 'miguel') {
      // Athletic red with Barça blue side flanks & diagonal gold sash
      aCtx.fillStyle = '#004d98';
      aCtx.fillRect(216, 0, 88, size);
      aCtx.fillRect(720, 0, 88, size);
      aCtx.fillStyle = '#edbb00';
      aCtx.fillRect(210, 0, 10, size);
      aCtx.fillRect(804, 0, 10, size);
      // Chest & back gold athletic band
      aCtx.fillStyle = '#edbb00';
      aCtx.fillRect(0, 152, size, 18);
      aCtx.fillStyle = '#004d98';
      aCtx.fillRect(0, 0, size, 124);
    } else if (style === 'joaquin') {
      // Deep Barça navy with bold grana upper yoke & bright yellow accents (name sits clean on navy)
      aCtx.fillStyle = '#a50044';
      aCtx.fillRect(0, 118, size, 144);
      aCtx.fillStyle = '#f5c418';
      aCtx.fillRect(0, 112, size, 12);
      aCtx.fillRect(0, 260, size, 14);
      // Subtle side stripes
      aCtx.fillStyle = '#a50044';
      aCtx.fillRect(236, 274, 44, size - 274);
      aCtx.fillRect(744, 274, 44, size - 274);
    } else if (style === 'cartes') {
      // Deep grana with obsidian black upper shoulder yoke & twin blue/gold bands
      aCtx.fillStyle = '#181c24';
      aCtx.fillRect(0, 0, size, 146);
      aCtx.fillStyle = '#004d98';
      aCtx.fillRect(0, 146, size, 32);
      aCtx.fillStyle = '#edbb00';
      aCtx.fillRect(0, 178, size, 12);
      // Twin side blue/gold stripes
      aCtx.fillStyle = '#004d98';
      aCtx.fillRect(232, 190, 42, size - 190);
      aCtx.fillRect(750, 190, 42, size - 190);
      aCtx.fillStyle = '#edbb00';
      aCtx.fillRect(222, 190, 10, size - 190);
      aCtx.fillRect(792, 190, 10, size - 190);
    } else {
      // KITO (#10): Crimson red with vertical blaugrana chest/side stripe & gold piping
      aCtx.fillStyle = '#004d98';
      aCtx.fillRect(226, 0, 34, size);
      aCtx.fillRect(764, 0, 34, size);
      aCtx.fillStyle = '#a50044';
      aCtx.fillRect(260, 0, 26, size);
      aCtx.fillRect(738, 0, 26, size);
      // Front vertical blaugrana chest ribbon near zipper
      aCtx.fillStyle = '#004d98';
      aCtx.fillRect(0, 0, 44, size);
      aCtx.fillStyle = '#a50044';
      aCtx.fillRect(size - 44, 0, 44, size);
      // Gold yoke piping
      aCtx.fillStyle = '#edbb00';
      aCtx.fillRect(0, 126, size, 12);
      aCtx.fillRect(218, 0, 8, size);
      aCtx.fillRect(798, 0, 8, size);
    }

    // Fine cotton fleece knit micro-weave (albedo subtle grain + Sobel normal height)
    for (let y = 0; y < size; y += 3) {
      const bright = (y % 6) === 0;
      aCtx.fillStyle = bright ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
      aCtx.fillRect(0, y, size, 1);
      hCtx.fillStyle = bright ? 'rgba(154,154,154,0.35)' : 'rgba(104,104,104,0.35)';
      hCtx.fillRect(0, y, size, 1);
    }
    for (let i = 0; i < 24000; i++) {
      const x = (rand() * size) | 0;
      const y = (rand() * size) | 0;
      const light = rand() > 0.5;
      aCtx.fillStyle = light ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      aCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = light ? 'rgba(176,176,176,0.36)' : 'rgba(84,84,84,0.36)';
      hCtx.fillRect(x, y, 2, 2);
    }

    // Subtle anatomical cloth folds & creases (draped waist + shoulder tension folds)
    const drawFold = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, wLine: number) => {
      aCtx.save();
      aCtx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      aCtx.lineWidth = wLine;
      aCtx.lineCap = 'round';
      aCtx.beginPath();
      aCtx.moveTo(x1, y1);
      aCtx.quadraticCurveTo(cx, cy, x2, y2);
      aCtx.stroke();
      aCtx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
      aCtx.lineWidth = wLine * 0.55;
      aCtx.beginPath();
      aCtx.moveTo(x1, y1 - wLine * 0.35);
      aCtx.quadraticCurveTo(cx, cy - wLine * 0.35, x2, y2 - wLine * 0.35);
      aCtx.stroke();
      aCtx.restore();

      hCtx.save();
      hCtx.strokeStyle = 'rgba(42, 42, 42, 0.42)';
      hCtx.lineWidth = wLine;
      hCtx.lineCap = 'round';
      hCtx.beginPath();
      hCtx.moveTo(x1, y1);
      hCtx.quadraticCurveTo(cx, cy, x2, y2);
      hCtx.stroke();
      hCtx.strokeStyle = 'rgba(205, 205, 205, 0.36)';
      hCtx.lineWidth = wLine * 0.6;
      hCtx.beginPath();
      hCtx.moveTo(x1, y1 - wLine * 0.4);
      hCtx.quadraticCurveTo(cx, cy - wLine * 0.4, x2, y2 - wLine * 0.4);
      hCtx.stroke();
      hCtx.restore();
    };

    // Lower back & waist drapery folds + shoulder blade creases
    drawFold(310, 770, 512, 815, 714, 770, 18);
    drawFold(330, 840, 512, 868, 694, 840, 15);
    drawFold(270, 240, 345, 310, 370, 390, 12);
    drawFold(754, 240, 679, 310, 654, 390, 12);
    drawFold(260, 620, 330, 675, 390, 710, 12);
    drawFold(764, 620, 694, 675, 634, 710, 12);

    // Side structural seams (x = 256, x = 768) & double top-stitching
    for (const sx of [256, 768]) {
      aCtx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      aCtx.fillRect(sx - 2, 0, 4, size);
      hCtx.fillStyle = '#383838';
      hCtx.fillRect(sx - 2, 0, 4, size);

      aCtx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      for (let sy = 10; sy < size; sy += 16) {
        aCtx.fillRect(sx - 9, sy, 2, 8);
        aCtx.fillRect(sx + 7, sy, 2, 8);
        hCtx.fillStyle = '#cfcfcf';
        hCtx.fillRect(sx - 9, sy, 2, 8);
        hCtx.fillRect(sx + 7, sy, 2, 8);
      }
    }

    // Ribbed elastic hoodie waist hem (bottom y = 900..1024)
    aCtx.fillStyle = palette.collar;
    aCtx.fillRect(0, 904, size, 120);
    aCtx.fillStyle = palette.trim;
    aCtx.fillRect(0, 904, size, 10);
    for (let rx = 0; rx < size; rx += 10) {
      aCtx.fillStyle = 'rgba(0,0,0,0.22)';
      aCtx.fillRect(rx, 914, 4, 110);
      hCtx.fillStyle = '#484848';
      hCtx.fillRect(rx, 914, 4, 110);
      hCtx.fillStyle = '#c4c4c4';
      hCtx.fillRect(rx + 4, 914, 5, 110);
    }

    // Stylized Barça shield crest on left chest (u ~ 0.10 -> x = 104, y = 290)
    const drawCrest = (cx: number, cy: number) => {
      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.beginPath();
      aCtx.moveTo(-34, -40);
      aCtx.lineTo(34, -40);
      aCtx.lineTo(38, 6);
      aCtx.quadraticCurveTo(32, 34, 0, 46);
      aCtx.quadraticCurveTo(-32, 34, -38, 6);
      aCtx.closePath();
      aCtx.fillStyle = '#edbb00';
      aCtx.fill();
      aCtx.lineWidth = 4;
      aCtx.strokeStyle = '#12151e';
      aCtx.stroke();

      aCtx.save();
      aCtx.clip();
      // Upper left red cross / upper right senyera stripes
      aCtx.fillStyle = '#e0e6ee';
      aCtx.fillRect(-38, -40, 38, 34);
      aCtx.fillStyle = '#c41820';
      aCtx.fillRect(-24, -40, 10, 34);
      aCtx.fillRect(-38, -28, 38, 10);

      aCtx.fillStyle = '#f2c21a';
      aCtx.fillRect(0, -40, 38, 34);
      aCtx.fillStyle = '#c41820';
      for (let sx = 5; sx < 38; sx += 10) {
        aCtx.fillRect(sx, -40, 5, 34);
      }

      // Center gold band
      aCtx.fillStyle = '#edbb00';
      aCtx.fillRect(-40, -6, 80, 14);
      aCtx.fillStyle = '#12151e';
      aCtx.font = '900 11px sans-serif';
      aCtx.textAlign = 'center';
      aCtx.textBaseline = 'middle';
      aCtx.fillText("KAKA'S", 0, 1);

      // Lower blaugrana stripes
      for (let i = -36; i < 36; i += 14) {
        aCtx.fillStyle = ((i + 36) / 14) % 2 === 0 ? '#004d98' : '#a50044';
        aCtx.fillRect(i, 8, 14, 42);
      }
      aCtx.restore();
      aCtx.restore();

      // Subtle embroidered relief on normal map
      hCtx.fillStyle = '#bcbcbc';
      hCtx.beginPath();
      hCtx.arc(cx, cy, 34, 0, Math.PI * 2);
      hCtx.fill();
    };
    drawCrest(104, 286);

    // =========================================================================
    // BACK PRINT (centered at x = 512 / u = 0.50 -> directly faces chase camera)
    // =========================================================================
    aCtx.save();
    aCtx.textAlign = 'center';
    aCtx.textBaseline = 'middle';

    // Subtle matte athletic back nameplate backing behind text for striped jerseys
    if (style === 'carlos') {
      aCtx.fillStyle = 'rgba(6, 14, 32, 0.62)';
      aCtx.fillRect(264, 278, 496, 548);
      aCtx.strokeStyle = 'rgba(237, 187, 0, 0.65)';
      aCtx.lineWidth = 4;
      aCtx.strokeRect(264, 278, 496, 548);
    }

    // Large, ultra-crisp player NAME shifted down with clean margin beneath the hood
    const upperName = name.toUpperCase();
    aCtx.font = '900 140px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    aCtx.lineJoin = 'round';
    aCtx.miterLimit = 2;
    aCtx.lineWidth = 26;
    aCtx.strokeStyle = '#000000';
    aCtx.strokeText(upperName, 512, 385, 466);
    aCtx.fillStyle = '#ffffff';
    aCtx.fillText(upperName, 512, 385, 466);

    // Huge crisp DORSAL NUMBER directly below the name
    aCtx.font = '900 236px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    aCtx.lineWidth = 24;
    aCtx.strokeStyle = '#000000';
    aCtx.strokeText(number, 512, 612, 366);
    aCtx.fillStyle = palette.textFill;
    aCtx.fillText(number, 512, 612, 366);

    // Crisp lower crew tag
    aCtx.font = '900 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    aCtx.lineWidth = 8;
    aCtx.strokeStyle = '#000000';
    aCtx.strokeText("LOS KAKA'S", 512, 788, 320);
    aCtx.fillStyle = '#ffffff';
    aCtx.fillText("LOS KAKA'S", 512, 788, 320);

    // Subtle heat-press vinyl gloss on print areas (slightly smoother than fleece)
    rCtx.textAlign = 'center';
    rCtx.textBaseline = 'middle';
    rCtx.fillStyle = '#8e8e8e';
    rCtx.font = '900 140px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    rCtx.fillText(upperName, 512, 385, 466);
    rCtx.font = '900 236px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    rCtx.fillText(number, 512, 612, 366);

    aCtx.restore();

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.5,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    this.hoodies.set(cacheKey, set);
    return set;
  }

  /**
   * 512x512 realistic dark indigo denim PBR texture set (diffuse + Sobel normalMap + roughnessMap)
   * with authentic 3x1 diagonal twill weave, warp slubbing, and amber outer seams.
   */
  public getDenimPbr(): PbrTextureSet {
    if (this.denimPbr) return this.denimPbr;

    const size = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(61291);

    // Rich dark indigo denim base
    const baseGrad = aCtx.createLinearGradient(0, 0, size, 0);
    baseGrad.addColorStop(0.0, '#182842');
    baseGrad.addColorStop(0.28, '#233859');
    baseGrad.addColorStop(0.5, '#294266');
    baseGrad.addColorStop(0.72, '#213554');
    baseGrad.addColorStop(1.0, '#182842');
    aCtx.fillStyle = baseGrad;
    aCtx.fillRect(0, 0, size, size);

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#dedede'; // matte cotton denim ~0.87
    rCtx.fillRect(0, 0, size, size);

    // Classic 3x1 diagonal denim twill weave
    aCtx.strokeStyle = 'rgba(130, 165, 210, 0.08)';
    aCtx.lineWidth = 1.5;
    hCtx.strokeStyle = 'rgba(182, 182, 182, 0.36)';
    hCtx.lineWidth = 1.5;
    for (let d = -size; d < size * 2; d += 5) {
      aCtx.beginPath();
      aCtx.moveTo(d, 0);
      aCtx.lineTo(d + size, size);
      aCtx.stroke();

      hCtx.beginPath();
      hCtx.moveTo(d, 0);
      hCtx.lineTo(d + size, size);
      hCtx.stroke();
    }

    // Subtle vertical indigo warp slub threads
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 18 + rand() * 70;
      aCtx.fillStyle = rand() > 0.45 ? 'rgba(110, 148, 196, 0.09)' : 'rgba(8, 14, 24, 0.14)';
      aCtx.fillRect(x, y, 2, len);
      hCtx.fillStyle = rand() > 0.5 ? 'rgba(170,170,170,0.22)' : 'rgba(92,92,92,0.22)';
      hCtx.fillRect(x, y, 2, len);
    }

    // Subtle knee/thigh denim whiskers & soft wash shading
    for (const wy of [170, 260, 340]) {
      const washGrad = aCtx.createRadialGradient(size * 0.5, wy, 12, size * 0.5, wy, 115);
      washGrad.addColorStop(0, 'rgba(130, 164, 206, 0.10)');
      washGrad.addColorStop(1, 'rgba(130, 164, 206, 0)');
      aCtx.fillStyle = washGrad;
      aCtx.fillRect(0, wy - 120, size, 240);
    }

    // Amber double-stitched outseam & inseam lines
    for (const sx of [16, size - 18]) {
      aCtx.fillStyle = 'rgba(8, 12, 20, 0.45)';
      aCtx.fillRect(sx, 0, 3, size);
      hCtx.fillStyle = '#363636';
      hCtx.fillRect(sx, 0, 3, size);

      aCtx.fillStyle = '#b57b2a';
      for (let sy = 4; sy < size; sy += 12) {
        aCtx.fillRect(sx - 5, sy, 2, 7);
        aCtx.fillRect(sx + 5, sy, 2, 7);
      }
    }

    this.denimPbr = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 1),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.4,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        1
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        1
      )
    };
    return this.denimPbr;
  }

  /**
   * 1024x512 equirectangular classic football (soccer ball) PBR texture set:
   * exact spherical icosahedron pentagons (black) + hexagons (off-white) with
   * subtle gold/blaugrana athletic accents and stitched seam Sobel normalMap.
   */
  public getFootballTexture(): PbrTextureSet {
    if (this.footballPbr) return this.footballPbr;

    const w = 1024;
    const h = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: heightC, ctx: hCtx } = createCanvas(w, h);
    const { canvas: roughC, ctx: rCtx } = createCanvas(w, h);

    const aImg = aCtx.createImageData(w, h);
    const hImg = hCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const aDst = aImg.data;
    const hDst = hImg.data;
    const rDst = rImg.data;

    // 12 unit icosahedron vertices (centers of the 12 classic black pentagons)
    const phi = (1 + Math.sqrt(5)) * 0.5;
    const invNorm = 1 / Math.hypot(1, phi);
    const a = invNorm;
    const b = phi * invNorm;
    const verts: [number, number, number][] = [
      [0, a, b], [0, -a, b], [0, a, -b], [0, -a, -b],
      [a, b, 0], [-a, b, 0], [a, -b, 0], [-a, -b, 0],
      [b, 0, a], [-b, 0, a], [b, 0, -a], [-b, 0, -a]
    ];

    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      const polar = v * Math.PI;
      const sinP = Math.sin(polar);
      const cosP = Math.cos(polar);

      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        const azim = u * Math.PI * 2;
        const nx = sinP * Math.cos(azim);
        const ny = cosP;
        const nz = sinP * Math.sin(azim);

        let d1 = -2;
        let d2 = -2;
        let bestIdx = 0;
        for (let k = 0; k < 12; k++) {
          const dot = nx * verts[k][0] + ny * verts[k][1] + nz * verts[k][2];
          if (dot > d1) {
            d2 = d1;
            d1 = dot;
            bestIdx = k;
          } else if (dot > d2) {
            d2 = dot;
          }
        }

        const idx = (y * w + x) << 2;
        let r = 224;
        let g = 230;
        let bl = 238;
        let hv = 192;
        let rv = 94;

        // Pentagon boundary & seam groove
        if (d1 > 0.902) {
          // Classic deep carbon-black pentagon with subtle gold/blaugrana inner border
          if (d1 < 0.916) {
            // Subtle Barça/gold inner piping inside black panels
            if (bestIdx % 3 === 0) {
              r = 228; g = 180; bl = 26; // gold
            } else if (bestIdx % 3 === 1) {
              r = 12; g = 86; bl = 166; // Barça blue
            } else {
              r = 168; g = 12; bl = 72; // Barça grana
            }
            hv = 175;
            rv = 80;
          } else {
            r = 22; g = 26; bl = 34;
            hv = 186;
            rv = 112;
          }
        } else if (d1 > 0.890) {
          // Stitched pentagon seam recess
          r = 46; g = 50; bl = 58;
          hv = 34;
          rv = 185;
        } else if (d1 - d2 < 0.022) {
          // Hexagon-to-hexagon stitched seam recess
          r = 84; g = 92; bl = 104;
          hv = 42;
          rv = 175;
        } else if (d1 - d2 < 0.036 && (bestIdx % 2 === 0)) {
          // Subtle golden athletic trim along select hex edges
          r = 216; g = 172; bl = 36;
          hv = 182;
          rv = 86;
        } else {
          // Subtle leather grain variation on white hex panels
          const grain = (((x * 13 + y * 29) ^ (x * 7)) & 7) - 3;
          r = 220 + grain;
          g = 226 + grain;
          bl = 234 + grain;
          hv = 194 + grain * 3;
          rv = 92;
        }

        aDst[idx] = r;
        aDst[idx + 1] = g;
        aDst[idx + 2] = bl;
        aDst[idx + 3] = 255;

        hDst[idx] = hv;
        hDst[idx + 1] = hv;
        hDst[idx + 2] = hv;
        hDst[idx + 3] = 255;

        rDst[idx] = rv;
        rDst[idx + 1] = rv;
        rDst[idx + 2] = rv;
        rDst[idx + 3] = 255;
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    hCtx.putImageData(hImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    this.footballPbr = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.6,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    return this.footballPbr;
  }

  /**
   * 1024x512 equirectangular professional indoor volleyball PBR texture set:
   * vibrant yellow, royal blue, and crisp white curved swirl panels with dimpled
   * synthetic leather micro-texture and recessed panel seams.
   */
  public getVolleyballTexture(): PbrTextureSet {
    if (this.volleyballPbr) return this.volleyballPbr;

    const w = 1024;
    const h = 512;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: heightC, ctx: hCtx } = createCanvas(w, h);
    const { canvas: roughC, ctx: rCtx } = createCanvas(w, h);

    const aImg = aCtx.createImageData(w, h);
    const hImg = hCtx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const aDst = aImg.data;
    const hDst = hImg.data;
    const rDst = rImg.data;

    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      const polar = v * Math.PI;
      const sinP = Math.sin(polar);
      const cosP = Math.cos(polar);

      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w;
        const azim = u * Math.PI * 2;
        const nx = sinP * Math.cos(azim);
        const ny = cosP;
        const nz = sinP * Math.sin(azim);

        // Curved pro-volleyball swirl wave field across the unit sphere
        const swirl = azim + ny * 1.55 + Math.sin(azim * 2 + ny * 2.2) * 0.28;
        const waveA = Math.sin(swirl * 2.0);
        const waveB = Math.sin(ny * 3.1 + Math.cos(azim * 2.0) * 0.72);
        const seamDistA = Math.abs(waveA);
        const seamDistB = Math.abs(waveB);
        const nearSeam = seamDistA < 0.055 || seamDistB < 0.065;

        // Subtle pro dimple pattern
        const dimple =
          Math.sin(nx * 54) * Math.sin(ny * 54) * Math.sin(nz * 54) > 0.35 ? -18 : 6;

        let r: number;
        let g: number;
        let bl: number;
        let hv = 186 + dimple;
        let rv = 108;

        if (nearSeam) {
          r = 28; g = 34; bl = 46;
          hv = 36;
          rv = 175;
        } else if (waveA > 0 && waveB > -0.15) {
          // Vibrant pro volleyball yellow
          r = 238; g = 188; bl = 22;
        } else if (waveA <= 0 && waveB < 0.25) {
          // Deep royal volleyball blue
          r = 14; g = 78; bl = 186;
        } else {
          // Clean pro white swoosh panel
          r = 226; g = 232; bl = 240;
        }

        const idx = (y * w + x) << 2;
        aDst[idx] = r;
        aDst[idx + 1] = g;
        aDst[idx + 2] = bl;
        aDst[idx + 3] = 255;

        const hc = Math.max(0, Math.min(255, hv));
        hDst[idx] = hc;
        hDst[idx + 1] = hc;
        hDst[idx + 2] = hc;
        hDst[idx + 3] = 255;

        rDst[idx] = rv;
        rDst[idx + 1] = rv;
        rDst[idx + 2] = rv;
        rDst[idx + 3] = 255;
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    hCtx.putImageData(hImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    this.volleyballPbr = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.5,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    return this.volleyballPbr;
  }

  /**
   * 512x128 crisp front LED destination matrix display for train windshields
   * (e.g. "LOS KAKA'S", "CAMP NOU", "BARÇA EXPRESS").
   */
  public getTrainDestinationTexture(label: string): BillboardTextureSet {
    const cached = this.trainDestinations.get(label);
    if (cached) return cached;

    const w = 512;
    const h = 128;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(w, h);

    const drawBoard = (ctx: CanvasRenderingContext2D, isEmissive: boolean) => {
      ctx.fillStyle = isEmissive ? '#04060a' : '#090d14';
      ctx.fillRect(0, 0, w, h);

      // Blaugrana end-cap LED indicator bars
      ctx.fillStyle = '#004d98';
      ctx.fillRect(10, 14, 16, h - 28);
      ctx.fillStyle = '#a50044';
      ctx.fillRect(w - 26, 14, 16, h - 28);

      // Subtle bezel frame
      ctx.strokeStyle = isEmissive ? '#261b08' : '#252c36';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);

      // Sharp amber-gold LED destination lettering
      ctx.save();
      ctx.fillStyle = isEmissive ? '#f2b124' : '#f7c844';
      ctx.shadowColor = '#d98a00';
      ctx.shadowBlur = isEmissive ? 8 : 3;
      ctx.font = '900 50px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2 + 2, w - 76);
      ctx.restore();

      // LED matrix grid mask
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 2);
      }
      for (let x = 0; x < w; x += 6) {
        ctx.fillRect(x, 0, 1, h);
      }
    };

    drawBoard(aCtx, false);
    drawBoard(eCtx, true);

    const set: BillboardTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.ClampToEdgeWrapping,
        THREE.ClampToEdgeWrapping
      )
    };
    this.trainDestinations.set(label, set);
    return set;
  }

  /**
   * 128x128 smooth circular radial gradient texture for train headlight sprites
   * (warm white core smoothly fading to zero alpha with no straight edges).
   */
  public getHeadlightGlowTexture(): THREE.CanvasTexture {
    if (this.headlightGlowTex) return this.headlightGlowTex;

    const size = 128;
    const { canvas, ctx } = createCanvas(size, size);
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 252, 240, 1.0)');
    grad.addColorStop(0.16, 'rgba(255, 238, 190, 0.85)');
    grad.addColorStop(0.38, 'rgba(255, 214, 132, 0.36)');
    grad.addColorStop(0.7, 'rgba(255, 196, 102, 0.08)');
    grad.addColorStop(1.0, 'rgba(255, 185, 85, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    this.headlightGlowTex = this.registerTexture(
      canvas,
      true,
      THREE.ClampToEdgeWrapping,
      THREE.ClampToEdgeWrapping
    );
    return this.headlightGlowTex;
  }

  public dispose(): void {
    for (const tex of this.trackedTextures) {
      tex.dispose();
    }
    this.trackedTextures.length = 0;
    this.photoPbrCache.clear();
    this.viaductConcrete = undefined;
    this.trainSide = undefined;
    this.trainFront = undefined;
    this.trainRoof = undefined;
    this.hvacGrille = undefined;
    this.avenueAsphalt = undefined;
    this.denimPbr = undefined;
    this.footballPbr = undefined;
    this.volleyballPbr = undefined;
    this.glassTowers.clear();
    this.classicBuildings.clear();
    this.shopfronts.clear();
    this.avenueAsphaltComposite.clear();
    this.hazardBarriers.clear();
    this.billboards.clear();
    this.hoodies.clear();
    this.trainDestinations.clear();
    this.headlightGlowTex = undefined;
  }
}
