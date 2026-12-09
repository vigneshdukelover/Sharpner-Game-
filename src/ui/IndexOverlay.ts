import { Container, Graphics, Text } from 'pixi.js';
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
 * Two-page editorial Table of Contents overlay styled like a real notebook index.
 * Lets players inspect star ratings, brass clip collectibles, and jump to any chapter.
 */
export class IndexOverlay {
  readonly root = new Container();
  private backdrop = new Graphics();
  private sheetContainer = new Container();
  private rowsContainer = new Container();
  private summaryText!: Text;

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
    this.rebuildRows(snapshot);
    this.root.visible = true;
  }

  close(): void {
    this.root.visible = false;
  }

  private buildShell(): void {
    const { x, y, width, height, spineX } = BOOK_BOUNDS;
    const halfW = width * 0.5;

    // Warm darkened desk scrim (pointerdown closes)
    this.backdrop
      .rect(0, 0, 1280, 720)
      .fill({ color: 0x1a120d, alpha: 0.58 });
    this.backdrop.eventMode = 'static';
    this.backdrop.on('pointerdown', (e) => {
      e.stopPropagation();
      this.onClose();
    });

    // Two-page index spread sitting slightly proud over the open book
    const card = new Graphics()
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

    // Prevent clicks inside the index card from closing it
    card.eventMode = 'static';
    card.on('pointerdown', (e) => e.stopPropagation());
    this.sheetContainer.addChild(card);

    const heading = new Text({
      text: 'TABLE OF CONTENTS',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 20,
        fontWeight: '700',
        fill: 0x354052,
        letterSpacing: 1.2,
      },
    });
    heading.position.set(x + 52, y + 36);

    this.summaryText = new Text({
      text: '',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 11,
        fontWeight: '700',
        fill: 0x5d564b,
      },
    });
    this.summaryText.position.set(spineX + 18, y + 40);

    // Close tab
    const closeBtn = new Container();
    closeBtn.position.set(x + width - 118, y + 32);
    closeBtn.eventMode = 'static';
    closeBtn.cursor = 'pointer';
    const closeBg = new Graphics()
      .roundRect(0, 0, 74, 30, 5)
      .fill({ color: 0xb84a32 })
      .roundRect(0, 0, 74, 30, 5)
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
    closeLbl.position.set(37, 15);
    closeBtn.addChild(closeBg, closeLbl);
    closeBtn.on('pointerdown', (e) => {
      e.stopPropagation();
      this.onClose();
    });

    this.sheetContainer.addChild(heading, this.summaryText, closeBtn, this.rowsContainer);
  }

  private rebuildRows(snapshot: IndexProgressSnapshot): void {
    this.rowsContainer.removeChildren().forEach((c) => c.destroy({ children: true }));

    const { x, y, width, spineX } = BOOK_BOUNDS;
    const totalStars = BOOK_LEVELS.reduce(
      (sum, lvl) => sum + (snapshot.bestStarsByLevel[lvl.id] ?? 0),
      0
    );
    const maxStars = BOOK_LEVELS.length * 3;
    this.summaryText.text = `PTS: ${snapshot.totalPoints.toLocaleString()} | COINS: ${snapshot.coins} | STARS: ${totalStars}/${maxStars} | STREAK: ${snapshot.bestStreak}`;

    const colWidth = width * 0.5 - 86;

    BOOK_LEVELS.forEach((lvl, idx) => {
      const isRightCol = idx >= 4;
      const rowInCol = idx % 4;
      const rx = isRightCol ? spineX + 34 : x + 52;
      const ry = y + 92 + rowInCol * 112;

      const stars = snapshot.bestStarsByLevel[lvl.id] ?? 0;
      const hasClip = snapshot.collectedClips.includes(lvl.id);
      const isCurrent = idx === snapshot.currentLevelIndex;

      const row = new Container();
      row.position.set(rx, ry);
      row.eventMode = 'static';
      row.cursor = 'pointer';

      const bg = new Graphics()
        .roundRect(0, 0, colWidth, 94, 6)
        .fill({ color: isCurrent ? 0xefe5d0 : 0xfbf7ee })
        .roundRect(0, 0, colWidth, 94, 6)
        .stroke({
          color: isCurrent ? 0x2c567a : 0xc6baa5,
          width: isCurrent ? 2 : 1.2,
        });
      row.addChild(bg);

      // Chapter number stamp
      const numBadge = new Graphics()
        .roundRect(14, 16, 42, 42, 5)
        .fill({ color: stars > 0 ? 0x2f6f4e : 0x455060 });
      const numText = new Text({
        text: String(lvl.id).padStart(2, '0'),
        style: {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 16,
          fontWeight: '700',
          fill: 0xfbf6ea,
        },
      });
      numText.anchor.set(0.5);
      numText.position.set(35, 37);
      row.addChild(numBadge, numText);

      // Title & theme metadata
      const title = new Text({
        text: lvl.subjectTitle.replace(/^CH\.\s*\d+\s*\|\s*/, ''),
        style: {
          fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
          fontSize: 15,
          fontWeight: '700',
          fill: 0x354052,
        },
      });
      title.position.set(70, 16);

      const meta = new Text({
        text: `Pages ${lvl.pageNumberLeft}-${lvl.pageNumberLeft + 1}  •  ${lvl.theme.toUpperCase()}`,
        style: {
          fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
          fontSize: 12,
          fill: 0x6d6457,
        },
      });
      meta.position.set(70, 40);

      // Hand-drawn vector star rating + optional brass clip badge
      const starsGfx = new Graphics();
      for (let s = 0; s < 3; s++) {
        this.drawVectorStar(starsGfx, 80 + s * 22, 72, 7.5, s < stars);
      }

      if (lvl.paperclip) {
        starsGfx
          .roundRect(160, 65, 22, 12, 6)
          .stroke({ color: hasClip ? 0xc89b3c : 0xb5aa97, width: 2.2 })
          .roundRect(165, 68, 13, 6, 3)
          .stroke({ color: hasClip ? 0xe6c36c : 0xc5bba8, width: 1.5 });
      }

      const actionLabel = new Text({
        text: isCurrent ? 'ACTIVE' : stars > 0 ? 'REPLAY' : 'OPEN',
        style: {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 11,
          fontWeight: '700',
          fill: isCurrent ? 0x2c567a : 0x6d6457,
        },
      });
      actionLabel.anchor.set(1, 0.5);
      actionLabel.position.set(colWidth - 16, 47);

      row.addChild(title, meta, starsGfx, actionLabel);

      row.on('pointerdown', (e) => {
        e.stopPropagation();
        this.onSelectLevel(idx);
      });

      this.rowsContainer.addChild(row);
    });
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
