export type PlatformTarget = 'web' | 'poki' | 'crazygames' | 'youtube';

export type Unsubscribe = () => void;

export interface PlatformBridge {
  readonly target: PlatformTarget;

  /** Initialize portal SDK (must resolve even if ad-blockers are active). */
  init(): Promise<void>;

  /** Signal that the very first visual frame has rendered (important for YouTube Playables). */
  firstFrameReady(): void;

  /** Signal that interactive gameplay is ready and loading is finished. */
  gameReady(): void;

  /** Notify portal when active gameplay begins or resumes. */
  gameplayStart(): void;

  /** Notify portal when gameplay pauses or reaches a break/menu. */
  gameplayStop(): void;

  /** Show a mid-game/interstitial ad break if supported. */
  showInterstitial(): Promise<void>;

  /** Show a rewarded ad and resolve true if the user earned the reward. */
  showRewarded(): Promise<boolean>;

  /** Report integer engagement score where supported (e.g., YouTube Playables). */
  sendScore(score: number): void;

  /** Persist serialized progress (cloud save or safe localStorage fallback). */
  saveData(key: string, value: string): Promise<void>;

  /** Load serialized progress, returning null if none exists. */
  loadData(key: string): Promise<string | null>;

  /** Query whether audio is currently allowed by the host platform. */
  isAudioEnabled(): boolean;

  /** Subscribe to host pause events (e.g., YouTube overlay, ad break, or tab backgrounding). */
  onPause(cb: () => void): Unsubscribe;

  /** Subscribe to host resume events. */
  onResume(cb: () => void): Unsubscribe;

  /** Subscribe to host audio-toggle events. */
  onAudioChange(cb: (enabled: boolean) => void): Unsubscribe;
}
