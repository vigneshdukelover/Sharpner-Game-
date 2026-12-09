# Sharpner Flick V2 — System Architecture

## 1. System Overview & Stack

**Sharpner Flick** (`package.json` name: `"sharpner-game"`, v`0.1.0`, `"type": "module"`) is a 2D/2.5D tabletop physics arcade game simulated on an open two-page storybook resting on a study desk. Players slide a beveled yellow pencil sharpener along a glowing `FOOTER AREA` launch rail, pull back with an articulated hand rig and curved Force/Angle gauge, and flick the sharpener across curved paper topology toward illustrated targets while avoiding printed text paragraphs and physical desk obstacles.

### Core Technology Stack
- **Rendering**: PixiJS `^8.8.1` (`pixi.js`) — procedural vector `Graphics`, `Container`, `Text`, and procedural LCG paper-grain `Texture` (zero external image or font files).
- **Physics**: Matter.js `^0.20.0` (`matter-js`, `@types/matter-js@^0.19.6`) — zero-gravity rigid-body dynamics stepped at a fixed `120Hz` (`FIXED_DT_MS = 1000 / 120`) coupled to custom 3D book-arch slope gravity and anisotropic paper friction.
- **Audio**: Native Web Audio API (`SoundEngine`) — zero-asset procedural oscillators and bandpass-filtered white noise.
- **Language & Build**: TypeScript `^5.7.3` (`strict: true`, `ES2020`, `moduleResolution: "bundler"`) + Vite `^6.2.0` (`base: './'`, `target: 'es2020'`).
- **Build Targets**: `web` (`dist/web`), `poki` (`dist/poki`), `crazygames` (`dist/crazygames`), and `youtube` (`dist/youtube`), switched at compile time via `__TARGET_PLATFORM__` so unused portal SDK adapters tree-shake cleanly.

---

## 2. Repository File Map

```text
Sharpner Game/
├── index.html                          # Root shell hosting <div id="game-root" aria-label="Sharpner Flick Game Canvas">
├── package.json                        # Dependencies and npm scripts (dev, test, typecheck, build*)
├── tsconfig.json                       # Strict TS config (ES2020, ESNext, bundler, noEmit, noUncheckedIndexedAccess)
├── .gitignore                          # Excludes node_modules/, dist/, .vite/, .env*, *.local, *.log
├── vercel.json                         # Vercel deployment config (buildCommand: npm run build, outputDirectory: dist/web)
├── vite.config.ts                      # Multi-portal build config + platformSdkPlugin(<script> head-prepend injection)
├── ARCHITECTURE.md                     # System architecture reference (this document)
├── MEMORY.md                           # Chronological history, locked design decisions, and invariants
├── rules.md                            # Project workflow rules, technical invariants, and GitHub sync protocol
├── src/
│   ├── main.ts                         # Bootstrap: creates PlatformBridge, awaits init(), starts GameApp
│   ├── style.css                       # Full-bleed dark desk CSS (#2b1e16), touch-action: none, no external fonts/URLs
│   ├── vite-env.d.ts                   # Declares compile-time global __TARGET_PLATFORM__
│   ├── audio/
│   │   └── SoundEngine.ts              # Zero-asset WebAudio synthesizer (10 procedural cues + dual mute gates)
│   ├── core/
│   │   ├── GameApp.ts                  # Main controller: Pixi init, stage graph, roundState machine, persistence, loop
│   │   └── ViewportManager.ts          # 1280x720 uniform letterbox scaler with >= 1px WebView safety
│   ├── input/
│   │   └── FlickController.ts          # Dual-mode pointer controller (Footer Drag & Position vs Pull-Back Flick)
│   ├── levels/
│   │   ├── LandingEvaluator.ts         # Pure landing precedence & scoring/penalty/near-miss evaluator
│   │   ├── levels.ts                   # 8 BOOK_LEVELS definitions (dense prose, multi-vignettes, diagrams, props)
│   │   └── types.ts                    # Level, IllustrationTargetSpec (variant), BookDiagramSpec, paper-theme types
│   ├── physics/
│   │   ├── BookPerspective.ts          # 3/4 keystone foreshortening, -1.26° tilt, +20px spine dip, unprojectPoint()
│   │   ├── BookSurfaceModel.ts         # BOOK_BOUNDS, FOOTER_LAUNCH_Y/RAIL constants, 3D book-arch height & slope math
│   │   └── SharpenerBody.ts            # Matter.js world, 32x48 vertical body, 120Hz sub-stepper, anisotropic drag, OOB latch
│   ├── platform/
│   │   ├── PlatformBridge.ts           # PlatformTarget union & PlatformBridge lifecycle/ads/storage/audio contract
│   │   ├── createPlatformBridge.ts     # Compile-time __TARGET_PLATFORM__ factory (enables tree-shaking)
│   │   ├── WebAdapter.ts               # Base localStorage + visibilitychange pause/resume implementation
│   │   ├── PokiAdapter.ts              # PokiSDK wrapper (gameLoadingFinished, gameplayStart/Stop, ad breaks)
│   │   ├── CrazyGamesAdapter.ts        # CrazyGames SDK v3 wrapper (midgame/rewarded ads, cloud data + fallback)
│   │   └── YouTubeAdapter.ts           # YouTube Playables ytgame wrapper (firstFrameReady, gameReady, sendScore, saveData)
│   ├── render/
│   │   ├── DeskSceneRenderer.ts        # Layer 0: charcoal-slate planks, top-left lamp base, right lamp cone, pencils, notepad
│   │   ├── BookRenderer.ts             # Layers 1-2: tilted curved book, arch gradient, borderless prose & diagrams, crimson rail
│   │   ├── StoryIllustrationRenderer.ts# Layer 1: variant-aware 2x painterly vignettes + BookPerspective hover/proximity frames
│   │   ├── SharpenerRenderer.ts        # Layer 3: 42x62 3x vertical golden sharpener (no dotted halo), shadow, dust
│   │   ├── HandRenderer.ts             # Layer 4: spring-damper 3-joint right hand, trajectory dots, curved Force/Angle gauge
│   │   └── PageTurnOverlay.ts          # Layer 4/5: 520ms cubic-eased 2.5D turning page leaf projected onto tilted spread
│   └── ui/
│       ├── HudOverlay.ts               # Layer 5: 2x emblem, Level/Points card, utility bar, 4 3D-icon pills, bottom telemetry
│       ├── TutorialHint.ts             # Page 1 animated pull-back sketch cue positioned at y: -48 above sharpener
│       ├── IndexOverlay.ts             # Two-page modal Table of Contents (stars, brass clips, streak, chapter jump)
│       └── ReportCardOverlay.ts        # End-of-book modal report card (A+/A/B+/PASS grade, stats, replay/index)
└── tests/
    └── v2-logic.test.ts                # 5 suites, 31 unit tests (evaluator, geometry/diagrams, surface, perspective, physics)
```

---

## 3. Build, SDK Injection & Platform Bridge Layer

### Vite Multi-Portal Pipeline (`vite.config.ts`)
- `resolvePlatform(mode)` maps `'poki' | 'crazygames' | 'youtube'`, defaulting to `'web'`.
- Sets `base: './'`, `define: { __TARGET_PLATFORM__: JSON.stringify(platform) }`, `outDir: "dist/" + platform`, `emptyOutDir: true`, `sourcemap: false`, `target: 'es2020'`.
- `vercel.json` configures `buildCommand: "npm run build"` and `outputDirectory: "dist/web"` so Vercel serves `dist/web/index.html` cleanly instead of looking in `dist/`.
- `platformSdkPlugin(platform)` injects the required portal SDK `<script>` tag via `head-prepend` using `SDK_SCRIPTS`:
  - `web`: `null` (no script injected)
  - `poki`: `https://game-cdn.poki.com/scripts/v2/poki-sdk.js`
  - `crazygames`: `https://sdk.crazygames.com/crazygames-sdk-v3.js`
  - `youtube`: `https://www.youtube.com/game_api/v1`

### Platform Bridge Architecture (`src/platform/*`)
- **`PlatformBridge.ts`**: Exports `PlatformTarget = 'web' | 'poki' | 'crazygames' | 'youtube'`, `Unsubscribe = () => void`, and `PlatformBridge` (`readonly target`, `init()`, `firstFrameReady()`, `gameReady()`, `gameplayStart()`, `gameplayStop()`, `showInterstitial()`, `showRewarded()`, `sendScore(score)`, `saveData(key, value)`, `loadData(key)`, `isAudioEnabled()`, `onPause(cb)`, `onResume(cb)`, `onAudioChange(cb)`).
- **`createPlatformBridge.ts`**: Switches directly on `__TARGET_PLATFORM__` so Vite/Rollup tree-shakes unused adapters per target bundle.
- **`WebAdapter.ts`**: Base class hooking `document.visibilitychange` (`emitPause`/`emitResume`), wrapping `window.localStorage` in `try/catch` for restricted WebViews/Incognito, resolving `showRewarded()` as `true`, and managing pause/resume/audio listener sets (`audioEnabled = true`).
- **`PokiAdapter.ts` (`extends WebAdapter`)**: Wraps `window.PokiSDK` (`init()`, `gameLoadingFinished()`, `gameplayStart()`, `gameplayStop()`, `commercialBreak()`, `rewardedBreak()`). Guards `sdkReady` and `isGameplayActive`, catches init/ad errors (ad-blocker resilience), and mutes/pauses during breaks (`emitPause()`, `emitAudioChange(false)`), restoring in `finally`.
- **`CrazyGamesAdapter.ts` (`extends WebAdapter`)**: Wraps `window.CrazyGames?.SDK` (`init()`, `game.gameplayStart/Stop()`, `ad.requestAd('midgame' | 'rewarded', ...)` with `settled` guard, and `data.setItem/getItem` cloud storage with `localStorage` fallback).
- **`YouTubeAdapter.ts` (`extends WebAdapter`)**: Wraps `window.ytgame` (`system.isAudioEnabled()`, `onAudioEnabledChange`, `onPause`, `onResume`; idempotent `firstFrameReady()` and `gameReady()`; `ads?.requestInterstitialAd/requestRewardedAd`; `engagement?.sendScore({ value })` clamped `>= 0`; `game.saveData/loadData` gated on `IN_PLAYABLES_ENV` with `localStorage` fallback).

### Verified Portal Bundle Outputs & Invariants
Verified post-Wave 1–2 outputs (`npm run build:*`, 11 files per portal dir):
- `dist/poki`: `837,101 B` (`817.48 KiB`) uncompressed | `246,974 B` (`241.19 KiB`) gzipped (Poki limit `< 5–8 MB`).
- `dist/crazygames`: `837,643 B` (`818.01 KiB`) uncompressed | `247,119 B` (`241.33 KiB`) gzipped (CrazyGames limit `<= 50 MB`).
- `dist/youtube`: `837,325 B` (`817.70 KiB`) uncompressed | `247,084 B` (`241.29 KiB`) gzipped (YouTube Playables limit `< 15 MiB`).
- **Invariants**:
  - All portal `index.html` files load their respective SDK `<script>` at `L4` (`head-prepend`) before `./assets/index-*.js` and `./assets/index-*.css`.
  - All asset paths use relative `./assets/...` (`base: './'`).
  - Zero external font/image/audio URLs (`@font-face`, `fonts.googleapis`, `url(http...)` absent from built `.js`/`.css`).

---

## 4. Coordinate System & Rendering Layer Stack (Layers 0–5)

### Viewport & Stage Hierarchy
- **`ViewportManager` (`src/core/ViewportManager.ts`)**: Fits a fixed `WORLD_WIDTH = 1280` × `WORLD_HEIGHT = 720` logical stage into any screen size via uniform letterboxing (`scale = Math.min(screenWidth / 1280, screenHeight / 720)`), clamping dimensions `>= 1` px (`Math.max(1, Math.floor(...))`) to guard against `0x0` WebView startup states.
- **`GameApp` Stage Graph (`this.app.stage`)**:
  1. `deskScene.screenBackdrop` (full-viewport screen space behind `worldRoot`)
  2. `worldRoot` (scaled & centered to `1280x720` logical space):
     1. `stagePlayLayer` (receives camera impact shake):
        - `deskScene.worldProps` (**Layer 0**)
        - `bookRenderer.root` (**Layers 1–2**)
        - `tutorialHint.root`
        - `sharpenerRenderer.root` (**Layer 3**)
        - `handRenderer.root` (**Layer 4**)
        - `pageTurnOverlay.root` (**Layer 4/5 transition**)
     2. `stageTapCatcher` (`1280x720` invisible Pixi hit-area catching tap-to-retry / tap-to-advance)
     3. `hudOverlay.root` (**Layer 5**)
     4. `overlayLayer` (`floatingCallout` and `statusStampContainer` stamp)
     5. `indexOverlay.root` (modal TOC)
     6. `reportCardOverlay.root` (modal end-of-book report card)

### Layer Breakdown

1. **Layer 0 — `DeskSceneRenderer` (`src/render/DeskSceneRenderer.ts`)**:
   - `resizeBackdrop(w, h)`: Draws charcoal-slate desk (`0x262a32`), horizontal wood plank seams (`0x1c1f26`) with grain highlights (`0x313640`), top-right warm radial lamp glow (`0xfff2c7` -> `0xffd788`), cool-amber left fill, and 4-edge vignette (`0x12151b`).
   - `worldProps`: High-DPI Canvas2D circular dark-metallic top-left desk lamp base (`leftLampBaseTex` via `Texture.from(canvas)`, outside `BOOK_BOUNDS.x = 120`); top-right study-lamp dome (`(1145, 16)`, `rotation = -0.42`) casting smooth Canvas2D radial/conic light gradients; two wooden pencils on the left (`(56, 544)` and `(76, 520)`); and a shaded spiral notepad + tilted blue pen at `(1224, 558)` strictly below `y = 360`.

2. **Layers 1–2 — `BookRenderer` (`src/render/BookRenderer.ts`) & `StoryIllustrationRenderer` (`src/render/StoryIllustrationRenderer.ts`)**:
   - **`BookRenderer.root` internal z-order (10 children)**: `coverLayer` → `pagesLayer` → `markingsLayer` → `textLayer` → `diagramsLayer` → `textHighlightGfx` → `illustrationRenderer.root` → `propsLayer` → `paperclipGfx` → `knockablesLayer`.
   - **Tilted 3/4 Keystone Hardcover & Curved Spread (`setBookPerspective`)**: Driven by `BookPerspective.projectPoint(...)` sampled across `BOOK_BOUNDS` (`20` steps per page) and `surfaceModel.getSideThickness()`. Renders deep desk shadow (`0x0b0d12`), teal cloth hardcover (`0x2c6b82` / `0x1c4657`) with spine notches, multi-leaf curved cream page stacks hugging the `+20px` spine dip and `-10px` arch crest, spread clip mask (`paperGrainTexture`, smooth Canvas2D `archShadingTexture` destroyed via `.destroy(true)` on redraw, and sunlit right-page `pageLampTexture`), and curved stitched spine crease.
   - **Curved Crimson `FOOTER AREA` Neon Rail**: Multi-pass soft glow strokes (`width: 24/13/6`, `0xdc2626`/`0xef4444`) and bright core (`width: 2.6`) + hot filament (`width: 1.2`, `0xffe4e6` across `184..1096`) sampled along the exact projected `FOOTER_LAUNCH_Y = 596` curve so the glow follows the `+20px` spine dip cleanly, with bold crisp white `FOOTER AREA` text rotated by `BOOK_TILT_RAD`.
   - **Borderless Prose, Diagrams & Props**: `redrawTextBlocks` projects `4–5` line serif prose (`wordWrap: true`, rotated by `proj.slopeAngleRad * 0.45`) directly onto sunlit parchment (no rectangular boxes); `highlightTextBlock(id)` flashes a projected red polygon on penalty. `diagramsLayer` (`redrawDiagrams`) renders borderless ink/watercolor educational schematics (`BookDiagramSpec` across `15` `BookDiagramKind`s) directly on parchment. `drawThemeMarkings` projects `'ruled'`, `'lab'`, `'grid'`, `'storybook'`, and `'sketch'` rulings; static obstacles, bobbing brass `renderPaperclip`, and leak-free `renderKnockables` (`destroy({ children: true })`) all project through `BookPerspective`.
   - **`StoryIllustrationRenderer`**: Clears `artLayer` (`destroy({ children: true })`) and destroys prior `Texture` instances (`tex.destroy(true)`). Renders variant-aware `2x` offscreen Canvas2D painterly textures (`Texture.from(canvas)`) across all 8 primary plates and 9 secondary inset vignettes with soft feathered `alpha = 0` edges, subtle italic `spec.caption` labels, and zero idle borders. Positions/scales each sprite via `perspective.projectPoint(spec.x, spec.y)` (`rotation = proj.slopeAngleRad * 0.45`) and projects `updateFeedback` emerald/gold hover/proximity (`> 0.45`) frames to match.

3. **Layer 3 — `SharpenerRenderer` (`src/render/SharpenerRenderer.ts`)**:
   - Child order: `trailLayer` → `shadowSprite` → `bodyContainer` (**zero yellow dotted halo**; `setLaunchHaloVisible` retained only as an empty no-op).
   - `42x62` (`VISUAL_W = 42, VISUAL_H = 62`) `3x` high-DPI offscreen Canvas2D **vertical portrait** sprite centered on the `32x48` physics body: extruded amber 3D bevels (`#d48d0e -> #935504 -> #683802`), glossy top face (`#ffe978 -> #f6bd21 -> #d88c0c`), concave side finger grips, vertical recessed brushed steel blade channel (`#f3f7fb -> #8e98a6`) + dark cutting slit + countersunk slotted screw, and shaded circular pencil-entry bore at `+Y`.
   - `update(state, dtMs)` projects position, scale (`proj.scaleX` / `proj.scaleY`), tilt (`state.angle + BOOK_TILT_RAD`), directional contact shadow, `emitStrikeBurst`, and paper dust (`state.speed > 3.2`) via `BookPerspective`.

4. **Layer 4 — `HandRenderer` (`src/render/HandRenderer.ts`) & `PageTurnOverlay` (`src/render/PageTurnOverlay.ts`)**:
   - **`HandRenderer`**: Child order `guideGfx` → `rippleGfx` → `shadowRig` → `handRig` → `gaugeBadge`.
     - Full ergonomic bottom-right `2x` Canvas2D right hand (`WRIST_NATURAL_ANGLE = -1.92`, `scale: 1.06`, `offsetBack = 62 + tension * 15` / `68 - releasePos * 14`, biased wrist slant): warm subsurface palm/thenar shading, tucked lower fingers, counter-bracing thumb + nail, relaxed cradle poise during `'reposition'`, and a **3-segment articulated Index Finger (`MCP -> PIP -> DIP`)** driven by **`FlickFingerPhysics`** (second-order spring-damper solver: pull tension `omega = 26, zeta = 0.88`, `contactLiftPx` shadow lift; release whip & harmonic recoil `omega = 34, zeta = 0.42`, retracting over `450ms`).
     - **Curved Segmented Force & Angle Gauge**: Projected via `BookPerspective`, with every `.arc()` routed through `strokeArc()` (`.moveTo()` first). Centered at `gaugeCx = clamp(sx, 140, 1140)`, `gaugeCy = max(175, sy - 72)` (`arcRadius = 104`, `bandWidth = 22`, spanning `-0.82*PI` to `-0.18*PI`) with dark chocolate-charcoal housing (`#241c14`), gradient sweep (`#e85226 -> #f5a623 -> #4ade58`), radial ticks, sculpted 3D bright green chevron (`#68ff4d`), and nested `134x48` dark pill (`0x1f2421`, `alpha: 0.94`, `0xd9b15f` border) showing Force tier and signed `Angle: X°` (`[-180, 180]`, matching `FlickController`).
   - **`PageTurnOverlay`**: `520ms` cubic ease-in-out turning leaf sweeping `theta` `0 -> PI` across `BOOK_BOUNDS`, with `setBookPerspective(p)` projecting turning-leaf corners, cast shadow, and spine-fold curl bar onto the tilted curved spread; calls `onMidpoint()` at `t >= 0.5` and `onComplete()` at `rawT >= 1`.

5. **Layer 5 — UI & Modals (`src/ui/*`)**:
   - **`HudOverlay`**:
     - *Top-Left*: 2x Canvas2D gradient `Sharpner` (`#ffe675 -> #ffd147 -> #f59e0b`) / `Flick` (`#a6e1ff -> #6ec6ff -> #2596be`) emblem (`Texture.from(canvas)`) beside a frosted glass card (`(130, 14)`, `196x46`, `0x181c23` `alpha: 0.88`, top specular sheen) displaying `Level X / Y` and `Points: X,XXX`.
     - *Top-Center*: Low-profile translucent dark glass utility bar (`(430, 14)`, `390x30`, `alpha: 0.72`) with `Index | Prev | Next | SFX On/Off | Reset` buttons (`e.stopPropagation()`).
     - *Top-Right Vertical Stack* (`x=1100`, `156x34` beveled glass pills at `y=14, 54, 94, 134`): `Lives: X` + 2x Canvas2D glossy red heart (`heartFilledTex`/`heartEmptyTex`); `Coin: X` + 2x Canvas2D gold coin; `Speed Boost` + 2x Canvas2D lightning bolt (`onToggleSpeedBoost`); `Force 2X` (`onToggleForce2x`). Active boosts render emerald fill (`0x1b4332`), `0x4ade80` border (`width: 2`), and `[ON]` suffix cleanly within `156px`.
     - *Bottom Strip*: Borderless over dark desk (`promptText` at `(640, 676)` in `0xf7d046`, crisp white `telemetryText` at `(640, 702)`, right-aligned `Streak: X` at `(1256, 676)` above `Time Left: M:SS` at `(1256, 702)` turning `0xff5a47` vermilion at `<= 10s`).
   - **`TutorialHint`**: Shown on Level 1 (`showAt(310, 596)`). Label `"DRAG SHARPENER OR PULL BACK & RELEASE"` sits at local `(0, -48)` above the sharpener/halo with an `1800ms` pull-back loop; dismissed permanently on first reposition, aim `power > 0.05`, or flick.
   - **`IndexOverlay`**: Modal two-page Table of Contents (`BOOK_BOUNDS`, scrim `0x1a120d` `alpha: 0.58`) showing `PTS | COINS | STARS/24 | STREAK` and 8 clickable chapter rows (`ACTIVE`/`REPLAY`/`OPEN`, 3 stars, brass clip icon).
   - **`ReportCardOverlay`**: Modal `530x376` ruled `"NOTEBOOK REPORT CARD"` centered at `(640, 360)` computing `FINAL GRADE` (`A+` at `>= 0.92` stars & all clips, `A` at `>= 0.8`, `B+` at `>= 0.65`, else `PASS`), displaying summary stats with `"REPLAY FROM CH. 1"` and `"OPEN INDEX"` buttons.

---

## 5. Core Game Loop, State Machine & Scoring

### `GameApp` State Machine (`src/core/GameApp.ts`)
- **Constants**: `MAX_LIVES = 3`, `STARTER_COINS = 150`, `SAVE_KEY = 'sharpner_v2_progress_v1'`.
- **States**: `roundState: 'aiming' | 'sliding' | 'won' | 'lost' | 'turning'`.
- **Transitions**:
  - `'aiming'` physics freeze: `update(dtMs)` skips `this.physics.step(dtMs)` while `roundState !== 'sliding' || Boolean(this.pendingFlickImpulse)` and feeds `getIdleSharpenerState()` (`isMoving: false`) to `sharpenerRenderer.update()` so repositioning near the spine (`x = 620`) never drifts on slope gravity and keeps the yellow dashed halo visible.
  - `'aiming' -> 'sliding'`: `onFlick` deducts active boost coins (`SPEED_BOOST_COST = 50` -> `frictionScale = 0.72`; `FORCE_2X_COST = 75` -> `forceMultiplier = 2.0`), persists progress, disables `FlickController`, triggers `HandRenderer.triggerSnapFlick`, and queues `pendingFlickImpulse` (`delayMs: 48`).
  - `'sliding' -> 'won'`: When `!state.isMoving` and `evaluateLanding` returns `'illustration'`, increments `streak`, adds `outcome.points + Math.round((timeLeftMs / 1000) * 4)` points, awards `outcome.coins`, computes stars (`3` if `livesLeft >= 3`, `2` if `2`, `1` if `1`), updates `bestStarsByLevel`, `bestStreak`, `highestLevelIndex`, calls `platform.sendScore`, increments `clearsSinceAd`, and schedules `autoAdvanceTimerMs = 980`.
  - `'sliding' -> 'aiming' | 'lost'`: Any non-illustration stop decrements `livesLeft` and resets `streak = 0`. A `'text'` hit deducts `TEXT_PENALTY_POINTS = 150` (clamped `>= 0`) and highlights the text block. If `livesLeft > 0`, returns sharpener to `(lastLaunchX, FOOTER_LAUNCH_Y)` in `'aiming'`; if `0`, enters `'lost'`.
  - `'aiming' | 'sliding' -> 'lost'`: `timeLeftMs <= 0` resets `streak = 0`, calls `refreshHud()`, shows `"TIME'S UP!"`, and enters `'lost'`.
  - `'won' -> 'turning' -> 'aiming' | 'won'`: `advanceToNextPage()` -> `runAdvanceFlow()` triggers `platform.showInterstitial()` every `3` clears (`clearsSinceAd >= 3`). On final Level 8 (`levelIndex >= 7`), sets `reportCardWasOpen = true` and opens `ReportCardOverlay`; otherwise plays `PageTurnOverlay.play` (`loadLevel` at midpoint, `'aiming'` on complete).
  - Closing overlays via `closeOverlaysAndResumeAim()` calls `resetCurrentAttempt()` if `reportCardWasOpen` was true, preventing Level-8 soft-locks.

### Collectibles, Persistence & Controls
- **Brass Paperclip Bonus**: Touching a level's paperclip (`clipDist <= 26`, not OOB) immediately pushes `level.id` into `progress.collectedClips`, grants `+25` coins, persists, and guards against repeat farming across `R` resets.
- **Persistence (`SavedProgress`)**: Stored as JSON under `SAVE_KEY = 'sharpner_v2_progress_v1'` (`highestLevelIndex`, `bestStarsByLevel`, `collectedClips`, `bestStreak`, `totalPoints`, `coins`).
- **Inputs**:
  - Canvas pointer (`FlickController` with `unproject: (wx, wy) => this.perspective.unprojectPoint(wx, wy)` applied in `toWorld(ev)` so tilted/curved screen drags track 1:1 in canonical space + `stageTapCatcher` for tap-to-retry on `'lost'` or tap-to-advance on `'won'`). `tutorialHint.showAt(...)` and `floatingCallout` coordinates project via `perspective.projectPoint(...)`.
  - Keyboard: `R` resets attempt, `Space` retries when `'lost'`, `I` / `Escape` toggles `IndexOverlay` (ignored while `'turning'`).

---

## 6. Physics, Surface Model & Input Math

### `BookSurfaceModel` (`src/physics/BookSurfaceModel.ts`)
- **Geometry Constants**: `BOOK_BOUNDS = { x: 120, y: 66, width: 1040, height: 588, spineX: 640, rightEdge: 1160, bottomEdge: 654 }`, `FOOTER_LAUNCH_Y = 596`, `FOOTER_RAIL_MARGIN_X = 64`, `FOOTER_RAIL_MIN_X = 184`, `FOOTER_RAIL_MAX_X = 1096`.
- **Page Thickness & Height**: `pageProgress` is clamped to `[0.05, 0.95]`. `getSideThickness()` computes `left = 0.25 + 0.75 * p`, `right = 0.25 + 0.75 * (1 - p)`. `computeHeight(x, y)` models gutter rise and outer droop via `archProfile = max(0, (1 - exp(-u * 6.2)) - 0.16 * u^2.2)` scaled by `(0.45 + 0.85 * stackWeight) * (1 - 0.05 * ny^2)`.
- **Surface Sampling**: `sampleSurface(x, y)` uses finite difference (`eps = 2`, scaled by `115`) for `slopeX` and `slopeY`, detects `inSpineValley = |x - 640| < 18`, and returns `friction = 0.032 + spineDrag` (`0.012 * (1 - dist / 18)` inside valley).

### `BookPerspective` (`src/physics/BookPerspective.ts`)
- **Exports**: `BOOK_TILT_RAD = -0.022` (~ `-1.26°` desk rest tilt), interface `ProjectedBookPoint` (`x`, `y`, `scaleX`, `scaleY`, `spineDipY`, `slopeAngleRad`), and class `BookPerspective`.
- **Curvature & Foreshortening**:
  - `getPageCurveOffsetY(bx, by)`: Models `+20px` downward V/U-dip at the central spine (`20 * exp(-u * 6.0)`), `-10px` upward mid-page arch crest (`archBell` modulated by `surfaceModel.getSideThickness()`), and `+2px` outer-edge return (`2 * u^3`).
  - `projectPoint(bx, by, elevation = 0)`: Applies 3/4 trapezoidal keystone foreshortening (`scaleX = 0.90 + 0.15 * ny`, `scaleY = 0.92 + 0.10 * ny`, quadratic `perspY`), adds `spineDipY - elevation * 8`, rotates around `(640, 368)` by `BOOK_TILT_RAD`, and computes finite-difference local paper slope `slopeAngleRad` (clamped `[-0.14, 0.14]`).
  - `unprojectPoint(vx, vy)`: Inverts `-BOOK_TILT_RAD` around `(640, 368)` and solves 6 fixed-point/quadratic inverse iterations for canonical `(bx, by)` (`< 0.05px` error across `BOOK_BOUNDS` and `FOOTER_LAUNCH_Y`).

### `SharpenerPhysicsWorld` (`src/physics/SharpenerBody.ts`)
- **Simulation**: **Vertical portrait** `SHARPENER_SIZE = { width: 32, height: 48 }` (`density: 0.00176` preserving `~2.70` mass), Matter.js `gravity: 0`, `positionIterations: 12`, `velocityIterations: 10` (prevents `Force 2X` `2.0x` tunneling through 22px rulers), `FIXED_DT_MS = 1000 / 120`, `MAX_FRAME_DT_MS = 50`.
- **Forces & Friction**: `SLOPE_GRAVITY_STRENGTH = 0.00058`, `COULOMB_PAPER_DECEL = 0.0115`, `STOP_SPEED_THRESHOLD = 0.055`, `STOP_ANGULAR_THRESHOLD = 0.003`.
  - Flick impulse: `clampedPower = clamp(power, 0.05, 1)`, `shapedPower = 0.34 * p + 0.66 * p^1.2`, `maxImpulse = 0.45`, `impulseMag = shapedPower * 0.45 * forceMult`, applied off-center at `leverArm = clamp(spinBias, -1, 1) * 10`.
  - Vertical-oriented anisotropic paper drag (`lengthAxis = (-sinA, cosA)`, `broadAxis = (cosA, sinA)`): `1 + 0.18 * (|vSide| / speed)` combined with viscous damping (`1 - 0.0045 * patchMult * activeFrictionScale`) and angular damping (`1 - 0.028 * patchMult`).
- **OOB Fall Latch**: Entering `sample.outOfBounds` latches `outOfBoundsFlag = true`, `isMovingFlag = true`, and `lastSurface.outOfBounds = true`, advancing `fallProgress` over `420ms` (`vy = vy * 0.96 + 0.14`) until `fallProgress >= 1` stops the body (prevents top-edge overshoots from re-entering play).

### `FlickController` (`src/input/FlickController.ts`)
- **Thresholds**: `MIN_DRAG_PX = 14`, `MAX_DRAG_PX = 175`, `MIN_FIRE_POWER = 0.07`, `SHARPENER_GRAB_RADIUS = 44`, `MODE_DECIDE_PX = 14`.
- **Dual-Mode Disambiguation**: Touching within `44px` of the sharpener while within `18px` of `FOOTER_LAUNCH_Y` enters `'pending'`. Moving `>= 14px` while both anchor and current Y stay within `FOOTER_LAUNCH_Y ± 22` and `|dx| > |dy| * 1.35` commits `'reposition'` (clamped to `[184, 1096]`); otherwise transitions to `'aim'`.
- **Aim Math**:
  - `angle = Math.atan2(anchorWorld.y - current.y, anchorWorld.x - current.x)`
  - `angleDeg` normalized to `[-180, 180]`
  - `power = Math.pow(clamp((dist - 14) / (175 - 14), 0, 1), 1.12)`
  - `forceTier`: `'High Force'` (`> 0.72`), `'Med Force'` (`> 0.36`), else `'Low Force'`
  - `velocityMps = Math.round(power * 52 * forceMultiplier)`
  - `spinBias`: `0` if `anchorDist > 60`; otherwise `clamp((toAnchorX * sin(angle) - toAnchorY * cos(angle)) / 180, -0.45, 0.45)`

### `LandingEvaluator` (`src/levels/LandingEvaluator.ts`)
- **Evaluation Precedence**: `out_of_bounds` > `illustration` (`ILLUSTRATION_FORGIVENESS_PX = 6`, bullseye within `0.22 * min(width, height)` awarding `Math.round(points * 1.5)`) > `text` (`TEXT_INSET_PX = 2`, `TEXT_PENALTY_POINTS = 150`) > `blank` (`NEAR_MISS_THRESHOLD_PX = 34` via `distanceToIllustrationEdge`).

---

## 7. Procedural Audio (`src/audio/SoundEngine.ts`)

`SoundEngine` synthesizes all sound effects at runtime using Web Audio API oscillators and a cached 1-second white-noise `AudioBuffer` (`buildNoiseBuffer`), gated by `canPlay()` (requires `!isMuted()` — checking both `platformAudioEnabled` and `userMuted` — plus `'running'` `AudioContext` state after `unlock()`).

| Method | Synthesis Profile | Trigger |
| :--- | :--- | :--- |
| `playFlickSnap(power)` | Triangle `220 + 140 * power -> 68 Hz` + `1900 Hz` bandpass noise (`Q = 1.1`) | Finger snap launch |
| `playCollision(kind, impactSpeed)` | `'eraser'`: sine `160 -> 92 Hz`; `'ruler' \| 'pencil'`: triangle `520 -> 185 Hz`; `'cube'`: sine `740 -> 340 Hz` | Matter.js impact |
| `playPaperclipPickup()` | Sine `1180 -> 1580 Hz` | Collecting brass paperclip |
| `playStamp(win)` | Sine thud (`170/125 -> 52 Hz`) + C5/E5/G5 `[523.25, 659.25, 783.99]` triangle arpeggio on win | Level win / out-of-lives / time-up |
| `playNearMiss()` | `0.16s` bandpass noise at `1300 Hz` | Blank stop within `34px` of target |
| `playPageTurn()` | `0.26s` bandpass noise at `950 Hz` | Page-turn transition |
| `playTextPenalty()` | Sawtooth `155 -> 78 Hz` | Landing on a `TextBlockSpec` |
| `playBoostActivate()` | Triangle `587.33 -> 880 Hz` | Toggling `Speed Boost` or `Force 2X` |
| `playCoinClink()` | Sine `1320 -> 1760 Hz` | Earning win coins |
| `playTimerTick()` | `0.035s` sine at `920 Hz` | Countdown tick when `1..10s` left |

---

## 8. Level Data Architecture (`BOOK_LEVELS`)

Defined in `src/levels/levels.ts` using types from `src/levels/types.ts`. All levels start on `FOOTER_LAUNCH_Y` (`y = 596`), feature 4–5 line printed prose columns (`<= 44` chars/line), 2–3 vignette `illustrations[]` (`variant`-dispatched), and 1–3 educational `diagrams[]` (`BookDiagramSpec` across `15` `BookDiagramKind`s). Invariants enforce zero AABB overlap between text blocks, illustrations, and diagrams, and zero SAT oriented-box overlap between rulers/erasers and text blocks.

| Ch | Title (`subjectTitle`) | Theme | `pageProgress` | Illustration (`kind`) | Points / Coins | `parTimeSeconds` | Obstacles & Hazards | Paperclip |
| :---: | :--- | :--- | :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | `CH. 1  \|  SUNNY MEADOW` | `storybook` | `0.14` | `cat` | `600` / `35` | `108` | 0 obstacles; 3 text blocks | — |
| **2** | `CH. 2  \|  PAPER GLIDER` | `storybook` | `0.24` | `glider` | `750` / `40` | `105` | 2 erasers; 3 text blocks | `(655, 280)` |
| **3** | `CH. 3  \|  TRUE NORTH` | `grid` | `0.34` | `compass` | `900` / `45` | `100` | 1 eraser, 2 rulers; 2 text blocks | `(560, 315)` |
| **4** | `CH. 4  \|  STICKY TAPE TRAP` | `storybook` | `0.48` | `owl` | `1000` / `50` | `98` | 2 erasers, 1 tape (`3.0x`); 3 text blocks | `(640, 355)` |
| **5** | `CH. 5  \|  ATOMIC LAB` | `lab` | `0.56` | `atom` | `1150` / `55` | `95` | 2 rulers, 4 knockables (1 pencil, 3 cubes); 3 text blocks | `(770, 355)` |
| **6** | `CH. 6  \|  DOUBLE RICOCHET` | `sketch` | `0.68` | `rocket` | `1250` / `60` | `95` | 2 erasers, 1 ruler, 1 cube; 2 text blocks | `(645, 175)` |
| **7** | `CH. 7  \|  LATE-BOOK SLOPE` | `grid` | `0.80` | `crown` | `1400` / `70` | `90` | 2 erasers, 2 rulers, 1 tape (`2.4x`), 1 pencil; 2 text blocks | `(695, 290)` |
| **8** | `CH. 8  \|  FINAL EXAM` | `lab` | `0.88` | `trophy` | `1600` / `100` | `90` | 2 erasers, 2 rulers, 1 tape (`2.8x`), 3 knockables (1 pencil, 2 cubes); 3 text blocks | `(495, 250)` |

---

## 9. Testing & Verification

### Automated Unit Suite (`tests/v2-logic.test.ts`)
Executed via `npm test` (`node --experimental-strip-types --test tests/v2-logic.test.ts`), using `node:module` `registerHooks` to resolve extensionless TypeScript imports and wrap `matter-js`:
- **Total**: **5 suites, 31 tests** (all 31 passing):
  1. **Suite 1 (9 tests)**: `BOOK_LEVELS.length === 8` plus per-level `isInsideIllustration`, `isInsideTextBlock`, 1.5x bullseye vs 1x outer hit, `-150` text penalty, `<= 34px` vs `35px` near-miss, far blank, and OOB precedence.
  2. **Suite 2 (8 tests)**: Per-level geometry invariants — `startPos` on `FOOTER_LAUNCH_Y` inside rail, illustrations/text/diagrams within `BOOK_BOUNDS` and `bottom <= FOOTER_LAUNCH_Y - 26`, text lines `<= 44` chars, zero AABB overlap across text/illustrations/diagrams, and zero SAT oriented-box overlap between rulers/erasers and text blocks.
  3. **Suite 3 (4 tests)**: `BookSurfaceModel.getSideThickness()`, `[0.05, 0.95]` clamping, opposing `slopeX` signs left vs right, `inSpineValley` (`< 18px`) + spine friction, and `outOfBounds` boundary checks.
  4. **Suite 4 (2 tests)**: `BookPerspective` (`BOOK_TILT_RAD === -0.022`, `< 0.5px` `projectPoint`/`unprojectPoint` round-trip across `BOOK_BOUNDS` & `FOOTER_LAUNCH_Y`, spine dip `>` mid-page arch, keystone `scaleX` bottom `>` top).
  5. **Suite 5 (8 tests)**: Vertical portrait `SHARPENER_SIZE` (`32x48`), `applyFingerFlick` right-page crossing, `Force 2X` (`1.45` & `2.0`), `Speed Boost` (`0.72`), `setSharpenerPositionOnFooter` clamping, top-edge OOB latch during fall re-entry, `Force 2X` (`2.0x`) 100%-power non-tunneling vs 22px ruler, and `startPos` / footer-rail reachability across all 8 levels.

### Verification Commands & Contributor Invariants
- **Commands**: `npm test`, `npm run typecheck` (`tsc --noEmit`), `npm run build`, `npm run build:poki`, `npm run build:crazygames`, `npm run build:youtube`.
- **Critical Invariants**:
  - Always precede every PixiJS v8 `Graphics.arc(...)` call with `.moveTo(...)` to prevent stray connecting strokes.
  - Destroy removed dynamic child containers (`destroy({ children: true })`) and temporary Canvas2D `Texture` instances (`tex.destroy(true)`) on level rebuilds (`renderKnockables`, `rebuildRows`, `setIllustrations`, `redrawBook`).
  - Keep **zero yellow dotted circle / halo** on the sharpener (`SharpenerRenderer` uses contact shadow + sheen only) and preserve vertical portrait proportions (`SHARPENER_SIZE` `32x48`, `VISUAL_W = 42, VISUAL_H = 62`).
  - Keep all assets/fonts procedural with relative `./` Vite paths and zero external URLs or fake OS/device chrome.
  - Keep `positionIterations: 12` and `velocityIterations: 10` in `SharpenerBody.ts` so `Force 2X` never tunnels through 22px wooden rulers.
