# Tier 2 E2E — Real Obsidian Electron Harness

**Status:** BUILT (2026-06-05), on Obsidian 1.16.2 and 1.5.3 since 2.0.8 (2026-12-25).
**Tracked by:** [`DIST-OBSIDIAN-E2E-2`](../../../smart-memory-docs/docs/features/DIST-OBSIDIAN-E2E-2/plan.md).

```bash
pnpm run test:e2e-electron         # all electron specs, current Obsidian
# env: OBSIDIAN_VERSION=1.5.3  another version listed in obsidian-versions.json
#      OBSIDIAN_BIN=<path>   use this binary instead of a fetched one
#      E2E_MAIN_JS=<path>    install this bundle instead of main.js (to compare two builds)
#      LARGE_VAULT_NOTES=100 size of the vault in large-vault.electron.spec.ts, default 1000
#      E2E_VERBOSE=1         log every mock-backend request
#      E2E_SKIP_BUILD=1      skip the plugin rebuild (use existing main.js)
```

## Why this exists separately from `tests/`

Tier 1 (`tests/decisions-panel-e2e.test.ts` + siblings) runs under Vitest+jsdom
and a polyfilled `HTMLElement.prototype`. It catches DOM render correctness,
SDK call shape, lifecycle handling, error paths, cache behavior — about 80%
of the verification value at ~5% of the engineering cost.

Tier 2 catches the remaining 20% — things that depend on Obsidian's actual
runtime: Workspace event timing, plugin-load-without-console-errors,
command-palette registration, real panel reveal in the sidebar, and the
`active-leaf-change` refresh path against the **real** Workspace (not a stub).

## Which Obsidian it runs

`obsidian-versions.json` names the current version, the oldest supported one
(equal to `minAppVersion`) and the SHA-256 of each download. `fetch-obsidian.mjs`
fetches them from Obsidian's own GitHub releases into `.obsidian-app-cache/`
(gitignored) and checks the sum. Your installed Obsidian is never used. The
version is read back inside the running app, printed, and compared with the one
asked for. For a new Obsidian: add its version and sum, set `current`, run all
specs on both versions.

## How it boots Obsidian (the hard part)

Obsidian has no `--open-vault` flag and is a hardened packaged app. Two gotchas
shaped this harness:

1. **Playwright's `_electron.launch` does not work.** It attaches to the
   Electron *main* process via the Node inspector (`--inspect`), but Obsidian
   ships with the `EnableNodeCliInspectArguments` Electron fuse disabled, so
   `--inspect` is ignored and the launch never connects. Instead, the fixture
   (`obsidian-app.ts`) **spawns Obsidian with `--remote-debugging-port=0`,
   parses the `DevTools listening on ws://…` endpoint, and
   `chromium.connectOverCDP()`s to the renderer** — driving the window as a
   normal Playwright `Page`.
2. **Obsidian hot-updates its app layer on boot and relaunches**, which severs
   the CDP connection. The seeded `<userData>/obsidian.json` sets
   **`updateDisabled: true`**, pinning the bundled app asar so no update +
   relaunch happens. The per-run userData dir is also wiped first, so a leftover
   downloaded `obsidian-<ver>.asar` can't trigger the two-stage installer→app
   relaunch.

Each test gets its own copy of the vault. The vault is opened by seeding `<userData>/obsidian.json` with the fixture vault
registered `open: true`. The plugin is pre-installed (`install-plugin.ts`) and
pre-configured via `data.json` (apiUrl → local mock, onboarding completed,
background ingest/sweeps off) written per-run by the fixture.

## Files

| File | Role |
|---|---|
| `obsidian-app.ts` | Playwright fixture: spawn Obsidian, connectOverCDP, expose `{ page, consoleErrors, mockRequests, openNote, runCommand, ... }`. |
| `mock-backend.ts` | HTTP mock for the SmartMemory API: a small working store for save, search and graph, and canned data for the panels. The only network dependency. |
| `install-plugin.ts` | Build + copy `main.js`/`manifest.json`/`styles.css` into the fixture vault. |
| `fetch-obsidian.mjs`, `obsidian-versions.json` | The Obsidian builds to test on, their sums, and the download. |
| `global-setup.ts` | Runs `install-plugin` once before the suite. |
| `playwright.config.ts` | `testMatch: *.electron.spec.ts`, `workers: 1` (Electron is heavy; serialize). |
| `fixture-vault/` | Committed test vault. Generated plugin binaries under `.obsidian/plugins/` are gitignored. |
| `smoke.electron.spec.ts` | Plugin loads into the vault; zero console errors. |
| `panels.electron.spec.ts` | Commands registered; panel reveals; render + `active-leaf-change` refresh against the real Workspace. |
| `features.electron.spec.ts` | One test per feature: connect, save, search, backlinks, graph, auto-link, settings, start of the app. |
| `large-vault.electron.spec.ts` | 1,000 notes: times and longest stall of the window for switch-on, first sync, search, graph and restart. |

## Running

Local only, by design — Obsidian has no headless mode, so this is a developer
gate (`pnpm run test:e2e-electron`) run on a Mac, not
a CI job. Tier 1 (`npm test`, Vitest/jsdom) remains the fast, CI-friendly tier.
