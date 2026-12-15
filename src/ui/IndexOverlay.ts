import { Container, Graphics, Text } from 'pixi.js';
import type { ViewportMetrics } from '../core/ViewportManager';
import { BOOK_LEVELS } from '../levels/levels';
import { BOOK_BOUNDS } from '../physics/BookSurfaceModel';

export interface IndexProgressSnapshot {
  currentLevelIndex: number;
  bestStarsByLevel: Record<number, number>;
  collectedClips: number[];
  bestStreak: number;
  totalPoints: number;
  coins: number;
}

/**
 * Responsive editorial Table of Contents overlay styled like a real notebook index.
 * Renders as a two-page desktop spread or a compact single/two-column touch-friendly sheet on mobile.
 */
export class IndexOverlay {
  readonly root = new Container();
  private backdrop = new Graphics();
  private sheetContainer = new Container();
  private cardBg = new Graphics();
  private heading!: Text;
  private summaryText!: Text;
  private closeBtn = new Container();
  private rowsContainer = new Container();

  private lastSnapshot: IndexProgressSnapshot | null = null;
  private lastMetrics: ViewportMetrics | null = null;

  constructor(
    private readonly onSelectLevel: (index: number) => void,
    private readonly onClose: () => void
  ) {
    this.root.visible = false;
    this.root.addChild(this.backdrop, this.sheetContainer);
    this.buildShell();
  }

  isOpen(): boolean {
    return this.root.visible;
  }

  open(snapshot: IndexProgressSnapshot): void {
    this.lastSnapshot = snapshot;
    this.rebuildRows(snapshot);
    this.root.visible = true;
  }

  close(): void {
    this.root.visible = false;
  }

  layout(metrics: ViewportMetrics): void {
    this.lastMetrics = metrics;

    this.backdrop
      .clear()
      .rect(0, 0, metrics.screenWidth, metrics.screenHeight)
      .fill({ color: 0x1a120d, alpha: 0.6 });

    if (!metrics.isCompactMobile) {
      this.sheetContainer.scale.set(metrics.scale);
      this.sheetContainer.position.set(metrics.offsetX, metrics.offsetY);
    } else {
      this.sheetContainer.scale.set(1);
      this.sheetContainer.position.set(0, 0);
    }

    if (this.lastSnapshot) {
      this.rebuildRows(this.lastSnapshot);
    }
  }

  private buildShell(): void {
    this.backdrop.eventMode = 'static';
    this.backdrop.on('pointerdown', (e) => {
      e.stopPropagation();
      this.onClose();
    });

    this.cardBg.eventMode = 'static';
    this.cardBg.on('pointerdown', (e) => e.stopPropagation());
    this.sheetContainer.addChild(this.cardBg);

    this.heading = new Text({
      text: 'TABLE OF CONTENTS',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 20,
        fontWeight: '700',
        fill: 0x354052,
        letterSpacing: 1.2,
      },
    });

    this.summaryText = new Text({
      text: '',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 11,
        fontWeight: '700',
        fill: 0x5d564b,
      },
    });

    this.closeBtn.eventMode = 'static';
    this.closeBtn.cursor = 'pointer';
    const closeBg = new Graphics()
      .roundRect(0, 0, 74, 34, 6)
      .fill({ color: 0xb84a32 })
      .roundRect(0, 0, 74, 34, 6)
      .stroke({ color: 0x833120, width: 1.2 });
    const closeLbl = new Text({
      text: 'CLOSE',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 12,
        fontWeight: '700',
        fill: 0xfbf6ea,
      },
    });
    closeLbl.anchor.set(0.5);
    closeLbl.position.set(37, 17);
    this.closeBtn.addChild(closeBg, closeLbl);
    this.closeBtn.on('pointerdown', (e) => {
      e.stopPropagation();
      this.onClose();
    });

    this.sheetContainer.addChild(this.heading, this.summaryText, this.closeBtn, this.rowsContainer);
  }

  private rebuildRows(snapshot: IndexProgressSnapshot): void {
    this.rowsContainer.removeChildren().forEach((c) => c.destroy({ children: true }));

    const totalStars = BOOK_LEVELS.reduce(
      (sum, lvl) => sum + (snapshot.bestStarsByLevel[lvl.id] ?? 0),
      0
    );
    const maxStars = BOOK_LEVELS.length * 3;
    this.summaryText.text = `PTS: ${snapshot.totalPoints.toLocaleString()} | COINS: ${snapshot.coins} | STARS: ${totalStars}/${maxStars} | STREAK: ${snapshot.bestStreak}`;

    const metrics = this.lastMetrics;
    const isCompact = Boolean(metrics?.isCompactMobile);

    if (!isCompact || !metrics) {
      this.layoutDesktopSheet(snapshot);
    } else {
      this.layoutMobileSheet(snapshot, metrics);
    }
  }

  private layoutDesktopSheet(snapshot: IndexProgressSnapshot): void {
    const { x, y, width, height, spineX } = BOOK_BOUNDS;
    const halfW = width * 0.5;

    this.cardBg
      .clear()
      .roundRect(x + 26, y + 18, width - 52, height - 36, 8)
      .fill({ color: 0x1b120d, alpha: 0.35 })
      .roundRect(x + 20, y + 12, halfW - 20, height - 24, 6)
      .fill({ color: 0xf6efe1 })
      .roundRect(spineX, y + 12, halfW - 20, height - 24, 6)
      .fill({ color: 0xf9f3e7 })
      .roundRect(x + 20, y + 12, width - 40, height - 24, 6)
      .stroke({ color: 0x7b6d5b, width: 1.6 })
      .moveTo(spineX, y + 12)
      .lineTo(spineX, y + height - 12)
      .stroke({ color: 0x8d7f6c, width: 1.4, alpha: 0.7 });

    this.heading.style.fontSize = 20;
    this.heading.position.set(x + 52, y + 36);
    this.summaryText.style.fontSize = 11;
    this.summaryText.position.set(spineX + 18, y + 40);
    this.closeBtn.position.set(x + width - 118, y + 30);

    const colWidth = width * 0.5 - 86;

    BOOK_LEVELS.forEach((lvl, idx) => {
      const isRightCol = idx >= 4;
      const rowInCol = idx % 4;
      const rx = isRightCol ? spineX + 34 : x + 52;
      const ry = y + 92 + rowInCol * 112;
      this.addChapterRow(lvl, idx, rx, ry, colWidth, 94, snapshot, false);
    });
  }

  private layoutMobileSheet(snapshot: IndexProgressSnapshot, metrics: ViewportMetrics): void {
    const usableW = Math.max(300, metrics.screenWidth - metrics.safeArea.left - metrics.safeArea.right);
    const usableH = Math.max(300, metrics.screenHeight - metrics.safeArea.top - metrics.safeArea.bottom);

    const sheetW = Math.min(720, usableW - 20);
    const sheetH = Math.min(620, usableH - 20);
    const sx = metrics.safeArea.left + (usableW - sheetW) * 0.5;
    const sy = metrics.safeArea.top + (usableH - sheetH) * 0.5;

    this.cardBg
      .clear()
      .roundRect(sx + 4, sy + 6, sheetW, sheetH, 10)
      .fill({ color: 0x1b120d, alpha: 0.4 })
      .roundRect(sx, sy, sheetW, sheetH, 10)
      .fill({ color: 0xf8f1e2 })
      .roundRect(sx, sy, sheetW, sheetH, 10)
      .stroke({ color: 0x7b6d5b, width: 1.6 });

    const twoCol = sheetW >= 540;
    this.heading.style.fontSize = twoCol ? 17 : 15;
    this.heading.position.set(sx + 16, sy + 14);
    this.summaryText.style.fontSize = twoCol ? 10.5 : 9.5;
    this.summaryText.position.set(sx + 16, sy + 36);
    this.closeBtn.position.set(sx + sheetW - 88, sy + 12);

    const topOffset = 62;
    const padX = 14;
    const gap = 8;

    if (twoCol) {
      const colW = (sheetW - padX * 2 - gap) * 0.5;
      const rowH = Math.max(48, Math.floor((sheetH - topOffset - 14 - gap * 3) / 4));
      BOOK_LEVELS.forEach((lvl, idx) => {
        const col = idx >= 4 ? 1 : 0;
        const row = idx % 4;
        const rx = sx + padX + col * (colW + gap);
        const ry = sy + topOffset + row * (rowH + gap);
        this.addChapterRow(lvl, idx, rx, ry, colW, rowH, snapshot, true);
      });
    } else {
      const colW = sheetW - padX * 2;
      const rowH = Math.max(42, Math.floor((sheetH - topOffset - 12 - gap * 7) / 8));
      BOOK_LEVELS.forEach((lvl, idx) => {
        const rx = sx + padX;
        const ry = sy + topOffset + idx * (rowH + gap);
        this.addChapterRow(lvl, idx, rx, ry, colW, rowH, snapshot, true);
      });
    }
  }

  private addChapterRow(
    lvl: (typeof BOOK_LEVELS)[number],
    idx: number,
    rx: number,
    ry: number,
    colWidth: number,
    rowHeight: number,
    snapshot: IndexProgressSnapshot,
    compact: boolean
  ): void {
    const stars = snapshot.bestStarsByLevel[lvl.id] ?? 0;
    const hasClip = snapshot.collectedClips.includes(lvl.id);
    const isCurrent = idx === snapshot.currentLevelIndex;

    const row = new Container();
    row.position.set(rx, ry);
    row.eventMode = 'static';
    row.cursor = 'pointer';

    const bg = new Graphics()
      .roundRect(0, 0, colWidth, rowHeight, 6)
      .fill({ color: isCurrent ? 0xefe5d0 : 0xfbf7ee })
      .roundRect(0, 0, colWidth, rowHeight, 6)
      .stroke({
        color: isCurrent ? 0x2c567a : 0xc6baa5,
        width: isCurrent ? 2 : 1.2,
      });
    row.addChild(bg);

    const badgeSize = compact ? Math.min(34, rowHeight - 12) : 42;
    const badgeY = compact ? (rowHeight - badgeSize) * 0.5 : 16;
    const numBadge = new Graphics()
      .roundRect(10, badgeY, badgeSize, badgeSize, 5)
      .fill({ color: stars > 0 ? 0x2f6f4e : 0x455060 });
    const numText = new Text({
      text: String(lvl.id).padStart(2, '0'),
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: compact ? 13 : 16,
        fontWeight: '700',
        fill: 0xfbf6ea,
      },
    });
    numText.anchor.set(0.5);
    numText.position.set(10 + badgeSize * 0.5, badgeY + badgeSize * 0.5);
    row.addChild(numBadge, numText);

    const textX = 10 + badgeSize + 10;
    const title = new Text({
      text: lvl.subjectTitle.replace(/^CH\.\s*\d+\s*\|\s*/, ''),
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: compact ? 13 : 15,
        fontWeight: '700',
        fill: 0x354052,
      },
    });
    title.position.set(textX, compact ? 7 : 16);

    const meta = new Text({
      text: `Pages ${lvl.pageNumberLeft}-${lvl.pageNumberLeft + 1}  •  ${lvl.theme.toUpperCase()}`,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: compact ? 10.5 : 12,
        fill: 0x6d6457,
      },
    });
    meta.position.set(textX, compact ? Math.min(25, rowHeight * 0.5) : 40);

    const starsGfx = new Graphics();
    const starY = compact ? rowHeight * 0.5 : 72;
    const starStartX = compact ? colWidth - 110 : 80;
    const starStep = compact ? 16 : 22;
    for (let s = 0; s < 3; s++) {
      this.drawVectorStar(starsGfx, starStartX + s * starStep, starY, compact ? 5.5 : 7.5, s < stars);
    }

    if (lvl.paperclip) {
      const clipX = compact ? colWidth - 62 : 160;
      const clipY = compact ? starY - 6 : 65;
      starsGfx
        .roundRect(clipX, clipY, 20, 11, 5.5)
        .stroke({ color: hasClip ? 0xc89b3c : 0xb5aa97, width: 2 })
        .roundRect(clipX + 4, clipY + 3, 12, 5, 2.5)
        .stroke({ color: hasClip ? 0xe6c36c : 0xc5bba8, width: 1.4 });
    }

    const actionLabel = new Text({
      text: isCurrent ? 'ACTIVE' : stars > 0 ? 'REPLAY' : 'OPEN',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: compact ? 10 : 11,
        fontWeight: '700',
        fill: isCurrent ? 0x2c567a : 0x6d6457,
      },
    });
    actionLabel.anchor.set(1, 0.5);
    actionLabel.position.set(colWidth - 10, rowHeight * 0.5);

    row.addChild(title, meta, starsGfx, actionLabel);

    row.on('pointerdown', (e) => {
      e.stopPropagation();
      this.onSelectLevel(idx);
    });

    this.rowsContainer.addChild(row);
  }

  private drawVectorStar(g: Graphics, cx: number, cy: number, outerR: number, filled: boolean): void {
    const innerR = outerR * 0.46;
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
      pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    if (filled) {
      g.poly(pts).fill({ color: 0xc98b2b }).poly(pts).stroke({ color: 0x8f5f16, width: 1 });
    } else {
      g.poly(pts).stroke({ color: 0xb9ae9c, width: 1.3 });
    }
  }
}
