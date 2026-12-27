/**
 * reading-and-linking.electron.spec.ts: what a user sees while reading related
 * notes and putting links into their own text, in the real app.
 *
 * Every click is a real mouse click, and a note is compared as a whole, so a
 * lost sentence or a changed header shows.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import type { MockItem } from './mock-backend';
import { test, expect } from './obsidian-app';

const pane = (type: string) => `.workspace-leaf-content[data-type="smartmemory-${type}"]`;

function item(id: string, content: string, entities: string[] = []): MockItem {
	return { item_id: id, content, memory_type: 'semantic', origin: 'import:obsidian', entities };
}

const notes = (files: Record<string, string>) => (vaultDir: string) => {
	for (const [name, text] of Object.entries(files)) {
		mkdirSync(resolve(vaultDir, name, '..'), { recursive: true });
		writeFileSync(resolve(vaultDir, name), text);
	}
};

/** The option "Use [[Wikilinks]]" of Obsidian, turned off. */
function useMarkdownLinks(vaultDir: string, more: Record<string, unknown> = {}): void {
	const file = resolve(vaultDir, '.obsidian/app.json');
	writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), useMarkdownLinks: true, ...more }));
}

const clickIntoNote = (page: Page) => page.locator('.workspace-split.mod-root .cm-content').click();

test.describe('side panels', () => {
	test.use({
		backend: { items: [item('mem-one', 'One', ['Bluebird']), item('mem-two', 'Two', ['Bluebird'])] },
		mappings: { 'Plain Note.md': 'mem-one', 'Link Target.md': 'mem-two' },
	});

	test('the first click on a name works while the cursor is in the note', async ({ obsidian }) => {
		await obsidian.openNote('Plain Note.md');
		await obsidian.runCommand('open-entities');
		const panel = obsidian.page.locator(pane('entities'));
		await expect(panel.locator('.smartmemory-entity-chip')).toHaveCount(1);
		await clickIntoNote(obsidian.page);
		await obsidian.page.waitForTimeout(1_000);

		await panel.locator('.smartmemory-entity-chip', { hasText: 'Bluebird' }).click();
		await expect(panel.locator('.smartmemory-entity-cross-result')).toHaveText(['Link Target.md']);
		// And the list stays: nothing draws the panel again behind the click.
		await obsidian.page.waitForTimeout(1_000);
		await expect(panel.locator('.smartmemory-entity-cross-result')).toHaveCount(1);

		// Another note still changes the panel.
		await obsidian.openNote('Decisions Source.md');
		await expect(panel.locator('.smartmemory-entity-chip')).toHaveCount(0);
	});

	test('a click into the decisions panel leaves its rows in place', async ({ obsidian }) => {
		await obsidian.openNote('Decisions Source.md');
		await obsidian.runCommand('open-decisions-panel');
		const panel = obsidian.page.locator(pane('decisions'));
		await expect(panel).toContainText('FalkorDB');
		await clickIntoNote(obsidian.page);
		await obsidian.page.waitForTimeout(1_000);

		const row = await panel.getByText('FalkorDB').first().elementHandle();
		await row!.click();
		await obsidian.page.waitForTimeout(1_000);
		expect(await row!.evaluate((el) => el.isConnected), 'the clicked row is still on the screen').toBe(true);
	});
});

const HEADER = '---\ntitle: Bird watching\ntags:\n  - field-notes\n---\n';

test.describe('auto-link', () => {
	const files = {
		'Bird.md': `${HEADER}Link Target is the start, a link target comes later.\n\n| Place | Seen |\n| --- | --- |\n| link target | yes |\n`,
	};
	test.use({
		backend: { items: [item('mem-one', 'One', ['Link Target'])] },
		mappings: { 'Bird.md': 'mem-one' },
		prepareVault: async ({}, use) => use(notes(files)),
	});

	test('the preview shows the text and the wikilinks, Apply writes exactly those and keeps the header', async ({ obsidian }) => {
		await obsidian.openNote('Bird.md');
		await obsidian.runCommand('autolink-current-note');

		const modal = obsidian.page.locator('.smartmemory-autolink-modal');
		await expect(modal.locator('.smartmemory-autolink-row')).toHaveCount(3);
		const shown = await modal.locator('.smartmemory-autolink-target').allTextContents();
		// Newer Obsidian versions shorten a link whose text differs only in case.
		expect([
			['[[Link Target]]', '[[Link Target|link target]]', '[[Link Target\\|link target]]'],
			['[[Link Target]]', '[[link target]]', '[[link target]]'],
		]).toContainEqual(shown);
		await expect(modal).not.toContainText('Bird watching');
		await expect(modal).not.toContainText('field-notes');
		expect(await obsidian.readNote('Bird.md')).toBe(files['Bird.md']);

		await modal.getByRole('button', { name: 'Apply selected' }).click();
		await expect(modal).toHaveCount(0);
		await obsidian.page.waitForTimeout(1_000);
		expect(await obsidian.readNote('Bird.md')).toBe(
			`${HEADER}${shown[0]} is the start, a ${shown[1]} comes later.\n\n`
			+ `| Place | Seen |\n| --- | --- |\n| ${shown[2]} | yes |\n`,
		);
		// Obsidian itself finds the note behind every link.
		await expect
			.poll(() => obsidian.page.evaluate(() => (window as any).app.metadataCache.resolvedLinks['Bird.md']))
			.toEqual({ 'Link Target.md': 3 });
	});

	test.describe('with wikilinks turned off in Obsidian', () => {
		test.use({
			prepareVault: async ({}, use) => use((vaultDir) => {
				useMarkdownLinks(vaultDir);
				notes({ 'Bird.md': `${HEADER}See Link Target.\n` })(vaultDir);
			}),
		});

		test('the links are Markdown links', async ({ obsidian }) => {
			await obsidian.openNote('Bird.md');
			await obsidian.runCommand('autolink-current-note');
			const modal = obsidian.page.locator('.smartmemory-autolink-modal');
			await expect(modal.locator('.smartmemory-autolink-target')).toHaveText('[Link Target](Link%20Target.md)');
			await modal.getByRole('button', { name: 'Apply selected' }).click();
			await expect.poll(() => obsidian.readNote('Bird.md')).toBe(`${HEADER}See [Link Target](Link%20Target.md).\n`);
		});
	});
});

test.describe('auto-link from a note in a folder', () => {
	const SOURCE = 'projects/books/notes.md';
	const cases = [
		{
			name: 'wikilinks', prepare: () => {}, skipped: 'people/C# club.md',
			want: 'Met [[Isaac Asimov]] at C# club and [[50% club]] today.\n',
			found: { 'people/Isaac Asimov.md': 1, 'people/50% club.md': 1 },
		},
		{
			name: 'relative Markdown links', prepare: (dir: string) => useMarkdownLinks(dir, { newLinkFormat: 'relative' }),
			skipped: 'people/C# club.md, people/50% club.md',
			want: 'Met [Isaac Asimov](../../people/Isaac%20Asimov.md) at C# club and 50% club today.\n',
			found: { 'people/Isaac Asimov.md': 1 },
		},
	];
	for (const { name, prepare, skipped, want, found } of cases) {
		test.describe(name, () => {
			test.use({
				backend: { items: [item('mem-one', 'One', ['Isaac Asimov', 'C# club', '50% club'])] },
				mappings: { [SOURCE]: 'mem-one' },
				prepareVault: async ({}, use) => use((vaultDir) => {
					prepare(vaultDir);
					notes({
						[SOURCE]: 'Met Isaac Asimov at C# club and 50% club today.\n',
						'people/Isaac Asimov.md': 'A.\n', 'people/C# club.md': 'B.\n', 'people/50% club.md': 'C.\n',
					})(vaultDir);
				}),
			});

			test('every written link leads to its note, the others are named', async ({ obsidian }) => {
				await obsidian.openNote(SOURCE);
				await obsidian.runCommand('autolink-current-note');
				const modal = obsidian.page.locator('.smartmemory-autolink-modal');
				await expect(modal.locator('.smartmemory-autolink-left-out')).toContainText(`Not linked: ${skipped}. `);
				await modal.getByRole('button', { name: 'Apply selected' }).click();
				await expect.poll(() => obsidian.readNote(SOURCE)).toBe(want);
				await expect
					.poll(() => obsidian.page.evaluate((path) => (window as any).app.metadataCache.resolvedLinks[path], SOURCE))
					.toEqual(found);
			});
		});
	}
});

test.describe('recall', () => {
	const SENTENCE = 'The bluebird sings at dawn.';
	const TEXT = `# Morning\n\n${SENTENCE} Then it flies off.\n`;
	test.use({
		backend: { items: [
			item('mem-own', `# Morning\n\n${SENTENCE} Then it flies off.`),
			item('mem-target', `Seen again: ${SENTENCE}`),
			item('mem-loose', `Loose memory: ${SENTENCE}`),
		] },
		mappings: { 'Morning.md': 'mem-own', 'Link Target.md': 'mem-target' },
		prepareVault: async ({}, use) => use(notes({ 'Morning.md': TEXT })),
	});

	test('leaves out the open note, and Insert link keeps the selected sentence', async ({ obsidian }) => {
		const { page } = obsidian;
		await obsidian.openNote('Morning.md');
		await clickIntoNote(page);
		await page.evaluate(() => {
			(window as any).app.workspace.activeEditor.editor.setSelection({ line: 2, ch: 0 }, { line: 2, ch: 27 });
		});
		const editor = () => page.evaluate(() => {
			const e = (window as any).app.workspace.activeEditor.editor;
			return { text: e.getValue(), selected: e.getSelection() };
		});
		expect((await editor()).selected).toBe(SENTENCE);

		await obsidian.runCommand('recall-current-note');
		const modal = page.locator('.smartmemory-recall-modal');
		const titles = modal.locator('.smartmemory-recall-result-title');
		await expect(titles.first()).toBeVisible();
		await expect.soft(titles).toHaveText([`Seen again: ${SENTENCE}`, `Loose memory: ${SENTENCE}`]);

		await modal.locator('.smartmemory-recall-result', { hasText: 'Seen again' }).getByRole('button', { name: 'Insert link' }).click();
		await expect(modal).toHaveCount(0);
		expect(await editor()).toEqual({
			text: `# Morning\n\n${SENTENCE} [[Link Target]] Then it flies off.\n`,
			selected: SENTENCE,
		});

		await page.evaluate(() => (window as any).app.workspace.activeEditor.editor.focus());
		await page.keyboard.press('Control+z');
		expect((await editor()).text, 'the note after one undo').toBe(TEXT);
	});
});

test.describe('search', () => {
	test.use({ backend: { items: [item('mem-target', 'Bluebird project notes')] } });

	test('says it is searching while it is, also after an empty answer', async ({ obsidian }) => {
		const { page, mock } = obsidian;
		await obsidian.runCommand('open-search');
		const box = page.locator('.smartmemory-search-input');
		const results = page.locator('.smartmemory-search-results');
		await box.fill('nothing like this');
		await expect(results).toHaveText('No results');

		mock.searchDelayMs = 2_000;
		await box.fill('bluebird');
		await page.waitForTimeout(100);
		await expect.soft(results, 'before the request').toHaveText('Searching...', { timeout: 100 });
		await page.waitForTimeout(1_000);
		await expect.soft(results, 'during the request').toHaveText('Searching...', { timeout: 100 });
		await expect(results).toContainText('Bluebird project notes');

		await box.fill('');
		await page.waitForTimeout(600);
		await expect(results).toHaveText('');
	});

	// What the server or something in front of it answers, and what the user reads.
	const refusals: Array<{ name: string; status: number; type?: string; body?: string; want: RegExp }> = [
		{ name: '403 with a reason', status: 403, type: 'application/json', body: '{"detail":"No access to this workspace"}', want: /No access to this workspace/ },
		{ name: '403 without one', status: 403, want: /refused.*HTTP 403/ },
		{ name: '503 with a reason', status: 503, type: 'application/json', body: '{"detail":"Search is restarting"}', want: /Search is restarting/ },
		{ name: '503 web page', status: 503, type: 'text/html', body: '<html>Service Unavailable</html>', want: /could not answer.*HTTP 503/ },
		{ name: '200 web page, another server', status: 200, type: 'text/html', body: '<html>Router login</html>', want: /Not a SmartMemory server\. Check the API URL/ },
		{ name: '403 with an address', status: 403, type: 'application/json', body: '{"detail":"Refused by https://box.example/x"}', want: /Refused by \[address\]$/ },
		{ name: '404 web page, a wrong address', status: 404, type: 'text/html', body: '<html>Not found</html>', want: /Not a SmartMemory server\. Check the API URL/ },
	];

	test('a refused search says what happened', async ({ obsidian }) => {
		const { page, mock } = obsidian;
		await obsidian.runCommand('open-search');
		const error = page.locator('.smartmemory-search-error');
		for (const { name, want, ...fault } of refusals) {
			await page.locator('.smartmemory-search-input').fill('');
			await page.waitForTimeout(500);
			mock.faults.set('/memory/search', fault);
			await page.locator('.smartmemory-search-input').fill(name);
			await expect(error, name).toBeVisible();
			await expect.soft(error, name).toHaveText(want, { timeout: 500 });
		}
	});
});
