import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SmartMemorySettingTab } from '../src/settings';
import type { SettingsGroup } from '../src/settings-rows';
import { LITE_DAEMON_URL, defaultSettings } from '../src/types';
import { Setting, setAppVersion } from './__mocks__/obsidian';

function tab(overrides: Record<string, unknown> = {}) {
	const plugin = {
		app: { vault: { configDir: '.my-config' } },
		manifest: { id: 'smartmemory' },
		settings: { ...defaultSettings('.my-config'), ...overrides },
		saveSettings: vi.fn().mockResolvedValue(undefined),
		testConnection: vi.fn().mockResolvedValue(true),
	};
	return { plugin, tab: new SmartMemorySettingTab(plugin.app as any, plugin as any) };
}

const drawn = (name: string): Setting => Setting.drawn.find(s => s.name === name)!;
const groupsOf = (t: SmartMemorySettingTab) => t.getSettingDefinitions() as unknown as SettingsGroup[];

beforeEach(() => { Setting.drawn = []; });
afterEach(() => { setAppVersion(); vi.useRealTimers(); });

describe('the settings tab', () => {
	it.each(['cloud', 'lite'])('draws on an older app the rows the settings search reads (%s)', (mode) => {
		const { tab: t } = tab({ mode });
		const listed = groupsOf(t).flatMap(g => [g.heading, ...g.items.map(i => i.name)]);
		t.display();
		expect(Setting.drawn.map(s => s.name)).toEqual(listed);
		expect(listed).toContain('Workspace ID override');
		expect(listed.includes('API key')).toBe(mode === 'cloud');
	});

	it('names the real config folder in the key warning', () => {
		const { tab: t } = tab();
		t.display();
		const warning = Setting.drawn.find(s => s.settingEl.classList.contains('smartmemory-warning'))!;
		expect(warning.desc).toContain('.my-config/plugins/smartmemory/data.json');
	});

	it.each([['1.5.3', 0], ['1.13.0', 1]])('changing the mode saves and redraws on %s', (version, updates) => {
		setAppVersion(version);
		const { tab: t, plugin } = tab();
		const update = vi.spyOn(t as any, 'update');
		t.display();
		const mode = drawn('Mode').controls[0];
		Setting.drawn = [];
		mode.change('lite');
		expect(plugin.settings).toMatchObject({ mode: 'lite', apiUrl: LITE_DAEMON_URL });
		expect(plugin.saveSettings).toHaveBeenCalledTimes(1);
		expect(update).toHaveBeenCalledTimes(updates);
		expect(Setting.drawn.length > 0).toBe(updates === 0);
	});

	it('keeps a custom address when the mode changes', () => {
		const { tab: t, plugin } = tab({ apiUrl: 'https://memory.example.test' });
		t.display();
		drawn('Mode').controls[0].change('lite');
		expect(plugin.settings.apiUrl).toBe('https://memory.example.test');
	});

	it('saves a typed key before it tests the connection', async () => {
		vi.useFakeTimers();
		const { tab: t, plugin } = tab();
		t.display();
		drawn('API key').controls[0].change('sm_test');
		expect(plugin.saveSettings).not.toHaveBeenCalled();
		await drawn('Test connection').controls[0].click();
		expect(plugin.saveSettings).toHaveBeenCalledTimes(1);
		expect(plugin.saveSettings.mock.invocationCallOrder[0]).toBeLessThan(plugin.testConnection.mock.invocationCallOrder[0]);
	});
});
