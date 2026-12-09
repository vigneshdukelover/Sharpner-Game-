import { Container, Graphics, Text } from 'pixi.js';

/**
 * Non-verbal pencil-sketch pull-back gesture shown on Page 1
 * until the player completes their first aim/flick.
 */
export class TutorialHint {
  readonly root = new Container();
  private gfx = new Graphics();
  private label: Text;
  private elapsedMs = 0;
  private dismissed = false;

  constructor() {
    this.label = new Text({
      text: 'DRAG SHARPENER OR PULL BACK & RELEASE',
      style: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 12,
        fontWeight: '700',
        fill: 0x374151,
        stroke: { color: 0xf8f3e8, width: 3.5, join: 'round' },
      },
    });
    this.label.anchor.set(0.5);
    this.root.addChild(this.gfx, this.label);
    this.root.visible = false;
  }

  showAt(x: number, y: number): void {
    if (this.dismissed) return;
    this.root.position.set(x, y);
    this.label.position.set(0, -48);
    this.root.visible = true;
  }

  dismiss(): void {
    this.dismissed = true;
    this.root.visible = false;
  }

  update(dtMs: number): void {
    if (!this.root.visible || this.dismissed) return;

    this.elapsedMs += dtMs;
    const cycle = (this.elapsedMs % 1800) / 1800; // 0..1 loop

    // Pull back cleanly from 0 -> 0.65, pause briefly, fade out
    const pullT = Math.min(1, cycle / 0.62);
    const eased = 1 - Math.pow(1 - pullT, 2);
    const alpha = cycle > 0.78 ? Math.max(0, 1 - (cycle - 0.78) / 0.22) : 0.85;

    const pullDist = eased * 72;
    const fingerX = -26 - pullDist;

    this.gfx.clear();

    // Dashed pencil pull-line
    for (let d = 24; d <= 26 + pullDist; d += 12) {
      this.gfx.circle(-d, 0, 2).fill({ color: 0x4b5563, alpha: alpha * 0.6 });
    }

    // Forward aim arrow preview
    this.gfx
      .moveTo(30, 0)
      .lineTo(30 + eased * 44, 0)
      .stroke({ color: 0xb84a32, width: 2, alpha: alpha * 0.75 })
      .poly([
        30 + eased * 44 + 7, 0,
        30 + eased * 44 - 3, -5,
        30 + eased * 44 - 3, 5,
      ])
      .fill({ color: 0xb84a32, alpha: alpha * 0.75 });

    // Sketch fingertip ring pulling back
    this.gfx
      .circle(fingerX, 0, 12)
      .fill({ color: 0xdcb08e, alpha: alpha * 0.7 })
      .circle(fingerX, 0, 12)
      .stroke({ color: 0x5c4332, width: 1.6, alpha });

    this.label.alpha = alpha;
  }
}
