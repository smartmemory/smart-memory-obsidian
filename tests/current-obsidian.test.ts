import { describe, expect, it, vi } from 'vitest';
import { TExternalFile, TFile } from 'obsidian';
import SmartMemoryPlugin from '../src/main';
import { MappingStore } from '../src/bridge/mapping-store';
import { DEFAULT_SETTINGS } from '../src/types';
import { isOutsideVault } from '../src/util/external-file';

function plugin(onDisk: unknown) {
	const mappingStore = new MappingStore({ fileToMemory: {}, memoryToFile: {}, entityToFile: {}, contentHashes: {} });
	const p: any = Object.assign(Object.create(SmartMemoryPlugin.prototype), {
		settings: { ...DEFAULT_SETTINGS, apiUrl: 'http://127.0.0.1:1' },
		mappingStore,
		loadData: async () => onDisk,
		saveData: vi.fn(),
		initClient: vi.fn(),
		refreshOpenViews: vi.fn(),
		testConnection: vi.fn(async () => true),
	});
	return { p, mappingStore };
}

describe('data.json changed by another program', () => {
	it('takes over the settings, keeps the mappings and writes nothing', async () => {
		const { p, mappingStore } = plugin({ settings: { ...DEFAULT_SETTINGS, apiUrl: 'http://127.0.0.1:2' }, mappings: {} });
		await p.onExternalSettingsChange();
		expect(p.settings.apiUrl).toBe('http://127.0.0.1:2');
		expect(p.initClient).toHaveBeenCalledTimes(1);
		expect(p.mappingStore).toBe(mappingStore);
		expect(p.saveData).not.toHaveBeenCalled();
	});

	it('does not reconnect when only the mappings changed or the file is empty', async () => {
		for (const data of [{ settings: { apiUrl: 'http://127.0.0.1:1' }, mappings: { fileToMemory: { a: 'b' } } }, null]) {
			const { p } = plugin(data);
			await p.onExternalSettingsChange();
			expect(p.initClient).not.toHaveBeenCalled();
		}
	});
});

describe('notes outside the vault', () => {
	it('are recognised, notes in the vault are not', () => {
		expect(isOutsideVault(new (TExternalFile as any)())).toBe(true);
		expect(isOutsideVault(new (TFile as any)())).toBe(false);
	});
});
