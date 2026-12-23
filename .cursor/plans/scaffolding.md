# flip-bo scaffolding plan

Lean daemon + Protobuf-over-TCP + Next.js monorepo with Nix flake.

## Architecture

- **Lean:** Lake package `FlipBo` with pure game logic (proofs checked at `lake build`) and a **`flip-bo-engine` daemon** listening on **`127.0.0.1:0`**.
- **IPC:** A connection carries any number of request/response exchanges. Each message is **`uint32_be(byte_length)`** then protobuf **`Request`**; responses use the same framing with **`Response`**.
- **TypeScript:** `@flip-bo/engine-node` uses `net.connect`, can spawn the daemon, types from `.proto` codegen.
- **Next.js:** Engine calls only from **Node server** contexts (Route Handlers, Server Actions, Vitest)—not Edge.

```mermaid
flowchart LR
  subgraph node [Node_server]
    Next[Next.js]
    Client["@flip-bo/engine-node"]
  end
  subgraph lean [Lean_daemon]
    Engine[flip_bo_engine]
    Logic[FlipBo logic stack]
  end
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

| Path                                   | Purpose                                                                |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `flake.nix`                            | `flake-utils` + `nixpkgs`; `devShell`: `elan`, `nodejs`, `pnpm`, `buf` |
| `proto/flip_bo/rules/v1/rules.proto`   | Domain types: `Rules`, `Card`, `Play`                                  |
| `proto/flip_bo/engine/v1/engine.proto` | RPC `Ping`, `GameRulesRequest`, `oneof` request/response               |
| `buf.yaml`, `buf.gen.yaml`             | Generate TS into `packages/engine-node/src/gen/`                       |
| `lean/`                                | Lake project, `flip-bo-engine` + `flip-bo-tests` executables           |
| `packages/engine-node/`                | TCP client, framing, `startEngine`, `callEngine` (planned)             |
| `apps/web/`                            | Next.js App Router + Tailwind (planned)                                |
| `scripts/`                             | `fmt`, `lint`, `engine-smoke.mjs`, `pre-commit` hook                   |
| `package.json`, `pnpm-workspace.yaml`  | Root scripts and workspace                                             |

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
| `Play` (`discard` / `play_card`) | `Game.Play` (`pile` = 0-indexed)                           |

`proto/flip_bo/engine/v1/engine.proto`:

- `Request` with `oneof payload { Ping ping = 1; GameRulesRequest game_limits = 2; }`
- `Response` with `oneof payload { PingReply ping = 1; GameRulesReply game_limits = 2; Error error = 3; }`
- `GameRulesReply.rules` is `flip_bo.rules.v1.Rules`

Smoke behavior:

- `Ping` → pong string
- `GameRules` → `stdRules`: `max_card_number` **12**, `max_piles` **4**, `max_hand_size` **5**, `num_players` **2**

---

## Lean layer

**Toolchain:** `lean/lean-toolchain` pins `leanprover/lean4:v4.37.1`, installed by `elan` from the dev shell (nixpkgs `lean4` lags behind).

**Modules:**

| Module                     | Role                                                               |
| -------------------------- | ------------------------------------------------------------------ |
| `FlipBo/Rules.lean`        | `Rules` structure (limits + positivity proofs)                     |
| `FlipBo/Card.lean`         | `Card`, signs, `natNumber` (1-indexed face value)                  |
| `FlipBo/Rng.lean`          | Deterministic RNG for draws                                        |
| `FlipBo/Game.lean`         | `State`, `Play`, legality, turn flow                               |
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

---

## TypeScript (`@flip-bo/engine-node`)

- **`resolveEngineBin()`** — `FLIP_BO_ENGINE` or default `lean/.lake/build/bin/flip-bo-engine`.
- **`startEngine()`** — spawn `serve`, parse `ENGINE_PORT` from stderr, optional smoke `Ping`.
- **`callEngine(request)`** — connect to `FLIP_BO_ENGINE_ADDR`, write frame, read frame, decode with `@bufbuild/protobuf`.
- **Codegen:** committed under `packages/engine-node/src/gen/` from `buf generate`.

---

## Next.js (`apps/web`)

- Scaffold: TypeScript, Tailwind, App Router, ESLint.
- `app/api/engine-smoke/route.ts` — `GameRules` via `callEngine`, return JSON.
- `next.config.ts` — `transpilePackages: ['@flip-bo/engine-node']` if required.
- Dependency: `"@flip-bo/engine-node": "workspace:*"`.

---

## Testing

1. **Lean `flip-bo-tests`:** `lake -d lean exe flip-bo-tests` — `#guard` assertions on play sequences under tiny `testRules`.
2. **Node `scripts/engine-smoke.mjs`:** spawn engine, framed `Ping` / `GameRules` / bad request on one TCP connection (raw bytes, no TS codegen yet).
3. **Root `pnpm test`:** `build:lean` → `flip-bo-tests` → `engine-smoke.mjs`.
4. **`nix flake check`:** `checks.lean-ts` layout smoke (`lean/`, `proto/`, buf config). Full lake + `pnpm test` locally via **Verification** below.

Future: Vitest `globalSetup` with `startEngine()` when `engine-node` lands.

---

## Nix flake

- Inputs: `nixpkgs` (25.11), `flake-utils`.
- `flake-utils.lib.eachDefaultSystem` → `devShells.default`, `checks.lean-ts`.
- Defer `leanPackages.buildLakePackage` until Lake dependencies grow.

---

## Documentation and hygiene

- **README.md** — env vars (`FLIP_BO_ENGINE`, `FLIP_BO_ENGINE_ADDR`), daemon model, `pnpm test`, `pnpm dev:all`, server-only engine, future player WebSockets.
- **`.gitignore`** — `node_modules`, `.next`, `lean/.lake`, Vitest cache.
- **Git hooks** — `pnpm install:pre-commit` sets `core.hooksPath` to `scripts/` so Git runs `scripts/pre-commit` directly. The hook runs **lint** (`prettier --check`, `shfmt`, `shellcheck`), **`nix flake check`**, and **`pnpm test`** (no auto-`fmt` in the hook).
- **Formatting** — `pnpm fmt` (Prettier + shfmt); run before commit if lint fails.

---

## Later

- Player WebSockets, auth, persistence
- gRPC/Connect public API on same protos
- Connection pooling / request pipelining
- Nix-packaged engine via `buildLakePackage`
- Serialize full `Game.State` / `Play` over RPC using `rules.v1` messages

---

## Implementation checklist

- [x] `flake.nix` + `.gitignore`
- [x] `lean/` daemon + game logic (`Rules` … `Game`, `stdRules`)
- [x] `proto/` rules + engine RPCs + buf config
- [x] Lean tests (`flip-bo-tests`) + `scripts/engine-smoke.mjs`
- [x] `scripts/` fmt, lint, pre-commit
- [ ] TS codegen (needs `packages/engine-node`)
- [ ] `packages/engine-node` client + tests
- [ ] `apps/web` + engine-smoke route
- [ ] README
- [ ] Extend `checks.lean-ts` to assert `rules.proto` exists

---

## Verification

**Today** (Lean + flake + root smoke test):

```bash
nix develop -c lake -d lean build
nix develop -c lake -d lean exe flip-bo-tests
nix develop -c node scripts/engine-smoke.mjs  # Ping, GameRules, bad_request on one connection
nix develop -c lake -d lean exe flip-bo-engine -- serve
# stderr prints ENGINE_PORT=<n> — connect with TCP client or wait for engine-node
nix flake check
nix develop -c pnpm test   # lean build + tests + engine smoke
```

**After** `packages/engine-node` and `apps/web` land (Vitest can augment or replace the smoke script):

```bash
nix develop -c pnpm install
nix develop -c pnpm test
nix develop -c pnpm dev:all
curl http://localhost:3000/api/engine-smoke
```
