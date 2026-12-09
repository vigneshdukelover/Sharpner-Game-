import { Container, Graphics, Sprite, Texture } from 'pixi.js';

/**
 * Renders the cozy charcoal-slate study desk, top-left metallic lamp base,
 * dramatic top-right golden study-lamp dome and photographic light cone,
 * and shaded desk stationery framing the open storybook.
 */
export class DeskSceneRenderer {
  readonly screenBackdrop = new Graphics();
  readonly worldProps = new Container();

  private readonly ambientGlowTex: Texture;
  private readonly vignetteTex: Texture;
  private readonly lampConeTex: Texture;
  private readonly lampDomeTex: Texture;
  private readonly leftLampBaseTex: Texture;
  private readonly notepadTex: Texture;
  private readonly penTex: Texture;

  private readonly ambientGlowSprite: Sprite;
  private readonly vignetteSprite: Sprite;

  constructor() {
    this.ambientGlowTex = this.createAmbientGlowTexture();
    this.vignetteTex = this.createVignetteTexture();
    this.lampConeTex = this.createLampConeTexture();
    this.lampDomeTex = this.createLampDomeTexture();
    this.leftLampBaseTex = this.createLeftLampBaseTexture();
    this.notepadTex = this.createNotepadTexture();
    this.penTex = this.createPenTexture();

    this.ambientGlowSprite = new Sprite(this.ambientGlowTex);
    this.vignetteSprite = new Sprite(this.vignetteTex);

    this.buildDecorativeProps();
  }

  resizeBackdrop(width: number, height: number): void {
    const g = this.screenBackdrop;
    g.clear();

    // Deep charcoal-slate desk surface
    g.rect(0, 0, width, height).fill({ color: 0x262a32 });

    // Subtle horizontal wood planks with varied tonal warmth & fine grain seams
    const plankCount = 7;
    const plankH = height / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const py = Math.round(i * plankH);
      if (i % 2 === 1) {
        g.rect(0, py, width, Math.ceil(plankH)).fill({ color: 0x22262e, alpha: 0.45 });
      }
      if (i > 0) {
        g.moveTo(0, py)
          .lineTo(width, py)
          .stroke({ color: 0x1c1f26, width: 2, alpha: 0.85 });
        g.moveTo(0, py + 2)
          .lineTo(width, py + 2)
          .stroke({ color: 0x323742, width: 1, alpha: 0.3 });
      }
    }

    // Smooth Canvas2D warm top-right desk lamp ambient glow (positioned in screenBackdrop? No, attach via child-free or world? Wait: screenBackdrop is a Graphics!)
    // Draw smooth radial falloff in screenBackdrop and layer studio vignette cleanly:
    const lampX = width * 0.89;
    const lampY = height * 0.04;
    const maxR = Math.max(width, height) * 0.72;
    const rings = 14;
    for (let i = rings; i >= 1; i--) {
      const t = i / rings;
      const r = t * maxR;
      const color = t < 0.38 ? 0xfff2c7 : 0xffd788;
      const alpha = Math.pow(1 - (i - 1) / rings, 1.55) * 0.048;
      g.circle(lampX, lampY, r).fill({ color, alpha });
    }

    // Subtle cool-slate bounce reflection on top-left desk
    g.circle(width * 0.09, height * 0.2, maxR * 0.38).fill({ color: 0x94adc9, alpha: 0.032 });

    // Smooth edge vignette around desk perimeter
    g.rect(0, 0, width, 38).fill({ color: 0x11141a, alpha: 0.36 });
    g.rect(0, height - 38, width, 38).fill({ color: 0x11141a, alpha: 0.44 });
    g.rect(0, 0, 36, height).fill({ color: 0x11141a, alpha: 0.28 });
    g.rect(width - 36, 0, 36, height).fill({ color: 0x11141a, alpha: 0.28 });

    // Keep world-space ambient & vignette sprites sized to logical 1280x720 world
    this.ambientGlowSprite.position.set(0, 0);
    this.ambientGlowSprite.width = 1280;
    this.ambientGlowSprite.height = 720;

    this.vignetteSprite.position.set(0, 0);
    this.vignetteSprite.width = 1280;
    this.vignetteSprite.height = 720;
  }

  private buildDecorativeProps(): void {
    // 0. Smooth world-space warm studio desk lighting & edge vignette (Canvas2D gradients)
    this.worldProps.addChild(this.vignetteSprite, this.ambientGlowSprite);

    // 1. Top-left dark-metallic circular desk lamp base (x~48..95, y~120..210, outside BOOK_BOUNDS.x=120)
    const leftLampSprite = new Sprite(this.leftLampBaseTex);
    leftLampSprite.anchor.set(0.5);
    leftLampSprite.position.set(70, 166);
    leftLampSprite.width = 148;
    leftLampSprite.height = 148;
    this.worldProps.addChild(leftLampSprite);

    // 2. Photographic top-right study-lamp light cone (Canvas2D gradient sprite)
    const coneSprite = new Sprite(this.lampConeTex);
    coneSprite.position.set(520, 0);
    coneSprite.width = 760;
    coneSprite.height = 500;
    this.worldProps.addChild(coneSprite);

    // 3. Left wooden pencils (strictly within x=42..96, y=420..620, outside BOOK_BOUNDS.x=120)
    this.worldProps.addChild(
      this.createPencilProp(56, 544, 134, -1.44, 0xd4793c, 0xa8501c, 0xf29f64),
      this.createPencilProp(76, 520, 176, -1.48, 0xe8b53a, 0xbc821c, 0xffe073)
    );

    // 4. Bottom-right spiral notepad + tilted blue pen (x=1178..1268, y=475..640, strictly below y=360)
    const pad = new Container();
    pad.position.set(1224, 558);
    pad.rotation = -0.04;

    const padSprite = new Sprite(this.notepadTex);
    padSprite.anchor.set(0.5);
    padSprite.width = 104;
    padSprite.height = 168;

    const penSprite = new Sprite(this.penTex);
    penSprite.anchor.set(0.5);
    penSprite.position.set(2, -4);
    penSprite.rotation = -0.22;
    penSprite.width = 24;
    penSprite.height = 146;

    pad.addChild(padSprite, penSprite);
    this.worldProps.addChild(pad);

    // 5. Dramatic warm golden study-lamp dome at top-right (x~1145, y~16)
    const lampDome = new Sprite(this.lampDomeTex);
    lampDome.anchor.set(0.5, 0.42);
    lampDome.position.set(1145, 16);
    lampDome.rotation = -0.42;
    lampDome.width = 160;
    lampDome.height = 124;
    this.worldProps.addChild(lampDome);
  }

  private createAmbientGlowTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Smooth top-right golden desk wash
      const g = ctx.createRadialGradient(572, 16, 10, 520, 80, 440);
      g.addColorStop(0, 'rgba(255, 242, 199, 0.22)');
      g.addColorStop(0.28, 'rgba(255, 215, 136, 0.13)');
      g.addColorStop(0.62, 'rgba(235, 186, 102, 0.05)');
      g.addColorStop(1, 'rgba(235, 186, 102, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 640, 360);

      // Subtle cool studio highlight on top-left lamp base area
      const gl = ctx.createRadialGradient(56, 92, 6, 62, 100, 175);
      gl.addColorStop(0, 'rgba(176, 200, 228, 0.09)');
      gl.addColorStop(0.5, 'rgba(130, 154, 184, 0.04)');
      gl.addColorStop(1, 'rgba(130, 154, 184, 0)');
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, 640, 360);
    }
    return Texture.from(canvas);
  }

  private createVignetteTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const vig = ctx.createRadialGradient(320, 180, 150, 320, 180, 420);
      vig.addColorStop(0, 'rgba(12, 14, 19, 0)');
      vig.addColorStop(0.65, 'rgba(12, 14, 19, 0.16)');
      vig.addColorStop(1, 'rgba(10, 12, 17, 0.56)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, 640, 360);
    }
    return Texture.from(canvas);
  }

  private createLampConeTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Origin relative to sprite placed at (520, 0) -> (1145 - 520, 24) = (625, 24)
      const ox = 625;
      const oy = 24;

      // Soft wide elliptical light beam tilted down-left across top-right desk & spread
      ctx.save();
      ctx.translate(ox - 160, oy + 145);
      ctx.rotate(-0.56);
      ctx.scale(1.65, 0.88);
      const beam = ctx.createRadialGradient(90, -10, 16, 20, 10, 275);
      beam.addColorStop(0, 'rgba(255, 242, 199, 0.34)');
      beam.addColorStop(0.32, 'rgba(255, 224, 156, 0.2)');
      beam.addColorStop(0.68, 'rgba(255, 215, 136, 0.08)');
      beam.addColorStop(1, 'rgba(255, 215, 136, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.arc(20, 10, 275, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bright warm core hotspot directly beneath the study-lamp rim
      const spot = ctx.createRadialGradient(ox - 18, oy + 16, 4, ox - 36, oy + 42, 185);
      spot.addColorStop(0, 'rgba(255, 249, 224, 0.44)');
      spot.addColorStop(0.3, 'rgba(255, 242, 199, 0.24)');
      spot.addColorStop(0.65, 'rgba(255, 215, 136, 0.09)');
      spot.addColorStop(1, 'rgba(255, 215, 136, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, 760, 500);
    }
    return Texture.from(canvas);
  }

  private createLampDomeTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 248;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      const cx = 80;
      const cy = 52;

      // Soft golden halo below the open shade mouth
      const halo = ctx.createRadialGradient(cx, cy + 18, 6, cx, cy + 20, 62);
      halo.addColorStop(0, 'rgba(255, 247, 214, 0.72)');
      halo.addColorStop(0.45, 'rgba(255, 215, 136, 0.34)');
      halo.addColorStop(1, 'rgba(255, 215, 136, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20, 64, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Articulated metallic lamp neck extending up-right
      const neckGrad = ctx.createLinearGradient(cx - 12, 0, cx + 12, 0);
      neckGrad.addColorStop(0, '#1c2027');
      neckGrad.addColorStop(0.45, '#464d59');
      neckGrad.addColorStop(1, '#1a1e24');
      ctx.fillStyle = neckGrad;
      ctx.beginPath();
      ctx.roundRect(cx - 11, cy - 48, 22, 32, 5);
      ctx.fill();
      ctx.strokeStyle = '#5c5345';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Outer brushed gunmetal dome shade with warm brass bounce rim
      const shadeGrad = ctx.createLinearGradient(cx - 50, cy - 18, cx + 50, cy + 16);
      shadeGrad.addColorStop(0, '#1e222a');
      shadeGrad.addColorStop(0.32, '#4c5463');
      shadeGrad.addColorStop(0.68, '#2b303a');
      shadeGrad.addColorStop(1, '#191d24');
      ctx.fillStyle = shadeGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 50, cy + 16);
      ctx.quadraticCurveTo(cx - 38, cy - 28, cx, cy - 28);
      ctx.quadraticCurveTo(cx + 38, cy - 28, cx + 50, cy + 16);
      ctx.closePath();
      ctx.fill();

      // Subtle warm metallic rim specular highlight along top dome
      ctx.strokeStyle = 'rgba(255, 232, 185, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 34, cy - 10);
      ctx.quadraticCurveTo(cx, cy - 26, cx + 30, cy - 12);
      ctx.stroke();

      // Glowing open shade interior reflector & incandescent bulb core
      const refGrad = ctx.createRadialGradient(cx, cy + 12, 4, cx, cy + 15, 50);
      refGrad.addColorStop(0, '#ffffff');
      refGrad.addColorStop(0.32, '#fff5d4');
      refGrad.addColorStop(0.75, '#ffd788');
      refGrad.addColorStop(1, '#b68a44');
      ctx.fillStyle = refGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 50, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9c773b';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Bright bulb filament center
      const bulb = ctx.createRadialGradient(cx, cy + 11, 1, cx, cy + 11, 16);
      bulb.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      bulb.addColorStop(0.5, 'rgba(255, 247, 210, 0.85)');
      bulb.addColorStop(1, 'rgba(255, 224, 150, 0)');
      ctx.fillStyle = bulb;
      ctx.beginPath();
      ctx.arc(cx, cy + 11, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    return Texture.from(canvas);
  }

  private createLeftLampBaseTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 296;
    canvas.height = 296;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      const cx = 74;
      const cy = 74;

      // Soft ambient desk drop shadow
      const sh = ctx.createRadialGradient(cx + 5, cy + 7, 18, cx + 5, cy + 7, 62);
      sh.addColorStop(0, 'rgba(8, 10, 14, 0.72)');
      sh.addColorStop(0.72, 'rgba(8, 10, 14, 0.36)');
      sh.addColorStop(1, 'rgba(8, 10, 14, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(cx + 5, cy + 7, 62, 0, Math.PI * 2);
      ctx.fill();

      // Articulated dark lamp arm extending up-left off canvas
      const armGrad = ctx.createLinearGradient(cx - 48, cy - 58, cx - 10, cy - 12);
      armGrad.addColorStop(0, '#181c22');
      armGrad.addColorStop(0.5, '#3b424e');
      armGrad.addColorStop(1, '#1d2129');
      ctx.strokeStyle = armGrad;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 14);
      ctx.quadraticCurveTo(cx - 32, cy - 38, cx - 50, cy - 56);
      ctx.stroke();

      // Circular stepped dark-metallic base plate
      const outerBase = ctx.createRadialGradient(cx - 14, cy - 16, 6, cx, cy, 48);
      outerBase.addColorStop(0, '#4d5563');
      outerBase.addColorStop(0.52, '#2d323c');
      outerBase.addColorStop(0.86, '#1e2229');
      outerBase.addColorStop(1, '#15181e');
      ctx.fillStyle = outerBase;
      ctx.beginPath();
      ctx.arc(cx, cy, 47, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(165, 182, 206, 0.24)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner recessed weighted collar
      const innerBase = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, 31);
      innerBase.addColorStop(0, '#3d4450');
      innerBase.addColorStop(0.7, '#22262e');
      innerBase.addColorStop(1, '#161920');
      ctx.fillStyle = innerBase;
      ctx.beginPath();
      ctx.arc(cx, cy, 31, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10, 12, 16, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Recessed square rocker power switch socket (matching reference lamp base)
      ctx.fillStyle = '#14171d';
      ctx.beginPath();
      ctx.roundRect(cx - 8, cy - 6, 16, 13, 3);
      ctx.fill();
      ctx.fillStyle = '#2d333d';
      ctx.beginPath();
      ctx.roundRect(cx - 6, cy - 4, 12, 9, 2);
      ctx.fill();
      ctx.fillStyle = '#535b6a';
      ctx.fillRect(cx - 4, cy - 2, 8, 2);
    }
    return Texture.from(canvas);
  }

  private createNotepadTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 208;
    canvas.height = 336;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      const cx = 52;
      const cy = 84;

      // Soft desk drop shadow
      ctx.fillStyle = 'rgba(10, 12, 17, 0.5)';
      ctx.beginPath();
      ctx.roundRect(cx - 38, cy - 69, 82, 148, 4);
      ctx.fill();

      // Paper stack thickness underneath
      ctx.fillStyle = '#c8c0b0';
      ctx.beginPath();
      ctx.roundRect(cx - 39, cy - 71, 82, 148, 4);
      ctx.fill();

      // Cream-white top sheet with subtle upper-left lighting gradient
      const pageGrad = ctx.createLinearGradient(cx - 41, cy - 74, cx + 41, cy + 74);
      pageGrad.addColorStop(0, '#f7f4ec');
      pageGrad.addColorStop(0.65, '#f1ece0');
      pageGrad.addColorStop(1, '#e4ddd0');
      ctx.fillStyle = pageGrad;
      ctx.beginPath();
      ctx.roundRect(cx - 41, cy - 74, 82, 148, 4);
      ctx.fill();
      ctx.strokeStyle = '#b4ab98';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Subtle vertical red margin
      ctx.strokeStyle = 'rgba(201, 107, 107, 0.44)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 25, cy - 68);
      ctx.lineTo(cx - 25, cy + 68);
      ctx.stroke();

      // Horizontal ruled blue-gray lines
      ctx.strokeStyle = 'rgba(138, 164, 194, 0.54)';
      ctx.lineWidth = 0.9;
      for (let ly = cy - 58; ly <= cy + 62; ly += 12) {
        ctx.beginPath();
        ctx.moveTo(cx - 32, ly);
        ctx.lineTo(cx + 35, ly);
        ctx.stroke();
      }

      // Metallic spiral coil bindings along left edge
      for (let sy = cy - 62; sy <= cy + 62; sy += 11) {
        ctx.fillStyle = '#3a404a';
        ctx.beginPath();
        ctx.arc(cx - 38, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();

        const coil = ctx.createLinearGradient(cx - 47, sy - 4, cx - 36, sy + 1);
        coil.addColorStop(0, '#697280');
        coil.addColorStop(0.5, '#d5dde7');
        coil.addColorStop(1, '#58606d');
        ctx.strokeStyle = coil;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 46, sy - 1.5);
        ctx.quadraticCurveTo(cx - 41, sy - 5, cx - 37, sy - 0.5);
        ctx.stroke();
      }
    }
    return Texture.from(canvas);
  }

  private createPenTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 292;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(2, 2);
      const cx = 12;
      const cy = 73;

      // Soft shadow on notepad
      ctx.fillStyle = 'rgba(12, 16, 22, 0.34)';
      ctx.beginPath();
      ctx.roundRect(cx - 2, cy - 61, 10, 124, 4);
      ctx.fill();

      // Silver conical nib pointing up
      const nibGrad = ctx.createLinearGradient(cx - 4, cy - 66, cx + 4, cy - 50);
      nibGrad.addColorStop(0, '#eef3f8');
      nibGrad.addColorStop(0.55, '#b8c3cf');
      nibGrad.addColorStop(1, '#788492');
      ctx.fillStyle = nibGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy - 50);
      ctx.lineTo(cx, cy - 69);
      ctx.lineTo(cx + 4.5, cy - 50);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#202630';
      ctx.beginPath();
      ctx.moveTo(cx - 1.5, cy - 62);
      ctx.lineTo(cx, cy - 69);
      ctx.lineTo(cx + 1.5, cy - 62);
      ctx.closePath();
      ctx.fill();

      // Cylindrical blue pen barrel with glossy catchlight
      const barrel = ctx.createLinearGradient(cx - 5, 0, cx + 5, 0);
      barrel.addColorStop(0, '#2e5178');
      barrel.addColorStop(0.32, '#6495c7');
      barrel.addColorStop(0.6, '#4370a0');
      barrel.addColorStop(1, '#243f5e');
      ctx.fillStyle = barrel;
      ctx.beginPath();
      ctx.roundRect(cx - 5, cy - 50, 10, 108, 4);
      ctx.fill();

      // Darker cap & metallic pocket clip
      ctx.fillStyle = '#254468';
      ctx.beginPath();
      ctx.roundRect(cx - 5, cy + 34, 10, 24, 3);
      ctx.fill();

      ctx.fillStyle = '#d3dce6';
      ctx.beginPath();
      ctx.roundRect(cx + 3, cy + 20, 2.5, 24, 1);
      ctx.fill();
    }
    return Texture.from(canvas);
  }

  private createPencilProp(
    x: number,
    y: number,
    length: number,
    angle: number,
    shaftColor: number,
    shadeColor: number,
    highlightColor: number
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
      .fill({ color: 0x0e1116, alpha: 0.46 })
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
      // Hexagonal painted wood shaft (highlight + mid + bottom shade)
      .rect(shaftStart, -5.5, coneStart - shaftStart, 11)
      .fill({ color: shaftColor })
      .rect(shaftStart, -5.5, coneStart - shaftStart, 3.2)
      .fill({ color: highlightColor, alpha: 0.72 })
      .rect(shaftStart, 1.5, coneStart - shaftStart, 4)
      .fill({ color: shadeColor, alpha: 0.78 })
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
