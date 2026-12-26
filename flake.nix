{
  description = "flip-bo — verified Lean game engine + Next.js";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
        ensureElanDefault = pkgs.writeShellScriptBin "ensure-elan-default" (
          builtins.readFile "${self}/scripts/ensure-elan-default.sh"
        );
        src = pkgs.lib.cleanSourceWith {
          src = ./.;
          filter = path: type:
            let
              base = builtins.baseNameOf path;
            in
              base != "node_modules"
              && base != ".next"
              && base != ".lake"
              && base != ".pnpm-store"
              && base != ".git";
        };
      in
      {
        devShells.default = pkgs.mkShell {
          shellHook = ''
            ensure-elan-default
          '';

          packages = with pkgs; [
            ensureElanDefault
            elan
            nodejs
            pnpm
            buf
            shellcheck
            shfmt
            (writeShellScriptBin "build" ''
              exec pnpm build
            '')
            (writeShellScriptBin "dev" ''
              exec pnpm dev
            '')
            (writeShellScriptBin "demo" ''
              exec pnpm demo
            '')
            (writeShellScriptBin "lint" ''
              exec pnpm lint
            '')
          ];
        };

        # Layout smoke only; full Lean + TS tests: `nix develop -c pnpm test`
        checks.lean-ts = pkgs.runCommand "flip-bo-lean-ts-smoke" { } ''
          test -d ${src}/lean
          test -f ${src}/lean/lakefile.toml
          test -f ${src}/proto/flip_bo/engine/v1/engine.proto
          test -f ${src}/proto/flip_bo/rules/v1/rules.proto
          grep -q 'message GameState' ${src}/proto/flip_bo/rules/v1/rules.proto
          grep -q 'GameStateReply' ${src}/proto/flip_bo/engine/v1/engine.proto
          grep -q 'ApplyMoveRequest' ${src}/proto/flip_bo/engine/v1/engine.proto
          test -f ${src}/buf.yaml
          mkdir -p $out
          echo ok > $out/done
        '';
      });
}
