import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { getLocalCutoutPoints, type Point2D } from '../levels/IllustrationSilhouette';
import { distanceToIllustrationEdge, isInsideIllustration } from '../levels/LandingEvaluator';
import type { IllustrationKind, IllustrationTargetSpec } from '../levels/types';
import { BookPerspective } from '../physics/BookPerspective';

type PainterFn = (ctx: CanvasRenderingContext2D, hw: number, hh: number) => void;

const TEXTURE_SCALE = 2;

interface RenderedIllustration {
  spec: IllustrationTargetSpec;
  sprite: Sprite;
  frameGfx: Graphics;
}

/**
 * Renders rich, painterly 2x-DPI Canvas2D watercolor storybook illustrations for each
 * chapter's landing targets—conforming to the book's 3/4 perspective and central spine
 * curve with zero borders at idle, and a subtle green/gold glow ring on approach or hover.
 */
export class StoryIllustrationRenderer {
  readonly root = new Container();
  private pulseTime = 0;
  private lastSharpenerX = 0;
  private lastSharpenerY = 0;
  private lastInsideAny = false;
  private frameLayer = new Container();
  private artLayer = new Container();
  private perspective: BookPerspective = new BookPerspective();
  private renderedItems: RenderedIllustration[] = [];
  private activeTextures: Texture[] = [];

  private readonly painters: Record<IllustrationKind, PainterFn> = {
    cat: (ctx, hw, hh) => this.paintCatMeadow(ctx, hw, hh),
    glider: (ctx, hw, hh) => this.paintGliderScene(ctx, hw, hh),
    compass: (ctx, hw, hh) => this.paintCompassScene(ctx, hw, hh),
    owl: (ctx, hw, hh) => this.paintOwlScene(ctx, hw, hh),
    atom: (ctx, hw, hh) => this.paintAtomScene(ctx, hw, hh),
    rocket: (ctx, hw, hh) => this.paintRocketScene(ctx, hw, hh),
    crown: (ctx, hw, hh) => this.paintCrownScene(ctx, hw, hh),
    trophy: (ctx, hw, hh) => this.paintTrophyScene(ctx, hw, hh),
  };

  private readonly variantPainters: Record<string, PainterFn> = {
    kitten_curious: (ctx, hw, hh) => this.paintCuriousKitten(ctx, hw, hh),
    tuxedo_nap: (ctx, hw, hh) => this.paintTuxedoNap(ctx, hw, hh),
    cloud_balloon: (ctx, hw, hh) => this.paintCloudBalloon(ctx, hw, hh),
    sextant_dial: (ctx, hw, hh) => this.paintSextantDial(ctx, hw, hh),
    owlet_moon: (ctx, hw, hh) => this.paintPineOwlet(ctx, hw, hh),
    molecule_ring: (ctx, hw, hh) => this.paintMoleculeRing(ctx, hw, hh),
    lunar_capsule: (ctx, hw, hh) => this.paintLunarCapsule(ctx, hw, hh),
    signet_seal: (ctx, hw, hh) => this.paintSignetSeal(ctx, hw, hh),
    honors_medal: (ctx, hw, hh) => this.paintHonorsMedal(ctx, hw, hh),
  };

  constructor() {
    this.root.addChild(this.artLayer, this.frameLayer);
  }

  setBookPerspective(perspective: BookPerspective): void {
    this.perspective = perspective;
    this.applyPerspectiveTransforms();
    this.updateFeedback(this.lastSharpenerX, this.lastSharpenerY, this.lastInsideAny, 0);
  }

  setIllustrations(specs: IllustrationTargetSpec[]): void {
    this.clearArtLayer();

    for (const spec of specs) {
      const sprite = this.buildIllustrationSprite(spec);
      const frameGfx = new Graphics();
      this.artLayer.addChild(sprite);
      this.frameLayer.addChild(frameGfx);
      this.renderedItems.push({ spec, sprite, frameGfx });
    }

    this.applyPerspectiveTransforms();
    this.updateFeedback(0, 0, false, 0);
  }

  destroy(): void {
    this.clearArtLayer();
    this.root.destroy({ children: true });
  }

  updateFeedback(
    sharpenerX: number,
    sharpenerY: number,
    insideAny: boolean,
    dtMs: number
  ): void {
    this.lastSharpenerX = sharpenerX;
    this.lastSharpenerY = sharpenerY;
    this.lastInsideAny = insideAny;
    this.pulseTime += dtMs * 0.006;

    for (const { spec, frameGfx } of this.renderedItems) {
      frameGfx.clear();

      const hw = spec.width * 0.5;
      const hh = spec.height * 0.5;
      const isHovering = insideAny && isInsideIllustration(sharpenerX, sharpenerY, spec);
      const edgeDist = distanceToIllustrationEdge(sharpenerX, sharpenerY, spec);
      const maxSpan = Math.max(hw, hh);
      const proximity = isHovering ? 1 : Math.max(0, 1 - edgeDist / (maxSpan * 1.45));

      // Keep storybook illustrations completely borderless at idle
      if (!isHovering && proximity <= 0.45) continue;

      const proj = this.perspective.projectPoint(spec.x, spec.y);
      frameGfx.position.set(proj.x, proj.y);
      frameGfx.rotation = proj.slopeAngleRad * 0.45;
      frameGfx.scale.set(proj.scaleX, proj.scaleY);

      const approachT = isHovering ? 1 : Math.min(1, (proximity - 0.45) / 0.55);
      const pulse = 1 + Math.sin(this.pulseTime * 2.2) * (isHovering ? 0.018 : 0.012);

      const glowColor = isHovering ? 0x34a853 : 0xe8b93a;
      const coreColor = isHovering ? 0x2e854e : 0xd4a12a;

      const outerPts = getLocalCutoutPoints(spec, pulse * 1.05);
      this.traceSmoothClosedContour(frameGfx, outerPts)
        .stroke({ color: glowColor, width: 7, alpha: 0.14 * approachT, join: 'round' });

      const corePts = getLocalCutoutPoints(spec, pulse);
      this.traceSmoothClosedContour(frameGfx, corePts)
        .stroke({
          color: coreColor,
          width: isHovering ? 2.8 : 2,
          alpha: (isHovering ? 0.92 : 0.7) * approachT,
          join: 'round',
        });

      if (isHovering) {
        const fillPts = getLocalCutoutPoints(spec, 1);
        this.traceSmoothClosedContour(frameGfx, fillPts)
          .fill({ color: 0x34a853, alpha: 0.12 });
      }
    }
  }

  private traceSmoothClosedContour(gfx: Graphics, pts: readonly Point2D[]): Graphics {
    if (pts.length < 3) return gfx;
    const last = pts[pts.length - 1]!;
    const first = pts[0]!;
    gfx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i]!;
      const next = pts[(i + 1) % pts.length]!;
      gfx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    return gfx.closePath();
  }

  private applyPerspectiveTransforms(): void {
    for (const { spec, sprite } of this.renderedItems) {
      const proj = this.perspective.projectPoint(spec.x, spec.y);
      sprite.position.set(proj.x, proj.y);
      sprite.scale.set(proj.scaleX / TEXTURE_SCALE, proj.scaleY / TEXTURE_SCALE);
      sprite.rotation = proj.slopeAngleRad * 0.45;
    }
  }

  private clearArtLayer(): void {
    this.artLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
    this.frameLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
    this.renderedItems = [];
    for (const tex of this.activeTextures) {
      tex.destroy(true);
    }
    this.activeTextures = [];
  }

  private buildIllustrationSprite(spec: IllustrationTargetSpec): Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.ceil(spec.width * TEXTURE_SCALE));
    canvas.height = Math.max(2, Math.ceil(spec.height * TEXTURE_SCALE));

    const ctx = canvas.getContext('2d');
    if (ctx) {
      const hw = spec.width * 0.5;
      const hh = spec.height * 0.5;
      ctx.save();
      ctx.scale(TEXTURE_SCALE, TEXTURE_SCALE);
      ctx.translate(hw, hh);
      const painter = (spec.variant && this.variantPainters[spec.variant]) || this.painters[spec.kind];
      painter(ctx, hw, hh);
      if (spec.caption) {
        const isDark = spec.kind === 'rocket' && spec.variant !== 'lunar_capsule';
        this.paintCaption(ctx, hh, spec.caption, isDark);
      }
      ctx.restore();
    }

    const texture = Texture.from(canvas, true);
    this.activeTextures.push(texture);

    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    return sprite;
  }

  private paintCaption(
    ctx: CanvasRenderingContext2D,
    hh: number,
    caption: string,
    lightText = false
  ): void {
    ctx.save();
    ctx.font = 'italic 600 9.5px Georgia, "Palatino Linotype", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = lightText ? 'rgba(248, 236, 198, 0.92)' : 'rgba(62, 46, 30, 0.84)';
    ctx.fillText(caption, 0, hh - 3);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Shared painterly Canvas2D helpers
  // ---------------------------------------------------------------------------

  private drawRadialWash(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    stops: ReadonlyArray<readonly [number, string]>
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSparkle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string,
    alpha = 0.85
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const ox = Math.cos(angle) * r;
      const oy = Math.sin(angle) * r;
      const mx = Math.cos(angle + Math.PI / 4) * (r * 0.28);
      const my = Math.sin(angle + Math.PI / 4) * (r * 0.28);
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
      ctx.lineTo(mx, my);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawFlower(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    petalColor: string,
    petalHighlight: string,
    scale = 1
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Stem & twin leaves
    ctx.strokeStyle = '#508330';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(1.5, 9, -0.5, 16);
    ctx.stroke();

    ctx.fillStyle = '#6da444';
    ctx.beginPath();
    ctx.ellipse(-4, 10, 4.2, 1.9, -0.5, 0, Math.PI * 2);
    ctx.ellipse(4, 11, 3.8, 1.8, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // 5 shaded petals
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * 4.4;
      const py = Math.sin(a) * 4.4;
      const pGrad = ctx.createRadialGradient(px - 0.8, py - 0.8, 0.5, px, py, 4.2);
      pGrad.addColorStop(0, petalHighlight);
      pGrad.addColorStop(1, petalColor);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.ellipse(px, py, 3.6, 2.7, a, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm golden flower center
    const cGrad = ctx.createRadialGradient(-0.8, -0.8, 0.4, 0, 0, 3);
    cGrad.addColorStop(0, '#fff4a3');
    cGrad.addColorStop(0.65, '#f2c138');
    cGrad.addColorStop(1, '#c98718');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawButterfly(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    upperColor: string,
    lowerColor: string,
    accentColor: string,
    tilt: number,
    scale = 1
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);

    // Subtle soft drop shadow
    ctx.fillStyle = 'rgba(72, 54, 34, 0.14)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2.5, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawWingPair = (dir: -1 | 1): void => {
      // Forewing
      const fGrad = ctx.createLinearGradient(0, -8, dir * 11, 2);
      fGrad.addColorStop(0, accentColor);
      fGrad.addColorStop(0.65, upperColor);
      fGrad.addColorStop(1, lowerColor);
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.bezierCurveTo(dir * 5, -11, dir * 14, -9, dir * 10, -1);
      ctx.bezierCurveTo(dir * 9, 3, dir * 3, 2, 0, 1);
      ctx.fill();

      // Hindwing
      ctx.fillStyle = lowerColor;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.bezierCurveTo(dir * 8, 1, dir * 10, 8, dir * 4, 8);
      ctx.bezierCurveTo(dir * 1.5, 8, 0, 4, 0, 1);
      ctx.fill();

      // Delicate wing spot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(dir * 6.2, -3.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    };

    drawWingPair(-1);
    drawWingPair(1);

    // Body & antennae
    ctx.fillStyle = '#3b2e26';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 1.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#4b3b30';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-0.5, -4);
    ctx.quadraticCurveTo(-3, -8, -4.5, -7.5);
    ctx.moveTo(0.5, -4);
    ctx.quadraticCurveTo(3, -8, 4.5, -7.5);
    ctx.stroke();

    ctx.restore();
  }

  private drawCatEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.translate(x, y);

    // Subtle dark outer lash rim
    ctx.fillStyle = '#2d1c12';
    ctx.beginPath();
    ctx.ellipse(0, 0, r + 1.1, r + 0.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich emerald-olive radial iris
    const irisGrad = ctx.createRadialGradient(-r * 0.15, r * 0.25, r * 0.15, 0, 0, r);
    irisGrad.addColorStop(0, '#a6ea6c');
    irisGrad.addColorStop(0.5, '#58ad3f');
    irisGrad.addColorStop(0.86, '#2f7228');
    irisGrad.addColorStop(1, '#1b4719');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper eyelid shadow for depth
    const lidShade = ctx.createLinearGradient(0, -r, 0, 0);
    lidShade.addColorStop(0, 'rgba(20, 35, 16, 0.42)');
    lidShade.addColorStop(1, 'rgba(20, 35, 16, 0)');
    ctx.fillStyle = lidShade;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
    ctx.fill();

    // Almond pupil
    ctx.fillStyle = '#121811';
    ctx.beginPath();
    ctx.ellipse(0, 0.2, r * 0.42, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // Primary & secondary glossy catchlights
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.32, r * 0.28, r * 0.22, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(r * 0.32, r * 0.34, r * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawGlossyGem(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    light: string,
    mid: string,
    dark: string
  ): void {
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, light);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, dark);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(65, 42, 10, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.32, r * 0.28, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---------------------------------------------------------------------------
  // 1. Ginger Tabby Cat in Wildflower Meadow (Ch. 1 Centerpiece)
  // ---------------------------------------------------------------------------

  private paintCatMeadow(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Sunlit watercolor sky aura feathering cleanly to zero before canvas edges
    this.drawRadialWash(ctx, 0, -14, hw * 0.9, hh * 0.82, [
      [0, 'rgba(255, 246, 214, 0.72)'],
      [0.55, 'rgba(244, 240, 206, 0.34)'],
      [1, 'rgba(244, 240, 206, 0)'],
    ]);

    // Soft distant garden foliage bokeh (no hard shapes)
    this.drawRadialWash(ctx, -56, 28, 42, 26, [
      [0, 'rgba(176, 212, 130, 0.52)'],
      [0.65, 'rgba(176, 212, 130, 0.2)'],
      [1, 'rgba(176, 212, 130, 0)'],
    ]);
    this.drawRadialWash(ctx, 56, 30, 40, 25, [
      [0, 'rgba(172, 208, 126, 0.5)'],
      [0.65, 'rgba(172, 208, 126, 0.18)'],
      [1, 'rgba(172, 208, 126, 0)'],
    ]);

    // Layered feathered meadow grass wash (fades to alpha=0 before +/-hh)
    this.drawRadialWash(ctx, 0, hh - 40, hw * 0.9, 34, [
      [0, 'rgba(136, 186, 84, 0.88)'],
      [0.45, 'rgba(156, 204, 102, 0.68)'],
      [0.78, 'rgba(182, 218, 132, 0.28)'],
      [1, 'rgba(182, 218, 132, 0)'],
    ]);
    this.drawRadialWash(ctx, 0, hh - 30, hw * 0.74, 22, [
      [0, 'rgba(104, 156, 58, 0.72)'],
      [0.65, 'rgba(124, 174, 74, 0.35)'],
      [1, 'rgba(124, 174, 74, 0)'],
    ]);

    // Back grass tufts behind cat
    const backGrass = [-76, -60, -44, 46, 62, 78];
    ctx.lineCap = 'round';
    for (const gx of backGrass) {
      ctx.strokeStyle = 'rgba(88, 136, 48, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, 66);
      ctx.quadraticCurveTo(gx - 5, 52, gx - 8, 45);
      ctx.moveTo(gx + 2, 67);
      ctx.quadraticCurveTo(gx + 5, 50, gx + 8, 44);
      ctx.stroke();
    }

    // Curled striped ginger tail
    ctx.save();
    const tailGrad = ctx.createLinearGradient(-76, -14, -22, 56);
    tailGrad.addColorStop(0, '#f8af5c');
    tailGrad.addColorStop(0.5, '#e8822e');
    tailGrad.addColorStop(1, '#c65c14');
    ctx.strokeStyle = tailGrad;
    ctx.lineWidth = 15.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, 54);
    ctx.bezierCurveTo(-76, 52, -78, 12, -59, -12);
    ctx.stroke();

    // Soft upper highlight on tail
    ctx.strokeStyle = 'rgba(255, 224, 168, 0.42)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-36, 48);
    ctx.bezierCurveTo(-72, 42, -74, 14, -60, -9);
    ctx.stroke();

    // Tail tabby stripes
    ctx.strokeStyle = '#9e410d';
    ctx.lineWidth = 3.2;
    const tailBands: ReadonlyArray<[number, number, number, number]> = [
      [-65, 34, -53, 38],
      [-72, 18, -60, 20],
      [-69, 2, -58, 5],
      [-63, -8, -54, -6],
    ];
    for (const [x1, y1, x2, y2] of tailBands) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    // Cream-tipped tail end
    ctx.fillStyle = '#fae7c8';
    ctx.beginPath();
    ctx.arc(-59, -13, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Warm ground contact shadow under cat
    this.drawRadialWash(ctx, 0, 68, 48, 12, [
      [0, 'rgba(54, 82, 28, 0.45)'],
      [0.65, 'rgba(54, 82, 28, 0.18)'],
      [1, 'rgba(54, 82, 28, 0)'],
    ]);

    // Seated haunches
    for (const side of [-1, 1] as const) {
      const hGrad = ctx.createRadialGradient(
        side * 18,
        38,
        4,
        side * 22,
        45,
        25
      );
      hGrad.addColorStop(0, '#f39842');
      hGrad.addColorStop(0.6, '#d97020');
      hGrad.addColorStop(1, '#b55213');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.ellipse(side * 21, 45, 21, 22, side * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main plump ginger torso
    const bodyGrad = ctx.createRadialGradient(-8, 18, 6, 0, 32, 46);
    bodyGrad.addColorStop(0, '#f9ad56');
    bodyGrad.addColorStop(0.55, '#e87f2d');
    bodyGrad.addColorStop(1, '#bf5715');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 31, 35, 39, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft torso & haunch tabby stripes
    ctx.strokeStyle = 'rgba(156, 62, 14, 0.72)';
    ctx.lineWidth = 3.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-31, 19);
    ctx.quadraticCurveTo(-20, 24, -14, 19);
    ctx.moveTo(31, 19);
    ctx.quadraticCurveTo(20, 24, 14, 19);
    ctx.moveTo(-33, 33);
    ctx.quadraticCurveTo(-22, 37, -15, 32);
    ctx.moveTo(33, 33);
    ctx.quadraticCurveTo(22, 37, 15, 32);
    ctx.moveTo(-35, 48);
    ctx.quadraticCurveTo(-26, 51, -20, 46);
    ctx.moveTo(35, 48);
    ctx.quadraticCurveTo(26, 51, 20, 46);
    ctx.stroke();

    // Fluffy cream-ivory chest ruff
    const chestGrad = ctx.createRadialGradient(-3, 24, 4, 0, 32, 28);
    chestGrad.addColorStop(0, '#fffbf2');
    chestGrad.addColorStop(0.7, '#f8ebd2');
    chestGrad.addColorStop(1, '#e6cfb0');
    ctx.fillStyle = chestGrad;
    ctx.beginPath();
    ctx.moveTo(-18, 10);
    ctx.bezierCurveTo(-24, 24, -20, 56, 0, 62);
    ctx.bezierCurveTo(20, 56, 24, 24, 18, 10);
    ctx.quadraticCurveTo(0, 17, -18, 10);
    ctx.fill();

    // Soft chin shadow onto chest
    this.drawRadialWash(ctx, 0, 10, 22, 10, [
      [0, 'rgba(164, 92, 42, 0.24)'],
      [1, 'rgba(164, 92, 42, 0)'],
    ]);

    // Front legs & neat cream paws
    for (const side of [-1, 1] as const) {
      const legGrad = ctx.createLinearGradient(side * 12, 28, side * 12, 64);
      legGrad.addColorStop(0, '#f39c44');
      legGrad.addColorStop(0.7, '#e27b2b');
      legGrad.addColorStop(1, '#f8ead1');
      ctx.fillStyle = legGrad;
      ctx.beginPath();
      ctx.ellipse(side * 12, 48, 9.5, 19, side * -0.05, 0, Math.PI * 2);
      ctx.fill();

      const pawGrad = ctx.createRadialGradient(side * 11, 63, 2, side * 12, 65, 11);
      pawGrad.addColorStop(0, '#fffaf0');
      pawGrad.addColorStop(0.75, '#f2dec0');
      pawGrad.addColorStop(1, '#d8bc97');
      ctx.fillStyle = pawGrad;
      ctx.beginPath();
      ctx.ellipse(side * 12.5, 64.5, 10.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(148, 102, 62, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(side * 10, 63.5);
      ctx.lineTo(side * 10, 70);
      ctx.moveTo(side * 14.5, 63.5);
      ctx.lineTo(side * 14.5, 70);
      ctx.stroke();
    }

    // Ears with warm fur shading, pink inner shell, and cream tufts
    for (const side of [-1, 1] as const) {
      const earGrad = ctx.createLinearGradient(side * 42, -68, side * 12, -26);
      earGrad.addColorStop(0, '#d0671c');
      earGrad.addColorStop(0.6, '#eb8c39');
      earGrad.addColorStop(1, '#f6a754');
      ctx.fillStyle = earGrad;
      ctx.beginPath();
      ctx.moveTo(side * 33, -24);
      ctx.quadraticCurveTo(side * 41, -52, side * 38, -68);
      ctx.quadraticCurveTo(side * 22, -58, side * 10, -44);
      ctx.closePath();
      ctx.fill();

      // Inner pink ear
      const innerGrad = ctx.createLinearGradient(side * 34, -58, side * 16, -32);
      innerGrad.addColorStop(0, '#df8479');
      innerGrad.addColorStop(1, '#f6bcb0');
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.moveTo(side * 29, -31);
      ctx.quadraticCurveTo(side * 34, -49, side * 33, -58);
      ctx.quadraticCurveTo(side * 22, -50, side * 16, -41);
      ctx.closePath();
      ctx.fill();

      // Delicate cream ear tuft
      ctx.fillStyle = '#faebd4';
      ctx.beginPath();
      ctx.ellipse(side * 20, -37, 5, 2.2, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive rounded head
    const headGrad = ctx.createRadialGradient(-8, -32, 6, 0, -24, 40);
    headGrad.addColorStop(0, '#fcb862');
    headGrad.addColorStop(0.55, '#ed8d38');
    headGrad.addColorStop(1, '#cb6218');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(0, -24, 37, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft cheek fluff silhouette
    ctx.fillStyle = '#ef9340';
    ctx.beginPath();
    ctx.ellipse(-28, -17, 11, 9, -0.25, 0, Math.PI * 2);
    ctx.ellipse(28, -17, 11, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Organic curved & tapered forehead tabby stripes + subtle cheek fur markings
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const foreheadMarks: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
      // Center crown stripe
      [[0, -54], [-0.5, -47], [0, -40]],
      // Inner curved brow-crown stripes
      [[-5.5, -53], [-7, -46], [-9.5, -39]],
      [[5.5, -53], [7, -46], [9.5, -39]],
      // Outer gentle temple tabby curves
      [[-11.5, -50], [-14.5, -44], [-17, -38]],
      [[11.5, -50], [14.5, -44], [17, -38]],
    ];

    // Soft feathered pigment under-wash
    ctx.strokeStyle = 'rgba(207, 101, 29, 0.32)';
    ctx.lineWidth = 4.2;
    for (const [p0, p1, p2] of foreheadMarks) {
      if (!p0 || !p1 || !p2) continue;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]);
      ctx.stroke();
    }

    // Tapered soft ginger-russet tabby fur core
    ctx.strokeStyle = 'rgba(199, 90, 22, 0.72)';
    ctx.lineWidth = 2.0;
    for (const [p0, p1, p2] of foreheadMarks) {
      if (!p0 || !p1 || !p2) continue;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]);
      ctx.stroke();
    }

    // Cheek tabby wisps
    ctx.strokeStyle = 'rgba(199, 90, 22, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-34, -26);
    ctx.quadraticCurveTo(-27, -25, -22, -23);
    ctx.moveTo(-35, -19);
    ctx.quadraticCurveTo(-28, -18, -23, -17);
    ctx.moveTo(34, -26);
    ctx.quadraticCurveTo(27, -25, 22, -23);
    ctx.moveTo(35, -19);
    ctx.quadraticCurveTo(28, -18, 23, -17);
    ctx.stroke();
    ctx.restore();

    // Cream muzzle pads & chin
    const muzzleGrad = ctx.createRadialGradient(0, -12, 2, 0, -11, 18);
    muzzleGrad.addColorStop(0, '#fffaf0');
    muzzleGrad.addColorStop(0.75, '#faebd3');
    muzzleGrad.addColorStop(1, '#e8cfa9');
    ctx.fillStyle = muzzleGrad;
    ctx.beginPath();
    ctx.ellipse(-8.5, -12, 11.5, 9, -0.1, 0, Math.PI * 2);
    ctx.ellipse(8.5, -12, 11.5, 9, 0.1, 0, Math.PI * 2);
    ctx.ellipse(0, -8, 10, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle rosy cheek blush
    this.drawRadialWash(ctx, -20, -16, 7, 5, [
      [0, 'rgba(242, 122, 108, 0.3)'],
      [1, 'rgba(242, 122, 108, 0)'],
    ]);
    this.drawRadialWash(ctx, 20, -16, 7, 5, [
      [0, 'rgba(242, 122, 108, 0.3)'],
      [1, 'rgba(242, 122, 108, 0)'],
    ]);

    // Large glossy green eyes
    this.drawCatEye(ctx, -13.5, -27, 7.4);
    this.drawCatEye(ctx, 13.5, -27, 7.4);

    // Cute soft coral-pink nose with highlight
    const noseGrad = ctx.createLinearGradient(0, -18, 0, -11);
    noseGrad.addColorStop(0, '#f38e93');
    noseGrad.addColorStop(1, '#cc5b62');
    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.moveTo(-4.6, -16.5);
    ctx.quadraticCurveTo(0, -18, 4.6, -16.5);
    ctx.quadraticCurveTo(3.2, -13, 0, -11.5);
    ctx.quadraticCurveTo(-3.2, -13, -4.6, -16.5);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.ellipse(-1.2, -15.6, 1.5, 0.7, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Gentle cat smile
    ctx.strokeStyle = '#6c3c1e';
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.moveTo(0, -11.5);
    ctx.lineTo(0, -8.5);
    ctx.moveTo(-7.2, -9.8);
    ctx.quadraticCurveTo(-3.5, -5.8, 0, -8.5);
    ctx.quadraticCurveTo(3.5, -5.8, 7.2, -9.8);
    ctx.stroke();

    // Delicate arched whiskers
    ctx.strokeStyle = 'rgba(130, 88, 56, 0.58)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-17, -14);
    ctx.quadraticCurveTo(-31, -18, -45, -19);
    ctx.moveTo(-18, -11);
    ctx.quadraticCurveTo(-32, -12, -46, -10);
    ctx.moveTo(-16, -8);
    ctx.quadraticCurveTo(-29, -6, -41, -3);
    ctx.moveTo(17, -14);
    ctx.quadraticCurveTo(31, -18, 45, -19);
    ctx.moveTo(18, -11);
    ctx.quadraticCurveTo(32, -12, 46, -10);
    ctx.moveTo(16, -8);
    ctx.quadraticCurveTo(29, -6, 41, -3);
    ctx.stroke();

    // Foreground grass blades & clover leaves
    const frontGrass = [-82, -66, -45, -24, 24, 45, 66, 84];
    for (const gx of frontGrass) {
      ctx.strokeStyle = '#5c9336';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(gx, 78);
      ctx.quadraticCurveTo(gx - 3, 66, gx - 6, 61);
      ctx.moveTo(gx + 2, 79);
      ctx.quadraticCurveTo(gx + 4, 67, gx + 7, 62);
      ctx.stroke();
    }

    // Wildflowers flanking the meadow
    this.drawFlower(ctx, -78, 52, '#e26183', '#ffacc1', 1.05);
    this.drawFlower(ctx, -58, 66, '#e6b128', '#ffe885', 0.92);
    this.drawFlower(ctx, -40, 56, '#876bd6', '#cab8ff', 0.95);
    this.drawFlower(ctx, 44, 64, '#5697db', '#a8d6ff', 0.95);
    this.drawFlower(ctx, 66, 53, '#e26183', '#ffacc1', 1.08);
    this.drawFlower(ctx, 84, 65, '#e6b128', '#ffe885', 0.9);

    // Floating butterflies & sunlit petal sparkles
    this.drawButterfly(ctx, -74, -44, '#f3ad35', '#d97f18', '#ffe585', -0.25, 1.05);
    this.drawButterfly(ctx, 73, -34, '#5ca2e6', '#3a75b8', '#a8dcff', 0.22, 1.0);
    this.drawButterfly(ctx, -82, -16, '#f6cd56', '#df9b26', '#fff2a8', 0.15, 0.72);

    this.drawSparkle(ctx, -46, -64, 3.6, '#f8d878', 0.85);
    this.drawSparkle(ctx, 54, -56, 4.2, '#f8d878', 0.88);
    this.drawSparkle(ctx, 82, 4, 3.2, '#a8d4f8', 0.75);
  }

  // ---------------------------------------------------------------------------
  // 2. Paper Glider in Sunlit Sky (Ch. 2)
  // ---------------------------------------------------------------------------

  private paintGliderScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Feathered sky-blue watercolor backdrop
    this.drawRadialWash(ctx, 0, -6, hw * 0.94, hh * 0.88, [
      [0, 'rgba(182, 222, 250, 0.78)'],
      [0.55, 'rgba(208, 234, 252, 0.48)'],
      [1, 'rgba(208, 234, 252, 0)'],
    ]);

    // Distant feathered rolling hills at lower edge (fade to alpha=0 inside bounds)
    this.drawRadialWash(ctx, -32, hh - 22, 56, 18, [
      [0, 'rgba(164, 204, 152, 0.72)'],
      [0.7, 'rgba(164, 204, 152, 0.3)'],
      [1, 'rgba(164, 204, 152, 0)'],
    ]);
    this.drawRadialWash(ctx, 36, hh - 21, 54, 17, [
      [0, 'rgba(142, 188, 134, 0.75)'],
      [0.7, 'rgba(142, 188, 134, 0.28)'],
      [1, 'rgba(142, 188, 134, 0)'],
    ]);

    // Soft painted cumulus clouds
    const paintCloud = (cx: number, cy: number, s: number): void => {
      const puffs: ReadonlyArray<[number, number, number]> = [
        [-16 * s, 3 * s, 14 * s],
        [0, -4 * s, 18 * s],
        [17 * s, 2 * s, 13 * s],
        [4 * s, 5 * s, 15 * s],
      ];
      for (const [px, py, r] of puffs) {
        const cGrad = ctx.createRadialGradient(cx + px - r * 0.25, cy + py - r * 0.3, 1, cx + px, cy + py, r);
        cGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        cGrad.addColorStop(0.7, 'rgba(242, 248, 255, 0.86)');
        cGrad.addColorStop(1, 'rgba(216, 232, 248, 0)');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(cx + px, cy + py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    paintCloud(-38, -32, 0.95);
    paintCloud(48, 28, 0.85);

    // Swirling breeze ribbon & dotted flight loop
    ctx.strokeStyle = 'rgba(104, 154, 204, 0.62)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-72, 34);
    ctx.bezierCurveTo(-42, 10, -18, 42, -22, 14);
    ctx.bezierCurveTo(-24, -4, -36, -6, -32, 6);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const bx = -66 + i * 12;
      const by = 18 - Math.sin(i * 0.8) * 11;
      ctx.fillStyle = `rgba(74, 126, 178, ${0.42 + i * 0.08})`;
      ctx.beginPath();
      ctx.arc(bx, by, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft cast shadow under glider
    ctx.save();
    ctx.translate(4, 16);
    ctx.rotate(-0.18);
    this.drawRadialWash(ctx, 0, 0, 46, 13, [
      [0, 'rgba(64, 98, 134, 0.24)'],
      [1, 'rgba(64, 98, 134, 0)'],
    ]);
    ctx.restore();

    // Folded ivory paper airplane with crisp gradients
    const topWingGrad = ctx.createLinearGradient(-44, -36, 56, -10);
    topWingGrad.addColorStop(0, '#f5efe2');
    topWingGrad.addColorStop(0.55, '#fffdf7');
    topWingGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = topWingGrad;
    ctx.beginPath();
    ctx.moveTo(58, -15);
    ctx.lineTo(-46, -36);
    ctx.lineTo(-15, 4);
    ctx.closePath();
    ctx.fill();

    // Inner shaded keel fold
    const keelGrad = ctx.createLinearGradient(-15, 4, 40, -15);
    keelGrad.addColorStop(0, '#c6bca9');
    keelGrad.addColorStop(1, '#dfd8c7');
    ctx.fillStyle = keelGrad;
    ctx.beginPath();
    ctx.moveTo(58, -15);
    ctx.lineTo(-15, 4);
    ctx.lineTo(-8, 27);
    ctx.closePath();
    ctx.fill();

    // Lower sunlit wing
    const lowWingGrad = ctx.createLinearGradient(-38, 22, 58, -15);
    lowWingGrad.addColorStop(0, '#e3dac8');
    lowWingGrad.addColorStop(1, '#f7f3e8');
    ctx.fillStyle = lowWingGrad;
    ctx.beginPath();
    ctx.moveTo(58, -15);
    ctx.lineTo(-15, 4);
    ctx.lineTo(-39, 21);
    ctx.closePath();
    ctx.fill();

    // Fine ink outlines & paper crease highlight
    ctx.strokeStyle = '#485b72';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(58, -15);
    ctx.lineTo(-46, -36);
    ctx.lineTo(-15, 4);
    ctx.lineTo(-39, 21);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-15, 4);
    ctx.lineTo(-8, 27);
    ctx.lineTo(58, -15);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-42, -33);
    ctx.lineTo(52, -15);
    ctx.stroke();

    this.drawSparkle(ctx, 52, -32, 3.6, '#ffffff', 0.85);
  }

  // ---------------------------------------------------------------------------
  // 3. Antique Brass Compass on Sea Chart (Ch. 3)
  // ---------------------------------------------------------------------------

  private paintCompassScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Feathered antique parchment sea-chart wash
    this.drawRadialWash(ctx, 0, 2, hw * 0.92, hh * 0.88, [
      [0, 'rgba(226, 198, 148, 0.72)'],
      [0.6, 'rgba(235, 212, 172, 0.42)'],
      [1, 'rgba(235, 212, 172, 0)'],
    ]);

    // Delicate cartographic latitude/longitude lines
    ctx.strokeStyle = 'rgba(150, 122, 78, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-70, -24);
    ctx.quadraticCurveTo(0, -36, 70, -24);
    ctx.moveTo(-72, 26);
    ctx.quadraticCurveTo(0, 38, 72, 26);
    ctx.moveTo(-46, -54);
    ctx.quadraticCurveTo(-56, 0, -46, 56);
    ctx.moveTo(46, -54);
    ctx.quadraticCurveTo(56, 0, 46, 56);
    ctx.stroke();

    // Soft cast shadow under compass
    this.drawRadialWash(ctx, 4, 8, 56, 54, [
      [0, 'rgba(66, 46, 20, 0.34)'],
      [0.75, 'rgba(66, 46, 20, 0.14)'],
      [1, 'rgba(66, 46, 20, 0)'],
    ]);

    // Brass suspension ring & crown stem
    ctx.strokeStyle = '#9c6e1c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -61, 9.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f2cc6c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-1, -62, 9.5, Math.PI * 0.95, Math.PI * 1.85);
    ctx.stroke();

    const stemGrad = ctx.createLinearGradient(-7, -56, 7, -56);
    stemGrad.addColorStop(0, '#8d6118');
    stemGrad.addColorStop(0.45, '#f2ca68');
    stemGrad.addColorStop(1, '#7a5010');
    ctx.fillStyle = stemGrad;
    ctx.fillRect(-6, -55, 12, 8);

    // Brushed metallic brass outer casing
    const bezelGrad = ctx.createLinearGradient(-46, -46, 48, 48);
    bezelGrad.addColorStop(0, '#f8dc84');
    bezelGrad.addColorStop(0.32, '#d8a238');
    bezelGrad.addColorStop(0.68, '#966617');
    bezelGrad.addColorStop(1, '#e8bc54');
    ctx.fillStyle = bezelGrad;
    ctx.beginPath();
    ctx.arc(0, 2, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b4710';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner recessed lip
    ctx.fillStyle = '#8b611a';
    ctx.beginPath();
    ctx.arc(0, 2, 45.5, 0, Math.PI * 2);
    ctx.fill();

    // Warm ivory dial face
    const dialGrad = ctx.createRadialGradient(-10, -8, 4, 0, 2, 44);
    dialGrad.addColorStop(0, '#fffdf5');
    dialGrad.addColorStop(0.75, '#f7edd8');
    dialGrad.addColorStop(1, '#dfcca8');
    ctx.fillStyle = dialGrad;
    ctx.beginPath();
    ctx.arc(0, 2, 43.5, 0, Math.PI * 2);
    ctx.fill();

    // Degree tick ring
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const major = i % 6 === 0;
      const r1 = major ? 34 : 37.5;
      const r2 = 41.5;
      ctx.strokeStyle = major ? '#5a4322' : '#8d754e';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, 2 + Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, 2 + Math.sin(a) * r2);
      ctx.stroke();
    }

    // 8-point sculpted mariner's star rose
    const drawRosePoints = (rot: number, outerR: number, innerR: number, light: string, dark: string): void => {
      for (let i = 0; i < 4; i++) {
        const a = rot + (i * Math.PI) / 2;
        const tipX = Math.cos(a) * outerR;
        const tipY = 2 + Math.sin(a) * outerR;
        const lX = Math.cos(a - Math.PI / 4) * innerR;
        const lY = 2 + Math.sin(a - Math.PI / 4) * innerR;
        const rX = Math.cos(a + Math.PI / 4) * innerR;
        const rY = 2 + Math.sin(a + Math.PI / 4) * innerR;

        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(lX, lY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(rX, rY);
        ctx.closePath();
        ctx.fill();
      }
    };
    drawRosePoints(Math.PI / 4, 27, 7, '#ccb68e', '#947e5a');
    drawRosePoints(0, 32, 7.5, '#6a7c94', '#39485c');

    // Faceted main N/S compass needle (angled slightly for dynamism)
    ctx.save();
    ctx.translate(0, 2);
    ctx.rotate(0.28);

    // North crimson needle
    ctx.fillStyle = '#e2513d';
    ctx.beginPath();
    ctx.moveTo(0, -35);
    ctx.lineTo(-7.5, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#a82b1c';
    ctx.beginPath();
    ctx.moveTo(0, -35);
    ctx.lineTo(7.5, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    // South dark steel needle
    ctx.fillStyle = '#4f6076';
    ctx.beginPath();
    ctx.moveTo(0, 35);
    ctx.lineTo(-7.5, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#25303f';
    ctx.beginPath();
    ctx.moveTo(0, 35);
    ctx.lineTo(7.5, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Domed brass center pivot
    const capGrad = ctx.createRadialGradient(-2, 0, 1, 0, 2, 7.5);
    capGrad.addColorStop(0, '#fff2ad');
    capGrad.addColorStop(0.6, '#d9a438');
    capGrad.addColorStop(1, '#7c5312');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(0, 2, 7, 0, Math.PI * 2);
    ctx.fill();

    // Curved glass glare highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 2, 35, Math.PI * 1.12, Math.PI * 1.48);
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // 4. Woodland Owl under Crescent Moon (Ch. 4)
  // ---------------------------------------------------------------------------

  private paintOwlScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Feathered twilight indigo/periwinkle watercolor sky
    this.drawRadialWash(ctx, 0, -6, hw * 0.92, hh * 0.88, [
      [0, 'rgba(134, 158, 206, 0.72)'],
      [0.58, 'rgba(168, 186, 224, 0.45)'],
      [1, 'rgba(168, 186, 224, 0)'],
    ]);

    // Moonlight aura & clean crescent moon (no destination-out hole punching!)
    this.drawRadialWash(ctx, 48, -42, 30, 30, [
      [0, 'rgba(255, 238, 158, 0.52)'],
      [0.55, 'rgba(255, 238, 158, 0.18)'],
      [1, 'rgba(255, 238, 158, 0)'],
    ]);

    const moonGrad = ctx.createLinearGradient(36, -56, 58, -28);
    moonGrad.addColorStop(0, '#fff4b0');
    moonGrad.addColorStop(1, '#eab942');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(48, -42, 14, Math.PI * 0.32, Math.PI * 1.68, false);
    ctx.bezierCurveTo(42, -52, 42, -32, 48 + Math.cos(Math.PI * 0.32) * 14, -42 + Math.sin(Math.PI * 0.32) * 14);
    ctx.fill();

    // Twinkling stars
    this.drawSparkle(ctx, -56, -46, 3.8, '#fff0a8', 0.9);
    this.drawSparkle(ctx, -38, -24, 2.8, '#fff0a8', 0.8);
    this.drawSparkle(ctx, -18, -56, 3.2, '#fff0a8', 0.85);
    this.drawSparkle(ctx, 14, -52, 2.6, '#fff0a8', 0.78);
    this.drawSparkle(ctx, 64, -14, 3.0, '#fff0a8', 0.82);

    // Gnarly oak branch
    const branchGrad = ctx.createLinearGradient(0, 32, 0, 50);
    branchGrad.addColorStop(0, '#825a38');
    branchGrad.addColorStop(0.5, '#624024');
    branchGrad.addColorStop(1, '#3e2614');
    ctx.strokeStyle = branchGrad;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw + 14, 48);
    ctx.quadraticCurveTo(0, 42, hw - 14, 31);
    ctx.stroke();

    // Painted oak leaves
    const drawLeaf = (lx: number, ly: number, rot: number, color: string): void => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.restore();
    };
    drawLeaf(-54, 38, -0.45, '#6c9c4a');
    drawLeaf(-64, 48, 0.35, '#527d37');
    drawLeaf(54, 24, 0.38, '#6c9c4a');
    drawLeaf(63, 35, -0.3, '#527d37');

    // Owl body & feathered ear tufts
    const owlGrad = ctx.createRadialGradient(-10, -10, 6, 0, 6, 44);
    owlGrad.addColorStop(0, '#9d6d48');
    owlGrad.addColorStop(0.65, '#724b2e');
    owlGrad.addColorStop(1, '#4c2f1b');
    ctx.fillStyle = owlGrad;
    ctx.beginPath();
    ctx.ellipse(0, 6, 33, 40, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ear tufts
    ctx.fillStyle = '#5c3a21';
    ctx.beginPath();
    ctx.moveTo(-26, -24);
    ctx.lineTo(-36, -45);
    ctx.lineTo(-12, -32);
    ctx.closePath();
    ctx.moveTo(26, -24);
    ctx.lineTo(36, -45);
    ctx.lineTo(12, -32);
    ctx.closePath();
    ctx.fill();

    // Folded wings
    for (const side of [-1, 1] as const) {
      const wGrad = ctx.createLinearGradient(side * 22, -12, side * 34, 32);
      wGrad.addColorStop(0, '#7c5334');
      wGrad.addColorStop(1, '#492d19');
      ctx.fillStyle = wGrad;
      ctx.beginPath();
      ctx.ellipse(side * 27, 9, 11.5, 26, side * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft cream belly & scalloped feathers
    const bellyGrad = ctx.createRadialGradient(0, 8, 4, 0, 16, 28);
    bellyGrad.addColorStop(0, '#faf0de');
    bellyGrad.addColorStop(0.75, '#e8d4b4');
    bellyGrad.addColorStop(1, '#c8ae88');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 15, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(132, 96, 64, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const [fx, fy] of [[-9, 6], [9, 6], [0, 14], [-10, 22], [10, 22], [0, 29]] as const) {
      ctx.moveTo(fx - 4.5, fy);
      ctx.quadraticCurveTo(fx, fy + 4.2, fx + 4.5, fy);
    }
    ctx.stroke();

    // Facial disc
    ctx.fillStyle = '#f2e2c8';
    ctx.beginPath();
    ctx.ellipse(-12, -15, 14, 13.5, 0, 0, Math.PI * 2);
    ctx.ellipse(12, -15, 14, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous golden-amber eyes
    for (const side of [-1, 1] as const) {
      const ex = side * 12.5;
      const ey = -15;
      ctx.fillStyle = '#472c18';
      ctx.beginPath();
      ctx.arc(ex, ey, 10.8, 0, Math.PI * 2);
      ctx.fill();

      const eyeGrad = ctx.createRadialGradient(ex - 2, ey - 2, 1.5, ex, ey, 9.5);
      eyeGrad.addColorStop(0, '#fff296');
      eyeGrad.addColorStop(0.65, '#f2bd3a');
      eyeGrad.addColorStop(1, '#c67d18');
      ctx.fillStyle = eyeGrad;
      ctx.beginPath();
      ctx.arc(ex, ey, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#191c22';
      ctx.beginPath();
      ctx.arc(ex, ey, 4.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2, ey - 2.2, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Curved amber beak
    const beakGrad = ctx.createLinearGradient(-4, -8, 4, 4);
    beakGrad.addColorStop(0, '#f5b23d');
    beakGrad.addColorStop(1, '#c26e18');
    ctx.fillStyle = beakGrad;
    ctx.beginPath();
    ctx.moveTo(-4.5, -8);
    ctx.lineTo(4.5, -8);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();

    // Talons gripping branch
    ctx.strokeStyle = '#df9a3c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, 39);
    ctx.lineTo(-14, 47);
    ctx.moveTo(-9.5, 39);
    ctx.lineTo(-9.5, 47);
    ctx.moveTo(9.5, 37);
    ctx.lineTo(9.5, 45);
    ctx.moveTo(14, 37);
    ctx.lineTo(14, 45);
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // 5. Luminous Atomic Orbit (Ch. 5)
  // ---------------------------------------------------------------------------

  private paintAtomScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Feathered cool lab-aqua aura
    this.drawRadialWash(ctx, 0, 0, hw * 0.9, hh * 0.86, [
      [0, 'rgba(164, 214, 248, 0.72)'],
      [0.52, 'rgba(196, 228, 250, 0.36)'],
      [1, 'rgba(196, 228, 250, 0)'],
    ]);
    this.drawRadialWash(ctx, 0, 0, 36, 36, [
      [0, 'rgba(255, 250, 218, 0.65)'],
      [1, 'rgba(255, 250, 218, 0)'],
    ]);

    // Three tilted orbital ellipses with gradient glow
    const angles = [-0.52, 0.52, Math.PI * 0.5];
    for (const rot of angles) {
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = 'rgba(46, 104, 152, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 60, 21, 0, 0, Math.PI * 2);
      ctx.stroke();

      const ringGrad = ctx.createLinearGradient(-60, 0, 60, 0);
      ringGrad.addColorStop(0, '#2a5a85');
      ringGrad.addColorStop(0.5, '#68b2e8');
      ringGrad.addColorStop(1, '#2a5a85');
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 60, 21, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3D-shaded nucleus spheres
    const nucleons: ReadonlyArray<{ x: number; y: number; r: number; l: string; m: string; d: string }> = [
      { x: -5, y: -5, r: 7.5, l: '#ffad9c', m: '#dc583e', d: '#8f2514' },
      { x: 6, y: 4, r: 7.5, l: '#a8d8ff', m: '#3c7ab0', d: '#1c4469' },
      { x: -2, y: 6, r: 6.5, l: '#ffe99c', m: '#e8ad36', d: '#9c6812' },
      { x: 5, y: -6, r: 6.2, l: '#a8d8ff', m: '#4a8bc2', d: '#23527d' },
      { x: 0, y: 0, r: 7.2, l: '#ffad9c', m: '#e46248', d: '#9a2916' },
    ];
    for (const n of nucleons) {
      this.drawGlossyGem(ctx, n.x, n.y, n.r, n.l, n.m, n.d);
    }

    // Glowing orbiting electrons
    const electrons: ReadonlyArray<{ x: number; y: number; l: string; m: string; d: string }> = [
      { x: 52, y: -30, l: '#c4ecff', m: '#3484c4', d: '#19456e' },
      { x: -52, y: -30, l: '#ffd6c4', m: '#e25c42', d: '#8f2715' },
      { x: 0, y: 60, l: '#c4ecff', m: '#3484c4', d: '#19456e' },
    ];
    for (const el of electrons) {
      this.drawRadialWash(ctx, el.x, el.y, 11, 11, [
        [0, 'rgba(116, 194, 250, 0.55)'],
        [1, 'rgba(116, 194, 250, 0)'],
      ]);
      this.drawGlossyGem(ctx, el.x, el.y, 5.2, el.l, el.m, el.d);
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Cosmic Space Rocket (Ch. 6)
  // ---------------------------------------------------------------------------

  private paintRocketScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Deep indigo nebula wash feathering softly to transparent at edges (no dark rectangle!)
    this.drawRadialWash(ctx, 0, 0, hw * 0.94, hh * 0.92, [
      [0, 'rgba(28, 42, 78, 0.94)'],
      [0.56, 'rgba(42, 62, 108, 0.82)'],
      [0.82, 'rgba(72, 96, 146, 0.34)'],
      [1, 'rgba(72, 96, 146, 0)'],
    ]);

    // Soft distant pastel planet
    const planetGrad = ctx.createRadialGradient(-52, -37, 2, -48, -34, 11);
    planetGrad.addColorStop(0, '#c6e2ff');
    planetGrad.addColorStop(0.7, '#6f96c8');
    planetGrad.addColorStop(1, '#3b5784');
    ctx.fillStyle = planetGrad;
    ctx.beginPath();
    ctx.arc(-48, -34, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling golden stars
    for (const [sx, sy, sr] of [
      [-56, 18, 3.2],
      [48, -42, 3.8],
      [56, 10, 2.8],
      [-20, -56, 3.4],
      [26, 46, 3.0],
      [-60, -10, 2.5],
    ] as const) {
      this.drawSparkle(ctx, sx, sy, sr, '#ffe896', 0.92);
    }

    // Fiery exhaust plume & launch smoke
    const flameGrad = ctx.createLinearGradient(0, 32, 0, 64);
    flameGrad.addColorStop(0, '#fff7a8');
    flameGrad.addColorStop(0.45, '#f8a52a');
    flameGrad.addColorStop(1, 'rgba(222, 72, 24, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-11, 32);
    ctx.quadraticCurveTo(0, 68, 11, 32);
    ctx.closePath();
    ctx.fill();

    for (const [cx, cy, cr] of [
      [-15, 56, 11],
      [15, 56, 11],
      [0, 60, 13],
    ] as const) {
      const sGrad = ctx.createRadialGradient(cx - 2, cy - 3, 2, cx, cy, cr);
      sGrad.addColorStop(0, 'rgba(248, 250, 252, 0.92)');
      sGrad.addColorStop(0.7, 'rgba(206, 216, 228, 0.65)');
      sGrad.addColorStop(1, 'rgba(206, 216, 228, 0)');
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swept crimson stabilizer fins
    for (const side of [-1, 1] as const) {
      const finGrad = ctx.createLinearGradient(side * 16, 10, side * 34, 36);
      finGrad.addColorStop(0, '#e35440');
      finGrad.addColorStop(1, '#982518');
      ctx.fillStyle = finGrad;
      ctx.beginPath();
      ctx.moveTo(side * 17, 10);
      ctx.quadraticCurveTo(side * 33, 24, side * 32, 37);
      ctx.lineTo(side * 13, 31);
      ctx.closePath();
      ctx.fill();
    }

    // Cylindrical cream-silver rocket hull
    const hullGrad = ctx.createLinearGradient(-20, 0, 20, 0);
    hullGrad.addColorStop(0, '#cfc8bc');
    hullGrad.addColorStop(0.32, '#ffffff');
    hullGrad.addColorStop(0.68, '#f0ebe0');
    hullGrad.addColorStop(1, '#a9a195');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.ellipse(0, 1, 20, 40, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crimson nose cone
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 1, 20, 40, 0, 0, Math.PI * 2);
    ctx.clip();
    const noseGrad = ctx.createLinearGradient(-16, -42, 16, -22);
    noseGrad.addColorStop(0, '#f26a56');
    noseGrad.addColorStop(0.5, '#cc3a28');
    noseGrad.addColorStop(1, '#8c1e12');
    ctx.fillStyle = noseGrad;
    ctx.fillRect(-22, -46, 44, 24);
    ctx.fillRect(-22, 14, 44, 4.5);
    ctx.restore();

    // Glossy porthole window
    const rimGrad = ctx.createLinearGradient(-10, -14, 10, 6);
    rimGrad.addColorStop(0, '#9cb0c4');
    rimGrad.addColorStop(1, '#3b4d62');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(0, -4, 11, 0, Math.PI * 2);
    ctx.fill();

    this.drawGlossyGem(ctx, 0, -4, 8.2, '#d8f2ff', '#5ba5de', '#265c8a');
  }

  // ---------------------------------------------------------------------------
  // 7. Royal Crown on Velvet Cushion (Ch. 7)
  // ---------------------------------------------------------------------------

  private paintCrownScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Warm golden radial halo
    this.drawRadialWash(ctx, 0, -2, hw * 0.9, hh * 0.86, [
      [0, 'rgba(252, 224, 142, 0.72)'],
      [0.6, 'rgba(252, 224, 142, 0.28)'],
      [1, 'rgba(252, 224, 142, 0)'],
    ]);

    // Soft cast shadow under cushion
    this.drawRadialWash(ctx, 0, 46, 56, 12, [
      [0, 'rgba(72, 34, 22, 0.34)'],
      [1, 'rgba(72, 34, 22, 0)'],
    ]);

    // Plush tufted crimson velvet cushion
    const cushionGrad = ctx.createRadialGradient(-12, 22, 8, 0, 30, 56);
    cushionGrad.addColorStop(0, '#cc3d46');
    cushionGrad.addColorStop(0.6, '#99222c');
    cushionGrad.addColorStop(1, '#631118');
    ctx.fillStyle = cushionGrad;
    ctx.beginPath();
    ctx.roundRect(-52, 14, 104, 32, 15);
    ctx.fill();
    ctx.strokeStyle = '#521016';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Gold corner tassels
    for (const side of [-1, 1] as const) {
      this.drawGlossyGem(ctx, side * 52, 30, 5.2, '#fff0a4', '#e4b13c', '#8f5e10');
    }

    // Back crown points for 3D depth
    ctx.fillStyle = '#9e6b14';
    ctx.beginPath();
    ctx.moveTo(-30, 14);
    ctx.lineTo(-28, -16);
    ctx.lineTo(-10, 4);
    ctx.lineTo(0, -18);
    ctx.lineTo(10, 4);
    ctx.lineTo(28, -16);
    ctx.lineTo(30, 14);
    ctx.closePath();
    ctx.fill();

    // Sculpted gold crown foreground
    const crownGrad = ctx.createLinearGradient(-44, -24, 44, 18);
    crownGrad.addColorStop(0, '#ffe98a');
    crownGrad.addColorStop(0.35, '#eec042');
    crownGrad.addColorStop(0.7, '#c78a1a');
    crownGrad.addColorStop(1, '#f2ca58');
    ctx.fillStyle = crownGrad;
    ctx.beginPath();
    ctx.moveTo(-40, 16);
    ctx.lineTo(-46, -24);
    ctx.lineTo(-18, -3);
    ctx.lineTo(0, -36);
    ctx.lineTo(18, -3);
    ctx.lineTo(46, -24);
    ctx.lineTo(40, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7e5410';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Embossed crown base rim
    const bandGrad = ctx.createLinearGradient(-40, 10, 40, 10);
    bandGrad.addColorStop(0, '#b97e18');
    bandGrad.addColorStop(0.5, '#ffe588');
    bandGrad.addColorStop(1, '#b97e18');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(-40, 10, 80, 7.5);

    // Jewels & pearls
    this.drawGlossyGem(ctx, 0, -38, 5.6, '#ffb8b8', '#d93838', '#781414');
    this.drawGlossyGem(ctx, -46, -26, 4.6, '#b8e2ff', '#3c86cc', '#194270');
    this.drawGlossyGem(ctx, 46, -26, 4.6, '#b8e2ff', '#3c86cc', '#194270');
    this.drawGlossyGem(ctx, 0, 3, 5.4, '#b8ffd6', '#33995b', '#14522d');
    this.drawGlossyGem(ctx, -20, 13.8, 2.8, '#ffffff', '#f4ebd8', '#bba989');
    this.drawGlossyGem(ctx, 20, 13.8, 2.8, '#ffffff', '#f4ebd8', '#bba989');
  }

  // ---------------------------------------------------------------------------
  // 8. Grand Champion Trophy Cup (Ch. 8)
  // ---------------------------------------------------------------------------

  private paintTrophyScene(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    // Celebratory champagne-gold burst aura
    this.drawRadialWash(ctx, 0, -8, hw * 0.9, hh * 0.88, [
      [0, 'rgba(254, 232, 154, 0.76)'],
      [0.58, 'rgba(252, 224, 138, 0.32)'],
      [1, 'rgba(252, 224, 138, 0)'],
    ]);

    // Sparkles
    this.drawSparkle(ctx, -48, -40, 4.2, '#f5bc38', 0.9);
    this.drawSparkle(ctx, 48, -40, 4.2, '#f5bc38', 0.9);
    this.drawSparkle(ctx, -54, 2, 3.4, '#f5bc38', 0.8);
    this.drawSparkle(ctx, 54, 2, 3.4, '#f5bc38', 0.8);

    // Ground shadow
    this.drawRadialWash(ctx, 0, 56, 42, 9, [
      [0, 'rgba(66, 42, 18, 0.34)'],
      [1, 'rgba(66, 42, 18, 0)'],
    ]);

    // Polished mahogany podium & brass plaque
    const woodGrad = ctx.createLinearGradient(-36, 28, 36, 54);
    woodGrad.addColorStop(0, '#855836');
    woodGrad.addColorStop(0.5, '#623d22');
    woodGrad.addColorStop(1, '#3e2412');
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.roundRect(-36, 30, 72, 24, 3);
    ctx.roundRect(-24, 20, 48, 12, 2);
    ctx.fill();

    const plaqueGrad = ctx.createLinearGradient(-16, 36, 16, 46);
    plaqueGrad.addColorStop(0, '#fff0a6');
    plaqueGrad.addColorStop(0.5, '#e8b642');
    plaqueGrad.addColorStop(1, '#b57e18');
    ctx.fillStyle = plaqueGrad;
    ctx.beginPath();
    ctx.roundRect(-16, 36, 32, 10, 2);
    ctx.fill();

    // Laurel leaves flanking base
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#629848';
      ctx.beginPath();
      ctx.ellipse(side * 33, 18, 8.5, 4.2, side * -0.35, 0, Math.PI * 2);
      ctx.ellipse(side * 28, 11, 7.2, 3.6, side * -0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sculpted gold cup handles
    ctx.strokeStyle = '#d49a24';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(-27, -14, 14, Math.PI * 0.48, Math.PI * 1.52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(27, -14, 14, -Math.PI * 0.52, Math.PI * 0.52);
    ctx.stroke();

    // Stem & fluted golden cup bowl
    const cupGrad = ctx.createLinearGradient(-28, -36, 28, 2);
    cupGrad.addColorStop(0, '#c88c1a');
    cupGrad.addColorStop(0.28, '#fff3b2');
    cupGrad.addColorStop(0.58, '#edb838');
    cupGrad.addColorStop(0.85, '#b67912');
    cupGrad.addColorStop(1, '#f4d268');

    ctx.fillStyle = cupGrad;
    ctx.fillRect(-6, 2, 12, 18);

    ctx.beginPath();
    ctx.moveTo(-29, -36);
    ctx.lineTo(29, -36);
    ctx.quadraticCurveTo(25, -4, 18, 3);
    ctx.lineTo(-18, 3);
    ctx.quadraticCurveTo(-25, -4, -29, -36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8b5e12';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rim highlight
    ctx.fillStyle = '#fff1a8';
    ctx.beginPath();
    ctx.ellipse(0, -36, 29, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9c6e18';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // Secondary Inset Vignette Painters (Ch. 1 – Ch. 8)
  // ---------------------------------------------------------------------------

  private paintCuriousKitten(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 12, hw * 0.88, hh * 0.72, [
      [0, 'rgba(166, 210, 114, 0.72)'],
      [0.62, 'rgba(198, 228, 152, 0.34)'],
      [1, 'rgba(198, 228, 152, 0)'],
    ]);

    // Curled cream-ginger tail
    ctx.strokeStyle = '#e58838';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, 24);
    ctx.bezierCurveTo(-40, 22, -40, 0, -28, -8);
    ctx.stroke();

    // Soft ground shadow
    this.drawRadialWash(ctx, 0, 28, 26, 7, [
      [0, 'rgba(58, 86, 30, 0.35)'],
      [1, 'rgba(58, 86, 30, 0)'],
    ]);

    // Seated kitten body & cream bib
    const bGrad = ctx.createRadialGradient(-4, 6, 3, 0, 12, 24);
    bGrad.addColorStop(0, '#ffd8a8');
    bGrad.addColorStop(0.55, '#f29f4c');
    bGrad.addColorStop(1, '#ce6b20');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.ellipse(0, 14, 19, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9ec';
    ctx.beginPath();
    ctx.ellipse(0, 15, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Paws
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.ellipse(-7, 29, 6, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(7, 29, 6, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    for (const s of [-1, 1] as const) {
      ctx.fillStyle = '#e27f2e';
      ctx.beginPath();
      ctx.moveTo(s * 18, -12);
      ctx.lineTo(s * 23, -36);
      ctx.lineTo(s * 5, -24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5b3a8';
      ctx.beginPath();
      ctx.moveTo(s * 16, -15);
      ctx.lineTo(s * 19.5, -30);
      ctx.lineTo(s * 8, -22);
      ctx.closePath();
      ctx.fill();
    }

    // Round kitten head
    const hGrad = ctx.createRadialGradient(-4, -18, 4, 0, -13, 24);
    hGrad.addColorStop(0, '#ffca82');
    hGrad.addColorStop(0.6, '#f09440');
    hGrad.addColorStop(1, '#ce691d');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.ellipse(0, -13, 21, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9ee';
    ctx.beginPath();
    ctx.ellipse(-5, -6, 6.5, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(5, -6, 6.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    this.drawCatEye(ctx, -7.8, -14, 4.6);
    this.drawCatEye(ctx, 7.8, -14, 4.6);

    ctx.fillStyle = '#eb7c83';
    ctx.beginPath();
    ctx.arc(0, -8.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    this.drawFlower(ctx, -34, 24, '#e56888', '#ffb4c8', 0.78);
    this.drawFlower(ctx, 34, 24, '#e6b128', '#ffe885', 0.78);
    this.drawButterfly(ctx, 32, -24, '#f3ad35', '#d97f18', '#ffe585', 0.2, 0.78);
    ctx.restore();
  }

  private paintTuxedoNap(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 10, hw * 0.88, hh * 0.72, [
      [0, 'rgba(158, 204, 118, 0.72)'],
      [0.65, 'rgba(194, 224, 158, 0.32)'],
      [1, 'rgba(194, 224, 158, 0)'],
    ]);

    this.drawRadialWash(ctx, 0, 22, 36, 10, [
      [0, 'rgba(46, 70, 28, 0.32)'],
      [1, 'rgba(46, 70, 28, 0)'],
    ]);

    // Curled dark slate-black sleeping body
    const napGrad = ctx.createRadialGradient(-6, 4, 4, 0, 10, 32);
    napGrad.addColorStop(0, '#5a616e');
    napGrad.addColorStop(0.55, '#343942');
    napGrad.addColorStop(1, '#1d2026');
    ctx.fillStyle = napGrad;
    ctx.beginPath();
    ctx.ellipse(2, 10, 28, 17, 0.05, 0, Math.PI * 2);
    ctx.fill();

    // Wrapped tail tip
    ctx.strokeStyle = '#333842';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, 12);
    ctx.quadraticCurveTo(32, 24, 6, 24);
    ctx.stroke();
    ctx.fillStyle = '#faf6ee';
    ctx.beginPath();
    ctx.arc(4, 24, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Tucked head
    ctx.fillStyle = '#2d323b';
    ctx.beginPath();
    ctx.ellipse(-14, 4, 15, 13, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // Ears
    ctx.beginPath();
    ctx.moveTo(-25, -4);
    ctx.lineTo(-27, -18);
    ctx.lineTo(-16, -9);
    ctx.closePath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(-6, -20);
    ctx.lineTo(-2, -6);
    ctx.closePath();
    ctx.fill();

    // White tuxedo muzzle & paw
    ctx.fillStyle = '#fcf8ef';
    ctx.beginPath();
    ctx.ellipse(-15, 10, 9, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(-4, 19, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Peaceful closed eyes
    ctx.strokeStyle = '#181a1f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-19, 4, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-10, 4, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    this.drawFlower(ctx, -34, 18, '#876bd6', '#cab8ff', 0.72);
    this.drawFlower(ctx, 32, 16, '#e56888', '#ffb4c8', 0.72);
    this.drawSparkle(ctx, 20, -22, 3.4, '#f5c84e', 0.85);
    this.drawSparkle(ctx, 30, -30, 2.4, '#f5c84e', 0.72);
    ctx.restore();
  }

  private paintCloudBalloon(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.88, hh * 0.82, [
      [0, 'rgba(176, 220, 250, 0.75)'],
      [0.65, 'rgba(212, 236, 252, 0.34)'],
      [1, 'rgba(212, 236, 252, 0)'],
    ]);

    // Wicker basket & suspension ropes
    ctx.strokeStyle = '#6b4c2e';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-7, 12);
    ctx.lineTo(-5, 22);
    ctx.moveTo(7, 12);
    ctx.lineTo(5, 22);
    ctx.stroke();

    ctx.fillStyle = '#a8743e';
    ctx.beginPath();
    ctx.roundRect(-6, 22, 12, 8, 2);
    ctx.fill();

    // Envelope with warm watercolor stripes
    const envGrad = ctx.createRadialGradient(-8, -14, 4, 0, -10, 28);
    envGrad.addColorStop(0, '#ffe38a');
    envGrad.addColorStop(0.55, '#e85d44');
    envGrad.addColorStop(1, '#9e281a');
    ctx.fillStyle = envGrad;
    ctx.beginPath();
    ctx.moveTo(-7, 12);
    ctx.bezierCurveTo(-28, -2, -26, -34, 0, -34);
    ctx.bezierCurveTo(26, -34, 28, -2, 7, 12);
    ctx.closePath();
    ctx.fill();

    // Center cream rib
    ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, -12, 7, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private paintSextantDial(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.88, hh * 0.82, [
      [0, 'rgba(224, 198, 148, 0.72)'],
      [0.65, 'rgba(235, 212, 172, 0.34)'],
      [1, 'rgba(235, 212, 172, 0)'],
    ]);

    // Brass sundial base
    const dialGrad = ctx.createRadialGradient(-6, -6, 3, 0, 4, 30);
    dialGrad.addColorStop(0, '#fff0a4');
    dialGrad.addColorStop(0.65, '#d69c32');
    dialGrad.addColorStop(1, '#7c5212');
    ctx.fillStyle = dialGrad;
    ctx.beginPath();
    ctx.arc(0, 4, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5e3d0d';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#fbf4e2';
    ctx.beginPath();
    ctx.arc(0, 4, 23, 0, Math.PI * 2);
    ctx.fill();

    // Gnomon triangle & shadow
    ctx.fillStyle = 'rgba(84, 62, 34, 0.26)';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(18, 14);
    ctx.lineTo(2, 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#a87420';
    ctx.beginPath();
    ctx.moveTo(-2, 8);
    ctx.lineTo(0, -16);
    ctx.lineTo(12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private paintPineOwlet(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.88, hh * 0.82, [
      [0, 'rgba(134, 158, 206, 0.68)'],
      [0.65, 'rgba(168, 186, 224, 0.32)'],
      [1, 'rgba(168, 186, 224, 0)'],
    ]);

    // Pine twig
    ctx.strokeStyle = '#5c3c22';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, 24);
    ctx.lineTo(42, 18);
    ctx.stroke();

    // Fluffy round owlet
    const owGrad = ctx.createRadialGradient(-4, -4, 4, 0, 2, 26);
    owGrad.addColorStop(0, '#b58760');
    owGrad.addColorStop(0.65, '#825838');
    owGrad.addColorStop(1, '#52341e');
    ctx.fillStyle = owGrad;
    ctx.beginPath();
    ctx.ellipse(0, 2, 21, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f5e7cf';
    ctx.beginPath();
    ctx.ellipse(0, 7, 13, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const s of [-1, 1] as const) {
      ctx.fillStyle = '#f8d24c';
      ctx.beginPath();
      ctx.arc(s * 7.5, -8, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1d22';
      ctx.beginPath();
      ctx.arc(s * 7.5, -8, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * 7.5 - 1.3, -9.3, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#e08b28';
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.lineTo(3, -3);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();

    this.drawSparkle(ctx, -32, -26, 3.2, '#fff0a8', 0.85);
    this.drawSparkle(ctx, 30, -24, 3.4, '#fff0a8', 0.85);
    ctx.restore();
  }

  private paintMoleculeRing(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.88, hh * 0.82, [
      [0, 'rgba(164, 214, 248, 0.68)'],
      [0.65, 'rgba(196, 228, 250, 0.32)'],
      [1, 'rgba(196, 228, 250, 0)'],
    ]);

    const r = 23;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }

    // Bonds
    ctx.strokeStyle = '#3d6b94';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const p0 = pts[i]!;
      const p1 = pts[(i + 1) % 6]!;
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
    }
    ctx.stroke();

    // Inner resonance ring
    ctx.strokeStyle = 'rgba(72, 134, 188, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shaded atom nodes
    for (let i = 0; i < 6; i++) {
      const p = pts[i]!;
      const isAlt = i % 2 === 0;
      this.drawGlossyGem(
        ctx,
        p[0],
        p[1],
        isAlt ? 6.2 : 5.4,
        isAlt ? '#b8e2ff' : '#ffb8a8',
        isAlt ? '#3b82be' : '#df5840',
        isAlt ? '#1a4268' : '#8c2212'
      );
    }
    ctx.restore();
  }

  private paintLunarCapsule(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.9, hh * 0.86, [
      [0, 'rgba(32, 46, 82, 0.92)'],
      [0.64, 'rgba(54, 76, 124, 0.56)'],
      [1, 'rgba(54, 76, 124, 0)'],
    ]);

    // Lunar horizon curve
    ctx.fillStyle = 'rgba(202, 208, 222, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 32, 44, 12, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Lander legs
    ctx.strokeStyle = '#d4a644';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.lineTo(-22, 22);
    ctx.moveTo(12, 8);
    ctx.lineTo(22, 22);
    ctx.stroke();

    // Gold-foil descent stage
    const baseGrad = ctx.createLinearGradient(-15, 0, 15, 12);
    baseGrad.addColorStop(0, '#ffe47a');
    baseGrad.addColorStop(0.5, '#d69926');
    baseGrad.addColorStop(1, '#855810');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.roundRect(-15, -2, 30, 12, 3);
    ctx.fill();

    // Silver ascent cabin
    const cabGrad = ctx.createLinearGradient(-12, -22, 12, -2);
    cabGrad.addColorStop(0, '#ffffff');
    cabGrad.addColorStop(0.6, '#d2d8e2');
    cabGrad.addColorStop(1, '#8590a0');
    ctx.fillStyle = cabGrad;
    ctx.beginPath();
    ctx.roundRect(-12, -21, 24, 19, 6);
    ctx.fill();

    this.drawGlossyGem(ctx, 0, -12, 4.5, '#d6f2ff', '#4c98d6', '#1e4a76');
    this.drawSparkle(ctx, -34, -24, 2.8, '#ffe896', 0.9);
    this.drawSparkle(ctx, 34, -20, 3.2, '#ffe896', 0.9);
    ctx.restore();
  }

  private paintSignetSeal(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.88, hh * 0.82, [
      [0, 'rgba(250, 224, 145, 0.65)'],
      [0.65, 'rgba(250, 224, 145, 0.25)'],
      [1, 'rgba(250, 224, 145, 0)'],
    ]);

    // Gold-trimmed swallowtail ribbons
    ctx.fillStyle = '#2d4f8a';
    ctx.beginPath();
    ctx.moveTo(-14, 10);
    ctx.lineTo(-22, 32);
    ctx.lineTo(-10, 26);
    ctx.lineTo(-2, 32);
    ctx.lineTo(-4, 10);
    ctx.closePath();
    ctx.moveTo(4, 10);
    ctx.lineTo(2, 32);
    ctx.lineTo(10, 26);
    ctx.lineTo(22, 32);
    ctx.lineTo(14, 10);
    ctx.closePath();
    ctx.fill();

    // Scalloped crimson wax seal
    const waxGrad = ctx.createRadialGradient(-6, -8, 4, 0, 0, 28);
    waxGrad.addColorStop(0, '#e34c54');
    waxGrad.addColorStop(0.65, '#a61c26');
    waxGrad.addColorStop(1, '#680e16');
    ctx.fillStyle = waxGrad;
    ctx.beginPath();
    ctx.arc(0, -2, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 198, 186, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -2, 19.5, 0, Math.PI * 2);
    ctx.stroke();

    // Embossed mini gold crown inside wax
    ctx.fillStyle = '#f5c656';
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(-12, -8);
    ctx.lineTo(-5, -1);
    ctx.lineTo(0, -11);
    ctx.lineTo(5, -1);
    ctx.lineTo(12, -8);
    ctx.lineTo(10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private paintHonorsMedal(ctx: CanvasRenderingContext2D, hw: number, hh: number): void {
    ctx.save();
    ctx.translate(0, -4);
    this.drawRadialWash(ctx, 0, 0, hw * 0.88, hh * 0.82, [
      [0, 'rgba(252, 228, 148, 0.7)'],
      [0.65, 'rgba(252, 228, 148, 0.28)'],
      [1, 'rgba(252, 228, 148, 0)'],
    ]);

    // Pleated crimson & navy V-ribbon
    ctx.fillStyle = '#a82230';
    ctx.beginPath();
    ctx.moveTo(-18, -32);
    ctx.lineTo(-6, -32);
    ctx.lineTo(0, -8);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#254a84';
    ctx.beginPath();
    ctx.moveTo(18, -32);
    ctx.lineTo(6, -32);
    ctx.lineTo(0, -8);
    ctx.lineTo(8, -8);
    ctx.closePath();
    ctx.fill();

    // Gold medallion
    const mGrad = ctx.createLinearGradient(-22, -12, 22, 28);
    mGrad.addColorStop(0, '#fff2ad');
    mGrad.addColorStop(0.45, '#e8b336');
    mGrad.addColorStop(1, '#996812');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(0, 8, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#754d0a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Center star
    this.drawSparkle(ctx, 0, 8, 11, '#fff6c4', 0.92);
    this.drawSparkle(ctx, -28, -14, 3.2, '#f5bc38', 0.88);
    this.drawSparkle(ctx, 28, -14, 3.2, '#f5bc38', 0.88);
    ctx.restore();
  }
}
