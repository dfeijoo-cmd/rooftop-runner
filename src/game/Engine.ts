import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { StatusBar } from '@capacitor/status-bar';
import { AssetLoader, DEFAULT_SKY_HDR_PATH } from './AssetLoader';
import { AudioManager } from './AudioManager';
import { CityScenery, type CityBiome } from './CityScenery';
import { CoinManager, type CollectibleType, type PowerUpType } from './CoinManager';
import { HapticsManager } from './HapticsManager';
import { InputController } from './InputController';
import { ParticleSystem } from './ParticleSystem';
import { Player, type LaneIndex } from './Player';
import { TextureFactory } from './TextureFactory';
import { TrackManager } from './TrackManager';
import { Hud, type ActivePowerUpHudItem, type GameState } from '../ui/Hud';

const INITIAL_SPEED = 16;
const MAX_SPEED = 34;
const SPEED_RAMP_PER_SEC = 0.24;
const MAX_DT = 0.05;
const BASE_FOV = 70;
const MAX_FOV = 80;

const MAGNET_DURATION = 8.0;
const SUPER_JUMP_DURATION = 8.0;
const JETPACK_DURATION = 6.0;
const FEVER_DURATION = 6.0;

const POWERUP_BURST_COLORS: Record<PowerUpType, number> = {
  magnet: 0xef4444,
  shield: 0x38bdf8,
  superjump: 0xf5c418,
  jetpack: 0xff6b00
};

const BIOME_TOAST_LABELS: Record<CityBiome, string> = {
  avenue: '🏙️ AVENIDA ABIERTA',
  tunnel: '🚇 TÚNEL URBANO',
  bridge: '🌉 PUENTE PANORÁMICO'
};

export class Engine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly assets: AssetLoader;
  private readonly textures: TextureFactory;
  private readonly particles: ParticleSystem;
  private readonly player: Player;
  private readonly track: TrackManager;
  private readonly city: CityScenery;
  private readonly coins: CoinManager;
  private readonly hud: Hud;
  private readonly input: InputController;
  private readonly audio: AudioManager;
  private readonly haptics: HapticsManager;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly sunDirection = new THREE.Vector3();
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private fallbackSky: Sky | null = null;
  private isDestroyed = false;

  private readonly playerCenter = new THREE.Vector3();
  private readonly impactPos = new THREE.Vector3();
  private readonly feetPos = new THREE.Vector3();
  private state: GameState = 'READY';
  private rafId: number | null = null;
  private lastTime = 0;

  private speed = INITIAL_SPEED;
  private distance = 0;
  private runCoins = 0;
  private bestMeters = 0;
  private totalCoins = 0;
  private cameraShake = 0;
  private cameraRoll = 0;
  private prevPlayerX = 0;

  // Active Power-Ups, Fever Kaka's x2, milestones & biome tracking
  private magnetTimer = 0;
  private shieldActive = false;
  private superJumpTimer = 0;
  private jetpackTimer = 0;
  private jetpackSpawnCooldown = 0;
  private postSaveGraceTimer = 0;
  private feverCharge = 0;
  private feverTimer = 0;
  private footTrailCooldown = 0;
  private nextMilestoneMeters = 250;
  private lastAnnouncedBiome: CityBiome = 'avenue';
  private readonly activePowerUpHudBuffer: ActivePowerUpHudItem[] = [];

  constructor(canvas: HTMLCanvasElement, uiContainer: HTMLElement) {
    this.audio = new AudioManager();
    this.haptics = new HapticsManager();

    try {
      void StatusBar.hide().catch(() => {});
    } catch {
      // Ignore on web or when StatusBar plugin is unavailable
    }

    // High-end WebGL 2 renderer tuned for flagship Android devices
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.80;

    // Scene, physical clean blue sky & distant dark slate urban haze
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x232d3b, 95, 270);

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, width / height, 0.4, 340);
    this.camera.position.set(0, 3.4, 5.7);
    this.camera.lookAt(0, 2.55, -28);

    this.assets = new AssetLoader();
    this.setupPhysicalSkyAndEnvironment();
    this.sunLight = this.setupLights();

    // Post-processing pipeline: HalfFloat MSAA 4x -> RenderPass -> UnrealBloomPass -> OutputPass
    const renderTarget = this.createComposerRenderTarget(width, height, pixelRatio);
    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.20, 0.30, 1.45);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Shared PBR TextureFactory (real CC0 Poly Haven sets + procedural emblems) & GPU ParticleSystem
    this.textures = TextureFactory.fromRenderer(this.renderer);
    this.particles = new ParticleSystem();

    // Core world & runner modules
    const initialCharacter = Hud.loadSelectedCharacter();
    this.city = new CityScenery(this.textures);
    this.track = new TrackManager(this.textures);
    this.player = new Player(this.textures, initialCharacter);
    this.coins = new CoinManager(
      (points, label, type, itemPos) => this.handleCollect(points, label, type, itemPos),
      this.textures,
      (powerUpType, itemPos) => this.handlePowerUp(powerUpType, itemPos)
    );

    this.scene.add(this.city.group);
    this.scene.add(this.track.group);
    this.scene.add(this.player.shadowMesh);
    this.scene.add(this.player.group);
    this.scene.add(this.coins.group);
    this.scene.add(this.particles.group);

    // Sync initial safe coin spawns so coins glint immediately behind title screen
    this.coins.syncSpawns(this.track.getSafeCoinSpawns(), 0);

    // Load photographic CC0 HDRI (sky.hdr) & any optional offline GLB models during READY
    void this.loadRealAssetsAsync();

    // HUD & persistent records
    const records = Hud.loadRecords();
    this.bestMeters = records.bestMeters;
    this.totalCoins = records.totalCoins;

    this.hud = new Hud(uiContainer, {
      onStart: () => this.start(),
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onRestart: () => this.restart(),
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.hud.setMuted(muted);
      },
      onSelectCharacter: (characterId) => {
        this.player.setCharacter(characterId);
        Hud.saveSelectedCharacter(characterId);
        this.hud.setSelectedCharacter(characterId);
        this.audio.unlock();
        this.audio.playLaneChange();
        this.haptics.light();
      }
    });
    this.hud.setSelectedCharacter(initialCharacter);
    this.hud.setMuted(this.audio.isMuted());
    this.hud.setRecords(this.bestMeters, this.totalCoins);
    this.hud.setState('READY');

    // Touch swipe & keyboard input
    this.input = new InputController(canvas, {
      onLeft: () => {
        if (this.state !== 'PLAYING') return;
        const prevLane = this.player.lane;
        this.player.moveLeft();
        if (this.player.lane !== prevLane) {
          this.audio.playLaneChange();
          this.haptics.light();
        }
      },
      onRight: () => {
        if (this.state !== 'PLAYING') return;
        const prevLane = this.player.lane;
        this.player.moveRight();
        if (this.player.lane !== prevLane) {
          this.audio.playLaneChange();
          this.haptics.light();
        }
      },
      onJump: () => {
        if (this.state !== 'PLAYING') return;
        const wasGrounded = this.player.isGrounded;
        this.player.jump();
        if (wasGrounded && !this.player.isGrounded) {
          this.audio.playJump();
          this.haptics.medium();
        }
      },
      onSlide: () => {
        if (this.state !== 'PLAYING') return;
        const wasSliding = this.player.isSliding;
        const wasGrounded = this.player.isGrounded;
        this.player.slide();
        if (!this.player.jetpackActive && (!wasGrounded || (this.player.isSliding && !wasSliding))) {
          this.audio.playSlide();
        }
      },
      onPause: () => {
        if (this.state === 'PLAYING') this.pause();
        else if (this.state === 'PAUSED') this.resume();
      }
    });

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private handleCollect(
    basePoints: number,
    baseLabel?: string,
    type?: CollectibleType,
    itemPos?: THREE.Vector3
  ): void {
    if (this.state !== 'PLAYING') return;

    const profile = this.player.getProfile();
    let adjustedPoints = basePoints;
    let triggerCheer = false;

    // Apply character passive scoring bonuses
    if (type === 'football' && profile.footballBonusMultiplier > 1) {
      adjustedPoints = Math.round(basePoints * profile.footballBonusMultiplier);
      triggerCheer = true;
    } else if (type === 'volleyball' && profile.volleyballBonusMultiplier > 1) {
      adjustedPoints = Math.round(basePoints * profile.volleyballBonusMultiplier);
      triggerCheer = true;
    } else if ((type === 'pizza' || type === 'burger') && profile.snackBonusMultiplier > 1) {
      adjustedPoints = Math.round(basePoints * profile.snackBonusMultiplier);
      triggerCheer = true;
    }

    // Apply Fever x2 and Super Jump x2 multipliers
    const activeMult = (this.feverTimer > 0 ? 2 : 1) * (this.superJumpTimer > 0 ? 2 : 1);
    const totalPoints = adjustedPoints * activeMult;

    this.runCoins += totalPoints;
    this.audio.playCoin();

    // Emit crisp fine burst right around the item's world position (NOT over player's back)
    const burstPos = itemPos ?? this.player.getCollectCenter(this.playerCenter);
    const accentHex =
      type === 'football'
        ? 0x004d98
        : type === 'volleyball'
          ? 0xf5c418
          : type === 'pizza' || type === 'burger'
            ? 0xff7b24
            : undefined;
    this.particles.emitCoinBurst(burstPos, accentHex);

    // Charge Fever Kaka's x2 meter (KITO passive charges +35% faster)
    if (this.feverTimer <= 0) {
      const baseCharge = type && type !== 'coin' ? 0.14 : 0.04;
      this.feverCharge = Math.min(1, this.feverCharge + baseCharge * profile.feverChargeMultiplier);
      if (this.feverCharge >= 1) {
        this.feverTimer = FEVER_DURATION;
        this.hud.showCollectToast("🔥 ¡FIEBRE KAKA'S x2!", 'fever');
        this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
        this.haptics.medium();
      }
    }

    if (type && type !== 'coin') {
      this.haptics.medium();
      const itemTag =
        type === 'pizza'
          ? 'PIZZA'
          : type === 'burger'
            ? 'BURGER'
            : type === 'football'
              ? 'BARÇA'
              : 'VOLEY';
      const formattedLabel = `+${totalPoints} ${itemTag}`;
      this.hud.showCollectToast(formattedLabel, type);
      if (triggerCheer && this.feverTimer <= 0) {
        this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
      }
    } else {
      this.haptics.light();
      if (baseLabel) {
        this.hud.showCollectToast(baseLabel, type);
      }
    }

    this.hud.updateScore(this.distance, this.runCoins);
  }

  private handlePowerUp(type: PowerUpType, itemPos: THREE.Vector3): void {
    if (this.state !== 'PLAYING') return;

    const profile = this.player.getProfile();
    this.audio.playCoin();
    this.haptics.medium();
    this.particles.emitPowerUpBurst(itemPos, POWERUP_BURST_COLORS[type]);

    if (type === 'magnet') {
      this.magnetTimer = MAGNET_DURATION;
      this.hud.showCollectToast('🧲 ¡IMÁN 8s!', 'powerup');
    } else if (type === 'shield') {
      this.shieldActive = true;
      this.player.setShieldActive(true);
      this.hud.showCollectToast('🛡️ ¡ESCUDO ACTIVO!', 'powerup');
    } else if (type === 'superjump') {
      this.superJumpTimer = SUPER_JUMP_DURATION;
      this.player.setSuperJumpActive(true);
      this.hud.showCollectToast('👟 ¡SUPER SALTO x2!', 'powerup');
    } else if (type === 'jetpack') {
      this.jetpackTimer = JETPACK_DURATION;
      this.jetpackSpawnCooldown = 0.08;
      this.player.setJetpackActive(true);
      this.hud.showCollectToast('🚀 ¡JETPACK!', 'powerup');
      // Spawn immediate aerial coin & ball row ahead of the soaring runner
      this.coins.spawnJetpackWave(this.player.lane, -24, 7, 2.6);
    }

    this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
    this.syncPowerUpHud();
  }

  private syncPowerUpHud(): void {
    this.activePowerUpHudBuffer.length = 0;
    if (this.magnetTimer > 0) {
      this.activePowerUpHudBuffer.push({
        type: 'magnet',
        remainingRatio: this.magnetTimer / MAGNET_DURATION,
        label: 'IMÁN'
      });
    }
    if (this.shieldActive) {
      this.activePowerUpHudBuffer.push({
        type: 'shield',
        remainingRatio: 1,
        label: 'ESCUDO'
      });
    }
    if (this.superJumpTimer > 0) {
      this.activePowerUpHudBuffer.push({
        type: 'superjump',
        remainingRatio: this.superJumpTimer / SUPER_JUMP_DURATION,
        label: 'SALTO x2'
      });
    }
    if (this.jetpackTimer > 0) {
      this.activePowerUpHudBuffer.push({
        type: 'jetpack',
        remainingRatio: this.jetpackTimer / JETPACK_DURATION,
        label: 'JETPACK'
      });
    }
    this.hud.updatePowerUps(this.activePowerUpHudBuffer);
  }

  private initRunGameplayState(): void {
    this.magnetTimer = 0;
    this.superJumpTimer = 0;
    this.jetpackTimer = 0;
    this.jetpackSpawnCooldown = 0;
    this.postSaveGraceTimer = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.footTrailCooldown = 0;
    this.nextMilestoneMeters = 250;
    this.lastAnnouncedBiome = 'avenue';

    const profile = this.player.getProfile();
    this.shieldActive = profile.startsWithShield;
    this.player.setShieldActive(this.shieldActive);
    this.player.setSuperJumpActive(false);
    this.player.setJetpackActive(false);

    this.hud.updateFever(0, false);
    this.syncPowerUpHud();

    if (this.shieldActive) {
      this.hud.showCollectToast(`🛡️ ${profile.cheerPhrase}`, 'cheer');
    }
  }

  private createComposerRenderTarget(
    width: number,
    height: number,
    pixelRatio: number
  ): THREE.WebGLRenderTarget {
    const rtWidth = Math.max(1, Math.floor(width * pixelRatio));
    const rtHeight = Math.max(1, Math.floor(height * pixelRatio));
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const msaaSamples = isWebGL2 ? Math.min(4, this.renderer.capabilities.maxSamples || 4) : 0;

    try {
      return new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
        type: THREE.HalfFloatType,
        samples: msaaSamples
      });
    } catch {
      return new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
        type: THREE.HalfFloatType
      });
    }
  }

  private configureSkyUniforms(sky: Sky): void {
    const uniforms = sky.material.uniforms;
    uniforms['turbidity'].value = 3.2;
    uniforms['rayleigh'].value = 1.4;
    uniforms['mieCoefficient'].value = 0.003;
    uniforms['mieDirectionalG'].value = 0.72;
    uniforms['sunPosition'].value.copy(this.sunDirection);
  }

  private setupPhysicalSkyAndEnvironment(): void {
    // High-contrast lateral sun: 32° elevation, -55° lateral azimuth (upper-left behind camera, aligned to sky HDRI)
    const phi = THREE.MathUtils.degToRad(90 - 32);
    const theta = THREE.MathUtils.degToRad(-55);
    this.sunDirection.setFromSphericalCoords(1, phi, theta);

    // Lightweight synchronous procedural Sky shown only until sky.hdr finishes decoding
    const sky = new Sky();
    sky.scale.setScalar(450000);
    this.configureSkyUniforms(sky);
    this.scene.add(sky);
    this.fallbackSky = sky;

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    pmremGenerator.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const envSky = new Sky();
    envSky.scale.setScalar(450000);
    this.configureSkyUniforms(envSky);
    envScene.add(envSky);

    this.envRenderTarget = pmremGenerator.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.55;

    pmremGenerator.dispose();
    envSky.geometry.dispose();
    envSky.material.dispose();
  }

  /**
   * Loads the offline CC0 photographic HDRI (./assets/env/sky.hdr) via RGBELoader
   * + PMREMGenerator, the Mixamo FBX mocap runner bundle, and checks for optional
   * offline GLB models (runner/train/car) without blocking initial render or breaking fallbacks.
   */
  private async loadRealAssetsAsync(): Promise<void> {
    const [hdrTexture, mixamoRunner, optionalModels] = await Promise.all([
      this.assets.loadHdrEnvironment(DEFAULT_SKY_HDR_PATH),
      this.assets.loadMixamoRunner(),
      this.assets.loadOptionalModels()
    ]);

    if (this.isDestroyed) return;

    if (hdrTexture) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      pmremGenerator.compileEquirectangularShader();

      const nextEnvTarget = pmremGenerator.fromEquirectangular(hdrTexture);
      pmremGenerator.dispose();

      if (this.fallbackSky) {
        this.scene.remove(this.fallbackSky);
        this.fallbackSky.geometry.dispose();
        this.fallbackSky.material.dispose();
        this.fallbackSky = null;
      }

      this.envRenderTarget?.dispose();
      this.envRenderTarget = nextEnvTarget;

      // Apply calibrated photographic HDRI for deep metal/glass/wet-asphalt reflections without blowouts
      this.scene.environment = nextEnvTarget.texture;
      this.scene.environmentIntensity = 0.75;
      this.scene.background = hdrTexture;
      this.scene.backgroundBlurriness = 0.04;
      this.scene.backgroundIntensity = 0.72;
      this.renderer.toneMappingExposure = 0.82;
    }

    const fbxAttached = mixamoRunner ? this.player.attachFbxRunner(mixamoRunner) : false;
    if (!fbxAttached && optionalModels.runner) {
      this.player.attachGltfModel(optionalModels.runner);
    }
    if (optionalModels.train) {
      this.track.attachTrainGltfModel(optionalModels.train);
    }
    if (optionalModels.car) {
      this.city.attachCarGltfModel(optionalModels.car);
    }
  }

  private setupLights(): THREE.DirectionalLight {
    // Cool sky fill with very dark ground bounce to preserve deep shadows
    const hemi = new THREE.HemisphereLight(0x6b9ad4, 0x161920, 0.42);
    this.scene.add(hemi);

    // Warm-neutral directional sun casting crisp, deep 2048x2048 shadows
    const sun = new THREE.DirectionalLight(0xfff0d8, 1.65);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.position.set(
      this.sunDirection.x * 62,
      Math.max(28, this.sunDirection.y * 62),
      this.sunDirection.z * 62
    );
    sun.target.position.set(0, 0, -10);
    this.scene.add(sun);
    this.scene.add(sun.target);

    return sun;
  }

  private updateSunShadowFrustum(): void {
    const targetZ = this.player.group.position.z - 10;
    const targetX = this.player.x * 0.4;
    this.sunLight.target.position.set(targetX, 0, targetZ);
    this.sunLight.position.set(
      targetX + this.sunDirection.x * 62,
      Math.max(28, this.sunDirection.y * 62),
      targetZ + this.sunDirection.z * 62
    );
    this.sunLight.target.updateMatrixWorld();
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden && this.state === 'PLAYING') {
      this.pause();
    }
  };

  public start(): void {
    if (this.state === 'READY') {
      this.audio.unlock();
      this.audio.resetStreak();
      this.state = 'PLAYING';
      this.speed = INITIAL_SPEED;
      this.distance = 0;
      this.runCoins = 0;
      this.cameraShake = 0;
      this.cameraRoll = 0;
      this.prevPlayerX = this.player.x;
      this.hud.updateScore(0, 0);
      this.hud.setState('PLAYING');
      this.initRunGameplayState();
      this.lastTime = performance.now();
    }
  }

  public pause(): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.hud.setState('PAUSED');
  }

  public resume(): void {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.lastTime = performance.now();
    this.hud.setState('PLAYING');
  }

  public restart(): void {
    this.audio.unlock();
    this.audio.resetStreak();
    this.track.reset();
    this.city.reset();
    this.player.reset();
    this.coins.reset();
    this.particles.reset();
    this.coins.syncSpawns(this.track.getSafeCoinSpawns(), 0);

    this.speed = INITIAL_SPEED;
    this.distance = 0;
    this.runCoins = 0;
    this.cameraShake = 0;
    this.cameraRoll = 0;
    this.prevPlayerX = 0;

    this.camera.position.set(0, 3.4, 5.7);
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();

    this.hud.updateScore(0, 0);
    this.state = 'PLAYING';
    this.lastTime = performance.now();
    this.hud.setState('PLAYING');
    this.initRunGameplayState();
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.cameraShake = 0.58;
    this.audio.resetStreak();
    this.audio.playCrash();
    this.haptics.error();

    this.impactPos.set(this.player.x, this.player.y, this.player.group.position.z);
    this.particles.emitCrashBurst(this.impactPos);

    const finalMeters = Math.floor(this.distance);
    const isNewBest = finalMeters > this.bestMeters;
    if (isNewBest) {
      this.bestMeters = finalMeters;
    }
    this.totalCoins += this.runCoins;
    Hud.saveRecords(this.bestMeters, this.totalCoins);

    this.hud.showGameOver(
      finalMeters,
      this.runCoins,
      this.bestMeters,
      this.totalCoins,
      isNewBest
    );
  }

  private update(dt: number): void {
    if (this.state === 'PAUSED') {
      return;
    }

    if (this.state === 'READY') {
      // Crisp living metropolis preview behind title screen
      this.city.update(dt, 4.2, 0);
      this.player.update(dt, 0, false);
      this.particles.update(dt, 0, false, 0, 0);
      this.updateSunShadowFrustum();

      const t = performance.now() * 0.00045;
      this.camera.position.set(Math.sin(t) * 1.25, 3.35 + Math.cos(t * 0.8) * 0.14, 5.8);
      if (Math.abs(this.camera.fov - BASE_FOV) > 0.05) {
        this.camera.fov = BASE_FOV;
        this.camera.updateProjectionMatrix();
      }
      this.camera.lookAt(0, 2.65, -28);
      return;
    }

    if (this.state === 'GAME_OVER') {
      // Settle impact shake and finish lingering crash particles
      this.particles.update(dt, 0, false, this.player.x, this.player.y);
      if (this.cameraShake > 0.001) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 1.9);
        const sx = (Math.random() - 0.5) * this.cameraShake;
        const sy = (Math.random() - 0.5) * this.cameraShake;
        this.camera.position.set(this.player.x * 0.55 + sx, this.player.y * 0.72 + 3.4 + sy, 5.7);
        this.camera.lookAt(this.player.x * 0.45, this.player.y * 0.72 + 2.45, -26);
      }
      return;
    }

    // PLAYING state — tick active timers (Power-Ups, Fever x2, safe descent grace)
    const profile = this.player.getProfile();

    if (this.postSaveGraceTimer > 0) {
      this.postSaveGraceTimer = Math.max(0, this.postSaveGraceTimer - dt);
    }

    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    }

    if (this.superJumpTimer > 0) {
      this.superJumpTimer = Math.max(0, this.superJumpTimer - dt);
      if (this.superJumpTimer === 0) {
        this.player.setSuperJumpActive(false);
      }
    }

    if (this.jetpackTimer > 0) {
      this.jetpackTimer = Math.max(0, this.jetpackTimer - dt);
      this.jetpackSpawnCooldown -= dt;
      if (this.jetpackSpawnCooldown <= 0 && this.jetpackTimer > 0.65) {
        this.jetpackSpawnCooldown = 0.68;
        const nextLane = ([-1, 0, 1] as readonly LaneIndex[])[Math.floor(Math.random() * 3)];
        this.coins.spawnJetpackWave(nextLane, -46, 6, 2.6);
      }
      if (this.jetpackTimer === 0) {
        this.player.setJetpackActive(false);
        this.postSaveGraceTimer = Math.max(this.postSaveGraceTimer, 0.85);
      }
    }

    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      this.feverCharge = this.feverTimer / FEVER_DURATION;
    }
    this.hud.updateFever(this.feverCharge, this.feverTimer > 0);
    this.syncPowerUpHud();

    // Base speed ramp + smooth extra boost during Fever x2 & Jetpack flight
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP_PER_SEC * dt);
    const feverBonusSpeed = this.feverTimer > 0 ? 3.5 : 0;
    const jetpackBonusSpeed = this.jetpackTimer > 0 ? 7.0 : 0;
    const effectiveSpeed = this.speed + feverBonusSpeed + jetpackBonusSpeed;

    this.distance += effectiveSpeed * dt;

    // Personalized character cheer every 250 m milestone
    if (this.distance >= this.nextMilestoneMeters) {
      this.nextMilestoneMeters += 250;
      this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
    }

    this.track.update(dt, effectiveSpeed);
    this.city.update(dt, effectiveSpeed, this.distance);

    // Announce cyclical biome transitions (Avenida Abierta -> Túnel Urbano -> Puente Panorámico)
    const activeBiome = this.city.getCurrentBiome();
    if (activeBiome !== this.lastAnnouncedBiome) {
      this.lastAnnouncedBiome = activeBiome;
      this.hud.showCollectToast(BIOME_TOAST_LABELS[activeBiome], 'zone');
    }

    // Sync newly generated coin & Power-Up patterns from track
    this.coins.syncSpawns(this.track.getSafeCoinSpawns(), this.distance);

    // Capture pre-step airborne state to trigger landing particles & micro-shake
    const wasGrounded = this.player.isGrounded;
    const preVy = this.player.vy;
    const prevY = this.player.previousY;
    this.player.update(dt, effectiveSpeed, true);

    if (this.jetpackTimer > 0) {
      // Flying safely above all trains at y = 6.2
      this.player.setGroundY(0);
    } else {
      const bounds = this.player.getBounds();
      const collision = this.track.resolveCollision(bounds, prevY);
      this.player.setGroundY(collision.groundY);

      if (collision.crashed) {
        if (this.postSaveGraceTimer > 0) {
          this.track.clearObstaclesNearPlayer(this.player.group.position.z);
        } else if (this.shieldActive) {
          // Shield absorbs 1 impact: clear struck obstacle, camera shake, spark burst & cheer!
          this.shieldActive = false;
          this.player.setShieldActive(false);
          this.postSaveGraceTimer = 0.45;
          this.track.clearObstaclesNearPlayer(this.player.group.position.z);
          this.cameraShake = 0.46;
          this.audio.playCrash();
          this.haptics.medium();
          this.impactPos.set(this.player.x, this.player.y, this.player.group.position.z);
          this.particles.emitShieldBreakBurst(this.impactPos);
          this.hud.showCollectToast('🛡️ ¡ESCUDO SALVADO!', 'powerup');
          this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
          this.syncPowerUpHud();
        } else {
          this.triggerGameOver();
          return;
        }
      }

      // Keep player snapped upward when climbing ramp smoothly
      if (this.player.y < collision.groundY) {
        this.player.group.position.y = collision.groundY;
        this.player.vy = 0;
        this.player.isGrounded = true;
      }

      // Landing impact feedback (subtle dust, fine sparks & camera micro-shake)
      if (!wasGrounded && this.player.isGrounded) {
        const heavyLanding = preVy < -17.5 || this.player.isSliding;
        const onTrainRoof = collision.groundY > 0.5;
        this.impactPos.set(this.player.x, this.player.y, this.player.group.position.z);
        this.particles.emitLandingBurst(this.impactPos, heavyLanding, onTrainRoof);
        if (heavyLanding) {
          this.cameraShake = Math.max(this.cameraShake, 0.2);
          this.haptics.light();
        }
      }
    }

    // Discreet blaugrana foot trail ONLY while Fever, Jetpack, or Super Jump is active
    const trailMode =
      this.jetpackTimer > 0
        ? 'jetpack'
        : this.feverTimer > 0
          ? 'fever'
          : this.superJumpTimer > 0
            ? 'superjump'
            : null;
    if (trailMode) {
      this.footTrailCooldown -= dt;
      if (this.footTrailCooldown <= 0) {
        this.footTrailCooldown = trailMode === 'jetpack' ? 0.032 : 0.048;
        this.player.getFeetPosition(this.feetPos);
        this.particles.emitFootTrail(this.feetPos, trailMode);
      }
    }

    // Coins, special collectibles & Power-Ups rotation, magnet pull & collection
    this.player.getCollectCenter(this.playerCenter);
    this.coins.update(dt, effectiveSpeed, this.playerCenter, {
      magnetActive: this.magnetTimer > 0,
      magnetRadiusMultiplier: profile.magnetMultiplier
    });

    // GPU particles & peripheral kinetic speed lines
    this.particles.update(dt, effectiveSpeed, true, this.player.x * 0.55, this.player.y * 0.5);

    // Keep 2048x2048 sun shadow frustum centered around player & upcoming obstacles
    this.updateSunShadowFrustum();

    // Cinematic low chase camera with dynamic FOV, lane banking roll & impact micro-shake
    const lateralSpeed = (this.player.x - this.prevPlayerX) / Math.max(dt, 0.0001);
    this.prevPlayerX = this.player.x;

    const targetCamX = this.player.x * 0.58;
    const airHeight = Math.max(0, this.player.y - this.player.groundY);
    const targetCamY = 3.42 + this.player.groundY * 0.96 + airHeight * 0.52;
    const camLerp = 1 - Math.exp(-8.5 * dt);
    this.camera.position.x += (targetCamX - this.camera.position.x) * camLerp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * camLerp;
    this.camera.position.z = this.jetpackTimer > 0 ? 6.4 : 5.6;

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.001) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
      shakeX = (Math.random() - 0.5) * this.cameraShake;
      shakeY = (Math.random() - 0.5) * this.cameraShake;
    }

    const speedRatio = THREE.MathUtils.clamp(
      (effectiveSpeed - INITIAL_SPEED) / (MAX_SPEED - INITIAL_SPEED),
      0,
      1
    );
    const targetFov = BASE_FOV + speedRatio * (MAX_FOV - BASE_FOV);
    if (Math.abs(targetFov - this.camera.fov) > 0.04) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4.5);
      this.camera.updateProjectionMatrix();
    }

    const targetRoll = THREE.MathUtils.clamp(-lateralSpeed * 0.0042, -0.042, 0.042);
    this.cameraRoll += (targetRoll - this.cameraRoll) * Math.min(1, dt * 9);

    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.lookAt(
      this.player.x * 0.46,
      this.player.groundY * 0.92 + airHeight * 0.52 + 2.55,
      -28
    );
    this.camera.rotation.z += this.cameraRoll;

    // Update HUD distance display
    this.hud.updateScore(this.distance, this.runCoins);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(MAX_DT, Math.max(0, rawDt));

    this.update(dt);
    this.composer.render();
  };

  public destroy(): void {
    this.isDestroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.input.destroy();
    this.audio.destroy();
    this.hud.destroy();
    this.particles.dispose();
    this.textures.dispose();
    this.assets.dispose();
    if (this.fallbackSky) {
      this.scene.remove(this.fallbackSky);
      this.fallbackSky.geometry.dispose();
      this.fallbackSky.material.dispose();
      this.fallbackSky = null;
    }
    this.envRenderTarget?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
