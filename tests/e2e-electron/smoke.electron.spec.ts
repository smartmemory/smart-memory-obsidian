/**
 * smoke.electron.spec.ts — DIST-OBSIDIAN-E2E-2 (Tier 2)
 *
 * The launcher de-risk test: proves the real Obsidian binary boots into the
 * fixture vault with the plugin loaded and no plugin-level console errors.
 * Everything else in this tier builds on this passing.
 */
import { test, expect } from './obsidian-app';

test('real Obsidian boots into the fixture vault with the smartmemory plugin loaded', async ({ obsidian }) => {
	const loaded = await obsidian.page.evaluate(() => {
		const plugins = (window as any).app?.plugins;
		return {
			present: !!plugins?.plugins?.smartmemory,
			enabled: plugins?.enabledPlugins?.has?.('smartmemory') ?? false,
			vaultName: (window as any).app?.vault?.getName?.() ?? null,
		};
	});

	expect(loaded.present, 'smartmemory plugin instance should exist').toBe(true);
	expect(loaded.enabled, 'smartmemory should be in enabledPlugins').toBe(true);
	expect(loaded.vaultName).toBe('fixture-vault');
});

test('plugin loads without console errors', async ({ obsidian }) => {
	// A whole start with the console watched from its first line.
	obsidian.consoleErrors.length = 0;
	await obsidian.reload();
	// Give any deferred load work a beat to surface errors.
	await obsidian.page.waitForTimeout(1500);

	// Obsidian 1.16.2 logs this one at every start, with our plugin switched off as well.
	const ours = obsidian.consoleErrors.filter((e) => !e.startsWith("Blocked script execution in 'about:srcdoc'"));
	expect(ours, `console errors:\n${ours.join('\n')}`).toEqual([]);
});
