#!/usr/bin/env bash
# Runs the in-app tests on Obsidian for Linux, inside a throwaway container with
# its own virtual display. No window opens on this machine.
#
#   tests/e2e-electron/run-linux.sh                    every spec, current Obsidian
#   OBSIDIAN_VERSION=1.5.3 tests/e2e-electron/run-linux.sh panels
#
# Arguments go to Playwright. It tests the last commit (HEAD) of this checkout and
# of the graph and SDK checkouts next to it, uncommitted changes are left out.
#
# Env:  OBSIDIAN_VERSION   one or more versions, "1.16.2 1.5.3" (default: current)
#       E2E_OUT            folder for pictures and traces of failed tests
#                          (default .obsidian-test-runs/linux, emptied first)
#       SMARTMEMORY_GRAPH_PATH, SMARTMEMORY_SDK_PATH   other checkouts to build with
#       LARGE_VAULT_NOTES, E2E_VERBOSE                 passed on to the tests
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(git -C "$HERE" rev-parse --show-toplevel)"
# The sibling checkouts sit next to the main checkout, also when this is a worktree.
SIBLINGS="$(dirname "$(dirname "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)")")"
GRAPH="${SMARTMEMORY_GRAPH_PATH:-$SIBLINGS/smart-memory-graph}"
SDK="${SMARTMEMORY_SDK_PATH:-$SIBLINGS/smart-memory-sdk-js}"
VERSIONS="${OBSIDIAN_VERSION:-$(node -p "require('$HERE/obsidian-versions.json').current")}"
OUT="${E2E_OUT:-$HERE/.obsidian-test-runs/linux}"
IMAGE="node:$(cat "$REPO/.nvmrc")-bookworm-slim"
NAME="obsidian-e2e-$$"
MAX_LOAD=15

had_image=1
docker image inspect "$IMAGE" >/dev/null 2>&1 || had_image=0
work="$(mktemp -d "${TMPDIR:-/tmp}/obsidian-e2e.XXXXXX")"
cleanup() {
	docker rm -f -v "$NAME" >/dev/null 2>&1 || true
	[ "$had_image" = 1 ] || docker image rm "$IMAGE" >/dev/null 2>&1 || true
	rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

wait_for_load() {
	while [ "$(uptime | sed 's/.*averages*: *//' | cut -d. -f1 | cut -d, -f1)" -ge "$MAX_LOAD" ]; do
		echo "[run-linux] load is $MAX_LOAD or more, waiting"
		sleep 30
	done
}

# Own copies of the committed state, nothing of this machine is mounted.
for pair in "smart-memory-obsidian=$REPO" "smart-memory-graph=$GRAPH" "smart-memory-sdk-js=$SDK"; do
	name="${pair%%=*}" path="${pair#*=}"
	[ -z "$(git -C "$path" status --porcelain)" ] || echo "[run-linux] WARNING: uncommitted changes in $path are not tested"
	git clone -q --depth 1 "file://$path" "$work/$name"
	echo "[run-linux] $name $(git -C "$work/$name" rev-parse HEAD)"
done

wait_for_load
docker run -d --init --name "$NAME" --memory 4g --memory-swap 4g --cpus 3 --shm-size 1g "$IMAGE" sleep infinity >/dev/null
docker exec "$NAME" sh -ec '
	apt-get update -qq
	DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
		ca-certificates curl git xvfb xauth fonts-liberation fonts-noto-core fonts-dejavu-core fonts-noto-color-emoji \
		libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 libsecret-1-0 libnotify4 >/dev/null
	mkdir /work && chown node:node /work' 2>&1 | grep -v '^debconf: ' || [ "${PIPESTATUS[0]}" = 0 ]
COPYFILE_DISABLE=1 tar -C "$work" --no-xattrs -cf - . | docker exec -i -u node "$NAME" tar -C /work -xf -
docker exec -u node -w /work "$NAME" sh -ec '
	for repo in smart-memory-sdk-js smart-memory-graph smart-memory-obsidian; do
		(cd $repo && npm install --ignore-scripts --no-package-lock --no-audit --no-fund --loglevel=error)
	done
	cd smart-memory-obsidian && npm run build'

rm -rf "$OUT"
mkdir -p "$OUT"
failed=0
for version in $VERSIONS; do
	wait_for_load
	echo "[run-linux] Obsidian $version"
	docker exec -u node -w /work/smart-memory-obsidian \
		-e OBSIDIAN_VERSION="$version" -e E2E_SKIP_BUILD=1 -e E2E_VERBOSE -e LARGE_VAULT_NOTES="${LARGE_VAULT_NOTES:-1000}" \
		-e LARGE_VAULT_SHOT="/work/out/$version/graph.png" -e LARGE_VAULT_DETAILS_SHOT="/work/out/$version/graph-details.png" \
		"$NAME" sh -ec '
		mkdir -p "/work/out/$OBSIDIAN_VERSION"
		OBSIDIAN_BIN="$(node tests/e2e-electron/fetch-obsidian.mjs "$OBSIDIAN_VERSION")"
		export OBSIDIAN_BIN
		code=0
		xvfb-run -a -s "-screen 0 1440x900x24 -nolisten tcp" \
			npx playwright test -c tests/e2e-electron/playwright.config.ts --workers=1 "$@" || code=$?
		[ ! -d tests/e2e-electron/.obsidian-test-runs/artifacts ] ||
			mv tests/e2e-electron/.obsidian-test-runs/artifacts "/work/out/$OBSIDIAN_VERSION/"
		exit $code' sh "$@" || failed=1
done
docker cp -q "$NAME:/work/out/." "$OUT"
echo "[run-linux] pictures and traces: $OUT"
exit "$failed"
