import * as THREE from 'three';

export const LANE_WIDTH = 2.6;
export type LaneIndex = -1 | 0 | 1;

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
const FAST_FALL_VELOCITY = -25;
const SLIDE_DURATION = 0.62;
const LANE_STIFFNESS = 16;

export class Player {
  public readonly group = new THREE.Group();
  public readonly shadowMesh: THREE.Mesh;

  public lane: LaneIndex = 0;
  public vy = 0;
  public groundY = 0;
  public isGrounded = true;
  public isSliding = false;
  public slideTimer = 0;

  private runPhase = 0;
  private tilt = 0;
  private lastGroundY = 0;
  private pendingSlide = false;
  private readonly bodyRoot = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly leftLeg: THREE.Group;
  private readonly rightLeg: THREE.Group;
  private readonly head: THREE.Group;
  private readonly bounds: PlayerBounds = {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0
  };

  constructor() {
    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.58,
      metalness: 0.15
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf5b93b,
      emissive: 0x6b4500,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.25
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.72,
      metalness: 0.1
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xe2b18d,
      roughness: 0.65,
      metalness: 0.05
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.5,
      metalness: 0.1
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.45,
      metalness: 0.2
    });

    // Torso
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.32), jacketMat);
    chest.position.y = 0.36;
    chest.castShadow = true;
    this.torso.add(chest);

    // Reflective jacket stripe & compact backpack
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.09, 0.34), stripeMat);
    stripe.position.y = 0.42;
    this.torso.add(stripe);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.18), pantsMat);
    pack.position.set(0, 0.38, 0.22);
    pack.castShadow = true;
    this.torso.add(pack);

    const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.19), stripeMat);
    packStrip.position.set(0, 0.46, 0.23);
    this.torso.add(packStrip);

    this.torso.position.y = 0.82;
    this.bodyRoot.add(this.torso);

    // Head + backwards cap
    this.head = new THREE.Group();
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.15, 0.39), capMat);
    capCrown.position.y = 0.14;
    this.head.add(capCrown);

    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.2), capMat);
    capBrim.position.set(0, 0.09, 0.24);
    this.head.add(capBrim);

    this.head.position.set(0, 0.94, 0);
    this.torso.add(this.head);

    // Limbs helper
    const makeArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.64, 0);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), jacketMat);
      upper.position.y = -0.24;
      upper.castShadow = true;
      pivot.add(upper);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), skinMat);
      hand.position.y = -0.56;
      pivot.add(hand);
      return pivot;
    };

    const makeLeg = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.16, 0.82, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.66, 0.22), pantsMat);
      leg.position.y = -0.34;
      leg.castShadow = true;
      pivot.add(leg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), shoeMat);
      shoe.position.set(0, -0.73, -0.05);
      shoe.castShadow = true;
      pivot.add(shoe);
      return pivot;
    };

    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.torso.add(this.leftArm, this.rightArm);

    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.bodyRoot.add(this.leftLeg, this.rightLeg);

    this.group.add(this.bodyRoot);

    // Soft contact shadow directly on the surface below the player
    const shadowGeo = new THREE.CircleGeometry(0.62, 18);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.position.y = 0.03;

    this.reset();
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
    if (!this.isGrounded) return;
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;
    this.isGrounded = false;
    this.vy = JUMP_VELOCITY;
  }

  public slide(): void {
    if (!this.isGrounded) {
      this.vy = Math.min(this.vy, FAST_FALL_VELOCITY);
      this.pendingSlide = true;
      return;
    }
    this.isSliding = true;
    this.slideTimer = SLIDE_DURATION;
  }

  public setGroundY(nextGroundY: number): void {
    this.groundY = nextGroundY;
  }

  public update(dt: number, speed: number, isRunning = true): void {
    this.lastGroundY = this.group.position.y;

    // Smooth lateral lane switch
    const targetX = this.lane * LANE_WIDTH;
    const prevX = this.group.position.x;
    const lerpAlpha = 1 - Math.exp(-LANE_STIFFNESS * dt);
    this.group.position.x = prevX + (targetX - prevX) * lerpAlpha;

    // Banking lean when shifting lanes
    const lateralVel = (this.group.position.x - prevX) / Math.max(dt, 0.0001);
    const targetTilt = THREE.MathUtils.clamp(-lateralVel * 0.025, -0.26, 0.26);
    this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 14);
    this.bodyRoot.rotation.z = this.tilt;

    // Vertical physics
    if (!this.isGrounded || this.group.position.y > this.groundY + 0.02) {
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
      }
    }

    // Procedural animation
    if (isRunning) {
      this.runPhase += dt * (speed * 0.62);
    } else {
      this.runPhase += dt * 3.0;
    }

    const targetScaleY = this.isSliding ? 0.56 : 1;
    const targetPosY = this.isSliding ? -0.14 : 0;
    this.bodyRoot.scale.y += (targetScaleY - this.bodyRoot.scale.y) * Math.min(1, dt * 18);
    this.bodyRoot.position.y += (targetPosY - this.bodyRoot.position.y) * Math.min(1, dt * 18);

    if (this.isSliding) {
      this.torso.rotation.x = 0.55;
      this.leftLeg.rotation.x = -0.8;
      this.rightLeg.rotation.x = 0.35;
      this.leftArm.rotation.x = -0.9;
      this.rightArm.rotation.x = -0.6;
    } else if (!this.isGrounded) {
      this.torso.rotation.x = -0.18;
      this.leftLeg.rotation.x = 0.65;
      this.rightLeg.rotation.x = -0.55;
      this.leftArm.rotation.x = -0.75;
      this.rightArm.rotation.x = 0.55;
    } else if (isRunning) {
      const swing = Math.sin(this.runPhase);
      this.torso.rotation.x = -0.14;
      this.leftLeg.rotation.x = swing * 0.85;
      this.rightLeg.rotation.x = -swing * 0.85;
      this.leftArm.rotation.x = -swing * 0.9;
      this.rightArm.rotation.x = swing * 0.9;
      this.bodyRoot.position.y = Math.abs(Math.sin(this.runPhase)) * 0.09;
    } else {
      // Idle breathing on start screen
      const breathe = Math.sin(this.runPhase);
      this.torso.rotation.x = -0.04;
      this.leftLeg.rotation.x = 0.05;
      this.rightLeg.rotation.x = -0.05;
      this.leftArm.rotation.x = breathe * 0.06;
      this.rightArm.rotation.x = -breathe * 0.06;
      this.bodyRoot.position.y = breathe * 0.025;
    }

    // Keep shadow planted on current ground surface beneath the player
    const heightAboveGround = Math.max(0, this.group.position.y - this.groundY);
    const shadowScale = THREE.MathUtils.clamp(1 - heightAboveGround * 0.14, 0.42, 1);
    this.shadowMesh.position.set(this.group.position.x, this.groundY + 0.03, this.group.position.z);
    this.shadowMesh.scale.setScalar(shadowScale);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity =
      THREE.MathUtils.clamp(0.42 - heightAboveGround * 0.07, 0.1, 0.42);
  }

  public getCollectCenter(out: THREE.Vector3): THREE.Vector3 {
    const centerY = this.group.position.y + (this.isSliding ? 0.55 : 0.95);
    return out.set(this.group.position.x, centerY, this.group.position.z);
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
    this.tilt = 0;
    this.group.position.set(0, 0, 0);
    this.bodyRoot.rotation.set(0, 0, 0);
    this.bodyRoot.scale.set(1, 1, 1);
    this.bodyRoot.position.set(0, 0, 0);
    this.shadowMesh.position.set(0, 0.03, 0);
    this.shadowMesh.scale.setScalar(1);
  }
}
