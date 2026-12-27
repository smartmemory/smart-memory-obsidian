import type { SmartMemorySettings } from './types';
import { CONNECTION_CHANGED, logReason } from './util/safe-reason';

/** What makes a connection another one. Kept in memory only, because it holds the API key. */
export function connectionIdentity(settings: SmartMemorySettings, apiKey: string): string {
	return JSON.stringify([settings.mode, settings.apiUrl, apiKey, settings.workspaceId]);
}

/**
 * One server, one API key and one workspace. When any of them changes, this
 * connection ends and everything that came from it ends too: what waits for an
 * answer, what is open on the screen and what still wants to write.
 */
export class Connection {
	private ended = false;
	private listeners = new Set<() => void>();

	constructor(public identity = '') {}

	get live(): boolean {
		return !this.ended;
	}

	/** Runs `fn` once when the connection ends. Returns how to take that back. */
	onEnd(fn: () => void): () => void {
		this.listeners.add(fn);
		return () => { this.listeners.delete(fn); };
	}

	end(): void {
		if (this.ended) return;
		this.ended = true;
		const listeners = [...this.listeners];
		this.listeners.clear();
		for (const fn of listeners) {
			try {
				fn();
			} catch (err) {
				console.error(`[smartmemory] could not close something of the old connection: ${logReason(err)}`);
			}
		}
	}

	/**
	 * `fetchFn` for this connection only. After the end no request starts, and
	 * an answer that was still on its way is not handed on. Both fail with an
	 * AbortError, which the SDK does not try again. Whoever asked goes on then,
	 * so it must look at `live` before it shows or writes anything. The answer
	 * to a save is the one exception: the note is on the server by then, and its
	 * id must be kept for that workspace.
	 */
	guard(fetchFn: typeof fetch): typeof fetch {
		return async (input, init) => {
			const url = input instanceof Request ? input.url : input.toString();
			const save = init?.method === 'POST' && url.split('?')[0].endsWith('/memory/ingest');
			if (this.ended) throw refused();
			try {
				const answer = await fetchFn(input, init);
				if (this.live || save) return answer;
			} catch (err) {
				if (this.live || save) throw err;
			}
			throw refused();
		};
	}
}

function refused(): Error {
	console.warn('[smartmemory] the connection changed, a request of the old one was dropped');
	return new DOMException(CONNECTION_CHANGED, 'AbortError');
}
