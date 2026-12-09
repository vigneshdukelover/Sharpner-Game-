import { Container, Graphics } from 'pixi.js';
import type { IllustrationKind, IllustrationTargetSpec } from '../levels/types';

/**
 * Renders full-color, multi-layered storybook vector illustrations for each chapter's
 * landing targets—sitting naturally on the page like book art with subtle green/gold
 * proximity feedback when the sharpener approaches or hovers inside.
 */
export class StoryIllustrationRenderer {
  readonly root = new Container();
  private pulseTime = 0;
  private frameGfx = new Graphics();
  private artLayer = new Container();
  private specs: IllustrationTargetSpec[] = [];

  constructor() {
    this.root.addChild(this.artLayer, this.frameGfx);
  }

  setIllustrations(specs: IllustrationTargetSpec[]): void {
    this.specs = specs;
    this.artLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    for (const spec of specs) {
      const card = new Container();
      card.position.set(spec.x, spec.y);

      const hw = spec.width * 0.5;
      const hh = spec.height * 0.5;

      // Soft feathered watercolor-style wash so artwork blends naturally onto the page
      const bg = new Graphics()
        .roundRect(-hw + 2, -hh + 2, spec.width - 4, spec.height - 4, 18)
        .fill({ color: this.getBackdropColor(spec.kind), alpha: spec.kind === 'rocket' ? 0.92 : 0.58 })
        .roundRect(-hw + 10, -hh + 10, spec.width - 20, spec.height - 20, 14)
        .fill({ color: this.getBackdropColor(spec.kind), alpha: spec.kind === 'rocket' ? 0.96 : 0.72 });

      const artwork = new Graphics();
      this.drawArtwork(artwork, spec.kind, hw, hh);

      card.addChild(bg, artwork);
      this.artLayer.addChild(card);
    }

    this.updateFeedback(0, 0, false, 0);
  }

  updateFeedback(
    sharpenerX: number,
    sharpenerY: number,
    insideAny: boolean,
    dtMs: number
  ): void {
    this.pulseTime += dtMs * 0.006;
    this.frameGfx.clear();

    for (const spec of this.specs) {
      const hw = spec.width * 0.5;
      const hh = spec.height * 0.5;
      const dx = Math.abs(sharpenerX - spec.x);
      const dy = Math.abs(sharpenerY - spec.y);
      const isHovering = insideAny && dx <= hw + 10 && dy <= hh + 10;
      const dist = Math.hypot(sharpenerX - spec.x, sharpenerY - spec.y);
      const proximity = Math.max(0, 1 - dist / (Math.max(hw, hh) * 2.4));

      // Keep storybook illustrations completely clean at idle
      if (!isHovering && proximity <= 0.45) continue;

      const approachT = isHovering ? 1 : Math.min(1, (proximity - 0.45) / 0.55);
      const pulse = 1 + Math.sin(this.pulseTime * 2.2) * (isHovering ? 0.018 : 0.012);
      const w = spec.width * pulse;
      const h = spec.height * pulse;
      const rx = spec.x - w * 0.5 - 3;
      const ry = spec.y - h * 0.5 - 3;

      const glowColor = isHovering ? 0x34a853 : 0xe8b93a;
      const coreColor = isHovering ? 0x2e854e : 0xd4a12a;

      // Subtle glowing green/gold frame only on approach or hover
      this.frameGfx
        .roundRect(rx - 3, ry - 3, w + 12, h + 12, 16)
        .stroke({ color: glowColor, width: 7, alpha: 0.14 * approachT })
        .roundRect(rx, ry, w + 6, h + 6, 14)
        .stroke({ color: coreColor, width: isHovering ? 2.8 : 2, alpha: (isHovering ? 0.9 : 0.68) * approachT });

      if (isHovering) {
        this.frameGfx
          .roundRect(spec.x - hw, spec.y - hh, spec.width, spec.height, 14)
          .fill({ color: 0x34a853, alpha: 0.12 });
      }
    }
  }

  private getBackdropColor(kind: IllustrationKind): number {
    switch (kind) {
      case 'cat':
        return 0xeef5df;
      case 'glider':
        return 0xe3f0fa;
      case 'compass':
        return 0xf3e8d0;
      case 'owl':
        return 0xe2e8f2;
      case 'atom':
        return 0xe3eef7;
      case 'rocket':
        return 0x1e2b45;
      case 'crown':
        return 0xf6ebd4;
      case 'trophy':
        return 0xf5ebd2;
    }
  }

  private drawArtwork(g: Graphics, kind: IllustrationKind, hw: number, hh: number): void {
    if (kind === 'cat') {
      this.drawCatMeadow(g, hw, hh);
    } else if (kind === 'glider') {
      this.drawGliderScene(g, hw, hh);
    } else if (kind === 'compass') {
      this.drawCompassScene(g, hw, hh);
    } else if (kind === 'owl') {
      this.drawOwlScene(g, hw, hh);
    } else if (kind === 'atom') {
      this.drawAtomScene(g, hw, hh);
    } else if (kind === 'rocket') {
      this.drawRocketScene(g, hw, hh);
    } else if (kind === 'crown') {
      this.drawCrownScene(g, hw, hh);
    } else {
      this.drawTrophyScene(g, hw, hh);
    }
  }

  private drawCatMeadow(g: Graphics, hw: number, hh: number): void {
    // Distant sunlit garden foliage & rolling meadow
    g.ellipse(-54, hh - 46, 36, 22).fill({ color: 0xb7da91, alpha: 0.85 })
      .ellipse(58, hh - 44, 34, 20).fill({ color: 0xb7da91, alpha: 0.85 })
      .ellipse(0, hh - 28, hw - 12, 34).fill({ color: 0x95c368 })
      .ellipse(0, hh - 18, hw - 20, 22).fill({ color: 0x79ac50 });

    // Tufted blades of meadow grass
    const grassBlades = [-74, -56, -34, 38, 60, 76];
    for (const gx of grassBlades) {
      g.moveTo(gx, hh - 18)
        .quadraticCurveTo(gx - 4, hh - 30, gx - 7, hh - 34)
        .moveTo(gx, hh - 18)
        .quadraticCurveTo(gx + 3, hh - 31, gx + 6, hh - 35)
        .stroke({ color: 0x5c8c38, width: 2, cap: 'round' });
    }

    // Curled striped ginger tail
    g.moveTo(-26, 52)
      .quadraticCurveTo(-82, 42, -64, -12)
      .stroke({ color: 0xd16e22, width: 17, cap: 'round' })
      .moveTo(-26, 52)
      .quadraticCurveTo(-82, 42, -64, -12)
      .stroke({ color: 0xf19c4b, width: 10, cap: 'round' });
    // Tail tabby stripes
    g.moveTo(-64, 30).lineTo(-52, 35)
      .moveTo(-70, 12).lineTo(-57, 15)
      .moveTo(-68, -4).lineTo(-57, -2)
      .stroke({ color: 0xa64d14, width: 3, cap: 'round' });

    // Soft ground shadow under cat
    g.ellipse(0, 68, 44, 10).fill({ color: 0x527a34, alpha: 0.35 });

    // Larger sitting ginger tabby body, haunches & fluffy cream chest
    g.ellipse(-20, 44, 22, 24).fill({ color: 0xd67428 });
    g.ellipse(20, 44, 22, 24).fill({ color: 0xd67428 });
    g.ellipse(0, 28, 38, 44).fill({ color: 0xe68836 });
    g.ellipse(0, 34, 22, 30).fill({ color: 0xfaf0dc });

    // Warm torso tabby stripes
    g.moveTo(-34, 20).quadraticCurveTo(-22, 24, -16, 20)
      .moveTo(34, 20).quadraticCurveTo(22, 24, 16, 20)
      .moveTo(-35, 34).quadraticCurveTo(-24, 38, -18, 34)
      .moveTo(35, 34).quadraticCurveTo(24, 38, 18, 34)
      .stroke({ color: 0xb65818, width: 3, cap: 'round' });

    // Front paws with delicate toe lines
    g.ellipse(-13, 62, 11, 8.5).fill({ color: 0xfaf0dc }).stroke({ color: 0xd9bfa0, width: 1 })
      .ellipse(13, 62, 11, 8.5).fill({ color: 0xfaf0dc }).stroke({ color: 0xd9bfa0, width: 1 });
    g.moveTo(-15, 62).lineTo(-15, 68).moveTo(-11, 62).lineTo(-11, 68)
      .moveTo(11, 62).lineTo(11, 68).moveTo(15, 62).lineTo(15, 68)
      .stroke({ color: 0xc29e78, width: 1.1, cap: 'round' });

    // Expressive ears with pink inner triangles & ear tufts
    g.poly([-34, -26, -42, -68, -10, -44]).fill({ color: 0xd47124 });
    g.poly([-30, -32, -36, -58, -15, -43]).fill({ color: 0xf5b8aa });
    g.poly([34, -26, 42, -68, 10, -44]).fill({ color: 0xd47124 });
    g.poly([30, -32, 36, -58, 15, -43]).fill({ color: 0xf5b8aa });

    // Larger expressive ginger head, cream muzzle & tabby forehead "M"
    g.ellipse(0, -24, 38, 34).fill({ color: 0xed9444 });
    g.ellipse(-10, -13, 14, 11).fill({ color: 0xfcf1dc });
    g.ellipse(10, -13, 14, 11).fill({ color: 0xfcf1dc });
    g.ellipse(0, -10, 14, 10).fill({ color: 0xfcf1dc });
    g.moveTo(-7, -54).lineTo(-5, -42)
      .moveTo(0, -56).lineTo(0, -41)
      .moveTo(7, -54).lineTo(5, -42)
      .moveTo(-34, -24).lineTo(-24, -22)
      .moveTo(34, -24).lineTo(24, -22)
      .stroke({ color: 0xb25418, width: 2.8, cap: 'round' });

    // Expressive emerald-green eyes with crisp catchlights
    g.circle(-13, -27, 6.8).fill({ color: 0x3b7a38 })
      .circle(-13, -27, 5.4).fill({ color: 0x5ca34e })
      .circle(-13, -27, 2.7).fill({ color: 0x192017 })
      .circle(-15, -29.5, 1.8).fill({ color: 0xffffff });
    g.circle(13, -27, 6.8).fill({ color: 0x3b7a38 })
      .circle(13, -27, 5.4).fill({ color: 0x5ca34e })
      .circle(13, -27, 2.7).fill({ color: 0x192017 })
      .circle(11, -29.5, 1.8).fill({ color: 0xffffff });

    // Cute pink nose, gentle smile & delicate whiskers
    g.poly([-4.5, -17, 4.5, -17, 0, -11.5]).fill({ color: 0xe3787c });
    g.moveTo(0, -11.5).lineTo(0, -8.5)
      .moveTo(-7, -9.5).quadraticCurveTo(-3.5, -5.5, 0, -8.5)
      .quadraticCurveTo(3.5, -5.5, 7, -9.5)
      .stroke({ color: 0x6b4328, width: 1.6, cap: 'round' });
    g.moveTo(-20, -15).lineTo(-42, -18).moveTo(-20, -11).lineTo(-43, -10)
      .moveTo(20, -15).lineTo(42, -18).moveTo(20, -11).lineTo(43, -10)
      .stroke({ color: 0x8f6c4a, width: 1, alpha: 0.7, cap: 'round' });

    // Colorful meadow flowers with stems & leaves
    const flowers = [
      { x: -78, y: 54, c: 0xeb6e8a },
      { x: -56, y: 69, c: 0xf4c844 },
      { x: -38, y: 58, c: 0x9b7be0 },
      { x: 46, y: 66, c: 0x67a3e0 },
      { x: 68, y: 56, c: 0xeb6e8a },
      { x: 84, y: 68, c: 0xf4c844 },
    ];
    for (const fl of flowers) {
      g.moveTo(fl.x, fl.y + 4)
        .lineTo(fl.x, fl.y + 18)
        .stroke({ color: 0x568736, width: 2, cap: 'round' });
      g.circle(fl.x - 4.5, fl.y, 4.2).fill({ color: fl.c })
        .circle(fl.x + 4.5, fl.y, 4.2).fill({ color: fl.c })
        .circle(fl.x, fl.y - 4.5, 4.2).fill({ color: fl.c })
        .circle(fl.x, fl.y + 4.5, 4.2).fill({ color: fl.c })
        .circle(fl.x, fl.y, 3.2).fill({ color: 0xf9de68 });
    }

    // Two detailed fluttering butterflies (sky-blue & warm gold)
    g.ellipse(-74, -48, 7, 5).fill({ color: 0x5fa2de })
      .ellipse(-65, -44, 5.5, 4).fill({ color: 0x8cc6f7 })
      .ellipse(-74, -39, 5, 3.5).fill({ color: 0x4b89c4 })
      .moveTo(-70, -49).lineTo(-68, -40).stroke({ color: 0x2c3c4f, width: 1.8, cap: 'round' });

    g.ellipse(72, -36, 7, 5).fill({ color: 0xf2bf44 })
      .ellipse(63, -32, 5.5, 4).fill({ color: 0xf9dc78 })
      .ellipse(72, -27, 5, 3.5).fill({ color: 0xd99b26 })
      .moveTo(68, -37).lineTo(66, -28).stroke({ color: 0x4a3514, width: 1.8, cap: 'round' });
  }

  private drawGliderScene(g: Graphics, hw: number, hh: number): void {
    // Distant rolling sunlit hills
    g.ellipse(-34, hh - 18, 56, 22).fill({ color: 0xb7d4b2, alpha: 0.75 })
      .ellipse(36, hh - 16, 54, 20).fill({ color: 0xa1c79c, alpha: 0.8 });

    // Layered fluffy clouds
    g.circle(-50, -34, 16).fill({ color: 0xffffff, alpha: 0.92 })
      .circle(-32, -38, 21).fill({ color: 0xffffff, alpha: 0.92 })
      .circle(-14, -33, 15).fill({ color: 0xffffff, alpha: 0.92 })
      .circle(44, 30, 17).fill({ color: 0xffffff, alpha: 0.88 })
      .circle(60, 32, 13).fill({ color: 0xffffff, alpha: 0.88 });

    // Swirling breeze trail & dotted flight loop
    g.moveTo(-72, 34)
      .quadraticCurveTo(-36, 12, -22, 28)
      .quadraticCurveTo(-10, 42, -24, 10)
      .stroke({ color: 0x7aa4cb, width: 1.8, alpha: 0.55, cap: 'round' });
    for (let i = 0; i < 6; i++) {
      g.circle(-70 + i * 13, 18 - Math.sin(i * 0.75) * 12, 2.2).fill({ color: 0x5c8ab5, alpha: 0.7 });
    }

    // Crisp folded paper airplane with layered wing shading
    g.poly([56, -14, -44, -36, -16, 4]).fill({ color: 0xfefcf5 });
    g.poly([56, -14, -16, 4, -8, 26]).fill({ color: 0xcfc7b6 });
    g.poly([56, -14, -16, 4, -38, 20]).fill({ color: 0xebe4d3 });
    g.poly([56, -14, -44, -36, -16, 4, -38, 20]).stroke({ color: 0x45566b, width: 1.6 });
    g.moveTo(56, -14).lineTo(-16, 4).stroke({ color: 0x62748a, width: 1.2 });
    void hw;
  }

  private drawCompassScene(g: Graphics, _hw: number, _hh: number): void {
    // Faint antique sea-chart latitude/longitude arcs
    g.moveTo(-74, -22).quadraticCurveTo(0, -34, 74, -22)
      .moveTo(-74, 24).quadraticCurveTo(0, 36, 74, 24)
      .stroke({ color: 0xb09a72, width: 1, alpha: 0.45 });

    // Top brass suspension ring
    g.circle(0, -61, 10).stroke({ color: 0xb6872c, width: 3.5 })
      .rect(-6, -54, 12, 7).fill({ color: 0xc89738 });

    // Outer brushed brass bezel & shadow
    g.circle(2, 3, 52).fill({ color: 0x5e4926, alpha: 0.22 })
      .circle(0, 0, 52).fill({ color: 0xd4a446 }).stroke({ color: 0x7d5a1c, width: 2.2 })
      .circle(0, 0, 44).fill({ color: 0xfcf7eb }).stroke({ color: 0x9b7934, width: 1.5 });

    // Degree tick marks around bezel
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r1 = i % 4 === 0 ? 35 : 38;
      const r2 = 42;
      g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1)
        .lineTo(Math.cos(a) * r2, Math.sin(a) * r2)
        .stroke({ color: 0x6d5730, width: i % 4 === 0 ? 2 : 1.1 });
    }

    // Diagonal compass rose points
    g.poly([-24, -24, 0, -6, 24, 24, 0, 6]).fill({ color: 0xb8a582, alpha: 0.75 })
      .poly([24, -24, 6, 0, -24, 24, -6, 0]).fill({ color: 0xb8a582, alpha: 0.75 });

    // Main N/S & E/W needles
    g.poly([-34, 0, 0, -8, 34, 0, 0, 8]).fill({ color: 0x5c6e85, alpha: 0.78 })
      .poly([0, -35, 9, 0, 0, 35, -9, 0]).fill({ color: 0x354052 })
      .poly([0, -35, 9, 0, -9, 0]).fill({ color: 0xc94632 })
      .circle(0, 0, 6.5).fill({ color: 0xe8bd5a }).stroke({ color: 0x6d4f18, width: 1.4 });
  }

  private drawOwlScene(g: Graphics, hw: number, hh: number): void {
    // Twilight stars & crescent moon
    const stars = [[-60, -48], [-44, -28], [-22, -56], [16, -54], [62, -16]];
    for (const [sx, sy] of stars) {
      g.circle(sx ?? 0, sy ?? 0, 2).fill({ color: 0xf8e290, alpha: 0.85 });
    }
    g.circle(48, -42, 19).fill({ color: 0xf7de88, alpha: 0.25 })
      .circle(48, -42, 15).fill({ color: 0xf3d474 })
      .circle(54, -45, 12.5).fill({ color: 0xe2e8f2 });

    // Leafy oak branch
    g.moveTo(-hw + 14, 44).lineTo(hw - 14, 30).stroke({ color: 0x68482d, width: 10, cap: 'round' });
    g.ellipse(-56, 36, 10, 5).fill({ color: 0x6b944e })
      .ellipse(-66, 46, 9, 4.5).fill({ color: 0x567d3d })
      .ellipse(54, 24, 10, 5).fill({ color: 0x6b944e });

    // Owl body, feathered wings & ear tufts
    g.ellipse(0, 6, 35, 42).fill({ color: 0x7d573a });
    g.poly([-28, -24, -36, -44, -14, -32]).fill({ color: 0x66442b });
    g.poly([28, -24, 36, -44, 14, -32]).fill({ color: 0x66442b });
    g.ellipse(0, 14, 23, 27).fill({ color: 0xe8d7be });
    g.ellipse(-29, 8, 12, 27).fill({ color: 0x624229 });
    g.ellipse(29, 8, 12, 27).fill({ color: 0x624229 });

    // Subtle breast feather scallops
    for (const [fx, fy] of [[-8, 6], [8, 6], [0, 16], [-10, 24], [10, 24]]) {
      g.moveTo((fx ?? 0) - 4, fy ?? 0).quadraticCurveTo(fx ?? 0, (fy ?? 0) + 4, (fx ?? 0) + 4, fy ?? 0)
        .stroke({ color: 0xb09678, width: 1.5, cap: 'round' });
    }

    // Talons gripping the branch
    g.moveTo(-14, 40).lineTo(-14, 47).moveTo(-10, 40).lineTo(-10, 47)
      .moveTo(10, 38).lineTo(10, 45).moveTo(14, 38).lineTo(14, 45)
      .stroke({ color: 0xd9933b, width: 2.2, cap: 'round' });

    // Luminous golden eyes with catchlights & beak
    g.circle(-13, -15, 12).fill({ color: 0x563923 })
      .circle(-13, -15, 10.5).fill({ color: 0xf6d55c })
      .circle(-13, -15, 5).fill({ color: 0x202329 })
      .circle(-15, -17, 2).fill({ color: 0xffffff });
    g.circle(13, -15, 12).fill({ color: 0x563923 })
      .circle(13, -15, 10.5).fill({ color: 0xf6d55c })
      .circle(13, -15, 5).fill({ color: 0x202329 })
      .circle(11, -17, 2).fill({ color: 0xffffff });
    g.poly([-5, -7, 5, -7, 0, 3]).fill({ color: 0xdc882c });
    void hh;
  }

  private drawAtomScene(g: Graphics, _hw: number, _hh: number): void {
    // Soft luminous lab aura
    g.circle(0, 0, 56).fill({ color: 0xb8d7f0, alpha: 0.35 })
      .circle(0, 0, 32).fill({ color: 0xd9ecfa, alpha: 0.5 });

    // Three orbital rings
    g.ellipse(0, 0, 58, 21).stroke({ color: 0x356994, width: 2.6 })
      .ellipse(0, 0, 21, 58).stroke({ color: 0x356994, width: 2.6 })
      .circle(0, 0, 44).stroke({ color: 0x5282ab, width: 1.8, alpha: 0.65 });

    // Clustered nucleus protons & neutrons with highlights
    g.circle(-5, -4, 7.5).fill({ color: 0xd45a42 })
      .circle(-7, -6, 2.5).fill({ color: 0xf59d8b })
      .circle(6, 3, 7.5).fill({ color: 0x386d9c })
      .circle(4, 1, 2.5).fill({ color: 0x86bae6 })
      .circle(-1, 5, 6.5).fill({ color: 0xe4ad3c })
      .circle(4, -5, 6).fill({ color: 0x4b87b8 });

    // Glowing orbiting electrons
    const electrons = [
      { x: 54, y: 0, c: 0x2b567a },
      { x: 0, y: -54, c: 0x2b567a },
      { x: -34, y: 28, c: 0xd45a42 },
    ];
    for (const el of electrons) {
      g.circle(el.x, el.y, 7.5).fill({ color: 0x73b3e6, alpha: 0.32 })
        .circle(el.x, el.y, 5).fill({ color: el.c })
        .circle(el.x - 1.5, el.y - 1.5, 1.8).fill({ color: 0xffffff, alpha: 0.85 });
    }
  }

  private drawRocketScene(g: Graphics, _hw: number, _hh: number): void {
    // Starry deep-space sky & crescent planet
    const stars = [
      [-58, -48],
      [-46, 20],
      [48, -44],
      [58, 12],
      [-20, -60],
      [24, 48],
      [-64, -10],
    ];
    for (const [sx, sy] of stars) {
      g.circle(sx ?? 0, sy ?? 0, 2.1).fill({ color: 0xf9e596, alpha: 0.9 });
    }
    g.circle(-50, -34, 11).fill({ color: 0x7a9cc9, alpha: 0.55 });

    // Billowing launch smoke & multi-layered fiery exhaust
    g.circle(-14, 58, 11).fill({ color: 0xd6dee8, alpha: 0.72 })
      .circle(14, 58, 11).fill({ color: 0xd6dee8, alpha: 0.72 })
      .circle(0, 62, 13).fill({ color: 0xeef2f7, alpha: 0.82 })
      .poly([-11, 34, 11, 34, 0, 64]).fill({ color: 0xf29538 })
      .poly([-5.5, 34, 5.5, 34, 0, 53]).fill({ color: 0xfce579 });

    // Stabilizer fins & fuselage
    g.poly([-18, 12, -33, 36, -14, 32]).fill({ color: 0xc94a38 })
      .poly([18, 12, 33, 36, 14, 32]).fill({ color: 0xc94a38 })
      .ellipse(0, 0, 20, 42).fill({ color: 0xf4efe4 })
      .poly([-16, -22, 0, -52, 16, -22]).fill({ color: 0xc94a38 })
      .rect(-19, 14, 38, 4).fill({ color: 0xc94a38 })
      .circle(0, -5, 10).fill({ color: 0x5ca0d6 }).stroke({ color: 0x384b63, width: 2.2 })
      .circle(-3, -8, 3).fill({ color: 0xc8e7ff, alpha: 0.85 });
  }

  private drawCrownScene(g: Graphics, _hw: number, _hh: number): void {
    // Warm royal radial halo
    g.circle(0, 0, 56).fill({ color: 0xf9e096, alpha: 0.35 });

    // Plush tufted crimson cushion with gold cord trim
    g.roundRect(-52, 14, 104, 32, 14).fill({ color: 0x9c3232 }).stroke({ color: 0x6e2020, width: 1.8 })
      .roundRect(-48, 16, 96, 10, 6).fill({ color: 0xb84646, alpha: 0.55 })
      .circle(-52, 30, 5).fill({ color: 0xe6b645 })
      .circle(52, 30, 5).fill({ color: 0xe6b645 });

    // Ornate sculpted gold crown
    g.poly([-40, 16, -46, -24, -18, -3, 0, -36, 18, -3, 46, -24, 40, 16])
      .fill({ color: 0xe8b948 })
      .stroke({ color: 0x946a18, width: 2 });
    g.rect(-40, 10, 80, 8).fill({ color: 0xd49c2a });

    // Faceted jewels & pearls
    g.circle(0, -38, 5.5).fill({ color: 0xd13f3f }).circle(-1.5, -39.5, 1.8).fill({ color: 0xffa6a6 })
      .circle(-46, -26, 4.5).fill({ color: 0x4589c4 })
      .circle(46, -26, 4.5).fill({ color: 0x4589c4 })
      .circle(0, 2, 5.5).fill({ color: 0x38945d })
      .circle(-20, 14, 2.5).fill({ color: 0xfdf8eb })
      .circle(20, 14, 2.5).fill({ color: 0xfdf8eb });
  }

  private drawTrophyScene(g: Graphics, _hw: number, _hh: number): void {
    // Celebratory sparkles & rays
    g.circle(0, -10, 52).fill({ color: 0xf9e195, alpha: 0.3 });
    for (const [sx, sy] of [[-46, -42], [46, -42], [-52, 4], [52, 4]]) {
      g.circle(sx ?? 0, sy ?? 0, 2.5).fill({ color: 0xebb538 });
    }

    // Polished mahogany podium & brass plaque
    g.roundRect(-36, 30, 72, 24, 3).fill({ color: 0x61442c })
      .roundRect(-24, 20, 48, 12, 2).fill({ color: 0x825d3d })
      .roundRect(-16, 36, 32, 10, 2).fill({ color: 0xe5b94c });

    // Laurel leaves flanking base
    g.ellipse(-34, 18, 8, 4).fill({ color: 0x65994d })
      .ellipse(34, 18, 8, 4).fill({ color: 0x65994d });

    // Gold cup handles, fluted bowl & stem
    g.circle(-28, -14, 14).stroke({ color: 0xd49c2a, width: 4.5 })
      .circle(28, -14, 14).stroke({ color: 0xd49c2a, width: 4.5 })
      .poly([-28, -36, 28, -36, 20, 2, -20, 2]).fill({ color: 0xf0c24b }).stroke({ color: 0x9c7019, width: 1.6 })
      .poly([-18, -33, -10, -33, -8, -2, -14, -2]).fill({ color: 0xfbe594, alpha: 0.75 })
      .rect(-6, 2, 12, 18).fill({ color: 0xdca834 })
      .ellipse(0, -36, 28, 5).fill({ color: 0xf7d877 });
  }
}
