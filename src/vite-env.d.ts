/// <reference types="vite/client" />

import type { PlatformTarget } from './platform/PlatformBridge';

declare global {
  const __TARGET_PLATFORM__: PlatformTarget;
}
