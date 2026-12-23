# flip-bo scaffolding plan

Lean daemon + Protobuf-over-TCP + Next.js monorepo with Nix flake.

## Architecture

- **Lean:** Lake package `FlipBo` with pure `GameLogic` (proofs checked at `lake build`) and a **`flip-bo-engine` daemon** listening on **`127.0.0.1:0`**.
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
    Logic[FlipBo.GameLogic]
  end
  Next --> Client
  Client -->|"TCP loopback framed protobuf"| Engine
  Engine --> Logic
```

**Discovery:** After bind, daemon logs `ENGINE_PORT=<n>` on **stderr**. Node uses `FLIP_BO_ENGINE_ADDR=127.0.0.1:<n>` or parses stderr in `startEngine()`.

**gRPC:** Not implemented inside Lean. The **`.proto` file** is the contract; transport is TCP + length prefix. Connect/gRPC from Node can reuse the same protos later for external APIs.

**WebSockets:** Reserved for **browser multiplayer** later—not for Node ↔ Lean IPC.

**v0 concurrency:** Sequential accept/handle (one connection at a time; requests on it are answered in order until the client disconnects). Pipelining and pools are follow-ups.

---

## Repository layout

| Path                                   | Purpose                                                                |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `flake.nix`                            | `flake-utils` + `nixpkgs`; `devShell`: `elan`, `nodejs`, `pnpm`, `buf` |
| `proto/flip_bo/engine/v1/engine.proto` | `Ping`, `DeckSize`, `oneof` request/response                           |
| `buf.yaml`, `buf.gen.yaml`             | Generate TS into `packages/engine-node/src/gen/`                       |
| `lean/`                                | Lake project, `flip-bo-engine` executable                              |
| `packages/engine-node/`                | TCP client, framing, `startEngine`, `callEngine`                       |
| `apps/web/`                            | Next.js App Router + Tailwind                                          |
| `package.json`, `pnpm-workspace.yaml`  | Root scripts and workspace                                             |

---

## Wire format

1. **4-byte big-endian `uint32`** — payload length (max **1 MiB**).
2. **Payload** — `flip_bo.engine.v1.Request`.
3. **Response** — length prefix + `flip_bo.engine.v1.Response`.

Malformed length (zero, over 1 MiB, or truncated): close the connection. Undecodable or empty payload: reply with `Error { code: "bad_request" }` and keep the connection open.

---

## Protobuf contract (smoke)

`proto/flip_bo/engine/v1/engine.proto`:

- `Request` with `oneof payload { Ping ping = 1; DeckSizeRequest deck_size = 2; }`
- `Response` with `oneof payload { PingReply ping = 1; DeckSizeReply deck_size = 2; Error error = 3; }` (error shape as needed for v0)

Smoke behavior:

- `Ping` → pong string
- `DeckSize` → `uint32` **52**

---

## Lean layer

**Toolchain:** `lean/lean-toolchain` pins `leanprover/lean4:v4.37.1`, installed by `elan` from the dev shell (nixpkgs `lean4` lags behind). Empty `lake-manifest.json` until Lake deps are added.

**Modules:**

| Module                  | Role                                                               |
| ----------------------- | ------------------------------------------------------------------ |
| `FlipBo/GameLogic.lean` | Deck size, stub `GameState` / `legalPlay`, at least one theorem    |
| `FlipBo/Proto/`         | Minimal protobuf wire encode/decode for v0 messages                |
| `FlipBo/Server.lean`    | `Std.Async.TCP`: bind, listen, accept, framed read/write, dispatch |
| `FlipBo/Main.lean`      | `serve [--port 0]` (always binds `127.0.0.1`)                      |

```toml
# lean/lakefile.toml
[[lean_exe]]
name = "flip-bo-engine"
root = "FlipBo.Main"
```

Binary: `lean/.lake/build/bin/flip-bo-engine`.

**Lake 5** (shipped with current Lean): use **`-d` / `--dir`** for the package directory (`lean/`). **`-R` is `--reconfigure`**, not the repo root. Run executables with **`lake exe`**, not `lake exec`.

Handlers stay thin wrappers over pure `GameLogic` functions.

---

## TypeScript (`@flip-bo/engine-node`)

- **`resolveEngineBin()`** — `FLIP_BO_ENGINE` or default `lean/.lake/build/bin/flip-bo-engine`.
- **`startEngine()`** — spawn `serve`, parse `ENGINE_PORT` from stderr, optional smoke `Ping`.
- **`callEngine(request)`** — connect to `FLIP_BO_ENGINE_ADDR`, write frame, read frame, decode with `@bufbuild/protobuf`.
- **Codegen:** committed under `packages/engine-node/src/gen/` from `buf generate`.

---

## Next.js (`apps/web`)

- Scaffold: TypeScript, Tailwind, App Router, ESLint.
- `app/api/engine-smoke/route.ts` — `DeckSize` via `callEngine`, return JSON.
- `next.config.ts` — `transpilePackages: ['@flip-bo/engine-node']` if required.
- Dependency: `"@flip-bo/engine-node": "workspace:*"`.

---

## Root scripts

```json
{
  "build:lean": "lake -d lean build",
  "engine": "lake -d lean exe flip-bo-engine -- serve",
  "test": "pnpm build:lean && vitest run",
  "dev": "pnpm --filter web dev",
  "dev:all": "concurrently -k \"pnpm engine\" \"pnpm dev\""
}
```

Use **`nix develop -c`** for all commands when the flake is present.

---

## Testing

1. **Vitest `globalSetup`:** `build:lean`, `startEngine()`, set `FLIP_BO_ENGINE_ADDR`, stop daemon on teardown.
2. **Assertions:** `Ping`, `DeckSize` === 52.
3. **`nix flake check`:** `checks.lean-ts` layout smoke (`lean/`, `proto/`, buf config). Full lake + `pnpm test` runs locally via **Verification** below.

---

## Nix flake

- Inputs: `nixpkgs` (25.11), `flake-utils`.
- `flake-utils.lib.eachDefaultSystem` → `devShells.default`, optional `checks.lean-ts`.
- Defer `leanPackages.buildLakePackage` until Lake dependencies grow.

---

## Documentation and hygiene

- **README.md** — env vars (`FLIP_BO_ENGINE`, `FLIP_BO_ENGINE_ADDR`), daemon model, `pnpm test`, `pnpm dev:all`, server-only engine, future player WebSockets.
- **`.gitignore`** — `node_modules`, `.next`, `lean/.lake`, Vitest cache.

---

## Later

- Player WebSockets, auth, persistence
- gRPC/Connect public API on same protos
- Connection pooling / request pipelining
- Nix-packaged engine via `buildLakePackage`

---

## Implementation checklist

- [x] `flake.nix` + `.gitignore`
- [x] `lean/` daemon + GameLogic + theorem
- [x] `proto/` + buf config
- [ ] TS codegen (needs `packages/engine-node`)
- [ ] `packages/engine-node` client + tests
- [ ] `apps/web` + engine-smoke route
- [ ] `checks.lean-ts` + README

---

## Verification

**Today** (Lean + flake only; no root `package.json` yet):

```bash
nix develop -c lake -d lean build
nix develop -c node scripts/engine-smoke.mjs  # Ping, DeckSize, bad_request on one connection
nix develop -c lake -d lean exe flip-bo-engine -- serve
# stderr prints ENGINE_PORT=<n> — connect with TCP client or wait for engine-node
nix flake check
```

**After** `packages/engine-node`, root scripts, and `apps/web` land:

```bash
nix develop -c pnpm install
nix develop -c pnpm test
nix develop -c pnpm dev:all
curl http://localhost:3000/api/engine-smoke
```
