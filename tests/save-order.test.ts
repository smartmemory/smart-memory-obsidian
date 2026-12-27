/**
 * Saves of one note run one after another, whatever started them, and a request
 * that is never answered does not stop them. Each note has its own queue. Only a
 * hosted save also waits for the removal of an older item that is under way.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SmartMemoryClient } from '@smartmemory/sdk-js/core';
import { createObsidianFetch } from '../src/transport';
import { memoryServer, noteVault, PATH, settle, type Kind } from './helpers/note-server';

const net = vi.hoisted(() => ({ requestUrl: (_: any): Promise<any> => Promise.reject(new Error('no server')) }));
vi.mock('obsidian', async (original) => ({ ...(await original<any>()), requestUrl: (p: any) => net.requestUrl(p) }));

const OTHER = 'Notes/b.md';
let server: ReturnType<typeof memoryServer>;
let v: ReturnType<typeof noteVault>;
const mapped = (path = PATH) => server.items.get(v.store.getMemoryId(path)!)?.content;
const until = (check: () => void) => vi.waitFor(check, { timeout: 2000, interval: 5 });

beforeEach(() => {
	for (const level of ['debug', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});

/** Holds back the answer to the next save, which the server has already carried out. */
function hold(step: 'ingest' | 'get' | 'delete' = 'ingest') {
	let release = () => {};
	const run = (server.memories[step] as any).getMockImplementation();
	(server.memories[step] as any).mockImplementationOnce(async (...args: unknown[]) => {
		const answer = await run(...args);
		await new Promise<void>(r => { release = r; });
		return answer;
	});
	return () => release();
}

describe.each<Kind>(['cloud', 'lite'])('two saves of one note, %s mode', (kind) => {
	beforeEach(() => { server = memoryServer(kind); v = noteVault(server); });

	it.each([
		['two automatic ones', {}, {}],
		['an automatic and a manual one', {}, { userInitiated: true }],
		['a manual and an automatic one', { userInitiated: true }, {}],
	])('%s: the first answer comes last, and the newest text stays', async (_name, first, second) => {
		await v.edit('one');
		const release = hold();
		v.write(PATH, 'two');
		const a = v.save(PATH, first);
		await settle();
		v.write(PATH, 'three');
		const b = v.save(PATH, second);
		await settle();
		release();
		await Promise.all([a, b]);
		await settle();
		expect(server.texts()).toEqual(['three']);
		expect(mapped()).toBe('three');
	});

	it('a folder save beside a manual one', async () => {
		await v.edit('one');
		const release = hold();
		v.write(PATH, 'two');
		const a = v.save(PATH, { userInitiated: true });
		await settle();
		v.write(PATH, 'three');
		const b = v.service.ingestFolder([v.notes.get(PATH)!.file]);
		await settle();
		release();
		await Promise.all([a, b]);
		await settle();
		expect(server.texts()).toEqual(['three']);
		expect(mapped()).toBe('three');
	});

	it('the first save ever', async () => {
		const release = hold();
		v.write(PATH, 'one');
		const a = v.save(PATH);
		await settle();
		v.write(PATH, 'two');
		const b = v.save(PATH);
		await settle();
		release();
		await Promise.all([a, b]);
		await settle();
		expect(server.texts()).toEqual(['two']);
		expect(mapped()).toBe('two');
	});

	it('the note is renamed during the first one', async () => {
		await v.edit('one');
		const release = hold();
		v.write(PATH, 'two');
		const a = v.save(PATH);
		await settle();
		v.rename(PATH, OTHER);
		v.write(OTHER, 'three');
		const b = v.save(OTHER);
		await settle();
		release();
		await Promise.all([a, b]);
		await settle();
		expect(server.texts()).toEqual(['three']);
		expect(mapped(OTHER)).toBe('three');
		expect(v.store.getMemoryId(PATH)).toBeNull();
	});

	it('the key was changed in between, and the list of notes is the same', async () => {
		await v.edit('one');
		const release = hold();
		v.write(PATH, 'two');
		const a = v.save(PATH);
		await settle();
		v.reconnect();
		v.write(PATH, 'three');
		const b = v.save(PATH);
		await settle();
		release();
		await Promise.all([a, b]);
		await v.edit('four');
		expect(server.texts()).toEqual(['four']);
		expect(mapped()).toBe('four');
	});

	it('a look at the server that ended with its connection does not stop the next one', async () => {
		await v.edit('one');
		server.breaks.set('get', 'silent');
		v.write(PATH, 'two');
		const a = v.save(PATH);
		await settle();
		v.reconnect();
		await v.edit('three');
		expect((await a).skipped).toBe('stopped');
		expect(server.texts()).toEqual(['three']);
	});

	it('the second one fails and the third still runs', async () => {
		await v.edit('one');
		server.breaks.set('ingest', 'refused');
		await v.edit('two');
		await v.edit('three');
		expect(server.texts()).toEqual(['three']);
	});

	it('a note at the path of one that was deleted during its save keeps its own memory', async () => {
		await v.edit('one');
		const release = hold();
		v.write(PATH, 'two');
		const a = v.save(PATH);
		await settle();
		v.remove(PATH);
		await v.edit('a new note');
		const own = v.store.getMemoryId(PATH);
		release();
		await a;
		await settle();
		expect(v.store.getMemoryId(PATH)).toBe(own);
		expect(mapped()).toBe('a new note');
	});

	it('another note does not wait', async () => {
		const release = hold();
		v.write(PATH, 'one');
		const a = v.save(PATH);
		await settle();
		await v.edit('other', OTHER);
		expect(mapped(OTHER)).toBe('other');
		release();
		await a;
		expect(mapped()).toBe('one');
	});
});

describe('in Lite, while an older item is being removed', () => {
	it('another note is saved', async () => {
		server = memoryServer('lite');
		v = noteVault(server);
		await v.edit('one');
		const release = hold('delete');
		await v.edit('two');
		await v.edit('other', OTHER);
		expect(mapped(OTHER)).toBe('other');
		release();
	});
});

/** The real SDK and transport, with a server that can keep silent. */
describe.each<Kind>(['cloud', 'lite'])('a request that is never answered, %s mode', (kind) => {
	const LIMIT = 60;
	/** Per method, what happens to the next request: it gets no answer, or only when the test gives it. */
	let silent: Map<string, 'before' | 'after'>;
	let late: Array<{ answer: () => void; fail: () => void }>;
	let sent: string[];

	beforeEach(() => {
		silent = new Map();
		late = [];
		sent = [];
		server = memoryServer(kind);
		net.requestUrl = async ({ url, method, body }) => {
			const id = decodeURIComponent(url.split('?')[0].split('/').pop()!);
			const reply = (status: number, json: unknown) => ({ status, headers: { 'content-type': 'application/json' }, text: JSON.stringify(json) });
			const run = async () => {
				if (method === 'POST') {
					const { content, context } = JSON.parse(body);
					sent.push(content);
					const { item_id } = await server.memories.ingest(content, { context });
					return reply(202, { schema_version: '1.1', subject: { kind: 'item_save', item_id }, run_id: 'r', status_url: '/memory/status/r',
						processing_stage: 'received', execution_state: 'queued', outcome: null, terminal: false, result_availability: 'pending', status_version: 1 });
				}
				try {
					return reply(200, await (method === 'DELETE' ? server.memories.delete(id) : server.memories.get(id)) ?? {});
				} catch {
					return reply(404, { detail: 'missing' });
				}
			};
			const how = silent.get(method);
			silent.delete(method);
			if (!how) return run();
			const done = how === 'after' ? await run() : null;
			return new Promise((resolve, reject) => {
				late.push({ answer: () => { void (async () => resolve(done ?? await run()))(); }, fail: () => reject(new Error('net::ERR_CONNECTION_RESET')) });
			});
		};
		v = noteVault(server);
		v.client = new SmartMemoryClient({ mode: 'apiKey', apiKey: 'k', apiBaseUrl: 'https://server.test', fetchFn: createObsidianFetch(LIMIT) } as any);
		v.start();
	});

	it.each(['before', 'after'] as const)('a save, silent %s the server had it: the next one runs, and a late answer changes nothing', async (when) => {
		await v.save(v.write(PATH, 'one').path);
		silent.set('POST', when);
		v.write(PATH, 'two');
		const a = v.save(PATH).catch((err: unknown) => err);
		await until(() => expect(late).toHaveLength(1));
		v.write(PATH, 'three');
		await v.save(PATH);
		expect(await a).toMatchObject({ name: 'AbortError' });
		expect(mapped()).toBe('three');
		await settle();
		const known = JSON.stringify({ ...v.store.toJSON(), lastSyncTimestamp: '' });
		const removals = server.memories.delete.mock.calls.length;
		// The hosted service would now put the old text in place of the new one. The plugin cannot prevent that.
		if (when === 'after' || kind === 'lite') late[0].answer();
		await settle();
		expect(JSON.stringify({ ...v.store.toJSON(), lastSyncTimestamp: '' })).toBe(known);
		expect(server.memories.delete.mock.calls).toHaveLength(removals);
		expect(server.texts()).toContain('three');
		expect(mapped()).toBe('three');
	});

	it('a save that was given up is not sent again when its request fails at last', async () => {
		await v.save(v.write(PATH, 'one').path);
		silent.set('POST', 'before');
		v.write(PATH, 'two');
		const a = v.save(PATH).catch((err: unknown) => err);
		await a;
		v.write(PATH, 'three');
		await v.save(PATH);
		const before = [...sent];
		late[0].fail();
		await new Promise(r => setTimeout(r, 1200));
		expect(sent).toEqual(before);
		expect(sent.at(-1)).toBe('three');
	});

	it.each(['GET', 'DELETE'])('a %s', async (method) => {
		await v.save(v.write(PATH, 'one').path);
		silent.set(method, 'before');
		await v.save(v.write(PATH, 'two').path).catch(() => {});
		await v.save(v.write(OTHER, 'other').path);
		await v.save(v.write(PATH, 'three').path);
		await until(() => expect(server.texts().sort()).toEqual(['other', 'three']));
	});
});
