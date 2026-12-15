import type { IllustrationTargetSpec } from './types';

export interface Point2D {
  x: number;
  y: number;
}

type NormPolygon = ReadonlyArray<readonly [number, number]>;

/**
 * Normalized [-0.5..0.5] closed silhouette hulls matching each painted illustration's
 * actual foreground object pixels (excluding empty background corners).
 */
const SILHOUETTES: Record<string, NormPolygon> = {
  // Ch. 1 — Large seated ginger tabby cat + curled left tail + meadow flower base
  cat: [
    [-0.19, -0.34], // left ear tip
    [-0.08, -0.22], // forehead left
    [0.08, -0.22],  // forehead right
    [0.19, -0.34],  // right ear tip
    [0.21, -0.14],  // right cheek
    [0.18, -0.01],  // neck right
    [0.23, 0.14],   // right shoulder
    [0.37, 0.25],   // right flowers
    [0.39, 0.36],   // right meadow rim
    [0.22, 0.41],   // bottom meadow right
    [-0.22, 0.41],  // bottom meadow left
    [-0.39, 0.35],  // left flowers
    [-0.38, 0.19],  // tail outer curve bottom
    [-0.36, -0.02], // tail tip
    [-0.27, 0.15],  // tail inner notch
    [-0.21, -0.02], // neck left
    [-0.22, -0.14], // left cheek
  ],

  // Ch. 1 left — Small sitting meadow kitten + left tail
  kitten_curious: [
    [-0.2, -0.32],
    [-0.08, -0.22],
    [0.08, -0.22],
    [0.2, -0.32],
    [0.22, -0.1],
    [0.22, 0.14],
    [0.3, 0.3],
    [0.16, 0.36],
    [-0.18, 0.36],
    [-0.34, 0.26],
    [-0.36, 0.04],
    [-0.26, 0.08],
    [-0.22, -0.12],
  ],

  // Ch. 1 right — Low curled sleeping tuxedo kitten
  tuxedo_nap: [
    [-0.26, -0.16],
    [-0.14, -0.26],
    [0.04, -0.18],
    [0.24, -0.1],
    [0.36, 0.08],
    [0.34, 0.26],
    [0.14, 0.32],
    [-0.18, 0.32],
    [-0.35, 0.22],
    [-0.34, 0.02],
  ],

  // Ch. 2 — Swept delta paper glider + lower hills/cloud silhouette
  glider: [
    [-0.08, -0.38],
    [0.38, -0.32],
    [0.24, 0.04],
    [0.34, 0.24],
    [0.06, 0.32],
    [-0.26, 0.26],
    [-0.4, 0.08],
    [-0.34, -0.18],
  ],

  // Ch. 2 inset — Hot-air balloon envelope + wicker basket (tight cutout, excludes empty corners)
  cloud_balloon: [
    [0, -0.42],
    [0.18, -0.37],
    [0.29, -0.22],
    [0.28, -0.05],
    [0.12, 0.1],
    [0.08, 0.22],
    [0.08, 0.34],
    [-0.08, 0.34],
    [-0.08, 0.22],
    [-0.12, 0.1],
    [-0.28, -0.05],
    [-0.29, -0.22],
    [-0.18, -0.37],
  ],

  // Ch. 3 — Circular brass compass bezel + top suspension ring
  compass: [
    [0, -0.44],
    [0.14, -0.36],
    [0.28, -0.26],
    [0.36, -0.08],
    [0.36, 0.12],
    [0.27, 0.29],
    [0.1, 0.38],
    [-0.1, 0.38],
    [-0.27, 0.29],
    [-0.36, 0.12],
    [-0.36, -0.08],
    [-0.28, -0.26],
    [-0.14, -0.36],
  ],

  // Ch. 3 inset — Circular brass sextant dial
  sextant_dial: [
    [0, -0.38],
    [0.22, -0.32],
    [0.34, -0.14],
    [0.34, 0.12],
    [0.22, 0.28],
    [0, 0.34],
    [-0.22, 0.28],
    [-0.34, 0.12],
    [-0.34, -0.14],
    [-0.22, -0.32],
  ],

  // Ch. 4 — Tufted woodland owl + branch perch
  owl: [
    [-0.18, -0.36],
    [0, -0.3],
    [0.18, -0.36],
    [0.25, -0.18],
    [0.27, 0.06],
    [0.38, 0.26],
    [0.2, 0.36],
    [-0.2, 0.36],
    [-0.38, 0.26],
    [-0.27, 0.06],
    [-0.25, -0.18],
  ],

  // Ch. 4 inset — Perched owlet
  owlet_moon: [
    [-0.18, -0.34],
    [0, -0.28],
    [0.18, -0.34],
    [0.24, -0.12],
    [0.24, 0.18],
    [0.12, 0.32],
    [-0.12, 0.32],
    [-0.24, 0.18],
    [-0.24, -0.12],
  ],

  // Ch. 5 — 3-ring Bohr atom orbital silhouette
  atom: [
    [0, -0.4],
    [0.22, -0.34],
    [0.38, -0.16],
    [0.42, 0.02],
    [0.36, 0.22],
    [0.18, 0.36],
    [0, 0.4],
    [-0.18, 0.36],
    [-0.36, 0.22],
    [-0.42, 0.02],
    [-0.38, -0.16],
    [-0.22, -0.34],
  ],

  // Ch. 5 inset — Molecular ring
  molecule_ring: [
    [0, -0.38],
    [0.28, -0.26],
    [0.34, 0.04],
    [0.24, 0.3],
    [-0.24, 0.3],
    [-0.34, 0.04],
    [-0.28, -0.26],
  ],

  // Ch. 6 — Nosecone rocket + crimson side fins + exhaust plume
  rocket: [
    [0, -0.44],
    [0.12, -0.26],
    [0.16, -0.04],
    [0.28, 0.16],
    [0.24, 0.32],
    [0.1, 0.4],
    [-0.1, 0.4],
    [-0.24, 0.32],
    [-0.28, 0.16],
    [-0.16, -0.04],
    [-0.12, -0.26],
  ],

  // Ch. 6 inset — Lunar capsule cone + heatshield
  lunar_capsule: [
    [0, -0.38],
    [0.18, -0.18],
    [0.28, 0.1],
    [0.24, 0.28],
    [0, 0.34],
    [-0.24, 0.28],
    [-0.28, 0.1],
    [-0.18, -0.18],
  ],

  // Ch. 7 — Jeweled royal crown + velvet cushion
  crown: [
    [-0.28, -0.32],
    [-0.12, -0.22],
    [0, -0.36],
    [0.12, -0.22],
    [0.28, -0.32],
    [0.34, -0.02],
    [0.38, 0.24],
    [0.2, 0.36],
    [-0.2, 0.36],
    [-0.38, 0.24],
    [-0.34, -0.02],
  ],

  // Ch. 7 inset — Wax signet seal
  signet_seal: [
    [0, -0.36],
    [0.24, -0.28],
    [0.36, -0.08],
    [0.34, 0.18],
    [0.18, 0.32],
    [-0.18, 0.32],
    [-0.34, 0.18],
    [-0.36, -0.08],
    [-0.24, -0.28],
  ],

  // Ch. 8 — Two-handled gold trophy cup + mahogany podium
  trophy: [
    [-0.3, -0.32],
    [0.3, -0.32],
    [0.4, -0.14],
    [0.34, 0.04],
    [0.24, 0.14],
    [0.36, 0.36],
    [0.36, 0.44],
    [-0.36, 0.44],
    [-0.36, 0.36],
    [-0.24, 0.14],
    [-0.34, 0.04],
    [-0.4, -0.14],
  ],

  // Ch. 8 inset — Pleated V-ribbon + circular gold medallion
  honors_medal: [
    [-0.17, -0.38],
    [-0.04, -0.38],
    [0, -0.2],
    [0.04, -0.38],
    [0.17, -0.38],
    [0.12, -0.14],
    [0.22, -0.02],
    [0.22, 0.18],
    [0.12, 0.3],
    [0, 0.34],
    [-0.12, 0.3],
    [-0.22, 0.18],
    [-0.22, -0.02],
    [-0.12, -0.14],
  ],
};

function getNormalizedHull(kind: string, variant?: string): NormPolygon {
  if (variant && SILHOUETTES[variant]) {
    return SILHOUETTES[variant];
  }
  return SILHOUETTES[kind] ?? SILHOUETTES.compass!;
}

export function getLocalCutoutPoints(
  ill: Pick<IllustrationTargetSpec, 'width' | 'height' | 'kind' | 'variant'>,
  scale = 1
): Point2D[] {
  const hull = getNormalizedHull(ill.kind, ill.variant);
  const w = ill.width * scale;
  const h = ill.height * scale;
  return hull.map(([nx, ny]) => ({
    x: nx * w,
    y: ny * h,
  }));
}

export function getCutoutPoints(
  ill: Pick<IllustrationTargetSpec, 'x' | 'y' | 'width' | 'height' | 'kind' | 'variant'>,
  scale = 1
): Point2D[] {
  const hull = getNormalizedHull(ill.kind, ill.variant);
  const w = ill.width * scale;
  const h = ill.height * scale;
  return hull.map(([nx, ny]) => ({
    x: ill.x + nx * w,
    y: ill.y + ny * h,
  }));
}

export function pointInPolygon(px: number, py: number, poly: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x;
    const yi = poly[i]!.y;
    const xj = poly[j]!.x;
    const yj = poly[j]!.y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distanceToPolygonEdge(px: number, py: number, poly: readonly Point2D[]): number {
  if (poly.length === 0) return Number.POSITIVE_INFINITY;
  if (pointInPolygon(px, py, poly)) return 0;

  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j]!.x;
    const ay = poly[j]!.y;
    const bx = poly[i]!.x;
    const by = poly[i]!.y;

    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    const t =
      lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq)) : 0;
    const cx = ax + t * abx;
    const cy = ay + t * aby;
    const dist = Math.hypot(px - cx, py - cy);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}
