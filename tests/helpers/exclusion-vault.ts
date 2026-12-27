import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { createServer } from 'node:http';
import { parse as load, stringify as dump } from 'yaml';
import { MarkdownView, TFile, TFolder } from 'obsidian';
import { SmartMemoryClient } from '@smartmemory/sdk-js/core';
import SmartMemoryPlugin from '../../src/main';
import { Connection } from '../../src/connection';
import { Signal } from '../../src/util/signal';
import { noteWasDeleted } from '../../src/bridge/note-id';
import { MappingStore } from '../../src/bridge/mapping-store';
import { IngestService } from '../../src/services/ingest';
import { SearchService } from '../../src/services/search';
import { ContradictionService } from '../../src/services/contradiction';
import { PerIdCache } from '../../src/services/per-id-cache';
import { DEFAULT_SETTINGS } from '../../src/types';
import { textEditor } from './text-editor';

/** Host adapter only: notes live on disk and the real SDK uses loopback HTTP.
 * No real Obsidian runtime is available in Vitest. Never contact a live API. */
export async function exclusionVault(excluded: boolean, path = 'Private/note.md') {
	const root = mkdtempSync(resolve(tmpdir(), 'test_exclusions_'));
	const response: any = {
		item_id: 'item-1', memory_type: 'semantic', items: [], decisions: [], lineage: [],
		entities: [{ name: 'Target' }],
		neighbors: [{ item_id: 'entity-1', content: 'Target', link_type: 'CONTAINS_ENTITY' }],
	};
	/** What the 2.0 service answers to a save. */
	const saveReceipt = {
		schema_version: '1.1', subject: { kind: 'item_save', item_id: 'item-1' }, run_id: 'run_1',
		status_url: '/memory/status/run_1', processing_stage: 'received', execution_state: 'queued', outcome: null,
		terminal: false, result_availability: 'pending', status_version: 1, revision: 1,
	};
	const requests: Array<{ method: string; url: string; body: string }> = [];
	/** What the server answers when one memory is read, by its id. */
	const memories = new Map<string, { status?: number; body: unknown }>();
	const pending = new Set<Promise<unknown>>();
	let missing = false;
	let onRequest: ((url: string) => void) | undefined;
	const server = createServer(async (req, res) => {
		let body = '';
		for await (const chunk of req) body += chunk;
		requests.push({ method: req.method!, url: req.url!, body });
		onRequest?.(req.url!);
		if (missing && req.url === '/memory/item-1' && req.method === 'GET') {
			res.writeHead(404, { 'Content-Type': 'application/json' });
			res.end('{"detail":"missing"}');
			return;
		}
		const one = req.method === 'GET' && memories.get(req.url!.replace('/memory/', ''));
		if (one) {
			res.writeHead(one.status ?? 200, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify(one.body));
			return;
		}
		if (req.method === 'POST' && req.url === '/memory/search') {
			// As the service does: never more than was asked for.
			res.writeHead(200, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify({ ...response, items: response.items.slice(0, JSON.parse(body).top_k) }));
			return;
		}
		res.writeHead(200, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify(req.method === 'POST' && req.url === '/memory/ingest' ? saveReceipt : response));
	});
	await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
	const base = `http://127.0.0.1:${(server.address() as any).port}`;
	let apiCalls = 0;
	const client = new SmartMemoryClient({
		apiBaseUrl: base, mode: 'none', storage: 'memory',
		fetchFn: async (input: any, init: any) => {
			if (new URL(String(input)).origin !== base) throw new Error('Non-loopback request blocked');
			apiCalls++;
			const flight = fetch(input, init);
			pending.add(flight);
			try { return await flight; } finally { pending.delete(flight); }
		},
	});
	const file = Object.assign(new TFile(), { path, basename: 'note', name: 'note.md' });
	const parent = Object.assign(new TFolder(), { path: dirname(path), children: [file] });
	file.parent = parent;
	const initial = '---\nsmartmemory_id: item-1\nsmartmemory_type: semantic\n---\nTarget is mentioned in this private paragraph.\n';
	const diskPath = (p: string) => resolve(root, p);
	function put(p: string, text: string) {
		mkdirSync(dirname(diskPath(p)), { recursive: true });
		writeFileSync(diskPath(p), text);
	}
	put(path, initial);
	const files = [file];
	let writes = 0;
	const read = (f: TFile) => readFileSync(diskPath(f.path), 'utf8');
	const frontmatter = (f: TFile) => load(read(f).match(/^---\n([\s\S]*?)\n---/)?.[1] || '') || {};
	const handlers = new Map<string, (...args: any[]) => any>();
	const cleanups: Array<() => void> = [];
	const commands = new Map<string, any>();
	const view: any = Object.assign(new MarkdownView(), {
		file, containerEl: document.createElement('div'),
		getMode: () => 'source',
	});
	view.editor = textEditor(() => read(view.file), text => { writes++; put(view.file.path, text); }, initial.length);
	view.leaf = { view };
	let activeFile = file;
	/** Calls everyone who listens, in order, as Obsidian does. */
	const listen = (event: string, callback: any) => {
		const others = handlers.get(event);
		handlers.set(event, others ? (...args) => { others(...args); return callback(...args); } : callback);
	};
	const app: any = {
		vault: {
			on: listen,
			read: async (f: TFile) => read(f), getMarkdownFiles: () => files,
			modify: async (f: TFile, text: string) => { writes++; put(f.path, text); },
			process: async (f: TFile, fn: (data: string) => string) => {
				const before = await app.vault.read(f);
				const after = fn(before);
				if (after !== before) await app.vault.modify(f, after);
				return after;
			},
			getAbstractFileByPath: (p: string) => files.find(f => f.path === p) || null, getConfig: () => undefined,
			createFolder: async (p: string) => { mkdirSync(diskPath(p), { recursive: true }); },
			create: async (p: string, text: string) => {
				writes++; put(p, text);
				const created = Object.assign(new TFile(), { path: p });
				files.push(created);
				return created;
			},
		},
		metadataCache: { getFileCache: (f: TFile) => ({ frontmatter: frontmatter(f) }) },
		fileManager: { generateMarkdownLink: (f: TFile, _source: string, _sub?: string, text?: string) =>
			`[[${f.path.replace(/\.md$/, '')}${text ? `|${text}` : ''}]]`,
		processFrontMatter: async (f: TFile, fn: any) => {
			const fm = frontmatter(f);
			fn(fm);
			writes++;
			put(f.path, `---\n${dump(fm)}---\n${read(f).replace(/^---\n[\s\S]*?\n---\n/, '')}`);
		} },
		workspace: {
			on: listen,
			getActiveFile: () => activeFile, getActiveViewOfType: () => view,
			iterateAllLeaves: (fn: any) => fn(view.leaf), getLeaf: () => ({ openFile: async () => {} }),
		},
	};
	const settings = { ...DEFAULT_SETTINGS, workspaceId: 'test-exclusions',
		excludeFolders: excluded ? [' ./PRIVATE// '] : [], autoIngestOnSave: true, autoIngestOnCreate: true,
		ingestDebounceMs: 500, inlineSuggestionsEnabled: true, contradictionBannerEnabled: true };
	const plugin: any = Object.assign(Object.create(SmartMemoryPlugin.prototype), {
		app, settings, client, connection: new Connection(), otherMappings: new Map(), mappingsScope: 'test',
		noteDeleted: new Signal(), noteChanged: new Signal(), mappingStore: new MappingStore({ fileToMemory: {}, memoryToFile: {}, entityToFile: {}, contentHashes: {} }),
		panelCache: new PerIdCache(), saveMappings: async () => {}, capabilityAvailable: () => true,
		registerEvent: () => {}, register: (fn: any) => cleanups.push(fn),
		addCommand: (cmd: any) => commands.set(cmd.id, cmd),
	});
	const service = new IngestService({ client, app, settings, mappingStore: plugin.mappingStore, pollDelayMs: 0, pollMaxAttempts: 1 });
	const enrich = service.enrichFile.bind(service);
	const background = new Set<Promise<unknown>>();
	service.enrichFile = file => {
		const flight = enrich(file);
		background.add(flight);
		void flight.finally(() => background.delete(flight));
		return flight;
	};
	plugin.ingestService = service;
	plugin.searchService = new SearchService(client, id => noteWasDeleted(plugin, id));
	plugin.contradictionService = new ContradictionService(client);
	return {
		plugin, service, app, file, view, settings, requests, memories, commands, handlers, read, root, response,
		get apiCalls() { return apiCalls; }, get writes() { return writes; }, initial,
		map: () => plugin.mappingStore.set(file.path, 'item-1'),
		/** Puts another note into the vault. */
		add: (p: string, text = 'Some text.\n') => {
			put(p, text);
			const added = Object.assign(new TFile(), { path: p, basename: p.split('/').pop()!.replace(/\.md$/, '') });
			files.push(added);
			return added;
		},
		remove: (p: string) => { files.splice(files.findIndex(f => f.path === p), 1); },
		missing: () => { missing = true; },
		onRequest: (fn: (url: string) => void) => { onRequest = fn; },
		activate: (f: TFile) => { activeFile = f; view.file = f; },
		async flush() { while (pending.size || background.size) await Promise.all([...pending, ...background]); },
		async close() {
			for (const fn of cleanups) fn();
			try { await this.flush(); } finally {
				server.closeAllConnections();
				try {
					await new Promise<void>((r, reject) => server.close(e => e ? reject(e) : r()));
				} finally { rmSync(root, { recursive: true, force: true }); }
			}
		},
	};
}
