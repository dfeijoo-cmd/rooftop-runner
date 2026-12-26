import * as THREE from 'three';
import { LANE_WIDTH, type LaneIndex, type PlayerBounds } from './Player';

export const TRAIN_ROOF_Y = 3.2;
export const GROUND_COIN_Y = 1.1;
export const ROOF_COIN_Y = 4.3; // 3.2 + 1.1

const DECK_SEGMENT_LENGTH = 32;
const DECK_SEGMENTS_COUNT = 8;
const DECK_RECYCLE_Z = 34;

const TRAIN_WIDTH = 2.15;
const TRAIN_LENGTH = 14;
const RAMP_LENGTH = 6.2;
const LOW_BARRIER_HEIGHT = 1.12;
const HIGH_BARRIER_CLEARANCE = 1.24;
const HIGH_BARRIER_TOP = 2.75;

const OBSTACLE_RECYCLE_Z = 22;
const FIRST_WAVE_Z = -34;
const WAVE_SPACING_MIN = 22;
const WAVE_SPACING_MAX = 28;
const SPAWN_HORIZON_Z = -185;

type ObstacleKind = 'train' | 'ramp_train' | 'low_barrier' | 'high_barrier';

interface ActiveObstacle {
  kind: ObstacleKind;
  lane: LaneIndex;
  group: THREE.Group;
  length: number;
  hasRamp: boolean;
}

export interface CoinSpawnPattern {
  readonly id: number;
  readonly type: 'line' | 'arc' | 'train_roof';
  readonly lane: LaneIndex;
  readonly startZ: number;
  readonly count: number;
  readonly spacing: number;
  readonly baseY: number;
  readonly arcPeakY?: number;
}

export interface TrackCollisionResult {
  crashed: boolean;
  groundY: number;
}

export class TrackManager {
  public readonly group = new THREE.Group();

  private readonly deckSegments: THREE.Group[] = [];
  private readonly pools: Record<ObstacleKind, THREE.Group[]> = {
    train: [],
    ramp_train: [],
    low_barrier: [],
    high_barrier: []
  };
  private readonly activeObstacles: ActiveObstacle[] = [];
  private readonly safeCoinSpawns: CoinSpawnPattern[] = [];

  private nextCoinPatternId = 1;
  private furthestWaveZ = FIRST_WAVE_Z;
  private waveCounter = 0;

  // Shared materials and procedural textures
  private readonly trainBodyMat: THREE.MeshStandardMaterial;
  private readonly trainSideMat: THREE.MeshStandardMaterial;
  private readonly trainFrontMat: THREE.MeshStandardMaterial;
  private readonly trainRoofMat: THREE.MeshStandardMaterial;
  private readonly trainAcMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly headlightGlowMat: THREE.MeshBasicMaterial;
  private readonly taillightMat: THREE.MeshStandardMaterial;
  private readonly rampMat: THREE.MeshStandardMaterial;
  private readonly lowBarrierStripeMat: THREE.MeshStandardMaterial;
  private readonly highBarrierStripeMat: THREE.MeshStandardMaterial;
  private readonly metalFrameMat: THREE.MeshStandardMaterial;
  private readonly warningBeaconMat: THREE.MeshStandardMaterial;

  // Shared geometries
  private readonly trainBodyGeo = new THREE.BoxGeometry(TRAIN_WIDTH, TRAIN_ROOF_Y - 0.1, TRAIN_LENGTH);
  private readonly trainRoofGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.08, 0.18, TRAIN_LENGTH - 0.06);
  private readonly acUnitGeo = new THREE.BoxGeometry(1.15, 0.22, 1.9);
  private readonly acFanGeo = new THREE.BoxGeometry(0.65, 0.04, 0.65);
  private readonly headlightGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12);
  private readonly headlightGlowGeo = new THREE.CircleGeometry(0.32, 12);
  private readonly rampGeo = new THREE.BufferGeometry();

  constructor() {
    this.headlightGeo.rotateX(Math.PI / 2);

    // Build triangular prism ramp geometry sloped from z = +RAMP_LENGTH/2 (y=0) to z = -RAMP_LENGTH/2 (y=TRAIN_ROOF_Y)
    const hw = (TRAIN_WIDTH - 0.12) / 2;
    const rl = RAMP_LENGTH;
    const rh = TRAIN_ROOF_Y;
    const vertices = new Float32Array([
      // Sloped top deck (faces player at +z)
      -hw, 0, rl,   hw, 0, rl,   hw, rh, 0,
      -hw, 0, rl,   hw, rh, 0,  -hw, rh, 0,
      // Left side
      -hw, 0, 0,   -hw, 0, rl,  -hw, rh, 0,
      // Right side
      hw, 0, rl,    hw, 0, 0,    hw, rh, 0,
      // Back wall
      -hw, 0, 0,   -hw, rh, 0,   hw, rh, 0,
      -hw, 0, 0,    hw, rh, 0,   hw, 0, 0
    ]);
    this.rampGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    this.rampGeo.computeVertexNormals();

    // Procedural train textures
    const trainSideTex = this.createTrainSideTexture();
    const trainFrontTex = this.createTrainFrontTexture();
    const lowStripeTex = this.createHazardStripeTexture('#f59e0b', '#18181b');
    const highStripeTex = this.createHazardStripeTexture('#ef4444', '#f8fafc');

    this.trainBodyMat = new THREE.MeshStandardMaterial({
      color: 0xb6c2cf,
      metalness: 0.62,
      roughness: 0.34
    });
    this.trainSideMat = new THREE.MeshStandardMaterial({
      map: trainSideTex,
      emissiveMap: trainSideTex,
      emissive: new THREE.Color(0xffe7b8),
      emissiveIntensity: 0.24,
      metalness: 0.6,
      roughness: 0.35
    });
    this.trainFrontMat = new THREE.MeshStandardMaterial({
      map: trainFrontTex,
      emissiveMap: trainFrontTex,
      emissive: new THREE.Color(0x7dd3fc),
      emissiveIntensity: 0.22,
      metalness: 0.58,
      roughness: 0.32
    });
    this.trainRoofMat = new THREE.MeshStandardMaterial({
      color: 0x3b4654,
      metalness: 0.52,
      roughness: 0.48
    });
    this.trainAcMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.55,
      roughness: 0.42
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff7dc,
      emissive: 0xffd98a,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1
    });
    this.headlightGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a3,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff4d4d,
      emissive: 0xdc2626,
      emissiveIntensity: 1.6,
      roughness: 0.25
    });
    this.rampMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.62,
      roughness: 0.38
    });
    this.lowBarrierStripeMat = new THREE.MeshStandardMaterial({
      map: lowStripeTex,
      roughness: 0.45,
      metalness: 0.2
    });
    this.highBarrierStripeMat = new THREE.MeshStandardMaterial({
      map: highStripeTex,
      roughness: 0.45,
      metalness: 0.2
    });
    this.metalFrameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.65,
      roughness: 0.4
    });
    this.warningBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xff9f1c,
      emissiveIntensity: 1.4,
      roughness: 0.2
    });

    this.buildDeckSegments();
    this.prewarmPools();
    this.reset();
  }

  private createTrainSideTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    // Metallic brushed silver-blue body
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#cad5e2');
    grad.addColorStop(0.5, '#a8b6c7');
    grad.addColorStop(1, '#6b7a8c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    // Transit accent stripe
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 76, 512, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 86, 512, 5);

    // Doors and passenger windows
    for (let i = 0; i < 4; i++) {
      const baseX = i * 128;
      // Door seam
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(baseX + 8, 18, 30, 96);
      // Door glass
      ctx.fillStyle = '#142238';
      ctx.fillRect(baseX + 13, 28, 20, 38);

      // Panoramic window 1 & 2
      for (let w = 0; w < 2; w++) {
        const wx = baseX + 46 + w * 40;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(wx - 2, 26, 34, 42);
        const lit = (i * 2 + w) % 3 !== 1;
        ctx.fillStyle = lit ? '#fde7b4' : '#334d6b';
        ctx.fillRect(wx, 28, 30, 38);
        // Window reflection sheen
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(wx, 28, 10, 38);
      }
    }

    // Subtle horizontal panel line
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0, 114, 512, 3);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createTrainFrontTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#9fb0c4');
    grad.addColorStop(0.55, '#64748b');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Destination LED banner
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(36, 26, 184, 30);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SKYLINE METRO', 128, 41);

    // Windshield
    ctx.fillStyle = '#0c1829';
    ctx.fillRect(24, 68, 208, 86);
    const wGrad = ctx.createLinearGradient(24, 68, 232, 154);
    wGrad.addColorStop(0, 'rgba(125,211,252,0.38)');
    wGrad.addColorStop(0.45, 'rgba(14,165,233,0.08)');
    wGrad.addColorStop(1, 'rgba(255,231,184,0.18)');
    ctx.fillStyle = wGrad;
    ctx.fillRect(28, 72, 200, 78);

    // Accent stripe across nose
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 170, 256, 16);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 186, 256, 8);

    // Lower bumper grill
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(38, 208, 180, 30);
    ctx.fillStyle = '#0f172a';
    for (let x = 48; x < 210; x += 14) {
      ctx.fillRect(x, 214, 8, 18);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createHazardStripeTexture(colorA: string, colorB: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = colorB;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = colorA;
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  private buildDeckSegments(): void {
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x2a3342,
      roughness: 0.88,
      metalness: 0.1
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.7,
      metalness: 0.18
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.32,
      metalness: 0.82
    });
    const tieMat = new THREE.MeshStandardMaterial({
      color: 0x1e2532,
      roughness: 0.92,
      metalness: 0.05
    });
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.25
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.12
    });

    const deckGeo = new THREE.BoxGeometry(9.6, 0.7, DECK_SEGMENT_LENGTH);
    const curbGeo = new THREE.BoxGeometry(0.55, 0.65, DECK_SEGMENT_LENGTH);
    const railGeo = new THREE.BoxGeometry(0.11, 0.12, DECK_SEGMENT_LENGTH);
    const tieGeo = new THREE.BoxGeometry(1.75, 0.06, 0.28);
    const stripGeo = new THREE.BoxGeometry(0.1, 0.06, DECK_SEGMENT_LENGTH);
    const pillarGeo = new THREE.BoxGeometry(1.5, 7.8, 1.5);
    const crossBeamGeo = new THREE.BoxGeometry(9.2, 0.9, 1.6);

    for (let i = 0; i < DECK_SEGMENTS_COUNT; i++) {
      const seg = new THREE.Group();

      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.y = -0.35;
      deck.receiveShadow = true;
      seg.add(deck);

      // Left & right viaduct parapet curbs + thin cyan safety light strips
      for (const side of [-1, 1] as const) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * 4.55, 0.32, 0);
        curb.receiveShadow = true;
        seg.add(curb);

        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(side * 4.26, 0.45, 0);
        seg.add(strip);
      }

      // Twin steel rails & cross-ties for all 3 lanes
      for (const lane of [-1, 0, 1] as const) {
        const lx = lane * LANE_WIDTH;
        const leftRail = new THREE.Mesh(railGeo, railMat);
        leftRail.position.set(lx - 0.56, 0.05, 0);
        const rightRail = new THREE.Mesh(railGeo, railMat);
        rightRail.position.set(lx + 0.56, 0.05, 0);
        seg.add(leftRail, rightRail);

        for (let z = -DECK_SEGMENT_LENGTH / 2 + 1; z < DECK_SEGMENT_LENGTH / 2; z += 2) {
          const tie = new THREE.Mesh(tieGeo, tieMat);
          tie.position.set(lx, 0.02, z);
          seg.add(tie);
        }
      }

      // Concrete viaduct support piers down to the avenue (y = -8)
      const crossBeam = new THREE.Mesh(crossBeamGeo, pillarMat);
      crossBeam.position.set(0, -1.05, 0);
      seg.add(crossBeam);

      for (const px of [-3.3, 3.3]) {
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(px, -4.4, 0);
        seg.add(pillar);
      }

      seg.position.z = -i * DECK_SEGMENT_LENGTH + 8;
      this.deckSegments.push(seg);
      this.group.add(seg);
    }
  }

  private prewarmPools(): void {
    for (let i = 0; i < 6; i++) this.pools.train.push(this.createTrainMesh(false));
    for (let i = 0; i < 4; i++) this.pools.ramp_train.push(this.createTrainMesh(true));
    for (let i = 0; i < 6; i++) this.pools.low_barrier.push(this.createLowBarrierMesh());
    for (let i = 0; i < 5; i++) this.pools.high_barrier.push(this.createHighBarrierMesh());
  }

  private createTrainMesh(withRamp: boolean): THREE.Group {
    const group = new THREE.Group();
    group.visible = false;

    const sideMaterials: THREE.Material[] = [
      this.trainSideMat,   // +x right
      this.trainSideMat,   // -x left
      this.trainRoofMat,   // +y top
      this.trainBodyMat,   // -y bottom
      this.trainFrontMat,  // +z front facing player
      this.trainFrontMat   // -z rear
    ];

    const body = new THREE.Mesh(this.trainBodyGeo, sideMaterials);
    body.position.y = (TRAIN_ROOF_Y - 0.1) / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Walkable metallic roof cap exactly flush at y = TRAIN_ROOF_Y (3.2)
    const roof = new THREE.Mesh(this.trainRoofGeo, this.trainRoofMat);
    roof.position.y = TRAIN_ROOF_Y - 0.09;
    roof.receiveShadow = true;
    group.add(roof);

    // Decorative low-profile rooftop AC units (non-blocking)
    for (const zOff of [-3.6, 0, 3.6]) {
      const ac = new THREE.Mesh(this.acUnitGeo, this.trainAcMat);
      ac.position.set(0, TRAIN_ROOF_Y + 0.09, zOff);
      group.add(ac);

      const fan = new THREE.Mesh(this.acFanGeo, this.metalFrameMat);
      fan.position.set(0, TRAIN_ROOF_Y + 0.21, zOff);
      group.add(fan);
    }

    // Front headlights (two warm emissive lamps + soft glow discs)
    const frontZ = TRAIN_LENGTH / 2 + 0.03;
    for (const hx of [-0.62, 0.62]) {
      const lamp = new THREE.Mesh(this.headlightGeo, this.headlightMat);
      lamp.position.set(hx, 0.88, frontZ);
      group.add(lamp);

      const glow = new THREE.Mesh(this.headlightGlowGeo, this.headlightGlowMat);
      glow.position.set(hx, 0.88, frontZ + 0.05);
      group.add(glow);

      // Rear red taillights
      const tail = new THREE.Mesh(this.headlightGeo, this.taillightMat);
      tail.position.set(hx, 0.88, -frontZ);
      group.add(tail);
    }

    if (withRamp) {
      const ramp = new THREE.Mesh(this.rampGeo, this.rampMat);
      // Starts at front of train (+TRAIN_LENGTH/2) sloping down toward player (+RAMP_LENGTH)
      ramp.position.set(0, 0, TRAIN_LENGTH / 2);
      ramp.receiveShadow = true;
      ramp.castShadow = true;
      group.add(ramp);

      // Yellow safety edge stripes along ramp sides
      const stripeGeo = new THREE.BoxGeometry(0.1, 0.08, RAMP_LENGTH);
      const slopeAngle = Math.atan2(TRAIN_ROOF_Y, RAMP_LENGTH);
      for (const sx of [-0.98, 0.98]) {
        const rail = new THREE.Mesh(stripeGeo, this.warningBeaconMat);
        rail.position.set(sx, TRAIN_ROOF_Y / 2 + 0.04, TRAIN_LENGTH / 2 + RAMP_LENGTH / 2);
        rail.rotation.x = slopeAngle;
        group.add(rail);
      }
    }

    this.group.add(group);
    return group;
  }

  private createLowBarrierMesh(): THREE.Group {
    const group = new THREE.Group();
    group.visible = false;

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.62, 0.34),
      this.lowBarrierStripeMat
    );
    panel.position.y = LOW_BARRIER_HEIGHT - 0.31;
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);

    const legGeo = new THREE.BoxGeometry(0.14, LOW_BARRIER_HEIGHT - 0.15, 0.24);
    for (const lx of [-0.88, 0.88]) {
      const leg = new THREE.Mesh(legGeo, this.metalFrameMat);
      leg.position.set(lx, (LOW_BARRIER_HEIGHT - 0.15) / 2, 0);
      group.add(leg);

      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), this.warningBeaconMat);
      beacon.position.set(lx, LOW_BARRIER_HEIGHT + 0.06, 0);
      group.add(beacon);
    }

    this.group.add(group);
    return group;
  }

  private createHighBarrierMesh(): THREE.Group {
    const group = new THREE.Group();
    group.visible = false;

    const beamHeight = HIGH_BARRIER_TOP - HIGH_BARRIER_CLEARANCE;
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, beamHeight, 0.42),
      this.highBarrierStripeMat
    );
    beam.position.y = HIGH_BARRIER_CLEARANCE + beamHeight / 2;
    beam.castShadow = true;
    group.add(beam);

    const postGeo = new THREE.BoxGeometry(0.14, HIGH_BARRIER_TOP, 0.2);
    for (const px of [-1.08, 1.08]) {
      const post = new THREE.Mesh(postGeo, this.metalFrameMat);
      post.position.set(px, HIGH_BARRIER_TOP / 2, 0);
      post.castShadow = true;
      group.add(post);
    }

    this.group.add(group);
    return group;
  }

  private acquire(kind: ObstacleKind): THREE.Group {
    const pool = this.pools[kind];
    if (pool.length > 0) {
      return pool.pop()!;
    }
    if (kind === 'train') return this.createTrainMesh(false);
    if (kind === 'ramp_train') return this.createTrainMesh(true);
    if (kind === 'low_barrier') return this.createLowBarrierMesh();
    return this.createHighBarrierMesh();
  }

  private release(obs: ActiveObstacle): void {
    obs.group.visible = false;
    this.pools[obs.kind].push(obs.group);
  }

  private spawnObstacle(kind: ObstacleKind, lane: LaneIndex, z: number): void {
    const group = this.acquire(kind);
    group.position.set(lane * LANE_WIDTH, 0, z);
    group.visible = true;

    const isTrain = kind === 'train' || kind === 'ramp_train';
    this.activeObstacles.push({
      kind,
      lane,
      group,
      length: isTrain ? TRAIN_LENGTH : 0.45,
      hasRamp: kind === 'ramp_train'
    });
  }

  private pushCoinPattern(
    type: CoinSpawnPattern['type'],
    lane: LaneIndex,
    startZ: number,
    count: number,
    spacing: number,
    baseY: number,
    arcPeakY?: number
  ): void {
    this.safeCoinSpawns.push({
      id: this.nextCoinPatternId++,
      type,
      lane,
      startZ,
      count,
      spacing,
      baseY,
      arcPeakY
    });
  }

  private spawnWave(z: number): void {
    this.waveCounter++;
    const lanes: LaneIndex[] = [-1, 0, 1];
    // Deterministic-feel varied lane shuffle
    const shuffled = [...lanes].sort(() => Math.random() - 0.5);
    const primaryLane = shuffled[0];
    const secondaryLane = shuffled[1];
    const freeLane = shuffled[2];

    const roll = Math.random();

    if (this.waveCounter === 1) {
      // Friendly opening wave: clear line of coins + one low barrier with arc
      this.spawnObstacle('low_barrier', secondaryLane, z);
      this.pushCoinPattern('arc', secondaryLane, z + 5.2, 5, 2.6, GROUND_COIN_Y, 2.65);
      this.pushCoinPattern('line', freeLane, z + 4, 6, 2.2, GROUND_COIN_Y);
      return;
    }

    if (roll < 0.32) {
      // Climbable ramp train with coins on its roof + barrier in another lane
      this.spawnObstacle('ramp_train', primaryLane, z);
      this.pushCoinPattern('train_roof', primaryLane, z + 4.4, 6, 1.9, ROOF_COIN_Y);
      this.spawnObstacle('low_barrier', secondaryLane, z + 1);
      this.pushCoinPattern('line', freeLane, z + 3, 5, 2.2, GROUND_COIN_Y);
    } else if (roll < 0.62) {
      // Two parallel trains (one solid, one ramp) + safe lane with coins
      this.spawnObstacle('train', primaryLane, z);
      this.pushCoinPattern('train_roof', primaryLane, z + 4.5, 6, 1.85, ROOF_COIN_Y);
      if (Math.random() < 0.65) {
        this.spawnObstacle('high_barrier', secondaryLane, z + 2);
      } else {
        this.spawnObstacle('ramp_train', secondaryLane, z);
      }
      this.pushCoinPattern('line', freeLane, z + 4.5, 7, 2.1, GROUND_COIN_Y);
    } else if (roll < 0.82) {
      // Jump & slide rhythm combo
      this.spawnObstacle('low_barrier', primaryLane, z);
      this.pushCoinPattern('arc', primaryLane, z + 5.2, 5, 2.6, GROUND_COIN_Y, 2.7);
      this.spawnObstacle('high_barrier', secondaryLane, z);
      this.pushCoinPattern('line', freeLane, z + 4, 6, 2.2, GROUND_COIN_Y);
    } else {
      // Single centered train obstacle with coins on roof & flanking jump barrier
      this.spawnObstacle('ramp_train', primaryLane, z);
      this.pushCoinPattern('train_roof', primaryLane, z + 4.2, 5, 2.1, ROOF_COIN_Y);
      this.spawnObstacle('low_barrier', freeLane, z + 1);
      this.pushCoinPattern('arc', freeLane, z + 6.2, 5, 2.6, GROUND_COIN_Y, 2.65);
    }
  }

  public update(dt: number, speed: number): void {
    const dz = speed * dt;

    // Recycle viaduct deck segments
    for (const seg of this.deckSegments) {
      seg.position.z += dz;
      if (seg.position.z > DECK_RECYCLE_Z) {
        seg.position.z -= DECK_SEGMENTS_COUNT * DECK_SEGMENT_LENGTH;
      }
    }

    // Move active obstacles & recycle behind camera
    for (let i = this.activeObstacles.length - 1; i >= 0; i--) {
      const obs = this.activeObstacles[i];
      obs.group.position.z += dz;
      if (obs.group.position.z - obs.length > OBSTACLE_RECYCLE_Z) {
        this.release(obs);
        this.activeObstacles.splice(i, 1);
      }
    }

    // Keep safeCoinSpawns synced with scrolling track
    for (let i = this.safeCoinSpawns.length - 1; i >= 0; i--) {
      const pat = this.safeCoinSpawns[i];
      (pat as { startZ: number }).startZ += dz;
      if (pat.startZ - pat.count * pat.spacing > OBSTACLE_RECYCLE_Z + 12) {
        this.safeCoinSpawns.splice(i, 1);
      }
    }

    // Spawn upcoming waves ahead of horizon
    this.furthestWaveZ += dz;
    while (this.furthestWaveZ > SPAWN_HORIZON_Z) {
      const gap = WAVE_SPACING_MIN + Math.random() * (WAVE_SPACING_MAX - WAVE_SPACING_MIN);
      this.furthestWaveZ -= gap;
      this.spawnWave(this.furthestWaveZ);
    }
  }

  public getSafeCoinSpawns(): readonly CoinSpawnPattern[] {
    return this.safeCoinSpawns;
  }

  public resolveCollision(bounds: PlayerBounds, previousY: number): TrackCollisionResult {
    let groundY = 0;

    for (const obs of this.activeObstacles) {
      const ox = obs.group.position.x;
      const oz = obs.group.position.z;

      if (obs.kind === 'low_barrier') {
        const overlapX = bounds.maxX > ox - 1.05 && bounds.minX < ox + 1.05;
        const overlapZ = bounds.maxZ > oz - 0.24 && bounds.minZ < oz + 0.24;
        if (overlapX && overlapZ && bounds.minY < LOW_BARRIER_HEIGHT - 0.2) {
          return { crashed: true, groundY };
        }
        continue;
      }

      if (obs.kind === 'high_barrier') {
        const overlapX = bounds.maxX > ox - 1.05 && bounds.minX < ox + 1.05;
        const overlapZ = bounds.maxZ > oz - 0.28 && bounds.minZ < oz + 0.28;
        if (overlapX && overlapZ && bounds.maxY > HIGH_BARRIER_CLEARANCE) {
          return { crashed: true, groundY };
        }
        continue;
      }

      // Train or ramp_train
      const halfW = TRAIN_WIDTH / 2 - 0.08;
      const overlapX = bounds.maxX > ox - halfW && bounds.minX < ox + halfW;
      if (!overlapX) continue;

      const trainMinZ = oz - TRAIN_LENGTH / 2;
      const trainMaxZ = oz + TRAIN_LENGTH / 2;

      // Sloped access ramp at +z end of ramp_train
      if (obs.hasRamp) {
        const rampStartZ = trainMaxZ + RAMP_LENGTH;
        if (bounds.minZ <= rampStartZ && bounds.maxZ >= trainMaxZ) {
          const playerZ = (bounds.minZ + bounds.maxZ) * 0.5;
          const t = THREE.MathUtils.clamp((rampStartZ - playerZ) / RAMP_LENGTH, 0, 1);
          const rampY = t * TRAIN_ROOF_Y;
          if (rampY > groundY) {
            groundY = rampY;
          }
          continue;
        }
      }

      // Solid train car overlap
      if (bounds.maxZ > trainMinZ && bounds.minZ < trainMaxZ) {
        // Walkable roof if approaching from above or near roof height (or from ramp!)
        if (previousY >= TRAIN_ROOF_Y - 0.65 || bounds.minY >= TRAIN_ROOF_Y - 0.55) {
          if (TRAIN_ROOF_Y > groundY) {
            groundY = TRAIN_ROOF_Y;
          }
        } else {
          return { crashed: true, groundY };
        }
      }
    }

    return { crashed: false, groundY };
  }

  public reset(): void {
    for (const obs of this.activeObstacles) {
      this.release(obs);
    }
    this.activeObstacles.length = 0;
    this.safeCoinSpawns.length = 0;
    this.waveCounter = 0;
    this.furthestWaveZ = FIRST_WAVE_Z;

    for (let i = 0; i < this.deckSegments.length; i++) {
      this.deckSegments[i].position.z = -i * DECK_SEGMENT_LENGTH + 8;
    }

    // Seed initial waves ahead so scene looks rich immediately
    let z = FIRST_WAVE_Z;
    while (z > SPAWN_HORIZON_Z) {
      this.spawnWave(z);
      z -= WAVE_SPACING_MIN + Math.random() * (WAVE_SPACING_MAX - WAVE_SPACING_MIN);
      this.furthestWaveZ = z;
    }
  }
}
