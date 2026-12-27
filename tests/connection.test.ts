/** What a request gets from a connection that has ended. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Connection } from '../src/connection';
import { logReason, safeReason } from '../src/util/safe-reason';

const REFUSED = { name: 'AbortError', message: 'The connection changed' };
const outcome = (request: Promise<unknown>) => Promise.race([
	request.catch((err: unknown) => err),
	new Promise(r => setTimeout(r, 20, 'still waiting')),
]);

let connection: Connection;
beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	connection = new Connection();
});

describe('a connection that has ended', () => {
	it.each([['GET', '/memory/a'], ['DELETE', '/memory/a'], ['POST', '/memory/ingest']])('refuses a %s at once and sends nothing', async (method, path) => {
		const fetchFn = vi.fn();
		const request = connection.guard(fetchFn);
		connection.end();
		expect(await outcome(request(path, { method }))).toMatchObject(REFUSED);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it.each(['answers', 'fails'])('refuses a read that was under way when it %s', async (how) => {
		let finish = () => {};
		const request = connection.guard(() => new Promise((resolve, reject) => {
			finish = () => (how === 'fails' ? reject(new TypeError('Network request failed: x')) : resolve('text of A' as any));
		}))('/memory/a');
		connection.end();
		finish();
		expect(await outcome(request)).toMatchObject(REFUSED);
	});

	it('hands on the answer to a save that was under way', async () => {
		let finish = (_: any) => {};
		const request = connection.guard(() => new Promise((resolve) => { finish = resolve; }))('/memory/ingest?x=1', { method: 'POST' });
		connection.end();
		finish('receipt');
		expect(await outcome(request)).toBe('receipt');
	});

	it('is named as the reason, not a slow server', async () => {
		connection.end();
		const err = await outcome(connection.guard(vi.fn())('/memory/a'));
		expect(logReason(err)).toBe('the connection changed');
		expect(safeReason(err)).toBe('The connection changed before the server answered.');
	});
});
