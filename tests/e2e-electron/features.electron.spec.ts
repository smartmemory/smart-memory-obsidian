/**
 * features.electron.spec.ts: what the plugin does for the user, in the real app.
 *
 * One test per function (connect, save, search, backlinks, graph, auto-link,
 * settings, start of the app). Each looks at the effect: the text on the
 * screen, the note on disk, or what the backend received.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import type { MockItem } from './mock-backend';
import { test, expect } from './obsidian-app';

const pane = (type: string) => `.workspace-leaf-content[data-type="smartmemory-${type}"]`;

function item(id: string, content: string, entities: string[] = []): MockItem {
	return { item_id: id, content, memory_type: 'semantic', origin: 'import:obsidian', entities };
}

const savedData = (vaultDir: string) =>
	JSON.parse(readFileSync(resolve(vaultDir, '.obsidian/plugins/smartmemory/data.json'), 'utf8'));

const saves = (requests: { method: string; path: string }[]) =>
	requests.filter((r) => r.method === 'POST' && r.path === '/memory/ingest').length;

/** Opens our settings tab and returns the window it is in: current versions show settings in a window of their own. */
async function openSettingsTab(page: Page): Promise<Page> {
	await page.evaluate(() => {
		const setting = (window as any).app.setting;
		setting.open();
		setting.openTabById('smartmemory');
	});
	let found: Page | undefined;
	await expect
		.poll(async () => {
			for (const p of page.context().pages()) {
				if (await p.locator('.setting-item-name', { hasText: 'Workspace ID override' }).count().catch(() => 0)) found = p;
			}
			return !!found;
		}, { message: 'the SmartMemory settings tab should be shown in one of the windows' })
		.toBe(true);
	return found!;
}

test.describe('connect', () => {
	test.use({ backend: { items: [item('mem-a', 'First'), item('mem-b', 'Second')] } });

	test('the status bar shows the connection and the number of memories', async ({ obsidian }) => {
		await expect(obsidian.page.locator('.smartmemory-status-bar')).toContainText('SmartMemory: 2 memories');
	});
});

test.describe('save', () => {
	test('the ingest command sends the note and writes its id into the note', async ({ obsidian }) => {
		await obsidian.openNote('Plain Note.md');
		await obsidian.runCommand('ingest-current-note');

		await expect.poll(() => obsidian.mock.items.size).toBe(1);
		const [saved] = [...obsidian.mock.items.values()];
		expect(saved.source_path).toBe('Plain Note.md');
		expect(saved.origin).toBe('import:obsidian');
		expect(saved.content).toContain('# Plain Note');

		await expect.poll(() => obsidian.readNote('Plain Note.md')).toMatch(/^---\n[\s\S]*resource:.*mem-saved-1[\s\S]*\n---\n/);
		expect(await obsidian.readNote('Plain Note.md')).toContain('# Plain Note');
	});

	test.describe('on edit', () => {
		test.use({ pluginSettings: { autoIngestOnSave: true, ingestDebounceMs: 500 } });

		test('typing into a note sends the new text once', async ({ obsidian }) => {
			await obsidian.openNote('Plain Note.md');
			await obsidian.page.evaluate(() => {
				(window as any).app.workspace.activeEditor.editor.replaceRange('Typed in the app.\n', { line: 0, ch: 0 });
			});
			await expect
				.poll(() => [...obsidian.mock.items.values()].map((i) => i.content).join(), { timeout: 15_000 })
				.toContain('Typed in the app.');
			// Our own write of the id must not send the note again.
			await obsidian.page.waitForTimeout(4_000);
			expect(saves(obsidian.mockRequests)).toBe(1);
		});
	});
});

test.describe('search', () => {
	test.use({
		backend: { items: [item('mem-target', 'Bluebird project notes'), item('mem-other', 'Shopping list')] },
		mappings: { 'Link Target.md': 'mem-target' },
	});

	test('a query lists the match and a click opens its note', async ({ obsidian }) => {
		await obsidian.runCommand('open-search');
		await obsidian.page.locator('.smartmemory-search-input').fill('bluebird');

		const results = obsidian.page.locator('.smartmemory-search-result');
		await expect(results).toHaveCount(1);
		await expect(results).toContainText('Bluebird project notes');
		await results.click();
		await expect.poll(obsidian.activeNotePath).toBe('Link Target.md');
	});
});

test.describe('backlinks', () => {
	test.use({
		backend: { items: [item('mem-one', 'One', ['Bluebird']), item('mem-two', 'Two', ['Bluebird'])] },
		mappings: { 'Plain Note.md': 'mem-one', 'Link Target.md': 'mem-two' },
	});

	test('the panel lists the entities of the note and the other notes naming them', async ({ obsidian }) => {
		await obsidian.openNote('Plain Note.md');
		await obsidian.runCommand('open-entities');

		const panel = obsidian.page.locator(pane('entities'));
		await panel.locator('.smartmemory-entity-chip', { hasText: 'Bluebird' }).click();
		const others = panel.locator('.smartmemory-entity-cross-result');
		await expect(others).toHaveCount(1);
		await others.getByText('Link Target.md').click();
		await expect.poll(obsidian.activeNotePath).toBe('Link Target.md');
	});
});

test.describe('graph', () => {
	test.use({
		backend: { items: [item('mem-one', 'One', ['Bluebird', 'Heron']), item('mem-two', 'Two', ['Bluebird'])] },
	});

	test('the pane draws the graph and loads it again only after a save', async ({ obsidian }) => {
		const loads = () => obsidian.mockRequests.filter((r) => r.path === '/memory/graph/full').length;
		await obsidian.openNote('Plain Note.md');
		await obsidian.page.evaluate(async () => {
			const { workspace } = (window as any).app;
			await workspace.getLeaf('split').setViewState({ type: 'smartmemory-graph', active: true });
		});

		const canvas = obsidian.page.locator(`${pane('graph')} canvas`).last();
		await expect(canvas).toBeVisible();
		// Something is really painted, on any of the stacked canvases.
		await expect
			.poll(() =>
				obsidian.page.evaluate((sel) =>
					[...document.querySelectorAll<HTMLCanvasElement>(sel)].reduce((sum, c) => {
						const px = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data ?? [];
						let painted = 0;
						for (let i = 3; i < px.length; i += 4) if (px[i]) painted++;
						return sum + painted;
					}, 0), `${pane('graph')} canvas`),
			)
			.toBeGreaterThan(200);

		await obsidian.page.waitForTimeout(1_000);
		const before = loads();
		expect(before).toBeGreaterThan(0);
		for (const note of ['Link Target.md', 'Lineage Source.md', 'Plain Note.md']) {
			await obsidian.openNote(note);
			await obsidian.page.waitForTimeout(400);
		}
		expect(loads(), 'loads of the full graph after three note switches').toBe(before);

		await obsidian.runCommand('ingest-current-note');
		await expect.poll(() => saves(obsidian.mockRequests)).toBe(1);
		await obsidian.page.waitForTimeout(1_000);
		await obsidian.openNote('Link Target.md');
		await expect.poll(loads, { message: 'a load after a save and a note switch' }).toBeGreaterThan(before);
		await obsidian.page.waitForTimeout(1_000);
		const afterSave = loads();
		await obsidian.openNote('Lineage Source.md');
		await obsidian.page.waitForTimeout(1_000);
		expect(loads(), 'no more loads without another save').toBe(afterSave);
	});
});

test.describe('auto-link', () => {
	test.use({
		backend: { items: [item('mem-one', 'One', ['Link Target'])] },
		mappings: { 'Bird.md': 'mem-one' },
		prepareVault: async ({}, use) =>
			use((vaultDir) => writeFileSync(resolve(vaultDir, 'Bird.md'), '# Bird\n\nSee Link Target for more.\n')),
	});

	test('the preview shows the link and Apply writes it into the note', async ({ obsidian }) => {
		await obsidian.openNote('Bird.md');
		await obsidian.runCommand('autolink-current-note');

		const modal = obsidian.page.locator('.smartmemory-autolink-modal');
		await expect(modal.locator('.smartmemory-autolink-row')).toHaveCount(1);
		await expect(modal.locator('.smartmemory-autolink-target')).toContainText('[Link Target](Link Target.md)');
		expect(await obsidian.readNote('Bird.md')).toContain('See Link Target for more.');

		await modal.getByRole('button', { name: 'Apply selected' }).click();
		await expect.poll(() => obsidian.readNote('Bird.md')).toContain('See [Link Target](Link%20Target.md) for more.');
		await expect(modal).toHaveCount(0);
	});
});

test.describe('settings', () => {
	test('a change is saved and is still there after a restart of the app window', async ({ obsidian }) => {
		const autoSave = (p: Page) =>
			p.locator('.setting-item', { hasText: 'Auto-ingest on save' }).locator('.checkbox-container');
		let settings = await openSettingsTab(obsidian.page);
		await expect(autoSave(settings)).not.toHaveClass(/is-enabled/);
		await autoSave(settings).click();
		await expect.poll(() => savedData(obsidian.vaultDir).settings.autoIngestOnSave).toBe(true);

		const listCalls = () => obsidian.mockRequests.filter((r) => r.path === '/memory/list').length;
		const before = listCalls();
		await settings.getByRole('button', { name: 'Test' }).click();
		await expect.poll(listCalls).toBeGreaterThan(before);
		await expect
			.poll(async () => (await Promise.all(obsidian.page.context().pages().map((p) => p.locator('.notice').allTextContents()))).flat().join())
			.toContain('SmartMemory: connected');

		await obsidian.reload();
		settings = await openSettingsTab(obsidian.page);
		await expect(autoSave(settings)).toHaveClass(/is-enabled/);
	});
});

test.describe('start of the app', () => {
	test.use({ pluginSettings: { autoIngestOnCreate: true, ingestDebounceMs: 500 } });

	test('opening a vault sends no note, a note made afterwards is sent', async ({ obsidian }) => {
		await obsidian.reload();
		await obsidian.page.waitForTimeout(4_000);
		expect(obsidian.mockRequests.filter((r) => r.path === '/memory/ingest').map((r) => r.body?.context?.source_path)).toEqual([]);

		await obsidian.page.evaluate(async () => {
			await (window as any).app.vault.create('New.md', 'A note made by the user.');
		});
		await expect.poll(() => saves(obsidian.mockRequests)).toBe(1);
	});
});
