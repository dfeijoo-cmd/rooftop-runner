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
    title: 'ROOFTOP SURFERS',
    sub: "KAKA'S EDITION",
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
   * b) Dark gunmetal steel train side (1024x1024): #2d333b-#454d58 steel panels,
   *    rivets, corrugations, almost-black #0b0f14 low-roughness (0.08) windows.
   */
  public getTrainSidePbr(): PbrTextureSet {
    if (this.trainSide) return this.trainSide;

    const w = 1024;
    const h = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(w, h);
    const { canvas: heightC, ctx: hCtx } = createCanvas(w, h);
    const { canvas: roughC, ctx: rCtx } = createCanvas(w, h);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(w, h);
    const rand = makeRng(22911);

    // Dark gunmetal steel albedo (#2d333b to #454d58 — zero bright silver/white)
    const bodyGrad = aCtx.createLinearGradient(0, 0, 0, h);
    bodyGrad.addColorStop(0.0, '#454d58');
    bodyGrad.addColorStop(0.22, '#3d4550');
    bodyGrad.addColorStop(0.58, '#363d47');
    bodyGrad.addColorStop(0.84, '#2d333b');
    bodyGrad.addColorStop(1.0, '#1f242b');
    aCtx.fillStyle = bodyGrad;
    aCtx.fillRect(0, 0, w, h);

    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = '#565656'; // gunmetal brushed steel base roughness
    rCtx.fillRect(0, 0, w, h);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, w, h);

    // Fine horizontal brushed steel micro-grain & urban weathering
    for (let y = 0; y < h; y += 2) {
      const alpha = 0.03 + rand() * 0.05;
      const bright = rand() > 0.55;
      aCtx.fillStyle = bright ? `rgba(140,152,168,${alpha})` : `rgba(10,13,18,${alpha * 1.3})`;
      aCtx.fillRect(0, y, w, 1);

      hCtx.fillStyle = bright ? 'rgba(165,165,165,0.22)' : 'rgba(92,92,92,0.24)';
      hCtx.fillRect(0, y, w, 1);

      rCtx.fillStyle = bright ? 'rgba(68,68,68,0.28)' : 'rgba(108,108,108,0.28)';
      rCtx.fillRect(0, y, w, 1);
    }

    // Lower ribbed gunmetal steel skirt corrugations
    for (let y = 735; y < 944; y += 18) {
      aCtx.fillStyle = 'rgba(110,122,138,0.22)';
      aCtx.fillRect(0, y, w, 5);
      aCtx.fillStyle = 'rgba(8,11,16,0.52)';
      aCtx.fillRect(0, y + 5, w, 6);

      hCtx.fillStyle = '#d0d0d0';
      hCtx.fillRect(0, y, w, 7);
      hCtx.fillStyle = '#363636';
      hCtx.fillRect(0, y + 7, w, 7);
    }

    // Metallic Blaugrana (#004d98 / #a50044) & gold accent livery over dark gunmetal steel
    const blueStripeGrad = aCtx.createLinearGradient(0, 598, 0, 646);
    blueStripeGrad.addColorStop(0, '#003a75');
    blueStripeGrad.addColorStop(0.5, '#004d98');
    blueStripeGrad.addColorStop(1, '#003366');
    aCtx.fillStyle = blueStripeGrad;
    aCtx.fillRect(0, 598, w, 46);

    const granaStripeGrad = aCtx.createLinearGradient(0, 648, 0, 696);
    granaStripeGrad.addColorStop(0, '#850036');
    granaStripeGrad.addColorStop(0.5, '#a50044');
    granaStripeGrad.addColorStop(1, '#6e002c');
    aCtx.fillStyle = granaStripeGrad;
    aCtx.fillRect(0, 648, w, 46);

    // Crisp gold metallic pinstripe dividers & trim
    aCtx.fillStyle = '#d4a314';
    aCtx.fillRect(0, 592, w, 6);
    aCtx.fillRect(0, 643, w, 6);
    aCtx.fillRect(0, 694, w, 14);

    // Subtle metallic sheen along blaugrana livery
    hCtx.fillStyle = '#9c9c9c';
    hCtx.fillRect(0, 592, w, 6);
    hCtx.fillRect(0, 643, w, 6);
    hCtx.fillRect(0, 694, w, 14);

    rCtx.fillStyle = '#3c3c3c';
    rCtx.fillRect(0, 592, w, 116);

    // Upper dark charcoal window fascia band
    aCtx.fillStyle = '#151920';
    aCtx.fillRect(0, 172, w, 392);
    rCtx.fillStyle = '#323232';
    rCtx.fillRect(0, 172, w, 392);

    // Subtle rain-streak grime below roofline
    for (let s = 0; s < 90; s++) {
      const sx = rand() * w;
      const sh = 40 + rand() * 140;
      aCtx.fillStyle = `rgba(8, 10, 14, ${0.12 + rand() * 0.16})`;
      aCtx.fillRect(sx, 0, 2 + rand() * 4, sh);
    }

    // 4 carriage bays: doors, almost-black polarized windows, marked seams & rivets
    for (let i = 0; i < 4; i++) {
      const bx = i * 256;

      // Deep vertical steel panel seam
      aCtx.fillStyle = 'rgba(7, 10, 14, 0.85)';
      aCtx.fillRect(bx, 0, 5, h);
      aCtx.fillStyle = 'rgba(115, 126, 140, 0.2)';
      aCtx.fillRect(bx + 5, 0, 2, h);
      hCtx.fillStyle = '#181818';
      hCtx.fillRect(bx, 0, 5, h);

      // Crisp rivet lines flanking panel seam
      for (let ry = 40; ry < h - 40; ry += 40) {
        for (const rx of [bx + 14, bx + 242]) {
          aCtx.fillStyle = 'rgba(130, 142, 158, 0.5)';
          aCtx.beginPath();
          aCtx.arc(rx, ry, 3.0, 0, Math.PI * 2);
          aCtx.fill();

          hCtx.fillStyle = '#ededed';
          hCtx.beginPath();
          hCtx.arc(rx, ry, 3.6, 0, Math.PI * 2);
          hCtx.fill();
        }
      }

      // Sliding double door recess
      const dx = bx + 22;
      const dw = 68;
      aCtx.strokeStyle = '#090c11';
      aCtx.lineWidth = 6;
      aCtx.strokeRect(dx, 136, dw, 810);
      hCtx.strokeStyle = '#181818';
      hCtx.lineWidth = 8;
      hCtx.strokeRect(dx, 136, dw, 810);
      rCtx.strokeStyle = '#c8c8c8'; // matte rubber gasket
      rCtx.lineWidth = 8;
      rCtx.strokeRect(dx, 136, dw, 810);

      // Door polarized window with subtle lit cabin interior
      aCtx.fillStyle = '#1b2c3e';
      aCtx.fillRect(dx + 12, 206, dw - 24, 304);
      hCtx.fillStyle = '#383838';
      hCtx.fillRect(dx + 12, 206, dw - 24, 304);
      rCtx.fillStyle = '#1c1c1c';
      rCtx.fillRect(dx + 12, 206, dw - 24, 304);

      const doorGlow = eCtx.createLinearGradient(dx + 12, 206, dx + 12, 510);
      doorGlow.addColorStop(0.0, '#78b8e8');
      doorGlow.addColorStop(0.45, '#2b4d6e');
      doorGlow.addColorStop(1.0, '#0f1c2b');
      eCtx.fillStyle = doorGlow;
      eCtx.fillRect(dx + 16, 214, dw - 32, 286);

      // Subtle door LED indicator
      eCtx.fillStyle = '#229ec9';
      eCtx.fillRect(dx + dw / 2 - 7, 154, 14, 8);

      // Two wide panoramic passenger windows per bay with clearly visible warm/cool cabin interiors
      for (let wp = 0; wp < 2; wp++) {
        const wx = bx + 104 + wp * 72;
        const wy = 198;
        const ww = 62;
        const wh = 336;
        const warmCabin = (i + wp) % 2 === 0;

        // Crisp metallic + rubber window frame
        aCtx.fillStyle = '#6c7788';
        aCtx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
        aCtx.fillStyle = '#0c1118';
        aCtx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
        hCtx.fillStyle = '#262626';
        hCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        rCtx.fillStyle = '#a8a8a8';
        rCtx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);

        // Tinted glass showing warm amber or cool transit-blue interior depth
        const glassGrad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (warmCabin) {
          glassGrad.addColorStop(0.0, '#ffe0a8');
          glassGrad.addColorStop(0.24, '#b88246');
          glassGrad.addColorStop(0.65, '#3b2c1e');
          glassGrad.addColorStop(1.0, '#181410');
        } else {
          glassGrad.addColorStop(0.0, '#b8e2ff');
          glassGrad.addColorStop(0.24, '#4e83b0');
          glassGrad.addColorStop(0.65, '#1d3247');
          glassGrad.addColorStop(1.0, '#0f1822');
        }
        aCtx.fillStyle = glassGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Interior overhead handrail silhouette & seat backs for realism
        aCtx.fillStyle = 'rgba(10, 14, 20, 0.55)';
        aCtx.fillRect(wx + 2, wy + 72, ww - 4, 8);
        aCtx.fillRect(wx + 8, wy + wh - 86, ww - 16, 48);

        // Clean diagonal glass reflection highlight
        aCtx.fillStyle = 'rgba(210, 235, 255, 0.16)';
        aCtx.beginPath();
        aCtx.moveTo(wx, wy);
        aCtx.lineTo(wx + ww * 0.52, wy);
        aCtx.lineTo(wx + ww * 0.12, wy + wh);
        aCtx.lineTo(wx, wy + wh);
        aCtx.closePath();
        aCtx.fill();

        // Low roughness for reflective window glass
        rCtx.fillStyle = '#181818';
        rCtx.fillRect(wx, wy, ww, wh);

        // Visible warm amber / cool transit-blue cabin emissive illumination
        const cabGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (warmCabin) {
          cabGrad.addColorStop(0.0, '#ffd891');
          cabGrad.addColorStop(0.32, '#a86e2e');
          cabGrad.addColorStop(0.75, '#3a2410');
          cabGrad.addColorStop(1.0, '#140c06');
        } else {
          cabGrad.addColorStop(0.0, '#a2dcff');
          cabGrad.addColorStop(0.32, '#3d79ad');
          cabGrad.addColorStop(0.75, '#162f48');
          cabGrad.addColorStop(1.0, '#0a1520');
        }
        eCtx.fillStyle = cabGrad;
        eCtx.fillRect(wx + 4, wy + 6, ww - 8, wh - 16);
        eCtx.fillStyle = '#080c12';
        eCtx.fillRect(wx + 4, wy + 72, ww - 8, 8);
      }
    }

    // Horizontal trim rivet rails along roof & lower skirt
    for (const ty of [78, 578, 956]) {
      aCtx.fillStyle = 'rgba(8, 10, 14, 0.78)';
      aCtx.fillRect(0, ty, w, 6);
      hCtx.fillStyle = '#202020';
      hCtx.fillRect(0, ty, w, 6);
    }

    this.trainSide = {
      map: this.registerTexture(albedoC, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.2,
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
   * Dark gunmetal corrugated train roof PBR (1024x1024) with fine ribs,
   * dark urban grime streaks, and matte non-slip center walkway.
   */
  public getTrainRoofPbr(): PbrTextureSet {
    if (this.trainRoof) return this.trainRoof;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(44197);

    // Brushed steel corrugated base (#4e5866)
    aCtx.fillStyle = '#4e5866';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    // Tuned for material roughness 0.25 (steel ribs ~0.20 effective, walkway ~0.25 matte)
    rCtx.fillStyle = '#d6d6d6';
    rCtx.fillRect(0, 0, size, size);

    // Crisp lengthwise metallic steel corrugations catching sky reflections
    for (let x = 0; x < size; x += 24) {
      aCtx.fillStyle = 'rgba(154, 168, 188, 0.28)';
      aCtx.fillRect(x, 0, 9, size);
      aCtx.fillStyle = 'rgba(14, 18, 26, 0.36)';
      aCtx.fillRect(x + 10, 0, 10, size);

      hCtx.fillStyle = '#d8d8d8';
      hCtx.fillRect(x, 0, 10, size);
      hCtx.fillStyle = '#2e2e2e';
      hCtx.fillRect(x + 10, 0, 10, size);

      rCtx.fillStyle = '#b8b8b8';
      rCtx.fillRect(x, 0, 9, size);
      rCtx.fillStyle = '#e8e8e8';
      rCtx.fillRect(x + 10, 0, 10, size);
    }

    // Subtle urban weathering streaks running lengthwise
    for (let i = 0; i < 120; i++) {
      const gx = rand() * size;
      const gw = 6 + rand() * 24;
      aCtx.fillStyle = `rgba(14, 18, 24, ${0.06 + rand() * 0.11})`;
      aCtx.fillRect(gx, 0, gw, size);
      rCtx.fillStyle = `rgba(232, 232, 232, ${0.14 + rand() * 0.18})`;
      rCtx.fillRect(gx, 0, gw, size);
    }

    // Slightly darker matte non-slip center runner walkway
    aCtx.fillStyle = '#363e4a';
    aCtx.fillRect(360, 0, 304, size);
    rCtx.fillStyle = '#f8f8f8';
    rCtx.fillRect(360, 0, 304, size);

    // Subtle tread stippling on walkway
    for (let i = 0; i < 4200; i++) {
      const x = 364 + ((rand() * 296) | 0);
      const y = (rand() * size) | 0;
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(98,110,126,0.22)' : 'rgba(12,15,20,0.26)';
      aCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = rand() > 0.5 ? '#a8a8a8' : '#585858';
      hCtx.fillRect(x, y, 2, 2);
    }

    // Transverse riveted panel seams with light weathering
    for (let y = 0; y < size; y += 256) {
      aCtx.fillStyle = 'rgba(10, 13, 18, 0.72)';
      aCtx.fillRect(0, y, size, 7);
      aCtx.fillStyle = 'rgba(20, 24, 30, 0.28)';
      aCtx.fillRect(0, y + 7, size, 14);
      hCtx.fillStyle = '#181818';
      hCtx.fillRect(0, y, size, 7);
      rCtx.fillStyle = '#ececec';
      rCtx.fillRect(0, y, size, 14);
    }

    this.trainRoof = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 3),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.2,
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
   * c) Dark curtain-wall glass tower PBR (1024x1024): graphite/bronze frames
   *    (#1e232a / #3a322c), differentiated dark reflective glass panes, and warm
   *    illuminated street-level commercial storefronts (#ffcf87) along the bottom band.
   */
  public getGlassTowerPbr(variant: number): PbrTextureSet {
    const key = ((variant % 3) + 3) % 3;
    const cached = this.glassTowers.get(key);
    if (cached) return cached;

    const palettes = [
      {
        glassTop: '#243447',
        glassMid: '#182433',
        glassBot: '#101822',
        mullion: '#1e232a',
        spandrel: '#1a2028',
        sheenTint: 'rgba(110, 158, 206, 0.16)'
      },
      {
        glassTop: '#2f2c29',
        glassMid: '#211e1c',
        glassBot: '#151312',
        mullion: '#3a322c',
        spandrel: '#25211e',
        sheenTint: 'rgba(190, 152, 112, 0.14)'
      },
      {
        glassTop: '#27303c',
        glassMid: '#1a212b',
        glassBot: '#11161e',
        mullion: '#222831',
        spandrel: '#1d222a',
        sheenTint: 'rgba(128, 168, 210, 0.14)'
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
    rCtx.fillStyle = '#787878';
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    const storefrontTop = 892;
    const cols = 8;
    const rows = 16;
    const cellW = size / cols;
    const cellH = storefrontTop / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;
      // Dark architectural spandrel slab band
      aCtx.fillStyle = p.spandrel;
      aCtx.fillRect(0, y0, size, 14);
      hCtx.fillStyle = '#bcbcbc';
      hCtx.fillRect(0, y0, size, 14);
      rCtx.fillStyle = '#848484';
      rCtx.fillRect(0, y0, size, 14);

      for (let c = 0; c < cols; c++) {
        const x0 = c * cellW;
        const px = x0 + 6;
        const py = y0 + 14;
        const pw = cellW - 12;
        const ph = cellH - 18;

        // Per-pane dark reflective architectural glass
        const gGrad = aCtx.createLinearGradient(px, py, px + pw, py + ph);
        gGrad.addColorStop(0, p.glassTop);
        gGrad.addColorStop(0.55, p.glassMid);
        gGrad.addColorStop(1, p.glassBot);
        aCtx.fillStyle = gGrad;
        aCtx.fillRect(px, py, pw, ph);

        // Interior depth & blinds behind dark glass
        const interiorRoll = rand();
        if (interiorRoll > 0.42) {
          aCtx.fillStyle = 'rgba(6, 9, 14, 0.38)';
          const blindH = ph * (0.22 + rand() * 0.45);
          aCtx.fillRect(px, py, pw, blindH);
        }
        if (interiorRoll > 0.78) {
          // Subtle warm office light strip visible in select rooms
          aCtx.fillStyle = 'rgba(255, 207, 135, 0.34)';
          aCtx.fillRect(px + 10, py + 7, pw - 20, 5);
          eCtx.fillStyle = 'rgba(255, 207, 135, 0.42)';
          eCtx.fillRect(px + 10, py + 7, pw - 20, 6);
        }

        // Differentiated sky reflection diagonal sheen across alternating panes
        if (rand() > 0.4) {
          aCtx.fillStyle = p.sheenTint;
          aCtx.beginPath();
          aCtx.moveTo(px, py);
          aCtx.lineTo(px + pw * 0.85, py);
          aCtx.lineTo(px + pw * 0.25, py + ph);
          aCtx.lineTo(px, py + ph);
          aCtx.closePath();
          aCtx.fill();
        }

        // Recessed glass height + differentiated low roughness (0.06 to 0.16)
        hCtx.fillStyle = '#444444';
        hCtx.fillRect(px, py, pw, ph);

        const paneRough = 15 + ((rand() * 26) | 0);
        rCtx.fillStyle = `rgb(${paneRough},${paneRough},${paneRough})`;
        rCtx.fillRect(px, py, pw, ph);
      }
    }

    // Proud dark anodized vertical mullions
    for (let c = 0; c <= cols; c++) {
      const mx = Math.min(size - 9, c * cellW - 4);
      aCtx.fillStyle = p.mullion;
      aCtx.fillRect(Math.max(0, mx), 0, 9, storefrontTop);
      hCtx.fillStyle = '#e8e8e8';
      hCtx.fillRect(Math.max(0, mx), 0, 9, storefrontTop);
      rCtx.fillStyle = '#686868';
      rCtx.fillRect(Math.max(0, mx), 0, 9, storefrontTop);
    }

    // Street-level commercial storefront band (warm illuminated #ffcf87 vitrinas)
    aCtx.fillStyle = '#181c22';
    aCtx.fillRect(0, storefrontTop, size, size - storefrontTop);
    hCtx.fillStyle = '#b4b4b4';
    hCtx.fillRect(0, storefrontTop, size, size - storefrontTop);
    rCtx.fillStyle = '#5c5c5c';
    rCtx.fillRect(0, storefrontTop, size, size - storefrontTop);

    // Dark canopy fascia beam separating upper tower from retail frontage
    aCtx.fillStyle = '#101318';
    aCtx.fillRect(0, storefrontTop, size, 16);
    hCtx.fillStyle = '#f0f0f0';
    hCtx.fillRect(0, storefrontTop, size, 16);

    const shopCols = 4;
    const shopW = size / shopCols;
    for (let s = 0; s < shopCols; s++) {
      const sx = s * shopW + 18;
      const sy = storefrontTop + 22;
      const sw = shopW - 36;
      const sh = size - sy - 14;

      // Warm illuminated storefront window (#ffcf87)
      const shopGrad = aCtx.createLinearGradient(sx, sy, sx, sy + sh);
      shopGrad.addColorStop(0.0, '#ffcf87');
      shopGrad.addColorStop(0.55, '#d99e4e');
      shopGrad.addColorStop(1.0, '#6e4a20');
      aCtx.fillStyle = shopGrad;
      aCtx.fillRect(sx, sy, sw, sh);

      const emGrad = eCtx.createLinearGradient(sx, sy, sx, sy + sh);
      emGrad.addColorStop(0.0, '#ffcf87');
      emGrad.addColorStop(0.65, '#c98e3e');
      emGrad.addColorStop(1.0, '#5a3a14');
      eCtx.fillStyle = emGrad;
      eCtx.fillRect(sx, sy, sw, sh);

      // Subtle interior display silhouettes & vertical glass mullions
      aCtx.fillStyle = '#1a1e24';
      eCtx.fillStyle = '#000000';
      aCtx.fillRect(sx + sw * 0.48, sy, 6, sh);
      eCtx.fillRect(sx + sw * 0.48, sy, 6, sh);

      aCtx.fillStyle = 'rgba(20, 16, 12, 0.35)';
      aCtx.fillRect(sx + 14, sy + sh * 0.62, sw * 0.28, sh * 0.38);

      hCtx.fillStyle = '#383838';
      hCtx.fillRect(sx, sy, sw, sh);
      rCtx.fillStyle = '#141414';
      rCtx.fillRect(sx, sy, sw, sh);
    }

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
   * d) Dark architectural brick/brownstone & weathered graphite-bronze stone facade
   *    (1024x1024) with recessed dark windows and warm street-level commercial vitrinas (#ffcf87).
   */
  public getClassicBuildingPbr(variant: number): PbrTextureSet {
    const key = ((variant % 2) + 2) % 2;
    const cached = this.classicBuildings.get(key);
    if (cached) return cached;

    const isBrick = key === 0;
    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(size, size);
    const rand = makeRng(3319 + key * 491);

    // Dark brownstone-brick (#4c3229) or dark weathered graphite-bronze stone (#423e3a)
    aCtx.fillStyle = isBrick ? '#4c3229' : '#423e3a';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#9e9e9e';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = isBrick ? '#d4d4d4' : '#c6c6c6';
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    const storefrontTop = 888;

    if (isBrick) {
      // Dark urban brownstone / soot-aged brick courses
      const brickH = 14;
      const brickW = 44;
      for (let y = 0; y < storefrontTop; y += brickH) {
        const offset = ((y / brickH) % 2) * (brickW / 2);
        for (let x = -brickW; x < size + brickW; x += brickW) {
          const v = (rand() - 0.5) * 20;
          const r = Math.min(255, Math.max(0, 78 + v));
          const g = Math.min(255, Math.max(0, 50 + v * 0.65));
          const b = Math.min(255, Math.max(0, 41 + v * 0.5));
          aCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          aCtx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);

          const hv = 148 + ((rand() * 34) | 0);
          hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
          hCtx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);
        }
        // Dark weathered mortar line
        aCtx.fillStyle = 'rgba(26, 22, 20, 0.58)';
        aCtx.fillRect(0, y, size, 2);
        hCtx.fillStyle = '#505050';
        hCtx.fillRect(0, y, size, 2);
      }
    } else {
      // Dark warm stone / bronze-granite architectural panels
      for (let i = 0; i < 9000; i++) {
        const x = (rand() * size) | 0;
        const y = (rand() * storefrontTop) | 0;
        aCtx.fillStyle = rand() > 0.5 ? 'rgba(110,100,88,0.14)' : 'rgba(18,16,14,0.22)';
        aCtx.fillRect(x, y, 3, 3);
      }
      for (let y = 0; y < storefrontTop; y += 56) {
        aCtx.fillStyle = 'rgba(16, 14, 12, 0.55)';
        aCtx.fillRect(0, y, size, 3);
        hCtx.fillStyle = '#4e4e4e';
        hCtx.fillRect(0, y, size, 3);
      }
      for (let x = 0; x < size; x += 128) {
        aCtx.fillStyle = 'rgba(16, 14, 12, 0.42)';
        aCtx.fillRect(x, 0, 3, storefrontTop);
        hCtx.fillStyle = '#565656';
        hCtx.fillRect(x, 0, 3, storefrontTop);
      }
    }

    // Recessed windows + dark architectural sills & bronze/graphite cornices
    const cols = 6;
    const rows = 11;
    const cellW = size / cols;
    const cellH = storefrontTop / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;

      // Dark carved cornice ledge every 2 floors
      if (r % 2 === 0) {
        aCtx.fillStyle = isBrick ? '#3a322c' : '#2d2b29';
        aCtx.fillRect(0, y0, size, 12);
        aCtx.fillStyle = 'rgba(10, 10, 12, 0.55)';
        aCtx.fillRect(0, y0 + 12, size, 7);

        hCtx.fillStyle = '#ececec';
        hCtx.fillRect(0, y0, size, 12);
        hCtx.fillStyle = '#383838';
        hCtx.fillRect(0, y0 + 12, size, 6);
      }

      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 26;
        const wy = y0 + 18;
        const ww = cellW - 52;
        const wh = cellH - 30;

        // Deep dark frame reveal (#1e232a / #3a322c)
        aCtx.fillStyle = isBrick ? '#26201c' : '#1e232a';
        aCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        hCtx.fillStyle = '#181818';
        hCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

        // Dark reflective window glass
        const winGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        winGrad.addColorStop(0, '#1d2b3b');
        winGrad.addColorStop(0.45, '#101822');
        winGrad.addColorStop(1, '#090d12');
        aCtx.fillStyle = winGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Occasional warm interior apartment lamp glow
        if (rand() > 0.78) {
          aCtx.fillStyle = 'rgba(255, 207, 135, 0.34)';
          aCtx.fillRect(wx + 6, wy + wh * 0.35, ww - 12, wh * 0.55);
          eCtx.fillStyle = 'rgba(255, 207, 135, 0.45)';
          eCtx.fillRect(wx + 6, wy + wh * 0.35, ww - 12, wh * 0.55);
        }

        // Dark metal mullion cross
        aCtx.fillStyle = '#242932';
        aCtx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
        aCtx.fillRect(wx, wy + wh * 0.48, ww, 4);

        // Low glass roughness for controlled sky reflections
        rCtx.fillStyle = '#161616';
        rCtx.fillRect(wx, wy, ww, wh);

        // Dark weathered stone sill
        aCtx.fillStyle = isBrick ? '#3d3530' : '#353230';
        aCtx.fillRect(wx - 10, wy + wh + 2, ww + 20, 8);
        hCtx.fillStyle = '#ebebeb';
        hCtx.fillRect(wx - 10, wy + wh + 2, ww + 20, 8);
      }
    }

    // Street-level commercial vitrinas (#ffcf87) framed in dark cast-iron/bronze
    aCtx.fillStyle = isBrick ? '#261f1c' : '#1e232a';
    aCtx.fillRect(0, storefrontTop, size, size - storefrontTop);
    hCtx.fillStyle = '#b4b4b4';
    hCtx.fillRect(0, storefrontTop, size, size - storefrontTop);
    rCtx.fillStyle = '#606060';
    rCtx.fillRect(0, storefrontTop, size, size - storefrontTop);

    // Cornice above ground-floor shops
    aCtx.fillStyle = '#161412';
    aCtx.fillRect(0, storefrontTop, size, 14);
    hCtx.fillStyle = '#f2f2f2';
    hCtx.fillRect(0, storefrontTop, size, 14);

    const shopCols = 4;
    const shopW = size / shopCols;
    for (let s = 0; s < shopCols; s++) {
      const sx = s * shopW + 20;
      const sy = storefrontTop + 22;
      const sw = shopW - 40;
      const sh = size - sy - 14;

      const shopGrad = aCtx.createLinearGradient(sx, sy, sx, sy + sh);
      shopGrad.addColorStop(0.0, '#ffcf87');
      shopGrad.addColorStop(0.58, '#d49546');
      shopGrad.addColorStop(1.0, '#5e3c16');
      aCtx.fillStyle = shopGrad;
      aCtx.fillRect(sx, sy, sw, sh);

      const emGrad = eCtx.createLinearGradient(sx, sy, sx, sy + sh);
      emGrad.addColorStop(0.0, '#ffcf87');
      emGrad.addColorStop(0.62, '#c8883a');
      emGrad.addColorStop(1.0, '#4f3210');
      eCtx.fillStyle = emGrad;
      eCtx.fillRect(sx, sy, sw, sh);

      // Dark cast-iron window frame dividers
      aCtx.fillStyle = '#1c1a18';
      eCtx.fillStyle = '#000000';
      aCtx.fillRect(sx + sw * 0.34, sy, 5, sh);
      eCtx.fillRect(sx + sw * 0.34, sy, 5, sh);
      aCtx.fillRect(sx + sw * 0.68, sy, 5, sh);
      eCtx.fillRect(sx + sw * 0.68, sy, 5, sh);

      hCtx.fillStyle = '#363636';
      hCtx.fillRect(sx, sy, sw, sh);
      rCtx.fillStyle = '#141414';
      rCtx.fillRect(sx, sy, sw, sh);
    }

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
        // VISCA EL BARÇA, ROOFTOP SURFERS, FORÇA BARÇA
        ctx.fillStyle = def.accentA;
        ctx.font = '900 38px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(def.sub, w / 2, 134, w - 120);

        ctx.save();
        ctx.font = '900 100px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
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
    this.hazardBarriers.clear();
    this.billboards.clear();
    this.hoodies.clear();
    this.trainDestinations.clear();
    this.headlightGlowTex = undefined;
  }
}
