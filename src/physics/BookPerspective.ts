import { BOOK_BOUNDS, BookSurfaceModel } from './BookSurfaceModel';

/** Subtle natural desk rest tilt (~ -1.26 degrees) for the open storybook spread. */
export const BOOK_TILT_RAD = -0.022;

const PIVOT_X = BOOK_BOUNDS.spineX; // 640
const PIVOT_Y = 368;
const HALF_WIDTH = BOOK_BOUNDS.width * 0.5; // 520

// Peak normalizer for u^1.35 * (1 - u)^0.85 at u = 1.35 / 2.2
const ARCH_PEAK = Math.pow(1.35 / 2.2, 1.35) * Math.pow(0.85 / 2.2, 0.85);

export interface ProjectedBookPoint {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  spineDipY: number;
  slopeAngleRad: number;
}

/**
 * Projects canonical 2D physics coordinates (BOOK_BOUNDS / FOOTER_LAUNCH_Y) into a
 * 3/4 trapezoidal open-book perspective with central spine V/U-dip, page arch,
 * and subtle desk tilt, plus an iterative inverse for pointer unprojection.
 */
export class BookPerspective {
  private readonly surfaceModel: BookSurfaceModel;

  constructor(surfaceModel: BookSurfaceModel = new BookSurfaceModel()) {
    this.surfaceModel = surfaceModel;
  }

  /**
   * Computes vertical screen-space displacement (in px) from the open book's physical arch:
   * - Deep +20px V/U-dip at the central spine (u = 0)
   * - Convex -10px upward paper arch around u ~ 0.45..0.75 modulated by stack thickness
   * - Gentle +2px outer edge return near u = 1
   */
  getPageCurveOffsetY(bx: number, by: number): number {
    const dx = bx - BOOK_BOUNDS.spineX;
    const isLeft = dx < 0;
    const u = Math.min(1, Math.abs(dx) / HALF_WIDTH);

    const { left, right } = this.surfaceModel.getSideThickness();
    const stackWeight = isLeft ? left : right;
    const stackMod = 0.85 + 0.3 * stackWeight;

    const spineDip = 20 * Math.exp(-u * 6.0);
    const archBell = (Math.pow(u, 1.35) * Math.pow(1 - u, 0.85)) / ARCH_PEAK;
    const archRise = -10 * stackMod * archBell;
    const outerDrop = 2 * Math.pow(u, 3.0);

    const ny = Math.max(0, Math.min(1, (by - BOOK_BOUNDS.y) / BOOK_BOUNDS.height));
    const rimFactor = 0.92 + 0.16 * ny;

    return (spineDip + archRise + outerDrop) * rimFactor;
  }

  projectPoint(bx: number, by: number, elevation = 0): ProjectedBookPoint {
    const ny = (by - BOOK_BOUNDS.y) / BOOK_BOUNDS.height;
    const clampedNy = Math.max(-0.6, Math.min(1.6, ny));

    const scaleX = 0.9 + 0.15 * clampedNy;
    const scaleY = 0.92 + 0.1 * clampedNy;

    const px = PIVOT_X + (bx - PIVOT_X) * scaleX;
    const perspY =
      BOOK_BOUNDS.y + 10 + (ny * 0.96 + 0.02 * ny * ny) * (BOOK_BOUNDS.height - 14);

    const spineDipY = this.getPageCurveOffsetY(bx, by);
    const py = perspY + spineDipY - elevation * 8;

    const cosT = Math.cos(BOOK_TILT_RAD);
    const sinT = Math.sin(BOOK_TILT_RAD);
    const rx = px - PIVOT_X;
    const ry = py - PIVOT_Y;
    const x = PIVOT_X + rx * cosT - ry * sinT;
    const y = PIVOT_Y + rx * sinT + ry * cosT;

    const eps = 4;
    const dyCurve =
      this.getPageCurveOffsetY(bx + eps, by) - this.getPageCurveOffsetY(bx - eps, by);
    const rawSlope = Math.atan2(dyCurve, 2 * eps * scaleX) + BOOK_TILT_RAD;
    const slopeAngleRad = Math.max(-0.14, Math.min(0.14, rawSlope));

    return {
      x,
      y,
      scaleX,
      scaleY,
      spineDipY,
      slopeAngleRad,
    };
  }

  unprojectPoint(vx: number, vy: number): { x: number; y: number } {
    const cosT = Math.cos(-BOOK_TILT_RAD);
    const sinT = Math.sin(-BOOK_TILT_RAD);
    const rx = vx - PIVOT_X;
    const ry = vy - PIVOT_Y;
    const px = PIVOT_X + rx * cosT - ry * sinT;
    const py = PIVOT_Y + rx * sinT + ry * cosT;

    let bx = px;
    let by = py;

    for (let i = 0; i < 6; i++) {
      const nyGuess = Math.max(-0.6, Math.min(1.6, (by - BOOK_BOUNDS.y) / BOOK_BOUNDS.height));
      const scaleX = 0.9 + 0.15 * nyGuess;
      bx = PIVOT_X + (px - PIVOT_X) / scaleX;

      const curveDy = this.getPageCurveOffsetY(bx, by);
      const target = (py - curveDy - (BOOK_BOUNDS.y + 10)) / (BOOK_BOUNDS.height - 14);
      const disc = Math.max(0, 0.96 * 0.96 + 4 * 0.02 * target);
      const nySolved = (-0.96 + Math.sqrt(disc)) / (2 * 0.02);
      by = BOOK_BOUNDS.y + nySolved * BOOK_BOUNDS.height;
    }

    const finalNy = Math.max(-0.6, Math.min(1.6, (by - BOOK_BOUNDS.y) / BOOK_BOUNDS.height));
    const finalScaleX = 0.9 + 0.15 * finalNy;
    bx = PIVOT_X + (px - PIVOT_X) / finalScaleX;

    return {
      x: Math.max(-200, Math.min(1480, bx)),
      y: Math.max(-200, Math.min(920, by)),
    };
  }
}
