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

const ULTRA_HUD_STYLE_ID = 'hud-ultra-kakas-style';

const ULTRA_HUD_CSS = `
.hud-modal-backdrop.start-mode {
  background: linear-gradient(
    180deg,
    rgba(10, 14, 24, 0.42) 0%,
    rgba(10, 14, 24, 0.0) 26%,
    rgba(10, 14, 24, 0.0) 64%,
    rgba(10, 14, 24, 0.72) 100%
  ) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: space-between !important;
  padding:
    calc(26px + var(--safe-top))
    calc(16px + var(--safe-right))
    calc(28px + var(--safe-bottom))
    calc(16px + var(--safe-left)) !important;
}

.hud-start-header {
  width: 100%;
  max-width: 440px;
  text-align: center;
  pointer-events: none;
  margin-top: 6px;
}

.hud-surfers-title {
  margin: 0;
  font-size: clamp(28px, 7.6vw, 44px);
  font-weight: 900;
  letter-spacing: 0.06em;
  line-height: 1.02;
  text-transform: uppercase;
  color: #ffffff;
  text-shadow:
    0 3px 0 rgba(15, 23, 42, 0.92),
    0 8px 24px rgba(0, 0, 0, 0.65);
}

.hud-surfers-rule {
  width: 96px;
  height: 4px;
  margin: 8px auto 0;
  border-radius: 999px;
  background: linear-gradient(90deg, #ffd54f 0%, #ff5722 100%);
  box-shadow: 0 0 14px rgba(255, 160, 40, 0.75);
}

.hud-kaka-center {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  flex: 1 1 auto;
  pointer-events: none;
  padding: 6px 4px;
}

.hud-kaka-badge {
  position: relative;
  display: inline-block;
  transform: rotate(-10deg);
  transform-origin: center center;
  text-align: center;
  animation: hudKakaPulse 2.6s ease-in-out infinite;
  will-change: transform, filter;
}

.hud-kaka-text {
  display: block;
  font-size: clamp(38px, 11.4vw, 72px);
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.015em;
  line-height: 0.96;
  text-transform: uppercase;
  white-space: nowrap;
}

.hud-kaka-stroke {
  color: #0b0b0e;
  -webkit-text-stroke: clamp(8px, 2.3vw, 13px) #0b0b0e;
  paint-order: stroke fill;
  text-shadow:
    0 3px 0 #140806,
    0 6px 0 #1f0a06,
    0 9px 0 #110504,
    0 14px 26px rgba(0, 0, 0, 0.78),
    0 0 34px rgba(255, 115, 20, 0.72);
}

.hud-kaka-fill {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    #fff9b8 0%,
    #ffc82c 30%,
    #ff6a00 66%,
    #e1061c 100%
  );
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 0 10px rgba(255, 184, 38, 0.55));
}

.hud-start-panel {
  width: 100%;
  max-width: 376px;
  text-align: center;
  z-index: 2;
}

.hud-start-panel .hud-meta-row {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 7px 16px;
  margin-bottom: 14px;
  border-radius: 999px;
  background: rgba(10, 14, 24, 0.54);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
}

.hud-start-panel .hud-btn-primary {
  font-size: 18px;
  min-height: 56px;
  letter-spacing: 0.08em;
  box-shadow:
    0 12px 28px rgba(230, 157, 26, 0.45),
    0 0 0 2px rgba(255, 243, 184, 0.35) inset;
}

.hud-start-panel .hud-hint {
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.72);
  color: rgba(248, 250, 252, 0.9);
}

@keyframes hudKakaPulse {
  0%, 100% {
    transform: rotate(-10deg) scale(1);
    filter: drop-shadow(0 0 12px rgba(255, 132, 24, 0.55));
  }
  50% {
    transform: rotate(-10deg) scale(1.035);
    filter: drop-shadow(0 0 26px rgba(255, 194, 46, 0.92));
  }
}
`;

export class Hud {
  private readonly styleEl: HTMLStyleElement | null;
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
    // Inject crisp portada overrides without modifying index.html
    let injected: HTMLStyleElement | null = null;
    if (!document.getElementById(ULTRA_HUD_STYLE_ID)) {
      injected = document.createElement('style');
      injected.id = ULTRA_HUD_STYLE_ID;
      injected.textContent = ULTRA_HUD_CSS;
      document.head.appendChild(injected);
    }
    this.styleEl = injected;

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

    // Start overlay (READY) — crisp 3D showcase + giant diagonal KAKA'S EDITION stamp
    this.startModal = document.createElement('div');
    this.startModal.className = 'hud-modal-backdrop start-mode';
    this.startModal.innerHTML = `
      <header class="hud-start-header">
        <h1 class="hud-surfers-title">ROOFTOP SURFERS</h1>
        <div class="hud-surfers-rule" aria-hidden="true"></div>
      </header>
      <div class="hud-kaka-center" aria-label="Kaka's Edition">
        <div class="hud-kaka-badge">
          <span class="hud-kaka-text hud-kaka-stroke" aria-hidden="true">KAKA'S EDITION</span>
          <span class="hud-kaka-text hud-kaka-fill">KAKA'S EDITION</span>
        </div>
      </div>
      <div class="hud-start-panel">
        <div class="hud-meta-row">
          <span>Récord: <strong id="hud-start-best">0 m</strong></span>
          <span>Monedas: <strong id="hud-start-coins">0</strong></span>
        </div>
        <button id="hud-start-btn" type="button" class="hud-btn hud-btn-primary">JUGAR</button>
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
        <p class="hud-subtitle" style="margin-bottom: 6px; font-size: 11px; letter-spacing: 0.1em;">Rooftop Surfers — Kaka's edition</p>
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
        <p class="hud-subtitle" style="margin-bottom: 6px; font-size: 11px; letter-spacing: 0.1em;">Rooftop Surfers — Kaka's edition</p>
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
    this.styleEl?.remove();
    this.root.remove();
    this.startModal.remove();
    this.pauseModal.remove();
    this.gameOverModal.remove();
  }
}
