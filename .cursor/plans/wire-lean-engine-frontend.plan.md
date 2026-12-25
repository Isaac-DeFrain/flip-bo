---
name: Wire Lean engine frontend
overview: Replace the client-side TypeScript rules copy behind `/game/demo` with real games driven by the Lean engine. Each drag is checked by a new `ApplyMove` RPC. The Next.js server starts the engine process, restarts it after a crash, and shuts it down on exit.
todos:
  - id: lean-rpc
    content: 'Lean: ApplyMove RPC, legal_moves, winner, --watch-stdin, tests, regenerate TS'
    status: pending
  - id: supervisor
    content: 'engine-node: engineSupervisor (lazy spawn, respawn, crash limit, shutdown) + Vitest'
    status: pending
  - id: engine-game
    content: 'engine-node: typed newGame/applyMove helpers + Vitest'
    status: pending
  - id: web-server
    content: 'web: instrumentation, engine singleton, gameStore, viewModel, Server Actions'
    status: pending
  - id: web-ui
    content: 'web: game/[id] page, BoardLayout legal-move highlighting, START form, uiTypes update'
    status: pending
  - id: cleanup
    content: Delete TS rule copies + demo route; drop dev:all/concurrently; update smoke, flake check
    status: pending
  - id: docs
    content: README process model + scaffolding plan checklist
    status: pending
isProject: false
---

# Wire the Lean engine to the frontend

## Current state

- The Lean engine already answers `NewGame` and `ApplyTurn`, where a turn is a whole move sequence ([lean/FlipBo/Proto/Wire.lean](lean/FlipBo/Proto/Wire.lean)). `@flip-bo/engine-node` already has `startEngine` and `callEngine`.
- The playable board at `/game/demo` doesn't use the engine. [apps/web/app/game/demo/DemoBoardClient.tsx](apps/web/app/game/demo/DemoBoardClient.tsx) runs a TypeScript copy of the rules on a fixture, entirely in the browser. That copy lives in `boardActions.ts`, `playRules.ts`, `drawHand.ts`, `rng.ts` and `demoRules.ts`.
- `pnpm dev:all` starts the engine on a random port and never passes its address to Next.js. `FLIP_BO_ENGINE_ADDR` stays unset, so [apps/web/app/api/engine-smoke/route.ts](apps/web/app/api/engine-smoke/route.ts) can't connect.

## Target flow

```mermaid
sequenceDiagram
  participant Browser
  participant Action as ServerAction
  participant Store as GameStore
  participant Sup as EngineSupervisor
  participant Lean as flip_bo_engine
  Browser->>Action: playMove(gameId, move)
  Action->>Store: withGame(gameId) serialized
  Action->>Sup: addr()
  Sup-->>Action: "127.0.0.1:port (spawn or respawn if needed)"
  Action->>Lean: "ApplyMoveRequest(state, move)"
  Lean-->>Action: "GameStateReply(state, legal_moves, winner)"
  Action->>Store: save state
  Action-->>Browser: "BoardView (current seat only, no secrets)"
```

## 1. Lean: per-move RPC, legal moves and winner

- Edit [proto/flip_bo/engine/v1/engine.proto](proto/flip_bo/engine/v1/engine.proto):
  - Add `ApplyMoveRequest { GameState state = 1; Move move = 2; }` as `Request` field 5.
  - Extend `GameStateReply` with `repeated Move legal_moves = 2; optional uint32 winner = 3;`.
- In [lean/FlipBo/Game.lean](lean/FlipBo/Game.lean), add `State.winner?` (the first seat where `hasWon` holds). Have `legalMoves` return `[]` once someone has won.
- In [lean/FlipBo/Proto/Wire.lean](lean/FlipBo/Proto/Wire.lean):
  - Add `Request.applyMove`, decoded with the existing `decodeGameStateFull` and `decodeMove` from [Codec.lean](lean/FlipBo/Proto/Codec.lean).
  - Handle it with `runGame st (applyMoveM m)`. A failed move returns `Error { "illegal_move" }`. A move after a win returns `Error { "game_over" }`.
  - `encodeGameStateReply` also writes `legal_moves` and `winner`. Add a repeated-moves field encoder next to `encodeTurn`.
- Tests:
  - In [lean/Tests/ProtoWire.lean](lean/Tests/ProtoWire.lean), add `#guard` checks that an `ApplyMove` request decodes back to the same state and move.
  - In [lean/Tests/GameSequences.lean](lean/Tests/GameSequences.lean), check that `legalMoves` is empty after a win.
- Add a `--watch-stdin` flag to `serve` in [lean/FlipBo/Main.lean](lean/FlipBo/Main.lean) and [Server.lean](lean/FlipBo/Server.lean). It starts a dedicated `IO.asTask` that exits the process when stdin reaches EOF. If Next.js is killed with SIGKILL, its stdin pipe closes and the engine exits instead of being orphaned.
- Run `pnpm --filter @flip-bo/engine-node generate` to regenerate the TypeScript code.

## 2. `@flip-bo/engine-node`: supervisor and typed game calls

- In [startEngine.ts](packages/engine-node/src/startEngine.ts), spawn with `serve --watch-stdin` and `stdin: 'pipe'`. Once the port is known, forward engine stderr with an `[engine]` prefix instead of discarding it.
- New `src/engineSupervisor.ts`: `createEngineSupervisor({ start = startEngine })`, which returns `{ addr(), stop() }`.
  - If `FLIP_BO_ENGINE_ADDR` is set, return it and never spawn (external engine mode).
  - Otherwise start lazily and cache the startup promise. When the child exits, clear the cache so the next `addr()` call respawns it.
  - Fail fast after 3 crashes within 30 seconds, with an error that includes the last stderr output. A missing binary already throws a clear error from `startEngine`.
  - Register `exit`, `SIGINT` and `SIGTERM` handlers once to kill the child.
- New `src/game/engineGame.ts`: `newGame(addr, seed)` and `applyMove(addr, state, move)`, both built on the existing `callEngine`.
  - They return `{ ok: true, reply } | { ok: false, code, message }` for engine errors and throw on transport errors.
  - Keep one-shot connections. The v0 engine accepts one connection at a time, so a long-lived shared socket would block every other caller.
- Export the new modules from [src/index.ts](packages/engine-node/src/index.ts).
- Vitest:
  - Supervisor tests with an injected fake `start`: env override, respawn after exit, and the crash-limit error.
  - Real-engine tests for `applyMove`: a legal move, `illegal_move`, `legal_moves` not empty, and `winner` unset at the start.

## 3. `apps/web`: server game loop

- `instrumentation.ts`: in `register()`, when `NEXT_RUNTIME === 'nodejs'`, call `getEngineSupervisor().addr()` so the engine starts with the server and any failure shows up in the logs immediately.
- `lib/engine.ts`: `getEngineSupervisor()`, a singleton kept on `globalThis` so hot reloads don't spawn duplicate engines.
- `lib/gameStore.ts`: an in-memory `Map<gameId, GameState>` (also on `globalThis`). `withGame(id, fn)` chains calls per game so two quick drags can't overwrite each other's update.
- `lib/viewModel.ts`: turns a `GameStateReply` into a `BoardView` for the current seat. Engine seats are 0-based and UI seats are 1-based.
  - It includes the viewer's hand, the opponent's hand count, each seat's deck top and count, scratch piles, table piles, the draw-pile count, legal moves and the winner.
  - It never includes the draw pile, the discard pile, `rng_state` or the opponent's hand.
- Update [lib/uiTypes.ts](apps/web/lib/uiTypes.ts):
  - `playerDeck` becomes `{ top?: UiCard; count: number }`.
  - `drawPile` becomes `drawCount`.
  - Remove `discard` and `rngSeed`.
  - Add `legalMoves: UiMove[]` and `winnerSeat: number | null`.
- `app/game/actions.ts` (Server Actions):
  - `startGame()` creates a game and redirects to `/game/[id]`.
  - `getView(id)` returns the board view.
  - `playMove(id, move)` returns `{ view } | { error }`.
  - An unknown `id` calls `notFound()`. Engine errors reach the dialog text, and the state is left unchanged.
- `app/game/[id]/page.tsx` plus `GameBoardClient.tsx`, adapted from `DemoBoardClient`:
  - A drop calls `playMove`.
  - The pass screen appears when `currentPlayerSeat` changes. The win screen comes from `winnerSeat`.
  - "Play again" calls `startGame()`.
- Update [BoardLayout.tsx](apps/web/components/BoardLayout/BoardLayout.tsx):
  - Pile and scratch highlighting checks whether a matching move is in `legalMoves`. This replaces `validPlayOnPile` and `isScratchDiscardTarget`.
  - Pile counts come from array lengths instead of `DEMO_MAX_PILES`.
- Change START in [app/page.tsx](apps/web/app/page.tsx) to a form that submits `startGame`. Keep the music start from `GameStartLink`, but don't use a GET link: link prefetching would create games.
- Switch [engine-smoke/route.ts](apps/web/app/api/engine-smoke/route.ts) to get its address from the supervisor.
- Delete `lib/boardActions.ts`, `playRules.ts`, `drawHand.ts`, `rng.ts`, `demoRules.ts`, `fixtures/demoBoard.ts` and `app/game/demo/`. Trim `scratchPiles.ts` to whatever is still used.

## 4. Process scripts and docs

- In the root [package.json](package.json):
  - `"dev": "pnpm build:lean && pnpm --filter web dev"`. The supervisor owns the engine process.
  - Remove `dev:all` and the then-unused `concurrently` dependency.
  - Keep `engine` for running the daemon by hand together with `FLIP_BO_ENGINE_ADDR`.
- Extend [scripts/engine-smoke.mjs](scripts/engine-smoke.mjs) and the smoke fixtures with an `ApplyMove` case. Extend the `checks.lean-ts` assertions in `flake.nix` to require `ApplyMoveRequest`.
- In README, document the process model: Next spawns and supervises the engine, `FLIP_BO_ENGINE_ADDR` switches to an external engine, `FLIP_BO_ENGINE` sets the binary path, and `pnpm dev`.
- Update the checklist and the game-RPC section in [.cursor/plans/scaffolding.plan.md](.cursor/plans/scaffolding.plan.md). `legal_turns` becomes `legal_moves` plus `ApplyMove`.

## Risks and limitations

- **Ambiguous card source:** `Move` carries only the card, so Lean picks the source itself: deck first, then hand, then scratch (`takePlayerCard`). If the dragged hand card matches the deck top, the deck card is the one spent. This is acceptable for v1. A later fix would add an optional `source` to `Move`.
- **Bundled `repoRoot`:** under `next build`, [repoRoot.ts](packages/engine-node/src/repoRoot.ts) relies on webpack replacing `import.meta.url`. Check this with the smoke route. If it fails, pass the binary path through `FLIP_BO_ENGINE` from the web app.
- **Hotseat privacy:** the next player's hand arrives in the browser behind the pass screen, as the scaffolding plan already accepts for v1.

## Verification

```bash
nix develop -c pnpm test                  # Lean tests, smoke script, engine-node Vitest
nix develop -c pnpm --filter web lint
nix develop -c pnpm dev                   # START -> play legal, illegal and winning moves
curl http://localhost:3000/api/engine-smoke
pkill -f flip-bo-engine                   # next move should transparently respawn
```

## Suggested commits

1. `Add ApplyMove RPC with legal moves and winner`
2. `Add engine supervisor and typed game client`
3. `Drive board from Lean engine via Server Actions`
4. `Remove client-side rules copy and dev:all`
