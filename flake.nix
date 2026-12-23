{
  description = "flip-bo — verified Lean game engine + Next.js";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-25.11";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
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
          packages = with pkgs; [
            elan
            nodejs
            pnpm
            buf
          ];
        };

        checks.lean-ts = pkgs.runCommand "flip-bo-lean-ts-smoke"
          {
            nativeBuildInputs = with pkgs; [
              lean4
              nodejs
              pnpm
              buf
            ];
          }
          ''
            cp -r ${src} $TMPDIR/src
            chmod -R u+w $TMPDIR/src
            cd $TMPDIR/src

            cd lean && lake build flip-bo-engine
            cd ..
            buf generate
            pnpm install --frozen-lockfile 2>/dev/null || pnpm install
            pnpm test

            mkdir -p $out
            echo ok > $out/done
          '';
      });
}