# Contributing

## Versioning

The plugin is part of the SmartMemory 2.0 line and counts its own patch number. Do not bump it per commit. At a release cut:

```bash
node scripts/set-version.mjs 2.0.9   # manifest.json, package.json, versions.json
```

## Hook behavior

`pnpm install` activates the husky pre-commit hook (`.husky/pre-commit`). It runs `node scripts/set-version.mjs --check`, which refuses a commit when `manifest.json`, `package.json` and `versions.json` disagree. It never changes the version. The legacy `.githooks/pre-commit` (`git config core.hooksPath .githooks`) runs the same check.

## Tests

```bash
pnpm test          # vitest run, all suites
pnpm run test:watch
pnpm run build     # esbuild → main.js and styles.css (commit styles.css when it changes)
pnpm exec eslint . # the rules of the Obsidian community directory, 0 findings expected
pnpm run test:e2e-electron                            # the real app, current version, in a container (Docker), no window opens
OBSIDIAN_VERSION=1.7.4 pnpm run test:e2e-electron     # the real app, oldest version we support
```

Before a release both versions of the real app must pass. `tests/e2e-electron/README.md` says how to move to a new Obsidian version.

## Bundle tag

`src/main.ts` prints the plugin version as `BUNDLE_TAG` at load, so the running bundle is identifiable from the Obsidian console. The build fills it in from `manifest.json`.
