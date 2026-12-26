import * as THREE from 'three';
import { StatusBar } from '@capacitor/status-bar';
import { AudioManager } from './AudioManager';
import { CityScenery } from './CityScenery';
import { CoinManager } from './CoinManager';
import { HapticsManager } from './HapticsManager';
import { InputController } from './InputController';
import { Player } from './Player';
import { TrackManager } from './TrackManager';
import { Hud, type GameState } from '../ui/Hud';

const INITIAL_SPEED = 16;
const MAX_SPEED = 34;
const SPEED_RAMP_PER_SEC = 0.24;
const MAX_DT = 0.05;

export class Engine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly player: Player;
  private readonly track: TrackManager;
  private readonly city: CityScenery;
  private readonly coins: CoinManager;
  private readonly hud: Hud;
  private readonly input: InputController;
  private readonly audio: AudioManager;
  private readonly haptics: HapticsManager;

  private readonly playerCenter = new THREE.Vector3();
  private state: GameState = 'READY';
  private rafId: number | null = null;
  private lastTime = 0;

  private speed = INITIAL_SPEED;
  private distance = 0;
  private runCoins = 0;
  private bestMeters = 0;
  private totalCoins = 0;
  private cameraShake = 0;

  constructor(canvas: HTMLCanvasElement, uiContainer: HTMLElement) {
    this.audio = new AudioManager();
    this.haptics = new HapticsManager();

    try {
      void StatusBar.hide().catch(() => {});
    } catch {
      // Ignore on web or when StatusBar plugin is unavailable
    }

    // Renderer tuned for 60 FPS mobile WebGL
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Scene & dusk-to-night urban skyline atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = this.createSkyGradientTexture();
    this.scene.fog = new THREE.FogExp2(0x162238, 0.0085);

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      240
    );
    this.camera.position.set(0, 5.2, 8.6);
    this.camera.lookAt(0, 1.8, -14);

    this.setupLights();

    // Core world & runner modules
    this.city = new CityScenery();
    this.track = new TrackManager();
    this.player = new Player();
    this.coins = new CoinManager(() => {
      if (this.state !== 'PLAYING') return;
      this.runCoins += 1;
      this.audio.playCoin();
      this.haptics.light();
      this.hud.updateScore(this.distance, this.runCoins);
    });

    this.scene.add(this.city.group);
    this.scene.add(this.track.group);
    this.scene.add(this.player.shadowMesh);
    this.scene.add(this.player.group);
    this.scene.add(this.coins.group);

    // Sync initial safe coin spawns so coins appear immediately behind title screen
    this.coins.syncSpawns(this.track.getSafeCoinSpawns());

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
      }
    });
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
        if (!wasGrounded || (this.player.isSliding && !wasSliding)) {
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

  private createSkyGradientTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#0a1224');
    grad.addColorStop(0.45, '#14233d');
    grad.addColorStop(0.75, '#223352');
    grad.addColorStop(1.0, '#3a3446');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0x9ec5f8, 0x262133, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffdfb0, 1.38);
    key.position.set(16, 28, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 85;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 18;
    key.shadow.camera.bottom = -28;
    key.shadow.bias = -0.0008;
    this.scene.add(key);

    // Subtle cool skyline rim light to separate trains and runner from dark city backdrop
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.52);
    rim.position.set(-18, 12, -20);
    this.scene.add(rim);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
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
      this.hud.updateScore(0, 0);
      this.hud.setState('PLAYING');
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
    this.coins.syncSpawns(this.track.getSafeCoinSpawns());

    this.speed = INITIAL_SPEED;
    this.distance = 0;
    this.runCoins = 0;
    this.cameraShake = 0;

    this.camera.position.set(0, 5.2, 8.6);
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();

    this.hud.updateScore(0, 0);
    this.state = 'PLAYING';
    this.lastTime = performance.now();
    this.hud.setState('PLAYING');
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.cameraShake = 0.55;
    this.audio.resetStreak();
    this.audio.playCrash();
    this.haptics.error();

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
      // Gentle living city preview behind the title screen
      this.city.update(dt, 4.5);
      this.player.update(dt, 0, false);
      const t = performance.now() * 0.0005;
      this.camera.position.set(Math.sin(t) * 1.4, 5.0, 8.8);
      this.camera.lookAt(0, 2.0, -14);
      return;
    }

    if (this.state === 'GAME_OVER') {
      // Settle subtle impact shake after crash
      if (this.cameraShake > 0.001) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
        const sx = (Math.random() - 0.5) * this.cameraShake;
        const sy = (Math.random() - 0.5) * this.cameraShake;
        this.camera.position.set(this.player.x * 0.55 + sx, this.player.y * 0.5 + 5.1 + sy, 8.5);
      }
      return;
    }

    // PLAYING state
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP_PER_SEC * dt);
    this.distance += this.speed * dt;

    this.track.update(dt, this.speed);
    this.city.update(dt, this.speed);

    // Sync any newly generated coin spawn patterns from track
    this.coins.syncSpawns(this.track.getSafeCoinSpawns());

    // Update runner kinematics and resolve ground/roof/obstacle collisions
    const prevY = this.player.previousY;
    this.player.update(dt, this.speed, true);

    const bounds = this.player.getBounds();
    const collision = this.track.resolveCollision(bounds, prevY);
    this.player.setGroundY(collision.groundY);

    if (collision.crashed) {
      this.triggerGameOver();
      return;
    }

    // Keep player snapped upward when climbing ramp smoothly
    if (this.player.y < collision.groundY) {
      this.player.group.position.y = collision.groundY;
      this.player.vy = 0;
      this.player.isGrounded = true;
    }

    // Coins rotation, magnet pull, and collection
    this.player.getCollectCenter(this.playerCenter);
    this.coins.update(dt, this.speed, this.playerCenter);

    // Smooth camera tracking lane & rooftop elevation
    const targetCamX = this.player.x * 0.55;
    const targetCamY = 5.1 + this.player.y * 0.52;
    const camLerp = 1 - Math.exp(-8 * dt);
    this.camera.position.x += (targetCamX - this.camera.position.x) * camLerp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * camLerp;
    this.camera.position.z = 8.4;

    const targetFov = 59 + ((this.speed - INITIAL_SPEED) / (MAX_SPEED - INITIAL_SPEED)) * 7;
    if (Math.abs(targetFov - this.camera.fov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.player.x * 0.45, this.player.y * 0.48 + 1.85, -14);

    // Update HUD distance display
    this.hud.updateScore(this.distance, this.runCoins);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(MAX_DT, Math.max(0, rawDt));

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.input.destroy();
    this.audio.destroy();
    this.hud.destroy();
    this.renderer.dispose();
  }
}
