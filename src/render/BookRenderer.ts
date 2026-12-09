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
 * page-stack leaves, smooth Canvas2D open-book arch & spine-crease shading, sunlit
 * right-page lamp glow, clean book-ink text paragraphs, full-color illustrations,
 * luminous crimson Footer Launch Line, stationery obstacles, and knockables.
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

  private readonly paperGrainTexture: Texture;
  private readonly pageLampTexture: Texture;
  private readonly footerGlowTexture: Texture;
  private archShadingTexture: Texture | null = null;

  private activeLevel: BookLevelSpec | null = null;
  private pulseTime = 0;

  constructor(private readonly surfaceModel: BookSurfaceModel) {
    this.paperGrainTexture = this.createPaperGrainTexture();
    this.pageLampTexture = this.createPageLampTexture();
    this.footerGlowTexture = this.createFooterGlowTexture();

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

    // Prevent GPU texture leaks across level reloads
    if (this.archShadingTexture) {
      this.archShadingTexture.destroy(true);
      this.archShadingTexture = null;
    }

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
      .quadraticCurveTo(
        spineX + halfW * 0.55,
        bottomEdge + bottomStackDepth + 4,
        rightEdge + rightEdgeThickness,
        bottomEdge + Math.round(bottomStackDepth * 0.72)
      )
      .stroke({ color: 0x9b8e78, width: 1.1, alpha: 0.7 });
    this.pagesLayer.addChild(stackGfx);

    // Base warm cream paper sheets
    const leftTint = level.theme === 'storybook' ? 0xf6eedf : 0xf5ede0;
    const rightTint = level.theme === 'storybook' ? 0xfaf3e4 : 0xf9f2e5;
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
    grainSprite.alpha = 0.24;
    this.pagesLayer.addChild(grainSprite);

    // Smooth per-pixel Canvas2D open-book arch & spine crease shadow (zero banded stripes)
    this.archShadingTexture = this.createArchShadingTexture();
    const archSprite = new Sprite(this.archShadingTexture);
    archSprite.position.set(x, y);
    archSprite.width = width;
    archSprite.height = height;
    this.pagesLayer.addChild(archSprite);

    // Rich sunlit cream paper lamp glow over the right spread (masked strictly to open spread)
    const spreadLampMask = new Graphics()
      .roundRect(x, y, width, height, 3)
      .fill({ color: 0xffffff });
    const pageLampSprite = new Sprite(this.pageLampTexture);
    pageLampSprite.anchor.set(0.5);
    pageLampSprite.position.set(rightEdge - 140, y + 115);
    pageLampSprite.width = 760;
    pageLampSprite.height = 540;
    pageLampSprite.mask = spreadLampMask;
    this.pagesLayer.addChild(spreadLampMask, pageLampSprite);

    // Center stitched spine crease & subtle top/bottom binding V-notches
    const spineGfx = new Graphics()
      .poly([spineX - 7, y, spineX + 7, y, spineX, y + 12])
      .fill({ color: 0x2a1d14, alpha: 0.36 })
      .poly([spineX - 8, bottomEdge, spineX + 8, bottomEdge, spineX, bottomEdge - 14])
      .fill({ color: 0x2a1d14, alpha: 0.4 })
      .moveTo(spineX, y)
      .lineTo(spineX, bottomEdge)
      .stroke({ color: 0x6b5d4c, width: 1.4, alpha: 0.72 });
    for (let sy = y + 48; sy < bottomEdge - 30; sy += 64) {
      spineGfx.roundRect(spineX - 1.5, sy, 3, 13, 1.5).fill({ color: 0xc5baa6, alpha: 0.8 });
    }
    this.pagesLayer.addChild(spineGfx);

    this.drawThemeMarkings(level);

    // Upgraded luminous crimson/red neon FOOTER AREA horizon beam
    const footerBeamSprite = new Sprite(this.footerGlowTexture);
    footerBeamSprite.anchor.set(0.5);
    footerBeamSprite.position.set(spineX, FOOTER_LAUNCH_Y);
    footerBeamSprite.width = width - 8;
    footerBeamSprite.height = 54;

    const footerGfx = new Graphics()
      // Crisp bright 0xef4444 core & hot white-pink 0xffe4e6 filament
      .moveTo(x + 12, FOOTER_LAUNCH_Y)
      .lineTo(rightEdge - 12, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xef4444, width: 2.6, alpha: 0.96 })
      .moveTo(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y)
      .lineTo(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y)
      .stroke({ color: 0xffe4e6, width: 1.2, alpha: 0.9 })
      // Subtle rail boundary clamp ticks
      .moveTo(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y - 7)
      .lineTo(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y + 7)
      .moveTo(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y - 7)
      .lineTo(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y + 7)
      .stroke({ color: 0xef4444, width: 2, alpha: 0.78 });

    const footerShadow = new Text({
      text: 'FOOTER AREA',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 0.9,
        fill: 0x0e1118,
      },
    });
    footerShadow.alpha = 0.72;
    footerShadow.anchor.set(0.5, 1);
    footerShadow.position.set(spineX, FOOTER_LAUNCH_Y - 8.5);

    const footerLabel = new Text({
      text: 'FOOTER AREA',
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 0.9,
        fill: 0xffffff,
        stroke: { color: 0x161920, width: 3.2 },
      },
    });
    footerLabel.anchor.set(0.5, 1);
    footerLabel.position.set(spineX, FOOTER_LAUNCH_Y - 10);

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
      footerBeamSprite,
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

    // Printed book prose sits directly on sunlit parchment with zero box fill or border
    for (const block of blocks) {
      const txt = new Text({
        text: block.lines.join('\n'),
        style: {
          fontFamily: '"Palatino Linotype", "Book Antiqua", serif',
          fontSize: 14,
          lineHeight: 19,
          fill: 0x2b241d,
          wordWrap: true,
          wordWrapWidth: block.width - 18,
        },
      });
      txt.anchor.set(0.5);
      txt.position.set(block.x, block.y);

      this.textLayer.addChild(txt);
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
          .stroke({ color: 0x8fb0d4, width: 1, alpha: 0.34 });
        gfx
          .moveTo(spineX + 16, ly)
          .lineTo(x + width - 18, ly)
          .stroke({ color: 0x8fb0d4, width: 1, alpha: 0.34 });
      }
      gfx
        .moveTo(x + 32, y + 10)
        .lineTo(x + 32, y + height - 10)
        .stroke({ color: 0xc9645e, width: 1.2, alpha: 0.34 });
    } else if (level.theme === 'grid') {
      const grid = 24;
      for (let gx = x + 24; gx < x + width - 18; gx += grid) {
        if (Math.abs(gx - spineX) < 10) continue;
        gfx
          .moveTo(gx, y + 16)
          .lineTo(gx, FOOTER_LAUNCH_Y - 24)
          .stroke({ color: 0x86a89b, width: 0.85, alpha: 0.26 });
      }
      for (let gy = y + 60; gy < FOOTER_LAUNCH_Y - 24; gy += grid) {
        gfx
          .moveTo(x + 18, gy)
          .lineTo(spineX - 14, gy)
          .stroke({ color: 0x86a89b, width: 0.85, alpha: 0.26 });
        gfx
          .moveTo(spineX + 14, gy)
          .lineTo(x + width - 18, gy)
          .stroke({ color: 0x86a89b, width: 0.85, alpha: 0.26 });
      }
    } else {
      // Storybook & Sketch inner ornamental margin border
      gfx
        .roundRect(x + 22, y + 64, width * 0.5 - 42, height - 92, 4)
        .stroke({ color: 0xc2b59d, width: 1.1, alpha: 0.38 })
        .roundRect(spineX + 20, y + 52, width * 0.5 - 42, height - 80, 4)
        .stroke({ color: 0xc2b59d, width: 1.1, alpha: 0.38 });
    }

    if (level.theme === 'lab') {
      gfx
        .roundRect(spineX + 26, y + 50, width * 0.5 - 48, height - 78, 4)
        .stroke({ color: 0x768ea6, width: 1, alpha: 0.3 });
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

  private createArchShadingTexture(): Texture {
    const { x, y, width, height } = BOOK_BOUNDS;
    const midY = y + height * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      for (let px = 0; px < width; px++) {
        const h = this.surfaceModel.computeHeight(x + px + 0.5, midY);
        const edgeDist = Math.min(px, width - 1 - px);
        const edgeShadow = edgeDist < 12 ? (1 - edgeDist / 12) * 0.08 : 0;

        if (h < 0.72) {
          const t = 1 - h / 0.72;
          const alpha = Math.min(0.42, Math.pow(t, 1.65) * 0.38 + edgeShadow);
          ctx.fillStyle = `rgba(46, 31, 20, ${alpha.toFixed(4)})`;
        } else {
          const highlightAlpha = Math.max(0, Math.min(0.16, (h - 0.72) * 0.22) - edgeShadow);
          ctx.fillStyle = `rgba(255, 253, 245, ${highlightAlpha.toFixed(4)})`;
        }
        ctx.fillRect(px, 0, 1, 4);
      }
    }
    return Texture.from(canvas);
  }

  private createPageLampTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(280, 140, 16, 256, 180, 260);
      g.addColorStop(0, 'rgba(255, 250, 224, 0.34)');
      g.addColorStop(0.38, 'rgba(255, 232, 166, 0.16)');
      g.addColorStop(0.74, 'rgba(255, 215, 136, 0.06)');
      g.addColorStop(1, 'rgba(255, 215, 136, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 360);
    }
    return Texture.from(canvas);
  }

  private createFooterGlowTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Silky vertical neon crimson bloom (0xb91c1c -> 0xef4444 -> 0xffe4e6 -> 0xef4444 -> 0xb91c1c)
      const vGrad = ctx.createLinearGradient(0, 0, 0, 96);
      vGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
      vGrad.addColorStop(0.24, 'rgba(185, 28, 28, 0.14)');
      vGrad.addColorStop(0.4, 'rgba(239, 68, 68, 0.42)');
      vGrad.addColorStop(0.48, 'rgba(255, 228, 230, 0.96)');
      vGrad.addColorStop(0.52, 'rgba(255, 228, 230, 0.96)');
      vGrad.addColorStop(0.6, 'rgba(239, 68, 68, 0.42)');
      vGrad.addColorStop(0.76, 'rgba(185, 28, 28, 0.14)');
      vGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, 1024, 96);

      // Smooth horizontal edge feathering so beam tapers cleanly at page borders
      ctx.globalCompositeOperation = 'destination-in';
      const hMask = ctx.createLinearGradient(0, 0, 1024, 0);
      hMask.addColorStop(0, 'rgba(0, 0, 0, 0)');
      hMask.addColorStop(0.03, 'rgba(0, 0, 0, 1)');
      hMask.addColorStop(0.97, 'rgba(0, 0, 0, 1)');
      hMask.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hMask;
      ctx.fillRect(0, 0, 1024, 96);
    }
    return Texture.from(canvas);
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
