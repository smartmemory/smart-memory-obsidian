/**
 * An edit saves the new text first, and only then is an older item removed. Every
 * step is broken once here. The next save leaves one item with the newest text.
 * Not so in Lite when a save was stored and its answer is lost: that item stays
 * beside the new one. The older item also stays while an unsaved copy names it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { noteWasDeleted } from '../src/bridge/note-id';
import { memoryServer, noteVault as vault, PATH, settle, type Break, type Kind, type Step } from './helpers/note-server';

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
	it.each(STEPS)('when %s, a good copy stays, and the next save after a restart leaves the new text', async (name, breakIt) => {
		breakIt(v, server);
		await v.edit('two');
		expect(server.texts().some(t => t === 'one' || t === 'two')).toBe(true);
		v.state.headerFails = false;
		server.breaks.clear();
		v.start();
		await v.edit('three');
		// Lite gives every save a new item. One whose answer never came is not known here and stays.
		const unknown = kind === 'lite' && (name === 'the answer to the save is lost' || name === 'the save is never answered');
		expect(server.texts()).toEqual(unknown ? ['two', 'three'] : ['three']);
		expect(v.store.getMemoryId(PATH)).toBe([...server.items.keys()].at(-1));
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

	it('a first save whose answer is lost is not known here, and stays beside the next one', async () => {
		server.breaks.set('ingest', 'lost');
		await v.edit('first', 'Notes/b.md');
		v.start();
		await v.edit('second', 'Notes/b.md');
		expect(server.texts().sort()).toEqual(['first', 'one', 'second']);
		expect(server.items.get(v.store.getMemoryId('Notes/b.md')!)!.content).toBe('second');
	});
});
