import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LANE_WIDTH, type LaneIndex, type PlayerBounds } from './Player';
import { TextureFactory } from './TextureFactory';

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

type ObstacleKind = 'train' | 'ramp_train' | 'moving_train' | 'low_barrier' | 'high_barrier';

interface ActiveObstacle {
  kind: ObstacleKind;
  lane: LaneIndex;
  group: THREE.Group;
  length: number;
  hasRamp: boolean;
  extraSpeed: number;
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

  private readonly textures: TextureFactory;
  private readonly deckSegments: THREE.Group[] = [];
  private readonly pools: Record<ObstacleKind, THREE.Group[]> = {
    train: [],
    ramp_train: [],
    moving_train: [],
    low_barrier: [],
    high_barrier: []
  };
  private readonly activeObstacles: ActiveObstacle[] = [];
  private readonly safeCoinSpawns: CoinSpawnPattern[] = [];
  private readonly allTrainGroups: THREE.Group[] = [];
  private customTrainTemplate: THREE.Group | null = null;

  private nextCoinPatternId = 1;
  private furthestWaveZ = FIRST_WAVE_Z;
  private waveCounter = 0;
  private trainDestinationCursor = 0;

  // Shared PBR materials
  private readonly trainBodyMat: THREE.MeshStandardMaterial;
  private readonly trainSideMat: THREE.MeshStandardMaterial;
  private readonly trainWindshieldMat: THREE.MeshStandardMaterial;
  private readonly trainDestinationMats: THREE.MeshStandardMaterial[] = [];
  private readonly trainRoofMat: THREE.MeshStandardMaterial;
  private readonly trainRoofTrimMat: THREE.MeshStandardMaterial;
  private readonly trainAcMat: THREE.MeshStandardMaterial;
  private readonly pantographMat: THREE.MeshStandardMaterial;
  private readonly barcaBlueMat: THREE.MeshStandardMaterial;
  private readonly barcaGranaMat: THREE.MeshStandardMaterial;
  private readonly barcaGoldMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly movingHeadlightMat: THREE.MeshStandardMaterial;
  private readonly headlightGlowMat: THREE.SpriteMaterial;
  private readonly movingHeadlightGlowMat: THREE.SpriteMaterial;
  private readonly taillightMat: THREE.MeshStandardMaterial;
  private readonly rampMat: THREE.MeshStandardMaterial;
  private readonly lowBarrierStripeMat: THREE.MeshStandardMaterial;
  private readonly highBarrierStripeMat: THREE.MeshStandardMaterial;
  private readonly metalFrameMat: THREE.MeshStandardMaterial;
  private readonly warningBeaconMat: THREE.MeshStandardMaterial;

  // Shared geometries
  private readonly trainBodyGeo = new THREE.BoxGeometry(
    TRAIN_WIDTH,
    TRAIN_ROOF_Y - 0.12,
    TRAIN_LENGTH - 0.24
  );
  private readonly trainRoofGeo = new THREE.BoxGeometry(
    TRAIN_WIDTH - 0.08,
    0.16,
    TRAIN_LENGTH - 0.14
  );
  private readonly sideStripeGoldGeo = new THREE.BoxGeometry(0.036, 0.046, TRAIN_LENGTH - 0.3);
  private readonly sideDoorFrameVGeo = new THREE.BoxGeometry(0.038, 2.38, 0.085);
  private readonly sideWindowTrimGeo = new THREE.BoxGeometry(0.042, 0.062, TRAIN_LENGTH - 0.28);
  private readonly sideSkirtTrimGeo = new THREE.BoxGeometry(0.045, 0.08, TRAIN_LENGTH - 0.3);
  private readonly noseStripeBlueGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.08, 0.2, 0.04);
  private readonly noseStripeGranaGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.08, 0.2, 0.04);
  private readonly noseStripeGoldGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.04, 0.045, 0.045);
  private readonly noseBevelGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.1, 1.24, 0.32);
  private readonly noseBrowGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.12, 0.24, 0.28);
  private readonly nosePillarGeo = new THREE.BoxGeometry(0.14, 1.18, 0.24);
  private readonly windshieldGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.42, 0.94, 0.08);
  private readonly windshieldMullionGeo = new THREE.BoxGeometry(0.06, 0.96, 0.09);
  private readonly windshieldFrameHGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.22, 0.09, 0.14);
  private readonly ledHousingGeo = new THREE.BoxGeometry(1.78, 0.44, 0.18);
  private readonly ledTrimHGeo = new THREE.BoxGeometry(1.86, 0.055, 0.22);
  private readonly ledTrimVGeo = new THREE.BoxGeometry(0.055, 0.48, 0.22);
  private readonly ledScreenGeo = new THREE.PlaneGeometry(1.64, 0.33);
  private readonly bumperGeo = new THREE.BoxGeometry(TRAIN_WIDTH + 0.02, 0.32, 0.38);
  private readonly bumperSkirtGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.18, 0.28, 0.28);
  private readonly headlightBezelGeo = new THREE.CylinderGeometry(0.19, 0.21, 0.08, 16);
  private readonly acUnitGeo = new THREE.BoxGeometry(1.26, 0.22, 2.25);
  private readonly acRailGeo = new THREE.BoxGeometry(1.32, 0.06, 0.14);
  private readonly roofProfileGeo = new THREE.BoxGeometry(0.09, 0.08, TRAIN_LENGTH - 0.4);
  private readonly roofCrossRibGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.18, 0.032, 0.09);
  private readonly roofWalkwayEdgeGeo = new THREE.BoxGeometry(0.044, 0.022, TRAIN_LENGTH - 0.6);
  private readonly pantoBarGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.25, 8);
  private readonly pantoShoeGeo = new THREE.BoxGeometry(1.35, 0.05, 0.16);
  private readonly headlightGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.09, 14);
  private readonly rampGeo = new THREE.BufferGeometry();

  constructor(textures?: TextureFactory) {
    this.textures = textures ?? new TextureFactory(16);
    this.headlightGeo.rotateX(Math.PI / 2);
    this.headlightBezelGeo.rotateX(Math.PI / 2);

    // Triangular prism ramp geometry sloped from z = +RAMP_LENGTH (y=0) to z = 0 (y=TRAIN_ROOF_Y)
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
    const uvs = new Float32Array([
      0, 0,  1, 0,  1, 2,
      0, 0,  1, 2,  0, 2,
      0, 0,  1, 0,  0, 1,
      1, 0,  0, 0,  0, 1,
      0, 0,  0, 1,  1, 1,
      0, 0,  1, 1,  1, 0
    ]);
    this.rampGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    this.rampGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.rampGeo.computeVertexNormals();

    // Real CC0 photographic PBR textures (Poly Haven metal & concrete) + HD train PBR sets
    const realMetalBody = this.textures.getRealMetalPbr(2, 1);
    const realMetalRoof = this.textures.getRealMetalPbr(1, 4);
    const trainSidePbr = this.textures.getTrainSidePbr();
    const hvacGrillePbr = this.textures.getHvacGrillePbr();
    const yellowBarrierPbr = this.textures.getHazardBarrierPbr('yellow');
    const redBarrierPbr = this.textures.getHazardBarrierPbr('red');

    this.trainBodyMat = new THREE.MeshStandardMaterial({
      color: 0x56606e,
      map: realMetalBody.map,
      normalMap: realMetalBody.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: realMetalBody.roughnessMap,
      metalness: 0.74,
      roughness: 0.42,
      envMapIntensity: 0.9
    });
    // HD 1024x512 train side: panels, rivets, rubber-gasket double doors, deep panoramic windows & weathered Blaugrana stripe
    this.trainSideMat = new THREE.MeshStandardMaterial({
      map: trainSidePbr.map,
      normalMap: trainSidePbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: trainSidePbr.roughnessMap,
      emissiveMap: trainSidePbr.emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.9,
      metalness: 0.56,
      roughness: 0.92,
      envMapIntensity: 0.92
    });
    this.barcaBlueMat = new THREE.MeshStandardMaterial({
      color: 0x004d98,
      normalMap: realMetalBody.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: realMetalBody.roughnessMap,
      metalness: 0.58,
      roughness: 0.34,
      envMapIntensity: 0.88
    });
    this.barcaGranaMat = new THREE.MeshStandardMaterial({
      color: 0xa50044,
      normalMap: realMetalBody.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: realMetalBody.roughnessMap,
      metalness: 0.58,
      roughness: 0.34,
      envMapIntensity: 0.88
    });
    this.barcaGoldMat = new THREE.MeshStandardMaterial({
      color: 0xedbb00,
      metalness: 0.78,
      roughness: 0.26,
      envMapIntensity: 0.95
    });
    this.trainWindshieldMat = new THREE.MeshStandardMaterial({
      color: 0x0b1522,
      emissive: 0x102238,
      emissiveIntensity: 0.22,
      metalness: 0.92,
      roughness: 0.08,
      envMapIntensity: 1.25
    });
    for (const label of ["LOS KAKA'S", 'CAMP NOU', 'BARÇA EXPRESS'] as const) {
      const destTex = this.textures.getTrainDestinationTexture(label);
      this.trainDestinationMats.push(
        new THREE.MeshStandardMaterial({
          map: destTex.map,
          emissiveMap: destTex.emissiveMap,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.28,
          roughness: 0.28,
          metalness: 0.15,
          envMapIntensity: 0.35
        })
      );
    }
    // HD corrugated steel roof with maintenance hatches, louvers & calibrated roughnessMap for controlled HDRI reflection
    const corrugatedRoofPbr = this.textures.getTrainRoofPbr();
    this.trainRoofMat = new THREE.MeshStandardMaterial({
      color: 0xaeb9c6,
      map: corrugatedRoofPbr.map,
      normalMap: corrugatedRoofPbr.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: corrugatedRoofPbr.roughnessMap,
      metalness: 0.76,
      roughness: 0.95,
      envMapIntensity: 0.92
    });
    this.trainRoofTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc2cdd9,
      metalness: 0.84,
      roughness: 0.28,
      envMapIntensity: 0.95
    });
    this.trainAcMat = new THREE.MeshStandardMaterial({
      map: hvacGrillePbr.map,
      normalMap: hvacGrillePbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: hvacGrillePbr.roughnessMap,
      metalness: 0.65,
      roughness: 0.42,
      envMapIntensity: 0.75
    });
    this.pantographMat = new THREE.MeshStandardMaterial({
      color: 0x2a313b,
      normalMap: realMetalBody.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: realMetalBody.roughnessMap,
      metalness: 0.8,
      roughness: 0.36,
      envMapIntensity: 0.85
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffe2a6,
      emissiveIntensity: 1.9,
      roughness: 0.14,
      metalness: 0.1
    });
    this.movingHeadlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff2c2,
      emissiveIntensity: 2.8,
      roughness: 0.1,
      metalness: 0.1
    });
    const headlightGlowMap = this.textures.getHeadlightGlowTexture();
    this.headlightGlowMat = new THREE.SpriteMaterial({
      map: headlightGlowMap,
      color: 0xffe8b8,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.movingHeadlightGlowMat = new THREE.SpriteMaterial({
      map: headlightGlowMap,
      color: 0xfff4cc,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xe63232,
      emissive: 0xd91c1c,
      emissiveIntensity: 2.1,
      roughness: 0.18
    });
    this.rampMat = new THREE.MeshStandardMaterial({
      map: realMetalRoof.map,
      normalMap: realMetalRoof.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: realMetalRoof.roughnessMap,
      color: 0x6c7785,
      metalness: 0.74,
      roughness: 0.4,
      envMapIntensity: 0.9
    });
    this.lowBarrierStripeMat = new THREE.MeshStandardMaterial({
      map: yellowBarrierPbr.map,
      normalMap: yellowBarrierPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: yellowBarrierPbr.roughnessMap,
      roughness: 0.56,
      metalness: 0.22,
      envMapIntensity: 0.65
    });
    this.highBarrierStripeMat = new THREE.MeshStandardMaterial({
      map: redBarrierPbr.map,
      normalMap: redBarrierPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: redBarrierPbr.roughnessMap,
      roughness: 0.56,
      metalness: 0.22,
      envMapIntensity: 0.65
    });
    this.metalFrameMat = new THREE.MeshStandardMaterial({
      color: 0x2d343e,
      normalMap: realMetalBody.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: realMetalBody.roughnessMap,
      metalness: 0.78,
      roughness: 0.38,
      envMapIntensity: 0.85
    });
    this.warningBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xf5be36,
      emissive: 0xe69500,
      emissiveIntensity: 1.85,
      roughness: 0.2
    });

    this.buildDeckSegments();
    this.prewarmPools();
    this.reset();
  }

  private buildDeckSegments(): void {
    // Real CC0 photographic concrete & dark steel PBR textures for the viaduct
    const concretePbr = this.textures.getRealConcretePbr(2, 6);
    const concreteTrimPbr = this.textures.getRealConcretePbr(1, 3);
    const railMetalPbr = this.textures.getRealMetalPbr(1, 4);

    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x7a8088,
      map: concretePbr.map,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: concretePbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.05,
      envMapIntensity: 0.65
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x6c727b,
      map: concreteTrimPbr.map,
      normalMap: concreteTrimPbr.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: concreteTrimPbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.55
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      map: railMetalPbr.map,
      normalMap: railMetalPbr.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: railMetalPbr.roughnessMap,
      roughness: 0.32,
      metalness: 0.82,
      emissive: 0x000000,
      envMapIntensity: 0.95
    });
    const tieMat = new THREE.MeshStandardMaterial({
      color: 0x26221f,
      roughness: 0.92,
      metalness: 0.06
    });
    const gantrySteelMat = new THREE.MeshStandardMaterial({
      color: 0x454d58,
      map: railMetalPbr.map,
      normalMap: railMetalPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: railMetalPbr.roughnessMap,
      roughness: 0.4,
      metalness: 0.78,
      envMapIntensity: 0.85
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x626870,
      map: concreteTrimPbr.map,
      normalMap: concreteTrimPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: concreteTrimPbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.05,
      envMapIntensity: 0.5
    });

    const deckGeo = new THREE.BoxGeometry(9.2, 0.72, DECK_SEGMENT_LENGTH);
    const curbGeo = new THREE.BoxGeometry(0.28, 0.24, DECK_SEGMENT_LENGTH);
    const railGeo = new THREE.BoxGeometry(0.11, 0.13, DECK_SEGMENT_LENGTH);
    const tieGeo = new THREE.BoxGeometry(1.78, 0.07, 0.28);
    const railingPostGeo = new THREE.BoxGeometry(0.065, 0.76, 0.065);
    const railingBarGeo = new THREE.CylinderGeometry(0.026, 0.026, DECK_SEGMENT_LENGTH, 8);
    railingBarGeo.rotateX(Math.PI / 2);

    const pillarGeo = new THREE.BoxGeometry(1.45, 7.1, 1.45);
    const crossBeamGeo = new THREE.BoxGeometry(8.9, 0.86, 1.55);

    for (let i = 0; i < DECK_SEGMENTS_COUNT; i++) {
      const seg = new THREE.Group();

      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.y = -0.36;
      deck.receiveShadow = true;
      seg.add(deck);

      // Left & right slim concrete edge curbs + low open metallic railings so the avenue below stays visible
      for (const side of [-1, 1] as const) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * 4.46, 0.12, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        seg.add(curb);

        for (const barY of [0.54, 0.88]) {
          const handrail = new THREE.Mesh(railingBarGeo, gantrySteelMat);
          handrail.position.set(side * 4.48, barY, 0);
          handrail.castShadow = true;
          seg.add(handrail);
        }

        for (let pz = -DECK_SEGMENT_LENGTH / 2 + 2; pz < DECK_SEGMENT_LENGTH / 2; pz += 4) {
          const post = new THREE.Mesh(railingPostGeo, gantrySteelMat);
          post.position.set(side * 4.48, 0.56, pz);
          post.castShadow = true;
          seg.add(post);
        }
      }

      // Worn dark steel twin rails & sleepers across all 3 lanes
      for (const lane of [-1, 0, 1] as const) {
        const lx = lane * LANE_WIDTH;
        const leftRail = new THREE.Mesh(railGeo, railMat);
        leftRail.position.set(lx - 0.56, 0.06, 0);
        leftRail.castShadow = true;
        leftRail.receiveShadow = true;

        const rightRail = new THREE.Mesh(railGeo, railMat);
        rightRail.position.set(lx + 0.56, 0.06, 0);
        rightRail.castShadow = true;
        rightRail.receiveShadow = true;
        seg.add(leftRail, rightRail);

        for (let z = -DECK_SEGMENT_LENGTH / 2 + 1; z < DECK_SEGMENT_LENGTH / 2; z += 1.8) {
          const tie = new THREE.Mesh(tieGeo, tieMat);
          tie.position.set(lx, 0.02, z);
          tie.receiveShadow = true;
          seg.add(tie);
        }
      }

      // Concrete viaduct support piers descending to the lower avenue (y = -7.2)
      const crossBeam = new THREE.Mesh(crossBeamGeo, pillarMat);
      crossBeam.position.set(0, -1.04, 0);
      seg.add(crossBeam);

      for (const px of [-3.15, 3.15]) {
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(px, -4.15, 0);
        seg.add(pillar);
      }

      seg.position.z = -i * DECK_SEGMENT_LENGTH + 8;
      this.deckSegments.push(seg);
      this.group.add(seg);
    }
  }

  private prewarmPools(): void {
    for (let i = 0; i < 6; i++) this.pools.train.push(this.createTrainMesh(false, false));
    for (let i = 0; i < 4; i++) this.pools.ramp_train.push(this.createTrainMesh(true, false));
    for (let i = 0; i < 4; i++) this.pools.moving_train.push(this.createTrainMesh(false, true));
    for (let i = 0; i < 6; i++) this.pools.low_barrier.push(this.createLowBarrierMesh());
    for (let i = 0; i < 5; i++) this.pools.high_barrier.push(this.createHighBarrierMesh());
  }

  /**
   * Optionally replaces the procedural train hulls across all pooled and active
   * trains when public/assets/models/train.glb is available. Climbable ramps
   * remain intact on ramp trains.
   */
  public attachTrainGltfModel(gltf: GLTF): void {
    const template = new THREE.Group();
    const cloned = gltf.scene.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    template.add(cloned);

    // Normalize GLB dimensions to match physical collision envelope (TRAIN_WIDTH x TRAIN_ROOF_Y x TRAIN_LENGTH)
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    if (size.x > 0.001 && size.y > 0.001 && size.z > 0.001) {
      cloned.scale.set(
        TRAIN_WIDTH / size.x,
        TRAIN_ROOF_Y / size.y,
        TRAIN_LENGTH / size.z
      );
      box.setFromObject(cloned);
      box.getCenter(center);
      cloned.position.x -= center.x;
      cloned.position.z -= center.z;
      cloned.position.y -= box.min.y;
    }

    this.customTrainTemplate = template;
    for (const trainGroup of this.allTrainGroups) {
      this.applyCustomTrainToGroup(trainGroup);
    }
  }

  private applyCustomTrainToGroup(trainGroup: THREE.Group): void {
    if (!this.customTrainTemplate) return;
    const proceduralHull = trainGroup.getObjectByName('proceduralHull');
    if (proceduralHull) {
      proceduralHull.visible = false;
    }
    const existingCustom = trainGroup.getObjectByName('customTrainGltf');
    if (existingCustom) {
      trainGroup.remove(existingCustom);
    }
    const instance = this.customTrainTemplate.clone(true);
    instance.name = 'customTrainGltf';
    trainGroup.add(instance);
  }

  private createTrainMesh(withRamp: boolean, isMoving = false): THREE.Group {
    const group = new THREE.Group();
    group.visible = false;

    const hullGroup = new THREE.Group();
    hullGroup.name = 'proceduralHull';
    group.add(hullGroup);

    // Illuminated passenger cabin side panels (+x/-x) + brushed steel roof & nose/rear
    const sideMaterials: THREE.Material[] = [
      this.trainSideMat, // +x right (lit warm/cool cabin windows)
      this.trainSideMat, // -x left (lit warm/cool cabin windows)
      this.trainRoofMat, // +y top
      this.trainBodyMat, // -y bottom
      this.trainBodyMat, // +z front facing player
      this.trainBodyMat // -z rear
    ];

    const body = new THREE.Mesh(this.trainBodyGeo, sideMaterials);
    body.position.y = (TRAIN_ROOF_Y - 0.12) / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hullGroup.add(body);

    // Sleek metallic side edge moldings, window fascia rails & door-bay vertical frame dividers
    // (lets the weathered, riveted Blaugrana texture show cleanly between the gold trim rails)
    const halfW = TRAIN_WIDTH / 2;
    for (const side of [-1, 1] as const) {
      const sideX = side * (halfW + 0.009);

      // Gold metallic trim rails framing the weathered Blaugrana stripe on the HD texture
      const topGold = new THREE.Mesh(this.sideStripeGoldGeo, this.barcaGoldMat);
      topGold.position.set(sideX, 1.26, 0);
      hullGroup.add(topGold);

      const botGold = new THREE.Mesh(this.sideStripeGoldGeo, this.barcaGoldMat);
      botGold.position.set(sideX, 0.80, 0);
      hullGroup.add(botGold);

      // Upper roofline drip rail & window sill trim framing the panoramic window band
      const upperTrim = new THREE.Mesh(this.sideWindowTrimGeo, this.trainRoofTrimMat);
      upperTrim.position.set(sideX, 2.86, 0);
      hullGroup.add(upperTrim);

      const lowerSkirtTrim = new THREE.Mesh(this.sideSkirtTrimGeo, this.metalFrameMat);
      lowerSkirtTrim.position.set(sideX, 0.16, 0);
      hullGroup.add(lowerSkirtTrim);

      // Subtle dark anodized vertical door-frame / bay mullions catching specular light when dodging past
      for (const fz of [-5.12, -3.45, -1.72, -0.05, 1.68, 3.35, 5.08]) {
        const doorFrame = new THREE.Mesh(this.sideDoorFrameVGeo, this.metalFrameMat);
        doorFrame.position.set(side * (halfW + 0.006), 1.56, fz);
        hullGroup.add(doorFrame);
      }
    }

    // High-contrast walkable corrugated-steel roof flush at y = TRAIN_ROOF_Y (3.2)
    const roof = new THREE.Mesh(this.trainRoofGeo, this.trainRoofMat);
    roof.position.y = TRAIN_ROOF_Y - 0.08;
    roof.castShadow = true;
    roof.receiveShadow = true;
    hullGroup.add(roof);

    // Well-defined metallic roof edge border rails along left & right sides
    for (const rx of [-0.96, 0.96]) {
      const profileRail = new THREE.Mesh(this.roofProfileGeo, this.trainRoofTrimMat);
      profileRail.position.set(rx, TRAIN_ROOF_Y + 0.04, 0);
      profileRail.castShadow = true;
      profileRail.receiveShadow = true;
      hullGroup.add(profileRail);
    }

    // Subtle flush metallic walkway edge strips & transverse roof seam ribs for solid tactile contrast
    for (const wx of [-0.36, 0.36]) {
      const walkwayEdge = new THREE.Mesh(this.roofWalkwayEdgeGeo, this.trainRoofTrimMat);
      walkwayEdge.position.set(wx, TRAIN_ROOF_Y + 0.011, 0);
      walkwayEdge.receiveShadow = true;
      hullGroup.add(walkwayEdge);
    }
    for (const rz of [-5.1, -1.7, 1.7, 5.1]) {
      const crossRib = new THREE.Mesh(this.roofCrossRibGeo, this.metalFrameMat);
      crossRib.position.set(0, TRAIN_ROOF_Y + 0.016, rz);
      crossRib.receiveShadow = true;
      hullGroup.add(crossRib);
    }

    // Aerodynamic beveled nose with recessed framed panoramic windshield, LED bezel & beveled bumper (+z)
    const frontFaceZ = (TRAIN_LENGTH - 0.24) / 2;
    if (!withRamp) {
      // Lower sloped aerodynamic nose fairing
      const noseLower = new THREE.Mesh(this.noseBevelGeo, this.trainBodyMat);
      noseLower.position.set(0, 0.9, frontFaceZ + 0.1);
      noseLower.rotation.x = -0.18;
      noseLower.castShadow = true;
      noseLower.receiveShadow = true;
      hullGroup.add(noseLower);

      const noseBlue = new THREE.Mesh(this.noseStripeBlueGeo, this.barcaBlueMat);
      noseBlue.position.set(0, 1.32, frontFaceZ + 0.19);
      noseBlue.rotation.x = -0.18;
      hullGroup.add(noseBlue);

      const noseGrana = new THREE.Mesh(this.noseStripeGranaGeo, this.barcaGranaMat);
      noseGrana.position.set(0, 1.11, frontFaceZ + 0.23);
      noseGrana.rotation.x = -0.18;
      hullGroup.add(noseGrana);

      const noseGold = new THREE.Mesh(this.noseStripeGoldGeo, this.barcaGoldMat);
      noseGold.position.set(0, 1.435, frontFaceZ + 0.17);
      noseGold.rotation.x = -0.18;
      hullGroup.add(noseGold);

      // Sloped upper forehead brow transitioning smoothly into the reflective roof
      const noseBrow = new THREE.Mesh(this.noseBrowGeo, this.trainRoofTrimMat);
      noseBrow.position.set(0, 3.04, frontFaceZ - 0.04);
      noseBrow.rotation.x = -0.35;
      noseBrow.castShadow = true;
      hullGroup.add(noseBrow);

      // Left & right sculpted A-pillars + top/bottom metallic frame creating recessed windshield bay
      const wsCenterY = 2.02;
      const wsCenterZ = frontFaceZ + 0.06;
      const wsTilt = -0.24;
      const wsGroup = new THREE.Group();
      wsGroup.position.set(0, wsCenterY, wsCenterZ);
      wsGroup.rotation.x = wsTilt;

      // Recessed highly-reflective dark panoramic glass
      const windshield = new THREE.Mesh(this.windshieldGeo, this.trainWindshieldMat);
      windshield.position.set(0, 0, -0.02);
      windshield.castShadow = true;
      windshield.receiveShadow = true;
      wsGroup.add(windshield);

      // Center metallic mullion & surrounding bezel frame
      const mullion = new THREE.Mesh(this.windshieldMullionGeo, this.metalFrameMat);
      mullion.position.set(0, 0, 0.01);
      wsGroup.add(mullion);

      for (const fy of [-0.51, 0.51]) {
        const frameBar = new THREE.Mesh(this.windshieldFrameHGeo, this.trainRoofTrimMat);
        frameBar.position.set(0, fy, 0.06);
        wsGroup.add(frameBar);
      }

      for (const side of [-1, 1] as const) {
        const aPillar = new THREE.Mesh(this.nosePillarGeo, this.metalFrameMat);
        aPillar.position.set(side * (TRAIN_WIDTH / 2 - 0.14), 0.02, 0.05);
        aPillar.castShadow = true;
        wsGroup.add(aPillar);
      }
      hullGroup.add(wsGroup);

      // Well-framed front LED destination display above windshield cycling LOS KAKA'S / CAMP NOU / BARÇA EXPRESS
      const destMat =
        this.trainDestinationMats[this.trainDestinationCursor % this.trainDestinationMats.length];
      this.trainDestinationCursor++;

      const ledGroup = new THREE.Group();
      ledGroup.position.set(0, 2.74, frontFaceZ + 0.03);
      ledGroup.rotation.x = -0.14;

      const ledHousing = new THREE.Mesh(this.ledHousingGeo, this.metalFrameMat);
      ledHousing.castShadow = true;
      ledGroup.add(ledHousing);

      for (const ly of [-0.22, 0.22]) {
        const trimH = new THREE.Mesh(this.ledTrimHGeo, this.trainRoofTrimMat);
        trimH.position.set(0, ly, 0.01);
        ledGroup.add(trimH);
      }
      for (const side of [-1, 1] as const) {
        const trimV = new THREE.Mesh(this.ledTrimVGeo, this.trainRoofTrimMat);
        trimV.position.set(side * 0.9, 0, 0.01);
        ledGroup.add(trimV);
      }

      const ledScreen = new THREE.Mesh(this.ledScreenGeo, destMat);
      ledScreen.position.set(0, 0, 0.095);
      ledGroup.add(ledScreen);
      hullGroup.add(ledGroup);

      // Beveled protruding bumper + angled lower cowcatcher skirt
      const bumper = new THREE.Mesh(this.bumperGeo, this.metalFrameMat);
      bumper.position.set(0, 0.32, frontFaceZ + 0.22);
      bumper.rotation.x = -0.12;
      bumper.castShadow = true;
      bumper.receiveShadow = true;
      hullGroup.add(bumper);

      const bumperSkirt = new THREE.Mesh(this.bumperSkirtGeo, this.metalFrameMat);
      bumperSkirt.position.set(0, 0.14, frontFaceZ + 0.16);
      bumperSkirt.rotation.x = 0.42;
      bumperSkirt.castShadow = true;
      hullGroup.add(bumperSkirt);

      // Moving express trains also sport an illuminated roof warning beacon bar
      if (isMoving) {
        const roofBeacon = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.12, 0.22),
          this.warningBeaconMat
        );
        roofBeacon.position.set(0, TRAIN_ROOF_Y + 0.08, frontFaceZ - 0.55);
        hullGroup.add(roofBeacon);
      }
    }

    // Rear bumper skirt
    const rearBumper = new THREE.Mesh(this.bumperGeo, this.metalFrameMat);
    rearBumper.position.set(0, 0.24, -frontFaceZ - 0.1);
    rearBumper.castShadow = true;
    rearBumper.receiveShadow = true;
    hullGroup.add(rearBumper);

    // Dark low-profile rooftop HVAC modules with textured ventilation louver grilles & structural ribs
    for (const zOff of [-3.6, 0.2, 3.8]) {
      const ac = new THREE.Mesh(this.acUnitGeo, this.trainAcMat);
      ac.position.set(0, TRAIN_ROOF_Y + 0.11, zOff);
      ac.castShadow = true;
      ac.receiveShadow = true;
      hullGroup.add(ac);

      for (const rz of [-1.06, 0, 1.06]) {
        const rib = new THREE.Mesh(this.acRailGeo, this.metalFrameMat);
        rib.position.set(0, TRAIN_ROOF_Y + 0.22, zOff + rz);
        rib.castShadow = true;
        rib.receiveShadow = true;
        hullGroup.add(rib);
      }
    }

    // Articulated low-profile pantograph frame near rear end of roof
    const pantoZ = -5.4;
    const armA = new THREE.Mesh(this.pantoBarGeo, this.pantographMat);
    armA.position.set(-0.32, TRAIN_ROOF_Y + 0.22, pantoZ);
    armA.rotation.x = 1.25;
    armA.castShadow = true;
    hullGroup.add(armA);

    const armB = new THREE.Mesh(this.pantoBarGeo, this.pantographMat);
    armB.position.set(0.32, TRAIN_ROOF_Y + 0.22, pantoZ);
    armB.rotation.x = 1.25;
    armB.castShadow = true;
    hullGroup.add(armB);

    const shoe = new THREE.Mesh(this.pantoShoeGeo, this.pantographMat);
    shoe.position.set(0, TRAIN_ROOF_Y + 0.36, pantoZ + 0.56);
    shoe.castShadow = true;
    hullGroup.add(shoe);

    // Headlights with recessed metallic bezels & soft circular additive radial glow sprites (zero polygon cones)
    const lampZ = frontFaceZ + (withRamp ? 0.04 : 0.28);
    const activeHeadlightMat = isMoving ? this.movingHeadlightMat : this.headlightMat;
    const activeGlowMat = isMoving ? this.movingHeadlightGlowMat : this.headlightGlowMat;
    const glowScale = isMoving ? 2.55 : 1.5;
    for (const hx of [-0.62, 0.62]) {
      if (!withRamp) {
        const bezel = new THREE.Mesh(this.headlightBezelGeo, this.metalFrameMat);
        bezel.position.set(hx, 0.78, lampZ - 0.02);
        hullGroup.add(bezel);
      }

      const lamp = new THREE.Mesh(this.headlightGeo, activeHeadlightMat);
      lamp.position.set(hx, 0.78, lampZ);
      hullGroup.add(lamp);

      if (!withRamp) {
        const glow = new THREE.Sprite(activeGlowMat);
        glow.position.set(hx, 0.78, lampZ + 0.14);
        glow.scale.set(glowScale, glowScale, 1);
        hullGroup.add(glow);
      }

      // Rear red LED taillights
      const tail = new THREE.Mesh(this.headlightGeo, this.taillightMat);
      tail.position.set(hx, 0.88, -frontFaceZ - 0.04);
      hullGroup.add(tail);
    }

    if (withRamp) {
      const ramp = new THREE.Mesh(this.rampGeo, this.rampMat);
      // Starts at front of train (+TRAIN_LENGTH/2) sloping down toward player (+RAMP_LENGTH)
      ramp.position.set(0, 0, TRAIN_LENGTH / 2);
      ramp.receiveShadow = true;
      ramp.castShadow = true;
      group.add(ramp);

      // High-visibility safety edge rails along ramp sides
      const stripeGeo = new THREE.BoxGeometry(0.11, 0.09, RAMP_LENGTH);
      const slopeAngle = Math.atan2(TRAIN_ROOF_Y, RAMP_LENGTH);
      for (const sx of [-0.98, 0.98]) {
        const rail = new THREE.Mesh(stripeGeo, this.warningBeaconMat);
        rail.position.set(sx, TRAIN_ROOF_Y / 2 + 0.04, TRAIN_LENGTH / 2 + RAMP_LENGTH / 2);
        rail.rotation.x = slopeAngle;
        rail.castShadow = true;
        group.add(rail);
      }
    }

    this.allTrainGroups.push(group);
    if (this.customTrainTemplate) {
      this.applyCustomTrainToGroup(group);
    }

    this.group.add(group);
    return group;
  }

  private createLowBarrierMesh(): THREE.Group {
    const group = new THREE.Group();
    group.visible = false;

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.26, 0.64, 0.32),
      this.lowBarrierStripeMat
    );
    panel.position.y = LOW_BARRIER_HEIGHT - 0.32;
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);

    const legGeo = new THREE.BoxGeometry(0.14, LOW_BARRIER_HEIGHT - 0.12, 0.24);
    const footGeo = new THREE.BoxGeometry(0.24, 0.08, 0.56);
    for (const lx of [-0.88, 0.88]) {
      const leg = new THREE.Mesh(legGeo, this.metalFrameMat);
      leg.position.set(lx, (LOW_BARRIER_HEIGHT - 0.12) / 2, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      group.add(leg);

      const foot = new THREE.Mesh(footGeo, this.metalFrameMat);
      foot.position.set(lx, 0.04, 0);
      foot.castShadow = true;
      foot.receiveShadow = true;
      group.add(foot);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.1, 0.14, 12),
        this.warningBeaconMat
      );
      beacon.position.set(lx, LOW_BARRIER_HEIGHT + 0.07, 0);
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
      new THREE.BoxGeometry(2.36, beamHeight, 0.4),
      this.highBarrierStripeMat
    );
    beam.position.y = HIGH_BARRIER_CLEARANCE + beamHeight / 2;
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);

    const postGeo = new THREE.BoxGeometry(0.15, HIGH_BARRIER_TOP, 0.22);
    const baseGeo = new THREE.BoxGeometry(0.32, 0.1, 0.48);
    for (const px of [-1.08, 1.08]) {
      const post = new THREE.Mesh(postGeo, this.metalFrameMat);
      post.position.set(px, HIGH_BARRIER_TOP / 2, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);

      const base = new THREE.Mesh(baseGeo, this.metalFrameMat);
      base.position.set(px, 0.05, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
    }

    this.group.add(group);
    return group;
  }

  private acquire(kind: ObstacleKind): THREE.Group {
    const pool = this.pools[kind];
    if (pool.length > 0) {
      return pool.pop()!;
    }
    if (kind === 'train') return this.createTrainMesh(false, false);
    if (kind === 'ramp_train') return this.createTrainMesh(true, false);
    if (kind === 'moving_train') return this.createTrainMesh(false, true);
    if (kind === 'low_barrier') return this.createLowBarrierMesh();
    return this.createHighBarrierMesh();
  }

  private release(obs: ActiveObstacle): void {
    obs.group.visible = false;
    this.pools[obs.kind].push(obs.group);
  }

  private isLaneClearForMovingTrain(lane: LaneIndex, z: number): boolean {
    for (const obs of this.activeObstacles) {
      if (obs.lane !== lane) continue;
      // Avoid clipping into stationary obstacles ahead in the same lane
      if (obs.group.position.z > z - 28 && obs.group.position.z < z + 86) {
        return false;
      }
    }
    return true;
  }

  private spawnObstacle(kind: ObstacleKind, lane: LaneIndex, z: number): void {
    const group = this.acquire(kind);
    group.position.set(lane * LANE_WIDTH, 0, z);
    group.visible = true;

    const isTrain = kind === 'train' || kind === 'ramp_train' || kind === 'moving_train';
    const extraSpeed = kind === 'moving_train' ? 12 + Math.random() * 4 : 0;
    this.activeObstacles.push({
      kind,
      lane,
      group,
      length: isTrain ? TRAIN_LENGTH : 0.45,
      hasRamp: kind === 'ramp_train',
      extraSpeed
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

    if (roll < 0.28) {
      // Oncoming MOVING train with bright headlights + climbable ramp train or high barrier + free lane
      if (this.isLaneClearForMovingTrain(primaryLane, z - 16)) {
        this.spawnObstacle('moving_train', primaryLane, z - 16);
      } else {
        this.spawnObstacle('train', primaryLane, z);
      }
      if (Math.random() < 0.55) {
        this.spawnObstacle('high_barrier', secondaryLane, z + 1);
      } else {
        this.spawnObstacle('ramp_train', secondaryLane, z);
        this.pushCoinPattern('train_roof', secondaryLane, z + 4.4, 5, 1.9, ROOF_COIN_Y);
      }
      this.pushCoinPattern('line', freeLane, z + 4, 6, 2.1, GROUND_COIN_Y);
    } else if (roll < 0.52) {
      // Climbable ramp train with coins on its roof + low barrier in another lane
      this.spawnObstacle('ramp_train', primaryLane, z);
      this.pushCoinPattern('train_roof', primaryLane, z + 4.4, 6, 1.9, ROOF_COIN_Y);
      this.spawnObstacle('low_barrier', secondaryLane, z + 1);
      this.pushCoinPattern('line', freeLane, z + 3, 5, 2.2, GROUND_COIN_Y);
    } else if (roll < 0.74) {
      // Parked train + high barrier (must slide) + safe lane with coins
      this.spawnObstacle('train', primaryLane, z);
      this.pushCoinPattern('train_roof', primaryLane, z + 4.5, 6, 1.85, ROOF_COIN_Y);
      this.spawnObstacle('high_barrier', secondaryLane, z + 2);
      this.pushCoinPattern('line', freeLane, z + 4.5, 7, 2.1, GROUND_COIN_Y);
    } else if (roll < 0.9) {
      // Jump & slide rhythm combo + optional oncoming moving train in 3rd lane? Keep 1 lane clear!
      this.spawnObstacle('low_barrier', primaryLane, z);
      this.pushCoinPattern('arc', primaryLane, z + 5.2, 5, 2.6, GROUND_COIN_Y, 2.7);
      this.spawnObstacle('high_barrier', secondaryLane, z);
      this.pushCoinPattern('line', freeLane, z + 4, 6, 2.2, GROUND_COIN_Y);
    } else {
      // Ramp train + moving train oncoming in adjacent lane + jumpable low barrier
      this.spawnObstacle('ramp_train', primaryLane, z);
      this.pushCoinPattern('train_roof', primaryLane, z + 4.2, 5, 2.1, ROOF_COIN_Y);
      if (this.isLaneClearForMovingTrain(secondaryLane, z - 18)) {
        this.spawnObstacle('moving_train', secondaryLane, z - 18);
      }
      this.spawnObstacle('low_barrier', freeLane, z + 1);
      this.pushCoinPattern('arc', freeLane, z + 6.2, 5, 2.6, GROUND_COIN_Y, 2.65);
    }
  }

  /**
   * Clears obstacles overlapping or right around the given player Z coordinate
   * (used when Shield absorbs an impact so the struck obstacle disappears cleanly).
   */
  public clearObstaclesNearPlayer(z: number): number {
    let cleared = 0;
    for (let i = this.activeObstacles.length - 1; i >= 0; i--) {
      const obs = this.activeObstacles[i];
      const oz = obs.group.position.z;
      const halfLen = obs.length * 0.5 + (obs.hasRamp ? RAMP_LENGTH : 0);
      if (oz + halfLen >= z - 14 && oz - obs.length * 0.5 <= z + 10) {
        this.release(obs);
        this.activeObstacles.splice(i, 1);
        cleared++;
      }
    }
    return cleared;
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

    // Move active obstacles (moving trains advance extra 12-16 u/s toward the player)
    for (let i = this.activeObstacles.length - 1; i >= 0; i--) {
      const obs = this.activeObstacles[i];
      obs.group.position.z += (speed + obs.extraSpeed) * dt;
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

      // Parked train, ramp_train, or oncoming moving_train (all have walkable roofs!)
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
        // Walkable roof if approaching from above or near roof height (or from ramp)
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
