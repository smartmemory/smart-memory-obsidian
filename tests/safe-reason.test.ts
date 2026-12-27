/** What a server or a proxy answers can end on a shared or recorded screen: no keys, no addresses, no long texts. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Notice, requestUrl } from 'obsidian';
import { SmartMemoryClient } from '@smartmemory/sdk-js/core';
import { SearchService } from '../src/services/search';
import { VaultEvents } from '../src/services/vault-events';
import { registerAutolinkCommand } from '../src/commands/autolink';
import { registerIngestCommands } from '../src/commands/ingest';
import { createObsidianFetch } from '../src/transport';
import { DecisionsPanel } from '../src/views/decisions-panel';
import { EntityView } from '../src/views/entity-view';
import { LineageModal } from '../src/views/lineage-modal';
import { RecallModal } from '../src/views/recall-modal';
import { SearchView } from '../src/views/search-view';
import { exclusionVault } from './helpers/exclusion-vault';

vi.mock('obsidian', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), requestUrl: vi.fn() }));

const KEY = 'FAKE-own-key';
const LEAK = 'Refused <b>now</b> key=FAKE1 at https://box.example/private?t=FAKE2, 10.1.2.3:9010, db.corp.internal:5432, ada@box.example, Bearer FAKE3, sm_FAKE4567';
const LEAKED = /FAKE|box\.example|10\.1\.2\.3|corp\.internal|<b>|private/;

function answer(status: number, text: string, type: string): any {
	return { status, headers: { 'content-type': type }, text, get json() { return JSON.parse(text); }, arrayBuffer: new ArrayBuffer(0) };
}

type Vault = Awaited<ReturnType<typeof exclusionVault>>;

/** Every place that shows why a request failed. Each returns what the user sees. */
const places: Array<[string, (h: Vault) => Promise<string>]> = [
	['search', async h => {
		const view = new SearchView({} as any, h.plugin);
		await view.onOpen();
		await (view as any).runSearch('q');
		return view.contentEl.textContent!;
	}],
	['recall', async h => {
		const modal = new RecallModal(h.app, h.plugin, 'q', h.file);
		await modal.onOpen();
		return modal.contentEl.textContent!;
	}],
	['entities', async h => {
		const view = new EntityView({} as any, h.plugin);
		await view.onOpen();
		return view.contentEl.textContent!;
	}],
	['entity lookup', async h => {
		const view = new EntityView({} as any, h.plugin);
		(view as any).currentFile = h.file;
		const root = document.createElement('div');
		await (view as any).showCrossNoteResults({ name: 'Target' }, 'item-1', root);
		return root.textContent!;
	}],
	['decisions', async h => {
		const view = new DecisionsPanel({} as any, h.plugin);
		await view.onOpen();
		return view.contentEl.textContent!;
	}],
	['lineage window', async h => {
		const modal = new LineageModal(h.app, h.plugin, 'item-1');
		await modal.onOpen();
		return modal.contentEl.textContent!;
	}],
	['ingest command', async h => {
		registerIngestCommands(h.plugin);
		await h.commands.get('ingest-current-note').callback();
		return (Notice as any).lastMessage;
	}],
	['automatic ingest', async h => {
		await (new VaultEvents(h.plugin) as any).runAutoIngest(h.file, 'auto-modify');
		return (Notice as any).lastMessage;
	}],
	['auto-link', async h => {
		registerAutolinkCommand(h.plugin);
		await h.commands.get('autolink-current-note').callback();
		return (Notice as any).lastMessage;
	}],
	['diagnose', async h => {
		await h.plugin.diagnoseLoop();
		return (Notice as any).lastMessage;
	}],
	['a failed write after the save', async h => {
		h.plugin.surfaceIngestError('Public/note.md', `frontmatter write failed: ${LEAK}`);
		return (Notice as any).lastMessage;
	}],
];

describe('why a request failed', () => {
	let h: Vault;
	afterEach(async () => { vi.restoreAllMocks(); await h.close(); });

	async function show(run: (h: Vault) => Promise<string>, reply: any): Promise<string> {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		h.plugin.lastIngestErrorNoticeAt = 0;
		(Notice as any).lastMessage = '';
		for (const level of ['warn', 'error', 'debug'] as const) vi.spyOn(console, level).mockImplementation(() => {});
		if (reply instanceof Error) vi.mocked(requestUrl).mockRejectedValue(reply);
		else vi.mocked(requestUrl).mockResolvedValue(reply);
		const client = new SmartMemoryClient({ apiBaseUrl: 'https://box.example', mode: 'apiKey', apiKey: KEY, fetchFn: createObsidianFetch() } as any);
		h.plugin.client = client;
		h.plugin.searchService = new SearchService(client);
		(h.service as any).client = client;
		return run(h);
	}

	it.each(places)('%s: says it without keys, addresses and markup', async (name, run) => {
		const shown = await show(run, answer(400, JSON.stringify({ detail: `${LEAK} ${KEY}` }), 'application/json'));
		expect(shown).toContain('Refused');
		expect(shown).not.toMatch(LEAKED);
	});

	// The graph pane is a package and shows the message of the error as it is.
	it.each([
		['a refusal', answer(400, JSON.stringify({ detail: `${LEAK} ${KEY}` }), 'application/json'), /^Refused/],
		['no answer', new Error(LEAK), /^Network request failed/],
	])('the error itself has no keys and addresses after %s', async (_name, reply, want) => {
		const message = await show(async v => v.plugin.client.memories.list({ limit: 1 }).then(String, (e: Error) => e.message), reply);
		expect(message).toMatch(want);
		expect(message).not.toMatch(LEAKED);
	});

	it.each([
		['a plain text', answer(503, `${LEAK} ${KEY}`, 'text/plain'), /Refused/],
		['a very long text', answer(503, 'word '.repeat(5000), 'text/plain'), /^[^]{0,400}$/],
		['a web page', answer(503, `<html>${LEAK}</html>`, 'text/html'), /could not answer \(HTTP 503\)/],
		['no answer', new Error('getaddrinfo ENOTFOUND box.example'), /could not be reached.*Check your connection/],
	])('search after %s', async (_name, reply, want) => {
		const shown = (await show(places[0][1], reply)).replace(/.*Search failed/, 'Search failed');
		expect(shown).toMatch(want);
		expect(shown).not.toMatch(LEAKED);
	});

	// A login page of a proxy, a router or a wrong port answers 200.
	it.each(places.filter(([name]) => !/write/.test(name)))('%s: a web page is not a SmartMemory server', async (_name, run) => {
		const shown = await show(run, answer(200, '<html><body>Sign in</body></html>', 'text/html'));
		expect(shown).toContain('Not a SmartMemory server. Check the API URL in settings.');
		expect(shown).not.toMatch(/Sign in|box\.example/);
	});
});
