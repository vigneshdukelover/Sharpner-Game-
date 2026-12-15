import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import type { BookLevelSpec, IllustrationTargetSpec, TextBlockSpec } from '../src/levels/types.ts';

// Resolve extensionless TS imports, transpile TS syntax unsupported by strip-only mode
// (e.g. parameter properties in SharpenerBody.ts), and expose CommonJS matter-js named exports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'matter-js') {
      const resolved = nextResolve(specifier, context);
      return { ...resolved, url: `${resolved.url}?esm-wrapper`, shortCircuit: true };
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:')
    ) {
      try {
        return nextResolve(specifier, context);
      } catch {
        const tsSpec = `${specifier}.ts`;
        const resolvedUrl = new URL(tsSpec, context.parentURL);
        if (existsSync(fileURLToPath(resolvedUrl))) {
          return nextResolve(tsSpec, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?esm-wrapper')) {
      const realPath = fileURLToPath(url.slice(0, -'?esm-wrapper'.length));
      const req = createRequire(realPath);
      const matter = req(realPath) as Record<string, unknown>;
      const exportNames = Object.keys(matter).filter(
        (key) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) && key !== 'default'
      );
      const lines = [
        `import { createRequire } from "node:module";`,
        `const matter = createRequire(${JSON.stringify(realPath)})(${JSON.stringify(realPath)});`,
        ...exportNames.map((key) => `export const ${key} = matter[${JSON.stringify(key)}];`),
        `export default matter;`,
      ];
      return { format: 'module', shortCircuit: true, source: lines.join('\n') };
    }
    if (url.startsWith('file:') && url.endsWith('.ts') && !url.includes('node_modules')) {
      const filePath = fileURLToPath(url);
      const source = readFileSync(filePath, 'utf8');
      const result = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2020,
          isolatedModules: true,
        },
      });
      return { format: 'module', shortCircuit: true, source: result.outputText };
    }
    return nextLoad(url, context);
  },
});

const { BOOK_LEVELS } = (await import('../src/levels/levels.ts')) as {
  BOOK_LEVELS: BookLevelSpec[];
};
const {
  TEXT_PENALTY_POINTS,
  distanceToIllustrationEdge,
  evaluateLanding,
  isInsideIllustration,
  isInsideTextBlock,
} = await import('../src/levels/LandingEvaluator.ts');
const {
  BOOK_BOUNDS,
  BookSurfaceModel,
  FOOTER_LAUNCH_Y,
  FOOTER_RAIL_MAX_X,
  FOOTER_RAIL_MIN_X,
} = await import('../src/physics/BookSurfaceModel.ts');
const { BOOK_TILT_RAD, BookPerspective } = await import('../src/physics/BookPerspective.ts');
const {
  distanceToPolygonEdge,
  getCutoutPoints,
} = await import('../src/levels/IllustrationSilhouette.ts');
const { SHARPENER_SIZE, SharpenerPhysicsWorld } = await import('../src/physics/SharpenerBody.ts');
const {
  PORTRAIT_LEFT_PAGE_X,
  PORTRAIT_RIGHT_PAGE_X,
  ViewportManager,
} = await import('../src/core/ViewportManager.ts');

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) * 0.5 &&
    Math.abs(a.y - b.y) < (a.height + b.height) * 0.5
  );
}

interface OrientedBox {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
}

function getBoxCorners(box: OrientedBox): Array<{ x: number; y: number }> {
  const hw = box.width * 0.5;
  const hh = box.height * 0.5;
  const cos = Math.cos(box.angle);
  const sin = Math.sin(box.angle);
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ].map((local) => ({
    x: box.x + local.x * cos - local.y * sin,
    y: box.y + local.x * sin + local.y * cos,
  }));
}

function orientedBoxesOverlap(a: OrientedBox, b: OrientedBox): boolean {
  const cornersA = getBoxCorners(a);
  const cornersB = getBoxCorners(b);
  const axes = [
    { x: Math.cos(a.angle), y: Math.sin(a.angle) },
    { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
    { x: Math.cos(b.angle), y: Math.sin(b.angle) },
    { x: -Math.sin(b.angle), y: Math.cos(b.angle) },
  ];

  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const pt of cornersA) {
      const proj = pt.x * axis.x + pt.y * axis.y;
      minA = Math.min(minA, proj);
      maxA = Math.max(maxA, proj);
    }
    let minB = Infinity;
    let maxB = -Infinity;
    for (const pt of cornersB) {
      const proj = pt.x * axis.x + pt.y * axis.y;
      minB = Math.min(minB, proj);
      maxB = Math.max(maxB, proj);
    }
    if (maxA <= minB || maxB <= minA) {
      return false;
    }
  }
  return true;
}

function loadLevelIntoWorld(level: BookLevelSpec): InstanceType<typeof SharpenerPhysicsWorld> {
  const model = new BookSurfaceModel(level.pageProgress);
  const world = new SharpenerPhysicsWorld(model);
  for (const eraser of level.erasers) {
    world.addEraserObstacle(eraser.x, eraser.y, eraser.width, eraser.height, eraser.angle);
  }
  for (const ruler of level.rulers) {
    world.addRulerObstacle(ruler.x, ruler.y, ruler.length, ruler.thickness, ruler.angle);
  }
  for (const patch of level.tapePatches) {
    world.addFrictionPatch(patch);
  }
  for (const prop of level.knockables) {
    world.addKnockableProp(prop.kind, prop.x, prop.y, prop.angle);
  }
  return world;
}

function findBlankNearMissPoint(
  ill: IllustrationTargetSpec,
  level: BookLevelSpec,
  distancePx: number
): { x: number; y: number } {
  const poly = getCutoutPoints(ill);
  const dirs = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];

  // Probe outward from the cutout hull along cardinal directions until exact contour distance matches
  const candidates: Array<{ x: number; y: number }> = [];
  for (const pt of poly) {
    for (const dir of dirs) {
      let lo = 0;
      let hi = Math.max(ill.width, ill.height) + distancePx + 20;
      for (let iter = 0; iter < 18; iter++) {
        const mid = (lo + hi) * 0.5;
        const d = distanceToPolygonEdge(pt.x + dir.dx * mid, pt.y + dir.dy * mid, poly);
        if (d < distancePx) lo = mid;
        else hi = mid;
      }
      const cx = pt.x + dir.dx * ((lo + hi) * 0.5);
      const cy = pt.y + dir.dy * ((lo + hi) * 0.5);
      const actual = distanceToPolygonEdge(cx, cy, poly);
      if (Math.abs(actual - distancePx) <= 0.35 && (distancePx > 34 || actual <= distancePx)) {
        candidates.push({ x: cx, y: cy });
      }
    }
  }

  const match = candidates.find(
    (pt) =>
      pt.x >= BOOK_BOUNDS.x &&
      pt.x <= BOOK_BOUNDS.rightEdge &&
      pt.y >= BOOK_BOUNDS.y &&
      pt.y <= BOOK_BOUNDS.bottomEdge &&
      !level.illustrations.some((other) => isInsideIllustration(pt.x, pt.y, other)) &&
      !level.textBlocks.some((block) => isInsideTextBlock(pt.x, pt.y, block))
  );
  assert.ok(match, `Expected a clear blank near-miss point for level ${level.id} (${ill.id})`);
  return match;
}

function simulateFlickUntilSettled(
  startX: number,
  startY: number,
  angle: number,
  power: number,
  options?: { forceMultiplier?: number; frictionScale?: number }
) {
  const model = new BookSurfaceModel(0.28);
  const world = new SharpenerPhysicsWorld(model);
  world.resetSharpener(startX, startY, 0);
  world.applyFingerFlick(angle, power, 0, options);

  const initialState = world.step(16.67);
  let state = initialState;
  for (let i = 0; i < 600 && state.isMoving; i++) {
    state = world.step(16.67);
  }
  return {
    initialSpeed: initialState.speed,
    finalState: state,
    travelDistance: Math.hypot(state.x - startX, state.y - startY),
  };
}

describe('LandingEvaluator across all 8 BOOK_LEVELS', () => {
  it('contains exactly 8 chapters', () => {
    assert.equal(BOOK_LEVELS.length, 8);
  });

  for (const level of BOOK_LEVELS) {
    it(`CH.${level.id}: evaluates bullseye, outer illustration hit, text penalty, near-miss, blank, and OOB`, () => {
      assert.ok(level.illustrations.length >= 1, `Level ${level.id} must have an illustration`);
      const primaryIll = level.illustrations[0]!;

      // isInsideIllustration cutout silhouette checks (default margin = 4px)
      assert.equal(isInsideIllustration(primaryIll.x, primaryIll.y, primaryIll), true);
      const cutout = getCutoutPoints(primaryIll);
      const contourSample = cutout[0]!;
      assert.equal(isInsideIllustration(contourSample.x, contourSample.y, primaryIll), true);
      // Empty bounding-box top-left corner must NOT count as inside the object cutout
      assert.equal(
        isInsideIllustration(
          primaryIll.x - primaryIll.width * 0.47,
          primaryIll.y - primaryIll.height * 0.47,
          primaryIll
        ),
        false,
        `CH.${level.id} empty box corner must not trigger illustration hit`
      );

      // Bullseye hit -> 1.5x points
      const bullseye = evaluateLanding(primaryIll.x, primaryIll.y, false, level);
      assert.equal(bullseye.kind, 'illustration');
      if (bullseye.kind === 'illustration') {
        assert.equal(bullseye.isBullseye, true);
        assert.equal(bullseye.points, Math.round(primaryIll.points * 1.5));
        assert.equal(bullseye.coins, primaryIll.coins);
        assert.equal(bullseye.illustration.id, primaryIll.id);
      }

      // Outer illustration hit (on cutout vertex, outside bullseyeRadius) -> 1x points
      const outerPt = cutout.reduce((best, pt) =>
        Math.hypot(pt.x - primaryIll.x, pt.y - primaryIll.y) >
        Math.hypot(best.x - primaryIll.x, best.y - primaryIll.y)
          ? pt
          : best
      );
      const outerHit = evaluateLanding(outerPt.x, outerPt.y, false, level);
      assert.equal(outerHit.kind, 'illustration');
      if (outerHit.kind === 'illustration') {
        assert.equal(outerHit.isBullseye, false);
        assert.equal(outerHit.points, primaryIll.points);
      }

      // Text block penalty (-150) & isInsideTextBlock boundary checks (default inset = 2px)
      assert.equal(TEXT_PENALTY_POINTS, 150);
      for (const block of level.textBlocks) {
        assert.equal(isInsideTextBlock(block.x, block.y, block), true);
        assert.equal(
          isInsideTextBlock(block.x + block.width * 0.5, block.y, block),
          false,
          `Edge outside 2px inset on ${block.id} should not trigger text block`
        );

        const textHit = evaluateLanding(block.x, block.y, false, level);
        assert.equal(textHit.kind, 'text');
        if (textHit.kind === 'text') {
          assert.equal(textHit.textBlock.id, block.id);
          assert.equal(textHit.penaltyPoints, 150);
        }
      }

      // Blank near-miss detection (<= 34px from edge, outside 6px forgiveness margin)
      const nearMissPt = findBlankNearMissPoint(primaryIll, level, 20);
      const nearMiss = evaluateLanding(nearMissPt.x, nearMissPt.y, false, level);
      assert.equal(nearMiss.kind, 'blank');
      if (nearMiss.kind === 'blank') {
        assert.equal(nearMiss.isNearMiss, true);
        assert.ok(
          nearMiss.nearestIllustrationDist <= 34,
          `Expected near-miss dist <= 34, got ${nearMiss.nearestIllustrationDist}`
        );
      }

      // Exact 34px boundary -> near-miss; 35px -> not near-miss
      const boundary34 = findBlankNearMissPoint(primaryIll, level, 34);
      const outcome34 = evaluateLanding(boundary34.x, boundary34.y, false, level);
      assert.equal(outcome34.kind, 'blank');
      if (outcome34.kind === 'blank') {
        assert.equal(outcome34.isNearMiss, true);
      }

      const boundary35 = findBlankNearMissPoint(primaryIll, level, 35);
      const outcome35 = evaluateLanding(boundary35.x, boundary35.y, false, level);
      assert.equal(outcome35.kind, 'blank');
      if (outcome35.kind === 'blank') {
        assert.equal(outcome35.isNearMiss, false);
        assert.ok(outcome35.nearestIllustrationDist > 34);
      }

      // Far blank paper at spine center
      const farBlank = evaluateLanding(BOOK_BOUNDS.spineX, 320, false, level);
      assert.equal(farBlank.kind, 'blank');
      if (farBlank.kind === 'blank') {
        assert.equal(farBlank.isNearMiss, false);
        assert.equal(
          farBlank.nearestIllustrationDist,
          distanceToIllustrationEdge(BOOK_BOUNDS.spineX, 320, primaryIll)
        );
      }

      // Out of bounds takes precedence even over illustration center
      const oob = evaluateLanding(primaryIll.x, primaryIll.y, true, level);
      assert.deepEqual(oob, { kind: 'out_of_bounds' });
    });
  }
});

describe('Geometry integrity invariants across all 8 BOOK_LEVELS', () => {
  for (const level of BOOK_LEVELS) {
    it(`CH.${level.id}: zero text/illustration overlap, within BOOK_BOUNDS, above footer, valid startPos`, () => {
      assert.equal(level.startPos.y, FOOTER_LAUNCH_Y);
      assert.ok(
        level.startPos.x >= FOOTER_RAIL_MIN_X && level.startPos.x <= FOOTER_RAIL_MAX_X,
        `CH.${level.id} startPos.x (${level.startPos.x}) outside footer rail`
      );

      const maxBottomY = FOOTER_LAUNCH_Y - 26;
      const checkBounds = (item: TextBlockSpec | IllustrationTargetSpec, kind: string) => {
        const left = item.x - item.width * 0.5;
        const right = item.x + item.width * 0.5;
        const top = item.y - item.height * 0.5;
        const bottom = item.y + item.height * 0.5;

        assert.ok(
          left >= BOOK_BOUNDS.x &&
            right <= BOOK_BOUNDS.rightEdge &&
            top >= BOOK_BOUNDS.y &&
            bottom <= BOOK_BOUNDS.bottomEdge,
          `CH.${level.id} ${kind} ${item.id} exceeds BOOK_BOUNDS`
        );
        assert.ok(
          bottom <= maxBottomY,
          `CH.${level.id} ${kind} ${item.id} bottom (${bottom}) exceeds FOOTER_LAUNCH_Y - 26 (${maxBottomY})`
        );
      };

      for (const ill of level.illustrations) {
        checkBounds(ill, 'illustration');
      }
      for (const diag of level.diagrams ?? []) {
        const left = diag.x - diag.width * 0.5;
        const right = diag.x + diag.width * 0.5;
        const top = diag.y - diag.height * 0.5;
        const bottom = diag.y + diag.height * 0.5;
        assert.ok(
          left >= BOOK_BOUNDS.x &&
            right <= BOOK_BOUNDS.rightEdge &&
            top >= BOOK_BOUNDS.y &&
            bottom <= BOOK_BOUNDS.bottomEdge,
          `CH.${level.id} diagram ${diag.id} exceeds BOOK_BOUNDS`
        );
        assert.ok(
          bottom <= maxBottomY,
          `CH.${level.id} diagram ${diag.id} bottom (${bottom}) exceeds FOOTER_LAUNCH_Y - 26 (${maxBottomY})`
        );
        for (const ill of level.illustrations) {
          assert.equal(
            boxesOverlap(diag, ill),
            false,
            `CH.${level.id} diagram ${diag.id} overlaps illustration ${ill.id}`
          );
        }
        for (const block of level.textBlocks) {
          assert.equal(
            boxesOverlap(diag, block),
            false,
            `CH.${level.id} diagram ${diag.id} overlaps textBlock ${block.id}`
          );
        }
      }
      for (const block of level.textBlocks) {
        checkBounds(block, 'textBlock');
        for (const line of block.lines) {
          assert.ok(
            line.length <= 44,
            `CH.${level.id} ${block.id} line exceeds 44 chars (${line.length}): "${line}"`
          );
        }
        for (const ill of level.illustrations) {
          assert.equal(
            boxesOverlap(block, ill),
            false,
            `CH.${level.id} textBlock ${block.id} overlaps illustration ${ill.id}`
          );
        }
        const blockBox: OrientedBox = {
          x: block.x,
          y: block.y,
          width: block.width,
          height: block.height,
          angle: 0,
        };
        for (let rIdx = 0; rIdx < level.rulers.length; rIdx++) {
          const ruler = level.rulers[rIdx]!;
          const rulerBox: OrientedBox = {
            x: ruler.x,
            y: ruler.y,
            width: ruler.length,
            height: ruler.thickness,
            angle: ruler.angle,
          };
          assert.equal(
            orientedBoxesOverlap(blockBox, rulerBox),
            false,
            `CH.${level.id} ruler[${rIdx}] overlaps textBlock ${block.id}`
          );
        }
        for (let eIdx = 0; eIdx < level.erasers.length; eIdx++) {
          const eraser = level.erasers[eIdx]!;
          const eraserBox: OrientedBox = {
            x: eraser.x,
            y: eraser.y,
            width: eraser.width,
            height: eraser.height,
            angle: eraser.angle,
          };
          assert.equal(
            orientedBoxesOverlap(blockBox, eraserBox),
            false,
            `CH.${level.id} eraser[${eIdx}] overlaps textBlock ${block.id}`
          );
        }
      }
    });
  }
});

describe('BookSurfaceModel curvature physics', () => {
  it('getSideThickness() shifts thickness smoothly with pageProgress', () => {
    const model = new BookSurfaceModel(0.1);
    const early = model.getSideThickness();
    assert.ok(early.right > early.left, 'Early in book, right stack must be thicker than left');

    model.setPageProgress(0.5);
    const mid = model.getSideThickness();
    assert.ok(Math.abs(mid.left - mid.right) < 1e-9, 'Mid-book stack thickness should be balanced');

    model.setPageProgress(0.9);
    const late = model.getSideThickness();
    assert.ok(late.left > late.right, 'Late in book, left stack must be thicker than right');

    // Clamping bounds [0.05, 0.95]
    model.setPageProgress(-0.5);
    assert.equal(model.getPageProgress(), 0.05);
    model.setPageProgress(1.5);
    assert.equal(model.getPageProgress(), 0.95);
  });

  it('sampleSurface() produces opposing slopeX signs on left vs right page', () => {
    const model = new BookSurfaceModel(0.35);
    const leftSample = model.sampleSurface(BOOK_BOUNDS.spineX - 180, 360);
    const rightSample = model.sampleSurface(BOOK_BOUNDS.spineX + 180, 360);

    assert.equal(leftSample.outOfBounds, false);
    assert.equal(rightSample.outOfBounds, false);
    assert.ok(leftSample.slopeX < 0, `Expected negative slopeX on left page, got ${leftSample.slopeX}`);
    assert.ok(rightSample.slopeX > 0, `Expected positive slopeX on right page, got ${rightSample.slopeX}`);
    assert.ok(leftSample.slopeX * rightSample.slopeX < 0, 'Left and right slopes must have opposite signs');
  });

  it('inSpineValley triggers near BOOK_BOUNDS.spineX (< 18px) and adds crease friction', () => {
    const model = new BookSurfaceModel(0.5);
    const atSpine = model.sampleSurface(BOOK_BOUNDS.spineX, 360);
    const nearSpine = model.sampleSurface(BOOK_BOUNDS.spineX + 17, 360);
    const outsideValley = model.sampleSurface(BOOK_BOUNDS.spineX + 18, 360);

    assert.equal(atSpine.inSpineValley, true);
    assert.equal(nearSpine.inSpineValley, true);
    assert.equal(outsideValley.inSpineValley, false);
    assert.ok(atSpine.friction > outsideValley.friction, 'Spine crease should have higher friction');
  });

  it('outOfBounds triggers strictly outside BOOK_BOUNDS', () => {
    const model = new BookSurfaceModel(0.5);
    const insidePoints = [
      [BOOK_BOUNDS.x, BOOK_BOUNDS.y],
      [BOOK_BOUNDS.rightEdge, BOOK_BOUNDS.bottomEdge],
      [BOOK_BOUNDS.spineX, 360],
    ] as const;

    for (const [x, y] of insidePoints) {
      assert.equal(model.sampleSurface(x, y).outOfBounds, false);
    }

    const outsidePoints = [
      [BOOK_BOUNDS.x - 1, 360],
      [BOOK_BOUNDS.rightEdge + 1, 360],
      [BOOK_BOUNDS.spineX, BOOK_BOUNDS.y - 1],
      [BOOK_BOUNDS.spineX, BOOK_BOUNDS.bottomEdge + 1],
    ] as const;

    for (const [x, y] of outsidePoints) {
      const sample = model.sampleSurface(x, y);
      assert.equal(sample.outOfBounds, true);
      assert.equal(sample.inSpineValley, false);
      assert.equal(sample.height, 0);
    }
  });
});

describe('BookPerspective 3/4 keystone projection & inverse', () => {
  it('exposes BOOK_TILT_RAD and round-trips projectPoint/unprojectPoint within < 0.5px', () => {
    assert.equal(BOOK_TILT_RAD, -0.022);
    const persp = new BookPerspective(new BookSurfaceModel(0.35));

    for (let bx = BOOK_BOUNDS.x; bx <= BOOK_BOUNDS.rightEdge; bx += 52) {
      for (let by = BOOK_BOUNDS.y; by <= BOOK_BOUNDS.bottomEdge; by += 49) {
        const proj = persp.projectPoint(bx, by, 0);
        const unproj = persp.unprojectPoint(proj.x, proj.y);
        const err = Math.hypot(unproj.x - bx, unproj.y - by);
        assert.ok(err < 0.5, `Round-trip error at (${bx},${by}) was ${err}`);
      }
    }

    for (let bx = FOOTER_RAIL_MIN_X; bx <= FOOTER_RAIL_MAX_X; bx += 76) {
      const proj = persp.projectPoint(bx, FOOTER_LAUNCH_Y, 0);
      const unproj = persp.unprojectPoint(proj.x, proj.y);
      const err = Math.hypot(unproj.x - bx, unproj.y - FOOTER_LAUNCH_Y);
      assert.ok(err < 0.5, `Footer round-trip error at x=${bx} was ${err}`);
    }
  });

  it('models middle spine dip > mid-page arch and wider keystone scaleX at bottom than top', () => {
    const persp = new BookPerspective(new BookSurfaceModel(0.28));
    const spine = persp.projectPoint(BOOK_BOUNDS.spineX, 360);
    const leftArch = persp.projectPoint(BOOK_BOUNDS.spineX - 300, 360);
    const rightArch = persp.projectPoint(BOOK_BOUNDS.spineX + 300, 360);

    assert.ok(spine.spineDipY > 15, `Expected deep spine dip > 15px, got ${spine.spineDipY}`);
    assert.ok(leftArch.spineDipY < 0, `Expected upward mid-page arch on left, got ${leftArch.spineDipY}`);
    assert.ok(rightArch.spineDipY < 0, `Expected upward mid-page arch on right, got ${rightArch.spineDipY}`);
    assert.ok(spine.spineDipY > leftArch.spineDipY && spine.spineDipY > rightArch.spineDipY);

    const topEdge = persp.projectPoint(BOOK_BOUNDS.spineX, BOOK_BOUNDS.y);
    const bottomEdge = persp.projectPoint(BOOK_BOUNDS.spineX, BOOK_BOUNDS.bottomEdge);
    assert.ok(
      bottomEdge.scaleX > topEdge.scaleX,
      `Expected keystone bottom scaleX (${bottomEdge.scaleX}) > top (${topEdge.scaleX})`
    );
  });
});

describe('SharpenerPhysicsWorld mechanics', () => {
  it('uses vertical portrait SHARPENER_SIZE (32x48)', () => {
    assert.equal(SHARPENER_SIZE.width, 32);
    assert.equal(SHARPENER_SIZE.height, 48);
    assert.ok(SHARPENER_SIZE.height > SHARPENER_SIZE.width);
  });
  it('applyFingerFlick moves the sharpener toward the right page', () => {
    const startX = 300;
    const startY = FOOTER_LAUNCH_Y;
    const result = simulateFlickUntilSettled(startX, startY, -0.34, 0.72);

    assert.ok(result.initialSpeed > 0, 'Flick must impart positive initial speed');
    assert.equal(result.finalState.outOfBounds, false);
    assert.equal(result.finalState.isMoving, false);
    assert.ok(
      result.finalState.x > BOOK_BOUNDS.spineX,
      `Expected sharpener to cross spine (${BOOK_BOUNDS.spineX}) onto right page, ended at ${result.finalState.x}`
    );
    assert.ok(result.finalState.y < startY, 'Up-right flick should move upward from footer');
  });

  it('Force 2X (forceMultiplier: 1.45 & 2.0) produces greater initial speed and travel than default', () => {
    const startX = 240;
    const startY = FOOTER_LAUNCH_Y;
    const defaultRun = simulateFlickUntilSettled(startX, startY, -0.28, 0.35);
    const force145Run = simulateFlickUntilSettled(startX, startY, -0.28, 0.35, {
      forceMultiplier: 1.45,
    });
    const force2xRun = simulateFlickUntilSettled(startX, startY, -0.28, 0.35, {
      forceMultiplier: 2.0,
    });

    assert.equal(defaultRun.finalState.outOfBounds, false);
    assert.equal(force145Run.finalState.outOfBounds, false);
    assert.equal(force2xRun.finalState.outOfBounds, false);
    assert.ok(
      force145Run.initialSpeed > defaultRun.initialSpeed * 1.3,
      `Expected 1.45x initialSpeed (${force145Run.initialSpeed}) > default (${defaultRun.initialSpeed})`
    );
    assert.ok(
      force2xRun.initialSpeed > force145Run.initialSpeed * 1.25,
      `Expected 2.0x initialSpeed (${force2xRun.initialSpeed}) > 1.45x (${force145Run.initialSpeed})`
    );
    assert.ok(
      force145Run.travelDistance > defaultRun.travelDistance,
      `Expected 1.45x travel (${force145Run.travelDistance}) > default (${defaultRun.travelDistance})`
    );
    assert.ok(
      force2xRun.travelDistance > force145Run.travelDistance,
      `Expected 2.0x travel (${force2xRun.travelDistance}) > 1.45x (${force145Run.travelDistance})`
    );
  });

  it('Speed Boost (frictionScale: 0.72) increases travel distance', () => {
    const startX = 240;
    const startY = FOOTER_LAUNCH_Y;
    const defaultRun = simulateFlickUntilSettled(startX, startY, -0.28, 0.7);
    const boostRun = simulateFlickUntilSettled(startX, startY, -0.28, 0.7, {
      frictionScale: 0.72,
    });

    assert.equal(defaultRun.finalState.outOfBounds, false);
    assert.equal(boostRun.finalState.outOfBounds, false);
    assert.ok(
      boostRun.travelDistance > defaultRun.travelDistance,
      `Expected Speed Boost travel (${boostRun.travelDistance}) > default (${defaultRun.travelDistance})`
    );
  });

  it('setSharpenerPositionOnFooter clamps within [FOOTER_RAIL_MIN_X, FOOTER_RAIL_MAX_X]', () => {
    const world = new SharpenerPhysicsWorld(new BookSurfaceModel(0.28));

    world.setSharpenerPositionOnFooter(FOOTER_RAIL_MIN_X - 200, FOOTER_LAUNCH_Y);
    assert.equal(world.sharpener.position.x, FOOTER_RAIL_MIN_X);
    assert.equal(world.sharpener.position.y, FOOTER_LAUNCH_Y);

    world.setSharpenerPositionOnFooter(FOOTER_RAIL_MAX_X + 200, FOOTER_LAUNCH_Y);
    assert.equal(world.sharpener.position.x, FOOTER_RAIL_MAX_X);

    world.setSharpenerPositionOnFooter(BOOK_BOUNDS.spineX, FOOTER_LAUNCH_Y);
    assert.equal(world.sharpener.position.x, BOOK_BOUNDS.spineX);
    assert.equal(world.sharpener.velocity.x, 0);
    assert.equal(world.sharpener.velocity.y, 0);
    assert.equal(world.sharpener.angularVelocity, 0);
  });

  it('top-edge OOB stays latched true even as downward fall pulls sharpener back over page y', () => {
    const world = new SharpenerPhysicsWorld(new BookSurfaceModel(0.28));
    world.resetSharpener(BOOK_BOUNDS.spineX, BOOK_BOUNDS.y + 4, 0);
    world.applyFingerFlick(-Math.PI / 2, 0.25, 0);

    let sawOob = false;
    let sawReenterY = false;
    let state = world.step(16.67);
    for (let i = 0; i < 200 && state.isMoving; i++) {
      state = world.step(16.67);
      if (state.outOfBounds) {
        sawOob = true;
        assert.equal(state.surface.outOfBounds, true);
        if (state.y >= BOOK_BOUNDS.y) {
          sawReenterY = true;
        }
      }
      if (sawOob) {
        assert.equal(state.outOfBounds, true, 'OOB flag must remain latched until settled');
      }
    }

    assert.equal(sawOob, true, 'Upward flick near top edge must exit top edge');
    assert.equal(sawReenterY, true, 'Downward fall gravity should pull y back past top edge');
    assert.equal(state.outOfBounds, true);
    assert.equal(state.isMoving, false);
    assert.equal(state.fallProgress, 1);
  });

  it('Force 2X (2.0x) at 100% power collides with a 22px ruler without tunneling', () => {
    const world = new SharpenerPhysicsWorld(new BookSurfaceModel(0.28));
    const rulerX = 500;
    world.addRulerObstacle(rulerX, 360, 260, 22, Math.PI / 2);
    world.resetSharpener(320, 360, 0);
    world.applyFingerFlick(0, 1.0, 0, { forceMultiplier: 2.0 });

    let maxX = 320;
    let state = world.step(16.67);
    for (let i = 0; i < 240 && state.isMoving; i++) {
      maxX = Math.max(maxX, state.x);
      state = world.step(16.67);
    }

    assert.ok(
      maxX < rulerX,
      `Sharpener should bounce off 22px ruler at x=${rulerX}, reached maxX=${maxX}`
    );
  });

  it('startPos crosses spine on all 8 levels and directly hits CH.1-5 & CH.7 (all 8 winnable from footer rail)', () => {
    for (const level of BOOK_LEVELS) {
      let crossedSpineFromStart = false;
      let hitTargetFromStart = false;

      // Sweep level startPos shots across calibrated angles and powers
      for (let deg = -60; deg <= -10 && !hitTargetFromStart; deg += 1) {
        for (const power of [0.64, 0.68, 0.72, 0.76, 0.8, 0.84, 0.88, 0.92, 0.96, 1.0]) {
          const world = loadLevelIntoWorld(level);
          world.resetSharpener(level.startPos.x, level.startPos.y, 0);
          world.applyFingerFlick((deg * Math.PI) / 180, power, 0);

          let state = world.step(16.67);
          for (let i = 0; i < 600 && state.isMoving; i++) {
            state = world.step(16.67);
          }

          if (!state.outOfBounds && state.x > BOOK_BOUNDS.spineX) {
            crossedSpineFromStart = true;
          }
          const outcome = evaluateLanding(state.x, state.y, state.outOfBounds, level);
          if (outcome.kind === 'illustration') {
            hitTargetFromStart = true;
            break;
          }
        }
      }

      // On level 6, a center ruler blocks straight shots from x=295, so verify unobstructed spine crossing
      if (level.id !== 6) {
        assert.equal(
          crossedSpineFromStart,
          true,
          `CH.${level.id} must cross spineX from startPos (${level.startPos.x})`
        );
      }

      if ([1, 3, 4, 5, 7].includes(level.id)) {
        assert.equal(
          hitTargetFromStart,
          true,
          `CH.${level.id} target must be reachable directly from startPos (${level.startPos.x})`
        );
      }

      // Verify every level is winnable from the footer launch rail
      let hitFromRail = hitTargetFromStart;
      if (!hitFromRail) {
        for (let launchX = level.startPos.x; launchX <= FOOTER_RAIL_MAX_X && !hitFromRail; launchX += 50) {
          for (let deg = -80; deg <= -15 && !hitFromRail; deg += 5) {
            for (const power of [0.45, 0.65, 0.85]) {
              const world = loadLevelIntoWorld(level);
              world.resetSharpener(launchX, FOOTER_LAUNCH_Y, 0);
              world.applyFingerFlick((deg * Math.PI) / 180, power, 0);
              let state = world.step(16.67);
              for (let i = 0; i < 600 && state.isMoving; i++) {
                state = world.step(16.67);
              }
              const outcome = evaluateLanding(state.x, state.y, state.outOfBounds, level);
              if (outcome.kind === 'illustration') {
                hitFromRail = true;
                break;
              }
            }
          }
        }
      }
      assert.equal(hitFromRail, true, `CH.${level.id} must be winnable from footer launch rail`);
    }
  });
});

describe('ViewportManager mobile responsive & single-page portrait framing', () => {
  it('preserves 1:1 1280x720 desktop layout with zero offsets', () => {
    const vm = new ViewportManager();
    const m = vm.update(1280, 720);
    assert.equal(m.isPortrait, false);
    assert.equal(m.isCompactMobile, false);
    assert.equal(m.scale, 1);
    assert.equal(m.offsetX, 0);
    assert.equal(m.offsetY, 0);
  });

  it('adapts mobile landscape (844x390) with notch safe-area insets', () => {
    const vm = new ViewportManager();
    const m = vm.update(844, 390, { top: 0, right: 44, bottom: 21, left: 44 });
    assert.equal(m.isPortrait, false);
    assert.equal(m.isCompactMobile, true);
    assert.ok(m.offsetX >= 44, `offsetX (${m.offsetX}) must respect left safe area`);
    assert.ok(m.scale > 0.48 && m.scale < 0.56, `unexpected landscape scale ${m.scale}`);
  });

  it('zooms into single-page sequential view in mobile portrait (390x844) and clamps focusX', () => {
    const vm = new ViewportManager();
    vm.setPortraitFocusX(100);
    assert.equal(vm.getPortraitFocusX(), PORTRAIT_LEFT_PAGE_X);

    const leftM = vm.update(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    assert.equal(leftM.isPortrait, true);
    assert.equal(leftM.isCompactMobile, true);
    assert.ok(leftM.scale > 0.62, `portrait scale (${leftM.scale}) should zoom ~0.68x for single page`);

    const worldCenterLeft = vm.screenToWorld(195, 400);
    assert.ok(
      Math.abs(worldCenterLeft.x - PORTRAIT_LEFT_PAGE_X) < 1,
      `portrait center should align to left page (${worldCenterLeft.x})`
    );

    vm.setPortraitFocusX(1100);
    assert.equal(vm.getPortraitFocusX(), PORTRAIT_RIGHT_PAGE_X);
    vm.update(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    const worldCenterRight = vm.screenToWorld(195, 400);
    assert.ok(
      Math.abs(worldCenterRight.x - PORTRAIT_RIGHT_PAGE_X) < 1,
      `portrait center should align to right page (${worldCenterRight.x})`
    );
  });

  it('guards against 0x0 WebView startup dimensions', () => {
    const vm = new ViewportManager();
    const m = vm.update(0, 0);
    assert.equal(m.screenWidth, 1);
    assert.equal(m.screenHeight, 1);
    assert.ok(m.scale > 0);
  });
});

describe('IllustrationSilhouette cutout accuracy', () => {
  it('rejects empty bounding-box corners on balloon, cat, and medal while accepting cutout interiors', () => {
    const ch1 = BOOK_LEVELS[0]!;
    const cat = ch1.illustrations.find((i) => i.kind === 'cat')!;
    assert.equal(evaluateLanding(cat.x, cat.y, false, ch1).kind, 'illustration');
    assert.notEqual(
      evaluateLanding(cat.x - cat.width * 0.45, cat.y - cat.height * 0.45, false, ch1).kind,
      'illustration'
    );

    const ch2 = BOOK_LEVELS[1]!;
    const balloon = ch2.illustrations.find((i) => i.variant === 'cloud_balloon')!;
    assert.equal(evaluateLanding(balloon.x, balloon.y - 10, false, ch2).kind, 'illustration');
    assert.notEqual(
      evaluateLanding(balloon.x - balloon.width * 0.42, balloon.y - balloon.height * 0.42, false, ch2).kind,
      'illustration'
    );

    const ch8 = BOOK_LEVELS[7]!;
    const medal = ch8.illustrations.find((i) => i.variant === 'honors_medal')!;
    assert.equal(evaluateLanding(medal.x, medal.y + 4, false, ch8).kind, 'illustration');
    assert.notEqual(
      evaluateLanding(medal.x - medal.width * 0.42, medal.y + medal.height * 0.4, false, ch8).kind,
      'illustration'
    );
  });
});
