export type GameState = 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export const STORAGE_BEST_M_KEY = 'rooftop_runner_best_m';
export const STORAGE_TOTAL_COINS_KEY = 'rooftop_runner_total_coins';

export interface HudCallbacks {
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
}

export interface PersistedRecords {
  bestMeters: number;
  totalCoins: number;
}

const ICON_SOUND_ON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.18"/>' +
  '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
  '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' +
  '</svg>';

const ICON_SOUND_OFF =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.12"/>' +
  '<line x1="23" y1="9" x2="17" y2="15"/>' +
  '<line x1="17" y1="9" x2="23" y2="15"/>' +
  '</svg>';

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly topbar: HTMLDivElement;
  private readonly distanceEl: HTMLSpanElement;
  private readonly coinsEl: HTMLSpanElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly startModal: HTMLDivElement;
  private readonly startBestEl: HTMLElement;
  private readonly startTotalCoinsEl: HTMLElement;

  private readonly pauseModal: HTMLDivElement;

  private readonly gameOverModal: HTMLDivElement;
  private readonly recordBadgeEl: HTMLDivElement;
  private readonly goDistanceEl: HTMLDivElement;
  private readonly goCoinsEl: HTMLDivElement;
  private readonly goBestEl: HTMLElement;
  private readonly goTotalCoinsEl: HTMLElement;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'hud-root';

    // Top bar (left: pause + mute + distance, right: coins counter)
    this.topbar = document.createElement('div');
    this.topbar.className = 'hud-topbar hidden';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'hud-left';

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.id = 'hud-pause-btn';
    this.pauseBtn.type = 'button';
    this.pauseBtn.className = 'hud-btn-icon';
    this.pauseBtn.setAttribute('aria-label', 'Pausar');
    this.pauseBtn.textContent = '||';
    this.pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onPause();
    });

    this.muteBtn = document.createElement('button');
    this.muteBtn.id = 'hud-mute-btn';
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'hud-btn-icon';
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleMute();
    });
    this.setMuted(false);

    const distancePill = document.createElement('div');
    distancePill.className = 'hud-pill';
    this.distanceEl = document.createElement('span');
    this.distanceEl.className = 'hud-distance-value';
    this.distanceEl.textContent = '0';
    const distanceUnit = document.createElement('span');
    distanceUnit.className = 'hud-distance-unit';
    distanceUnit.textContent = 'm';
    distancePill.append(this.distanceEl, distanceUnit);

    leftGroup.append(this.pauseBtn, this.muteBtn, distancePill);

    const coinsPill = document.createElement('div');
    coinsPill.className = 'hud-pill';
    coinsPill.innerHTML =
      '<svg class="hud-coin-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10" fill="#f59e0b" stroke="#fde68a" stroke-width="2"/>' +
      '<circle cx="12" cy="12" r="6.2" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/>' +
      '<rect x="10.8" y="8" width="2.4" height="8" rx="1" fill="#fff7d6"/>' +
      '</svg>';
    this.coinsEl = document.createElement('span');
    this.coinsEl.className = 'hud-coin-value';
    this.coinsEl.textContent = '0';
    coinsPill.append(this.coinsEl);

    this.topbar.append(leftGroup, coinsPill);
    this.root.append(this.topbar);

    // Start overlay (READY)
    this.startModal = document.createElement('div');
    this.startModal.className = 'hud-modal-backdrop start-mode';
    this.startModal.innerHTML = `
      <div class="hud-start-panel">
        <h1 class="hud-title">Rooftop Runner</h1>
        <p class="hud-subtitle">Skyline Metro</p>
        <div class="hud-meta-row">
          <span>Récord: <strong id="hud-start-best">0 m</strong></span>
          <span>Monedas: <strong id="hud-start-coins">0</strong></span>
        </div>
        <button id="hud-start-btn" type="button" class="hud-btn hud-btn-primary">Jugar</button>
        <p class="hud-hint">Desliza o usa flechas · Espacio para saltar · P para pausar</p>
      </div>
    `;
    this.startBestEl = this.startModal.querySelector('#hud-start-best')!;
    this.startTotalCoinsEl = this.startModal.querySelector('#hud-start-coins')!;
    this.startModal.querySelector('#hud-start-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onStart();
    });

    // Pause modal
    this.pauseModal = document.createElement('div');
    this.pauseModal.className = 'hud-modal-backdrop hidden';
    this.pauseModal.innerHTML = `
      <div class="hud-card" role="dialog" aria-modal="true" aria-label="Pausa">
        <p class="hud-subtitle" style="margin-bottom: 6px; font-size: 11px; letter-spacing: 0.1em;">Rooftop Surfers Kaka's edition</p>
        <h2 class="hud-modal-title">En pausa</h2>
        <div class="hud-actions">
          <button id="hud-resume-btn" type="button" class="hud-btn hud-btn-primary">Continuar</button>
          <button id="hud-pause-restart-btn" type="button" class="hud-btn hud-btn-secondary">Reiniciar</button>
        </div>
      </div>
    `;
    this.pauseModal.querySelector('#hud-resume-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onResume();
    });
    this.pauseModal.querySelector('#hud-pause-restart-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRestart();
    });

    // Game Over modal
    this.gameOverModal = document.createElement('div');
    this.gameOverModal.className = 'hud-modal-backdrop hidden';
    this.gameOverModal.innerHTML = `
      <div class="hud-card" role="dialog" aria-modal="true" aria-label="Fin de la partida">
        <p class="hud-subtitle" style="margin-bottom: 6px; font-size: 11px; letter-spacing: 0.1em;">Rooftop Surfers Kaka's edition</p>
        <h2 class="hud-modal-title">Fin de carrera</h2>
        <div id="hud-record-badge" class="hud-record-badge hidden">Nuevo récord</div>
        <div class="hud-stats">
          <div class="hud-stat">
            <div class="hud-stat-label">Distancia</div>
            <div id="hud-go-distance" class="hud-stat-value">0 m</div>
          </div>
          <div class="hud-stat">
            <div class="hud-stat-label">Monedas</div>
            <div id="hud-go-coins" class="hud-stat-value gold">0</div>
          </div>
        </div>
        <div class="hud-meta-row">
          <span>Récord: <strong id="hud-go-best">0 m</strong></span>
          <span>Total: <strong id="hud-go-total">0</strong></span>
        </div>
        <div class="hud-actions">
          <button id="hud-retry-btn" type="button" class="hud-btn hud-btn-primary">Jugar de nuevo</button>
        </div>
      </div>
    `;
    this.recordBadgeEl = this.gameOverModal.querySelector('#hud-record-badge')!;
    this.goDistanceEl = this.gameOverModal.querySelector('#hud-go-distance')!;
    this.goCoinsEl = this.gameOverModal.querySelector('#hud-go-coins')!;
    this.goBestEl = this.gameOverModal.querySelector('#hud-go-best')!;
    this.goTotalCoinsEl = this.gameOverModal.querySelector('#hud-go-total')!;
    this.gameOverModal.querySelector('#hud-retry-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRestart();
    });

    container.append(this.root, this.startModal, this.pauseModal, this.gameOverModal);
  }

  public static loadRecords(): PersistedRecords {
    try {
      const bestRaw = localStorage.getItem(STORAGE_BEST_M_KEY);
      const totalRaw = localStorage.getItem(STORAGE_TOTAL_COINS_KEY);
      const bestMeters = bestRaw ? Math.max(0, Math.floor(Number(bestRaw) || 0)) : 0;
      const totalCoins = totalRaw ? Math.max(0, Math.floor(Number(totalRaw) || 0)) : 0;
      return { bestMeters, totalCoins };
    } catch {
      return { bestMeters: 0, totalCoins: 0 };
    }
  }

  public static saveRecords(bestMeters: number, totalCoins: number): void {
    try {
      localStorage.setItem(STORAGE_BEST_M_KEY, String(Math.floor(bestMeters)));
      localStorage.setItem(STORAGE_TOTAL_COINS_KEY, String(Math.floor(totalCoins)));
    } catch {
      // Ignore storage errors in restricted webviews
    }
  }

  public setRecords(bestMeters: number, totalCoins: number): void {
    this.startBestEl.textContent = `${bestMeters} m`;
    this.startTotalCoinsEl.textContent = String(totalCoins);
    this.goBestEl.textContent = `${bestMeters} m`;
    this.goTotalCoinsEl.textContent = String(totalCoins);
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    this.muteBtn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }

  public updateScore(meters: number, coins: number): void {
    this.distanceEl.textContent = String(Math.floor(meters));
    this.coinsEl.textContent = String(coins);
  }

  public setState(state: GameState): void {
    this.topbar.classList.toggle('hidden', state === 'READY');
    this.pauseBtn.disabled = state !== 'PLAYING';
    this.startModal.classList.toggle('hidden', state !== 'READY');
    this.pauseModal.classList.toggle('hidden', state !== 'PAUSED');
    this.gameOverModal.classList.toggle('hidden', state !== 'GAME_OVER');
  }

  public showGameOver(
    meters: number,
    coins: number,
    bestMeters: number,
    totalCoins: number,
    isNewBest: boolean
  ): void {
    this.goDistanceEl.textContent = `${Math.floor(meters)} m`;
    this.goCoinsEl.textContent = String(coins);
    this.recordBadgeEl.classList.toggle('hidden', !isNewBest);
    this.setRecords(bestMeters, totalCoins);
    this.setState('GAME_OVER');
  }

  public destroy(): void {
    this.root.remove();
    this.startModal.remove();
    this.pauseModal.remove();
    this.gameOverModal.remove();
  }
}
