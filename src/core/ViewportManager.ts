import type { Container } from 'pixi.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export interface ViewportMetrics {
  screenWidth: number;
  screenHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Fits the 1280x720 logical book stage into any desktop or mobile WebView
 * while guarding against 0x0 startup dimensions during WebView initialization.
 */
export class ViewportManager {
  private metrics: ViewportMetrics = {
    screenWidth: WORLD_WIDTH,
    screenHeight: WORLD_HEIGHT,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  update(rawWidth: number, rawHeight: number): ViewportMetrics {
    const screenWidth = Math.max(1, Math.floor(rawWidth));
    const screenHeight = Math.max(1, Math.floor(rawHeight));

    const scaleX = screenWidth / WORLD_WIDTH;
    const scaleY = screenHeight / WORLD_HEIGHT;
    const scale = Math.min(scaleX, scaleY);

    const offsetX = (screenWidth - WORLD_WIDTH * scale) * 0.5;
    const offsetY = (screenHeight - WORLD_HEIGHT * scale) * 0.5;

    this.metrics = { screenWidth, screenHeight, scale, offsetX, offsetY };
    return this.metrics;
  }

  getMetrics(): ViewportMetrics {
    return this.metrics;
  }

  applyToContainer(container: Container): void {
    container.scale.set(this.metrics.scale);
    container.position.set(this.metrics.offsetX, this.metrics.offsetY);
  }

  screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    const safeScale = this.metrics.scale || 1;
    return {
      x: (screenX - this.metrics.offsetX) / safeScale,
      y: (screenY - this.metrics.offsetY) / safeScale,
    };
  }
}
