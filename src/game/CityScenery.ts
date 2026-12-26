import * as THREE from 'three';
import { TextureFactory } from './TextureFactory';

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
}

export class CityScenery {
  public readonly group = new THREE.Group();

  private readonly textures: TextureFactory;
  private readonly roadSegments: THREE.Group[] = [];
  private readonly cityBlocks: THREE.Group[] = [];
  private readonly vehicles: TrafficVehicle[] = [];

  // Shared geometries
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly billboardGeo = new THREE.PlaneGeometry(8.2, 4.1);
  private readonly waterTankGeo = new THREE.CylinderGeometry(1.15, 1.15, 2.2, 14);
  private readonly waterRoofGeo = new THREE.ConeGeometry(1.28, 0.72, 14);
  private readonly waterLegGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6);
  private readonly beaconGeo = new THREE.SphereGeometry(0.24, 10, 10);

  // Avenue props
  private readonly poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 6.2, 8);
  private readonly armGeo = new THREE.BoxGeometry(1.65, 0.12, 0.14);
  private readonly lampGeo = new THREE.BoxGeometry(0.55, 0.12, 0.28);
  private readonly trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.5, 8);
  private readonly canopyMainGeo = new THREE.SphereGeometry(1.55, 12, 10);
  private readonly canopySubGeo = new THREE.SphereGeometry(1.15, 10, 8);

  // Vehicles (yellow taxis, red buses & metallic sedans)
  private readonly carBodyGeo = new THREE.BoxGeometry(1.92, 0.68, 4.2);
  private readonly carCabinGeo = new THREE.BoxGeometry(1.62, 0.58, 2.1);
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
  private readonly rooftopMat: THREE.MeshStandardMaterial;
  private readonly corniceMat: THREE.MeshStandardMaterial;
  private readonly darkMetalMat: THREE.MeshStandardMaterial;
  private readonly waterWoodMat: THREE.MeshStandardMaterial;
  private readonly roadMat: THREE.MeshStandardMaterial;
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
  private readonly busRedMat: THREE.MeshStandardMaterial;
  private readonly sedanMats: THREE.MeshStandardMaterial[];

  constructor(textures?: TextureFactory) {
    this.textures = textures ?? new TextureFactory(4);
    this.wheelGeo.rotateZ(Math.PI / 2);

    // Style 1: Reflective Golden Hour glass curtain-wall towers
    for (let v = 0; v < 3; v++) {
      const pbr = this.textures.getGlassTowerPbr(v);
      this.glassTowerMats.push(
        new THREE.MeshStandardMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: pbr.roughnessMap,
          emissiveMap: pbr.emissiveMap,
          emissive: new THREE.Color(0xffe7bc),
          emissiveIntensity: 0.28,
          metalness: 0.78,
          roughness: 0.16,
          envMapIntensity: 1.7
        })
      );
    }

    // Style 2 & 3: Classic warm brick and sunlit limestone/concrete buildings
    for (let v = 0; v < 2; v++) {
      const pbr = this.textures.getClassicBuildingPbr(v);
      this.classicBuildingMats.push(
        new THREE.MeshStandardMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughnessMap: pbr.roughnessMap,
          metalness: 0.12,
          roughness: 0.78,
          envMapIntensity: 0.9
        })
      );
    }

    // 4 Giant LED billboards with emissiveIntensity 1.6 for realistic Bloom
    for (let i = 0; i < 4; i++) {
      const bb = this.textures.getLedBillboard(i);
      this.billboardMats.push(
        new THREE.MeshStandardMaterial({
          map: bb.map,
          emissiveMap: bb.emissiveMap,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 1.6,
          roughness: 0.2,
          metalness: 0.15
        })
      );
    }

    const roadPbr = this.textures.getAvenueAsphaltPbr();
    this.roadMat = new THREE.MeshStandardMaterial({
      map: roadPbr.map,
      normalMap: roadPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: roadPbr.roughnessMap,
      roughness: 0.82,
      metalness: 0.12,
      envMapIntensity: 1.0
    });

    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xa4a9b0,
      roughness: 0.88,
      metalness: 0.06
    });
    this.rooftopMat = new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      roughness: 0.82,
      metalness: 0.16
    });
    this.corniceMat = new THREE.MeshStandardMaterial({
      color: 0xd8cfc2,
      roughness: 0.76,
      metalness: 0.08
    });
    this.darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x333c4a,
      roughness: 0.36,
      metalness: 0.82,
      envMapIntensity: 1.3
    });
    this.waterWoodMat = new THREE.MeshStandardMaterial({
      color: 0x7c5a40,
      roughness: 0.86,
      metalness: 0.06
    });
    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c4330,
      roughness: 0.92,
      metalness: 0.04
    });
    this.foliageMats = [
      new THREE.MeshStandardMaterial({ color: 0x4b7a3d, roughness: 0.84, metalness: 0.04 }),
      new THREE.MeshStandardMaterial({ color: 0x628c44, roughness: 0.82, metalness: 0.04 })
    ];

    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff6dd,
      emissive: 0xffd584,
      emissiveIntensity: 1.9,
      roughness: 0.2
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff453a,
      emissive: 0xff2d20,
      emissiveIntensity: 2.6,
      roughness: 0.18
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3d1,
      emissiveIntensity: 2.5,
      roughness: 0.15
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xe61c1c,
      emissiveIntensity: 2.2,
      roughness: 0.2
    });
    this.vehicleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0d1826,
      roughness: 0.08,
      metalness: 0.92,
      envMapIntensity: 1.75
    });
    this.wheelMat = new THREE.MeshStandardMaterial({
      color: 0x171b22,
      roughness: 0.88,
      metalness: 0.08
    });
    this.taxiPaintMat = new THREE.MeshStandardMaterial({
      color: 0xf7b500,
      roughness: 0.24,
      metalness: 0.58,
      envMapIntensity: 1.35
    });
    this.taxiSignMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffd147,
      emissiveIntensity: 1.8,
      roughness: 0.2
    });
    this.busRedMat = new THREE.MeshStandardMaterial({
      color: 0xd92626,
      roughness: 0.28,
      metalness: 0.45,
      envMapIntensity: 1.25
    });
    this.sedanMats = [
      new THREE.MeshStandardMaterial({ color: 0xe5e9f0, roughness: 0.24, metalness: 0.65, envMapIntensity: 1.4 }),
      new THREE.MeshStandardMaterial({ color: 0x2c384a, roughness: 0.22, metalness: 0.72, envMapIntensity: 1.4 }),
      new THREE.MeshStandardMaterial({ color: 0x1d6fa5, roughness: 0.26, metalness: 0.62, envMapIntensity: 1.35 })
    ];

    this.buildAvenueAndCity();
    this.buildTrafficPool();
    this.reset();
  }

  private addStreetTree(parent: THREE.Group, x: number, z: number, variant: number): void {
    const tree = new THREE.Group();
    tree.position.set(x, AVENUE_Y + 0.34, z);

    const trunk = new THREE.Mesh(this.trunkGeo, this.trunkMat);
    trunk.position.y = 1.25;
    tree.add(trunk);

    const leafMat = this.foliageMats[variant % this.foliageMats.length];
    const crown = new THREE.Mesh(this.canopyMainGeo, leafMat);
    crown.position.set(0, 3.05, 0);
    crown.scale.set(1.0, 0.92, 1.0);
    tree.add(crown);

    const sideCrown = new THREE.Mesh(this.canopySubGeo, this.foliageMats[(variant + 1) % 2]);
    sideCrown.position.set(variant % 2 === 0 ? 0.65 : -0.65, 2.65, 0.4);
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

  private buildAvenueAndCity(): void {
    const roadGeo = new THREE.PlaneGeometry(24, BLOCK_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(6.2, 0.36, BLOCK_LENGTH);

    for (let i = 0; i < BLOCK_COUNT; i++) {
      // Sunlit lower avenue segment (y = -8)
      const roadSeg = new THREE.Group();
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.position.y = AVENUE_Y;
      road.receiveShadow = true;
      roadSeg.add(road);

      // Sidewalks, modern streetlights & urban street trees
      for (const side of [-1, 1] as const) {
        const walk = new THREE.Mesh(sidewalkGeo, this.sidewalkMat);
        walk.position.set(side * 15.0, AVENUE_Y + 0.18, 0);
        walk.receiveShadow = true;
        roadSeg.add(walk);

        for (const zOff of [-9, 7]) {
          const pole = new THREE.Mesh(this.poleGeo, this.darkMetalMat);
          pole.position.set(side * 12.2, AVENUE_Y + 3.1, zOff);
          roadSeg.add(pole);

          const arm = new THREE.Mesh(this.armGeo, this.darkMetalMat);
          arm.position.set(side * 11.45, AVENUE_Y + 6.1, zOff);
          roadSeg.add(arm);

          const lamp = new THREE.Mesh(this.lampGeo, this.lampMat);
          lamp.position.set(side * 10.75, AVENUE_Y + 6.0, zOff);
          roadSeg.add(lamp);
        }

        // Stylized avenue street trees flanking the sidewalks
        this.addStreetTree(roadSeg, side * 13.8, -1, i + (side > 0 ? 1 : 0));
        this.addStreetTree(roadSeg, side * 13.9, 13, i + 2);
      }

      this.roadSegments.push(roadSeg);
      this.group.add(roadSeg);

      // Photorealistic 3-style metropolitan skyscraper blocks
      const block = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const styleA = (i + (side > 0 ? 1 : 0)) % 3;
        const styleB = (i + (side > 0 ? 2 : 1)) % 3;

        // --- Building 1 (z = -7.5) ---
        const w1 = 10 + ((i * 3) % 3) * 1.6;
        const d1 = 13.5;
        const h1 =
          styleA === 0
            ? 30 + ((i * 7 + (side > 0 ? 5 : 2)) % 5) * 6.2 // Tall glass tower
            : styleA === 1
              ? 22 + ((i * 5 + (side > 0 ? 3 : 1)) % 4) * 4.5 // Classic brick/stone
              : 15 + ((i * 3 + (side > 0 ? 2 : 0)) % 3) * 3.5; // Mid-rise detailed rooftop
        const x1 = side * (16.8 + w1 * 0.5);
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

        // --- Building 2 (z = +8.5) ---
        const w2 = 10.5 + ((i + 1) % 2) * 2.1;
        const d2 = 13.5;
        const h2 =
          styleB === 0
            ? 28 + ((i * 5 + (side > 0 ? 1 : 4)) % 5) * 5.8
            : styleB === 1
              ? 20 + ((i * 7 + (side > 0 ? 2 : 3)) % 4) * 4.4
              : 14 + ((i * 5 + (side > 0 ? 3 : 1)) % 3) * 3.2;
        const x2 = side * (16.8 + w2 * 0.5);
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

        // Deep background skyline towers for rich parallax & golden horizon reflections
        const hBg = 42 + ((i * 9 + (side > 0 ? 3 : 7)) % 5) * 7.5;
        const bgMat = this.glassTowerMats[(i + (side > 0 ? 2 : 0)) % this.glassTowerMats.length];
        const bgTower = new THREE.Mesh(this.unitBoxGeo, bgMat);
        bgTower.scale.set(16, hBg, 25);
        bgTower.position.set(side * 37, AVENUE_Y + hBg * 0.5, 0);
        block.add(bgTower);

        // Giant LED billboards with steel frames & Bloom readability
        // Block 1 (first visible ahead) prominently showcases KAKA'S EDITION & RUN THE ROOFTOPS
        if ((i + (side > 0 ? 0 : 1)) % 2 === 1 || i === 1) {
          const bbIdx = i === 1 ? (side < 0 ? 0 : 1) : (i * 2 + (side > 0 ? 1 : 0)) % this.billboardMats.length;
          const bbMat = this.billboardMats[bbIdx];

          // Facade-mounted parallel LED board
          const bx = side * 16.0;
          const by = 5.4 + (i % 3) * 1.8;
          const bz = side > 0 ? -7.5 : 8.5;

          const frame = new THREE.Mesh(this.unitBoxGeo, this.darkMetalMat);
          frame.scale.set(0.4, 4.5, 8.6);
          frame.position.set(bx, by, bz);
          block.add(frame);

          const screen = new THREE.Mesh(this.billboardGeo, bbMat);
          screen.position.set(bx - side * 0.24, by, bz);
          screen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          block.add(screen);

          // Angled hero billboard turned toward the player camera for crisp readability
          const faceScreen = new THREE.Mesh(this.billboardGeo, bbMat);
          faceScreen.position.set(side * 12.8, 8.6 + (i % 2) * 1.6, bz + 5.2);
          faceScreen.rotation.y = side > 0 ? -0.44 : 0.44;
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

  private buildTrafficPool(): void {
    const laneXs = [-8.6, -5.2, 5.2, 8.6];

    for (let i = 0; i < VEHICLE_POOL_SIZE; i++) {
      const laneIdx = i % laneXs.length;
      const laneX = laneXs[laneIdx];
      const direction: 1 | -1 = laneIdx < 2 ? 1 : -1;

      const isBus = i % 5 === 1;
      const isTaxi = !isBus && i % 2 === 0;
      const vehicleGroup = isBus
        ? this.createBusMesh(direction)
        : this.createCarMesh(direction, isTaxi, i);

      this.group.add(vehicleGroup);
      this.vehicles.push({
        group: vehicleGroup,
        laneX,
        direction,
        cruisingSpeed: isBus ? 8.5 + (i % 3) * 1.4 : 10.5 + (i % 4) * 2.6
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
