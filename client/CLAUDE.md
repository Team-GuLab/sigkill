# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start Vite dev server
npm run build      # tsc + vite build
npm run lint       # ESLint
npm run test       # Vitest (unit/component tests)
npm run preview    # Preview production build
npm run images     # Re-render src/assets and public/invite-card.jpg from the game models (needs macOS and Google Chrome)
npm run fonts      # Rebuild src/assets/fonts from the characters the app uses
npm run test:load  # Find how many concurrent players the dev server can take. Options are at the top of the script
```

Playwright E2E tests are in `src/__tests__/e2e/`. The command starts the API server (`./gradlew bootTestRun`, Java 21) and the dev server by itself, unless `VITE_API_DOMAIN` points to another server:

```bash
npm run test:e2e                                    # All
npx playwright test room-lifecycle --repeat-each=5  # One file, repeated
VITE_APP_DOMAIN=https://dev.sigkill-quiz.kr npm run test:e2e:smoke  # Against the deployed dev site
```

`room-lifecycle.spec.ts` covers the refresh, disconnect, and mid-game leave bugs. The server side of the same bugs is in `RoomLifecycleStompTest`. Run both when changing how players join or leave a room.

Run a single Vitest test file:

```bash
npx vitest run src/api/room/test/subscribe-room.test.ts
```

Vitest runs only `*.test.ts(x)`; `*.spec.ts` belongs to Playwright. PRs that touch `client/` run lint, Vitest and build in `.github/workflows/check-sigkill-client.yml`, so keep `npm run lint` at zero errors.

`nginx/static-files.conf` holds the gzip/cache settings for the web server. Each deploy copies it to `/etc/nginx/conf.d/`; if `nginx -t` rejects it, the deploy removes it and continues, so check the response headers after changing it.

## Architecture

### Tech Stack

- **React 19** + TypeScript + Vite
- **React Router 7** for routing
- **Zustand 5** for global state (`src/store/`)
- **TanStack Query 5** for server state and caching
- **@stomp/stompjs** for WebSocket (STOMP protocol) real-time communication
- **Radix UI** + **Tailwind CSS 4** for UI
- **Three.js** for the 3D game arena
- **MSW 2** for working on the UI without a server: `VITE_MOCKING=true npm run dev`. Covers login, the room list and the waiting room (ready, move), not bots or the game

Path alias: `@/` → `src/`

### Directory Layout

```
src/
├── api/           # API functions + WebSocket message handlers + types
├── app/config/    # WebSocket client singleton + STOMP subscribe manager
├── app/provider/  # TanStack Query provider
├── assets/        # Images rendered from the game models by scripts/images.ts
├── components/    # Feature components (room/, common/)
├── constants/     # App-wide constants
├── game3d/        # Three.js arena scene (no React/store/server dependency)
├── hooks/         # Custom hooks (data fetching, socket connection)
├── routes/        # Router config, pages, layouts, path constants
├── store/         # Zustand stores
├── ui/            # Low-level UI primitives (wrapping Radix UI)
├── widgets/       # Composite layout components (profile)
└── __mocks__/     # MSW handlers
```

### Routing

Routes are defined in `src/routes/index.tsx` using `createBrowserRouter`. Path constants live in `src/routes/paths.ts` — use `ROUTE_PATHS` for static paths and `ROUTE_GENERATORS` for dynamic paths (e.g. `ROUTE_GENERATORS.WAITING_ROOM(roomId)`).

`/invite/:roomId` reuses `EnterPage`: one click logs in as a guest, joins the room and opens the waiting room. Opening a waiting-room URL without logging in redirects there.

`FeedbackButton` (landing footer and result screen only, deliberately low-key) sends free text to the server; it appears in the admin page.

`/admin` (`AdminPage`) is loaded on demand and has its own password login. The rules for what is recorded are in `sigkill-server/AGENTS.md`. `reportError` (`src/lib/report-error.ts`) sends uncaught screen errors to the server; `main.tsx` hooks it up, so components do not call it.

Everything after the landing page is one lazy chunk (`routes/play.tsx`), so keep `routes/index.tsx` and `EnterPage` from importing game code. `EnterPage` preloads it.

Pages: `EnterPage` (`/`) → `RoomListPage` (`/rooms`) → `WaitingRoom` (`/waiting-room/:roomId`). The waiting room and the game share `ArenaLayout`, so the 3D arena survives the move between them.

### WebSocket / STOMP Pattern

The WebSocket client is a singleton in `src/app/config/web-socket-client.ts`. All real-time features go through:

1. `connectWebSocket()` — activates the STOMP client
2. `subscribeManager(destination, callback)` (`stomp-subscribe-manager.ts`) — returns an unsubscribe function
3. `publishMessage(destination, body)` — sends a message; returns `false` when the socket is not open
4. `disconnectWebSocket()` — deactivates the client

Domain-specific subscriptions (e.g. `subscribeRoom`, `subscribeError`) wrap `subscribeManager`. Message parsing logic lives in `handle-*-message.ts` files.

`useSubscribeRoom` first calls the REST join (safe to repeat, so a refresh or a pasted URL works), then connects, subscribes, and sends `/app/room/join`. If the socket drops in the waiting room it retries instead of leaving: the server keeps a disconnected player for 5 seconds. `ENTER_TIMEOUT` gives up on a stalled join or connection early enough to retry within that time. The connection and room subscription stay alive through the game; `WebSocketSessionLayout` disconnects when the user leaves both pages.

The server keeps a player in the room while its game is running, even if the socket drops, and removes them 5 seconds after the game ends if they have not come back. So when the socket drops or the page is refreshed mid-game, send the user back to that waiting room (room id is in the `/game` route's `location.state`), not to the room list. Creating or joining another room without an open socket leaves the old one, even mid-game.

The host can kick players and bots (`KickButton`); the server refuses to let a kicked user back into that room. `useHostIdle` makes a host with no input for 3 minutes leave, so the next player becomes the host.

Quick start (`useQuickStart`) joins the first open room, or creates one and fills it with bots. "한 판 더" on the result screen returns to the waiting room and readies the player. Both pass an `entryAction` in the route state, which `useEntryAction` runs once after entering.

### 3D Arena

The waiting room and the game render players in one Three.js scene (`src/game3d/`). `ArenaProvider` (`app/provider/arena-provider.tsx`) lazy-loads and owns it. Each page only converts its store state into `ArenaState` and passes it to `GameScene.sync()` (`LobbyStage`, `ArenaStage`); the scene animates the difference, so characters keep their place and color when the game starts and ends. `ArenaFrame` tells the camera which part of the screen the arena should fill. Keep server message types out of `game3d/`. Every player always stands on one keycap (`choiceNumber`, decided by the server on entry): it moves in the waiting room (`/app/room/move`) and in the game (`/app/game/submit`), carries over between them, and is the answer when time runs out. Players move by pressing the 3D keycaps; the `Choices` buttons are screen-reader/keyboard only, and become visible with the 2D `PlayerField` until the scene is ready or when WebGL is unavailable (the waiting room falls back to `PlayerList`).

Pages sit on top of the full-screen canvas inside `ArenaPage`, which lets clicks through. Add `pointer-events-auto` to anything clickable there.

- `palette.ts` holds the scene colors; keep the board muted so that characters stand out, and change tones there only.
- `board.ts` (case, lights), `keycap.ts`, `slime.ts` (body, faces, accessories), `effects.ts` (particles) are models only; `character.ts` owns movement and state; `game-scene.ts` owns the flow and camera.
- **Traps:** one file per trap in `game3d/traps/`. A `TrapFactory` animates its prop and passes each victim a `Death` pose, so `character.ts` needs no per-trap branch. To add one: add the name to `TRAP_TYPES` (`types.ts`) and register the factory in `traps/index.ts`. Each round uses a different trap: `pickTrap()` shuffles them by `gameId`, so everyone in the game sees the same one.
- While a quiz is open, name tags would cover the choices, so only a "not answered yet" mark is shown.
- All models are code-built geometry (no model files). Merge same-material parts with `mergeParts()` (`shapes.ts`) to save draw calls.

Eliminated players keep answering as ghosts until the game ends (no survivors, or the last quiz): they float over the key they pick and get a `quizResult`, but their `score` stops and they never revive.

The result screen (`GameResult`) sends the `PODIUM` stage: the scene hides the keyboard and shows the top three on keycap blocks (`podium.ts`). Everyone else is listed next to it. Tied players share a rank and a block height.

### Look

- Theme tokens live in `src/index.css`. Surfaces are white, borderless and lifted by `shadow-soft`; the sky gradient is on `body`. Use `font-display` (Jua) for headings, names and buttons, and the default font for longer text.
- Jua is served from `src/assets/fonts` with only the characters in the UI, nicknames and `quiz.json`; Google Fonts supplies the rest. Run `npm run fonts` after adding UI text or quizzes. Skipping it only costs extra downloads.
- Buttons come from `ui/button.tsx`: `lg` for the main action, `chip` and `icon` with `variant="secondary"` for the rest.
- A character's `Look` (color + accessory, `game3d/look.ts`) comes from the server with the nickname, so every screen shows the same one; never derive it on the client. `ANTENNA` marks bots. To add an accessory: add it to `Look.Accessory` on the server, `look.ts`, `slime.ts` and `look-picker.tsx`, then run `npm run images`.
- Screens outside the arena show characters as images: `SlimeFace` stacks an accessory image on a body image, and `RoomTray` shows a whole room. Run `npm run images` after changing `palette.ts`, `slime.ts` or `key-block.ts`.
- Page layouts are `fixed inset-0`, not `dvh`: the document never scrolls, so a mobile browser's address bar cannot push the footer off screen. Only the inner list scrolls when content overflows. The room list sizes its trays with `cqh` so that six rooms fit.
- `wide:` targets landscape screens (aspect ratio of at least 8/5), including phones held sideways.

### Sharing and Search

`index.html` holds the link preview and search tags. Links are mostly shared as invitations, so the `og:` tags read as one; `title` and `description` are for search results. The preview image is a screenshot of `scripts/invite-card.html`. `VITE_APP_DOMAIN` sets the host of its URL: production by default, overridden in the dev deploy. `public/robots.txt` and `public/sitemap.xml` always point to production.

### Sound

All sounds are synthesized with Web Audio in `src/lib/sound.ts` (no audio files). The scene reports what happened through its `onSound` option, so `game3d/` stays free of store access; each trap plays the sound with its own `TrapType` name at the strike. To add a sound, add its name to `SceneSound` (`game3d/types.ts`) and its voices to `SOUNDS`.

Background music is a list of the same voices in `src/lib/music.ts`. It is recorded once into a loop, and each page picks its track with `useMusic()`.

Browsers allow audio only after a user gesture, so `main.tsx` calls `enableSound()` on every click. `playSound()` drops sounds while audio is locked or turned off.

### State Management

**Server state** → TanStack Query hooks in `src/hooks/` (e.g. `useRooms`); one-off mutations call `useMutation` in the component.

**Global UI state** → Zustand stores in `src/store/`:

- `user-store.ts` — auth state, persisted to localStorage
- `room-store.ts` — current room info + players, reset on leaving the room
- `game-store.ts` — game phase state machine, plus `quizRecords` for the review on the result screen
- `sound-store.ts` — music and effect volumes, persisted to localStorage

Zustand store rules (from `.cursor/rules/zustand.mdc`):

- Middleware wrap order: `devtools → persist → subscribeWithSelector → immer → combine`
- `combine` is required when using TypeScript
- Export one selector hook per state slice (e.g. `useRoomInfo`, `usePlayers`); one hook call = one state value to avoid unnecessary re-renders
- Access the store outside React components via `useXxxStore.getState()`

### API Layer

Each domain under `src/api/` exports:

- An `index.ts` with plain async functions (no React, just `request()` from `api/http.ts`, which throws `AppError` for server errors and `NetworkError` when there is no response)
- A `types.ts` for domain types
- `handle-*-message.ts` for WebSocket message handling (reads/writes store via `getState()`)
- `subscribe-*.ts` wrapping `subscribeManager`

### Coding Conventions

From `.cursor/rules/coding-style.mdc`:

- **Naming:** `camelCase` variables/functions, `PascalCase` components/interfaces, `UPPER_SNAKE_CASE` exported constants, `kebab-case` files/directories
- **Booleans:** prefix with `is`, `has`, `should`
- **Types:** prefer `interface` for objects, `type` for unions/intersections
- **Components:** function components with named exports only; props interface named `ComponentNameProps`
- **Comments:** write explanations in Korean; use JSDoc for complex types; explain "why" not "what"
- **Exports:** prefer named exports over default exports (pages use default export)
