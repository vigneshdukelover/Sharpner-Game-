import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { Text } from 'pixi.js';
import type { FlickAimState } from '../input/FlickController';

const HAND_HI_DPI = 2;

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

/**
 * Articulated 2D top-down human hand & flicking index finger rig built with
 * high-DPI Canvas2D textures (~1.75x tabletop scale): realistic warm-shaded wrist/palm,
 * tucked lower fingers, opposing thumb + nail, articulated two-segment index finger + nail,
 * tactile paper-tap ripple, and a bold curved Force & Angle arc gauge.
 */
export class HandRenderer {
  readonly root = new Container();
  private guideGfx = new Graphics();
  private rippleGfx = new Graphics();

  private shadowRig = new Container();
  private baseShadowSprite: Sprite;
  private proxShadowSprite: Sprite;
  private distalShadowSprite: Sprite;

  private handRig = new Container();
  private baseHandSprite: Sprite;
  private proxFingerSprite: Sprite;
  private distalFingerSprite: Sprite;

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

    // Pre-bake 2x high-DPI Canvas2D textures for hand + shadows (zero per-frame GPU leaks)
    const baseTex = this.createBaseHandTexture(false);
    const baseShadowTex = this.createBaseHandTexture(true);
    const proxTex = this.createProximalFingerTexture(false);
    const proxShadowTex = this.createProximalFingerTexture(true);
    const distTex = this.createDistalFingerTexture(false);
    const distShadowTex = this.createDistalFingerTexture(true);

    this.baseHandSprite = new Sprite(baseTex);
    this.baseHandSprite.anchor.set(280 / 420, 105 / 210);
    this.baseHandSprite.scale.set(1 / HAND_HI_DPI);

    this.proxFingerSprite = new Sprite(proxTex);
    this.proxFingerSprite.anchor.set(20 / 80, 28 / 56);
    this.proxFingerSprite.scale.set(1 / HAND_HI_DPI);

    this.distalFingerSprite = new Sprite(distTex);
    this.distalFingerSprite.anchor.set(18 / 76, 26 / 52);
    this.distalFingerSprite.scale.set(1 / HAND_HI_DPI);

    this.baseShadowSprite = new Sprite(baseShadowTex);
    this.baseShadowSprite.anchor.set(280 / 420, 105 / 210);
    this.baseShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.proxShadowSprite = new Sprite(proxShadowTex);
    this.proxShadowSprite.anchor.set(20 / 80, 28 / 56);
    this.proxShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.distalShadowSprite = new Sprite(distShadowTex);
    this.distalShadowSprite.anchor.set(18 / 76, 26 / 52);
    this.distalShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.shadowRig.addChild(
      this.baseShadowSprite,
      this.proxShadowSprite,
      this.distalShadowSprite
    );
    this.handRig.addChild(
      this.baseHandSprite,
      this.proxFingerSprite,
      this.distalFingerSprite
    );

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

  private createBaseHandTexture(isShadow: boolean): Texture {
    const w = 420;
    const h = 210;
    const canvas = document.createElement('canvas');
    canvas.width = w * HAND_HI_DPI;
    canvas.height = h * HAND_HI_DPI;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HAND_HI_DPI, HAND_HI_DPI);
    // Origin at (280, 105) -> local x: [-280..140], y: [-105..105]
    ctx.translate(280, 105);

    const drawWristPalmPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(-268, -32);
      ctx.bezierCurveTo(-185, -33, -120, -28, -88, -28);
      ctx.bezierCurveTo(-56, -28, -36, -40, -10, -42);
      ctx.bezierCurveTo(10, -43, 24, -26, 30, -6);
      ctx.bezierCurveTo(34, 14, 28, 36, 10, 44);
      ctx.bezierCurveTo(-18, 49, -56, 42, -94, 35);
      ctx.bezierCurveTo(-136, 36, -196, 42, -268, 45);
      ctx.closePath();
    };

    if (isShadow) {
      ctx.fillStyle = 'rgba(26, 16, 10, 0.92)';
      drawWristPalmPath();
      ctx.fill();

      // Shadow tucked fingers
      const sFingers = [
        { x: 0, y: 32, len: 36, thick: 18.5, rot: 0.14 },
        { x: 6, y: 18, len: 38, thick: 19.5, rot: 0.08 },
        { x: 10, y: 4, len: 38, thick: 20.5, rot: 0.03 },
      ];
      for (const f of sFingers) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.beginPath();
        ctx.roundRect(0, -f.thick * 0.5, f.len, f.thick, f.thick * 0.5);
        ctx.fill();
        ctx.restore();
      }

      // Shadow opposing thumb
      ctx.beginPath();
      ctx.moveTo(-36, -28);
      ctx.bezierCurveTo(-14, -48, 22, -48, 52, -31);
      ctx.bezierCurveTo(64, -24, 62, -11, 48, -8);
      ctx.bezierCurveTo(26, -12, 4, -18, -18, -17);
      ctx.closePath();
      ctx.fill();
      return Texture.from(canvas);
    }

    // 1. Forearm, wrist, and palm base gradient
    drawWristPalmPath();
    const palmGrad = ctx.createLinearGradient(-140, -42, 20, 46);
    palmGrad.addColorStop(0, '#dba27e');
    palmGrad.addColorStop(0.45, '#e8b897');
    palmGrad.addColorStop(0.85, '#d49672');
    palmGrad.addColorStop(1, '#bd7e5b');
    ctx.fillStyle = palmGrad;
    ctx.fill();

    // Soft dorsal hand catchlight & metacarpal warmth
    ctx.save();
    drawWristPalmPath();
    ctx.clip();

    const catchlight = ctx.createRadialGradient(-26, -12, 6, -26, -8, 72);
    catchlight.addColorStop(0, 'rgba(246, 212, 186, 0.72)');
    catchlight.addColorStop(0.6, 'rgba(238, 195, 164, 0.32)');
    catchlight.addColorStop(1, 'rgba(238, 195, 164, 0)');
    ctx.fillStyle = catchlight;
    ctx.fillRect(-160, -50, 200, 100);

    // Lower ulnar / forearm warm shadow
    const ulnarShade = ctx.createLinearGradient(0, 10, 0, 48);
    ulnarShade.addColorStop(0, 'rgba(183, 123, 88, 0)');
    ulnarShade.addColorStop(1, 'rgba(150, 92, 61, 0.62)');
    ctx.fillStyle = ulnarShade;
    ctx.fillRect(-270, 8, 310, 44);

    // Subtle anatomical wrist crease lines
    ctx.strokeStyle = 'rgba(130, 76, 48, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-84, -22);
    ctx.quadraticCurveTo(-80, 3, -82, 26);
    ctx.moveTo(-92, -19);
    ctx.quadraticCurveTo(-89, 4, -90, 22);
    ctx.stroke();
    ctx.restore();

    // Soft warm perimeter stroke around wrist/palm
    ctx.strokeStyle = 'rgba(116, 67, 42, 0.48)';
    ctx.lineWidth = 1.6;
    drawWristPalmPath();
    ctx.stroke();

    // 2. Three curled lower fingers (pinky, ring, middle)
    const fingers = [
      { x: 0, y: 32, len: 36, thick: 18.5, rot: 0.14 },
      { x: 6, y: 18, len: 38, thick: 19.5, rot: 0.08 },
      { x: 10, y: 4, len: 38, thick: 20.5, rot: 0.03 },
    ];
    for (const f of fingers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);

      const fGrad = ctx.createLinearGradient(0, -f.thick * 0.5, 0, f.thick * 0.5);
      fGrad.addColorStop(0, '#e5b28f');
      fGrad.addColorStop(0.5, '#d19470');
      fGrad.addColorStop(1, '#ab6e4c');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.roundRect(0, -f.thick * 0.5, f.len, f.thick, f.thick * 0.5);
      ctx.fill();

      // Subtle finger-fold shadow crease
      ctx.strokeStyle = 'rgba(128, 72, 44, 0.42)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(f.len * 0.52, -f.thick * 0.34);
      ctx.lineTo(f.len * 0.52, f.thick * 0.34);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(116, 67, 42, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(0, -f.thick * 0.5, f.len, f.thick, f.thick * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Sculpted opposing thumb (-Y side) with natural pad shading & thumbnail
    const drawThumbPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(-36, -28);
      ctx.bezierCurveTo(-14, -48, 22, -48, 52, -31);
      ctx.bezierCurveTo(64, -24, 62, -11, 48, -8);
      ctx.bezierCurveTo(26, -12, 4, -18, -18, -17);
      ctx.closePath();
    };

    const thumbGrad = ctx.createLinearGradient(-15, -48, 45, -8);
    thumbGrad.addColorStop(0, '#eec3a4');
    thumbGrad.addColorStop(0.55, '#dfa886');
    thumbGrad.addColorStop(1, '#bd7f5b');
    ctx.fillStyle = thumbGrad;
    drawThumbPath();
    ctx.fill();

    // Thumb top highlight & pad shadow
    ctx.save();
    drawThumbPath();
    ctx.clip();
    const tHighlight = ctx.createRadialGradient(14, -36, 2, 14, -33, 28);
    tHighlight.addColorStop(0, 'rgba(250, 224, 204, 0.78)');
    tHighlight.addColorStop(1, 'rgba(250, 224, 204, 0)');
    ctx.fillStyle = tHighlight;
    ctx.fillRect(-30, -52, 95, 48);

    // Thumb IP knuckle crease
    ctx.strokeStyle = 'rgba(138, 82, 54, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(24, -40);
    ctx.quadraticCurveTo(22, -30, 20, -22);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(116, 67, 42, 0.52)';
    ctx.lineWidth = 1.5;
    drawThumbPath();
    ctx.stroke();

    // Thumbnail with soft ivory gradient & specular glint
    ctx.save();
    ctx.translate(46, -21);
    ctx.rotate(0.45);
    const nailGrad = ctx.createLinearGradient(-7, -5, 7, 5);
    nailGrad.addColorStop(0, '#f3d4c2');
    nailGrad.addColorStop(0.5, '#fae9df');
    nailGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = nailGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(158, 102, 74, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    return Texture.from(canvas);
  }

  private createProximalFingerTexture(isShadow: boolean): Texture {
    const w = 80;
    const h = 56;
    const canvas = document.createElement('canvas');
    canvas.width = w * HAND_HI_DPI;
    canvas.height = h * HAND_HI_DPI;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HAND_HI_DPI, HAND_HI_DPI);
    ctx.translate(20, 28); // MCP knuckle pivot at (0,0), PIP joint at (+36, 0)

    const len = 36;
    const r0 = 11.5;
    const r1 = 10.2;

    const drawCapsule = (): void => {
      ctx.beginPath();
      ctx.arc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(len, -r1);
      ctx.arc(len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
    };

    if (isShadow) {
      ctx.fillStyle = 'rgba(26, 16, 10, 0.92)';
      drawCapsule();
      ctx.fill();
      return Texture.from(canvas);
    }

    const grad = ctx.createLinearGradient(0, -r0, 0, r0);
    grad.addColorStop(0, '#eec3a4');
    grad.addColorStop(0.5, '#dba27e');
    grad.addColorStop(1, '#b77b58');
    ctx.fillStyle = grad;
    drawCapsule();
    ctx.fill();

    // Subtle dorsal finger highlight
    const sheen = ctx.createLinearGradient(2, -r0 + 2, len - 2, 0);
    sheen.addColorStop(0, 'rgba(255, 232, 214, 0.5)');
    sheen.addColorStop(1, 'rgba(255, 232, 214, 0.15)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.roundRect(2, -r0 + 2.2, len - 4, 7.5, 4);
    ctx.fill();

    ctx.strokeStyle = 'rgba(116, 67, 42, 0.5)';
    ctx.lineWidth = 1.4;
    drawCapsule();
    ctx.stroke();

    return Texture.from(canvas);
  }

  private createDistalFingerTexture(isShadow: boolean): Texture {
    const w = 76;
    const h = 52;
    const canvas = document.createElement('canvas');
    canvas.width = w * HAND_HI_DPI;
    canvas.height = h * HAND_HI_DPI;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HAND_HI_DPI, HAND_HI_DPI);
    ctx.translate(18, 26); // PIP joint pivot at (0,0), tip at (+32, 0)

    const len = 32;
    const r0 = 10.0;
    const r1 = 8.4;

    const drawCapsule = (): void => {
      ctx.beginPath();
      ctx.arc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(len, -r1);
      ctx.arc(len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
    };

    if (isShadow) {
      ctx.fillStyle = 'rgba(26, 16, 10, 0.92)';
      drawCapsule();
      ctx.fill();
      return Texture.from(canvas);
    }

    const grad = ctx.createLinearGradient(0, -r0, 0, r0);
    grad.addColorStop(0, '#f2cab0');
    grad.addColorStop(0.55, '#dfa886');
    grad.addColorStop(1, '#ba7e5b');
    ctx.fillStyle = grad;
    drawCapsule();
    ctx.fill();

    // Subtle PIP knuckle crease
    ctx.strokeStyle = 'rgba(138, 82, 54, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(116, 67, 42, 0.5)';
    ctx.lineWidth = 1.35;
    drawCapsule();
    ctx.stroke();

    // Realistic fingernail at tip with crescent & glossy specular sheen
    const nailX = len - 2.2;
    const nailY = -0.6;
    const nailGrad = ctx.createLinearGradient(nailX - 7, nailY - 4, nailX + 7, nailY + 4);
    nailGrad.addColorStop(0, '#f2d0be');
    nailGrad.addColorStop(0.45, '#faebe2');
    nailGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = nailGrad;
    ctx.beginPath();
    ctx.ellipse(nailX, nailY, 7.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(156, 102, 74, 0.52)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Glossy specular highlight on nail
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(nailX + 1.4, nailY - 1.5, 3.2, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();

    return Texture.from(canvas);
  }

  triggerSnapFlick(sharpenerX: number, sharpenerY: number, angle: number): void {
    this.lastSharpenerPos = { x: sharpenerX, y: sharpenerY };
    this.lastAngle = angle;
    this.snapProgress = 0;
    this.retractTimer = 360;
    this.ripplePos = {
      x: sharpenerX - Math.cos(angle) * 20,
      y: sharpenerY - Math.sin(angle) * 20,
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
          this.shadowRig.visible = false;
        }
      }
      return;
    }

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

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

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

    // Bold Curved Force & Angle Gauge above the sharpener (#e85226 -> #f5a623 -> #4ade58)
    const gaugeCx = Math.max(140, Math.min(1140, sx));
    const gaugeCy = Math.max(175, sy - 72);
    const arcRadius = 104;
    const bandWidth = 22;
    const rIn = arcRadius - bandWidth * 0.5; // 93
    const rOut = arcRadius + bandWidth * 0.5; // 115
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
      // Slight overlap (+0.004 rad) avoids sub-pixel hairline gaps between slices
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

    // Crisp radial ticks (major boundaries & minor subdivisions)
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

    // 4. Sculpted 3D bright green directional arrow chevron (#68ff4d) pointing onto activeEnd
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
    // Darker emerald lower bevel facet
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
    // Bright highlight upper-left bevel facet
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
   * Positions the scaled tabletop hand rig behind the sharpener along `angle`
   * and articulates the two-segment index finger (`cockPower` -> `snapAmount`).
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
    this.shadowRig.visible = true;

    const handOffsetBack = 76 + cockPower * 16 - snapAmount * 14;
    const hx = sx - Math.cos(angle) * handOffsetBack;
    const hy = sy - Math.sin(angle) * handOffsetBack;

    this.handRig.position.set(hx, hy);
    this.handRig.rotation = angle;
    this.handRig.alpha = alpha;

    // Shadow sits slightly down-right on the paper
    this.shadowRig.position.set(hx + 9, hy + 12);
    this.shadowRig.rotation = angle;
    this.shadowRig.alpha = alpha * 0.28;

    // Articulated index finger kinematics:
    // - Neutral/cocked aim: coiled cleanly behind sharpener against thumb pad
    // - Snapped (`snapAmount`): whips straight forward (+X) to flick sharpener
    const knuckleX = 14;
    const knuckleY = -4;
    const proxLen = 36;

    const proxAngle =
      snapAmount > 0
        ? (1 - snapAmount) * 0.45 - snapAmount * 0.05
        : 0.58 + cockPower * 0.28;
    const distRelAngle =
      snapAmount > 0
        ? (1 - snapAmount) * -1.4 + snapAmount * 0.07
        : -1.95 - cockPower * 0.32;

    const pipX = knuckleX + Math.cos(proxAngle) * proxLen;
    const pipY = knuckleY + Math.sin(proxAngle) * proxLen;
    const distWorldAngle = proxAngle + distRelAngle;

    this.proxFingerSprite.position.set(knuckleX, knuckleY);
    this.proxFingerSprite.rotation = proxAngle;
    this.distalFingerSprite.position.set(pipX, pipY);
    this.distalFingerSprite.rotation = distWorldAngle;

    this.proxShadowSprite.position.set(knuckleX, knuckleY);
    this.proxShadowSprite.rotation = proxAngle;
    this.distalShadowSprite.position.set(pipX, pipY);
    this.distalShadowSprite.rotation = distWorldAngle;
  }
}
