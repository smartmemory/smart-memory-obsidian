# SmartMemory for Obsidian

Bring [SmartMemory](https://smartmemory.ai)'s entity extraction, knowledge graph, multi-hop search, and contradiction detection into your Obsidian vault.

> **Requires a SmartMemory account.** A free tier is available (10,000 notes, 200 searches a day). Paid tiers unlock higher quotas and team workspaces. The one exception is Local (lite) mode, which talks to a SmartMemory Lite running on your own computer and needs no account.

## Features

- **Vault ingest:** turn any note into a structured memory item with extracted entities and relations.
- **Search & Recall:** multi-hop semantic search across your whole vault from a sidebar pane or a floating recall modal (assign it a hotkey in Settings → Hotkeys).
- **Entity backlinks:** auto-extracted entities become clickable chips that find every note referencing the same person, project, or concept.
- **Knowledge graph pane:** the graph of your workspace, notes and entities together, up to the node limit you set.
- **Auto-link:** propose `[[wikilinks]]` for entity mentions, or Markdown links if your vault is set to them (Settings → Files and links). The preview shows each link as it will be written. Code, headings, HTML and existing links are never modified. When the note changed since the preview, nothing is written.
- **Inline suggestions:** debounced "Related: [[Note A]], [[Note B]]" widget while you type (opt-in).
- **Contradiction banner:** when a memory has been superseded server-side, you see it inline with a "View derivation history" button.

## Install

### From the Obsidian Community directory

Open Settings → Community plugins → Browse, search for "SmartMemory", then select Install and Enable.

### Via BRAT

1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin from the community directory.
2. Open BRAT settings → "Add Beta Plugin" → paste `smartmemory/smart-memory-obsidian` → Add.
3. Enable "SmartMemory" in Settings → Community plugins.

### Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/smartmemory/smart-memory-obsidian/releases/latest).
2. Drop them into `<your-vault>/.obsidian/plugins/smartmemory/`. If your vault uses another configuration folder, use that one instead of `.obsidian`.
3. Enable "SmartMemory" in Settings → Community plugins.

## Setup

1. Create a SmartMemory account at [www.smartmemory.ai](https://www.smartmemory.ai) and copy your API key from Settings → API Keys.
2. In Obsidian: Settings → SmartMemory → paste the API key. It is saved as you type. The workspace is found from the key. Fill in "Workspace ID override" only if you want another one of your workspaces.
3. Status-bar dot turns green once connected.

For a SmartMemory Lite on the same computer, set Mode to "Local (lite)" instead. No key is needed.

The API key can also be supplied via the `SMARTMEMORY_API_KEY` environment variable, which takes precedence over the settings field.

## Privacy & data

- Network calls go to the SmartMemory API URL in the settings (default: `https://api.smartmemory.ai`), with one exception that only you can start: the Wikipedia lookup in the graph pane's detail panel sends the entity's name to `en.wikipedia.org` when you press its button. Our [privacy policy](https://www.smartmemory.ai/privacy) says what happens to the data at SmartMemory.
- Note content sent on ingest, and the text sent on search and recall, is processed on the server for entity extraction and embedding. It lives in your SmartMemory workspace under your account.
- **The plugin can see the path of every note in your vault.** It lists the Markdown files to ingest a folder, to find the note that belongs to a memory, to suggest links to existing notes, and to read the memory ids already written in your notes. The list is not sent. A note is sent with its path when it is ingested, and never from an excluded folder.
- **The clipboard is written in one place.** The "Link" button of the graph pane copies a link to the current view when you press it. The plugin never reads the clipboard.
- The plugin keeps its settings, the API key (in plain text), and a list of note path, memory id and content hash in its `data.json`. With a local (Lite) server it also keeps the whole text of a note there while a save waits for an answer. If no answer comes, the text stays until a later save of that note is answered. That file syncs if you sync your vault's configuration folder.
- The graph pane's view choices (the type and relation filters, "show extracted", the cascade filter and the playback speed) are kept on this device for this vault and do not sync. They use Obsidian's own local storage, or the window's local storage on Obsidian before 1.8.7. No note content is kept there.
- The plugin does not collect telemetry. When it loads, it checks the connection (`GET /memory/list?limit=1` and `GET /health`) and, in cloud mode with no workspace set, finds your default workspace (`GET /auth/me`).
- Automatic ingest on save and on create and the check for superseded notes (when you open a note, and hourly) are on by default. They send note content or memory ids to the API. Inline suggestions send text while you type, once you turn them on. Each of these can be turned off in the plugin's settings.

## Quotas & free tier

- Free tier: **10,000 notes** and **200 searches a day**.
- At the note limit, new notes are not stored and the plugin shows an upgrade window.
- At the daily search limit, the search stops with a notice until the next day.
- Neither one changes your vault. The plugin never deletes a note from it.

## Settings reference

| Setting | Purpose |
|---------|---------|
| Mode | Cloud, or Local (lite) for a SmartMemory Lite on this computer |
| API URL / API key / Workspace ID override | Connection |
| Auto-ingest on save / on create | Send notes by themselves after you edit or create them |
| Exclude folders | Comma-separated path prefixes (e.g. `templates/, archive/`). A new install starts with `templates/` and your vault's configuration folder. Applies to all note sends and edits, including automatic ingest, recall, suggestions, and startup migration. Case-insensitive, includes subfolders, and accepts either slash style. An entry without a trailing `/` also matches sibling names that start with it (`Private` matches `PrivateArchive/`). Add `/` to match only that folder and its subfolders. |
| Keep notes OKF-conformant | Writes the `type` and `resource` fields to a note's frontmatter. `resource` ties the note to its memory |
| Write SmartMemory OKF extension | Also writes the extracted entities and relations, and the auto-links you accept, in one `smartmemory` block (off by default). A link to a note that is not saved in SmartMemory yet is not recorded there, and a notice says so |
| Enable inline suggestions / Suggestion frequency | Related notes while you type (off by default), after a pause of 1, 2 or 5 seconds |
| Show supersession banner | Warn when a note has been superseded |
| Default hops / Max nodes | How much the graph pane shows |

Empty or frontmatter-only notes are skipped by automatic ingest. Ingest current note
explains that the note is empty. Folder summaries count empty notes as skipped.

## Compatibility

- Obsidian **1.7.4** and above. Version 2.0.10 was tested in the real app on 1.7.4 and on 1.16.2. On an older Obsidian you get plugin version 2.0.9.
- A vault you open for the first time asks whether you trust its author. Choose "Trust author and enable plugins", otherwise Obsidian keeps every community plugin off.
- Desktop and mobile (the plugin sets `isDesktopOnly: false`). Mobile is supported, but the graph pane uses more bandwidth than the rest.

## Build from source

A clone of this repository is all you need. Use Node.js 24 (`.nvmrc`) with [pnpm](https://pnpm.io) 10, which
installs exactly what `pnpm-lock.yaml` says, or with npm:

```sh
pnpm install && pnpm run build     # or: npm install && npm run build
pnpm test                          # or: npm test
```

The build writes `main.js` and `styles.css`. Every package that ends up in `main.js` has an exact version in
`package.json`. The SmartMemory SDK comes from npm (`@smartmemory/sdk-js`). The graph view is not on npm, so a
built copy is in [`vendor/graph`](./vendor/graph/README.md) with its source commit and hashes.

A build stops when an installed package or the graph copy is not the pinned one. The first line of `main.js` says
what is in it:

```sh
head -n 1 main.js
# // SmartMemory SDK <version>, graph <commit>
```

`npm run dev` builds again on every change. `npx eslint .` runs the rules the
Obsidian community directory uses.

## Versioning and releases

The plugin is part of the SmartMemory 2.0 line and counts its own patch number
(2.0.9 works with every 2.0 service). Set it with `node scripts/set-version.mjs <x.y.z>`,
which updates `manifest.json`, `package.json` and `versions.json` together. The
pre-commit hook runs `node scripts/set-version.mjs --check` and refuses a commit
where the three disagree. Obsidian installs the GitHub release whose tag equals
the `manifest.json` version exactly (no `v` prefix), with `main.js`,
`manifest.json` and `styles.css` attached.

With the version commit on `main`, release in one of two ways:

- The **Release** workflow (Actions → Release → Run workflow) builds on GitHub, attests the three files and creates
  the release. It only starts by hand. Check a downloaded file with
  `gh attestation verify main.js --repo smartmemory/smart-memory-obsidian`.
- `scripts/release.sh 2.0.9 --notes release-notes.md` does the same from a local checkout, without the attestation.
  Add `--dry-run` to rehearse.

Both refuse a version mismatch, an existing tag, a build from other inputs than the pinned ones, and a build that
changes the committed `styles.css`.

## Issues & feedback

[github.com/smartmemory/smart-memory-obsidian/issues](https://github.com/smartmemory/smart-memory-obsidian/issues)

## License

MIT. See [LICENSE](./LICENSE).
