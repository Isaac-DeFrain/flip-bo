---
name: ''
overview: ''
todos: []
isProject: false
---

# flip-bo scaffolding plan

Lean daemon + Protobuf-over-TCP + Next.js monorepo with Nix flake.

## Architecture

- **Lean:** Lake package `FlipBo` with pure game logic (proofs checked at `lake build`) and a **`flip-bo-engine` daemon** listening on **`127.0.0.1:0`**.
- **IPC:** A connection carries any number of request/response exchanges. Each message is **`uint32_be(byte_length)`** then protobuf **`Request`**; responses use the same framing with **`Response`**.
- **TypeScript:** `@flip-bo/engine-node` uses `net.connect`, can spawn the daemon, types from `.proto` codegen.
- **Next.js:** Engine calls only from **Node server** contexts (Route Handlers, Server Actions, Vitest)—not Edge.
- **Frontend:** 16-bit (SNES-era) look in DOM + CSS; local **hotseat** for v1. See **Frontend (16-bit style)**.

```mermaid
flowchart LR
  Browser["Browser (React UI)"]
  subgraph node [Node_server]
    Next[Next.js Server Actions]
    Store[In-memory game store]
    Client["@flip-bo/engine-node"]
  end
  subgraph lean [Lean_daemon]
    Engine[flip_bo_engine]
    Logic[FlipBo logic stack]
  end
  Browser -->|"view model only"| Next
  Next --> Store
  Next --> Client
  Client -->|"TCP loopback framed protobuf"| Engine
  Engine --> Logic
```

**Discovery:** After bind, daemon logs `ENGINE_PORT=<n>` on **stderr**. Node uses `FLIP_BO_ENGINE_ADDR=127.0.0.1:<n>` or parses stderr in `startEngine()`.

**gRPC:** Not implemented inside Lean. The **`.proto` files** are the contract; transport is TCP + length prefix. Connect/gRPC from Node can reuse the same protos later for external APIs.

**WebSockets:** Reserved for **browser multiplayer** later—not for Node ↔ Lean IPC.

**v0 concurrency:** Sequential accept/handle (one connection at a time; requests on it are answered in order until the client disconnects). Pipelining and pools are follow-ups.

---

## Repository layout

| Path                                   | Purpose                                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `flake.nix`                            | `flake-utils` + `nixpkgs`; `devShell`: `elan`, `nodejs`, `pnpm`, `buf`, `nixfmt`, `statix`, `deadnix` |
| `proto/flip_bo/rules/v1/rules.proto`   | Domain types: `Rules`, `Card`, `Move`, `Turn`                                                         |
| `proto/flip_bo/engine/v1/engine.proto` | RPC `Ping`, `GameRulesRequest`, `oneof` request/response                                              |
| `buf.yaml`, `buf.gen.yaml`             | Generate TS into `packages/engine-node/src/gen/`                                                      |
| `lean/`                                | Lake project, `flip-bo-engine` + `flip-bo-tests` executables                                          |
| `packages/engine-node/`                | TCP client, framing, `startEngine`, `callEngine` (planned)                                            |
| `apps/web/`                            | Next.js App Router, CSS Modules, 16-bit UI (planned)                                                  |
| `scripts/`                             | `fmt`, `lint`, `engine-smoke.mjs`, `pre-commit` hook                                                  |
| `package.json`, `pnpm-workspace.yaml`  | Root scripts and workspace                                                                            |

---

## Wire format

1. **4-byte big-endian `uint32`** — payload length (max **1 MiB**).
2. **Payload** — `flip_bo.engine.v1.Request`.
3. **Response** — length prefix + `flip_bo.engine.v1.Response`.

Malformed length (zero, over 1 MiB, or truncated): close the connection. Undecodable or empty payload: reply with `Error { code: "bad_request" }` and keep the connection open.

---

## Protobuf contract (smoke)

`proto/flip_bo/rules/v1/rules.proto` — domain types aligned with Lean:

| Message / enum                   | Lean                                                       |
| -------------------------------- | ---------------------------------------------------------- |
| `Rules`                          | `FlipBo.Rules`                                             |
| `Card`, `CardSign`               | `FlipBo.Card` (`number` = face value 1..`max_card_number`) |
| `Move` (`discard` / `play_card`) | `Game.Move` (`pile` = 0-indexed)                           |
| `Turn` (`repeated Move moves`)   | `Game.Turn` = legal sequence of moves for the current seat |

`proto/flip_bo/engine/v1/engine.proto`:

- `Request` with `oneof payload { Ping ping = 1; GameRulesRequest game_rules = 2; }`
- `Response` with `oneof payload { PingReply ping = 1; GameRulesReply game_rules = 2; Error error = 3; }`
- `GameRulesReply.rules` is `flip_bo.rules.v1.Rules`

Smoke behavior:

- `Ping` → pong string
- `GameRules` → `stdRules`: `max_card_number` **12**, `max_piles` **4**, `max_hand_size` **5**, `num_players` **2**, `max_player_deck_size` **25**

### Game RPCs (planned, required by the frontend)

The engine stays **stateless**: every request carries the full state, and the Node game store owns persistence.

`rules.v1` additions (mirror `Game.State`):

```proto
message Pile { repeated Card cards = 1; }          // top = first element (Lean `pileTop` = head)

message PlayerPublicInfo {
  optional Card deck_top = 1;
  uint32 deck_card_count = 2;
  repeated Pile scratch_piles = 3;                  // length = rules.max_piles; all cards public
}

message Perspective {
  repeated Card my_hand = 1;                        // viewer only
  repeated PlayerPublicInfo by_player = 2;          // length = rules.num_players
  repeated Pile played_piles = 3;
  uint32 current_player = 4;
}

message PlayerState {
  repeated Card hand = 1;                           // authoritative; omitted from opponents' perspective
  repeated Pile scratch_piles = 2;
  repeated Card player_deck = 3;                    // authoritative; hidden tail omitted client-side
}

message GameState {
  repeated Pile played_piles = 1;                   // length = rules.max_piles
  repeated Card draw_pile = 2;                      // secret until drawn
  repeated Card discard_pile = 3;                   // authoritative; reshuffled into draw_pile when draw empty
  repeated PlayerState players = 4;                 // length = rules.num_players
  uint32 current_player = 5;
  uint64 rng_state = 6;                             // Lean `Rng.state`
  Rules rules = 7;                                  // unset = stdRules; types every card/pile in the state
}
```

`engine.v1` additions:

| Request                                       | Response                                         |
| --------------------------------------------- | ------------------------------------------------ |
| `NewGameRequest { uint64 seed; Rules rules }` | `GameStateReply`, or `Error { "invalid_rules" }` |
| `ApplyTurnRequest { GameState; Turn }`        | `GameStateReply`, or `Error { "illegal_turn" }`  |

`NewGameRequest.rules` is optional (unset = `stdRules`). Custom rules go through `Rules.ofSizes?` (every field positive, `stdRules` card distribution) and are echoed in `GameState.rules`, so later requests decode against them.

`GameStateReply { GameState state = 1; repeated Move legal_moves = 2; optional uint32 winner = 3; }`. Lean computes `legal_moves` (and `winner`) so the UI never re-implements `validPlayOnPile` or `legalMove`.

---

## Lean layer

**Toolchain:** `lean/lean-toolchain` pins `leanprover/lean4:v4.37.1`, installed by `elan` from the dev shell (nixpkgs `lean4` lags behind).

**Modules:**

| Module                     | Role                                                               |
| -------------------------- | ------------------------------------------------------------------ |
| `FlipBo/Rules.lean`        | `Rules` structure (limits + positivity proofs)                     |
| `FlipBo/Card.lean`         | `Card`, signs, `natNumber` (1-indexed face value)                  |
| `FlipBo/Rng.lean`          | Deterministic RNG for draws                                        |
| `FlipBo/Game.lean`         | `State`, `Move`, `Turn`, legality, turn flow                       |
| `FlipBo/Logic.lean`        | `stdRules`, production abbreviations, re-exports                   |
| `FlipBo/Proto/Wire.lean`   | Minimal protobuf wire encode/decode for v0 RPCs                    |
| `FlipBo/Server.lean`       | `Std.Async.TCP`: bind, listen, accept, framed read/write, dispatch |
| `FlipBo/Main.lean`         | `serve [--port 0]` (always binds `127.0.0.1`)                      |
| `Tests/GameSequences.lean` | Small-rules legal/illegal play sequence checks (`#guard`)          |
| `Tests/Main.lean`          | Test runner entrypoint                                             |

```toml
# lean/lakefile.toml
[[lean_exe]]
name = "flip-bo-engine"
root = "FlipBo.Main"

[[lean_exe]]
name = "flip-bo-tests"
root = "Tests.Main"
```

Binaries: `lean/.lake/build/bin/flip-bo-engine`, `lean/.lake/build/bin/flip-bo-tests`.

**Lake 5** (shipped with current Lean): use **`-d` / `--dir`** for the package directory (`lean/`). **`-R` is `--reconfigure`**, not the repo root. Run executables with **`lake exe`**, not `lake exec`.

Handlers stay thin wrappers over pure `FlipBo.Logic` / `Game` functions.

**Needed for the frontend:**

- `Game.fullDeck rules` + `Game.newGame rules seed`: shuffle, deal hands and player decks; RPC layer may call `beginTurn` after deal. Deck composition via `Rules.cardDistribution` (`stdRules`: `numPlayers * 2` per value).
- `Proto/Wire.lean`: nested/repeated message encode **and decode** (`GameState`, `Move`, `Turn`), plus a round-trip `#guard` test in `Tests/`.
- `Game.State.hasWon`: empty `playerDeck`. Draw: `topUpHand` uses `drawPile` only; when empty, `discardPile` shuffles into `drawPile` and discard clears. Visibility: `State.perspective viewer` (no draw pile; viewer's full hand; every seat's deck top + deck count + scratch piles + table).

---

## TypeScript (`@flip-bo/engine-node`)

- **`resolveEngineBin()`** — `FLIP_BO_ENGINE` or default `lean/.lake/build/bin/flip-bo-engine`.
- **`startEngine()`** — spawn `serve`, parse `ENGINE_PORT` from stderr, optional smoke `Ping`.
- **`callEngine(request)`** — connect to `FLIP_BO_ENGINE_ADDR`, write frame, read frame, decode with `@bufbuild/protobuf`.
- **Codegen:** committed under `packages/engine-node/src/gen/` from `buf generate`.

---

## Next.js (`apps/web`)

- Scaffold: TypeScript, App Router, ESLint, **CSS Modules** (no Tailwind; one styling system, no inline styles).
- `app/api/engine-smoke/route.ts` — `GameRules` via `callEngine`, return JSON.
- `next.config.ts` — `transpilePackages: ['@flip-bo/engine-node']` if required.
- Dependency: `"@flip-bo/engine-node": "workspace:*"`.

---

## Frontend (16-bit style)

**Goal:** SNES-era presentation (limited palette, pixel font, chunky window frames, stepped animation) with cards that stay **legible at a glance**.

### Rendering approach

- **DOM + CSS**, not canvas. Text stays real text: crisp, selectable, and screen-reader friendly.
- **Pixel font:** self-hosted via `next/font/local` (candidate: _Press Start 2P_, OFL-1.1; audit license before adding). Use it only at **integer multiples of its design size** (8px grid: 16 / 24 / 32px) so glyphs never blur.
- **Integer scaling:** fixed logical stage (e.g. 512x448 CSS px = 2x SNES 256x224), scaled with **CSS media-query breakpoints** (1x/2x/3x). No JS-computed inline transforms.
- **Sprites:** frame borders, card backs, and table felt as small PNG sprite sheets with `image-rendering: pixelated`, plus `border-image` 9-slice for RPG-style windows.
- **Palette:** ~16 colours as CSS custom properties in `app/styles/palette.css`; every component references variables, never hex literals.
- **Motion:** `steps()` timing for card slides and the cursor blink. Under `prefers-reduced-motion`, swap to instant state changes.

### Card legibility rules

- Minimum card face **48x64 logical px** (96x128 at 2x).
- **Large centred numeral** (24px+ pixel font) plus a **corner index** (number + sign glyph) so fanned or stacked cards still read.
- **Sign is encoded twice, by colour _and_ shape** (e.g. `+` sun / `-` moon glyph). Never colour alone.
- Numeral vs card face contrast **at least WCAG AA 4.5:1**. Card face is a flat light tile, no dithering behind the numeral.
- Stacked piles show the **top card fully** and only a 4px edge for each card beneath, plus a count badge.
- Every card element gets an `aria-label` (e.g. "Positive 7").

### Screen layout (logical stage)

```text
+--------------------------------------------------+
| P2  hand: [##][##][##][##][##]   scratch: [ 5-]  |  opponent (backs only)
|                                                  |
|   [pile1] [pile2] [pile3] [pile4]   deck  disc.  |  table
|                                                  |
| P1  hand: [ 3+][ 7-][ 1+][12-][ 4+]  scratch:[ ]  |  current player
+--------------------------------------------------+
| > Player 1's turn. Choose a card.                |  RPG dialog window
+--------------------------------------------------+
```

### Interaction

- **Mouse/touch:** select a hand card, then a highlighted target (table pile or own scratch pile = discard).
- **Keyboard (SNES pad):** arrows move a blinking cursor, `Z` = A (confirm), `X` = B (cancel), `Enter` = Start.
- Targets highlight **only** when the selected card appears in a `legal_moves` entry from the engine.
- An illegal or rejected turn shows a message in the dialog window. State is unchanged.

### Hotseat flow

- The Node **game store** (`Map<gameId, StoredGame>`, in memory) holds authoritative state. The browser receives a **view model**: the current player's hand, public piles, opponent hand **count**, scratch tops, and `legal_moves`.
- After each turn change, a **"Pass to Player N — press Start"** interstitial hides the board so the next player can't see the previous hand.
- Server Actions: `newGame(seed?)`, `submitTurn(gameId, turn)`, `getView(gameId)`.

### `apps/web` structure

```text
app/
  page.tsx                  title screen ("PRESS START")
  game/[id]/page.tsx        board
  game/actions.ts           Server Actions (engine + store)
  styles/palette.css        palette variables
  styles/fonts.ts           next/font/local pixel font
components/
  Card/      Card.tsx, Card.module.css
  Pile/      Pile.tsx, Pile.module.css
  Hand/      Hand.tsx, Hand.module.css
  Window/    Window.tsx, Window.module.css   (9-slice dialog frame)
  PassScreen/
lib/
  gameStore.ts              in-memory store
  viewModel.ts              GameState -> per-player view (hides other hands)
public/sprites/             card back, frame, felt (pixel PNGs)
```

---

## Testing

1. **Lean `flip-bo-tests`:** `lake -d lean exe flip-bo-tests` — `#guard` assertions on turn sequences under tiny `testRules`.
2. **Node `scripts/engine-smoke.mjs`:** spawn engine, framed `Ping` / `GameRules` / bad request on one TCP connection (raw bytes, no TS codegen yet).
3. **Root `pnpm test`:** `build:lean` → `flip-bo-tests` → `engine-smoke.mjs`.
4. **`nix build`:** full stack (`packages.flip-bo`: `flip-bo-engine` + `flip-bo-web`). Full lake + `pnpm test` locally via **Verification** below.

Future: Vitest `globalSetup` with `startEngine()` when `engine-node` lands.

Frontend:

- **Vitest:** `viewModel.ts` (other player's hand never leaks), `gameStore.ts`, and Server Actions against a real engine (`NewGame` then `ApplyTurn`, legal and illegal).
- **Engine smoke:** `NewGame`, legal `ApplyTurn`, and `illegal_turn` in `scripts/engine-smoke.mjs`.
- **Visual check:** browser screenshot at 1x/2x/3x. Card numerals readable at 1x, and sign distinguishable in grayscale.

---

## Nix flake

- Inputs: `nixpkgs` (25.11), `flake-utils`.
- `flake-utils.lib.eachDefaultSystem` → `devShells.default`, `packages.flip-bo` (default), `packages.flip-bo-engine`, `packages.flip-bo-web`.
- `leanPackages.buildLakePackage` for the engine; `fetchPnpmDeps` + `pnpm --filter web build` for the web app.

---

## CI

Remote CI should match what contributors already run locally: the [**pre-commit hook**](/scripts/pre-commit). On a slower path, **`nix build`** to prove the flake packages still compile.

### Scope

| Stage                 | Command           | Purpose                                                       |
| --------------------- | ----------------- | ------------------------------------------------------------- |
| Lint                  | `pnpm lint:check` | Prettier, shfmt, shellcheck, nixfmt, statix, deadnix          |
| Test                  | `pnpm test`       | Lean build + `flip-bo-tests`, engine smoke, buf lint + Vitest |
| Build (optional gate) | `nix build`       | `flip-bo-engine`, `flip-bo-web`, default `flip-bo` bundle     |

Run **lint** and **test** on every push and pull request. Run **`nix build`** on `main` and on PRs when flake or lockfiles change, or always if runtime is acceptable (Lean + Next production build is the slow step).

### Workflow sketch

1. **Checkout** with Git enabled (pre-commit/lint scripts walk the worktree).
2. **Nix** with flakes enabled (`nix develop` or a pinned `install-nix-action` + cache).
3. **Cache** (recommended): Cachix or GitHub cache for `/nix/store` and pnpm store inside the dev shell to keep PR feedback under a few minutes after warm cache.
4. **Steps:** `lint:check` then `test`; add `nix build` per table above.
5. **README:** replace `<!-- TODO: add ci badges -->` with workflow status (and optional `nix build` badge).

Prefer **GitHub Actions** (`.github/workflows/ci.yml`) unless the canonical remote is Origin-only—in that case mirror the same steps in Origin CI and keep one documented command list in this plan.

### Flake `checks` (optional)

Root `package.json` exposes `pnpm check` → `nix flake check --all-systems`, but [flake.nix](flake.nix) does not define `checks` yet. Optional follow-up:

- `checks.<system>.flip-bo-ci` = `pkgs.runCommand` that runs `lint:check` + `test` inside `devShell` inputs.
- `checks.<system>.flip-bo-package` = depends on `packages.flip-bo` (cheap assertion that `nix build` stays green under `flake check`).

That lets CI run `nix flake check` on Linux (and macOS if runners exist) instead of ad hoc shell steps.

---

## Documentation and hygiene

- **README.md** — env vars (`FLIP_BO_ENGINE`, `FLIP_BO_ENGINE_ADDR`), daemon model, `pnpm test`, `pnpm dev:all`, server-only engine, future player WebSockets.

### README demo GIF (replace static board shot)

[README.md](README.md) currently shows a still frame (`/public/flip-bo-demo-board.png`). Replace it with a short **gameplay GIF** so newcomers see moves, not only layout.

| Item   | Plan                                                                                                      |
| ------ | --------------------------------------------------------------------------------------------------------- |
| Asset  | `public/flip-bo-demo-play.gif` (or `.webp` if size wins; prefer GIF for GitHub README rendering)          |
| README | `![flip-bo gameplay](/public/flip-bo-demo-play.gif)` (descriptive alt text)                               |
| Retire | Remove `flip-bo-demo-board.png` from README after GIF lands; delete the PNG if nothing else references it |

**Content to record** (15–30 s, loop-friendly):

1. Real game via `nix develop -c pnpm dev` (engine + web), default rules.
2. Show at least one **table play** (positive or negative run), one **scratch discard** ending a turn, and optionally the **pass** overlay between players.
3. Fixed viewport (e.g. 800×600 or the app’s default stage scale); 1× pixel scaling so card numerals stay readable per **Testing** visual check.

**Capture / encode** (manual v1; automate later if needed):

- Screen record (OBS, Peek, or browser devtools) → trim → encode with `ffmpeg` or [gifski](https://github.com/ImageOptim/gifski) to cap dimensions and colors (16-bit palette already helps).
- Target **&lt; ~5–8 MB** in git; re-encode or shorten loop if larger.
- No secrets or personal data in the recording.

- **`.gitignore`** — `node_modules`, `.next`, `lean/.lake`, Vitest cache.
- **Git hooks** — `pnpm install:pre-commit` sets `core.hooksPath` to `scripts/` so Git runs `scripts/pre-commit` directly. The hook runs **`pnpm lint:check`** (`prettier --check`, `shfmt`, `shellcheck`, `nixfmt --check`, `statix check`, `deadnix --fail`) and **`pnpm test`**.
- **Formatting / lint** — `pnpm lint` (or `pnpm fmt`) writes Prettier, shfmt, and `nixfmt` fixes; `pnpm lint:check` fails if anything would change or if `statix` / `deadnix` report findings.

---

## Later

- Player WebSockets, auth, persistence
- gRPC/Connect public API on same protos
- Connection pooling / request pipelining
- Nix-packaged engine via `buildLakePackage`
- Online multiplayer over WebSockets (replaces hotseat pass screen with per-player views)
- Persistent game store (survives server restart)
- Chiptune SFX / music (muted by default)
- Win/end condition in `Game` + game-over screen

---

## Implementation checklist

- [x] `flake.nix` + `.gitignore`
- [x] `lean/` daemon + game logic (`Rules` … `Game`, `stdRules`)
- [x] `proto/` rules + engine RPCs + buf config
- [x] Lean tests (`flip-bo-tests`) + `scripts/engine-smoke.mjs`
- [x] `scripts/` fmt, lint, pre-commit
- [x] TS codegen (`packages/engine-node/src/gen/`, `buf generate`)
- [ ] `packages/engine-node` TCP client (`startEngine`, `callEngine`) + engine Vitest
- [ ] `apps/web` + engine-smoke route
- [x] Lean `fullDeck` / `newGame` (`Rules.cardDistribution`; `stdRules` in `Logic.lean`)
- [x] `rules.v1` `GameState` + `engine.v1` `NewGame` / `ApplyTurn` / `ApplyMove` RPCs; `packages/engine-node` Vitest round-trips
- [x] Lean engine wired to `/game/[id]` via Server Actions + engine supervisor
- [x] Lean wire decode + round-trip tests for `GameState` / `Move` / `Turn`
- [ ] Frontend: palette, pixel font, `Window`, `Card` (legibility rules), `Pile`, `Hand`
- [ ] Frontend: game store, view model, Server Actions, hotseat pass screen
- [ ] Frontend: keyboard cursor controls + reduced-motion
- [ ] README
- [ ] README demo: replace [flip-bo-demo-board.png](public/flip-bo-demo-board.png) with gameplay GIF ([README demo GIF](#readme-demo-gif-replace-static-board-shot))
- [ ] CI workflow (lint + test on PR; `nix build` per [CI](#ci) table)
- [ ] README CI badges (after workflow exists)
- [ ] (Optional) flake `checks` wired to `pnpm check`

---

## Verification

**Today** (Lean + flake + root smoke test):

```bash
nix develop -c lake -d lean build
nix develop -c lake -d lean exe flip-bo-tests
nix develop -c node scripts/engine-smoke.mjs  # Ping, GameRules, bad_request on one connection
nix develop -c lake -d lean exe flip-bo-engine serve
nix develop -c pnpm lint:check
nix develop -c pnpm test   # lean build + tests + engine smoke
nix build                  # same as CI optional build gate
nix flake check            # meaningful after flake `checks` land
```

**After** `packages/engine-node` and `apps/web` land (Vitest can augment or replace the smoke script):

```bash
nix develop -c pnpm install
nix develop -c pnpm test
nix develop -c pnpm dev:all
curl http://localhost:3000/api/engine-smoke
```
