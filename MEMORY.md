# Sharpner Flick V2 — Project Memory & Decision Log

> Durable cross-session record of project identity, locked user decisions, chronological evolution (V1 Phases 1–5 -> V2 Stages 1–5 -> UI Parity), resolved bugs, non-negotiable invariants, and verification baselines.
> For live code architecture, see [ARCHITECTURE.md](file:///v:/VS%20PROJECTS/Sharpner%20Game/ARCHITECTURE.md).
> For mandatory project rules and GitHub sync protocol, see [rules.md](file:///v:/VS%20PROJECTS/Sharpner%20Game/rules.md).

---

## 1. Project Identity & Core Vision

- **Project**: **Sharpner Flick** (`sharpner-game` v`0.1.0` in [package.json](file:///v:/VS%20PROJECTS/Sharpner%20Game/package.json)) — **V2 Cozy Storybook Desk** edition.
- **Core Premise**: A tactile **2D top-down school-notebook simulation** with **2.5D/3D-style visual and physical illusions**, where players slide and finger-flick a chunky yellow pencil sharpener across an open, dynamically curved two-page storybook to land on illustrated targets while avoiding printed text paragraphs and navigating physical stationery obstacles.
- **Target Platforms**: Single TypeScript codebase (`1280x720` letterboxed logical world) shipping cleanly to **Web** (`dist/web`), **Poki** (`dist/poki`), **CrazyGames** (`dist/crazygames`), and **YouTube Playables** (`dist/youtube`).
- **Aesthetic & Engineering Principles**:
  - **Zero external runtime assets**: 100% procedural PixiJS v8 vector artwork and procedural Web Audio API sound synthesis (`0` external font/image/audio URLs).
  - **Physical & tactile craft**: Realistic open-book spine valley and page-stack curvature (`BookSurfaceModel`), anisotropic paper drag and off-center spin torque (`SharpenerBody`), articulated human hand rig (`HandRenderer`), and warm study-lamp desktop atmosphere (`DeskSceneRenderer`).

---

## 2. Locked User & Design Decisions

These product and UX decisions were explicitly locked across V1 planning, V2 design review, and UI parity review:

1. **2D Top-Down with 2.5D/3D Illusions**: Built on **PixiJS v8** + **Matter.js** (`1280x720` logical world scaled uniformly by `ViewportManager`), using 3D-beveled sharpener geometry, dynamic elevation shadows, study-lamp light cones, curved page-stack edges, and a 2.5D cubic-eased page-turn overlay rather than heavy 3D meshes.
2. **Open 2-Page Spread & Central Spine Physics**: Every chapter spans the full open book (`BOOK_BOUNDS`: `x=120..1160`, `y=66..654`, `spineX=640`). Left and right stack thicknesses shift with `pageProgress` (`0.05..0.95`), creating opposing downhill slopes toward the central spine crease valley (`|x - 640| < 18`).
3. **V2 Arcade Mode (Option B)**:
   - `MAX_LIVES = 3` per level attempt + per-level countdown timer (`parTimeSeconds`, `108s` on Ch. 1 down to `90s` on Ch. 7–8).
   - Missing an illustration (landing on blank paper), falling off the book (`outOfBounds`), or stopping on text costs **1 Life** and resets `streak = 0`. Reaching `0` lives or `0:00` triggers `'lost'` retry state.
4. **"Avoid Text" Penalty (Option A)**:
   - Stopping on a `TextBlockSpec` deducts `TEXT_PENALTY_POINTS = 150` (clamped `>= 0`), costs **1 Life**, highlights the struck paragraph in red (`BookRenderer.highlightTextBlock`), plays a buzz (`SoundEngine.playTextPenalty`), and displays `` `HIT TEXT! -1 LIFE (-${outcome.penaltyPoints} PTS)` `` in `GameApp.ts`.
5. **Footer Launch Line ("Drag & Position!")**:
   - Bottom launch rail at `FOOTER_LAUNCH_Y = 596`, `FOOTER_RAIL_MIN_X = 184`, `FOOTER_RAIL_MAX_X = 1096` (`FOOTER_RAIL_MARGIN_X = 64`).
   - Dragging horizontally along the rail near the sharpener repositions the launch X lane; pulling away cocks the articulated index finger and renders live curved Force/Angle and Velocity telemetry.
6. **Portal-Compliant Chrome Exclusion**:
   - Excluded fake mobile device bezel, clock (`10:09 AM`), signal/LTE bars, and hardcoded `Player ID: AlexG` seen in the reference mockup (`media_1796815321223_346bc755.jpg`) to satisfy Poki, CrazyGames, and YouTube Playables certification rules.
7. **Compact Top-Center Utility Bar**:
   - Placed `[ Index | Prev | Next | SFX | Reset ]` in a muted top-center frosted bar (`x=430..820, y=14..44`) above the spine so top-left (`Sharpner Flick` emblem + `Level / Points` card) and top-right (`Lives`, `Coin`, `Speed Boost`, `Force 2X` stacked pills) match the reference layout cleanly.
8. **Borderless Idle Illustrations**:
   - Removed idle red dashed bounding boxes and debug `(+600 pts)` labels from storybook pages. Illustrations sit naturally on parchment and display a pulsing gold/emerald highlight frame only on proximity (`proximity > 0.45`) or hover (`isHovering`).
9. **Starter Economy & Power-Ups**:
   - `STARTER_COINS = 150`; `SPEED_BOOST_COST = 50` (`frictionScale = 0.72` for lower slide friction); `FORCE_2X_COST = 75` (`forceMultiplier = 2.0` impulse); brass paperclip bonus `+25` coins; illustration clear rewards (`35..100` coins + time bonus `round((timeLeftMs / 1000) * 4)` points; bullseye `1.5x` points).

---

## 3. Complete Chronological Change Log (Begin -> Now)

### V1 Foundation (Phases 1–5 — `game_plan.md`)
- **Phase 1 — Core Architecture & Scaffold**: Set up Vite 6, TypeScript (`strict: true`), PixiJS v8, Matter.js, `ViewportManager` (`1280x720` responsive letterboxing), `PlatformBridge` interface, `WebAdapter`, and `VITE_PLATFORM` / `--mode` packaging (`web`, `poki`, `crazygames`, `youtube`).
- **Phase 2 — Flick Physics & Hand Animation**: Implemented `BookSurfaceModel` (asymmetric page-stack curvature & slope gravity), `SharpenerPhysicsWorld` (rectangular rigid body, off-center spin torque, anisotropic friction, page drop-off), `FlickController` (pointer events + speed/power curve), `SharpenerRenderer`, and `HandRenderer` (cocking/snapping hand rig + shadow).
- **Phase 3 — Book Simulation & Page Levels**: Built `BookRenderer` (hardcover, ruled/grid/lab/sketch/storybook themes, erasers, wooden rulers, tape patches, knockable pencils/chalk cubes, brass paperclips), `PageTurnOverlay` (`520ms` 2.5D trapezoid fold), and 8 starter spreads (`BOOK_LEVELS`).
- **Phase 4 — UI Polish & Procedural Audio**: Built `IndexOverlay` ("Table of Contents"), `ReportCardOverlay`, `TutorialHint` (Level 1), and zero-asset `SoundEngine` (Web Audio API `AudioContext` + 1-second noise buffer + synthesized flick, bounce, pickup, win, and page-turn SFX).
- **Phase 5 — Portal Packaging & QA**: Implemented `PokiAdapter`, `CrazyGamesAdapter`, and `YouTubeAdapter`; verified `< 2 MB` bundle budgets, SDK `<script>` injection order, Incognito `try/catch` storage, ad-blocker fallbacks, and `0x0` WebView startup safety.

### V2 Arcade Overhaul (Stages 1–5 — `v2_implementation_plan.md`)
- **Stage 1 — Desk Atmosphere, V2 Schemas & Storybook Spreads**:
  - Added `src/render/DeskSceneRenderer.ts` (desk planks, study-lamp glow, decorative pencils, spiral notepad & pen outside `BOOK_BOUNDS`).
  - Added `FOOTER_LAUNCH_Y`, `FOOTER_RAIL_MARGIN_X`, `FOOTER_RAIL_MIN_X`, `FOOTER_RAIL_MAX_X` to `src/physics/BookSurfaceModel.ts`.
  - Upgraded `src/levels/types.ts` and `src/levels/levels.ts` to 8 illustrated storybook chapters (`TextBlockSpec`, `IllustrationTargetSpec`, `parTimeSeconds`, `rewardCoins`, `>= 20px` clearances).
- **Stage 2 — Storybook Illustrations, Yellow Sharpener & Force/Angle Gauge**:
  - Added `src/render/StoryIllustrationRenderer.ts` with 8 full-color vector artworks (`cat`, `glider`, `compass`, `owl`, `atom`, `rocket`, `crown`, `trophy`).
  - Updated `BookRenderer.ts`, `SharpenerRenderer.ts` (golden-yellow school sharpener + halo), and `HandRenderer.ts` (curved segmented Force & Angle gauge with `.moveTo()` before `.arc()`).
- **Stage 3 — Footer Drag-Position, Text-Hazard Evaluator & Boost Physics**:
  - Added dual-mode Footer Drag & Position vs Pull-Back Aim to `src/input/FlickController.ts`.
  - Added `forceMultiplier` (`Force 2X`) and `frictionScale` (`Speed Boost`) to `SharpenerPhysicsWorld.applyFingerFlick` in `src/physics/SharpenerBody.ts`.
  - Added deterministic `src/levels/LandingEvaluator.ts` (`out_of_bounds` > `illustration` with `6px` forgiveness & `0.22 * min(w,h)` `1.5x` bullseye > `text` `-150` penalty > `blank` with `34px` near-miss check).
- **Stage 4 — V2 Arcade HUD, Lives/Timer Loop & Audio**:
  - Added `src/ui/HudOverlay.ts`, expanded `SoundEngine.ts` (`playTextPenalty`, `playBoostActivate`, `playCoinClink`, `playTimerTick`), and wired `MAX_LIVES = 3`, countdown timer, coins/boosts, paperclip bonus, `ReportCardOverlay`, and YouTube `sendScore` in `src/core/GameApp.ts`.
- **Stage 5 — Automated Tests, Comprehensive Audit & Key Bugfixes**:
  - Added `tests/v2-logic.test.ts` (`"test": "node --experimental-strip-types --test tests/v2-logic.test.ts"` in `package.json`), initially 25 tests and expanded to **4 suites / 28 tests**.
  - **Key Bugfixes Resolved During Stage 5 Audit**:
    1. *Spine Reachability & High-Speed Tunneling (`SharpenerBody.ts`)*: Calibrated `maxImpulse` to `0.45` (fixing 100%-power shots stalling at `spineX=640`) and increased Matter.js `positionIterations: 12` / `velocityIterations: 10` so `Force 2X` (`2.0x`) never tunnels through `22px` rulers.
    2. *Top-Edge OOB Latch (`SharpenerBody.ts`)*: Changed `stepSubstep` to remain in the OOB branch whenever `this.outOfBoundsFlag || sample.outOfBounds`, preventing downward fall velocity from pushing `pos.y` back onto normal paper physics.
    3. *Dual-Mode Input & Spin (`FlickController.ts`)*: Gated `'reposition'` strictly to `FOOTER_LAUNCH_Y ± 22` and `|dx| > |dy| * 1.35`; restricted `spinBias` to `anchorDist <= 60` (`0` outside); normalized `angleDeg` to `[-180, 180]`.
    4. *Ruler/Text SAT Clearances & Wrapping (`levels.ts`, `BookRenderer.ts`)*: Moved Level 5 ruler (`y: 215 -> 232`) clear of `txt-5c` and Level 8 ruler (`y: 395 -> 355`) clear of `txt-8b`; wrapped `TextBlockSpec.lines` to `<= 44` chars and added `wordWrap: true, wordWrapWidth: block.width - 18`.
    5. *Level-8 Report Card Soft-Lock (`GameApp.ts`)*: Fixed `'turning'` state deadlock by setting `roundState = 'won'` and `reportCardWasOpen = true` when opening Level-8 Report Card, resetting cleanly in `closeOverlaysAndResumeAim()`.
    6. *Infinite Coin Farming Fix (`GameApp.ts`)*: Persisted `level.id` into `progress.collectedClips` immediately on paperclip pickup before granting `+25` coins so pressing `R` cannot farm infinite coins.
    7. *DOM Click Leak & Boost Label Mismatch (`GameApp.ts`)*: Replaced raw DOM `tapRetryHandler` on `app.canvas` with `1280x720` Pixi `stageTapCatcher` behind `hudOverlay.root` so HUD clicks never leak into retry/advance; set `Force 2X` multiplier to `2.0`.
    8. *HUD/ReportCard Overflows & GPU Memory Leaks (`HudOverlay.ts`, `ReportCardOverlay.ts`, `BookRenderer.ts`, `IndexOverlay.ts`, `TutorialHint.ts`)*: Widened HUD pills and `ReportCardOverlay` (`530x376` with `BRASS CLIPS` on its own line clear of `FINAL GRADE`); passed `{ children: true }` to `destroy()` in `BookRenderer.renderKnockables` and `IndexOverlay.rebuildRows`; removed `dtMs` jitter in `renderPaperclip`; displayed `bestStreak` in `IndexOverlay`.

### V2 UI Parity & Visual Verification (`ui_parity_plan.md`, `walkthrough.md`)
Executed via parallel layer-owning swarm and verified in `1280x720` headless Chrome (`page1-idle.png`, `page1-aiming.png`, `RUNTIME_ERRORS: []`):
- **Layer 0 (`DeskSceneRenderer.ts`)**: Deep charcoal-slate planks (`0x262a32`/`0x1c1f26`), top-right study-lamp dome (`1145, 16`) casting a multi-layer warm cone (`0xfff2c7`/`0xffd788`), left angled wooden pencils (`x=56, 76`), and bottom-right spiral notepad + blue pen (`x=1224, y=558`, strictly below `y=360`).
- **Layers 1–2 (`BookRenderer.ts`, `StoryIllustrationRenderer.ts`)**: Teal cloth hardcover (`0x2c6b82`/`0x1c4657`), curved cream page-stack leaves, masked right-page lamp glow, borderless warm-tinted text washes (`alpha: 0.24`), multi-pass glowing crimson `FOOTER AREA` rail at `FOOTER_LAUNCH_Y`, enriched `cat` meadow and chapter scenes, and borderless idle illustrations.
- **Layers 3–4 (`SharpenerRenderer.ts`, `HandRenderer.ts`)**:
  - Restyled sharpener to chunky `54x34` 3D-beveled canary-gold (`0xf7ca36`, `0xd18f11`, `0xa86c08`), recessed conical pencil tunnel, brushed steel blade (`0xd9e0e8`) with specular streak, silver slotted screw, and `0xffe14d` (`width: 2.5`) dashed halo.
  - Replaced boxy blue cuff in `HandRenderer.ts` with natural tapered human wrist/palm silhouette, tucked fingers, opposing thumb, articulated index finger + nails, and rebuilt segmented `Green -> Amber -> Red-Orange` Force Arc (via `strokeArc()` with `.moveTo()` before every `.arc()`), bright green chevron arrow, and dark `High Force / Angle` pill (`0x1f2421`, `alpha: 0.92`, `0xd9b15f` border).
  - Aligned `HandRenderer.ts` angle readout (`[-180, 180]`) with `FlickController.ts` so downward angles match `aim.angleDeg`.
- **Layer 5 (`HudOverlay.ts`, `TutorialHint.ts`, `GameApp.ts`)**: Top-left `Sharpner / Flick` emblem + frosted `Level / Points` card (`24..326`), top-center utility bar (`430..820`), 4 vertical top-right dark frosted pills (`1100..1256`, `y=14..168`), open bottom prompt/telemetry + `Streak`/`Time Left`, and `TutorialHint` positioned above the sharpener (`y: -46`).
- **Final Visual Polish**: Shifted `HudOverlay` bottom row (`promptText`/`streakText` to `y=678`, `telemetryText`/`timerText` to `y=702`) clear of the bottom book cover, and replaced the opaque grey pill behind `FOOTER AREA` in `BookRenderer.ts` with `0xfbf6ea` text (`0x1a1e26` `width: 3` outline + `0x12151c` drop shadow).

### Dedicated UI Parity Rebuild (High-DPI Canvas2D & Aiming Freeze)
Executed across all 6 visual layers and verified via `1280x720` headless Chrome screenshots (`page1-idle.png`, `page1-aiming.png`, `RUNTIME_ERRORS: []`):
- **`StoryIllustrationRenderer.ts`**: Upgraded all 8 scenes to `2x` offscreen Canvas2D painterly watercolor sprites (`Texture.from(canvas)` with `tex.destroy(true)` cleanup) fading smoothly to `alpha = 0` with zero rectangular boxes, borderless idle state, and organically curved Ch. 1 `cat` tabby forehead stripes.
- **`DeskSceneRenderer.ts`**: Added realistic top-left metallic study-lamp base (`x~48..95`) and photographic Canvas2D radial/conic top-right lamp dome & light beam, preserving bottom-right spiral notepad + pen below `y=360`.
- **`BookRenderer.ts`**: Removed rectangular tan boxes behind prose (`redrawTextBlocks`), replaced banded spine stripes with smooth Canvas2D open-book arch/spine-crease gradient shading + sunlit right-page glow, and upgraded `FOOTER AREA` to a luminous neon crimson horizon beam.
- **`SharpenerRenderer.ts` & `HandRenderer.ts`**: Rebuilt sharpener via `3x` Canvas2D gradients (`62x40`, `r=44` yellow halo); rebuilt `HandRenderer` via `2x` Canvas2D shaded palm/thumb/articulated index rig (`handOffsetBack = 76 + cockPower * 16 - snapAmount * 14` for fuller tabletop framing) + bold `104px` Force Arc (`#e85226 -> #f5a623 -> #4ade58`), 3D green chevron, and `134x48` Force/Angle pill (`[-180, 180]` aligned).
- **`HudOverlay.ts` & `TutorialHint.ts`**: Added `2x` Canvas2D gradient `Sharpner / Flick` emblem, cached 3D Heart/Coin/Lightning icons, frosted glass pill bevels, crisp white bottom telemetry (`y=676`/`702`), and `TutorialHint` at `y=-48`.
- **`GameApp.ts`**: Skipped `physics.step(dtMs)` while `roundState === 'aiming'` so positioning near the center spine (`x=620`) stays stationary with `isMoving: false` and the yellow halo visible until flicked; changes slated to sync to `origin/main` after final verification.

### Pixel-Parity Milestone (Tilted Keystone Book, Vertical Sharpener & Spring-Damper Hand)
Executed in Wave 1–2 and verified via `1280x720` headless Chrome (`page1-idle.png`, `page1-aiming.png`, `page2-idle.png`, `RUNTIME_ERRORS: []`) and `5 suites / 31 tests`:
- **`BookPerspective.ts` & `BookRenderer.ts` / `PageTurnOverlay.ts`**: Added `BOOK_TILT_RAD = -0.022` (`~ -1.26°`), 3/4 trapezoidal keystone foreshortening (`scaleX = 0.90 + 0.15 * ny`), `+20px` central spine V-dip, `-10px` mid-page paper arch, and iterative `unprojectPoint` (`< 0.5px` round-trip error). Projected curved hardcover, multi-leaf cream stacks, smooth Canvas2D arch/spine shading, turning-leaf mesh, borderless multi-pass crimson `FOOTER AREA` bloom following the spine dip, and borderless `diagramsLayer` for 15 `BookDiagramKind` sketches.
- **`levels.ts` & `StoryIllustrationRenderer.ts`**: Expanded `BOOK_LEVELS[0..7]` to dense 4–5 line prose columns (`<= 44` chars/line), secondary inset vignette targets (`2–3` per chapter) with variant-aware `2x` Canvas2D watercolor textures (`tex.destroy(true)` cleanup), and `BookDiagramSpec[]` educational insets.
- **`SharpenerBody.ts` & `SharpenerRenderer.ts`**: Converted sharpener to vertical portrait (`SHARPENER_SIZE = { width: 32, height: 48 }`, `density = 0.00176`, vertical anisotropic drag; `VISUAL_W = 42, VISUAL_H = 62` 3x Canvas2D beveled golden wedge with vertical steel blade & bottom pencil bore) and **removed the yellow dotted halo completely** (`setLaunchHaloVisible` kept only as a silent no-op).
- **`HandRenderer.ts` (`FlickFingerPhysics`)**: Added second-order spring-damper finger physics (`tensionOmega = 26, tensionZeta = 0.88`; `releaseOmega = 34, releaseZeta = 0.42`) driving 3-segment `MCP -> PIP -> DIP` curl, contact shadow lift, ballistic whip, and harmonic recoil; angled wrist ergonomics (`WRIST_NATURAL_ANGLE = -1.92`, `clampedBias` `±0.28`, `offsetBack` `62 + tension * 15`) with relaxed cradle poise during `aim.isPositioning`.
- **`GameApp.ts` & `FlickController.ts` & `tests/v2-logic.test.ts`**: Wired `BookPerspective` unprojection into pointer handling (`unprojectPoint`), projected `tutorialHint` & callouts, added `BookPerspective` / `SHARPENER_SIZE` / `diagrams[]` tests (**5 suites, 31/31 passing**).

---

## 4. Hard-Won Invariants & Gotchas (Never Regress)

1. **PixiJS v8 `.moveTo()` Before `.arc()`**: Every `.arc(...)` call (e.g., `HandRenderer.strokeArc`) MUST be preceded immediately by `.moveTo(startX, startY)` to prevent stray connecting lines across graphics paths.
2. **GPU Child Destruction on Rebuilds**: Always pass `{ children: true }` to `.destroy({ children: true })` when clearing containers that hold child `Graphics` (e.g., `BookRenderer.renderKnockables` at 60fps, `IndexOverlay.rebuildRows`, `StoryIllustrationRenderer.setIllustrations`).
3. **No Yellow Dotted Sharpener Halo & Vertical Portrait Calibration**: Keep the yellow dotted circle removed from `SharpenerRenderer` (`setLaunchHaloVisible` is a silent no-op); keep vertical portrait dimensions (`SHARPENER_SIZE = { width: 32, height: 48 }`, `density = 0.00176` in `SharpenerBody.ts`; `VISUAL_W = 42, VISUAL_H = 62` in `SharpenerRenderer.ts`) alongside `maxImpulse = 0.45`, `positionIterations = 12`, and `velocityIterations = 10` so `startPos` crosses `spineX = 640` cleanly while `Force 2X` (`2.0x`) does not tunnel through `22px` rulers.
4. **BookPerspective Round-Trip, Curved Crimson Beam & Borderless Diagrams**: Keep `BookPerspective.projectPoint` / `unprojectPoint` (`< 0.5px` error across `BOOK_BOUNDS` and `FOOTER_LAUNCH_Y`) aligned across `GameApp`, `FlickController`, and all renderers; draw `FOOTER AREA` crimson glow along the sampled `FOOTER_LAUNCH_Y` curve so bloom hugs the spine V-dip, and keep educational diagram plates (`redrawDiagrams`) borderless on parchment.
4. **Top-Edge OOB Latch**: In `SharpenerPhysicsWorld.stepSubstep`, once `outOfBoundsFlag` latches `true`, keep executing the OOB fall branch even if downward fall shifts `pos.y` back inside `BOOK_BOUNDS.y`.
5. **Dual-Mode Input Gating**: In `FlickController.ts`, `'reposition'` must remain gated to `FOOTER_LAUNCH_Y ± 22` and `|dx| > |dy| * 1.35`, and `spinBias` must remain `0` when `anchorDist > 60`.
6. **Level Text & Obstacle Separation**: Keep `TextBlockSpec.lines` `<= 44` chars, `wordWrap: true`, zero AABB overlap with `IllustrationTargetSpec`, zero SAT overlap with rulers/erasers, and all targets/text above `FOOTER_LAUNCH_Y - 26`.
7. **Pixi Stage Tap Catcher vs DOM Listeners**: Never bind retry/advance taps to a raw DOM `canvas` `pointerdown` listener (Pixi `e.stopPropagation()` on HUD buttons does not stop DOM listeners). Keep `stageTapCatcher` as a Pixi `Graphics` behind `hudOverlay.root`.
8. **Paperclip & Level-8 State Guards**: Keep `level.id` persisted to `progress.collectedClips` immediately on pickup (prevents `R` coin farming) and keep `reportCardWasOpen` handled in `closeOverlaysAndResumeAim()` (prevents Level-8 Overlay soft-lock).
9. **Portal Compliance & Resilience**: Keep `base: './'` in `vite.config.ts`, `0` external asset/font URLs, `head-prepend` SDK `<script>` injection, `try/catch` around `localStorage` (`SAVE_KEY = 'sharpner_v2_progress_v1'`), and `>= 1` px clamping in `ViewportManager.update` for `0x0` WebView startup.

---

## 5. Environment, Tooling & Verification State

- **Git Status**: Initialized `main` branch with remote `origin` pointing to `https://github.com/vigneshdukelover/Sharpner-Game-.git` (`.gitignore` excludes `node_modules/`, `dist/`, `.vite/`, `.env*`, `*.local`, `*.log`).
- **OS / Shell**: Windows (`powershell.exe` 5.1) — separate chained commands with `;` rather than `&&` or `||`.
- **Save Persistence Key**: `sharpner_v2_progress_v1` (via `PlatformBridge.saveData` / `loadData`).
- **Baseline Verification Results (Post-Cutout-Hitbox)**:
  - `npm test` (`node --experimental-strip-types --test tests/v2-logic.test.ts`): **Exit 0 — 7 suites, 36 tests, 36 passed, 0 failed**.
  - `npm run typecheck` (`tsc --noEmit`): **Exit 0**.
  - `npm run build` (`dist/web`), `build:poki`, `build:crazygames`, `build:youtube`: **Exit 0**.

---

## 6. Future Session Change Tracker

Append an entry below whenever modifying gameplay, physics, levels, rendering, HUD, or portal adapters:

| Date | Author / Agent | Files Touched | Summary of Change & Rationale | Verification (`npm test` / `typecheck` / builds) |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-09 | coordinator | `.gitignore`, `MEMORY.md` | Initialized git (`main`), ignored build/dependency artifacts (`node_modules/`, `dist/`), and pushed baseline repository to private GitHub `origin` | `npm test` (28/28), `npm run typecheck` (Exit 0) |
| 2026-12-09 | UI parity swarm | `StoryIllustrationRenderer.ts`, `DeskSceneRenderer.ts`, `BookRenderer.ts`, `SharpenerRenderer.ts`, `HandRenderer.ts`, `HudOverlay.ts`, `TutorialHint.ts`, `GameApp.ts`, `ARCHITECTURE.md`, `MEMORY.md` | Dedicated UI Parity Rebuild: high-DPI Canvas2D painterly illustrations/props/sharpener/hand/HUD icons, smooth spine gradient & borderless prose, `handOffsetBack = 76` & `104px` Force Arc, aiming-state physics freeze (`GameApp.ts`), and doc sync (`9b0bf63` on `origin/main`) | `1280x720` headless Chrome verified (`RUNTIME_ERRORS: []`), `npm test` (28/28), `npm run typecheck` (Exit 0), `dist/*` builds (`~232 KiB` gz) |
| 2026-12-09 | coordinator | `rules.md`, `ARCHITECTURE.md`, `MEMORY.md` | Created persistent project `rules.md` (workflow patterns, visual/code invariants, verification gate, doc & GitHub sync protocol) and synced file map/tracker (`bd99977` on `origin/main`) | `npm test` (28/28), `npm run typecheck` (Exit 0) |
| 2026-12-09 | Pixel-parity swarm | `BookPerspective.ts`, `SharpenerBody.ts`, `types.ts`, `levels.ts`, `BookRenderer.ts`, `PageTurnOverlay.ts`, `StoryIllustrationRenderer.ts`, `SharpenerRenderer.ts`, `HandRenderer.ts`, `GameApp.ts`, `FlickController.ts`, `tests/v2-logic.test.ts`, `rules.md`, `ARCHITECTURE.md`, `MEMORY.md` | Pixel-Parity Milestone (`f8256ba` on `origin/main`): tilted 3/4 keystone book + `+20px` spine dip, vertical `32x48`/`42x62` golden sharpener (no yellow dotted halo), dense prose + multi-vignette variants + `15` borderless `BookDiagramSpec` sketches, `FlickFingerPhysics` spring-damper hand rig (`offsetBack = 62`, ergonomic wrist slant), curved crimson `FOOTER AREA` bloom, and `unprojectPoint` input mapping | `1280x720` headless Chrome verified (`RUNTIME_ERRORS: []`); `npm test` (**5 suites, 31/31**), `npm run typecheck` (Exit 0), `dist/*` builds (`240.97–241.11 KiB` gz, `0` external URLs) |
| 2026-12-09 | coordinator | `vercel.json`, `ARCHITECTURE.md`, `MEMORY.md` | Fixed Vercel `404 NOT_FOUND` by pointing `outputDirectory` to `dist/web` (`buildCommand: npm run build`), synced docs, and pushed to `origin/main` (`b402743`) | `npm test` (31/31), `npm run typecheck` (Exit 0), `npm run build` (Exit 0) |
| 2026-12-15 | coordinator | `index.html`, `src/style.css`, `ViewportManager.ts`, `FlickController.ts`, `HudOverlay.ts`, `IndexOverlay.ts`, `ReportCardOverlay.ts`, `GameApp.ts`, `tests/v2-logic.test.ts`, `ARCHITECTURE.md`, `MEMORY.md` | Mobile Responsive Optimization (`69d1b90`, `83eb879` on `origin/main`): `100dvh` + `env(safe-area-inset-*)`, single-page sequential portrait camera (`385↔895` + `Target ▶`/`◀ Launch` toggle), `uiRoot` screen-space adaptive HUD & single-col `IndexOverlay` / scaled `ReportCardOverlay`, touch-ergonomic grab/drag scaling, and `visualViewport` resize | `npm test` (**6 suites, 35/35**), `npm run typecheck` (Exit 0), all 4 builds Exit 0, headless Chrome verified (`1280x720`, `844x390`, `390x844`, `768x1024`) |
| 2026-12-15 | coordinator | `IllustrationSilhouette.ts`, `LandingEvaluator.ts`, `StoryIllustrationRenderer.ts`, `tests/v2-logic.test.ts`, `ARCHITECTURE.md`, `MEMORY.md` | Replaced rectangular illustration hitboxes and hover borders with exact 17-shape closed cutout silhouettes (`4px` contour forgiveness), smooth closed-curve contour outlines, and empty-box-corner rejection tests | `npm test` (**7 suites, 36/36**), `npm run typecheck` (Exit 0), all 4 builds Exit 0 |
| 2026-12-15 | coordinator | `HandRenderer.ts`, `SharpenerRenderer.ts`, `BookRenderer.ts`, `VfxBurstLayer.ts`, `HudOverlay.ts`, `GameApp.ts`, `ARCHITECTURE.md`, `MEMORY.md` | Realism & Dopamine UI Revamp: soft-edged anatomical hand + lunula nails + `pipLag`/`dipLag` whip physics & tension tremor, blurred sharpener shadow + brushed steel grain + speed stretch, `LAUNCH LINE` book track, `VfxBurstLayer` confetti/coins/dust, rolling odometer HUD + `🔥` streak pulse + hit-stop/shake | `npm test` (**7 suites, 36/36**), `npm run typecheck` (Exit 0), all 4 builds Exit 0, `playwright-cli` (`1280x720`, `390x844`, 0 JS errors) |
| 2026-12-16 | coordinator | `src/assets/hand-{cocked,cradle,flicked}.webp`, `HandRenderer.ts`, `GameApp.ts`, `ARCHITECTURE.md`, `MEMORY.md` | Replaced procedural capsule hand with 3 photorealistic alpha-normalized WebP human right-hand game sprites (`480x235`, `<60 KB` total) preloaded via Pixi `Assets.load` and animated by `FlickFingerPhysics` | `npm test` (**7 suites, 36/36**), `npm run typecheck` (Exit 0), all 4 builds Exit 0, `playwright-cli` (`1280x720`, `390x844`, 0 JS errors) |
| 2026-12-16 | coordinator | `src/assets/hand-{cocked,cradle,flicked}.webp`, `HandRenderer.ts`, `ARCHITECTURE.md`, `MEMORY.md` | Replaced hand sprites with Carrom-board striker-flick pose family (thumb bracing curled middle finger, index/ring framing forward, `480x268`, `~24 KB` each, `anchor: (0.48, 0.80)`, `scale: 0.56`) | `npm test` (**7 suites, 36/36**), `npm run typecheck` (Exit 0), all 4 builds Exit 0, `playwright-cli` (`1280x720`, 0 JS errors) |
| _YYYY-MM-DD_ | _agent-or-dev_ | _file paths_ | _concise summary & why_ | _command results_ |
