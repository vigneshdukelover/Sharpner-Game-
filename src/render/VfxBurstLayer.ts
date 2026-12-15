import { Container, Graphics } from 'pixi.js';

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'star' | 'rect';
  rot: number;
  vRot: number;
  targetX?: number;
  targetY?: number;
}

interface RingPulse {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
}

/**
 * Dopamine VFX layer: pooled starburst confetti, golden coin arcs, dust puffs,
 * and expanding ink-ring ripples rendered cleanly above the book without GC spikes.
 */
export class VfxBurstLayer {
  readonly root = new Container();
  private gfx = new Graphics();
  private particles: BurstParticle[] = [];
  private rings: RingPulse[] = [];

  constructor() {
    this.root.addChild(this.gfx);
  }

  /** Confetti + golden starburst on illustration hit or chapter clear. */
  emitIllustrationCelebrate(x: number, y: number, isPrimary = true): void {
    const palette = isPrimary
      ? [0xfbbf24, 0x34d399, 0x60a5fa, 0xf472b6, 0xffffff]
      : [0x34d399, 0xfde047, 0x38bdf8, 0xffffff];
    const count = isPrimary ? 34 : 22;

    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius: isPrimary ? 115 : 85,
      color: isPrimary ? 0xfbbf24 : 0x34d399,
      life: 0,
      maxLife: 420,
    });

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = (isPrimary ? 2.4 : 1.8) + Math.random() * 4.4;
      const shape: BurstParticle['shape'] =
        i % 3 === 0 ? 'star' : i % 2 === 0 ? 'rect' : 'circle';
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 1.4,
        gravity: 0.08,
        size: 3.2 + Math.random() * 3.8,
        color: palette[i % palette.length] ?? 0xfbbf24,
        life: 0,
        maxLife: 480 + Math.random() * 320,
        shape,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.28,
      });
    }
  }

  /** Golden coins arcing toward the top-right coin counter on clear/paperclip. */
  emitCoinShower(x: number, y: number, count = 7, targetX = 1175, targetY = 72): void {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 2.2;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(-Math.PI / 2 + spread) * (2.2 + Math.random() * 2.0),
        vy: Math.sin(-Math.PI / 2 + spread) * (2.5 + Math.random() * 2.0),
        gravity: 0,
        size: 6.2,
        color: 0xfacc15,
        life: -i * 45,
        maxLife: 560,
        shape: 'circle',
        rot: 0,
        vRot: 0,
        targetX,
        targetY,
      });
    }
  }

  /** Tactile dust puff & spark on flick release, bounce, or text penalty. */
  emitImpactPuff(x: number, y: number, color = 0xe7dcc8, count = 10): void {
    this.rings.push({
      x,
      y,
      radius: 6,
      maxRadius: 48,
      color,
      life: 0,
      maxLife: 260,
    });
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 1.1 + Math.random() * 2.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        gravity: 0.03,
        size: 2.2 + Math.random() * 2.4,
        color,
        life: 0,
        maxLife: 260 + Math.random() * 140,
        shape: 'circle',
        rot: 0,
        vRot: 0,
      });
    }
  }

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.gfx.clear();
  }

  update(dtMs: number): void {
    const dtScale = dtMs / 16.67;
    this.gfx.clear();

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r) continue;
      r.life += dtMs;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const rad = r.radius + (r.maxRadius - r.radius) * eased;
      this.gfx
        .circle(r.x, r.y, rad)
        .stroke({ color: r.color, width: Math.max(1, 3.5 * (1 - t)), alpha: (1 - t) * 0.72 });
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life += dtMs;
      if (p.life < 0) continue;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      if (p.targetX !== undefined && p.targetY !== undefined) {
        const pull = Math.min(0.28, 0.05 + t * 0.25) * dtScale;
        p.x += (p.targetX - p.x) * pull + p.vx * (1 - t) * dtScale;
        p.y += (p.targetY - p.y) * pull + p.vy * (1 - t) * dtScale;
      } else {
        p.vy += p.gravity * dtScale;
        p.vx *= Math.pow(0.96, dtScale);
        p.vy *= Math.pow(0.96, dtScale);
        p.x += p.vx * dtScale;
        p.y += p.vy * dtScale;
        p.rot += p.vRot * dtScale;
      }

      const alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      if (p.shape === 'circle') {
        this.gfx.circle(p.x, p.y, p.size * (1 - t * 0.35)).fill({ color: p.color, alpha });
        if (p.targetX !== undefined) {
          this.gfx.circle(p.x - 1.5, p.y - 1.5, p.size * 0.42).fill({ color: 0xffffff, alpha: alpha * 0.7 });
        }
      } else if (p.shape === 'rect') {
        const c = Math.cos(p.rot) * p.size;
        const s = Math.sin(p.rot) * p.size;
        this.gfx
          .poly([
            p.x - c - s * 0.5,
            p.y - s + c * 0.5,
            p.x + c - s * 0.5,
            p.y + s + c * 0.5,
            p.x + c + s * 0.5,
            p.y + s - c * 0.5,
            p.x - c + s * 0.5,
            p.y - s - c * 0.5,
          ])
          .fill({ color: p.color, alpha });
      } else {
        const rOut = p.size * 1.25;
        const rIn = p.size * 0.45;
        const pts: number[] = [];
        for (let k = 0; k < 8; k++) {
          const a = p.rot + (k * Math.PI) / 4;
          const r = k % 2 === 0 ? rOut : rIn;
          pts.push(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        }
        this.gfx.poly(pts).fill({ color: p.color, alpha });
      }
    }
  }
}
