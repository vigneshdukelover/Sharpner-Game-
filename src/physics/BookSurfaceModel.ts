export const BOOK_BOUNDS = {
  x: 120,
  y: 66,
  width: 1040,
  height: 588,
  get spineX(): number {
    return this.x + this.width * 0.5;
  },
  get rightEdge(): number {
    return this.x + this.width;
  },
  get bottomEdge(): number {
    return this.y + this.height;
  },
} as const;

export const FOOTER_LAUNCH_Y = BOOK_BOUNDS.bottomEdge - 58; // 596
export const FOOTER_RAIL_MARGIN_X = 64;
export const FOOTER_RAIL_MIN_X = BOOK_BOUNDS.x + FOOTER_RAIL_MARGIN_X;
export const FOOTER_RAIL_MAX_X = BOOK_BOUNDS.rightEdge - FOOTER_RAIL_MARGIN_X;

export interface SurfaceSample {
  /** Normalized height [0..1] of the open page above the flat desk plane. */
  height: number;
  /** Surface slope dh/dx (positive means page rises to the right, so gravity pushes left). */
  slopeX: number;
  /** Subtle page curl along y near top/bottom edges. */
  slopeY: number;
  /** Local paper sliding friction multiplier. */
  friction: number;
  /** True when the point lies inside the central binding gutter valley. */
  inSpineValley: boolean;
  /** True if outside the open notebook paper bounds. */
  outOfBounds: boolean;
}

/**
 * Models the 3D surface geometry of a real open two-page book.
 *
 * When a physical book is opened at `pageProgress` (0 = near front, 0.5 = middle, 1 = near back):
 * - The thicker page stack arches higher and curves more steeply toward the center spine,
 *   causing a sharpener near that side to slide extra toward the gutter.
 * - Crossing the spine requires enough momentum to climb up the opposite page's arch.
 */
export class BookSurfaceModel {
  private pageProgress: number;

  constructor(pageProgress = 0.28) {
    this.pageProgress = this.clamp01(pageProgress);
  }

  setPageProgress(progress: number): void {
    this.pageProgress = this.clamp01(progress);
  }

  getPageProgress(): number {
    return this.pageProgress;
  }

  /**
   * Relative stack thicknesses for left and right sides.
   * Early in the book -> right stack is thicker; late in the book -> left stack is thicker.
   * Note: even when opened left-heavy or middle, both pages dip smoothly into the center gutter.
   */
  getSideThickness(): { left: number; right: number } {
    const left = 0.25 + 0.75 * this.pageProgress;
    const right = 0.25 + 0.75 * (1 - this.pageProgress);
    return { left, right };
  }

  /**
   * Computes height h(x) in logical elevation units at world coordinate x.
   * Returns 0 at the spine bottom and rises smoothly across each page arch.
   */
  computeHeight(x: number, y: number): number {
    const halfW = BOOK_BOUNDS.width * 0.5;
    const dx = x - BOOK_BOUNDS.spineX;
    const isLeft = dx < 0;
    const u = Math.min(1, Math.abs(dx) / halfW); // 0 at spine, 1 at outer page edge

    const { left, right } = this.getSideThickness();
    const stackWeight = isLeft ? left : right;

    // Realistic book arch:
    // - Steep dip near the spine (u in 0..0.28)
    // - Gentle dome peaking around u ~ 0.55..0.75
    // - Slight natural droop near the outer edge (u -> 1)
    const gutterRise = 1 - Math.exp(-u * 6.2);
    const outerDroop = 0.16 * Math.pow(u, 2.2);
    const archProfile = Math.max(0, gutterRise - outerDroop);

    // Thicker stack has deeper arch/slope; extra subtle curl near top/bottom paper corners
    const ny = (y - (BOOK_BOUNDS.y + BOOK_BOUNDS.height * 0.5)) / (BOOK_BOUNDS.height * 0.5);
    const cornerCurl = 1 - 0.05 * ny * ny;

    return archProfile * (0.45 + 0.85 * stackWeight) * cornerCurl;
  }

  sampleSurface(x: number, y: number): SurfaceSample {
    const outOfBounds =
      x < BOOK_BOUNDS.x ||
      x > BOOK_BOUNDS.rightEdge ||
      y < BOOK_BOUNDS.y ||
      y > BOOK_BOUNDS.bottomEdge;

    if (outOfBounds) {
      return {
        height: 0,
        slopeX: 0,
        slopeY: 0,
        friction: 0.02,
        inSpineValley: false,
        outOfBounds: true,
      };
    }

    const eps = 2;
    const hCenter = this.computeHeight(x, y);
    const hRight = this.computeHeight(x + eps, y);
    const hLeft = this.computeHeight(x - eps, y);
    const hDown = this.computeHeight(x, y + eps);
    const hUp = this.computeHeight(x, y - eps);

    // Normalized slope scaled to world pixels
    const slopeX = ((hRight - hLeft) / (2 * eps)) * 115;
    const slopeY = ((hDown - hUp) / (2 * eps)) * 115;

    const distToSpine = Math.abs(x - BOOK_BOUNDS.spineX);
    const inSpineValley = distToSpine < 18;

    // Spine crease has slightly higher paper-fold resistance
    const spineDrag = inSpineValley ? 0.012 * (1 - distToSpine / 18) : 0;

    return {
      height: hCenter,
      slopeX,
      slopeY,
      friction: 0.032 + spineDrag,
      inSpineValley,
      outOfBounds: false,
    };
  }

  private clamp01(v: number): number {
    return Math.max(0.05, Math.min(0.95, v));
  }
}
