/** Why something failed, in words that may be shown on a shared or recorded screen. */

/** The message of a request that was refused because its connection has ended (connection.ts). */
export const CONNECTION_CHANGED = 'The connection changed';

const LONGEST = 160;
const LOOKED_AT = 2_000;
const HIDDEN = '[hidden]';
const ADDRESS = '[address]';

const TOP_LEVEL = 'com|net|org|io|ai|dev|app|cloud|co|eu|uk|de|internal|local|localhost|lan|corp|home|test|invalid|example';

/** In this order: a credential inside an address goes with the address. */
const SENSITIVE: Array<[RegExp, string]> = [
	[/<[^<>]*>/g, ' '],
	[/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi, ADDRESS],
	[/[^\s@"'<>:]+@[^\s@"'<>]+/g, ADDRESS],
	[/\b(?:bearer|basic)\s+[^\s"',;]+/gi, HIDDEN],
	// A name and its value: key=..., "api_key": "...", password: ...
	[/([\w-]*(?:key|token|secret|passw(?:or)?d|authorization|credentials?|cookie))(["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s"',;]+)/gi, `$1$2${HIDDEN}`],
	[/\b(?:sk|pk|sm|api|key|ghp|xox[a-z])[-_][\w-]{6,}/gi, HIDDEN],
	// Long runs of letters and digits: keys and tokens without a name.
	[/\b(?=[\w+/=.-]*\d)(?=[\w+/=.-]*[a-z])[\w+/=-][\w+/=.-]{19,}/gi, HIDDEN],
	[/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, ADDRESS],
	[/\[[0-9a-f:]*:[0-9a-f:]*\](?::\d+)?/gi, ADDRESS],
	[new RegExp(`\\b(?:[a-z0-9-]+\\.)+(?:${TOP_LEVEL})\\b(?::\\d+)?[^\\s"',;)]*`, 'gi'), ADDRESS],
	[/\b[a-z][\w-]*:\d{2,5}\b/gi, ADDRESS],
];

/** The text without keys, addresses and markup. Of a very long text only the start is kept. */
export function redact(text: string): string {
	return SENSITIVE.reduce((rest, [pattern, instead]) => rest.replace(pattern, instead), text.slice(0, LOOKED_AT));
}

/** The same as one short line. */
export function safeText(text: string): string {
	const line = redact(text.trim().split(/[\r\n]/, 1)[0]);
	const letters = Array.from(line.replace(/\s+/g, ' ').trim());
	return letters.length > LONGEST ? `${letters.slice(0, LONGEST).join('').replace(/\s+$/, '')}...` : letters.join('');
}

/**
 * Why something failed, for the console: fixed words, never those of the error.
 * They can hold the text of a note or the address of a server.
 */
export function logReason(err: unknown): string {
	const { status, message } = (err ?? {}) as { status?: unknown; message?: unknown };
	if (message === CONNECTION_CHANGED) return 'the connection changed';
	if (isGivenUp(err)) return 'no answer from the server in time';
	// The SDK gives a request without an answer the status 0.
	if (typeof status === 'number' && status > 0) {
		if (status === 401) return 'the API key was not accepted (401)';
		if (status === 403) return 'refused (403)';
		if (status === 404) return 'not found (404)';
		if (status === 429) return 'too many requests (429)';
		return status >= 500 ? `the server failed (${status})` : `not accepted (${status})`;
	}
	if (typeof message === 'string' && /^Network request failed/.test(message)) return 'no answer from the server';
	return 'unexpected error';
}

/** The wait for an answer was ended (transport.ts). */
function isGivenUp(err: unknown): boolean {
	return (err as { name?: unknown } | null)?.name === 'AbortError';
}

/** The reason of a failure for a notice or a panel. */
export function safeReason(err: unknown): string {
	// A DOMException is not an Error everywhere, so its message is read as it is.
	if ((err as { message?: unknown } | null)?.message === CONNECTION_CHANGED) return `${CONNECTION_CHANGED} before the server answered.`;
	if (isGivenUp(err)) return 'The server did not answer in time. Try again in a few minutes.';
	const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
	if (/^Network request failed/.test(message)) return 'The server could not be reached. Check your connection and the API URL in settings.';
	return safeText(message) || 'Unknown error';
}
