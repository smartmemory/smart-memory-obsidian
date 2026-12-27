/** A note the user deleted must not come back from an old answer, nor may a new note be made from one. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Notice } from 'obsidian';
import SmartMemoryPlugin from '../src/main';
import { VaultEvents } from '../src/services/vault-events';
import { InlineSuggestions } from '../src/enrichers/suggestions';
import { RecallModal } from '../src/views/recall-modal';
import { SearchView } from '../src/views/search-view';
import { exclusionVault } from './helpers/exclusion-vault';

const settle = () => new Promise(r => setTimeout(r, 0));
const IMPORT = 'SmartMemory Imports/Old text.md';
const secret = { item_id: 'item-2', content: 'Old text', memory_type: 'semantic', origin: 'import:obsidian' };

describe('a deleted note', () => {
	let h: Awaited<ReturnType<typeof exclusionVault>>;
	beforeEach(async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		new VaultEvents(h.plugin).register();
		(Notice as any).lastMessage = '';
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		h.response.items = [secret];
		h.memories.set('item-2', { body: secret });
	});
	afterEach(async () => { vi.restoreAllMocks(); await h.close(); });

	/** Saved here before as item-2. */
	const other = () => {
		const file = h.add('Public/other.md');
		h.plugin.mappingStore.set('Public/other.md', 'item-2');
		return file;
	};
	const remove = (file: any) => { h.remove(file.path); h.handlers.get('delete')!(file); };
	const imports = () => existsSync(join(h.root, 'SmartMemory Imports'));
	const button = (modal: any, text: string) =>
		[...modal.contentEl.querySelectorAll('button')].find((b: any) => b.textContent === text) as HTMLButtonElement | undefined;
	async function recall() {
		const modal = new RecallModal(h.app, h.plugin, 'query', h.file);
		await modal.onOpen();
		return modal;
	}
	const pressOpen = async (modal: any) => { button(modal, 'Open')!.click(); await settle(); await h.flush(); await settle(); await h.flush(); await settle(); };

	it('is not opened from an answer that is still on the screen', async () => {
		const file = other();
		const modal = await recall();
		const open = button(modal, 'Open')!;
		remove(file);
		expect(modal.contentEl.textContent).not.toContain('Old text');
		open.click();
		await settle(); await h.flush(); await settle();
		expect(imports()).toBe(false);
		expect((Notice as any).lastMessage).toMatch(/deleted here/);
	});

	it('is not opened when the deletion was missed', async () => {
		const file = other();
		const modal = await recall();
		h.remove(file.path);
		await pressOpen(modal);
		expect(imports()).toBe(false);
		expect((Notice as any).lastMessage).toMatch(/deleted here/);
	});

	it('stays out of the next answer, also after a restart, until the note is back', async () => {
		remove(other());
		const shown = async () => (await h.plugin.searchService.search({ query: 'q' })).map((r: any) => r.itemId);
		expect(await shown()).toEqual([]);
		const saved = JSON.parse(JSON.stringify(h.plugin.mappingStore.toJSON()));
		h.plugin.mappingStore = new (h.plugin.mappingStore.constructor)(saved);
		expect(await shown()).toEqual([]);
		h.add('Public/restored.md', '---\nresource: smartmemory://test-exclusions/item-2\n---\nOld text.\n');
		expect(await shown()).toEqual(['item-2']);
	});

	it('leaves the search list and the inline bar', async () => {
		const file = other();
		const view = new SearchView({} as any, h.plugin);
		await view.onOpen();
		(view as any).inputEl.value = 'q';
		await (view as any).runSearch('q');
		expect(view.contentEl.textContent).toContain('Old text');
		const inline = new InlineSuggestions(h.plugin);
		inline.start();
		(inline as any).render([{ itemId: 'item-2', title: 'Old text', snippet: '', content: 'Old text' }], 'q');
		expect(h.view.containerEl.querySelectorAll('a')).toHaveLength(1);
		remove(file);
		expect(view.contentEl.textContent).not.toContain('Old text');
		expect(h.view.containerEl.querySelectorAll('a')).toHaveLength(0);
	});

	it('a memory that never had a note becomes one with the text the server has now', async () => {
		const modal = await recall();
		h.memories.set('item-2', { body: { ...secret, content: 'New text' } });
		await pressOpen(modal);
		const made = readFileSync(join(h.root, 'SmartMemory Imports/New text.md'), 'utf8');
		expect(made).toContain('New text');
		expect(made).toContain('item-2');
		expect(existsSync(join(h.root, IMPORT))).toBe(false);
		expect(h.plugin.mappingStore.getMemoryId('SmartMemory Imports/New text.md')).toBe('item-2');
	});

	it.each([
		['is gone', { status: 404, body: { detail: 'missing' } }],
		['cannot be read', { status: 403, body: { detail: 'no' } }],
		['has no text', { body: { item_id: 'item-2', content: ' ' } }],
		['is another one', { body: { item_id: 'item-3', content: 'Else' } }],
	])('no note is made and the user is told when the memory %s', async (_name, answer) => {
		const modal = await recall();
		h.memories.set('item-2', answer);
		await pressOpen(modal);
		expect(imports()).toBe(false);
		expect(h.writes).toBe(0);
		expect((Notice as any).lastMessage).toMatch(/could not be read.*No note was created/);
	});

	it('nothing is made when the workspace is left during the read', async () => {
		const modal = await recall();
		h.onRequest(url => { if (url === '/memory/item-2') h.plugin.connection.end(); });
		await pressOpen(modal);
		expect(imports()).toBe(false);
	});

	it('a copy of a note does not take its memory, and the note keeps it', async () => {
		h.settings.workspaceId = 'test-exclusions';
		const copy = h.add('Public/a copy.md', h.initial.replace('Target', 'Changed target'));
		await (SmartMemoryPlugin.prototype as any).backfillMappingsFromVault.call(h.plugin);
		expect(h.plugin.mappingStore.getFilePath('item-1')).toBe('Public/note.md');
		expect(h.plugin.mappingStore.getMemoryId('Public/a copy.md')).toBeNull();
		await h.service.ingestFile(copy, { skipEnrichment: true, userInitiated: true });
		expect(h.requests.filter(r => r.method === 'DELETE' || r.method === 'PUT' || r.method === 'PATCH')).toEqual([]);
	});
});
