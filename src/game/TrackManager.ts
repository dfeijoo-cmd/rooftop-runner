import * as THREE from 'three';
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

  private readonly textures: TextureFactory;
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
  private trainDestinationCursor = 0;

  // Shared PBR materials
  private readonly trainBodyMat: THREE.MeshStandardMaterial;
  private readonly trainSideMat: THREE.MeshStandardMaterial;
  private readonly trainFrontMat: THREE.MeshStandardMaterial;
  private readonly trainWindshieldMat: THREE.MeshStandardMaterial;
  private readonly trainDestinationMats: THREE.MeshStandardMaterial[] = [];
  private readonly trainRoofMat: THREE.MeshStandardMaterial;
  private readonly trainAcMat: THREE.MeshStandardMaterial;
  private readonly pantographMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly headlightConeMat: THREE.MeshBasicMaterial;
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
  private readonly noseBevelGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.08, 1.35, 0.28);
  private readonly windshieldGeo = new THREE.BoxGeometry(TRAIN_WIDTH - 0.24, 1.06, 0.14);
  private readonly ledHousingGeo = new THREE.BoxGeometry(1.74, 0.42, 0.14);
  private readonly ledScreenGeo = new THREE.PlaneGeometry(1.62, 0.34);
  private readonly bumperGeo = new THREE.BoxGeometry(TRAIN_WIDTH + 0.04, 0.34, 0.34);
  private readonly acUnitGeo = new THREE.BoxGeometry(1.26, 0.22, 2.25);
  private readonly acRailGeo = new THREE.BoxGeometry(1.32, 0.06, 0.14);
  private readonly roofProfileGeo = new THREE.BoxGeometry(0.07, 0.07, TRAIN_LENGTH - 0.7);
  private readonly pantoBarGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.25, 8);
  private readonly pantoShoeGeo = new THREE.BoxGeometry(1.35, 0.05, 0.16);
  private readonly headlightGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.09, 14);
  private readonly headlightConeGeo = new THREE.ConeGeometry(0.95, 5.2, 16, 1, true);
  private readonly rampGeo = new THREE.BufferGeometry();

  constructor(textures?: TextureFactory) {
    this.textures = textures ?? new TextureFactory(4);
    this.headlightGeo.rotateX(Math.PI / 2);
    // Point volumetric headlight cone forward along +z toward the player
    this.headlightConeGeo.translate(0, -2.6, 0);
    this.headlightConeGeo.rotateX(-Math.PI / 2);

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

    // High-resolution 1024px dark PBR texture sets
    const trainSidePbr = this.textures.getTrainSidePbr();
    const trainFrontPbr = this.textures.getTrainFrontPbr();
    const trainRoofPbr = this.textures.getTrainRoofPbr();
    const hvacGrillePbr = this.textures.getHvacGrillePbr();
    const yellowBarrierPbr = this.textures.getHazardBarrierPbr('yellow');
    const redBarrierPbr = this.textures.getHazardBarrierPbr('red');

    this.trainBodyMat = new THREE.MeshStandardMaterial({
      color: 0x373f4a,
      metalness: 0.72,
      roughness: 0.32,
      envMapIntensity: 0.85
    });
    this.trainSideMat = new THREE.MeshStandardMaterial({
      map: trainSidePbr.map,
      normalMap: trainSidePbr.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: trainSidePbr.roughnessMap,
      emissiveMap: trainSidePbr.emissiveMap,
      emissive: new THREE.Color(0xffcf87),
      emissiveIntensity: 0.45,
      metalness: 0.72,
      roughness: 0.32,
      envMapIntensity: 0.85
    });
    this.trainFrontMat = new THREE.MeshStandardMaterial({
      map: trainFrontPbr.map,
      normalMap: trainFrontPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: trainFrontPbr.roughnessMap,
      emissiveMap: trainFrontPbr.emissiveMap,
      emissive: new THREE.Color(0xffc952),
      emissiveIntensity: 1.75,
      metalness: 0.72,
      roughness: 0.32,
      envMapIntensity: 0.85
    });
    this.trainWindshieldMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f14,
      metalness: 0.82,
      roughness: 0.08,
      envMapIntensity: 1.05
    });
    for (const label of ["LOS KAKA'S", 'CAMP NOU', 'BARÇA EXPRESS'] as const) {
      const destTex = this.textures.getTrainDestinationTexture(label);
      this.trainDestinationMats.push(
        new THREE.MeshStandardMaterial({
          map: destTex.map,
          emissiveMap: destTex.emissiveMap,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.35,
          roughness: 0.28,
          metalness: 0.15,
          envMapIntensity: 0.35
        })
      );
    }
    this.trainRoofMat = new THREE.MeshStandardMaterial({
      map: trainRoofPbr.map,
      normalMap: trainRoofPbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: trainRoofPbr.roughnessMap,
      metalness: 0.72,
      roughness: 0.32,
      envMapIntensity: 0.85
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
      color: 0x262c35,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 0.75
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffe2a6,
      emissiveIntensity: 2.2,
      roughness: 0.14,
      metalness: 0.1
    });
    this.headlightConeMat = new THREE.MeshBasicMaterial({
      color: 0xffe6b0,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xe63232,
      emissive: 0xd91c1c,
      emissiveIntensity: 2.1,
      roughness: 0.18
    });
    this.rampMat = new THREE.MeshStandardMaterial({
      map: trainRoofPbr.map,
      normalMap: trainRoofPbr.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: trainRoofPbr.roughnessMap,
      color: 0x3b424c,
      metalness: 0.72,
      roughness: 0.36,
      envMapIntensity: 0.8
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
      color: 0x262c34,
      metalness: 0.76,
      roughness: 0.36,
      envMapIntensity: 0.75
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
    const concretePbr = this.textures.getViaductConcrete();

    const deckMat = new THREE.MeshStandardMaterial({
      map: concretePbr.map,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: concretePbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.06,
      envMapIntensity: 0.55
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x454b54,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.84,
      metalness: 0.08,
      envMapIntensity: 0.5
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x3b414a,
      roughness: 0.30,
      metalness: 0.78,
      emissive: 0x000000,
      envMapIntensity: 0.85
    });
    const tieMat = new THREE.MeshStandardMaterial({
      color: 0x26221f,
      roughness: 0.92,
      metalness: 0.06
    });
    const gantrySteelMat = new THREE.MeshStandardMaterial({
      color: 0x2a3038,
      roughness: 0.38,
      metalness: 0.76,
      envMapIntensity: 0.75
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x393f47,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.45
    });

    const deckGeo = new THREE.BoxGeometry(9.8, 0.72, DECK_SEGMENT_LENGTH);
    const curbGeo = new THREE.BoxGeometry(0.58, 0.66, DECK_SEGMENT_LENGTH);
    const railGeo = new THREE.BoxGeometry(0.11, 0.13, DECK_SEGMENT_LENGTH);
    const tieGeo = new THREE.BoxGeometry(1.78, 0.07, 0.28);
    const railingPostGeo = new THREE.BoxGeometry(0.08, 0.92, 0.08);
    const railingBarGeo = new THREE.CylinderGeometry(0.032, 0.032, DECK_SEGMENT_LENGTH, 8);
    railingBarGeo.rotateX(Math.PI / 2);

    const pillarGeo = new THREE.BoxGeometry(1.55, 7.8, 1.55);
    const crossBeamGeo = new THREE.BoxGeometry(9.4, 0.92, 1.65);

    // Tall slender gantry columns + thin high overhead crossbeam at y = 12.0 (always clear of camera)
    const gantryColumnGeo = new THREE.BoxGeometry(0.26, 12.1, 0.26);
    const gantryBeamGeo = new THREE.BoxGeometry(10.0, 0.16, 0.18);

    for (let i = 0; i < DECK_SEGMENTS_COUNT; i++) {
      const seg = new THREE.Group();

      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.y = -0.36;
      deck.receiveShadow = true;
      seg.add(deck);

      // Left & right viaduct concrete parapets + metallic maintenance catwalk railings
      for (const side of [-1, 1] as const) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * 4.62, 0.32, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        seg.add(curb);

        for (const barY of [0.95, 1.38]) {
          const handrail = new THREE.Mesh(railingBarGeo, gantrySteelMat);
          handrail.position.set(side * 4.72, barY, 0);
          handrail.castShadow = true;
          seg.add(handrail);
        }

        for (let pz = -DECK_SEGMENT_LENGTH / 2 + 2; pz < DECK_SEGMENT_LENGTH / 2; pz += 4) {
          const post = new THREE.Mesh(railingPostGeo, gantrySteelMat);
          post.position.set(side * 4.72, 1.02, pz);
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

      // Tall industrial side masts & thin high overhead portal beam (y = 12.0 >= 11.5, never crossing camera)
      const gantry = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const col = new THREE.Mesh(gantryColumnGeo, gantrySteelMat);
        col.position.set(side * 4.86, 6.05, 0);
        col.castShadow = true;
        col.receiveShadow = true;
        gantry.add(col);
      }

      const mainBeam = new THREE.Mesh(gantryBeamGeo, gantrySteelMat);
      mainBeam.position.set(0, 12.0, 0);
      mainBeam.castShadow = true;
      gantry.add(mainBeam);
      seg.add(gantry);

      // Concrete viaduct support piers descending to the wet avenue (y = -8)
      const crossBeam = new THREE.Mesh(crossBeamGeo, pillarMat);
      crossBeam.position.set(0, -1.08, 0);
      seg.add(crossBeam);

      for (const px of [-3.35, 3.35]) {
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
      this.trainSideMat, // +x right
      this.trainSideMat, // -x left
      this.trainRoofMat, // +y top
      this.trainBodyMat, // -y bottom
      this.trainFrontMat, // +z front facing player
      this.trainFrontMat // -z rear
    ];

    const body = new THREE.Mesh(this.trainBodyGeo, sideMaterials);
    body.position.y = (TRAIN_ROOF_Y - 0.12) / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Corrugated walkable dark gunmetal roof flush at y = TRAIN_ROOF_Y (3.2)
    const roof = new THREE.Mesh(this.trainRoofGeo, this.trainRoofMat);
    roof.position.y = TRAIN_ROOF_Y - 0.08;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    // Low-profile metallic roof edge trim rails along left & right sides
    for (const rx of [-0.94, 0.94]) {
      const profileRail = new THREE.Mesh(this.roofProfileGeo, this.metalFrameMat);
      profileRail.position.set(rx, TRAIN_ROOF_Y + 0.035, 0);
      profileRail.castShadow = true;
      profileRail.receiveShadow = true;
      group.add(profileRail);
    }

    // Aerodynamic beveled nose & dark tinted windshield at front (+z)
    const frontFaceZ = (TRAIN_LENGTH - 0.24) / 2;
    if (!withRamp) {
      const noseLower = new THREE.Mesh(this.noseBevelGeo, this.trainBodyMat);
      noseLower.position.set(0, 0.85, frontFaceZ + 0.08);
      noseLower.rotation.x = -0.14;
      noseLower.castShadow = true;
      noseLower.receiveShadow = true;
      group.add(noseLower);

      const windshield = new THREE.Mesh(this.windshieldGeo, this.trainWindshieldMat);
      windshield.position.set(0, 2.02, frontFaceZ + 0.06);
      windshield.rotation.x = -0.22;
      windshield.castShadow = true;
      windshield.receiveShadow = true;
      group.add(windshield);

      // Front LED destination display above windshield cycling LOS KAKA'S / CAMP NOU / BARÇA EXPRESS
      const destMat =
        this.trainDestinationMats[this.trainDestinationCursor % this.trainDestinationMats.length];
      this.trainDestinationCursor++;

      const ledHousing = new THREE.Mesh(this.ledHousingGeo, this.metalFrameMat);
      ledHousing.position.set(0, 2.74, frontFaceZ + 0.04);
      ledHousing.rotation.x = -0.1;
      ledHousing.castShadow = true;
      group.add(ledHousing);

      const ledScreen = new THREE.Mesh(this.ledScreenGeo, destMat);
      ledScreen.position.set(0, 2.74, frontFaceZ + 0.115);
      ledScreen.rotation.x = -0.1;
      group.add(ledScreen);

      const bumper = new THREE.Mesh(this.bumperGeo, this.metalFrameMat);
      bumper.position.set(0, 0.24, frontFaceZ + 0.14);
      bumper.castShadow = true;
      bumper.receiveShadow = true;
      group.add(bumper);
    }

    // Rear bumper skirt
    const rearBumper = new THREE.Mesh(this.bumperGeo, this.metalFrameMat);
    rearBumper.position.set(0, 0.24, -frontFaceZ - 0.1);
    rearBumper.castShadow = true;
    rearBumper.receiveShadow = true;
    group.add(rearBumper);

    // Dark low-profile rooftop HVAC modules with textured ventilation louver grilles & structural ribs
    for (const zOff of [-3.6, 0.2, 3.8]) {
      const ac = new THREE.Mesh(this.acUnitGeo, this.trainAcMat);
      ac.position.set(0, TRAIN_ROOF_Y + 0.11, zOff);
      ac.castShadow = true;
      ac.receiveShadow = true;
      group.add(ac);

      for (const rz of [-1.06, 0, 1.06]) {
        const rib = new THREE.Mesh(this.acRailGeo, this.metalFrameMat);
        rib.position.set(0, TRAIN_ROOF_Y + 0.22, zOff + rz);
        rib.castShadow = true;
        rib.receiveShadow = true;
        group.add(rib);
      }
    }

    // Articulated low-profile pantograph frame near rear end of roof
    const pantoZ = -5.4;
    const armA = new THREE.Mesh(this.pantoBarGeo, this.pantographMat);
    armA.position.set(-0.32, TRAIN_ROOF_Y + 0.22, pantoZ);
    armA.rotation.x = 1.25;
    armA.castShadow = true;
    group.add(armA);

    const armB = new THREE.Mesh(this.pantoBarGeo, this.pantographMat);
    armB.position.set(0.32, TRAIN_ROOF_Y + 0.22, pantoZ);
    armB.rotation.x = 1.25;
    armB.castShadow = true;
    group.add(armB);

    const shoe = new THREE.Mesh(this.pantoShoeGeo, this.pantographMat);
    shoe.position.set(0, TRAIN_ROOF_Y + 0.36, pantoZ + 0.56);
    shoe.castShadow = true;
    group.add(shoe);

    // Controlled Bloom LED headlights + subtle additive light cones (opacity 0.12)
    const lampZ = frontFaceZ + (withRamp ? 0.04 : 0.19);
    for (const hx of [-0.62, 0.62]) {
      const lamp = new THREE.Mesh(this.headlightGeo, this.headlightMat);
      lamp.position.set(hx, 0.88, lampZ);
      group.add(lamp);

      if (!withRamp) {
        const cone = new THREE.Mesh(this.headlightConeGeo, this.headlightConeMat);
        cone.position.set(hx, 0.84, lampZ + 0.06);
        cone.rotation.x = 0.08;
        group.add(cone);
      }

      // Rear red LED taillights
      const tail = new THREE.Mesh(this.headlightGeo, this.taillightMat);
      tail.position.set(hx, 0.88, -frontFaceZ - 0.04);
      group.add(tail);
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
