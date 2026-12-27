import { describe, expect, it, vi } from 'vitest';
import { TExternalFile, TFile } from 'obsidian';
import SmartMemoryPlugin from '../src/main';
import { MappingStore } from '../src/bridge/mapping-store';
import { mappingScope } from '../src/bridge/mapping-scopes';
import { Connection, connectionIdentity } from '../src/connection';
import { DEFAULT_SETTINGS } from '../src/types';
import { isOutsideVault } from '../src/util/external-file';

function plugin(onDisk: unknown) {
	const mappingStore = new MappingStore({ fileToMemory: {}, memoryToFile: {}, entityToFile: {}, contentHashes: {} });
	const settings = { ...DEFAULT_SETTINGS, apiUrl: 'http://127.0.0.1:1' };
	const p: any = Object.assign(Object.create(SmartMemoryPlugin.prototype), {
		settings,
		app: { vault: { getMarkdownFiles: () => [] } },
		connection: new Connection(connectionIdentity(settings, '')),
		mappingStore,
		mappingsScope: mappingScope(settings),
		otherMappings: new Map(),
		loadData: async () => onDisk,
		saveData: vi.fn(),
		initClient: vi.fn(),
		refreshOpenViews: vi.fn(),
		testConnection: vi.fn(async () => true),
	});
	return { p, mappingStore };
}

describe('data.json changed by another program', () => {
	it('takes over another setting without a new connection', async () => {
		const { p, mappingStore } = plugin({ settings: { ...DEFAULT_SETTINGS, apiUrl: 'http://127.0.0.1:1', ingestDebounceMs: 1234 }, mappings: {} });
		p.discoverWorkspace = vi.fn();
		await p.onExternalSettingsChange();
		expect(p.settings.ingestDebounceMs).toBe(1234);
		expect(p.mappingStore).toBe(mappingStore);
		expect(p.initClient).not.toHaveBeenCalled();
		expect(p.saveData).not.toHaveBeenCalled();
	});

	it('connects to another server, keeps the mappings for the way back and writes nothing', async () => {
		const { p, mappingStore } = plugin({ settings: { ...DEFAULT_SETTINGS, apiUrl: 'http://127.0.0.1:2' }, mappings: {} });
		await p.onExternalSettingsChange();
		expect(p.settings.apiUrl).toBe('http://127.0.0.1:2');
		expect(p.initClient).toHaveBeenCalledTimes(1);
		expect(p.mappingStore).not.toBe(mappingStore);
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
