import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { FlickAimState } from '../input/FlickController';

export const SPEED_BOOST_COST = 50;
export const FORCE_2X_COST = 75;

const PILL_WIDTH = 156;
const PILL_HEIGHT = 34;
const PILL_RADIUS = 10;
const PILL_X = 1100;

const FROSTED_FILL = 0x1b1e24;
const FROSTED_ALPHA = 0.88;
const SUBTLE_BORDER = 0xffffff;
const SUBTLE_BORDER_ALPHA = 0.16;

const TEXT_SHADOW = {
  color: 0x000000,
  alpha: 0.85,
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
 * - Top-Left: Two-line Sharpner / Flick emblem + frosted Level/Points card
 * - Top-Center: Compact muted utility bar (Index | Prev | Next | SFX | Reset)
 * - Top-Right: 4 vertical frosted pills (Lives, Coin, Speed Boost, Force 2X)
 * - Bottom Strip: Open-desk prompt, live status/velocity telemetry, Streak & Time Left
 */
export class HudOverlay {
  readonly root = new Container();

  private levelText!: Text;
  private pointsText!: Text;
  private livesText!: Text;
  private heartGfx = new Graphics();
  private coinsText!: Text;

  private speedPill!: BoostPill;
  private forcePill!: BoostPill;
  private muteBtn!: UtilityButton;

  private promptText!: Text;
  private telemetryText!: Text;
  private streakText!: Text;
  private timerText!: Text;

  constructor(private readonly actions: HudActions) {
    this.buildTopLeft();
    this.buildTopCenterUtilityBar();
    this.buildTopRightStack();
    this.buildBottomBar();
  }

  updateState(snap: HudSnapshot): void {
    this.levelText.text = `Level ${snap.levelNumber} / ${snap.totalLevels}`;
    this.pointsText.text = `Points: ${snap.points.toLocaleString()}`;
    this.livesText.text = `Lives: ${snap.lives}`;
    this.coinsText.text = `Coin: ${snap.coins.toLocaleString()}`;
    this.streakText.text = `Streak: ${snap.streak ?? 0}`;

    this.drawHeart(this.heartGfx, 1236, 31, snap.lives > 0);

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
    this.timerText.style.fill = totalSec <= 10 ? 0xff5a47 : 0xf8fafc;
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
      this.telemetryText.style.fill = 0xf8fafc;
      return;
    }
    this.telemetryText.text = '(Drag sharpener or pull back to flick)';
    this.telemetryText.style.fill = 0xd1d5db;
  }

  private buildTopLeft(): void {
    const emblemTop = new Text({
      text: 'Sharpner',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 21,
        fontWeight: '900',
        fill: 0xf7ca36,
        stroke: { color: 0x10141c, width: 4.5, join: 'round' },
        dropShadow: TEXT_SHADOW,
      },
    });
    emblemTop.position.set(24, 10);

    const emblemBottom = new Text({
      text: 'Flick',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 21,
        fontWeight: '900',
        fill: 0x63b3ed,
        stroke: { color: 0x10141c, width: 4.5, join: 'round' },
        dropShadow: TEXT_SHADOW,
      },
    });
    emblemBottom.anchor.set(0.5, 0);
    emblemBottom.position.set(70, 32);

    const card = new Graphics();
    this.drawFrostedRect(card, 130, 14, 196, 46, 10, FROSTED_FILL, FROSTED_ALPHA, SUBTLE_BORDER, SUBTLE_BORDER_ALPHA, 1.2);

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
        fill: 0xf8fafc,
      },
    });
    this.pointsText.position.set(144, 36);

    this.root.addChild(emblemTop, emblemBottom, card, this.levelText, this.pointsText);
  }

  private buildTopCenterUtilityBar(): void {
    // Centered cleanly inside x=370..880 (center 625) at y=14, height=30
    const barX = 430;
    const barY = 14;
    const barW = 390;
    const barH = 30;

    const barBg = new Graphics();
    this.drawFrostedRect(barBg, barX, barY, barW, barH, 8, FROSTED_FILL, 0.78, SUBTLE_BORDER, 0.14, 1);

    const specs: Array<{ text: string; width: number; onClick: () => void; isMute?: boolean }> = [
      { text: 'Index', width: 72, onClick: () => this.actions.onOpenIndex() },
      { text: 'Prev', width: 64, onClick: () => this.actions.onPrevLevel() },
      { text: 'Next', width: 64, onClick: () => this.actions.onNextLevel() },
      { text: 'SFX On', width: 84, onClick: () => this.actions.onToggleMute(), isMute: true },
      { text: 'Reset', width: 74, onClick: () => this.actions.onReset() },
    ];

    const dividers = new Graphics();
    let cursorX = barX + 4;
    const buttons: UtilityButton[] = [];

    specs.forEach((spec, idx) => {
      const btn = this.createUtilityButton(cursorX, barY + 2, spec.width, barH - 4, spec.text, spec.onClick);
      buttons.push(btn);
      if (spec.isMute) {
        this.muteBtn = btn;
      }
      cursorX += spec.width;
      if (idx < specs.length - 1) {
        const divX = cursorX + 3;
        dividers.moveTo(divX, barY + 7).lineTo(divX, barY + barH - 7);
        cursorX += 6;
      }
    });
    dividers.stroke({ color: 0xffffff, width: 1, alpha: 0.15 });

    this.root.addChild(barBg, dividers, ...buttons.map((b) => b.container));
  }

  private buildTopRightStack(): void {
    // Row 1 (y=14): Lives: X + vector red heart
    const livesPillBg = new Graphics();
    this.drawFrostedRect(livesPillBg, PILL_X, 14, PILL_WIDTH, PILL_HEIGHT, PILL_RADIUS, FROSTED_FILL, FROSTED_ALPHA, SUBTLE_BORDER, SUBTLE_BORDER_ALPHA, 1.2);

    this.livesText = new Text({
      text: 'Lives: 3',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '700',
        fill: 0xf8fafc,
      },
    });
    this.livesText.anchor.set(1, 0.5);
    this.livesText.position.set(1217, 31);

    // Row 2 (y=54): Coin: X + vector gold coin
    const coinPillBg = new Graphics();
    this.drawFrostedRect(coinPillBg, PILL_X, 54, PILL_WIDTH, PILL_HEIGHT, PILL_RADIUS, FROSTED_FILL, FROSTED_ALPHA, SUBTLE_BORDER, SUBTLE_BORDER_ALPHA, 1.2);
    this.drawCoin(coinPillBg, 1236, 71);

    this.coinsText = new Text({
      text: 'Coin: 0',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '700',
        fill: 0xf8fafc,
      },
    });
    this.coinsText.anchor.set(1, 0.5);
    this.coinsText.position.set(1217, 71);

    // Row 3 (y=94): Speed Boost + vector lightning bolt
    this.speedPill = this.createBoostPill(94, 'Speed Boost', true, () =>
      this.actions.onToggleSpeedBoost()
    );

    // Row 4 (y=134): Force 2X
    this.forcePill = this.createBoostPill(134, 'Force 2X', false, () =>
      this.actions.onToggleForce2x()
    );

    this.root.addChild(
      livesPillBg,
      this.livesText,
      this.heartGfx,
      coinPillBg,
      this.coinsText,
      this.speedPill.container,
      this.forcePill.container
    );
  }

  private buildBottomBar(): void {
    this.promptText = new Text({
      text: 'Hit illustrations for points. Avoid text. Drag & Position!',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 15.5,
        fontWeight: '700',
        fill: 0xf5d142,
        dropShadow: TEXT_SHADOW,
      },
    });
    this.promptText.anchor.set(0.5, 0.5);
    this.promptText.position.set(640, 678);

    this.telemetryText = new Text({
      text: '',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14.5,
        fontWeight: '600',
        fill: 0xf8fafc,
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
        fill: 0xf8fafc,
        dropShadow: TEXT_SHADOW,
      },
    });
    this.streakText.anchor.set(1, 0.5);
    this.streakText.position.set(1256, 678);

    this.timerText = new Text({
      text: 'Time Left: 1:48',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14.5,
        fontWeight: '700',
        fill: 0xf8fafc,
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
    container.hitArea = new Rectangle(0, 0, width, height);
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
        fill: 0xf8fafc,
      },
    });

    if (hasBolt) {
      label.anchor.set(1, 0.5);
      label.position.set(121, PILL_HEIGHT * 0.5);
      const bolt = new Graphics();
      this.drawLightningBolt(bolt, 137, PILL_HEIGHT * 0.5);
      container.addChild(bg, label, bolt);
    } else {
      label.anchor.set(0.5, 0.5);
      label.position.set(PILL_WIDTH * 0.5, PILL_HEIGHT * 0.5);
      container.addChild(bg, label);
    }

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

    return { container, bg, label, baseY: y };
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
    const strokeAlpha = active ? 0.95 : affordable ? 0.35 : 0.12;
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

    pill.label.style.fill = active ? 0xecfdf5 : affordable ? 0xf8fafc : 0x94a3b8;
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
    g.roundRect(x, y, w, h, r)
      .fill({ color: fillColor, alpha: fillAlpha })
      .roundRect(x, y, w, h, r)
      .stroke({ color: strokeColor, alpha: strokeAlpha, width: strokeWidth })
      .moveTo(x + r, y + 1.2)
      .lineTo(x + w - r, y + 1.2)
      .stroke({ color: 0xffffff, alpha: 0.08, width: 1 });
  }

  private drawHeart(g: Graphics, cx: number, cy: number, filled: boolean): void {
    g.clear();
    const traceHeart = () => {
      g.moveTo(cx, cy + 8)
        .bezierCurveTo(cx - 11, cy + 1, cx - 11, cy - 8, cx - 5, cy - 8)
        .bezierCurveTo(cx - 1.5, cy - 8, cx, cy - 5, cx, cy - 4)
        .bezierCurveTo(cx, cy - 5, cx + 1.5, cy - 8, cx + 5, cy - 8)
        .bezierCurveTo(cx + 11, cy - 8, cx + 11, cy + 1, cx, cy + 8)
        .closePath();
    };

    if (filled) {
      traceHeart();
      g.fill({ color: 0xef4444 });
      traceHeart();
      g.stroke({ color: 0x991b1b, width: 1.2 });
      g.circle(cx - 4, cy - 4, 1.8).fill({ color: 0xfca5a5, alpha: 0.85 });
    } else {
      traceHeart();
      g.fill({ color: 0x374151, alpha: 0.45 });
      traceHeart();
      g.stroke({ color: 0x6b7280, width: 1.2 });
    }
  }

  private drawCoin(g: Graphics, cx: number, cy: number): void {
    g.circle(cx, cy, 9.5)
      .fill({ color: 0xf59e0b })
      .circle(cx, cy, 9.5)
      .stroke({ color: 0x92400e, width: 1.3 })
      .circle(cx, cy, 6.5)
      .stroke({ color: 0xfde68a, width: 1, alpha: 0.85 })
      .moveTo(cx, cy - 3.6)
      .lineTo(cx + 2.4, cy)
      .lineTo(cx, cy + 3.6)
      .lineTo(cx - 2.4, cy)
      .closePath()
      .fill({ color: 0xfef3c7, alpha: 0.9 });
  }

  private drawLightningBolt(g: Graphics, cx: number, cy: number): void {
    const pts = [
      cx + 1, cy - 9,
      cx - 6, cy + 1,
      cx - 0.5, cy + 1,
      cx - 2, cy + 9,
      cx + 6, cy - 1,
      cx + 0.5, cy - 1,
    ];
    g.poly(pts)
      .fill({ color: 0xfacc15 })
      .poly(pts)
      .stroke({ color: 0x92400e, width: 1.1 });
  }
}
