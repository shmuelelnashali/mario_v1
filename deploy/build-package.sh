#!/bin/sh
# Builds the folder to carry into a network without internet access.
# Run on a computer with internet access and Docker (Git Bash on Windows):
#
#   sh deploy/build-package.sh <output-folder>
set -eu
cd "$(dirname "$0")/.."

out=${1:?Usage: sh deploy/build-package.sh <output-folder>}
[ ! -e "$out" ] || { echo "ERROR: $out already exists" >&2; exit 1; }
version=$(date +%Y%m%d)-$(git rev-parse --short HEAD)
others="postgres:17-alpine imresamu/postgis:17-3.5-alpine ghcr.io/maplibre/martin:1.16.1 nginx:1.28-alpine"

docker build --platform linux/amd64 -f deploy/Dockerfile -t "mario-app:$version" .
for image in $others; do
  docker image inspect "$image" >/dev/null 2>&1 ||
    docker pull --platform linux/amd64 "$image"
done

mkdir -p "$out"
cp deploy/compose.yaml deploy/nginx.conf deploy/install.sh deploy/README.md "$out/"
echo "$version" >"$out/VERSION"
# shellcheck disable=SC2086 # one argument per image
docker save -o "$out/images.tar" "mario-app:$version" $others
cd "$out"
sha256sum VERSION compose.yaml nginx.conf install.sh README.md images.tar >SHA256SUMS
echo "Ready: $out (version $version)"
