import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LED_BILLBOARD_COUNT, TextureFactory } from './TextureFactory';

const AVENUE_Y = -8;
const BLOCK_LENGTH = 32;
const BLOCK_COUNT = 8;
const RECYCLE_Z = 34;
const VEHICLE_POOL_SIZE = 20;

interface TrafficVehicle {
  group: THREE.Group;
  laneX: number;
  direction: 1 | -1; // -1 = away from camera (-z), +1 = oncoming (+z)
  cruisingSpeed: number;
  isCar: boolean;
}

export class CityScenery {
  public readonly group = new THREE.Group();

  private readonly textures: TextureFactory;
  private readonly roadSegments: THREE.Group[] = [];
  private readonly cityBlocks: THREE.Group[] = [];
  private readonly vehicles: TrafficVehicle[] = [];
  private customCarTemplate: THREE.Group | null = null;

  // Shared geometries
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly billboardGeo = new THREE.PlaneGeometry(8.2, 4.1);
  private readonly roadCenterLineGeo = new THREE.PlaneGeometry(0.18, BLOCK_LENGTH);
  private readonly roadDashLineGeo = new THREE.PlaneGeometry(0.16, 2.8);
  private readonly waterTankGeo = new THREE.CylinderGeometry(1.15, 1.15, 2.2, 14);
  private readonly waterRoofGeo = new THREE.ConeGeometry(1.28, 0.72, 14);
  private readonly waterLegGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6);
  private readonly beaconGeo = new THREE.SphereGeometry(0.24, 10, 10);
  private readonly stadiumMastGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.2, 8);
  private readonly stadiumHeadGeo = new THREE.BoxGeometry(2.6, 0.95, 0.42);
  private readonly stadiumLampGeo = new THREE.PlaneGeometry(2.3, 0.68);
  private readonly stadiumBeamGeo = new THREE.ConeGeometry(3.2, 18.0, 14, 1, true);

  // Avenue props (strictly at lower avenue sidewalk level, never rising near viaduct)
  private readonly poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 5.4, 8);
  private readonly armGeo = new THREE.BoxGeometry(1.5, 0.1, 0.12);
  private readonly lampGeo = new THREE.BoxGeometry(0.52, 0.11, 0.26);
  private readonly planterGeo = new THREE.BoxGeometry(1.15, 0.42, 1.15);
  private readonly trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.25, 7);
  private readonly foliageClusterGeo = new THREE.DodecahedronGeometry(0.76, 0);
  private readonly foliageSubGeo = new THREE.DodecahedronGeometry(0.54, 0);

  // Vehicles (yellow taxis, white delivery vans, red buses & dark sedans)
  private readonly carBodyGeo = new THREE.BoxGeometry(1.92, 0.68, 4.2);
  private readonly carCabinGeo = new THREE.BoxGeometry(1.62, 0.58, 2.1);
  private readonly vanBodyGeo = new THREE.BoxGeometry(2.05, 1.48, 4.9);
  private readonly vanWindshieldGeo = new THREE.BoxGeometry(1.92, 0.64, 1.25);
  private readonly busBodyGeo = new THREE.BoxGeometry(2.35, 2.35, 8.2);
  private readonly busGlassGeo = new THREE.BoxGeometry(2.4, 0.92, 7.1);
  private readonly busAcGeo = new THREE.BoxGeometry(1.45, 0.28, 3.1);
  private readonly wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 10);
  private readonly lightGeo = new THREE.BoxGeometry(0.4, 0.18, 0.08);
  private readonly taxiSignGeo = new THREE.BoxGeometry(0.68, 0.24, 0.3);

  // Shared PBR materials
  private readonly glassTowerMats: THREE.MeshStandardMaterial[] = [];
  private readonly classicBuildingMats: THREE.MeshStandardMaterial[] = [];
  private readonly billboardMats: THREE.MeshStandardMaterial[] = [];
  private readonly stadiumLampMat: THREE.MeshStandardMaterial;
  private readonly stadiumBeamMat: THREE.MeshBasicMaterial;
  private readonly rooftopMat: THREE.MeshStandardMaterial;
  private readonly corniceMat: THREE.MeshStandardMaterial;
  private readonly darkMetalMat: THREE.MeshStandardMaterial;
  private readonly waterWoodMat: THREE.MeshStandardMaterial;
  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly roadYellowLineMat: THREE.MeshStandardMaterial;
  private readonly roadWhiteLineMat: THREE.MeshStandardMaterial;
  private readonly sidewalkMat: THREE.MeshStandardMaterial;
  private readonly trunkMat: THREE.MeshStandardMaterial;
  private readonly foliageMats: THREE.MeshStandardMaterial[];
  private readonly lampMat: THREE.MeshStandardMaterial;
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly taillightMat: THREE.MeshStandardMaterial;
  private readonly vehicleGlassMat: THREE.MeshStandardMaterial;
  private readonly wheelMat: THREE.MeshStandardMaterial;
  private readonly taxiPaintMat: THREE.MeshStandardMaterial;
  private readonly taxiSignMat: THREE.MeshStandardMaterial;
  private readonly vanWhiteMat: THREE.MeshStandardMaterial;
  private readonly busRedMat: THREE.MeshStandardMaterial;
  private readonly sedanMats: THREE.MeshStandardMaterial[];

  constructor(textures?: TextureFactory) {
    this.textures = textures ?? new TextureFactory(4);
    this.wheelGeo.rotateZ(Math.PI / 2);
    this.roadCenterLineGeo.rotateX(-Math.PI / 2);
    this.roadDashLineGeo.rotateX(-Math.PI / 2);
    // Point stadium floodlight beam outward from light head
    this.stadiumBeamGeo.translate(0, -9.0, 0);
    this.stadiumBeamGeo.rotateX(Math.PI / 2);

    // Style 1: Dark graphite/bronze curtain-wall towers reflecting the real HDRI sky
    for (let v = 0; v < 3; v++) {
      const pbr = this.textures.getGlassTowerPbr(v);
      this.glassTowerMats.push(
        new THREE.MeshStandardMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: pbr.roughnessMap,
          emissiveMap: pbr.emissiveMap,
          emissive: new THREE.Color(0xffcf87),
          emissiveIntensity: 1.35,
          metalness: 0.68,
          roughness: 0.22,
          envMapIntensity: 1.05
        })
      );
    }

    // Style 2 & 3: Real CC0 photographic brick & architectural concrete facades (Poly Haven)
    const realBrickPbr = this.textures.getRealBrickPbr(3, 6);
    const realConcreteWallPbr = this.textures.getRealConcretePbr(2, 5);
    const realSidewalkConcretePbr = this.textures.getRealConcretePbr(1, 6);
    const realMetalPbr = this.textures.getRealMetalPbr(1, 2);

    this.classicBuildingMats.push(
      new THREE.MeshStandardMaterial({
        color: 0xb29e92,
        map: realBrickPbr.map,
        normalMap: realBrickPbr.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: realBrickPbr.roughnessMap,
        metalness: 0.04,
        roughness: 0.88,
        envMapIntensity: 0.55
      }),
      new THREE.MeshStandardMaterial({
        color: 0x7e858e,
        map: realConcreteWallPbr.map,
        normalMap: realConcreteWallPbr.normalMap,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughnessMap: realConcreteWallPbr.roughnessMap,
        metalness: 0.06,
        roughness: 0.86,
        envMapIntensity: 0.58
      })
    );

    // 6 Giant LED billboards (Los Kaka's, Barça, Pizzas & Burgers, Voley & Fútbol)
    // Calibrated to emissiveIntensity 0.85 so colors stay vivid and never overexpose
    for (let i = 0; i < LED_BILLBOARD_COUNT; i++) {
      const bb = this.textures.getLedBillboard(i);
      this.billboardMats.push(
        new THREE.MeshStandardMaterial({
          map: bb.map,
          emissiveMap: bb.emissiveMap,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.85,
          roughness: 0.35,
          metalness: 0.12,
          envMapIntensity: 0.4
        })
      );
    }

    // Subtle rooftop stadium floodlight emitter & whisper-soft atmospheric sky cone
    this.stadiumLampMat = new THREE.MeshStandardMaterial({
      color: 0xe6f0ff,
      emissive: 0xc8e0ff,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.1
    });
    this.stadiumBeamMat = new THREE.MeshBasicMaterial({
      color: 0x9ec5ff,
      transparent: true,
      opacity: 0.042,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // Real CC0 photographic asphalt PBR on the lower avenue (y = -8)
    const roadPbr = this.textures.getRealAsphaltPbr(3, 5);
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0x626870,
      map: roadPbr.map,
      normalMap: roadPbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: roadPbr.roughnessMap,
      roughness: 0.76,
      metalness: 0.12,
      envMapIntensity: 1.05
    });
    this.roadYellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xdca018,
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.5
    });
    this.roadWhiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xc8d0da,
      roughness: 0.74,
      metalness: 0.05,
      envMapIntensity: 0.5
    });

    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0x767c84,
      map: realSidewalkConcretePbr.map,
      normalMap: realSidewalkConcretePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: realSidewalkConcretePbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.55
    });
    this.rooftopMat = new THREE.MeshStandardMaterial({
      color: 0x4b515a,
      map: realConcreteWallPbr.map,
      normalMap: realConcreteWallPbr.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: realConcreteWallPbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.08,
      envMapIntensity: 0.45
    });
    this.corniceMat = new THREE.MeshStandardMaterial({
      color: 0x64625e,
      map: realConcreteWallPbr.map,
      normalMap: realConcreteWallPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: realConcreteWallPbr.roughnessMap,
      roughness: 0.84,
      metalness: 0.06,
      envMapIntensity: 0.5
    });
    this.darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x353d48,
      map: realMetalPbr.map,
      normalMap: realMetalPbr.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: realMetalPbr.roughnessMap,
      roughness: 0.38,
      metalness: 0.78,
      envMapIntensity: 0.85
    });
    this.waterWoodMat = new THREE.MeshStandardMaterial({
      color: 0x4a3628,
      roughness: 0.88,
      metalness: 0.05,
      envMapIntensity: 0.4
    });
    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x33261c,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.3
    });
    // Natural dark urban foliage strictly for lower avenue sidewalk planters (#233b24)
    this.foliageMats = [
      new THREE.MeshStandardMaterial({
        color: 0x233b24,
        roughness: 0.9,
        metalness: 0.02,
        envMapIntensity: 0.3
      }),
      new THREE.MeshStandardMaterial({
        color: 0x1b2f1d,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.3
      })
    ];

    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffcb78,
      emissiveIntensity: 1.9,
      roughness: 0.2
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff261b,
      emissiveIntensity: 2.2,
      roughness: 0.18
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffd78c,
      emissiveIntensity: 2.0,
      roughness: 0.15
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xe63229,
      emissive: 0xd91a1a,
      emissiveIntensity: 1.9,
      roughness: 0.2
    });
    this.vehicleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f14,
      roughness: 0.08,
      metalness: 0.85,
      envMapIntensity: 1.05
    });
    this.wheelMat = new THREE.MeshStandardMaterial({
      color: 0x12151a,
      roughness: 0.88,
      metalness: 0.08
    });
    this.taxiPaintMat = new THREE.MeshStandardMaterial({
      color: 0xe6a600,
      roughness: 0.3,
      metalness: 0.48,
      envMapIntensity: 0.8
    });
    this.taxiSignMat = new THREE.MeshStandardMaterial({
      color: 0xffeba0,
      emissive: 0xffc83d,
      emissiveIntensity: 1.7,
      roughness: 0.2
    });
    this.vanWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xcfd6de,
      roughness: 0.42,
      metalness: 0.22,
      envMapIntensity: 0.65
    });
    this.busRedMat = new THREE.MeshStandardMaterial({
      color: 0xb81d1d,
      roughness: 0.34,
      metalness: 0.38,
      envMapIntensity: 0.75
    });
    this.sedanMats = [
      new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.28, metalness: 0.65, envMapIntensity: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.26, metalness: 0.68, envMapIntensity: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x1d4d6e, roughness: 0.3, metalness: 0.58, envMapIntensity: 0.8 })
    ];

    this.buildAvenueAndCity();
    this.buildTrafficPool();
    this.reset();
  }

  private addStreetTree(parent: THREE.Group, x: number, z: number, variant: number): void {
    const tree = new THREE.Group();
    tree.position.set(x, AVENUE_Y + 0.36, z);

    const planter = new THREE.Mesh(this.planterGeo, this.sidewalkMat);
    planter.position.y = 0.21;
    tree.add(planter);

    const trunk = new THREE.Mesh(this.trunkGeo, this.trunkMat);
    trunk.position.y = 0.92;
    tree.add(trunk);

    // Subtle low-profile dark sidewalk foliage strictly on lower avenue (top stays below y = -5.2)
    const leafMat = this.foliageMats[variant % this.foliageMats.length];
    const crown = new THREE.Mesh(this.foliageClusterGeo, leafMat);
    crown.position.set(0, 1.82, 0);
    crown.scale.set(1.05, 0.86, 0.95);
    crown.rotation.set(variant * 0.6, variant * 1.1, 0.2);
    tree.add(crown);

    const sideCrown = new THREE.Mesh(this.foliageSubGeo, this.foliageMats[(variant + 1) % 2]);
    sideCrown.position.set(variant % 2 === 0 ? 0.36 : -0.36, 1.58, 0.24);
    sideCrown.rotation.set(0.3, variant * 0.8, 0.4);
    tree.add(sideCrown);

    parent.add(tree);
  }

  private addRooftopWaterTower(parent: THREE.Group, x: number, roofY: number, z: number): void {
    const wt = new THREE.Group();
    wt.position.set(x, roofY, z);

    for (const lx of [-0.65, 0.65]) {
      for (const lz of [-0.65, 0.65]) {
        const leg = new THREE.Mesh(this.waterLegGeo, this.darkMetalMat);
        leg.position.set(lx, 0.7, lz);
        wt.add(leg);
      }
    }

    const tank = new THREE.Mesh(this.waterTankGeo, this.waterWoodMat);
    tank.position.y = 2.45;
    wt.add(tank);

    const cap = new THREE.Mesh(this.waterRoofGeo, this.darkMetalMat);
    cap.position.y = 3.9;
    wt.add(cap);

    parent.add(wt);
  }

  private addRooftopStadiumLights(
    parent: THREE.Group,
    x: number,
    roofY: number,
    z: number,
    side: -1 | 1
  ): void {
    const rig = new THREE.Group();
    rig.position.set(x, roofY, z);

    const mast = new THREE.Mesh(this.stadiumMastGeo, this.darkMetalMat);
    mast.position.y = 3.1;
    rig.add(mast);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 6.2, 0);
    // Angle toward the track corridor & upward dusk sky
    headGroup.rotation.y = side > 0 ? -Math.PI / 2 - 0.18 : Math.PI / 2 + 0.18;
    headGroup.rotation.x = -0.32;

    const housing = new THREE.Mesh(this.stadiumHeadGeo, this.darkMetalMat);
    headGroup.add(housing);

    const lampFace = new THREE.Mesh(this.stadiumLampGeo, this.stadiumLampMat);
    lampFace.position.z = 0.22;
    headGroup.add(lampFace);

    const skyBeam = new THREE.Mesh(this.stadiumBeamGeo, this.stadiumBeamMat);
    skyBeam.position.z = 0.25;
    headGroup.add(skyBeam);

    rig.add(headGroup);
    parent.add(rig);
  }

  private buildAvenueAndCity(): void {
    const roadGeo = new THREE.PlaneGeometry(21.6, BLOCK_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(3.8, 0.36, BLOCK_LENGTH);

    for (let i = 0; i < BLOCK_COUNT; i++) {
      // Dark wet lower avenue segment (y = -8) with real photographic asphalt PBR
      const roadSeg = new THREE.Group();
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.position.y = AVENUE_Y;
      road.receiveShadow = true;
      roadSeg.add(road);

      // Flush yellow double center divider & dashed white lane markings over real asphalt
      for (const cx of [-0.22, 0.22]) {
        const centerLine = new THREE.Mesh(this.roadCenterLineGeo, this.roadYellowLineMat);
        centerLine.position.set(cx, AVENUE_Y + 0.018, 0);
        roadSeg.add(centerLine);
      }
      for (const lx of [-7.0, 7.0]) {
        for (let dz = -BLOCK_LENGTH / 2 + 3.2; dz < BLOCK_LENGTH / 2; dz += 6.4) {
          const dash = new THREE.Mesh(this.roadDashLineGeo, this.roadWhiteLineMat);
          dash.position.set(lx, AVENUE_Y + 0.018, dz);
          roadSeg.add(dash);
        }
      }

      // Sidewalks, warm streetlights & subtle dark lower-sidewalk trees
      for (const side of [-1, 1] as const) {
        const walk = new THREE.Mesh(sidewalkGeo, this.sidewalkMat);
        walk.position.set(side * 12.1, AVENUE_Y + 0.18, 0);
        walk.receiveShadow = true;
        roadSeg.add(walk);

        for (const zOff of [-9, 7]) {
          const pole = new THREE.Mesh(this.poleGeo, this.darkMetalMat);
          pole.position.set(side * 10.9, AVENUE_Y + 2.7, zOff);
          roadSeg.add(pole);

          const arm = new THREE.Mesh(this.armGeo, this.darkMetalMat);
          arm.position.set(side * 10.2, AVENUE_Y + 5.3, zOff);
          roadSeg.add(arm);

          const lamp = new THREE.Mesh(this.lampGeo, this.lampMat);
          lamp.position.set(side * 9.55, AVENUE_Y + 5.22, zOff);
          roadSeg.add(lamp);
        }

        // Subtle dark foliage planters strictly along lower avenue sidewalks
        this.addStreetTree(roadSeg, side * 12.1, -1, i + (side > 0 ? 1 : 0));
      }

      this.roadSegments.push(roadSeg);
      this.group.add(roadSeg);

      // Compact Manhattan/Chicago urban canyon skyscrapers flanking the viaduct
      const block = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const styleA = (i + (side > 0 ? 1 : 0)) % 3;
        const styleB = (i + (side > 0 ? 2 : 1)) % 3;

        // --- Building 1 (z = -7.5) pulled closer to x = ±13.6 for dense urban canyon ---
        const w1 = 10 + ((i * 3) % 3) * 1.6;
        const d1 = 13.8;
        const h1 =
          styleA === 0
            ? 32 + ((i * 7 + (side > 0 ? 5 : 2)) % 5) * 6.4 // Tall dark glass tower
            : styleA === 1
              ? 24 + ((i * 5 + (side > 0 ? 3 : 1)) % 4) * 4.6 // Classic brownstone/stone
              : 17 + ((i * 3 + (side > 0 ? 2 : 0)) % 3) * 3.6; // Mid-rise detailed rooftop
        const x1 = side * (13.6 + w1 * 0.5);
        const z1 = -7.5;
        const roofY1 = AVENUE_Y + h1;

        const mat1 =
          styleA === 0
            ? this.glassTowerMats[(i + (side > 0 ? 1 : 0)) % this.glassTowerMats.length]
            : this.classicBuildingMats[(i + (side > 0 ? 1 : 0)) % this.classicBuildingMats.length];

        const b1 = new THREE.Mesh(this.unitBoxGeo, mat1);
        b1.scale.set(w1, h1, d1);
        b1.position.set(x1, AVENUE_Y + h1 * 0.5, z1);
        block.add(b1);

        if (styleA === 0) {
          // Glass tower stepped crown + spire & red aviation beacon
          const crown = new THREE.Mesh(this.unitBoxGeo, mat1);
          crown.scale.set(w1 * 0.68, 4.6, d1 * 0.68);
          crown.position.set(x1, roofY1 + 2.3, z1);
          block.add(crown);

          const rim = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          rim.scale.set(w1 + 0.35, 0.55, d1 + 0.35);
          rim.position.set(x1, roofY1 + 0.25, z1);
          block.add(rim);

          const spire = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          spire.scale.set(0.3, 8.2, 0.3);
          spire.position.set(x1, roofY1 + 8.6, z1);
          block.add(spire);

          const beacon = new THREE.Mesh(this.beaconGeo, this.beaconMat);
          beacon.position.set(x1, roofY1 + 12.8, z1);
          block.add(beacon);
        } else if (styleA === 1) {
          // Classic stone/brick protruding roofline & mid-facade cornices + mechanical penthouse
          const topCornice = new THREE.Mesh(this.unitBoxGeo, this.corniceMat);
          topCornice.scale.set(w1 + 0.8, 0.85, d1 + 0.8);
          topCornice.position.set(x1, roofY1 + 0.2, z1);
          block.add(topCornice);

          const midCornice = new THREE.Mesh(this.unitBoxGeo, this.corniceMat);
          midCornice.scale.set(w1 + 0.45, 0.48, d1 + 0.45);
          midCornice.position.set(x1, AVENUE_Y + h1 * 0.58, z1);
          block.add(midCornice);

          const penthouse = new THREE.Mesh(this.unitBoxGeo, this.rooftopMat);
          penthouse.scale.set(w1 * 0.48, 2.5, d1 * 0.42);
          penthouse.position.set(x1, roofY1 + 1.4, z1);
          block.add(penthouse);
        } else {
          // Mid-rise building with rooftop water tower, HVAC chillers & telecom masts
          const parapet = new THREE.Mesh(this.unitBoxGeo, this.corniceMat);
          parapet.scale.set(w1 + 0.4, 0.65, d1 + 0.4);
          parapet.position.set(x1, roofY1 + 0.25, z1);
          block.add(parapet);

          this.addRooftopWaterTower(block, x1 - side * 1.4, roofY1 + 0.3, z1 - 2.2);

          const hvac = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          hvac.scale.set(2.4, 1.2, 3.2);
          hvac.position.set(x1 + side * 1.1, roofY1 + 0.9, z1 + 2.4);
          block.add(hvac);

          const mast = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          mast.scale.set(0.18, 5.2, 0.18);
          mast.position.set(x1 - side * 2.2, roofY1 + 2.8, z1 + 3.1);
          block.add(mast);
        }

        // Subtle stadium floodlight rigs on select rooftops (high-contrast evening arena feel)
        if ((i + (side > 0 ? 1 : 0)) % 3 === 1) {
          this.addRooftopStadiumLights(
            block,
            side * 14.4,
            roofY1 + 0.3,
            z1 + 3.8,
            side
          );
        }

        // --- Building 2 (z = +8.5) ---
        const w2 = 10.5 + ((i + 1) % 2) * 2.1;
        const d2 = 13.8;
        const h2 =
          styleB === 0
            ? 30 + ((i * 5 + (side > 0 ? 1 : 4)) % 5) * 6.0
            : styleB === 1
              ? 22 + ((i * 7 + (side > 0 ? 2 : 3)) % 4) * 4.5
              : 16 + ((i * 5 + (side > 0 ? 3 : 1)) % 3) * 3.4;
        const x2 = side * (13.6 + w2 * 0.5);
        const z2 = 8.5;
        const roofY2 = AVENUE_Y + h2;

        const mat2 =
          styleB === 0
            ? this.glassTowerMats[(i + 2 + (side > 0 ? 1 : 0)) % this.glassTowerMats.length]
            : this.classicBuildingMats[(i + 1 + (side > 0 ? 1 : 0)) % this.classicBuildingMats.length];

        const b2 = new THREE.Mesh(this.unitBoxGeo, mat2);
        b2.scale.set(w2, h2, d2);
        b2.position.set(x2, AVENUE_Y + h2 * 0.5, z2);
        block.add(b2);

        const cap2 = new THREE.Mesh(
          this.unitBoxGeo,
          styleB === 0 ? this.darkMetalMat : this.corniceMat
        );
        cap2.scale.set(w2 + 0.55, 0.62, d2 + 0.55);
        cap2.position.set(x2, roofY2 + 0.22, z2);
        block.add(cap2);

        if (styleB === 2) {
          this.addRooftopWaterTower(block, x2 - side * 1.2, roofY2 + 0.3, z2);
        } else {
          const hvac2 = new THREE.Mesh(this.unitBoxGeo, this.rooftopMat);
          hvac2.scale.set(w2 * 0.42, 1.9, d2 * 0.36);
          hvac2.position.set(x2, roofY2 + 1.15, z2);
          block.add(hvac2);
        }

        // Deep background skyline towers framing clean blue sky overhead
        const hBg = 46 + ((i * 9 + (side > 0 ? 3 : 7)) % 5) * 7.8;
        const bgMat = this.glassTowerMats[(i + (side > 0 ? 2 : 0)) % this.glassTowerMats.length];
        const bgTower = new THREE.Mesh(this.unitBoxGeo, bgMat);
        bgTower.scale.set(16, hBg, 25);
        bgTower.position.set(side * 31, AVENUE_Y + hBg * 0.5, 0);
        block.add(bgTower);

        // Giant LED billboards distributed evenly across both canyon sides (all 6 Kaka's/Barça designs)
        const facadeBbIdx = (i * 2 + (side < 0 ? 0 : 1)) % this.billboardMats.length;
        const heroBbIdx = (i * 2 + (side < 0 ? 2 : 3)) % this.billboardMats.length;
        const facadeBbMat = this.billboardMats[facadeBbIdx];
        const heroBbMat = this.billboardMats[heroBbIdx];

        // Facade-mounted parallel LED board flush against canyon buildings
        const bx = side * 13.0;
        const by = 5.4 + (i % 3) * 1.6;
        const bz = side > 0 ? -7.5 : 8.5;

        const frame = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
        frame.scale.set(0.4, 4.5, 8.6);
        frame.position.set(bx, by, bz);
        block.add(frame);

        const screen = new THREE.Mesh(this.billboardGeo, facadeBbMat);
        screen.position.set(bx - side * 0.24, by, bz);
        screen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        block.add(screen);

        // Angled hero billboard turned toward the chase camera on alternating blocks + opening vista
        if ((i + (side > 0 ? 0 : 1)) % 2 === 1 || i === 1 || i === 2) {
          const faceScreen = new THREE.Mesh(this.billboardGeo, heroBbMat);
          faceScreen.position.set(side * 11.2, 8.8 + (i % 2) * 1.5, bz + 5.2);
          faceScreen.rotation.y = side > 0 ? -0.46 : 0.46;
          block.add(faceScreen);

          const faceFrame = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          faceFrame.scale.set(8.6, 4.5, 0.34);
          faceFrame.position.copy(faceScreen.position);
          faceFrame.rotation.y = faceScreen.rotation.y;
          faceFrame.translateZ(-0.2);
          block.add(faceFrame);
        }
      }

      this.cityBlocks.push(block);
      this.group.add(block);
    }
  }

  private createBusMesh(direction: 1 | -1): THREE.Group {
    const bus = new THREE.Group();

    const body = new THREE.Mesh(this.busBodyGeo, this.busRedMat);
    body.position.y = 1.48;
    bus.add(body);

    const glassBand = new THREE.Mesh(this.busGlassGeo, this.vehicleGlassMat);
    glassBand.position.set(0, 1.82, 0);
    bus.add(glassBand);

    const acPod = new THREE.Mesh(this.busAcGeo, this.rooftopMat);
    acPod.position.set(0, 2.78, 0);
    bus.add(acPod);

    for (const wx of [-1.18, 1.18]) {
      for (const wz of [-2.45, 2.45]) {
        const wheel = new THREE.Mesh(this.wheelGeo, this.wheelMat);
        wheel.position.set(wx, 0.34, wz);
        bus.add(wheel);
      }
    }

    const frontZ = direction > 0 ? 4.12 : -4.12;
    const rearZ = -frontZ;
    for (const lx of [-0.78, 0.78]) {
      const head = new THREE.Mesh(this.lightGeo, this.headlightMat);
      head.position.set(lx, 0.78, frontZ);
      bus.add(head);

      const tail = new THREE.Mesh(this.lightGeo, this.taillightMat);
      tail.position.set(lx, 0.82, rearZ);
      bus.add(tail);
    }

    return bus;
  }

  private createVanMesh(direction: 1 | -1): THREE.Group {
    const van = new THREE.Group();

    const body = new THREE.Mesh(this.vanBodyGeo, this.vanWhiteMat);
    body.position.y = 1.06;
    van.add(body);

    const windshield = new THREE.Mesh(this.vanWindshieldGeo, this.vehicleGlassMat);
    windshield.position.set(0, 1.32, direction > 0 ? 1.88 : -1.88);
    van.add(windshield);

    for (const wx of [-1.02, 1.02]) {
      for (const wz of [-1.52, 1.52]) {
        const wheel = new THREE.Mesh(this.wheelGeo, this.wheelMat);
        wheel.position.set(wx, 0.34, wz);
        van.add(wheel);
      }
    }

    const frontZ = direction > 0 ? 2.48 : -2.48;
    const rearZ = -frontZ;
    for (const lx of [-0.72, 0.72]) {
      const head = new THREE.Mesh(this.lightGeo, this.headlightMat);
      head.position.set(lx, 0.68, frontZ);
      van.add(head);

      const tail = new THREE.Mesh(this.lightGeo, this.taillightMat);
      tail.position.set(lx, 0.72, rearZ);
      van.add(tail);
    }

    return van;
  }

  private createCarMesh(direction: 1 | -1, isTaxi: boolean, paintIdx: number): THREE.Group {
    const car = new THREE.Group();
    const paintMat = isTaxi
      ? this.taxiPaintMat
      : this.sedanMats[paintIdx % this.sedanMats.length];

    const body = new THREE.Mesh(this.carBodyGeo, paintMat);
    body.position.y = 0.62;
    car.add(body);

    const cabin = new THREE.Mesh(this.carCabinGeo, this.vehicleGlassMat);
    cabin.position.set(0, 1.18, direction > 0 ? -0.2 : 0.2);
    car.add(cabin);

    if (isTaxi) {
      const sign = new THREE.Mesh(this.taxiSignGeo, this.taxiSignMat);
      sign.position.set(0, 1.56, 0);
      car.add(sign);
    }

    for (const wx of [-0.96, 0.96]) {
      for (const wz of [-1.28, 1.28]) {
        const wheel = new THREE.Mesh(this.wheelGeo, this.wheelMat);
        wheel.position.set(wx, 0.34, wz);
        car.add(wheel);
      }
    }

    const frontZ = direction > 0 ? 2.12 : -2.12;
    const rearZ = -frontZ;
    for (const lx of [-0.64, 0.64]) {
      const head = new THREE.Mesh(this.lightGeo, this.headlightMat);
      head.position.set(lx, 0.64, frontZ);
      car.add(head);

      const tail = new THREE.Mesh(this.lightGeo, this.taillightMat);
      tail.position.set(lx, 0.64, rearZ);
      car.add(tail);
    }

    return car;
  }

  /**
   * Optionally substitutes procedural traffic sedans/taxis on the lower avenue
   * when public/assets/models/car.glb is bundled.
   */
  public attachCarGltfModel(gltf: GLTF): void {
    const template = new THREE.Group();
    const cloned = gltf.scene.clone(true);
    template.add(cloned);

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    if (size.z > 0.001 && size.x > 0.001) {
      const scale = 4.2 / Math.max(size.x, size.z);
      cloned.scale.multiplyScalar(scale);
      box.setFromObject(cloned);
      box.getCenter(center);
      cloned.position.x -= center.x;
      cloned.position.z -= center.z;
      cloned.position.y -= box.min.y;
    }

    this.customCarTemplate = template;
    for (const v of this.vehicles) {
      if (!v.isCar) continue;
      for (const child of v.group.children) {
        child.visible = false;
      }
      const instance = this.customCarTemplate.clone(true);
      if (v.direction < 0) {
        instance.rotation.y = Math.PI;
      }
      v.group.add(instance);
    }
  }

  private buildTrafficPool(): void {
    // 4 avenue lanes clearly visible on both sides below the elevated viaduct
    const laneXs = [-8.4, -5.6, 5.6, 8.4];

    for (let i = 0; i < VEHICLE_POOL_SIZE; i++) {
      const laneIdx = i % laneXs.length;
      const laneX = laneXs[laneIdx];
      const direction: 1 | -1 = laneIdx < 2 ? 1 : -1;

      const slot = i % 5;
      const isBus = slot === 1;
      const isVan = slot === 3;
      const isTaxi = slot === 0 || slot === 2;
      const isCar = !isBus && !isVan;
      const vehicleGroup = isBus
        ? this.createBusMesh(direction)
        : isVan
          ? this.createVanMesh(direction)
          : this.createCarMesh(direction, isTaxi, i);

      this.group.add(vehicleGroup);
      this.vehicles.push({
        group: vehicleGroup,
        laneX,
        direction,
        cruisingSpeed: isBus ? 8.5 + (i % 3) * 1.4 : isVan ? 9.6 + (i % 3) * 1.5 : 10.5 + (i % 4) * 2.6,
        isCar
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

    // Recycle yellow taxis, red buses & sedans moving smoothly along the avenue
    const totalSpan = BLOCK_COUNT * BLOCK_LENGTH;
    for (const v of this.vehicles) {
      const relativeSpeed =
        v.direction > 0 ? speed + v.cruisingSpeed : speed - v.cruisingSpeed * 0.6;
      v.group.position.z += relativeSpeed * dt;

      if (v.group.position.z > RECYCLE_Z + 10) {
        v.group.position.z -= totalSpan;
      } else if (v.group.position.z < -totalSpan + RECYCLE_Z) {
        v.group.position.z += totalSpan;
      }
    }
  }

  public reset(): void {
    for (let i = 0; i < this.roadSegments.length; i++) {
      this.roadSegments[i].position.z = -i * BLOCK_LENGTH + 8;
      this.cityBlocks[i].position.z = -i * BLOCK_LENGTH + 8;
    }

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const spacing = (BLOCK_COUNT * BLOCK_LENGTH) / VEHICLE_POOL_SIZE;
      v.group.position.set(v.laneX, AVENUE_Y, 12 - i * spacing);
    }
  }
}
