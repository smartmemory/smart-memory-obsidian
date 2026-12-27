import { requestUrl, RequestUrlResponse } from 'obsidian';
import { inTime } from './util/in-time';
import { redact, safeText } from './util/safe-reason';

/**
 * How long an answer may take. Long, because a local server answers one request
 * at a time and a save given up too early can leave a second copy there.
 */
const ANSWER_LIMIT_MS = 5 * 60_000;

/**
 * Creates a fetch-compatible function backed by Obsidian's requestUrl.
 *
 * Key behaviors:
 * - requestUrl bypasses CORS and works in Obsidian's Electron environment
 * - a non-2xx answer comes back as a non-ok Response with its body, so
 *   consumers (like SDK BaseAPI._handleError) can parse status codes and
 *   error bodies through the normal fetch contract
 * - Network-level failures (no status) throw TypeError to match fetch semantics
 * - a request without an answer in time is given up with an AbortError, the one
 *   failure the SDK does not try again. What comes later is dropped.
 */
export function createObsidianFetch(limitMs = ANSWER_LIMIT_MS): typeof fetch {
	return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const url = input instanceof Request ? input.url : input.toString();

		// AbortSignal pre-flight check. Obsidian's requestUrl does not support
		// cancellation, so we can't interrupt an in-flight request, but we can
		// honor a signal that's already aborted by refusing to start.
		const signal = init?.signal;
		if (signal?.aborted) {
			throw abortError(signal);
		}

		try {
			const result = await inTime(requestUrl({
				url,
				method: init?.method || 'GET',
				headers: init?.headers as Record<string, string>,
				body: typeof init?.body === 'string' ? init.body : undefined,
				// Else Obsidian throws an error that has the status only, and the
				// server's own words are lost.
				throw: false,
			}), limitMs, noAnswer);
			// If signal aborted while in-flight, surface the abort to the caller
			// rather than returning the (now-undesired) response.
			if (signal?.aborted) {
				throw abortError(signal);
			}
			return toFetchResponse(result, sentKey(init));
		} catch (err) {
			const failure = (err ?? {}) as { name?: string; status?: unknown; message?: string };
			if (failure.name === 'AbortError') throw err;
			// An error that carries a status is an answer too: convert it, so
			// BaseAPI._handleError can parse status + body normally
			if (typeof failure.status === 'number') {
				return toFetchResponse(err as RequestUrlResponse, sentKey(init));
			}
			// Network-level failure (offline, DNS, ECONNREFUSED)
			console.warn('[smartmemory] a request got no answer');
			throw new TypeError(`Network request failed: ${safeText(failure.message || String(err))}`);
		}
	};
}

/**
 * The SDK waits as long as a busy server asks, without a limit, and the next
 * save of the note waits with it. After this it tries again anyway.
 */
const LONGEST_RETRY_WAIT_S = 60;

function shortenRetryWait(headers: Headers): void {
	if (Number(headers.get('retry-after')) > LONGEST_RETRY_WAIT_S) headers.set('retry-after', String(LONGEST_RETRY_WAIT_S));
}

/** Obsidian cannot cancel a request, so only the wait for it ends. */
function noAnswer(): Error {
	console.warn('[smartmemory] a request got no answer in time, it is given up');
	return new DOMException('No answer in time', 'AbortError');
}

function abortError(signal: AbortSignal): Error {
	const reason = signal.reason instanceof Error
		? signal.reason
		: new DOMException('The operation was aborted.', 'AbortError');
	return reason;
}

/** The key this request carried. A server may repeat it in the text of a refusal. */
function sentKey(init?: RequestInit): string {
	for (const [name, value] of Object.entries((init?.headers ?? {}) as Record<string, string>)) {
		if (/^(authorization|x-api-key)$/i.test(name)) return value.replace(/^bearer\s+/i, '');
	}
	return '';
}

/** One clear message when a reply is not JSON (wrong port, wrong URL, a non-SmartMemory server). */
const NOT_SMARTMEMORY = 'Not a SmartMemory server. Check the API URL in settings.';

/**
 * What a failed request without a readable reason means. A refusal or an outage
 * often comes from a proxy in front of the right server, with a web page or no
 * text at all, so only the other failures point at the address.
 */
function failureMessage(status: number): string {
	const server = 'The server';
	if (status === 401) return `${server} did not accept the API key (HTTP 401). Check the API key in settings.`;
	if (status === 403) return `${server} refused the request (HTTP 403). Check the API key and the workspace in settings.`;
	if (status === 429) return `${server} is getting too many requests (HTTP 429). Try again in a minute.`;
	if (status >= 500) return `${server} could not answer (HTTP ${status}). Try again in a few minutes.`;
	return NOT_SMARTMEMORY;
}

function isJsonBody(body: string): boolean {
	try {
		JSON.parse(body);
		return true;
	} catch {
		return false;
	}
}

/** A declared text/plain, non-empty, non-HTML error body: what a real SmartMemory server sends (FastAPI "Internal Server Error"). */
function isPlainTextError(headers: Headers, body: string): boolean {
	const type = (headers.get('content-type') || '').toLowerCase();
	const text = body.trim();
	return type.startsWith('text/plain') && text !== '' && !text.startsWith('<');
}

function plainTextMessage(status: number, body: string): string {
	return `HTTP ${status}: ${safeText(body)}`;
}

/**
 * A refusal without the key it was sent, and without keys and addresses in the
 * texts for people. Not every pane that shows them is ours: the graph is a package.
 */
function safeRefusal(received: string, key: string): string {
	const body = key ? received.split(key).join('[hidden]') : received;
	if (!isJsonBody(body)) return body;
	return JSON.stringify(JSON.parse(body, (name, value: unknown) =>
		typeof value === 'string' && /^(detail|message|msg|error|reason)$/.test(name) ? redact(value) : value));
}

/**
 * The SDK takes the reason of a refusal from text(), unless the answer is
 * declared as JSON. Of an answer it accepts it reads json() only, and replaces
 * our reason when that fails. So an answer that is not JSON is presented as a
 * refusal with a plain text, whatever its status and its declared type:
 *  - text/plain with a failure status is a real server's own reply (FastAPI
 *    answers a crash with "Internal Server Error") and keeps its text
 *  - anything else (web page, undeclared, empty) gets a message by its status
 */
function toFetchResponse(result: RequestUrlResponse, key: string): Response {
	const { status } = result;
	const success = status >= 200 && status < 300;
	const received = typeof result.text === 'string' ? result.text : '';
	const body = success ? received : safeRefusal(received, key);
	const headers = new Headers(result.headers);
	shortenRetryWait(headers);
	const foreign = status !== 204 && status !== 205 && !isJsonBody(body);
	let reason = '';
	if (foreign) {
		reason = !success && isPlainTextError(headers, body) ? plainTextMessage(status, body) : failureMessage(status);
		headers.set('content-type', 'text/plain');
	}
	return {
		ok: success && !foreign,
		status,
		statusText: '',
		headers,
		json: async (): Promise<unknown> => {
			if (foreign) throw new Error(reason);
			return JSON.parse(body) as unknown;
		},
		text: async () => (foreign ? reason : body),
	} as Response;
}
