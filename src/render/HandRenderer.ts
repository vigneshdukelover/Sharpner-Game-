import { Container, Graphics, Text } from 'pixi.js';
import type { FlickAimState } from '../input/FlickController';

/**
 * Articulated 2D top-down human hand & flicking index finger rig.
 * Enters naturally with a warm-shaded wrist/palm silhouette, cocks the index finger
 * back against the opposing thumb during aiming, snaps forward on release,
 * emits a subtle tactile paper-tap ripple, and draws a curved Force & Angle gauge.
 */
export class HandRenderer {
  readonly root = new Container();
  private guideGfx = new Graphics();
  private handShadowGfx = new Graphics();
  private handRig = new Container();
  private handGfx = new Graphics();
  private rippleGfx = new Graphics();
  private gaugeBadge = new Container();
  private gaugeBadgeBg = new Graphics();
  private tierText: Text;
  private angleText: Text;

  private snapProgress = -1; // -1 = idle, 0..1 = active flick snap
  private retractTimer = 0;
  private lastAngle = 0;
  private lastSharpenerPos = { x: 300, y: 360 };
  private rippleRadius = 0;
  private rippleAlpha = 0;
  private ripplePos = { x: 0, y: 0 };

  constructor() {
    this.tierText = new Text({
      text: '',
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        fontSize: 13.5,
        fontWeight: '700',
        fill: 0x5ce66d,
        align: 'center',
      },
    });
    this.tierText.anchor.set(0.5);
    this.tierText.position.set(0, -8.5);

    this.angleText = new Text({
      text: '',
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
        fontSize: 12.5,
        fontWeight: '700',
        fill: 0xf8f6f0,
        align: 'center',
      },
    });
    this.angleText.anchor.set(0.5);
    this.angleText.position.set(0, 9.5);

    this.gaugeBadgeBg
      .roundRect(-56, -20, 112, 40, 11)
      .fill({ color: 0x1f2421, alpha: 0.92 })
      .roundRect(-56, -20, 112, 40, 11)
      .stroke({ color: 0xd9b15f, width: 1.8, alpha: 0.92 });
    this.gaugeBadge.addChild(this.gaugeBadgeBg, this.tierText, this.angleText);
    this.gaugeBadge.visible = false;

    this.handRig.addChild(this.handGfx);
    this.root.addChild(
      this.guideGfx,
      this.rippleGfx,
      this.handShadowGfx,
      this.handRig,
      this.gaugeBadge
    );
    this.handRig.visible = false;
    this.handShadowGfx.visible = false;
  }

  triggerSnapFlick(sharpenerX: number, sharpenerY: number, angle: number): void {
    this.lastSharpenerPos = { x: sharpenerX, y: sharpenerY };
    this.lastAngle = angle;
    this.snapProgress = 0;
    this.retractTimer = 360;
    this.ripplePos = {
      x: sharpenerX - Math.cos(angle) * 18,
      y: sharpenerY - Math.sin(angle) * 18,
    };
    this.rippleRadius = 6;
    this.rippleAlpha = 0.45;
  }

  update(
    aim: FlickAimState,
    sharpenerX: number,
    sharpenerY: number,
    dtMs: number
  ): void {
    this.updateRipple(dtMs);

    if (aim.isAiming && aim.power > 0.01) {
      this.lastAngle = aim.angle;
      this.lastSharpenerPos = { x: sharpenerX, y: sharpenerY };
      this.snapProgress = -1;
      this.retractTimer = 0;

      this.drawTrajectoryGuide(sharpenerX, sharpenerY, aim.angle, aim.power);
      this.drawHandPose(sharpenerX, sharpenerY, aim.angle, aim.power, 0, 1);
      return;
    }

    this.guideGfx.clear();
    this.gaugeBadge.visible = false;

    if (this.snapProgress >= 0) {
      this.snapProgress = Math.min(1, this.snapProgress + dtMs / 105);
      // Fast snap ease-out
      const snapEase = 1 - Math.pow(1 - this.snapProgress, 3);
      const fadeAlpha = this.snapProgress >= 1 ? Math.max(0, this.retractTimer / 280) : 1;

      this.drawHandPose(
        this.lastSharpenerPos.x,
        this.lastSharpenerPos.y,
        this.lastAngle,
        0,
        snapEase,
        fadeAlpha
      );

      if (this.snapProgress >= 1) {
        this.retractTimer -= dtMs;
        if (this.retractTimer <= 0) {
          this.snapProgress = -1;
          this.handRig.visible = false;
          this.handShadowGfx.visible = false;
        }
      }
      return;
    }

    this.handRig.visible = false;
    this.handShadowGfx.visible = false;
  }

  private updateRipple(dtMs: number): void {
    this.rippleGfx.clear();
    if (this.rippleAlpha <= 0.01) return;

    this.rippleRadius += (dtMs / 16.67) * 1.9;
    this.rippleAlpha *= Math.pow(0.89, dtMs / 16.67);
    this.rippleGfx
      .circle(this.ripplePos.x, this.ripplePos.y, this.rippleRadius)
      .stroke({ color: 0x5c4f41, width: 1.6, alpha: this.rippleAlpha });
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

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Muted pencil-graphite trajectory ticks
    const dotCount = 7;
    const maxLen = 42 + power * 175;
    for (let i = 1; i <= dotCount; i++) {
      const t = i / dotCount;
      const dist = 30 + t * maxLen;
      const radius = 3.2 - t * 1.4;
      const alpha = (1 - t * 0.65) * 0.55;
      this.guideGfx
        .circle(sx + cos * dist, sy + sin * dist, radius)
        .fill({ color: 0x3b3d42, alpha });
    }

    // Curved segmented Force Gauge above the sharpener (Green -> Amber -> Red-Orange)
    const gaugeCx = Math.max(115, Math.min(1165, sx));
    const gaugeCy = Math.max(158, sy - 66);
    const arcRadius = 74;
    const bandWidth = 17;
    const rIn = arcRadius - bandWidth * 0.5;
    const rOut = arcRadius + bandWidth * 0.5;
    const arcStart = -Math.PI * 0.84;
    const arcEnd = -Math.PI * 0.16;
    const arcSpan = arcEnd - arcStart;

    const seg1End = arcStart + arcSpan * 0.36;
    const seg2End = arcStart + arcSpan * 0.72;

    // 1. Dark outer frame & backing band
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, arcStart, arcEnd, {
      color: 0x161918,
      width: bandWidth + 6.5,
      cap: 'butt',
      alpha: 0.96,
    });

    // 2. Three muted base color zones (Green -> Amber -> Red-Orange)
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, arcStart, seg1End, {
      color: 0x2c7838,
      width: bandWidth,
      cap: 'butt',
      alpha: 0.9,
    });
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, seg1End, seg2End, {
      color: 0x9e6318,
      width: bandWidth,
      cap: 'butt',
      alpha: 0.9,
    });
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, seg2End, arcEnd, {
      color: 0x9c321f,
      width: bandWidth,
      cap: 'butt',
      alpha: 0.9,
    });

    // 3. Vibrant active fill from arcStart up to activeEnd across each reached tier
    const clampedPower = Math.max(0.03, Math.min(1, power));
    const activeEnd = arcStart + arcSpan * clampedPower;

    const gEnd = Math.min(activeEnd, seg1End);
    if (gEnd > arcStart) {
      this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, arcStart, gEnd, {
        color: 0x4fd460,
        width: bandWidth,
        cap: 'butt',
        alpha: 1,
      });
    }
    if (activeEnd > seg1End) {
      const aEnd = Math.min(activeEnd, seg2End);
      this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, seg1End, aEnd, {
        color: 0xf5a623,
        width: bandWidth,
        cap: 'butt',
        alpha: 1,
      });
    }
    if (activeEnd > seg2End) {
      this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius, seg2End, activeEnd, {
        color: 0xf0522b,
        width: bandWidth,
        cap: 'butt',
        alpha: 1,
      });
    }

    // Subtle specular sheen along upper edge of active arc
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, arcRadius + 4.2, arcStart, activeEnd, {
      color: 0xffffff,
      width: 3.2,
      cap: 'butt',
      alpha: 0.25,
    });

    // 4. Crisp dark borders & radial segment dividers
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rOut + 1.5, arcStart, arcEnd, {
      color: 0x161918,
      width: 2.8,
      cap: 'butt',
      alpha: 1,
    });
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rIn - 1.5, arcStart, arcEnd, {
      color: 0x161918,
      width: 2.8,
      cap: 'butt',
      alpha: 1,
    });
    // Subtle warm-gold outer rim highlight
    this.strokeArc(this.guideGfx, gaugeCx, gaugeCy, rOut + 3.0, arcStart, arcEnd, {
      color: 0xd9b15f,
      width: 1.1,
      cap: 'butt',
      alpha: 0.45,
    });

    const dividerAngles = [arcStart, seg1End, seg2End, arcEnd];
    for (const divAngle of dividerAngles) {
      const dx = Math.cos(divAngle);
      const dy = Math.sin(divAngle);
      this.guideGfx
        .moveTo(gaugeCx + dx * (rIn - 2.8), gaugeCy + dy * (rIn - 2.8))
        .lineTo(gaugeCx + dx * (rOut + 2.8), gaugeCy + dy * (rOut + 2.8))
        .stroke({ color: 0x161918, width: 3.0, cap: 'butt' });
    }

    // 5. Bright green directional chevron/arrow pointing onto the active gauge position
    const ux = Math.cos(activeEnd);
    const uy = Math.sin(activeEnd);
    // Tangent pointing clockwise along the arc
    const tx = -uy;
    const ty = ux;
    const tipR = arcRadius + 1.5;
    const headBaseR = rOut + 10.5;
    const tailR = rOut + 18.5;

    const arrowPoly = [
      gaugeCx + ux * tipR,
      gaugeCy + uy * tipR,
      gaugeCx + ux * headBaseR + tx * 9.5,
      gaugeCy + uy * headBaseR + ty * 9.5,
      gaugeCx + ux * (headBaseR - 1.5) + tx * 4.2,
      gaugeCy + uy * (headBaseR - 1.5) + ty * 4.2,
      gaugeCx + ux * tailR + tx * 4.2,
      gaugeCy + uy * tailR + ty * 4.2,
      gaugeCx + ux * tailR - tx * 4.2,
      gaugeCy + uy * tailR - ty * 4.2,
      gaugeCx + ux * (headBaseR - 1.5) - tx * 4.2,
      gaugeCy + uy * (headBaseR - 1.5) - ty * 4.2,
      gaugeCx + ux * headBaseR - tx * 9.5,
      gaugeCy + uy * headBaseR - ty * 9.5,
    ];
    this.guideGfx
      .poly(arrowPoly)
      .fill({ color: 0x5cf242 })
      .poly(arrowPoly)
      .stroke({ color: 0x141d12, width: 2.2, join: 'round' });

    // Inner bright highlight facet on arrow
    this.guideGfx
      .moveTo(gaugeCx + ux * (tipR + 4), gaugeCy + uy * (tipR + 4))
      .lineTo(gaugeCx + ux * (tailR - 2.5), gaugeCy + uy * (tailR - 2.5))
      .stroke({ color: 0xbfffab, width: 2.2, cap: 'round', alpha: 0.78 });

    // 6. Nested dark pill displaying Force tier (colored by tier) and Angle
    const isHigh = power > 0.72;
    const isMed = power > 0.36;
    const tierLabel = isHigh ? 'High Force' : isMed ? 'Med Force' : 'Low Force';
    const tierTextColor = isHigh ? 0xff6b47 : isMed ? 0xf7b742 : 0x5ce66d;

    const rawDeg = Math.round((-angle * 180) / Math.PI) || 0;
    const cleanAngle = rawDeg > 180 ? rawDeg - 360 : rawDeg < -180 ? rawDeg + 360 : rawDeg;

    this.tierText.text = tierLabel;
    this.tierText.style.fill = tierTextColor;
    this.angleText.text = `Angle: ${cleanAngle}°`;
    this.gaugeBadge.position.set(gaugeCx, gaugeCy - 14);
    this.gaugeBadge.visible = true;
  }

  /**
   * Draws the articulated hand positioned behind the sharpener along `angle`.
   * - `cockPower` [0..1] curls the index finger back against the thumb.
   * - `snapAmount` [0..1] whips the index finger forward past the sharpener's tail.
   */
  private drawHandPose(
    sx: number,
    sy: number,
    angle: number,
    cockPower: number,
    snapAmount: number,
    alpha: number
  ): void {
    this.handRig.visible = true;
    this.handShadowGfx.visible = true;

    const handOffsetBack = 68 + cockPower * 16 - snapAmount * 14;
    const hx = sx - Math.cos(angle) * handOffsetBack;
    const hy = sy - Math.sin(angle) * handOffsetBack;

    this.handRig.position.set(hx, hy);
    this.handRig.rotation = angle;
    this.handRig.alpha = alpha;

    // Shadow sits slightly down-right on the paper
    this.handShadowGfx.position.set(hx + 7, hy + 10);
    this.handShadowGfx.rotation = angle;
    this.handShadowGfx.alpha = alpha * 0.24;

    this.drawHandGeometry(this.handGfx, cockPower, snapAmount, false);
    this.drawHandGeometry(this.handShadowGfx, cockPower, snapAmount, true);
  }

  private drawHandGeometry(
    gfx: Graphics,
    cockPower: number,
    snapAmount: number,
    isShadow: boolean
  ): void {
    gfx.clear();

    const skinBase = isShadow ? 0x241811 : 0xdca583;
    const skinShade = isShadow ? 0x241811 : 0xc38764;
    const skinDeepShade = isShadow ? 0x241811 : 0xad704e;
    const skinHighlight = isShadow ? 0x241811 : 0xefc7ab;
    const nailColor = isShadow ? 0x241811 : 0xf7e2d5;
    const outline = isShadow ? 0x241811 : 0x7a4b30;

    // 1. Natural tapered forearm, wrist, and palm contour (no boxy cuff)
    const wristPalmPoly = [
      -132, -16,
      -92, -17,
      -54, -15, // wrist upper contour
      -34, -20, // radial wrist flare into thumb heel
      -10, -24,
      12, -17, // index knuckle base
      19, -2,
      17, 16,  // ulnar palm edge
      4, 26,
      -26, 25, // hypothenar heel of palm
      -56, 19, // wrist lower contour
      -96, 22,
      -132, 23,
    ];

    gfx.poly(wristPalmPoly).fill({ color: skinBase });

    if (!isShadow) {
      // Soft forearm/ulnar shadow contour along lower palm & wrist
      gfx
        .poly([
          -128, 8,
          -56, 8,
          -22, 12,
          12, 10,
          16, 17,
          3, 25,
          -26, 24,
          -56, 18,
          -128, 22,
        ])
        .fill({ color: skinShade, alpha: 0.65 });

      // Dorsal hand / metacarpal warm catchlight
      gfx
        .ellipse(-18, -5, 28, 13)
        .fill({ color: skinHighlight, alpha: 0.45 })
        .ellipse(-86, -2, 34, 10)
        .fill({ color: skinHighlight, alpha: 0.28 });

      // Subtle wrist crease lines
      gfx
        .moveTo(-48, -11)
        .lineTo(-46, 13)
        .stroke({ color: outline, width: 1.0, alpha: 0.22 })
        .moveTo(-53, -9)
        .lineTo(-51, 11)
        .stroke({ color: outline, width: 0.9, alpha: 0.16 });

      gfx
        .poly(wristPalmPoly)
        .stroke({ color: outline, width: 1.2, alpha: 0.55, join: 'round' });
    }

    // 2. Curled lower fingers (pinky, ring, middle) tucked cleanly along lower palm (+Y)
    const tuckedFingers = [
      { x: 0, y: 17, w: 22, h: 10.5, rot: 0.12 },
      { x: 6, y: 8.5, w: 25, h: 11.5, rot: 0.06 },
      { x: 11, y: -0.5, w: 26, h: 12, rot: 0.02 },
    ];
    for (const f of tuckedFingers) {
      gfx.roundRect(f.x, f.y, f.w, f.h, 5.5).fill({ color: skinShade });
      if (!isShadow) {
        gfx
          .roundRect(f.x + 2, f.y + 1.5, f.w - 6, f.h * 0.42, 3)
          .fill({ color: skinBase, alpha: 0.72 })
          // Subtle knuckle crease
          .moveTo(f.x + f.w * 0.52, f.y + 2)
          .lineTo(f.x + f.w * 0.52, f.y + f.h - 2)
          .stroke({ color: skinDeepShade, width: 1.0, alpha: 0.55 })
          .roundRect(f.x, f.y, f.w, f.h, 5.5)
          .stroke({ color: outline, width: 1.05, alpha: 0.5 });
      }
    }

    // 3. Opposing thumb bracing naturally from upper-left (-Y)
    const thumbPoly = [
      -20, -18,
      -4, -26,
      16, -24,
      31, -15,
      33, -7,
      25, -2,
      9, -8,
      -8, -10,
    ];
    gfx.poly(thumbPoly).fill({ color: skinBase });
    if (!isShadow) {
      gfx
        // Warm highlight along thumb ridge
        .ellipse(8, -18, 14, 5)
        .fill({ color: skinHighlight, alpha: 0.55 })
        // Thumb pad shading
        .ellipse(4, -11, 11, 4.5)
        .fill({ color: skinShade, alpha: 0.4 })
        // Thumb IP crease
        .moveTo(15, -21)
        .lineTo(13, -12)
        .stroke({ color: skinDeepShade, width: 1.0, alpha: 0.48 })
        // Thumb outline
        .poly(thumbPoly)
        .stroke({ color: outline, width: 1.1, alpha: 0.55, join: 'round' })
        // Thumbnail with subtle cuticle tint
        .ellipse(26.5, -11.5, 5.2, 3.2)
        .fill({ color: nailColor, alpha: 0.92 })
        .ellipse(26.5, -11.5, 5.2, 3.2)
        .stroke({ color: skinDeepShade, width: 0.8, alpha: 0.55 });
    }

    // 4. Articulated index finger: curls back with `cockPower`, whips straight forward with `snapAmount`
    const curlBack = cockPower * 22;
    const extendForward = snapAmount * 36;
    const knuckleX = 11;
    const knuckleY = -6;
    const midX = 28 - curlBack * 0.55 + extendForward * 0.45;
    const midY = -6.5 + cockPower * 10 - snapAmount * 2;
    const tipX = 44 - curlBack + extendForward;
    const tipY = -5 + cockPower * 3;

    if (!isShadow) {
      // Soft outer contour stroke
      gfx
        .moveTo(knuckleX, knuckleY)
        .lineTo(midX, midY)
        .lineTo(tipX, tipY)
        .stroke({ color: outline, width: 15.2, cap: 'round', join: 'round', alpha: 0.58 });
    }

    // Main proximal + distal finger body
    gfx
      .moveTo(knuckleX, knuckleY)
      .lineTo(midX, midY)
      .stroke({ color: skinBase, width: 13.4, cap: 'round', join: 'round' })
      .moveTo(midX, midY)
      .lineTo(tipX, tipY)
      .stroke({ color: skinHighlight, width: 11.8, cap: 'round', join: 'round' });

    if (!isShadow) {
      // Top ridge highlight on proximal phalanx
      gfx
        .moveTo(knuckleX + 2, knuckleY - 2)
        .lineTo(midX - 1, midY - 2)
        .stroke({ color: skinHighlight, width: 5.5, cap: 'round', alpha: 0.75 });

      // Subtle PIP knuckle crease
      gfx
        .moveTo(midX - 1, midY - 4.2)
        .lineTo(midX - 1, midY + 4.2)
        .stroke({ color: skinDeepShade, width: 1.1, alpha: 0.55 });

      // Realistic fingernail at index tip with slight sheen
      gfx
        .ellipse(tipX + 0.5, tipY - 0.3, 4.8, 3.3)
        .fill({ color: nailColor, alpha: 0.94 })
        .ellipse(tipX + 0.5, tipY - 0.3, 4.8, 3.3)
        .stroke({ color: skinDeepShade, width: 0.8, alpha: 0.5 })
        .ellipse(tipX + 1.5, tipY - 1.0, 2.2, 1.1)
        .fill({ color: 0xffffff, alpha: 0.65 });
    }
  }
}
