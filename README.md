<!-- markdownlint-disable MD033 MD041 -->
<p align="center">
  <img src="public/flip-bo-logo.png" alt="flip-bo" />
</p>
<!-- markdownlint-enable MD033 MD041 -->

---

<!-- TODO: add ci badges -->

![demo layout](/public/flip-bo-demo-board.png)

## Quick start

This repo uses [nix flakes](https://wiki.nixos.org/wiki/Flakes) and [direnv](https://github.com/direnv/direnv).

Install [nix](https://github.com/DeterminateSystems/nix-installer), enable flakes, and `direnv allow`.

```shell
# install determinate nix
curl -fsSL https://install.determinate.systems/nix | sh -s -- install
```

## Game play

See [rules](/docs/rules.md).

## Development

- `nix build` — full stack (Lean + `next build`); `./result/bin/flip-bo-web` (sets `FLIP_BO_ENGINE`), `./result/bin/flip-bo-engine`. Targets: `packages.flip-bo`, `packages.flip-bo-web`, `packages.flip-bo-engine`.
- `nix develop -c pnpm demo` — Next.js only. The web app **spawns and supervises** `flip-bo-engine` on an ephemeral port (build Lean first with `pnpm build:lean` or use `pnpm dev`).
- `nix develop -c pnpm dev` — builds Lean, runs `pnpm engine` and `pnpm demo` together (set `FLIP_BO_ENGINE_ADDR` so the web app uses the standalone daemon).
- `FLIP_BO_ENGINE_ADDR=127.0.0.1:PORT` — use an engine you started yourself (`pnpm engine` / `lake -d lean exe flip-bo-engine serve`).
- `FLIP_BO_ENGINE=/path/to/flip-bo-engine` — override the Lake binary path (useful under `next build`).
- `nix develop -c pnpm test` — Lean tests, engine smoke script, and Vitest.
