# Graph viewer, built copy

`index.js` and `index.css` are built from the SmartMemory graph package, which is not on npm.
`SOURCE.json` names the repository, the commit and a hash of each file. A production build of the
plugin stops when a hash does not match, so do not edit these two files by hand.

The copy is plain, unminified JavaScript. It holds the graph view and its data adapter only. React,
Cytoscape and the layout packages are ordinary dependencies in the plugin's `package.json`.

Two things differ from the package itself:

- View choices are kept through a storage object the plugin passes in, not through the browser's own storage.
- The decision effects view is left out, because the plugin does not open it.

## Refresh

With a clean checkout of the graph repository at the wanted commit:

```bash
node scripts/vendor-graph.mjs /path/to/smart-memory-graph
npm run build
```

Add `--check` to the first command to compare the copy with a checkout and change nothing.

## Licence

MIT, the same licence and copyright holder as this plugin (see `LICENSE` in this folder). The graph
repository has no licence file of its own at this commit.
