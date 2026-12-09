import { Container, Graphics } from 'pixi.js';
import { SHARPENER_SIZE, type SharpenerState } from '../physics/SharpenerBody';

interface DustFleck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

// Visual 3D-extruded body dimensions (~54x34 centered on the 44x28 physics body)
const VISUAL_W = 54;
const VISUAL_H = 34;
const BODY_RADIUS = 5.5;

/**
 * Renders a tactile top-down 2.5D golden-yellow plastic-and-steel school sharpener
 * with chunky 3D amber side bevels, recessed dark conical pencil tunnel,
 * brushed steel blade with specular streak, slotted silver screw, active yellow halo,
 * dynamic elevation shadow, and subtle paper-dust flecks.
 */
export class SharpenerRenderer {
  readonly root = new Container();
  private trailLayer = new Graphics();
  private haloLayer = new Graphics();
  private shadowLayer = new Graphics();
  private bodyContainer = new Container();
  private flecks: DustFleck[] = [];
  private dustCooldownMs = 0;
  private haloTime = 0;
  private showLaunchHalo = true;

  constructor() {
    this.root.addChild(this.trailLayer, this.haloLayer, this.shadowLayer, this.bodyContainer);
    this.buildSharpenerSprite();
  }

  setLaunchHaloVisible(visible: boolean): void {
    this.showLaunchHalo = visible;
  }

  private buildSharpenerSprite(): void {
    const hw = VISUAL_W * 0.5; // 27
    const hh = VISUAL_H * 0.5; // 17

    // Top canary-gold face occupies (-27, -17) to (+21, +11) = 48x28,
    // while angled 3D lower/right amber bevels extrude out to (+27, +17).
    const topL = -hw;
    const topT = -hh;
    const topR = hw - 6;
    const topB = hh - 6;
    const topW = topR - topL; // 48
    const topH = topB - topT; // 28

    const gfx = new Graphics()
      // Deepest lower-right 3D extruded wall (0xa86c08)
      .poly([
        topL + 4, topB - 2,
        topR - 2, topT + 4,
        hw - 1, topT + 8,
        hw, hh - 4,
        hw - 4, hh,
        topL + 8, hh,
      ])
      .fill({ color: 0xa86c08 })
      // Angled lower 3D side bevel (0xd18f11)
      .poly([
        topL + 3, topB - 1,
        topR - 1, topB - 1,
        hw - 2, hh - 2,
        topL + 7, hh - 1,
      ])
      .fill({ color: 0xd18f11 })
      // Angled right 3D side bevel (0xd18f11) where the pencil enters
      .poly([
        topR - 1, topT + 3,
        hw - 1, topT + 7,
        hw - 1, hh - 3,
        topR - 1, topB - 1,
      ])
      .fill({ color: 0xd18f11 })
      // Main bright canary-gold top face (0xf7ca36)
      .roundRect(topL, topT, topW, topH, BODY_RADIUS)
      .fill({ color: 0xf7ca36 })
      // Soft top-left catchlight bevel
      .roundRect(topL + 1.5, topT + 1.5, topW - 4, topH * 0.42, 3.5)
      .fill({ color: 0xfde277, alpha: 0.65 })
      // Top & bottom molded finger-grip grooves
      .roundRect(topL + 7, topT + 2.2, topW - 18, 2.4, 1.2)
      .fill({ color: 0xd18f11, alpha: 0.85 })
      .roundRect(topL + 7, topB - 4.8, topW - 18, 2.4, 1.2)
      .fill({ color: 0xd18f11, alpha: 0.85 })
      // Conical pencil-entry tunnel recessed into right (+X) face
      .ellipse(hw - 5.5, -2.5, 4.8, 7.6)
      .fill({ color: 0x8f5906 })
      .ellipse(hw - 4.8, -2.5, 3.8, 6.2)
      .fill({ color: 0x452804 })
      .ellipse(hw - 4.0, -2.5, 2.3, 4.0)
      .fill({ color: 0x1f1102 })
      // Subtle conical inner highlight arc
      .moveTo(hw - 6.8, -7.2)
      .lineTo(hw - 3.6, -6.2)
      .stroke({ color: 0xb3740d, width: 1.1, alpha: 0.75 })
      // Recessed amber pocket around the steel blade
      .poly([
        topL + 11.5, topT + 5.5,
        topR - 9.5, topT + 6.5,
        topR - 9.5, topB - 5.5,
        topL + 11.5, topB - 4.5,
      ])
      .fill({ color: 0xa86c08, alpha: 0.9 })
      // Dark shaving slot gap beside the blade cutting edge
      .poly([
        topL + 12.5, topT + 6.2,
        topR - 10.5, topT + 7.2,
        topR - 10.5, topT + 10.0,
        topL + 12.5, topT + 9.2,
      ])
      .fill({ color: 0x3b2404 })
      // Crisp brushed steel blade (0xd9e0e8)
      .poly([
        topL + 12.5, topT + 8.6,
        topR - 10.5, topT + 9.6,
        topR - 10.5, topB - 6.2,
        topL + 12.5, topB - 5.2,
      ])
      .fill({ color: 0xd9e0e8 })
      // Lower brushed metallic shading strip on blade
      .poly([
        topL + 12.5, topT + 15.8,
        topR - 10.5, topT + 16.4,
        topR - 10.5, topB - 6.2,
        topL + 12.5, topB - 5.2,
      ])
      .fill({ color: 0xb6c0cc, alpha: 0.72 })
      // Razor-sharp bevel edge
      .moveTo(topL + 12.8, topT + 8.8)
      .lineTo(topR - 10.8, topT + 9.8)
      .stroke({ color: 0x4f5864, width: 1.5 })
      // Bright specular metallic streak across blade
      .moveTo(topL + 14.5, topT + 12.0)
      .lineTo(topR - 12.5, topT + 12.8)
      .stroke({ color: 0xffffff, width: 1.5, alpha: 0.92 })
      // Silver slotted retaining screw
      .circle(-4.5, -1.5, 3.4)
      .fill({ color: 0xbec7d1 })
      .circle(-4.5, -1.5, 3.4)
      .stroke({ color: 0x525b66, width: 1.0 })
      .circle(-5.1, -2.1, 1.4)
      .fill({ color: 0xf1f5f9, alpha: 0.75 })
      .moveTo(-6.7, -2.8)
      .lineTo(-2.3, -0.2)
      .stroke({ color: 0x2c323a, width: 1.3, cap: 'round' })
      // Crisp outer amber contour around top face and 3D lower/right silhouette
      .roundRect(topL, topT, topW, topH, BODY_RADIUS)
      .stroke({ color: 0xb07309, width: 1.3 })
      .moveTo(topL + 4, topB - 1)
      .lineTo(topL + 8, hh)
      .lineTo(hw - 4, hh)
      .lineTo(hw, hh - 4)
      .lineTo(hw - 1, topT + 7)
      .lineTo(topR - 1, topT + 2)
      .stroke({ color: 0x7c4c05, width: 1.3, join: 'round' });

    this.bodyContainer.addChild(gfx);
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

    // Bright warm yellow dashed circular selection halo while idle/positioning
    this.haloLayer.clear();
    if (this.showLaunchHalo && !state.isMoving && !state.outOfBounds) {
      const r = 38 + Math.sin(this.haloTime * 2.2) * 1.5;
      const dashCount = 14;
      const step = (Math.PI * 2) / dashCount;
      const dashSpan = step * 0.55;
      const rotOffset = this.haloTime * 0.35;

      for (let i = 0; i < dashCount; i++) {
        const a0 = i * step + rotOffset;
        const a1 = a0 + dashSpan;
        this.haloLayer
          .moveTo(state.x + Math.cos(a0) * r, state.y + Math.sin(a0) * r)
          .arc(state.x, state.y, r, a0, a1)
          .stroke({ color: 0xffe14d, width: 2.5, cap: 'round', alpha: 0.92 });
      }
    }

    // Dynamic warm shadow reacting to book elevation or drop-off
    const shadowOffset = state.outOfBounds ? 12 + state.fallProgress * 16 : 4 + state.elevation * 4;
    const shadowAlpha = state.outOfBounds ? 0.16 * (1 - state.fallProgress * 0.5) : 0.26;
    const shadowW = Math.max(SHARPENER_SIZE.width, VISUAL_W);
    const shadowH = Math.max(SHARPENER_SIZE.height, VISUAL_H);

    this.shadowLayer.clear();
    this.shadowLayer
      .roundRect(-shadowW * 0.5, -shadowH * 0.5, shadowW, shadowH, BODY_RADIUS)
      .fill({ color: 0x261a12, alpha: shadowAlpha });
    this.shadowLayer.position.set(
      state.x + shadowOffset * 0.75,
      state.y + shadowOffset + (state.outOfBounds ? state.fallProgress * 18 : 0)
    );
    this.shadowLayer.rotation = this.bodyContainer.rotation;
    this.shadowLayer.scale.set(scaleFactor * 1.02);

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
