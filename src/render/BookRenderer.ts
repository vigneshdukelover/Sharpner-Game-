import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type {
  BookDiagramSpec,
  BookLevelSpec,
  EraserSpec,
  PaperclipBonusSpec,
  RulerSpec,
  TapePatchSpec,
  TextBlockSpec,
} from '../levels/types';
import { BOOK_TILT_RAD, BookPerspective, type ProjectedBookPoint } from '../physics/BookPerspective';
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
 * Renders the open storybook spread in 3/4 tilted keystone perspective with deep central
 * spine curvature, curved cream page-stack leaves, smooth Canvas2D arch/spine shading,
 * sunlit right-page lamp glow, borderless prose, 15 educational book diagrams,
 * full-color illustrations, luminous crimson Footer Launch Line, and obstacles.
 */
export class BookRenderer {
  readonly root = new Container();
  private coverLayer = new Container();
  private pagesLayer = new Container();
  private markingsLayer = new Container();
  private textLayer = new Container();
  private diagramsLayer = new Container();
  private textHighlightGfx = new Graphics();
  private propsLayer = new Container();
  private illustrationRenderer = new StoryIllustrationRenderer();
  private knockablesLayer = new Container();
  private paperclipGfx = new Graphics();

  private readonly paperGrainTexture: Texture;
  private readonly pageLampTexture: Texture;
  private archShadingTexture: Texture | null = null;

  private perspective: BookPerspective;
  private activeLevel: BookLevelSpec | null = null;
  private pulseTime = 0;

  constructor(private readonly surfaceModel: BookSurfaceModel) {
    this.perspective = new BookPerspective(surfaceModel);
    this.paperGrainTexture = this.createPaperGrainTexture();
    this.pageLampTexture = this.createPageLampTexture();

    this.root.addChild(
      this.coverLayer,
      this.pagesLayer,
      this.markingsLayer,
      this.textLayer,
      this.diagramsLayer,
      this.textHighlightGfx,
      this.illustrationRenderer.root,
      this.propsLayer,
      this.paperclipGfx,
      this.knockablesLayer
    );
  }

  setBookPerspective(perspective: BookPerspective): void {
    this.perspective = perspective;
    this.illustrationRenderer.setBookPerspective(perspective);
    if (this.activeLevel) {
      this.renderLevel(this.activeLevel);
    }
  }

  renderLevel(level: BookLevelSpec): void {
    this.activeLevel = level;
    this.surfaceModel.setPageProgress(level.pageProgress);
    this.redrawBook(level);
    this.redrawTextBlocks(level.textBlocks);
    this.redrawDiagrams(level.diagrams ?? []);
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

    const hw = block.width * 0.5;
    const hh = block.height * 0.5;
    const tl = this.perspective.projectPoint(block.x - hw, block.y - hh);
    const tr = this.perspective.projectPoint(block.x + hw, block.y - hh);
    const br = this.perspective.projectPoint(block.x + hw, block.y + hh);
    const bl = this.perspective.projectPoint(block.x - hw, block.y + hh);

    this.textHighlightGfx
      .poly([tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y])
      .fill({ color: 0xef4444, alpha: 0.16 })
      .poly([tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y])
      .stroke({ color: 0xdc2626, width: 2.2, alpha: 0.92 });
  }

  renderPaperclip(spec: PaperclipBonusSpec | undefined, collected: boolean, _dtMs = 0): void {
    this.paperclipGfx.clear();
    if (!spec || collected) return;

    const bob = Math.sin(this.pulseTime * 1.4) * 1.5;
    const proj = this.perspective.projectPoint(spec.x, spec.y);
    const sx = proj.scaleX;
    const sy = proj.scaleY;
    const cx = proj.x;
    const cy = proj.y + bob;

    this.paperclipGfx
      .roundRect(cx - 12 * sx + 2, cy - 6 * sy + 3, 24 * sx, 12 * sy, 6)
      .stroke({ color: 0x261a12, width: 2.8, alpha: 0.22 })
      .roundRect(cx - 12 * sx, cy - 6 * sy, 24 * sx, 12 * sy, 6)
      .stroke({ color: 0xc89b3c, width: 2.6 })
      .roundRect(cx - 7 * sx, cy - 3 * sy, 15 * sx, 6 * sy, 3)
      .stroke({ color: 0xe6c36c, width: 1.8 });
  }

  renderKnockables(items: KnockableRenderState[]): void {
    this.knockablesLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    for (const item of items) {
      const proj = this.perspective.projectPoint(item.x, item.y);
      const container = new Container();
      container.position.set(proj.x, proj.y);
      container.scale.set(proj.scaleX, proj.scaleY);
      container.rotation = item.angle + BOOK_TILT_RAD;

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

  private sampleCurve(
    xStart: number,
    xEnd: number,
    by: number,
    steps: number
  ): ProjectedBookPoint[] {
    const pts: ProjectedBookPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const bx = xStart + ((xEnd - xStart) * i) / steps;
      pts.push(this.perspective.projectPoint(bx, by));
    }
    return pts;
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
    const bottomStackDepth = Math.round(13 + Math.max(leftThick, rightThick) * 6);

    const cosT = Math.cos(BOOK_TILT_RAD);
    const sinT = Math.sin(BOOK_TILT_RAD);
    const rxVec = cosT;
    const ryVec = sinT;
    const dxVec = -sinT;
    const dyVec = cosT;

    const steps = 20;
    const leftTop = this.sampleCurve(x, spineX, y, steps);
    const rightTop = this.sampleCurve(spineX, rightEdge, y, steps);
    const leftBot = this.sampleCurve(x, spineX, bottomEdge, steps);
    const rightBot = this.sampleCurve(spineX, rightEdge, bottomEdge, steps);

    // 1. Hardcover polygon hugging the tilted 3/4 keystone perimeter & arch
    const buildCoverPoly = (
      padLeft: number,
      padRight: number,
      padTop: number,
      padBot: number,
      shiftX = 0,
      shiftY = 0
    ): number[] => {
      const pts: number[] = [];
      const topAll = [...leftTop, ...rightTop.slice(1)];
      const botAll = [...leftBot, ...rightBot.slice(1)];
      const total = topAll.length;
      for (let i = 0; i < total; i++) {
        const p = topAll[i]!;
        const edgeX = i === 0 ? -padLeft : i === total - 1 ? padRight : 0;
        const spinePin = i === steps ? 4 : 0;
        pts.push(
          p.x + edgeX * rxVec - (padTop - spinePin) * dxVec + shiftX,
          p.y + edgeX * ryVec - (padTop - spinePin) * dyVec + shiftY
        );
      }
      for (let i = total - 1; i >= 0; i--) {
        const p = botAll[i]!;
        const edgeX = i === 0 ? -padLeft : i === total - 1 ? padRight : 0;
        const u = Math.abs(i - steps) / steps;
        const archDip = bottomStackDepth * (0.25 + 0.75 * Math.pow(u, 0.55));
        pts.push(
          p.x + edgeX * rxVec + (padBot + archDip) * dxVec + shiftX,
          p.y + edgeX * ryVec + (padBot + archDip) * dyVec + shiftY
        );
      }
      return pts;
    };

    const padL = leftEdgeThickness + 12;
    const padR = rightEdgeThickness + 12;
    const shadowPoly = buildCoverPoly(padL + 6, padR + 8, 6, 14, 5, 9);
    const outerLipPoly = buildCoverPoly(padL, padR, 10, 10);
    const facePoly = buildCoverPoly(padL - 2, padR - 2, 8, 7);

    const spineTopPt = leftTop[steps]!;
    const spineBotPt = leftBot[steps]!;

    const cover = new Graphics()
      .poly(shadowPoly)
      .fill({ color: 0x0b0d12, alpha: 0.58 })
      .poly(outerLipPoly)
      .fill({ color: 0x1c4657 })
      .poly(facePoly)
      .fill({ color: 0x2c6b82 })
      .poly(facePoly)
      .stroke({ color: 0x3f88a2, width: 1.2, alpha: 0.42 })
      .poly(outerLipPoly)
      .stroke({ color: 0x163847, width: 2 })
      // Top & bottom cloth spine notches aligned to projected center spine
      .roundRect(spineTopPt.x - 16, spineTopPt.y - 8, 32, 11, 4)
      .fill({ color: 0x1c4657 })
      .roundRect(spineBotPt.x - 16, spineBotPt.y + 1, 32, 13, 4)
      .fill({ color: 0x1c4657 });
    this.coverLayer.addChild(cover);

    // 2. Curved multi-leaf cream bottom & side page-stack leaves
    const stackGfx = new Graphics();
    const layers = Math.max(leftEdgeThickness, rightEdgeThickness);
    for (let i = layers; i >= 1; i--) {
      const t = i / layers;
      const lxOff = t * leftEdgeThickness;
      const rxOff = t * rightEdgeThickness;
      const bDip = t * bottomStackDepth;
      const leafColor = i % 3 === 0 ? 0xc8bca5 : i % 2 === 0 ? 0xdbd1be : 0xe9e1d0;

      // Left curved page-stack leaf
      const leftLeafPts: number[] = [];
      for (let k = 0; k <= steps; k++) {
        const u = 1 - k / steps;
        const p = leftTop[k]!;
        leftLeafPts.push(p.x - lxOff * u * rxVec, p.y - lxOff * u * ryVec + t * 1.5);
      }
      for (let k = steps; k >= 0; k--) {
        const u = 1 - k / steps;
        const p = leftBot[k]!;
        const dip = bDip * (0.28 + 0.72 * Math.pow(u, 0.6));
        leftLeafPts.push(
          p.x - lxOff * u * rxVec + dip * dxVec,
          p.y - lxOff * u * ryVec + dip * dyVec
        );
      }
      stackGfx.poly(leftLeafPts).fill({ color: leafColor });

      // Right curved page-stack leaf
      const rightLeafPts: number[] = [];
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const p = rightTop[k]!;
        rightLeafPts.push(p.x + rxOff * u * rxVec, p.y + rxOff * u * ryVec + t * 1.5);
      }
      for (let k = steps; k >= 0; k--) {
        const u = k / steps;
        const p = rightBot[k]!;
        const dip = bDip * (0.28 + 0.72 * Math.pow(u, 0.6));
        rightLeafPts.push(
          p.x + rxOff * u * rxVec + dip * dxVec,
          p.y + rxOff * u * ryVec + dip * dyVec
        );
      }
      stackGfx.poly(rightLeafPts).fill({ color: leafColor });
    }

    // Crisp leaf edge outline along the bottommost arched page-stack seam
    const bottomSeamPts: number[] = [];
    for (let k = 0; k <= steps; k++) {
      const u = 1 - k / steps;
      const p = leftBot[k]!;
      const dip = bottomStackDepth * (0.28 + 0.72 * Math.pow(u, 0.6));
      bottomSeamPts.push(
        p.x - leftEdgeThickness * u * rxVec + dip * dxVec,
        p.y - leftEdgeThickness * u * ryVec + dip * dyVec
      );
    }
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const p = rightBot[k]!;
      const dip = bottomStackDepth * (0.28 + 0.72 * Math.pow(u, 0.6));
      bottomSeamPts.push(
        p.x + rightEdgeThickness * u * rxVec + dip * dxVec,
        p.y + rightEdgeThickness * u * ryVec + dip * dyVec
      );
    }
    for (let j = 0; j < bottomSeamPts.length; j += 2) {
      const sx = bottomSeamPts[j]!;
      const sy = bottomSeamPts[j + 1]!;
      if (j === 0) stackGfx.moveTo(sx, sy);
      else stackGfx.lineTo(sx, sy);
    }
    stackGfx.stroke({ color: 0x9b8e78, width: 1.1, alpha: 0.7 });
    this.pagesLayer.addChild(stackGfx);

    // 3. Curved left and right paper faces
    const leftPagePoly: number[] = [];
    for (const p of leftTop) leftPagePoly.push(p.x, p.y);
    for (let k = steps; k >= 0; k--) {
      const p = leftBot[k]!;
      leftPagePoly.push(p.x, p.y);
    }

    const rightPagePoly: number[] = [];
    for (const p of rightTop) rightPagePoly.push(p.x, p.y);
    for (let k = steps; k >= 0; k--) {
      const p = rightBot[k]!;
      rightPagePoly.push(p.x, p.y);
    }

    const leftTint = level.theme === 'storybook' ? 0xf6eedf : 0xf5ede0;
    const rightTint = level.theme === 'storybook' ? 0xfaf3e4 : 0xf9f2e5;
    const paperBase = new Graphics()
      .poly(leftPagePoly)
      .fill({ color: leftTint })
      .poly(rightPagePoly)
      .fill({ color: rightTint });
    this.pagesLayer.addChild(paperBase);

    // 4. Masked grain, smooth per-pixel arch/spine shading & sunlit right-page lamp glow
    const spreadMask = new Graphics()
      .poly(leftPagePoly)
      .fill({ color: 0xffffff })
      .poly(rightPagePoly)
      .fill({ color: 0xffffff });

    const maskedOverlay = new Container();
    maskedOverlay.mask = spreadMask;

    const spreadMid = this.perspective.projectPoint(spineX, y + height * 0.5);

    const grainSprite = new Sprite(this.paperGrainTexture);
    grainSprite.anchor.set(0.5);
    grainSprite.position.set(spreadMid.x, spreadMid.y);
    grainSprite.rotation = BOOK_TILT_RAD;
    grainSprite.width = width * 1.08;
    grainSprite.height = height * 1.08;
    grainSprite.alpha = 0.24;

    this.archShadingTexture = this.createArchShadingTexture();
    const archSprite = new Sprite(this.archShadingTexture);
    archSprite.anchor.set(0.5);
    archSprite.position.set(spreadMid.x, spreadMid.y);
    archSprite.rotation = BOOK_TILT_RAD;
    archSprite.width = width * 1.06;
    archSprite.height = height * 1.1;

    const lampCenter = this.perspective.projectPoint(rightEdge - 140, y + 115);
    const pageLampSprite = new Sprite(this.pageLampTexture);
    pageLampSprite.anchor.set(0.5);
    pageLampSprite.position.set(lampCenter.x, lampCenter.y);
    pageLampSprite.rotation = BOOK_TILT_RAD;
    pageLampSprite.width = 760;
    pageLampSprite.height = 540;

    maskedOverlay.addChild(grainSprite, archSprite, pageLampSprite);
    this.pagesLayer.addChild(spreadMask, maskedOverlay);

    // 5. Center stitched spine crease & subtle top/bottom binding V-notches
    const spineGfx = new Graphics()
      .poly([
        spineTopPt.x - 7,
        spineTopPt.y - 2,
        spineTopPt.x + 7,
        spineTopPt.y - 2,
        spineTopPt.x,
        spineTopPt.y + 12,
      ])
      .fill({ color: 0x2a1d14, alpha: 0.36 })
      .poly([
        spineBotPt.x - 8,
        spineBotPt.y + 2,
        spineBotPt.x + 8,
        spineBotPt.y + 2,
        spineBotPt.x,
        spineBotPt.y - 14,
      ])
      .fill({ color: 0x2a1d14, alpha: 0.4 })
      .moveTo(spineTopPt.x, spineTopPt.y)
      .lineTo(spineBotPt.x, spineBotPt.y)
      .stroke({ color: 0x6b5d4c, width: 1.4, alpha: 0.72 });

    for (let sy = y + 48; sy < bottomEdge - 30; sy += 64) {
      const sp = this.perspective.projectPoint(spineX, sy);
      spineGfx.roundRect(sp.x - 1.5, sp.y, 3, 13, 1.5).fill({ color: 0xc5baa6, alpha: 0.8 });
    }
    this.pagesLayer.addChild(spineGfx);

    this.drawThemeMarkings(level);

    // 6. Projected luminous crimson FOOTER AREA horizon beam & label (glow hugs spine V-dip)
    const footerGfx = new Graphics();
    const beamSamples = 32;
    const beamPts: ProjectedBookPoint[] = [];
    for (let i = 0; i <= beamSamples; i++) {
      const bx = x + 12 + ((width - 24) * i) / beamSamples;
      beamPts.push(this.perspective.projectPoint(bx, FOOTER_LAUNCH_Y));
    }

    const traceBeam = (): void => {
      for (let i = 0; i < beamPts.length; i++) {
        const pt = beamPts[i]!;
        if (i === 0) footerGfx.moveTo(pt.x, pt.y);
        else footerGfx.lineTo(pt.x, pt.y);
      }
    };

    // Multi-pass curved crimson neon bloom following the exact book curvature & spine dip
    traceBeam();
    footerGfx.stroke({ color: 0xdc2626, width: 24, alpha: 0.08, cap: 'round' });
    traceBeam();
    footerGfx.stroke({ color: 0xef4444, width: 13, alpha: 0.16, cap: 'round' });
    traceBeam();
    footerGfx.stroke({ color: 0xef4444, width: 6, alpha: 0.3, cap: 'round' });
    traceBeam();
    footerGfx.stroke({ color: 0xef4444, width: 2.6, alpha: 0.96, cap: 'round' });

    for (let i = 0; i <= beamSamples; i++) {
      const bx = FOOTER_RAIL_MIN_X + ((FOOTER_RAIL_MAX_X - FOOTER_RAIL_MIN_X) * i) / beamSamples;
      const pt = this.perspective.projectPoint(bx, FOOTER_LAUNCH_Y);
      if (i === 0) footerGfx.moveTo(pt.x, pt.y);
      else footerGfx.lineTo(pt.x, pt.y);
    }
    footerGfx.stroke({ color: 0xffe4e6, width: 1.2, alpha: 0.92, cap: 'round' });

    const tickMinTop = this.perspective.projectPoint(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y - 7);
    const tickMinBot = this.perspective.projectPoint(FOOTER_RAIL_MIN_X, FOOTER_LAUNCH_Y + 7);
    const tickMaxTop = this.perspective.projectPoint(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y - 7);
    const tickMaxBot = this.perspective.projectPoint(FOOTER_RAIL_MAX_X, FOOTER_LAUNCH_Y + 7);
    footerGfx
      .moveTo(tickMinTop.x, tickMinTop.y)
      .lineTo(tickMinBot.x, tickMinBot.y)
      .moveTo(tickMaxTop.x, tickMaxTop.y)
      .lineTo(tickMaxBot.x, tickMaxBot.y)
      .stroke({ color: 0xef4444, width: 2, alpha: 0.78 });

    const footerTextPos = this.perspective.projectPoint(spineX, FOOTER_LAUNCH_Y - 10);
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
    footerShadow.position.set(footerTextPos.x, footerTextPos.y + 1.5);
    footerShadow.scale.set(footerTextPos.scaleX, footerTextPos.scaleY);
    footerShadow.rotation = BOOK_TILT_RAD;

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
    footerLabel.position.set(footerTextPos.x, footerTextPos.y);
    footerLabel.scale.set(footerTextPos.scaleX, footerTextPos.scaleY);
    footerLabel.rotation = BOOK_TILT_RAD;

    // 7. Projected page numbers, chapter header & marginal notes
    const numStyle = {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 12,
      fill: 0x7c7060,
    };
    const leftNumPos = this.perspective.projectPoint(x + 22, bottomEdge - 24);
    const leftNum = new Text({ text: String(level.pageNumberLeft), style: numStyle });
    leftNum.position.set(leftNumPos.x, leftNumPos.y);
    leftNum.scale.set(leftNumPos.scaleX, leftNumPos.scaleY);
    leftNum.rotation = leftNumPos.slopeAngleRad * 0.45;

    const rightNumPos = this.perspective.projectPoint(rightEdge - 38, bottomEdge - 24);
    const rightNum = new Text({ text: String(level.pageNumberLeft + 1), style: numStyle });
    rightNum.position.set(rightNumPos.x, rightNumPos.y);
    rightNum.scale.set(rightNumPos.scaleX, rightNumPos.scaleY);
    rightNum.rotation = rightNumPos.slopeAngleRad * 0.45;

    const chapterPos = this.perspective.projectPoint(x + 42, y + 20);
    const chapterText = new Text({
      text: level.subjectTitle,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 15,
        fontWeight: '700',
        fill: 0x354052,
      },
    });
    chapterText.position.set(chapterPos.x, chapterPos.y);
    chapterText.scale.set(chapterPos.scaleX, chapterPos.scaleY);
    chapterText.rotation = chapterPos.slopeAngleRad * 0.45;

    const leftNotePos = this.perspective.projectPoint(x + 42, y + 42);
    const leftNote = new Text({
      text: level.leftNote,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 12.5,
        fill: 0x5d564b,
      },
    });
    leftNote.position.set(leftNotePos.x, leftNotePos.y);
    leftNote.scale.set(leftNotePos.scaleX, leftNotePos.scaleY);
    leftNote.rotation = leftNotePos.slopeAngleRad * 0.45;

    const rightNotePos = this.perspective.projectPoint(spineX + 42, y + 24);
    const rightNote = new Text({
      text: level.rightNote,
      style: {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: 12.5,
        fill: 0x5d564b,
      },
    });
    rightNote.position.set(rightNotePos.x, rightNotePos.y);
    rightNote.scale.set(rightNotePos.scaleX, rightNotePos.scaleY);
    rightNote.rotation = rightNotePos.slopeAngleRad * 0.45;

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
    void halfW;
  }

  private redrawTextBlocks(blocks: TextBlockSpec[]): void {
    this.textLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    // Printed book prose sits directly on sunlit parchment with zero box fill or border
    for (const block of blocks) {
      const proj = this.perspective.projectPoint(block.x, block.y);
      const txt = new Text({
        text: block.lines.join('\n'),
        style: {
          fontFamily: '"Palatino Linotype", "Book Antiqua", serif',
          fontSize: 13.5,
          lineHeight: 18.5,
          fill: 0x2b241d,
          wordWrap: true,
          wordWrapWidth: block.width - 14,
        },
      });
      txt.anchor.set(0.5);
      txt.position.set(proj.x, proj.y);
      txt.scale.set(proj.scaleX, proj.scaleY);
      txt.rotation = proj.slopeAngleRad * 0.45;

      this.textLayer.addChild(txt);
    }
  }

  private redrawDiagrams(diagrams: BookDiagramSpec[]): void {
    this.diagramsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    for (const diag of diagrams) {
      const proj = this.perspective.projectPoint(diag.x, diag.y);
      const container = new Container();
      container.position.set(proj.x, proj.y);
      container.scale.set(proj.scaleX, proj.scaleY);
      container.rotation = proj.slopeAngleRad * 0.45;

      const hw = diag.width * 0.5;
      const hh = diag.height * 0.5;
      const g = new Graphics();

      this.drawDiagramArtwork(g, diag, hw, hh);
      container.addChild(g);

      if (diag.caption) {
        const cap = new Text({
          text: diag.caption,
          style: {
            fontFamily: '"Palatino Linotype", "Book Antiqua", serif',
            fontSize: 10.5,
            fontStyle: 'italic',
            fill: 0x5c4b3b,
          },
        });
        cap.anchor.set(0.5, 1);
        cap.position.set(0, hh - 3);
        container.addChild(cap);
      }

      this.diagramsLayer.addChild(container);
    }
  }

  private drawDiagramArtwork(g: Graphics, diag: BookDiagramSpec, hw: number, hh: number): void {
    const ink = 0x463a2e;
    const midInk = 0x6e5b48;
    const cy = -7;
    const rx = Math.max(24, hw - 18);
    const ry = Math.max(18, hh - 20);

    switch (diag.kind) {
      case 'meadow_botany': {
        // Botanical clover stem + 3-leaf trefoil & whisker anatomy curve
        g.ellipse(-rx * 0.35, cy + 2, 16, 12).fill({ color: 0x8ab874, alpha: 0.28 });
        g.moveTo(-rx * 0.35, cy + 20).quadraticCurveTo(-rx * 0.38, cy, -rx * 0.35, cy - 10)
          .stroke({ color: 0x567d46, width: 1.5 });
        g.circle(-rx * 0.35 - 7, cy - 10, 6).fill({ color: 0x8ab874, alpha: 0.6 }).stroke({ color: ink, width: 1.1 })
          .circle(-rx * 0.35 + 7, cy - 10, 6).fill({ color: 0x8ab874, alpha: 0.6 }).stroke({ color: ink, width: 1.1 })
          .circle(-rx * 0.35, cy - 18, 6).fill({ color: 0x8ab874, alpha: 0.6 }).stroke({ color: ink, width: 1.1 });
        // Whisker sensory arc diagram on right side
        g.circle(rx * 0.32, cy, 8).fill({ color: 0xe6a15c, alpha: 0.45 }).stroke({ color: ink, width: 1.1 });
        for (const dy of [-5, 0, 5]) {
          g.moveTo(rx * 0.32 + 7, cy + dy)
            .quadraticCurveTo(rx * 0.62, cy + dy * 1.4, rx * 0.84, cy + dy * 1.8)
            .stroke({ color: midInk, width: 1 });
        }
        break;
      }
      case 'butterfly_study': {
        // Wing-spread sketch on left + marigold petal study on right
        g.ellipse(-rx * 0.48, cy - 3, 12, 8).fill({ color: 0x7ea8be, alpha: 0.5 }).stroke({ color: ink, width: 1.1 })
          .ellipse(-rx * 0.24, cy - 3, 12, 8).fill({ color: 0x7ea8be, alpha: 0.5 }).stroke({ color: ink, width: 1.1 })
          .ellipse(-rx * 0.46, cy + 7, 9, 6).fill({ color: 0xa2c7db, alpha: 0.45 }).stroke({ color: ink, width: 1.1 })
          .ellipse(-rx * 0.26, cy + 7, 9, 6).fill({ color: 0xa2c7db, alpha: 0.45 }).stroke({ color: ink, width: 1.1 })
          .moveTo(-rx * 0.36, cy - 12).lineTo(-rx * 0.36, cy + 14).stroke({ color: ink, width: 1.8 });
        // Dimension callout line & marigold bloom
        g.moveTo(-rx * 0.66, cy + 18).lineTo(-rx * 0.06, cy + 18).stroke({ color: midInk, width: 0.9 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          g.ellipse(rx * 0.42 + Math.cos(a) * 10, cy + Math.sin(a) * 10, 5, 3)
            .fill({ color: 0xe6b44c, alpha: 0.55 }).stroke({ color: ink, width: 0.9 });
        }
        g.circle(rx * 0.42, cy, 5).fill({ color: 0xb8762a, alpha: 0.7 }).stroke({ color: ink, width: 1 });
        break;
      }
      case 'paper_fold': {
        // Origami step diagram with dashed center crease & fold arrows
        const w = Math.min(rx * 0.9, 50);
        const h = Math.min(ry * 0.95, 32);
        g.poly([-w, h, 0, -h, w, h]).fill({ color: 0xf7f2e4, alpha: 0.7 }).stroke({ color: ink, width: 1.3 });
        for (let dy = -h + 4; dy < h; dy += 7) {
          g.moveTo(0, dy).lineTo(0, Math.min(h, dy + 4)).stroke({ color: 0xb84a32, width: 1.2 });
        }
        g.moveTo(-w * 0.72, 4).quadraticCurveTo(-w * 0.25, -14, -4, -4)
          .stroke({ color: 0x3b6d96, width: 1.3 })
          .moveTo(w * 0.72, 4).quadraticCurveTo(w * 0.25, -14, 4, -4)
          .stroke({ color: 0x3b6d96, width: 1.3 });
        break;
      }
      case 'wind_currents': {
        for (let i = -1; i <= 1; i++) {
          const y0 = cy + i * 11;
          g.moveTo(-rx * 0.8, y0 + 4)
            .bezierCurveTo(-rx * 0.3, y0 - 8, rx * 0.2, y0 + 10, rx * 0.78, y0 - 4)
            .stroke({ color: 0x4b7ea6, width: 1.5, alpha: 0.78 });
          g.poly([rx * 0.78, y0 - 4, rx * 0.62, y0 - 8, rx * 0.66, y0]).fill({ color: 0x4b7ea6 });
        }
        break;
      }
      case 'bearing_arc': {
        g.moveTo(-rx * 0.75, cy + 12).lineTo(rx * 0.75, cy + 12).stroke({ color: midInk, width: 1 });
        g.moveTo(0, cy + 16).lineTo(0, cy - 18).stroke({ color: midInk, width: 1 });
        g.moveTo(0, cy + 12).lineTo(rx * 0.5, cy - 14).stroke({ color: 0xc24936, width: 1.8 });
        g.moveTo(0, cy - 6).arc(0, cy + 12, 18, -Math.PI * 0.5, -Math.PI * 0.22).stroke({ color: ink, width: 1.2 });
        break;
      }
      case 'map_scale': {
        const barW = rx * 1.4;
        const barX = -barW * 0.5;
        for (let i = 0; i < 4; i++) {
          const segW = barW / 4;
          g.rect(barX + i * segW, cy - 5, segW, 10)
            .fill({ color: i % 2 === 0 ? ink : 0xf4ecdc, alpha: 0.82 })
            .stroke({ color: ink, width: 1 });
        }
        g.moveTo(-rx * 0.65, cy + 13).quadraticCurveTo(0, cy + 4, rx * 0.65, cy + 13)
          .stroke({ color: 0x627a8f, width: 1.1, alpha: 0.7 });
        break;
      }
      case 'owl_feather': {
        // Quill shaft & asymmetric plumed vane
        g.moveTo(-rx * 0.72, cy + 14).quadraticCurveTo(0, cy + 2, rx * 0.74, cy - 12)
          .stroke({ color: ink, width: 1.8 });
        g.poly([
          -rx * 0.4,
          cy + 8,
          -rx * 0.1,
          cy - 14,
          rx * 0.55,
          cy - 18,
          rx * 0.72,
          cy - 11,
          rx * 0.45,
          cy + 4,
          -rx * 0.15,
          cy + 14,
        ])
          .fill({ color: 0xb08a62, alpha: 0.42 })
          .stroke({ color: midInk, width: 1.1 });
        break;
      }
      case 'night_sky': {
        // Constellation Noctua star graph
        const pts: [number, number][] = [
          [-rx * 0.65, cy + 8],
          [-rx * 0.25, cy - 12],
          [rx * 0.08, cy + 4],
          [rx * 0.42, cy - 14],
          [rx * 0.68, cy + 6],
        ];
        for (let i = 0; i < pts.length - 1; i++) {
          g.moveTo(pts[i]![0], pts[i]![1]).lineTo(pts[i + 1]![0], pts[i + 1]![1])
            .stroke({ color: 0x5c7394, width: 1.1, alpha: 0.75 });
        }
        for (const [sx, sy] of pts) {
          g.circle(sx, sy, 3.5).fill({ color: 0xe6b645 }).stroke({ color: ink, width: 0.9 });
        }
        break;
      }
      case 'bohr_shells': {
        for (const r of [11, 20, 29]) {
          g.circle(0, cy, r).stroke({ color: 0x3b6d96, width: 1.2, alpha: 0.78 });
        }
        g.circle(0, cy, 4).fill({ color: 0xc94a38 });
        g.circle(11, cy, 2.5).fill({ color: ink })
          .circle(0, cy - 20, 2.5).fill({ color: ink })
          .circle(-29, cy, 2.5).fill({ color: ink });
        break;
      }
      case 'spectrum_bars': {
        const colors = [0x4c6ef5, 0x38a3a5, 0x6ab04c, 0xf2b705, 0xe05d44];
        const bw = (rx * 1.4) / colors.length;
        const startX = -rx * 0.7;
        for (let i = 0; i < colors.length; i++) {
          const h = 14 + ((i * 7 + 5) % 18);
          g.rect(startX + i * bw + 3, cy + 14 - h, bw - 6, h)
            .fill({ color: colors[i]!, alpha: 0.75 })
            .stroke({ color: ink, width: 1 });
        }
        g.moveTo(startX, cy + 14).lineTo(-startX, cy + 14).stroke({ color: ink, width: 1.2 });
        break;
      }
      case 'trajectory_arc': {
        g.moveTo(-rx * 0.72, cy + 16)
          .lineTo(-rx * 0.1, cy - 16)
          .lineTo(rx * 0.72, cy + 12)
          .stroke({ color: 0xc94a38, width: 1.6 });
        g.rect(-rx * 0.28, cy - 22, rx * 0.36, 7).fill({ color: 0xd97262, alpha: 0.65 }).stroke({ color: ink, width: 1 });
        break;
      }
      case 'thrust_vector': {
        g.rect(-rx * 0.55, cy - 7, rx * 0.7, 14).fill({ color: 0xe2dcd0 }).stroke({ color: ink, width: 1.2 });
        g.moveTo(rx * 0.15, cy).lineTo(rx * 0.76, cy).stroke({ color: 0xc94a38, width: 2.2 });
        g.poly([rx * 0.78, cy, rx * 0.62, cy - 5, rx * 0.62, cy + 5]).fill({ color: 0xc94a38 });
        break;
      }
      case 'apogee_orbit': {
        g.ellipse(0, cy, rx * 0.75, Math.min(ry * 0.72, 22)).stroke({ color: 0x3b6d96, width: 1.4 });
        g.circle(-rx * 0.25, cy, 7).fill({ color: 0x5c96c9, alpha: 0.8 }).stroke({ color: ink, width: 1 });
        g.circle(rx * 0.75, cy, 3.5).fill({ color: 0xc94a38 });
        break;
      }
      case 'gem_facets': {
        g.poly([-24, cy + 2, -14, cy - 14, 14, cy - 14, 24, cy + 2, 0, cy + 20])
          .fill({ color: 0x72b6e6, alpha: 0.45 })
          .stroke({ color: ink, width: 1.3 });
        g.moveTo(-24, cy + 2).lineTo(24, cy + 2)
          .moveTo(-14, cy - 14).lineTo(-7, cy + 2).lineTo(0, cy + 20)
          .moveTo(14, cy - 14).lineTo(7, cy + 2).lineTo(0, cy + 20)
          .stroke({ color: midInk, width: 1 });
        break;
      }
      case 'exam_rubric': {
        for (let row = 0; row < 3; row++) {
          const ryPos = cy - 12 + row * 12;
          g.rect(-rx * 0.7, ryPos - 4, 8, 8).stroke({ color: ink, width: 1.1 });
          g.moveTo(-rx * 0.7 + 2, ryPos).lineTo(-rx * 0.7 + 4, ryPos + 3).lineTo(-rx * 0.7 + 9, ryPos - 4)
            .stroke({ color: 0x2f7d4d, width: 1.4 });
          g.moveTo(-rx * 0.42, ryPos).lineTo(rx * 0.68, ryPos).stroke({ color: midInk, width: 1.1 });
        }
        break;
      }
    }
  }

  private drawThemeMarkings(level: BookLevelSpec): void {
    const { x, y, width, height, spineX } = BOOK_BOUNDS;
    const gfx = new Graphics();

    const drawProjectedLine = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      segments = 10
    ): void => {
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const pt = this.perspective.projectPoint(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        if (i === 0) gfx.moveTo(pt.x, pt.y);
        else gfx.lineTo(pt.x, pt.y);
      }
    };

    const drawProjectedBox = (bx: number, by: number, bw: number, bh: number): void => {
      drawProjectedLine(bx, by, bx + bw, by, 8);
      drawProjectedLine(bx + bw, by, bx + bw, by + bh, 6);
      drawProjectedLine(bx + bw, by + bh, bx, by + bh, 8);
      drawProjectedLine(bx, by + bh, bx, by, 6);
    };

    if (level.theme === 'ruled' || level.theme === 'lab') {
      const step = 28;
      for (let ly = y + 66; ly < FOOTER_LAUNCH_Y - 26; ly += step) {
        drawProjectedLine(x + 18, ly, spineX - 16, ly, 10);
        gfx.stroke({ color: 0x8fb0d4, width: 1, alpha: 0.34 });
        drawProjectedLine(spineX + 16, ly, x + width - 18, ly, 10);
        gfx.stroke({ color: 0x8fb0d4, width: 1, alpha: 0.34 });
      }
      drawProjectedLine(x + 32, y + 10, x + 32, y + height - 10, 6);
      gfx.stroke({ color: 0xc9645e, width: 1.2, alpha: 0.34 });
    } else if (level.theme === 'grid') {
      const grid = 24;
      for (let gx = x + 24; gx < x + width - 18; gx += grid) {
        if (Math.abs(gx - spineX) < 10) continue;
        drawProjectedLine(gx, y + 16, gx, FOOTER_LAUNCH_Y - 24, 6);
        gfx.stroke({ color: 0x86a89b, width: 0.85, alpha: 0.26 });
      }
      for (let gy = y + 60; gy < FOOTER_LAUNCH_Y - 24; gy += grid) {
        drawProjectedLine(x + 18, gy, spineX - 14, gy, 10);
        gfx.stroke({ color: 0x86a89b, width: 0.85, alpha: 0.26 });
        drawProjectedLine(spineX + 14, gy, x + width - 18, gy, 10);
        gfx.stroke({ color: 0x86a89b, width: 0.85, alpha: 0.26 });
      }
    } else {
      // Storybook & Sketch inner ornamental margin border
      drawProjectedBox(x + 22, y + 64, width * 0.5 - 42, height - 92);
      gfx.stroke({ color: 0xc2b59d, width: 1.1, alpha: 0.38 });
      drawProjectedBox(spineX + 20, y + 52, width * 0.5 - 42, height - 80);
      gfx.stroke({ color: 0xc2b59d, width: 1.1, alpha: 0.38 });
    }

    if (level.theme === 'lab') {
      drawProjectedBox(spineX + 26, y + 50, width * 0.5 - 48, height - 78);
      gfx.stroke({ color: 0x768ea6, width: 1, alpha: 0.3 });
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
    const proj = this.perspective.projectPoint(t.x, t.y);
    const container = new Container();
    container.position.set(proj.x, proj.y);
    container.scale.set(proj.scaleX, proj.scaleY);
    container.rotation = t.angle + BOOK_TILT_RAD;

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
    const proj = this.perspective.projectPoint(e.x, e.y);
    const container = new Container();
    container.position.set(proj.x, proj.y);
    container.scale.set(proj.scaleX, proj.scaleY);
    container.rotation = e.angle + BOOK_TILT_RAD;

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
    const proj = this.perspective.projectPoint(r.x, r.y);
    const container = new Container();
    container.position.set(proj.x, proj.y);
    container.scale.set(proj.scaleX, proj.scaleY);
    container.rotation = r.angle + BOOK_TILT_RAD;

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
