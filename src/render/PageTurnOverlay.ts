import { Container, Graphics } from 'pixi.js';
import { BookPerspective } from '../physics/BookPerspective';
import { BOOK_BOUNDS } from '../physics/BookSurfaceModel';

/**
 * Renders a 2.5D book page-turn transition sweeping across the tilted curved open
 * spread with foreshortened paper curvature and a dynamic cast shadow.
 */
export class PageTurnOverlay {
  readonly root = new Container();
  private gfx = new Graphics();
  private perspective: BookPerspective = new BookPerspective();
  private active = false;
  private elapsedMs = 0;
  private durationMs = 520;
  private switchedMidway = false;
  private onMidpoint: (() => void) | null = null;
  private onComplete: (() => void) | null = null;

  constructor() {
    this.root.addChild(this.gfx);
    this.root.visible = false;
  }

  setBookPerspective(perspective: BookPerspective): void {
    this.perspective = perspective;
  }

  play(onMidpoint: () => void, onComplete: () => void): void {
    this.active = true;
    this.elapsedMs = 0;
    this.switchedMidway = false;
    this.onMidpoint = onMidpoint;
    this.onComplete = onComplete;
    this.root.visible = true;
  }

  isPlaying(): boolean {
    return this.active;
  }

  update(dtMs: number): void {
    if (!this.active) return;

    this.elapsedMs += dtMs;
    const rawT = Math.min(1, this.elapsedMs / this.durationMs);
    // Smooth cubic ease in-out
    const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    if (t >= 0.5 && !this.switchedMidway) {
      this.switchedMidway = true;
      this.onMidpoint?.();
    }

    this.drawLeaf(t);

    if (rawT >= 1) {
      this.active = false;
      this.root.visible = false;
      this.gfx.clear();
      this.onComplete?.();
    }
  }

  private drawLeaf(t: number): void {
    this.gfx.clear();

    const { y, width, height, spineX } = BOOK_BOUNDS;
    const halfW = width * 0.5;
    // Angle sweeps from 0 (flat right page) to PI (flat left page)
    const theta = t * Math.PI;
    const cosT = Math.cos(theta);
    const lift = Math.sin(theta);

    // Canonical outer edge x sweeps smoothly from spineX + halfW to spineX - halfW
    const outerX = spineX + cosT * halfW;
    const steps = 8;

    // Soft cast shadow underneath the turning page in projected spread space
    const shadowShift = cosT * 18;
    const shadowAlpha = 0.24 * lift;
    const shTopStart = this.perspective.projectPoint(spineX, y + 6);
    const shTopEnd = this.perspective.projectPoint(outerX + shadowShift, y + 6);
    const shBotEnd = this.perspective.projectPoint(outerX + shadowShift, y + height - 2);
    const shBotStart = this.perspective.projectPoint(spineX, y + height - 2);

    this.gfx
      .poly([
        shTopStart.x,
        shTopStart.y,
        shTopEnd.x,
        shTopEnd.y,
        shBotEnd.x,
        shBotEnd.y,
        shBotStart.x,
        shBotStart.y,
      ])
      .fill({ color: 0x261a12, alpha: shadowAlpha });

    // Turning paper sheet following projected curved spine & lifted outer edge
    const isPastSpine = t >= 0.5;
    const sheetColor = isPastSpine ? 0xf4ecdc : 0xfbf6ea;
    const edgeColor = 0xd6cbb8;

    const polyPts: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const bx = spineX + (outerX - spineX) * s;
      const elev = lift * 3.2 * Math.sin(s * Math.PI * 0.75);
      const pt = this.perspective.projectPoint(bx, y, elev);
      polyPts.push(pt.x, pt.y);
    }
    for (let i = steps; i >= 0; i--) {
      const s = i / steps;
      const bx = spineX + (outerX - spineX) * s;
      const elev = lift * 1.6 * Math.sin(s * Math.PI * 0.75);
      const pt = this.perspective.projectPoint(bx, y + height, elev);
      polyPts.push(pt.x, pt.y);
    }

    this.gfx
      .poly(polyPts)
      .fill({ color: sheetColor })
      .poly(polyPts)
      .stroke({ color: edgeColor, width: 1.5 });

    // Subtle paper curl shading gradient bar near the projected spine
    const foldSpan = Math.min(Math.abs(outerX - spineX), 38);
    const foldEndBx = isPastSpine ? spineX - foldSpan : spineX + foldSpan;
    const fTopA = this.perspective.projectPoint(spineX, y);
    const fTopB = this.perspective.projectPoint(foldEndBx, y, lift * 0.5);
    const fBotB = this.perspective.projectPoint(foldEndBx, y + height, lift * 0.25);
    const fBotA = this.perspective.projectPoint(spineX, y + height);

    this.gfx
      .poly([fTopA.x, fTopA.y, fTopB.x, fTopB.y, fBotB.x, fBotB.y, fBotA.x, fBotA.y])
      .fill({ color: 0x3b2a1d, alpha: 0.08 * lift });
  }
}
