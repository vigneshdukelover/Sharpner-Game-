import { Assets, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import handCockedUrl from '../assets/hand-cocked.webp';
import handCradleUrl from '../assets/hand-cradle.webp';
import handFlickedUrl from '../assets/hand-flicked.webp';
import type { FlickAimState } from '../input/FlickController';
import { BOOK_TILT_RAD, BookPerspective } from '../physics/BookPerspective';

// Ergonomic bottom-right forearm entry angle (~ -110 deg) so the hand sits naturally on the spread
const WRIST_NATURAL_ANGLE = -1.92;
const HAND_BASE_SCALE = 0.64;
const HAND_ANCHOR_X = 0.84;
const HAND_ANCHOR_Y = 0.30;

function lerpHexColor(c0: number, c1: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const r0 = (c0 >> 16) & 0xff;
  const g0 = (c0 >> 8) & 0xff;
  const b0 = c0 & 0xff;
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r = Math.round(r0 + (r1 - r0) * clamped);
  const g = Math.round(g0 + (g1 - g0) * clamped);
  const b = Math.round(b0 + (b1 - b0) * clamped);
  return (r << 16) | (g << 8) | b;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Second-order spring-damper solver for elastic finger pull tension (`omega=26, zeta=0.88`)
 * and ballistic flick release recoil & knuckle overshoot oscillation (`omega=34, zeta=0.42`).
 */
export class FlickFingerPhysics {
  springTension = 0;
  tensionVel = 0;
  releasePos = 0;
  releaseVel = 0;
  pipLag = 0;
  dipLag = 0;
  tremorPhase = 0;
  isReleasing = false;

  private readonly tensionOmega = 26;
  private readonly tensionZeta = 0.88;
  private readonly releaseOmega = 36;
  private readonly releaseZeta = 0.38;

  triggerSnap(): void {
    this.isReleasing = true;
    this.releasePos = -Math.max(0.28, this.springTension * 0.7);
    this.releaseVel = 38;
    this.pipLag = this.releasePos;
    this.dipLag = this.releasePos;
    this.springTension = 0;
    this.tensionVel = 0;
  }

  resetToIdle(): void {
    this.isReleasing = false;
    this.releasePos = 0;
    this.releaseVel = 0;
    this.pipLag = 0;
    this.dipLag = 0;
  }

  step(targetTension: number, dtMs: number): void {
    const dtTotal = Math.min(0.05, Math.max(0, dtMs / 1000));
    const substeps = dtTotal > 0.015 ? 2 : 1;
    const dt = dtTotal / substeps;
    this.tremorPhase += dtTotal * 52;

    for (let i = 0; i < substeps; i++) {
      // Pull tension spring-damper
      const tAccel =
        this.tensionOmega * this.tensionOmega * (targetTension - this.springTension) -
        2 * this.tensionZeta * this.tensionOmega * this.tensionVel;
      this.tensionVel += tAccel * dt;
      this.springTension = Math.max(0, Math.min(1.2, this.springTension + this.tensionVel * dt));

      // Release whip & damped harmonic recoil with distal joint phase-lag
      if (this.isReleasing) {
        const rAccel =
          this.releaseOmega * this.releaseOmega * (1 - this.releasePos) -
          2 * this.releaseZeta * this.releaseOmega * this.releaseVel;
        this.releaseVel += rAccel * dt;
        this.releasePos += this.releaseVel * dt;
        this.pipLag += (this.releasePos - this.pipLag) * Math.min(1, dt * 28);
        this.dipLag += (this.pipLag - this.dipLag) * Math.min(1, dt * 24);
      }
    }
  }

  get contactLiftPx(): number {
    return this.isReleasing ? Math.max(0, 1 - Math.abs(this.releasePos)) * 5 : this.springTension * 6.5;
  }

  get highTensionTremorPx(): number {
    if (this.isReleasing || this.springTension < 0.72) return 0;
    const strength = (this.springTension - 0.72) / 0.48;
    return Math.sin(this.tremorPhase) * 1.15 * strength;
  }
}

/**
 * Full realistic human right-hand & 3-segment articulated Index Finger (`MCP -> PIP -> DIP`) rig
 * at ~2.0x tabletop scale entering ergonomically from the bottom-right, driven by
 * second-order spring-damper finger physics, BookPerspective projection, and a bold
 * curved Force & Angle arc gauge.
 */
export class HandRenderer {
  readonly root = new Container();
  private perspective: BookPerspective;
  private fingerPhysics = new FlickFingerPhysics();

  private guideGfx = new Graphics();
  private rippleGfx = new Graphics();

  private shadowRig = new Container();
  private handShadowSprite: Sprite;

  private handRig = new Container();
  private handSprite: Sprite;

  private cockedTex: Texture = Texture.EMPTY;
  private cradleTex: Texture = Texture.EMPTY;
  private flickedTex: Texture = Texture.EMPTY;

  private gaugeBadge = new Container();
  private gaugeBadgeBg = new Graphics();
  private tierText: Text;
  private angleText: Text;

  private retractTimer = 0;
  private readonly retractDurationMs = 450;
  private lastAngle = -1.0;
  private lastSharpenerPos = { x: 300, y: 596 };
  private rippleRadius = 0;
  private rippleAlpha = 0;
  private ripplePos = { x: 0, y: 0 };

  constructor(perspective: BookPerspective = new BookPerspective()) {
    this.perspective = perspective;

    this.tierText = new Text({
      text: '',
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        fontSize: 15,
        fontWeight: '800',
        fill: 0x5ce66d,
        align: 'center',
      },
    });
    this.tierText.anchor.set(0.5);
    this.tierText.position.set(0, -10);

    this.angleText = new Text({
      text: '',
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        fontSize: 14,
        fontWeight: '700',
        fill: 0xf8f6f0,
        align: 'center',
      },
    });
    this.angleText.anchor.set(0.5);
    this.angleText.position.set(0, 10.5);

    this.gaugeBadgeBg
      .roundRect(-67, -24, 134, 48, 12)
      .fill({ color: 0x1f2421, alpha: 0.94 })
      .roundRect(-65, -22, 130, 18, 10)
      .fill({ color: 0xffffff, alpha: 0.06 })
      .roundRect(-67, -24, 134, 48, 12)
      .stroke({ color: 0xd9b15f, width: 2.0, alpha: 0.94 });
    this.gaugeBadge.addChild(this.gaugeBadgeBg, this.tierText, this.angleText);
    this.gaugeBadge.visible = false;

    this.handSprite = new Sprite(Texture.EMPTY);
    this.handSprite.anchor.set(HAND_ANCHOR_X, HAND_ANCHOR_Y);

    this.handShadowSprite = new Sprite(Texture.EMPTY);
    this.handShadowSprite.anchor.set(HAND_ANCHOR_X, HAND_ANCHOR_Y);
    this.handShadowSprite.tint = 0x160c06;

    this.shadowRig.addChild(this.handShadowSprite);
    this.handRig.addChild(this.handSprite);

    this.root.addChild(
      this.guideGfx,
      this.rippleGfx,
      this.shadowRig,
      this.handRig,
      this.gaugeBadge
    );
    this.handRig.visible = false;
    this.shadowRig.visible = false;
  }

  async preload(): Promise<void> {
    const [cocked, cradle, flicked] = await Promise.all([
      Assets.load<Texture>(handCockedUrl),
      Assets.load<Texture>(handCradleUrl),
      Assets.load<Texture>(handFlickedUrl),
    ]);
    this.cockedTex = cocked;
    this.cradleTex = cradle;
    this.flickedTex = flicked;
    this.handSprite.texture = this.cockedTex;
    this.handShadowSprite.texture = this.cockedTex;
  }

  setBookPerspective(perspective: BookPerspective): void {
    this.perspective = perspective;
  }

  triggerSnapFlick(sharpenerX: number, sharpenerY: number, angle: number): void {
    this.lastSharpenerPos = { x: sharpenerX, y: sharpenerY };
    this.lastAngle = angle;
    this.retractTimer = this.retractDurationMs;
    this.fingerPhysics.triggerSnap();

    const proj = this.perspective.projectPoint(sharpenerX, sharpenerY);
    this.ripplePos = {
      x: proj.x - Math.cos(angle + BOOK_TILT_RAD) * 20,
      y: proj.y - Math.sin(angle + BOOK_TILT_RAD) * 20,
    };
    this.rippleRadius = 8;
    this.rippleAlpha = 0.48;
  }

  update(
    aim: FlickAimState,
    sharpenerX: number,
    sharpenerY: number,
    dtMs: number
  ): void {
    this.updateRipple(dtMs);

    const proj = this.perspective.projectPoint(sharpenerX, sharpenerY);

    if (aim.isAiming && aim.power > 0.01) {
      this.lastAngle = aim.angle;
      this.lastSharpenerPos = { x: sharpenerX, y: sharpenerY };
      this.retractTimer = 0;
      if (this.fingerPhysics.isReleasing) {
        this.fingerPhysics.resetToIdle();
      }
      this.fingerPhysics.step(aim.power, dtMs);

      this.drawTrajectoryGuide(proj.x, proj.y, aim.angle, aim.power);
      this.drawHandPose(proj.x, proj.y, aim.angle, false, 1);
      return;
    }

    this.guideGfx.clear();
    this.gaugeBadge.visible = false;

    if (aim.isPositioning) {
      this.lastSharpenerPos = { x: sharpenerX, y: sharpenerY };
      if (this.fingerPhysics.isReleasing) {
        this.fingerPhysics.resetToIdle();
      }
      this.fingerPhysics.step(0, dtMs);
      this.drawHandPose(proj.x, proj.y, WRIST_NATURAL_ANGLE + 0.25, true, 0.94);
      return;
    }

    if (this.fingerPhysics.isReleasing) {
      this.fingerPhysics.step(0, dtMs);
      this.retractTimer -= dtMs;
      const retractProgress = Math.max(0, Math.min(1, 1 - this.retractTimer / this.retractDurationMs));
      const fadeAlpha =
        retractProgress < 0.45 ? 1 : Math.max(0, 1 - (retractProgress - 0.45) / 0.55);

      const lastProj = this.perspective.projectPoint(
        this.lastSharpenerPos.x,
        this.lastSharpenerPos.y
      );
      this.drawHandPose(
        lastProj.x + retractProgress * 18,
        lastProj.y + retractProgress * 22,
        this.lastAngle,
        false,
        fadeAlpha
      );

      if (this.retractTimer <= 0) {
        this.fingerPhysics.resetToIdle();
        this.handRig.visible = false;
        this.shadowRig.visible = false;
      }
      return;
    }

    this.fingerPhysics.step(0, dtMs);
    this.handRig.visible = false;
    this.shadowRig.visible = false;
  }

  private updateRipple(dtMs: number): void {
    this.rippleGfx.clear();
    if (this.rippleAlpha <= 0.01) return;

    this.rippleRadius += (dtMs / 16.67) * 1.9;
    this.rippleAlpha *= Math.pow(0.89, dtMs / 16.67);
    this.rippleGfx
      .circle(this.ripplePos.x, this.ripplePos.y, this.rippleRadius)
      .stroke({ color: 0x5c4f41, width: 1.8, alpha: this.rippleAlpha });
  }

  private strokeArc(
    gfx: Graphics,
    cx: number,
    cy: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    style: { color: number; width: number; cap?: 'butt' | 'round' | 'square'; alpha?: number }
  ): void {
    const sx = cx + Math.cos(startAngle) * radius;
    const sy = cy + Math.sin(startAngle) * radius;
    gfx.moveTo(sx, sy).arc(cx, cy, radius, startAngle, endAngle).stroke(style);
  }

  private drawTrajectoryGuide(sx: number, sy: number, angle: number, power: number): void {
    this.guideGfx.clear();
    this.gaugeBadge.visible = false;

    const projAngle = angle + BOOK_TILT_RAD;
    const cos = Math.cos(projAngle);
    const sin = Math.sin(projAngle);

    // Muted pencil-graphite trajectory ticks
    const dotCount = 7;
    const maxLen = 46 + power * 180;
    for (let i = 1; i <= dotCount; i++) {
      const t = i / dotCount;
      const dist = 36 + t * maxLen;
      const radius = 3.4 - t * 1.5;
      const alpha = (1 - t * 0.65) * 0.56;
      this.guideGfx
        .circle(sx + cos * dist, sy + sin * dist, radius)
        .fill({ color: 0x3b3d42, alpha });
    }

    // Bold Curved Force & Angle Gauge above the projected sharpener (#e85226 -> #f5a623 -> #4ade58)
    const gaugeCx = Math.max(140, Math.min(1140, sx));
    const gaugeCy = Math.max(175, sy - 72);
    const arcRadius = 104;
    const bandWidth = 22;
    const rIn = arcRadius - bandWidth * 0.5;
    const rOut = arcRadius + bandWidth * 0.5;
    const arcStart = -Math.PI * 0.82;
    const arcEnd = -Math.PI * 0.18;
    const arcSpan = arcEnd - arcStart;

    const seg1End = arcStart + arcSpan * 0.36;
    const seg2End = arcStart + arcSpan * 0.72;
    const clampedPower = Math.max(0.03, Math.min(1, power));
    const activeEnd = arcStart + arcSpan * clampedPower;

    // 1. Thick dark chocolate-charcoal outer housing border (#241c14)
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, arcStart, arcEnd, {
      color: 0x241c14,
      width: bandWidth + 9,
      cap: 'butt',
      alpha: 0.96,
    });

    // 2. Smooth vibrant gradient sweep (#e85226 -> #f5a623 -> #4ade58) across 36 slices
    const steps = 36;
    const stepSpan = arcSpan / steps;
    for (let i = 0; i < steps; i++) {
      const tMid = (i + 0.5) / steps;
      const a0 = arcStart + i * stepSpan;
      const a1 = i === steps - 1 ? arcEnd : a0 + stepSpan + 0.004;
      const color =
        tMid <= 0.5
          ? lerpHexColor(0xe85226, 0xf5a623, tMid * 2)
          : lerpHexColor(0xf5a623, 0x4ade58, (tMid - 0.5) * 2);
      const isFilled = tMid <= clampedPower;

      this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, a0, a1, {
        color,
        width: bandWidth,
        cap: 'butt',
        alpha: isFilled ? 1 : 0.44,
      });
    }

    // Glossy upper specular sheen along filled arc
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius + 5.5, arcStart, activeEnd, {
      color: 0xffffff,
      width: 4.2,
      cap: 'butt',
      alpha: 0.28,
    });

    // 3. Inner cream-gold rim + crisp dark inner/outer housing borders
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rOut + 1.8, arcStart, arcEnd, {
      color: 0x241c14,
      width: 3.4,
      cap: 'butt',
      alpha: 1,
    });
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rIn - 1.8, arcStart, arcEnd, {
      color: 0x241c14,
      width: 3.4,
      cap: 'butt',
      alpha: 1,
    });
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rOut + 3.8, arcStart, arcEnd, {
      color: 0xe8d094,
      width: 1.5,
      cap: 'butt',
      alpha: 0.65,
    });
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rIn - 3.8, arcStart, arcEnd, {
      color: 0xe8d094,
      width: 1.4,
      cap: 'butt',
      alpha: 0.58,
    });

    const majorTicks = [arcStart, seg1End, seg2End, arcEnd];
    for (const tickAngle of majorTicks) {
      const dx = Math.cos(tickAngle);
      const dy = Math.sin(tickAngle);
      this.guideGfx
        .moveTo(gaugeCx + dx * (rIn - 3.6), gaugeCy + dy * (rIn - 3.6))
        .lineTo(gaugeCx + dx * (rOut + 3.6), gaugeCy + dy * (rOut + 3.6))
        .stroke({ color: 0x241c14, width: 3.4, cap: 'butt' });
    }
    const minorTicks = [0.18, 0.54, 0.86];
    for (const frac of minorTicks) {
      const tickAngle = arcStart + arcSpan * frac;
      const dx = Math.cos(tickAngle);
      const dy = Math.sin(tickAngle);
      this.guideGfx
        .moveTo(gaugeCx + dx * (rIn + 2), gaugeCy + dy * (rIn + 2))
        .lineTo(gaugeCx + dx * (rOut - 2), gaugeCy + dy * (rOut - 2))
        .stroke({ color: 0x241c14, width: 1.6, cap: 'butt', alpha: 0.55 });
    }

    // 4. Sculpted 3D bright green directional arrow chevron (#68ff4d)
    const ux = Math.cos(activeEnd);
    const uy = Math.sin(activeEnd);
    const tx = -uy;
    const ty = ux;
    const tipR = arcRadius + 1;
    const headBaseR = rOut + 13;
    const tailR = rOut + 25;

    const arrowPoly = [
      gaugeCx + ux * tipR,
      gaugeCy + uy * tipR,
      gaugeCx + ux * headBaseR + tx * 12.5,
      gaugeCy + uy * headBaseR + ty * 12.5,
      gaugeCx + ux * (headBaseR - 2) + tx * 5.2,
      gaugeCy + uy * (headBaseR - 2) + ty * 5.2,
      gaugeCx + ux * tailR + tx * 5.2,
      gaugeCy + uy * tailR + ty * 5.2,
      gaugeCx + ux * tailR - tx * 5.2,
      gaugeCy + uy * tailR - ty * 5.2,
      gaugeCx + ux * (headBaseR - 2) - tx * 5.2,
      gaugeCy + uy * (headBaseR - 2) - ty * 5.2,
      gaugeCx + ux * headBaseR - tx * 12.5,
      gaugeCy + uy * headBaseR - ty * 12.5,
    ];
    const rightFacet = [
      gaugeCx + ux * tipR,
      gaugeCy + uy * tipR,
      gaugeCx + ux * headBaseR + tx * 12.5,
      gaugeCy + uy * headBaseR + ty * 12.5,
      gaugeCx + ux * (headBaseR - 2) + tx * 5.2,
      gaugeCy + uy * (headBaseR - 2) + ty * 5.2,
      gaugeCx + ux * tailR + tx * 5.2,
      gaugeCy + uy * tailR + ty * 5.2,
      gaugeCx + ux * tailR,
      gaugeCy + uy * tailR,
    ];
    const leftFacet = [
      gaugeCx + ux * tipR,
      gaugeCy + uy * tipR,
      gaugeCx + ux * tailR,
      gaugeCy + uy * tailR,
      gaugeCx + ux * tailR - tx * 5.2,
      gaugeCy + uy * tailR - ty * 5.2,
      gaugeCx + ux * (headBaseR - 2) - tx * 5.2,
      gaugeCy + uy * (headBaseR - 2) - ty * 5.2,
      gaugeCx + ux * headBaseR - tx * 12.5,
      gaugeCy + uy * headBaseR - ty * 12.5,
    ];

    this.guideGfx
      .poly(arrowPoly)
      .fill({ color: 0x68ff4d })
      .poly(rightFacet)
      .fill({ color: 0x2eb822, alpha: 0.68 })
      .poly(leftFacet)
      .fill({ color: 0xbfffab, alpha: 0.45 })
      .poly(arrowPoly)
      .stroke({ color: 0x161c12, width: 2.6, join: 'round' });

    // 5. Larger dark rounded badge (134x48) nested cleanly beneath the arc
    const isHigh = power > 0.72;
    const isMed = power > 0.36;
    const tierLabel = isHigh ? 'High Force' : isMed ? 'Med Force' : 'Low Force';
    const tierTextColor = isHigh ? 0x68ff4d : isMed ? 0xf7b742 : 0xff7657;

    const rawDeg = Math.round((-angle * 180) / Math.PI) || 0;
    const cleanAngle = rawDeg > 180 ? rawDeg - 360 : rawDeg < -180 ? rawDeg + 360 : rawDeg;

    this.tierText.text = tierLabel;
    this.tierText.style.fill = tierTextColor;
    this.angleText.text = `Angle: ${cleanAngle}°`;
    this.gaugeBadge.position.set(gaugeCx, gaugeCy - 20);
    this.gaugeBadge.visible = true;
  }

  /**
   * Positions the full tabletop hand rig behind the projected sharpener with
   * natural bottom-right wrist orientation and 3-segment MCP->PIP->DIP articulation.
   */
  private drawHandPose(
    sx: number,
    sy: number,
    aimAngle: number,
    isRepositioning: boolean,
    alpha: number
  ): void {
    this.handRig.visible = true;
    this.shadowRig.visible = true;

    const tension = this.fingerPhysics.springTension;
    const releasing = this.fingerPhysics.isReleasing;
    const releasePos = this.fingerPhysics.releasePos;

    // Select photorealistic pose texture
    const activeTex = isRepositioning
      ? this.cradleTex
      : releasing && releasePos > 0.05
        ? this.flickedTex
        : this.cockedTex;
    if (this.handSprite.texture !== activeTex) {
      this.handSprite.texture = activeTex;
      this.handShadowSprite.texture = activeTex;
    }

    // Ergonomic wrist bias toward bottom-right tabletop corner while staying behind sharpener
    const projAimAngle = aimAngle + BOOK_TILT_RAD;
    const wristDiff = shortestAngleDiff(projAimAngle, WRIST_NATURAL_ANGLE);
    const clampedBias = Math.max(-0.26, Math.min(0.26, wristDiff * 0.34));
    const whipRot = releasing ? (1 - Math.min(1.15, Math.max(-0.4, releasePos))) * 0.08 : 0;
    const handAngle = projAimAngle + clampedBias + whipRot;

    const tremor = this.fingerPhysics.highTensionTremorPx;
    const offsetBack = isRepositioning
      ? 22
      : releasing
        ? 18 - Math.min(1.15, Math.max(-0.4, releasePos)) * 18
        : 16 + tension * 18;

    const hx = sx - Math.cos(projAimAngle) * offsetBack + tremor * 0.7;
    const hy = sy - Math.sin(projAimAngle) * offsetBack - tremor * 0.5;

    const stretchX = releasing
      ? HAND_BASE_SCALE * (1 + Math.max(0, 1 - Math.abs(releasePos - 0.5)) * 0.05)
      : HAND_BASE_SCALE * (1 - tension * 0.03);
    const stretchY = releasing
      ? HAND_BASE_SCALE * (1 - Math.max(0, 1 - Math.abs(releasePos - 0.5)) * 0.03)
      : HAND_BASE_SCALE * (1 + tension * 0.03);

    this.handRig.position.set(hx, hy);
    this.handRig.rotation = handAngle;
    this.handRig.scale.set(stretchX, stretchY);
    this.handRig.alpha = alpha;

    // Directional warm-lamp silhouette shadow shifts smoothly with finger tension lift
    const lift = this.fingerPhysics.contactLiftPx;
    this.shadowRig.position.set(hx + 10 + lift * 0.7, hy + 14 + lift);
    this.shadowRig.rotation = handAngle;
    this.shadowRig.scale.set(stretchX, stretchY);
    this.shadowRig.alpha = alpha * Math.max(0.16, 0.28 - lift * 0.012);
  }
}
