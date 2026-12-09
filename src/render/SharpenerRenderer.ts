import { Container, Graphics, Sprite, Texture } from 'pixi.js';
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

// High-DPI 3x Canvas2D visual footprint (~62x40 centered on the 44x28 physics body)
const VISUAL_W = 62;
const VISUAL_H = 40;
const CANVAS_PAD = 6;
const HI_DPI_SCALE = 3;

/**
 * Renders a tactile top-down 2.5D golden-yellow plastic-and-steel school sharpener
 * via a 3x high-DPI Canvas2D texture: rich 3D amber side bevels, molded finger grips,
 * deep conical pencil tunnel, brushed steel blade, countersunk slotted screw,
 * luminous dashed yellow selection halo, soft contact shadow, and paper-dust flecks.
 */
export class SharpenerRenderer {
  readonly root = new Container();
  private trailLayer = new Graphics();
  private haloLayer = new Graphics();
  private shadowSprite: Sprite;
  private bodyContainer = new Container();
  private bodySprite: Sprite;
  private flecks: DustFleck[] = [];
  private dustCooldownMs = 0;
  private haloTime = 0;
  private showLaunchHalo = true;

  constructor() {
    this.shadowSprite = new Sprite(this.createShadowTexture());
    this.shadowSprite.anchor.set(0.5);
    this.shadowSprite.scale.set(1 / 2);

    this.bodySprite = new Sprite(this.createSharpenerTexture());
    this.bodySprite.anchor.set(0.5);
    this.bodySprite.scale.set(1 / HI_DPI_SCALE);
    this.bodyContainer.addChild(this.bodySprite);

    this.root.addChild(this.trailLayer, this.haloLayer, this.shadowSprite, this.bodyContainer);
  }

  setLaunchHaloVisible(visible: boolean): void {
    this.showLaunchHalo = visible;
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

    // Layered soft contact shadow
    const layers = [
      { expand: 6, alpha: 0.14 },
      { expand: 3, alpha: 0.2 },
      { expand: 0, alpha: 0.28 },
    ];
    for (const layer of layers) {
      const rw = VISUAL_W + layer.expand * 2;
      const rh = VISUAL_H + layer.expand * 2;
      ctx.fillStyle = `rgba(26, 17, 9, ${layer.alpha})`;
      ctx.beginPath();
      ctx.roundRect(-rw * 0.5, -rh * 0.5, rw, rh, 8 + layer.expand);
      ctx.fill();
    }

    return Texture.from(canvas);
  }

  private createSharpenerTexture(): Texture {
    const cw = VISUAL_W + CANVAS_PAD * 2;
    const ch = VISUAL_H + CANVAS_PAD * 2;
    const canvas = document.createElement('canvas');
    canvas.width = cw * HI_DPI_SCALE;
    canvas.height = ch * HI_DPI_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Texture.EMPTY;

    ctx.scale(HI_DPI_SCALE, HI_DPI_SCALE);
    ctx.translate(cw * 0.5, ch * 0.5);

    const hw = VISUAL_W * 0.5; // 31
    const hh = VISUAL_H * 0.5; // 20
    const topL = -hw; // -31
    const topT = -hh; // -20
    const topR = hw - 7; // +24 (55px wide top face)
    const topB = hh - 7; // +13 (33px tall top face)
    const topW = topR - topL;
    const topH = topB - topT;

    // 1. Deepest lower-right 3D extruded wall (#8d5204 -> #6e3e02)
    const wallGrad = ctx.createLinearGradient(topL, topT, hw, hh);
    wallGrad.addColorStop(0, '#b36e08');
    wallGrad.addColorStop(0.55, '#8d5204');
    wallGrad.addColorStop(1, '#6c3c02');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.moveTo(topL + 5, topB - 2);
    ctx.lineTo(topR - 2, topT + 5);
    ctx.lineTo(hw - 1, topT + 9);
    ctx.quadraticCurveTo(hw, topT + 11, hw, topT + 14);
    ctx.lineTo(hw, hh - 5);
    ctx.quadraticCurveTo(hw, hh, hw - 5, hh);
    ctx.lineTo(topL + 9, hh);
    ctx.quadraticCurveTo(topL + 5, hh, topL + 4, topB + 2);
    ctx.closePath();
    ctx.fill();

    // 2. Angled lower 3D side bevel (#c9800a)
    const botBevelGrad = ctx.createLinearGradient(0, topB - 2, 0, hh);
    botBevelGrad.addColorStop(0, '#d99313');
    botBevelGrad.addColorStop(1, '#a36407');
    ctx.fillStyle = botBevelGrad;
    ctx.beginPath();
    ctx.moveTo(topL + 4, topB - 1);
    ctx.lineTo(topR - 1, topB - 1);
    ctx.lineTo(hw - 2, hh - 2.5);
    ctx.lineTo(topL + 8, hh - 1.5);
    ctx.closePath();
    ctx.fill();

    // 3. Angled right 3D side bevel (+X face with pencil tunnel)
    const rightBevelGrad = ctx.createLinearGradient(topR - 2, 0, hw, 0);
    rightBevelGrad.addColorStop(0, '#d68f10');
    rightBevelGrad.addColorStop(1, '#9c5d06');
    ctx.fillStyle = rightBevelGrad;
    ctx.beginPath();
    ctx.moveTo(topR - 1, topT + 4);
    ctx.lineTo(hw - 1.5, topT + 8);
    ctx.lineTo(hw - 1.5, hh - 4);
    ctx.lineTo(topR - 1, topB - 1);
    ctx.closePath();
    ctx.fill();

    // 4. Main canary-gold top face (#ffe066 -> #f5ba20 -> #e09c12)
    const topGrad = ctx.createLinearGradient(topL, topT, topR, topB);
    topGrad.addColorStop(0, '#ffe066');
    topGrad.addColorStop(0.45, '#f7ca36');
    topGrad.addColorStop(0.85, '#f5ba20');
    topGrad.addColorStop(1, '#df9a12');
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.roundRect(topL, topT, topW, topH, 6);
    ctx.fill();

    // Soft specular catchlight along top-left face
    const catchGrad = ctx.createLinearGradient(topL, topT, topL + 16, topT + 14);
    catchGrad.addColorStop(0, 'rgba(255, 248, 198, 0.75)');
    catchGrad.addColorStop(1, 'rgba(255, 248, 198, 0)');
    ctx.fillStyle = catchGrad;
    ctx.beginPath();
    ctx.roundRect(topL + 1.5, topT + 1.5, topW - 4, topH * 0.45, 4.5);
    ctx.fill();

    // 5. Molded concave finger-grip grooves on top & bottom edges
    const drawGripGroove = (gx: number, gy: number, gw: number, gh: number): void => {
      const grooveGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
      grooveGrad.addColorStop(0, '#a66808');
      grooveGrad.addColorStop(0.65, '#c9800a');
      grooveGrad.addColorStop(1, '#f4c542');
      ctx.fillStyle = grooveGrad;
      ctx.beginPath();
      ctx.roundRect(gx, gy, gw, gh, gh * 0.5);
      ctx.fill();
    };
    drawGripGroove(topL + 8, topT + 2.2, topW - 20, 3.0);
    drawGripGroove(topL + 8, topB - 5.2, topW - 20, 3.0);

    // 6. Deep shaded conical pencil-entry tunnel on +X face
    const coneCx = hw - 5.2;
    const coneCy = -3.0;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(coneCx, coneCy, 5.2, 8.6, 0, 0, Math.PI * 2);
    const outerConeGrad = ctx.createRadialGradient(coneCx - 1, coneCy - 1, 1, coneCx, coneCy, 9);
    outerConeGrad.addColorStop(0, '#140a01');
    outerConeGrad.addColorStop(0.45, '#472603');
    outerConeGrad.addColorStop(0.85, '#8c5306');
    outerConeGrad.addColorStop(1, '#b8740b');
    ctx.fillStyle = outerConeGrad;
    ctx.fill();

    // Inner dark tunnel core
    ctx.beginPath();
    ctx.ellipse(coneCx + 0.8, coneCy, 2.5, 4.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#120801';
    ctx.fill();

    // Subtle conical rim highlight
    ctx.strokeStyle = 'rgba(255, 224, 128, 0.42)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(coneCx, coneCy, 5.0, 8.4, 0, -Math.PI * 0.8, -Math.PI * 0.15);
    ctx.stroke();
    ctx.restore();

    // 7. Recessed amber pocket + dark shaving slot + brushed steel blade
    const pL = topL + 12.5;
    const pR = topR - 10.5;
    const pT = topT + 6.2;
    const pB = topB - 5.2;

    // Recessed pocket shadow
    ctx.fillStyle = '#995f06';
    ctx.beginPath();
    ctx.moveTo(pL - 1.2, pT - 1.0);
    ctx.lineTo(pR + 1.2, pT + 0.2);
    ctx.lineTo(pR + 1.2, pB + 0.6);
    ctx.lineTo(pL - 1.2, pB + 1.2);
    ctx.closePath();
    ctx.fill();

    // Dark shaving slot
    ctx.fillStyle = '#291702';
    ctx.beginPath();
    ctx.moveTo(pL, pT);
    ctx.lineTo(pR, pT + 1.0);
    ctx.lineTo(pR, pT + 3.8);
    ctx.lineTo(pL, pT + 3.0);
    ctx.closePath();
    ctx.fill();

    // Brushed steel blade (#eef3f8 -> #c4ceda -> #8a95a3)
    const bladeGrad = ctx.createLinearGradient(pL, pT + 2.5, pR, pB);
    bladeGrad.addColorStop(0, '#eef3f8');
    bladeGrad.addColorStop(0.5, '#d5dde7');
    bladeGrad.addColorStop(1, '#8a95a3');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(pL, pT + 2.6);
    ctx.lineTo(pR, pT + 3.6);
    ctx.lineTo(pR, pB);
    ctx.lineTo(pL, pB + 0.8);
    ctx.closePath();
    ctx.fill();

    // Razor-sharp bevel edge along shaving slot
    ctx.strokeStyle = '#47525e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pL + 0.3, pT + 2.8);
    ctx.lineTo(pR - 0.3, pT + 3.8);
    ctx.stroke();

    // Bright specular metallic streak across blade
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pL + 2.5, pT + 6.4);
    ctx.lineTo(pR - 2.5, pT + 7.2);
    ctx.stroke();

    // 8. Countersunk slotted silver retaining screw
    const screwX = -4.2;
    const screwY = -1.8;
    const screwR = 3.8;
    ctx.fillStyle = '#4e5864';
    ctx.beginPath();
    ctx.arc(screwX, screwY, screwR + 0.6, 0, Math.PI * 2);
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

    // Screw slot + subtle bright lip
    ctx.strokeStyle = '#252a32';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(screwX - 2.4, screwY - 1.5);
    ctx.lineTo(screwX + 2.4, screwY + 1.5);
    ctx.stroke();

    // 9. Crisp outer rims for definition
    ctx.strokeStyle = 'rgba(176, 114, 9, 0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(topL, topT, topW, topH, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(98, 56, 3, 0.88)';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topL + 4, topB);
    ctx.lineTo(topL + 8, hh);
    ctx.lineTo(hw - 5, hh);
    ctx.quadraticCurveTo(hw, hh, hw, hh - 5);
    ctx.lineTo(hw, topT + 11);
    ctx.lineTo(topR - 1, topT + 3);
    ctx.stroke();

    return Texture.from(canvas);
  }

  emitStrikeBurst(x: number, y: number, angle: number): void {
    for (let i = 0; i < 6; i++) {
      const spread = (Math.random() - 0.5) * 1.4;
      const spd = 0.6 + Math.random() * 1.4;
      this.flecks.push({
        x: x - Math.cos(angle) * 16,
        y: y - Math.sin(angle) * 16,
        vx: Math.cos(angle + Math.PI + spread) * spd,
        vy: Math.sin(angle + Math.PI + spread) * spd,
        life: 0,
        maxLife: 240 + Math.random() * 140,
        size: 1.4 + Math.random() * 1.4,
      });
    }
  }

  update(state: SharpenerState, dtMs: number): void {
    this.haloTime += dtMs * 0.005;

    const scaleFactor = state.outOfBounds
      ? Math.max(0.72, 1 - state.fallProgress * 0.28)
      : 1 + state.elevation * 0.035;
    this.bodyContainer.position.set(
      state.x,
      state.y + (state.outOfBounds ? state.fallProgress * 18 : 0)
    );
    this.bodyContainer.rotation = state.angle + (state.outOfBounds ? state.fallProgress * 0.45 : 0);
    this.bodyContainer.scale.set(scaleFactor);
    this.bodyContainer.alpha = state.outOfBounds ? Math.max(0.2, 1 - state.fallProgress * 0.75) : 1;

    // Luminous dashed yellow selection halo while idle/positioning
    this.haloLayer.clear();
    if (this.showLaunchHalo && !state.isMoving && !state.outOfBounds) {
      const r = 44 + Math.sin(this.haloTime * 2.2) * 1.6;
      const dashCount = 14;
      const step = (Math.PI * 2) / dashCount;
      const dashSpan = step * 0.54;
      const rotOffset = this.haloTime * 0.35;

      // Soft outer bloom pass
      for (let i = 0; i < dashCount; i++) {
        const a0 = i * step + rotOffset;
        const a1 = a0 + dashSpan;
        this.haloLayer
          .moveTo(state.x + Math.cos(a0) * r, state.y + Math.sin(a0) * r)
          .arc(state.x, state.y, r, a0, a1)
          .stroke({ color: 0xffe84d, width: 6.5, cap: 'round', alpha: 0.22 });
      }
      // Crisp bright core dashes
      for (let i = 0; i < dashCount; i++) {
        const a0 = i * step + rotOffset;
        const a1 = a0 + dashSpan;
        this.haloLayer
          .moveTo(state.x + Math.cos(a0) * r, state.y + Math.sin(a0) * r)
          .arc(state.x, state.y, r, a0, a1)
          .stroke({ color: 0xffe84d, width: 2.8, cap: 'round', alpha: 0.96 });
      }
    }

    // Soft feathered contact shadow reacting to book elevation or drop-off
    const shadowOffset = state.outOfBounds ? 12 + state.fallProgress * 16 : 5 + state.elevation * 4.5;
    this.shadowSprite.position.set(
      state.x + shadowOffset * 0.78,
      state.y + shadowOffset + (state.outOfBounds ? state.fallProgress * 18 : 0)
    );
    this.shadowSprite.rotation = this.bodyContainer.rotation;
    this.shadowSprite.scale.set((scaleFactor * 1.04) / 2);
    this.shadowSprite.alpha = state.outOfBounds ? Math.max(0.12, 0.7 - state.fallProgress * 0.55) : 0.92;

    // Subtle paper dust flecks when sliding briskly
    if (state.speed > 3.2 && !state.outOfBounds) {
      this.dustCooldownMs -= dtMs;
      if (this.dustCooldownMs <= 0) {
        this.dustCooldownMs = 34;
        this.flecks.push({
          x: state.x + (Math.random() - 0.5) * 14,
          y: state.y + (Math.random() - 0.5) * 14,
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
