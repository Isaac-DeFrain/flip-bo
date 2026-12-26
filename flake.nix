{
  description = "flip-bo — verified Lean game engine + Next.js";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      self,
      nixpkgs,
      flake-utils,
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs { inherit system; };
        inherit (pkgs) lib;

        ensureElanDefault = pkgs.writeShellScriptBin "ensure-elan-default" (
          builtins.readFile "${self}/scripts/ensure-elan-default.sh"
        );

        monorepoSrc = lib.cleanSourceWith {
          src = ./.;
          filter =
            path: _type:
            let
              base = builtins.baseNameOf path;
              rel = lib.removePrefix ((toString ./.) + "/") (toString path);
            in
            base != "node_modules"
            && base != ".next"
            && base != ".lake"
            && base != ".pnpm-store"
            && base != ".git"
            && base != "result"
            && base != "coverage"
            && base != ".vitest"
            && !(rel == "lean" || lib.hasPrefix "lean/" rel);
        };

        leanPkgs = pkgs.leanPackages;
        leanSrc = pkgs.lib.cleanSourceWith {
          src = ./lean;
          filter = path: _type: builtins.baseNameOf path != ".lake";
        };
        flipBoEngine = leanPkgs.buildLakePackage {
          pname = "flip-bo-engine";
          version = "0.1.0";
          src = leanSrc;
          isLibrary = false;
          leanPackageName = "FlipBo";
          buildTargets = [ "flip-bo-engine" ];
        };

        inherit (pkgs) nodejs pnpm;

        flipBoWeb = pkgs.stdenv.mkDerivation (finalAttrs: {
          pname = "flip-bo-web";
          version = "0.1.0";
          src = monorepoSrc;

          inherit pnpm;
          pnpmDeps = pkgs.fetchPnpmDeps {
            inherit (finalAttrs)
              pname
              pnpm
              src
              version
              ;
            fetcherVersion = 5;
            hash = "sha256-Ka8A8LumhQZcweacTUsuluuDXQFDfaehUr6waPRbeLc=";
            pnpmWorkspaces = [
              "web"
              "@flip-bo/engine-node"
            ];
          };

          nativeBuildInputs = [
            nodejs
            pnpm
            pkgs.pnpmConfigHook
            pkgs.makeWrapper
          ];

          buildInputs = [ flipBoEngine ];

          dontPnpmBuild = true;

          env = {
            CI = "true";
            NEXT_TELEMETRY_DISABLED = "1";
            FLIP_BO_ENGINE = "${flipBoEngine}/bin/flip-bo-engine";
          };

          buildPhase = ''
            runHook preBuild
            pnpm --filter web build
            runHook postBuild
          '';

          installPhase = ''
            runHook preInstall
            monorepo="$out/lib/flip-bo-monorepo"
            mkdir -p "$monorepo/apps" "$monorepo/packages"
            cp -r apps/web "$monorepo/apps/"
            cp -r packages/engine-node "$monorepo/packages/"
            cp -r node_modules package.json pnpm-lock.yaml pnpm-workspace.yaml "$monorepo/"

            makeWrapper ${nodejs}/bin/node $out/bin/flip-bo-web \
              --set FLIP_BO_ENGINE "${flipBoEngine}/bin/flip-bo-engine" \
              --set PORT "\''${PORT:-3000}" \
              --add-flags "$monorepo/apps/web/node_modules/next/dist/bin/next" \
              --add-flags "start" \
              --argv0 "next" \
              --chdir "$monorepo/apps/web"

            runHook postInstall
          '';

          meta.description = "Next.js production build for flip-bo (use flip-bo-web to serve)";
        });

        flipBo = pkgs.symlinkJoin {
          name = "flip-bo-${flipBoWeb.version}";
          paths = [
            flipBoEngine
            flipBoWeb
          ];
          meta = {
            description = "flip-bo engine + web (bin: flip-bo-engine, flip-bo-web)";
            mainProgram = "flip-bo-web";
          };
        };
      in
      {
        packages = {
          default = flipBo;
          flip-bo = flipBo;
          flip-bo-engine = flipBoEngine;
          flip-bo-web = flipBoWeb;
        };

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
            nixfmt
            statix
            deadnix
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
