import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Notice, TFile } from 'obsidian';
import { registerSearchCommands } from '../src/commands/search';
import { ContradictionBanner } from '../src/enrichers/contradiction';
import { InlineSuggestions } from '../src/enrichers/suggestions';
import { SearchService } from '../src/services/search';
import { insertAtSpot, insertLink, openSpot } from '../src/util/insert-link';
import { newNoteLink, noteLink, titleAsName } from '../src/util/note-link';
import { AutolinkModal } from '../src/views/autolink-modal';
import { DecisionsPanel } from '../src/views/decisions-panel';
import { EntityView } from '../src/views/entity-view';
import { RecallModal } from '../src/views/recall-modal';
import { SearchView } from '../src/views/search-view';
import { exclusionVault } from './helpers/exclusion-vault';
import { textEditor as editorOver } from './helpers/text-editor';

const settle = () => new Promise(r => setTimeout(r, 0));
const texts = (root: HTMLElement, selector: string) => [...root.querySelectorAll(selector)].map(e => e.textContent);

function textEditor(text: string, from: number, to = from) {
	const note = { text };
	return Object.assign(editorOver(() => note.text, t => { note.text = t; }, from, to), { note });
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
		expect(insertLink(editor as any, '[[N]]')).toBeNull();
		expect(editor.note.text).toBe(want);
		expect(editor.edits).toBe(1);
		// What was selected still is, without a line break at its end. A cursor goes after the link.
		expect(editor.ranges).toEqual([from === to ? [from + 5, from + 5] : [from, from + text.slice(from, to).trimEnd().length]]);
	});

	it('keeps a selection made backwards', () => {
		const editor = textEditor('One two', 3, 0);
		insertLink(editor as any, '[[N]]');
		expect(editor.note.text).toBe('One [[N]] two');
		expect(editor.ranges).toEqual([[3, 0]]);
	});

	it.each([
		['several selections', 'One two', [[0, 3], [4, 7]], /several places/],
		['a selection and a second cursor', 'One two', [[0, 3], [7, 7]], /several places/],
		['a cursor in code', 'Some `code` here', [[8, 8]], /cursor is in code/],
		['a cursor in a link', 'See [[Ada|her]] here', [[11, 11]], /cursor is in code, a link/],
	])('writes nothing and says why: %s', (_name, text, ranges, why) => {
		const editor = textEditor(text, 0);
		editor.ranges = ranges as Array<[number, number]>;
		expect(insertLink(editor as any, '[[N]]')).toMatch(why);
		expect(editor.note.text).toBe(text);
		expect(editor.edits).toBe(0);
		expect(editor.ranges).toEqual(ranges);
	});

	it('keeps a table row whole', () => {
		const text = '| Who |\n| --- |\n| Ada |';
		const editor = textEditor(text, text.indexOf('Ada'), text.indexOf('Ada') + 3);
		insertLink(editor as any, '[[people/Ada|Ada]]');
		expect(editor.note.text).toBe('| Who |\n| --- |\n| Ada [[people/Ada\\|Ada]] |');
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

	it('is no link when the note is gone', () => {
		expect(noteLink(app(''), 'old/Bob.md', 'a.md')).toBeNull();
	});

	// What Obsidian 1.16.2 and 1.7.4 write for these names, and whether the link finds the note.
	it.each([
		['C# plan', '[[C# plan]]', false], ['a|b', '[[a|b|a|b]]', false], ['x]] y', '[[x]] y]]', false],
		['50% off', '[[50% off]]', true], ['a [b]', '[[a [b]]]', true], ['a^b', '[[a^b]]', true],
		['C# plan', '[C# plan](C#%20plan.md)', false], ['50% off', '[50% off](50%%20off.md)', false],
		['a [b]', '[a](a%20[b].md)', true], ['a^b', '[a^b](a^b.md)', true], ['Isaac Asimov', '[I](../../Isaac%20Asimov.md)', true],
		['C# notes/plan', '[[plan]]', true], ['C# notes/plan', '[[C# notes/plan]]', false], ['C# notes/plan', '[plan](../C#%20notes/plan.md)', false],
	])('to %s, written %s, is only given when it works', (name, link, works) => {
		const odd = Object.assign(new TFile(), { path: `${name}.md` });
		const vault: any = { vault: { getAbstractFileByPath: () => odd }, fileManager: { generateMarkdownLink: () => link } };
		expect(noteLink(vault, odd.path, 'projects/books/notes.md')).toBe(works ? link : null);
	});

	it('for a note that does not exist yet follows the link setting too', () => {
		const vault = (markdown: boolean): any => ({ vault: { getConfig: () => markdown } });
		const name = titleAsName('Plan #2 [draft] (new)');
		expect(newNoteLink(vault(false), name)).toBe('[[Plan -2 -draft- (new)]]');
		expect(newNoteLink(vault(true), name)).toBe('[Plan -2 -draft- (new)](Plan%20-2%20-draft-%20%28new%29.md)');
	});
});

describe('in a vault', () => {
	let h: Awaited<ReturnType<typeof exclusionVault>>;
	afterEach(async () => { vi.useRealTimers(); await h.close(); });

	const edges = 'smartmemory:\n  edges:\n    - type: LINKS_TO\n      target: smartmemory://test-exclusions/goal-1\n';
	const goals: Array<[string, boolean, string, boolean, string]> = [
		['off', false, 'Some text.\n', true, ''],
		['on, the goal known from our list', true, 'Some text.\n', true, edges],
		['on, the goal known from its header', true, '---\nresource: smartmemory://test-exclusions/goal-1\n---\nText.', false, edges],
		['on, the goal not saved', true, 'Some text.\n', false, ''],
		['on, the goal saved in another workspace', true, '---\nresource: smartmemory://elsewhere/goal-1\n---\nText.', false, ''],
	];
	it.each(goals)('auto-link shows and writes the same link, recorded in the header by the setting: %s', async (_name, on, goal, mapped, head) => {
		h = await exclusionVault(false, 'Public/note.md');
		h.settings.writeSmartMemoryExtension = on;
		h.add('Goal.md', goal);
		if (mapped) h.plugin.mappingStore.set('Goal.md', 'goal-1');
		const start = h.initial.indexOf('Target');
		const modal = new AutolinkModal(h.app, h.file, h.initial, [
			{ start, end: start + 6, matchedText: 'Target', target: 'Goal.md', entityName: 'Goal' },
		], h.plugin);
		modal.onOpen();
		expect(texts(modal.contentEl, '.smartmemory-autolink-context')).toEqual(['', ' is mentioned in this private …']);
		expect(texts(modal.contentEl, '.smartmemory-autolink-target')).toEqual(['[[Goal|Target]]']);
		await (modal as any).applyAndClose();
		expect(h.read(h.file)).toBe(h.initial.replace('Target', '[[Goal|Target]]').replace('semantic\n', `semantic\n${head}`));
		expect(h.writes).toBe(1);
		expect(/Not recorded.*Goal\.md/.test((Notice as any).lastMessage)).toBe(on && !head);
	});

	it('auto-link names the notes it cannot link to', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.add('C# plan.md');
		const start = h.initial.indexOf('Target');
		const modal = new AutolinkModal(h.app, h.file, h.initial, [
			{ start, end: start + 6, matchedText: 'Target', target: 'C# plan.md', entityName: 'Target' },
		], h.plugin);
		modal.onOpen();
		expect(modal.contentEl.querySelectorAll('.smartmemory-autolink-row')).toHaveLength(0);
		expect(modal.contentEl.textContent).toMatch(/Not linked: C# plan\.md\..*breaks links/);
		await (modal as any).applyAndClose();
		expect(h.writes).toBe(0);
	});

	/** Recall or the inline bar with one result, Public/other.md, opened for the note with "Target" selected. */
	async function openResults(where: 'recall' | 'inline'): Promise<() => void> {
		h = await exclusionVault(false, 'Public/note.md');
		h.add('Public/other.md');
		h.add('Public/second.md');
		h.plugin.mappingStore.set('Public/other.md', 'item-2');
		const start = h.initial.indexOf('Target');
		h.view.editor.ranges = [[start, start + 6]];
		if (where === 'inline') {
			const inline = new InlineSuggestions(h.plugin);
			(inline as any).render([{ itemId: 'item-2', title: 'Other', snippet: '', content: 'y' }], 'query');
			return () => h.view.containerEl.querySelector('a')!.click();
		}
		h.response.items = [{ item_id: 'item-2', content: 'other text' }];
		registerSearchCommands(h.plugin);
		const open = vi.spyOn(RecallModal.prototype, 'open').mockImplementation(() => {});
		await h.commands.get('recall-current-note').callback();
		const modal = open.mock.contexts[0] as RecallModal;
		open.mockRestore();
		await modal.onOpen();
		return () => [...modal.contentEl.querySelectorAll('button')].find(b => b.textContent === 'Insert link')!.click();
	}

	it.each(['recall', 'inline'] as const)('Insert link in %s keeps the selected text', async where => {
		const click = await openResults(where);
		click();
		expect(h.read(h.file)).toBe(h.initial.replace('Target', 'Target [[Public/other]]'));
		expect(h.view.editor.getSelection()).toBe('Target');
	});

	const changes: Array<[string, () => void, RegExp]> = [
		['another note is active', () => { h.app.workspace.getActiveViewOfType = () => ({ ...h.view }); }, /note or the cursor changed/],
		['the same pane shows another note', () => h.activate(h.app.vault.getAbstractFileByPath('Public/second.md')), /note or the cursor changed/],
		['the editor was replaced', () => { h.view.editor = { ...h.view.editor }; }, /note or the cursor changed/],
		['the note is in reading view now', () => { h.view.getMode = () => 'preview'; }, /note or the cursor changed/],
		['the text changed', () => writeFileSync(join(h.root, 'Public/note.md'), 'New. ' + h.initial), /note or the cursor changed/],
		['several places are selected', () => h.view.editor.ranges.push([0, 0]), /changed|several places/],
		['the linked note is gone', () => h.remove('Public/other.md'), /not in the vault any more/],
	];
	it.each(changes.map(([name]) => ['recall', name] as const).concat(changes.map(([name]) => ['inline', name] as any)))(
		'Insert link in %s writes nothing and says why when %s', async (where, name) => {
			const click = await openResults(where as 'recall' | 'inline');
			const [, change, why] = changes.find(c => c[0] === name)!;
			change();
			const before = ['Public/note.md', 'Public/second.md'].map(p => readFileSync(join(h.root, p), 'utf8'));
			(Notice as any).lastMessage = '';
			click();
			expect((Notice as any).lastMessage).toMatch(why);
			expect(['Public/note.md', 'Public/second.md'].map(p => readFileSync(join(h.root, p), 'utf8'))).toEqual(before);
			expect(h.writes).toBe(0);
		});

	it('Recall inserts nothing after the cursor moved, the inline bar goes with the cursor', async () => {
		let click = await openResults('recall');
		h.view.editor.ranges = [[h.initial.length, h.initial.length]];
		click();
		expect(h.writes).toBe(0);
		await h.close();
		click = await openResults('inline');
		h.view.editor.ranges = [[h.initial.length - 1, h.initial.length - 1]];
		click();
		expect(h.read(h.file)).toBe(h.initial.replace(/\n$/, '[[Public/other]]\n'));
	});

	it('Insert link in reading view says so', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.view.getMode = () => 'preview';
		expect(insertAtSpot(h.app, openSpot(h.view), '[[N]]')).toBe(false);
		expect((Notice as any).lastMessage).toMatch(/reading view/);
		expect(h.writes).toBe(0);
	});

	it.each([
		['the note is gone', () => h.remove('Goal.md'), ['[[Second|paragraph]]']],
		['the link setting changed', () => {
			h.app.fileManager.generateMarkdownLink = (f: TFile, _s: string, _p: string, text: string) => `[${text}](${f.path})`;
		}, ['[Target](Goal.md)', '[paragraph](Second.md)']],
	])('auto-link writes nothing and shows the new preview when %s', async (_name, change, shown) => {
		h = await exclusionVault(false, 'Public/note.md');
		h.add('Goal.md');
		h.add('Second.md');
		const at = (word: string, target: string) => {
			const start = h.initial.indexOf(word);
			return { start, end: start + word.length, matchedText: word, target, entityName: word };
		};
		const modal = new AutolinkModal(h.app, h.file, h.initial, [at('Target', 'Goal.md'), at('paragraph', 'Second.md')], h.plugin);
		const closed = vi.spyOn(modal, 'close');
		modal.onOpen();
		change();
		await (modal as any).applyAndClose();
		expect(h.read(h.file)).toBe(h.initial);
		expect((Notice as any).lastMessage).toMatch(/Nothing was written/);
		expect(closed).not.toHaveBeenCalled();
		expect(texts(modal.contentEl, '.smartmemory-autolink-target')).toEqual(shown);
		await (modal as any).applyAndClose();
		expect(closed).toHaveBeenCalled();
		for (const link of shown) expect(h.read(h.file)).toContain(link);
	});

	it.each(['our list', 'the header'])('recall leaves out the open note and what was made from it, never another note with the same text, known from %s', async known => {
		h = await exclusionVault(false, 'Public/note.md');
		h.settings.workspaceId = '';
		if (known === 'our list') h.map();
		h.response.items = [
			{ item_id: 'made', content: 'own text', derived_from: 'item-1' },
			{ item_id: 'made-too', content: 'own text', metadata: { derived_from: 'item-1' } },
			{ item_id: 'item-1', content: 'own text' },
			{ item_id: 'twin', content: 'own text' },
			...[1, 2, 3, 4, 5].map(n => ({ item_id: `other-${n}`, content: `other text ${n}` })),
		];
		const modal = new RecallModal(h.app, h.plugin, 'own text', h.file);
		await modal.onOpen();
		expect(texts(modal.contentEl, '.smartmemory-recall-result-title')).toEqual(['own text', ...[1, 2, 3, 4].map(n => `other text ${n}`)]);
	});

	it('recall still shows five when most of the answer is left out', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		h.settings.excludeFolders = ['Private'];
		h.response.items = [{ item_id: 'item-1', content: 'own text' }];
		for (let n = 1; n <= 12; n++) {
			h.plugin.mappingStore.set(`Private/${n}.md`, `private-${n}`);
			h.response.items.push({ item_id: `private-${n}`, content: 'private' });
		}
		for (let n = 1; n <= 7; n++) h.response.items.push({ item_id: `other-${n}`, content: `other text ${n}` });
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const modal = new RecallModal(h.app, h.plugin, 'own text', h.file);
		await modal.onOpen();
		expect(texts(modal.contentEl, '.smartmemory-recall-result-title')).toEqual([1, 2, 3, 4, 5].map(n => `other text ${n}`));
	});

	const news: Array<[string, () => void]> = [
		['another note is open in the same pane', () => {
			h.activate(h.add('Public/second.md'));
			h.handlers.get('file-open')!(h.view.file);
		}],
		['the note got another memory', () => {
			h.plugin.mappingStore.set('Public/note.md', 'item-9');
			h.plugin.noteChanged?.emit(null);
		}],
		['the server knows more about the note', () => h.plugin.noteChanged?.emit('Public/note.md')],
	];
	it.each(news.flatMap(([name]) => [['entities', name], ['decisions', name]]))('the %s panel is drawn again when %s', async (panel, name) => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		const view = panel === 'entities' ? new EntityView({} as any, h.plugin) : new DecisionsPanel({} as any, h.plugin);
		await view.onOpen();
		const before = view.contentEl.querySelector('h3, h4')!;
		h.handlers.get('file-open')?.(h.file);
		h.plugin.noteChanged?.emit('Public/unrelated.md');
		await h.flush();
		expect(view.contentEl.contains(before)).toBe(true);
		news.find(n => n[0] === name)![1]();
		await h.flush();
		expect(view.contentEl.contains(before)).toBe(false);
	});

	it('a click into a panel that shows an old note draws the right one', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		const view = new EntityView({} as any, h.plugin);
		await view.onOpen();
		const chip = view.contentEl.querySelector('.smartmemory-entity-chips')!.firstElementChild!;
		h.plugin.mappingStore.set('Public/note.md', 'item-9');
		h.handlers.get('active-leaf-change')!({ view });
		await h.flush();
		expect(view.contentEl.contains(chip)).toBe(false);
	});

	it('a click into a side panel does not draw it again, another note does', async () => {
		h = await exclusionVault(false, 'Public/note.md');
		h.map();
		const view = new EntityView({} as any, h.plugin);
		await view.onOpen();
		const chip = view.contentEl.querySelector('.smartmemory-entity-chips')!.firstElementChild!;
		expect(chip.textContent).toContain('Target');
		h.handlers.get('active-leaf-change')!({ view });
		await settle();
		expect(view.contentEl.contains(chip)).toBe(true);
		h.handlers.get('active-leaf-change')!(h.view.leaf);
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
		h.add('Public/other.md');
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

	it.each([
		['search, an answer', 'search', false], ['search, a failure', 'search', true],
		['recall, an answer', 'recall', false], ['recall, a failure', 'recall', true],
	])('what comes after closing is not shown: %s', async (_name, where, fails) => {
		h = await exclusionVault(false);
		let reply = () => {};
		const items = [{ item_id: 'late', content: 'Late text' }];
		h.plugin.searchService = new SearchService({ memories: { search: () => new Promise((yes, no) => {
			reply = () => (fails ? no(new Error('late failure')) : yes(items));
		}) } } as any);
		const listen = vi.spyOn(h.plugin.noteDeleted, 'on');
		const view: any = where === 'search' ? new SearchView({} as any, h.plugin) : new RecallModal(h.app, h.plugin, 'q');
		const opened = view.onOpen();
		const asked = where === 'search' ? view.runSearch('q') : opened;
		await settle();
		await view.onClose();
		const before = view.contentEl.textContent;
		const listeners = listen.mock.calls.length;
		reply();
		await asked;
		expect(view.contentEl.textContent).toBe(before);
		expect(listen.mock.calls.length).toBe(listeners);
	});

	it('a search closed before it was sent is not sent', async () => {
		h = await exclusionVault(false);
		vi.useFakeTimers();
		const search = vi.fn(async () => []);
		h.plugin.searchService = new SearchService({ memories: { search } } as any);
		const view = new SearchView({} as any, h.plugin);
		await view.onOpen();
		const input = view.contentEl.querySelector('input')!;
		input.value = 'one';
		input.dispatchEvent(new Event('input'));
		await view.onClose();
		await vi.advanceTimersByTimeAsync(1000);
		expect(search).not.toHaveBeenCalled();
	});
});
