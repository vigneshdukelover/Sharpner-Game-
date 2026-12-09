import { Bodies, Body, Engine, Events, World } from 'matter-js';
import {
  BOOK_BOUNDS,
  BookSurfaceModel,
  FOOTER_RAIL_MAX_X,
  FOOTER_RAIL_MIN_X,
  type SurfaceSample,
} from './BookSurfaceModel';

export const SHARPENER_SIZE = {
  width: 32,
  height: 48,
} as const;

export interface FrictionPatch {
  x: number;
  y: number;
  width: number;
  height: number;
  angle?: number;
  frictionMultiplier: number;
}

export interface KnockableRenderState {
  kind: 'pencil' | 'cube';
  x: number;
  y: number;
  angle: number;
}

export type PropCollisionHandler = (
  kind: 'eraser' | 'ruler' | 'pencil' | 'cube',
  impactSpeed: number,
  x: number,
  y: number
) => void;

export interface SharpenerState {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  angularVelocity: number;
  speed: number;
  elevation: number;
  isMoving: boolean;
  outOfBounds: boolean;
  fallProgress: number;
  surface: SurfaceSample;
}

const FIXED_DT_MS = 1000 / 120;
const MAX_FRAME_DT_MS = 50;
const SLOPE_GRAVITY_STRENGTH = 0.00058;
const COULOMB_PAPER_DECEL = 0.0115;
const STOP_SPEED_THRESHOLD = 0.055;
const STOP_ANGULAR_THRESHOLD = 0.003;

/**
 * Matter.js rigid-body simulation for the pencil sharpener sliding across an open book.
 * Handles fixed-timestep sub-stepping, slope gravity, anisotropic friction,
 * off-center finger-flick torque, physical stationery obstacles, and page drop-off.
 */
export class SharpenerPhysicsWorld {
  readonly engine: Engine;
  readonly sharpener: Body;
  private obstacles: Body[] = [];
  private knockables: Array<{ kind: 'pencil' | 'cube'; body: Body }> = [];
  private frictionPatches: FrictionPatch[] = [];
  private collisionHandler: PropCollisionHandler | null = null;
  private accumulatorMs = 0;
  private isMovingFlag = false;
  private outOfBoundsFlag = false;
  private fallProgress = 0;
  private currentElevation = 0;
  private lowSpeedTimerMs = 0;
  private activeFrictionScale = 1;
  private lastSurface: SurfaceSample;

  constructor(private readonly surfaceModel: BookSurfaceModel) {
    this.engine = Engine.create({
      gravity: { x: 0, y: 0, scale: 0 },
      positionIterations: 12,
      velocityIterations: 10,
    });

    this.sharpener = Bodies.rectangle(300, 360, SHARPENER_SIZE.width, SHARPENER_SIZE.height, {
      chamfer: { radius: 4 },
      density: 0.00176,
      friction: 0.14,
      frictionStatic: 0.35,
      frictionAir: 0.012,
      restitution: 0.38,
      label: 'sharpener',
    });

    World.add(this.engine.world, this.sharpener);
    this.lastSurface = this.surfaceModel.sampleSurface(this.sharpener.position.x, this.sharpener.position.y);
    this.currentElevation = this.lastSurface.height;

    Events.on(this.engine, 'collisionStart', (event) => {
      if (!this.collisionHandler) return;
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        const involvesSharpener = bodyA === this.sharpener || bodyB === this.sharpener;
        if (!involvesSharpener) continue;

        const other = bodyA === this.sharpener ? bodyB : bodyA;
        const label = other.label;
        if (label !== 'eraser' && label !== 'ruler' && label !== 'pencil' && label !== 'cube') {
          continue;
        }
        const relVx = bodyA.velocity.x - bodyB.velocity.x;
        const relVy = bodyA.velocity.y - bodyB.velocity.y;
        const impactSpeed = Math.hypot(relVx, relVy);
        if (impactSpeed < 0.4) continue;

        const contact = pair.collision.supports[0] ?? this.sharpener.position;
        this.collisionHandler(label, impactSpeed, contact.x, contact.y);
      }
    });
  }

  setCollisionHandler(handler: PropCollisionHandler): void {
    this.collisionHandler = handler;
  }

  resetSharpener(x: number, y: number, angle = 0): void {
    Body.setPosition(this.sharpener, { x, y });
    Body.setAngle(this.sharpener, angle);
    Body.setVelocity(this.sharpener, { x: 0, y: 0 });
    Body.setAngularVelocity(this.sharpener, 0);
    this.accumulatorMs = 0;
    this.isMovingFlag = false;
    this.outOfBoundsFlag = false;
    this.fallProgress = 0;
    this.lowSpeedTimerMs = 0;
    this.activeFrictionScale = 1;
    this.lastSurface = this.surfaceModel.sampleSurface(x, y);
    this.currentElevation = this.lastSurface.height;
  }

  /**
   * Repositions the idle sharpener horizontally along the Footer Launch Line.
   */
  setSharpenerPositionOnFooter(x: number, y: number): void {
    const clampedX = Math.max(FOOTER_RAIL_MIN_X, Math.min(FOOTER_RAIL_MAX_X, x));
    Body.setPosition(this.sharpener, { x: clampedX, y });
    Body.setVelocity(this.sharpener, { x: 0, y: 0 });
    Body.setAngularVelocity(this.sharpener, 0);
    this.lastSurface = this.surfaceModel.sampleSurface(clampedX, y);
    this.currentElevation = this.lastSurface.height;
  }

  clearProps(): void {
    for (const body of this.obstacles) {
      World.remove(this.engine.world, body);
    }
    for (const item of this.knockables) {
      World.remove(this.engine.world, item.body);
    }
    this.obstacles = [];
    this.knockables = [];
    this.frictionPatches = [];
  }

  addKnockableProp(kind: 'pencil' | 'cube', x: number, y: number, angle = 0): Body {
    const body =
      kind === 'pencil'
        ? Bodies.rectangle(x, y, 118, 12, {
            angle,
            chamfer: { radius: 3 },
            density: 0.001,
            friction: 0.12,
            frictionAir: 0.055,
            restitution: 0.42,
            label: 'pencil',
          })
        : Bodies.rectangle(x, y, 24, 24, {
            angle,
            chamfer: { radius: 4 },
            density: 0.0012,
            friction: 0.16,
            frictionAir: 0.06,
            restitution: 0.48,
            label: 'cube',
          });

    this.knockables.push({ kind, body });
    World.add(this.engine.world, body);
    return body;
  }

  getKnockables(): KnockableRenderState[] {
    return this.knockables.map((item) => ({
      kind: item.kind,
      x: item.body.position.x,
      y: item.body.position.y,
      angle: item.body.angle,
    }));
  }

  addEraserObstacle(x: number, y: number, width: number, height: number, angle = 0): Body {
    const eraser = Bodies.rectangle(x, y, width, height, {
      isStatic: true,
      angle,
      chamfer: { radius: 6 },
      restitution: 0.68,
      friction: 0.25,
      label: 'eraser',
    });
    this.obstacles.push(eraser);
    World.add(this.engine.world, eraser);
    return eraser;
  }

  addRulerObstacle(x: number, y: number, length: number, thickness: number, angle = 0): Body {
    const ruler = Bodies.rectangle(x, y, length, thickness, {
      isStatic: true,
      angle,
      chamfer: { radius: 2 },
      restitution: 0.32,
      friction: 0.08,
      label: 'ruler',
    });
    this.obstacles.push(ruler);
    World.add(this.engine.world, ruler);
    return ruler;
  }

  addFrictionPatch(patch: FrictionPatch): void {
    this.frictionPatches.push(patch);
  }

  /**
   * Applies a realistic finger-flick impulse along `angle` with calibrated `power` [0..1].
   * `spinBias` [-1..1] represents an off-center finger tap that creates realistic spin torque.
   */
  applyFingerFlick(
    angle: number,
    power: number,
    spinBias = 0,
    options?: { forceMultiplier?: number; frictionScale?: number }
  ): void {
    const clampedPower = Math.max(0.05, Math.min(1, power));
    // Calibrated across 1040px open spread: ~75-90% crosses spine cleanly, 100% risks overshoot
    const shapedPower = 0.34 * clampedPower + 0.66 * Math.pow(clampedPower, 1.2);
    const maxImpulse = 0.45;
    const forceMult = options?.forceMultiplier ?? 1;
    this.activeFrictionScale = options?.frictionScale ?? 1;
    const impulseMag = shapedPower * maxImpulse * forceMult;

    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    // Contact offset perpendicular to flick direction (simulates hitting slightly off-center)
    const perpX = -dirY;
    const perpY = dirX;
    const leverArm = Math.max(-1, Math.min(1, spinBias)) * 10;

    const contactPoint = {
      x: this.sharpener.position.x - dirX * 14 + perpX * leverArm,
      y: this.sharpener.position.y - dirY * 14 + perpY * leverArm,
    };

    Body.applyForce(this.sharpener, contactPoint, {
      x: dirX * impulseMag,
      y: dirY * impulseMag,
    });

    this.isMovingFlag = true;
    this.outOfBoundsFlag = false;
    this.fallProgress = 0;
  }

  step(deltaMs: number): SharpenerState {
    const clampedDt = Math.min(deltaMs, MAX_FRAME_DT_MS);
    this.accumulatorMs += clampedDt;

    while (this.accumulatorMs >= FIXED_DT_MS) {
      this.stepSubstep(FIXED_DT_MS);
      this.accumulatorMs -= FIXED_DT_MS;
    }

    const vx = this.sharpener.velocity.x;
    const vy = this.sharpener.velocity.y;
    const speed = Math.hypot(vx, vy);

    return {
      x: this.sharpener.position.x,
      y: this.sharpener.position.y,
      angle: this.sharpener.angle,
      vx,
      vy,
      angularVelocity: this.sharpener.angularVelocity,
      speed,
      elevation: this.currentElevation,
      isMoving: this.isMovingFlag,
      outOfBounds: this.outOfBoundsFlag,
      fallProgress: this.fallProgress,
      surface: this.lastSurface,
    };
  }

  private stepSubstep(dtMs: number): void {
    const pos = this.sharpener.position;
    const sample = this.surfaceModel.sampleSurface(pos.x, pos.y);
    this.lastSurface = sample;

    if (this.outOfBoundsFlag || sample.outOfBounds) {
      this.outOfBoundsFlag = true;
      this.isMovingFlag = true;
      this.lastSurface = {
        ...sample,
        height: 0,
        slopeX: 0,
        slopeY: 0,
        inSpineValley: false,
        outOfBounds: true,
      };
      this.fallProgress = Math.min(1, this.fallProgress + dtMs / 420);
      this.currentElevation = Math.max(-0.4, this.currentElevation - 0.025);
      Body.setVelocity(this.sharpener, {
        x: this.sharpener.velocity.x * 0.96,
        y: this.sharpener.velocity.y * 0.96 + 0.14,
      });
      Engine.update(this.engine, dtMs);
      if (this.fallProgress >= 1) {
        this.isMovingFlag = false;
        Body.setVelocity(this.sharpener, { x: 0, y: 0 });
        Body.setAngularVelocity(this.sharpener, 0);
      }
      return;
    }

    this.currentElevation = sample.height;

    const vx = this.sharpener.velocity.x;
    const vy = this.sharpener.velocity.y;
    const speed = Math.hypot(vx, vy);
    const slopeMag = Math.hypot(sample.slopeX, sample.slopeY);

    // 1. Apply open-book curvature slope gravity (pulls toward spine valley)
    if (slopeMag > 0.001) {
      const slopeForceX = -sample.slopeX * SLOPE_GRAVITY_STRENGTH * this.sharpener.mass;
      const slopeForceY = -sample.slopeY * SLOPE_GRAVITY_STRENGTH * this.sharpener.mass;
      Body.applyForce(this.sharpener, pos, { x: slopeForceX, y: slopeForceY });
    }

    // 2. Compute local friction (paper + sticky patch + spine gutter + anisotropic sideways drag)
    const patchMult = this.getPatchFrictionMultiplier(pos.x, pos.y);
    const cosA = Math.cos(this.sharpener.angle);
    const sinA = Math.sin(this.sharpener.angle);

    let newVx = vx;
    let newVy = vy;

    if (speed > 0.0001) {
      // Vertical portrait sharpener (angle=0 => long axis along +-Y):
      // lengthAxis = (-sinA, cosA), broadAxis = (cosA, sinA)
      const vLength = vx * -sinA + vy * cosA;
      const vBroad = vx * cosA + vy * sinA;
      const broadRatio = Math.abs(vBroad) / speed;

      // Broadside skid encounters ~18% more friction than lengthwise glide
      const anisotropicFactor = 1 + 0.18 * broadRatio;
      const decel =
        COULOMB_PAPER_DECEL *
        (sample.friction / 0.032) *
        patchMult *
        this.activeFrictionScale *
        anisotropicFactor;
      const nextSpeed = Math.max(0, speed - decel);
      const scale = nextSpeed / speed;

      // Subtle viscous damping on top of Coulomb paper friction
      const viscous = 1 - 0.0045 * patchMult * this.activeFrictionScale;
      newVx = (vLength * -sinA + vBroad * cosA) * scale * viscous;
      newVy = (vLength * cosA + vBroad * sinA) * scale * viscous;
    }

    // Extra angular damping from paper contact
    const nextAngVel = this.sharpener.angularVelocity * (1 - 0.028 * patchMult);
    const nextSpeed = Math.hypot(newVx, newVy);

    // Track low-speed duration so a sharpener nestled inside the spine crease settles cleanly
    if (nextSpeed < STOP_SPEED_THRESHOLD * 1.6 && Math.abs(nextAngVel) < STOP_ANGULAR_THRESHOLD * 1.5) {
      this.lowSpeedTimerMs += dtMs;
    } else {
      this.lowSpeedTimerMs = 0;
    }

    const inCreaseBottom = Math.abs(pos.x - BOOK_BOUNDS.spineX) < 10;
    const canSlideOnSlope = slopeMag > 0.24 && !inCreaseBottom && this.lowSpeedTimerMs < 140;

    if (
      nextSpeed < STOP_SPEED_THRESHOLD &&
      Math.abs(nextAngVel) < STOP_ANGULAR_THRESHOLD &&
      !canSlideOnSlope
    ) {
      Body.setVelocity(this.sharpener, { x: 0, y: 0 });
      Body.setAngularVelocity(this.sharpener, 0);
      this.isMovingFlag = false;
      this.lowSpeedTimerMs = 0;
    } else {
      Body.setVelocity(this.sharpener, { x: newVx, y: newVy });
      Body.setAngularVelocity(this.sharpener, nextAngVel);
      this.isMovingFlag = true;
    }

    // Apply gentle paper slope & damping to knockable stationery props
    for (const item of this.knockables) {
      const kp = item.body.position;
      const ks = this.surfaceModel.sampleSurface(kp.x, kp.y);
      if (!ks.outOfBounds) {
        const sm = Math.hypot(ks.slopeX, ks.slopeY);
        if (sm > 0.001) {
          Body.applyForce(item.body, kp, {
            x: -ks.slopeX * SLOPE_GRAVITY_STRENGTH * 0.45 * item.body.mass,
            y: -ks.slopeY * SLOPE_GRAVITY_STRENGTH * 0.45 * item.body.mass,
          });
        }
      }
    }

    Engine.update(this.engine, dtMs);
  }

  private getPatchFrictionMultiplier(x: number, y: number): number {
    let mult = 1;
    for (const p of this.frictionPatches) {
      const dx = x - p.x;
      const dy = y - p.y;
      const angle = p.angle ?? 0;
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      if (
        lx >= -p.width * 0.5 &&
        lx <= p.width * 0.5 &&
        ly >= -p.height * 0.5 &&
        ly <= p.height * 0.5
      ) {
        mult = Math.max(mult, p.frictionMultiplier);
      }
    }
    return mult;
  }
}
