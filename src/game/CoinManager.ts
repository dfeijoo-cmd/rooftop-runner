import * as THREE from 'three';
import { LANE_WIDTH } from './Player';
import type { CoinSpawnPattern } from './TrackManager';

const POOL_SIZE = 150;
const RECYCLE_Z = 18;
const MAGNET_RADIUS = 1.8;
const MAGNET_RADIUS_SQ = MAGNET_RADIUS * MAGNET_RADIUS;
const COLLECT_RADIUS = 1.1;
const COLLECT_RADIUS_SQ = COLLECT_RADIUS * COLLECT_RADIUS;
const MAGNET_SPEED = 14;
const ROTATION_SPEED = 3.2;

interface PooledCoin {
  mesh: THREE.Mesh;
  active: boolean;
  baseY: number;
  phase: number;
}

export class CoinManager {
  public readonly group = new THREE.Group();

  private readonly pool: PooledCoin[] = [];
  private readonly spawnedPatternIds = new Set<number>();
  private readonly onCollect: () => void;
  private elapsed = 0;

  constructor(onCollect: () => void) {
    this.onCollect = onCollect;

    // Rotated CylinderGeometry so coin stands upright facing camera and spins around Y axis
    const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.11, 16);
    coinGeo.rotateX(Math.PI / 2);

    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.36,
      metalness: 0.86,
      roughness: 0.22
    });

    for (let i = 0; i < POOL_SIZE; i++) {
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
  }

  private acquire(): PooledCoin | null {
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) {
        this.pool[i].active = true;
        this.pool[i].mesh.visible = true;
        return this.pool[i];
      }
    }
    return null;
  }

  public syncSpawns(patterns: readonly CoinSpawnPattern[]): void {
    for (let i = 0; i < patterns.length; i++) {
      const pat = patterns[i];
      if (this.spawnedPatternIds.has(pat.id)) continue;
      this.spawnedPatternIds.add(pat.id);

      const x = pat.lane * LANE_WIDTH;
      const count = pat.count;
      const denom = Math.max(1, count - 1);

      for (let c = 0; c < count; c++) {
        const coin = this.acquire();
        if (!coin) break;

        const z = pat.startZ - c * pat.spacing;
        let y = pat.baseY;
        if (pat.type === 'arc' && pat.arcPeakY !== undefined) {
          const t = c / denom;
          // Smooth parabola peaking cleanly over the barrier center
          const arc = 4 * t * (1 - t);
          y = pat.baseY + arc * (pat.arcPeakY - pat.baseY);
        }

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

    for (let i = 0; i < this.pool.length; i++) {
      const coin = this.pool[i];
      if (!coin.active) continue;

      const pos = coin.mesh.position;
      pos.z += dz;

      // Subtle vertical bobbing and Y-axis spin
      coin.mesh.rotation.y += ROTATION_SPEED * dt;
      const bob = Math.sin(this.elapsed * 4.5 + coin.phase) * 0.08;

      const dx = px - pos.x;
      const dy = py - pos.y;
      const dzToPlayer = pz - pos.z;
      const distSq = dx * dx + dy * dy + dzToPlayer * dzToPlayer;

      if (distSq < COLLECT_RADIUS_SQ) {
        coin.active = false;
        coin.mesh.visible = false;
        this.onCollect();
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
  }

  public reset(): void {
    this.elapsed = 0;
    this.spawnedPatternIds.clear();
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].mesh.visible = false;
    }
  }
}
