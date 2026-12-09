import type { PlatformBridge, PlatformTarget, Unsubscribe } from './PlatformBridge';

/**
 * Local/browser fallback bridge with Incognito-safe storage and tab-visibility pause/resume.
 */
export class WebAdapter implements PlatformBridge {
  readonly target: PlatformTarget;
  protected pauseListeners = new Set<() => void>();
  protected resumeListeners = new Set<() => void>();
  protected audioListeners = new Set<(enabled: boolean) => void>();
  protected audioEnabled = true;
  private initialized = false;

  constructor(target: PlatformTarget = 'web') {
    this.target = target;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.emitPause();
      } else {
        this.emitResume();
      }
    });
  }

  protected emitPause(): void {
    this.pauseListeners.forEach((cb) => cb());
  }

  protected emitResume(): void {
    this.resumeListeners.forEach((cb) => cb());
  }

  protected emitAudioChange(enabled: boolean): void {
    this.audioEnabled = enabled;
    this.audioListeners.forEach((cb) => cb(enabled));
  }

  firstFrameReady(): void {
    // No-op on standalone web
  }

  gameReady(): void {
    // No-op on standalone web
  }

  gameplayStart(): void {
    // No-op on standalone web
  }

  gameplayStop(): void {
    // No-op on standalone web
  }

  async showInterstitial(): Promise<void> {
    // No-op on standalone web
  }

  async showRewarded(): Promise<boolean> {
    return true;
  }

  sendScore(_score: number): void {
    // No-op on standalone web
  }

  async saveData(key: string, value: string): Promise<void> {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage errors in Incognito/restricted WebViews
    }
  }

  async loadData(key: string): Promise<string | null> {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  isAudioEnabled(): boolean {
    return this.audioEnabled;
  }

  onPause(cb: () => void): Unsubscribe {
    this.pauseListeners.add(cb);
    return () => this.pauseListeners.delete(cb);
  }

  onResume(cb: () => void): Unsubscribe {
    this.resumeListeners.add(cb);
    return () => this.resumeListeners.delete(cb);
  }

  onAudioChange(cb: (enabled: boolean) => void): Unsubscribe {
    this.audioListeners.add(cb);
    return () => this.audioListeners.delete(cb);
  }
}
