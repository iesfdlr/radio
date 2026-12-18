#!/bin/sh
# Pulls the app image from GHCR and starts it next to the running version, then retires the old
# one without cutting anyone off, and points the rathole tunnel (fdlr.srizan.dev) at the app.
#   doas sh deploy.sh        redeploy the latest image (for example after editing .env)
#   doas sh deploy.sh undo   point the tunnel back at AzuraCast
#   deploy.sh ci             used by GitHub Actions: reads a registry token and a commit SHA on stdin
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with doas"; exit 1; }
cd "$(dirname "$0")"
RATHOLE=/home/srizan/rathole
APP=127.0.0.1:3000

tunnel() {
	grep -qx "local_addr = \"$1\"" $RATHOLE/client.toml && return
	sed -i "s#^local_addr = .*#local_addr = \"$1\"#" $RATHOLE/client.toml
	(cd $RATHOLE && docker compose up -d --force-recreate)
}

if [ "${1:-}" = undo ]; then
	tunnel 127.0.0.1:80
	echo "fdlr.srizan.dev points at AzuraCast again"
	exit 0
fi

[ -f .env ] || { echo "Missing .env, copy .env.example and fill it in"; exit 1; }

# The old version keeps serving while the new image downloads.
if [ "${1:-}" = ci ]; then
	read -r token
	read -r sha
	echo "$sha" | grep -Eqx '[0-9a-f]{40}' || { echo "Bad commit SHA"; exit 1; }
	export IMAGE_TAG=$sha
	# The workflow's token expires when the job ends, so it is never kept.
	echo "$token" | docker login ghcr.io -u github-actions --password-stdin >/dev/null
	docker compose pull web
	docker logout ghcr.io >/dev/null
	# A manual redeploy (no token, so no pull) reuses whatever CI deployed last.
	docker tag "ghcr.io/iesfdlr/radio:$sha" ghcr.io/iesfdlr/radio:latest
else
	docker compose pull web 2>/dev/null || echo "Could not pull, using the image already here"
fi
docker compose rm -f web >/dev/null # versions that finished draining earlier
old=$(docker compose ps -q web)
running=$(echo "$old" | grep -c . || true)

# Both versions listen on the same port (SO_REUSEPORT) until the old one stops listening.
docker compose up -d --no-deps --no-recreate --scale web=$((running + 1)) web
new=$(docker compose ps -q web | grep -vxF "${old:-none}")
for _ in $(seq 30); do
	docker logs "$new" 2>&1 | grep -q Listening && break
	sleep 1
done
if ! docker logs "$new" 2>&1 | grep -q Listening; then
	echo "New version did not start, keeping the old one:"
	docker logs --tail 30 "$new"
	docker rm -f "$new" >/dev/null
	exit 1
fi

# The old version stops taking connections, keeps playing to its listeners for up to
# DRAIN_SECONDS, then exits; their players reconnect to the new version by themselves.
for container in $old; do
	docker update --restart=no "$container" >/dev/null
	docker kill -s TERM "$container" >/dev/null
done

tunnel $APP
sleep 2
if curl -s https://fdlr.srizan.dev/entrar | grep -q 'Radio FDLR'; then
	echo "OK: https://fdlr.srizan.dev is running the new version"
else
	echo "Public site did not answer, pointing the tunnel back at AzuraCast"
	tunnel 127.0.0.1:80
	exit 1
fi
