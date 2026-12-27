import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Notice, Plugin, Setting, TFolder } from './__mocks__/obsidian';
import { RecallModal } from '../src/views/recall-modal';
import { LineageModal } from '../src/views/lineage-modal';
import { SearchView } from '../src/views/search-view';
import { EntityView } from '../src/views/entity-view';
import { DEFAULT_SETTINGS } from '../src/types';
import { NOTE, settle, startPlugin } from './helpers/running-plugin';

const net = vi.hoisted(() => ({ requestUrl: (_: any): Promise<any> => Promise.reject(new Error('no server')) }));
vi.mock('obsidian', async (original) => ({ ...(await original<any>()), requestUrl: (p: any) => net.requestUrl(p) }));
(globalThis as any).__SMARTMEMORY_VERSION__ = 'test';
vi.mock('../src/views/onboarding-modal', () => ({ OnboardingModal: class { open() {} }, showFirstIngestTour: vi.fn() }));
vi.mock('../src/views/graph-view', () => ({ GRAPH_VIEW_TYPE: 'smartmemory-graph', GraphView: class {} }));

const receipt = {
	schema_version: '1.1', subject: { kind: 'item_save', item_id: 'new-in-a' }, run_id: 'run_1', status_url: '/memory/status/run_1',
	processing_stage: 'received', execution_state: 'queued', outcome: null, terminal: false,
	result_availability: 'pending', status_version: 1, revision: 1,
};

let world: Awaited<ReturnType<typeof startPlugin>>;

const start = (saved?: Record<string, unknown>) => startPlugin(net, saved);

const SWITCHES: [string, object][] = [
	['workspace', { workspaceId: 'ws-b' }],
	['API key', { apiKey: 'key-b' }],
	['server', { apiUrl: 'https://b.example' }],
];

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
	(Plugin.prototype as any).registerEvent = () => {};
	Notice.lastMessage = null;
	world = await start();
});
afterEach(async () => { world.plugin.onunload(); vi.useRealTimers(); await world.close(); });

describe.each(SWITCHES)('after another %s was set', (_name, change) => {
	it('an open Recall list closes, and a late answer is not shown', async () => {
		const shown = new RecallModal(world.app, world.plugin, 'question');
		const waiting = new RecallModal(world.app, world.plugin, 'question');
		shown.open();
		await settle();
		world.to('/memory/search').at(-1)!.answer([{ item_id: 'x', content: 'Secret of A', memory_type: 'semantic' }]);
		await settle();
		expect(shown.contentEl.textContent).toContain('Secret of A');
		waiting.open();
		await settle();
		await world.change(change);
		world.to('/memory/search').at(-1)!.answer([{ item_id: 'x', content: 'Secret of A', memory_type: 'semantic' }]);
		await settle();
		expect(shown.contentEl.textContent).toBe('');
		expect(waiting.contentEl.textContent).toBe('');
	});

	it('the search pane starts empty, asks nothing by itself and never shows the old answer', async () => {
		const view = await world.open('smartmemory-search', new SearchView({} as any, world.plugin));
		view.inputEl.value = 'question';
		view.entityEl.value = 'Entity of A';
		view.memoryTypeEl.value = 'decision';
		view.originEl.value = 'mcp:';
		view.onQueryChange();
		await vi.advanceTimersByTimeAsync(400);
		const [old] = world.to('/memory/search');
		await world.change(change);
		await vi.advanceTimersByTimeAsync(400);
		old.answer([{ item_id: 'x', content: 'Secret of A', memory_type: 'semantic', origin: 'import:obsidian' }]);
		await settle();
		expect(view.resultsEl.textContent).toBe('');
		expect([view.inputEl, view.entityEl, view.memoryTypeEl, view.originEl].map((el: any) => el.value)).toEqual(['', '', '', 'import:obsidian']);
		expect(world.to('/memory/search')).toHaveLength(1);
		view.inputEl.value = 'another question';
		view.onQueryChange();
		await vi.advanceTimersByTimeAsync(400);
		expect(world.to('/memory/search')).toHaveLength(2);
	});

	it('a question that was just typed is not sent to the new connection', async () => {
		const view = await world.open('smartmemory-search', new SearchView({} as any, world.plugin));
		view.inputEl.value = 'question for A';
		view.onQueryChange();
		await world.change(change);
		await vi.advanceTimersByTimeAsync(400);
		expect(world.to('/memory/search')).toHaveLength(0);
	});

	it('an answer to a panel does not fill the cache of the new connection', async () => {
		void world.plugin.panelCache.get('item-a', 'item', () => world.plugin.client.memories.get('item-a')).catch(() => {});
		await settle();
		const old = world.to('/item-a').at(-1)!;
		await world.change(change);
		old.answer({ item_id: 'item-a', content: 'Secret of A' });
		await settle();
		const fresh = vi.fn(async () => 'of the new one');
		expect(await world.plugin.panelCache.get('item-a', 'item', fresh)).toBe('of the new one');
	});

	it('the entity pane does not keep what the old connection said', async () => {
		const view = await world.open('smartmemory-entities', new EntityView({} as any, world.plugin));
		await settle();
		for (const r of world.to('/item-a')) r.answer({ item_id: 'item-a', content: 'Secret of A', entities: [{ name: 'Entity of A' }], neighbors: [] });
		await settle();
		expect(view.contentEl.textContent).toContain('Entity of A');
		const asked = world.to('/item-a').length;
		await world.change(change);
		for (const r of world.to('/item-a').slice(0, asked)) r.answer({});
		await settle();
		expect(view.contentEl.textContent).not.toContain('Entity of A');
	});

	it('nothing more is asked with the old connection', async () => {
		const { client } = world.plugin;
		await world.change(change);
		const asked = world.requests.length;
		void client.memories.get('item-a').catch(() => {});
		await settle();
		expect(world.requests.length).toBe(asked);
	});
});

describe('the list of notes and memories', () => {
	it('another workspace starts with its own, and going back finds the first one again', async () => {
		await world.change({ workspaceId: 'ws-b' });
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).not.toBe('item-a');
		world.plugin.mappingStore.set(NOTE, 'item-b');
		await world.change({ workspaceId: 'ws-a' });
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).toBe('item-a');
		await world.change({ workspaceId: 'ws-b' });
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).toBe('item-b');
	});

	it('both are there after a restart', async () => {
		await world.change({ workspaceId: 'ws-b' });
		world.plugin.mappingStore.set(NOTE, 'item-b');
		await world.plugin.saveMappings();
		const { data } = world;
		await world.close();
		world = await start(data);
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).toBe('item-b');
		await world.change({ workspaceId: 'ws-a' });
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).toBe('item-a');
	});

	it('a note renamed in one workspace is found in the other', async () => {
		await world.change({ workspaceId: 'ws-b' });
		world.plugin.mappingStore.set(NOTE, 'item-b');
		world.file.path = 'Notes/renamed.md';
		await world.app.vault.modify(world.file, 'Target is mentioned here.\n');
		world.handlers.get('rename')!(world.file, NOTE);
		await world.change({ workspaceId: 'ws-a' });
		expect(world.plugin.mappingStore.getMemoryId('Notes/renamed.md')).toBe('item-a');
	});

	it('data.json with another workspace, synced from another device, switches too', async () => {
		const next = { ...world.data, settings: { ...world.data.settings, workspaceId: 'ws-b' },
			mappingsScope: undefined, mappings: { fileToMemory: {}, memoryToFile: {}, entityToFile: {}, contentHashes: {} } };
		world.plugin.loadData = async () => next;
		await world.plugin.onExternalSettingsChange();
		await settle();
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).not.toBe('item-a');
	});
});

describe('a save that runs during the switch', () => {
	it('writes nothing into the note, and is remembered in the workspace it went to', async () => {
		world.plugin.mappingStore.handleDelete(NOTE);
		const before = world.read(world.file);
		void world.plugin.ingestService.ingestFile(world.file).catch(() => {});
		await settle();
		const save = world.to('/memory/ingest').at(-1)!;
		await world.change({ workspaceId: 'ws-b' });
		save.answer(receipt);
		await settle();
		expect(world.read(world.file)).toBe(before);
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).toBeNull();
		await world.change({ workspaceId: 'ws-a' });
		expect(world.plugin.mappingStore.getMemoryId(NOTE)).toBe('new-in-a');
	});

	it('tells the user that it was not finished', async () => {
		void world.plugin.ingestService.ingestFile(world.file, { force: true }).catch(() => {});
		await settle();
		await world.change({ workspaceId: 'ws-b' });
		expect(Notice.lastMessage).toMatch(/connection changed while notes were being saved/);
	});
});

it('says once per connection that notes of another workspace are saved anew', async () => {
	const seen = () => {
		Notice.lastMessage = null;
		world.plugin.ingestService.onEvent({ type: 'foreign-note', path: NOTE });
		return Notice.lastMessage;
	};
	expect(seen()).toMatch(/another workspace/);
	expect(seen()).toBeNull();
	await world.change({ workspaceId: 'ws-b' });
	expect(seen()).toMatch(/another workspace/);
});

describe('what is not a switch', () => {
	it('another setting keeps the connection, its requests and what is open', async () => {
		const modal = new RecallModal(world.app, world.plugin, 'question');
		modal.open();
		await settle();
		const { client } = world.plugin;
		await world.change({ showAutolinkPreview: false });
		world.to('/memory/search').at(-1)!.answer([{ item_id: 'x', content: 'Still here', memory_type: 'semantic' }]);
		await settle();
		expect(world.plugin.client).toBe(client);
		expect(modal.contentEl.textContent).toContain('Still here');
	});

	it('a half-typed workspace is not used by what still runs', async () => {
		Setting.drawn = [];
		world.plugin.tab.display();
		const field = Setting.drawn.find(s => s.name === 'Workspace ID override')!.controls[0];
		field.change('ws-');
		expect(world.plugin.settings.workspaceId).toBe('ws-a');
		field.change('ws-b');
		await vi.advanceTimersByTimeAsync(600);
		expect(world.plugin.settings.workspaceId).toBe('ws-b');
		expect(world.data.settings.workspaceId).toBe('ws-b');
	});
});

it('the banner over a note goes away with its connection', async () => {
	const banner = () => world.view.containerEl.querySelector('.smartmemory-contradiction-banner');
	for (const r of world.to('/item-a')) {
		r.answer({ item_id: 'item-a', neighbors: [{ item_id: 'newer', content: 'Newer in A', link_type: 'SUPERSEDED_BY', direction: 'outgoing' }] });
	}
	await settle();
	expect(banner()).not.toBeNull();
	await world.change({ workspaceId: 'ws-b' });
	expect(banner()).toBeNull();
});

it('a history window closes with its connection', async () => {
	const modal = new LineageModal(world.app, world.plugin, 'item-a');
	modal.open();
	await settle();
	await world.change({ workspaceId: 'ws-b' });
	expect(modal.contentEl.textContent).toBe('');
});

describe('a long command that the switch cut off does nothing in the new workspace', () => {
	const NEW_MAP = { fileToMemory: { [NOTE]: 'item-b' }, memoryToFile: { 'item-b': NOTE }, entityToFile: {}, contentHashes: {} };
	const lastCall = (method: string) => world.requests.filter(r => r.method === method).at(-1)!;
	const HEADER = 'smartmemory://ws-b/item-b';

	async function cutOff(run: () => Promise<void>, item: object, during: 'list' | 'delete') {
		let ended = false;
		const done = run().then(() => { ended = true; });
		await settle();
		const list = world.to('/memory/list').at(-1)!;
		if (during === 'delete') {
			list.answer({ items: [item, { ...item, item_id: 'item-2' }], total: 2 });
			await settle();
			expect(lastCall('DELETE').url).toContain('item-a');
		}
		const request = during === 'list' ? list : lastCall('DELETE');
		await world.change({ workspaceId: 'ws-b' });
		world.plugin.mappingStore.set(NOTE, 'item-b');
		await world.app.vault.modify(world.file, `---\nresource: ${HEADER}\n---\nText\n`);
		Notice.lastMessage = null;
		request.answer(during === 'list' ? { items: [item], total: 1 } : {});
		await settle();
		expect(ended).toBe(true);
		await done;
	}

	describe.each(['list', 'delete'] as const)('during a %s', (during) => {
		it('the purge of all notes', async () => {
			await cutOff(() => world.plugin.purgeObsidianOriginMemories(), { item_id: 'item-a', origin: 'import:obsidian', content: 'x' }, during);
			expect(world.plugin.mappingStore.toJSON().fileToMemory).toEqual(NEW_MAP.fileToMemory);
			expect(await world.app.vault.read(world.file)).toContain(HEADER);
			expect(Notice.lastMessage).toBeNull();
		});

		it('the purge of empty memories', async () => {
			await cutOff(() => world.plugin.purgeEmptyContentMemories(), { item_id: 'item-a', content: '' }, during);
			expect(world.plugin.mappingStore.toJSON().fileToMemory).toEqual(NEW_MAP.fileToMemory);
			expect(Notice.lastMessage).toBeNull();
		});
	});

	it('the diagnosis says nothing', async () => {
		await cutOff(() => world.plugin.diagnoseLoop(), {}, 'list');
		expect(Notice.lastMessage).toBeNull();
	});

	it('auto-link says nothing', async () => {
		const run = world.commands.get('autolink-current-note').callback();
		await settle();
		const request = world.to('/item-a').at(-1)!;
		await world.change({ workspaceId: 'ws-b' });
		Notice.lastMessage = null;
		request.answer({ item_id: 'item-a', entities: [] });
		await settle();
		await run;
		expect(Notice.lastMessage).toBeNull();
	});

	it('a history window that was closed stays empty', async () => {
		const modal = new LineageModal(world.app, world.plugin, 'item-a');
		modal.open();
		await settle();
		const request = world.to('/lineage').at(-1)!;
		await world.change({ workspaceId: 'ws-b' });
		request.answer({ lineage: [] });
		const setText = vi.spyOn(HTMLElement.prototype as any, 'setText');
		await settle();
		expect(setText).not.toHaveBeenCalled();
		setText.mockRestore();
	});

	it('a folder import does not count the notes it left as empty', async () => {
		(world.file as any).parent = Object.assign(new TFolder(), { children: [world.file] });
		const run = world.commands.get('ingest-folder').callback();
		await settle();
		expect(Notice.lastMessage).toContain('ingesting 1 notes');
		Notice.all = [];
		await world.change({ workspaceId: 'ws-b' });
		await run;
		expect(Notice.all.filter(text => text.includes('0 ingested'))).toEqual([]);
	});
});
