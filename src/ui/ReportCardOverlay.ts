import { Container, Graphics, Text } from 'pixi.js';
import type { ViewportMetrics } from '../core/ViewportManager';

export interface ReportCardStats {
  totalStars: number;
  maxStars: number;
  collectedClips: number;
  totalClips: number;
  bestStreak: number;
  totalPoints: number;
  coins: number;
}

/**
 * Tactile school report-card overlay shown upon completing the final notebook page.
 */
export class ReportCardOverlay {
  readonly root = new Container();
  private scrim = new Graphics();
  private card = new Container();
  private gradeText!: Text;
  private statsText!: Text;

  constructor(
    private readonly onReplayBook: () => void,
    private readonly onOpenIndex: () => void
  ) {
    this.root.visible = false;
    this.root.addChild(this.scrim, this.card);
    this.buildCard();
  }

  isOpen(): boolean {
    return this.root.visible;
  }

  open(stats: ReportCardStats): void {
    const ratio = stats.maxStars > 0 ? stats.totalStars / stats.maxStars : 0;
    const grade =
      ratio >= 0.92 && stats.collectedClips >= stats.totalClips
        ? 'A+'
        : ratio >= 0.8
          ? 'A'
          : ratio >= 0.65
            ? 'B+'
            : 'PASS';

    this.gradeText.text = grade;
    this.statsText.text =
      `TOTAL POINTS  : ${stats.totalPoints.toLocaleString()}\n` +
      `TOTAL STARS   : ${stats.totalStars} / ${stats.maxStars}\n` +
      `BRASS CLIPS   : ${stats.collectedClips} / ${stats.totalClips}\n` +
      `COINS BANKED  : ${stats.coins}\n` +
      `BEST STREAK   : ${stats.bestStreak}`;

    this.root.visible = true;
  }

  close(): void {
    this.root.visible = false;
  }

  layout(metrics: ViewportMetrics): void {
    this.scrim
      .clear()
      .rect(0, 0, metrics.screenWidth, metrics.screenHeight)
      .fill({ color: 0x1a120d, alpha: 0.62 });

    if (!metrics.isCompactMobile) {
      this.card.position.set(
        metrics.offsetX + 640 * metrics.scale,
        metrics.offsetY + 360 * metrics.scale
      );
      this.card.scale.set(metrics.scale);
      return;
    }

    const usableW = Math.max(240, metrics.screenWidth - metrics.safeArea.left - metrics.safeArea.right);
    const usableH = Math.max(240, metrics.screenHeight - metrics.safeArea.top - metrics.safeArea.bottom);
    const fitScale = Math.min(1.08, (usableW - 24) / 530, (usableH - 24) / 376);
    this.card.scale.set(Math.max(0.5, fitScale));
    this.card.position.set(
      metrics.safeArea.left + usableW * 0.5,
      metrics.safeArea.top + usableH * 0.5
    );
  }

  private buildCard(): void {
    this.scrim.rect(0, 0, 1280, 720).fill({ color: 0x1a120d, alpha: 0.62 });
    this.scrim.eventMode = 'static';
    this.scrim.on('pointerdown', (e) => e.stopPropagation());

    this.card.position.set(640, 360);

    const w = 530;
    const h = 376;
    const hw = w * 0.5;
    const hh = h * 0.5;

    const sheet = new Graphics()
      .roundRect(-hw + 6, -hh + 8, w, h, 8)
      .fill({ color: 0x1a120d, alpha: 0.35 })
      .roundRect(-hw, -hh, w, h, 8)
      .fill({ color: 0xf8f1e2 })
      .roundRect(-hw, -hh, w, h, 8)
      .stroke({ color: 0x6f614f, width: 2 })
      .moveTo(-hw + 28, -hh + 66)
      .lineTo(hw - 28, -hh + 66)
      .stroke({ color: 0xc9645e, width: 1.5, alpha: 0.7 });

    // Ruled rows inside report card
    for (let i = 0; i < 5; i++) {
      const ly = -hh + 114 + i * 34;
      sheet
        .moveTo(-hw + 28, ly)
        .lineTo(hw - 140, ly)
        .stroke({ color: 0x8fb0d4, width: 1, alpha: 0.55 });
    }

    // Inked grade stamp box on the right
    sheet
      .roundRect(hw - 122, -hh + 96, 92, 92, 8)
      .stroke({ color: 0x2f6f4e, width: 2.5 });

    const header = new Text({
      text: 'NOTEBOOK REPORT CARD',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 21,
        fontWeight: '700',
        fill: 0x354052,
        letterSpacing: 1,
      },
    });
    header.anchor.set(0.5);
    header.position.set(0, -hh + 36);

    const gradeCaption = new Text({
      text: 'FINAL GRADE',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 10,
        fontWeight: '700',
        fill: 0x2f6f4e,
      },
    });
    gradeCaption.anchor.set(0.5);
    gradeCaption.position.set(hw - 76, -hh + 112);

    this.gradeText = new Text({
      text: 'A+',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 38,
        fontWeight: '700',
        fill: 0x2f6f4e,
      },
    });
    this.gradeText.anchor.set(0.5);
    this.gradeText.position.set(hw - 76, -hh + 152);

    this.statsText = new Text({
      text: '',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 14,
        fontWeight: '700',
        fill: 0x454f5e,
        lineHeight: 34,
      },
    });
    this.statsText.position.set(-hw + 32, -hh + 84);

    const replayBtn = this.makeActionButton(-116, hh - 48, 196, 40, 'REPLAY FROM CH. 1', 0x2c567a, () => {
      this.close();
      this.onReplayBook();
    });
    const indexBtn = this.makeActionButton(116, hh - 48, 196, 40, 'OPEN INDEX', 0x5c4a3a, () => {
      this.close();
      this.onOpenIndex();
    });

    this.card.addChild(sheet, header, gradeCaption, this.gradeText, this.statsText, replayBtn, indexBtn);
  }

  private makeActionButton(
    cx: number,
    cy: number,
    width: number,
    height: number,
    label: string,
    fillColor: number,
    onClick: () => void
  ): Container {
    const btn = new Container();
    btn.position.set(cx, cy);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const bg = new Graphics()
      .roundRect(-width * 0.5, -height * 0.5, width, height, 6)
      .fill({ color: fillColor });
    const txt = new Text({
      text: label,
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 13,
        fontWeight: '700',
        fill: 0xfbf6ea,
      },
    });
    txt.anchor.set(0.5);
    btn.addChild(bg, txt);

    btn.on('pointerdown', (e) => {
      e.stopPropagation();
      onClick();
    });
    return btn;
  }
}
