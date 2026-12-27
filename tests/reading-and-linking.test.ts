import { afterEach, describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import { ContradictionBanner } from '../src/enrichers/contradiction';
import { InlineSuggestions } from '../src/enrichers/suggestions';
import { SearchService } from '../src/services/search';
import { insertLink, noteLink } from '../src/util/note-link';
import { AutolinkModal } from '../src/views/autolink-modal';
import { DecisionsPanel } from '../src/views/decisions-panel';
import { EntityView } from '../src/views/entity-view';
import { RecallModal } from '../src/views/recall-modal';
import { SearchView } from '../src/views/search-view';
import { exclusionVault } from './helpers/exclusion-vault';

const settle = () => new Promise(r => setTimeout(r, 0));
const texts = (root: HTMLElement, selector: string) => [...root.querySelectorAll(selector)].map(e => e.textContent);

/** The parts of Obsidian's editor that inserting a link uses, over a plain string. */
function textEditor(text: string, from: number, to = from) {
	const editor = {
		text, from, to, edits: 0,
		getValue: () => editor.text,
		somethingSelected: () => editor.from !== editor.to,
		getSelection: () => editor.text.slice(editor.from, editor.to),
		getCursor: () => editor.from,
		listSelections: () => [{ anchor: editor.from, head: editor.to }],
		setSelections: ([s]: any[]) => { editor.from = s.anchor; editor.to = s.head; },
		posToOffset: (p: number) => p,
		offsetToPos: (o: number) => Math.min(o, editor.text.length),
		getRange: (a: number, b: number) => editor.text.slice(a, b),
		replaceSelection: (s: string) => editor.replaceRange(s, editor.from, editor.to),
		replaceRange: (s: string, a: number, b = a) => {
			editor.edits++;
			editor.text = editor.text.slice(0, a) + s + editor.text.slice(b);
			editor.from = editor.to = a + s.length;
		},
	};
	return editor;
}

describe('insertLink', () => {
	it.each([
		['a sentence', 'One two. Three.', 0, 8, 'One two. [[N]] Three.'],
		['a word before a word', 'One two', 0, 4, 'One [[N]] two'],
		['a whole line with its line break', 'One.\nTwo.', 0, 5, 'One. [[N]]\nTwo.'],
		['the end of the note', 'One.', 0, 4, 'One. [[N]]'],
		['nothing, the cursor', 'One.', 4, 4, 'One.[[N]]'],
	])('takes nothing away, in one edit: %s', (_name, text, from, to, want) => {
		const editor = textEditor(text, from, to);
		insertLink(editor as any, '[[N]]');
		expect(editor.text).toBe(want);
		expect(editor.edits).toBe(1);
		if (from !== to) expect([editor.from, editor.to]).toEqual([from, to]);
	});

	it('keeps a table row whole', () => {
		const text = '| Who |\n| --- |\n| Ada |';
		const editor = textEditor(text, text.indexOf('Ada'), text.indexOf('Ada') + 3);
		insertLink(editor as any, '[[people/Ada|Ada]]');
		expect(editor.text).toBe('| Who |\n| --- |\n| Ada [[people/Ada\\|Ada]] |');
	});
});

describe('noteLink', () => {
	const file = Object.assign(new TFile(), { path: 'people/Ada.md' });
	const app = (link: string): any => ({
		vault: { getAbstractFileByPath: (p: string) => (p === file.path ? file : null) },
		fileManager: { generateMarkdownLink: vi.fn(() => link) },
	});

	it('is the link Obsidian writes for this vault', () => {
		const vault = app('[Ada](people/Ada.md)');
		expect(noteLink(vault, file.path, 'a.md', 'Ada')).toBe('[Ada](people/Ada.md)');
		expect(vault.fileManager.generateMarkdownLink).toHaveBeenCalledWith(file, 'a.md', '', 'Ada');
	});

	it('leaves out a shown text that says the same', () => {
		expect(noteLink(app('[[Ada|Ada]]'), file.path, 'a.md', 'Ada')).toBe('[[Ada]]');
		expect(noteLink(app('[[Ada|ada]]'), file.path, 'a.md', 'ada')).toBe('[[Ada|ada]]');
	});

	it('is still a link when the note is gone', () => {
		expect(noteLink(app(''), 'old/Bob.md', 'a.md')).toBe('[[old/Bob]]');
	});
});

describe('in a vault', () => {
	let h: Awaited<ReturnType<typeof exclusionVault>>;
	afterEach(async () => { vi.useRealTimers(); await h.close(); });

	it('auto-link shows and writes the same link, and leaves the header alone', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.settings.writeSmartMemoryExtension = true;
		h.app.vault.getMarkdownFiles().push(Object.assign(new TFile(), { path: 'Goal.md', basename: 'Goal' }));
		const start = h.initial.indexOf('Target');
		const modal = new AutolinkModal(h.app, h.file, h.initial, [
			{ start, end: start + 6, matchedText: 'Target', target: 'Goal.md', entityName: 'Goal' },
		], h.plugin);
		modal.onOpen();
		expect(texts(modal.contentEl, '.smartmemory-autolink-context')).toEqual(['', ' is mentioned in this private …']);
		expect(texts(modal.contentEl, '.smartmemory-autolink-target')).toEqual(['[[Goal|Target]]']);
		await (modal as any).applyAndClose();
		expect(h.read(h.file)).toBe(h.initial.replace('Target', '[[Goal|Target]]'));
	});

	it.each(['our list', 'the header'])('recall leaves the open note and its copies out, known from %s', async known => {
		h = await exclusionVault(false, 'Public/note.md');
		h.settings.workspaceId = '';
		if (known === 'our list') h.map();
		h.response.items = [
			{ item_id: 'copy', content: 'own text' },
			{ item_id: 'item-1', content: 'own text' },
			...[1, 2, 3, 4, 5].map(n => ({ item_id: `other-${n}`, content: `other text ${n}` })),
		];
		const modal = new RecallModal(h.app, h.plugin, 'own text', h.file);
		await modal.onOpen();
		expect(texts(modal.contentEl, '.smartmemory-recall-result-title')).toEqual([1, 2, 3, 4, 5].map(n => `other text ${n}`));
	});

	it('a click into a side panel does not draw it again, another note does', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		const view = new EntityView({} as any, h.plugin);
		await view.onOpen();
		const chip = view.contentEl.querySelector('.smartmemory-entity-chips')!.firstElementChild!;
		expect(chip.textContent).toContain('Target');
		view.activePaneChanged({ view } as any);
		await settle();
		expect(view.contentEl.contains(chip)).toBe(true);
		view.activePaneChanged(h.view.leaf);
		await h.flush();
		expect(view.contentEl.contains(chip)).toBe(false);
	});

	it('the panels keep a clicked row and a Retry button too', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		const list = vi.spyOn(h.plugin.client.decisions, 'list').mockRejectedValue(new Error('down'));
		const panel = new DecisionsPanel({} as any, h.plugin);
		await panel.onOpen();
		const calls = list.mock.calls.length;
		const button = panel.contentEl.querySelector('button')!;
		h.handlers.get('active-leaf-change')!({ view: panel });
		await settle();
		expect(panel.contentEl.contains(button)).toBe(true);
		expect(list.mock.calls.length).toBe(calls);
		h.handlers.get('active-leaf-change')!(h.view.leaf);
		await settle();
		expect(panel.contentEl.contains(button)).toBe(false);
	});

	it('the banner stays when the same check comes again', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		h.plugin.contradictionService = { checkSupersession: async () => ({ kind: 'superseded', otherItemId: 'new', otherSnippet: '' }) };
		const banner = new ContradictionBanner(h.plugin);
		await (banner as any).checkActive();
		const button = h.view.containerEl.querySelector('button')!;
		await (banner as any).checkActive();
		expect(h.view.containerEl.contains(button)).toBe(true);
		h.plugin.mappingStore.set('Public/new.md', 'new');
		await (banner as any).checkActive();
		expect(h.view.containerEl.contains(button)).toBe(false);
		expect(h.view.containerEl.querySelectorAll('.smartmemory-banner-link')).toHaveLength(1);
	});

	it('inline suggestions leave out a note known from its header only', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.settings.workspaceId = '';
		h.plugin.mappingStore.set('Public/other.md', 'item-2');
		const inline = new InlineSuggestions(h.plugin);
		(inline as any).render([
			{ itemId: 'item-1', title: 'Own', snippet: '', content: 'x' },
			{ itemId: 'item-2', title: 'Other', snippet: '', content: 'y' },
		], 'query');
		expect(texts(h.view.containerEl, 'a').join()).not.toContain('Own');
		expect(h.view.containerEl.querySelectorAll('a')).toHaveLength(1);
	});

	it('search says it is searching until the answer is there', async () => {
		h = await exclusionVault(false);
		vi.useFakeTimers();
		const answers: Array<(items: any[]) => void> = [];
		h.plugin.searchService = new SearchService({ memories: { search: () => new Promise(r => answers.push(r)) } } as any);
		const view = new SearchView({} as any, h.plugin);
		await view.onOpen();
		const results = view.contentEl.querySelector<HTMLElement>('.smartmemory-search-results')!;
		const input = view.contentEl.querySelector('input')!;
		const type = (text: string) => { input.value = text; input.dispatchEvent(new Event('input')); };
		type('one');
		expect(results.textContent).toBe('Searching...');
		await vi.advanceTimersByTimeAsync(300);
		type('one two');
		answers[0]([]);
		await vi.advanceTimersByTimeAsync(0);
		expect(results.textContent).toBe('Searching...');
		await vi.advanceTimersByTimeAsync(300);
		answers[1]([]);
		await vi.advanceTimersByTimeAsync(0);
		expect(results.textContent).toBe('No results');
		type('');
		expect(results.textContent).toBe('');
	});
});
