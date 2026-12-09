import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';

type PlatformTarget = 'web' | 'poki' | 'crazygames' | 'youtube';

const SDK_SCRIPTS: Record<PlatformTarget, string | null> = {
  web: null,
  poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  youtube: 'https://www.youtube.com/game_api/v1',
};

function resolvePlatform(mode: string): PlatformTarget {
  if (mode === 'poki' || mode === 'crazygames' || mode === 'youtube') {
    return mode;
  }
  return 'web';
}

function platformSdkPlugin(platform: PlatformTarget): Plugin {
  const sdkUrl = SDK_SCRIPTS[platform];

  return {
    name: 'sharpner-platform-sdk',
    transformIndexHtml() {
      if (!sdkUrl) return [];
      const tag: HtmlTagDescriptor = {
        tag: 'script',
        attrs: { src: sdkUrl },
        injectTo: 'head-prepend',
      };
      return [tag];
    },
  };
}

export default defineConfig(({ mode }) => {
  const platform = resolvePlatform(mode);

  return {
    base: './',
    define: {
      __TARGET_PLATFORM__: JSON.stringify(platform),
    },
    plugins: [platformSdkPlugin(platform)],
    build: {
      outDir: `dist/${platform}`,
      emptyOutDir: true,
      sourcemap: false,
      target: 'es2020',
    },
  };
});
