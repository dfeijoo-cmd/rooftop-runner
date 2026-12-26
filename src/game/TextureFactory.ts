import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

export interface BillboardTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const BILLBOARD_DEFS = [
  {
    title: "KAKA'S EDITION",
    sub: 'ROOFTOP SURFERS · SPECIAL',
    accentA: '#f5b82e',
    accentB: '#e63917',
    bgA: '#0b0508',
    bgB: '#220810'
  },
  {
    title: 'RUN THE ROOFTOPS',
    sub: 'ENDLESS SKYLINE PARKOUR',
    accentA: '#22b8e6',
    accentB: '#e59f1f',
    bgA: '#050e1a',
    bgB: '#0c2038'
  },
  {
    title: 'MIDNIGHT FESTIVAL',
    sub: 'LIVE CITY ARENA · 2026',
    accentA: '#e85574',
    accentB: '#d98416',
    bgA: '#0f0717',
    bgB: '#250b24'
  },
  {
    title: 'METRO 2026',
    sub: 'HIGH-SPEED ELEVATED EXPRESS',
    accentA: '#1cbcd4',
    accentB: '#c8d6e5',
    bgA: '#051017',
    bgB: '#0a2230'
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

export class TextureFactory {
  public readonly maxAnisotropy: number;

  private readonly trackedTextures: THREE.CanvasTexture[] = [];
  private viaductConcrete?: PbrTextureSet;
  private trainSide?: PbrTextureSet;
  private trainFront?: PbrTextureSet;
  private trainRoof?: PbrTextureSet;
  private hvacGrille?: PbrTextureSet;
  private avenueAsphalt?: PbrTextureSet;
  private readonly glassTowers = new Map<number, PbrTextureSet>();
  private readonly classicBuildings = new Map<number, PbrTextureSet>();
  private readonly hazardBarriers = new Map<'yellow' | 'red', PbrTextureSet>();
  private readonly billboards = new Map<number, BillboardTextureSet>();

  constructor(maxAnisotropy = 16) {
    this.maxAnisotropy = Math.min(Math.max(1, maxAnisotropy), 16);
  }

  public static fromRenderer(renderer: THREE.WebGLRenderer): TextureFactory {
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
    return new TextureFactory(maxAniso);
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

    // Deep industrial transit livery stripe (slate-steel blue & amber-ochre)
    const stripeGrad = aCtx.createLinearGradient(0, 610, 0, 686);
    stripeGrad.addColorStop(0, '#174263');
    stripeGrad.addColorStop(0.5, '#1e547d');
    stripeGrad.addColorStop(1, '#12334d');
    aCtx.fillStyle = stripeGrad;
    aCtx.fillRect(0, 608, w, 74);

    aCtx.fillStyle = '#b56c12';
    aCtx.fillRect(0, 686, w, 24);
    aCtx.fillStyle = '#6c7785';
    aCtx.fillRect(0, 682, w, 4);

    rCtx.fillStyle = '#404040';
    rCtx.fillRect(0, 608, w, 102);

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

      // Door polarized window (#0b0f14, roughness 0.08 -> #141414)
      aCtx.fillStyle = '#0b0f14';
      aCtx.fillRect(dx + 12, 206, dw - 24, 304);
      hCtx.fillStyle = '#383838';
      hCtx.fillRect(dx + 12, 206, dw - 24, 304);
      rCtx.fillStyle = '#141414';
      rCtx.fillRect(dx + 12, 206, dw - 24, 304);

      // Subtle door LED indicator
      eCtx.fillStyle = '#229ec9';
      eCtx.fillRect(dx + dw / 2 - 7, 154, 14, 8);

      // Two wide panoramic passenger windows per bay
      for (let wp = 0; wp < 2; wp++) {
        const wx = bx + 104 + wp * 72;
        const wy = 198;
        const ww = 62;
        const wh = 336;

        // Dark rubber frame
        aCtx.fillStyle = '#070a0e';
        aCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        hCtx.fillStyle = '#262626';
        hCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        rCtx.fillStyle = '#c4c4c4';
        rCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

        // Almost-black reflective glass (#0b0f14)
        const glassGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        glassGrad.addColorStop(0.0, '#101720');
        glassGrad.addColorStop(0.45, '#0b0f14');
        glassGrad.addColorStop(1.0, '#070a0e');
        aCtx.fillStyle = glassGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Very subtle cool sky diagonal sheen
        aCtx.fillStyle = 'rgba(130, 175, 220, 0.09)';
        aCtx.beginPath();
        aCtx.moveTo(wx, wy);
        aCtx.lineTo(wx + ww * 0.48, wy);
        aCtx.lineTo(wx + ww * 0.1, wy + wh);
        aCtx.lineTo(wx, wy + wh);
        aCtx.closePath();
        aCtx.fill();

        // Low roughness (0.08 -> 20) to reflect clean blue sky
        rCtx.fillStyle = '#141414';
        rCtx.fillRect(wx, wy, ww, wh);

        // Controlled warm interior cabin light visible in select windows
        if ((i + wp) % 2 === 0) {
          const cabGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          cabGrad.addColorStop(0, '#c99752');
          cabGrad.addColorStop(0.35, '#473116');
          cabGrad.addColorStop(1, '#120c06');
          eCtx.fillStyle = cabGrad;
          eCtx.fillRect(wx + 5, wy + 10, ww - 10, wh - 28);
        }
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
      ctx.font = '900 66px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('METRO 2026', 512, 145);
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

    // Deep industrial transit stripe across nose
    aCtx.fillStyle = '#1a4c70';
    aCtx.fillRect(0, 620, size, 66);
    aCtx.fillStyle = '#b56c12';
    aCtx.fillRect(0, 690, size, 24);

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

    // Dark gunmetal base (#353c45)
    aCtx.fillStyle = '#353c45';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#626262';
    rCtx.fillRect(0, 0, size, size);

    // Fine lengthwise gunmetal steel corrugations
    for (let x = 0; x < size; x += 24) {
      aCtx.fillStyle = 'rgba(116, 128, 144, 0.22)';
      aCtx.fillRect(x, 0, 9, size);
      aCtx.fillStyle = 'rgba(10, 13, 18, 0.44)';
      aCtx.fillRect(x + 10, 0, 10, size);

      hCtx.fillStyle = '#d4d4d4';
      hCtx.fillRect(x, 0, 10, size);
      hCtx.fillStyle = '#323232';
      hCtx.fillRect(x + 10, 0, 10, size);
    }

    // Dark urban soot & grime streaks running lengthwise
    for (let i = 0; i < 140; i++) {
      const gx = rand() * size;
      const gw = 6 + rand() * 28;
      aCtx.fillStyle = `rgba(12, 14, 18, ${0.08 + rand() * 0.16})`;
      aCtx.fillRect(gx, 0, gw, size);
      rCtx.fillStyle = `rgba(148, 148, 148, ${0.12 + rand() * 0.18})`;
      rCtx.fillRect(gx, 0, gw, size);
    }

    // Matte dark charcoal non-slip center runner walkway
    aCtx.fillStyle = '#22272f';
    aCtx.fillRect(360, 0, 304, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(360, 0, 304, size);

    // Subtle tread stippling on walkway
    for (let i = 0; i < 4200; i++) {
      const x = 364 + ((rand() * 296) | 0);
      const y = (rand() * size) | 0;
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(72,80,92,0.22)' : 'rgba(8,10,14,0.28)';
      aCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = rand() > 0.5 ? '#a8a8a8' : '#585858';
      hCtx.fillRect(x, y, 2, 2);
    }

    // Transverse riveted panel seams with grime pooling
    for (let y = 0; y < size; y += 256) {
      aCtx.fillStyle = 'rgba(8, 10, 14, 0.78)';
      aCtx.fillRect(0, y, size, 7);
      aCtx.fillStyle = 'rgba(14, 16, 20, 0.32)';
      aCtx.fillRect(0, y + 7, size, 16);
      hCtx.fillStyle = '#181818';
      hCtx.fillRect(0, y, size, 7);
      rCtx.fillStyle = '#c8c8c8';
      rCtx.fillRect(0, y, size, 16);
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
   * e) High-contrast 1024x512 LED billboards with deep saturated dark backgrounds
   *    and sharp legible typography (no white backgrounds that saturate Bloom).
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

    const drawScreen = (ctx: CanvasRenderingContext2D, isEmissive: boolean) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, isEmissive ? '#050408' : def.bgA);
      grad.addColorStop(1, isEmissive ? '#0d0914' : def.bgB);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Saturated diagonal kinetic accent slash
      const slashGrad = ctx.createLinearGradient(560, 0, w, h);
      slashGrad.addColorStop(0, def.accentA);
      slashGrad.addColorStop(1, def.accentB);
      ctx.save();
      ctx.globalAlpha = isEmissive ? 0.24 : 0.18;
      ctx.fillStyle = slashGrad;
      ctx.beginPath();
      ctx.moveTo(690, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(860, h);
      ctx.lineTo(540, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Crisp outer neon border
      const borderGrad = ctx.createLinearGradient(0, 0, w, h);
      borderGrad.addColorStop(0, def.accentA);
      borderGrad.addColorStop(1, def.accentB);
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = 14;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Subtitle text
      ctx.fillStyle = def.accentA;
      ctx.font = '800 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.sub, w / 2, 134, w - 120);

      // Sharp headline with controlled glow (never saturating Bloom into white)
      ctx.save();
      ctx.font = '900 104px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.shadowColor = def.accentB;
      ctx.shadowBlur = isEmissive ? 12 : 6;
      if (key === 0) {
        const textGrad = ctx.createLinearGradient(0, 210, 0, 330);
        textGrad.addColorStop(0, '#ffe082');
        textGrad.addColorStop(0.5, '#f5b01e');
        textGrad.addColorStop(1, '#e03914');
        ctx.fillStyle = textGrad;
      } else {
        ctx.fillStyle = '#d9e6f7';
      }
      ctx.fillText(def.title, w / 2, 272, w - 110);
      ctx.restore();

      // Bottom accent bar
      ctx.fillStyle = borderGrad;
      ctx.fillRect(282, 374, 460, 14);

      // Subtle LED dot-matrix horizontal scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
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

  public dispose(): void {
    for (const tex of this.trackedTextures) {
      tex.dispose();
    }
    this.trackedTextures.length = 0;
    this.viaductConcrete = undefined;
    this.trainSide = undefined;
    this.trainFront = undefined;
    this.trainRoof = undefined;
    this.hvacGrille = undefined;
    this.avenueAsphalt = undefined;
    this.glassTowers.clear();
    this.classicBuildings.clear();
    this.hazardBarriers.clear();
    this.billboards.clear();
  }
}
