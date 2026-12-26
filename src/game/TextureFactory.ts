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
    accentA: '#ffd54f',
    accentB: '#ff3d00',
    bgA: '#1a090d',
    bgB: '#3a0d16'
  },
  {
    title: 'RUN THE ROOFTOPS',
    sub: 'ENDLESS SKYLINE PARKOUR',
    accentA: '#38bdf8',
    accentB: '#fbbf24',
    bgA: '#08182b',
    bgB: '#123154'
  },
  {
    title: 'MIDNIGHT FESTIVAL',
    sub: 'LIVE CITY ARENA · 2026',
    accentA: '#fb7185',
    accentB: '#f59e0b',
    bgA: '#1b0d26',
    bgB: '#3b1138'
  },
  {
    title: 'METRO 2026',
    sub: 'HIGH-SPEED ELEVATED EXPRESS',
    accentA: '#22d3ee',
    accentB: '#f8fafc',
    bgA: '#071b24',
    bgB: '#0f3647'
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
   * a) Viaduct concrete & ballast deck (1024x1024): fine aggregate grain,
   *    expansion joints, and subtle worn-path sheen.
   */
  public getViaductConcrete(): PbrTextureSet {
    if (this.viaductConcrete) return this.viaductConcrete;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(104729);

    // Base sunlit architectural concrete tone
    aCtx.fillStyle = '#737982';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d4'; // ~0.83 roughness
    rCtx.fillRect(0, 0, size, size);

    // Subtle concrete slab tonal variation
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 18 + rand() * 72;
      const shade = rand() > 0.5 ? 'rgba(255,248,238,0.032)' : 'rgba(24,28,36,0.045)';
      aCtx.fillStyle = shade;
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();

      hCtx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.04)' : 'rgba(40,40,40,0.04)';
      hCtx.beginPath();
      hCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      hCtx.fill();
    }

    // Track ballast strips under the 3 lanes
    const laneCenters = [size * 0.21, size * 0.5, size * 0.79];
    for (const cx of laneCenters) {
      const bw = 188;
      aCtx.fillStyle = 'rgba(54, 58, 66, 0.36)';
      aCtx.fillRect(cx - bw / 2, 0, bw, size);

      // Subtle wear sheen along runner / rail corridor
      const wearGrad = rCtx.createLinearGradient(cx - 56, 0, cx + 56, 0);
      wearGrad.addColorStop(0, 'rgba(220,220,220,0)');
      wearGrad.addColorStop(0.5, 'rgba(130,130,130,0.65)');
      wearGrad.addColorStop(1, 'rgba(220,220,220,0)');
      rCtx.fillStyle = wearGrad;
      rCtx.fillRect(cx - 56, 0, 112, size);
    }

    // Fine concrete & gravel aggregate speckles
    for (let i = 0; i < 18000; i++) {
      const x = (rand() * size) | 0;
      const y = (rand() * size) | 0;
      const w = 1 + ((rand() * 3) | 0);
      const h = 1 + ((rand() * 3) | 0);
      const v = rand();
      if (v > 0.6) {
        aCtx.fillStyle = 'rgba(235, 232, 224, 0.14)';
        hCtx.fillStyle = 'rgba(215, 215, 215, 0.24)';
      } else if (v > 0.25) {
        aCtx.fillStyle = 'rgba(38, 42, 48, 0.17)';
        hCtx.fillStyle = 'rgba(55, 55, 55, 0.24)';
      } else {
        aCtx.fillStyle = 'rgba(108, 96, 84, 0.15)';
        hCtx.fillStyle = 'rgba(155, 155, 155, 0.2)';
      }
      aCtx.fillRect(x, y, w, h);
      hCtx.fillRect(x, y, w, h);
    }

    // Concrete expansion joints (horizontal & longitudinal)
    for (let y = 0; y < size; y += 256) {
      aCtx.fillStyle = 'rgba(24, 28, 34, 0.65)';
      aCtx.fillRect(0, y, size, 5);
      aCtx.fillStyle = 'rgba(225, 228, 234, 0.22)';
      aCtx.fillRect(0, y + 5, size, 3);

      hCtx.fillStyle = '#181818';
      hCtx.fillRect(0, y, size, 6);
      hCtx.fillStyle = '#c8c8c8';
      hCtx.fillRect(0, y + 6, size, 3);

      rCtx.fillStyle = '#f4f4f4';
      rCtx.fillRect(0, y, size, 6);
    }

    for (const gx of [340, 684]) {
      aCtx.fillStyle = 'rgba(28, 32, 38, 0.45)';
      aCtx.fillRect(gx, 0, 4, size);
      hCtx.fillStyle = '#2a2a2a';
      hCtx.fillRect(gx, 0, 4, size);
    }

    this.viaductConcrete = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 3),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        2.8,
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
   * b) Brushed stainless steel train side (1024x1024): metal panels, rivets,
   *    dark polarized low-roughness windows, metallic accent stripes.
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

    // Base brushed stainless metallic albedo
    const bodyGrad = aCtx.createLinearGradient(0, 0, 0, h);
    bodyGrad.addColorStop(0.0, '#dce4ee');
    bodyGrad.addColorStop(0.18, '#c5d0dc');
    bodyGrad.addColorStop(0.55, '#aebbc9');
    bodyGrad.addColorStop(0.84, '#7d8a9a');
    bodyGrad.addColorStop(1.0, '#4c5664');
    aCtx.fillStyle = bodyGrad;
    aCtx.fillRect(0, 0, w, h);

    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = '#484848'; // brushed metal ~0.28 base roughness
    rCtx.fillRect(0, 0, w, h);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, w, h);

    // Horizontal brushed metal micro-grain
    for (let y = 0; y < h; y += 2) {
      const alpha = 0.025 + rand() * 0.04;
      const bright = rand() > 0.5;
      aCtx.fillStyle = bright ? `rgba(255,255,255,${alpha})` : `rgba(20,30,45,${alpha})`;
      aCtx.fillRect(0, y, w, 1);

      hCtx.fillStyle = bright ? 'rgba(165,165,165,0.22)' : 'rgba(98,98,98,0.22)';
      hCtx.fillRect(0, y, w, 1);

      rCtx.fillStyle = bright ? 'rgba(60,60,60,0.25)' : 'rgba(92,92,92,0.25)';
      rCtx.fillRect(0, y, w, 1);
    }

    // Lower ribbed stainless steel skirt corrugations
    for (let y = 735; y < 940; y += 22) {
      aCtx.fillStyle = 'rgba(255,255,255,0.16)';
      aCtx.fillRect(0, y, w, 6);
      aCtx.fillStyle = 'rgba(15,23,42,0.28)';
      aCtx.fillRect(0, y + 6, w, 6);

      hCtx.fillStyle = '#c8c8c8';
      hCtx.fillRect(0, y, w, 8);
      hCtx.fillStyle = '#424242';
      hCtx.fillRect(0, y + 8, w, 8);
    }

    // Metallic livery stripes (electric cobalt & sunset gold-orange)
    const stripeGrad = aCtx.createLinearGradient(0, 610, 0, 690);
    stripeGrad.addColorStop(0, '#0284c7');
    stripeGrad.addColorStop(0.5, '#0ea5e9');
    stripeGrad.addColorStop(1, '#0369a1');
    aCtx.fillStyle = stripeGrad;
    aCtx.fillRect(0, 608, w, 74);

    aCtx.fillStyle = '#f59e0b';
    aCtx.fillRect(0, 686, w, 28);
    aCtx.fillStyle = '#fef3c7';
    aCtx.fillRect(0, 682, w, 5);

    rCtx.fillStyle = '#2e2e2e'; // glossy metallic paint stripe
    rCtx.fillRect(0, 608, w, 106);

    // Upper dark window fascia band
    aCtx.fillStyle = '#1b2432';
    aCtx.fillRect(0, 172, w, 392);
    rCtx.fillStyle = '#242424';
    rCtx.fillRect(0, 172, w, 392);

    // 4 carriage bays: doors, panoramic polarized windows, panel seams & rivets
    for (let i = 0; i < 4; i++) {
      const bx = i * 256;

      // Vertical steel panel seam
      aCtx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      aCtx.fillRect(bx, 0, 4, h);
      hCtx.fillStyle = '#222222';
      hCtx.fillRect(bx, 0, 4, h);

      // Rivet lines flanking panel seam
      for (let ry = 40; ry < h - 40; ry += 42) {
        for (const rx of [bx + 12, bx + 244]) {
          aCtx.fillStyle = 'rgba(240, 246, 255, 0.45)';
          aCtx.beginPath();
          aCtx.arc(rx, ry, 3.2, 0, Math.PI * 2);
          aCtx.fill();

          hCtx.fillStyle = '#e8e8e8';
          hCtx.beginPath();
          hCtx.arc(rx, ry, 3.8, 0, Math.PI * 2);
          hCtx.fill();
        }
      }

      // Sliding double door recess
      const dx = bx + 22;
      const dw = 68;
      aCtx.strokeStyle = '#0f172a';
      aCtx.lineWidth = 6;
      aCtx.strokeRect(dx, 136, dw, 810);
      hCtx.strokeStyle = '#202020';
      hCtx.lineWidth = 8;
      hCtx.strokeRect(dx, 136, dw, 810);
      rCtx.strokeStyle = '#d0d0d0'; // matte rubber gasket
      rCtx.lineWidth = 8;
      rCtx.strokeRect(dx, 136, dw, 810);

      // Door polarized window
      aCtx.fillStyle = '#0b1422';
      aCtx.fillRect(dx + 12, 206, dw - 24, 304);
      hCtx.fillStyle = '#404040';
      hCtx.fillRect(dx + 12, 206, dw - 24, 304);
      rCtx.fillStyle = '#0f0f0f'; // mirror-smooth glass (~0.06)
      rCtx.fillRect(dx + 12, 206, dw - 24, 304);

      // Subtle door LED status light
      eCtx.fillStyle = '#38bdf8';
      eCtx.fillRect(dx + dw / 2 - 8, 154, 16, 10);

      // Two wide panoramic passenger windows per bay
      for (let wp = 0; wp < 2; wp++) {
        const wx = bx + 104 + wp * 72;
        const wy = 198;
        const ww = 62;
        const wh = 336;

        // Rubber frame
        aCtx.fillStyle = '#0b111b';
        aCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        hCtx.fillStyle = '#303030';
        hCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        rCtx.fillStyle = '#c8c8c8';
        rCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

        // Dark polarized glass with subtle golden-hour reflection gradient
        const glassGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        glassGrad.addColorStop(0.0, '#182b42');
        glassGrad.addColorStop(0.35, '#0d1828');
        glassGrad.addColorStop(0.7, '#1b283b');
        glassGrad.addColorStop(1.0, '#2c2732');
        aCtx.fillStyle = glassGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Diagonal specular highlight tint
        aCtx.fillStyle = 'rgba(255, 228, 185, 0.14)';
        aCtx.beginPath();
        aCtx.moveTo(wx, wy);
        aCtx.lineTo(wx + ww * 0.55, wy);
        aCtx.lineTo(wx + ww * 0.12, wy + wh);
        aCtx.lineTo(wx, wy + wh);
        aCtx.closePath();
        aCtx.fill();

        // Low roughness for crisp HDR PMREM reflection on glass
        rCtx.fillStyle = '#101010';
        rCtx.fillRect(wx, wy, ww, wh);

        // Soft warm cabin interior lighting visible in select windows
        if ((i + wp) % 2 === 0) {
          const cabGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          cabGrad.addColorStop(0, '#ffd89a');
          cabGrad.addColorStop(0.35, '#664820');
          cabGrad.addColorStop(1, '#181108');
          eCtx.fillStyle = cabGrad;
          eCtx.fillRect(wx + 4, wy + 8, ww - 8, wh - 24);
        }
      }
    }

    // Horizontal trim rivet rail along roof & belly
    for (const ty of [78, 578, 956]) {
      aCtx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      aCtx.fillRect(0, ty, w, 6);
      hCtx.fillStyle = '#282828';
      hCtx.fillRect(0, ty, w, 6);
    }

    this.trainSide = {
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
    return this.trainSide;
  }

  /**
   * Train aerodynamic front face PBR (1024x1024) with LED matrix, dark
   * panoramic windshield, brushed stainless panels & lower vent grille.
   */
  public getTrainFrontPbr(): PbrTextureSet {
    if (this.trainFront) return this.trainFront;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const { canvas: emissiveC, ctx: eCtx } = createCanvas(size, size);

    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#cfd9e5');
    grad.addColorStop(0.5, '#99a8b9');
    grad.addColorStop(1, '#4c5868');
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#404040';
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    // Top LED destination board housing
    aCtx.fillStyle = '#090e16';
    aCtx.fillRect(152, 84, 720, 118);
    hCtx.fillStyle = '#383838';
    hCtx.fillRect(152, 84, 720, 118);
    rCtx.fillStyle = '#181818';
    rCtx.fillRect(152, 84, 720, 118);

    // Bright amber LED matrix text (triggers subtle bloom via emissiveMap)
    const drawLedText = (ctx: CanvasRenderingContext2D, color: string) => {
      ctx.fillStyle = color;
      ctx.font = '900 66px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('METRO 2026', 512, 145);
    };
    drawLedText(aCtx, '#ffcf56');
    drawLedText(eCtx, '#ffbe2e');

    // Deep panoramic dark windshield recess
    aCtx.fillStyle = '#0a121f';
    aCtx.fillRect(96, 238, 832, 344);
    hCtx.fillStyle = '#303030';
    hCtx.fillRect(96, 238, 832, 344);
    rCtx.fillStyle = '#0c0c0c'; // ultra-reflective glass
    rCtx.fillRect(96, 238, 832, 344);

    // Center windshield mullion & subtle reflection sheen
    const wGrad = aCtx.createLinearGradient(110, 250, 910, 560);
    wGrad.addColorStop(0, 'rgba(255, 224, 178, 0.22)');
    wGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.08)');
    wGrad.addColorStop(1, 'rgba(15, 23, 42, 0.25)');
    aCtx.fillStyle = wGrad;
    aCtx.fillRect(112, 254, 800, 312);

    aCtx.fillStyle = '#111827';
    aCtx.fillRect(504, 248, 16, 326);
    hCtx.fillStyle = '#b4b4b4';
    hCtx.fillRect(504, 248, 16, 326);

    // Livery stripe across nose
    aCtx.fillStyle = '#0ea5e9';
    aCtx.fillRect(0, 620, size, 66);
    aCtx.fillStyle = '#f59e0b';
    aCtx.fillRect(0, 690, size, 26);

    // Headlight recess housings
    for (const hx of [210, 814]) {
      aCtx.fillStyle = '#141c28';
      aCtx.fillRect(hx - 82, 744, 164, 84);
      hCtx.fillStyle = '#303030';
      hCtx.fillRect(hx - 82, 744, 164, 84);
    }

    // Lower bumper vent louvers
    aCtx.fillStyle = '#1d2633';
    aCtx.fillRect(190, 856, 644, 118);
    hCtx.fillStyle = '#363636';
    hCtx.fillRect(190, 856, 644, 118);
    rCtx.fillStyle = '#b8b8b8';
    rCtx.fillRect(190, 856, 644, 118);

    for (let x = 218; x < 808; x += 36) {
      aCtx.fillStyle = '#0b1018';
      aCtx.fillRect(x, 876, 18, 78);
      hCtx.fillStyle = '#121212';
      hCtx.fillRect(x, 876, 18, 78);
    }

    this.trainFront = {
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
    return this.trainFront;
  }

  /**
   * Corrugated brushed aluminum train roof PBR (1024x1024).
   */
  public getTrainRoofPbr(): PbrTextureSet {
    if (this.trainRoof) return this.trainRoof;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);

    aCtx.fillStyle = '#8b96a3';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#5c5c5c';
    rCtx.fillRect(0, 0, size, size);

    // Lengthwise metallic corrugations
    for (let x = 0; x < size; x += 32) {
      aCtx.fillStyle = 'rgba(255,255,255,0.16)';
      aCtx.fillRect(x, 0, 12, size);
      aCtx.fillStyle = 'rgba(20,28,38,0.22)';
      aCtx.fillRect(x + 14, 0, 12, size);

      hCtx.fillStyle = '#d8d8d8';
      hCtx.fillRect(x, 0, 14, size);
      hCtx.fillStyle = '#383838';
      hCtx.fillRect(x + 14, 0, 14, size);
    }

    // Center non-slip runner walkway mat
    aCtx.fillStyle = '#4b5563';
    aCtx.fillRect(360, 0, 304, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(360, 0, 304, size);

    // Transverse panel seams
    for (let y = 0; y < size; y += 256) {
      aCtx.fillStyle = 'rgba(15,23,42,0.45)';
      aCtx.fillRect(0, y, size, 6);
      hCtx.fillStyle = '#1f1f1f';
      hCtx.fillRect(0, y, size, 6);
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
   * c) Curtain-wall glass tower PBR (1024x1024): metallic mullions, differentiated
   *    sky/sun reflections, subtle interior floor depth.
   */
  public getGlassTowerPbr(variant: number): PbrTextureSet {
    const key = ((variant % 3) + 3) % 3;
    const cached = this.glassTowers.get(key);
    if (cached) return cached;

    const palettes = [
      {
        glassTop: '#5b8ab5',
        glassMid: '#375d85',
        glassBot: '#293e5c',
        mullion: '#9ba8b8',
        spandrel: '#2b394c',
        warmTint: 'rgba(255, 206, 145, 0.24)'
      },
      {
        glassTop: '#6b94a6',
        glassMid: '#466c7c',
        glassBot: '#2f4552',
        mullion: '#b4a99a',
        spandrel: '#363b42',
        warmTint: 'rgba(255, 214, 158, 0.28)'
      },
      {
        glassTop: '#7ea2c4',
        glassMid: '#4c6d92',
        glassBot: '#30435c',
        mullion: '#cbd5e1',
        spandrel: '#3a4659',
        warmTint: 'rgba(255, 224, 175, 0.22)'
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
    rCtx.fillStyle = '#6e6e6e';
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    const cols = 8;
    const rows = 12;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;
      // Spandrel floor slab band
      aCtx.fillStyle = p.spandrel;
      aCtx.fillRect(0, y0, size, 22);
      hCtx.fillStyle = '#b8b8b8';
      hCtx.fillRect(0, y0, size, 22);
      rCtx.fillStyle = '#888888';
      rCtx.fillRect(0, y0, size, 22);

      for (let c = 0; c < cols; c++) {
        const x0 = c * cellW;
        const px = x0 + 7;
        const py = y0 + 22;
        const pw = cellW - 14;
        const ph = cellH - 28;

        // Per-pane subtle architectural glass variation
        const gGrad = aCtx.createLinearGradient(px, py, px + pw, py + ph);
        gGrad.addColorStop(0, p.glassTop);
        gGrad.addColorStop(0.55, p.glassMid);
        gGrad.addColorStop(1, p.glassBot);
        aCtx.fillStyle = gGrad;
        aCtx.fillRect(px, py, pw, ph);

        // Subtle interior ceiling & blinds depth visible behind glass
        const interiorRoll = rand();
        if (interiorRoll > 0.45) {
          aCtx.fillStyle = 'rgba(12, 18, 28, 0.28)';
          const blindH = ph * (0.2 + rand() * 0.45);
          aCtx.fillRect(px, py, pw, blindH);
        }
        if (interiorRoll > 0.72) {
          // Faint office ceiling light strip
          aCtx.fillStyle = 'rgba(255, 236, 198, 0.32)';
          aCtx.fillRect(px + 10, py + 8, pw - 20, 6);
          eCtx.fillStyle = 'rgba(255, 226, 174, 0.42)';
          eCtx.fillRect(px + 10, py + 8, pw - 20, 7);
        }

        // Golden hour sun reflection diagonal sheen across alternating panes
        if (rand() > 0.35) {
          aCtx.fillStyle = p.warmTint;
          aCtx.beginPath();
          aCtx.moveTo(px, py);
          aCtx.lineTo(px + pw, py);
          aCtx.lineTo(px + pw * 0.35, py + ph);
          aCtx.lineTo(px, py + ph);
          aCtx.closePath();
          aCtx.fill();
        }

        // Recessed glass pane height + mirror-low roughness
        hCtx.fillStyle = '#484848';
        hCtx.fillRect(px, py, pw, ph);

        const paneRough = 12 + ((rand() * 20) | 0); // ~0.05 to 0.12
        rCtx.fillStyle = `rgb(${paneRough},${paneRough},${paneRough})`;
        rCtx.fillRect(px, py, pw, ph);
      }
    }

    // Proud anodized vertical aluminum mullions
    for (let c = 0; c <= cols; c++) {
      const mx = Math.min(size - 10, c * cellW - 5);
      aCtx.fillStyle = p.mullion;
      aCtx.fillRect(Math.max(0, mx), 0, 10, size);
      hCtx.fillStyle = '#ebebeb';
      hCtx.fillRect(Math.max(0, mx), 0, 10, size);
      rCtx.fillStyle = '#565656';
      rCtx.fillRect(Math.max(0, mx), 0, 10, size);
    }

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 2),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.2,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        2
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        2
      ),
      emissiveMap: this.registerTexture(
        emissiveC,
        true,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        2
      )
    };
    this.glassTowers.set(key, set);
    return set;
  }

  /**
   * d) Classic warm concrete / brick building facade (1024x1024) with recessed
   *    windows, stone sills, mortar grain, and horizontal cornices.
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
    const rand = makeRng(3319 + key * 491);

    // Wall base color
    aCtx.fillStyle = isBrick ? '#9e5d47' : '#c6bcb0';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#9e9e9e';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = isBrick ? '#dedede' : '#cfcfcf';
    rCtx.fillRect(0, 0, size, size);

    if (isBrick) {
      // Running-bond brick courses
      const brickH = 16;
      const brickW = 48;
      for (let y = 0; y < size; y += brickH) {
        const offset = ((y / brickH) % 2) * (brickW / 2);
        for (let x = -brickW; x < size + brickW; x += brickW) {
          const v = (rand() - 0.5) * 26;
          const r = Math.min(255, Math.max(0, 158 + v));
          const g = Math.min(255, Math.max(0, 92 + v * 0.65));
          const b = Math.min(255, Math.max(0, 70 + v * 0.5));
          aCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          aCtx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);

          const hv = 152 + ((rand() * 34) | 0);
          hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
          hCtx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);
        }
        // Mortar horizontal line
        aCtx.fillStyle = 'rgba(218, 206, 192, 0.35)';
        aCtx.fillRect(0, y, size, 2);
        hCtx.fillStyle = '#565656';
        hCtx.fillRect(0, y, size, 2);
      }
    } else {
      // Warm architectural precast limestone/concrete panels
      for (let i = 0; i < 9000; i++) {
        const x = (rand() * size) | 0;
        const y = (rand() * size) | 0;
        aCtx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.12)' : 'rgba(60,52,44,0.12)';
        aCtx.fillRect(x, y, 3, 3);
      }
      for (let y = 0; y < size; y += 64) {
        aCtx.fillStyle = 'rgba(72, 64, 56, 0.28)';
        aCtx.fillRect(0, y, size, 3);
        hCtx.fillStyle = '#5a5a5a';
        hCtx.fillRect(0, y, size, 3);
      }
      for (let x = 0; x < size; x += 128) {
        aCtx.fillStyle = 'rgba(72, 64, 56, 0.22)';
        aCtx.fillRect(x, 0, 3, size);
        hCtx.fillStyle = '#606060';
        hCtx.fillRect(x, 0, 3, size);
      }
    }

    // Recessed windows + protruding stone sills & cornices
    const cols = 6;
    const rows = 8;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;

      // Stone cornice ledge every 2 floors
      if (r % 2 === 0) {
        aCtx.fillStyle = isBrick ? '#d6ccbf' : '#dfd7cc';
        aCtx.fillRect(0, y0, size, 16);
        aCtx.fillStyle = 'rgba(24, 20, 16, 0.28)';
        aCtx.fillRect(0, y0 + 16, size, 8);

        hCtx.fillStyle = '#f2f2f2';
        hCtx.fillRect(0, y0, size, 16);
        hCtx.fillStyle = '#404040';
        hCtx.fillRect(0, y0 + 16, size, 6);
      }

      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 30;
        const wy = y0 + 28;
        const ww = cellW - 60;
        const wh = cellH - 48;

        // Deep stone window reveal
        aCtx.fillStyle = '#2d2825';
        aCtx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
        hCtx.fillStyle = '#1c1c1c';
        hCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

        // Daytime reflective interior glass
        const winGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        winGrad.addColorStop(0, '#3a5470');
        winGrad.addColorStop(0.45, '#1d2d40');
        winGrad.addColorStop(1, '#141d29');
        aCtx.fillStyle = winGrad;
        aCtx.fillRect(wx, wy, ww, wh);

        // Subtle warm sky reflection
        aCtx.fillStyle = 'rgba(255, 220, 172, 0.18)';
        aCtx.fillRect(wx, wy, ww * 0.45, wh * 0.65);

        // Window mullion cross
        aCtx.fillStyle = '#cbd5e1';
        aCtx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
        aCtx.fillRect(wx, wy + wh * 0.48, ww, 5);

        // Glossy glass roughness
        rCtx.fillStyle = '#181818';
        rCtx.fillRect(wx, wy, ww, wh);

        // Protruding limestone window sill
        aCtx.fillStyle = isBrick ? '#dfd5c8' : '#e5ddd2';
        aCtx.fillRect(wx - 12, wy + wh + 2, ww + 24, 12);
        hCtx.fillStyle = '#f5f5f5';
        hCtx.fillRect(wx - 12, wy + wh + 2, ww + 24, 12);
      }
    }

    const set: PbrTextureSet = {
      map: this.registerTexture(albedoC, true, THREE.RepeatWrapping, THREE.RepeatWrapping, 1, 2),
      normalMap: this.createNormalMapFromHeight(
        heightC,
        3.4,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        2
      ),
      roughnessMap: this.registerTexture(
        roughC,
        false,
        THREE.RepeatWrapping,
        THREE.RepeatWrapping,
        1,
        2
      )
    };
    this.classicBuildings.set(key, set);
    return set;
  }

  /**
   * Sunlit avenue asphalt PBR (1024x1024) with crisp lane markings, crosswalk
   * bars, tire wear paths, and fine aggregate normal map.
   */
  public getAvenueAsphaltPbr(): PbrTextureSet {
    if (this.avenueAsphalt) return this.avenueAsphalt;

    const size = 1024;
    const { canvas: albedoC, ctx: aCtx } = createCanvas(size, size);
    const { canvas: heightC, ctx: hCtx } = createCanvas(size, size);
    const { canvas: roughC, ctx: rCtx } = createCanvas(size, size);
    const rand = makeRng(88421);

    aCtx.fillStyle = '#40454e';
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(0, 0, size, size);

    // Asphalt grain
    for (let i = 0; i < 16000; i++) {
      const x = (rand() * size) | 0;
      const y = (rand() * size) | 0;
      const bright = rand() > 0.5;
      aCtx.fillStyle = bright ? 'rgba(230,234,240,0.08)' : 'rgba(12,15,20,0.15)';
      aCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = bright ? 'rgba(180,180,180,0.28)' : 'rgba(72,72,72,0.28)';
      hCtx.fillRect(x, y, 2, 2);
    }

    // Subtle glossy tire-wear tracks in each of the 4 lanes
    for (const lx of [145, 365, 659, 879]) {
      rCtx.fillStyle = 'rgba(155, 155, 155, 0.55)';
      rCtx.fillRect(lx - 38, 0, 26, size);
      rCtx.fillRect(lx + 12, 0, 26, size);
    }

    // Crisp outer edge white lines
    aCtx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    aCtx.fillRect(32, 0, 14, size);
    aCtx.fillRect(size - 46, 0, 14, size);

    // Double amber center divider
    aCtx.fillStyle = '#f5b324';
    aCtx.fillRect(492, 0, 14, size);
    aCtx.fillRect(518, 0, 14, size);

    // Dashed lane markings
    aCtx.fillStyle = 'rgba(241, 245, 249, 0.82)';
    for (let y = 120; y < size - 80; y += 160) {
      aCtx.fillRect(256, y, 12, 82);
      aCtx.fillRect(756, y, 12, 82);
    }

    // Pedestrian zebra crosswalk near top of tile
    aCtx.fillStyle = 'rgba(244, 246, 250, 0.86)';
    rCtx.fillStyle = '#909090';
    for (let x = 76; x < size - 76; x += 68) {
      aCtx.fillRect(x, 24, 38, 86);
      rCtx.fillRect(x, 24, 38, 86);
      hCtx.fillStyle = '#9a9a9a';
      hCtx.fillRect(x, 24, 38, 86);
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

    const colorA = style === 'yellow' ? '#facc15' : '#ef4444';
    const colorB = style === 'yellow' ? '#16181f' : '#f1f5f9';

    aCtx.fillStyle = colorB;
    aCtx.fillRect(0, 0, w, h);
    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#5c5c5c';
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

    // Metallic border bevel
    aCtx.strokeStyle = '#334155';
    aCtx.lineWidth = 22;
    aCtx.strokeRect(11, 11, w - 22, h - 22);
    hCtx.strokeStyle = '#dcdcdc';
    hCtx.lineWidth = 24;
    hCtx.strokeRect(12, 12, w - 24, h - 24);

    // Corner rivets / bolts
    for (const bx of [54, w - 54]) {
      for (const by of [54, h - 54]) {
        aCtx.fillStyle = '#94a3b8';
        aCtx.beginPath();
        aCtx.arc(bx, by, 14, 0, Math.PI * 2);
        aCtx.fill();
        hCtx.fillStyle = '#f8f8f8';
        hCtx.beginPath();
        hCtx.arc(bx, by, 16, 0, Math.PI * 2);
        hCtx.fill();
        rCtx.fillStyle = '#383838';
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
      aCtx.fillStyle = rand() > 0.45 ? 'rgba(220,226,236,0.14)' : 'rgba(20,16,12,0.18)';
      aCtx.fillRect(sx, sy, sw, sh);
      rCtx.fillStyle = rand() > 0.5 ? '#c6c6c6' : '#3a3a3a';
      rCtx.fillRect(sx, sy, sw, sh);
    }

    const grimeGrad = aCtx.createLinearGradient(0, h * 0.72, 0, h);
    grimeGrad.addColorStop(0, 'rgba(38, 30, 22, 0)');
    grimeGrad.addColorStop(1, 'rgba(38, 30, 22, 0.36)');
    aCtx.fillStyle = grimeGrad;
    aCtx.fillRect(0, h * 0.72, w, h * 0.28);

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
   * e) High-contrast 1024x512 LED billboards engineered to trigger UnrealBloomPass.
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
      grad.addColorStop(0, isEmissive ? '#08050b' : def.bgA);
      grad.addColorStop(1, isEmissive ? '#140b18' : def.bgB);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Dynamic diagonal kinetic light slashes
      const slashGrad = ctx.createLinearGradient(560, 0, w, h);
      slashGrad.addColorStop(0, def.accentA);
      slashGrad.addColorStop(1, def.accentB);
      ctx.save();
      ctx.globalAlpha = isEmissive ? 0.34 : 0.24;
      ctx.fillStyle = slashGrad;
      ctx.beginPath();
      ctx.moveTo(690, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(860, h);
      ctx.lineTo(540, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Glowing outer neon border
      const borderGrad = ctx.createLinearGradient(0, 0, w, h);
      borderGrad.addColorStop(0, def.accentA);
      borderGrad.addColorStop(1, def.accentB);
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = 18;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Subtitle pill text
      ctx.fillStyle = def.accentA;
      ctx.font = '800 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.sub, w / 2, 134, w - 120);

      // Bold headline with vivid contrast for Bloom
      ctx.save();
      ctx.font = '900 104px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.shadowColor = def.accentB;
      ctx.shadowBlur = isEmissive ? 26 : 14;
      if (key === 0) {
        // KAKA'S EDITION special fiery gold gradient
        const textGrad = ctx.createLinearGradient(0, 210, 0, 330);
        textGrad.addColorStop(0, '#fff9c4');
        textGrad.addColorStop(0.5, '#ffca28');
        textGrad.addColorStop(1, '#ff3d00');
        ctx.fillStyle = textGrad;
      } else {
        ctx.fillStyle = '#ffffff';
      }
      ctx.fillText(def.title, w / 2, 272, w - 110);
      ctx.restore();

      // Bottom high-energy accent bar
      ctx.fillStyle = borderGrad;
      ctx.fillRect(282, 374, 460, 16);

      // Subtle LED dot-matrix horizontal scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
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
    this.avenueAsphalt = undefined;
    this.glassTowers.clear();
    this.classicBuildings.clear();
    this.hazardBarriers.clear();
    this.billboards.clear();
  }
}
