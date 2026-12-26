export interface InputCallbacks {
  onLeft: () => void;
  onRight: () => void;
  onJump: () => void;
  onSlide: () => void;
  onPause: () => void;
}

const SWIPE_THRESHOLD_PX = 28;

export class InputController {
  private readonly target: HTMLElement;
  private readonly callbacks: InputCallbacks;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;

  constructor(target: HTMLElement, callbacks: InputCallbacks) {
    this.target = target;
    this.callbacks = callbacks;

    this.target.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.target.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    this.target.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    this.target.addEventListener('touchcancel', this.handleTouchCancel, { passive: true });
    window.addEventListener('keydown', this.handleKeyDown);
  }

  private handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length === 0) return;
    const t = e.touches[0];
    this.touchStartX = t.clientX;
    this.touchStartY = t.clientY;
    this.touchActive = true;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (!this.touchActive || e.touches.length === 0) return;
    // Prevent page scrolling/rubber-banding during canvas swipes
    e.preventDefault();

    const t = e.touches[0];
    const dx = t.clientX - this.touchStartX;
    const dy = t.clientY - this.touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < SWIPE_THRESHOLD_PX) return;

    this.touchActive = false;
    if (absX > absY) {
      if (dx > 0) this.callbacks.onRight();
      else this.callbacks.onLeft();
    } else {
      if (dy < 0) this.callbacks.onJump();
      else this.callbacks.onSlide();
    }
  };

  private handleTouchEnd = (): void => {
    this.touchActive = false;
  };

  private handleTouchCancel = (): void => {
    this.touchActive = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.callbacks.onLeft();
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.callbacks.onRight();
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        this.callbacks.onJump();
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        this.callbacks.onSlide();
        break;
      case 'KeyP':
      case 'Escape':
        e.preventDefault();
        this.callbacks.onPause();
        break;
      default:
        break;
    }
  };

  public destroy(): void {
    this.target.removeEventListener('touchstart', this.handleTouchStart);
    this.target.removeEventListener('touchmove', this.handleTouchMove);
    this.target.removeEventListener('touchend', this.handleTouchEnd);
    this.target.removeEventListener('touchcancel', this.handleTouchCancel);
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
