import type { Container } from 'pixi.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const PORTRAIT_LEFT_PAGE_X = 385;
export const PORTRAIT_RIGHT_PAGE_X = 895;

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ViewportMetrics {
  screenWidth: number;
  screenHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  isPortrait: boolean;
  isCompactMobile: boolean;
  safeArea: SafeAreaInsets;
  portraitFocusX: number;
}

const ZERO_SAFE_AREA: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Fits the 1280x720 logical book stage into desktop, mobile landscape, and mobile portrait
 * WebViews. In portrait mode, zooms onto one side page at a time sequentially (`portraitFocusX`
 * panning smoothly between Left Page 385 and Right Page 895) with open thumb pull-back room.
 */
export class ViewportManager {
  private portraitFocusX = PORTRAIT_LEFT_PAGE_X;

  private metrics: ViewportMetrics = {
    screenWidth: WORLD_WIDTH,
    screenHeight: WORLD_HEIGHT,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    isPortrait: false,
    isCompactMobile: false,
    safeArea: { ...ZERO_SAFE_AREA },
    portraitFocusX: PORTRAIT_LEFT_PAGE_X,
  };

  setPortraitFocusX(focusX: number): void {
    this.portraitFocusX = Math.max(
      PORTRAIT_LEFT_PAGE_X,
      Math.min(PORTRAIT_RIGHT_PAGE_X, focusX)
    );
  }

  getPortraitFocusX(): number {
    return this.portraitFocusX;
  }

  update(
    rawWidth: number,
    rawHeight: number,
    safeArea: SafeAreaInsets = ZERO_SAFE_AREA
  ): ViewportMetrics {
    const screenWidth = Math.max(1, Math.floor(rawWidth));
    const screenHeight = Math.max(1, Math.floor(rawHeight));
    const safe: SafeAreaInsets = {
      top: Math.max(0, safeArea.top || 0),
      right: Math.max(0, safeArea.right || 0),
      bottom: Math.max(0, safeArea.bottom || 0),
      left: Math.max(0, safeArea.left || 0),
    };

    const isPortrait = screenHeight > screenWidth;
    const isCompactMobile = isPortrait || screenWidth < 1024;
    const usableW = Math.max(1, screenWidth - safe.left - safe.right);
    const usableH = Math.max(1, screenHeight - safe.top - safe.bottom);

    let scale: number;
    let offsetX: number;
    let offsetY: number;

    if (isPortrait) {
      // Single-page sequential view: frame ~560px page width cleanly with top HUD + bottom thumb room
      const topHudReserve = Math.min(132, Math.max(104, usableH * 0.165));
      const bottomThumbReserve = Math.min(180, Math.max(118, usableH * 0.21));
      const bookAvailH = Math.max(220, usableH - topHudReserve - bottomThumbReserve);

      scale = Math.min(usableW / 570, bookAvailH / 600);
      const centerX = safe.left + usableW * 0.5;
      offsetX = centerX - this.portraitFocusX * scale;
      // Place book cleanly below portrait top HUD so lower thumb pull-back zone stays generous
      const bookTopWorldY = 64;
      offsetY = safe.top + topHudReserve - bookTopWorldY * scale + Math.max(0, (bookAvailH - 600 * scale) * 0.28);
    } else {
      const scaleX = usableW / WORLD_WIDTH;
      const scaleY = usableH / WORLD_HEIGHT;
      scale = Math.min(scaleX, scaleY);
      offsetX = safe.left + (usableW - WORLD_WIDTH * scale) * 0.5;
      offsetY = safe.top + (usableH - WORLD_HEIGHT * scale) * 0.5;
    }

    this.metrics = {
      screenWidth,
      screenHeight,
      scale,
      offsetX,
      offsetY,
      isPortrait,
      isCompactMobile,
      safeArea: safe,
      portraitFocusX: this.portraitFocusX,
    };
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
