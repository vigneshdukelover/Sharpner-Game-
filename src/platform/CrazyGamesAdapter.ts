import { WebAdapter } from './WebAdapter';

interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazyGamesSDKv3 {
  init(): Promise<void>;
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks): Promise<void>;
  };
  data: {
    setItem(key: string, value: string): void;
    getItem(key: string): string | null;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKv3;
    };
  }
}

/**
 * CrazyGames SDK v3 adapter.
 * Supports lifecycle events, midgame/rewarded ads with audio/pause handling,
 * cloud-synced SDK.data storage, and ad-blocker resilience.
 */
export class CrazyGamesAdapter extends WebAdapter {
  private sdkReady = false;
  private isGameplayActive = false;

  constructor() {
    super('crazygames');
  }

  override async init(): Promise<void> {
    await super.init();
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return;

    try {
      await sdk.init();
      this.sdkReady = true;
    } catch {
      this.sdkReady = false;
    }
  }

  override gameplayStart(): void {
    if (!this.sdkReady || this.isGameplayActive) return;
    this.isGameplayActive = true;
    try {
      window.CrazyGames?.SDK?.game.gameplayStart();
    } catch {
      // Ignore
    }
  }

  override gameplayStop(): void {
    if (!this.sdkReady || !this.isGameplayActive) return;
    this.isGameplayActive = false;
    try {
      window.CrazyGames?.SDK?.game.gameplayStop();
    } catch {
      // Ignore
    }
  }

  override async showInterstitial(): Promise<void> {
    const sdk = window.CrazyGames?.SDK;
    if (!this.sdkReady || !sdk) return;

    const wasPlaying = this.isGameplayActive;
    if (wasPlaying) this.gameplayStop();

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.emitAudioChange(true);
        this.emitResume();
        if (wasPlaying) this.gameplayStart();
        resolve();
      };

      try {
        void sdk.ad
          .requestAd('midgame', {
            adStarted: () => {
              this.emitPause();
              this.emitAudioChange(false);
            },
            adFinished: finish,
            adError: finish,
          })
          .then(finish)
          .catch(finish);
      } catch {
        finish();
      }
    });
  }

  override async showRewarded(): Promise<boolean> {
    const sdk = window.CrazyGames?.SDK;
    if (!this.sdkReady || !sdk) return false;

    const wasPlaying = this.isGameplayActive;
    if (wasPlaying) this.gameplayStop();

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (rewarded: boolean) => {
        if (settled) return;
        settled = true;
        this.emitAudioChange(true);
        this.emitResume();
        if (wasPlaying) this.gameplayStart();
        resolve(rewarded);
      };

      try {
        void sdk.ad
          .requestAd('rewarded', {
            adStarted: () => {
              this.emitPause();
              this.emitAudioChange(false);
            },
            adFinished: () => finish(true),
            adError: () => finish(false),
          })
          .catch(() => finish(false));
      } catch {
        finish(false);
      }
    });
  }

  override async saveData(key: string, value: string): Promise<void> {
    if (this.sdkReady && window.CrazyGames?.SDK?.data) {
      try {
        window.CrazyGames.SDK.data.setItem(key, value);
        return;
      } catch {
        // Fall through to localStorage fallback
      }
    }
    await super.saveData(key, value);
  }

  override async loadData(key: string): Promise<string | null> {
    if (this.sdkReady && window.CrazyGames?.SDK?.data) {
      try {
        const val = window.CrazyGames.SDK.data.getItem(key);
        if (val !== null) return val;
      } catch {
        // Fall through to localStorage fallback
      }
    }
    return await super.loadData(key);
  }
}
