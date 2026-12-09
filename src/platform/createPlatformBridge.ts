import { CrazyGamesAdapter } from './CrazyGamesAdapter';
import type { PlatformBridge } from './PlatformBridge';
import { PokiAdapter } from './PokiAdapter';
import { WebAdapter } from './WebAdapter';
import { YouTubeAdapter } from './YouTubeAdapter';

/**
 * Selects the portal adapter at build time via Vite's `__TARGET_PLATFORM__` constant,
 * allowing Rollup to tree-shake unused portal SDK adapters out of each build.
 */
export function createPlatformBridge(): PlatformBridge {
  if (__TARGET_PLATFORM__ === 'poki') {
    return new PokiAdapter();
  }
  if (__TARGET_PLATFORM__ === 'crazygames') {
    return new CrazyGamesAdapter();
  }
  if (__TARGET_PLATFORM__ === 'youtube') {
    return new YouTubeAdapter();
  }
  return new WebAdapter('web');
}
