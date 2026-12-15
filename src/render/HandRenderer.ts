import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { FlickAimState } from '../input/FlickController';
import { BOOK_TILT_RAD, BookPerspective } from '../physics/BookPerspective';

const HAND_HI_DPI = 2;
// Ergonomic bottom-right forearm entry angle (~ -110 deg) so the hand sits naturally on the spread
const WRIST_NATURAL_ANGLE = -1.92;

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
  private baseShadowSprite: Sprite;
  private thumbShadowSprite: Sprite;
  private proxShadowSprite: Sprite;
  private midShadowSprite: Sprite;
  private distShadowSprite: Sprite;

  private handRig = new Container();
  private baseHandSprite: Sprite;
  private thumbSprite: Sprite;
  private proxFingerSprite: Sprite;
  private midFingerSprite: Sprite;
  private distFingerSprite: Sprite;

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

    // Pre-bake 2x high-DPI Canvas2D anatomical sprites (zero per-frame texture allocations)
    const baseTex = this.createBaseHandTexture(false);
    const baseShadowTex = this.createBaseHandTexture(true);
    const thumbTex = this.createThumbTexture(false);
    const thumbShadowTex = this.createThumbTexture(true);
    const proxTex = this.createSegmentTexture(36, 13.0, 11.4, false, false);
    const proxShadowTex = this.createSegmentTexture(36, 13.0, 11.4, false, true);
    const midTex = this.createSegmentTexture(28, 11.2, 9.8, false, false);
    const midShadowTex = this.createSegmentTexture(28, 11.2, 9.8, false, true);
    const distTex = this.createSegmentTexture(26, 9.6, 8.2, true, false);
    const distShadowTex = this.createSegmentTexture(26, 9.6, 8.2, true, true);

    this.baseHandSprite = new Sprite(baseTex);
    this.baseHandSprite.anchor.set(320 / 460, 125 / 250);
    this.baseHandSprite.scale.set(1 / HAND_HI_DPI);

    this.thumbSprite = new Sprite(thumbTex);
    this.thumbSprite.anchor.set(28 / 120, 40 / 80);
    this.thumbSprite.scale.set(1 / HAND_HI_DPI);

    this.proxFingerSprite = new Sprite(proxTex);
    this.proxFingerSprite.anchor.set(20 / 80, 28 / 56);
    this.proxFingerSprite.scale.set(1 / HAND_HI_DPI);

    this.midFingerSprite = new Sprite(midTex);
    this.midFingerSprite.anchor.set(20 / 80, 28 / 56);
    this.midFingerSprite.scale.set(1 / HAND_HI_DPI);

    this.distFingerSprite = new Sprite(distTex);
    this.distFingerSprite.anchor.set(20 / 80, 28 / 56);
    this.distFingerSprite.scale.set(1 / HAND_HI_DPI);

    this.baseShadowSprite = new Sprite(baseShadowTex);
    this.baseShadowSprite.anchor.set(320 / 460, 125 / 250);
    this.baseShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.thumbShadowSprite = new Sprite(thumbShadowTex);
    this.thumbShadowSprite.anchor.set(28 / 120, 40 / 80);
    this.thumbShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.proxShadowSprite = new Sprite(proxShadowTex);
    this.proxShadowSprite.anchor.set(20 / 80, 28 / 56);
    this.proxShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.midShadowSprite = new Sprite(midShadowTex);
    this.midShadowSprite.anchor.set(20 / 80, 28 / 56);
    this.midShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.distShadowSprite = new Sprite(distShadowTex);
    this.distShadowSprite.anchor.set(20 / 80, 28 / 56);
    this.distShadowSprite.scale.set(1 / HAND_HI_DPI);

    this.shadowRig.addChild(
      this.baseShadowSprite,
      this.thumbShadowSprite,
      this.proxShadowSprite,
      this.midShadowSprite,
      this.distShadowSprite
    );
    this.handRig.addChild(
      this.baseHandSprite,
      this.thumbSprite,
      this.proxFingerSprite,
      this.midFingerSprite,
      this.distFingerSprite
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

  setBookPerspective(perspective: BookPerspective): void {
    this.perspective = perspective;
  }

  private createBaseHandTexture(isShadow: boolean): Texture {
    const w = 460;
    const h = 250;
    const canvas = document.createElement('canvas');
    canvas.width = w * HAND_HI_DPI;
    canvas.height = h * HAND_HI_DPI;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HAND_HI_DPI, HAND_HI_DPI);
    // Origin at (320, 125) -> x: [-320..140], y: [-125..125]
    ctx.translate(320, 125);

    const drawForearmPalmPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(-308, -38);
      ctx.bezierCurveTo(-215, -39, -142, -33, -104, -33);
      ctx.bezierCurveTo(-66, -34, -46, -46, -18, -46);
      ctx.bezierCurveTo(4, -46, 18, -28, 22, -8);
      ctx.bezierCurveTo(25, 14, 20, 38, 4, 48);
      ctx.bezierCurveTo(-24, 54, -64, 48, -106, 41);
      ctx.bezierCurveTo(-152, 42, -225, 49, -308, 52);
      ctx.closePath();
    };

    if (isShadow) {
      ctx.save();
      ctx.filter = 'blur(4px)';
      ctx.fillStyle = 'rgba(20, 12, 7, 0.72)';
      drawForearmPalmPath();
      ctx.fill();

      const sFingers = [
        { x: -4, y: 34, len: 36, thick: 20, rot: 0.16 },
        { x: 2, y: 18, len: 38, thick: 21, rot: 0.08 },
        { x: 5, y: 2, len: 36, thick: 21, rot: 0.02 },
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
      ctx.restore();
      return Texture.from(canvas);
    }

    // 1. Soft subsurface forearm, wrist & palm skin gradient (no harsh cartoon outline)
    drawForearmPalmPath();
    const palmGrad = ctx.createLinearGradient(-185, -48, 26, 54);
    palmGrad.addColorStop(0, '#d99c79');
    palmGrad.addColorStop(0.35, '#eec1a2');
    palmGrad.addColorStop(0.65, '#f6d5bc');
    palmGrad.addColorStop(0.88, '#d99873');
    palmGrad.addColorStop(1, '#ae6b4a');
    ctx.fillStyle = palmGrad;
    ctx.fill();

    ctx.save();
    drawForearmPalmPath();
    ctx.clip();

    // Fleshy thenar thumb cushion & dorsal metacarpal warm subsurface scattering
    const thenarGlow = ctx.createRadialGradient(-20, -18, 4, -18, -14, 54);
    thenarGlow.addColorStop(0, 'rgba(255, 232, 212, 0.8)');
    thenarGlow.addColorStop(0.55, 'rgba(244, 198, 168, 0.35)');
    thenarGlow.addColorStop(1, 'rgba(244, 198, 168, 0)');
    ctx.fillStyle = thenarGlow;
    ctx.fillRect(-105, -56, 145, 112);

    // Subtle rosy-peach capillary flush on dorsal knuckles & palm heel
    const flushGlow = ctx.createRadialGradient(12, 4, 2, 10, 4, 34);
    flushGlow.addColorStop(0, 'rgba(226, 122, 96, 0.22)');
    flushGlow.addColorStop(1, 'rgba(226, 122, 96, 0)');
    ctx.fillStyle = flushGlow;
    ctx.fillRect(-40, -40, 80, 90);

    // Lower ulnar / forearm warm shadow (#8e4f33)
    const ulnarShade = ctx.createLinearGradient(0, 10, 0, 56);
    ulnarShade.addColorStop(0, 'rgba(142, 79, 51, 0)');
    ulnarShade.addColorStop(1, 'rgba(142, 79, 51, 0.62)');
    ctx.fillStyle = ulnarShade;
    ctx.fillRect(-312, 10, 355, 50);

    // Subtle dorsal tendon ridges & natural wrist creases
    ctx.strokeStyle = 'rgba(255, 235, 218, 0.32)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-78, -14);
    ctx.quadraticCurveTo(-32, -16, 10, -11);
    ctx.moveTo(-76, 4);
    ctx.quadraticCurveTo(-30, 3, 12, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(135, 76, 46, 0.22)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-98, -26);
    ctx.quadraticCurveTo(-93, 4, -96, 32);
    ctx.moveTo(-107, -22);
    ctx.quadraticCurveTo(-103, 5, -105, 28);
    ctx.moveTo(-26, -24);
    ctx.quadraticCurveTo(-2, -10, 8, 22);
    ctx.stroke();

    // Soft knuckle dimples & micro-creases along dorsal ridge
    for (const ky of [-14, 3, 20, 36]) {
      const dimple = ctx.createRadialGradient(17, ky, 0.5, 17, ky, 8);
      dimple.addColorStop(0, 'rgba(194, 114, 84, 0.32)');
      dimple.addColorStop(1, 'rgba(194, 114, 84, 0)');
      ctx.fillStyle = dimple;
      ctx.beginPath();
      ctx.arc(17, ky, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft forearm edge fade-out at far wrist end so it blends naturally off-screen
    const wristFade = ctx.createLinearGradient(-310, 0, -235, 0);
    wristFade.addColorStop(0, 'rgba(18, 14, 12, 0.42)');
    wristFade.addColorStop(1, 'rgba(18, 14, 12, 0)');
    ctx.fillStyle = wristFade;
    ctx.fillRect(-312, -55, 85, 112);
    ctx.restore();

    // Soft feathered rim instead of dark cartoon border
    ctx.strokeStyle = 'rgba(138, 82, 54, 0.24)';
    ctx.lineWidth = 1.1;
    drawForearmPalmPath();
    ctx.stroke();

    // 2. Curled lower fingers (pinky, ring, middle) with soft inter-finger ambient occlusion
    const fingers = [
      { x: -4, y: 34, len: 36, thick: 19.5, rot: 0.16 },
      { x: 2, y: 18, len: 38, thick: 20.5, rot: 0.08 },
      { x: 5, y: 2, len: 36, thick: 21.0, rot: 0.02 },
    ];
    for (const f of fingers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);

      // Soft cast shadow onto finger below
      ctx.fillStyle = 'rgba(72, 36, 18, 0.24)';
      ctx.beginPath();
      ctx.roundRect(1, -f.thick * 0.42 + 2.5, f.len, f.thick, f.thick * 0.5);
      ctx.fill();

      const fGrad = ctx.createLinearGradient(0, -f.thick * 0.5, 0, f.thick * 0.5);
      fGrad.addColorStop(0, '#f2c7a7');
      fGrad.addColorStop(0.48, '#dc9d78');
      fGrad.addColorStop(1, '#9d5d3d');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.roundRect(0, -f.thick * 0.5, f.len, f.thick, f.thick * 0.5);
      ctx.fill();

      // Double knuckle skin-fold arcs
      ctx.strokeStyle = 'rgba(132, 72, 44, 0.34)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(f.len * 0.5, -f.thick * 0.32);
      ctx.quadraticCurveTo(f.len * 0.53, 0, f.len * 0.5, f.thick * 0.32);
      ctx.moveTo(f.len * 0.56, -f.thick * 0.28);
      ctx.quadraticCurveTo(f.len * 0.59, 0, f.len * 0.56, f.thick * 0.28);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(138, 82, 54, 0.22)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.roundRect(0, -f.thick * 0.5, f.len, f.thick, f.thick * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    return Texture.from(canvas);
  }

  private createThumbTexture(isShadow: boolean): Texture {
    const w = 120;
    const h = 80;
    const canvas = document.createElement('canvas');
    canvas.width = w * HAND_HI_DPI;
    canvas.height = h * HAND_HI_DPI;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HAND_HI_DPI, HAND_HI_DPI);
    ctx.translate(28, 40); // Pivot at thumb CMC/base (-28..+92, -40..+40)

    const drawThumbPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(-16, -6);
      ctx.bezierCurveTo(6, -24, 42, -24, 68, -9);
      ctx.bezierCurveTo(82, -2, 80, 12, 65, 16);
      ctx.bezierCurveTo(42, 13, 18, 7, -4, 9);
      ctx.closePath();
    };

    if (isShadow) {
      ctx.save();
      ctx.filter = 'blur(3.5px)';
      ctx.fillStyle = 'rgba(20, 12, 7, 0.7)';
      drawThumbPath();
      ctx.fill();
      ctx.restore();
      return Texture.from(canvas);
    }

    const grad = ctx.createLinearGradient(0, -24, 64, 16);
    grad.addColorStop(0, '#f5cfb3');
    grad.addColorStop(0.52, '#e2a682');
    grad.addColorStop(1, '#bc7a57');
    ctx.fillStyle = grad;
    drawThumbPath();
    ctx.fill();

    ctx.save();
    drawThumbPath();
    ctx.clip();
    const highlight = ctx.createRadialGradient(28, -12, 3, 28, -9, 32);
    highlight.addColorStop(0, 'rgba(255, 232, 214, 0.82)');
    highlight.addColorStop(1, 'rgba(255, 232, 214, 0)');
    ctx.fillStyle = highlight;
    ctx.fillRect(-18, -28, 100, 48);

    // Thumb IP skin creases
    ctx.strokeStyle = 'rgba(138, 80, 50, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(40, -16);
    ctx.quadraticCurveTo(38, -6, 36, 2);
    ctx.moveTo(44, -15);
    ctx.quadraticCurveTo(42, -6, 40, 2);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(138, 82, 54, 0.24)';
    ctx.lineWidth = 1.0;
    drawThumbPath();
    ctx.stroke();

    // Realistic thumbnail with rosy nail bed, lunula & soft cuticle
    ctx.save();
    ctx.translate(63, 2);
    ctx.rotate(0.4);
    const nailGrad = ctx.createLinearGradient(-8, -5, 8, 5);
    nailGrad.addColorStop(0, '#eab0a0');
    nailGrad.addColorStop(0.42, '#f5d2c5');
    nailGrad.addColorStop(0.84, '#fbf2eb');
    nailGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = nailGrad;
    ctx.beginPath();
    ctx.roundRect(-8.5, -5.2, 17, 10.4, 4.5);
    ctx.fill();
    // Pale lunula half-moon
    ctx.fillStyle = 'rgba(255, 248, 242, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-5.2, 0, 2.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cuticle rim
    ctx.strokeStyle = 'rgba(166, 100, 74, 0.38)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(-8.5, -5.2, 17, 10.4, 4.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(2.2, -1.7, 3.6, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    return Texture.from(canvas);
  }

  private createSegmentTexture(
    len: number,
    r0: number,
    r1: number,
    hasNail: boolean,
    isShadow: boolean
  ): Texture {
    const w = 80;
    const h = 56;
    const canvas = document.createElement('canvas');
    canvas.width = w * HAND_HI_DPI;
    canvas.height = h * HAND_HI_DPI;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HAND_HI_DPI, HAND_HI_DPI);
    ctx.translate(20, 28);

    const drawCapsule = (): void => {
      ctx.beginPath();
      ctx.arc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(len, -r1);
      ctx.arc(len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
    };

    if (isShadow) {
      ctx.save();
      ctx.filter = 'blur(3.5px)';
      ctx.fillStyle = 'rgba(20, 12, 7, 0.7)';
      drawCapsule();
      ctx.fill();
      ctx.restore();
      return Texture.from(canvas);
    }

    const grad = ctx.createLinearGradient(0, -r0, 0, r0);
    grad.addColorStop(0, '#f6d2b8');
    grad.addColorStop(0.48, '#e1a480');
    grad.addColorStop(1, '#b77452');
    ctx.fillStyle = grad;
    drawCapsule();
    ctx.fill();

    ctx.save();
    drawCapsule();
    ctx.clip();

    // Warm rosy subsurface flush near joint/tip
    const warmFlush = ctx.createRadialGradient(len * 0.75, 0, 1, len * 0.75, 0, r0 * 1.4);
    warmFlush.addColorStop(0, 'rgba(224, 118, 92, 0.22)');
    warmFlush.addColorStop(1, 'rgba(224, 118, 92, 0)');
    ctx.fillStyle = warmFlush;
    ctx.fillRect(-r0, -r0, len + r0 * 2, r0 * 2);

    // Upper ridge catchlight
    const sheen = ctx.createLinearGradient(2, -r0 + 1.5, len - 2, 0);
    sheen.addColorStop(0, 'rgba(255, 238, 222, 0.55)');
    sheen.addColorStop(1, 'rgba(255, 238, 222, 0.16)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.roundRect(2, -r0 + 1.5, Math.max(4, len - 4), r0 * 0.58, 4);
    ctx.fill();

    // Realistic triple knuckle crease lines at joint origin
    ctx.strokeStyle = 'rgba(138, 78, 48, 0.28)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-1.5, -r0 * 0.52);
    ctx.quadraticCurveTo(0.5, 0, -1.5, r0 * 0.52);
    ctx.moveTo(2.0, -r0 * 0.48);
    ctx.quadraticCurveTo(3.8, 0, 2.0, r0 * 0.48);
    ctx.stroke();
    ctx.restore();

    // Soft skin rim (no dark cartoon border!)
    ctx.strokeStyle = 'rgba(138, 82, 54, 0.18)';
    ctx.lineWidth = 0.9;
    drawCapsule();
    ctx.stroke();

    if (hasNail) {
      const nailX = len - 2.2;
      const nailY = -0.4;
      const nailGrad = ctx.createLinearGradient(nailX - 7, nailY - 4, nailX + 7, nailY + 4);
      nailGrad.addColorStop(0, '#eab0a0');
      nailGrad.addColorStop(0.45, '#f5d2c5');
      nailGrad.addColorStop(0.84, '#fbf2eb');
      nailGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = nailGrad;
      ctx.beginPath();
      ctx.roundRect(nailX - 7.0, nailY - 4.5, 14.2, 9.0, 4.0);
      ctx.fill();

      // Half-moon lunula
      ctx.fillStyle = 'rgba(255, 248, 242, 0.65)';
      ctx.beginPath();
      ctx.ellipse(nailX - 4.2, nailY, 2.1, 3.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(166, 100, 74, 0.36)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.roundRect(nailX - 7.0, nailY - 4.5, 14.2, 9.0, 4.0);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.ellipse(nailX + 1.8, nailY - 1.5, 3.2, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    return Texture.from(canvas);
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

    // Ergonomic wrist bias toward bottom-right tabletop corner while staying behind sharpener
    const projAimAngle = aimAngle + BOOK_TILT_RAD;
    const wristDiff = shortestAngleDiff(projAimAngle, WRIST_NATURAL_ANGLE);
    const clampedBias = Math.max(-0.28, Math.min(0.28, wristDiff * 0.35));
    const handAngle = projAimAngle + clampedBias;

    const tremor = this.fingerPhysics.highTensionTremorPx;
    const offsetBack = isRepositioning
      ? 78
      : releasing
        ? 68 - Math.min(1.1, Math.max(-0.4, releasePos)) * 14
        : 62 + tension * 15;

    const hx = sx - Math.cos(projAimAngle) * offsetBack + tremor * 0.7;
    const hy = sy - Math.sin(projAimAngle) * offsetBack - tremor * 0.5;

    this.handRig.position.set(hx, hy);
    this.handRig.rotation = handAngle;
    this.handRig.scale.set(1.06);
    this.handRig.alpha = alpha;

    // Directional warm-lamp shadow shifts smoothly with finger tension lift
    const lift = this.fingerPhysics.contactLiftPx;
    this.shadowRig.position.set(hx + 10 + lift * 0.7, hy + 13 + lift);
    this.shadowRig.rotation = handAngle;
    this.shadowRig.scale.set(1.06);
    this.shadowRig.alpha = alpha * Math.max(0.18, 0.3 - lift * 0.012);

    // Thumb braces from upper-left (-Y) and counter-tenses gently during load
    const thumbX = -24;
    const thumbY = -27;
    const thumbRot = isRepositioning
      ? -0.22
      : releasing
        ? -0.26 + Math.max(0, releasePos) * 0.08
        : -0.24 - tension * 0.14;

    this.thumbSprite.position.set(thumbX, thumbY);
    this.thumbSprite.rotation = thumbRot;
    this.thumbShadowSprite.position.set(thumbX, thumbY);
    this.thumbShadowSprite.rotation = thumbRot;

    // 3-segment Index Finger kinematics (MCP -> PIP -> DIP) with whip phase-lag
    const mcpX = 9;
    const mcpY = -4;
    const proxLen = 28;
    const midLen = 20;

    // Keep finger aligned behind sharpener relative to local hand frame
    const localAimCorrection = -clampedBias;

    let mcpAngle: number;
    let pipRel: number;
    let dipRel: number;

    if (isRepositioning) {
      // Relaxed cradle poise beside the vertical sharpener along Launch Track
      mcpAngle = localAimCorrection + 0.34;
      pipRel = -0.68;
      dipRel = -0.45;
    } else if (releasing) {
      // Ballistic whip toward straight extended (+X) with distal joint lag
      const sMcp = releasePos;
      const sPip = this.fingerPhysics.pipLag;
      const sDip = this.fingerPhysics.dipLag;
      mcpAngle = localAimCorrection + (1 - sMcp) * 0.58 - sMcp * 0.04;
      pipRel = (1 - sPip) * -1.35 + sPip * 0.06;
      dipRel = (1 - sDip) * -0.95 + sDip * 0.05;
    } else {
      // Elastic progressive curl under load toward thumb pad + micro-tremor
      mcpAngle = localAimCorrection + 0.48 + tension * 0.34 + tremor * 0.015;
      pipRel = -1.25 - tension * 0.42;
      dipRel = -0.78 - tension * 0.32;
    }

    const pipX = mcpX + Math.cos(mcpAngle) * proxLen;
    const pipY = mcpY + Math.sin(mcpAngle) * proxLen;
    const midWorld = mcpAngle + pipRel;

    const dipX = pipX + Math.cos(midWorld) * midLen;
    const dipY = pipY + Math.sin(midWorld) * midLen;
    const distWorld = midWorld + dipRel;

    // Subtle pad compression under tension, elastic stretch on release whip
    const distScaleX = releasing
      ? (1 / HAND_HI_DPI) * 1.07
      : (1 / HAND_HI_DPI) * (1 - tension * 0.04);
    const distScaleY = releasing
      ? (1 / HAND_HI_DPI) * 0.94
      : (1 / HAND_HI_DPI) * (1 + tension * 0.05);

    this.proxFingerSprite.position.set(mcpX, mcpY);
    this.proxFingerSprite.rotation = mcpAngle;
    this.midFingerSprite.position.set(pipX, pipY);
    this.midFingerSprite.rotation = midWorld;
    this.distFingerSprite.position.set(dipX, dipY);
    this.distFingerSprite.rotation = distWorld;
    this.distFingerSprite.scale.set(distScaleX, distScaleY);

    this.proxShadowSprite.position.set(mcpX, mcpY);
    this.proxShadowSprite.rotation = mcpAngle;
    this.midShadowSprite.position.set(pipX, pipY);
    this.midShadowSprite.rotation = midWorld;
    this.distShadowSprite.position.set(dipX, dipY);
    this.distShadowSprite.rotation = distWorld;
  }
}
