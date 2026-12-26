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

interface ArticulatedArm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
}

interface ArticulatedLeg {
  hip: THREE.Group;
  knee: THREE.Group;
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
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

  private runPhase = 0;
  private tilt = 0;
  private lastGroundY = 0;
  private pendingSlide = false;
  private rollAngle = 0;

  private readonly bodyRoot = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly leftArm: ArticulatedArm;
  private readonly rightArm: ArticulatedArm;
  private readonly leftLeg: ArticulatedLeg;
  private readonly rightLeg: ArticulatedLeg;

  private readonly bounds: PlayerBounds = {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0
  };

  constructor() {
    // Matte high-contrast PBR materials (zero specular burn)
    const hoodieMat = new THREE.MeshStandardMaterial({
      color: 0xb51212,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.25
    });
    const hoodieShadeMat = new THREE.MeshStandardMaterial({
      color: 0x870d0d,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    const drawstringMat = new THREE.MeshStandardMaterial({
      color: 0xcfd4dc,
      roughness: 0.8,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    const zipperMat = new THREE.MeshStandardMaterial({
      color: 0x616b78,
      roughness: 0.48,
      metalness: 0.6,
      envMapIntensity: 0.45
    });
    const joggersMat = new THREE.MeshStandardMaterial({
      color: 0x1d3557,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.25
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xcf9b74,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.25
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x241c18,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    const sneakerWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xcfd4dc,
      roughness: 0.75,
      metalness: 0.0,
      envMapIntensity: 0.25
    });
    const sneakerSoleMat = new THREE.MeshStandardMaterial({
      color: 0x1e232a,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.2
    });
    const sneakerAccentMat = new THREE.MeshStandardMaterial({
      color: 0xa31414,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.25
    });

    // --- Pelvis / Athletic Hip Base ---
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.12, 8, 16), joggersMat);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.position.set(0, 0.86, 0);
    pelvis.scale.set(1.0, 1.05, 0.78);
    this.bodyRoot.add(pelvis);

    // --- Sculpted Athletic Torso (Red Hoodie) ---
    this.torso.position.set(0, 0.9, 0);

    // Lower torso / waist taper
    const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.2, 8, 16), hoodieMat);
    waist.position.set(0, 0.14, 0);
    waist.scale.set(1.12, 1.0, 0.78);
    this.torso.add(waist);

    // Ribbed hoodie hem
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.032, 10, 20), hoodieShadeMat);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.08, 0.78, 1);
    hem.position.set(0, 0.02, 0);
    this.torso.add(hem);

    // Upper broad athletic chest
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.195, 0.22, 10, 16), hoodieMat);
    chest.position.set(0, 0.36, -0.01);
    chest.scale.set(1.16, 1.0, 0.78);
    this.torso.add(chest);

    // Rounded deltoid shoulder caps for smooth transition into sleeves
    for (const side of [-1, 1] as const) {
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), hoodieMat);
      shoulderCap.position.set(side * 0.24, 0.48, 0);
      this.torso.add(shoulderCap);
    }

    // Front kangaroo pocket relief & zipper seam (-z is forward)
    const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 6, 14), hoodieShadeMat);
    pocket.rotation.z = Math.PI / 2;
    pocket.scale.set(1.0, 1.0, 0.42);
    pocket.position.set(0, 0.14, -0.145);
    this.torso.add(pocket);

    const zipper = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.44, 4, 8), zipperMat);
    zipper.position.set(0, 0.29, -0.152);
    this.torso.add(zipper);

    // Twin white hoodie drawstrings draped on chest
    for (const side of [-1, 1] as const) {
      const cord = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.14, 4, 8), drawstringMat);
      cord.position.set(side * 0.055, 0.43, -0.155);
      cord.rotation.z = side * 0.08;
      this.torso.add(cord);

      const aglet = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.025, 4, 8), zipperMat);
      aglet.position.set(side * 0.062, 0.34, -0.158);
      this.torso.add(aglet);
    }

    // Modeled hoodie collar & draped hood resting behind shoulders (+z is back)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.036, 10, 20), hoodieMat);
    collar.rotation.x = Math.PI / 2 + 0.22;
    collar.position.set(0, 0.56, 0.02);
    this.torso.add(collar);

    const hoodDraped = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), hoodieMat);
    hoodDraped.scale.set(1.05, 0.72, 0.92);
    hoodDraped.position.set(0, 0.52, 0.13);
    this.torso.add(hoodDraped);

    const hoodFold = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 10, 18, Math.PI * 1.15), hoodieShadeMat);
    hoodFold.position.set(0, 0.53, 0.17);
    hoodFold.rotation.x = 0.75;
    hoodFold.rotation.z = -0.22;
    this.torso.add(hoodFold);

    // --- Neck & Proportioned Head with Sculpted Dark Hair ---
    this.head.position.set(0, 0.6, -0.01);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.07, 6, 14), skinMat);
    neck.position.set(0, 0.04, 0);
    this.head.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 16), skinMat);
    cranium.scale.set(0.92, 1.08, 0.98);
    cranium.position.set(0, 0.18, -0.005);
    this.head.add(cranium);

    // Subtle ear details
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), skinMat);
      ear.scale.set(0.55, 1.0, 0.75);
      ear.position.set(side * 0.125, 0.175, 0.01);
      this.head.add(ear);
    }

    // Layered dark hair crown + textured swept back & fringe
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.144, 18, 14), hairMat);
    hairCrown.scale.set(0.96, 0.96, 1.03);
    hairCrown.position.set(0, 0.215, 0.018);
    this.head.add(hairCrown);

    const hairFringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.12, 6, 14), hairMat);
    hairFringe.rotation.z = Math.PI / 2 - 0.14;
    hairFringe.position.set(0.01, 0.285, -0.075);
    this.head.add(hairFringe);

    const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.08, 6, 14), hairMat);
    hairBack.position.set(0, 0.165, 0.068);
    hairBack.scale.set(1.12, 1.0, 0.78);
    this.head.add(hairBack);

    this.torso.add(this.head);

    // --- Two-Segment Articulated Arms (Shoulder + Elbow) ---
    const makeArm = (side: -1 | 1): ArticulatedArm => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.275, 0.47, 0);

      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 8, 16), hoodieMat);
      upperArm.position.set(0, -0.14, 0);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28, 0);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.2, 8, 16), hoodieMat);
      forearm.position.set(0, -0.12, 0);
      elbow.add(forearm);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.015, 8, 14), hoodieShadeMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.23, 0);
      elbow.add(cuff);

      const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.045, 6, 12), skinMat);
      hand.position.set(0, -0.285, -0.01);
      hand.scale.set(0.85, 1.0, 1.05);
      elbow.add(hand);

      shoulder.add(elbow);
      return { shoulder, elbow };
    };

    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);
    this.bodyRoot.add(this.torso);

    // --- Two-Segment Articulated Legs (Hip + Knee + Detailed Sneaker) ---
    const makeLeg = (side: -1 | 1): ArticulatedLeg => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.125, 0.84, 0);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.28, 8, 16), joggersMat);
      thigh.position.set(0, -0.19, 0);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.4, 0);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 10), joggersMat);
      knee.add(kneeJoint);

      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 8, 16), joggersMat);
      shin.position.set(0, -0.19, 0);
      knee.add(shin);

      // Detailed athletic sneaker (white sculpted upper + red accent + contoured sole)
      const sneaker = new THREE.Group();
      sneaker.position.set(0, -0.39, -0.045);

      const upperShoe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.066, 0.145, 8, 16),
        sneakerWhiteMat
      );
      upperShoe.rotation.x = Math.PI / 2;
      upperShoe.scale.set(1.02, 1.0, 0.86);
      upperShoe.position.set(0, 0.018, 0);
      sneaker.add(upperShoe);

      const outsole = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.072, 0.16, 6, 14),
        sneakerSoleMat
      );
      outsole.rotation.x = Math.PI / 2;
      outsole.scale.set(1.06, 1.04, 0.42);
      outsole.position.set(0, -0.022, -0.005);
      sneaker.add(outsole);

      const redHeel = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.062, 0.055, 6, 12),
        sneakerAccentMat
      );
      redHeel.rotation.x = Math.PI / 2;
      redHeel.scale.set(1.08, 0.8, 0.72);
      redHeel.position.set(0, 0.025, 0.065);
      sneaker.add(redHeel);

      const redSideStripe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.018, 0.1, 4, 10),
        sneakerAccentMat
      );
      redSideStripe.rotation.x = Math.PI / 2 - 0.18;
      redSideStripe.position.set(side * 0.062, 0.02, -0.005);
      sneaker.add(redSideStripe);

      knee.add(sneaker);
      hip.add(knee);
      return { hip, knee };
    };

    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.bodyRoot.add(this.leftLeg.hip, this.rightLeg.hip);

    enableShadows(this.bodyRoot);
    this.group.add(this.bodyRoot);

    // Soft contact shadow directly on the surface below the player
    const shadowGeo = new THREE.CircleGeometry(0.64, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x090b10,
      transparent: true,
      opacity: 0.36,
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
    this.rollAngle = 0;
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
    this.rollAngle = 0;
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
    const targetTilt = THREE.MathUtils.clamp(-lateralVel * 0.028, -0.32, 0.32);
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

    // Procedural high-fluidity parkour animation
    if (isRunning) {
      this.runPhase += dt * (speed * 0.64);
    } else {
      this.runPhase += dt * 2.6;
    }

    const blend = Math.min(1, dt * 16);
    const targetScaleY = this.isSliding ? 0.62 : 1;
    this.bodyRoot.scale.y += (targetScaleY - this.bodyRoot.scale.y) * Math.min(1, dt * 18);

    if (this.isSliding) {
      // Aerodynamic parkour tuck & compact forward roll
      const slideProgress = 1 - THREE.MathUtils.clamp(this.slideTimer / SLIDE_DURATION, 0, 1);
      const tuckPulse = Math.sin(slideProgress * Math.PI);
      this.rollAngle = -slideProgress * Math.PI * 2;
      this.bodyRoot.position.y += (-0.18 - this.bodyRoot.position.y) * blend;
      this.bodyRoot.rotation.x += (this.rollAngle * 0.16 - this.bodyRoot.rotation.x) * blend;

      this.torso.rotation.x += (-(0.72 + tuckPulse * 0.25) - this.torso.rotation.x) * blend;
      this.torso.rotation.y += (0 - this.torso.rotation.y) * blend;
      this.head.rotation.x += (0.45 - this.head.rotation.x) * blend;

      this.leftLeg.hip.rotation.x += (1.15 - this.leftLeg.hip.rotation.x) * blend;
      this.leftLeg.knee.rotation.x += (-1.55 - this.leftLeg.knee.rotation.x) * blend;
      this.rightLeg.hip.rotation.x += (0.85 - this.rightLeg.hip.rotation.x) * blend;
      this.rightLeg.knee.rotation.x += (-1.4 - this.rightLeg.knee.rotation.x) * blend;

      this.leftArm.shoulder.rotation.x += (0.85 - this.leftArm.shoulder.rotation.x) * blend;
      this.leftArm.shoulder.rotation.z += (0.28 - this.leftArm.shoulder.rotation.z) * blend;
      this.leftArm.elbow.rotation.x += (1.35 - this.leftArm.elbow.rotation.x) * blend;

      this.rightArm.shoulder.rotation.x += (0.75 - this.rightArm.shoulder.rotation.x) * blend;
      this.rightArm.shoulder.rotation.z += (-0.28 - this.rightArm.shoulder.rotation.z) * blend;
      this.rightArm.elbow.rotation.x += (1.35 - this.rightArm.elbow.rotation.x) * blend;
    } else if (!this.isGrounded) {
      // Parkour airborne leap: arms open for balance, lead knee tucked, rear leg extended
      const riseFactor = THREE.MathUtils.clamp(this.vy / JUMP_VELOCITY, -1, 1);
      this.bodyRoot.position.y += (0 - this.bodyRoot.position.y) * blend;
      this.bodyRoot.rotation.x += (0 - this.bodyRoot.rotation.x) * blend;

      this.torso.rotation.x += (-0.24 + riseFactor * 0.08 - this.torso.rotation.x) * blend;
      this.torso.rotation.y += (0.12 - this.torso.rotation.y) * blend;
      this.head.rotation.x += (0.12 - this.head.rotation.x) * blend;

      // Lead knee high tuck, trail leg stretched
      this.leftLeg.hip.rotation.x += (0.95 - this.leftLeg.hip.rotation.x) * blend;
      this.leftLeg.knee.rotation.x += (-1.35 - this.leftLeg.knee.rotation.x) * blend;
      this.rightLeg.hip.rotation.x += (-0.52 - this.rightLeg.hip.rotation.x) * blend;
      this.rightLeg.knee.rotation.x += (-0.42 - this.rightLeg.knee.rotation.x) * blend;

      // Arms spread outward in dynamic parkour balance
      this.leftArm.shoulder.rotation.x += (0.45 - this.leftArm.shoulder.rotation.x) * blend;
      this.leftArm.shoulder.rotation.z += (-0.95 - this.leftArm.shoulder.rotation.z) * blend;
      this.leftArm.elbow.rotation.x += (0.55 - this.leftArm.elbow.rotation.x) * blend;

      this.rightArm.shoulder.rotation.x += (-0.38 - this.rightArm.shoulder.rotation.x) * blend;
      this.rightArm.shoulder.rotation.z += (0.95 - this.rightArm.shoulder.rotation.z) * blend;
      this.rightArm.elbow.rotation.x += (0.62 - this.rightArm.elbow.rotation.x) * blend;
    } else if (isRunning) {
      // Athletic forward sprint with realistic knee bend, elbow drive & counter-twist
      const s = Math.sin(this.runPhase);
      const c = Math.cos(this.runPhase);
      const speedNorm = THREE.MathUtils.clamp((speed - 14) / 20, 0, 1);
      const forwardLean = -(0.22 + speedNorm * 0.1);

      this.bodyRoot.rotation.x += (0 - this.bodyRoot.rotation.x) * blend;
      this.bodyRoot.position.y = Math.abs(c) * 0.1;

      this.torso.rotation.x += (forwardLean - this.torso.rotation.x) * blend;
      this.torso.rotation.y = s * 0.16;
      this.head.rotation.x = -forwardLean * 0.72;

      // Legs: hip swing + knee flexion during recovery phase
      const leftHip = s * 0.92;
      const rightHip = -s * 0.92;
      const leftKnee = -Math.max(0.14, (-c * 0.75 + 0.52) * 1.15);
      const rightKnee = -Math.max(0.14, (c * 0.75 + 0.52) * 1.15);

      this.leftLeg.hip.rotation.x = leftHip;
      this.leftLeg.knee.rotation.x = leftKnee;
      this.rightLeg.hip.rotation.x = rightHip;
      this.rightLeg.knee.rotation.x = rightKnee;

      // Arms: opposite phase to legs with tight athletic elbow bend
      this.leftArm.shoulder.rotation.x = -s * 0.96;
      this.leftArm.shoulder.rotation.z += (-0.1 - this.leftArm.shoulder.rotation.z) * blend;
      this.leftArm.elbow.rotation.x = 1.08 + Math.max(0, -s) * 0.42;

      this.rightArm.shoulder.rotation.x = s * 0.96;
      this.rightArm.shoulder.rotation.z += (0.1 - this.rightArm.shoulder.rotation.z) * blend;
      this.rightArm.elbow.rotation.x = 1.08 + Math.max(0, s) * 0.42;
    } else {
      // Confident athletic idle stance on READY screen
      const breathe = Math.sin(this.runPhase);
      this.bodyRoot.rotation.x = 0;
      this.bodyRoot.position.y = breathe * 0.022;

      this.torso.rotation.x = -0.07 + breathe * 0.02;
      this.torso.rotation.y = 0.08 + breathe * 0.03;
      this.head.rotation.x = 0.05;

      this.leftLeg.hip.rotation.x = 0.14;
      this.leftLeg.knee.rotation.x = -0.22;
      this.rightLeg.hip.rotation.x = -0.14;
      this.rightLeg.knee.rotation.x = -0.16;

      this.leftArm.shoulder.rotation.x = 0.12 + breathe * 0.05;
      this.leftArm.shoulder.rotation.z = -0.14;
      this.leftArm.elbow.rotation.x = 0.48;

      this.rightArm.shoulder.rotation.x = -0.1 - breathe * 0.05;
      this.rightArm.shoulder.rotation.z = 0.14;
      this.rightArm.elbow.rotation.x = 0.42;
    }

    // Keep contact shadow planted cleanly on surface beneath runner
    const heightAboveGround = Math.max(0, this.group.position.y - this.groundY);
    const shadowScale = THREE.MathUtils.clamp(1 - heightAboveGround * 0.14, 0.42, 1);
    this.shadowMesh.position.set(this.group.position.x, this.groundY + 0.03, this.group.position.z);
    this.shadowMesh.scale.setScalar(shadowScale);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
      0.36 - heightAboveGround * 0.06,
      0.08,
      0.36
    );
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
    this.rollAngle = 0;
    this.group.position.set(0, 0, 0);
    this.bodyRoot.rotation.set(0, 0, 0);
    this.bodyRoot.scale.set(1, 1, 1);
    this.bodyRoot.position.set(0, 0, 0);
    this.torso.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.shadowMesh.position.set(0, 0.03, 0);
    this.shadowMesh.scale.setScalar(1);
  }
}
