import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type {
  BookLevelSpec,
  EraserSpec,
  PaperclipBonusSpec,
  RulerSpec,
  TapePatchSpec,
  TextBlockSpec,
} from '../levels/types';
import {
  BOOK_BOUNDS,
  BookSurfaceModel,
  FOOTER_LAUNCH_Y,
  FOOTER_RAIL_MAX_X,
  FOOTER_RAIL_MIN_X,
} from '../physics/BookSurfaceModel';
import type { KnockableRenderState } from '../physics/SharpenerBody';
import { StoryIllustrationRenderer } from './StoryIllustrationRenderer';

/**
 * Renders the open storybook spread with rich teal-blue cloth hardcover, curved cream
 * page-stack leaves, spine-valley shading, soft parchment text blocks, full-color
 * illustrations, glowing crimson Footer Launch Line, stationery obstacles, and knockables.
 */
export class BookRenderer {
  readonly root = new Container();
  private coverLayer = new Container();
  private pagesLayer = new Container();
  private markingsLayer = new Container();
  private textLayer = new Container();
  private textHighlightGfx = new Graphics();
  private propsLayer = new Container();
  private illustrationRenderer = new StoryIllustrationRenderer();
  private knockablesLayer = new Container();
  private paperclipGfx = new Graphics();
  private paperGrainTexture: Texture;

  private activeLevel: BookLevelSpec | null = null;
  private pulseTime = 0;

  constructor(private readonly surfaceModel: BookSurfaceModel) {
    this.paperGrainTexture = this.createPaperGrainTexture();
    this.root.addChild(
      this.coverLayer,
      this.pagesLayer,
      this.markingsLayer,
      this.textLayer,
      this.textHighlightGfx,
      this.illustrationRenderer.root,
      this.propsLayer,
      this.paperclipGfx,
      this.knockablesLayer
    );
  }

  renderLevel(level: BookLevelSpec): void {
    this.activeLevel = level;
    this.surfaceModel.setPageProgress(level.pageProgress);
    this.redrawBook(level);
    this.redrawTextBlocks(level.textBlocks);
    this.illustrationRenderer.setIllustrations(level.illustrations);
    this.redrawStaticProps(level);
    this.highlightTextBlock(null);
  }

  updateTargetFeedback(
    sharpenerX: number,
    sharpenerY: number,
    insideTarget: boolean,
    dtMs: number
  ): void {
    this.pulseTime += dtMs * 0.006;
    this.illustrationRenderer.updateFeedback(sharpenerX, sharpenerY, insideTarget, dtMs);
  }

  highlightTextBlock(blockId: string | null): void {
    this.textHighlightGfx.clear();
    if (!blockId || !this.activeLevel) return;

    const block = this.activeLevel.textBlocks.find((b) => b.id === blockId);
    if (!block) return;

    this.textHighlightGfx
      .roundRect(block.x - block.width * 0.5, block.y - block.height * 0.5, block.width, block.height, 6)
      .fill({ color: 0xef4444, alpha: 0.16 })
      .roundRect(block.x - block.width * 0.5, block.y - block.height * 0.5, block.width, block.height, 6)
      .stroke({ color: 0xdc2626, width: 2.2, alpha: 0.92 });
  }

  renderPaperclip(spec: PaperclipBonusSpec | undefined, collected: boolean, _dtMs = 0): void {
    this.paperclipGfx.clear();
    if (!spec || collected) return;

    const bob = Math.sin(this.pulseTime * 1.4) * 1.5;
    const x = spec.x;
    const y = spec.y + bob;

    this.paperclipGfx
      .roundRect(x - 12 + 2, y - 6 + 3, 24, 12, 6)
      .stroke({ color: 0x261a12, width: 2.8, alpha: 0.22 })
      .roundRect(x - 12, y - 6, 24, 12, 6)
      .stroke({ color: 0xc89b3c, width: 2.6 })
      .roundRect(x - 7, y - 3, 15, 6, 3)
      .stroke({ color: 0xe6c36c, width: 1.8 });
  }

  renderKnockables(items: KnockableRenderState[]): void {
    this.knockablesLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    for (const item of items) {
      const container = new Container();
      container.position.set(item.x, item.y);
      container.rotation = item.angle;

      const gfx = new Graphics();
      if (item.kind === 'pencil') {
        gfx
          .roundRect(-59 + 2, -6 + 3, 118, 12, 3)
          .fill({ color: 0x261a12, alpha: 0.22 })
          .roundRect(-59, -6, 14, 12, 3)
          .fill({ color: 0xd97976 })
          .rect(-46, -6, 9, 12)
          .fill({ color: 0xb7bec7 })
          .rect(-37, -6, 78, 12)
          .fill({ color: 0xe2b144 })
          .moveTo(-37, 0)
          .lineTo(41, 0)
          .stroke({ color: 0xc2902d, width: 1.5 })
          .poly([41, -6, 59, 0, 41, 6])
          .fill({ color: 0xe4c79c })
          .poly([53, -2, 59, 0, 53, 2])
          .fill({ color: 0x2c3038 })
          .roundRect(-59, -6, 100, 12, 2)
          .stroke({ color: 0x5c4318, width: 1, alpha: 0.45 });
      } else {
        gfx
          .roundRect(-12 + 2, -12 + 3, 24, 24, 4)
          .fill({ color: 0x261a12, alpha: 0.22 })
          .roundRect(-12, -12, 24, 24, 4)
          .fill({ color: 0xebe6da })
          .roundRect(-9, -9, 18, 10, 2)
          .fill({ color: 0xf7f4ec, alpha: 0.8 })
          .roundRect(-12, -12, 24, 24, 4)
          .stroke({ color: 0x8f8574, width: 1.4 });
      }

      container.addChild(gfx);
      this.knockablesLayer.addChild(container);
    }
  }

  private redrawBook(level: BookLevelSpec): void {
    this.coverLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.pagesLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.markingsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    const { x, y, width, height, spineX, rightEdge, bottomEdge } = BOOK_BOUNDS;
    const halfW = width * 0.5;
    const { left: leftThick, right: rightThick } = this.surfaceModel.getSideThickness();

    const leftEdgeThickness = Math.round(7 + leftThick * 14);
    const rightEdgeThickness = Math.round(7 + rightThick * 14);
    const bottomStackDepth = Math.round(12 + Math.max(leftThick, rightThick) * 6);

    // Rich teal-blue cloth hardcover (0x2c6b82 face / 0x1c4657 bevel & trim)
    const coverLeft = x - leftEdgeThickness - 12;
    const coverTop = y - 10;
    const coverWidth = width + leftEdgeThickness + rightEdgeThickness + 24;
    const coverHeight = height + bottomStackDepth + 20;

    const cover = new Graphics()
      // Deep ambient desk drop shadow
      .roundRect(coverLeft - 4, coverTop + 6, coverWidth + 12, coverHeight + 12, 16)
      .fill({ color: 0x0b0d12, alpha: 0.58 })
      // Darker cloth outer lip / bevel
      .roundRect(coverLeft, coverTop, coverWidth, coverHeight, 11)
      .fill({ color: 0x1c4657 })
      // Rich teal-blue cloth main face
      .roundRect(coverLeft + 2, coverTop + 2, coverWidth - 4, coverHeight - 5, 9)
      .fill({ color: 0x2c6b82 })
      // Subtle top-edge cloth weave highlight & outer trim stroke
      .roundRect(coverLeft + 3, coverTop + 3, coverWidth - 6, coverHeight - 8, 8)
      .stroke({ color: 0x3f88a2, width: 1.2, alpha: 0.42 })
      .roundRect(coverLeft, coverTop, coverWidth, coverHeight, 11)
      .stroke({ color: 0x163847, width: 2 })
      // Center hardcover spine backing notch at top and bottom
      .roundRect(spineX - 18, coverTop - 1, 36, 12, 4)
      .fill({ color: 0x1c4657 })
      .roundRect(spineX - 18, coverTop + coverHeight - 13, 36, 14, 4)
      .fill({ color: 0x1c4657 });
    this.coverLayer.addChild(cover);

    // Deeper curved cream bottom & side page-stack leaves
    const stackGfx = new Graphics();
    const layers = Math.max(leftEdgeThickness, rightEdgeThickness);
    for (let i = layers; i >= 1; i--) {
      const t = i / layers;
      const lx = x - Math.round((i / layers) * leftEdgeThickness);
      const rx = rightEdge + Math.round((i / layers) * rightEdgeThickness);
      const bDip = Math.round(t * bottomStackDepth);
      const leafColor =
        i % 3 === 0 ? 0xc8bca5 : i % 2 === 0 ? 0xdbd1be : 0xe9e1d0;

      // Left curved page-stack leaf
      stackGfx
        .moveTo(lx, y - 2 + t * 2)
        .lineTo(spineX, y + 1 + t * 2)
        .lineTo(spineX, bottomEdge + 3 + bDip * 0.45)
        .quadraticCurveTo(x + halfW * 0.45, bottomEdge + bDip + 4, lx, bottomEdge - 1 + bDip * 0.72)
        .closePath()
        .fill({ color: leafColor });

      // Right curved page-stack leaf
      stackGfx
        .moveTo(spineX, y + 1 + t * 2)
        .lineTo(rx, y - 2 + t * 2)
        .lineTo(rx, bottomEdge - 1 + bDip * 0.72)
        .quadraticCurveTo(spineX + halfW * 0.55, bottomEdge + bDip + 4, spineX, bottomEdge + 3 + bDip * 0.45)
        .closePath()
        .fill({ color: leafColor });
    }

    // Subtle crisp leaf separation lines along bottom/sides
    stackGfx
      .moveTo(x - leftEdgeThickness, bottomEdge + Math.round(bottomStackDepth * 0.72))
      .quadraticCurveTo(x + halfW * 0.45, bottomEdge + bottomStackDepth + 4, spineX, bottomEdge + 5)
      .quadraticCurveTo(spineX + halfW * 0.55, bottomEdge + bottomStackDepth + 4, rightEdge + rightEdgeThickness, bottomEdge + Math.round(bottomStackDepth * 0.72))
      .stroke({ color: 0x9b8e78, width: 1.1, alpha: 0.7 });
    this.pagesLayer.addChild(stackGfx);

    const leftTint = level.theme === 'storybook' ? 0xf7efe0 : 0xf6efe1;
    const rightTint = level.theme === 'storybook' ? 0xfaf4e6 : 0xf9f3e7;
    const paperBase = new Graphics()
      .roundRect(x, y, halfW, height, 3)
      .fill({ color: leftTint })
      .roundRect(spineX, y, halfW, height, 3)
      .fill({ color: rightTint });
    this.pagesLayer.addChild(paperBase);

    const grainSprite = new Sprite(this.paperGrainTexture);
    grainSprite.position.set(x, y);
    grainSprite.width = width;
    grainSprite.height = height;
    grainSprite.alpha = 0.26;
    this.pagesLayer.addChild(grainSprite);

    // Physical page curvature shading driven directly by BookSurfaceModel
    const shading = new Graphics();
    const strips = 84;
    const stripW = width / strips;
    const midY = y + height * 0.5;
    for (let i = 0; i < strips; i++) {
      const sx = x + i * stripW;
      const h = this.surfaceModel.computeHeight(sx + stripW * 0.5, midY);
      if (h < 0.72) {
        const shadowAlpha = Math.pow(1 - h / 0.72, 1.5) * 0.25;
        shading.rect(sx, y, stripW + 0.6, height).fill({ color: 0x3b2a1d, alpha: shadowAlpha });
      } else {
        const highlightAlpha = Math.min(0.14, (h - 0.72) * 0.18);
        shading.rect(sx, y, stripW + 0.6, height).fill({ color: 0xfffcf5, alpha: highlightAlpha });
      }
    }

    // Warm golden study-lamp wash bathing the upper-right page corner
    const pageLampGlow = new Graphics();
    pageLampGlow.ellipse(rightEdge - 95, y + 65, 290, 175).fill({ color: 0xffd788, alpha: 0.08 });
    pageLampGlow.ellipse(rightEdge - 70, y + 40, 195, 115).fill({ color: 0xfff2c7, alpha: 0.1 });
    // Mask page lamp wash strictly to the open right page bounds
    const pageLampMask = new Graphics().rect(spineX, y, halfW, height).fill({ color: 0xffffff });
    pageLampGlow.mask = pageLampMask;
    this.pagesLayer.addChild(pageLampMask, pageLampGlow);

    // Center stitched spine crease & V-notch shading
    shading
      .poly([spineX - 7, y, spineX + 7, y, spineX, y + 12])
      .fill({ color: 0x2c2017, alpha: 0.32 })
      .poly([spineX - 8, bottomEdge, spineX + 8, bottomEdge, spineX, bottomEdge - 14])
      .fill({ color: 0x2c2017, alpha: 0.36 })
      .moveTo(spineX, y)
      .lineTo(spineX, bottomEdge)
      .stroke({ color: 0x726452, width: 1.5, alpha: 0.78 });
    for (let sy = y + 48; sy < bottomEdge - 30; sy += 64) {
      shading.roundRect(spineX - 2, sy, 4, 14, 1.5).fill({ color: 0xc2b7a3, alpha: 0.85 });
    }
    this.pagesLayer.addChild(shading);

    this.drawThemeMarkings(level);

    // Upgraded Footer Launch Line: glowing crimson horizontal rail + crisp white FOOTER AREA label
    const footerGfx = new Graphics()
      // Soft ambient crimson wash band along the rail
      .rect(x + 8, FOOTER_LAUNCH_Y - 14, width - 16, 28)
      .fill({ color: 0xdc2626, alpha: 0.07 })
      // Multi-pass red glow strokes
      .moveTo(x + 8, FOOTER_LAUNCH_Y)
      .lineTo(rightEdge - 8, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xef4444, width: 16, alpha: 0.13 })
      .moveTo(x + 8, FOOTER_LAUNCH_Y)
      .lineTo(rightEdge - 8, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xef4444, width: 8, alpha: 0.26 })
      .moveTo(x + 8, FOOTER_LAUNCH_Y)
      .lineTo(rightEdge - 8, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xef4444, width: 4, alpha: 0.52 })
      // Bright 0xef4444 core line + hot inner filament
      .moveTo(x + 8, FOOTER_LAUNCH_Y)
      .lineTo(rightEdge - 8, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xef4444, width: 2.2, alpha: 0.98 })
      .moveTo(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y)
      .lineTo(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xffb8b8, width: 0.9, alpha: 0.82 })
      // Subtle rail boundary ticks at playable clamp edges
      .moveTo(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y - 7)
      .lineTo(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y + 7)
      .moveTo(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y - 7)
      .lineTo(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y + 7)
      .stroke({ color: 0xef4444, width: 2, alpha: 0.72 });

    const footerShadow = new Text({
      text: 'FOOTER AREA',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '800',
        letterSpacing: 0.8,
        fill: 0x12151c,
      },
    });
    footerShadow.alpha = 0.65;
    footerShadow.anchor.set(0.5, 1);
    footerShadow.position.set(spineX, FOOTER_LAUNCH_Y - 7.5);

    const footerLabel = new Text({
      text: 'FOOTER AREA',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 13.5,
        fontWeight: '800',
        letterSpacing: 0.8,
        fill: 0xfbf6ea,
        stroke: { color: 0x1a1e26, width: 3 },
      },
    });
    footerLabel.anchor.set(0.5, 1);
    footerLabel.position.set(spineX, FOOTER_LAUNCH_Y - 9);

    const numStyle = {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 12,
      fill: 0x7c7060,
    };
    const leftNum = new Text({ text: String(level.pageNumberLeft), style: numStyle });
    leftNum.position.set(x + 22, bottomEdge - 24);
    const rightNum = new Text({ text: String(level.pageNumberLeft + 1), style: numStyle });
    rightNum.position.set(rightEdge - 38, bottomEdge - 24);

    const chapterText = new Text({
      text: level.subjectTitle,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 15,
        fontWeight: '700',
        fill: 0x354052,
      },
    });
    chapterText.position.set(x + 42, y + 20);

    const leftNote = new Text({
      text: level.leftNote,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 12.5,
        fill: 0x5d564b,
      },
    });
    leftNote.position.set(x + 42, y + 42);

    const rightNote = new Text({
      text: level.rightNote,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 12.5,
        fill: 0x5d564b,
      },
    });
    rightNote.position.set(spineX + 42, y + 24);

    this.markingsLayer.addChild(
      footerGfx,
      footerShadow,
      footerLabel,
      leftNum,
      rightNum,
      chapterText,
      leftNote,
      rightNote
    );
  }

  private redrawTextBlocks(blocks: TextBlockSpec[]): void {
    this.textLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    for (const block of blocks) {
      const container = new Container();
      container.position.set(block.x, block.y);

      const hw = block.width * 0.5;
      const hh = block.height * 0.5;

      // Soft warm-tinted parchment wash with NO harsh box border stroke at idle
      const box = new Graphics()
        .roundRect(-hw, -hh, block.width, block.height, 8)
        .fill({ color: 0xe6dcc5, alpha: 0.24 });

      const txt = new Text({
        text: block.lines.join('\n'),
        style: {
          fontFamily: '"Palatino Linotype", "Book Antiqua", serif',
          fontSize: 14,
          lineHeight: 19,
          fill: 0x2f2821,
          wordWrap: true,
          wordWrapWidth: block.width - 18,
        },
      });
      txt.anchor.set(0.5);

      container.addChild(box, txt);
      this.textLayer.addChild(container);
    }
  }

  private drawThemeMarkings(level: BookLevelSpec): void {
    const { x, y, width, height, spineX } = BOOK_BOUNDS;
    const gfx = new Graphics();

    if (level.theme === 'ruled' || level.theme === 'lab') {
      const step = 28;
      for (let ly = y + 66; ly < FOOTER_LAUNCH_Y - 26; ly += step) {
        gfx
          .moveTo(x + 18, ly)
          .lineTo(spineX - 16, ly)
          .stroke({ color: 0x8fb0d4, width: 1, alpha: 0.36 });
        gfx
          .moveTo(spineX + 16, ly)
          .lineTo(x + width - 18, ly)
          .stroke({ color: 0x8fb0d4, width: 1, alpha: 0.36 });
      }
      gfx
        .moveTo(x + 32, y + 10)
        .lineTo(x + 32, y + height - 10)
        .stroke({ color: 0xc9645e, width: 1.2, alpha: 0.36 });
    } else if (level.theme === 'grid') {
      const grid = 24;
      for (let gx = x + 24; gx < x + width - 18; gx += grid) {
        if (Math.abs(gx - spineX) < 10) continue;
        gfx
          .moveTo(gx, y + 16)
          .lineTo(gx, FOOTER_LAUNCH_Y - 24)
          .stroke({ color: 0x86a89b, width: 0.85, alpha: 0.28 });
      }
      for (let gy = y + 60; gy < FOOTER_LAUNCH_Y - 24; gy += grid) {
        gfx
          .moveTo(x + 18, gy)
          .lineTo(spineX - 14, gy)
          .stroke({ color: 0x86a89b, width: 0.85, alpha: 0.28 });
        gfx
          .moveTo(spineX + 14, gy)
          .lineTo(x + width - 18, gy)
          .stroke({ color: 0x86a89b, width: 0.85, alpha: 0.28 });
      }
    } else {
      // Storybook & Sketch inner ornamental margin border
      gfx
        .roundRect(x + 22, y + 64, width * 0.5 - 42, height - 92, 4)
        .stroke({ color: 0xc2b59d, width: 1.1, alpha: 0.42 })
        .roundRect(spineX + 20, y + 52, width * 0.5 - 42, height - 80, 4)
        .stroke({ color: 0xc2b59d, width: 1.1, alpha: 0.42 });
    }

    if (level.theme === 'lab') {
      gfx
        .roundRect(spineX + 26, y + 50, width * 0.5 - 48, height - 78, 4)
        .stroke({ color: 0x768ea6, width: 1, alpha: 0.32 });
    }

    this.markingsLayer.addChild(gfx);
  }

  private redrawStaticProps(level: BookLevelSpec): void {
    this.propsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    for (const t of level.tapePatches) {
      this.drawTapePatch(t);
    }
    for (const e of level.erasers) {
      this.drawEraser(e);
    }
    for (const r of level.rulers) {
      this.drawRuler(r);
    }
  }

  private drawTapePatch(t: TapePatchSpec): void {
    const container = new Container();
    container.position.set(t.x, t.y);
    container.rotation = t.angle;

    const hw = t.width * 0.5;
    const hh = t.height * 0.5;
    const gfx = new Graphics()
      .rect(-hw, -hh, t.width, t.height)
      .fill({ color: 0xdfd39c, alpha: 0.52 })
      .rect(-hw, -hh, t.width, t.height)
      .stroke({ color: 0xb6a468, width: 1.1, alpha: 0.65 });

    for (let sx = -hw + 12; sx < hw - 8; sx += 18) {
      gfx
        .moveTo(sx, -hh + 4)
        .lineTo(sx - 8, hh - 4)
        .stroke({ color: 0xfbf4d8, width: 1.4, alpha: 0.48 });
    }

    container.addChild(gfx);
    this.propsLayer.addChild(container);
  }

  private drawEraser(e: EraserSpec): void {
    const container = new Container();
    container.position.set(e.x, e.y);
    container.rotation = e.angle;

    const gfx = new Graphics()
      .roundRect(-e.width * 0.5 + 3, -e.height * 0.5 + 4, e.width, e.height, 6)
      .fill({ color: 0x2a1d14, alpha: 0.24 })
      .roundRect(-e.width * 0.5, -e.height * 0.5, e.width, e.height, 6)
      .fill({ color: 0xd97262 })
      .roundRect(-e.width * 0.5, -e.height * 0.5, e.width * 0.36, e.height, 6)
      .fill({ color: 0x567796 })
      .roundRect(-e.width * 0.5, -e.height * 0.5, e.width, e.height, 6)
      .stroke({ color: 0x3c2d23, width: 1.5, alpha: 0.7 });

    container.addChild(gfx);
    this.propsLayer.addChild(container);
  }

  private drawRuler(r: RulerSpec): void {
    const container = new Container();
    container.position.set(r.x, r.y);
    container.rotation = r.angle;

    const gfx = new Graphics()
      .roundRect(-r.length * 0.5 + 3, -r.thickness * 0.5 + 4, r.length, r.thickness, 3)
      .fill({ color: 0x2a1d14, alpha: 0.24 })
      .roundRect(-r.length * 0.5, -r.thickness * 0.5, r.length, r.thickness, 3)
      .fill({ color: 0xd3a76a })
      .roundRect(-r.length * 0.5, -r.thickness * 0.5, r.length, r.thickness, 3)
      .stroke({ color: 0x6f4e29, width: 1.4 });

    for (let tx = -r.length * 0.5 + 10; tx <= r.length * 0.5 - 10; tx += 10) {
      const tickLen = Math.round(tx) % 20 === 0 ? 8 : 5;
      gfx
        .moveTo(tx, -r.thickness * 0.5)
        .lineTo(tx, -r.thickness * 0.5 + tickLen)
        .stroke({ color: 0x4b341b, width: 1, alpha: 0.75 });
    }

    container.addChild(gfx);
    this.propsLayer.addChild(container);
  }

  private createPaperGrainTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(256, 256);
      let seed = 1337;
      for (let i = 0; i < img.data.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const n = (seed >>> 24) & 0xff;
        const tone = n > 140 ? 235 : 196;
        img.data[i] = tone;
        img.data[i + 1] = tone - 8;
        img.data[i + 2] = tone - 20;
        img.data[i + 3] = n > 205 || n < 35 ? 36 : 10;
      }
      ctx.putImageData(img, 0, 0);
    }
    return Texture.from(canvas);
  }
}
