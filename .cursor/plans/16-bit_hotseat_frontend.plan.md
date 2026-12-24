---
name: 16-bit hotseat frontend
overview: Add a SNES-styled, DOM + CSS hotseat frontend in apps/web. It is backed by new stateless Lean game RPCs (NewGame, ApplyPlay with legal_plays). Full spec is in .cursor/plans/scaffolding.plan.md under "Frontend (16-bit style)" and "Game RPCs".
todos:
  - id: lean-core-rules
    content: 'Lean core rules (done): play/discard, drawPile + discard reshuffle, hasWon, perspective, GameSequences #guard'
    status: completed
  - id: lean-newgame
    content: 'Lean: fullDeck, newGame (shuffle + deal playerDeck/hands), State.legalPlays, with #guard tests'
    status: completed
  - id: protos-state
    content: 'Protos: rules.v1 Pile/PlayerState/GameState/Perspective fields; engine.v1 NewGame/ApplyPlay/GameStateReply; max_player_deck_size on Rules; buf lint'
    status: completed
  - id: lean-wire
    content: 'Lean Wire: nested/repeated encode+decode for GameState and Play, round-trip tests, extend engine-smoke.mjs'
    status: pending
  - id: engine-node
    content: 'packages/engine-node: buf codegen, startEngine, callEngine, Vitest'
    status: pending
  - id: web-scaffold
    content: apps/web scaffold with CSS Modules, palette.css, self-hosted pixel font (license audit)
    status: pending
  - id: web-components
    content: 'Components: Window (9-slice), Card (legibility rules), Pile, Hand, PassScreen'
    status: pending
  - id: web-game
    content: gameStore, viewModel from Perspective (not raw State), Server Actions, board page, keyboard cursor, reduced-motion
    status: pending
  - id: web-verify
    content: Vitest for viewModel/store/actions; browser screenshots at 1x/2x/3x and grayscale legibility check
    status: pending
isProject: false
---

# 16-bit hotseat frontend

Full spec lives in [.cursor/plans/scaffolding.plan.md](.cursor/plans/scaffolding.plan.md): see "Game RPCs (planned)", "Lean layer: Needed for the frontend", and "Frontend (16-bit style)".

## Decisions

- Rendering: DOM + CSS Modules, pixel font at integer sizes, CSS media-query integer scaling, `image-rendering: pixelated` for sprites only. No Tailwind, no inline styles.
- Mode: local hotseat. Node holds full authoritative `Game.State`; the browser gets a **per-viewer** view model plus a "pass to Player N" interstitial.
- Engine stays stateless; Lean returns `legal_plays` so the UI never re-implements rules.
- Visibility: derive the browser payload from `Game.State.perspective viewer` — viewer's full `myHand`; for every seat, deck top, deck card count, and full scratch piles; table piles and `currentPlayer`. No `drawPile`, no opponents' hands (counts/public tops only).

```mermaid
flowchart LR
  Browser["Browser UI"] -->|"view model"| Actions[Server Actions]
  Actions --> Store[gameStore]
  Actions --> Client["engine-node"]
  Client -->|"NewGame / ApplyPlay"| Engine[Lean engine]
```

## Card legibility

48x64 logical px minimum, large centred numeral plus corner index, sign shown by both colour and shape, AA contrast, stacked piles show the full top card and a count, `aria-label` on every card.

## Already in Lean (not enough for UI alone)

- `State.play` / `legalPlay`, cap discard, `takePlayerCard` (deck top preferred over hand duplicate).
- `topUpHand`: draws from `drawPile` only; when `drawPile` is empty, shuffles `discardPile` into `drawPile` and clears discard.
- `State.hasWon` (empty `playerDeck`).
- `State.perspective` / `PlayerPublicInfo` / `PlayerView`.
- `Tests/GameSequences.lean` — `#guard` sequences, reshuffle, perspective, `newGame`, `legalPlays` smoke.
- `Game.fullDeck` / `Game.newGame` / `Game.State.legalPlays` (deck via `Rules.cardDistribution`; `stdRules` in `Logic.lean`).

- Protobuf: `GameState`, `Perspective`, `NewGame` / `ApplyPlay`, `GameStateReply.legal_plays`; TS codegen + Vitest in `packages/engine-node`.

Missing for engine RPCs: Lean wire encode/decode + handlers for `NewGame` / `ApplyPlay` with `legal_plays`.

## Blockers to resolve first

| Blocker                                                           | Status                                                                                      |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Deck composition** (copies per sign/number for `Game.fullDeck`) | **Resolved** — `cardDistribution` on `Rules`; `stdRules` uses `numPlayers * 2` per value.   |
| **Win / game-over**                                               | `hasWon` exists in Lean; game-over **screen** can ship in v1 or later — not a Lean blocker. |
| **Game RPC stack**                                                | **Not started** — blocks all UI work (see critical path below).                             |

## Critical path (repo state)

Nothing under `apps/web` yet; `packages/engine-node` has committed codegen + proto Vitest (no TCP client). Protos include game RPC messages; Lean wire still smoke-only for `Ping` / `GameRules`.

| Step | todo           | Gate                                                                                        |
| ---- | -------------- | ------------------------------------------------------------------------------------------- |
| 1    | `lean-newgame` | Done (`fullDeck`, `newGame`, `legalPlays`, `#guard` in `GameSequences.lean`)                |
| 2    | `protos-state` | Done (`rules.proto` + `engine.proto`, `buf lint`, `packages/engine-node` round-trip Vitest) |
| 3    | `lean-wire`    | `Proto/Wire.lean` v0 only; no `GameState`/`Play` round-trip                                 |
| 4    | `engine-node`  | Package not scaffolded                                                                      |
| 5–8  | `web-*`        | Depends on 1–4                                                                              |

Until **2 → 3** (protos + wire) land, the browser cannot call a stateless engine with `legal_plays`.

## Order

1. ~~Lean `fullDeck` + `newGame` + `legalPlays` + tests.~~
2. ~~Protos + buf lint + TS round-trip tests.~~ Lean wire encode/decode + `engine-smoke.mjs` game cases.
3. `packages/engine-node` + Vitest against a real engine.
4. `apps/web` scaffold → components → store/viewModel/Actions → verification.
