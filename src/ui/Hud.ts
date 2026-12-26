import {
  KAKAS_ROSTER,
  STORAGE_CHARACTER_KEY,
  getCharacterProfile,
  resolveCharacterId,
  type KakaCharacterId
} from '../game/Player';
import type { CollectibleType, PowerUpType } from '../game/CoinManager';

export type GameState = 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
export type ToastVariant = CollectibleType | 'fever' | 'powerup' | 'cheer' | 'zone';
export type SpeedLinesMode = 'normal' | 'fever' | 'jetpack';
export type ArcadeCalloutStyle =
  | 'snack'
  | 'fever'
  | 'jackpot'
  | 'nearmiss'
  | 'barca'
  | 'hype'
  | 'washed';

export const ARCADE_PHRASES = {
  snack: [
    'ME DA UNA PORFA 🍕',
    'LA GORDA! 🍔',
    'ME DA UNA PORFA',
    '¡LA GORDA EN LLAMAS!'
  ],
  streak: [
    'LA GORDA!! 🔥',
    '¡LLUVIA DE MONEDAS!',
    "¡FIEBRE KAKA'S x5!",
    '¡VISCA EL BARÇA!',
    '¡ESTÁN WASHED TODOS!'
  ],
  nearmiss: [
    '¡CASI! +15 ⚡',
    '¡NO ESTOY WASHED!',
    '¡REFLEJOS DE 10!'
  ]
} as const;

export interface ActivePowerUpHudItem {
  readonly type: PowerUpType;
  readonly remainingRatio: number; // 0..1 (1 for shield)
  readonly label: string;
}

export const STORAGE_BEST_M_KEY = 'rooftop_runner_best_m';
export const STORAGE_TOTAL_COINS_KEY = 'rooftop_runner_total_coins';

export interface HudCallbacks {
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu?: () => void;
  onToggleMute: () => void;
  onSelectCharacter?: (id: KakaCharacterId) => void;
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

const POWERUP_ICONS: Record<PowerUpType, string> = {
  magnet: '🧲',
  shield: '🛡️',
  superjump: '👟',
  jetpack: '🚀'
};

const POWERUP_COLORS: Record<PowerUpType, string> = {
  magnet: '#ef4444',
  shield: '#38bdf8',
  superjump: '#f5c418',
  jetpack: '#fb923c'
};

const ULTRA_HUD_STYLE_ID = 'hud-ultra-kakas-style';

const ULTRA_HUD_CSS = `
.hud-modal-backdrop.start-mode {
  background: linear-gradient(
    180deg,
    rgba(10, 14, 24, 0.42) 0%,
    rgba(10, 14, 24, 0.0) 26%,
    rgba(10, 14, 24, 0.0) 58%,
    rgba(10, 14, 24, 0.78) 100%
  ) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: space-between !important;
  padding:
    calc(24px + var(--safe-top))
    calc(14px + var(--safe-right))
    calc(22px + var(--safe-bottom))
    calc(14px + var(--safe-left)) !important;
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
  background: linear-gradient(90deg, #004d98 0%, #edbb00 50%, #a50044 100%);
  box-shadow: 0 0 14px rgba(237, 187, 0, 0.7);
}

.hud-kaka-center {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  flex: 1 1 auto;
  pointer-events: none;
  padding: 4px 4px;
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
  font-size: clamp(36px, 11vw, 70px);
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
  max-width: 404px;
  text-align: center;
  z-index: 2;
}

.hud-start-panel .hud-meta-row {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 6px 16px;
  margin-bottom: 10px;
  border-radius: 999px;
  background: rgba(10, 14, 24, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
}

.hud-roster-bar {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  margin: 0 0 7px;
  padding: 5px;
  border-radius: 14px;
  background: rgba(8, 12, 22, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42);
}

.hud-roster-passive {
  margin: 0 0 11px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(10, 16, 30, 0.78);
  border: 1px solid rgba(245, 196, 24, 0.34);
  font-size: clamp(11px, 3vw, 12.5px);
  font-weight: 700;
  color: #fef3c7;
  letter-spacing: 0.015em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}

.hud-roster-chip {
  appearance: none;
  border: 2px solid rgba(255, 255, 255, 0.16);
  border-radius: 10px;
  background: rgba(20, 28, 44, 0.85);
  color: rgba(241, 245, 249, 0.88);
  padding: 7px 2px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
  -webkit-tap-highlight-color: transparent;
  min-height: 44px;
}

.hud-roster-chip:active {
  transform: scale(0.95);
}

.hud-roster-num {
  font-size: 11px;
  font-weight: 900;
  line-height: 1;
  color: #f5c418;
  letter-spacing: 0.03em;
}

.hud-roster-name {
  font-size: clamp(9.5px, 2.5vw, 11.5px);
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.hud-roster-chip.active {
  border-color: #f5c418;
  background: linear-gradient(155deg, rgba(0, 77, 152, 0.94) 0%, rgba(165, 0, 68, 0.94) 100%);
  color: #ffffff;
  transform: translateY(-2px);
  box-shadow:
    0 0 0 1px rgba(245, 196, 24, 0.55),
    0 6px 16px rgba(0, 77, 152, 0.45),
    0 0 14px rgba(237, 187, 0, 0.38);
}

.hud-start-panel .hud-btn-primary {
  font-size: 18px;
  min-height: 54px;
  letter-spacing: 0.08em;
  box-shadow:
    0 12px 28px rgba(230, 157, 26, 0.45),
    0 0 0 2px rgba(255, 243, 184, 0.35) inset;
}

.hud-start-panel .hud-hint {
  margin-top: 8px;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.72);
  color: rgba(248, 250, 252, 0.9);
}

.hud-model-status {
  margin: 4px 0 0;
  font-size: 10px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: rgba(226, 232, 240, 0.62);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.72);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hud-model-status.is-ok {
  color: rgba(134, 239, 172, 0.8);
}

.hud-model-status.is-fallback {
  color: rgba(253, 224, 71, 0.8);
}

/* Gameplay HUD header stack (topbar + active character pill + Fever x2 bar + Power-Up timers) */
.hud-top-stack {
  display: flex;
  flex-direction: column;
  gap: 7px;
  width: 100%;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.hud-top-stack.hidden {
  opacity: 0;
  transform: translateY(-10px);
  pointer-events: none;
}

.hud-left {
  flex-wrap: wrap;
  gap: 7px !important;
}

.hud-char-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px;
  border-radius: 10px;
  background: rgba(10, 16, 30, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-left: 4px solid #c41828;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.32);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #ffffff;
  white-space: nowrap;
}

.hud-char-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #f5c418;
  box-shadow: 0 0 8px rgba(245, 196, 24, 0.8);
}

.hud-char-num {
  color: #f5c418;
}

.hud-sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.hud-fever-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(9, 14, 26, 0.76);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.34);
  min-width: 158px;
  max-width: 224px;
  flex: 1 1 auto;
}

.hud-fever-wrap.active {
  border-color: #f5c418;
  background: linear-gradient(90deg, rgba(0, 77, 152, 0.88), rgba(165, 0, 68, 0.88));
  box-shadow: 0 0 18px rgba(245, 196, 24, 0.65);
  animation: hudFeverPulse 0.75s ease-in-out infinite;
}

.hud-fever-label {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #f8fafc;
  white-space: nowrap;
}

.hud-fever-track {
  flex: 1 1 auto;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.hud-fever-fill {
  width: 0%;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #004d98 0%, #a50044 55%, #f5c418 100%);
  transition: width 0.1s linear;
}

.hud-fever-wrap.active .hud-fever-fill {
  background: linear-gradient(90deg, #fef08a 0%, #f5c418 50%, #ff6a00 100%);
}

.hud-fever-mult {
  font-size: 11px;
  font-weight: 900;
  color: #f5c418;
  letter-spacing: 0.02em;
}

.hud-powerup-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
}

.hud-pu-pill {
  display: inline-flex;
  flex-direction: column;
  gap: 3px;
  min-width: 64px;
  padding: 4px 8px;
  border-radius: 10px;
  background: rgba(10, 16, 30, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.36);
}

.hud-pu-top {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: #ffffff;
  text-transform: uppercase;
  white-space: nowrap;
}

.hud-pu-bar {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  overflow: hidden;
}

.hud-pu-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.08s linear;
}

.hud-toast-layer {
  position: fixed;
  top: calc(108px + var(--safe-top));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
  z-index: 25;
}

.hud-collect-toast {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 16px;
  border-radius: 999px;
  font-size: clamp(13.5px, 3.8vw, 16.5px);
  font-weight: 900;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #ffffff;
  white-space: nowrap;
  border: 2px solid #f5c418;
  background: rgba(15, 23, 42, 0.88);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.5), 0 0 16px rgba(245, 196, 24, 0.42);
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.65);
  animation: hudToastFloat 0.98s cubic-bezier(0.2, 0.9, 0.25, 1) forwards;
  will-change: transform, opacity;
}

.hud-collect-toast.toast-pizza {
  background: linear-gradient(135deg, rgba(186, 36, 18, 0.92), rgba(217, 119, 6, 0.92));
  border-color: #fde047;
}

.hud-collect-toast.toast-burger {
  background: linear-gradient(135deg, rgba(146, 64, 14, 0.92), rgba(202, 138, 4, 0.92));
  border-color: #fcd34d;
}

.hud-collect-toast.toast-football {
  background: linear-gradient(135deg, rgba(0, 77, 152, 0.95), rgba(165, 0, 68, 0.95));
  border-color: #edbb00;
}

.hud-collect-toast.toast-volleyball {
  background: linear-gradient(135deg, rgba(11, 78, 181, 0.94), rgba(217, 158, 0, 0.94));
  border-color: #fef08a;
}

.hud-collect-toast.toast-fever {
  background: linear-gradient(135deg, rgba(0, 77, 152, 0.96), rgba(165, 0, 68, 0.96), rgba(230, 140, 0, 0.96));
  border-color: #fef08a;
  font-size: clamp(15px, 4.4vw, 19px);
}

.hud-collect-toast.toast-powerup {
  background: linear-gradient(135deg, rgba(14, 116, 144, 0.95), rgba(29, 78, 216, 0.95));
  border-color: #7dd3fc;
}

.hud-collect-toast.toast-cheer {
  background: linear-gradient(135deg, rgba(165, 0, 68, 0.95), rgba(0, 77, 152, 0.95));
  border-color: #f5c418;
}

.hud-collect-toast.toast-zone {
  background: rgba(9, 14, 28, 0.9);
  border-color: #94a3b8;
  font-size: clamp(12.5px, 3.4vw, 14.5px);
}

.hud-collect-toast.toast-jackpot {
  background: linear-gradient(135deg, rgba(234, 179, 8, 0.98), rgba(165, 0, 68, 0.96), rgba(0, 77, 152, 0.96));
  border-color: #fef08a;
  font-size: clamp(15px, 4.4vw, 19px);
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.6), 0 0 24px rgba(250, 204, 21, 0.72);
}

/* Edge kinetic Speed Lines overlay (left & right borders only, pointer-events: none) */
.hud-speed-lines {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 6;
  opacity: 0;
  transition: opacity 0.14s linear;
  overflow: hidden;
  will-change: opacity;
}

.hud-speed-edge {
  position: absolute;
  top: -8%;
  bottom: -8%;
  width: clamp(44px, 14vw, 118px);
  pointer-events: none;
  will-change: transform;
  animation: hudSpeedJitter 0.16s steps(2, end) infinite;
}

.hud-speed-edge.left {
  left: 0;
  background:
    repeating-linear-gradient(
      -12deg,
      rgba(255, 250, 230, 0.48) 0px,
      rgba(255, 250, 230, 0.48) 2px,
      transparent 2px,
      transparent 16px
    ),
    linear-gradient(90deg, rgba(255, 244, 214, 0.28) 0%, transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, #000 0%, rgba(0, 0, 0, 0.55) 45%, transparent 100%);
  mask-image: linear-gradient(90deg, #000 0%, rgba(0, 0, 0, 0.55) 45%, transparent 100%);
}

.hud-speed-edge.right {
  right: 0;
  background:
    repeating-linear-gradient(
      12deg,
      rgba(255, 250, 230, 0.48) 0px,
      rgba(255, 250, 230, 0.48) 2px,
      transparent 2px,
      transparent 16px
    ),
    linear-gradient(270deg, rgba(255, 244, 214, 0.28) 0%, transparent 100%);
  -webkit-mask-image: linear-gradient(270deg, #000 0%, rgba(0, 0, 0, 0.55) 45%, transparent 100%);
  mask-image: linear-gradient(270deg, #000 0%, rgba(0, 0, 0, 0.55) 45%, transparent 100%);
}

.hud-speed-lines.mode-fever .hud-speed-edge.left {
  background:
    repeating-linear-gradient(
      -14deg,
      rgba(245, 196, 24, 0.78) 0px,
      rgba(245, 196, 24, 0.78) 3px,
      transparent 3px,
      transparent 13px
    ),
    linear-gradient(90deg, rgba(0, 77, 152, 0.52) 0%, rgba(245, 196, 24, 0.22) 55%, transparent 100%);
}

.hud-speed-lines.mode-fever .hud-speed-edge.right {
  background:
    repeating-linear-gradient(
      14deg,
      rgba(245, 196, 24, 0.78) 0px,
      rgba(245, 196, 24, 0.78) 3px,
      transparent 3px,
      transparent 13px
    ),
    linear-gradient(270deg, rgba(165, 0, 68, 0.56) 0%, rgba(245, 196, 24, 0.22) 55%, transparent 100%);
}

.hud-speed-lines.mode-jetpack .hud-speed-edge.left,
.hud-speed-lines.mode-jetpack .hud-speed-edge.right {
  animation-duration: 0.11s;
}

.hud-speed-lines.mode-jetpack .hud-speed-edge.left {
  background:
    repeating-linear-gradient(
      -15deg,
      rgba(255, 210, 70, 0.85) 0px,
      rgba(255, 107, 0, 0.72) 3px,
      transparent 3px,
      transparent 12px
    ),
    linear-gradient(90deg, rgba(0, 77, 152, 0.48) 0%, rgba(255, 107, 0, 0.25) 55%, transparent 100%);
}

.hud-speed-lines.mode-jetpack .hud-speed-edge.right {
  background:
    repeating-linear-gradient(
      15deg,
      rgba(255, 210, 70, 0.85) 0px,
      rgba(255, 107, 0, 0.72) 3px,
      transparent 3px,
      transparent 12px
    ),
    linear-gradient(270deg, rgba(165, 0, 68, 0.52) 0%, rgba(255, 107, 0, 0.25) 55%, transparent 100%);
}

/* Dynamic COMBO badge (x2 / x3 / x5) */
.hud-combo-badge {
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 4px 11px 5px;
  border-radius: 12px;
  border: 2px solid #f5c418;
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 41, 59, 0.92));
  box-shadow: 0 5px 16px rgba(0, 0, 0, 0.45), 0 0 14px rgba(245, 196, 24, 0.42);
  transform-origin: center center;
  will-change: transform;
  flex: 0 0 auto;
}

.hud-combo-badge.visible {
  display: inline-flex;
}

.hud-combo-badge.combo-x2 {
  border-color: #facc15;
  background: linear-gradient(135deg, rgba(161, 98, 7, 0.94), rgba(202, 138, 4, 0.94));
}

.hud-combo-badge.combo-x3 {
  border-color: #fde047;
  background: linear-gradient(135deg, rgba(234, 88, 12, 0.96), rgba(165, 0, 68, 0.96));
  box-shadow: 0 5px 18px rgba(0, 0, 0, 0.52), 0 0 18px rgba(251, 146, 60, 0.62);
}

.hud-combo-badge.combo-x5 {
  border-color: #fef08a;
  background: linear-gradient(135deg, rgba(0, 77, 152, 0.98), rgba(165, 0, 68, 0.98), rgba(234, 179, 8, 0.98));
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.58), 0 0 24px rgba(250, 204, 21, 0.85);
}

.hud-combo-badge.pop-a {
  animation: hudComboBounceA 0.24s cubic-bezier(0.2, 1.35, 0.4, 1);
}

.hud-combo-badge.pop-b {
  animation: hudComboBounceB 0.24s cubic-bezier(0.2, 1.35, 0.4, 1);
}

.hud-combo-top {
  display: flex;
  align-items: baseline;
  gap: 5px;
  line-height: 1;
}

.hud-combo-mult {
  font-size: clamp(12px, 3.3vw, 15px);
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.04em;
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.72);
  white-space: nowrap;
}

.hud-combo-streak {
  font-size: 10px;
  font-weight: 800;
  color: #fef08a;
  white-space: nowrap;
}

.hud-combo-bar {
  width: 100%;
  min-width: 58px;
  height: 3.5px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.35);
  overflow: hidden;
}

.hud-combo-fill {
  height: 100%;
  width: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #fef08a, #ffffff);
  transition: width 0.08s linear;
}

/* Staggered upper-sky kinetic arcade callout layer (never covers center runner/obstacles) */
.hud-callout-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 28;
  overflow: hidden;
}

.hud-arcade-callout {
  position: fixed;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: min(78vw, 320px);
  padding: 6px 14px;
  border-radius: 12px;
  border: 3px solid #0b0d17;
  font-size: clamp(14px, 4.3vw, 21px);
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.03em;
  line-height: 1.05;
  text-transform: uppercase;
  text-align: center;
  color: #ffffff;
  text-shadow:
    -1.5px -1.5px 0 #0b0d17,
    1.5px -1.5px 0 #0b0d17,
    -1.5px 1.5px 0 #0b0d17,
    1.5px 1.5px 0 #0b0d17,
    0 3px 0 #0b0d17;
  box-shadow:
    0 5px 0 rgba(11, 13, 23, 0.92),
    0 10px 24px rgba(0, 0, 0, 0.52);
  pointer-events: none;
  white-space: nowrap;
  will-change: transform, opacity;
  animation: hudCalloutPop 1.08s cubic-bezier(0.18, 1.22, 0.32, 1) forwards;
}

.hud-arcade-callout.callout-slot-0 {
  top: calc(112px + var(--safe-top));
  left: clamp(8px, 3vw, 24px);
  --callout-tilt: -8deg;
  --callout-tx: 0%;
}

.hud-arcade-callout.callout-slot-1 {
  top: calc(118px + var(--safe-top));
  right: clamp(8px, 3vw, 24px);
  --callout-tilt: 8deg;
  --callout-tx: 0%;
}

.hud-arcade-callout.callout-slot-2 {
  top: calc(158px + var(--safe-top));
  left: 50%;
  --callout-tilt: -4deg;
  --callout-tx: -50%;
}

.hud-arcade-callout.style-snack {
  background: linear-gradient(135deg, #ff5e00 0%, #f59e0b 52%, #dc2626 100%);
  box-shadow: 0 5px 0 #0b0d17, 0 0 20px rgba(255, 138, 0, 0.65);
}

.hud-arcade-callout.style-fever {
  background: linear-gradient(135deg, #004d98 0%, #a50044 50%, #f5c418 100%);
  font-size: clamp(15.5px, 4.8vw, 23px);
  box-shadow: 0 5px 0 #0b0d17, 0 0 26px rgba(245, 196, 24, 0.85);
}

.hud-arcade-callout.style-jackpot {
  background: linear-gradient(135deg, #facc15 0%, #f59e0b 45%, #a50044 100%);
  font-size: clamp(15.5px, 4.8vw, 23px);
  box-shadow: 0 5px 0 #0b0d17, 0 0 28px rgba(250, 204, 21, 0.9);
}

.hud-arcade-callout.style-nearmiss {
  background: linear-gradient(135deg, #06b6d4 0%, #2563eb 60%, #7c3aed 100%);
  box-shadow: 0 5px 0 #0b0d17, 0 0 22px rgba(56, 189, 248, 0.78);
}

.hud-arcade-callout.style-barca {
  background: linear-gradient(135deg, #004d98 0%, #a50044 100%);
  border-color: #f5c418;
  box-shadow: 0 5px 0 #0b0d17, 0 0 22px rgba(0, 77, 152, 0.72);
}

.hud-arcade-callout.style-hype {
  background: linear-gradient(135deg, #e11d48 0%, #f97316 55%, #facc15 100%);
  box-shadow: 0 5px 0 #0b0d17, 0 0 22px rgba(249, 115, 22, 0.72);
}

.hud-arcade-callout.style-washed {
  background: linear-gradient(135deg, #7f1d1d 0%, #dc2626 55%, #111827 100%);
  border-color: #f87171;
  box-shadow: 0 5px 0 #0b0d17, 0 0 26px rgba(220, 38, 38, 0.82);
}

/* Game Over WASHED impact header */
.hud-washed-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin: 2px 0 10px;
}

.hud-washed-title {
  display: inline-block;
  margin: 0;
  font-size: clamp(32px, 9.6vw, 48px);
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.04em;
  line-height: 0.98;
  text-transform: uppercase;
  color: #fef2f2;
  background: linear-gradient(180deg, #fff5f5 0%, #fca5a5 35%, #ef4444 72%, #991b1b 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 4px 0 #090d16) drop-shadow(0 0 18px rgba(239, 68, 68, 0.68));
  transform: rotate(-5deg);
}

.hud-washed-sub {
  margin: 2px 0 0;
  padding: 4px 12px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(153, 27, 27, 0.9), rgba(165, 0, 68, 0.9), rgba(0, 77, 152, 0.9));
  border: 1.5px solid rgba(254, 202, 202, 0.65);
  font-size: clamp(12px, 3.4vw, 14px);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #ffffff;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
}

.hud-btn-menu {
  min-height: 44px;
  padding: 10px 14px;
  font-size: clamp(12.5px, 3.4vw, 14px);
  line-height: 1.2;
  letter-spacing: 0.03em;
  pointer-events: auto;
}

@keyframes hudSpeedJitter {
  0% {
    transform: translate3d(0, 0, 0) scaleX(1);
  }
  50% {
    transform: translate3d(0, 8px, 0) scaleX(1.06);
  }
  100% {
    transform: translate3d(0, -6px, 0) scaleX(0.96);
  }
}

@keyframes hudComboBounceA {
  0% {
    transform: scale(0.84);
  }
  45% {
    transform: scale(1.22);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes hudComboBounceB {
  0% {
    transform: scale(0.84);
  }
  45% {
    transform: scale(1.22);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes hudCalloutPop {
  0% {
    opacity: 0;
    transform: translateX(var(--callout-tx)) translateY(14px) rotate(var(--callout-tilt)) scale(0.55);
  }
  16% {
    opacity: 1;
    transform: translateX(var(--callout-tx)) translateY(0px) rotate(var(--callout-tilt)) scale(1.12);
  }
  30% {
    opacity: 1;
    transform: translateX(var(--callout-tx)) translateY(-2px) rotate(var(--callout-tilt)) scale(1.0);
  }
  78% {
    opacity: 1;
    transform: translateX(var(--callout-tx)) translateY(-10px) rotate(var(--callout-tilt)) scale(1.0);
  }
  100% {
    opacity: 0;
    transform: translateX(var(--callout-tx)) translateY(-28px) rotate(var(--callout-tilt)) scale(0.92);
  }
}

@keyframes hudFeverPulse {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.03);
  }
}

@keyframes hudToastFloat {
  0% {
    opacity: 0;
    transform: translateY(10px) scale(0.84);
  }
  18% {
    opacity: 1;
    transform: translateY(0) scale(1.06);
  }
  72% {
    opacity: 1;
    transform: translateY(-10px) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-28px) scale(0.95);
  }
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

/* Initial full-screen loading overlay covering the app until 3D runner + textures + GPU compile finish */
#hud-loading {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding:
    calc(28px + var(--safe-top))
    calc(24px + var(--safe-right))
    calc(28px + var(--safe-bottom))
    calc(24px + var(--safe-left));
  background:
    radial-gradient(circle at 22% 20%, rgba(0, 77, 152, 0.42) 0%, transparent 52%),
    radial-gradient(circle at 80% 78%, rgba(165, 0, 68, 0.36) 0%, transparent 52%),
    linear-gradient(180deg, #070c18 0%, #0d1629 52%, #070b14 100%);
  opacity: 1;
  transition: opacity 250ms ease;
  pointer-events: auto;
}

#hud-loading.fade-out {
  opacity: 0;
  pointer-events: none;
}

#hud-loading.is-gone {
  display: none;
}

.hud-loading-card {
  width: 100%;
  max-width: 340px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14px;
}

.hud-loading-title {
  margin: 0;
  font-size: clamp(22px, 6.2vw, 30px);
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.05em;
  line-height: 1.08;
  text-transform: uppercase;
  background: linear-gradient(180deg, #fff9c4 0%, #f5c418 55%, #ff7b1c 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 3px 0 rgba(7, 11, 20, 0.95)) drop-shadow(0 0 18px rgba(245, 196, 24, 0.42));
}

.hud-loading-rule {
  width: 84px;
  height: 4px;
  border-radius: 999px;
  background: linear-gradient(90deg, #004d98 0%, #edbb00 50%, #a50044 100%);
  box-shadow: 0 0 14px rgba(237, 187, 0, 0.55);
}

.hud-loading-bar-wrap {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hud-loading-bar-track {
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  overflow: hidden;
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.55);
}

.hud-loading-bar-fill {
  width: 0%;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #004d98 0%, #a50044 48%, #f5c418 100%);
  background-size: 200% 100%;
  animation: hudLoadingShimmer 1.4s linear infinite;
  transition: width 180ms ease-out;
  box-shadow: 0 0 14px rgba(245, 196, 24, 0.65);
}

.hud-loading-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
}

.hud-loading-sub {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: rgba(226, 232, 240, 0.86);
  letter-spacing: 0.015em;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hud-loading-pct {
  font-size: 13px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: #f5c418;
  flex-shrink: 0;
}

@keyframes hudLoadingShimmer {
  0% {
    background-position: 0% 50%;
  }
  100% {
    background-position: 200% 50%;
  }
}
`;

function formatToastText(label: string, variant?: ToastVariant): string {
  if (variant === 'pizza') return label.includes('🍕') ? label : `🍕 ${label}`;
  if (variant === 'burger') return label.includes('🍔') ? label : `🍔 ${label}`;
  if (variant === 'football') return label.includes('⚽') ? label : `⚽ ${label}`;
  if (variant === 'volleyball') return label.includes('🏐') ? label : `🏐 ${label}`;
  if (variant === 'jackpot') return label.includes('🎁') ? label : `🎁 ${label}`;
  return label;
}

export class Hud {
  private readonly styleEl: HTMLStyleElement | null;
  private readonly root: HTMLDivElement;
  private readonly speedLinesEl: HTMLDivElement;
  private readonly topStack: HTMLDivElement;
  private readonly topbar: HTMLDivElement;
  private readonly toastLayer: HTMLDivElement;
  private readonly calloutLayer: HTMLDivElement;
  private readonly calloutSlots: (HTMLDivElement | null)[] = [null, null, null];
  private calloutSlotCursor = 0;
  private lastSpeedLinesIntensity = -1;
  private lastSpeedLinesMode: SpeedLinesMode = 'normal';

  private readonly distanceEl: HTMLSpanElement;
  private readonly coinsEl: HTMLSpanElement;
  private readonly charPillEl: HTMLDivElement;
  private readonly charNameEl: HTMLSpanElement;
  private readonly charNumEl: HTMLSpanElement;
  private readonly feverWrapEl: HTMLDivElement;
  private readonly feverLabelEl: HTMLSpanElement;
  private readonly feverFillEl: HTMLDivElement;
  private readonly comboBadgeEl: HTMLDivElement;
  private readonly comboMultEl: HTMLSpanElement;
  private readonly comboStreakEl: HTMLSpanElement;
  private readonly comboFillEl: HTMLDivElement;
  private lastComboStreak = 0;
  private lastComboMult = 1;
  private comboPopToggle = false;
  private currentCharacterName = 'KITO';

  private readonly powerUpRowEl: HTMLDivElement;
  private readonly powerUpNodes = new Map<
    PowerUpType,
    { el: HTMLDivElement; fill: HTMLDivElement; label: HTMLSpanElement }
  >();
  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly loadingOverlay: HTMLDivElement;
  private readonly loadingFillEl: HTMLDivElement;
  private readonly loadingSubEl: HTMLParagraphElement;
  private readonly loadingPctEl: HTMLSpanElement;
  private isLoading = true;
  private currentState: GameState = 'READY';
  private loadingFadeTimer: number | null = null;

  private readonly startModal: HTMLDivElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly startBestEl: HTMLElement;
  private readonly startTotalCoinsEl: HTMLElement;
  private readonly rosterPassiveEl: HTMLDivElement;
  private readonly modelStatusEl: HTMLParagraphElement;
  private readonly rosterChips = new Map<KakaCharacterId, HTMLButtonElement>();

  private readonly pauseModal: HTMLDivElement;

  private readonly gameOverModal: HTMLDivElement;
  private readonly goWashedSubEl: HTMLParagraphElement;
  private readonly recordBadgeEl: HTMLDivElement;
  private readonly goDistanceEl: HTMLDivElement;
  private readonly goCoinsEl: HTMLDivElement;
  private readonly goBestEl: HTMLElement;
  private readonly goTotalCoinsEl: HTMLElement;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    // Inject crisp portada, roster bar, Fever x2 & power-up styles without modifying index.html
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

    // Edge kinetic Speed Lines overlay (left & right borders, pointer-events: none)
    this.speedLinesEl = document.createElement('div');
    this.speedLinesEl.className = 'hud-speed-lines';
    this.speedLinesEl.setAttribute('aria-hidden', 'true');
    const speedLeft = document.createElement('div');
    speedLeft.className = 'hud-speed-edge left';
    const speedRight = document.createElement('div');
    speedRight.className = 'hud-speed-edge right';
    this.speedLinesEl.append(speedLeft, speedRight);

    this.topStack = document.createElement('div');
    this.topStack.className = 'hud-top-stack hidden';

    // Top bar (left: pause + mute + distance + active Kaka's pill, right: coins counter)
    this.topbar = document.createElement('div');
    this.topbar.className = 'hud-topbar';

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

    // Permanent compact active-character badge during PLAYING (e.g. "KITO #10")
    this.charPillEl = document.createElement('div');
    this.charPillEl.className = 'hud-char-pill';
    const charDot = document.createElement('span');
    charDot.className = 'hud-char-dot';
    this.charNameEl = document.createElement('span');
    this.charNameEl.textContent = 'KITO';
    this.charNumEl = document.createElement('span');
    this.charNumEl.className = 'hud-char-num';
    this.charNumEl.textContent = '#10';
    this.charPillEl.append(charDot, this.charNameEl, this.charNumEl);

    leftGroup.append(this.pauseBtn, this.muteBtn, distancePill, this.charPillEl);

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

    // Sub-row: Compact FIEBRE KAKA'S (x2) gauge + dynamic COMBO badge + Active Power-Up timers
    const subRow = document.createElement('div');
    subRow.className = 'hud-sub-row';

    this.feverWrapEl = document.createElement('div');
    this.feverWrapEl.className = 'hud-fever-wrap';
    this.feverLabelEl = document.createElement('span');
    this.feverLabelEl.className = 'hud-fever-label';
    this.feverLabelEl.textContent = "FIEBRE KAKA'S";
    const feverTrack = document.createElement('div');
    feverTrack.className = 'hud-fever-track';
    this.feverFillEl = document.createElement('div');
    this.feverFillEl.className = 'hud-fever-fill';
    feverTrack.append(this.feverFillEl);
    const feverMult = document.createElement('span');
    feverMult.className = 'hud-fever-mult';
    feverMult.textContent = 'x2';
    this.feverWrapEl.append(this.feverLabelEl, feverTrack, feverMult);

    // Dynamic COMBO badge (x2 / x3 / x5)
    this.comboBadgeEl = document.createElement('div');
    this.comboBadgeEl.className = 'hud-combo-badge';
    const comboTop = document.createElement('div');
    comboTop.className = 'hud-combo-top';
    this.comboMultEl = document.createElement('span');
    this.comboMultEl.className = 'hud-combo-mult';
    this.comboMultEl.textContent = 'COMBO x2';
    this.comboStreakEl = document.createElement('span');
    this.comboStreakEl.className = 'hud-combo-streak';
    this.comboStreakEl.textContent = '';
    comboTop.append(this.comboMultEl, this.comboStreakEl);
    const comboBar = document.createElement('div');
    comboBar.className = 'hud-combo-bar';
    this.comboFillEl = document.createElement('div');
    this.comboFillEl.className = 'hud-combo-fill';
    comboBar.append(this.comboFillEl);
    this.comboBadgeEl.append(comboTop, comboBar);

    this.powerUpRowEl = document.createElement('div');
    this.powerUpRowEl.className = 'hud-powerup-row';

    // Prebuild compact timer badges for all 4 Power-Ups (zero per-frame DOM creation!)
    for (const type of ['magnet', 'shield', 'superjump', 'jetpack'] as const) {
      const pill = document.createElement('div');
      pill.className = 'hud-pu-pill';
      pill.style.display = 'none';
      pill.style.borderColor = POWERUP_COLORS[type];

      const top = document.createElement('div');
      top.className = 'hud-pu-top';
      const iconSpan = document.createElement('span');
      iconSpan.textContent = POWERUP_ICONS[type];
      const labelSpan = document.createElement('span');
      labelSpan.textContent = type.toUpperCase();
      top.append(iconSpan, labelSpan);

      const bar = document.createElement('div');
      bar.className = 'hud-pu-bar';
      const fill = document.createElement('div');
      fill.className = 'hud-pu-fill';
      fill.style.background = POWERUP_COLORS[type];
      fill.style.width = '100%';
      bar.append(fill);

      pill.append(top, bar);
      this.powerUpRowEl.append(pill);
      this.powerUpNodes.set(type, { el: pill, fill, label: labelSpan });
    }

    subRow.append(this.feverWrapEl, this.comboBadgeEl, this.powerUpRowEl);
    this.topStack.append(this.topbar, subRow);

    // Top-center non-blocking floating toast container for bonus collectibles, power-ups & cheers
    this.toastLayer = document.createElement('div');
    this.toastLayer.className = 'hud-toast-layer';
    this.toastLayer.setAttribute('aria-live', 'polite');

    // Staggered kinetic arcade callout layer (up to 3 simultaneous upper-sky callouts)
    this.calloutLayer = document.createElement('div');
    this.calloutLayer.className = 'hud-callout-layer';
    this.calloutLayer.setAttribute('aria-live', 'polite');

    this.root.append(this.topStack, this.toastLayer, this.calloutLayer);

    // Start overlay (READY) — ROOFTOP SURFERS + giant diagonal KAKA'S EDITION + Los Kaka's selector + passive
    this.startModal = document.createElement('div');
    this.startModal.className = 'hud-modal-backdrop start-mode';

    const rosterChipsHtml = KAKAS_ROSTER.map(
      (member) =>
        `<button type="button" class="hud-roster-chip" data-character-id="${member.id}" aria-pressed="false">` +
        `<span class="hud-roster-num">#${member.number}</span>` +
        `<span class="hud-roster-name">${member.name}</span>` +
        '</button>'
    ).join('');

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
        <div class="hud-roster-bar" role="group" aria-label="Elegir corredor de Los Kaka's">
          ${rosterChipsHtml}
        </div>
        <div id="hud-roster-passive" class="hud-roster-passive"></div>
        <button id="hud-start-btn" type="button" class="hud-btn hud-btn-primary">JUGAR</button>
        <p class="hud-hint">Desliza o usa flechas · Espacio para saltar · P para pausar</p>
        <p id="hud-model-status" class="hud-model-status">Modelo: Cargando Mixamo FBX...</p>
      </div>
    `;
    this.startBtn = this.startModal.querySelector<HTMLButtonElement>('#hud-start-btn')!;
    this.startBtn.disabled = true;
    this.startBtn.style.visibility = 'hidden';
    this.startModal.classList.add('hidden');
    this.startBestEl = this.startModal.querySelector('#hud-start-best')!;
    this.startTotalCoinsEl = this.startModal.querySelector('#hud-start-coins')!;
    this.rosterPassiveEl = this.startModal.querySelector('#hud-roster-passive')!;
    this.modelStatusEl = this.startModal.querySelector('#hud-model-status')!;

    this.startModal.querySelectorAll<HTMLButtonElement>('.hud-roster-chip').forEach((chip) => {
      const charId = resolveCharacterId(chip.dataset.characterId);
      this.rosterChips.set(charId, chip);
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setSelectedCharacter(charId);
        Hud.saveSelectedCharacter(charId);
        callbacks.onSelectCharacter?.(charId);
      });
    });
    this.setSelectedCharacter(Hud.loadSelectedCharacter());

    this.startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.isLoading) return;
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
          <button id="hud-pause-menu-btn" type="button" class="hud-btn hud-btn-secondary hud-btn-menu">Menú principal / Cambiar personaje</button>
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
    this.pauseModal.querySelector('#hud-pause-menu-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onMainMenu?.();
    });

    // Game Over modal with giant WASHED 💀 impact header + active runner callout
    this.gameOverModal = document.createElement('div');
    this.gameOverModal.className = 'hud-modal-backdrop hidden';
    this.gameOverModal.innerHTML = `
      <div class="hud-card" role="dialog" aria-modal="true" aria-label="Fin de la partida">
        <p class="hud-subtitle" style="margin-bottom: 4px; font-size: 11px; letter-spacing: 0.1em;">Rooftop Surfers — Kaka's edition</p>
        <div class="hud-washed-hero">
          <h2 class="hud-washed-title">WASHED 💀</h2>
          <p id="hud-go-washed-sub" class="hud-washed-sub">KITO QUEDÓ WASHED 💀</p>
        </div>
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
          <button id="hud-go-menu-btn" type="button" class="hud-btn hud-btn-secondary hud-btn-menu">Menú principal / Cambiar personaje</button>
        </div>
      </div>
    `;
    this.goWashedSubEl = this.gameOverModal.querySelector('#hud-go-washed-sub')!;
    this.recordBadgeEl = this.gameOverModal.querySelector('#hud-record-badge')!;
    this.goDistanceEl = this.gameOverModal.querySelector('#hud-go-distance')!;
    this.goCoinsEl = this.gameOverModal.querySelector('#hud-go-coins')!;
    this.goBestEl = this.gameOverModal.querySelector('#hud-go-best')!;
    this.goTotalCoinsEl = this.gameOverModal.querySelector('#hud-go-total')!;
    this.gameOverModal.querySelector('#hud-retry-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRestart();
    });
    this.gameOverModal.querySelector('#hud-go-menu-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onMainMenu?.();
    });

    // Initial full-screen loading overlay covering READY screen until FBX + textures + GPU compile finish
    this.loadingOverlay = document.createElement('div');
    this.loadingOverlay.id = 'hud-loading';
    this.loadingOverlay.setAttribute('role', 'status');
    this.loadingOverlay.setAttribute('aria-live', 'polite');
    this.loadingOverlay.innerHTML = `
      <div class="hud-loading-card">
        <h2 class="hud-loading-title">CARGANDO LOS KAKA'S...</h2>
        <div class="hud-loading-rule" aria-hidden="true"></div>
        <div class="hud-loading-bar-wrap">
          <div class="hud-loading-bar-track">
            <div id="hud-loading-fill" class="hud-loading-bar-fill"></div>
          </div>
          <div class="hud-loading-meta">
            <p id="hud-loading-sub" class="hud-loading-sub">Preparando personaje y ciudad...</p>
            <span id="hud-loading-pct" class="hud-loading-pct">0%</span>
          </div>
        </div>
      </div>
    `;
    this.loadingFillEl = this.loadingOverlay.querySelector('#hud-loading-fill')!;
    this.loadingSubEl = this.loadingOverlay.querySelector('#hud-loading-sub')!;
    this.loadingPctEl = this.loadingOverlay.querySelector('#hud-loading-pct')!;

    container.append(
      this.speedLinesEl,
      this.root,
      this.startModal,
      this.pauseModal,
      this.gameOverModal,
      this.loadingOverlay
    );
  }

  public static loadSelectedCharacter(): KakaCharacterId {
    try {
      return resolveCharacterId(localStorage.getItem(STORAGE_CHARACTER_KEY));
    } catch {
      return 'kito';
    }
  }

  public static saveSelectedCharacter(id: string): void {
    try {
      localStorage.setItem(STORAGE_CHARACTER_KEY, resolveCharacterId(id));
    } catch {
      // Ignore storage errors in restricted webviews
    }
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

  public setSelectedCharacter(id: string): void {
    const profile = getCharacterProfile(id);
    this.currentCharacterName = profile.name;
    this.rosterChips.forEach((chip, chipId) => {
      const active = chipId === profile.id;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    });

    // Update 1-line passive ability caption on READY selector
    this.rosterPassiveEl.textContent = `⚡ ${profile.passive}`;

    // Update permanent PLAYING character identity pill
    this.charNameEl.textContent = profile.name;
    this.charNumEl.textContent = `#${profile.number}`;
    this.charPillEl.style.borderLeftColor = profile.chipAccent;
  }

  public updateFever(progress: number, isActive: boolean): void {
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
    this.feverFillEl.style.width = `${pct}%`;
    this.feverWrapEl.classList.toggle('active', isActive);
    this.feverLabelEl.textContent = isActive ? '¡FIEBRE!' : "FIEBRE KAKA'S";
  }

  public updateSpeedLines(intensity: number, mode: SpeedLinesMode = 'normal'): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (
      Math.abs(clamped - this.lastSpeedLinesIntensity) < 0.015 &&
      mode === this.lastSpeedLinesMode
    ) {
      return;
    }
    this.lastSpeedLinesIntensity = clamped;
    this.lastSpeedLinesMode = mode;

    this.speedLinesEl.style.opacity = clamped <= 0.01 ? '0' : clamped.toFixed(2);
    this.speedLinesEl.classList.toggle('mode-fever', mode === 'fever');
    this.speedLinesEl.classList.toggle('mode-jetpack', mode === 'jetpack');
  }

  public updateCombo(multiplier: number, streakCount: number, remainingRatio = 1): void {
    const active = multiplier >= 2 && streakCount > 0;
    this.comboBadgeEl.classList.toggle('visible', active);
    if (!active) {
      this.lastComboStreak = 0;
      this.lastComboMult = 1;
      return;
    }

    const tier = multiplier >= 5 ? 5 : multiplier >= 3 ? 3 : 2;
    this.comboBadgeEl.classList.toggle('combo-x2', tier === 2);
    this.comboBadgeEl.classList.toggle('combo-x3', tier === 3);
    this.comboBadgeEl.classList.toggle('combo-x5', tier === 5);

    this.comboMultEl.textContent = `COMBO x${tier}`;
    this.comboStreakEl.textContent = `· ${streakCount}`;
    const pct = Math.max(0, Math.min(100, Math.round(remainingRatio * 100)));
    this.comboFillEl.style.width = `${pct}%`;

    if (streakCount !== this.lastComboStreak || tier !== this.lastComboMult) {
      this.lastComboStreak = streakCount;
      this.lastComboMult = tier;
      this.comboPopToggle = !this.comboPopToggle;
      this.comboBadgeEl.classList.toggle('pop-a', this.comboPopToggle);
      this.comboBadgeEl.classList.toggle('pop-b', !this.comboPopToggle);
    }
  }

  public updatePowerUps(items: readonly ActivePowerUpHudItem[]): void {
    const seen = new Set<PowerUpType>();
    for (const item of items) {
      seen.add(item.type);
      const node = this.powerUpNodes.get(item.type);
      if (!node) continue;
      node.el.style.display = 'inline-flex';
      node.label.textContent = item.label;
      node.fill.style.width = `${Math.max(0, Math.min(100, Math.round(item.remainingRatio * 100)))}%`;
    }
    this.powerUpNodes.forEach((node, type) => {
      if (!seen.has(type)) {
        node.el.style.display = 'none';
      }
    });
  }

  /**
   * Displays up to 3 simultaneous staggered kinetic arcade callouts in upper-sky
   * peripheral zones (tilted -10deg..+10deg), never obscuring the runner or center track.
   */
  public showArcadeCallout(text: string, style: ArcadeCalloutStyle = 'hype'): void {
    const slotIndex = this.calloutSlotCursor % 3;
    this.calloutSlotCursor = (this.calloutSlotCursor + 1) % 3;

    const existing = this.calloutSlots[slotIndex];
    if (existing) {
      existing.remove();
      this.calloutSlots[slotIndex] = null;
    }

    const el = document.createElement('div');
    el.className = `hud-arcade-callout callout-slot-${slotIndex} style-${style}`;
    el.textContent = text;
    if (slotIndex === 2) {
      el.style.setProperty('--callout-tilt', this.calloutSlotCursor % 2 === 0 ? '6deg' : '-6deg');
    }

    this.calloutSlots[slotIndex] = el;
    this.calloutLayer.append(el);

    const cleanup = () => {
      if (this.calloutSlots[slotIndex] === el) {
        this.calloutSlots[slotIndex] = null;
      }
      el.remove();
    };
    el.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 1200);
  }

  public showCollectToast(label: string, variant?: ToastVariant): void {
    const toast = document.createElement('div');
    const variantClass =
      variant && variant !== 'coin' ? ` toast-${variant}` : '';
    toast.className = `hud-collect-toast${variantClass}`;
    toast.textContent = formatToastText(label, variant);

    // Keep at most 2 simultaneous floating toasts so vision stays completely clear
    while (this.toastLayer.childElementCount >= 2) {
      this.toastLayer.firstElementChild?.remove();
    }
    this.toastLayer.append(toast);

    const cleanup = () => {
      toast.remove();
    };
    toast.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 1100);
  }

  public clearToasts(): void {
    this.toastLayer.textContent = '';
    this.calloutLayer.textContent = '';
    this.calloutSlots[0] = null;
    this.calloutSlots[1] = null;
    this.calloutSlots[2] = null;
  }

  public setRecords(bestMeters: number, totalCoins: number): void {
    this.startBestEl.textContent = `${bestMeters} m`;
    this.startTotalCoinsEl.textContent = String(totalCoins);
    this.goBestEl.textContent = `${bestMeters} m`;
    this.goTotalCoinsEl.textContent = String(totalCoins);
  }

  public setModelStatus(
    text: string,
    variant: 'loading' | 'ok' | 'fallback' = 'loading'
  ): void {
    this.modelStatusEl.textContent = text;
    this.modelStatusEl.classList.toggle('is-ok', variant === 'ok');
    this.modelStatusEl.classList.toggle('is-fallback', variant === 'fallback');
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

  public setLoadingProgress(pct: number, label?: string): void {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    this.loadingFillEl.style.width = `${clamped}%`;
    this.loadingPctEl.textContent = `${clamped}%`;
    if (label && label.trim().length > 0) {
      this.loadingSubEl.textContent = label;
    }
  }

  public setLoadingComplete(): void {
    if (!this.isLoading) return;
    this.isLoading = false;
    this.setLoadingProgress(100);
    this.startBtn.disabled = false;
    this.startBtn.style.visibility = '';
    this.startModal.classList.toggle('hidden', this.currentState !== 'READY');

    this.loadingOverlay.classList.add('fade-out');
    if (this.loadingFadeTimer !== null) {
      window.clearTimeout(this.loadingFadeTimer);
    }
    this.loadingFadeTimer = window.setTimeout(() => {
      this.loadingOverlay.classList.add('is-gone');
      this.loadingFadeTimer = null;
    }, 260);
  }

  public setState(state: GameState): void {
    this.currentState = state;
    this.topStack.classList.toggle('hidden', state === 'READY');
    this.pauseBtn.disabled = state !== 'PLAYING';
    this.startModal.classList.toggle('hidden', state !== 'READY' || this.isLoading);
    this.pauseModal.classList.toggle('hidden', state !== 'PAUSED');
    this.gameOverModal.classList.toggle('hidden', state !== 'GAME_OVER');
    if (state !== 'PLAYING') {
      this.clearToasts();
      this.updateSpeedLines(0, 'normal');
      this.updateCombo(1, 0, 0);
    }
  }

  public showGameOver(
    meters: number,
    coins: number,
    bestMeters: number,
    totalCoins: number,
    isNewBest: boolean,
    characterName?: string
  ): void {
    const runnerName = (characterName ?? this.currentCharacterName).toUpperCase();
    this.goWashedSubEl.textContent = `${runnerName} QUEDÓ WASHED 💀`;
    this.goDistanceEl.textContent = `${Math.floor(meters)} m`;
    this.goCoinsEl.textContent = String(coins);
    this.recordBadgeEl.classList.toggle('hidden', !isNewBest);
    this.setRecords(bestMeters, totalCoins);
    this.setState('GAME_OVER');
  }

  public destroy(): void {
    if (this.loadingFadeTimer !== null) {
      window.clearTimeout(this.loadingFadeTimer);
      this.loadingFadeTimer = null;
    }
    this.clearToasts();
    this.styleEl?.remove();
    this.speedLinesEl.remove();
    this.root.remove();
    this.startModal.remove();
    this.pauseModal.remove();
    this.gameOverModal.remove();
    this.loadingOverlay.remove();
  }
}
