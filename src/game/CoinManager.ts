import * as THREE from 'three';
import { LANE_WIDTH } from './Player';
import { TextureFactory } from './TextureFactory';
import type { CoinSpawnPattern } from './TrackManager';

export type SpecialCollectibleType = 'pizza' | 'burger' | 'football' | 'volleyball' | 'jackpot';
export type CollectibleType = 'coin' | SpecialCollectibleType;
export type PowerUpType = 'magnet' | 'shield' | 'superjump' | 'jetpack';

export type OnCollectCallback = (
  points: number,
  label?: string,
  type?: CollectibleType,
  position?: THREE.Vector3
) => void;

export type OnPowerUpCallback = (
  type: PowerUpType,
  position: THREE.Vector3
) => void;

export interface CoinUpdateOptions {
  magnetActive?: boolean;
  magnetRadiusMultiplier?: number;
}

export interface CoinSyncOptions {
  feverActive?: boolean;
  magnetActive?: boolean;
}

const COIN_POOL_SIZE = 360;
const SPECIAL_PER_TYPE = 12;
const JACKPOT_POOL_SIZE = 4;
const POWERUP_PER_TYPE = 2;
const RECYCLE_Z = 18;
const MAGNET_RADIUS = 1.95;
const SPECIAL_MAGNET_RADIUS = 2.35;
const POWERUP_MAGNET_RADIUS = 12.6;
const COLLECT_RADIUS = 1.15;
const COLLECT_RADIUS_SQ = COLLECT_RADIUS * COLLECT_RADIUS;
const SPECIAL_COLLECT_RADIUS = 1.28;
const SPECIAL_COLLECT_RADIUS_SQ = SPECIAL_COLLECT_RADIUS * SPECIAL_COLLECT_RADIUS;
const POWERUP_COLLECT_RADIUS = 1.35;
const POWERUP_COLLECT_RADIUS_SQ = POWERUP_COLLECT_RADIUS * POWERUP_COLLECT_RADIUS;
const MAGNET_SPEED = 16.0;
const ACTIVE_MAGNET_SPEED = 35.0;
const ROTATION_SPEED = 3.2;

interface PooledCoin {
  mesh: THREE.Mesh;
  active: boolean;
  baseY: number;
  phase: number;
}

interface PooledSpecial {
  type: SpecialCollectibleType;
  points: number;
  label: string;
  group: THREE.Group;
  spinTarget: THREE.Object3D;
  haloRing?: THREE.Object3D;
  active: boolean;
  baseY: number;
  phase: number;
}

interface PooledPowerUp {
  type: PowerUpType;
  group: THREE.Group;
  spinTarget: THREE.Object3D;
  auraRing: THREE.Object3D;
  active: boolean;
  baseY: number;
  phase: number;
}

const SPECIAL_ORDER: readonly Exclude<SpecialCollectibleType, 'jackpot'>[] = [
  'pizza',
  'football',
  'burger',
  'volleyball'
];

const POWERUP_ORDER: readonly PowerUpType[] = [
  'magnet',
  'shield',
  'superjump',
  'jetpack'
];

function createBeveledCoinGeometry(): THREE.LatheGeometry {
  // Sleek beveled medallion coin: radius ~0.36, thickness ~0.09 (proportional to runner)
  const profile = [
    new THREE.Vector2(0.0, -0.036),
    new THREE.Vector2(0.24, -0.036),
    new THREE.Vector2(0.28, -0.048),
    new THREE.Vector2(0.335, -0.048),
    new THREE.Vector2(0.36, -0.024),
    new THREE.Vector2(0.36, 0.024),
    new THREE.Vector2(0.335, 0.048),
    new THREE.Vector2(0.28, 0.048),
    new THREE.Vector2(0.24, 0.036),
    new THREE.Vector2(0.0, 0.036)
  ];
  const geo = new THREE.LatheGeometry(profile, 22);
  geo.rotateX(Math.PI / 2);
  return geo;
}

export class CoinManager {
  public readonly group = new THREE.Group();

  private readonly textures: TextureFactory;
  private readonly pool: PooledCoin[] = [];
  private readonly specialPools: Record<SpecialCollectibleType, PooledSpecial[]> = {
    pizza: [],
    burger: [],
    football: [],
    volleyball: [],
    jackpot: []
  };
  private readonly allSpecials: PooledSpecial[] = [];
  private readonly powerUpPools: Record<PowerUpType, PooledPowerUp[]> = {
    magnet: [],
    shield: [],
    superjump: [],
    jetpack: []
  };
  private readonly allPowerUps: PooledPowerUp[] = [];
  private readonly spawnedPatternIds = new Set<number>();
  private readonly onCollect: OnCollectCallback;
  private readonly onPowerUp?: OnPowerUpCallback;
  private readonly collectPos = new THREE.Vector3();
  private elapsed = 0;
  private patternCounter = 0;
  private specialCycleCursor = 0;
  private powerUpCycleCursor = 0;
  private nextPowerUpDistance = 100;
  private nextJackpotDistance = 65;

  constructor(
    onCollect: OnCollectCallback,
    textures?: TextureFactory,
    onPowerUp?: OnPowerUpCallback
  ) {
    this.onCollect = onCollect;
    this.onPowerUp = onPowerUp;
    this.textures = textures ?? new TextureFactory(4);

    // --- 1. Standard Golden Coin Pool (+1, radius ~0.36 beveled metallic rim) ---
    const coinGeo = createBeveledCoinGeometry();

    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xf7c52b,
      emissive: 0xa66a00,
      emissiveIntensity: 0.22,
      metalness: 0.9,
      roughness: 0.19,
      envMapIntensity: 1.05
    });

    for (let i = 0; i < COIN_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        active: false,
        baseY: 1.1,
        phase: i * 0.45
      });
    }

    // --- 2. Special 3D Collectibles Pools (Pizza, Burger, Football, Volleyball) ---
    this.buildSpecialPools();

    // --- 3. 4 Active 3D Power-Ups Pool (Magnet, Shield, Super Jump, Jetpack) ---
    this.buildPowerUpPools();
  }

  private buildSpecialPools(): void {
    // Shared materials for Pizza 3D (+5)
    const doughMat = new THREE.MeshStandardMaterial({
      color: 0xc98434,
      roughness: 0.8,
      metalness: 0.02,
      envMapIntensity: 0.35
    });
    const crustMat = new THREE.MeshStandardMaterial({
      color: 0xd99438,
      roughness: 0.74,
      metalness: 0.02,
      envMapIntensity: 0.35
    });
    const cheeseMat = new THREE.MeshStandardMaterial({
      color: 0xf5c824,
      emissive: 0x855a00,
      emissiveIntensity: 0.2,
      roughness: 0.38,
      metalness: 0.05,
      envMapIntensity: 0.45
    });
    const pepperoniMat = new THREE.MeshStandardMaterial({
      color: 0xb81c16,
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.35
    });
    const basilMat = new THREE.MeshStandardMaterial({
      color: 0x2f8a34,
      roughness: 0.72,
      metalness: 0.0
    });

    // Shared Pizza geometries
    const sliceShape = new THREE.Shape();
    sliceShape.moveTo(0, -0.46);
    sliceShape.lineTo(0.42, 0.34);
    sliceShape.quadraticCurveTo(0, 0.46, -0.42, 0.34);
    sliceShape.closePath();

    const doughGeo = new THREE.ExtrudeGeometry(sliceShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.02,
      bevelSegments: 2
    });
    doughGeo.center();

    const cheeseShape = new THREE.Shape();
    cheeseShape.moveTo(0, -0.42);
    cheeseShape.lineTo(0.36, 0.28);
    cheeseShape.quadraticCurveTo(0, 0.37, -0.36, 0.28);
    cheeseShape.closePath();

    const cheeseGeo = new THREE.ExtrudeGeometry(cheeseShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 2
    });
    cheeseGeo.center();

    const crustGeo = new THREE.CapsuleGeometry(0.085, 0.74, 8, 14);
    crustGeo.rotateZ(Math.PI / 2);

    const pepperoniGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.032, 14);
    pepperoniGeo.rotateX(Math.PI / 2);

    const basilGeo = new THREE.BoxGeometry(0.07, 0.04, 0.018);

    // Shared materials & geometries for Burger 3D (+5)
    const bunMat = new THREE.MeshStandardMaterial({
      color: 0xd98c32,
      roughness: 0.58,
      metalness: 0.02,
      envMapIntensity: 0.38
    });
    const bunBottomMat = new THREE.MeshStandardMaterial({
      color: 0xc97f2a,
      roughness: 0.68,
      metalness: 0.02,
      envMapIntensity: 0.32
    });
    const sesameMat = new THREE.MeshStandardMaterial({
      color: 0xf2e3be,
      roughness: 0.65,
      metalness: 0.0
    });
    const pattyMat = new THREE.MeshStandardMaterial({
      color: 0x4a2214,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.25
    });
    const cheddarMat = new THREE.MeshStandardMaterial({
      color: 0xf5b814,
      emissive: 0x704800,
      emissiveIntensity: 0.16,
      roughness: 0.36,
      metalness: 0.04
    });
    const lettuceMat = new THREE.MeshStandardMaterial({
      color: 0x3ca832,
      roughness: 0.66,
      metalness: 0.02
    });
    const tomatoMat = new THREE.MeshStandardMaterial({
      color: 0xcf241c,
      roughness: 0.42,
      metalness: 0.02
    });

    const bottomBunGeo = new THREE.CylinderGeometry(0.39, 0.36, 0.14, 22);
    const pattyGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.145, 22);
    const cheddarGeo = new THREE.BoxGeometry(0.62, 0.042, 0.62);
    const lettuceGeo = new THREE.TorusGeometry(0.35, 0.075, 8, 20);
    lettuceGeo.rotateX(Math.PI / 2);
    const tomatoGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.052, 18);
    const topBunGeo = new THREE.SphereGeometry(0.41, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const sesameGeo = new THREE.SphereGeometry(0.024, 6, 6);

    // Shared Football (+10 BARÇA) & Volleyball (+10 VOLEY) PBR materials & 32x24 spheres
    const ballGeo = new THREE.SphereGeometry(0.45, 32, 24);
    const footballPbr = this.textures.getFootballTexture();
    const footballMat = new THREE.MeshStandardMaterial({
      map: footballPbr.map,
      normalMap: footballPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: footballPbr.roughnessMap,
      roughness: 0.45,
      metalness: 0.06,
      envMapIntensity: 0.55
    });

    const volleyballPbr = this.textures.getVolleyballTexture();
    const volleyballMat = new THREE.MeshStandardMaterial({
      map: volleyballPbr.map,
      normalMap: volleyballPbr.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: volleyballPbr.roughnessMap,
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.52
    });

    // Controlled glow halo rings (emissiveIntensity below bloom burn threshold)
    const haloRingGeo = new THREE.TorusGeometry(0.58, 0.032, 10, 32);
    const haloBlueMat = new THREE.MeshStandardMaterial({
      color: 0x0b5ed7,
      emissive: 0x004d98,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.2
    });
    const haloGranaMat = new THREE.MeshStandardMaterial({
      color: 0xd4145a,
      emissive: 0xa50044,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.2
    });
    const haloVolleyMat = new THREE.MeshStandardMaterial({
      color: 0xf5c818,
      emissive: 0xd99e00,
      emissiveIntensity: 1.25,
      roughness: 0.25,
      metalness: 0.2
    });

    for (let i = 0; i < SPECIAL_PER_TYPE; i++) {
      // --- Build Pizza 3D ---
      const pizzaGroup = new THREE.Group();
      const pizzaBody = new THREE.Group();
      pizzaBody.rotation.x = -0.35; // tilt slightly toward camera so toppings read clearly

      const dough = new THREE.Mesh(doughGeo, doughMat);
      pizzaBody.add(dough);

      const cheese = new THREE.Mesh(cheeseGeo, cheeseMat);
      cheese.position.z = 0.048;
      pizzaBody.add(cheese);

      const crust = new THREE.Mesh(crustGeo, crustMat);
      crust.position.set(0, 0.38, 0.015);
      pizzaBody.add(crust);

      const pepOffsets: readonly [number, number][] = [
        [-0.14, 0.14],
        [0.15, 0.12],
        [0.0, -0.02],
        [-0.08, -0.2],
        [0.09, -0.15]
      ];
      for (const [px, py] of pepOffsets) {
        const pep = new THREE.Mesh(pepperoniGeo, pepperoniMat);
        pep.position.set(px, py, 0.088);
        pizzaBody.add(pep);
      }

      for (const [bx, by, rot] of [
        [-0.02, 0.17, 0.4],
        [0.12, -0.02, -0.5],
        [-0.12, -0.06, 0.9]
      ]) {
        const leaf = new THREE.Mesh(basilGeo, basilMat);
        leaf.position.set(bx, by, 0.095);
        leaf.rotation.z = rot;
        pizzaBody.add(leaf);
      }

      pizzaGroup.add(pizzaBody);
      pizzaGroup.visible = false;
      this.group.add(pizzaGroup);
      const pizzaSlot: PooledSpecial = {
        type: 'pizza',
        points: 5,
        label: '+5 PIZZA',
        group: pizzaGroup,
        spinTarget: pizzaBody,
        active: false,
        baseY: 1.15,
        phase: i * 0.7
      };
      this.specialPools.pizza.push(pizzaSlot);
      this.allSpecials.push(pizzaSlot);

      // --- Build Burger 3D ---
      const burgerGroup = new THREE.Group();
      const burgerBody = new THREE.Group();
      burgerBody.rotation.x = 0.22;

      const bottomBun = new THREE.Mesh(bottomBunGeo, bunBottomMat);
      bottomBun.position.y = -0.22;
      burgerBody.add(bottomBun);

      const patty = new THREE.Mesh(pattyGeo, pattyMat);
      patty.position.y = -0.075;
      burgerBody.add(patty);

      const cheddar = new THREE.Mesh(cheddarGeo, cheddarMat);
      cheddar.position.y = 0.015;
      cheddar.rotation.y = Math.PI / 4;
      burgerBody.add(cheddar);

      const lettuce = new THREE.Mesh(lettuceGeo, lettuceMat);
      lettuce.position.y = 0.065;
      lettuce.scale.set(1.06, 0.72, 1.06);
      burgerBody.add(lettuce);

      const tomato = new THREE.Mesh(tomatoGeo, tomatoMat);
      tomato.position.y = 0.11;
      burgerBody.add(tomato);

      const topBun = new THREE.Mesh(topBunGeo, bunMat);
      topBun.position.y = 0.12;
      topBun.scale.set(1.0, 0.72, 1.0);
      burgerBody.add(topBun);

      // Sesame seeds on domed top bun
      for (let s = 0; s < 10; s++) {
        const angle = (s / 10) * Math.PI * 2 + (s % 2) * 0.2;
        const rad = s % 2 === 0 ? 0.15 : 0.26;
        const seed = new THREE.Mesh(sesameGeo, sesameMat);
        const yOff = 0.12 + Math.sqrt(Math.max(0.01, 0.41 * 0.41 - rad * rad)) * 0.72;
        seed.position.set(Math.cos(angle) * rad, yOff, Math.sin(angle) * rad);
        seed.scale.set(1.3, 0.55, 0.85);
        seed.rotation.y = -angle;
        burgerBody.add(seed);
      }

      burgerGroup.add(burgerBody);
      burgerGroup.visible = false;
      this.group.add(burgerGroup);
      const burgerSlot: PooledSpecial = {
        type: 'burger',
        points: 5,
        label: '+5 BURGER',
        group: burgerGroup,
        spinTarget: burgerBody,
        active: false,
        baseY: 1.15,
        phase: i * 0.9 + 1.1
      };
      this.specialPools.burger.push(burgerSlot);
      this.allSpecials.push(burgerSlot);

      // --- Build Football 3D (+10 BARÇA) ---
      const footballGroup = new THREE.Group();
      const footballMesh = new THREE.Mesh(ballGeo, footballMat);
      footballGroup.add(footballMesh);

      const barcaHalo = new THREE.Group();
      const ringBlue = new THREE.Mesh(haloRingGeo, haloBlueMat);
      ringBlue.rotation.x = 0.48;
      barcaHalo.add(ringBlue);

      const ringGrana = new THREE.Mesh(haloRingGeo, haloGranaMat);
      ringGrana.rotation.x = -0.48;
      ringGrana.rotation.y = Math.PI / 3;
      ringGrana.scale.setScalar(1.05);
      barcaHalo.add(ringGrana);

      footballGroup.add(barcaHalo);
      footballGroup.visible = false;
      this.group.add(footballGroup);
      const footballSlot: PooledSpecial = {
        type: 'football',
        points: 10,
        label: '+10 BARÇA',
        group: footballGroup,
        spinTarget: footballMesh,
        haloRing: barcaHalo,
        active: false,
        baseY: 1.25,
        phase: i * 1.1 + 2.2
      };
      this.specialPools.football.push(footballSlot);
      this.allSpecials.push(footballSlot);

      // --- Build Volleyball 3D (+10 VOLEY) ---
      const volleyballGroup = new THREE.Group();
      const volleyballMesh = new THREE.Mesh(ballGeo, volleyballMat);
      volleyballGroup.add(volleyballMesh);

      const volleyHalo = new THREE.Mesh(haloRingGeo, haloVolleyMat);
      volleyHalo.rotation.x = 0.52;
      volleyballGroup.add(volleyHalo);

      volleyballGroup.visible = false;
      this.group.add(volleyballGroup);
      const volleyballSlot: PooledSpecial = {
        type: 'volleyball',
        points: 10,
        label: '+10 VOLEY',
        group: volleyballGroup,
        spinTarget: volleyballMesh,
        haloRing: volleyHalo,
        active: false,
        baseY: 1.25,
        phase: i * 1.3 + 3.1
      };
      this.specialPools.volleyball.push(volleyballSlot);
      this.allSpecials.push(volleyballSlot);
    }

    // --- Build Kaka's Surprise Box 3D (Jackpot +25): golden-blaugrana cube with bright aura ---
    const jackpotGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffcf26,
      emissive: 0xc27800,
      emissiveIntensity: 0.48,
      metalness: 0.88,
      roughness: 0.16,
      envMapIntensity: 1.2
    });
    const jackpotBlueRibbonMat = new THREE.MeshStandardMaterial({
      color: 0x0052b4,
      emissive: 0x003c8f,
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.24
    });
    const jackpotGranaRibbonMat = new THREE.MeshStandardMaterial({
      color: 0xd4145a,
      emissive: 0xa50044,
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.24
    });
    const jackpotAuraGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xf5b800,
      emissiveIntensity: 1.5,
      roughness: 0.18,
      metalness: 0.35
    });

    const jackpotCubeGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const ribbonXGeo = new THREE.BoxGeometry(0.64, 0.13, 0.64);
    const ribbonYGeo = new THREE.BoxGeometry(0.13, 0.64, 0.64);
    const ribbonZGeo = new THREE.BoxGeometry(0.64, 0.64, 0.13);
    const crownGemGeo = new THREE.OctahedronGeometry(0.16, 0);
    const jackpotAuraGeo = new THREE.TorusGeometry(0.68, 0.038, 10, 32);

    for (let i = 0; i < JACKPOT_POOL_SIZE; i++) {
      const jpGroup = new THREE.Group();
      const jpBody = new THREE.Group();
      jpBody.rotation.set(0.28, 0.4, 0.18);

      const cube = new THREE.Mesh(jackpotCubeGeo, jackpotGoldMat);
      jpBody.add(cube);

      const bandH = new THREE.Mesh(ribbonXGeo, jackpotBlueRibbonMat);
      jpBody.add(bandH);

      const bandV1 = new THREE.Mesh(ribbonYGeo, jackpotGranaRibbonMat);
      jpBody.add(bandV1);

      const bandV2 = new THREE.Mesh(ribbonZGeo, jackpotBlueRibbonMat);
      jpBody.add(bandV2);

      const crown = new THREE.Mesh(crownGemGeo, jackpotAuraGoldMat);
      crown.position.y = 0.44;
      jpBody.add(crown);

      jpGroup.add(jpBody);

      const jpHalo = new THREE.Group();
      const ringA = new THREE.Mesh(jackpotAuraGeo, jackpotAuraGoldMat);
      ringA.rotation.x = 0.52;
      jpHalo.add(ringA);

      const ringB = new THREE.Mesh(jackpotAuraGeo, haloGranaMat);
      ringB.rotation.x = -0.52;
      ringB.rotation.y = Math.PI / 3;
      ringB.scale.setScalar(1.08);
      jpHalo.add(ringB);

      jpGroup.add(jpHalo);
      jpGroup.visible = false;
      this.group.add(jpGroup);

      const jackpotSlot: PooledSpecial = {
        type: 'jackpot',
        points: 25,
        label: '+25 JACKPOT',
        group: jpGroup,
        spinTarget: jpBody,
        haloRing: jpHalo,
        active: false,
        baseY: 1.38,
        phase: i * 1.2 + 0.5
      };
      this.specialPools.jackpot.push(jackpotSlot);
      this.allSpecials.push(jackpotSlot);
    }
  }

  private buildPowerUpPools(): void {
    const auraGeo = new THREE.TorusGeometry(0.64, 0.036, 10, 32);

    // 1. Magnet (red/silver horseshoe)
    const magnetRedMat = new THREE.MeshStandardMaterial({
      color: 0xd91c24,
      emissive: 0x7a0c10,
      emissiveIntensity: 0.25,
      metalness: 0.52,
      roughness: 0.28,
      envMapIntensity: 0.9
    });
    const magnetSilverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.18,
      envMapIntensity: 1.1
    });
    const magnetAuraMat = new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xd91c24,
      emissiveIntensity: 1.35,
      roughness: 0.25
    });
    const horseshoeArchGeo = new THREE.TorusGeometry(0.28, 0.09, 10, 22, Math.PI);
    const magnetLegGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.2, 12);
    const magnetTipGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.13, 12);

    // 2. Shield (translucent azure/gold orb + crest emblem)
    const shieldCoreMat = new THREE.MeshStandardMaterial({
      color: 0x0b5ed7,
      emissive: 0x004d98,
      emissiveIntensity: 0.65,
      metalness: 0.72,
      roughness: 0.2
    });
    const shieldGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf5c418,
      emissive: 0xb88600,
      emissiveIntensity: 0.35,
      metalness: 0.88,
      roughness: 0.2
    });
    const shieldGlassMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const shieldAuraMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.2
    });
    const shieldOrbGeo = new THREE.SphereGeometry(0.45, 20, 16);
    const shieldEmblemGeo = new THREE.OctahedronGeometry(0.26, 0);

    // 3. Super Jump (golden / blaugrana winged boots)
    const bootGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf5c418,
      emissive: 0xa67400,
      emissiveIntensity: 0.3,
      metalness: 0.84,
      roughness: 0.22
    });
    const bootBlueMat = new THREE.MeshStandardMaterial({
      color: 0x004d98,
      metalness: 0.48,
      roughness: 0.34
    });
    const bootGranaMat = new THREE.MeshStandardMaterial({
      color: 0xa50044,
      metalness: 0.48,
      roughness: 0.34
    });
    const superJumpAuraMat = new THREE.MeshStandardMaterial({
      color: 0xf5c418,
      emissive: 0xd99b00,
      emissiveIntensity: 1.35,
      roughness: 0.22
    });
    const bootUpperGeo = new THREE.CapsuleGeometry(0.11, 0.24, 8, 12);
    bootUpperGeo.rotateX(Math.PI / 2);
    const bootCollarGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.16, 12);
    const bootWingGeo = new THREE.BoxGeometry(0.26, 0.08, 0.03);

    // 4. Jetpack (twin blaugrana rocket pack)
    const jpBlueMat = new THREE.MeshStandardMaterial({
      color: 0x004d98,
      emissive: 0x00264d,
      emissiveIntensity: 0.3,
      metalness: 0.72,
      roughness: 0.26
    });
    const jpGranaMat = new THREE.MeshStandardMaterial({
      color: 0xa50044,
      emissive: 0x4d0020,
      emissiveIntensity: 0.3,
      metalness: 0.72,
      roughness: 0.26
    });
    const jpFlameMat = new THREE.MeshStandardMaterial({
      color: 0xff9f1c,
      emissive: 0xff6b00,
      emissiveIntensity: 1.6,
      roughness: 0.2
    });
    const jetpackAuraMat = new THREE.MeshStandardMaterial({
      color: 0xff6b00,
      emissive: 0xe63917,
      emissiveIntensity: 1.35,
      roughness: 0.22
    });
    const jpTankGeo = new THREE.CylinderGeometry(0.12, 0.13, 0.5, 14);
    const jpNoseGeo = new THREE.ConeGeometry(0.12, 0.18, 14);
    const jpFlameGeo = new THREE.ConeGeometry(0.09, 0.24, 10);
    jpFlameGeo.rotateX(Math.PI);

    for (let i = 0; i < POWERUP_PER_TYPE; i++) {
      // --- Magnet ---
      const magGroup = new THREE.Group();
      const magBody = new THREE.Group();
      const arch = new THREE.Mesh(horseshoeArchGeo, magnetRedMat);
      arch.position.y = 0.1;
      magBody.add(arch);
      for (const side of [-1, 1] as const) {
        const leg = new THREE.Mesh(magnetLegGeo, magnetRedMat);
        leg.position.set(side * 0.28, 0.0, 0);
        magBody.add(leg);
        const tip = new THREE.Mesh(magnetTipGeo, magnetSilverMat);
        tip.position.set(side * 0.28, -0.16, 0);
        magBody.add(tip);
      }
      magBody.rotation.z = 0.2;
      magGroup.add(magBody);

      const magAura = new THREE.Mesh(auraGeo, magnetAuraMat);
      magAura.rotation.x = 0.45;
      magGroup.add(magAura);
      magGroup.visible = false;
      this.group.add(magGroup);

      const magSlot: PooledPowerUp = {
        type: 'magnet',
        group: magGroup,
        spinTarget: magBody,
        auraRing: magAura,
        active: false,
        baseY: 1.35,
        phase: i * 1.4
      };
      this.powerUpPools.magnet.push(magSlot);
      this.allPowerUps.push(magSlot);

      // --- Shield ---
      const shGroup = new THREE.Group();
      const shBody = new THREE.Group();
      const shCore = new THREE.Mesh(shieldEmblemGeo, shieldCoreMat);
      shCore.scale.set(0.95, 1.35, 0.55);
      shBody.add(shCore);
      const shRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.04, 8, 22),
        shieldGoldMat
      );
      shBody.add(shRim);
      const shOrb = new THREE.Mesh(shieldOrbGeo, shieldGlassMat);
      shBody.add(shOrb);
      shGroup.add(shBody);

      const shAura = new THREE.Mesh(auraGeo, shieldAuraMat);
      shAura.rotation.x = -0.45;
      shGroup.add(shAura);
      shGroup.visible = false;
      this.group.add(shGroup);

      const shSlot: PooledPowerUp = {
        type: 'shield',
        group: shGroup,
        spinTarget: shBody,
        auraRing: shAura,
        active: false,
        baseY: 1.35,
        phase: i * 1.4 + 0.8
      };
      this.powerUpPools.shield.push(shSlot);
      this.allPowerUps.push(shSlot);

      // --- Super Jump ---
      const sjGroup = new THREE.Group();
      const sjBody = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const boot = new THREE.Group();
        boot.position.set(side * 0.19, side < 0 ? 0.05 : -0.05, 0);
        boot.rotation.x = -0.2;
        const shoe = new THREE.Mesh(bootUpperGeo, bootGoldMat);
        boot.add(shoe);
        const collar = new THREE.Mesh(bootCollarGeo, side < 0 ? bootBlueMat : bootGranaMat);
        collar.position.set(0, 0.12, 0.07);
        boot.add(collar);
        const wing = new THREE.Mesh(bootWingGeo, side < 0 ? bootBlueMat : bootGranaMat);
        wing.position.set(side * 0.16, 0.14, 0.06);
        wing.rotation.z = side * 0.35;
        boot.add(wing);
        sjBody.add(boot);
      }
      sjGroup.add(sjBody);

      const sjAura = new THREE.Mesh(auraGeo, superJumpAuraMat);
      sjAura.rotation.x = 0.5;
      sjGroup.add(sjAura);
      sjGroup.visible = false;
      this.group.add(sjGroup);

      const sjSlot: PooledPowerUp = {
        type: 'superjump',
        group: sjGroup,
        spinTarget: sjBody,
        auraRing: sjAura,
        active: false,
        baseY: 1.35,
        phase: i * 1.4 + 1.6
      };
      this.powerUpPools.superjump.push(sjSlot);
      this.allPowerUps.push(sjSlot);

      // --- Jetpack ---
      const jpGroup = new THREE.Group();
      const jpBody = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const tank = new THREE.Mesh(jpTankGeo, side < 0 ? jpBlueMat : jpGranaMat);
        tank.position.set(side * 0.15, 0, 0);
        jpBody.add(tank);
        const nose = new THREE.Mesh(jpNoseGeo, shieldGoldMat);
        nose.position.set(side * 0.15, 0.34, 0);
        jpBody.add(nose);
        const flame = new THREE.Mesh(jpFlameGeo, jpFlameMat);
        flame.position.set(side * 0.15, -0.35, 0);
        jpBody.add(flame);
      }
      const jpStrap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.09), shieldGoldMat);
      jpBody.add(jpStrap);
      jpBody.rotation.z = -0.18;
      jpGroup.add(jpBody);

      const jpAura = new THREE.Mesh(auraGeo, jetpackAuraMat);
      jpAura.rotation.x = -0.5;
      jpGroup.add(jpAura);
      jpGroup.visible = false;
      this.group.add(jpGroup);

      const jpSlot: PooledPowerUp = {
        type: 'jetpack',
        group: jpGroup,
        spinTarget: jpBody,
        auraRing: jpAura,
        active: false,
        baseY: 1.4,
        phase: i * 1.4 + 2.4
      };
      this.powerUpPools.jetpack.push(jpSlot);
      this.allPowerUps.push(jpSlot);
    }
  }

  private acquireCoin(): PooledCoin | null {
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) {
        this.pool[i].active = true;
        this.pool[i].mesh.visible = true;
        return this.pool[i];
      }
    }
    return null;
  }

  private acquireSpecial(type: SpecialCollectibleType): PooledSpecial | null {
    const bucket = this.specialPools[type];
    for (let i = 0; i < bucket.length; i++) {
      if (!bucket[i].active) {
        bucket[i].active = true;
        bucket[i].group.visible = true;
        return bucket[i];
      }
    }
    return null;
  }

  private acquirePowerUp(type: PowerUpType): PooledPowerUp | null {
    const bucket = this.powerUpPools[type];
    for (let i = 0; i < bucket.length; i++) {
      if (!bucket[i].active) {
        bucket[i].active = true;
        bucket[i].group.visible = true;
        return bucket[i];
      }
    }
    return null;
  }

  private nextSpecialType(patternType: CoinSpawnPattern['type']): SpecialCollectibleType {
    const candidate = SPECIAL_ORDER[this.specialCycleCursor % SPECIAL_ORDER.length];
    this.specialCycleCursor++;
    // Slightly favor sports balls on jump arcs & train roofs while preserving full rotation
    if (patternType === 'arc' && candidate === 'burger') {
      return 'volleyball';
    }
    return candidate;
  }

  private nextPowerUpType(): PowerUpType {
    const candidate = POWERUP_ORDER[this.powerUpCycleCursor % POWERUP_ORDER.length];
    this.powerUpCycleCursor++;
    return candidate;
  }

  /**
   * Generates a high-altitude aerial coin rain of coins and sports balls at Jetpack
   * flight altitude (y ~ 7.05) directly ahead of the flying runner.
   */
  public spawnJetpackWave(lane: -1 | 0 | 1, zStart: number, count = 10, spacing = 2.1): void {
    const aerialY = 7.05;
    const midIndex = Math.floor(count / 2);
    const lanes: readonly (-1 | 0 | 1)[] =
      lane === 0 ? [-1, 0, 1] : [lane, 0];

    for (let l = 0; l < lanes.length; l++) {
      const lx = lanes[l] * LANE_WIDTH;
      const isPrimary = lanes[l] === lane;
      for (let c = 0; c < count; c++) {
        const z = zStart - c * spacing;
        if (isPrimary && c === midIndex) {
          const ballType: SpecialCollectibleType =
            this.specialCycleCursor % 2 === 0 ? 'football' : 'volleyball';
          this.specialCycleCursor++;
          const special = this.acquireSpecial(ballType);
          if (special) {
            special.baseY = aerialY + 0.1;
            special.phase = c * 0.6;
            special.group.position.set(lx, special.baseY, z);
            special.spinTarget.rotation.y = special.phase;
            continue;
          }
        }

        const coin = this.acquireCoin();
        if (!coin) break;
        coin.baseY = aerialY;
        coin.phase = c * 0.4 + l * 0.5;
        coin.mesh.position.set(lx, aerialY, z);
        coin.mesh.rotation.y = coin.phase;
      }
    }
  }

  /**
   * Spawns an immediate 3-lane parallel coin rain directly ahead of the player
   * when Fever Kaka's erupts, so the screen instantly fills with shimmering rewards.
   */
  public spawnFeverRain(startZ = -22, count = 10, spacing = 1.85): void {
    const lanes: readonly (-1 | 0 | 1)[] = [-1, 0, 1];
    for (let l = 0; l < lanes.length; l++) {
      const x = lanes[l] * LANE_WIDTH;
      for (let c = 0; c < count; c++) {
        const z = startZ - c * spacing;
        if (c === count - 1 && l === 1) {
          const sType = this.nextSpecialType('line');
          const special = this.acquireSpecial(sType);
          if (special) {
            special.baseY = 1.24;
            special.phase = c * 0.4;
            special.group.position.set(x, special.baseY, z);
            special.spinTarget.rotation.y = special.phase;
            continue;
          }
        }

        const coin = this.acquireCoin();
        if (!coin) return;
        coin.baseY = 1.15;
        coin.phase = c * 0.42 + l * 0.6;
        coin.mesh.position.set(x, coin.baseY, z);
        coin.mesh.rotation.y = coin.phase;
      }
    }
  }

  public syncSpawns(
    patterns: readonly CoinSpawnPattern[],
    currentDistance = 0,
    options?: CoinSyncOptions
  ): void {
    let spawnedPowerUpThisPass = false;
    let spawnedJackpotThisPass = false;
    const parallelRain = Boolean(options?.feverActive || options?.magnetActive);

    for (let i = 0; i < patterns.length; i++) {
      const pat = patterns[i];
      if (this.spawnedPatternIds.has(pat.id)) continue;
      this.spawnedPatternIds.add(pat.id);
      this.patternCounter++;

      const x = pat.lane * LANE_WIDTH;

      // Double coin density: long rows of 8–12 consecutive coins on lines, 7–8 on roofs
      let count = pat.count;
      let spacing = pat.spacing;
      if (pat.type === 'line') {
        count = 8 + ((pat.id * 3 + this.patternCounter) % 5); // 8..12 coins
        spacing = Math.min(pat.spacing, 1.85);
      } else if (pat.type === 'train_roof') {
        count = Math.max(pat.count, 7);
        spacing = Math.min(pat.spacing, 1.65);
      }
      const denom = Math.max(1, count - 1);

      // Spawn a 3D Power-Up every ~105-155m in a guaranteed safe lane/roof position
      let powerUpIndex = -1;
      if (
        !spawnedPowerUpThisPass &&
        currentDistance >= this.nextPowerUpDistance &&
        (pat.type === 'line' || pat.type === 'train_roof') &&
        count >= 3 &&
        pat.startZ < -32
      ) {
        powerUpIndex = Math.floor(count / 2);
        spawnedPowerUpThisPass = true;
        this.nextPowerUpDistance = currentDistance + 105 + Math.random() * 50;
      }

      // Spawn a Kaka's Surprise Box (Jackpot +25) every ~75-110m on a safe lane/roof
      let jackpotIndex = -1;
      if (
        powerUpIndex === -1 &&
        !spawnedJackpotThisPass &&
        currentDistance >= this.nextJackpotDistance &&
        (pat.type === 'line' || pat.type === 'train_roof') &&
        count >= 4 &&
        pat.startZ < -30
      ) {
        jackpotIndex = Math.floor(count / 2);
        spawnedJackpotThisPass = true;
        this.nextJackpotDistance = currentDistance + 75 + Math.random() * 35;
      }

      // High-frequency 3D special collectibles (Pizza +5, Burger +5, Barça +10, Voley +10)
      let specialIndex = -1;
      let secondSpecialIndex = -1;
      if (powerUpIndex === -1 && jackpotIndex === -1) {
        if (pat.type === 'arc' && count >= 3) {
          specialIndex = Math.floor(count / 2);
        } else if (pat.type === 'train_roof' && count >= 3) {
          specialIndex = Math.floor(count / 2);
        } else if (pat.type === 'line' && count >= 4) {
          specialIndex = Math.floor(count * 0.45);
          if (count >= 10 && this.patternCounter % 2 === 0) {
            secondSpecialIndex = count - 1;
          }
        }
      } else if (pat.type === 'line' && count >= 9) {
        // Still reward a pizza/burger/ball at the tail of a long row with a powerup/jackpot
        secondSpecialIndex = count - 1;
      }

      for (let c = 0; c < count; c++) {
        const z = pat.startZ - c * spacing;
        let y = pat.baseY;
        if (pat.type === 'arc' && pat.arcPeakY !== undefined) {
          const t = c / denom;
          const arc = 4 * t * (1 - t);
          y = pat.baseY + arc * (pat.arcPeakY - pat.baseY);
        }

        if (c === powerUpIndex) {
          const pType = this.nextPowerUpType();
          const pu = this.acquirePowerUp(pType);
          if (pu) {
            pu.baseY = y + 0.25;
            pu.phase = c * 0.5 + pat.id * 0.4;
            pu.group.position.set(x, pu.baseY, z);
            pu.spinTarget.rotation.y = pu.phase;
            continue;
          }
        }

        if (c === jackpotIndex) {
          const jackpot = this.acquireSpecial('jackpot');
          if (jackpot) {
            jackpot.baseY = y + 0.28;
            jackpot.phase = c * 0.5 + pat.id * 0.4;
            jackpot.group.position.set(x, jackpot.baseY, z);
            jackpot.spinTarget.rotation.y = jackpot.phase;
            continue;
          }
        }

        if (c === specialIndex || c === secondSpecialIndex) {
          const sType = this.nextSpecialType(pat.type);
          const special = this.acquireSpecial(sType);
          if (special) {
            special.baseY = y + 0.14;
            special.phase = c * 0.5 + pat.id * 0.3;
            special.group.position.set(x, special.baseY, z);
            special.spinTarget.rotation.y = special.phase;
            continue;
          }
        }

        const coin = this.acquireCoin();
        if (!coin) break;

        coin.baseY = y;
        coin.phase = c * 0.5 + pat.id * 0.2;
        coin.mesh.position.set(x, y, z);
        coin.mesh.rotation.y = coin.phase;
      }

      // Parallel 2 or 3 lane coin rain during Fever x2 or Magnet
      if (parallelRain && (pat.type === 'line' || pat.type === 'train_roof')) {
        const allLanes: readonly (-1 | 0 | 1)[] = [-1, 0, 1];
        const extraLanes = allLanes.filter((l) => l !== pat.lane);
        const wantAllThree =
          Boolean(options?.feverActive && options?.magnetActive) ||
          this.patternCounter % 2 === 0;
        const lanesToFill = wantAllThree ? extraLanes : [extraLanes[this.patternCounter % extraLanes.length]];
        const parallelCount = Math.min(count, 10);

        for (let el = 0; el < lanesToFill.length; el++) {
          const ex = lanesToFill[el] * LANE_WIDTH;
          for (let c = 0; c < parallelCount; c++) {
            const coin = this.acquireCoin();
            if (!coin) break;
            const z = pat.startZ - c * spacing;
            coin.baseY = pat.baseY;
            coin.phase = c * 0.45 + pat.id * 0.25 + el * 0.7;
            coin.mesh.position.set(ex, pat.baseY, z);
            coin.mesh.rotation.y = coin.phase;
          }
        }
      }
    }

    // Prevent unbounded growth of tracked pattern IDs during very long runs
    if (this.spawnedPatternIds.size > 400) {
      const activeIds = new Set<number>();
      for (let i = 0; i < patterns.length; i++) {
        activeIds.add(patterns[i].id);
      }
      for (const id of this.spawnedPatternIds) {
        if (!activeIds.has(id)) {
          this.spawnedPatternIds.delete(id);
        }
      }
    }
  }

  public update(
    dt: number,
    speed: number,
    playerCenter: THREE.Vector3,
    options?: CoinUpdateOptions
  ): void {
    this.elapsed += dt;
    const dz = speed * dt;
    const px = playerCenter.x;
    const py = playerCenter.y;
    const pz = playerCenter.z;

    const magnetActive = Boolean(options?.magnetActive);
    const radiusMul = options?.magnetRadiusMultiplier ?? 1.0;

    const coinMagnetR = (magnetActive ? POWERUP_MAGNET_RADIUS : MAGNET_RADIUS) * radiusMul;
    const coinMagnetRSq = coinMagnetR * coinMagnetR;
    const specialMagnetR = (magnetActive ? POWERUP_MAGNET_RADIUS : SPECIAL_MAGNET_RADIUS) * radiusMul;
    const specialMagnetRSq = specialMagnetR * specialMagnetR;
    const pullSpeed = magnetActive ? ACTIVE_MAGNET_SPEED : MAGNET_SPEED;

    // Update standard golden coins (+1)
    for (let i = 0; i < this.pool.length; i++) {
      const coin = this.pool[i];
      if (!coin.active) continue;

      const pos = coin.mesh.position;
      pos.z += dz;

      coin.mesh.rotation.y += ROTATION_SPEED * dt;
      const bob = Math.sin(this.elapsed * 4.5 + coin.phase) * 0.08;

      const dx = px - pos.x;
      const dy = py - pos.y;
      const dzToPlayer = pz - pos.z;
      const distSq = dx * dx + dy * dy + dzToPlayer * dzToPlayer;

      if (distSq < COLLECT_RADIUS_SQ) {
        this.collectPos.copy(pos);
        coin.active = false;
        coin.mesh.visible = false;
        this.onCollect(1, undefined, 'coin', this.collectPos);
        continue;
      }

      if (distSq < coinMagnetRSq) {
        const invDist = 1 / Math.max(0.001, Math.sqrt(distSq));
        const step = Math.min(1, pullSpeed * dt * invDist);
        pos.x += dx * step;
        pos.y += dy * step;
        pos.z += dzToPlayer * step;
      } else {
        pos.y = coin.baseY + bob;
      }

      if (pos.z > RECYCLE_Z) {
        coin.active = false;
        coin.mesh.visible = false;
      }
    }

    // Update special 3D collectibles (Pizza, Burger, Football, Volleyball, Jackpot)
    for (let i = 0; i < this.allSpecials.length; i++) {
      const item = this.allSpecials[i];
      if (!item.active) continue;

      const pos = item.group.position;
      pos.z += dz;

      // Smooth spin + gentle vertical bobbing
      if (item.type === 'jackpot') {
        item.spinTarget.rotation.y += 2.9 * dt;
        item.spinTarget.rotation.x += 1.15 * dt;
        if (item.haloRing) {
          item.haloRing.rotation.y -= 3.4 * dt;
          item.haloRing.rotation.z += 1.9 * dt;
        }
      } else {
        item.spinTarget.rotation.y += ROTATION_SPEED * 0.72 * dt;
        if (item.type === 'football' || item.type === 'volleyball') {
          item.spinTarget.rotation.x += 1.45 * dt;
        }
        if (item.haloRing) {
          item.haloRing.rotation.y -= 2.4 * dt;
          item.haloRing.rotation.z += 0.9 * dt;
        }
      }

      const bob = Math.sin(this.elapsed * 3.8 + item.phase) * 0.12;

      const dx = px - pos.x;
      const dy = py - pos.y;
      const dzToPlayer = pz - pos.z;
      const distSq = dx * dx + dy * dy + dzToPlayer * dzToPlayer;

      if (distSq < SPECIAL_COLLECT_RADIUS_SQ) {
        this.collectPos.copy(pos);
        item.active = false;
        item.group.visible = false;
        this.onCollect(item.points, item.label, item.type, this.collectPos);
        continue;
      }

      if (distSq < specialMagnetRSq) {
        const invDist = 1 / Math.max(0.001, Math.sqrt(distSq));
        const step = Math.min(1, pullSpeed * 1.1 * dt * invDist);
        pos.x += dx * step;
        pos.y += dy * step;
        pos.z += dzToPlayer * step;
      } else {
        pos.y = item.baseY + bob;
      }

      if (pos.z > RECYCLE_Z) {
        item.active = false;
        item.group.visible = false;
      }
    }

    // Update 4 active 3D Power-Ups
    for (let i = 0; i < this.allPowerUps.length; i++) {
      const pu = this.allPowerUps[i];
      if (!pu.active) continue;

      const pos = pu.group.position;
      pos.z += dz;

      pu.spinTarget.rotation.y += 2.6 * dt;
      pu.auraRing.rotation.z += 2.8 * dt;
      pu.auraRing.rotation.y -= 1.8 * dt;
      pos.y = pu.baseY + Math.sin(this.elapsed * 4.2 + pu.phase) * 0.14;

      const dx = px - pos.x;
      const dy = py - pos.y;
      const dzToPlayer = pz - pos.z;
      const distSq = dx * dx + dy * dy + dzToPlayer * dzToPlayer;

      if (distSq < POWERUP_COLLECT_RADIUS_SQ) {
        this.collectPos.copy(pos);
        pu.active = false;
        pu.group.visible = false;
        this.onPowerUp?.(pu.type, this.collectPos);
        continue;
      }

      if (pos.z > RECYCLE_Z) {
        pu.active = false;
        pu.group.visible = false;
      }
    }
  }

  public reset(): void {
    this.elapsed = 0;
    this.patternCounter = 0;
    this.specialCycleCursor = 0;
    this.powerUpCycleCursor = 0;
    this.nextPowerUpDistance = 100;
    this.nextJackpotDistance = 65;
    this.spawnedPatternIds.clear();
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.allSpecials.length; i++) {
      this.allSpecials[i].active = false;
      this.allSpecials[i].group.visible = false;
    }
    for (let i = 0; i < this.allPowerUps.length; i++) {
      this.allPowerUps[i].active = false;
      this.allPowerUps[i].group.visible = false;
    }
  }
}
