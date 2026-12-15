import {
  distanceToPolygonEdge,
  getCutoutPoints,
  pointInPolygon,
} from './IllustrationSilhouette';
import type { BookLevelSpec, IllustrationTargetSpec, TextBlockSpec } from './types';

export type LandingOutcome =
  | { kind: 'out_of_bounds' }
  | {
      kind: 'illustration';
      illustration: IllustrationTargetSpec;
      points: number;
      coins: number;
      isBullseye: boolean;
    }
  | {
      kind: 'text';
      textBlock: TextBlockSpec;
      penaltyPoints: number;
    }
  | {
      kind: 'blank';
      nearestIllustrationDist: number;
      isNearMiss: boolean;
    };

export const TEXT_PENALTY_POINTS = 150;
const ILLUSTRATION_FORGIVENESS_PX = 4;
const TEXT_INSET_PX = 2;
const NEAR_MISS_THRESHOLD_PX = 34;

export function isInsideIllustration(
  x: number,
  y: number,
  ill: IllustrationTargetSpec,
  margin = ILLUSTRATION_FORGIVENESS_PX
): boolean {
  const poly = getCutoutPoints(ill);
  if (pointInPolygon(x, y, poly)) return true;
  return distanceToPolygonEdge(x, y, poly) <= margin;
}

export function isInsideTextBlock(
  x: number,
  y: number,
  block: TextBlockSpec,
  inset = TEXT_INSET_PX
): boolean {
  return (
    Math.abs(x - block.x) <= Math.max(4, block.width * 0.5 - inset) &&
    Math.abs(y - block.y) <= Math.max(4, block.height * 0.5 - inset)
  );
}

export function distanceToIllustrationEdge(
  x: number,
  y: number,
  ill: IllustrationTargetSpec
): number {
  return distanceToPolygonEdge(x, y, getCutoutPoints(ill));
}

/**
 * Deterministically evaluates where the sharpener came to rest on an open storybook spread:
 * Illustration Hit > Text Block Penalty > Blank Paper (Near-Miss check) > Out of Bounds.
 */
export function evaluateLanding(
  x: number,
  y: number,
  outOfBounds: boolean,
  level: BookLevelSpec
): LandingOutcome {
  if (outOfBounds) {
    return { kind: 'out_of_bounds' };
  }

  for (const ill of level.illustrations) {
    if (isInsideIllustration(x, y, ill)) {
      const bullseyeRadius = Math.min(ill.width, ill.height) * 0.22;
      const isBullseye = Math.hypot(x - ill.x, y - ill.y) <= bullseyeRadius;
      const points = Math.round(ill.points * (isBullseye ? 1.5 : 1));
      return {
        kind: 'illustration',
        illustration: ill,
        points,
        coins: ill.coins,
        isBullseye,
      };
    }
  }

  for (const block of level.textBlocks) {
    if (isInsideTextBlock(x, y, block)) {
      return {
        kind: 'text',
        textBlock: block,
        penaltyPoints: TEXT_PENALTY_POINTS,
      };
    }
  }

  let nearestDist = Number.POSITIVE_INFINITY;
  for (const ill of level.illustrations) {
    nearestDist = Math.min(nearestDist, distanceToIllustrationEdge(x, y, ill));
  }

  return {
    kind: 'blank',
    nearestIllustrationDist: nearestDist,
    isNearMiss: nearestDist <= NEAR_MISS_THRESHOLD_PX,
  };
}
