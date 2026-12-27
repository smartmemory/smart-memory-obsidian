/** Which memory a note is: after it was deleted during its save, after it was copied, and in another workspace. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { noteMemoryId, noteWasDeleted } from '../src/bridge/note-id';
import { memoryServer, noteVault, PATH, settle, type Kind } from './helpers/note-server';

const COPY = 'Notes/a copy.md';
let server: ReturnType<typeof memoryServer>;
let v: ReturnType<typeof noteVault>;
const host = () => ({ app: v.app, mappingStore: v.store, settings: v.settings });
/** What went to the server with the last save. */
const sent = () => (server.memories.ingest.mock.calls.at(-1)![1] as any).context.okf;
const foreign = () => v.events.filter(e => (e as any).type === 'foreign-note');

beforeEach(() => {
	for (const level of ['debug', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});

/** Holds back the answer of the next call, which the server has already carried out. */
function hold(step: 'ingest' | 'get' | 'getNeighbors') {
	let release = () => {};
	const run = (server.memories[step] as any).getMockImplementation();
	(server.memories[step] as any).mockImplementationOnce(async (...args: unknown[]) => {
		const answer = await run(...args);
		await new Promise<void>(r => { release = r; });
		return answer;
	});
	return () => release();
}

describe.each<Kind>(['cloud', 'lite'])('a note deleted during its save, %s mode', (kind) => {
	beforeEach(() => { server = memoryServer(kind); v = noteVault(server); });

	it('does not come back when it is new', async () => {
		v.write(PATH, 'one');
		const release = hold('ingest');
		const saving = v.save(PATH);
		await settle();
		v.remove(PATH);
		release();
		await saving;
		expect(v.store.getMemoryId(PATH)).toBeNull();
		expect(noteWasDeleted(host(), 'item-1')).toBe(true);
		expect(v.notes.size).toBe(0);
		v.start();
		expect(noteWasDeleted(host(), 'item-1')).toBe(true);
	});

	it('does not come back when it was edited', async () => {
		await v.edit('one');
		v.write(PATH, 'two');
		const release = hold('ingest');
		const saving = v.save(PATH);
		await settle();
		v.remove(PATH);
		release();
		await saving;
		await settle();
		expect(v.store.getMemoryId(PATH)).toBeNull();
		for (const id of server.items.keys()) expect(noteWasDeleted(host(), id)).toBe(true);
		expect(server.texts()).toEqual(['two']);
	});

	it('does not come back when the connection ended too', async () => {
		v.write(PATH, 'one');
		const release = hold('ingest');
		const saving = v.save(PATH);
		await settle();
		v.remove(PATH);
		v.state.live = false;
		release();
		await saving;
		v.start();
		expect(v.store.getMemoryId(PATH)).toBeNull();
		expect(noteWasDeleted(host(), 'item-1')).toBe(true);
	});

	it('is not sent any more when it was deleted before', async () => {
		await v.edit('one');
		v.write(PATH, 'two');
		const release = hold('get');
		const saving = v.save(PATH);
		await settle();
		v.remove(PATH);
		release();
		await saving;
		expect(server.texts()).toEqual(['one']);
	});

	it('does not come back through its enrichment', async () => {
		await v.edit('one');
		server.memories.getNeighbors.mockResolvedValue({ neighbors: [{ item_id: 'e', content: 'Entity', link_type: 'CONTAINS_ENTITY' }] } as any);
		const release = hold('getNeighbors');
		(v.service as any).pollDelayMs = 0;
		const enriching = v.service.enrichFile(v.notes.get(PATH)!.file);
		await settle();
		const write = vi.spyOn(v.app.fileManager, 'processFrontMatter');
		v.remove(PATH);
		release();
		await enriching;
		expect(write).not.toHaveBeenCalled();
		expect(v.store.getEntityFile('Entity')).toBeNull();
	});

	it('a note that was only renamed keeps its memory', async () => {
		v.write(PATH, 'one');
		const release = hold('ingest');
		const saving = v.save(PATH);
		await settle();
		v.rename(PATH, 'Notes/b.md');
		release();
		await saving;
		expect(v.store.getMemoryId('Notes/b.md')).toBe('item-1');
		expect(noteWasDeleted(host(), 'item-1')).toBe(false);
	});
});

describe.each<Kind>(['cloud', 'lite'])('a copied note, %s mode', (kind) => {
	beforeEach(async () => {
		server = memoryServer(kind);
		v = noteVault(server);
		v.write(PATH, 'one', { type: 'semantic', smartmemory: { confidence: 0.4 } });
		await v.save(PATH);
		v.write(COPY, 'one', structuredClone(v.notes.get(PATH)!.fm));
	});

	it('does not bring the original back when that is deleted', async () => {
		v.remove(PATH);
		expect(noteWasDeleted(host(), 'item-1')).toBe(true);
		expect(noteMemoryId(host(), v.notes.get(COPY)!.file)).toBeNull();
		v.start();
		expect(noteWasDeleted(host(), 'item-1')).toBe(true);
		v.rename(COPY, 'Notes/c.md');
		expect(noteWasDeleted(host(), 'item-1')).toBe(true);
	});

	it('the original comes back when it is restored', () => {
		const gone = v.remove(PATH);
		v.write('Notes/restored.md', gone.body, gone.fm);
		expect(noteWasDeleted(host(), 'item-1')).toBe(false);
		expect(v.store.getMemoryId('Notes/restored.md')).toBe('item-1');
	});

	it.each([['stays', false], ['was deleted', true]])('becomes a memory of its own, without the id and envelope of the original, which %s', async (_name, deleted) => {
		if (deleted) v.remove(PATH);
		await v.edit('the copy, changed', COPY);
		expect(sent()).toMatchObject({ type: 'semantic' });
		expect(sent().resource ?? null).toBeNull();
		expect(sent().smartmemory ?? {}).toEqual({});
		expect(v.store.getMemoryId(COPY)).toBe('item-2');
		expect(v.notes.get(COPY)!.fm.resource).toBe('smartmemory://ws/item-2');
		expect(server.texts()).toContain('one');
	});
});

describe.each([
	['cloud', 'automatic', {}], ['cloud', 'manual', { userInitiated: true }],
	['lite', 'automatic', {}], ['lite', 'manual', { userInitiated: true }],
] as Array<[Kind, string, object]>)('a copy that is saved after an edit of the original, %s mode, %s saves', (kind, _name, options) => {
	beforeEach(async () => {
		server = memoryServer(kind);
		v = noteVault(server);
		await v.edit('one', PATH, options);
		v.write(COPY, 'one', structuredClone(v.notes.get(PATH)!.fm));
		await v.edit('two', PATH, options);
	});

	it.each([['changed', 'the copy, changed'], ['as it was', 'one']])('gets a memory of its own with its own text, %s', async (_text, text) => {
		await v.edit(text, COPY, options);
		expect(server.texts().sort()).toEqual([text, 'two'].sort());
		expect(server.items.get(v.store.getMemoryId(PATH)!)!.content).toBe('two');
		expect(server.items.get(v.store.getMemoryId(COPY)!)!.content).toBe(text);
	});

	it('also after a restart and more edits of the original', async () => {
		v.start();
		await v.edit('three', PATH, options);
		await v.edit('four', PATH, options);
		v.start();
		await v.edit('the copy, changed', COPY, options);
		expect(server.texts().sort()).toEqual(['four', 'the copy, changed']);
	});

	it('also after a rename of the copy', async () => {
		v.rename(COPY, 'Notes/c.md');
		await v.edit('the copy, changed', 'Notes/c.md', options);
		expect(server.texts().sort()).toEqual(['the copy, changed', 'two']);
	});

	it('leaves nothing behind when the copy is deleted instead', async () => {
		v.remove(COPY);
		await v.edit('three', PATH, options);
		expect(server.texts()).toEqual(['three']);
	});

	it('nor when the copy is in an excluded folder, where it is never saved', async () => {
		v.settings.excludeFolders = ['Archive/'];
		v.rename(COPY, 'Archive/copy.md');
		await v.edit('three', PATH, options);
		expect(server.texts()).toEqual(['three']);
	});
});

describe('a note of another workspace', () => {
	const header = { type: 'semantic', resource: 'smartmemory://other/old-id', smartmemory: { confidence: 0.4, edges: [{ type: 'RELATES_TO', target: 'old-target' }] }, custom: 'keep' };
	beforeEach(() => { server = memoryServer('cloud'); v = noteVault(server); });

	it('does not take its old id and envelope along', async () => {
		v.write(PATH, 'one', structuredClone(header));
		await v.save(PATH);
		expect(JSON.stringify(server.memories.ingest.mock.calls)).not.toMatch(/old-id|old-target|other|confidence/);
		expect(sent().preserved_unknown).toEqual({ custom: 'keep' });
		expect(v.notes.get(PATH)!.fm).toMatchObject({ resource: 'smartmemory://ws/item-1', type: 'semantic', custom: 'keep' });
		expect(JSON.stringify(v.notes.get(PATH)!.fm)).not.toMatch(/old-target|confidence/);
		expect(foreign()).toHaveLength(1);
	});

	it('nor its legacy id and envelope', async () => {
		v.write(PATH, 'one', { smartmemory_id: 'smartmemory://other/old-id', smartmemory_type: 'semantic', smartmemory_entities: ['Old target'] });
		await v.save(PATH);
		expect(JSON.stringify([server.memories.ingest.mock.calls, v.notes.get(PATH)!.fm])).not.toMatch(/old-id|Old target/);
		expect(foreign()).toHaveLength(1);
	});

	it('nor when it was saved here before', async () => {
		await v.edit('one');
		v.write(PATH, 'two', structuredClone(header));
		await v.save(PATH);
		expect(JSON.stringify(server.memories.ingest.mock.calls.at(-1))).not.toMatch(/old-id|old-target/);
		expect(v.store.getMemoryId(PATH)).toBe('item-1');
	});

	it('says nothing when the workspace is not known yet', async () => {
		v.settings.workspaceId = '';
		v.write(PATH, 'one', structuredClone(header));
		await v.save(PATH);
		expect(JSON.stringify(server.memories.ingest.mock.calls)).not.toMatch(/old-id|old-target/);
		expect(v.notes.get(PATH)!.fm).toMatchObject(header);
		expect(foreign()).toHaveLength(0);
	});

	it.each([
		['its own envelope', { type: 'semantic', smartmemory: { confidence: 0.4 } }, { resource: null, smartmemory: { confidence: 0.4 } }],
		['a source of the user', { type: 'semantic', resource: 'https://example.com/a', smartmemory: { confidence: 0.4 } }, { resource: 'https://example.com/a', smartmemory: { confidence: 0.4 } }],
	])('%s still goes along', async (_name, fm, expected) => {
		v.write(PATH, 'one', fm);
		await v.save(PATH);
		expect(sent()).toMatchObject(expected);
		expect(foreign()).toHaveLength(0);
	});

	it('the id and envelope of this workspace still go along', async () => {
		v.write(PATH, 'one', { type: 'semantic', smartmemory: { confidence: 0.4 } });
		await v.save(PATH);
		await v.edit('two');
		expect(sent()).toMatchObject({ resource: 'smartmemory://ws/item-1', smartmemory: { confidence: 0.4 } });
	});
});
