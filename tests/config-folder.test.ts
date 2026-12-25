import { describe, expect, it, vi } from 'vitest';
import SmartMemoryPlugin from '../src/main';
import { EMPTY_MAPPINGS } from '../src/types';
import { isPathExcluded } from '../src/util/exclusions';

async function loaded(configDir: string, settings: Record<string, unknown>): Promise<SmartMemoryPlugin> {
	const plugin = Object.create(SmartMemoryPlugin.prototype);
	plugin.app = { vault: { configDir } };
	plugin.writeTail = Promise.resolve();
	plugin.saveData = vi.fn().mockResolvedValue(undefined);
	plugin.loadData = vi.fn().mockResolvedValue({ settings, mappings: EMPTY_MAPPINGS });
	await plugin.loadSettings();
	return plugin;
}

describe('the vault config folder', () => {
	it('is excluded by default under the name the vault gives it', async () => {
		const { settings } = await loaded('.my-config', {});
		expect(settings.excludeFolders).toEqual(['templates/', '.my-config/']);
		expect(isPathExcluded('.my-config/notes/a.md', settings, 'test')).toBe(true);
	});

	it('gives the usual list in a usual vault', async () => {
		const { settings } = await loaded('.obsidian', {});
		expect(settings.excludeFolders).toEqual(['templates/', '.obsidian/']);
	});

	it('leaves a stored list alone, an empty one too', async () => {
		expect((await loaded('.my-config', { excludeFolders: ['private/'] })).settings.excludeFolders).toEqual(['private/']);
		expect((await loaded('.my-config', { excludeFolders: [] })).settings.excludeFolders).toEqual([]);
	});
});
