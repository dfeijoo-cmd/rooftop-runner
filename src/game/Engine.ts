import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { StatusBar } from '@capacitor/status-bar';
import { AssetLoader, DEFAULT_SKY_HDR_PATH } from './AssetLoader';
import { AudioManager, type MusicIntensity } from './AudioManager';
import { CityScenery, type CityBiome } from './CityScenery';
import { CoinManager, type CollectibleType, type PowerUpType } from './CoinManager';
import { HapticsManager } from './HapticsManager';
import { InputController } from './InputController';
import { ParticleSystem } from './ParticleSystem';
import { LANE_WIDTH, Player, type LaneIndex, type PlayerBounds } from './Player';
import { TextureFactory } from './TextureFactory';
import { TrackManager } from './TrackManager';
import {
  ARCADE_PHRASES,
  Hud,
  type ActivePowerUpHudItem,
  type GameState,
  type SpeedLinesMode
} from '../ui/Hud';

const INITIAL_SPEED = 17.5;
const MAX_SPEED = 40;
const SPEED_RAMP_PER_SEC = 0.42;
const MAX_DT = 0.05;
const BASE_FOV = 70;
const MAX_FOV = 84;

const MAGNET_DURATION = 8.0;
const SUPER_JUMP_DURATION = 8.0;
const JETPACK_DURATION = 6.0;
const FEVER_DURATION = 6.5;
const HIT_STOP_DURATION = 0.055;
const NEAR_MISS_DISTANCE = 2.8;
const NEAR_MISS_POINTS = 15;
const NEAR_MISS_FEVER_BONUS = 0.2;
const COMBO_WINDOW = 3.2;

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
  private isLoadingAssets = true;

  private readonly playerCenter = new THREE.Vector3();
  private readonly impactPos = new THREE.Vector3();
  private readonly feetPos = new THREE.Vector3();
  private readonly probeBounds: PlayerBounds = {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0
  };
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
  private hitStopTimer = 0;

  // Active Power-Ups, Fever Kaka's, combos, near-miss, milestones & biome tracking
  private magnetTimer = 0;
  private shieldActive = false;
  private superJumpTimer = 0;
  private jetpackTimer = 0;
  private jetpackSpawnCooldown = 0;
  private postSaveGraceTimer = 0;
  private feverCharge = 0;
  private feverTimer = 0;
  private footTrailCooldown = 0;
  private nextMilestoneMeters = 100;
  private lastAnnouncedBiome: CityBiome = 'avenue';
  private currentMusicIntensity: MusicIntensity = 'normal';
  private readonly activePowerUpHudBuffer: ActivePowerUpHudItem[] = [];

  // Combo, near-miss & arcade callout rotation state
  private comboCount = 0;
  private comboTimer = 0;
  private lastComboTier = 1;
  private coinsSinceCallout = 0;
  private snackPhraseCursor = 0;
  private streakPhraseCursor = 0;
  private nearMissPhraseCursor = 0;
  private milestonePhraseCursor = 0;
  private dodgePrevLane: LaneIndex = 0;
  private dodgeLaneWindow = 0;
  private dodgeJumpWindow = 0;
  private dodgeSlideWindow = 0;
  private nearMissCooldown = 0;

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

    // HUD & persistent records
    const records = Hud.loadRecords();
    this.bestMeters = records.bestMeters;
    this.totalCoins = records.totalCoins;

    this.hud = new Hud(uiContainer, {
      onStart: () => this.start(),
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onRestart: () => this.restart(),
      onMainMenu: () => this.returnToMenu(),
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
    this.hud.setLoadingProgress(2, 'Preparando personaje y ciudad...');

    // Load Mixamo FBX runner, photographic HDRI (sky.hdr) & optional offline GLB models
    void this.loadRealAssetsAsync(initialCharacter);

    // Touch swipe & keyboard input
    this.input = new InputController(canvas, {
      onLeft: () => {
        if (this.state !== 'PLAYING') return;
        const prevLane = this.player.lane;
        this.player.moveLeft();
        if (this.player.lane !== prevLane) {
          this.dodgePrevLane = prevLane;
          this.dodgeLaneWindow = 0.24;
          this.audio.playLaneChange();
          this.haptics.light();
        }
      },
      onRight: () => {
        if (this.state !== 'PLAYING') return;
        const prevLane = this.player.lane;
        this.player.moveRight();
        if (this.player.lane !== prevLane) {
          this.dodgePrevLane = prevLane;
          this.dodgeLaneWindow = 0.24;
          this.audio.playLaneChange();
          this.haptics.light();
        }
      },
      onJump: () => {
        if (this.state !== 'PLAYING') return;
        const wasGrounded = this.player.isGrounded;
        this.player.jump();
        if (wasGrounded && !this.player.isGrounded) {
          this.dodgeJumpWindow = 0.34;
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
          if (this.player.isSliding && !wasSliding) {
            this.dodgeSlideWindow = 0.3;
          }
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

  private getComboMultiplier(): number {
    if (this.comboCount >= 30) return 5;
    if (this.comboCount >= 15) return 3;
    if (this.comboCount >= 6) return 2;
    return 1;
  }

  private nextSnackPhrase(): string {
    const phrase = ARCADE_PHRASES.snack[this.snackPhraseCursor % ARCADE_PHRASES.snack.length];
    this.snackPhraseCursor++;
    return phrase;
  }

  private nextStreakPhrase(): string {
    const phrase = ARCADE_PHRASES.streak[this.streakPhraseCursor % ARCADE_PHRASES.streak.length];
    this.streakPhraseCursor++;
    return phrase;
  }

  private nextNearMissPhrase(): string {
    const phrase =
      ARCADE_PHRASES.nearmiss[this.nearMissPhraseCursor % ARCADE_PHRASES.nearmiss.length];
    this.nearMissPhraseCursor++;
    return phrase;
  }

  private registerComboHit(amount = 1): number {
    this.comboCount += amount;
    this.comboTimer = COMBO_WINDOW;
    const mult = this.getComboMultiplier();
    this.hud.updateCombo(mult, this.comboCount, 1);

    if (mult > this.lastComboTier) {
      this.lastComboTier = mult;
      if (mult === 5) {
        this.hud.showArcadeCallout("¡FIEBRE KAKA'S x5!", 'fever');
      } else if (mult === 3) {
        this.hud.showArcadeCallout('LA GORDA!! 🔥', 'hype');
      } else if (mult === 2) {
        this.hud.showArcadeCallout('¡COMBO x2! ⚡', 'hype');
      }
    }
    return mult;
  }

  private addFeverCharge(baseAmount: number, burstPos: THREE.Vector3): void {
    if (this.feverTimer > 0) return;
    const profile = this.player.getProfile();
    this.feverCharge = Math.min(1, this.feverCharge + baseAmount * profile.feverChargeMultiplier);
    if (this.feverCharge >= 1) {
      this.igniteFever(burstPos);
    }
  }

  private igniteFever(burstPos: THREE.Vector3): void {
    const profile = this.player.getProfile();
    this.feverTimer = FEVER_DURATION;
    this.feverCharge = 1;
    this.hitStopTimer = HIT_STOP_DURATION;
    this.cameraShake = Math.max(this.cameraShake, 0.66);

    this.particles.spawnExplosion(burstPos, 0xf5c418);
    this.particles.spawnCoinFountain(burstPos);
    this.audio.playExplosion();
    this.audio.playFeverStart();
    this.syncMusicIntensity();
    this.haptics.medium();

    // Immediately rain 3 parallel lanes of coins ahead of the runner
    this.coins.spawnFeverRain(-22, 10, 1.85);

    this.hud.showCollectToast("🔥 ¡FIEBRE KAKA'S x2!", 'fever');
    this.hud.showArcadeCallout("¡FIEBRE KAKA'S x5!", 'fever');
    this.hud.showArcadeCallout('¡LLUVIA DE MONEDAS!', 'jackpot');
    this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
  }

  private triggerNearMiss(): void {
    this.nearMissCooldown = 0.72;
    this.dodgeLaneWindow = 0;
    this.dodgeJumpWindow = 0;
    this.dodgeSlideWindow = 0;

    this.runCoins += NEAR_MISS_POINTS;
    this.registerComboHit(3);
    this.audio.playNearMiss();
    this.haptics.light();
    this.cameraShake = Math.max(this.cameraShake, 0.16);

    this.impactPos.set(this.player.x, this.player.y + 0.6, this.player.group.position.z);
    this.particles.emitCoinBurst(this.impactPos, 0x38bdf8);

    const phrase = this.nextNearMissPhrase();
    this.hud.showArcadeCallout(phrase, 'nearmiss');
    this.addFeverCharge(NEAR_MISS_FEVER_BONUS, this.impactPos);
    this.hud.updateScore(this.distance, this.runCoins);
  }

  private checkNearMiss(bounds: PlayerBounds, prevY: number): void {
    if (this.nearMissCooldown > 0 || this.postSaveGraceTimer > 0) return;

    // 1. Lane-change dodge within 2.8 u of a train or barrier in the previous lane
    if (this.dodgeLaneWindow > 0) {
      const prevLaneX = this.dodgePrevLane * LANE_WIDTH;
      this.probeBounds.minX = prevLaneX - 0.36;
      this.probeBounds.maxX = prevLaneX + 0.36;
      this.probeBounds.minY = bounds.minY;
      this.probeBounds.maxY = bounds.maxY;
      this.probeBounds.minZ = bounds.minZ - NEAR_MISS_DISTANCE;
      this.probeBounds.maxZ = bounds.maxZ + 0.45;
      if (this.track.resolveCollision(this.probeBounds, prevY).crashed) {
        this.triggerNearMiss();
        return;
      }
    }

    // 2. Jump dodge within 2.8 u of a barrier or train front at ground height
    if (this.dodgeJumpWindow > 0 && !this.player.isGrounded) {
      this.probeBounds.minX = bounds.minX;
      this.probeBounds.maxX = bounds.maxX;
      this.probeBounds.minY = this.player.groundY;
      this.probeBounds.maxY = this.player.groundY + 1.65;
      this.probeBounds.minZ = bounds.minZ - NEAR_MISS_DISTANCE;
      this.probeBounds.maxZ = bounds.maxZ + 0.35;
      if (this.track.resolveCollision(this.probeBounds, this.player.groundY).crashed) {
        this.triggerNearMiss();
        return;
      }
    }

    // 3. Slide dodge within 2.8 u underneath a high barrier
    if (this.dodgeSlideWindow > 0 && this.player.isSliding) {
      this.probeBounds.minX = bounds.minX;
      this.probeBounds.maxX = bounds.maxX;
      this.probeBounds.minY = this.player.groundY;
      this.probeBounds.maxY = this.player.groundY + 1.72;
      this.probeBounds.minZ = bounds.minZ - NEAR_MISS_DISTANCE;
      this.probeBounds.maxZ = bounds.maxZ + 0.35;
      if (this.track.resolveCollision(this.probeBounds, this.player.groundY).crashed) {
        this.triggerNearMiss();
      }
    }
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

    const comboWeight = type === 'jackpot' ? 5 : type && type !== 'coin' ? 2 : 1;
    const comboMult = this.registerComboHit(comboWeight);

    // Apply Fever x2, Super Jump x2, and dynamic Combo multiplier
    const feverMult = this.feverTimer > 0 ? 2 : 1;
    const superJumpMult = this.superJumpTimer > 0 ? 2 : 1;
    const totalPoints =
      type === 'jackpot'
        ? adjustedPoints * feverMult
        : adjustedPoints * feverMult * superJumpMult * comboMult;

    this.runCoins += totalPoints;

    // Emit crisp fine burst right around the item's world position (NOT over player's back)
    const burstPos = itemPos ?? this.player.getCollectCenter(this.playerCenter);
    const accentHex =
      type === 'jackpot'
        ? 0xf5c418
        : type === 'football'
          ? 0x004d98
          : type === 'volleyball'
            ? 0xf5c418
            : type === 'pizza' || type === 'burger'
              ? 0xff7b24
              : undefined;
    this.particles.emitCoinBurst(burstPos, accentHex);

    if (type === 'jackpot') {
      // Kaka's Surprise Box (+25): golden explosion + coin fountain + jackpot fanfare
      this.particles.spawnExplosion(burstPos, 0xf5c418);
      this.particles.spawnCoinFountain(burstPos);
      this.audio.playJackpot();
      this.haptics.medium();
      this.cameraShake = Math.max(this.cameraShake, 0.44);
      this.hud.showCollectToast(`+${totalPoints} JACKPOT`, 'jackpot');
      this.hud.showArcadeCallout('LA GORDA!! +25', 'jackpot');
      this.addFeverCharge(0.32, burstPos);
    } else if (type && type !== 'coin') {
      this.audio.playCoin();
      this.audio.playSpecialCollect(type);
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

      if (type === 'pizza' || type === 'burger') {
        this.hud.showArcadeCallout(this.nextSnackPhrase(), 'snack');
      } else if (type === 'football') {
        this.hud.showArcadeCallout(
          this.streakPhraseCursor % 2 === 0 ? '¡VISCA EL BARÇA!' : this.nextStreakPhrase(),
          'barca'
        );
      } else {
        this.hud.showArcadeCallout(this.nextStreakPhrase(), 'hype');
      }

      if (triggerCheer && this.feverTimer <= 0) {
        this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
      }
      this.addFeverCharge(0.14, burstPos);
    } else {
      this.audio.playCoin();
      this.haptics.light();
      if (baseLabel) {
        this.hud.showCollectToast(baseLabel, type);
      }
      this.coinsSinceCallout++;
      if (this.coinsSinceCallout >= 15) {
        this.coinsSinceCallout = 0;
        const phrase = this.nextStreakPhrase();
        const style = phrase.includes('BARÇA')
          ? 'barca'
          : phrase.includes('FIEBRE')
            ? 'fever'
            : phrase.includes('LLUVIA')
              ? 'jackpot'
              : 'hype';
        this.hud.showArcadeCallout(phrase, style);
      }
      this.addFeverCharge(0.04, burstPos);
    }

    this.hud.updateScore(this.distance, this.runCoins);
  }

  private handlePowerUp(type: PowerUpType, itemPos: THREE.Vector3): void {
    if (this.state !== 'PLAYING') return;

    const profile = this.player.getProfile();
    this.audio.playCoin();
    this.haptics.medium();
    this.particles.emitPowerUpBurst(itemPos, POWERUP_BURST_COLORS[type]);
    this.registerComboHit(3);

    if (type === 'magnet') {
      this.magnetTimer = MAGNET_DURATION;
      this.hud.showCollectToast('🧲 ¡IMÁN 8s!', 'powerup');
      this.hud.showArcadeCallout('¡LLUVIA DE MONEDAS!', 'jackpot');
    } else if (type === 'shield') {
      this.shieldActive = true;
      this.player.setShieldActive(true);
      this.hud.showCollectToast('🛡️ ¡ESCUDO ACTIVO!', 'powerup');
      this.hud.showArcadeCallout('¡ESTÁN WASHED TODOS!', 'barca');
    } else if (type === 'superjump') {
      this.superJumpTimer = SUPER_JUMP_DURATION;
      this.player.setSuperJumpActive(true);
      this.hud.showCollectToast('👟 ¡SUPER SALTO x2!', 'powerup');
      this.hud.showArcadeCallout('LA GORDA!! 🔥', 'hype');
    } else if (type === 'jetpack') {
      this.jetpackTimer = JETPACK_DURATION;
      this.jetpackSpawnCooldown = 0.08;
      this.player.setJetpackActive(true);
      this.syncMusicIntensity();
      this.hud.showCollectToast('🚀 ¡JETPACK!', 'powerup');
      this.hud.showArcadeCallout('¡LLUVIA DE MONEDAS!', 'fever');
      // Spawn immediate aerial coin & ball rain ahead of the soaring runner
      this.coins.spawnJetpackWave(this.player.lane, -24, 10, 2.1);
    }

    this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
    this.syncPowerUpHud();
  }

  private syncMusicIntensity(): void {
    const next: MusicIntensity = this.feverTimer > 0 || this.jetpackTimer > 0 ? 'fever' : 'normal';
    if (next !== this.currentMusicIntensity) {
      this.currentMusicIntensity = next;
      this.audio.setMusicIntensity(next);
    }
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
    this.hitStopTimer = 0;
    this.footTrailCooldown = 0;
    this.nextMilestoneMeters = 100;
    this.lastAnnouncedBiome = 'avenue';
    this.currentMusicIntensity = 'normal';
    this.audio.setMusicIntensity('normal');

    this.comboCount = 0;
    this.comboTimer = 0;
    this.lastComboTier = 1;
    this.coinsSinceCallout = 0;
    this.dodgeLaneWindow = 0;
    this.dodgeJumpWindow = 0;
    this.dodgeSlideWindow = 0;
    this.nearMissCooldown = 0;

    const profile = this.player.getProfile();
    this.shieldActive = profile.startsWithShield;
    this.player.setShieldActive(this.shieldActive);
    this.player.setSuperJumpActive(false);
    this.player.setJetpackActive(false);

    this.hud.updateFever(0, false);
    this.hud.updateCombo(1, 0, 0);
    this.hud.updateSpeedLines(0, 'normal');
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
   * Loads the Mixamo FBX mocap runner bundle (reporting progress to the loading overlay),
   * attaches the saved Los Kaka's skin/accessories, precompiles shaders/textures on GPU,
   * and reveals READY cleanly without ever flashing the procedural fallback unless FBX fails.
   */
  private async loadRealAssetsAsync(savedCharacter: string): Promise<void> {
    this.hud.setModelStatus('Modelo: Cargando Mixamo FBX...', 'loading');
    this.hud.setLoadingProgress(4, 'Preparando personaje y ciudad...');

    const hdrPromise = this.assets.loadHdrEnvironment(DEFAULT_SKY_HDR_PATH).then((hdrTexture) => {
      if (this.isDestroyed || !hdrTexture) return;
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
    });

    const optionalModelsPromise = this.assets.loadOptionalModels();

    let fbxAttached = false;
    let fbxFallbackReason = 'FBX no disponible';

    try {
      const mixamoResult = await this.assets.loadMixamoRunner((pct, label) => {
        if (!this.isDestroyed) {
          this.hud.setLoadingProgress(pct, label);
        }
      });
      if (this.isDestroyed) return;

      if (mixamoResult.model && !mixamoResult.error) {
        this.hud.setLoadingProgress(92, 'Optimizando texturas...');
        fbxAttached = this.player.attachFbxRunner({
          model: mixamoResult.model,
          clips: mixamoResult.clips,
          meshCount: mixamoResult.meshCount,
          boneCount: mixamoResult.boneCount
        });
        if (fbxAttached) {
          this.player.setCharacter(savedCharacter);
          this.hud.setModelStatus('Modelo: Mixamo 3D OK', 'ok');
        } else {
          fbxFallbackReason = 'FBX sin malla';
          this.hud.setModelStatus(`Modelo: Fallback (${fbxFallbackReason})`, 'fallback');
        }
      } else {
        fbxFallbackReason = mixamoResult.error ?? 'error al cargar FBX';
        this.hud.setModelStatus(`Modelo: Fallback (${fbxFallbackReason})`, 'fallback');
      }

      const optionalModels = await optionalModelsPromise.catch(() => null);
      if (this.isDestroyed) return;

      if (!fbxAttached) {
        if (optionalModels?.runner) {
          this.player.attachGltfModel(optionalModels.runner);
          this.hud.setModelStatus('Modelo: GLB OK (fallback FBX)', 'ok');
        } else {
          this.player.showProceduralFallback();
        }
        this.player.setCharacter(savedCharacter);
      }

      if (optionalModels?.train) {
        this.track.attachTrainGltfModel(optionalModels.train);
      }
      if (optionalModels?.car) {
        this.city.attachCarGltfModel(optionalModels.car);
      }

      // Give HDRI a brief bounded window so sky/reflections are compiled before READY appears
      await Promise.race([
        hdrPromise.catch(() => {}),
        new Promise<void>((resolve) => window.setTimeout(resolve, 800))
      ]);
      if (this.isDestroyed) return;

      // Evaluate initial pose & precompile all shaders/textures in GPU before dismissing loader
      this.hud.setLoadingProgress(97, 'Compilando gráficos...');
      this.player.update(0, 0, false);
      try {
        this.renderer.compile(this.scene, this.camera);
        this.composer.render();
      } catch (compileErr) {
        console.warn('[Engine] GPU precompile warning:', compileErr);
      }
    } catch (err) {
      if (this.isDestroyed) return;
      fbxFallbackReason = err instanceof Error ? err.message.slice(0, 60) : 'error inesperado';
      console.warn('[Engine] Mixamo FBX load failed:', err);
      this.hud.setModelStatus(`Modelo: Fallback (${fbxFallbackReason})`, 'fallback');
      this.player.showProceduralFallback();
      this.player.setCharacter(savedCharacter);
    } finally {
      if (!this.isDestroyed) {
        if (!this.player.hasExternalRunner()) {
          this.player.showProceduralFallback();
        }
        this.isLoadingAssets = false;
        this.hud.setLoadingProgress(100, '¡Listo!');
        this.hud.setLoadingComplete();
        this.hud.setState(this.state);
      }
    }

    await hdrPromise.catch(() => {});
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
    if (this.isLoadingAssets) return;
    if (this.state === 'READY') {
      this.audio.unlock();
      this.audio.preloadCustomAudio();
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
      this.audio.startMusic();
      this.lastTime = performance.now();
    }
  }

  public pause(): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.audio.stopMusic();
    this.hud.setState('PAUSED');
  }

  public resume(): void {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.lastTime = performance.now();
    this.audio.unlock();
    this.syncMusicIntensity();
    this.audio.startMusic();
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
    this.audio.startMusic();
  }

  public returnToMenu(): void {
    this.audio.stopMusic();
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

    this.magnetTimer = 0;
    this.shieldActive = false;
    this.superJumpTimer = 0;
    this.jetpackTimer = 0;
    this.jetpackSpawnCooldown = 0;
    this.postSaveGraceTimer = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.hitStopTimer = 0;
    this.footTrailCooldown = 0;
    this.nextMilestoneMeters = 100;
    this.lastAnnouncedBiome = 'avenue';
    this.currentMusicIntensity = 'normal';
    this.audio.setMusicIntensity('normal');

    this.comboCount = 0;
    this.comboTimer = 0;
    this.lastComboTier = 1;
    this.coinsSinceCallout = 0;
    this.dodgePrevLane = 0;
    this.dodgeLaneWindow = 0;
    this.dodgeJumpWindow = 0;
    this.dodgeSlideWindow = 0;
    this.nearMissCooldown = 0;

    this.camera.position.set(0, 3.35, 5.8);
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 2.65, -28);
    this.updateSunShadowFrustum();

    this.hud.updateScore(0, 0);
    this.hud.updateFever(0, false);
    this.hud.updateCombo(1, 0, 0);
    this.hud.updateSpeedLines(0, 'normal');
    this.syncPowerUpHud();
    this.hud.setRecords(this.bestMeters, this.totalCoins);
    this.hud.clearToasts();

    this.state = 'READY';
    this.lastTime = performance.now();
    this.hud.setState('READY');
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.cameraShake = 0.68;
    this.hitStopTimer = 0;
    this.audio.stopMusic();
    this.audio.resetStreak();
    this.audio.playCrash();
    this.audio.playExplosion();
    this.haptics.error();

    this.impactPos.set(this.player.x, this.player.y, this.player.group.position.z);
    this.particles.emitCrashBurst(this.impactPos);
    this.particles.spawnExplosion(this.impactPos, 0xff4d1a);

    const profile = this.player.getProfile();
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
      isNewBest,
      profile.name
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
      // Settle impact shake and finish lingering crash & explosion particles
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

    // Cinematic micro hit-stop (0.055 s) on brutal explosions (Shield save / Fever ignition)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.particles.update(dt * 0.35, 0, false, this.player.x * 0.55, this.player.y * 0.5);
      if (this.cameraShake > 0.001) {
        const sx = (Math.random() - 0.5) * this.cameraShake;
        const sy = (Math.random() - 0.5) * this.cameraShake;
        const airHeight = Math.max(0, this.player.y - this.player.groundY);
        this.camera.position.set(
          this.player.x * 0.58 + sx,
          3.42 + this.player.groundY * 0.96 + airHeight * 0.52 + sy,
          this.jetpackTimer > 0 ? 6.4 : 5.6
        );
        this.camera.lookAt(
          this.player.x * 0.46,
          this.player.groundY * 0.92 + airHeight * 0.52 + 2.55,
          -28
        );
      }
      return;
    }

    // PLAYING state — tick active timers (Power-Ups, Fever, combos, near-miss windows)
    const profile = this.player.getProfile();

    if (this.postSaveGraceTimer > 0) {
      this.postSaveGraceTimer = Math.max(0, this.postSaveGraceTimer - dt);
    }

    if (this.dodgeLaneWindow > 0) {
      this.dodgeLaneWindow = Math.max(0, this.dodgeLaneWindow - dt);
    }
    if (this.dodgeJumpWindow > 0) {
      this.dodgeJumpWindow = Math.max(0, this.dodgeJumpWindow - dt);
    }
    if (this.dodgeSlideWindow > 0) {
      this.dodgeSlideWindow = Math.max(0, this.dodgeSlideWindow - dt);
    }
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    }

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
        this.lastComboTier = 1;
        this.hud.updateCombo(1, 0, 0);
      } else {
        this.hud.updateCombo(
          this.getComboMultiplier(),
          this.comboCount,
          this.comboTimer / COMBO_WINDOW
        );
      }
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
        this.jetpackSpawnCooldown = 0.58;
        const nextLane = ([-1, 0, 1] as readonly LaneIndex[])[Math.floor(Math.random() * 3)];
        this.coins.spawnJetpackWave(nextLane, -46, 10, 2.1);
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
    this.syncMusicIntensity();
    this.hud.updateFever(this.feverCharge, this.feverTimer > 0);
    this.syncPowerUpHud();

    // Intense adrenaline speed ramp + extra boost during Fever & Jetpack flight
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP_PER_SEC * dt);
    const feverBonusSpeed = this.feverTimer > 0 ? 4.8 : 0;
    const jetpackBonusSpeed = this.jetpackTimer > 0 ? 8.0 : 0;
    const effectiveSpeed = this.speed + feverBonusSpeed + jetpackBonusSpeed;

    this.distance += effectiveSpeed * dt;

    // Frequent arcade callouts every 100 m milestone
    if (this.distance >= this.nextMilestoneMeters) {
      this.nextMilestoneMeters += 100;
      const idx = this.milestonePhraseCursor++;
      if (idx % 3 === 0) {
        this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
        this.hud.showArcadeCallout('¡ESTÁN WASHED TODOS!', 'hype');
      } else if (idx % 3 === 1) {
        this.hud.showArcadeCallout('LA GORDA!! 🔥', 'fever');
      } else {
        this.hud.showArcadeCallout('¡VISCA EL BARÇA!', 'barca');
      }
    }

    this.track.update(dt, effectiveSpeed);
    this.city.update(dt, effectiveSpeed, this.distance);

    // Announce cyclical biome transitions (Avenida Abierta -> Túnel Urbano -> Puente Panorámico)
    const activeBiome = this.city.getCurrentBiome();
    if (activeBiome !== this.lastAnnouncedBiome) {
      this.lastAnnouncedBiome = activeBiome;
      this.hud.showCollectToast(BIOME_TOAST_LABELS[activeBiome], 'zone');
    }

    // Sync newly generated coin, Jackpot & Power-Up patterns (2-3 parallel lanes on Fever/Magnet)
    this.coins.syncSpawns(this.track.getSafeCoinSpawns(), this.distance, {
      feverActive: this.feverTimer > 0,
      magnetActive: this.magnetTimer > 0
    });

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
          // Shield absorbs 1 impact: 3D explosion, shockwave, hit-stop, camera shake & callout!
          this.shieldActive = false;
          this.player.setShieldActive(false);
          this.postSaveGraceTimer = 0.5;
          this.track.clearObstaclesNearPlayer(this.player.group.position.z);
          this.cameraShake = 0.72;
          this.hitStopTimer = HIT_STOP_DURATION;
          this.audio.playExplosion();
          this.haptics.medium();
          this.impactPos.set(this.player.x, this.player.y, this.player.group.position.z);
          this.particles.emitShieldBreakBurst(this.impactPos);
          this.particles.spawnExplosion(this.impactPos, 0x38bdf8);
          this.hud.showCollectToast('🛡️ ¡ESCUDO SALVADO!', 'powerup');
          this.hud.showArcadeCallout('¡NO ESTOY WASHED!', 'nearmiss');
          this.hud.showCollectToast(profile.cheerPhrase, 'cheer');
          this.syncPowerUpHud();
        } else {
          this.triggerGameOver();
          return;
        }
      } else {
        // Survived cleanly — check for close-call Near-Miss (< 2.8 u) dodge!
        this.checkNearMiss(bounds, prevY);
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

    // Drive HUD peripheral Speed Lines overlay progressively above medium speed & during Fever/Jetpack
    const speedLinesMode: SpeedLinesMode =
      this.jetpackTimer > 0 ? 'jetpack' : this.feverTimer > 0 ? 'fever' : 'normal';
    const baseLinesIntensity = THREE.MathUtils.clamp((effectiveSpeed - 21) / 17, 0, 0.85);
    const speedLinesIntensity =
      speedLinesMode === 'jetpack'
        ? 1.0
        : speedLinesMode === 'fever'
          ? Math.max(0.88, baseLinesIntensity)
          : baseLinesIntensity;
    this.hud.updateSpeedLines(speedLinesIntensity, speedLinesMode);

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
