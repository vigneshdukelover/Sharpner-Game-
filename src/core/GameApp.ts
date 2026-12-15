import { Application, Container, Graphics, Rectangle, Text } from 'pixi.js';
import { SoundEngine } from '../audio/SoundEngine';
import { FlickController } from '../input/FlickController';
import { evaluateLanding, isInsideIllustration } from '../levels/LandingEvaluator';
import { BOOK_LEVELS } from '../levels/levels';
import type { BookLevelSpec } from '../levels/types';
import { BOOK_BOUNDS, BookSurfaceModel, FOOTER_LAUNCH_Y } from '../physics/BookSurfaceModel';
import { BookPerspective } from '../physics/BookPerspective';
import { SharpenerPhysicsWorld, type SharpenerState } from '../physics/SharpenerBody';
import type { PlatformBridge } from '../platform/PlatformBridge';
import { BookRenderer } from '../render/BookRenderer';
import { DeskSceneRenderer } from '../render/DeskSceneRenderer';
import { HandRenderer } from '../render/HandRenderer';
import { PageTurnOverlay } from '../render/PageTurnOverlay';
import { SharpenerRenderer } from '../render/SharpenerRenderer';
import { VfxBurstLayer } from '../render/VfxBurstLayer';
import { FORCE_2X_COST, HudOverlay, SPEED_BOOST_COST } from '../ui/HudOverlay';
import { IndexOverlay } from '../ui/IndexOverlay';
import { ReportCardOverlay } from '../ui/ReportCardOverlay';
import { TutorialHint } from '../ui/TutorialHint';
import {
  PORTRAIT_LEFT_PAGE_X,
  PORTRAIT_RIGHT_PAGE_X,
  type SafeAreaInsets,
  ViewportManager,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './ViewportManager';

const MAX_LIVES = 3;
const STARTER_COINS = 150;
const SAVE_KEY = 'sharpner_v2_progress_v1';

interface SavedProgress {
  highestLevelIndex: number;
  bestStarsByLevel: Record<number, number>;
  collectedClips: number[];
  bestStreak: number;
  totalPoints: number;
  coins: number;
}

/**
 * V2 Storybook Desk Arcade Controller:
 * Coordinates 8 illustrated spreads, Footer Drag & Position, curved Force/Angle gauge,
 * 3 Lives + Countdown Timer, Text-Block hazards, Speed Boost / Force 2X power-ups,
 * and Poki / CrazyGames / YouTube Playables SDK lifecycle events.
 */
export class GameApp {
  private app = new Application();
  private worldRoot = new Container();
  private uiRoot = new Container();
  private stagePlayLayer = new Container();
  private deskScene = new DeskSceneRenderer();
  private hudOverlay!: HudOverlay;

  private viewport = new ViewportManager();
  private surfaceModel = new BookSurfaceModel(0.14);
  private readonly perspective = new BookPerspective(this.surfaceModel);
  private physics = new SharpenerPhysicsWorld(this.surfaceModel);
  private sound = new SoundEngine();

  private bookRenderer!: BookRenderer;
  private sharpenerRenderer!: SharpenerRenderer;
  private handRenderer!: HandRenderer;
  private vfxBurst = new VfxBurstLayer();
  private pageTurnOverlay!: PageTurnOverlay;
  private flickController!: FlickController;
  private indexOverlay!: IndexOverlay;
  private reportCardOverlay!: ReportCardOverlay;
  private tutorialHint!: TutorialHint;

  private levelIndex = 0;
  private livesLeft = MAX_LIVES;
  private timeLeftMs = 108_000;
  private lastTickWholeSecond = 0;
  private streak = 0;
  private clearsSinceAd = 0;
  private paperclipCollectedThisRun = false;

  private speedBoostActive = false;
  private force2xActive = false;
  private lastLaunchX = 310;

  private roundState: 'aiming' | 'sliding' | 'won' | 'lost' | 'turning' = 'aiming';

  private pendingFlickImpulse: {
    angle: number;
    power: number;
    spinBias: number;
    forceMultiplier: number;
    frictionScale: number;
    delayMs: number;
  } | null = null;
  private autoAdvanceTimerMs = 0;
  private hitStopMs = 0;
  private shakeIntensity = 0;
  private floatingCalloutTimerMs = 0;

  private progress: SavedProgress = {
    highestLevelIndex: 0,
    bestStarsByLevel: {},
    collectedClips: [],
    bestStreak: 0,
    totalPoints: 0,
    coins: STARTER_COINS,
  };

  private overlayLayer = new Container();
  private stageTapCatcher = new Graphics();
  private floatingCallout!: Text;
  private statusStampContainer = new Container();
  private statusStampBg = new Graphics();
  private statusStampText!: Text;
  private statusSubText!: Text;

  private reportCardWasOpen = false;
  private portraitPeekRight = false;
  private unsubscribes: Array<() => void> = [];
  private resizeObserver: ResizeObserver | null = null;
  private resizeHandler: (() => void) | null = null;
  private keyHandler: ((ev: KeyboardEvent) => void) | null = null;

  constructor(
    private readonly hostElement: HTMLElement,
    private readonly platform: PlatformBridge
  ) {}

  async start(): Promise<void> {
    const initialWidth = Math.max(1, this.hostElement.clientWidth || window.innerWidth || WORLD_WIDTH);
    const initialHeight = Math.max(1, this.hostElement.clientHeight || window.innerHeight || WORLD_HEIGHT);

    await this.app.init({
      width: initialWidth,
      height: initialHeight,
      backgroundColor: 0x241912,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      powerPreference: 'high-performance',
    });

    this.hostElement.appendChild(this.app.canvas);
    this.app.stage.addChild(this.deskScene.screenBackdrop, this.worldRoot, this.uiRoot);

    this.bookRenderer = new BookRenderer(this.surfaceModel);
    this.sharpenerRenderer = new SharpenerRenderer();
    this.handRenderer = new HandRenderer();
    this.pageTurnOverlay = new PageTurnOverlay();
    this.tutorialHint = new TutorialHint();

    this.bookRenderer.setBookPerspective(this.perspective);
    this.pageTurnOverlay.setBookPerspective(this.perspective);
    this.sharpenerRenderer.setBookPerspective(this.perspective);
    this.handRenderer.setBookPerspective(this.perspective);

    this.hudOverlay = new HudOverlay({
      onToggleSpeedBoost: () => this.toggleSpeedBoost(),
      onToggleForce2x: () => this.toggleForce2x(),
      onOpenIndex: () => {
        if (this.roundState === 'turning') return;
        if (this.indexOverlay.isOpen()) {
          this.closeOverlaysAndResumeAim();
        } else {
          this.openIndex();
        }
      },
      onPrevLevel: () => {
        if (this.roundState === 'turning' || this.isOverlayOpen()) return;
        this.loadLevel(this.levelIndex - 1);
      },
      onNextLevel: () => {
        if (this.roundState === 'turning' || this.isOverlayOpen()) return;
        this.loadLevel(this.levelIndex + 1);
      },
      onToggleMute: () => {
        this.sound.unlock();
        this.sound.setUserMuted(!this.sound.isMuted());
        this.refreshHud();
      },
      onReset: () => {
        if (this.roundState === 'turning' || this.isOverlayOpen()) return;
        this.resetCurrentAttempt();
      },
      onTogglePeekPage: () => {
        if (!this.viewport.getMetrics().isPortrait || this.roundState !== 'aiming') return;
        this.portraitPeekRight = !this.portraitPeekRight;
        this.hudOverlay.setPortraitPeekState(this.portraitPeekRight);
      },
    });

    this.indexOverlay = new IndexOverlay(
      (idx) => {
        this.indexOverlay.close();
        this.loadLevel(idx);
        this.platform.gameplayStart();
      },
      () => {
        this.closeOverlaysAndResumeAim();
      }
    );

    this.reportCardOverlay = new ReportCardOverlay(
      () => {
        this.loadLevel(0);
        this.platform.gameplayStart();
      },
      () => {
        this.openIndex();
      }
    );

    this.stagePlayLayer.addChild(
      this.deskScene.worldProps,
      this.bookRenderer.root,
      this.tutorialHint.root,
      this.sharpenerRenderer.root,
      this.handRenderer.root,
      this.vfxBurst.root,
      this.pageTurnOverlay.root
    );

    this.buildFeedbackOverlays();
    this.buildStageTapCatcher();
    this.worldRoot.addChild(this.stagePlayLayer, this.overlayLayer);
    this.uiRoot.addChild(
      this.stageTapCatcher,
      this.hudOverlay.root,
      this.statusStampContainer,
      this.indexOverlay.root,
      this.reportCardOverlay.root
    );

    this.sound.setPlatformAudioEnabled(this.platform.isAudioEnabled());
    await Promise.all([this.loadSavedProgress(), this.handRenderer.preload()]);

    this.setupPhysicsCollisions();
    this.setupFlickInput();
    this.setupKeyboardShortcuts();
    this.loadLevel(this.levelIndex);

    this.handleResize(initialWidth, initialHeight);
    this.bindPlatformEvents();
    this.bindResizeEvents();

    this.app.ticker.add((ticker) => {
      this.update(ticker.deltaMS);
    });

    this.platform.firstFrameReady();
    this.platform.gameReady();
    this.platform.gameplayStart();
  }

  private getCurrentLevel(): BookLevelSpec {
    return BOOK_LEVELS[this.levelIndex] ?? BOOK_LEVELS[0]!;
  }

  private async loadSavedProgress(): Promise<void> {
    const raw = await this.platform.loadData(SAVE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      if (typeof parsed.highestLevelIndex === 'number') {
        this.progress.highestLevelIndex = Math.max(
          0,
          Math.min(BOOK_LEVELS.length - 1, parsed.highestLevelIndex)
        );
        this.levelIndex = this.progress.highestLevelIndex;
      }
      if (parsed.bestStarsByLevel && typeof parsed.bestStarsByLevel === 'object') {
        this.progress.bestStarsByLevel = parsed.bestStarsByLevel;
      }
      if (Array.isArray(parsed.collectedClips)) {
        this.progress.collectedClips = parsed.collectedClips;
      }
      if (typeof parsed.bestStreak === 'number') {
        this.progress.bestStreak = parsed.bestStreak;
      }
      if (typeof parsed.totalPoints === 'number') {
        this.progress.totalPoints = Math.max(0, parsed.totalPoints);
      }
      if (typeof parsed.coins === 'number') {
        this.progress.coins = Math.max(0, parsed.coins);
      }
    } catch {
      // Ignore malformed stored save data
    }
  }

  private persistProgress(): void {
    void this.platform.saveData(SAVE_KEY, JSON.stringify(this.progress));
  }

  private loadLevel(index: number): void {
    this.levelIndex = (index + BOOK_LEVELS.length) % BOOK_LEVELS.length;
    const level = this.getCurrentLevel();
    this.lastLaunchX = level.startPos.x;

    this.rebuildPhysicsProps(level);
    this.bookRenderer.renderLevel(level);
    this.vfxBurst.clear();
    this.resetCurrentAttempt();
  }

  private rebuildPhysicsProps(level: BookLevelSpec): void {
    this.physics.clearProps();
    this.surfaceModel.setPageProgress(level.pageProgress);

    for (const e of level.erasers) {
      this.physics.addEraserObstacle(e.x, e.y, e.width, e.height, e.angle);
    }
    for (const r of level.rulers) {
      this.physics.addRulerObstacle(r.x, r.y, r.length, r.thickness, r.angle);
    }
    for (const t of level.tapePatches) {
      this.physics.addFrictionPatch({
        x: t.x,
        y: t.y,
        width: t.width,
        height: t.height,
        angle: t.angle,
        frictionMultiplier: t.frictionMultiplier,
      });
    }
    for (const k of level.knockables) {
      this.physics.addKnockableProp(k.kind, k.x, k.y, k.angle);
    }
  }

  private resetCurrentAttempt(): void {
    const level = this.getCurrentLevel();
    this.livesLeft = MAX_LIVES;
    this.timeLeftMs = level.parTimeSeconds * 1000;
    this.lastTickWholeSecond = level.parTimeSeconds;
    this.roundState = 'aiming';
    this.reportCardWasOpen = false;
    this.portraitPeekRight = false;
    this.hudOverlay.setPortraitPeekState(false);
    this.viewport.setPortraitFocusX(level.startPos.x);
    this.viewport.applyToContainer(this.worldRoot);
    this.pendingFlickImpulse = null;
    this.autoAdvanceTimerMs = 0;
    this.speedBoostActive = false;
    this.force2xActive = false;
    this.lastLaunchX = level.startPos.x;
    this.paperclipCollectedThisRun = this.progress.collectedClips.includes(level.id);

    if (level.knockables.length > 0) {
      this.rebuildPhysicsProps(level);
    }

    this.physics.resetSharpener(level.startPos.x, FOOTER_LAUNCH_Y, level.startPos.angle ?? 0);
    this.bookRenderer.highlightTextBlock(null);
    this.bookRenderer.renderKnockables(this.physics.getKnockables());
    this.bookRenderer.renderPaperclip(level.paperclip, this.paperclipCollectedThisRun, 0);
    this.bookRenderer.updateTargetFeedback(level.startPos.x, FOOTER_LAUNCH_Y, false, 0);

    this.flickController?.setEnabled(true);
    this.flickController?.setCanReposition(true);
    this.flickController?.setForceMultiplier(1);
    this.flickController?.setSharpenerPosition(level.startPos.x, FOOTER_LAUNCH_Y);

    this.statusStampContainer.visible = false;
    this.floatingCallout.visible = false;

    if (level.id === 1) {
      const hintPos = this.perspective.projectPoint(level.startPos.x, FOOTER_LAUNCH_Y);
      this.tutorialHint.showAt(hintPos.x, hintPos.y);
    } else {
      this.tutorialHint.root.visible = false;
    }

    this.refreshHud();
    this.hudOverlay.updateTelemetry(this.flickController.getAimState(), this.roundState);
  }

  private toggleSpeedBoost(): void {
    if (this.roundState !== 'aiming' || this.isOverlayOpen()) return;
    this.sound.unlock();

    if (this.speedBoostActive) {
      this.speedBoostActive = false;
      this.refreshHud();
      return;
    }

    if (this.progress.coins < SPEED_BOOST_COST) {
      this.showCallout(`NEED ${SPEED_BOOST_COST} COINS`, 640, 120, 0xb84a32);
      return;
    }

    this.speedBoostActive = true;
    this.sound.playBoostActivate();
    this.refreshHud();
  }

  private toggleForce2x(): void {
    if (this.roundState !== 'aiming' || this.isOverlayOpen()) return;
    this.sound.unlock();

    if (this.force2xActive) {
      this.force2xActive = false;
      this.flickController.setForceMultiplier(1);
      this.refreshHud();
      return;
    }

    if (this.progress.coins < FORCE_2X_COST) {
      this.showCallout(`NEED ${FORCE_2X_COST} COINS`, 640, 120, 0xb84a32);
      return;
    }

    this.force2xActive = true;
    this.flickController.setForceMultiplier(2.0);
    this.sound.playBoostActivate();
    this.refreshHud();
  }

  private setupPhysicsCollisions(): void {
    this.physics.setCollisionHandler((kind, impactSpeed) => {
      this.sound.playCollision(kind, impactSpeed);
      if (impactSpeed > 2.8) {
        this.hitStopMs = Math.min(26, impactSpeed * 2.4);
        this.shakeIntensity = Math.min(4.5, impactSpeed * 0.48);
      }
    });
  }

  private setupFlickInput(): void {
    this.flickController = new FlickController(this.app.canvas, this.viewport, {
      unproject: (wx, wy) => this.perspective.unprojectPoint(wx, wy),
      onReposition: (x, y) => {
        this.sound.unlock();
        if (this.roundState !== 'aiming') return;
        this.lastLaunchX = x;
        this.physics.setSharpenerPositionOnFooter(x, y);
        this.tutorialHint.dismiss();
      },
      onAimChange: (aim) => {
        if ((aim.isAiming && aim.power > 0.05) || aim.isPositioning) {
          this.tutorialHint.dismiss();
          if (this.portraitPeekRight) {
            this.portraitPeekRight = false;
            this.hudOverlay.setPortraitPeekState(false);
          }
        }
        this.hudOverlay.updateTelemetry(aim, this.roundState);
      },
      onFlick: (payload) => {
        this.sound.unlock();
        if (this.isOverlayOpen()) return;
        if (this.roundState !== 'aiming' || this.livesLeft <= 0) return;

        this.tutorialHint.dismiss();
        this.bookRenderer.highlightTextBlock(null);

        // Consume active boost coins on actual flick release
        let forceMultiplier = 1;
        let frictionScale = 1;
        if (this.force2xActive && this.progress.coins >= FORCE_2X_COST) {
          this.progress.coins -= FORCE_2X_COST;
          forceMultiplier = 2.0;
        }
        if (this.speedBoostActive && this.progress.coins >= SPEED_BOOST_COST) {
          this.progress.coins -= SPEED_BOOST_COST;
          frictionScale = 0.72;
        }
        this.force2xActive = false;
        this.speedBoostActive = false;
        this.flickController.setForceMultiplier(1);
        this.persistProgress();

        this.roundState = 'sliding';
        this.flickController.setEnabled(false);
        this.refreshHud();
        this.hudOverlay.updateTelemetry(this.flickController.getAimState(), this.roundState);

        const pos = this.physics.sharpener.position;
        this.handRenderer.triggerSnapFlick(pos.x, pos.y, payload.angle);
        this.sound.playFlickSnap(payload.power);

        this.pendingFlickImpulse = {
          angle: payload.angle,
          power: payload.power,
          spinBias: payload.spinBias,
          forceMultiplier,
          frictionScale,
          delayMs: 48,
        };
      },
    });
  }

  private buildStageTapCatcher(): void {
    this.stageTapCatcher
      .rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      .fill({ color: 0x000000, alpha: 0 });
    this.stageTapCatcher.hitArea = new Rectangle(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.stageTapCatcher.eventMode = 'static';
    this.stageTapCatcher.on('pointerdown', () => {
      this.sound.unlock();
      if (this.isOverlayOpen()) return;
      if (this.roundState === 'lost') {
        this.resetCurrentAttempt();
      } else if (this.roundState === 'won' && !this.pageTurnOverlay.isPlaying()) {
        this.advanceToNextPage();
      }
    });
  }

  private buildFeedbackOverlays(): void {
    this.floatingCallout = new Text({
      text: '',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 15,
        fontWeight: '700',
        fill: 0xb84a32,
      },
    });
    this.floatingCallout.anchor.set(0.5);
    this.floatingCallout.visible = false;

    this.statusStampContainer.position.set(BOOK_BOUNDS.spineX, BOOK_BOUNDS.y + 92);
    this.statusStampContainer.rotation = -0.035;
    this.statusStampContainer.visible = false;

    this.statusStampText = new Text({
      text: '',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 17,
        fontWeight: '700',
        fill: 0xb84a32,
      },
    });
    this.statusStampText.anchor.set(0.5);
    this.statusStampText.position.set(0, -6);

    this.statusSubText = new Text({
      text: '',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 12,
        fill: 0x5c5347,
      },
    });
    this.statusSubText.anchor.set(0.5);
    this.statusSubText.position.set(0, 14);

    this.statusStampContainer.addChild(this.statusStampBg, this.statusStampText, this.statusSubText);
    this.overlayLayer.addChild(this.floatingCallout);
  }

  private setupKeyboardShortcuts(): void {
    this.keyHandler = (ev: KeyboardEvent) => {
      if (this.roundState === 'turning') return;
      if (ev.key === 'Escape' && this.indexOverlay.isOpen()) {
        this.closeOverlaysAndResumeAim();
        return;
      }
      if (ev.key === 'i' || ev.key === 'I') {
        if (this.indexOverlay.isOpen()) {
          this.closeOverlaysAndResumeAim();
        } else {
          this.openIndex();
        }
        return;
      }
      if (this.isOverlayOpen()) return;
      if (ev.key === 'r' || ev.key === 'R') {
        this.resetCurrentAttempt();
      } else if (ev.key === ' ' && this.roundState === 'lost') {
        this.resetCurrentAttempt();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  private refreshHud(): void {
    const level = this.getCurrentLevel();
    this.hudOverlay.updateState({
      levelNumber: level.id,
      totalLevels: BOOK_LEVELS.length,
      points: this.progress.totalPoints,
      lives: this.livesLeft,
      maxLives: MAX_LIVES,
      coins: this.progress.coins,
      streak: this.streak,
      timeLeftMs: this.timeLeftMs,
      speedBoostActive: this.speedBoostActive,
      force2xActive: this.force2xActive,
      muted: this.sound.isMuted(),
    });
  }

  private isOverlayOpen(): boolean {
    return this.indexOverlay.isOpen() || this.reportCardOverlay.isOpen();
  }

  private openIndex(): void {
    this.reportCardOverlay.close();
    this.flickController.setEnabled(false);
    this.platform.gameplayStop();
    this.indexOverlay.open({
      currentLevelIndex: this.levelIndex,
      bestStarsByLevel: this.progress.bestStarsByLevel,
      collectedClips: this.progress.collectedClips,
      bestStreak: this.progress.bestStreak,
      totalPoints: this.progress.totalPoints,
      coins: this.progress.coins,
    });
  }

  private closeOverlaysAndResumeAim(): void {
    this.indexOverlay.close();
    this.reportCardOverlay.close();
    this.platform.gameplayStart();
    if (this.reportCardWasOpen) {
      this.resetCurrentAttempt();
      return;
    }
    if (this.roundState === 'aiming' && this.livesLeft > 0) {
      this.flickController.setEnabled(true);
    }
  }

  private update(dtMs: number): void {
    this.tutorialHint.update(dtMs);

    if (this.pageTurnOverlay.isPlaying()) {
      this.pageTurnOverlay.update(dtMs);
      return;
    }

    if (this.isOverlayOpen()) {
      return;
    }

    // Countdown timer runs during active aiming/sliding play
    if (this.roundState === 'aiming' || this.roundState === 'sliding') {
      this.timeLeftMs = Math.max(0, this.timeLeftMs - dtMs);
      const wholeSec = Math.ceil(this.timeLeftMs / 1000);
      if (wholeSec !== this.lastTickWholeSecond) {
        this.lastTickWholeSecond = wholeSec;
        if (wholeSec > 0 && wholeSec <= 10) {
          this.sound.playTimerTick();
        }
        this.refreshHud();
      }
      if (this.timeLeftMs <= 0) {
        this.streak = 0;
        this.roundState = 'lost';
        this.pendingFlickImpulse = null;
        this.flickController.setEnabled(false);
        this.sound.playStamp(false);
        this.showStamp("TIME'S UP!", 'Tap anywhere or press R to retry', 0xb84a32);
        this.refreshHud();
        this.hudOverlay.updateTelemetry(this.flickController.getAimState(), this.roundState);
        return;
      }
    }

    if (this.shakeIntensity > 0.05) {
      this.stagePlayLayer.position.set(
        (Math.random() - 0.5) * this.shakeIntensity * 2,
        (Math.random() - 0.5) * this.shakeIntensity * 2
      );
      this.shakeIntensity *= Math.pow(0.82, dtMs / 16.67);
    } else {
      this.stagePlayLayer.position.set(0, 0);
      this.shakeIntensity = 0;
    }

    if (this.floatingCalloutTimerMs > 0) {
      this.floatingCalloutTimerMs -= dtMs;
      const elapsed = Math.max(0, 1200 - this.floatingCalloutTimerMs);
      const popT = Math.min(1, elapsed / 180);
      const popScale = 1 + (1 - popT) * (1 - popT) * 0.35;
      this.floatingCallout.scale.set(popScale);
      this.floatingCallout.y -= (dtMs / 16.67) * 0.28;
      this.floatingCallout.alpha = Math.min(1, this.floatingCalloutTimerMs / 300);
      if (this.floatingCalloutTimerMs <= 0) {
        this.floatingCallout.visible = false;
      }
    }

    this.vfxBurst.update(dtMs);
    this.hudOverlay.updateJuice(dtMs);

    if (this.roundState === 'won') {
      this.autoAdvanceTimerMs -= dtMs;
      if (this.autoAdvanceTimerMs <= 0) {
        this.advanceToNextPage();
      }
      return;
    }

    if (this.hitStopMs > 0) {
      this.hitStopMs -= dtMs;
      return;
    }

    if (this.pendingFlickImpulse) {
      this.pendingFlickImpulse.delayMs -= dtMs;
      if (this.pendingFlickImpulse.delayMs <= 0) {
        const imp = this.pendingFlickImpulse;
        this.pendingFlickImpulse = null;
        const pos = this.physics.sharpener.position;
        const projLaunch = this.perspective.projectPoint(pos.x, pos.y);
        this.sharpenerRenderer.emitStrikeBurst(pos.x, pos.y, imp.angle);
        this.vfxBurst.emitImpactPuff(projLaunch.x, projLaunch.y, 0xfef3c7, 8);
        this.physics.applyFingerFlick(imp.angle, imp.power, imp.spinBias, {
          forceMultiplier: imp.forceMultiplier,
          frictionScale: imp.frictionScale,
        });
      }
    }

    const state =
      this.roundState === 'sliding' && !this.pendingFlickImpulse
        ? this.physics.step(dtMs)
        : this.getIdleSharpenerState();
    this.sharpenerRenderer.update(state, dtMs);
    this.bookRenderer.renderKnockables(this.physics.getKnockables());
    this.flickController.setSharpenerPosition(state.x, state.y);
    this.handRenderer.update(this.flickController.getAimState(), state.x, state.y, dtMs);
    this.updatePortraitCamera(state.x, dtMs);

    const level = this.getCurrentLevel();
    const insideIll =
      !state.outOfBounds &&
      level.illustrations.some((ill) => isInsideIllustration(state.x, state.y, ill));
    this.bookRenderer.updateTargetFeedback(state.x, state.y, insideIll, dtMs);

    if (level.paperclip && !this.paperclipCollectedThisRun && !state.outOfBounds) {
      const clipDist = Math.hypot(state.x - level.paperclip.x, state.y - level.paperclip.y);
      if (clipDist <= 26) {
        this.paperclipCollectedThisRun = true;
        if (!this.progress.collectedClips.includes(level.id)) {
          this.progress.collectedClips.push(level.id);
          this.progress.coins += 25;
          this.persistProgress();
        }
        this.sound.playPaperclipPickup();
        this.refreshHud();
        const clipPt = this.perspective.projectPoint(level.paperclip.x, level.paperclip.y);
        this.vfxBurst.emitImpactPuff(clipPt.x, clipPt.y, 0xfbbf24, 12);
        this.vfxBurst.emitCoinShower(clipPt.x, clipPt.y, 5);
        this.showCallout('BRASS CLIP +25 COINS', clipPt.x, clipPt.y - 24, 0x9b6e19);
      }
    }
    this.bookRenderer.renderPaperclip(level.paperclip, this.paperclipCollectedThisRun, dtMs);

    this.evaluateRoundState(state, level);
  }

  private getIdleSharpenerState(): SharpenerState {
    const body = this.physics.sharpener;
    const surface = this.surfaceModel.sampleSurface(body.position.x, body.position.y);
    return {
      x: body.position.x,
      y: body.position.y,
      angle: body.angle,
      vx: 0,
      vy: 0,
      angularVelocity: 0,
      speed: 0,
      elevation: surface.height,
      isMoving: false,
      outOfBounds: surface.outOfBounds,
      fallProgress: 0,
      surface,
    };
  }

  private evaluateRoundState(state: SharpenerState, level: BookLevelSpec): void {
    if (this.roundState !== 'sliding' || this.pendingFlickImpulse) return;
    if (state.isMoving) return;

    const outcome = evaluateLanding(state.x, state.y, state.outOfBounds, level);

    if (outcome.kind === 'illustration') {
      this.roundState = 'won';
      this.streak += 1;
      const timeBonus = Math.round((this.timeLeftMs / 1000) * 4);
      const earnedPoints = outcome.points + timeBonus;
      const earnedCoins = outcome.coins;
      const stars = this.livesLeft >= 3 ? 3 : this.livesLeft === 2 ? 2 : 1;

      this.progress.totalPoints += earnedPoints;
      this.progress.coins += earnedCoins;

      const prevStars = this.progress.bestStarsByLevel[level.id] ?? 0;
      this.progress.bestStarsByLevel[level.id] = Math.max(prevStars, stars);
      this.progress.bestStreak = Math.max(this.progress.bestStreak, this.streak);
      this.progress.highestLevelIndex = Math.max(
        this.progress.highestLevelIndex,
        Math.min(BOOK_LEVELS.length - 1, this.levelIndex + 1)
      );
      if (this.paperclipCollectedThisRun && !this.progress.collectedClips.includes(level.id)) {
        this.progress.collectedClips.push(level.id);
      }

      this.persistProgress();
      this.refreshHud();
      this.platform.sendScore(this.progress.totalPoints);
      this.clearsSinceAd += 1;

      this.sound.playStamp(true);
      this.sound.playCoinClink();

      const hitPt = this.perspective.projectPoint(state.x, state.y);
      this.vfxBurst.emitIllustrationCelebrate(hitPt.x, hitPt.y, outcome.isBullseye);
      this.vfxBurst.emitCoinShower(hitPt.x, hitPt.y, outcome.isBullseye ? 9 : 6);
      this.hitStopMs = outcome.isBullseye ? 90 : 48;
      this.shakeIntensity = outcome.isBullseye ? 8.5 : 5.5;

      const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      const title = outcome.isBullseye
        ? `${starStr}  BULLSEYE! +${earnedPoints} PTS`
        : `${starStr}  ILLUSTRATION HIT! +${earnedPoints} PTS`;
      this.showStamp(title, `+${earnedCoins} Coins  •  Turning page...`, 0x2f6f4e);
      this.hudOverlay.updateTelemetry(this.flickController.getAimState(), this.roundState);
      this.autoAdvanceTimerMs = 980;
      return;
    }

    // Any non-illustration stop (text hit, blank miss, or out of bounds) costs 1 Life
    this.livesLeft = Math.max(0, this.livesLeft - 1);
    this.streak = 0;

    if (outcome.kind === 'text') {
      this.progress.totalPoints = Math.max(0, this.progress.totalPoints - outcome.penaltyPoints);
      this.bookRenderer.highlightTextBlock(outcome.textBlock.id);
      this.sound.playTextPenalty();
      const missPt = this.perspective.projectPoint(state.x, state.y);
      this.vfxBurst.emitImpactPuff(missPt.x, missPt.y, 0xef4444, 14);
      this.shakeIntensity = 5.5;
      this.persistProgress();
    } else if (outcome.kind === 'blank' && outcome.isNearMiss) {
      this.sound.playNearMiss();
      const nearPt = this.perspective.projectPoint(state.x, state.y);
      this.vfxBurst.emitImpactPuff(nearPt.x, nearPt.y, 0xfbbf24, 10);
    }

    this.refreshHud();

    if (this.livesLeft > 0) {
      // Return sharpener cleanly to Footer Launch Line for next Life
      this.physics.resetSharpener(this.lastLaunchX, FOOTER_LAUNCH_Y, level.startPos.angle ?? 0);
      this.roundState = 'aiming';
      this.flickController.setEnabled(true);
      this.flickController.setCanReposition(true);
      this.flickController.setSharpenerPosition(this.lastLaunchX, FOOTER_LAUNCH_Y);
      this.hudOverlay.updateTelemetry(this.flickController.getAimState(), this.roundState);

      const calloutMsg =
        outcome.kind === 'text'
          ? `HIT TEXT! -1 LIFE (-${outcome.penaltyPoints} PTS)`
          : outcome.kind === 'out_of_bounds'
            ? `OFF THE PAGE! ${this.livesLeft} LIVES LEFT`
            : outcome.isNearMiss
              ? `SO CLOSE! ${this.livesLeft} LIVES LEFT`
              : `MISSED! ${this.livesLeft} LIVES LEFT`;
      const spinePt = this.perspective.projectPoint(BOOK_BOUNDS.spineX, 118);
      this.showCallout(calloutMsg, spinePt.x, spinePt.y, 0xb84a32);
      return;
    }

    this.roundState = 'lost';
    this.flickController.setEnabled(false);
    this.sound.playStamp(false);
    const failTitle =
      outcome.kind === 'text'
        ? 'HIT TEXT — OUT OF LIVES'
        : outcome.kind === 'out_of_bounds'
          ? 'OFF THE PAGE — OUT OF LIVES'
          : 'OUT OF LIVES';
    this.showStamp(failTitle, 'Tap anywhere or press R for instant retry', 0xb84a32);
    this.hudOverlay.updateTelemetry(this.flickController.getAimState(), this.roundState);
  }

  private advanceToNextPage(): void {
    if (this.roundState === 'turning') return;
    void this.runAdvanceFlow();
  }

  private async runAdvanceFlow(): Promise<void> {
    this.roundState = 'turning';
    this.statusStampContainer.visible = false;
    this.flickController.setEnabled(false);

    if (this.clearsSinceAd >= 3) {
      this.clearsSinceAd = 0;
      await this.platform.showInterstitial();
    }

    if (this.levelIndex >= BOOK_LEVELS.length - 1) {
      this.roundState = 'won';
      this.reportCardWasOpen = true;
      this.platform.gameplayStop();
      const totalStars = BOOK_LEVELS.reduce(
        (sum, lvl) => sum + (this.progress.bestStarsByLevel[lvl.id] ?? 0),
        0
      );
      const totalClips = BOOK_LEVELS.filter((l) => Boolean(l.paperclip)).length;
      this.reportCardOverlay.open({
        totalStars,
        maxStars: BOOK_LEVELS.length * 3,
        collectedClips: this.progress.collectedClips.length,
        totalClips,
        bestStreak: this.progress.bestStreak,
        totalPoints: this.progress.totalPoints,
        coins: this.progress.coins,
      });
      return;
    }

    this.sound.playPageTurn();
    const nextIdx = this.levelIndex + 1;
    this.pageTurnOverlay.play(
      () => {
        this.loadLevel(nextIdx);
      },
      () => {
        this.roundState = 'aiming';
        this.flickController.setEnabled(true);
      }
    );
  }

  private showCallout(text: string, x: number, y: number, color: number): void {
    this.floatingCallout.text = text;
    this.floatingCallout.style.fill = color;
    this.floatingCallout.position.set(x, y);
    this.floatingCallout.alpha = 1;
    this.floatingCallout.visible = true;
    this.floatingCalloutTimerMs = 1300;
  }

  private showStamp(title: string, subText: string, color: number): void {
    this.statusStampBg
      .clear()
      .roundRect(-220, -32, 440, 64, 6)
      .fill({ color: 0xf9f3e7, alpha: 0.96 })
      .roundRect(-220, -32, 440, 64, 6)
      .stroke({ color, width: 2.5 });
    this.statusStampText.text = title;
    this.statusStampText.style.fill = color;
    this.statusSubText.text = subText;
    this.statusStampContainer.visible = true;
  }

  private updatePortraitCamera(sharpenerX: number, dtMs: number): void {
    const metrics = this.viewport.getMetrics();
    if (!metrics.isPortrait) return;

    const clampedSharpenerX = Math.max(
      PORTRAIT_LEFT_PAGE_X,
      Math.min(PORTRAIT_RIGHT_PAGE_X, sharpenerX)
    );
    const targetFocusX =
      this.roundState === 'aiming' && this.portraitPeekRight
        ? PORTRAIT_RIGHT_PAGE_X
        : clampedSharpenerX;

    const currentFocusX = this.viewport.getPortraitFocusX();
    if (Math.abs(targetFocusX - currentFocusX) <= 0.25) return;

    const alpha = 1 - Math.exp(-8.5 * (dtMs / 1000));
    const nextFocusX = currentFocusX + (targetFocusX - currentFocusX) * alpha;
    this.viewport.setPortraitFocusX(nextFocusX);
    this.viewport.update(metrics.screenWidth, metrics.screenHeight, metrics.safeArea);
    this.viewport.applyToContainer(this.worldRoot);
  }

  private readSafeAreaInsets(): SafeAreaInsets {
    if (typeof window === 'undefined' || typeof getComputedStyle === 'undefined') {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    const cs = getComputedStyle(document.documentElement);
    const parsePx = (v: string) => Math.max(0, parseFloat(v) || 0);
    return {
      top: parsePx(cs.getPropertyValue('--sat')),
      right: parsePx(cs.getPropertyValue('--sar')),
      bottom: parsePx(cs.getPropertyValue('--sab')),
      left: parsePx(cs.getPropertyValue('--sal')),
    };
  }

  private handleResize(rawWidth: number, rawHeight: number): void {
    if (rawWidth <= 0 || rawHeight <= 0) {
      return;
    }

    const metrics = this.viewport.update(rawWidth, rawHeight, this.readSafeAreaInsets());
    this.app.renderer.resize(metrics.screenWidth, metrics.screenHeight);
    this.deskScene.resizeBackdrop(metrics.screenWidth, metrics.screenHeight);
    this.viewport.applyToContainer(this.worldRoot);

    this.stageTapCatcher
      .clear()
      .rect(0, 0, metrics.screenWidth, metrics.screenHeight)
      .fill({ color: 0x000000, alpha: 0 });
    this.stageTapCatcher.hitArea = new Rectangle(0, 0, metrics.screenWidth, metrics.screenHeight);

    this.hudOverlay.layout(metrics);
    this.indexOverlay.layout(metrics);
    this.reportCardOverlay.layout(metrics);

    if (!metrics.isCompactMobile) {
      this.statusStampContainer.scale.set(metrics.scale);
      this.statusStampContainer.position.set(
        metrics.offsetX + BOOK_BOUNDS.spineX * metrics.scale,
        metrics.offsetY + (BOOK_BOUNDS.y + 92) * metrics.scale
      );
    } else {
      const usableW = Math.max(240, metrics.screenWidth - metrics.safeArea.left - metrics.safeArea.right);
      const stampScale = Math.min(1, (usableW - 24) / 440);
      this.statusStampContainer.scale.set(stampScale);
      this.statusStampContainer.position.set(
        metrics.safeArea.left + usableW * 0.5,
        metrics.safeArea.top + (metrics.isPortrait ? 180 : 96)
      );
    }
  }

  private bindResizeEvents(): void {
    const onResize = () => {
      const vv = window.visualViewport;
      const w = this.hostElement.clientWidth || vv?.width || window.innerWidth;
      const h = this.hostElement.clientHeight || vv?.height || window.innerHeight;
      this.handleResize(w, h);
    };

    this.resizeHandler = onResize;
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => onResize());
      this.resizeObserver.observe(this.hostElement);
    }
  }

  private bindPlatformEvents(): void {
    this.unsubscribes.push(
      this.platform.onPause(() => {
        this.app.ticker.stop();
      }),
      this.platform.onResume(() => {
        this.app.ticker.start();
      }),
      this.platform.onAudioChange((enabled) => {
        this.sound.setPlatformAudioEnabled(enabled);
        this.refreshHud();
      })
    );
  }

  destroy(): void {
    this.unsubscribes.forEach((unsub) => unsub());
    this.unsubscribes = [];

    this.flickController?.destroy();

    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      window.visualViewport?.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.app.destroy(true, { children: true });
  }
}
