import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MixamoRunnerAssets } from './AssetLoader';
import { TextureFactory } from './TextureFactory';

export const LANE_WIDTH = 2.6;
export const JETPACK_FLIGHT_Y = 6.2;
export type LaneIndex = -1 | 0 | 1;

export type KakaCharacterId = 'kito' | 'carlos' | 'miguel' | 'joaquin' | 'cartes';

export const STORAGE_CHARACTER_KEY = 'rooftop_runner_character';

export interface KakaCharacterProfile {
  readonly id: KakaCharacterId;
  readonly name: string;
  readonly number: string;
  readonly style: KakaCharacterId;
  readonly primaryColor: number;
  readonly sleeveColor: number;
  readonly hoodColor: number;
  readonly trimColor: number;
  readonly sneakerAccent: number;
  readonly chipAccent: string;
  readonly passive: string;
  readonly cheerPhrase: string;
  readonly magnetMultiplier: number;
  readonly feverChargeMultiplier: number;
  readonly laneAgilityMultiplier: number;
  readonly jumpMultiplier: number;
  readonly startsWithShield: boolean;
  readonly footballBonusMultiplier: number;
  readonly volleyballBonusMultiplier: number;
  readonly snackBonusMultiplier: number;
}

export const KAKAS_ROSTER: readonly KakaCharacterProfile[] = [
  {
    id: 'kito',
    name: 'KITO',
    number: '10',
    style: 'kito',
    primaryColor: 0xb51422,
    sleeveColor: 0xb51422,
    hoodColor: 0x9c101d,
    trimColor: 0xedbb00,
    sneakerAccent: 0xa50044,
    chipAccent: '#c41828',
    passive: 'Imán +35% y Fiebre más rápida',
    cheerPhrase: '¡VAMOS KITO!',
    magnetMultiplier: 1.35,
    feverChargeMultiplier: 1.35,
    laneAgilityMultiplier: 1.0,
    jumpMultiplier: 1.0,
    startsWithShield: false,
    footballBonusMultiplier: 1.0,
    volleyballBonusMultiplier: 1.0,
    snackBonusMultiplier: 1.0
  },
  {
    id: 'carlos',
    name: 'CARLOS',
    number: '7',
    style: 'carlos',
    primaryColor: 0x004d98,
    sleeveColor: 0x00468c,
    hoodColor: 0x0c2244,
    trimColor: 0xedbb00,
    sneakerAccent: 0x004d98,
    chipAccent: '#004d98',
    passive: 'Cambio de carril ultra ágil y +50% en balones Barça',
    cheerPhrase: '¡GOLAZO CARLOS!',
    magnetMultiplier: 1.0,
    feverChargeMultiplier: 1.0,
    laneAgilityMultiplier: 1.55,
    jumpMultiplier: 1.0,
    startsWithShield: false,
    footballBonusMultiplier: 1.5,
    volleyballBonusMultiplier: 1.0,
    snackBonusMultiplier: 1.0
  },
  {
    id: 'miguel',
    name: 'MIGUEL',
    number: '9',
    style: 'miguel',
    primaryColor: 0xc41820,
    sleeveColor: 0x004d98,
    hoodColor: 0xad141c,
    trimColor: 0xedbb00,
    sneakerAccent: 0xd9a614,
    chipAccent: '#d62424',
    passive: 'Empieza cada carrera con 1 Escudo activo',
    cheerPhrase: '¡MURO MIGUEL!',
    magnetMultiplier: 1.0,
    feverChargeMultiplier: 1.0,
    laneAgilityMultiplier: 1.0,
    jumpMultiplier: 1.0,
    startsWithShield: true,
    footballBonusMultiplier: 1.0,
    volleyballBonusMultiplier: 1.0,
    snackBonusMultiplier: 1.0
  },
  {
    id: 'joaquin',
    name: 'JOAQUIN',
    number: '8',
    style: 'joaquin',
    primaryColor: 0x0e2447,
    sleeveColor: 0x0e2447,
    hoodColor: 0x8f0b3c,
    trimColor: 0xf5c418,
    sneakerAccent: 0xa50044,
    chipAccent: '#17386b',
    passive: 'Salto más alto y +50% en balones de Voley',
    cheerPhrase: '¡REMATE JOAQUIN!',
    magnetMultiplier: 1.0,
    feverChargeMultiplier: 1.0,
    laneAgilityMultiplier: 1.0,
    jumpMultiplier: 1.12,
    startsWithShield: false,
    footballBonusMultiplier: 1.0,
    volleyballBonusMultiplier: 1.5,
    snackBonusMultiplier: 1.0
  },
  {
    id: 'cartes',
    name: 'CARTES',
    number: '11',
    style: 'cartes',
    primaryColor: 0x7a0c34,
    sleeveColor: 0x700a30,
    hoodColor: 0x181c24,
    trimColor: 0xedbb00,
    sneakerAccent: 0x004d98,
    chipAccent: '#8c0f3c',
    passive: 'Pizzas y Burgers valen el doble (+10)',
    cheerPhrase: '¡BANQUETE CARTES!',
    magnetMultiplier: 1.0,
    feverChargeMultiplier: 1.0,
    laneAgilityMultiplier: 1.0,
    jumpMultiplier: 1.0,
    startsWithShield: false,
    footballBonusMultiplier: 1.0,
    volleyballBonusMultiplier: 1.0,
    snackBonusMultiplier: 2.0
  }
] as const;

export function resolveCharacterId(raw: string | null | undefined): KakaCharacterId {
  const normalized = (raw ?? '').trim().toLowerCase();
  const match = KAKAS_ROSTER.find((c) => c.id === normalized);
  return match ? match.id : 'kito';
}

export function getCharacterProfile(id: string): KakaCharacterProfile {
  const resolved = resolveCharacterId(id);
  return KAKAS_ROSTER.find((c) => c.id === resolved) ?? KAKAS_ROSTER[0];
}

interface KakaFbxSkinConfig {
  readonly tintHex: number;
  readonly accentHex: number;
  readonly bodyTintStrength: number;
  readonly gearTintStrength: number;
  readonly scaleXZ: number;
  readonly scaleY: number;
}

const KAKA_FBX_SKINS: Readonly<Record<KakaCharacterId, KakaFbxSkinConfig>> = {
  kito: {
    tintHex: 0x5a8fe0,
    accentHex: 0xedbb00,
    bodyTintStrength: 0.34,
    gearTintStrength: 0.78,
    scaleXZ: 1.0,
    scaleY: 1.0
  },
  carlos: {
    tintHex: 0xe84a4a,
    accentHex: 0xa50044,
    bodyTintStrength: 0.36,
    gearTintStrength: 0.8,
    scaleXZ: 0.98,
    scaleY: 1.02
  },
  miguel: {
    tintHex: 0xd4527a,
    accentHex: 0x004d98,
    bodyTintStrength: 0.36,
    gearTintStrength: 0.8,
    scaleXZ: 1.03,
    scaleY: 1.01
  },
  joaquin: {
    tintHex: 0x66b8e8,
    accentHex: 0xf5c418,
    bodyTintStrength: 0.34,
    gearTintStrength: 0.78,
    scaleXZ: 0.99,
    scaleY: 1.03
  },
  cartes: {
    tintHex: 0x7a7e88,
    accentHex: 0xedbb00,
    bodyTintStrength: 0.4,
    gearTintStrength: 0.82,
    scaleXZ: 1.03,
    scaleY: 0.98
  }
};

export interface PlayerBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const GRAVITY = 36;
const JUMP_VELOCITY = 14.8;
const SUPER_JUMP_MULTIPLIER = 1.38;
const FAST_FALL_VELOCITY = -25;
const SLIDE_DURATION = 0.62;
const LANE_STIFFNESS = 16;

interface ArticulatedArm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
}

interface ArticulatedLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function hasRenderableMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found = true;
    }
  });
  return found;
}

function normalizeMixamoBoneKey(rawName: string): string {
  return rawName
    .replace(/^.*[:/]/, '')
    .replace(/^mixamorig\d*_?/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

function buildMixamoBoneMap(root: THREE.Object3D): Map<string, string> {
  const map = new Map<string, string>();
  root.traverse((obj) => {
    if (!obj.name) return;
    if ((obj as THREE.Bone).isBone || obj.type === 'Bone' || /mixamorig|hips|spine/i.test(obj.name)) {
      const key = normalizeMixamoBoneKey(obj.name);
      if (key && !map.has(key)) {
        map.set(key, obj.name);
      }
    }
  });
  return map;
}

type FbxMaterialRole = 'skip' | 'gear' | 'body';

interface FbxMaterialEntry {
  readonly material: THREE.MeshStandardMaterial;
  readonly baseColor: THREE.Color;
  readonly role: FbxMaterialRole;
}

function isFbxHairOrAlphaMaterial(
  materialName: string,
  meshName: string,
  hasAlphaMap: boolean,
  isTransparent: boolean
): boolean {
  const combined = `${meshName} ${materialName}`.toLowerCase();
  if (/(hair|cabello|pelo|eyelash|brow)/.test(combined)) {
    return true;
  }
  return hasAlphaMap || isTransparent;
}

function classifyFbxMaterialRole(
  materialName: string,
  meshName: string,
  isHairOrAlpha = false
): FbxMaterialRole {
  if (isHairOrAlpha) {
    return 'skip';
  }
  const combined = `${meshName} ${materialName}`.toLowerCase();
  if (
    /(hair|cabello|pelo|eyelash|eye\b|eyes|teeth|tongue|mouth|cornea|iris|brow|skin|piel|face|rostro|head\b|cabeza)/.test(
      combined
    )
  ) {
    return 'skip';
  }
  if (
    /body1|cloth|shirt|jersey|jacket|hoodie|top|torso|pant|short|outfit|shoe|sneaker|boot|cap|hat|gear/.test(
      combined
    )
  ) {
    return 'gear';
  }
  return 'body';
}

function findMixamoBoneByKeys(
  root: THREE.Object3D,
  keys: readonly string[]
): THREE.Object3D | null {
  const candidates = new Map<string, THREE.Object3D>();
  root.traverse((obj) => {
    if (!obj.name) return;
    const key = normalizeMixamoBoneKey(obj.name);
    if (keys.includes(key) && !candidates.has(key)) {
      candidates.set(key, obj);
    }
  });
  for (const k of keys) {
    const found = candidates.get(k);
    if (found) return found;
  }
  return null;
}

function findMixamoBackBone(root: THREE.Object3D): THREE.Object3D | null {
  return findMixamoBoneByKeys(root, ['spine2', 'spine1', 'spine']);
}

function attachAccessoryToBone(
  bone: THREE.Object3D | null,
  fallbackRoot: THREE.Object3D,
  accessory: THREE.Object3D,
  worldOffset: THREE.Vector3,
  fallbackWorldPos: THREE.Vector3,
  worldQuat?: THREE.Quaternion
): void {
  accessory.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
      child.frustumCulled = false;
    }
  });

  if (bone) {
    bone.updateWorldMatrix(true, false);
    const boneWorldPos = new THREE.Vector3();
    const boneWorldQuat = new THREE.Quaternion();
    const boneWorldScale = new THREE.Vector3();
    bone.matrixWorld.decompose(boneWorldPos, boneWorldQuat, boneWorldScale);

    const targetLocalPos = boneWorldPos.clone().add(worldOffset);
    bone.worldToLocal(targetLocalPos);

    accessory.position.copy(targetLocalPos);
    accessory.quaternion.copy(boneWorldQuat).invert();
    if (worldQuat) {
      accessory.quaternion.multiply(worldQuat);
    }
    accessory.scale.set(
      1 / Math.max(Math.abs(boneWorldScale.x), 0.0001),
      1 / Math.max(Math.abs(boneWorldScale.y), 0.0001),
      1 / Math.max(Math.abs(boneWorldScale.z), 0.0001)
    );
    bone.add(accessory);
  } else {
    accessory.position.copy(fallbackWorldPos);
    if (worldQuat) {
      accessory.quaternion.copy(worldQuat);
    }
    fallbackRoot.add(accessory);
  }
}

function buildHeadbandAccessory(
  mainColor: number,
  topStripeColor: number,
  bottomStripeColor: number,
  tailColor: number
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kaka_headband';

  const bandContainer = new THREE.Group();
  bandContainer.rotation.x = -0.14;
  group.add(bandContainer);

  const mainMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    roughness: 0.78,
    metalness: 0.06,
    envMapIntensity: 0.35
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: topStripeColor,
    roughness: 0.76,
    metalness: 0.08,
    envMapIntensity: 0.35
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: bottomStripeColor,
    roughness: 0.76,
    metalness: 0.08,
    envMapIntensity: 0.35
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: tailColor,
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.3
  });

  // Elliptical rings fitted around Ch06's skull (~0.107m X half-width, ~0.104m Z half-depth)
  const addBandRing = (radius: number, tube: number, y: number, mat: THREE.Material) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 28), mat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.04, 1.07, 1.0);
    ring.position.set(0, y, 0);
    bandContainer.add(ring);
  };

  addBandRing(0.111, 0.015, 0, mainMat);
  addBandRing(0.11, 0.0085, 0.014, topMat);
  addBandRing(0.11, 0.0085, -0.014, bottomMat);

  // Knot + trailing ribbons on +Z (rear facing chase camera)
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), tailMat);
  knot.scale.set(1.25, 0.9, 0.8);
  knot.position.set(0, -0.002, 0.122);
  bandContainer.add(knot);

  for (const side of [-1, 1] as const) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.075, 0.008), side < 0 ? tailMat : bottomMat);
    tail.position.set(side * 0.017, -0.036, 0.132);
    tail.rotation.x = 0.35;
    tail.rotation.z = side * 0.24;
    bandContainer.add(tail);
  }

  return group;
}

function buildCarlosSunglasses(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kaka_carlos_sunglasses';

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x11141a,
    roughness: 0.32,
    metalness: 0.35,
    envMapIntensity: 0.6
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x151821,
    roughness: 0.06,
    metalness: 0.94,
    emissive: 0x3b0912,
    emissiveIntensity: 0.28,
    envMapIntensity: 1.15
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xe84a4a,
    roughness: 0.48,
    metalness: 0.18,
    envMapIntensity: 0.4
  });

  // Sporty wraparound brow bar & nose bridge
  const browBar = new THREE.Mesh(new THREE.BoxGeometry(0.188, 0.014, 0.02), frameMat);
  browBar.position.set(0, 0.022, -0.012);
  group.add(browBar);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.016), frameMat);
  bridge.position.set(0, 0.006, -0.022);
  group.add(bridge);

  for (const side of [-1, 1] as const) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.044, 0.016), lensMat);
    lens.position.set(side * 0.05, 0.002, -0.014);
    lens.rotation.y = -side * 0.16;
    group.add(lens);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.01), frameMat);
    rim.position.set(side * 0.05, 0.002, -0.01);
    rim.rotation.y = -side * 0.16;
    group.add(rim);

    // Temple arm wrapping straight back toward the ears (+Z)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.013, 0.128), frameMat);
    arm.position.set(side * 0.104, 0.01, 0.052);
    arm.rotation.y = side * 0.08;
    group.add(arm);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.015, 0.036), tipMat);
    tip.position.set(side * 0.109, 0.004, 0.122);
    tip.rotation.x = 0.25;
    group.add(tip);
  }

  return group;
}

function buildMiguelBackwardCap(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kaka_miguel_cap';

  const granaMat = new THREE.MeshStandardMaterial({
    color: 0x9e1234,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.35
  });
  const blueMat = new THREE.MeshStandardMaterial({
    color: 0x004d98,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.35
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xedbb00,
    roughness: 0.42,
    metalness: 0.45,
    envMapIntensity: 0.65
  });

  // Crown dome fitted cleanly over Ch06's upper head
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    granaMat
  );
  dome.scale.set(1.03, 0.88, 1.12);
  dome.position.set(0, -0.004, 0);
  group.add(dome);

  // Blaugrana base rim wrapping skull
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.014, 10, 28), blueMat);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.03, 1.12, 1.0);
  rim.position.set(0, 0.002, 0);
  group.add(rim);

  // Top cap button
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), goldMat);
  button.position.set(0, 0.1, 0);
  group.add(button);

  // Iconic flat/slightly curved urban visor pointing BACKWARD (+Z toward chase camera)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.014, 0.125), blueMat);
  visor.position.set(0, -0.002, 0.142);
  visor.rotation.x = 0.14;
  group.add(visor);

  const visorTip = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 18, 1, false, -Math.PI / 2, Math.PI), blueMat);
  visorTip.position.set(0, -0.011, 0.198);
  visorTip.rotation.x = 0.14;
  visorTip.scale.set(1.0, 1.0, 0.42);
  group.add(visorTip);

  // Gold edge trim on backward visor for crisp rear silhouette
  const visorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.008, 0.012), goldMat);
  visorTrim.position.set(0, -0.008, 0.204);
  visorTrim.rotation.x = 0.14;
  group.add(visorTrim);

  // Snapback strap arc on front (-Z)
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.012), goldMat);
  strap.position.set(0, 0.004, -0.128);
  group.add(strap);

  return group;
}

function buildJoaquinWristband(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kaka_joaquin_wristband';

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf0f4fa,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.28
  });
  const blueMat = new THREE.MeshStandardMaterial({
    color: 0x66b8e8,
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.3
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xf5c418,
    roughness: 0.72,
    metalness: 0.1,
    envMapIntensity: 0.35
  });

  // Cylinder axis is +Y; attachAccessoryToBone rotates +Y to align with forearm direction
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.051, 0.072, 16), whiteMat);
  group.add(core);

  for (const offset of [-0.024, 0.024] as const) {
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0515, 0.052, 0.013, 16), blueMat);
    stripe.position.y = offset;
    group.add(stripe);
  }

  const accent = new THREE.Mesh(new THREE.CylinderGeometry(0.0525, 0.0525, 0.007, 16), yellowMat);
  group.add(accent);

  return group;
}

function buildCartesBeanie(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kaka_cartes_beanie';

  const knitMat = new THREE.MeshStandardMaterial({
    color: 0x242832,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.24
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x171a22,
    roughness: 0.96,
    metalness: 0.02,
    envMapIntensity: 0.2
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xedbb00,
    roughness: 0.45,
    metalness: 0.48,
    envMapIntensity: 0.6
  });

  // Slightly slouchy urban beanie dome tilted subtly backward (+Z)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.121, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    knitMat
  );
  dome.scale.set(1.02, 0.98, 1.12);
  dome.position.set(0, -0.006, 0.004);
  dome.rotation.x = 0.14;
  group.add(dome);

  // Chunky folded knit cuff rim
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.024, 10, 28), cuffMat);
  cuff.rotation.x = Math.PI / 2 + 0.1;
  cuff.scale.set(1.03, 1.1, 1.0);
  cuff.position.set(0, 0.002, 0);
  group.add(cuff);

  // Subtle woven gold tag on rear-right cuff
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.012), goldMat);
  tag.position.set(0.072, 0.002, 0.1);
  tag.rotation.y = 0.62;
  group.add(tag);

  return group;
}

function buildCartesNeckHeadphones(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kaka_cartes_headphones';

  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x20242c,
    roughness: 0.42,
    metalness: 0.45,
    envMapIntensity: 0.55
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.86,
    metalness: 0.06,
    envMapIntensity: 0.25
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xedbb00,
    roughness: 0.3,
    metalness: 0.72,
    envMapIntensity: 0.85
  });

  // Horseshoe band wrapping around back (+Z) and sloping forward (-Z) onto collarbones
  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(0.114, 0.012, 10, 26, Math.PI * 1.24),
    bandMat
  );
  arc.rotation.x = Math.PI / 2 - 0.18;
  arc.rotation.z = -Math.PI * 0.12;
  arc.position.set(0, 0.004, 0.004);
  group.add(arc);

  // Dual sporty earcups resting forward on the collarbones (-Z) with gold accent rings
  for (const side of [-1, 1] as const) {
    const cup = new THREE.Group();
    cup.position.set(side * 0.094, -0.028, -0.076);
    cup.rotation.y = -side * 0.48;
    cup.rotation.z = side * 0.28;

    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.041, 0.026, 18), bandMat);
    shell.rotation.z = Math.PI / 2;
    cup.add(shell);

    const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 8, 18), padMat);
    cushion.rotation.y = Math.PI / 2;
    cushion.position.x = -side * 0.014;
    cup.add(cushion);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0055, 8, 18), goldMat);
    goldRing.rotation.y = Math.PI / 2;
    goldRing.position.x = side * 0.0135;
    cup.add(goldRing);

    group.add(cup);
  }

  return group;
}

function sanitizeMixamoClip(
  sourceClip: THREE.AnimationClip,
  targetName: string,
  boneMap: Map<string, string>
): THREE.AnimationClip {
  const clip = sourceClip.clone();
  clip.name = targetName;

  for (const track of clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;

    const rawNodeName = track.name.slice(0, dotIdx);
    const propertyName = track.name.slice(dotIdx + 1);
    const boneKey = normalizeMixamoBoneKey(rawNodeName);

    // Remap Mixamo prefixes (e.g. mixamorig9Hips <-> mixamorigHips) to match the active skeleton
    const actualNodeName = boneMap.get(boneKey);
    if (actualNodeName && actualNodeName !== rawNodeName) {
      track.name = `${actualNodeName}.${propertyName}`;
    }

    // Lock Hips horizontal X/Z displacement so non-"In Place" clips never leave the lane
    if (boneKey === 'hips' && propertyName.toLowerCase() === 'position') {
      const values = track.values;
      if (values.length >= 3) {
        const baseX = values[0];
        const baseZ = values[2];
        for (let i = 0; i < values.length; i += 3) {
          values[i] = baseX;
          values[i + 2] = baseZ;
        }
      }
    }
  }

  return clip;
}

const MAX_FBX_TEXTURE_SIZE = 1024;

interface FbxTextureConversionContext {
  readonly cache: Map<string | THREE.Texture, THREE.Texture>;
  readonly toDispose: Set<THREE.Texture>;
}

function createFbxTextureConversionContext(): FbxTextureConversionContext {
  return {
    cache: new Map(),
    toDispose: new Set()
  };
}

function getTextureImageDimensions(img: unknown): { width: number; height: number } {
  if (!img || typeof img !== 'object') {
    return { width: 0, height: 0 };
  }
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
    return {
      width: img.naturalWidth || img.width || 0,
      height: img.naturalHeight || img.height || 0
    };
  }
  const sized = img as { width?: number; height?: number };
  return {
    width: typeof sized.width === 'number' ? sized.width : 0,
    height: typeof sized.height === 'number' ? sized.height : 0
  };
}

function getTextureSourceKey(tex: THREE.Texture, colorSpace: THREE.ColorSpace): string | THREE.Texture {
  const img = tex.image as { src?: string } | undefined;
  if (img && typeof img.src === 'string' && img.src.length > 0) {
    return `${img.src}|${colorSpace}`;
  }
  return tex;
}

function areSameTextureImage(
  a: THREE.Texture | null | undefined,
  b: THREE.Texture | null | undefined
): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.image && b.image && a.image === b.image) return true;
  const srcA = (a.image as { src?: string } | undefined)?.src;
  const srcB = (b.image as { src?: string } | undefined)?.src;
  return Boolean(srcA && srcB && srcA === srcB);
}

function sanitizeFbxTexture(
  tex: THREE.Texture | null | undefined,
  colorSpace: THREE.ColorSpace,
  onBroken: () => void,
  ctx?: FbxTextureConversionContext
): THREE.Texture | null {
  if (!tex) return null;
  // FBXLoader returns an empty placeholder Texture (image === undefined/null) for unsupported formats like TGA/TIFF
  const img = tex.image as (CanvasImageSource & { src?: string }) | undefined | null;
  if (!img) {
    return null;
  }

  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
    if (img.complete && img.naturalWidth === 0) {
      return null;
    }
    img.addEventListener('error', onBroken, { once: true });
  }

  const { width, height } = getTextureImageDimensions(img);

  // Downscale oversized 4K/2K Mixamo textures once to max 1024x1024 so Android WebView never evicts them
  if (
    typeof document !== 'undefined' &&
    width > 0 &&
    height > 0 &&
    (width > MAX_FBX_TEXTURE_SIZE || height > MAX_FBX_TEXTURE_SIZE)
  ) {
    const cacheKey = getTextureSourceKey(tex, colorSpace);
    const cached = ctx?.cache.get(cacheKey);
    if (cached) {
      if (tex !== cached) {
        ctx?.toDispose.add(tex);
      }
      return cached;
    }

    const scale = MAX_FBX_TEXTURE_SIZE / Math.max(width, height);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx2d = canvas.getContext('2d');

    if (ctx2d) {
      ctx2d.clearRect(0, 0, targetW, targetH);
      ctx2d.imageSmoothingEnabled = true;
      ctx2d.imageSmoothingQuality = 'high';
      ctx2d.drawImage(img, 0, 0, targetW, targetH);

      const downscaled = new THREE.CanvasTexture(canvas);
      downscaled.name = tex.name;
      downscaled.wrapS = tex.wrapS;
      downscaled.wrapT = tex.wrapT;
      downscaled.repeat.copy(tex.repeat);
      downscaled.offset.copy(tex.offset);
      downscaled.center.copy(tex.center);
      downscaled.rotation = tex.rotation;
      downscaled.flipY = tex.flipY;
      downscaled.anisotropy = Math.min(tex.anisotropy || 1, 4);
      downscaled.colorSpace = colorSpace;
      downscaled.needsUpdate = true;

      if (ctx) {
        ctx.cache.set(cacheKey, downscaled);
        ctx.toDispose.add(tex);
      } else {
        tex.dispose();
      }
      return downscaled;
    }
  }

  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface ConvertedFbxMaterial {
  readonly material: THREE.MeshStandardMaterial;
  readonly isHairOrAlpha: boolean;
}

function convertFbxMaterialToPbr(
  material: THREE.Material | null | undefined,
  meshName = '',
  ctx?: FbxTextureConversionContext
): ConvertedFbxMaterial {
  if (!material) {
    return {
      material: new THREE.MeshStandardMaterial({
        color: 0xd4dae2,
        roughness: 0.72,
        metalness: 0.05,
        envMapIntensity: 0.45,
        side: THREE.FrontSide,
        transparent: false,
        opacity: 1,
        depthWrite: true
      }),
      isHairOrAlpha: false
    };
  }

  const asAny = material as THREE.MeshPhongMaterial & THREE.MeshStandardMaterial;
  const rawAlphaMap = asAny.alphaMap ?? null;
  const rawMap = asAny.map ?? null;
  const hasDistinctAlphaMap = Boolean(rawAlphaMap && !areSameTextureImage(rawAlphaMap, rawMap));
  const isHairOrAlpha = isFbxHairOrAlphaMaterial(
    material.name,
    meshName,
    Boolean(rawAlphaMap),
    Boolean(material.transparent)
  );

  const applyCommonPbrProps = (pbr: THREE.MeshStandardMaterial) => {
    const map = sanitizeFbxTexture(
      rawMap,
      THREE.SRGBColorSpace,
      () => {
        pbr.map = null;
        pbr.needsUpdate = true;
      },
      ctx
    );
    const normalMap = sanitizeFbxTexture(
      asAny.normalMap,
      THREE.LinearSRGBColorSpace,
      () => {
        pbr.normalMap = null;
        pbr.needsUpdate = true;
      },
      ctx
    );
    const roughnessMap = sanitizeFbxTexture(
      asAny.roughnessMap,
      THREE.LinearSRGBColorSpace,
      () => {
        pbr.roughnessMap = null;
        pbr.needsUpdate = true;
      },
      ctx
    );

    // If Mixamo wires the same RGBA diffuse PNG into alphaMap, map's alpha channel already drives alphaTest.
    // Only bind pbr.alphaMap when it is a dedicated separate mask texture.
    let alphaMap: THREE.Texture | null = null;
    if (hasDistinctAlphaMap) {
      alphaMap = sanitizeFbxTexture(
        rawAlphaMap,
        THREE.LinearSRGBColorSpace,
        () => {
          pbr.alphaMap = null;
          pbr.needsUpdate = true;
        },
        ctx
      );
    } else if (rawAlphaMap && rawAlphaMap !== map) {
      ctx?.toDispose.add(rawAlphaMap);
    }

    pbr.map = map;
    pbr.normalMap = normalMap;
    pbr.roughnessMap = roughnessMap;
    pbr.alphaMap = alphaMap;
    if (normalMap && asAny.normalScale) {
      pbr.normalScale.copy(asAny.normalScale);
    }

    pbr.roughness = 0.72;
    pbr.metalness = 0.05;
    pbr.envMapIntensity = 0.45;
    pbr.opacity = 1;
    pbr.depthWrite = true;
    pbr.visible = true;

    if (isHairOrAlpha) {
      pbr.side = THREE.DoubleSide;
      pbr.alphaTest = 0.35;
      pbr.transparent = false;
    } else {
      pbr.side = THREE.FrontSide;
      pbr.alphaTest = 0;
      pbr.transparent = false;
    }

    pbr.needsUpdate = true;
  };

  if (
    material instanceof THREE.MeshPhongMaterial ||
    material instanceof THREE.MeshLambertMaterial ||
    !(material instanceof THREE.MeshStandardMaterial)
  ) {
    const pbr = new THREE.MeshStandardMaterial({
      name: material.name,
      color: asAny.color ? asAny.color.clone() : new THREE.Color(0xffffff),
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.45
    });
    applyCommonPbrProps(pbr);
    material.dispose();
    return { material: pbr, isHairOrAlpha };
  }

  applyCommonPbrProps(material);
  return { material, isHairOrAlpha };
}

function createDorsalPlateTexture(profile: KakaCharacterProfile): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Compact rounded blaugrana dorsal plate with subtle gold border
    const padX = 24;
    const padY = 20;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = 34;

    const drawRoundedRect = () => {
      ctx.beginPath();
      ctx.moveTo(padX + r, padY);
      ctx.lineTo(padX + w - r, padY);
      ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
      ctx.lineTo(padX + w, padY + h - r);
      ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
      ctx.lineTo(padX + r, padY + h);
      ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
      ctx.lineTo(padX, padY + r);
      ctx.quadraticCurveTo(padX, padY, padX + r, padY);
      ctx.closePath();
    };

    ctx.save();
    drawRoundedRect();
    ctx.clip();

    // Blaugrana vertical stripes matching FC Barcelona / Los Kaka's identity
    const stripes = 5;
    const stripeW = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 62, 130, 0.88)' : 'rgba(155, 16, 48, 0.88)';
      ctx.fillRect(padX + i * stripeW, padY, stripeW + 1, h);
    }

    // Subtle dark vignette for crisp white text contrast
    const grad = ctx.createLinearGradient(0, padY, 0, padY + h);
    grad.addColorStop(0, 'rgba(8, 12, 22, 0.35)');
    grad.addColorStop(0.5, 'rgba(8, 12, 22, 0.12)');
    grad.addColorStop(1, 'rgba(8, 12, 22, 0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(padX, padY, w, h);
    ctx.restore();

    // Crisp gold outer trim
    drawRoundedRect();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#edbb00';
    ctx.stroke();

    // Inner dark hairline for extra sharpness
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.stroke();

    // Team header
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#080b12';
    ctx.strokeText("LOS KAKA'S", canvas.width / 2, padY + 46);
    ctx.fillStyle = '#ffd54a';
    ctx.fillText("LOS KAKA'S", canvas.width / 2, padY + 46);

    // Player name (large white with bold black outline)
    ctx.font = '900 72px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#05070c';
    ctx.lineJoin = 'round';
    ctx.strokeText(profile.name, canvas.width / 2, padY + 122);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(profile.name, canvas.width / 2, padY + 122);

    // Player dorsal number (#10 / #7 / #9 / #8 / #11)
    const dorsalText = `#${profile.number}`;
    ctx.font = '900 156px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 22;
    ctx.strokeStyle = '#05070c';
    ctx.strokeText(dorsalText, canvas.width / 2, padY + 252);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(dorsalText, canvas.width / 2, padY + 252);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createLatheFromRadii(
  pairs: readonly [number, number][],
  segments = 24,
  phiStart = 0,
  phiLength = Math.PI * 2
): THREE.LatheGeometry {
  const pts = pairs.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, segments, phiStart, phiLength);
}

export class Player {
  public readonly group = new THREE.Group();
  public readonly shadowMesh: THREE.Mesh;

  public lane: LaneIndex = 0;
  public vy = 0;
  public groundY = 0;
  public isGrounded = true;
  public isSliding = false;
  public slideTimer = 0;
  public shieldActive = false;
  public jetpackActive = false;
  public superJumpActive = false;

  private readonly textures: TextureFactory;
  private characterId: KakaCharacterId = 'kito';
  private runPhase = 0;
  private fxElapsed = 0;
  private tilt = 0;
  private lastGroundY = 0;
  private pendingSlide = false;
  private rollAngle = 0;
  private selectionPulse = 0;

  private readonly bodyRoot = new THREE.Group();
  private readonly proceduralRoot = new THREE.Group();
  private readonly pelvisGroup = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly leftArm: ArticulatedArm;
  private readonly rightArm: ArticulatedArm;
  private readonly leftLeg: ArticulatedLeg;
  private readonly rightLeg: ArticulatedLeg;

  // Active Power-Up visual rigs (Shield orb, Jetpack thrusters, Super Jump boot halos)
  private readonly shieldGroup = new THREE.Group();
  private readonly shieldSphereMat: THREE.MeshBasicMaterial;
  private readonly shieldRing: THREE.Mesh;
  private readonly jetpackGroup = new THREE.Group();
  private readonly jetpackFlames: THREE.Mesh[] = [];
  private readonly superJumpRings: THREE.Mesh[] = [];

  // Optional rigged runner.glb or Mixamo FBX model + AnimationMixer (falls back to HD Los Kaka's runner)
  private gltfRoot: THREE.Group | null = null;
  private fbxRoot: THREE.Group | null = null;
  private fbxMaterialEntries: FbxMaterialEntry[] = [];
  private fbxAccessories: Partial<Record<KakaCharacterId, THREE.Group[]>> = {};
  private dorsalPlate: THREE.Mesh | null = null;
  private dorsalPlateMat: THREE.MeshStandardMaterial | null = null;
  private dorsalPlateTex: THREE.CanvasTexture | null = null;
  private usingFbxRunner = false;
  private rollClipDuration = SLIDE_DURATION;
  private mixer: THREE.AnimationMixer | null = null;
  private gltfActions: Partial<Record<'Run' | 'Jump' | 'Roll' | 'Idle', THREE.AnimationAction>> = {};
  private activeClipName: 'Run' | 'Jump' | 'Roll' | 'Idle' | null = null;

  // Dynamic character-themed PBR materials swapped live by setCharacter()
  private readonly hoodieTorsoMat: THREE.MeshStandardMaterial;
  private readonly sleeveMat: THREE.MeshStandardMaterial;
  private readonly hoodMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly sneakerAccentMat: THREE.MeshStandardMaterial;

  private readonly bounds: PlayerBounds = {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0
  };

  constructor(textures?: TextureFactory, initialCharacterId: string = 'kito') {
    this.textures = textures ?? new TextureFactory(4);

    const profile = getCharacterProfile(initialCharacterId);
    this.characterId = profile.id;

    const initialHoodiePbr = this.textures.createHoodieTextures(
      profile.name,
      profile.number,
      profile.style
    );
    const denimPbr = this.textures.getDenimPbr();

    // High-definition matte cloth & denim PBR materials (zero plastic glare)
    this.hoodieTorsoMat = new THREE.MeshStandardMaterial({
      map: initialHoodiePbr.map,
      normalMap: initialHoodiePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: initialHoodiePbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.24
    });
    this.sleeveMat = new THREE.MeshStandardMaterial({
      color: profile.sleeveColor,
      normalMap: initialHoodiePbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.24
    });
    this.hoodMat = new THREE.MeshStandardMaterial({
      color: profile.hoodColor,
      normalMap: initialHoodiePbr.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.22
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: profile.trimColor,
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: 0.3
    });
    const drawstringMat = new THREE.MeshStandardMaterial({
      color: 0xd4dae2,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    const zipperMat = new THREE.MeshStandardMaterial({
      color: 0x626c7a,
      roughness: 0.44,
      metalness: 0.65,
      envMapIntensity: 0.45
    });
    const denimMat = new THREE.MeshStandardMaterial({
      map: denimPbr.map,
      normalMap: denimPbr.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: denimPbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.24
    });
    const denimCuffMat = new THREE.MeshStandardMaterial({
      color: 0x263c5e,
      normalMap: denimPbr.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.22
    });
    const sockMat = new THREE.MeshStandardMaterial({
      color: 0xcbd2dc,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xcf9b74,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.24
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1e1612,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.22
    });
    const hairHighlightMat = new THREE.MeshStandardMaterial({
      color: 0x2b2019,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.24
    });
    const sneakerWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xd2d8e0,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.26
    });
    const sneakerMidsoleMat = new THREE.MeshStandardMaterial({
      color: 0xc4cbd4,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.22
    });
    const sneakerSoleMat = new THREE.MeshStandardMaterial({
      color: 0x1a1f26,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    this.sneakerAccentMat = new THREE.MeshStandardMaterial({
      color: profile.sneakerAccent,
      roughness: 0.74,
      metalness: 0.04,
      envMapIntensity: 0.28
    });

    // =========================================================================
    // 1. PELVIS ROOT (athletic denim hips with subtle sway & counter-rotation)
    // =========================================================================
    this.pelvisGroup.position.set(0, 0.88, 0);

    const pelvisGeo = createLatheFromRadii(
      [
        [0.145, -0.09],
        [0.184, -0.02],
        [0.186, 0.05],
        [0.168, 0.11]
      ],
      28
    );
    const pelvisMesh = new THREE.Mesh(pelvisGeo, denimMat);
    pelvisMesh.scale.set(1.06, 1.0, 0.76);
    this.pelvisGroup.add(pelvisMesh);

    // Subtle dark leather belt / waistband seam under hoodie hem
    const waistband = new THREE.Mesh(
      new THREE.TorusGeometry(0.162, 0.018, 8, 24),
      sneakerSoleMat
    );
    waistband.rotation.x = Math.PI / 2;
    waistband.scale.set(1.06, 0.76, 1.0);
    waistband.position.set(0, 0.075, 0);
    this.pelvisGroup.add(waistband);

    // =========================================================================
    // 2. SCULPTED ANATOMICAL TORSO (LatheGeometry with UV u=0.5 on BACK +Z)
    // =========================================================================
    this.torso.position.set(0, 0.04, 0);

    // phiStart = Math.PI maps u=0.50 to +Z (back facing chase camera, left-to-right unmirrored)
    const torsoGeo = createLatheFromRadii(
      [
        [0.132, 0.0],   // bottom tuck
        [0.164, 0.035], // ribbed waist hem
        [0.156, 0.115], // athletic tapered waist
        [0.168, 0.21],  // obliques / mid-torso
        [0.190, 0.32],  // lats & ribcage flare
        [0.206, 0.43],  // broad athletic chest & upper back
        [0.200, 0.505], // shoulder line
        [0.152, 0.555], // trapezius slope
        [0.092, 0.59]   // collar neckline
      ],
      36,
      Math.PI,
      Math.PI * 2
    );
    const torsoMesh = new THREE.Mesh(torsoGeo, this.hoodieTorsoMat);
    torsoMesh.scale.set(1.18, 1.0, 0.78);
    this.torso.add(torsoMesh);

    // Ribbed elastic bottom cuff rim
    const hemRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.162, 0.024, 10, 28),
      this.hoodMat
    );
    hemRim.rotation.x = Math.PI / 2;
    hemRim.scale.set(1.16, 0.78, 1.0);
    hemRim.position.set(0, 0.025, 0);
    this.torso.add(hemRim);

    // Gold/accent hem trim pinstripe
    const hemTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.008, 8, 28),
      this.trimMat
    );
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.16, 0.78, 1.0);
    hemTrim.position.set(0, 0.048, 0);
    this.torso.add(hemTrim);

    // Sculpted deltoid shoulder caps bridging torso cleanly into sleeves
    for (const side of [-1, 1] as const) {
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.114, 18, 14), this.sleeveMat);
      shoulderCap.scale.set(1.06, 0.96, 0.94);
      shoulderCap.position.set(side * 0.236, 0.482, 0);
      this.torso.add(shoulderCap);
    }

    // Front kangaroo pocket relief, metallic zipper & twin drawstrings (-Z is forward)
    const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.17, 8, 16), this.hoodMat);
    pocket.rotation.z = Math.PI / 2;
    pocket.scale.set(1.0, 1.0, 0.36);
    pocket.position.set(0, 0.135, -0.145);
    this.torso.add(pocket);

    const zipper = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.46, 4, 8), zipperMat);
    zipper.position.set(0, 0.305, -0.156);
    this.torso.add(zipper);

    for (const side of [-1, 1] as const) {
      const cord = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.135, 4, 8), drawstringMat);
      cord.position.set(side * 0.052, 0.445, -0.158);
      cord.rotation.z = side * 0.09;
      this.torso.add(cord);

      const aglet = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.024, 4, 8), this.trimMat);
      aglet.position.set(side * 0.059, 0.365, -0.16);
      this.torso.add(aglet);
    }

    // Compact modeled collar & tucked hood resting high on nape (leaves back name/number 100% clear)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.026, 12, 24), this.hoodMat);
    collar.rotation.x = Math.PI / 2 + 0.22;
    collar.position.set(0, 0.586, 0.014);
    this.torso.add(collar);

    const hoodOuter = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 14), this.hoodMat);
    hoodOuter.scale.set(1.06, 0.46, 0.72);
    hoodOuter.position.set(0, 0.588, 0.094);
    hoodOuter.rotation.x = 0.34;
    this.torso.add(hoodOuter);

    // Compact draped hood edge lip & cloth fold accent tucked cleanly at nape
    const hoodLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.094, 0.02, 10, 22, Math.PI * 1.15),
      this.hoodMat
    );
    hoodLip.position.set(0, 0.592, 0.12);
    hoodLip.rotation.x = 1.12;
    hoodLip.rotation.z = -0.28;
    this.torso.add(hoodLip);

    const hoodFoldAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.008, 8, 20, Math.PI * 0.9),
      this.trimMat
    );
    hoodFoldAccent.position.set(0, 0.598, 0.122);
    hoodFoldAccent.rotation.x = 1.15;
    hoodFoldAccent.rotation.z = -0.2;
    this.torso.add(hoodFoldAccent);

    // =========================================================================
    // 3. REALISTIC NECK, PROPORTIONED HEAD & LAYERED SCULPTED HAIR
    // =========================================================================
    this.head.position.set(0, 0.595, -0.008);

    const neckGeo = createLatheFromRadii(
      [
        [0.068, -0.015],
        [0.056, 0.03],
        [0.054, 0.075],
        [0.060, 0.105]
      ],
      18
    );
    const neck = new THREE.Mesh(neckGeo, skinMat);
    this.head.add(neck);

    // Sculpted human head: contoured upper cranium + tapered jawline & chin
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.128, 22, 18), skinMat);
    cranium.scale.set(0.9, 1.04, 0.98);
    cranium.position.set(0, 0.205, 0.004);
    this.head.add(cranium);

    const jaw = new THREE.Mesh(
      createLatheFromRadii(
        [
          [0.028, 0.0],   // chin tip
          [0.072, 0.032], // jawline taper
          [0.104, 0.088], // cheeks
          [0.112, 0.135]  // temples
        ],
        20
      ),
      skinMat
    );
    jaw.scale.set(0.88, 1.0, 0.94);
    jaw.position.set(0, 0.082, -0.014);
    this.head.add(jaw);

    // Subtle nose bridge (for profile/angled views)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.045, 8), skinMat);
    nose.rotation.x = -Math.PI / 2 + 0.25;
    nose.position.set(0, 0.175, -0.122);
    this.head.add(nose);

    // Subtle sculpted ears
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), skinMat);
      ear.scale.set(0.45, 1.05, 0.72);
      ear.position.set(side * 0.114, 0.185, 0.012);
      ear.rotation.y = side * 0.22;
      this.head.add(ear);
    }

    // Smooth athletic short dark hair (clean crown contour with zero bun-like bulge)
    const hairBase = new THREE.Mesh(new THREE.SphereGeometry(0.13, 22, 16), hairMat);
    hairBase.scale.set(0.93, 0.88, 1.0);
    hairBase.position.set(0, 0.222, 0.012);
    this.head.add(hairBase);

    // Tapered rear nape & side fade
    const hairNape = new THREE.Mesh(
      createLatheFromRadii(
        [
          [0.078, 0.0],
          [0.105, 0.045],
          [0.116, 0.11]
        ],
        18
      ),
      hairMat
    );
    hairNape.scale.set(0.91, 1.0, 0.77);
    hairNape.position.set(0, 0.135, 0.044);
    this.head.add(hairNape);

    // Low-profile layered hair strands hugging the skull cleanly from behind & sides
    const lockConfigs: readonly {
      pos: [number, number, number];
      rot: [number, number, number];
      scale: [number, number, number];
      highlight?: boolean;
    }[] = [
      { pos: [0, 0.288, -0.008], rot: [0.28, 0.04, 0.06], scale: [1.05, 0.46, 1.25] },
      { pos: [-0.054, 0.278, 0.014], rot: [0.18, -0.3, 0.28], scale: [0.78, 0.44, 1.12], highlight: true },
      { pos: [0.056, 0.276, 0.016], rot: [0.2, 0.28, -0.26], scale: [0.8, 0.44, 1.1] },
      { pos: [0.01, 0.278, -0.074], rot: [-0.12, 0.08, Math.PI / 2 - 0.14], scale: [0.68, 0.96, 0.72], highlight: true },
      { pos: [-0.032, 0.262, 0.074], rot: [-0.52, -0.2, 0.16], scale: [0.74, 0.46, 0.88] },
      { pos: [0.034, 0.26, 0.072], rot: [-0.54, 0.2, -0.15], scale: [0.72, 0.45, 0.88], highlight: true }
    ];
    for (const cfg of lockConfigs) {
      const lock = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.032, 0.074, 6, 12),
        cfg.highlight ? hairHighlightMat : hairMat
      );
      lock.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      lock.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      lock.scale.set(cfg.scale[0], cfg.scale[1], cfg.scale[2]);
      this.head.add(lock);
    }

    this.torso.add(this.head);

    // =========================================================================
    // 4. ARTICULATED ARMS (Shoulder -> Upper Sleeve -> Elbow -> Forearm -> Hand)
    // =========================================================================
    const upperArmGeo = createLatheFromRadii(
      [
        [0.068, -0.27], // elbow end
        [0.08, -0.15],  // biceps/triceps fullness
        [0.09, -0.04],  // upper arm
        [0.082, 0.01]
      ],
      18
    );
    const forearmGeo = createLatheFromRadii(
      [
        [0.05, -0.23],  // wrist taper
        [0.065, -0.11], // forearm muscle
        [0.07, -0.01],  // elbow join
        [0.058, 0.02]
      ],
      18
    );

    const makeArm = (side: -1 | 1): ArticulatedArm => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.278, 0.475, 0);

      const upperArm = new THREE.Mesh(upperArmGeo, this.sleeveMat);
      shoulder.add(upperArm);

      // Subtle trim band on upper sleeve
      const sleeveStripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.082, 0.008, 8, 18),
        this.trimMat
      );
      sleeveStripe.rotation.x = Math.PI / 2;
      sleeveStripe.position.set(0, -0.09, 0);
      shoulder.add(sleeveStripe);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), this.sleeveMat);
      elbow.add(elbowJoint);

      const forearm = new THREE.Mesh(forearmGeo, this.sleeveMat);
      elbow.add(forearm);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.015, 8, 16), this.hoodMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.228, 0);
      elbow.add(cuff);

      // Articulated hand group (wrist + palm + thumb + curled fingers)
      const hand = new THREE.Group();
      hand.position.set(0, -0.245, 0);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.072, 0.036), skinMat);
      palm.position.set(0, -0.038, -0.004);
      hand.add(palm);

      const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.038, 6, 10), skinMat);
      fingers.rotation.z = Math.PI / 2;
      fingers.position.set(0, -0.078, -0.014);
      hand.add(fingers);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.026, 4, 8), skinMat);
      thumb.position.set(-side * 0.03, -0.042, -0.022);
      thumb.rotation.x = 0.55;
      thumb.rotation.z = side * 0.35;
      hand.add(thumb);

      elbow.add(hand);
      shoulder.add(elbow);
      return { shoulder, elbow, hand };
    };

    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);
    this.pelvisGroup.add(this.torso);

    // =========================================================================
    // 5. ARTICULATED LEGS (Hip -> Denim Thigh -> Knee -> Denim Calf -> Urban Sneaker)
    // =========================================================================
    const thighGeo = createLatheFromRadii(
      [
        [0.086, -0.39], // knee top
        [0.104, -0.24], // mid quad
        [0.118, -0.08], // upper thigh
        [0.112, 0.02]   // hip join
      ],
      22
    );
    const calfGeo = createLatheFromRadii(
      [
        [0.065, -0.36], // ankle cuff
        [0.075, -0.25], // lower shin
        [0.092, -0.12], // athletic calf fullness
        [0.088, -0.01], // knee base
        [0.078, 0.02]
      ],
      22
    );

    const makeLeg = (side: -1 | 1): ArticulatedLeg => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.128, -0.04, 0);

      const thigh = new THREE.Mesh(thighGeo, denimMat);
      thigh.scale.set(0.96, 1.0, 1.04);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.4, 0);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 12), denimMat);
      knee.add(kneeJoint);

      const shin = new THREE.Mesh(calfGeo, denimMat);
      shin.scale.set(0.95, 1.0, 1.02);
      knee.add(shin);

      // Rolled denim hem cuff & athletic sock peeking above sneaker collar
      const jeanHem = new THREE.Mesh(new THREE.TorusGeometry(0.067, 0.015, 8, 18), denimCuffMat);
      jeanHem.rotation.x = Math.PI / 2;
      jeanHem.position.set(0, -0.345, 0);
      knee.add(jeanHem);

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.057, 0.055, 14), sockMat);
      sock.position.set(0, -0.372, 0);
      knee.add(sock);

      // Articulated Ankle + Detailed Urban Sneaker (white upper, midsole, outsole, heel counter, tongue & laces)
      const ankle = new THREE.Group();
      ankle.position.set(0, -0.395, 0);

      const sneaker = new THREE.Group();
      sneaker.position.set(0, -0.005, -0.045);

      // Sculpted sneaker upper body
      const upperShoe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.064, 0.15, 10, 18),
        sneakerWhiteMat
      );
      upperShoe.rotation.x = Math.PI / 2;
      upperShoe.scale.set(1.02, 1.0, 0.84);
      upperShoe.position.set(0, 0.016, 0.004);
      sneaker.add(upperShoe);

      // Sculpted white foam midsole
      const midsole = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.071, 0.162, 8, 16),
        sneakerMidsoleMat
      );
      midsole.rotation.x = Math.PI / 2;
      midsole.scale.set(1.06, 1.04, 0.44);
      midsole.position.set(0, -0.016, 0.0);
      sneaker.add(midsole);

      // Dark rubber grip outsole
      const outsole = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.072, 0.166, 8, 16),
        sneakerSoleMat
      );
      outsole.rotation.x = Math.PI / 2;
      outsole.scale.set(1.07, 1.05, 0.24);
      outsole.position.set(0, -0.032, 0.0);
      sneaker.add(outsole);

      // Colored ergonomic heel counter (clearly visible from rear chase camera!)
      const heelCounter = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.062, 0.06, 8, 14),
        this.sneakerAccentMat
      );
      heelCounter.rotation.x = Math.PI / 2;
      heelCounter.scale.set(1.08, 0.82, 0.78);
      heelCounter.position.set(0, 0.026, 0.068);
      sneaker.add(heelCounter);

      // Padded ankle collar + raised front tongue
      const ankleCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.056, 0.018, 8, 16),
        this.sneakerAccentMat
      );
      ankleCollar.rotation.x = Math.PI / 2 + 0.18;
      ankleCollar.position.set(0, 0.058, 0.044);
      sneaker.add(ankleCollar);

      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(0.064, 0.052, 0.02),
        sneakerWhiteMat
      );
      tongue.position.set(0, 0.062, -0.016);
      tongue.rotation.x = -0.45;
      sneaker.add(tongue);

      // Lace ridges across vamp
      for (const lz of [-0.032, -0.056, -0.08]) {
        const lace = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.01, 0.012), drawstringMat);
        lace.position.set(0, 0.058 + lz * 0.18, lz);
        sneaker.add(lace);
      }

      // Dynamic lateral athletic stripe on both sides of shoe
      for (const sSide of [-1, 1] as const) {
        const stripe = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.014, 0.105, 6, 10),
          this.sneakerAccentMat
        );
        stripe.rotation.x = Math.PI / 2 - 0.18;
        stripe.position.set(sSide * 0.064, 0.018, -0.002);
        sneaker.add(stripe);
      }

      ankle.add(sneaker);
      knee.add(ankle);
      hip.add(knee);
      return { hip, knee, ankle };
    };

    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.pelvisGroup.add(this.leftLeg.hip, this.rightLeg.hip);

    // =========================================================================
    // 6. POWER-UP VISUAL RIGS (Shield orb, Jetpack thrusters, Super Jump halos)
    // =========================================================================
    // 6a) Subtle translucent blue-gold Shield orb around the runner
    this.shieldSphereMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.FrontSide
    });
    const shieldSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 24, 18),
      this.shieldSphereMat
    );
    this.shieldGroup.add(shieldSphere);

    const shieldRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5c418,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    this.shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.14, 0.022, 8, 36),
      shieldRingMat
    );
    this.shieldRing.rotation.x = Math.PI / 2 - 0.25;
    this.shieldGroup.add(this.shieldRing);
    this.shieldGroup.position.set(0, 0.96, 0);
    this.shieldGroup.visible = false;

    // 6b) Sleek dual blaugrana Jetpack thrusters mounted low-lateral so back name stays legible
    const jpBlueMat = new THREE.MeshStandardMaterial({
      color: 0x004d98,
      metalness: 0.72,
      roughness: 0.28,
      envMapIntensity: 0.85
    });
    const jpGranaMat = new THREE.MeshStandardMaterial({
      color: 0xa50044,
      metalness: 0.72,
      roughness: 0.28,
      envMapIntensity: 0.85
    });
    const jpGoldMat = new THREE.MeshStandardMaterial({
      color: 0xedbb00,
      metalness: 0.82,
      roughness: 0.22,
      envMapIntensity: 0.95
    });
    const jpNozzleMat = new THREE.MeshStandardMaterial({
      color: 0x1e242e,
      metalness: 0.85,
      roughness: 0.34
    });
    const jpFlameMat = new THREE.MeshBasicMaterial({
      color: 0xffc83d,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const tankGeo = new THREE.CylinderGeometry(0.068, 0.074, 0.34, 14);
    const noseGeo = new THREE.ConeGeometry(0.068, 0.11, 14);
    const nozzleGeo = new THREE.CylinderGeometry(0.042, 0.058, 0.08, 12);
    const flameGeo = new THREE.ConeGeometry(0.056, 0.34, 10);
    flameGeo.translate(0, -0.17, 0);
    flameGeo.rotateX(Math.PI);

    for (const side of [-1, 1] as const) {
      const pod = new THREE.Group();
      pod.position.set(side * 0.2, 0.2, 0.19);
      pod.rotation.x = 0.14;

      const tank = new THREE.Mesh(tankGeo, side < 0 ? jpBlueMat : jpGranaMat);
      pod.add(tank);

      const cap = new THREE.Mesh(noseGeo, jpGoldMat);
      cap.position.y = 0.225;
      pod.add(cap);

      const nozzle = new THREE.Mesh(nozzleGeo, jpNozzleMat);
      nozzle.position.y = -0.2;
      pod.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, jpFlameMat);
      flame.position.y = -0.24;
      pod.add(flame);
      this.jetpackFlames.push(flame);

      this.jetpackGroup.add(pod);
    }
    const jpBridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.045), jpGoldMat);
    jpBridge.position.set(0, 0.16, 0.17);
    this.jetpackGroup.add(jpBridge);
    this.jetpackGroup.visible = false;
    this.torso.add(this.jetpackGroup);

    // 6c) Golden-blaugrana Super Jump sneaker aura rings
    const sjRingGeo = new THREE.TorusGeometry(0.115, 0.014, 8, 20);
    sjRingGeo.rotateX(Math.PI / 2);
    const sjRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5c418,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    for (const leg of [this.leftLeg, this.rightLeg]) {
      const ring = new THREE.Mesh(sjRingGeo, sjRingMat);
      ring.position.set(0, -0.02, -0.04);
      ring.visible = false;
      leg.ankle.add(ring);
      this.superJumpRings.push(ring);
    }

    this.proceduralRoot.add(this.pelvisGroup);
    // Keep procedural runner hidden until FBX fails definitively (prevents flashing old mannequin on boot)
    this.proceduralRoot.visible = false;
    this.pelvisGroup.visible = false;
    this.bodyRoot.add(this.proceduralRoot);
    enableShadows(this.bodyRoot);
    this.group.add(this.bodyRoot);
    this.group.add(this.shieldGroup);

    // Soft contact shadow directly on the surface below the player
    const shadowGeo = new THREE.CircleGeometry(0.64, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x090b10,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.position.y = 0.03;

    this.reset();
  }

  public getCharacterId(): KakaCharacterId {
    return this.characterId;
  }

  public getProfile(): KakaCharacterProfile {
    return getCharacterProfile(this.characterId);
  }

  public setShieldActive(active: boolean): void {
    this.shieldActive = active;
    this.shieldGroup.visible = active;
  }

  public setJetpackActive(active: boolean): void {
    this.jetpackActive = active;
    this.jetpackGroup.visible = active;
    if (active) {
      this.isSliding = false;
      this.slideTimer = 0;
      this.pendingSlide = false;
      this.rollAngle = 0;
      this.isGrounded = false;
      this.vy = 0;
    } else {
      // Gentle transition into descent from flight altitude
      this.vy = -2.0;
    }
  }

  public setSuperJumpActive(active: boolean): void {
    this.superJumpActive = active;
    for (const ring of this.superJumpRings) {
      ring.visible = active;
    }
  }

  public setCharacter(id: string): void {
    const profile = getCharacterProfile(id);
    this.characterId = profile.id;

    const hoodiePbr = this.textures.createHoodieTextures(
      profile.name,
      profile.number,
      profile.style
    );

    this.hoodieTorsoMat.map = hoodiePbr.map;
    this.hoodieTorsoMat.normalMap = hoodiePbr.normalMap;
    this.hoodieTorsoMat.roughnessMap = hoodiePbr.roughnessMap;
    this.hoodieTorsoMat.needsUpdate = true;

    this.sleeveMat.color.setHex(profile.sleeveColor);
    this.sleeveMat.normalMap = hoodiePbr.normalMap;
    this.sleeveMat.needsUpdate = true;

    this.hoodMat.color.setHex(profile.hoodColor);
    this.hoodMat.normalMap = hoodiePbr.normalMap;
    this.hoodMat.needsUpdate = true;

    this.trimMat.color.setHex(profile.trimColor);
    this.sneakerAccentMat.color.setHex(profile.sneakerAccent);

    this.updateDorsalPlateTexture(profile);
    this.applyFbxSkin(profile);

    // Trigger lively showcase pulse when switching characters on the title screen
    this.selectionPulse = 1.0;
  }

  public hasExternalRunner(): boolean {
    return this.usingFbxRunner || this.gltfRoot !== null;
  }

  /**
   * Reveals the procedural runner ONLY as an explicit fallback when loading the
   * Mixamo FBX (and optional GLB) fails definitively.
   */
  public showProceduralFallback(): void {
    if (this.hasExternalRunner()) return;
    this.proceduralRoot.visible = true;
    this.pelvisGroup.visible = true;
  }

  private applyFbxSkin(profile: KakaCharacterProfile): void {
    const skin = KAKA_FBX_SKINS[profile.id];
    const tintColor = new THREE.Color(skin.tintHex);

    for (const entry of this.fbxMaterialEntries) {
      if (entry.role === 'skip') continue;
      const strength =
        entry.role === 'gear' ? skin.gearTintStrength : skin.bodyTintStrength;
      entry.material.color.copy(entry.baseColor).lerp(tintColor, strength);
    }

    if (this.fbxRoot) {
      // Scale subtly (±3%) while keeping feet strictly planted at y = 0
      this.fbxRoot.scale.set(skin.scaleXZ, skin.scaleY, skin.scaleXZ);
      this.fbxRoot.position.y = 0;
    }

    for (const id of Object.keys(this.fbxAccessories) as KakaCharacterId[]) {
      const groups = this.fbxAccessories[id];
      if (!groups) continue;
      const visible = id === profile.id;
      for (const grp of groups) {
        grp.visible = visible;
      }
    }
  }

  private updateDorsalPlateTexture(profile: KakaCharacterProfile): void {
    if (!this.dorsalPlateMat) return;
    const nextTex = createDorsalPlateTexture(profile);
    if (this.dorsalPlateTex) {
      this.dorsalPlateTex.dispose();
    }
    this.dorsalPlateTex = nextTex;
    this.dorsalPlateMat.map = nextTex;
    this.dorsalPlateMat.needsUpdate = true;
  }

  private clearExternalRunner(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    for (const id of Object.keys(this.fbxAccessories) as KakaCharacterId[]) {
      const groups = this.fbxAccessories[id];
      if (!groups) continue;
      for (const grp of groups) {
        grp.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
            disposedGeos.add(mesh.geometry);
            mesh.geometry.dispose();
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (mat && !disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.dispose();
            }
          }
        });
        grp.parent?.remove(grp);
      }
    }
    this.fbxAccessories = {};
    this.fbxMaterialEntries = [];

    if (this.gltfRoot) {
      this.bodyRoot.remove(this.gltfRoot);
      this.gltfRoot = null;
    }
    if (this.fbxRoot) {
      this.bodyRoot.remove(this.fbxRoot);
      this.fbxRoot = null;
    }
    if (this.dorsalPlate) {
      this.dorsalPlate.parent?.remove(this.dorsalPlate);
      this.dorsalPlate.geometry.dispose();
      this.dorsalPlate = null;
    }
    if (this.dorsalPlateMat) {
      this.dorsalPlateMat.dispose();
      this.dorsalPlateMat = null;
    }
    if (this.dorsalPlateTex) {
      this.dorsalPlateTex.dispose();
      this.dorsalPlateTex = null;
    }
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    this.gltfActions = {};
    this.activeClipName = null;
    this.usingFbxRunner = false;
    this.rollClipDuration = SLIDE_DURATION;
    this.proceduralRoot.visible = false;
    this.pelvisGroup.visible = false;
  }

  /**
   * Attaches a real Mixamo FBX runner with mocap animations (run/jump/roll),
   * calibrated to 1.82 m height facing -Z, HDRI-safe PBR materials, root-motion
   * X/Z lock, and a live Los Kaka's dorsal plate anchored to Spine2.
   * Returns false if the FBX contains no renderable mesh (e.g. "Without Skin").
   */
  public attachFbxRunner(data: MixamoRunnerAssets): boolean {
    if (!hasRenderableMesh(data.model)) {
      console.warn(
        '[Player] Mixamo FBX files contain skeleton/mocap only ("Without Skin", 0 meshes).'
      );
      return false;
    }

    this.clearExternalRunner();

    const model = data.model;
    model.visible = true;

    // Force visibility, disable frustum culling on SkinnedMeshes, enable shadows & downscale/sanitize FBX materials
    const texCtx = createFbxTextureConversionContext();
    const materialEntries: FbxMaterialEntry[] = [];
    const seenMaterials = new Set<THREE.Material>();
    const registerMaterial = (
      mat: THREE.Material,
      meshName: string,
      isHairOrAlpha: boolean
    ) => {
      if (seenMaterials.has(mat) || !(mat instanceof THREE.MeshStandardMaterial)) return;
      seenMaterials.add(mat);
      materialEntries.push({
        material: mat,
        baseColor: mat.color.clone(),
        role: classifyFbxMaterialRole(mat.name, meshName, isHairOrAlpha)
      });
    };

    model.traverse((obj) => {
      obj.visible = true;
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.visible = true;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if (Array.isArray(mesh.material)) {
          const converted = mesh.material.map((m) =>
            convertFbxMaterialToPbr(m, mesh.name, texCtx)
          );
          mesh.material = converted.map((c) => c.material);
          for (const c of converted) {
            registerMaterial(c.material, mesh.name, c.isHairOrAlpha);
          }
        } else {
          const converted = convertFbxMaterialToPbr(mesh.material, mesh.name, texCtx);
          mesh.material = converted.material;
          registerMaterial(converted.material, mesh.name, converted.isHairOrAlpha);
        }
      }
    });

    // Dispose original oversized textures after every material has been converted
    for (const oldTex of texCtx.toDispose) {
      oldTex.dispose();
    }
    texCtx.toDispose.clear();
    texCtx.cache.clear();

    // Auto-scale to 1.82 m height (fallback 0.01 if height === 0 or NaN), face -Z, feet at y = 0
    const wrapper = new THREE.Group();
    wrapper.visible = true;
    model.position.set(0, 0, 0);
    model.rotation.set(0, Math.PI, 0);
    model.scale.set(1, 1, 1);
    wrapper.add(model);
    wrapper.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);

    const rawHeight = size.y;
    const scale =
      Number.isFinite(rawHeight) && rawHeight > 0.001
        ? 1.82 / rawHeight
        : 0.01;
    model.scale.setScalar(scale);
    wrapper.updateMatrixWorld(true);

    box.setFromObject(model);
    box.getCenter(center);
    if (
      !box.isEmpty() &&
      Number.isFinite(box.min.y) &&
      Number.isFinite(center.x) &&
      Number.isFinite(center.z)
    ) {
      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= box.min.y;
    } else {
      model.position.set(0, 0, 0);
    }
    wrapper.updateMatrixWorld(true);

    // Los Kaka's dorsal plate anchored to upper back bone (Spine2 / root fallback)
    const profile = this.getProfile();
    const dorsalTex = createDorsalPlateTexture(profile);
    const dorsalMat = new THREE.MeshStandardMaterial({
      map: dorsalTex,
      roughness: 0.68,
      metalness: 0.04,
      envMapIntensity: 0.35,
      transparent: true,
      alphaTest: 0.12,
      side: THREE.FrontSide
    });
    const dorsalGeo = new THREE.PlaneGeometry(0.36, 0.27);
    const dorsalMesh = new THREE.Mesh(dorsalGeo, dorsalMat);
    dorsalMesh.name = 'los_kakas_dorsal';
    dorsalMesh.frustumCulled = false;
    dorsalMesh.castShadow = false;
    dorsalMesh.receiveShadow = false;

    const backBone = findMixamoBackBone(model);
    if (backBone) {
      backBone.updateWorldMatrix(true, false);
      const boneWorldPos = new THREE.Vector3();
      const boneWorldQuat = new THREE.Quaternion();
      const boneWorldScale = new THREE.Vector3();
      backBone.matrixWorld.decompose(boneWorldPos, boneWorldQuat, boneWorldScale);

      // Place cleanly behind the upper back in world meters, facing +Z toward chase camera
      const targetLocalPos = new THREE.Vector3(
        boneWorldPos.x,
        boneWorldPos.y + 0.03,
        boneWorldPos.z + 0.165
      );
      backBone.worldToLocal(targetLocalPos);

      dorsalMesh.position.copy(targetLocalPos);
      dorsalMesh.quaternion.copy(boneWorldQuat).invert();
      dorsalMesh.scale.set(
        1 / Math.max(Math.abs(boneWorldScale.x), 0.0001),
        1 / Math.max(Math.abs(boneWorldScale.y), 0.0001),
        1 / Math.max(Math.abs(boneWorldScale.z), 0.0001)
      );
      backBone.add(dorsalMesh);
    } else {
      dorsalMesh.position.set(0, 1.24, 0.18);
      wrapper.add(dorsalMesh);
    }

    // Build and anchor unique lightweight 3D accessories per character to real Mixamo bones
    const headBone = findMixamoBoneByKeys(model, ['head']);
    const neckBone = findMixamoBoneByKeys(model, ['neck', 'spine2', 'spine1', 'spine']);
    const leftForeArmBone = findMixamoBoneByKeys(model, ['leftforearm']);
    const rightForeArmBone = findMixamoBoneByKeys(model, ['rightforearm']);
    const leftHandBone = findMixamoBoneByKeys(model, ['lefthand']);
    const rightHandBone = findMixamoBoneByKeys(model, ['righthand']);

    // Offsets calibrated against runner_run.fbx (Ch06) in world meters, facing -Z
    const kitoHeadband = buildHeadbandAccessory(0xedbb00, 0x004d98, 0xa50044, 0xedbb00);
    attachAccessoryToBone(
      headBone,
      wrapper,
      kitoHeadband,
      new THREE.Vector3(0, 0.132, -0.032),
      new THREE.Vector3(0, 1.735, -0.02)
    );

    const carlosSunglasses = buildCarlosSunglasses();
    attachAccessoryToBone(
      headBone,
      wrapper,
      carlosSunglasses,
      new THREE.Vector3(0, 0.094, -0.116),
      new THREE.Vector3(0, 1.698, -0.105)
    );

    const miguelCap = buildMiguelBackwardCap();
    attachAccessoryToBone(
      headBone,
      wrapper,
      miguelCap,
      new THREE.Vector3(0, 0.132, -0.026),
      new THREE.Vector3(0, 1.735, -0.015)
    );

    const joaquinHeadband = buildHeadbandAccessory(0xf0f4fa, 0x66b8e8, 0xf5c418, 0xf0f4fa);
    attachAccessoryToBone(
      headBone,
      wrapper,
      joaquinHeadband,
      new THREE.Vector3(0, 0.132, -0.032),
      new THREE.Vector3(0, 1.735, -0.02)
    );

    const attachWristband = (
      foreArmBone: THREE.Object3D | null,
      handBone: THREE.Object3D | null,
      side: -1 | 1,
      wristGroup: THREE.Group
    ) => {
      if (foreArmBone && handBone) {
        foreArmBone.updateWorldMatrix(true, false);
        handBone.updateWorldMatrix(true, false);
        const faPos = new THREE.Vector3().setFromMatrixPosition(foreArmBone.matrixWorld);
        const hPos = new THREE.Vector3().setFromMatrixPosition(handBone.matrixWorld);
        const wristWorldPos = faPos.clone().lerp(hPos, 0.78);
        const dir = hPos.clone().sub(faPos).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const worldOffset = wristWorldPos.clone().sub(faPos);
        attachAccessoryToBone(foreArmBone, wrapper, wristGroup, worldOffset, wristWorldPos, q);
      } else {
        const q = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          side * (Math.PI / 2)
        );
        attachAccessoryToBone(
          handBone,
          wrapper,
          wristGroup,
          new THREE.Vector3(side * 0.04, 0, 0),
          new THREE.Vector3(side * 0.64, 1.46, 0.03),
          q
        );
      }
    };

    const joaquinLeftWrist = buildJoaquinWristband();
    attachWristband(leftForeArmBone, leftHandBone, -1, joaquinLeftWrist);

    const joaquinRightWrist = buildJoaquinWristband();
    attachWristband(rightForeArmBone, rightHandBone, 1, joaquinRightWrist);

    const cartesBeanie = buildCartesBeanie();
    attachAccessoryToBone(
      headBone,
      wrapper,
      cartesBeanie,
      new THREE.Vector3(0, 0.132, -0.026),
      new THREE.Vector3(0, 1.735, -0.015)
    );

    const cartesHeadphones = buildCartesNeckHeadphones();
    attachAccessoryToBone(
      neckBone,
      wrapper,
      cartesHeadphones,
      new THREE.Vector3(0, 0.01, 0.0),
      new THREE.Vector3(0, 1.56, 0.025)
    );

    this.fbxMaterialEntries = materialEntries;
    this.fbxAccessories = {
      kito: [kitoHeadband],
      carlos: [carlosSunglasses],
      miguel: [miguelCap],
      joaquin: [joaquinHeadband, joaquinLeftWrist, joaquinRightWrist],
      cartes: [cartesBeanie, cartesHeadphones]
    };

    // Explicitly hide entire procedural rig tree and mount visible FBX runner
    this.proceduralRoot.visible = false;
    this.pelvisGroup.visible = false;
    this.dorsalPlate = dorsalMesh;
    this.dorsalPlateMat = dorsalMat;
    this.dorsalPlateTex = dorsalTex;
    this.fbxRoot = wrapper;
    this.usingFbxRunner = true;
    this.bodyRoot.add(wrapper);

    // Apply initial character skin (tint, ±3% proportion & active 3D accessories)
    this.applyFbxSkin(profile);

    // Clean Mixamo AnimationMixer with Hips X/Z root-motion lock & bone prefix mapping
    const boneMap = buildMixamoBoneMap(model);
    const mixer = new THREE.AnimationMixer(model);
    this.mixer = mixer;

    const rawRun = data.clips.run ?? data.clips.jump ?? data.clips.roll;
    if (rawRun) {
      const runClip = sanitizeMixamoClip(rawRun, 'Run', boneMap);
      const runAction = mixer.clipAction(runClip);
      runAction.setLoop(THREE.LoopRepeat, Infinity);
      this.gltfActions.Run = runAction;

      const idleClip = runClip.clone();
      idleClip.name = 'Idle';
      const idleAction = mixer.clipAction(idleClip);
      idleAction.setLoop(THREE.LoopRepeat, Infinity);
      this.gltfActions.Idle = idleAction;
    }
    if (data.clips.jump) {
      const jumpClip = sanitizeMixamoClip(data.clips.jump, 'Jump', boneMap);
      const jumpAction = mixer.clipAction(jumpClip);
      jumpAction.setLoop(THREE.LoopOnce, 1);
      jumpAction.clampWhenFinished = true;
      this.gltfActions.Jump = jumpAction;
    }
    if (data.clips.roll) {
      const rollClip = sanitizeMixamoClip(data.clips.roll, 'Roll', boneMap);
      this.rollClipDuration = Math.max(0.25, rollClip.duration);
      const rollAction = mixer.clipAction(rollClip);
      rollAction.setLoop(THREE.LoopOnce, 1);
      rollAction.clampWhenFinished = true;
      this.gltfActions.Roll = rollAction;
    }

    // Start Run clip immediately with action.reset().play() and evaluate frame 0
    const initialAction = this.gltfActions.Run ?? this.gltfActions.Idle;
    if (initialAction) {
      initialAction.reset();
      initialAction.enabled = true;
      initialAction.setEffectiveWeight(1);
      initialAction.setEffectiveTimeScale(1);
      initialAction.play();
      this.activeClipName = this.gltfActions.Run ? 'Run' : 'Idle';
    }
    mixer.update(0);
    return true;
  }

  /**
   * Optionally attaches a rigged runner.glb model with THREE.AnimationMixer
   * supporting Run / Jump / Roll / Idle clips. Keeps the procedural HD Los Kaka's
   * runner intact whenever no GLB is supplied.
   */
  public attachGltfModel(gltf: GLTF): void {
    this.clearExternalRunner();

    const modelScene = gltf.scene;
    enableShadows(modelScene);

    // Normalize imported model scale to ~1.80 m height with feet planted at y = 0
    const wrapper = new THREE.Group();
    wrapper.add(modelScene);

    const box = new THREE.Box3().setFromObject(modelScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    if (size.y > 0.001) {
      const targetHeight = 1.8;
      const scale = targetHeight / size.y;
      modelScene.scale.multiplyScalar(scale);
      box.setFromObject(modelScene);
      box.getCenter(center);
      modelScene.position.x -= center.x;
      modelScene.position.z -= center.z;
      modelScene.position.y -= box.min.y;
    }

    this.gltfRoot = wrapper;
    this.proceduralRoot.visible = false;
    this.pelvisGroup.visible = false;
    this.bodyRoot.add(wrapper);

    const mixer = new THREE.AnimationMixer(modelScene);
    this.mixer = mixer;

    const findClip = (
      exact: string,
      patterns: readonly string[]
    ): THREE.AnimationClip | undefined => {
      const lowerExact = exact.toLowerCase();
      return (
        gltf.animations.find((c) => c.name.trim().toLowerCase() === lowerExact) ??
        gltf.animations.find((c) =>
          patterns.some((p) => c.name.toLowerCase().includes(p))
        )
      );
    };

    const runClip = findClip('Run', ['run', 'sprint', 'jog']) ?? gltf.animations[0];
    const jumpClip = findClip('Jump', ['jump', 'leap', 'air']);
    const rollClip = findClip('Roll', ['roll', 'slide', 'crouch', 'duck']);
    const idleClip = findClip('Idle', ['idle', 'stand', 'breathe']) ?? runClip;

    if (runClip) {
      const action = mixer.clipAction(runClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      this.gltfActions.Run = action;
    }
    if (jumpClip) {
      const action = mixer.clipAction(jumpClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      this.gltfActions.Jump = action;
    }
    if (rollClip) {
      const action = mixer.clipAction(rollClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      this.gltfActions.Roll = action;
    }
    if (idleClip) {
      const action = mixer.clipAction(idleClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      this.gltfActions.Idle = action;
    }

    this.playGltfClip('Idle', 1);
  }

  private playGltfClip(
    target: 'Run' | 'Jump' | 'Roll' | 'Idle',
    speedScale = 1
  ): void {
    const desired =
      this.gltfActions[target] ??
      this.gltfActions.Run ??
      this.gltfActions.Idle;
    if (!desired) return;

    const resolvedName: 'Run' | 'Jump' | 'Roll' | 'Idle' = this.gltfActions[target]
      ? target
      : this.gltfActions.Run
        ? 'Run'
        : 'Idle';

    const fadeDuration = this.usingFbxRunner ? 0.12 : 0.14;

    if (this.activeClipName !== resolvedName) {
      const prev = this.activeClipName ? this.gltfActions[this.activeClipName] : undefined;
      if (prev !== desired) {
        desired.reset();
        desired.enabled = true;
        desired.setEffectiveWeight(1);
        desired.play();
        if (prev) {
          prev.crossFadeTo(desired, fadeDuration, false);
        }
      }
      this.activeClipName = resolvedName;
    }

    desired.setEffectiveTimeScale(speedScale);
  }

  public get x(): number {
    return this.group.position.x;
  }

  public get y(): number {
    return this.group.position.y;
  }

  public get previousY(): number {
    return this.lastGroundY;
  }

  public moveLeft(): void {
    if (this.lane > -1) {
      this.lane = (this.lane - 1) as LaneIndex;
    }
  }

  public moveRight(): void {
    if (this.lane < 1) {
      this.lane = (this.lane + 1) as LaneIndex;
    }
  }

  public jump(): void {
    if (this.jetpackActive || !this.isGrounded) return;
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;
    this.rollAngle = 0;
    this.isGrounded = false;
    const profile = this.getProfile();
    const boostMul = this.superJumpActive ? SUPER_JUMP_MULTIPLIER : 1.0;
    this.vy = JUMP_VELOCITY * profile.jumpMultiplier * boostMul;
  }

  public slide(): void {
    if (this.jetpackActive) return;
    if (!this.isGrounded) {
      this.vy = Math.min(this.vy, FAST_FALL_VELOCITY);
      this.pendingSlide = true;
      return;
    }
    this.isSliding = true;
    this.slideTimer = SLIDE_DURATION;
    this.rollAngle = 0;
  }

  public setGroundY(nextGroundY: number): void {
    this.groundY = nextGroundY;
  }

  public update(dt: number, speed: number, isRunning = true): void {
    this.lastGroundY = this.group.position.y;
    this.fxElapsed += dt;

    // Smooth lateral lane switch (CARLOS passive gets ultra-agile response)
    const profile = this.getProfile();
    const targetX = this.lane * LANE_WIDTH;
    const prevX = this.group.position.x;
    const stiffness = LANE_STIFFNESS * profile.laneAgilityMultiplier;
    const lerpAlpha = 1 - Math.exp(-stiffness * dt);
    this.group.position.x = prevX + (targetX - prevX) * lerpAlpha;

    // Progressive lateral banking lean when shifting lanes
    const lateralVel = (this.group.position.x - prevX) / Math.max(dt, 0.0001);
    const targetTilt = THREE.MathUtils.clamp(-lateralVel * 0.032, -0.34, 0.34);
    this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 13);
    this.bodyRoot.rotation.z = this.tilt;

    // Vertical physics (Jetpack flight at y = 6.2 vs standard parkour gravity)
    if (this.jetpackActive) {
      this.isGrounded = false;
      this.isSliding = false;
      this.slideTimer = 0;
      this.vy = 0;
      const hoverY = JETPACK_FLIGHT_Y + Math.sin(this.fxElapsed * 5.2) * 0.14;
      this.group.position.y += (hoverY - this.group.position.y) * Math.min(1, dt * 6.5);
    } else if (!this.isGrounded || this.group.position.y > this.groundY + 0.02) {
      this.isGrounded = false;
      this.vy -= GRAVITY * dt;
      this.group.position.y += this.vy * dt;

      if (this.group.position.y <= this.groundY) {
        this.group.position.y = this.groundY;
        this.vy = 0;
        this.isGrounded = true;
        if (this.pendingSlide) {
          this.pendingSlide = false;
          this.isSliding = true;
          this.slideTimer = SLIDE_DURATION;
          this.rollAngle = 0;
        }
      }
    } else {
      this.group.position.y = this.groundY;
      this.vy = 0;
    }

    // Slide timer
    if (this.isSliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.slideTimer = 0;
        this.rollAngle = 0;
      }
    }

    // Decay selection showcase pulse
    if (this.selectionPulse > 0) {
      this.selectionPulse = Math.max(0, this.selectionPulse - dt * 3.2);
    }

    // Animate active Power-Up visual rigs
    if (this.shieldActive) {
      this.shieldGroup.visible = true;
      this.shieldGroup.position.y = this.isSliding ? 0.62 : 0.96;
      this.shieldRing.rotation.z += dt * 2.4;
      this.shieldRing.rotation.y += dt * 1.4;
      this.shieldSphereMat.opacity = 0.14 + Math.sin(this.fxElapsed * 4.5) * 0.04;
    }
    if (this.jetpackActive) {
      this.jetpackGroup.visible = true;
      for (let i = 0; i < this.jetpackFlames.length; i++) {
        const flicker = 0.8 + Math.sin(this.fxElapsed * 38 + i * 2.4) * 0.35;
        this.jetpackFlames[i].scale.set(0.95, flicker, 0.95);
      }
    }
    if (this.superJumpActive) {
      const pulse = 1.0 + Math.sin(this.fxElapsed * 9.0) * 0.12;
      for (const ring of this.superJumpRings) {
        ring.scale.setScalar(pulse);
      }
    }

    if (this.mixer && (this.fbxRoot || this.gltfRoot)) {
      // Mixamo FBX / GLB mocap runner playback (Run / Jump / Roll / Idle)
      const targetClip: 'Run' | 'Jump' | 'Roll' | 'Idle' = this.jetpackActive
        ? 'Jump'
        : this.isSliding
          ? 'Roll'
          : !this.isGrounded
            ? 'Jump'
            : isRunning || this.usingFbxRunner
              ? 'Run'
              : 'Idle';

      let speedScale = 1;
      if (this.usingFbxRunner) {
        if (targetClip === 'Run') {
          if (isRunning) {
            const speedRatio = THREE.MathUtils.clamp((speed - 16) / 18, 0, 1);
            speedScale = THREE.MathUtils.lerp(1.05, 1.45, speedRatio);
          } else {
            // Smooth athletic warm-up stride on READY screen so Mixamo animation is immediately visible
            speedScale = 0.65;
          }
        } else if (targetClip === 'Roll') {
          speedScale = THREE.MathUtils.clamp(this.rollClipDuration / SLIDE_DURATION, 1.0, 2.2);
        } else if (this.jetpackActive) {
          speedScale = 0.35;
        }
      } else {
        speedScale = targetClip === 'Run' ? THREE.MathUtils.clamp(speed / 16, 0.85, 1.8) : 1;
      }

      this.playGltfClip(targetClip, speedScale);

      const fallbackSlideCompress = this.isSliding && !this.gltfActions.Roll ? 0.62 : 1;
      this.bodyRoot.scale.y += (fallbackSlideCompress - this.bodyRoot.scale.y) * Math.min(1, dt * 18);
      this.bodyRoot.position.y += (0 - this.bodyRoot.position.y) * Math.min(1, dt * 16);
      const targetPitch = this.jetpackActive ? -0.35 : 0;
      this.bodyRoot.rotation.x += (targetPitch - this.bodyRoot.rotation.x) * Math.min(1, dt * 12);
      this.mixer.update(dt);
    } else {
      // Procedural high-fluidity parkour animation (default Los Kaka's HD runner)
      if (isRunning) {
        this.runPhase += dt * (speed * 0.64);
      } else {
        this.runPhase += dt * 2.5;
      }

      const blend = Math.min(1, dt * 16);
      const targetScaleY = this.isSliding ? 0.62 : 1;
      this.bodyRoot.scale.y += (targetScaleY - this.bodyRoot.scale.y) * Math.min(1, dt * 18);

      if (this.jetpackActive) {
        // Heroic aerodynamic Jetpack flight pose
        const hoverSway = Math.sin(this.fxElapsed * 6.0) * 0.05;
        this.bodyRoot.position.y += (0.06 - this.bodyRoot.position.y) * blend;
        this.bodyRoot.rotation.x += (-0.34 - this.bodyRoot.rotation.x) * blend;

        this.pelvisGroup.rotation.y += (0 - this.pelvisGroup.rotation.y) * blend;
        this.pelvisGroup.rotation.z += (hoverSway - this.pelvisGroup.rotation.z) * blend;

        this.torso.rotation.x += (-0.28 - this.torso.rotation.x) * blend;
        this.torso.rotation.y += (0 - this.torso.rotation.y) * blend;
        this.head.rotation.x += (0.42 - this.head.rotation.x) * blend;
        this.head.rotation.y += (0 - this.head.rotation.y) * blend;

        this.leftLeg.hip.rotation.x += (-0.36 + hoverSway - this.leftLeg.hip.rotation.x) * blend;
        this.leftLeg.knee.rotation.x += (-0.34 - this.leftLeg.knee.rotation.x) * blend;
        this.leftLeg.ankle.rotation.x += (-0.35 - this.leftLeg.ankle.rotation.x) * blend;

        this.rightLeg.hip.rotation.x += (-0.48 - hoverSway - this.rightLeg.hip.rotation.x) * blend;
        this.rightLeg.knee.rotation.x += (-0.26 - this.rightLeg.knee.rotation.x) * blend;
        this.rightLeg.ankle.rotation.x += (-0.38 - this.rightLeg.ankle.rotation.x) * blend;

        this.leftArm.shoulder.rotation.x += (0.35 - this.leftArm.shoulder.rotation.x) * blend;
        this.leftArm.shoulder.rotation.z += (-0.55 - this.leftArm.shoulder.rotation.z) * blend;
        this.leftArm.elbow.rotation.x += (0.45 - this.leftArm.elbow.rotation.x) * blend;

        this.rightArm.shoulder.rotation.x += (0.35 - this.rightArm.shoulder.rotation.x) * blend;
        this.rightArm.shoulder.rotation.z += (0.55 - this.rightArm.shoulder.rotation.z) * blend;
        this.rightArm.elbow.rotation.x += (0.45 - this.rightArm.elbow.rotation.x) * blend;
      } else if (this.isSliding) {
        // Smooth compact forward parkour tuck-and-roll
        const slideProgress = 1 - THREE.MathUtils.clamp(this.slideTimer / SLIDE_DURATION, 0, 1);
        const tuckPulse = Math.sin(slideProgress * Math.PI);
        this.rollAngle = -slideProgress * Math.PI * 2;
        this.bodyRoot.position.y += (-0.18 - this.bodyRoot.position.y) * blend;
        this.bodyRoot.rotation.x += (this.rollAngle * 0.16 - this.bodyRoot.rotation.x) * blend;

        this.pelvisGroup.rotation.y += (0 - this.pelvisGroup.rotation.y) * blend;
        this.pelvisGroup.rotation.z += (0 - this.pelvisGroup.rotation.z) * blend;

        this.torso.rotation.x += (-(0.72 + tuckPulse * 0.24) - this.torso.rotation.x) * blend;
        this.torso.rotation.y += (0 - this.torso.rotation.y) * blend;
        this.head.rotation.x += (0.45 - this.head.rotation.x) * blend;
        this.head.rotation.y += (0 - this.head.rotation.y) * blend;

        this.leftLeg.hip.rotation.x += (1.18 - this.leftLeg.hip.rotation.x) * blend;
        this.leftLeg.knee.rotation.x += (-1.58 - this.leftLeg.knee.rotation.x) * blend;
        this.leftLeg.ankle.rotation.x += (0.35 - this.leftLeg.ankle.rotation.x) * blend;

        this.rightLeg.hip.rotation.x += (0.88 - this.rightLeg.hip.rotation.x) * blend;
        this.rightLeg.knee.rotation.x += (-1.42 - this.rightLeg.knee.rotation.x) * blend;
        this.rightLeg.ankle.rotation.x += (0.28 - this.rightLeg.ankle.rotation.x) * blend;

        this.leftArm.shoulder.rotation.x += (0.88 - this.leftArm.shoulder.rotation.x) * blend;
        this.leftArm.shoulder.rotation.z += (0.28 - this.leftArm.shoulder.rotation.z) * blend;
        this.leftArm.elbow.rotation.x += (1.38 - this.leftArm.elbow.rotation.x) * blend;

        this.rightArm.shoulder.rotation.x += (0.76 - this.rightArm.shoulder.rotation.x) * blend;
        this.rightArm.shoulder.rotation.z += (-0.28 - this.rightArm.shoulder.rotation.z) * blend;
        this.rightArm.elbow.rotation.x += (1.38 - this.rightArm.elbow.rotation.x) * blend;
      } else if (!this.isGrounded) {
        // Explosive parkour leap: high knee drive, open arms for aerial balance
        const riseFactor = THREE.MathUtils.clamp(this.vy / JUMP_VELOCITY, -1, 1);
        this.bodyRoot.position.y += (0 - this.bodyRoot.position.y) * blend;
        this.bodyRoot.rotation.x += (0 - this.bodyRoot.rotation.x) * blend;

        this.pelvisGroup.rotation.y += (-0.08 - this.pelvisGroup.rotation.y) * blend;
        this.pelvisGroup.rotation.z += (0.04 - this.pelvisGroup.rotation.z) * blend;

        this.torso.rotation.x += (-0.24 + riseFactor * 0.1 - this.torso.rotation.x) * blend;
        this.torso.rotation.y += (0.14 - this.torso.rotation.y) * blend;
        this.head.rotation.x += (0.12 - this.head.rotation.x) * blend;
        this.head.rotation.y += (-0.06 - this.head.rotation.y) * blend;

        // Explosive high lead knee tuck, trailing leg stretched back
        this.leftLeg.hip.rotation.x += (1.06 + riseFactor * 0.12 - this.leftLeg.hip.rotation.x) * blend;
        this.leftLeg.knee.rotation.x += (-1.45 - this.leftLeg.knee.rotation.x) * blend;
        this.leftLeg.ankle.rotation.x += (0.42 - this.leftLeg.ankle.rotation.x) * blend;

        this.rightLeg.hip.rotation.x += (-0.56 - this.rightLeg.hip.rotation.x) * blend;
        this.rightLeg.knee.rotation.x += (-0.38 - this.rightLeg.knee.rotation.x) * blend;
        this.rightLeg.ankle.rotation.x += (-0.32 - this.rightLeg.ankle.rotation.x) * blend;

        // Arms wide open in parkour balance pose
        this.leftArm.shoulder.rotation.x += (0.48 - this.leftArm.shoulder.rotation.x) * blend;
        this.leftArm.shoulder.rotation.z += (-1.02 - this.leftArm.shoulder.rotation.z) * blend;
        this.leftArm.elbow.rotation.x += (0.52 - this.leftArm.elbow.rotation.x) * blend;

        this.rightArm.shoulder.rotation.x += (-0.42 - this.rightArm.shoulder.rotation.x) * blend;
        this.rightArm.shoulder.rotation.z += (1.02 - this.rightArm.shoulder.rotation.z) * blend;
        this.rightArm.elbow.rotation.x += (0.58 - this.rightArm.elbow.rotation.x) * blend;
      } else if (isRunning) {
        // High-fluidity athletic sprint: pelvic sway, counter-twist torso, crisp knee & ankle push-off
        const s = Math.sin(this.runPhase);
        const c = Math.cos(this.runPhase);
        const speedNorm = THREE.MathUtils.clamp((speed - 14) / 20, 0, 1);
        const forwardLean = -(0.22 + speedNorm * 0.11);

        this.bodyRoot.rotation.x += (0 - this.bodyRoot.rotation.x) * blend;
        this.bodyRoot.position.y = Math.abs(c) * 0.105;

        // Dynamic pelvic hip counter-rotation & subtle vertical hip drop
        this.pelvisGroup.rotation.y = -s * 0.12;
        this.pelvisGroup.rotation.z = c * 0.055;

        // Opposing torso torsion stabilizes the head & amplifies athletic stride
        this.torso.rotation.x += (forwardLean - this.torso.rotation.x) * blend;
        this.torso.rotation.y = s * 0.24;
        this.head.rotation.x = -forwardLean * 0.75;
        this.head.rotation.y = -s * 0.1;

        // Legs: full hip drive, snappy knee recovery, athletic ankle push-off
        const leftHip = s * 0.96;
        const rightHip = -s * 0.96;
        const leftKnee = -Math.max(0.12, (-c * 0.78 + 0.54) * 1.18);
        const rightKnee = -Math.max(0.12, (c * 0.78 + 0.54) * 1.18);

        this.leftLeg.hip.rotation.x = leftHip;
        this.leftLeg.knee.rotation.x = leftKnee;
        this.leftLeg.ankle.rotation.x = Math.max(-0.42, Math.min(0.45, -c * 0.36));

        this.rightLeg.hip.rotation.x = rightHip;
        this.rightLeg.knee.rotation.x = rightKnee;
        this.rightLeg.ankle.rotation.x = Math.max(-0.42, Math.min(0.45, c * 0.36));

        // Arms: opposite phase to legs with tight elbow pump & banking flare
        const bankArmBias = this.tilt * 0.45;
        this.leftArm.shoulder.rotation.x = -s * 0.98;
        this.leftArm.shoulder.rotation.z += (-0.12 + bankArmBias - this.leftArm.shoulder.rotation.z) * blend;
        this.leftArm.elbow.rotation.x = 1.1 + Math.max(0, -s) * 0.46;
        this.leftArm.hand.rotation.x = -0.15;

        this.rightArm.shoulder.rotation.x = s * 0.98;
        this.rightArm.shoulder.rotation.z += (0.12 + bankArmBias - this.rightArm.shoulder.rotation.z) * blend;
        this.rightArm.elbow.rotation.x = 1.1 + Math.max(0, s) * 0.46;
        this.rightArm.hand.rotation.x = -0.15;
      } else {
        // Confident READY showcase stance highlighting back jersey name/number & character switch pop
        const breathe = Math.sin(this.runPhase);
        const popLift = Math.sin(this.selectionPulse * Math.PI) * 0.14;
        const popTwist = Math.sin(this.selectionPulse * Math.PI * 2) * 0.18;

        this.bodyRoot.rotation.x = 0;
        this.bodyRoot.position.y = breathe * 0.022 + popLift;

        this.pelvisGroup.rotation.y = 0.06 + popTwist * 0.5;
        this.pelvisGroup.rotation.z = breathe * 0.015;

        this.torso.rotation.x = -0.05 + breathe * 0.02;
        this.torso.rotation.y = 0.05 + breathe * 0.03 + popTwist;
        this.head.rotation.x = 0.04;
        this.head.rotation.y = -0.06 - popTwist * 0.4;

        this.leftLeg.hip.rotation.x = 0.12;
        this.leftLeg.knee.rotation.x = -0.2;
        this.leftLeg.ankle.rotation.x = 0.06;

        this.rightLeg.hip.rotation.x = -0.12;
        this.rightLeg.knee.rotation.x = -0.15;
        this.rightLeg.ankle.rotation.x = 0.04;

        this.leftArm.shoulder.rotation.x = 0.1 + breathe * 0.04;
        this.leftArm.shoulder.rotation.z = -0.16 - popLift * 1.4;
        this.leftArm.elbow.rotation.x = 0.44;

        this.rightArm.shoulder.rotation.x = -0.08 - breathe * 0.04;
        this.rightArm.shoulder.rotation.z = 0.16 + popLift * 1.4;
        this.rightArm.elbow.rotation.x = 0.38;
      }
    }

    // Keep contact shadow planted cleanly on surface beneath runner
    const heightAboveGround = Math.max(0, this.group.position.y - this.groundY);
    const shadowScale = THREE.MathUtils.clamp(1 - heightAboveGround * 0.14, 0.34, 1);
    this.shadowMesh.position.set(this.group.position.x, this.groundY + 0.03, this.group.position.z);
    this.shadowMesh.scale.setScalar(shadowScale);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
      0.38 - heightAboveGround * 0.055,
      0.06,
      0.38
    );
  }

  public getCollectCenter(out: THREE.Vector3): THREE.Vector3 {
    const centerY = this.group.position.y + (this.isSliding ? 0.55 : 0.95);
    return out.set(this.group.position.x, centerY, this.group.position.z);
  }

  public getFeetPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.group.position.x, this.group.position.y, this.group.position.z);
  }

  public getBounds(): PlayerBounds {
    const halfWidth = 0.34;
    const halfDepth = 0.3;
    const height = this.isSliding ? 0.92 : 1.82;
    this.bounds.minX = this.group.position.x - halfWidth;
    this.bounds.maxX = this.group.position.x + halfWidth;
    this.bounds.minY = this.group.position.y;
    this.bounds.maxY = this.group.position.y + height;
    this.bounds.minZ = this.group.position.z - halfDepth;
    this.bounds.maxZ = this.group.position.z + halfDepth;
    return this.bounds;
  }

  public reset(): void {
    this.lane = 0;
    this.vy = 0;
    this.groundY = 0;
    this.lastGroundY = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;
    this.runPhase = 0;
    this.fxElapsed = 0;
    this.tilt = 0;
    this.rollAngle = 0;
    this.selectionPulse = 0;
    this.setShieldActive(false);
    this.setJetpackActive(false);
    this.setSuperJumpActive(false);
    this.group.position.set(0, 0, 0);
    this.bodyRoot.rotation.set(0, 0, 0);
    this.bodyRoot.scale.set(1, 1, 1);
    this.bodyRoot.position.set(0, 0, 0);
    this.pelvisGroup.rotation.set(0, 0, 0);
    this.torso.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.shadowMesh.position.set(0, 0.03, 0);
    this.shadowMesh.scale.setScalar(1);
    if (this.mixer && (this.fbxRoot || this.gltfRoot)) {
      this.playGltfClip(this.usingFbxRunner ? 'Run' : 'Idle', this.usingFbxRunner ? 0.65 : 1);
      this.mixer.update(0);
    }
  }
}
