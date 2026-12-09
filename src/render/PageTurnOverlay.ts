import { Container, Graphics } from 'pixi.js';
import { BOOK_BOUNDS } from '../physics/BookSurfaceModel';

/**
 * Renders a 2.5D book page-turn transition sweeping across the open spread
 * with foreshortened paper curvature and a dynamic cast shadow.
 */
export class PageTurnOverlay {
  readonly root = new Container();
  private gfx = new Graphics();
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

    // Outer edge x sweeps smoothly from spineX + halfW to spineX - halfW
    const outerX = spineX + cosT * halfW;
    const leafStartX = Math.min(spineX, outerX);
    const leafW = Math.max(4, Math.abs(outerX - spineX));
    const archLift = lift * 26;

    // Soft cast shadow underneath the turning page
    const shadowShift = cosT * 18;
    const shadowAlpha = 0.24 * lift;
    this.gfx
      .rect(leafStartX + shadowShift, y + 6, leafW + 14, height - 4)
      .fill({ color: 0x261a12, alpha: shadowAlpha });

    // Turning paper sheet (foreshortened trapezoid/arc silhouette)
    const isPastSpine = t >= 0.5;
    const sheetColor = isPastSpine ? 0xf4ecdc : 0xfbf6ea;
    const edgeColor = 0xd6cbb8;

    this.gfx
      .poly([
        spineX, y,
        outerX, y - archLift * 0.45,
        outerX, y + height - archLift * 0.2,
        spineX, y + height,
      ])
      .fill({ color: sheetColor })
      .poly([
        spineX, y,
        outerX, y - archLift * 0.45,
        outerX, y + height - archLift * 0.2,
        spineX, y + height,
      ])
      .stroke({ color: edgeColor, width: 1.5 });

    // Subtle paper curl shading gradient bar near the spine
    const foldW = Math.min(leafW, 38);
    const foldX = isPastSpine ? spineX - foldW : spineX;
    this.gfx
      .rect(foldX, y, foldW, height)
      .fill({ color: 0x3b2a1d, alpha: 0.08 * lift });
  }
}
