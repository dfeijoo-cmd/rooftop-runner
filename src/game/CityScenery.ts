import * as THREE from 'three';

const AVENUE_Y = -8;
const BLOCK_LENGTH = 32;
const BLOCK_COUNT = 8;
const RECYCLE_Z = 34;

const CAR_POOL_SIZE = 18;
const BILLBOARD_TEXTS = [
  { title: 'RUN THE ROOFTOPS', accent: '#f59e0b', bgA: '#0b1220', bgB: '#1e293b', sub: 'ENDLESS SPRINT' },
  { title: 'MIDNIGHT FESTIVAL', accent: '#fb7185', bgA: '#1c1026', bgB: '#33122d', sub: 'LIVE TONIGHT' },
  { title: 'SKYLINE METRO', accent: '#38bdf8', bgA: '#071b2e', bgB: '#0c3556', sub: 'EXPRESS LINE' },
  { title: 'NEON RUSH', accent: '#34d399', bgA: '#07221d', bgB: '#0c3c31', sub: 'CITY CIRCUIT' }
] as const;

interface TrafficCar {
  group: THREE.Group;
  laneX: number;
  direction: 1 | -1; // -1 = away from camera (-z), +1 = oncoming (+z)
  cruisingSpeed: number;
}

export class CityScenery {
  public readonly group = new THREE.Group();

  private readonly roadSegments: THREE.Group[] = [];
  private readonly cityBlocks: THREE.Group[] = [];
  private readonly cars: TrafficCar[] = [];

  // Shared geometries
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly billboardGeo = new THREE.PlaneGeometry(7.2, 3.4);
  private readonly poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6);
  private readonly armGeo = new THREE.BoxGeometry(1.6, 0.12, 0.14);
  private readonly lampGeo = new THREE.BoxGeometry(0.55, 0.12, 0.28);
  private readonly carBodyGeo = new THREE.BoxGeometry(1.9, 0.68, 4.1);
  private readonly carCabinGeo = new THREE.BoxGeometry(1.6, 0.56, 2.05);
  private readonly carWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8);
  private readonly carLightGeo = new THREE.BoxGeometry(0.38, 0.16, 0.08);
  private readonly taxiSignGeo = new THREE.BoxGeometry(0.62, 0.22, 0.28);
  private readonly beaconGeo = new THREE.SphereGeometry(0.24, 8, 8);

  // Shared materials
  private readonly buildingMats: THREE.MeshStandardMaterial[] = [];
  private readonly billboardMats: THREE.MeshStandardMaterial[] = [];
  private readonly rooftopMat: THREE.MeshStandardMaterial;
  private readonly darkMetalMat: THREE.MeshStandardMaterial;
  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly sidewalkMat: THREE.MeshStandardMaterial;
  private readonly lampMat: THREE.MeshBasicMaterial;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly headlightMat: THREE.MeshBasicMaterial;
  private readonly taillightMat: THREE.MeshBasicMaterial;
  private readonly carGlassMat: THREE.MeshStandardMaterial;
  private readonly wheelMat: THREE.MeshStandardMaterial;
  private readonly taxiSignMat: THREE.MeshBasicMaterial;
  private readonly carPaintMats: THREE.MeshStandardMaterial[] = [];

  constructor() {
    this.carWheelGeo.rotateZ(Math.PI / 2);

    // Building procedural facade materials
    const palettes = [
      { wall: '#172033', trim: '#22304a', litA: '#fde68a', litB: '#bae6fd' },
      { wall: '#1f2633', trim: '#303b4f', litA: '#fed7aa', litB: '#f1f5f9' },
      { wall: '#142029', trim: '#203240', litA: '#fef08a', litB: '#7dd3fc' },
      { wall: '#22222c', trim: '#343647', litA: '#fde68a', litB: '#e2e8f0' }
    ];
    for (let i = 0; i < palettes.length; i++) {
      const tex = this.createBuildingTexture(palettes[i], i * 17 + 5);
      this.buildingMats.push(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.72,
          roughness: 0.42,
          metalness: 0.35
        })
      );
    }

    // 4 LED advertising billboards
    for (const def of BILLBOARD_TEXTS) {
      const tex = this.createBillboardTexture(def.title, def.sub, def.accent, def.bgA, def.bgB);
      this.billboardMats.push(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.05,
          roughness: 0.25,
          metalness: 0.1
        })
      );
    }

    const roadTex = this.createRoadTexture();
    this.roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.76,
      metalness: 0.14
    });
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.88,
      metalness: 0.08
    });
    this.rooftopMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.2
    });
    this.darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x263244,
      roughness: 0.55,
      metalness: 0.65
    });
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0xffebb3 });
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    this.headlightMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    this.taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2d2d });
    this.carGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.18,
      metalness: 0.8
    });
    this.wheelMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.9,
      metalness: 0.05
    });
    this.taxiSignMat = new THREE.MeshBasicMaterial({ color: 0xffea70 });

    const carColors = [0xf59e0b, 0xe2e8f0, 0x334155, 0xdc2626, 0x0284c7, 0x475569];
    for (const c of carColors) {
      this.carPaintMats.push(
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.36,
          metalness: 0.55
        })
      );
    }

    this.buildAvenueAndCity();
    this.buildTrafficPool();
    this.reset();
  }

  private createBuildingTexture(
    palette: { wall: string; trim: string; litA: string; litB: string },
    seed: number
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = palette.wall;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle vertical mullions
    ctx.fillStyle = palette.trim;
    for (let x = 0; x < 256; x += 32) {
      ctx.fillRect(x, 0, 4, 512);
    }

    // Pseudo-random seeded windows
    let s = seed;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };

    const cols = 8;
    const rows = 20;
    const padX = 6;
    const padY = 6;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Horizontal floor band
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(0, r * cellH, 256, 3);

      for (let c = 0; c < cols; c++) {
        const lit = rand();
        if (lit > 0.56) {
          ctx.fillStyle = rand() > 0.42 ? palette.litA : palette.litB;
        } else if (lit > 0.46) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
        } else {
          ctx.fillStyle = '#090e18';
        }
        ctx.fillRect(
          c * cellW + padX,
          r * cellH + padY,
          cellW - padX * 1.6,
          cellH - padY * 1.7
        );
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createBillboardTexture(
    title: string,
    subtitle: string,
    accent: string,
    bgA: string,
    bgB: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, bgA);
    grad.addColorStop(1, bgB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle LED scanline grid feel
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < 256; y += 8) {
      ctx.fillRect(0, y, 512, 2);
    }

    // Diagonal graphic slash
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(350, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(440, 256);
    ctx.lineTo(278, 256);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Crisp outer frame
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 236);

    // Subtitle label
    ctx.fillStyle = accent;
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subtitle, 256, 78);

    // Main LED headline (auto-fit width)
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 46px sans-serif';
    const maxWidth = 440;
    ctx.fillText(title, 256, 146, maxWidth);

    // Accent bar
    ctx.fillStyle = accent;
    ctx.fillRect(176, 188, 160, 8);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createRoadTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1b222e';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle asphalt grain
    for (let i = 0; i < 1600; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 193) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(gx, gy, 3, 3);
    }

    // Road edge solid white lines
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.fillRect(18, 0, 8, 512);
    ctx.fillRect(486, 0, 8, 512);

    // Center double amber line
    ctx.fillStyle = '#e5a429';
    ctx.fillRect(246, 0, 7, 512);
    ctx.fillRect(259, 0, 7, 512);

    // Dashed lane dividers
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    for (let y = 0; y < 512; y += 96) {
      ctx.fillRect(130, y, 7, 46);
      ctx.fillRect(375, y, 7, 46);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  private buildAvenueAndCity(): void {
    const roadGeo = new THREE.PlaneGeometry(24, BLOCK_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(5.5, 0.35, BLOCK_LENGTH);

    for (let i = 0; i < BLOCK_COUNT; i++) {
      // Road segment at y = AVENUE_Y (-8)
      const roadSeg = new THREE.Group();
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.position.y = AVENUE_Y;
      roadSeg.add(road);

      // Sidewalks & street light poles on both sides of the avenue
      for (const side of [-1, 1] as const) {
        const walk = new THREE.Mesh(sidewalkGeo, this.sidewalkMat);
        walk.position.set(side * 14.7, AVENUE_Y + 0.16, 0);
        roadSeg.add(walk);

        for (const zOff of [-8, 8]) {
          const pole = new THREE.Mesh(this.poleGeo, this.darkMetalMat);
          pole.position.set(side * 12.1, AVENUE_Y + 3.1, zOff);
          roadSeg.add(pole);

          const arm = new THREE.Mesh(this.armGeo, this.darkMetalMat);
          arm.position.set(side * 11.4, AVENUE_Y + 6.1, zOff);
          roadSeg.add(arm);

          const lamp = new THREE.Mesh(this.lampGeo, this.lampMat);
          lamp.position.set(side * 10.75, AVENUE_Y + 6.02, zOff);
          roadSeg.add(lamp);
        }
      }

      this.roadSegments.push(roadSeg);
      this.group.add(roadSeg);

      // Skyscraper blocks on left & right sides (safely clear of viaduct lanes)
      const block = new THREE.Group();
      for (const side of [-1, 1] as const) {
        // Inner row of towers
        const h1 = 22 + ((i * 7 + (side > 0 ? 5 : 2)) % 6) * 5.2;
        const w1 = 9 + ((i * 3) % 3) * 1.6;
        const d1 = 13;
        const mat1 = this.buildingMats[(i + (side > 0 ? 1 : 0)) % this.buildingMats.length];

        const b1 = new THREE.Mesh(this.unitBoxGeo, mat1);
        b1.scale.set(w1, h1, d1);
        b1.position.set(side * (16.5 + w1 * 0.5), AVENUE_Y + h1 * 0.5, -7);
        block.add(b1);

        // Second building in the same segment
        const h2 = 18 + ((i * 5 + (side > 0 ? 1 : 4)) % 5) * 6.5;
        const w2 = 10 + ((i + 1) % 2) * 2;
        const d2 = 13;
        const mat2 = this.buildingMats[(i + 2 + (side > 0 ? 1 : 0)) % this.buildingMats.length];

        const b2 = new THREE.Mesh(this.unitBoxGeo, mat2);
        b2.scale.set(w2, h2, d2);
        b2.position.set(side * (16.5 + w2 * 0.5), AVENUE_Y + h2 * 0.5, 9);
        block.add(b2);

        // Rooftop penthouse + red aviation warning beacon on taller towers
        const roofCap = new THREE.Mesh(this.unitBoxGeo, this.rooftopMat);
        roofCap.scale.set(w1 * 0.52, 2.2, d1 * 0.45);
        roofCap.position.set(b1.position.x, AVENUE_Y + h1 + 1.1, b1.position.z);
        block.add(roofCap);

        if (i % 2 === 0) {
          const mast = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          mast.scale.set(0.28, 6.5, 0.28);
          mast.position.set(b1.position.x, AVENUE_Y + h1 + 5.2, b1.position.z);
          block.add(mast);

          const beacon = new THREE.Mesh(this.beaconGeo, this.beaconMat);
          beacon.position.set(b1.position.x, AVENUE_Y + h1 + 8.5, b1.position.z);
          block.add(beacon);
        }

        // Far background silhouette towers for rich skyline depth
        const hBg = 34 + ((i * 9 + (side > 0 ? 3 : 7)) % 5) * 6;
        const bgMat = this.buildingMats[(i + 3) % this.buildingMats.length];
        const bgTower = new THREE.Mesh(this.unitBoxGeo, bgMat);
        bgTower.scale.set(14, hBg, 24);
        bgTower.position.set(side * 34, AVENUE_Y + hBg * 0.5, 0);
        block.add(bgTower);

        // Emissive LED billboard facing the track/player
        if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
          const bbMat = this.billboardMats[(i + (side > 0 ? 2 : 0)) % this.billboardMats.length];
          const frame = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          frame.scale.set(0.35, 3.8, 7.6);
          const bx = side * 15.8;
          const by = 4.6 + (i % 3) * 1.9;
          const bz = side > 0 ? -7 : 9;
          frame.position.set(bx, by, bz);
          block.add(frame);

          const screen = new THREE.Mesh(this.billboardGeo, bbMat);
          screen.position.set(bx - side * 0.22, by, bz);
          screen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          block.add(screen);

          // Angled second billboard facing camera slightly for clear readability while running
          const faceScreen = new THREE.Mesh(this.billboardGeo, bbMat);
          faceScreen.position.set(side * 12.6, 8.2 + (i % 2) * 1.8, bz + 5.8);
          faceScreen.rotation.y = side > 0 ? -0.45 : 0.45;
          block.add(faceScreen);

          const faceFrame = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          faceFrame.scale.set(7.6, 3.8, 0.3);
          faceFrame.position.copy(faceScreen.position);
          faceFrame.rotation.y = faceScreen.rotation.y;
          faceFrame.translateZ(-0.18);
          block.add(faceFrame);
        }
      }

      this.cityBlocks.push(block);
      this.group.add(block);
    }
  }

  private buildTrafficPool(): void {
    // 4 lanes on the avenue beneath/flanking the viaduct
    const laneXs = [-8.6, -5.2, 5.2, 8.6];

    for (let i = 0; i < CAR_POOL_SIZE; i++) {
      const laneIdx = i % laneXs.length;
      const laneX = laneXs[laneIdx];
      const direction: 1 | -1 = laneIdx < 2 ? 1 : -1;
      const isTaxi = i % 3 === 0;
      const paintMat = isTaxi ? this.carPaintMats[0] : this.carPaintMats[i % this.carPaintMats.length];

      const car = new THREE.Group();

      const body = new THREE.Mesh(this.carBodyGeo, paintMat);
      body.position.y = 0.62;
      car.add(body);

      const cabin = new THREE.Mesh(this.carCabinGeo, this.carGlassMat);
      cabin.position.set(0, 1.18, direction > 0 ? -0.2 : 0.2);
      car.add(cabin);

      if (isTaxi) {
        const sign = new THREE.Mesh(this.taxiSignGeo, this.taxiSignMat);
        sign.position.set(0, 1.54, 0);
        car.add(sign);
      }

      for (const wx of [-0.95, 0.95]) {
        for (const wz of [-1.25, 1.25]) {
          const wheel = new THREE.Mesh(this.carWheelGeo, this.wheelMat);
          wheel.position.set(wx, 0.32, wz);
          car.add(wheel);
        }
      }

      // White headlights on front & red taillights on rear relative to travel direction
      const frontZ = direction > 0 ? 2.07 : -2.07;
      const rearZ = -frontZ;
      for (const lx of [-0.62, 0.62]) {
        const head = new THREE.Mesh(this.carLightGeo, this.headlightMat);
        head.position.set(lx, 0.64, frontZ);
        car.add(head);

        const tail = new THREE.Mesh(this.carLightGeo, this.taillightMat);
        tail.position.set(lx, 0.64, rearZ);
        car.add(tail);
      }

      this.group.add(car);
      this.cars.push({
        group: car,
        laneX,
        direction,
        cruisingSpeed: 10 + (i % 4) * 2.8
      });
    }
  }

  public update(dt: number, speed: number): void {
    const dz = speed * dt;

    for (const seg of this.roadSegments) {
      seg.position.z += dz;
      if (seg.position.z > RECYCLE_Z) {
        seg.position.z -= BLOCK_COUNT * BLOCK_LENGTH;
      }
    }

    for (const block of this.cityBlocks) {
      block.position.z += dz;
      if (block.position.z > RECYCLE_Z) {
        block.position.z -= BLOCK_COUNT * BLOCK_LENGTH;
      }
    }

    // Recycle cars along the lower avenue moving in both directions
    const totalSpan = BLOCK_COUNT * BLOCK_LENGTH;
    for (const car of this.cars) {
      const relativeSpeed =
        car.direction > 0 ? speed + car.cruisingSpeed : speed - car.cruisingSpeed * 0.6;
      car.group.position.z += relativeSpeed * dt;

      if (car.group.position.z > RECYCLE_Z + 8) {
        car.group.position.z -= totalSpan;
      } else if (car.group.position.z < -totalSpan + RECYCLE_Z) {
        car.group.position.z += totalSpan;
      }
    }
  }

  public reset(): void {
    for (let i = 0; i < this.roadSegments.length; i++) {
      this.roadSegments[i].position.z = -i * BLOCK_LENGTH + 8;
      this.cityBlocks[i].position.z = -i * BLOCK_LENGTH + 8;
    }

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const spacing = (BLOCK_COUNT * BLOCK_LENGTH) / CAR_POOL_SIZE;
      car.group.position.set(car.laneX, AVENUE_Y, 12 - i * spacing);
    }
  }
}
