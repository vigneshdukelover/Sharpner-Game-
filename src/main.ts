import './style.css';
import { GameApp } from './core/GameApp';
import { createPlatformBridge } from './platform/createPlatformBridge';

async function bootstrap(): Promise<void> {
  const hostElement = document.getElementById('game-root');
  if (!hostElement) {
    throw new Error('Missing #game-root container element');
  }

  const platform = createPlatformBridge();
  await platform.init();

  const game = new GameApp(hostElement, platform);
  await game.start();
}

void bootstrap();
