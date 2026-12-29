#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the locally built image tag}
name="relais-smoke-$$"
volume="$name-data"
settings=$(mktemp)

cleanup() {
  docker rm --force "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  rm -f -- "$settings"
}
trap cleanup EXIT

wait_for_health() {
  local status
  for ((attempt = 0; attempt < 60; attempt++)); do
    status=$(docker inspect --format '{{.State.Status}}/{{.State.Health.Status}}' "$name")
    case "$status" in
      running/healthy) return 0 ;;
      running/starting) sleep 1 ;;
      *) break ;;
    esac
  done
  printf 'Container did not become healthy (%s)\n' "$status" >&2
  docker logs "$name" >&2
  return 1
}

stop_within_ten_seconds() {
  timeout 10s docker stop --timeout 9 "$name" >/dev/null
  local exit_code
  exit_code=$(docker inspect --format '{{.State.ExitCode}}' "$name")
  [[ "$exit_code" == 0 || "$exit_code" == 143 ]]
}

cat > "$settings" <<'ENV'
APP_URL=http://localhost:3000
APP_PASSWORD=smoke-test-only-password
APP_SECRET=smoke-test-only-fake-secret-over-32-characters
DATA_DIR=./data
TZ=Europe/Paris
PORT=3000
ENV
docker volume create "$volume" >/dev/null
docker run --detach --name "$name" --publish 127.0.0.1::3000 \
  --env-file "$settings" --env DATA_DIR=/data \
  --mount "type=volume,source=$volume,target=/data" "$image" >/dev/null
wait_for_health

origin="http://$(docker port "$name" 3000/tcp)"
status=$(curl --silent --show-error --max-time 5 --output /dev/null --write-out '%{http_code}' \
  --header 'Content-Type: application/json' --data '{"embeds":[{"title":"Test Dokploy"}]}' \
  "$origin/api/webhooks/dokploy/fake-wrong-secret-for-smoke-test")
[[ "$status" == 404 ]]
login=$(curl --fail --silent --show-error --max-time 5 "$origin/connexion")
[[ "$login" == *'Mot de passe'* ]]

links=$(grep -oE '<link[[:space:]][^>]*>' <<< "$login")
stylesheet_href='[[:space:]]href="(/[^/"][^"]*)"'
found_stylesheet=false
while IFS= read -r link; do
  if [[ "$link" != *' rel="stylesheet"'* ]]; then
    continue
  fi
  [[ "$link" =~ $stylesheet_href ]]
  response=$(curl --fail --silent --show-error --max-time 5 --output /dev/null \
    --write-out '%{http_code} %{size_download} %{content_type}' "$origin${BASH_REMATCH[1]}")
  read -r status size content_type <<< "$response"
  [[ "$status" == 200 && "$size" -gt 0 ]]
  [[ "$content_type" == text/css || "$content_type" == 'text/css;'* ]]
  found_stylesheet=true
done <<< "$links"
[[ "$found_stylesheet" == true ]]

database=$(docker exec "$name" stat --format '%d:%i' /data/relais.db)
stop_within_ten_seconds
docker start "$name" >/dev/null
wait_for_health
[[ "$(docker exec "$name" stat --format '%d:%i' /data/relais.db)" == "$database" ]]
docker exec "$name" node -e 'const uid = process.getuid(); const proc = require("node:fs").readFileSync("/proc/1/status", "utf8"); const effectiveUid = proc.match(/^Uid:\s+\d+\s+(\d+)/m)?.[1]; if (uid === 0 || Number(effectiveUid) !== uid) { process.exit(1); }'
stop_within_ten_seconds
