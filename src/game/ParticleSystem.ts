import * as THREE from 'three';

const SPARK_POOL_SIZE = 240;
const DUST_POOL_SIZE = 140;
const SPEED_LINE_COUNT = 26;
const SHOCKWAVE_POOL_SIZE = 8;
const SHARD_HALF_POOL = 72;

const EXPLOSION_PALETTE = [
  0xff6a00, // fire orange
  0xff9500, // bright ember
  0xf5c418, // kaka gold
  0x004d98, // blaugrana blue
  0xa50044  // blaugrana grana
] as const;

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

interface SpeedLineSlot {
  side: -1 | 1;
  offsetX: number;
  offsetY: number;
  z: number;
  length: number;
  speedMul: number;
}

interface ShockwaveSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface ShardSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Tight, crisp sparkling core with zero wide blurry halo
  const grad = ctx.createRadialGradient(half, half, 0.5, half, half, half * 0.72);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.24, 'rgba(255,252,240,0.92)');
  grad.addColorStop(0.52, 'rgba(255,235,190,0.22)');
  grad.addColorStop(1.0, 'rgba(255,220,160,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type FootTrailMode = 'fever' | 'jetpack' | 'superjump';

export class ParticleSystem {
  public readonly group = new THREE.Group();

  private readonly softTex: THREE.CanvasTexture;
  private readonly tempColor = new THREE.Color();
  private trailToggle = 0;

  // Pool 1: Crisp additive sparks, item glints & blaugrana foot trails
  private readonly sparks: ParticleSlot[] = [];
  private readonly sparkPositions = new Float32Array(SPARK_POOL_SIZE * 3);
  private readonly sparkColors = new Float32Array(SPARK_POOL_SIZE * 3);
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.PointsMaterial;
  private readonly sparkPoints: THREE.Points;
  private sparkCursor = 0;

  // Pool 2: Subtle sunlit landing dust puffs
  private readonly dust: ParticleSlot[] = [];
  private readonly dustPositions = new Float32Array(DUST_POOL_SIZE * 3);
  private readonly dustColors = new Float32Array(DUST_POOL_SIZE * 3);
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPoints: THREE.Points;
  private dustCursor = 0;

  // Pool 3: Edge kinetic speed lines (InstancedMesh)
  private readonly speedLines: SpeedLineSlot[] = [];
  private readonly speedLineGeo: THREE.PlaneGeometry;
  private readonly speedLineMat: THREE.MeshBasicMaterial;
  private readonly speedLineMesh: THREE.InstancedMesh;
  private readonly dummyMatrix = new THREE.Matrix4();
  private readonly dummyPos = new THREE.Vector3();
  private readonly dummyQuat = new THREE.Quaternion();
  private readonly dummyEuler = new THREE.Euler();
  private readonly dummyScale = new THREE.Vector3();

  // Pool 4: 3D expanding shockwave rings (RingGeometry, 0.35s fade-out)
  private readonly shockwaveGeo: THREE.RingGeometry;
  private readonly shockwaves: ShockwaveSlot[] = [];
  private shockwaveCursor = 0;

  // Pool 5: 3D metallic fragments (cubes & tetrahedra via InstancedMesh)
  private readonly cubeShardGeo: THREE.BoxGeometry;
  private readonly tetraShardGeo: THREE.TetrahedronGeometry;
  private readonly shardMat: THREE.MeshStandardMaterial;
  private readonly cubeShardMesh: THREE.InstancedMesh;
  private readonly tetraShardMesh: THREE.InstancedMesh;
  private readonly cubeShards: ShardSlot[] = [];
  private readonly tetraShards: ShardSlot[] = [];
  private cubeShardCursor = 0;
  private tetraShardCursor = 0;

  constructor() {
    this.softTex = createSoftParticleTexture();

    // --- Sparks / Coin Glint Points (70% smaller, razor-crisp) ---
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3,
        r: 1,
        g: 0.85,
        b: 0.3
      });
      this.sparkPositions[i * 3 + 1] = -100;
    }

    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.sparkPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.sparkGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.sparkColors, 3).setUsage(THREE.DynamicDrawUsage)
    );

    this.sparkMat = new THREE.PointsMaterial({
      size: 0.14,
      map: this.softTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });

    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);

    // --- Landing Dust Points (70% smaller, subtle & clean) ---
    for (let i = 0; i < DUST_POOL_SIZE; i++) {
      this.dust.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.35,
        r: 0.88,
        g: 0.8,
        b: 0.7
      });
      this.dustPositions[i * 3 + 1] = -100;
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.dustPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.dustGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.dustColors, 3).setUsage(THREE.DynamicDrawUsage)
    );

    this.dustMat = new THREE.PointsMaterial({
      size: 0.22,
      map: this.softTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      sizeAttenuation: true
    });

    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.group.add(this.dustPoints);

    // --- Peripheral Kinetic Speed Lines ---
    this.speedLineGeo = new THREE.PlaneGeometry(0.045, 1);
    this.speedLineGeo.rotateX(Math.PI / 2);
    this.speedLineMat = new THREE.MeshBasicMaterial({
      color: 0xfff1d0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    this.speedLineMesh = new THREE.InstancedMesh(
      this.speedLineGeo,
      this.speedLineMat,
      SPEED_LINE_COUNT
    );
    this.speedLineMesh.frustumCulled = false;

    for (let i = 0; i < SPEED_LINE_COUNT; i++) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const laneBand = (i % 7) / 6;
      this.speedLines.push({
        side,
        offsetX: side * (4.1 + laneBand * 2.8),
        offsetY: 0.5 + ((i * 37) % 100) / 100 * 5.2,
        z: -4 - (i / SPEED_LINE_COUNT) * 32,
        length: 2.2 + (i % 4) * 0.9,
        speedMul: 1.15 + (i % 5) * 0.14
      });
    }
    this.group.add(this.speedLineMesh);

    // --- 3D Expanding Shockwave Rings ---
    this.shockwaveGeo = new THREE.RingGeometry(0.32, 0.56, 28);
    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff8c1a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.shockwaves.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.35,
        maxScale: 6.5
      });
    }

    // --- 3D Metallic Explosion Fragments (Cubes + Tetrahedra InstancedMeshes) ---
    this.cubeShardGeo = new THREE.BoxGeometry(0.11, 0.085, 0.14);
    this.tetraShardGeo = new THREE.TetrahedronGeometry(0.115, 0);
    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.26,
      metalness: 0.78,
      emissive: 0x261000,
      emissiveIntensity: 0.42
    });

    this.cubeShardMesh = new THREE.InstancedMesh(
      this.cubeShardGeo,
      this.shardMat,
      SHARD_HALF_POOL
    );
    this.cubeShardMesh.frustumCulled = false;
    this.tetraShardMesh = new THREE.InstancedMesh(
      this.tetraShardGeo,
      this.shardMat,
      SHARD_HALF_POOL
    );
    this.tetraShardMesh.frustumCulled = false;

    const initWhite = new THREE.Color(0xffffff);
    for (let i = 0; i < SHARD_HALF_POOL; i++) {
      this.cubeShards.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        baseScale: 1,
        life: 0,
        maxLife: 0.5
      });
      this.tetraShards.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        baseScale: 1,
        life: 0,
        maxLife: 0.5
      });
      this.cubeShardMesh.setColorAt(i, initWhite);
      this.tetraShardMesh.setColorAt(i, initWhite);
    }
    this.group.add(this.cubeShardMesh);
    this.group.add(this.tetraShardMesh);

    this.reset();
  }

  private nextSpark(): ParticleSlot {
    const slot = this.sparks[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;
    return slot;
  }

  private nextDust(): ParticleSlot {
    const slot = this.dust[this.dustCursor];
    this.dustCursor = (this.dustCursor + 1) % DUST_POOL_SIZE;
    return slot;
  }

  private nextShockwave(): ShockwaveSlot {
    const slot = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % SHOCKWAVE_POOL_SIZE;
    return slot;
  }

  private acquireCubeShard(): { slot: ShardSlot; index: number } {
    const index = this.cubeShardCursor;
    this.cubeShardCursor = (this.cubeShardCursor + 1) % SHARD_HALF_POOL;
    return { slot: this.cubeShards[index], index };
  }

  private acquireTetraShard(): { slot: ShardSlot; index: number } {
    const index = this.tetraShardCursor;
    this.tetraShardCursor = (this.tetraShardCursor + 1) % SHARD_HALF_POOL;
    return { slot: this.tetraShards[index], index };
  }

  /**
   * Brief, fine golden sparkle burst centered around the collected coin/item
   * (never large blurry blobs covering the runner's back).
   */
  public emitCoinBurst(position: THREE.Vector3, accentHex?: number): void {
    const count = accentHex !== undefined ? 11 : 8;
    const useAccent = accentHex !== undefined;
    if (useAccent) {
      this.tempColor.setHex(accentHex);
    }

    for (let i = 0; i < count; i++) {
      const p = this.nextSpark();
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const radial = 1.2 + Math.random() * 1.9;
      p.active = true;
      p.x = position.x + Math.cos(angle) * 0.16;
      p.y = position.y + (Math.random() - 0.5) * 0.14;
      p.z = position.z + Math.sin(angle) * 0.16;
      p.vx = Math.cos(angle) * radial;
      p.vy = 1.1 + Math.random() * 2.1;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.18 + Math.random() * 0.12;

      if (useAccent && i % 2 === 0) {
        p.r = Math.min(1.25, this.tempColor.r * 1.25);
        p.g = Math.min(1.25, this.tempColor.g * 1.25);
        p.b = Math.min(1.25, this.tempColor.b * 1.25);
      } else {
        const hotWhite = i % 4 === 0;
        p.r = hotWhite ? 1.25 : 1.15;
        p.g = hotWhite ? 1.18 : 0.92;
        p.b = hotWhite ? 0.82 : 0.25;
      }
    }
  }

  /**
   * Crisp colored ring burst when picking up a 3D Power-Up.
   */
  public emitPowerUpBurst(position: THREE.Vector3, colorHex: number): void {
    this.tempColor.setHex(colorHex);
    const count = 14;
    for (let i = 0; i < count; i++) {
      const p = this.nextSpark();
      const angle = (i / count) * Math.PI * 2;
      const radial = 2.1 + Math.random() * 1.6;
      p.active = true;
      p.x = position.x + Math.cos(angle) * 0.2;
      p.y = position.y + 0.05;
      p.z = position.z + Math.sin(angle) * 0.2;
      p.vx = Math.cos(angle) * radial;
      p.vy = 1.4 + Math.random() * 2.2;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.26 + Math.random() * 0.14;
      p.r = i % 3 === 0 ? 1.25 : Math.min(1.25, this.tempColor.r * 1.25);
      p.g = i % 3 === 0 ? 1.12 : Math.min(1.25, this.tempColor.g * 1.25);
      p.b = i % 3 === 0 ? 0.55 : Math.min(1.25, this.tempColor.b * 1.25);
    }
  }

  /**
   * Clean blue-gold spark shockwave when the Shield absorbs an obstacle hit.
   */
  public emitShieldBreakBurst(position: THREE.Vector3): void {
    const count = 18;
    for (let i = 0; i < count; i++) {
      const p = this.nextSpark();
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const radial = 2.8 + Math.random() * 2.6;
      p.active = true;
      p.x = position.x;
      p.y = position.y + 0.85;
      p.z = position.z;
      p.vx = Math.cos(angle) * radial;
      p.vy = 1.2 + Math.random() * 2.6;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.16;

      if (i % 2 === 0) {
        // Shield azure blue
        p.r = 0.22;
        p.g = 0.78;
        p.b = 1.3;
      } else {
        // Shield gold
        p.r = 1.25;
        p.g = 1.0;
        p.b = 0.28;
      }
    }
  }

  /**
   * Discreet blaugrana (#004d98 / #a50044) foot trail active ONLY during
   * Fever Mode, Jetpack flight, or Super Jump.
   */
  public emitFootTrail(position: THREE.Vector3, mode: FootTrailMode): void {
    const count = mode === 'jetpack' ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const p = this.nextSpark();
      this.trailToggle++;
      const isBlue = this.trailToggle % 2 === 0;
      const lateral = (this.trailToggle % 2 === 0 ? -1 : 1) * (0.14 + Math.random() * 0.08);
      p.active = true;
      p.x = position.x + lateral;
      p.y = position.y + (mode === 'jetpack' ? 0.28 : 0.08) + Math.random() * 0.08;
      p.z = position.z + 0.18 + Math.random() * 0.12;
      p.vx = (Math.random() - 0.5) * 0.55;
      p.vy = mode === 'jetpack' ? -1.4 - Math.random() * 1.2 : 0.45 + Math.random() * 0.6;
      p.vz = 1.8 + Math.random() * 1.5;
      p.life = 0;
      p.maxLife = mode === 'jetpack' ? 0.24 : 0.2;

      if (mode === 'jetpack' && this.trailToggle % 5 === 0) {
        // Subtle gold thruster spark
        p.r = 1.2;
        p.g = 0.94;
        p.b = 0.22;
      } else if (isBlue) {
        // Barça blue #004d98
        p.r = 0.05;
        p.g = 0.44;
        p.b = 1.15;
      } else {
        // Barça grana #a50044
        p.r = 1.12;
        p.g = 0.08;
        p.b = 0.42;
      }
    }
  }

  /**
   * Subtle dust puffs & fine metallic sparks on rooftop landing or fast-fall impact.
   */
  public emitLandingBurst(position: THREE.Vector3, heavy = false, onMetal = false): void {
    const dustCount = heavy ? 10 : 6;
    for (let i = 0; i < dustCount; i++) {
      const p = this.nextDust();
      const angle = (i / dustCount) * Math.PI * 2 + Math.random() * 0.4;
      const radial = (heavy ? 1.8 : 1.1) + Math.random() * (heavy ? 1.5 : 0.9);
      p.active = true;
      p.x = position.x + Math.cos(angle) * 0.18;
      p.y = position.y + 0.06;
      p.z = position.z + Math.sin(angle) * 0.18;
      p.vx = Math.cos(angle) * radial;
      p.vy = (heavy ? 1.1 : 0.65) + Math.random() * 0.9;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.24 + Math.random() * 0.16;
      p.r = 0.85;
      p.g = 0.78;
      p.b = 0.68;
    }

    if (heavy || onMetal) {
      const sparkCount = heavy ? 10 : 6;
      for (let i = 0; i < sparkCount; i++) {
        const p = this.nextSpark();
        const angle = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.35;
        const radial = 1.9 + Math.random() * 2.4;
        p.active = true;
        p.x = position.x;
        p.y = position.y + 0.06;
        p.z = position.z;
        p.vx = Math.cos(angle) * radial;
        p.vy = 1.6 + Math.random() * 2.2;
        p.vz = Math.sin(angle) * radial + 1.4;
        p.life = 0;
        p.maxLife = 0.2 + Math.random() * 0.14;
        p.r = 1.25;
        p.g = onMetal ? 0.96 : 0.86;
        p.b = onMetal ? 0.44 : 0.3;
      }
    }
  }

  /**
   * Crisp spark + dust burst on obstacle crash.
   */
  public emitCrashBurst(position: THREE.Vector3): void {
    this.emitLandingBurst(position, true, true);
    for (let i = 0; i < 18; i++) {
      const p = this.nextSpark();
      const angle = Math.random() * Math.PI * 2;
      const radial = 2.0 + Math.random() * 4.2;
      p.active = true;
      p.x = position.x;
      p.y = position.y + 0.85;
      p.z = position.z;
      p.vx = Math.cos(angle) * radial;
      p.vy = 1.8 + Math.random() * 3.6;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.3 + Math.random() * 0.2;
      p.r = 1.3;
      p.g = 0.68;
      p.b = 0.22;
    }
  }

  /**
   * High-impact 3D explosion with expanding RingGeometry shockwave (0.35s fade-out),
   * 28 spinning metallic cube/tetrahedron fragments (fire orange, gold, blaugrana),
   * and crisp incandescent sparks — zero blurry blobs covering the runner.
   */
  public spawnExplosion(position: THREE.Vector3, colorHex?: number): void {
    const cx = position.x;
    const cy = position.y + 0.85;
    const cz = position.z;

    // 1. Expanding 3D shockwave ring (0.35s fast fade-out)
    const ring = this.nextShockwave();
    ring.active = true;
    ring.life = 0;
    ring.maxLife = 0.35;
    ring.maxScale = 6.6;
    ring.mat.color.setHex(colorHex ?? 0xff7b1a);
    ring.mat.opacity = 0.92;
    ring.mesh.position.set(cx, cy, cz);
    ring.mesh.rotation.set(-Math.PI * 0.44, 0, Math.random() * Math.PI);
    ring.mesh.scale.setScalar(0.45);
    ring.mesh.visible = true;

    // 2. 28 spinning metallic fragments (14 cubes + 14 tetrahedra)
    const totalPerShape = 14;
    for (let i = 0; i < totalPerShape * 2; i++) {
      const isCube = i < totalPerShape;
      const acquired = isCube ? this.acquireCubeShard() : this.acquireTetraShard();
      const s = acquired.slot;

      const angle = (i / (totalPerShape * 2)) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const radial = 3.6 + Math.random() * 6.2;

      s.active = true;
      s.x = cx + Math.cos(angle) * 0.25;
      s.y = cy + (Math.random() - 0.35) * 0.4;
      s.z = cz + Math.sin(angle) * 0.25;
      s.vx = Math.cos(angle) * radial;
      s.vy = 2.8 + Math.random() * 5.4;
      s.vz = Math.sin(angle) * radial - 1.2;
      s.rx = Math.random() * Math.PI * 2;
      s.ry = Math.random() * Math.PI * 2;
      s.rz = Math.random() * Math.PI * 2;
      s.vrx = (Math.random() - 0.5) * 18;
      s.vry = (Math.random() - 0.5) * 18;
      s.vrz = (Math.random() - 0.5) * 18;
      s.baseScale = 0.72 + Math.random() * 0.75;
      s.life = 0;
      s.maxLife = 0.42 + Math.random() * 0.28;

      const paletteHex =
        colorHex !== undefined && i % 3 === 0
          ? colorHex
          : EXPLOSION_PALETTE[i % EXPLOSION_PALETTE.length];
      this.tempColor.setHex(paletteHex);
      if (isCube) {
        this.cubeShardMesh.setColorAt(acquired.index, this.tempColor);
      } else {
        this.tetraShardMesh.setColorAt(acquired.index, this.tempColor);
      }
    }
    if (this.cubeShardMesh.instanceColor) {
      this.cubeShardMesh.instanceColor.needsUpdate = true;
    }
    if (this.tetraShardMesh.instanceColor) {
      this.tetraShardMesh.instanceColor.needsUpdate = true;
    }

    // 3. 20 crisp incandescent sparks radiating outward
    if (colorHex !== undefined) {
      this.tempColor.setHex(colorHex);
    }
    for (let i = 0; i < 20; i++) {
      const p = this.nextSpark();
      const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.28;
      const radial = 3.2 + Math.random() * 5.8;
      p.active = true;
      p.x = cx + Math.cos(angle) * 0.22;
      p.y = cy + (Math.random() - 0.5) * 0.35;
      p.z = cz + Math.sin(angle) * 0.22;
      p.vx = Math.cos(angle) * radial;
      p.vy = 2.2 + Math.random() * 4.8;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.24 + Math.random() * 0.18;

      if (colorHex !== undefined && i % 4 === 0) {
        p.r = Math.min(1.3, this.tempColor.r * 1.25);
        p.g = Math.min(1.3, this.tempColor.g * 1.25);
        p.b = Math.min(1.3, this.tempColor.b * 1.25);
      } else if (i % 3 === 0) {
        p.r = 1.3;
        p.g = 1.05;
        p.b = 0.35;
      } else if (i % 5 === 0) {
        p.r = 1.15;
        p.g = 0.12;
        p.b = 0.45;
      } else {
        p.r = 1.3;
        p.g = 0.55;
        p.b = 0.12;
      }
    }
  }

  /**
   * Radial golden fountain of glints and shimmering shards when opening
   * a Kaka's Surprise Box (Jackpot) or igniting Fever x2.
   */
  public spawnCoinFountain(position: THREE.Vector3): void {
    const cx = position.x;
    const cy = position.y + 0.65;
    const cz = position.z;

    // Golden shockwave ring
    const ring = this.nextShockwave();
    ring.active = true;
    ring.life = 0;
    ring.maxLife = 0.35;
    ring.maxScale = 5.4;
    ring.mat.color.setHex(0xf5c418);
    ring.mat.opacity = 0.86;
    ring.mesh.position.set(cx, cy, cz);
    ring.mesh.rotation.set(-Math.PI * 0.46, 0, 0);
    ring.mesh.scale.setScalar(0.38);
    ring.mesh.visible = true;

    // 28 high-arcing golden sparkles
    for (let i = 0; i < 28; i++) {
      const p = this.nextSpark();
      const angle = (i / 28) * Math.PI * 2 + Math.random() * 0.22;
      const radial = 1.5 + Math.random() * 3.8;
      p.active = true;
      p.x = cx + Math.cos(angle) * 0.18;
      p.y = cy + Math.random() * 0.25;
      p.z = cz + Math.sin(angle) * 0.18;
      p.vx = Math.cos(angle) * radial;
      p.vy = 4.6 + Math.random() * 4.4;
      p.vz = Math.sin(angle) * radial;
      p.life = 0;
      p.maxLife = 0.34 + Math.random() * 0.24;

      if (i % 5 === 0) {
        // Hot golden-white glint
        p.r = 1.3;
        p.g = 1.24;
        p.b = 0.78;
      } else if (i % 7 === 0) {
        // Subtle blaugrana highlight
        p.r = 0.12;
        p.g = 0.56;
        p.b = 1.25;
      } else {
        // Rich arcade gold
        p.r = 1.28;
        p.g = 0.96;
        p.b = 0.18;
      }
    }

    // 12 golden miniature spinning shards arcing like a coin fountain
    for (let i = 0; i < 12; i++) {
      const isCube = i % 2 === 0;
      const acquired = isCube ? this.acquireCubeShard() : this.acquireTetraShard();
      const s = acquired.slot;
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const radial = 1.8 + Math.random() * 3.2;

      s.active = true;
      s.x = cx;
      s.y = cy;
      s.z = cz;
      s.vx = Math.cos(angle) * radial;
      s.vy = 5.0 + Math.random() * 3.8;
      s.vz = Math.sin(angle) * radial;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.vrx = (Math.random() - 0.5) * 14;
      s.vry = (Math.random() - 0.5) * 16;
      s.vrz = (Math.random() - 0.5) * 14;
      s.baseScale = 0.62 + Math.random() * 0.36;
      s.life = 0;
      s.maxLife = 0.45 + Math.random() * 0.22;

      this.tempColor.setHex(i % 4 === 0 ? 0xffd84d : i % 5 === 0 ? 0xa50044 : 0xf5c418);
      if (isCube) {
        this.cubeShardMesh.setColorAt(acquired.index, this.tempColor);
      } else {
        this.tetraShardMesh.setColorAt(acquired.index, this.tempColor);
      }
    }
    if (this.cubeShardMesh.instanceColor) {
      this.cubeShardMesh.instanceColor.needsUpdate = true;
    }
    if (this.tetraShardMesh.instanceColor) {
      this.tetraShardMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateShardPool(
    shards: ShardSlot[],
    mesh: THREE.InstancedMesh,
    dt: number,
    worldScrollZ: number
  ): void {
    let dirty = false;
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      if (!s.active) continue;
      dirty = true;

      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.dummyPos.set(0, -100, 0);
        this.dummyQuat.identity();
        this.dummyScale.setScalar(0.0001);
        this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        mesh.setMatrixAt(i, this.dummyMatrix);
        continue;
      }

      const drag = Math.max(0, 1 - dt * 2.2);
      s.vx *= drag;
      s.vz *= drag;
      s.vy -= 18.5 * dt;

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt + worldScrollZ * 0.38;

      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      s.rz += s.vrz * dt;

      const t = s.life / s.maxLife;
      const scaleFade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const sc = Math.max(0.01, s.baseScale * scaleFade);

      this.dummyPos.set(s.x, s.y, s.z);
      this.dummyEuler.set(s.rx, s.ry, s.rz);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.setScalar(sc);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      mesh.setMatrixAt(i, this.dummyMatrix);
    }

    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public update(
    dt: number,
    speed: number,
    isPlaying: boolean,
    anchorX = 0,
    anchorY = 0
  ): void {
    const worldScrollZ = isPlaying ? speed * dt : 0;

    // Update additive sparks
    let sparkDirty = false;
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      sparkDirty = true;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.sparkPositions[i * 3 + 1] = -100;
        this.sparkColors[i * 3] = 0;
        this.sparkColors[i * 3 + 1] = 0;
        this.sparkColors[i * 3 + 2] = 0;
        continue;
      }

      const drag = Math.max(0, 1 - dt * 3.8);
      p.vx *= drag;
      p.vz *= drag;
      p.vy -= 12.5 * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt + worldScrollZ * 0.45;

      const fade = 1 - p.life / p.maxLife;
      const i3 = i * 3;
      this.sparkPositions[i3] = p.x;
      this.sparkPositions[i3 + 1] = p.y;
      this.sparkPositions[i3 + 2] = p.z;
      this.sparkColors[i3] = p.r * fade;
      this.sparkColors[i3 + 1] = p.g * fade;
      this.sparkColors[i3 + 2] = p.b * fade;
    }
    if (sparkDirty) {
      (this.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.sparkGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    // Update dust puffs
    let dustDirty = false;
    for (let i = 0; i < DUST_POOL_SIZE; i++) {
      const p = this.dust[i];
      if (!p.active) continue;
      dustDirty = true;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dustPositions[i * 3 + 1] = -100;
        this.dustColors[i * 3] = 0;
        this.dustColors[i * 3 + 1] = 0;
        this.dustColors[i * 3 + 2] = 0;
        continue;
      }

      const drag = Math.max(0, 1 - dt * 4.5);
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt + worldScrollZ * 0.85;

      const fade = 1 - p.life / p.maxLife;
      const i3 = i * 3;
      this.dustPositions[i3] = p.x;
      this.dustPositions[i3 + 1] = p.y;
      this.dustPositions[i3 + 2] = p.z;
      this.dustColors[i3] = p.r * fade;
      this.dustColors[i3 + 1] = p.g * fade;
      this.dustColors[i3 + 2] = p.b * fade;
    }
    if (dustDirty) {
      (this.dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.dustGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    // Update 3D shockwave rings (0.35s fast cubic-out expansion + fade)
    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i++) {
      const ring = this.shockwaves[i];
      if (!ring.active) continue;

      ring.life += dt;
      if (ring.life >= ring.maxLife) {
        ring.active = false;
        ring.mesh.visible = false;
        ring.mat.opacity = 0;
        continue;
      }

      const t = ring.life / ring.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const scale = 0.45 + easeOut * ring.maxScale;
      ring.mesh.scale.setScalar(scale);
      ring.mesh.position.z += worldScrollZ * 0.35;
      ring.mat.opacity = (1 - t) * (1 - t) * 0.92;
    }

    // Update 3D metallic fragments (cubes + tetrahedra)
    this.updateShardPool(this.cubeShards, this.cubeShardMesh, dt, worldScrollZ);
    this.updateShardPool(this.tetraShards, this.tetraShardMesh, dt, worldScrollZ);

    // Update subtle peripheral speed lines as velocity climbs
    const speedFactor = isPlaying ? THREE.MathUtils.clamp((speed - 18) / 16, 0, 1) : 0;
    const targetOpacity = speedFactor * 0.28;
    this.speedLineMat.opacity += (targetOpacity - this.speedLineMat.opacity) * Math.min(1, dt * 6);
    this.speedLineMesh.visible = this.speedLineMat.opacity > 0.008;

    if (this.speedLineMesh.visible) {
      this.dummyQuat.identity();
      for (let i = 0; i < SPEED_LINE_COUNT; i++) {
        const line = this.speedLines[i];
        line.z += speed * line.speedMul * 1.45 * dt;
        if (line.z > 9) {
          line.z -= 38;
        }
        this.dummyPos.set(anchorX + line.offsetX, anchorY + line.offsetY, line.z);
        this.dummyScale.set(1, 1, line.length * (0.75 + speedFactor * 0.95));
        this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.speedLineMesh.setMatrixAt(i, this.dummyMatrix);
      }
      this.speedLineMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public reset(): void {
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this.sparks[i].active = false;
      this.sparkPositions[i * 3 + 1] = -100;
      this.sparkColors[i * 3] = 0;
      this.sparkColors[i * 3 + 1] = 0;
      this.sparkColors[i * 3 + 2] = 0;
    }
    for (let i = 0; i < DUST_POOL_SIZE; i++) {
      this.dust[i].active = false;
      this.dustPositions[i * 3 + 1] = -100;
      this.dustColors[i * 3] = 0;
      this.dustColors[i * 3 + 1] = 0;
      this.dustColors[i * 3 + 2] = 0;
    }
    (this.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (this.dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.dustGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i++) {
      const ring = this.shockwaves[i];
      ring.active = false;
      ring.mesh.visible = false;
      ring.mat.opacity = 0;
    }

    this.dummyPos.set(0, -100, 0);
    this.dummyQuat.identity();
    this.dummyScale.setScalar(0.0001);
    this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
    for (let i = 0; i < SHARD_HALF_POOL; i++) {
      this.cubeShards[i].active = false;
      this.tetraShards[i].active = false;
      this.cubeShardMesh.setMatrixAt(i, this.dummyMatrix);
      this.tetraShardMesh.setMatrixAt(i, this.dummyMatrix);
    }
    this.cubeShardMesh.instanceMatrix.needsUpdate = true;
    this.tetraShardMesh.instanceMatrix.needsUpdate = true;

    this.speedLineMat.opacity = 0;
    this.speedLineMesh.visible = false;
  }

  public dispose(): void {
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.speedLineGeo.dispose();
    this.speedLineMat.dispose();
    this.shockwaveGeo.dispose();
    for (let i = 0; i < this.shockwaves.length; i++) {
      this.shockwaves[i].mat.dispose();
    }
    this.cubeShardGeo.dispose();
    this.tetraShardGeo.dispose();
    this.shardMat.dispose();
    this.softTex.dispose();
  }
}
