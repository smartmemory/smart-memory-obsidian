/** The real plugin, for tests that hold back what the server answers. They mock 'obsidian' with a requestUrl that calls net.requestUrl, and use fake timers. */
import { vi } from 'vitest';
import SmartMemoryPlugin from '../../src/main';
import { DEFAULT_SETTINGS } from '../../src/types';
import { exclusionVault } from './exclusion-vault';

export const NOTE = 'Notes/note.md';
export const settle = () => vi.advanceTimersByTimeAsync(50);

export type Request = { url: string; method: string; headers: Record<string, string>; body?: string; answer: (body: unknown, status?: number) => void };

/** The real plugin, started by its own onload, on a server whose answers the test holds back. */
export async function startPlugin(net: { requestUrl: (p: any) => Promise<any> }, saved: Record<string, unknown> = {}, note = NOTE) {
	const vault = await exclusionVault(false, note);
	await vault.app.vault.modify(vault.file, 'Target is mentioned here.\n');
	const requests: Request[] = [];
	net.requestUrl = (p) => new Promise((resolve) => {
		requests.push({ ...p, answer: (body, status = 200) => resolve({ status, headers: { 'content-type': 'application/json' }, text: JSON.stringify(body) }) });
	});
	const views = new Map<string, any[]>();
	Object.assign(vault.app.workspace, { onLayoutReady: (fn: () => void) => fn(), getLeavesOfType: (type: string) => views.get(type) ?? [] });
	let data: any = {
		settings: { ...DEFAULT_SETTINGS, apiKey: 'key-a', apiUrl: 'https://a.example', workspaceId: 'ws-a', hasCompletedOnboarding: true,
			enrichmentPollIntervalMs: 0, contradictionBannerEnabled: true },
		mappings: { fileToMemory: { [note]: 'item-a' }, memoryToFile: { 'item-a': note }, entityToFile: {}, contentHashes: {} },
		...saved,
	};
	const commands = new Map<string, any>();
	const plugin: any = new (SmartMemoryPlugin as any)();
	Object.assign(plugin, {
		app: vault.app, manifest: { id: 'smartmemory', version: '0' },
		loadData: async () => structuredClone(data), saveData: async (next: any) => { data = structuredClone(next); },
		addStatusBarItem: () => document.createElement('div'), addSettingTab: (tab: any) => { plugin.tab = tab; },
		register: () => {}, addCommand: (c: any) => commands.set(c.id, c),
	});
	await plugin.onload();
	await settle();
	const open = async (type: string, view: any) => { views.set(type, [{ view }]); void view.onOpen(); await settle(); return view; };
	return {
		...vault, plugin, requests, commands, open, get data() { return data; },
		to: (part: string) => requests.filter(r => r.url.includes(part)),
		change: async (change: object) => { Object.assign(plugin.settings, change); const done = plugin.saveSettings(); await settle(); await done; },
	};
}
