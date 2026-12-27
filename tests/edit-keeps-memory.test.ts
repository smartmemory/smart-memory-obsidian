/**
 * An edited note never loses its memory: the new text is saved first, and only
 * then is an older item removed. Every step is broken once here, and the next
 * save must leave exactly one item, with the newest text.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse, stringify } from 'yaml';
import { TFile } from 'obsidian';
import { IngestService, type IngestFileOptions } from '../src/services/ingest';
import { MappingStore } from '../src/bridge/mapping-store';
import { noteWasDeleted } from '../src/bridge/note-id';
import { DEFAULT_SETTINGS, EMPTY_MAPPINGS } from '../src/types';

type Kind = 'cloud' | 'lite';
type Step = 'ingest' | 'delete' | 'get';
/** refused: not done. lost: done, but no answer comes and the request fails. silent: done, and nothing comes back at all. */
type Break = 'refused' | 'lost' | 'silent';

const settle = () => new Promise(r => setTimeout(r, 5));
const PATH = 'Notes/a.md';

/** The service replaces the item of the same path in place. Lite does not know paths, and answers a repeated text with the item it has. */
function memoryServer(kind: Kind) {
	const items = new Map<string, { content: string; path?: string }>();
	const calls: string[] = [];
	const breaks = new Map<Step, Break>();
	let made = 0;
	async function answer<T>(step: Step, run: () => T): Promise<T> {
		const broken = breaks.get(step);
		breaks.delete(step);
		if (broken === 'refused') throw Object.assign(new Error('refused'), { status: 503 });
		const result = run();
		await Promise.resolve();
		if (broken === 'lost') throw new TypeError('Network request failed: gone');
		if (broken === 'silent') return new Promise<never>(() => {});
		return result;
	}
	const missing = () => Object.assign(new Error('missing'), { status: 404 });
	const memories = {
		ingest: vi.fn((content: string, { context }: any) => answer('ingest', () => {
			const same = [...items].find(([, i]) => kind === 'cloud' ? i.path === context.source_path : i.content === content);
			const item_id = same?.[0] ?? `item-${++made}`;
			items.set(item_id, { content, path: context.source_path });
			calls.push(`save ${item_id}`);
			return { item_id, revision: 1 };
		})),
		delete: vi.fn((id: string) => answer('delete', () => {
			calls.push(`delete ${id}`);
			if (!items.delete(id)) throw missing();
		})),
		get: vi.fn((id: string) => answer('get', () => {
			if (!items.has(id)) throw missing();
			return { item_id: id, content: items.get(id)!.content };
		})),
		getNeighbors: vi.fn(async () => ({ neighbors: [] })),
	};
	return { kind, items, calls, breaks, memories, texts: () => [...items.values()].map(i => i.content) };
}

/** Obsidian with its notes and data.json. start() is a start of the app: only what was written is there. */
function vault(server: ReturnType<typeof memoryServer>) {
	const notes = new Map<string, { file: TFile; fm: Record<string, unknown>; body: string }>();
	let data = JSON.stringify(EMPTY_MAPPINGS);
	const state = { live: true, headerFails: false, writeFails: false };
	const app: any = {
		vault: {
			read: async (f: TFile) => {
				const { fm, body } = notes.get(f.path)!;
				return Object.keys(fm).length ? `---\n${stringify(fm)}---\n${body}` : body;
			},
			getAbstractFileByPath: (p: string) => notes.get(p)?.file ?? null,
			getMarkdownFiles: () => [...notes.values()].map(n => n.file),
		},
		metadataCache: { getFileCache: (f: TFile) => ({ frontmatter: notes.get(f.path)?.fm }) },
		fileManager: {
			processFrontMatter: async (f: TFile, fn: (fm: any) => void) => {
				if (state.headerFails) throw new Error('header');
				const fm = parse(stringify(notes.get(f.path)!.fm)) ?? {};
				fn(fm);
				notes.get(f.path)!.fm = fm;
			},
		},
	};
	const settings = { ...DEFAULT_SETTINGS, mode: server.kind, workspaceId: 'ws' };
	const self = {
		app, state, settings, notes,
		store: new MappingStore(EMPTY_MAPPINGS),
		service: null as unknown as IngestService,
		start() {
			state.live = true;
			self.store = new MappingStore(JSON.parse(data));
			const { store } = self;
			self.service = new IngestService({
				client: { memories: server.memories } as any, app, mappingStore: store, settings,
				isLive: () => state.live,
				onMappingsChanged: async () => {
					if (state.writeFails) throw new Error('disk');
					data = JSON.stringify(store.toJSON());
				},
			});
		},
		write(path: string, body: string, fm?: Record<string, unknown>) {
			const file = notes.get(path)?.file ?? Object.assign(new TFile(), { path, basename: path });
			notes.set(path, { file, fm: fm ?? notes.get(path)?.fm ?? {}, body });
			return file;
		},
		/** An edit and its automatic save. Does not wait for a save that never ends. */
		async edit(body: string, path = PATH, options: IngestFileOptions = {}) {
			const file = self.write(path, body);
			const done = self.service.ingestFile(file, { skipEnrichment: true, ...options }).catch((err: unknown) => err);
			await Promise.race([done, settle()]);
			await settle();
		},
	};
	self.start();
	return self;
}

beforeEach(() => {
	for (const level of ['debug', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});

describe.each<Kind>(['cloud', 'lite'])('an edit in %s mode', (kind) => {
	let server: ReturnType<typeof memoryServer>;
	let v: ReturnType<typeof vault>;
	beforeEach(async () => {
		server = memoryServer(kind);
		v = vault(server);
		await v.edit('one');
	});

	it('saves the new text before anything is removed, and leaves one item', async () => {
		await v.edit('two');
		expect(server.calls).toEqual(kind === 'cloud' ? ['save item-1', 'save item-1'] : ['save item-1', 'save item-2', 'delete item-1']);
		expect(server.texts()).toEqual(['two']);
		expect(server.items.has(v.store.getMemoryId(PATH)!)).toBe(true);
	});

	const STEPS: [string, (v: any, s: typeof server) => void][] = [
		['the save is refused', (_v, s) => { s.breaks.set('ingest', 'refused'); }],
		['the answer to the save is lost', (_v, s) => { s.breaks.set('ingest', 'lost'); }],
		['the save is never answered', (_v, s) => { s.breaks.set('ingest', 'silent'); }],
		['the look at the old item fails', (_v, s) => { s.breaks.set('get', 'refused'); }],
		['the header cannot be written', (v) => { v.state.headerFails = true; }],
		['the removal is refused', (_v, s) => { s.breaks.set('delete', 'refused'); }],
		['the answer to the removal is lost', (_v, s) => { s.breaks.set('delete', 'lost'); }],
		['the removal is never answered', (_v, s) => { s.breaks.set('delete', 'silent'); }],
		['the connection is left during the save', (v, s) => {
			const { ingest } = s.memories;
			const real = ingest.getMockImplementation()!;
			ingest.mockImplementationOnce(async (...args: any[]) => { const r = await (real as any)(...args); v.state.live = false; return r; });
		}],
	];
	it.each(STEPS)('when %s, a good copy stays, and the next save after a restart leaves one', async (_name, breakIt) => {
		breakIt(v, server);
		await v.edit('two');
		expect(server.texts().some(t => t === 'one' || t === 'two')).toBe(true);
		v.state.headerFails = false;
		server.breaks.clear();
		v.start();
		await v.edit('three');
		expect(server.texts()).toEqual(['three']);
		expect(v.store.getMemoryId(PATH)).toBe([...server.items.keys()][0]);
	});

	it('nothing is removed while the new id is not written down', async () => {
		v.state.writeFails = true;
		await v.edit('two');
		expect(server.memories.delete).not.toHaveBeenCalled();
	});

	it('an item that was removed on the server is not uploaded again by itself', async () => {
		server.items.clear();
		await v.edit('two');
		expect(server.texts()).toEqual([]);
		await v.edit('two', PATH, { userInitiated: true });
		expect(server.texts()).toEqual(['two']);
	});
});

describe('the older item of an edit in Lite', () => {
	let server: ReturnType<typeof memoryServer>;
	let v: ReturnType<typeof vault>;
	beforeEach(async () => {
		server = memoryServer('lite');
		v = vault(server);
		await v.edit('one');
	});

	it('is not found any more while it still waits for its removal', async () => {
		server.breaks.set('delete', 'refused');
		await v.edit('two');
		expect(noteWasDeleted({ app: v.app, settings: v.settings, mappingStore: v.store }, 'item-1')).toBe(true);
	});

	it('stays when the old text is typed again before it was removed', async () => {
		server.breaks.set('delete', 'refused');
		await v.edit('two');
		await v.edit('one');
		expect(server.texts()).toEqual(['one']);
	});

	it('stays when another note still has it', async () => {
		v.write('Notes/copy.md', 'one', { ...v.notes.get(PATH)!.fm });
		await v.edit('two');
		expect(server.texts().sort()).toEqual(['one', 'two']);
	});

	it('does not come back as the memory of the note from an old header', async () => {
		v.state.headerFails = true;
		await v.edit('two');
		v.start();
		const { ownHeaderId } = await import('../src/bridge/note-id');
		expect(ownHeaderId({ app: v.app, settings: v.settings, mappingStore: v.store }, v.notes.get(PATH)!.file)).toBeNull();
	});

	it('a first save whose answer is lost does not leave a second item', async () => {
		server.breaks.set('ingest', 'lost');
		await v.edit('first', 'Notes/b.md');
		v.start();
		await v.edit('second', 'Notes/b.md');
		expect(server.texts().sort()).toEqual(['one', 'second']);
	});
});
