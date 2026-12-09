import { WebAdapter } from './WebAdapter';

interface PokiSDKGlobal {
  init(): Promise<void>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart?: () => void): Promise<void>;
  rewardedBreak(onStart?: () => void): Promise<boolean>;
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKGlobal;
  }
}

/**
 * Poki HTML5 SDK adapter.
 * Resilient to ad-blockers: if PokiSDK fails to load or rejects init(),
 * the game continues cleanly with zero crashes.
 */
export class PokiAdapter extends WebAdapter {
  private sdkReady = false;
  private isGameplayActive = false;

  constructor() {
    super('poki');
  }

  override async init(): Promise<void> {
    await super.init();
    const sdk = window.PokiSDK;
    if (!sdk) return;

    try {
      await sdk.init();
      this.sdkReady = true;
    } catch {
      // Ad-blocker active or running offline: keep game fully playable
      this.sdkReady = false;
    }
  }

  override gameReady(): void {
    try {
      window.PokiSDK?.gameLoadingFinished();
    } catch {
      // Ignore
    }
  }

  override gameplayStart(): void {
    if (!this.sdkReady || this.isGameplayActive) return;
    this.isGameplayActive = true;
    try {
      window.PokiSDK?.gameplayStart();
    } catch {
      // Ignore
    }
  }

  override gameplayStop(): void {
    if (!this.sdkReady || !this.isGameplayActive) return;
    this.isGameplayActive = false;
    try {
      window.PokiSDK?.gameplayStop();
    } catch {
      // Ignore
    }
  }

  override async showInterstitial(): Promise<void> {
    if (!this.sdkReady || !window.PokiSDK) return;

    const wasPlaying = this.isGameplayActive;
    if (wasPlaying) this.gameplayStop();

    try {
      await window.PokiSDK.commercialBreak(() => {
        this.emitPause();
        this.emitAudioChange(false);
      });
    } catch {
      // Continue seamlessly even if ad fails/blocked
    } finally {
      this.emitAudioChange(true);
      this.emitResume();
      if (wasPlaying) this.gameplayStart();
    }
  }

  override async showRewarded(): Promise<boolean> {
    if (!this.sdkReady || !window.PokiSDK) return false;

    const wasPlaying = this.isGameplayActive;
    if (wasPlaying) this.gameplayStop();

    try {
      const earned = await window.PokiSDK.rewardedBreak(() => {
        this.emitPause();
        this.emitAudioChange(false);
      });
      return Boolean(earned);
    } catch {
      return false;
    } finally {
      this.emitAudioChange(true);
      this.emitResume();
      if (wasPlaying) this.gameplayStart();
    }
  }
}
