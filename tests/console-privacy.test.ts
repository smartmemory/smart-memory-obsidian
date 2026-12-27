/**
 * What the plugin writes to the developer console may be copied into a bug report. One private word is in the
 * note, its path, the server address, the workspace, the key and in every error. It must never be in the console.
 */
import { inspect } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TExternalFile } from 'obsidian';
import { Notice, Plugin } from './__mocks__/obsidian';
import { AutolinkModal } from '../src/views/autolink-modal';
import { LineageModal } from '../src/views/lineage-modal';
import { LineagePanel } from '../src/views/lineage-panel';
import { RecallModal } from '../src/views/recall-modal';
import { SearchView } from '../src/views/search-view';
import { edgeWorkspace, recordLinks } from '../src/bridge/link-edges';
import { migrateLegacyFrontmatter, writeSmartMemoryFrontmatter } from '../src/bridge/frontmatter';
import { openMemory } from '../src/bridge/open-memory';
import { Connection } from '../src/connection';
import { DEFAULT_SETTINGS } from '../src/types';
import { isPathExcluded } from '../src/util/exclusions';
import { isOutsideVault } from '../src/util/external-file';
import { memoryServer, noteVault, settle as soon } from './helpers/note-server';
import { settle, startPlugin } from './helpers/running-plugin';

const net = vi.hoisted(() => ({ requestUrl: (_: any): Promise<any> => Promise.reject(new Error('no server')) }));
vi.mock('obsidian', async (original) => ({ ...(await original<any>()), requestUrl: (p: any) => net.requestUrl(p) }));
(globalThis as any).__SMARTMEMORY_VERSION__ = 'test';
vi.mock('../src/views/onboarding-modal', () => ({ OnboardingModal: class { open() {} }, showFirstIngestTour: vi.fn() }));
vi.mock('../src/views/graph-view', () => ({ GRAPH_VIEW_TYPE: 'smartmemory-graph', GraphView: class {} }));

const NOTE = 'Orchid/Orchid plan.md';
const BODY = 'The Orchid paragraph.';
/** An id is what the header of the note says, so it can be anything. */
const ID = 'Orchid words https://orchid.example/a';
const WORDS = 'Rejected "The Orchid paragraph." of Orchid/Orchid plan.md at https://orchid.example/memory';
const refusal = (status?: number) => Object.assign(new Error(WORDS), status === undefined ? {} : { status, body: WORDS });

let logged: unknown[][];
beforeEach(() => {
	logged = [];
	for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
		vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged.push(args); });
	}
	Notice.lastMessage = null;
});

/** Everything that was logged, as the console would show it. */
const consoleText = () => logged.map(args => args.map(arg => typeof arg === 'string' ? arg : inspect(arg, { depth: 6 })).join(' ')).join('\n');
/** Something was logged that says `about`, and nothing in the console is private. */
function expectSafe(about: RegExp) {
	expect(consoleText()).toMatch(about);
	expect(consoleText()).not.toMatch(/orchid/i);
	expect(logged.flat().filter(arg => typeof arg === 'object')).toEqual([]);
}

describe('saving a note', () => {
	function world() {
		const server = memoryServer('cloud');
		const vault = noteVault(server);
		vault.settings.workspaceId = 'ws-orchid';
		return { server, vault, save: (options = {}) => vault.save(NOTE, options).catch((err: unknown) => err) };
	}

	it('that works', async () => {
		const { vault, save } = world();
		vault.write(NOTE, BODY);
		await save({ skipEnrichment: false });
		await soon();
		expectSafe(/./);
	});

	it('that has no text', async () => {
		const { vault, save } = world();
		vault.write(NOTE, ' ');
		await save();
		expectSafe(/empty/);
	});

	it('whose header cannot be read', async () => {
		const { vault, save } = world();
		vault.write(NOTE, '---\nOrchid: [open\n---\n' + BODY);
		await save();
		expectSafe(/header|frontmatter/i);
	});

	it('that was edited while the server refuses to show or to remove the older item', async () => {
		const { server, vault, save } = world();
		vault.write(NOTE, BODY);
		await save();
		vault.write(NOTE, BODY + ' Changed.');
		server.memories.get.mockRejectedValueOnce(refusal(500));
		await save();
		vault.store.set(NOTE, 'older');
		server.memories.ingest.mockResolvedValueOnce({ item_id: 'newer', revision: 1 } as any);
		server.memories.delete.mockRejectedValueOnce(refusal(403));
		vault.write(NOTE, BODY + ' Again.');
		await save({ userInitiated: true });
		await soon();
		expectSafe(/the server failed \(500\)[\s\S]*refused \(403\)/);
	});

	it('whose header names a memory the server does not have', async () => {
		const { vault, save } = world();
		vault.write(NOTE, BODY, { resource: 'smartmemory://ws-orchid/gone' });
		await save();
		expectSafe(/no server item/);
	});

	it('whose header names a memory in private words', async () => {
		const { vault, save } = world();
		vault.write(NOTE, BODY, { resource: `smartmemory://ws-orchid/${encodeURIComponent(ID)}` });
		await save();
		expectSafe(/no server item/);
	});

	it.each([['found', [{ item_id: 'e', content: 'Orchid', link_type: 'CONTAINS_ENTITY' }]], ['not found', []]])('whose id is private, with entities %s', async (_name, neighbors) => {
		const { server, vault } = world();
		const file = vault.write(NOTE, BODY);
		server.items.set(ID, { content: BODY });
		vault.store.set(NOTE, ID);
		server.memories.getNeighbors.mockResolvedValue({ neighbors } as any);
		(vault.service as any).pollDelayMs = 0;
		await vault.service.enrichFile(file);
		expectSafe(/enrichment (complete|timed out)/);
	});

	it('whose new id is private', async () => {
		const { server, vault, save } = world();
		vault.write(NOTE, BODY);
		server.memories.ingest.mockResolvedValueOnce({ item_id: ID, revision: 1 } as any);
		await save({ skipEnrichment: false });
		vault.state.live = false;
		expectSafe(/enrichment/);
	});

	it.each([
		['refused', { admission_error: { code: 'orchid_rule', message: WORDS } }],
		['answered without an item', { run_id: 'run_1' }],
	])('that is %s', async (_name, receipt) => {
		const { server, vault, save } = world();
		vault.write(NOTE, BODY);
		server.memories.ingest.mockResolvedValueOnce(receipt as any);
		expect(await save()).toBeInstanceOf(Error);
		expectSafe(/not saved|not mapped/);
	});

	it('that fails after the connection changed', async () => {
		const { server, vault, save } = world();
		vault.write(NOTE, BODY);
		server.memories.ingest.mockImplementationOnce(async () => { vault.state.live = false; throw refusal(503); });
		await save();
		expectSafe(/the server failed \(503\)/);
	});

	it('whose entities cannot be read', async () => {
		const { server, vault, save } = world();
		vault.write(NOTE, BODY);
		server.memories.getNeighbors.mockRejectedValue(refusal(429));
		await save({ skipEnrichment: false });
		await vi.waitFor(() => expect(consoleText()).toMatch(/too many requests/), 5000);
		expectSafe(/too many requests \(429\)/);
		vault.state.live = false;
	}, 10_000);
});

describe('the header of a note', () => {
	const settings = { ...DEFAULT_SETTINGS, workspaceId: 'ws-orchid', writeSmartMemoryExtension: true };
	const write = (fm: any) => writeSmartMemoryFrontmatter({ fileManager: { processFrontMatter: async (_: unknown, fn: any) => fn(fm) } } as any,
		{ path: NOTE } as any, { id: 'item-1', entities: [{ name: 'Orchid' }], relations: [{ type: 'LINKS_TO', target: 'Orchid' }] } as any, settings);

	it.each([
		['an extension that is text', { smartmemory: 'Orchid' }],
		['edges that are no list', { smartmemory: { edges: { Orchid: 1 } } }],
		['kept data that is text', { smartmemory: { preserved: 'Orchid' }, smartmemory_entities: ['Orchid'] }],
	])('is not written with %s', async (_name, fm) => {
		expect((await write(fm)).ok).toBe(false);
		expectSafe(/header|frontmatter|smartmemory/i);
	});

	it('keeps an old id that cannot be moved', () => {
		migrateLegacyFrontmatter({ resource: 'https://orchid.example/doc', smartmemory_id: 'item-1' }, 'ws-orchid');
		expectSafe(/retained|kept/);
	});

	it('does not take links to notes that are not saved, or without a workspace', async () => {
		const plugin: any = { settings: { ...settings, mode: 'lite', workspaceId: '', apiUrl: 'https://orchid.example' }, app: { vault: { getAbstractFileByPath: () => null } } };
		net.requestUrl = async () => { throw refusal(); };
		vi.stubGlobal('fetch', net.requestUrl);
		await edgeWorkspace(plugin);
		vi.unstubAllGlobals();
		expect(recordLinks(plugin, '', BODY, [NOTE]).missing).toContain(NOTE);
		expectSafe(/not recorded/);
	});
});

describe('without a server', () => {
	it('names no path of an excluded note or one outside the vault', () => {
		expect(isPathExcluded(NOTE, { excludeFolders: ['Orchid'] }, 'ingest-file')).toBe(true);
		expect(isOutsideVault(Object.assign(new (TExternalFile as any)(), { path: NOTE }))).toBe(true);
		expectSafe(/ingest-file[\s\S]*outside the vault/);
	});

	it('ends a connection whose listener fails', async () => {
		const connection = new Connection();
		connection.onEnd(() => { throw refusal(); });
		connection.end();
		await expect(connection.guard(fetch)('https://orchid.example/memory/list?q=orchid')).rejects.toMatchObject({ name: 'AbortError' });
		expectSafe(/connection/);
	});
});

describe('the running plugin', () => {
	let world: Awaited<ReturnType<typeof startPlugin>>;
	/** What the server says to everything. */
	const server = (answer: (p: { url: string; method: string }) => unknown) => {
		net.requestUrl = async (p) => {
			const body = answer(p);
			return { status: 200, headers: { 'content-type': 'application/json' }, text: JSON.stringify(body) };
		};
	};
	const refusing = (status: number) => {
		net.requestUrl = async () => ({ status, headers: { 'content-type': 'application/json' }, text: JSON.stringify({ detail: WORDS }) });
	};
	const command = async (id: string) => { const done = world.commands.get(id).callback(); await vi.advanceTimersByTimeAsync(3000); await done; };

	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
		(Plugin.prototype as any).registerEvent = () => {};
		world = await startPlugin(net, { settings: { ...DEFAULT_SETTINGS, apiKey: 'key-orchid', apiUrl: 'https://orchid.example', workspaceId: 'ws-orchid',
			hasCompletedOnboarding: true, enrichmentPollIntervalMs: 0 } }, NOTE);
		await world.app.vault.modify(world.file, BODY);
	});
	afterEach(async () => { world.plugin.onunload(); vi.useRealTimers(); await world.close(); });

	it('starts, and is connected to another server', async () => {
		const waiting = world.plugin.client.memories.get('item-a').catch(() => {});
		await world.change({ apiUrl: 'https://other-orchid.example' });
		for (const r of world.requests) r.answer({ item_id: 'item-a' });
		await settle();
		expectSafe(/load state/);
		void waiting;
	});

	it.each([
		['Recall', () => new RecallModal(world.app, world.plugin, 'Orchid').onOpen()],
		['Lineage', () => new LineageModal(world.app, world.plugin, 'item-a').onOpen()],
		['Open', () => openMemory(world.plugin, { itemId: 'item-z', content: BODY, title: 'Orchid' } as any)],
		['the search pane', async () => {
			const view = await world.open('smartmemory-search', new SearchView({} as any, world.plugin));
			view.inputEl.value = 'Orchid';
			view.onQueryChange();
			await vi.advanceTimersByTimeAsync(400);
		}],
		['a side panel', () => world.open('smartmemory-lineage', new LineagePanel({} as any, world.plugin))],
		['a save by hand', () => command('ingest-current-note')],
		['an automatic save', () => { const events = world.plugin.vaultEvents; return events.runAutoIngest(world.file, 'auto-modify'); }],
		['Auto-link', () => command('autolink-current-note')],
		['the diagnosis', () => command('diagnose-loop')],
		['the purge', () => command('purge-obsidian-origin')],
		['the purge of empty memories', () => command('purge-empty-memories')],
		['the count', () => world.plugin.refreshCount()],
	])('%s, refused by the server', async (_name, run) => {
		refusing(403);
		logged = [];
		const done = Promise.resolve(run()).catch(() => {});
		await vi.advanceTimersByTimeAsync(3000);
		await done;
		expectSafe(/refused \(403\)/);
	});

	it.each(['purge-obsidian-origin', 'purge-empty-memories'])('%s, when a memory cannot be removed', async (id) => {
		server(({ url, method }) => {
			if (method === 'DELETE') throw refusal(500);
			return url.includes('/list') ? { items: [{ item_id: ID, content: id.includes('empty') ? '' : BODY, origin: 'import:obsidian' }], total: 1 } : {};
		});
		await command(id);
		expectSafe(/the server failed \(500\)|unexpected error/);
	});

	it('the diagnosis', async () => {
		server(() => ({ items: [{ item_id: 'x', content: BODY, origin: 'orchid:plan' }], total: 1 }));
		world.plugin.mappingStore.set(NOTE, ID);
		await command('diagnose-loop');
		expectSafe(/diagnose/);
	});

	it.each([
		['no note has the name of an entity', 'Orchid entity', false],
		['the note does not mention it', 'Orchid target', true],
	])('Auto-link, when %s', async (_name, entity, hasNote) => {
		if (hasNote) world.add('Orchid target.md');
		const open = vi.spyOn(AutolinkModal.prototype, 'open').mockImplementation(() => {});
		server(() => ({ item_id: 'item-a', content: BODY, entities: [{ name: entity }] }));
		await command('autolink-current-note');
		expect(open).not.toHaveBeenCalled();
		expectSafe(/auto-?link/i);
	});

	it.each([
		['has no text', () => ({ item_id: ID, content: '' })],
		['cannot be read', () => { throw refusal(500); }],
	])('Open, when a memory with a private id %s', async (_name, answer) => {
		server(answer);
		const done = openMemory(world.plugin, { itemId: ID, content: BODY, title: 'Orchid' } as any);
		await vi.advanceTimersByTimeAsync(3000);
		await done;
		expectSafe(/no text|could not read/);
	});

	it('Open, when the note cannot be created', async () => {
		server(() => ({ item_id: ID, content: BODY }));
		world.app.vault.create = async () => { throw refusal(); };
		const done = openMemory(world.plugin, { itemId: ID, content: BODY, title: 'Orchid' } as any);
		await vi.advanceTimersByTimeAsync(3000);
		await done;
		expectSafe(/could not create/);
	});

	it('settings that cannot be written', async () => {
		world.plugin.saveData = async () => { throw refusal(); };
		world.plugin.surfaceIngestError(NOTE, WORDS);
		world.plugin.tab.startSave?.();
		await settle();
		expect(Notice.lastMessage).toBeTruthy();
		expectSafe(/not saved|not written|save/);
	});
});
