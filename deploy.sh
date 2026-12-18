#!/bin/sh
# Builds and starts the frontend, then points the rathole tunnel (fdlr.srizan.dev) at it.
# Run from this folder on the radio host: doas sh deploy.sh
# Undo: doas sh deploy.sh undo
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with doas"; exit 1; }
cd "$(dirname "$0")"
RATHOLE=/home/srizan/rathole

tunnel() {
	sed -i "s#^local_addr = .*#local_addr = \"$1\"#" $RATHOLE/client.toml
	(cd $RATHOLE && docker compose up -d --force-recreate)
}

if [ "${1:-}" = undo ]; then
	tunnel 127.0.0.1:80
	echo "fdlr.srizan.dev points at AzuraCast again"
	exit 0
fi

[ -f .env ] || { echo "Missing .env, copy .env.example and fill it in"; exit 1; }

docker compose up -d --build
for _ in $(seq 30); do
	curl -sf -o /dev/null http://127.0.0.1:3000/entrar && break
	sleep 1
done
curl -sf -o /dev/null http://127.0.0.1:3000/entrar || { echo "App did not start:"; docker compose logs --tail 30; exit 1; }

tunnel 127.0.0.1:3000
sleep 5
if curl -s https://fdlr.srizan.dev/entrar | grep -q 'Radio FDLR'; then
	echo "OK: https://fdlr.srizan.dev now requires login"
else
	echo "Public site did not answer, pointing the tunnel back at AzuraCast"
	tunnel 127.0.0.1:80
	exit 1
fi
