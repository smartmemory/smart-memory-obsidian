/**
 * large-vault.electron.spec.ts: does the app stay usable with 1,000 notes?
 *
 * Switches the plugin on in a large vault, sends the whole folder, searches,
 * opens the graph pane and starts the app again. Prints the times and the
 * longest stall of the window for each step, and fails when a stall is long
 * enough to feel like a hang.
 *
 * Env:  LARGE_VAULT_NOTES  number of notes, default 1000
 *       LARGE_VAULT_SHOT, LARGE_VAULT_DETAILS_SHOT
 *                          paths for a picture of the graph pane as it opens, and
 *                          with "Show extracted details" on
 *       REAL_API_URL, REAL_API_KEY, REAL_WORKSPACE
 *                          run against a service instead of the mock, with a
 *                          throwaway workspace that you remove afterwards
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect } from './obsidian-app';

const NOTES = Number(process.env.LARGE_VAULT_NOTES ?? 1000);
const REAL = process.env.REAL_API_URL;
/** A window that does not answer for this long feels like a hang. */
const MAX_STALL_MS = 1_000;

const PEOPLE = ['Amara Osei', 'Ben Lindqvist', 'Chiara Romano', 'Dmitri Volkov', 'Elif Kaya', 'Farid Haddad', 'Grace Mbeki', 'Hugo Martens'];
const PROJECTS = ['Bluebird', 'Heron', 'Kestrel', 'Osprey', 'Plover', 'Redwing', 'Sandpiper', 'Tern', 'Wagtail', 'Yellowhammer'];
const THEMES = ['pricing', 'hiring', 'the data model', 'the launch date', 'support load', 'the supplier contract', 'the onboarding flow'];

function note(i: number): string {
	const person = PEOPLE[i % PEOPLE.length];
	const project = PROJECTS[(i * 7) % PROJECTS.length];
	const theme = THEMES[(i * 3) % THEMES.length];
	return [
		`# Note ${i}`,
		'',
		`${person} and I went over ${theme} for [[${project}]] in session ${i}.`,
		`We compared it with [[Note ${(i * 13 + 1) % NOTES}]] and agreed to spend ${100 + i} hours on it.`,
		'',
		`- ${person} writes the first draft and sends it round by week ${(i % 52) + 1}.`,
		`- The open point is how ${theme} changes when the team grows to ${(i % 40) + 3} people.`,
		'',
		'The rest of the discussion was about what we learned last quarter. '.repeat(8),
		'',
	].join('\n');
}

/** Collects the browser's own long-task records (every block of the window over 50 ms). */
async function watchStalls(page: Page): Promise<void> {
	await page.evaluate(() => {
		const w = window as any;
		w.__stalls = [];
		w.__stallWatch?.disconnect();
		w.__stallWatch = new PerformanceObserver((list) => {
			for (const e of list.getEntries()) w.__stalls.push(Math.round(e.duration));
		});
		w.__stallWatch.observe({ entryTypes: ['longtask'] });
	});
}

async function takeStalls(page: Page): Promise<{ longest: number; total: number; count: number }> {
	await page.waitForTimeout(100);
	return page.evaluate(() => {
		const all: number[] = (window as any).__stalls.splice(0);
		return { longest: Math.max(0, ...all), total: all.reduce((a, b) => a + b, 0), count: all.length };
	});
}

const plugin = (page: Page) =>
	page.evaluate(() => {
		const p = (window as any).app.plugins.plugins.smartmemory;
		return {
			// Two notes of the fixture vault carry an id already, they do not count.
			mapped: Object.keys(p.mappingStore.toJSON().fileToMemory).filter((f) => f.startsWith('Large/')).length,
			busy: p.ingestService.batchInProgress as boolean,
		};
	});

test.describe('large vault', () => {
	test.use({
		pluginSettings: REAL
			? { apiUrl: REAL, apiKey: process.env.REAL_API_KEY, workspaceId: process.env.REAL_WORKSPACE }
			: {},
		prepareVault: async ({}, use) =>
			use((vaultDir) => {
				mkdirSync(resolve(vaultDir, 'Large'));
				for (let i = 0; i < NOTES; i++) writeFileSync(resolve(vaultDir, 'Large', `Note ${i}.md`), note(i));
			}),
	});

	test(`the app stays usable with ${NOTES} notes`, async ({ obsidian }) => {
		test.setTimeout(REAL ? 60 * 60_000 : 5 * 60_000);
		const { page } = obsidian;
		const report = (step: string, ms: number, stalls: { longest: number; total: number; count: number }, extra = '') => {
			console.log(`[large-vault] ${step}: ${Math.round(ms)} ms, longest stall ${stalls.longest} ms, all stalls ${stalls.total} ms in ${stalls.count}${extra}`);
			expect.soft(stalls.longest, `longest stall during: ${step}`).toBeLessThan(MAX_STALL_MS);
		};
		console.log(`[large-vault] ${NOTES} notes, Obsidian ${obsidian.appVersion}, backend ${REAL ?? 'mock'}`);
		await expect.poll(() => page.evaluate(() => (window as any).app.vault.getMarkdownFiles().length)).toBeGreaterThan(NOTES);
		// Obsidian's own first index of the new vault is not ours to measure.
		await page.waitForTimeout(5_000);
		await watchStalls(page);

		await test.step('switch the plugin on', async () => {
			const ms = await page.evaluate(async () => {
				const plugins = (window as any).app.plugins;
				await plugins.disablePlugin('smartmemory');
				const t = performance.now();
				await plugins.enablePlugin('smartmemory');
				return performance.now() - t;
			});
			await page.waitForTimeout(3_000);
			report('switch the plugin on', ms, await takeStalls(page));
			expect((await plugin(page)).mapped, 'notes sent just by switching on').toBe(0);
		});

		await test.step('first sync', async () => {
			await obsidian.openNote('Large/Note 0.md');
			const start = Date.now();
			await obsidian.runCommand('ingest-folder');
			const opens: number[] = [];
			let state = await plugin(page);
			let shown = start;
			while (state.busy) {
				// What a user does meanwhile: open another note and read it.
				const t = Date.now();
				await obsidian.openNote(`Large/Note ${(opens.length * 37) % NOTES}.md`);
				opens.push(Date.now() - t);
				await page.waitForTimeout(500);
				state = await plugin(page);
				if (Date.now() - shown > 30_000) {
					shown = Date.now();
					console.log(`[large-vault] ${state.mapped} notes sent after ${Math.round((shown - start) / 1000)} s`);
				}
			}
			const ms = Date.now() - start;
			opens.sort((a, b) => a - b);
			report('first sync', ms, await takeStalls(page),
				`, ${(state.mapped / (ms / 1000)).toFixed(1)} notes/s, opening a note meanwhile: median ${opens[opens.length >> 1]} ms, slowest ${opens.at(-1)} ms of ${opens.length}`);
			expect(state.mapped, 'notes with an id after the sync').toBe(NOTES);
		});

		await test.step('search', async () => {
			await obsidian.runCommand('open-search');
			const results = page.locator('.smartmemory-search-result');
			for (const word of ['Bluebird', 'supplier contract', 'Grace Mbeki']) {
				await page.locator('.smartmemory-search-input').fill('');
				await expect(results).toHaveCount(0);
				const start = Date.now();
				await page.locator('.smartmemory-search-input').fill(word);
				await expect(results.first()).toBeVisible({ timeout: 30_000 });
				report(`search "${word}"`, Date.now() - start, await takeStalls(page), `, ${await results.count()} results`);
			}
		});

		await test.step('graph pane', async () => {
			const start = Date.now();
			await obsidian.runCommand('open-graph');
			await page.waitForFunction(() =>
				[...document.querySelectorAll<HTMLCanvasElement>('.workspace-leaf-content[data-type="smartmemory-graph"] canvas')].some((c) => {
					const px = c.width && c.height ? c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data : undefined;
					return !!px && px.some((v, i) => i % 4 === 3 && v > 0);
				}), undefined, { timeout: 60_000, polling: 250 });
			const drawn = Date.now() - start;
			// The layout goes on after the first picture.
			await page.waitForTimeout(8_000);
			report('graph pane, first picture', drawn, await takeStalls(page));
			if (process.env.LARGE_VAULT_SHOT) await page.screenshot({ path: process.env.LARGE_VAULT_SHOT });
			if (process.env.LARGE_VAULT_DETAILS_SHOT) {
				const pane = page.locator('.workspace-leaf-content[data-type="smartmemory-graph"]');
				// Room for the graph: both sidebars and the filter list closed.
				await page.evaluate(() => {
					const { leftSplit, rightSplit } = (window as any).app.workspace;
					leftSplit.collapse();
					rightSplit.collapse();
				});
				await pane.getByRole('button', { name: 'Filters', exact: true }).click();
				await pane.getByTestId('show-extracted-toggle').check();
				await page.waitForTimeout(15_000);
				await pane.getByRole('button', { name: 'Fit', exact: true }).click();
				await page.waitForTimeout(2_000);
				await page.screenshot({ path: process.env.LARGE_VAULT_DETAILS_SHOT });
				// For the picture only: the next step measures from the default again.
				await pane.getByTestId('show-extracted-toggle').uncheck();
				await page.waitForTimeout(3_000);
				await takeStalls(page);
			}
		});

		await test.step('start the app again', async () => {
			const sent = obsidian.mock.items.size;
			const start = Date.now();
			await obsidian.reload();
			const ms = Date.now() - start;
			await watchStalls(page);
			await page.waitForTimeout(4_000);
			report('start the app again', ms, await takeStalls(page));
			expect((await plugin(page)).mapped).toBe(NOTES);
			expect(obsidian.mock.items.size, 'nothing is sent again').toBe(sent);
		});
	});
});
