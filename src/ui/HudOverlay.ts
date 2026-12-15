import { Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import type { ViewportMetrics } from '../core/ViewportManager';
import type { FlickAimState } from '../input/FlickController';

export const SPEED_BOOST_COST = 50;
export const FORCE_2X_COST = 75;

const PILL_WIDTH = 156;
const PILL_HEIGHT = 34;
const PILL_RADIUS = 10;
const PILL_X = 1100;

const FROSTED_FILL = 0x141923;
const FROSTED_ALPHA = 0.92;
const SUBTLE_BORDER = 0xffffff;
const SUBTLE_BORDER_ALPHA = 0.22;

const TEXT_SHADOW = {
  color: 0x000000,
  alpha: 0.9,
  blur: 4,
  distance: 1.5,
  angle: Math.PI / 2,
};

export interface HudSnapshot {
  levelNumber: number;
  totalLevels: number;
  points: number;
  lives: number;
  maxLives: number;
  coins: number;
  streak?: number;
  timeLeftMs: number;
  speedBoostActive: boolean;
  force2xActive: boolean;
  muted: boolean;
}

export interface HudActions {
  onToggleSpeedBoost: () => void;
  onToggleForce2x: () => void;
  onOpenIndex: () => void;
  onPrevLevel: () => void;
  onNextLevel: () => void;
  onToggleMute: () => void;
  onReset: () => void;
  onTogglePeekPage?: () => void;
}

interface UtilityButton {
  container: Container;
  hoverBg: Graphics;
  label: Text;
  width: number;
  height: number;
}

interface BoostPill {
  container: Container;
  bg: Graphics;
  label: Text;
  baseY: number;
}

/**
 * Layer 5 Storybook Desk HUD:
 * - Top-Left: Two-line Canvas2D gradient Sharpner / Flick emblem + frosted glass Level/Points card
 * - Top-Center: Low-profile translucent dark glass utility bar (Index | Prev | Next | SFX | Reset)
 * - Top-Right: 4 vertical frosted glass pills (Lives, Coin, Speed Boost, Force 2X) with 3D Canvas2D icons
 * - Bottom Strip: Open-desk prompt, crisp white live velocity/status telemetry, Streak & Time Left
 */
export class HudOverlay {
  readonly root = new Container();

  private topLeftGroup = new Container();
  private utilityBarGroup = new Container();
  private livesGroup = new Container();
  private coinGroup = new Container();
  private peekPill!: Container;
  private peekBg!: Graphics;
  private peekLabel!: Text;

  private levelText!: Text;
  private pointsText!: Text;
  private livesText!: Text;
  private heartSprite!: Sprite;
  private heartFilledTex!: Texture;
  private heartEmptyTex!: Texture;
  private coinsText!: Text;

  private speedPill!: BoostPill;
  private forcePill!: BoostPill;
  private muteBtn!: UtilityButton;

  private promptText!: Text;
  private telemetryText!: Text;
  private streakText!: Text;
  private timerText!: Text;

  private targetPoints = 0;
  private displayedPoints = 0;
  private targetCoins = 0;
  private displayedCoins = 0;
  private currentStreak = 0;
  private pulseTime = 0;
  private scorePop = 0;
  private coinPop = 0;

  constructor(private readonly actions: HudActions) {
    this.root.addChild(
      this.topLeftGroup,
      this.utilityBarGroup,
      this.livesGroup,
      this.coinGroup
    );
    this.buildTopLeft();
    this.buildTopCenterUtilityBar();
    this.buildTopRightStack();
    this.buildPeekPill();
    this.buildBottomBar();
  }

  setPortraitPeekState(peekingRight: boolean): void {
    this.peekLabel.text = peekingRight ? '◀ Launch' : 'Target ▶';
    this.peekBg
      .clear()
      .roundRect(0, 0, PILL_WIDTH, PILL_HEIGHT, PILL_RADIUS)
      .fill({ color: peekingRight ? 0x1e3a5f : FROSTED_FILL, alpha: 0.92 })
      .roundRect(0, 0, PILL_WIDTH, PILL_HEIGHT, PILL_RADIUS)
      .stroke({ color: peekingRight ? 0x60a5fa : 0xfacc15, width: 1.5, alpha: 0.72 });
  }

  layout(metrics: ViewportMetrics): void {
    const safeL = metrics.safeArea.left;
    const safeR = metrics.safeArea.right;
    const safeT = metrics.safeArea.top;
    const safeB = metrics.safeArea.bottom;
    const usableW = Math.max(280, metrics.screenWidth - safeL - safeR);

    if (!metrics.isCompactMobile) {
      this.root.scale.set(metrics.scale);
      this.root.position.set(metrics.offsetX, metrics.offsetY);

      this.topLeftGroup.scale.set(1);
      this.topLeftGroup.position.set(0, 0);

      this.utilityBarGroup.scale.set(1);
      this.utilityBarGroup.position.set(430, 14);

      this.livesGroup.scale.set(1);
      this.livesGroup.position.set(PILL_X, 14);
      this.coinGroup.scale.set(1);
      this.coinGroup.position.set(PILL_X, 54);

      this.speedPill.container.scale.set(1);
      this.speedPill.baseY = 94;
      this.speedPill.container.position.set(PILL_X, 94);

      this.forcePill.container.scale.set(1);
      this.forcePill.baseY = 134;
      this.forcePill.container.position.set(PILL_X, 134);

      this.peekPill.visible = false;

      this.promptText.style.fontSize = 15.5;
      this.promptText.style.wordWrap = false;
      this.promptText.position.set(640, 676);

      this.telemetryText.style.fontSize = 14.5;
      this.telemetryText.position.set(640, 702);

      this.streakText.style.fontSize = 14.5;
      this.streakText.anchor.set(1, 0.5);
      this.streakText.position.set(1256, 676);

      this.timerText.style.fontSize = 14.5;
      this.timerText.anchor.set(1, 0.5);
      this.timerText.position.set(1256, 702);
      return;
    }

    // Compact mobile (portrait or landscape): render HUD in crisp CSS pixels with safe-area insets
    this.root.scale.set(1);
    this.root.position.set(0, 0);

    if (!metrics.isPortrait) {
      // Mobile landscape (e.g. 844x390)
      const topScale = Math.min(0.92, usableW / 1060);
      this.topLeftGroup.scale.set(topScale);
      this.topLeftGroup.position.set(safeL + 6, safeT + 4);

      const utilScale = Math.min(0.92, (usableW - 470 * topScale) / 390);
      this.utilityBarGroup.scale.set(Math.max(0.7, utilScale));
      const utilW = 390 * this.utilityBarGroup.scale.x;
      this.utilityBarGroup.position.set(
        safeL + 336 * topScale + (usableW - 336 * topScale - 170 - utilW) * 0.5,
        safeT + 8
      );

      const pillScale = Math.max(0.76, Math.min(0.92, usableW / 940));
      const pillX = metrics.screenWidth - safeR - PILL_WIDTH * pillScale - 8;
      this.livesGroup.scale.set(pillScale);
      this.livesGroup.position.set(pillX, safeT + 8);
      this.coinGroup.scale.set(pillScale);
      this.coinGroup.position.set(pillX, safeT + 8 + 38 * pillScale);

      this.speedPill.container.scale.set(pillScale);
      this.speedPill.baseY = safeT + 8 + 76 * pillScale;
      this.speedPill.container.position.set(pillX, this.speedPill.baseY);

      this.forcePill.container.scale.set(pillScale);
      this.forcePill.baseY = safeT + 8 + 114 * pillScale;
      this.forcePill.container.position.set(pillX, this.forcePill.baseY);

      this.peekPill.visible = false;

      const bottomBase = metrics.screenHeight - safeB;
      this.promptText.style.fontSize = 12;
      this.promptText.style.wordWrap = false;
      this.promptText.position.set(safeL + usableW * 0.44, bottomBase - 28);

      this.telemetryText.style.fontSize = 12;
      this.telemetryText.position.set(safeL + usableW * 0.44, bottomBase - 11);

      this.streakText.style.fontSize = 12;
      this.streakText.anchor.set(1, 0.5);
      this.streakText.position.set(metrics.screenWidth - safeR - 10, bottomBase - 28);

      this.timerText.style.fontSize = 12;
      this.timerText.anchor.set(1, 0.5);
      this.timerText.position.set(metrics.screenWidth - safeR - 10, bottomBase - 11);
      return;
    }

    // Mobile portrait (e.g. 390x844): 3 neat top rows + readable bottom footer above safeB
    const leftScale = Math.min(0.64, (usableW * 0.5) / 326);
    this.topLeftGroup.scale.set(leftScale);
    this.topLeftGroup.position.set(safeL + 2, safeT + 4);

    const row1PillScale = Math.min(0.66, (usableW * 0.44) / (PILL_WIDTH * 2 + 8));
    const pillStep = PILL_WIDTH * row1PillScale + 6;
    const rightEdge = metrics.screenWidth - safeR - 8;

    this.coinGroup.scale.set(row1PillScale);
    this.coinGroup.position.set(rightEdge - PILL_WIDTH * row1PillScale, safeT + 8);
    this.livesGroup.scale.set(row1PillScale);
    this.livesGroup.position.set(rightEdge - PILL_WIDTH * row1PillScale - pillStep, safeT + 8);

    // Row 2: full-width utility bar
    const utilScale = Math.min(1.05, (usableW - 16) / 390);
    this.utilityBarGroup.scale.set(utilScale);
    this.utilityBarGroup.position.set(
      safeL + (usableW - 390 * utilScale) * 0.5,
      safeT + 46
    );

    // Row 3: Speed Boost + Force 2X + Target Peek button
    const row3Scale = Math.min(0.95, (usableW - 24) / (PILL_WIDTH * 3 + 12));
    const row3W = PILL_WIDTH * row3Scale;
    const row3Gap = 6;
    const row3TotalW = row3W * 3 + row3Gap * 2;
    const row3StartX = safeL + (usableW - row3TotalW) * 0.5;
    const row3Y = safeT + 46 + 30 * utilScale + 8;

    this.speedPill.container.scale.set(row3Scale);
    this.speedPill.baseY = row3Y;
    this.speedPill.container.position.set(row3StartX, row3Y);

    this.forcePill.container.scale.set(row3Scale);
    this.forcePill.baseY = row3Y;
    this.forcePill.container.position.set(row3StartX + row3W + row3Gap, row3Y);

    this.peekPill.visible = true;
    this.peekPill.scale.set(row3Scale);
    this.peekPill.position.set(row3StartX + (row3W + row3Gap) * 2, row3Y);

    // Bottom strip cleanly above safeB
    const bottomBase = metrics.screenHeight - safeB;
    this.promptText.style.fontSize = 11.5;
    this.promptText.style.wordWrap = true;
    this.promptText.style.wordWrapWidth = usableW - 20;
    this.promptText.style.align = 'center';
    this.promptText.position.set(safeL + usableW * 0.5, bottomBase - 46);

    this.telemetryText.style.fontSize = 12;
    this.telemetryText.position.set(safeL + usableW * 0.5, bottomBase - 27);

    this.streakText.style.fontSize = 12;
    this.streakText.anchor.set(0, 0.5);
    this.streakText.position.set(safeL + 12, bottomBase - 10);

    this.timerText.style.fontSize = 12;
    this.timerText.anchor.set(1, 0.5);
    this.timerText.position.set(metrics.screenWidth - safeR - 12, bottomBase - 10);
  }

  updateState(snap: HudSnapshot): void {
    this.levelText.text = `Level ${snap.levelNumber} / ${snap.totalLevels}`;
    if (snap.points > this.targetPoints) {
      this.scorePop = 1;
    }
    if (snap.coins > this.targetCoins) {
      this.coinPop = 1;
    }
    this.targetPoints = snap.points;
    this.targetCoins = snap.coins;
    if (this.displayedPoints === 0 && snap.points > 0) {
      this.displayedPoints = snap.points;
    }
    if (this.displayedCoins === 0 && snap.coins > 0) {
      this.displayedCoins = snap.coins;
    }

    this.pointsText.text = `Points: ${Math.round(this.displayedPoints).toLocaleString()}`;
    this.livesText.text = `Lives: ${snap.lives}`;
    this.coinsText.text = `Coin: ${Math.round(this.displayedCoins).toLocaleString()}`;

    this.currentStreak = snap.streak ?? 0;
    if (this.currentStreak >= 2) {
      this.streakText.text = `🔥 ${this.currentStreak}x FEVER!`;
      this.streakText.style.fill = 0xfbbf24;
    } else if (this.currentStreak === 1) {
      this.streakText.text = '🔥 Streak: 1x';
      this.streakText.style.fill = 0xfde047;
    } else {
      this.streakText.text = 'Streak: 0';
      this.streakText.style.fill = 0xe2e8f0;
    }

    this.heartSprite.texture = snap.lives > 0 ? this.heartFilledTex : this.heartEmptyTex;

    this.styleBoostPill(
      this.speedPill,
      snap.speedBoostActive,
      snap.coins >= SPEED_BOOST_COST,
      'Speed Boost',
      true
    );
    this.styleBoostPill(
      this.forcePill,
      snap.force2xActive,
      snap.coins >= FORCE_2X_COST,
      'Force 2X',
      false
    );

    this.muteBtn.label.text = snap.muted ? 'SFX Off' : 'SFX On';

    const totalSec = Math.max(0, Math.ceil(snap.timeLeftMs / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = String(totalSec % 60).padStart(2, '0');
    this.timerText.text = `Time Left: ${mins}:${secs}`;
    this.timerText.style.fill = totalSec <= 10 ? 0xff5a47 : 0xffffff;
  }

  /** Smoothly animates rolling odometer counters, coin pop, and streak flame pulse. */
  updateJuice(dtMs: number): void {
    this.pulseTime += dtMs * 0.005;
    const lerpRate = Math.min(1, dtMs / 140);

    if (Math.abs(this.targetPoints - this.displayedPoints) >= 0.5) {
      this.displayedPoints += (this.targetPoints - this.displayedPoints) * lerpRate;
      if (Math.abs(this.targetPoints - this.displayedPoints) < 1) {
        this.displayedPoints = this.targetPoints;
      }
      this.pointsText.text = `Points: ${Math.round(this.displayedPoints).toLocaleString()}`;
    }

    if (Math.abs(this.targetCoins - this.displayedCoins) >= 0.5) {
      this.displayedCoins += (this.targetCoins - this.displayedCoins) * lerpRate;
      if (Math.abs(this.targetCoins - this.displayedCoins) < 1) {
        this.displayedCoins = this.targetCoins;
      }
      this.coinsText.text = `Coin: ${Math.round(this.displayedCoins).toLocaleString()}`;
    }

    if (this.scorePop > 0) {
      this.scorePop = Math.max(0, this.scorePop - dtMs / 240);
      this.pointsText.scale.set(1 + Math.sin(this.scorePop * Math.PI) * 0.14);
    }
    if (this.coinPop > 0) {
      this.coinPop = Math.max(0, this.coinPop - dtMs / 240);
      this.coinsText.scale.set(1 + Math.sin(this.coinPop * Math.PI) * 0.16);
    }

    if (this.currentStreak >= 1) {
      const pulse = 1 + Math.sin(this.pulseTime * 2.2) * (this.currentStreak >= 2 ? 0.08 : 0.04);
      this.streakText.scale.set(pulse);
    } else {
      this.streakText.scale.set(1);
    }
  }

  updateTelemetry(
    aim: FlickAimState,
    roundState: 'aiming' | 'sliding' | 'won' | 'lost' | 'turning'
  ): void {
    if (roundState === 'sliding') {
      this.telemetryText.text = '(Sliding across book...)';
      this.telemetryText.style.fill = 0xfde68a;
      return;
    }
    if (roundState === 'won') {
      this.telemetryText.text = '(Illustration Hit!)';
      this.telemetryText.style.fill = 0x86efac;
      return;
    }
    if (roundState === 'lost') {
      this.telemetryText.text = '(Tap anywhere to retry)';
      this.telemetryText.style.fill = 0xff7a6b;
      return;
    }
    if (aim.isPositioning) {
      this.telemetryText.text = '(Positioning on Footer...)';
      this.telemetryText.style.fill = 0xfde047;
      return;
    }
    if (aim.isAiming && aim.power > 0.02) {
      this.telemetryText.text = `(Ready for Release)   Velocity: ${aim.velocityMps}m/s`;
      this.telemetryText.style.fill = 0xffffff;
      return;
    }
    this.telemetryText.text = '(Drag sharpener or pull back to flick)';
    this.telemetryText.style.fill = 0xf1f5f9;
  }

  private buildTopLeft(): void {
    const emblemSprite = new Sprite(this.createBrandEmblemTexture());
    emblemSprite.scale.set(0.5);
    emblemSprite.position.set(18, 6);

    const card = new Graphics();
    this.drawFrostedRect(
      card,
      130,
      14,
      196,
      46,
      10,
      FROSTED_FILL,
      FROSTED_ALPHA,
      SUBTLE_BORDER,
      SUBTLE_BORDER_ALPHA,
      1.2
    );

    this.levelText = new Text({
      text: 'Level 1 / 8',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '700',
        fill: 0xe2e8f0,
      },
    });
    this.levelText.position.set(144, 18);

    this.pointsText = new Text({
      text: 'Points: 0',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14.5,
        fontWeight: '800',
        fill: 0xffffff,
      },
    });
    this.pointsText.position.set(144, 36);

    this.topLeftGroup.addChild(emblemSprite, card, this.levelText, this.pointsText);
  }

  private buildTopCenterUtilityBar(): void {
    const barW = 390;
    const barH = 30;

    const barBg = new Graphics();
    this.drawFrostedRect(barBg, 0, 0, barW, barH, 8, FROSTED_FILL, 0.72, SUBTLE_BORDER, 0.14, 1);

    const specs: Array<{ text: string; width: number; onClick: () => void; isMute?: boolean }> = [
      { text: 'Index', width: 72, onClick: () => this.actions.onOpenIndex() },
      { text: 'Prev', width: 64, onClick: () => this.actions.onPrevLevel() },
      { text: 'Next', width: 64, onClick: () => this.actions.onNextLevel() },
      { text: 'SFX On', width: 84, onClick: () => this.actions.onToggleMute(), isMute: true },
      { text: 'Reset', width: 74, onClick: () => this.actions.onReset() },
    ];

    const dividers = new Graphics();
    let cursorX = 4;
    const buttons: UtilityButton[] = [];

    specs.forEach((spec, idx) => {
      const btn = this.createUtilityButton(cursorX, 2, spec.width, barH - 4, spec.text, spec.onClick);
      buttons.push(btn);
      if (spec.isMute) {
        this.muteBtn = btn;
      }
      cursorX += spec.width;
      if (idx < specs.length - 1) {
        const divX = cursorX + 3;
        dividers.moveTo(divX, 7).lineTo(divX, barH - 7);
        cursorX += 6;
      }
    });
    dividers.stroke({ color: 0xffffff, width: 1, alpha: 0.15 });

    this.utilityBarGroup.position.set(430, 14);
    this.utilityBarGroup.addChild(barBg, dividers, ...buttons.map((b) => b.container));
  }

  private buildTopRightStack(): void {
    this.heartFilledTex = this.createHeartTexture(true);
    this.heartEmptyTex = this.createHeartTexture(false);

    // Lives: X + glossy 3D red heart with subtle crimson arcade rim
    const livesPillBg = new Graphics();
    this.drawFrostedRect(
      livesPillBg,
      0,
      0,
      PILL_WIDTH,
      PILL_HEIGHT,
      PILL_RADIUS,
      0x1a1520,
      FROSTED_ALPHA,
      0xf43f5e,
      0.42,
      1.4
    );

    this.livesText = new Text({
      text: 'Lives: 3',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '700',
        fill: 0xffffff,
      },
    });
    this.livesText.anchor.set(1, 0.5);
    this.livesText.position.set(117, 17);

    this.heartSprite = new Sprite(this.heartFilledTex);
    this.heartSprite.anchor.set(0.5);
    this.heartSprite.scale.set(0.5);
    this.heartSprite.position.set(136, 17);

    this.livesGroup.position.set(PILL_X, 14);
    this.livesGroup.addChild(livesPillBg, this.livesText, this.heartSprite);

    // Coin: X + glossy 3D gold coin with warm gold arcade rim
    const coinPillBg = new Graphics();
    this.drawFrostedRect(
      coinPillBg,
      0,
      0,
      PILL_WIDTH,
      PILL_HEIGHT,
      PILL_RADIUS,
      0x1b1912,
      FROSTED_ALPHA,
      0xfbbf24,
      0.45,
      1.4
    );

    const coinSprite = new Sprite(this.createCoinTexture());
    coinSprite.anchor.set(0.5);
    coinSprite.scale.set(0.5);
    coinSprite.position.set(136, 17);

    this.coinsText = new Text({
      text: 'Coin: 0',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '700',
        fill: 0xffffff,
      },
    });
    this.coinsText.anchor.set(1, 0.5);
    this.coinsText.position.set(117, 17);

    this.coinGroup.position.set(PILL_X, 54);
    this.coinGroup.addChild(coinPillBg, coinSprite, this.coinsText);

    // Row 3 (y=94): Speed Boost + glossy 3D lightning bolt
    this.speedPill = this.createBoostPill(94, 'Speed Boost', true, () =>
      this.actions.onToggleSpeedBoost()
    );

    // Row 4 (y=134): Force 2X
    this.forcePill = this.createBoostPill(134, 'Force 2X', false, () =>
      this.actions.onToggleForce2x()
    );

    this.root.addChild(
      this.speedPill.container,
      this.forcePill.container
    );
  }

  private buildPeekPill(): void {
    this.peekPill = new Container();
    this.peekPill.visible = false;
    this.peekPill.eventMode = 'static';
    this.peekPill.cursor = 'pointer';
    this.peekPill.hitArea = new Rectangle(0, -4, PILL_WIDTH, PILL_HEIGHT + 8);

    this.peekBg = new Graphics();
    this.peekLabel = new Text({
      text: 'Target ▶',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13,
        fontWeight: '700',
        fill: 0xffffff,
      },
    });
    this.peekLabel.anchor.set(0.5);
    this.peekLabel.position.set(PILL_WIDTH * 0.5, PILL_HEIGHT * 0.5);
    this.peekPill.addChild(this.peekBg, this.peekLabel);

    this.peekPill.on('pointerdown', (e) => {
      e.stopPropagation();
      this.actions.onTogglePeekPage?.();
    });

    this.setPortraitPeekState(false);
    this.root.addChild(this.peekPill);
  }

  private buildBottomBar(): void {
    this.promptText = new Text({
      text: 'Hit illustrations for points. Avoid text. Drag & Position!',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 15.5,
        fontWeight: '700',
        fill: 0xf7d046,
        stroke: { color: 0x0c0f14, width: 2.6, join: 'round' },
        dropShadow: TEXT_SHADOW,
      },
    });
    this.promptText.anchor.set(0.5, 0.5);
    this.promptText.position.set(640, 676);

    this.telemetryText = new Text({
      text: '',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14.5,
        fontWeight: '700',
        fill: 0xffffff,
        stroke: { color: 0x0c0f14, width: 2.4, join: 'round' },
        dropShadow: TEXT_SHADOW,
      },
    });
    this.telemetryText.anchor.set(0.5, 0.5);
    this.telemetryText.position.set(640, 702);

    this.streakText = new Text({
      text: 'Streak: 0',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14.5,
        fontWeight: '700',
        fill: 0xffffff,
        stroke: { color: 0x0c0f14, width: 2.4, join: 'round' },
        dropShadow: TEXT_SHADOW,
      },
    });
    this.streakText.anchor.set(1, 0.5);
    this.streakText.position.set(1256, 676);

    this.timerText = new Text({
      text: 'Time Left: 1:48',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14.5,
        fontWeight: '700',
        fill: 0xffffff,
        stroke: { color: 0x0c0f14, width: 2.4, join: 'round' },
        dropShadow: TEXT_SHADOW,
      },
    });
    this.timerText.anchor.set(1, 0.5);
    this.timerText.position.set(1256, 702);

    this.root.addChild(this.promptText, this.telemetryText, this.streakText, this.timerText);
  }

  private createUtilityButton(
    x: number,
    y: number,
    width: number,
    height: number,
    text: string,
    onClick: () => void
  ): UtilityButton {
    const container = new Container();
    container.position.set(x, y);
    container.hitArea = new Rectangle(0, -6, width, height + 12);
    container.eventMode = 'static';
    container.cursor = 'pointer';

    const hoverBg = new Graphics()
      .roundRect(0, 0, width, height, 6)
      .fill({ color: 0xffffff, alpha: 0.12 });
    hoverBg.visible = false;

    const label = new Text({
      text,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 12,
        fontWeight: '600',
        fill: 0xcbd5e1,
      },
    });
    label.anchor.set(0.5);
    label.position.set(width * 0.5, height * 0.5);

    container.addChild(hoverBg, label);

    container.on('pointerover', () => {
      hoverBg.visible = true;
      label.style.fill = 0xf8fafc;
    });
    container.on('pointerout', () => {
      hoverBg.visible = false;
      label.style.fill = 0xcbd5e1;
      container.y = y;
    });
    container.on('pointerdown', (e) => {
      e.stopPropagation();
      container.y = y + 1;
      onClick();
    });
    container.on('pointerup', () => {
      container.y = y;
    });
    container.on('pointerupoutside', () => {
      container.y = y;
    });

    return { container, hoverBg, label, width, height };
  }

  private createBoostPill(
    y: number,
    text: string,
    hasBolt: boolean,
    onClick: () => void
  ): BoostPill {
    const container = new Container();
    container.position.set(PILL_X, y);
    container.hitArea = new Rectangle(0, 0, PILL_WIDTH, PILL_HEIGHT);
    container.eventMode = 'static';
    container.cursor = 'pointer';

    const bg = new Graphics();
    const label = new Text({
      text,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13,
        fontWeight: '700',
        fill: 0xffffff,
      },
    });

    if (hasBolt) {
      label.anchor.set(1, 0.5);
      label.position.set(121, PILL_HEIGHT * 0.5);
      const boltSprite = new Sprite(this.createLightningTexture());
      boltSprite.anchor.set(0.5);
      boltSprite.scale.set(0.5);
      boltSprite.position.set(137, PILL_HEIGHT * 0.5);
      container.addChild(bg, label, boltSprite);
    } else {
      label.anchor.set(0.5, 0.5);
      label.position.set(PILL_WIDTH * 0.5, PILL_HEIGHT * 0.5);
      container.addChild(bg, label);
    }

    const pill: BoostPill = { container, bg, label, baseY: y };

    container.on('pointerdown', (e) => {
      e.stopPropagation();
      container.y = pill.baseY + 1;
      onClick();
    });
    container.on('pointerup', () => {
      container.y = pill.baseY;
    });
    container.on('pointerupoutside', () => {
      container.y = pill.baseY;
    });

    return pill;
  }

  private styleBoostPill(
    pill: BoostPill,
    active: boolean,
    affordable: boolean,
    baseLabel: string,
    hasBolt: boolean
  ): void {
    pill.label.text = active ? `${baseLabel} [ON]` : baseLabel;
    if (hasBolt) {
      pill.label.style.fontSize = active ? 11.2 : 13;
      pill.label.position.set(active ? 123 : 121, PILL_HEIGHT * 0.5);
    } else {
      pill.label.style.fontSize = active ? 12.5 : 13.5;
    }

    const fillColor = active ? 0x1b4332 : FROSTED_FILL;
    const fillAlpha = active ? 0.94 : affordable ? FROSTED_ALPHA : 0.78;
    const strokeColor = active ? 0x4ade80 : affordable ? 0xfacc15 : SUBTLE_BORDER;
    const strokeAlpha = active ? 0.95 : affordable ? 0.35 : 0.14;
    const strokeWidth = active ? 2 : 1.2;

    pill.bg.clear();
    this.drawFrostedRect(
      pill.bg,
      0,
      0,
      PILL_WIDTH,
      PILL_HEIGHT,
      PILL_RADIUS,
      fillColor,
      fillAlpha,
      strokeColor,
      strokeAlpha,
      strokeWidth
    );

    pill.label.style.fill = active ? 0xecfdf5 : affordable ? 0xffffff : 0x94a3b8;
  }

  private drawFrostedRect(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fillColor: number,
    fillAlpha: number,
    strokeColor: number,
    strokeAlpha: number,
    strokeWidth: number
  ): void {
    g.roundRect(x, y + 2, w, h, r)
      .fill({ color: 0x090b10, alpha: 0.3 })
      .roundRect(x, y, w, h, r)
      .fill({ color: fillColor, alpha: fillAlpha })
      .roundRect(x + 1, y + 1, w - 2, h * 0.45, Math.max(2, r - 1))
      .fill({ color: 0xffffff, alpha: 0.045 })
      .roundRect(x, y, w, h, r)
      .stroke({ color: strokeColor, alpha: strokeAlpha, width: strokeWidth })
      .moveTo(x + r, y + 1.2)
      .lineTo(x + w - r, y + 1.2)
      .stroke({ color: 0xffffff, alpha: 0.15, width: 1 });
  }

  private createBrandEmblemTexture(): Texture {
    const w = 220;
    const h = 114;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawPlayfulWord = (
      word: string,
      x: number,
      y: number,
      font: string,
      topColor: string,
      midColor: string,
      botColor: string
    ) => {
      ctx.save();
      ctx.font = font;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;

      ctx.lineWidth = 9;
      ctx.strokeStyle = '#11161f';
      ctx.strokeText(word, x, y);

      ctx.shadowColor = 'transparent';
      const grad = ctx.createLinearGradient(0, y, 0, y + 40);
      grad.addColorStop(0, topColor);
      grad.addColorStop(0.55, midColor);
      grad.addColorStop(1, botColor);
      ctx.fillStyle = grad;
      ctx.fillText(word, x, y);

      // Subtle glossy upper catchlight
      ctx.globalCompositeOperation = 'source-atop';
      const sheen = ctx.createLinearGradient(0, y, 0, y + 18);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, y, w, 18);
      ctx.restore();
    };

    const wordFont = '900 42px "Trebuchet MS", "Segoe UI", sans-serif';
    drawPlayfulWord('Sharpner', w * 0.5, 8, wordFont, '#ffe675', '#ffd147', '#f59e0b');
    drawPlayfulWord('Flick', w * 0.5, 52, wordFont, '#a6e1ff', '#6ec6ff', '#2596be');

    return Texture.from(canvas);
  }

  private createHeartTexture(filled: boolean): Texture {
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = 24;
    const cy = 24;

    const traceHeart = () => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + 16);
      ctx.bezierCurveTo(cx - 22, cy + 2, cx - 22, cy - 16, cx - 10, cy - 16);
      ctx.bezierCurveTo(cx - 3, cy - 16, cx, cy - 10, cx, cy - 8);
      ctx.bezierCurveTo(cx, cy - 10, cx + 3, cy - 16, cx + 10, cy - 16);
      ctx.bezierCurveTo(cx + 22, cy - 16, cx + 22, cy + 2, cx, cy + 16);
      ctx.closePath();
    };

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    traceHeart();
    if (filled) {
      const grad = ctx.createRadialGradient(cx - 6, cy - 8, 2, cx, cy, 20);
      grad.addColorStop(0, '#ff8585');
      grad.addColorStop(0.45, '#ef4444');
      grad.addColorStop(1, '#991b1b');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#7f1d1d';
      ctx.stroke();

      // Glossy specular bubble on upper-left lobe
      ctx.beginPath();
      ctx.ellipse(cx - 8, cy - 8, 4.2, 2.4, -0.55, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 235, 235, 0.85)';
      ctx.fill();
    } else {
      const grad = ctx.createLinearGradient(0, cy - 16, 0, cy + 16);
      grad.addColorStop(0, 'rgba(75, 85, 99, 0.55)');
      grad.addColorStop(1, 'rgba(31, 41, 55, 0.65)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#6b7280';
      ctx.stroke();
    }
    ctx.restore();

    return Texture.from(canvas);
  }

  private createCoinTexture(): Texture {
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = 24;
    const cy = 24;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    const rimGrad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, 19);
    rimGrad.addColorStop(0, '#fef08a');
    rimGrad.addColorStop(0.5, '#fbbf24');
    rimGrad.addColorStop(0.88, '#d97706');
    rimGrad.addColorStop(1, '#92400e');

    ctx.beginPath();
    ctx.arc(cx, cy, 18.5, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#78350f';
    ctx.stroke();

    // Inner embossed face
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
    ctx.stroke();

    // Center diamond star
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7.5);
    ctx.lineTo(cx + 5, cy);
    ctx.lineTo(cx, cy + 7.5);
    ctx.lineTo(cx - 5, cy);
    ctx.closePath();
    ctx.fillStyle = '#fef3c7';
    ctx.fill();

    // Glossy top arc glint
    ctx.beginPath();
    ctx.ellipse(cx - 5, cy - 9, 6, 2.5, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
    ctx.restore();

    return Texture.from(canvas);
  }

  private createLightningTexture(): Texture {
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = 24;
    const cy = 24;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - 18);
    ctx.lineTo(cx - 12, cy + 2);
    ctx.lineTo(cx - 1, cy + 2);
    ctx.lineTo(cx - 4, cy + 18);
    ctx.lineTo(cx + 12, cy - 2);
    ctx.lineTo(cx + 1, cy - 2);
    ctx.closePath();

    const grad = ctx.createLinearGradient(cx - 8, cy - 18, cx + 8, cy + 18);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.45, '#facc15');
    grad.addColorStop(1, '#ca8a04');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#78350f';
    ctx.stroke();

    // Inner bright bevel
    ctx.beginPath();
    ctx.moveTo(cx + 1.5, cy - 13);
    ctx.lineTo(cx - 7, cy);
    ctx.lineTo(cx - 1, cy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
    ctx.restore();

    return Texture.from(canvas);
  }
}
