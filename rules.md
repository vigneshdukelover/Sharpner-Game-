# Sharpner Flick V2 — Project Rules, Patterns & Sync Protocol

> Governing ruleset extracted from every development phase of **Sharpner Flick V2** (V1 Phases 1–5 → V2 Stages 1–5 → UI Parity Polish → Persistent Docs & GitHub Sync).
> Every future code edit, UI iteration, doc update, and deployment in this repository MUST follow these rules.

---

## 1. Workflow & Collaboration Patterns

1. **Stage Big Work, Never Dump Monolithically**:
   - Break large features or refactors into clear, verifiable stages (e.g., Schemas/Assets → Core Logic/Physics → UI/Audio → Tests/QA).
   - Verify each stage cleanly before moving to the next.
2. **Swarm / Specialist Separation With Strict File Ownership**:
   - When splitting parallel work across subagents or swarm workers, assign strictly **disjoint file ownership** (e.g., Desk/Book Renderers, Hand/Sharpener Renderers, HUD/Overlays, Physics/Levels/Tests, Portal/Build) so two workers never edit the same file concurrently.
   - Always route completed changes through an independent verification pass (tests + builds + visual inspection) rather than trusting self-reports alone.
3. **Lock Requirements Before Building**:
   - Surface ambiguous product/UX trade-offs upfront and lock explicit decisions into [MEMORY.md](file:///v:/VS%20PROJECTS/Sharpner%20Game/MEMORY.md) before modifying gameplay or UI code.
4. **Honesty, Evidence & Language Rules**:
   - Match the user's current language consistently (Tamil or English).
   - Cite only file paths, symbol names, constants, and command outputs actually verified in the current session after the latest edit.
   - Never claim tests or builds pass unless executed after the final change with zero failures.

---

## 2. Visual, Tactile & UI Craft Rules

1. **Human Tactile Craft ("Zero AI Slop")**:
   - Maintain cohesive warm tabletop lighting, procedural LCG paper grain, dynamic elevation shadows, natural human forearm/wrist/palm silhouette (`HandRenderer`), sculpted 3D bevels (`SharpenerRenderer`), and responsive game feel (impact shake, near-miss alerts, procedural WebAudio cues).
   - Avoid generic flat gradients, boxy cuffs, crude wireframe placeholders, or uncalibrated springs.
2. **Strict Layer & Zone Discipline (`1280x720` World)**:
   - Preserve exact stage ordering: **Layer 0** (`DeskSceneRenderer`) → **Layers 1–2** (`BookRenderer`, `StoryIllustrationRenderer`) → **Layer 3** (`SharpenerRenderer`) → **Layer 4** (`HandRenderer`, `PageTurnOverlay`) → **Layer 5** (`HudOverlay`, `TutorialHint`, `IndexOverlay`, `ReportCardOverlay`).
   - Keep right-side decorative desk props strictly below `y = 360` so the 4 top-right HUD pills stay unobstructed.
   - Keep bottom HUD text (`y = 678` / `y = 702`) cleanly below the bottom book cover (`bottomEdge = 654`).
3. **Clean Storybook Presentation, Vertical Sharpener & Portal Compliance**:
   - Keep storybook illustrations and educational diagram plates (`redrawDiagrams`) **borderless when idle** with zero debug score labels (`(+600 pts)`), revealing highlight frames only on hover or close proximity (`proximity > 0.45`).
   - **No yellow dotted circle / halo on the sharpener**: `SharpenerRenderer` uses only its directional contact shadow, 3D specular sheen, and subtle dust trail (`setLaunchHaloVisible` is a silent no-op).
   - Never render fake phone bezels, OS clocks, LTE/signal bars, or hardcoded player IDs (`Player ID: AlexG`).
   - Keep `FOOTER AREA` crisp white text (`0xfbf6ea` with dark outline/shadow) centered above the **curved** multi-pass crimson launch rail (`FOOTER_LAUNCH_Y = 596`, following the `BookPerspective` spine V-dip cleanly).
4. **Visual Verification**:
   - Any layout, shader, renderer, or HUD modification MUST be verified in rendered `1280x720` screenshots with zero runtime/console errors before completion.

---

## 3. Codebase & Physics Invariants (Never Regress)

1. **PixiJS v8 Graphics Hygiene**:
   - Always call `.moveTo(startX, startY)` immediately before every `.arc(...)` call (e.g., `HandRenderer.strokeArc`) to prevent stray connecting strokes.
   - Always pass `{ children: true }` to `.destroy({ children: true })` when tearing down dynamic child graphics/containers (`BookRenderer.renderKnockables`, `IndexOverlay.rebuildRows`, `StoryIllustrationRenderer.setIllustrations`).
2. **Perspective Projection & Vertical Sharpener Calibration (`BookPerspective.ts`, `SharpenerBody.ts`, `SharpenerRenderer.ts`)**:
   - Keep `BookPerspective` (`BOOK_TILT_RAD = -0.022`, `+20px` spine dip, `-10px` arch crest, trapezoidal `scaleX`/`scaleY`) paired with `unprojectPoint` (`< 0.5px` round-trip error across `BOOK_BOUNDS` and `FOOTER_LAUNCH_Y`) so pointer input maps 1:1 to canonical physics space.
   - Keep vertical portrait sharpener dimensions (`SHARPENER_SIZE = { width: 32, height: 48 }`, `density = 0.00176` with vertical anisotropic drag in `SharpenerBody.ts`; `VISUAL_W = 42, VISUAL_H = 62` 3x Canvas2D sprite in `SharpenerRenderer.ts` with zero yellow dotted halo).
   - Keep fixed `120Hz` sub-stepping (`FIXED_DT_MS = 1000 / 120`), `positionIterations: 12`, `velocityIterations: 10`, and `maxImpulse = 0.45` so `Force 2X` (`2.0x`) crosses the spine cleanly and never tunnels through `22px` wooden rulers.
   - Preserve the latched `outOfBoundsFlag` OOB branch in `stepSubstep` so top-edge overshoots cannot slide back onto normal paper physics.
3. **Dual-Mode Input Gating (`FlickController.ts`)**:
   - Gate `'reposition'` strictly to `FOOTER_LAUNCH_Y ± 22` and `|dx| > |dy| * 1.35`; keep `spinBias = 0` when `anchorDist > 60`; normalize `angleDeg` to `[-180, 180]` aligned with `HandRenderer`.
4. **Level Geometry & Economy Guards (`levels.ts`, `GameApp.ts`)**:
   - Wrap `TextBlockSpec.lines` at `<= 44` chars (`wordWrap: true`), maintain zero AABB text/illustration overlap, zero SAT obstacle/text overlap, and keep interactive elements above `FOOTER_LAUNCH_Y - 26`.
   - Record `level.id` into `progress.collectedClips` immediately upon paperclip pickup before awarding `+25` coins (no `R`-reset coin farming).
   - Handle Level-8 `ReportCardOverlay` state (`roundState = 'won'`, `reportCardWasOpen = true`) cleanly in `closeOverlaysAndResumeAim()`.
   - Route stage tap-to-retry / tap-to-advance through Pixi `stageTapCatcher` behind `hudOverlay.root`, never a raw DOM canvas listener.
5. **Multi-Portal Bundle & Runtime Resilience**:
   - Keep `base: './'` in `vite.config.ts`, `head-prepend` SDK `<script>` injection, compile-time `__TARGET_PLATFORM__` tree-shaking, `0` external asset/font URLs, `try/catch` around `localStorage` (`SAVE_KEY = 'sharpner_v2_progress_v1'`), and `>= 1px` clamping in `ViewportManager.update`.
   - Stay well inside portal size caps (`Poki < 5–8 MB`, `YouTube Playables < 15 MiB`, `CrazyGames <= 50 MB`).
6. **Shell Command Syntax (Windows PowerShell 5.1)**:
   - Use `;` and `$LASTEXITCODE` (or `$?`) when chaining commands; do NOT use bash `&&` or `||`.

---

## 4. Mandatory Verification Gate

Before committing or pushing any change:
1. Run `npm test` (`tests/v2-logic.test.ts` — must pass all tests with `0` failures).
2. Run `npm run typecheck` (`tsc --noEmit` — must exit `0`).
3. Whenever Vite config, platform bridges, level/render bundles, or UI assets change, run `npm run build`, `npm run build:poki`, `npm run build:crazygames`, and `npm run build:youtube` and verify zero external URLs and clean relative `./assets/...` paths.

---

## 5. Persistent Documentation & GitHub Storage Protocol

GitHub (`origin`: `https://github.com/vigneshdukelover/Sharpner-Game-.git`, branch `main`) acts as the permanent cloud storage and source of truth alongside local workspace tracking files.

### On Every Change / Feature / Fix:
1. **Update Documentation Files Before Commit**:
   - Update [ARCHITECTURE.md](file:///v:/VS%20PROJECTS/Sharpner%20Game/ARCHITECTURE.md) whenever file structure, rendering layers, state transitions, physics constants, levels, or build/platform integrations change.
   - Update [MEMORY.md](file:///v:/VS%20PROJECTS/Sharpner%20Game/MEMORY.md) (log a row in Section 6 *Future Session Change Tracker*, plus update locked decisions or invariants if changed).
   - Update [rules.md](file:///v:/VS%20PROJECTS/Sharpner%20Game/rules.md) whenever project rules, patterns, or quality gates change.
2. **Local Commit + Cloud GitHub Push**:
   - Verify `git status` excludes build/dependency artifacts via [.gitignore](file:///v:/VS%20PROJECTS/Sharpner%20Game/.gitignore) (`node_modules/`, `dist/`, `.vite/`, `.env*`, `*.local`, `*.log`).
   - Commit the verified code + updated `.md` files cleanly to local `main`.
   - Immediately push `main` to `origin` (`https://github.com/vigneshdukelover/Sharpner-Game-.git`) so local and GitHub remain synchronized.

### Security & Credential Hygiene (Strict Rule):
- **NEVER** write, store, or commit Personal Access Tokens (PATs), passwords, API keys, or secrets into `rules.md`, `MEMORY.md`, `ARCHITECTURE.md`, source files, or `.git/config` remote URLs.
- Always authenticate pushes transiently at runtime (via per-command HTTP authorization header, `GIT_ASKPASS`, or user-managed credential helper / MCP integration). If authentication is unavailable in a new session, prompt the user cleanly rather than bypassing or storing raw tokens on disk.
