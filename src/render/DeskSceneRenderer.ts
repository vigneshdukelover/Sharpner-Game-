import { Container, Graphics } from 'pixi.js';

/**
 * Renders the cozy charcoal-slate study desk, dramatic top-right golden study-lamp dome
 * and radial light cone, and decorative desk stationery framing the open storybook.
 */
export class DeskSceneRenderer {
  readonly screenBackdrop = new Graphics();
  readonly worldProps = new Container();

  constructor() {
    this.buildDecorativeProps();
  }

  resizeBackdrop(width: number, height: number): void {
    const g = this.screenBackdrop;
    g.clear();

    // Deep charcoal-slate desk surface
    g.rect(0, 0, width, height).fill({ color: 0x262a32 });

    // Subtle horizontal wood planks & fine grain lines
    const plankCount = 7;
    const plankH = height / plankCount;
    for (let i = 1; i < plankCount; i++) {
      const y = Math.round(i * plankH);
      g.moveTo(0, y)
        .lineTo(width, y)
        .stroke({ color: 0x1c1f26, width: 2, alpha: 0.82 });
      g.moveTo(0, y + 2)
        .lineTo(width, y + 2)
        .stroke({ color: 0x313640, width: 1, alpha: 0.28 });
    }

    // Broad warm study-lamp ambient radial glow casting from top-right corner
    const lampX = width * 0.89;
    const lampY = height * 0.04;
    const maxR = Math.max(width, height) * 0.72;
    const rings = 11;
    for (let i = rings; i >= 1; i--) {
      const t = i / rings;
      const r = t * maxR;
      const color = t < 0.42 ? 0xfff2c7 : 0xffd788;
      const alpha = Math.pow(1 - (i - 1) / rings, 1.35) * 0.055;
      g.circle(lampX, lampY, r).fill({ color, alpha });
    }

    // Subtle soft cool-amber fill on top-left corner for balanced studio depth
    g.circle(width * 0.1, height * 0.16, maxR * 0.36).fill({ color: 0x9aaec4, alpha: 0.032 });

    // Soft edge vignette around desk perimeter
    g.rect(0, 0, width, 34).fill({ color: 0x12151b, alpha: 0.36 });
    g.rect(0, height - 34, width, 34).fill({ color: 0x12151b, alpha: 0.42 });
    g.rect(0, 0, 30, height).fill({ color: 0x12151b, alpha: 0.24 });
    g.rect(width - 30, 0, 30, height).fill({ color: 0x12151b, alpha: 0.24 });
  }

  private buildDecorativeProps(): void {
    // 1. Dramatic top-right study-lamp light cone (behind book & props in world space)
    const lampCone = new Graphics();
    const coneOriginX = 1138;
    const coneOriginY = 24;

    // Wide outer warm cone fanning down-left across top-right desk and upper right page
    lampCone
      .poly([
        coneOriginX - 36,
        coneOriginY + 4,
        coneOriginX + 40,
        coneOriginY + 26,
        1260,
        440,
        660,
        360,
      ])
      .fill({ color: 0xffd788, alpha: 0.085 })
      .poly([
        coneOriginX - 28,
        coneOriginY + 8,
        coneOriginX + 32,
        coneOriginY + 22,
        1210,
        350,
        740,
        290,
      ])
      .fill({ color: 0xffd788, alpha: 0.105 })
      .poly([
        coneOriginX - 20,
        coneOriginY + 10,
        coneOriginX + 24,
        coneOriginY + 18,
        1155,
        250,
        850,
        210,
      ])
      .fill({ color: 0xfff2c7, alpha: 0.135 });

    // Layered radial glow pool directly beneath the study-lamp dome
    const glowSteps = 7;
    for (let i = glowSteps; i >= 1; i--) {
      const r = 34 + i * 38;
      const color = i <= 3 ? 0xfff2c7 : 0xffd788;
      const alpha = (1 - (i - 1) / glowSteps) * 0.095;
      lampCone.circle(1118, 54, r).fill({ color, alpha });
    }
    this.worldProps.addChild(lampCone);

    // 2. Left wooden pencils (strictly within x=42..96, y=420..620, outside BOOK_BOUNDS.x=120)
    this.worldProps.addChild(
      this.createPencilProp(56, 544, 134, -1.44, 0xd4793c, 0xba5e24),
      this.createPencilProp(76, 520, 176, -1.48, 0xe8b53a, 0xc78f24)
    );

    // 3. Bottom-right spiral notepad + blue pen (x=1178..1268, y=475..640, strictly below y=360)
    const pad = new Container();
    pad.position.set(1224, 558);
    pad.rotation = -0.04;

    const padGfx = new Graphics()
      // Soft desk drop shadow
      .roundRect(-41 + 4, -74 + 6, 82, 148, 4)
      .fill({ color: 0x101318, alpha: 0.52 })
      // Underlying thick pad stack edge
      .roundRect(-39, -71, 82, 148, 4)
      .fill({ color: 0xcbc4b5 })
      // Top cream-white ruled sheet
      .roundRect(-41, -74, 82, 148, 4)
      .fill({ color: 0xf4f0e6 })
      .roundRect(-41, -74, 82, 148, 4)
      .stroke({ color: 0xb6ad9a, width: 1.2 });

    // Subtle red vertical margin line on left side of pad
    padGfx
      .moveTo(-25, -68)
      .lineTo(-25, 68)
      .stroke({ color: 0xc96b6b, width: 0.9, alpha: 0.42 });

    // Horizontal ruled blue-gray lines
    for (let ly = -58; ly <= 62; ly += 12) {
      padGfx
        .moveTo(-32, ly)
        .lineTo(35, ly)
        .stroke({ color: 0x8aa4c2, width: 0.9, alpha: 0.52 });
    }

    // Metallic spiral wire rings along the left edge
    for (let sy = -62; sy <= 62; sy += 11) {
      padGfx
        .circle(-38, sy, 2.1)
        .fill({ color: 0x3b4048 })
        .moveTo(-45, sy - 1.5)
        .quadraticCurveTo(-41, sy - 4, -37, sy - 0.5)
        .stroke({ color: 0x9aa3af, width: 1.6, cap: 'round' });
    }

    // Sleek blue desk pen resting across the notepad
    const pen = new Graphics()
      .roundRect(-5 + 3, -64 + 4, 10, 124, 4)
      .fill({ color: 0x101318, alpha: 0.36 })
      // Silver conical nib pointing up-left
      .poly([-4, -50, 0, -68, 4, -50])
      .fill({ color: 0xd0d8e2 })
      .poly([-1.4, -62, 0, -68, 1.4, -62])
      .fill({ color: 0x262c36 })
      // Blue pen barrel + highlight + clip/cap
      .roundRect(-5, -50, 10, 108, 4)
      .fill({ color: 0x4573a3 })
      .roundRect(-3.5, -48, 3, 102, 2)
      .fill({ color: 0x76a2cf, alpha: 0.55 })
      .roundRect(-5, 36, 10, 22, 3)
      .fill({ color: 0x2b4b70 })
      .roundRect(3, 24, 2.5, 22, 1)
      .fill({ color: 0xc8d1dc });
    pen.position.set(2, -4);
    pen.rotation = -0.22;

    pad.addChild(padGfx, pen);
    this.worldProps.addChild(pad);

    // 4. Dramatic warm golden study-lamp dome at top-right (x~1145, y~16)
    const lampDome = new Container();
    lampDome.position.set(1145, 16);
    lampDome.rotation = -0.42;

    const domeGfx = new Graphics()
      // Soft outer golden halo around lamp mouth
      .ellipse(0, 22, 64, 30)
      .fill({ color: 0xffd788, alpha: 0.22 })
      .ellipse(0, 18, 48, 22)
      .fill({ color: 0xfff2c7, alpha: 0.36 })
      // Lamp neck extending above upper-right viewport corner
      .roundRect(-12, -46, 24, 30, 6)
      .fill({ color: 0x242830 })
      .stroke({ color: 0x5c5343, width: 1.5 })
      // Brushed dark-slate dome shade with warm brass trim
      .poly([-50, 16, -34, -22, 34, -22, 50, 16])
      .fill({ color: 0x2b2f38 })
      .ellipse(0, -18, 34, 14)
      .fill({ color: 0x353a44 })
      // Subtle specular highlight along top dome curve
      .moveTo(-28, -16)
      .quadraticCurveTo(0, -28, 26, -15)
      .stroke({ color: 0x727a88, width: 2, alpha: 0.55, cap: 'round' })
      // Glowing warm inner reflector rim & bright golden bulb core
      .ellipse(0, 16, 50, 16)
      .fill({ color: 0xfff2c7 })
      .ellipse(0, 16, 50, 16)
      .stroke({ color: 0xb68d4a, width: 2.5 })
      .ellipse(0, 14, 34, 11)
      .fill({ color: 0xffd788, alpha: 0.88 })
      .circle(0, 10, 13)
      .fill({ color: 0xfff9e2 });

    lampDome.addChild(domeGfx);
    this.worldProps.addChild(lampDome);
  }

  private createPencilProp(
    x: number,
    y: number,
    length: number,
    angle: number,
    shaftColor: number,
    shadeColor: number
  ): Container {
    const c = new Container();
    c.position.set(x, y);
    c.rotation = angle;

    const half = length * 0.5;
    const shaftStart = -half + 24;
    const coneStart = half - 22;

    const g = new Graphics()
      // Soft desk drop shadow
      .roundRect(-half + 3, -5.5 + 4, length, 11, 3)
      .fill({ color: 0x101318, alpha: 0.44 })
      // Pink rubber eraser
      .roundRect(-half, -5.5, 15, 11, 3)
      .fill({ color: 0xd97976 })
      // Brushed metal ferrule
      .rect(-half + 14, -5.5, 10, 11)
      .fill({ color: 0xb9c1cb })
      .moveTo(-half + 17, -5.5)
      .lineTo(-half + 17, 5.5)
      .moveTo(-half + 21, -5.5)
      .lineTo(-half + 21, 5.5)
      .stroke({ color: 0x7c848f, width: 1 })
      // Hexagonal painted wood shaft (top highlight + bottom shade)
      .rect(shaftStart, -5.5, coneStart - shaftStart, 11)
      .fill({ color: shaftColor })
      .rect(shaftStart, 1.5, coneStart - shaftStart, 4)
      .fill({ color: shadeColor, alpha: 0.72 })
      .rect(shaftStart, -5.5, coneStart - shaftStart, 3)
      .fill({ color: 0xfff3c4, alpha: 0.25 })
      // Shaved cedar cone
      .poly([coneStart, -5.5, half, 0, coneStart, 5.5])
      .fill({ color: 0xe6c79a })
      // Graphite lead tip
      .poly([half - 7, -1.8, half, 0, half - 7, 1.8])
      .fill({ color: 0x262930 });

    c.addChild(g);
    return c;
  }
}
