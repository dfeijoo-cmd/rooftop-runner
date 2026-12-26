import * as THREE from 'three';
import { LANE_WIDTH } from './Player';
import { TextureFactory } from './TextureFactory';
import type { CoinSpawnPattern } from './TrackManager';

export type SpecialCollectibleType = 'pizza' | 'burger' | 'football' | 'volleyball';
export type CollectibleType = 'coin' | SpecialCollectibleType;

export type OnCollectCallback = (
  points: number,
  label?: string,
  type?: CollectibleType
) => void;

const COIN_POOL_SIZE = 150;
const SPECIAL_PER_TYPE = 6;
const RECYCLE_Z = 18;
const MAGNET_RADIUS = 1.85;
const MAGNET_RADIUS_SQ = MAGNET_RADIUS * MAGNET_RADIUS;
const SPECIAL_MAGNET_RADIUS = 2.25;
const SPECIAL_MAGNET_RADIUS_SQ = SPECIAL_MAGNET_RADIUS * SPECIAL_MAGNET_RADIUS;
const COLLECT_RADIUS = 1.12;
const COLLECT_RADIUS_SQ = COLLECT_RADIUS * COLLECT_RADIUS;
const SPECIAL_COLLECT_RADIUS = 1.25;
const SPECIAL_COLLECT_RADIUS_SQ = SPECIAL_COLLECT_RADIUS * SPECIAL_COLLECT_RADIUS;
const MAGNET_SPEED = 14.5;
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

const SPECIAL_ORDER: readonly SpecialCollectibleType[] = [
  'pizza',
  'football',
  'burger',
  'volleyball'
];

export class CoinManager {
  public readonly group = new THREE.Group();

  private readonly textures: TextureFactory;
  private readonly pool: PooledCoin[] = [];
  private readonly specialPools: Record<SpecialCollectibleType, PooledSpecial[]> = {
    pizza: [],
    burger: [],
    football: [],
    volleyball: []
  };
  private readonly allSpecials: PooledSpecial[] = [];
  private readonly spawnedPatternIds = new Set<number>();
  private readonly onCollect: OnCollectCallback;
  private elapsed = 0;
  private patternCounter = 0;
  private specialCycleCursor = 0;

  constructor(onCollect: OnCollectCallback, textures?: TextureFactory) {
    this.onCollect = onCollect;
    this.textures = textures ?? new TextureFactory(4);

    // --- 1. Standard Golden Coin Pool (+1) ---
    const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.11, 16);
    coinGeo.rotateX(Math.PI / 2);

    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.36,
      metalness: 0.86,
      roughness: 0.22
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

  private nextSpecialType(patternType: CoinSpawnPattern['type']): SpecialCollectibleType {
    const candidate = SPECIAL_ORDER[this.specialCycleCursor % SPECIAL_ORDER.length];
    this.specialCycleCursor++;
    // Slightly favor sports balls on jump arcs & train roofs while preserving full rotation
    if (patternType === 'arc' && candidate === 'burger') {
      return 'volleyball';
    }
    return candidate;
  }

  public syncSpawns(patterns: readonly CoinSpawnPattern[]): void {
    for (let i = 0; i < patterns.length; i++) {
      const pat = patterns[i];
      if (this.spawnedPatternIds.has(pat.id)) continue;
      this.spawnedPatternIds.add(pat.id);
      this.patternCounter++;

      const x = pat.lane * LANE_WIDTH;
      const count = pat.count;
      const denom = Math.max(1, count - 1);

      // Periodically place a 3D special collectible (Pizza, Burger, Football, Volleyball)
      // on jump arc peaks, train rooftops, and select lane lines
      let specialIndex = -1;
      if (pat.type === 'arc' && count >= 3) {
        specialIndex = Math.floor(count / 2); // peak of jump arc!
      } else if (pat.type === 'train_roof' && this.patternCounter % 2 === 0 && count >= 3) {
        specialIndex = Math.floor(count / 2);
      } else if (pat.type === 'line' && this.patternCounter % 2 === 1 && count >= 4) {
        specialIndex = count - 1;
      }

      for (let c = 0; c < count; c++) {
        const z = pat.startZ - c * pat.spacing;
        let y = pat.baseY;
        if (pat.type === 'arc' && pat.arcPeakY !== undefined) {
          const t = c / denom;
          const arc = 4 * t * (1 - t);
          y = pat.baseY + arc * (pat.arcPeakY - pat.baseY);
        }

        if (c === specialIndex) {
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

  public update(dt: number, speed: number, playerCenter: THREE.Vector3): void {
    this.elapsed += dt;
    const dz = speed * dt;
    const px = playerCenter.x;
    const py = playerCenter.y;
    const pz = playerCenter.z;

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
        coin.active = false;
        coin.mesh.visible = false;
        this.onCollect(1, undefined, 'coin');
        continue;
      }

      if (distSq < MAGNET_RADIUS_SQ) {
        const invDist = 1 / Math.max(0.001, Math.sqrt(distSq));
        const step = Math.min(1, MAGNET_SPEED * dt * invDist);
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

    // Update special 3D collectibles (Pizza, Burger, Football, Volleyball)
    for (let i = 0; i < this.allSpecials.length; i++) {
      const item = this.allSpecials[i];
      if (!item.active) continue;

      const pos = item.group.position;
      pos.z += dz;

      // Smooth spin + gentle vertical bobbing
      item.spinTarget.rotation.y += (ROTATION_SPEED * 0.72) * dt;
      if (item.type === 'football' || item.type === 'volleyball') {
        item.spinTarget.rotation.x += 1.45 * dt;
      }
      if (item.haloRing) {
        item.haloRing.rotation.y -= 2.4 * dt;
        item.haloRing.rotation.z += 0.9 * dt;
      }

      const bob = Math.sin(this.elapsed * 3.8 + item.phase) * 0.12;

      const dx = px - pos.x;
      const dy = py - pos.y;
      const dzToPlayer = pz - pos.z;
      const distSq = dx * dx + dy * dy + dzToPlayer * dzToPlayer;

      if (distSq < SPECIAL_COLLECT_RADIUS_SQ) {
        item.active = false;
        item.group.visible = false;
        this.onCollect(item.points, item.label, item.type);
        continue;
      }

      if (distSq < SPECIAL_MAGNET_RADIUS_SQ) {
        const invDist = 1 / Math.max(0.001, Math.sqrt(distSq));
        const step = Math.min(1, MAGNET_SPEED * 1.15 * dt * invDist);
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
  }

  public reset(): void {
    this.elapsed = 0;
    this.patternCounter = 0;
    this.specialCycleCursor = 0;
    this.spawnedPatternIds.clear();
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.allSpecials.length; i++) {
      this.allSpecials[i].active = false;
      this.allSpecials[i].group.visible = false;
    }
  }
}
