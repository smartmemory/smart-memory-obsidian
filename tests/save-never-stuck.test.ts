/**
 * Nothing a save waits for can hold it for good: a health read, a retry, a
 * connection that ended, a disk that does not answer. The next save of the note
 * and a folder import end too, and saves of one note still do not overlap.
 * The real SDK, transport and connection, with a clock the test turns.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SmartMemoryClient } from '@smartmemory/sdk-js/core';
import { resetLiteNamespace } from '../src/bridge/resource-workspace';
import { Connection } from '../src/connection';
import { createObsidianFetch } from '../src/transport';
import { memoryServer, noteVault, PATH, type Kind } from './helpers/note-server';

const net = vi.hoisted(() => ({ requestUrl: (_: any): Promise<any> => Promise.reject(new Error('no server')) }));
vi.mock('obsidian', async (original) => ({ ...(await original<any>()), requestUrl: (p: any) => net.requestUrl(p) }));

const MINUTE = 60_000;
const NEVER = () => new Promise<never>(() => {});
const pass = (ms = 50) => vi.advanceTimersByTimeAsync(ms);
const json = (status: number, body: unknown, headers = {}) =>
	({ status, headers: { 'content-type': 'application/json', ...headers }, json: body, text: JSON.stringify(body) });

let server: ReturnType<typeof memoryServer>;
let v: ReturnType<typeof noteVault>;
let connection: Connection;
let sent: string[];
/** What the next requests of a kind do instead of what the server does. */
let instead: Record<string, Array<(run: () => Promise<any>) => Promise<any>>>;

async function serve({ url, method = 'GET', body }: any) {
	const id = decodeURIComponent(url.split('?')[0].split('/').pop()!);
	const step = url.endsWith('/health') ? 'HEALTH' : method;
	sent.push(`${step} ${step === 'POST' ? JSON.parse(body).content : id}`);
	const run = async () => {
		if (step === 'HEALTH') return json(200, { mode: 'lite', okf_namespace: 'local-abc' });
		try {
			if (step === 'POST') {
				const { content, context } = JSON.parse(body);
				const { item_id } = await server.memories.ingest(content, { context });
				return json(202, { schema_version: '1.1', subject: { kind: 'item_save', item_id }, run_id: 'r', status_url: '/memory/status/r',
					processing_stage: 'received', execution_state: 'queued', outcome: null, terminal: false, result_availability: 'pending', status_version: 1 });
			}
			return json(200, await (step === 'DELETE' ? server.memories.delete(id) : server.memories.get(id)) ?? {});
		} catch {
			return json(404, { detail: 'missing' });
		}
	};
	const other = instead[step]?.shift();
	return other ? other(run) : run();
}

function connect() {
	connection = new Connection();
	v.client = new SmartMemoryClient({ mode: 'apiKey', apiKey: 'k', apiBaseUrl: 'https://server.test', fetchFn: connection.guard(createObsidianFetch()) } as any);
}

/** Leaves the workspace. With `back` it is chosen again at once: a new connection with the same list of notes. */
function leave(back = false) {
	connection.end();
	if (!back) return v.end();
	connect();
	v.reconnect();
}

function world(kind: Kind) {
	server = memoryServer(kind);
	v = noteVault(server);
	connect();
	v.start();
}

/** Starts a save and tells how it ended, or that it did not. */
function begin(body: string, path = PATH) {
	const save = { end: 'waiting' as unknown };
	v.write(path, body);
	v.save(path).then((r) => { save.end = r.skipped ?? 'saved'; }, (err) => { save.end = err; });
	return save;
}

function beginFolder(names: string[]) {
	const folder = { end: 'waiting' as unknown };
	const files = names.map(name => v.write(`Folder/${name}.md`, name));
	v.service.ingestFolder(files).then((r) => { folder.end = r; }, (err) => { folder.end = err; });
	return folder;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	for (const level of ['debug', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
	resetLiteNamespace();
	instead = {};
	sent = [];
	net.requestUrl = serve;
});
afterEach(() => { vi.useRealTimers(); });

describe('Lite never answers /health', () => {
	beforeEach(() => {
		world('lite');
		v.settings.workspaceId = '';
		instead.HEALTH = Array.from({ length: 20 }, () => NEVER);
	});

	it('the next edit of the note is saved', async () => {
		const first = begin('one');
		await pass();
		const second = begin('two');
		await pass(3 * MINUTE);
		expect([first.end, second.end]).toEqual(['saved', 'saved']);
		expect(server.texts()).toEqual(['two']);
	});

	it('a folder import ends, and automatic saving goes on', async () => {
		const folder = beginFolder(['a', 'b', 'c', 'd']);
		await pass(3 * MINUTE);
		expect(folder.end).toEqual({ succeeded: 4, failed: 0, skipped: 0 });
		expect(v.service.batchInProgress).toBe(false);
	});

	it('it is asked again by the next save, and an answer after the limit is ignored', async () => {
		let late = () => {};
		instead.HEALTH = [run => new Promise((r) => { late = () => { void run().then(r); }; })];
		begin('one');
		await pass(MINUTE + 1000);
		expect(v.notes.get(PATH)!.fm.resource).toBeUndefined();
		late();
		await pass();
		expect(v.notes.get(PATH)!.fm.resource).toBeUndefined();
		begin('two');
		await pass();
		expect(sent.filter(s => s.startsWith('HEALTH'))).toHaveLength(2);
		expect(v.notes.get(PATH)!.fm.resource).toBe('smartmemory://local-abc/item-2');
	});
});

/** Holds the answer to the next request of a kind. */
function hold(step: string) {
	const held = { answer: () => {}, fail: () => {} };
	instead[step] = [run => new Promise((resolve, reject) => {
		held.answer = () => { void run().then(resolve); };
		held.fail = () => { reject(new Error('net::ERR_CONNECTION_RESET')); };
	})];
	return held;
}

describe.each<Kind>(['cloud', 'lite'])('the connection ends during a save, %s mode', (kind) => {
	beforeEach(() => {
		world(kind);
		vi.spyOn(Math, 'random').mockReturnValue(0.5); // the SDK waits 100 ms before its second try then
	});
	afterEach(() => { vi.mocked(Math.random).mockRestore(); });
	// In Lite the new connection first sends the text that was not answered, once (saveNote). The old one sends nothing.
	const posts = kind === 'cloud' ? ['POST one', 'POST two'] : ['POST one', 'POST one', 'POST two'];

	it('and the save fails: it is not sent again, and the next one is saved after the return', async () => {
		const request = hold('POST');
		const first = begin('one');
		await pass();
		leave(true);
		const second = begin('two');
		request.fail();
		await pass(5000);
		expect([first.end, second.end]).toEqual(['stopped', 'saved']);
		expect(sent.filter(s => s.startsWith('POST'))).toEqual(posts);
		expect(server.texts()).toEqual(['two']);
	});

	it('while a failed save waits for its next try: the same', async () => {
		instead.POST = [async () => json(503, { detail: 'busy' })];
		const first = begin('one');
		await pass();
		expect(first.end).toBe('waiting');
		leave(true);
		const second = begin('two');
		await pass(5000);
		expect([first.end, second.end]).toEqual(['stopped', 'saved']);
		expect(sent.filter(s => s.startsWith('POST'))).toEqual(posts);
	});

	it('for good, while a folder is imported: the import ends', async () => {
		instead.POST = Array.from({ length: 3 }, () => async () => json(503, { detail: 'busy' }));
		const folder = beginFolder(['a', 'b', 'c', 'd', 'e']);
		await pass();
		leave();
		await pass(5000);
		expect(folder.end).toEqual({ succeeded: 0, failed: 0, skipped: 5 });
		expect(v.service.batchInProgress).toBe(false);
	});

	it('and the server had it: its id is kept for that workspace', async () => {
		const request = hold('POST');
		const first = begin('one');
		await pass();
		leave();
		request.answer();
		await pass();
		expect(first.end).toBe('stopped');
		expect(v.store.getMemoryId(PATH)).toBe('item-1');
	});
});
