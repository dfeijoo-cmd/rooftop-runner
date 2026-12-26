import * as THREE from 'three';

const SPARK_POOL_SIZE = 160;
const DUST_POOL_SIZE = 140;
const SPEED_LINE_COUNT = 26;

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
  private readonly dummyScale = new THREE.Vector3();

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

    // Update subtle peripheral speed lines as velocity climbs
    const speedFactor = isPlaying ? THREE.MathUtils.clamp((speed - 18) / 16, 0, 1) : 0;
    const targetOpacity = speedFactor * 0.24;
    this.speedLineMat.opacity += (targetOpacity - this.speedLineMat.opacity) * Math.min(1, dt * 6);
    this.speedLineMesh.visible = this.speedLineMat.opacity > 0.008;

    if (this.speedLineMesh.visible) {
      for (let i = 0; i < SPEED_LINE_COUNT; i++) {
        const line = this.speedLines[i];
        line.z += speed * line.speedMul * 1.45 * dt;
        if (line.z > 9) {
          line.z -= 38;
        }
        this.dummyPos.set(anchorX + line.offsetX, anchorY + line.offsetY, line.z);
        this.dummyScale.set(1, 1, line.length * (0.75 + speedFactor * 0.85));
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
    this.softTex.dispose();
  }
}
