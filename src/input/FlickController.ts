import type { ViewportManager } from '../core/ViewportManager';
import {
  FOOTER_LAUNCH_Y,
  FOOTER_RAIL_MAX_X,
  FOOTER_RAIL_MIN_X,
} from '../physics/BookSurfaceModel';

export type ForceTier = 'Low Force' | 'Med Force' | 'High Force';

export interface FlickAimState {
  isAiming: boolean;
  isPositioning: boolean;
  gestureMode?: 'none' | 'pending' | 'reposition' | 'aim';
  angle: number;
  angleDeg: number;
  power: number;
  forceTier: ForceTier;
  velocityMps: number;
  spinBias: number;
  dragDistance: number;
}

export interface FlickReleasePayload {
  angle: number;
  power: number;
  spinBias: number;
}

const MIN_DRAG_PX = 14;
const MAX_DRAG_PX = 175;
const MIN_FIRE_POWER = 0.07;
const SHARPENER_GRAB_RADIUS = 44;
const MODE_DECIDE_PX = 14;

/**
 * Dual-mode mouse/touch pointer controller:
 * 1) Drag & Position: clicking on/near the sharpener on the Footer Launch Line and sliding
 *    horizontally moves the sharpener along [FOOTER_RAIL_MIN_X, FOOTER_RAIL_MAX_X].
 * 2) Pull-Back Flick: dragging back/down cocks the hand, computes Angle & Force telemetry,
 *    and fires on release.
 */
export class FlickController {
  private enabled = true;
  private canReposition = true;
  private forceMultiplier = 1;

  private gestureMode: 'none' | 'pending' | 'reposition' | 'aim' = 'none';
  private activePointerId: number | null = null;
  private anchorWorld = { x: 0, y: 0 };
  private sharpenerStartX = 0;
  private sharpenerWorld = { x: 0, y: 0 };

  private aimState: FlickAimState = {
    isAiming: false,
    isPositioning: false,
    gestureMode: 'none',
    angle: 0,
    angleDeg: 0,
    power: 0,
    forceTier: 'Low Force',
    velocityMps: 0,
    spinBias: 0,
    dragDistance: 0,
  };

  private readonly onAimChange?: (state: FlickAimState) => void;
  private readonly onReposition?: (x: number, y: number) => void;
  private readonly onFlick: (payload: FlickReleasePayload) => void;
  private unproject?: (x: number, y: number) => { x: number; y: number };

  constructor(
    private readonly targetElement: HTMLElement,
    private readonly viewport: ViewportManager,
    callbacks: {
      onAimChange?: (state: FlickAimState) => void;
      onReposition?: (x: number, y: number) => void;
      onFlick: (payload: FlickReleasePayload) => void;
      unproject?: (x: number, y: number) => { x: number; y: number };
    }
  ) {
    this.onAimChange = callbacks.onAimChange;
    this.onReposition = callbacks.onReposition;
    this.onFlick = callbacks.onFlick;
    this.unproject = callbacks.unproject;
    this.bindEvents();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && this.gestureMode !== 'none') {
      this.cancelAim();
    }
  }

  setCanReposition(canReposition: boolean): void {
    this.canReposition = canReposition;
  }

  setForceMultiplier(multiplier: number): void {
    this.forceMultiplier = Math.max(1, multiplier);
  }

  setSharpenerPosition(x: number, y: number): void {
    this.sharpenerWorld.x = x;
    this.sharpenerWorld.y = y;
  }

  setUnprojector(fn: ((x: number, y: number) => { x: number; y: number }) | undefined): void {
    this.unproject = fn;
  }

  getAimState(): FlickAimState {
    return this.aimState;
  }

  private toWorld(ev: PointerEvent): { x: number; y: number } {
    const rect = this.targetElement.getBoundingClientRect();
    const screenX = ev.clientX - rect.left;
    const screenY = ev.clientY - rect.top;
    const world = this.viewport.screenToWorld(screenX, screenY);
    return this.unproject ? this.unproject(world.x, world.y) : world;
  }

  private getGrabRadius(pointerType: string): number {
    if (pointerType !== 'touch') return SHARPENER_GRAB_RADIUS;
    const scale = Math.max(0.25, this.viewport.getMetrics().scale);
    return Math.max(SHARPENER_GRAB_RADIUS, 36 / scale);
  }

  private getEffectiveMaxDragPx(pointerType: string, anchorClientY: number): number {
    if (pointerType !== 'touch') return MAX_DRAG_PX;
    const metrics = this.viewport.getMetrics();
    const scale = Math.max(0.25, metrics.scale);
    const rect = this.targetElement.getBoundingClientRect();
    const bottomEdge = rect.height > 0 ? rect.bottom : metrics.screenHeight;
    const remainingCss = Math.max(48, bottomEdge - 10 - anchorClientY);
    const remainingWorld = remainingCss / scale;
    return Math.min(MAX_DRAG_PX, Math.max(96, remainingWorld * 0.92));
  }

  private anchorClientY = 0;

  private handlePointerDown = (ev: PointerEvent): void => {
    if (!this.enabled || this.gestureMode !== 'none') return;
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;

    this.activePointerId = ev.pointerId;
    this.targetElement.setPointerCapture?.(ev.pointerId);
    this.anchorWorld = this.toWorld(ev);
    this.anchorClientY = ev.clientY;
    this.sharpenerStartX = this.sharpenerWorld.x;

    const distToSharpener = Math.hypot(
      this.anchorWorld.x - this.sharpenerWorld.x,
      this.anchorWorld.y - this.sharpenerWorld.y
    );

    const onFooterLine = Math.abs(this.sharpenerWorld.y - FOOTER_LAUNCH_Y) <= 18;
    const grabRadius = this.getGrabRadius(ev.pointerType);

    if (this.canReposition && onFooterLine && distToSharpener <= grabRadius) {
      this.gestureMode = 'pending';
      this.aimState = {
        ...this.aimState,
        isAiming: false,
        isPositioning: true,
        gestureMode: 'pending',
        power: 0,
        velocityMps: 0,
        dragDistance: 0,
      };
    } else {
      this.gestureMode = 'aim';
      this.aimState = {
        ...this.aimState,
        isAiming: true,
        isPositioning: false,
        gestureMode: 'aim',
        power: 0,
        velocityMps: 0,
        dragDistance: 0,
      };
    }
    this.onAimChange?.(this.aimState);
  };

  private handlePointerMove = (ev: PointerEvent): void => {
    if (this.gestureMode === 'none' || ev.pointerId !== this.activePointerId) return;

    const current = this.toWorld(ev);
    const dx = current.x - this.anchorWorld.x;
    const dy = current.y - this.anchorWorld.y;
    const dist = Math.hypot(dx, dy);

    if (this.gestureMode === 'pending') {
      if (dist < MODE_DECIDE_PX) return;

      // Predominantly horizontal movement along the footer rail band slides the sharpener lane;
      // pulling up/down or outside the band immediately transitions into aiming.
      if (
        Math.abs(this.anchorWorld.y - FOOTER_LAUNCH_Y) <= 22 &&
        Math.abs(current.y - FOOTER_LAUNCH_Y) <= 22 &&
        Math.abs(dx) > Math.abs(dy) * 1.35
      ) {
        this.gestureMode = 'reposition';
      } else {
        this.gestureMode = 'aim';
      }
    }

    if (this.gestureMode === 'reposition') {
      const nextX = Math.max(
        FOOTER_RAIL_MIN_X,
        Math.min(FOOTER_RAIL_MAX_X, this.sharpenerStartX + dx)
      );
      this.sharpenerWorld.x = nextX;
      this.onReposition?.(nextX, FOOTER_LAUNCH_Y);
      this.aimState = {
        ...this.aimState,
        isAiming: false,
        isPositioning: true,
        gestureMode: 'reposition',
        power: 0,
        velocityMps: 0,
        dragDistance: dist,
      };
      this.onAimChange?.(this.aimState);
      return;
    }

    // Pull-back aim math
    const pullX = this.anchorWorld.x - current.x;
    const pullY = this.anchorWorld.y - current.y;

    if (dist < MIN_DRAG_PX) {
      this.aimState = {
        ...this.aimState,
        isAiming: true,
        isPositioning: false,
        gestureMode: 'aim',
        power: 0,
        velocityMps: 0,
        spinBias: 0,
        dragDistance: dist,
      };
      this.onAimChange?.(this.aimState);
      return;
    }

    const angle = Math.atan2(pullY, pullX);
    let angleDeg = Math.round((-angle * 180) / Math.PI) || 0;
    if (angleDeg < -180) angleDeg += 360;
    if (angleDeg > 180) angleDeg -= 360;

    const maxDrag = this.getEffectiveMaxDragPx(ev.pointerType, this.anchorClientY);
    const rawPower = (dist - MIN_DRAG_PX) / Math.max(1, maxDrag - MIN_DRAG_PX);
    const clampedPower = Math.max(0, Math.min(1, rawPower));
    const calibratedPower = Math.pow(clampedPower, 1.12);
    const forceTier: ForceTier =
      calibratedPower > 0.72 ? 'High Force' : calibratedPower > 0.36 ? 'Med Force' : 'Low Force';
    const velocityMps = Math.round(calibratedPower * 52 * this.forceMultiplier);

    const toAnchorX = this.anchorWorld.x - this.sharpenerWorld.x;
    const toAnchorY = this.anchorWorld.y - this.sharpenerWorld.y;
    const anchorDist = Math.hypot(toAnchorX, toAnchorY);
    let spinBias = 0;
    if (anchorDist <= 60) {
      const cross = toAnchorX * Math.sin(angle) - toAnchorY * Math.cos(angle);
      spinBias = Math.max(-0.45, Math.min(0.45, cross / 180));
    }

    this.aimState = {
      isAiming: true,
      isPositioning: false,
      gestureMode: 'aim',
      angle,
      angleDeg,
      power: calibratedPower,
      forceTier,
      velocityMps,
      spinBias,
      dragDistance: dist,
    };
    this.onAimChange?.(this.aimState);
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    if (this.gestureMode === 'none' || ev.pointerId !== this.activePointerId) return;

    const wasAiming = this.gestureMode === 'aim';
    const release = { ...this.aimState };
    this.resetDragState(ev.pointerId);

    if (this.enabled && wasAiming && release.power >= MIN_FIRE_POWER) {
      this.onFlick({
        angle: release.angle,
        power: release.power,
        spinBias: release.spinBias,
      });
    }
  };

  private handlePointerCancel = (ev: PointerEvent): void => {
    if (ev.pointerId !== this.activePointerId) return;
    this.resetDragState(ev.pointerId);
  };

  private cancelAim(): void {
    if (this.activePointerId !== null) {
      this.resetDragState(this.activePointerId);
    }
  }

  private resetDragState(pointerId: number): void {
    this.gestureMode = 'none';
    this.activePointerId = null;
    if (this.targetElement.hasPointerCapture?.(pointerId)) {
      this.targetElement.releasePointerCapture(pointerId);
    }
    this.aimState = {
      ...this.aimState,
      isAiming: false,
      isPositioning: false,
      gestureMode: 'none',
      power: 0,
      velocityMps: 0,
      spinBias: 0,
      dragDistance: 0,
    };
    this.onAimChange?.(this.aimState);
  }

  private bindEvents(): void {
    this.targetElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
  }

  destroy(): void {
    this.targetElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
  }
}
