#!/bin/sh
# Installs or updates Mario on a Linux server without internet access.
#
#   sudo sh install.sh <server-name> <admin-email>     first install
#   sudo sh install.sh                                 update
#
# Safe to run again: .env, certs/ and the data volumes are kept.
set -eu
cd "$(dirname "$0")"
umask 077

fail() { echo "ERROR: $*" >&2; exit 1; }
random_hex() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

command -v docker >/dev/null || fail "Docker is not installed"
docker info >/dev/null 2>&1 || fail "Docker is not running, or this user may not use it"
docker compose version >/dev/null 2>&1 || fail "The Docker Compose plugin is not installed"
[ "$(uname -m)" = x86_64 ] || fail "The images are for x86_64; this server is $(uname -m)"

server_name=${1:-}
admin_email=${2:-}
version=$(cat VERSION)

if [ ! -f .env ]; then
  [ -n "$server_name" ] && [ -n "$admin_email" ] ||
    fail "First install: sh install.sh <server-name> <admin-email>"
  port=${HTTPS_PORT:-443}
  url="https://$server_name"
  [ "$port" = 443 ] || url="$url:$port"
fi

if [ ! -f certs/server.crt ]; then
  [ -n "$server_name" ] || fail "certs/server.crt is missing; pass the server name to create one"
  command -v openssl >/dev/null ||
    fail "Put server.crt and server.key in certs/, or install openssl"
  case $server_name in
    *[!0-9.]*) san="DNS:$server_name" ;;
    *) san="IP:$server_name" ;;
  esac
  mkdir -p certs
  openssl req -x509 -newkey rsa:3072 -nodes -days 825 \
    -subj "/CN=$server_name" -addext "subjectAltName=$san" \
    -keyout certs/server.key -out certs/server.crt 2>/dev/null
  echo "Created a self-signed certificate; replace it with one from your organization."
fi

echo "Checking the package..."
sha256sum -c --quiet SHA256SUMS || fail "A file was damaged in transfer"
echo "Loading the images (a few minutes)..."
docker load -i images.tar

if [ ! -f .env ]; then
  cat >.env.new <<EOF
MARIO_VERSION=$version
APP_URL=$url
HTTPS_PORT=$port
MANAGE_DB_PASSWORD=$(random_hex 24)
WORK_DB_PASSWORD=$(random_hex 24)
AUTH_JWT_SECRET=$(random_hex 48)
ADMIN_EMAIL=$admin_email
ADMIN_PASSWORD=$(random_hex 12)
LOG_LEVEL=info
BASEMAP_WMTS_URL=
EOF
  mv .env.new .env
else
  sed -i "s/^MARIO_VERSION=.*/MARIO_VERSION=$version/" .env
fi

docker compose up -d --remove-orphans
docker compose exec -T nginx nginx -s reload >/dev/null 2>&1 || true

echo
echo "Mario is running: $(sed -n 's/^APP_URL=//p' .env)"
echo "The first admin's email and password are in $(pwd)/.env (ADMIN_EMAIL, ADMIN_PASSWORD)."
