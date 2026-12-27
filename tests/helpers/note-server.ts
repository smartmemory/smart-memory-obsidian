/** A server and a vault in memory, for what a save does to the items on the server and to the ids in the notes. */
import { vi } from 'vitest';
import { parse, stringify } from 'yaml';
import { TFile } from 'obsidian';
import { IngestService, type IngestEvent, type IngestFileOptions } from '../../src/services/ingest';
import { MappingStore } from '../../src/bridge/mapping-store';
import { forgetNote } from '../../src/bridge/note-id';
import { DEFAULT_SETTINGS, EMPTY_MAPPINGS } from '../../src/types';

export type Kind = 'cloud' | 'lite';
export type Step = 'ingest' | 'delete' | 'get';
/** refused: not done. lost: done, but no answer comes and the request fails. silent: done, and nothing comes back at all. */
export type Break = 'refused' | 'lost' | 'silent';

export const settle = () => new Promise(r => setTimeout(r, 5));
export const PATH = 'Notes/a.md';

/** The service replaces the item of the same path in place. Lite does not know paths, and gives every save a new item, also for a text it has. */
export function memoryServer(kind: Kind) {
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
			const same = kind === 'cloud' ? [...items].find(([, i]) => i.path === context.source_path) : undefined;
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
export function noteVault(server: ReturnType<typeof memoryServer>) {
	const notes = new Map<string, { file: TFile; fm: Record<string, unknown>; body: string }>();
	let data = JSON.stringify(EMPTY_MAPPINGS);
	const state = { live: true, headerFails: false, writeFails: false };
	const ends = new Set<() => void>();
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
	const events: IngestEvent[] = [];
	const self = {
		app, state, events, settings, notes,
		store: new MappingStore(EMPTY_MAPPINGS),
		service: null as unknown as IngestService,
		/** What the plugin talks to. A test may put the real SDK here before start(). */
		client: { memories: server.memories } as any,
		start() {
			state.live = true;
			self.store = new MappingStore(JSON.parse(data));
			self.connect();
		},
		connect() {
			const { store } = self;
			self.service = new IngestService({
				client: self.client, app, mappingStore: store, settings,
				isLive: () => state.live,
				onEnd: (fn: () => void) => { ends.add(fn); return () => { ends.delete(fn); }; },
				onEvent: event => { events.push(event); },
				onMappingsChanged: async () => {
					if (state.writeFails) throw new Error('disk');
					data = JSON.stringify(store.toJSON());
				},
			});
		},
		/** The connection ends: another key, server or workspace. */
		end() {
			state.live = false;
			for (const fn of [...ends]) fn();
			ends.clear();
		},
		/** Another key for the same workspace: a new connection with the same list of notes. */
		reconnect() {
			self.end();
			state.live = true;
			const old = self.service as any;
			old.isLive = () => false;
			self.connect();
		},
		write(path: string, body: string, fm?: Record<string, unknown>) {
			const file = notes.get(path)?.file ?? Object.assign(new TFile(), { path, basename: path });
			notes.set(path, { file, fm: fm ?? notes.get(path)?.fm ?? {}, body });
			return file;
		},
		/** As vault-events does when a note is deleted or renamed. */
		remove(path: string) {
			const gone = notes.get(path)!;
			notes.delete(path);
			forgetNote(app, self.store, path);
			data = JSON.stringify(self.store.toJSON());
			return gone;
		},
		rename(from: string, to: string) {
			const note = notes.get(from)!;
			notes.delete(from);
			note.file.path = to;
			notes.set(to, note);
			self.store.handleRename(from, to);
			data = JSON.stringify(self.store.toJSON());
		},
		save(path: string, options: IngestFileOptions = {}) {
			return self.service.ingestFile(notes.get(path)!.file, { skipEnrichment: true, ...options });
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
