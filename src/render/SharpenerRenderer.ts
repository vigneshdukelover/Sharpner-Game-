import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { BOOK_TILT_RAD, BookPerspective } from '../physics/BookPerspective';
import type { SharpenerState } from '../physics/SharpenerBody';

interface DustFleck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

// Vertical portrait 3D footprint (~42x62 centered on the 32x48 vertical physics body)
const VISUAL_W = 42;
const VISUAL_H = 62;
const CANVAS_PAD = 6;
const HI_DPI_SCALE = 3;

/**
 * Renders a photorealistic vertical-portrait 3D golden-amber plastic-and-steel school sharpener
 * via a 3x high-DPI Canvas2D sprite: extruded amber bevels, concave side finger grips,
 * vertical recessed steel blade channel with countersunk slotted screw, shaded circular pencil
 * entry bore at the front end (+Y), perspective projection via BookPerspective,
 * directional contact shadow, and subtle paper-dust flecks (zero yellow dotted halo).
 */
export class SharpenerRenderer {
  readonly root = new Container();
  private perspective: BookPerspective;
  private trailLayer = new Graphics();
  private shadowSprite: Sprite;
  private bodyContainer = new Container();
  private bodySprite: Sprite;
  private flecks: DustFleck[] = [];
  private dustCooldownMs = 0;

  constructor(perspective: BookPerspective = new BookPerspective()) {
    this.perspective = perspective;

    this.shadowSprite = new Sprite(this.createShadowTexture());
    this.shadowSprite.anchor.set(0.5);
    this.shadowSprite.scale.set(1 / 2);

    this.bodySprite = new Sprite(this.createVerticalSharpenerTexture());
    this.bodySprite.anchor.set(0.5);
    this.bodySprite.scale.set(1 / HI_DPI_SCALE);
    this.bodyContainer.addChild(this.bodySprite);

    this.root.addChild(this.trailLayer, this.shadowSprite, this.bodyContainer);
  }

  setBookPerspective(perspective: BookPerspective): void {
    this.perspective = perspective;
  }

  /** Retained as a silent no-op for caller compatibility; active yellow halo is removed. */
  setLaunchHaloVisible(_visible: boolean): void {
    // Intentionally empty: photorealistic sharpener relies on contact shadow & hand framing.
  }

  private createShadowTexture(): Texture {
    const pad = 14;
    const w = VISUAL_W + pad * 2;
    const h = VISUAL_H + pad * 2;
    const scale = 2;

    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(scale, scale);
    ctx.translate(w * 0.5, h * 0.5);

    // Smooth radial-feathered contact shadow (eliminates stepped rings)
    ctx.save();
    ctx.filter = 'blur(4.5px)';
    ctx.fillStyle = 'rgba(20, 12, 6, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-VISUAL_W * 0.5 - 2, -VISUAL_H * 0.5 - 1, VISUAL_W + 4, VISUAL_H + 3, 9);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.filter = 'blur(1.5px)';
    ctx.fillStyle = 'rgba(18, 10, 5, 0.34)';
    ctx.beginPath();
    ctx.roundRect(-VISUAL_W * 0.46, -VISUAL_H * 0.46, VISUAL_W * 0.92, VISUAL_H * 0.92, 7);
    ctx.fill();
    ctx.restore();

    return Texture.from(canvas);
  }

  private createVerticalSharpenerTexture(): Texture {
    const cw = VISUAL_W + CANVAS_PAD * 2;
    const ch = VISUAL_H + CANVAS_PAD * 2;
    const canvas = document.createElement('canvas');
    canvas.width = cw * HI_DPI_SCALE;
    canvas.height = ch * HI_DPI_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HI_DPI_SCALE, HI_DPI_SCALE);
    ctx.translate(cw * 0.5, ch * 0.5);

    const hw = VISUAL_W * 0.5; // 21
    const hh = VISUAL_H * 0.5; // 31
    // Glossy top face occupies (-21, -31) .. (+15, +24), while 3D extruded bevel walls
    // extend right/down to (+21, +31).
    const topL = -hw;
    const topT = -hh;
    const topR = hw - 6; // +15
    const topB = hh - 7; // +24
    const topW = topR - topL; // 36
    const topH = topB - topT; // 55

    // 1. Deepest lower-right 3D extruded wall (#935504 -> #683802)
    const wallGrad = ctx.createLinearGradient(topL, topT, hw, hh);
    wallGrad.addColorStop(0, '#b56d08');
    wallGrad.addColorStop(0.55, '#935504');
    wallGrad.addColorStop(1, '#683802');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.moveTo(topL + 5, topB - 2);
    ctx.lineTo(topR - 2, topT + 5);
    ctx.lineTo(hw - 0.5, topT + 9);
    ctx.lineTo(hw, hh - 5);
    ctx.quadraticCurveTo(hw, hh, hw - 5, hh);
    ctx.lineTo(topL + 8, hh);
    ctx.quadraticCurveTo(topL + 5, hh, topL + 4, topB + 2);
    ctx.closePath();
    ctx.fill();

    // 2. Angled right 3D side bevel (#d48d0e -> #935504)
    const rightBevel = ctx.createLinearGradient(topR - 1, 0, hw, 0);
    rightBevel.addColorStop(0, '#d48d0e');
    rightBevel.addColorStop(1, '#935504');
    ctx.fillStyle = rightBevel;
    ctx.beginPath();
    ctx.moveTo(topR - 1, topT + 4);
    ctx.lineTo(hw - 1, topT + 8);
    ctx.lineTo(hw - 1, hh - 4);
    ctx.lineTo(topR - 1, topB - 1);
    ctx.closePath();
    ctx.fill();

    // 3. Angled lower 3D front bevel (#c9800a -> #7e4703) where pencil bore sits
    const botBevel = ctx.createLinearGradient(0, topB - 1, 0, hh);
    botBevel.addColorStop(0, '#d48d0e');
    botBevel.addColorStop(1, '#7e4703');
    ctx.fillStyle = botBevel;
    ctx.beginPath();
    ctx.moveTo(topL + 4, topB - 1);
    ctx.lineTo(topR - 1, topB - 1);
    ctx.lineTo(hw - 2, hh - 2);
    ctx.lineTo(topL + 8, hh - 1);
    ctx.closePath();
    ctx.fill();

    // 4. Glossy canary-gold top wedge face (#ffe978 -> #f6bd21 -> #d88c0c)
    const topGrad = ctx.createLinearGradient(topL, topT, topR, topB);
    topGrad.addColorStop(0, '#ffe978');
    topGrad.addColorStop(0.42, '#f8cc37');
    topGrad.addColorStop(0.82, '#f6bd21');
    topGrad.addColorStop(1, '#d88c0c');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.roundRect(topL, topT, topW, topH, 6);
    ctx.fill();

    // Crisp top-left catchlight sheen
    const sheenGrad = ctx.createLinearGradient(topL, topT, topR, topT + 24);
    sheenGrad.addColorStop(0, 'rgba(255, 252, 214, 0.78)');
    sheenGrad.addColorStop(1, 'rgba(255, 252, 214, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.beginPath();
    ctx.roundRect(topL + 1.5, topT + 1.5, topW - 3, topH * 0.42, 4.5);
    ctx.fill();

    // 5. Sculpted concave finger-grip indents along left & right vertical flanks
    const drawVerticalGrip = (gx: number, gy: number, gw: number, gh: number): void => {
      const gGrad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
      gGrad.addColorStop(0, '#9e6006');
      gGrad.addColorStop(0.6, '#c67d0b');
      gGrad.addColorStop(1, '#f4c644');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.roundRect(gx, gy, gw, gh, gw * 0.5);
      ctx.fill();
    };
    drawVerticalGrip(topL + 2.2, topT + 10, 3.0, topH - 20);
    drawVerticalGrip(topR - 5.2, topT + 10, 3.0, topH - 20);

    // 6. Shaded dark circular pencil-entry bore carved at bottom-front end (+Y)
    const boreCx = (topL + topR) * 0.5 + 0.5;
    const boreCy = hh - 4.6;
    ctx.save();
    const boreGrad = ctx.createRadialGradient(
      boreCx - 1.2,
      boreCy - 1.0,
      0.8,
      boreCx,
      boreCy,
      9.2
    );
    boreGrad.addColorStop(0, '#100701');
    boreGrad.addColorStop(0.46, '#3d2003');
    boreGrad.addColorStop(0.84, '#874f05');
    boreGrad.addColorStop(1, '#b5710a');
    ctx.fillStyle = boreGrad;
    ctx.beginPath();
    ctx.ellipse(boreCx, boreCy, 8.6, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep circular inner tunnel
    ctx.fillStyle = '#0e0601';
    ctx.beginPath();
    ctx.ellipse(boreCx + 0.4, boreCy + 0.4, 4.4, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle upper rim highlight on bore bevel
    ctx.strokeStyle = 'rgba(255, 224, 134, 0.45)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.ellipse(boreCx, boreCy, 8.4, 4.2, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();

    // 7. Vertical recessed blade channel down the center
    const chL = -11.5;
    const chR = 5.5;
    const chT = topT + 9.5;
    const chB = topB - 9.5;

    // Recessed pocket shadow
    ctx.fillStyle = '#995f06';
    ctx.beginPath();
    ctx.roundRect(chL - 1.2, chT - 1.2, chR - chL + 2.4, chB - chT + 2.4, 2.2);
    ctx.fill();

    // Sharp vertical-angled cutting slit (#191d24) along the left edge of the blade
    ctx.fillStyle = '#191d24';
    ctx.beginPath();
    ctx.moveTo(chL, chT);
    ctx.lineTo(chL + 3.2, chT);
    ctx.lineTo(chL + 2.3, chB);
    ctx.lineTo(chL, chB);
    ctx.closePath();
    ctx.fill();

    // High-contrast brushed stainless steel blade (#f3f7fb -> #8e98a6)
    const bladeGrad = ctx.createLinearGradient(chL + 2, chT, chR, chB);
    bladeGrad.addColorStop(0, '#f3f7fb');
    bladeGrad.addColorStop(0.5, '#cfd8e3');
    bladeGrad.addColorStop(1, '#8e98a6');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(chL + 2.8, chT);
    ctx.lineTo(chR, chT);
    ctx.lineTo(chR, chB);
    ctx.lineTo(chL + 2.0, chB);
    ctx.closePath();
    ctx.fill();

    // Bright chamfered cutting edge
    ctx.strokeStyle = '#3f4854';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(chL + 2.8, chT + 0.4);
    ctx.lineTo(chL + 2.1, chB - 0.4);
    ctx.stroke();

    // Brushed stainless-steel micro-grain lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.55;
    for (let gy = chT + 3; gy < chB - 2; gy += 2.2) {
      ctx.beginPath();
      ctx.moveTo(chL + 3.2, gy);
      ctx.lineTo(chR - 0.6, gy - 0.4);
      ctx.stroke();
    }

    // Diagonal metallic specular streak across steel blade
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(chL + 7.2, chT + 4.5);
    ctx.lineTo(chL + 6.4, chB - 4.5);
    ctx.stroke();

    // 8. Countersunk slotted metallic screw centered vertically on blade
    const screwX = -2.2;
    const screwY = -3.2;
    const screwR = 3.8;
    ctx.fillStyle = '#47515c';
    ctx.beginPath();
    ctx.arc(screwX, screwY, screwR + 0.65, 0, Math.PI * 2);
    ctx.fill();

    const screwGrad = ctx.createRadialGradient(
      screwX - 1.3,
      screwY - 1.3,
      0.4,
      screwX,
      screwY,
      screwR
    );
    screwGrad.addColorStop(0, '#ffffff');
    screwGrad.addColorStop(0.45, '#ccd5df');
    screwGrad.addColorStop(1, '#798492');
    ctx.fillStyle = screwGrad;
    ctx.beginPath();
    ctx.arc(screwX, screwY, screwR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#20252c';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(screwX - 2.3, screwY - 1.5);
    ctx.lineTo(screwX + 2.3, screwY + 1.5);
    ctx.stroke();

    // 9. Crisp outer rims
    ctx.strokeStyle = 'rgba(176, 114, 9, 0.92)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(topL, topT, topW, topH, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(94, 52, 2, 0.9)';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topL + 4, topB);
    ctx.lineTo(topL + 8, hh);
    ctx.lineTo(hw - 5, hh);
    ctx.quadraticCurveTo(hw, hh, hw, hh - 5);
    ctx.lineTo(hw, topT + 9);
    ctx.lineTo(topR - 1, topT + 3);
    ctx.stroke();

    return Texture.from(canvas);
  }

  emitStrikeBurst(x: number, y: number, angle: number): void {
    const proj = this.perspective.projectPoint(x, y);
    for (let i = 0; i < 6; i++) {
      const spread = (Math.random() - 0.5) * 1.4;
      const spd = 0.6 + Math.random() * 1.4;
      this.flecks.push({
        x: proj.x - Math.cos(angle) * 16,
        y: proj.y - Math.sin(angle) * 16,
        vx: Math.cos(angle + Math.PI + spread) * spd,
        vy: Math.sin(angle + Math.PI + spread) * spd,
        life: 0,
        maxLife: 240 + Math.random() * 140,
        size: 1.4 + Math.random() * 1.4,
      });
    }
  }

  update(state: SharpenerState, dtMs: number): void {
    const proj = this.perspective.projectPoint(state.x, state.y, state.elevation);
    const scaleFactor = state.outOfBounds
      ? Math.max(0.72, 1 - state.fallProgress * 0.28)
      : 1 + state.elevation * 0.035;

    const fallY = state.outOfBounds ? state.fallProgress * 22 : 0;
    const fallTilt = state.outOfBounds ? state.fallProgress * 0.45 : 0;
    const speedStretch = state.outOfBounds ? 0 : Math.min(0.065, state.speed * 0.0045);

    this.bodyContainer.position.set(proj.x, proj.y + fallY);
    this.bodyContainer.rotation = state.angle + BOOK_TILT_RAD + fallTilt;
    this.bodyContainer.scale.set(
      proj.scaleX * scaleFactor * (1 - speedStretch * 0.45),
      proj.scaleY * scaleFactor * (1 + speedStretch)
    );
    this.bodyContainer.alpha = state.outOfBounds
      ? Math.max(0.2, 1 - state.fallProgress * 0.75)
      : 1;

    // Soft directional contact shadow reacting to book elevation or drop-off
    const shadowOffset = state.outOfBounds ? 12 + state.fallProgress * 16 : 5 + state.elevation * 4.5;
    this.shadowSprite.position.set(
      proj.x + shadowOffset * 0.78,
      proj.y + shadowOffset + fallY
    );
    this.shadowSprite.rotation = this.bodyContainer.rotation;
    this.shadowSprite.scale.set(
      (proj.scaleX * scaleFactor * 1.04) / 2,
      (proj.scaleY * scaleFactor * 1.04) / 2
    );
    this.shadowSprite.alpha = state.outOfBounds
      ? Math.max(0.12, 0.7 - state.fallProgress * 0.55)
      : 0.9;

    // Subtle paper dust flecks when sliding briskly
    if (state.speed > 3.2 && !state.outOfBounds) {
      this.dustCooldownMs -= dtMs;
      if (this.dustCooldownMs <= 0) {
        this.dustCooldownMs = 34;
        this.flecks.push({
          x: proj.x + (Math.random() - 0.5) * 14,
          y: proj.y + (Math.random() - 0.5) * 14,
          vx: -state.vx * 0.12 + (Math.random() - 0.5) * 0.3,
          vy: -state.vy * 0.12 + (Math.random() - 0.5) * 0.3,
          life: 0,
          maxLife: 220,
          size: 1.5,
        });
      }
    }

    this.trailLayer.clear();
    for (let i = this.flecks.length - 1; i >= 0; i--) {
      const f = this.flecks[i];
      if (!f) continue;
      f.life += dtMs;
      if (f.life >= f.maxLife) {
        this.flecks.splice(i, 1);
        continue;
      }
      f.x += f.vx * (dtMs / 16.67);
      f.y += f.vy * (dtMs / 16.67);
      const alpha = (1 - f.life / f.maxLife) * 0.42;
      this.trailLayer.circle(f.x, f.y, f.size).fill({ color: 0x8b7e6d, alpha });
    }
  }
}
