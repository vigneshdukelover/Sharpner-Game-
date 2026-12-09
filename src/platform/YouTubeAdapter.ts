import { WebAdapter } from './WebAdapter';

interface YouTubeGameGlobal {
  IN_PLAYABLES_ENV?: boolean;
  game: {
    firstFrameReady(): void;
    gameReady(): void;
    saveData(data: string): Promise<void>;
    loadData(): Promise<string>;
  };
  system: {
    isAudioEnabled(): boolean;
    onAudioEnabledChange(cb: (isAudioEnabled: boolean) => void): () => void;
    onPause(cb: () => void): () => void;
    onResume(cb: () => void): () => void;
  };
  engagement?: {
    sendScore(score: { value: number }): Promise<void>;
  };
  ads?: {
    requestInterstitialAd?(): Promise<void>;
    requestRewardedAd?(): Promise<boolean>;
  };
}

declare global {
  interface Window {
    ytgame?: YouTubeGameGlobal;
  }
}

/**
 * YouTube Playables SDK (`window.ytgame`) adapter.
 * Connects firstFrameReady/gameReady, system pause/resume, audio state listeners,
 * cloud saveData/loadData, and engagement scores, while staying safe locally.
 */
export class YouTubeAdapter extends WebAdapter {
  private firstFrameSent = false;
  private gameReadySent = false;

  constructor() {
    super('youtube');
  }

  override async init(): Promise<void> {
    await super.init();
    const yt = window.ytgame;
    if (!yt?.system) return;

    try {
      this.audioEnabled = Boolean(yt.system.isAudioEnabled());
      yt.system.onAudioEnabledChange((enabled) => {
        this.emitAudioChange(Boolean(enabled));
      });
      yt.system.onPause(() => {
        this.emitPause();
      });
      yt.system.onResume(() => {
        this.emitResume();
      });
    } catch {
      // Ignore if running outside Playables WebView
    }
  }

  override firstFrameReady(): void {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    try {
      window.ytgame?.game?.firstFrameReady();
    } catch {
      // Ignore
    }
  }

  override gameReady(): void {
    if (this.gameReadySent) return;
    this.gameReadySent = true;
    try {
      window.ytgame?.game?.gameReady();
    } catch {
      // Ignore
    }
  }

  override async showInterstitial(): Promise<void> {
    const req = window.ytgame?.ads?.requestInterstitialAd;
    if (!req) return;
    try {
      this.emitPause();
      await req();
    } catch {
      // Ignore if ad unavailable
    } finally {
      this.emitResume();
    }
  }

  override async showRewarded(): Promise<boolean> {
    const req = window.ytgame?.ads?.requestRewardedAd;
    if (!req) return false;
    try {
      this.emitPause();
      return Boolean(await req());
    } catch {
      return false;
    } finally {
      this.emitResume();
    }
  }

  override sendScore(score: number): void {
    const safeScore = Math.max(0, Math.floor(score));
    try {
      void window.ytgame?.engagement?.sendScore({ value: safeScore });
    } catch {
      // Ignore
    }
  }

  override async saveData(key: string, value: string): Promise<void> {
    if (window.ytgame?.IN_PLAYABLES_ENV && window.ytgame.game?.saveData) {
      try {
        await window.ytgame.game.saveData(value);
        return;
      } catch {
        // Fall through to safe localStorage fallback
      }
    }
    await super.saveData(key, value);
  }

  override async loadData(key: string): Promise<string | null> {
    if (window.ytgame?.IN_PLAYABLES_ENV && window.ytgame.game?.loadData) {
      try {
        const data = await window.ytgame.game.loadData();
        return data && data.length > 0 ? data : null;
      } catch {
        // Fall through to safe localStorage fallback
      }
    }
    return await super.loadData(key);
  }
}
