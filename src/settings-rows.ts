/**
 * The settings, as one list. Obsidian 1.13 and later reads it for its settings
 * search and draws the tab from it. Older versions get the same rows drawn by
 * `SmartMemorySettingTab.display()`.
 */
import { requireApiVersion, type Setting, type SettingDefinitionRender } from 'obsidian';
import type SmartMemoryPlugin from './main';
import { DEFAULT_SETTINGS, LITE_API_URL_DESC, LITE_DAEMON_URL, type SmartMemorySettings } from './types';

const CLOUD_URL = DEFAULT_SETTINGS.apiUrl;

export interface SettingsHost {
	plugin: SmartMemoryPlugin;
	/** Saves after a pause in typing. `change` is made just before that. */
	saveSoon(change?: () => void): void;
	/** Makes and saves now what still waits for the pause. */
	saveNow(): void;
	/** Draws the tab again, after a choice that changes which rows there are. */
	redraw(): void;
	testConnection(): Promise<void>;
}

export type SettingsRow = Pick<SettingDefinitionRender, 'name' | 'desc'> & { render: (setting: Setting) => void };

export interface SettingsGroup {
	type: 'group';
	heading: string;
	items: SettingsRow[];
}

type ToggleKey = { [K in keyof SmartMemorySettings]-?: SmartMemorySettings[K] extends boolean ? K : never }[keyof SmartMemorySettings];

export function settingsGroups(host: SettingsHost): SettingsGroup[] {
	return [
		{ type: 'group', heading: 'Connection', items: connectionRows(host) },
		{ type: 'group', heading: 'Advanced', items: [workspaceRow(host)] },
		{ type: 'group', heading: 'Ingest', items: ingestRows(host) },
		{ type: 'group', heading: 'Frontmatter', items: frontmatterRows(host) },
		{ type: 'group', heading: 'Inline suggestions', items: suggestionRows(host) },
		{ type: 'group', heading: 'Contradiction detection', items: [
			toggleRow(host, 'Show supersession banner', 'Warn when a note has been superseded', 'contradictionBannerEnabled'),
		] },
		{ type: 'group', heading: 'Knowledge graph', items: graphRows(host) },
	];
}

// ============================================================================
// Building blocks
// ============================================================================

function row(name: string, desc: string, addControl: (setting: Setting) => unknown): SettingsRow {
	return {
		name,
		desc,
		render: (setting) => {
			setting.setName(name).setDesc(desc);
			addControl(setting);
		},
	};
}

function toggleRow({ plugin }: SettingsHost, name: string, desc: string, key: ToggleKey): SettingsRow {
	return row(name, desc, setting => setting.addToggle(toggle => toggle
		.setValue(plugin.settings[key])
		.onChange(async (value) => {
			plugin.settings[key] = value;
			await plugin.saveSettings();
		})));
}

function textRow(
	host: SettingsHost,
	texts: { name: string; desc: string; placeholder?: string },
	value: string,
	store: (value: string) => void,
	/** For what names the connection: a half-typed workspace must not be used while the old one still runs. */
	storeAtSave = false,
): SettingsRow {
	return row(texts.name, texts.desc, setting => setting.addText(text => text
		.setPlaceholder(texts.placeholder ?? '')
		.setValue(value)
		.onChange((next) => {
			if (storeAtSave) host.saveSoon(() => store(next));
			else {
				store(next);
				host.saveSoon();
			}
		})));
}

// ============================================================================
// The groups
// ============================================================================

function connectionRows(host: SettingsHost): SettingsRow[] {
	const { plugin } = host;
	const { settings } = plugin;
	const lite = settings.mode === 'lite';
	const defaultUrl = lite ? LITE_DAEMON_URL : CLOUD_URL;
	const url = textRow(
		host,
		{ name: 'API URL', desc: lite ? LITE_API_URL_DESC : 'SmartMemory service endpoint', placeholder: defaultUrl },
		settings.apiUrl,
		(value) => { plugin.settings.apiUrl = value || defaultUrl; },
		true,
	);
	const test = row('Test connection', '', setting => setting
		.addButton(button => button.setButtonText('Test').onClick(() => host.testConnection())));
	// The daemon has no sign-in, so a key means nothing in local mode.
	const keyRows = lite
		? [row('No API key needed', 'Local mode runs against smartmemory daemon on this machine.', () => {})]
		: [keyRow(host), keyWarning(plugin)];
	return [modeRow(host), url, ...keyRows, test];
}

function modeRow(host: SettingsHost): SettingsRow {
	const { plugin } = host;
	const desc = 'Cloud uses api.smartmemory.ai (requires API key). Local runs against the smartmemory daemon on this machine (no key needed).';
	return row('Mode', desc, setting => setting.addDropdown(dropdown => dropdown
		.addOption('cloud', 'Cloud')
		.addOption('lite', 'Local (lite)')
		.setValue(plugin.settings.mode)
		.onChange((value) => {
			host.saveNow(); // an address typed a moment ago belongs to the mode it was typed in
			const { settings } = plugin;
			const mode = value === 'lite' ? 'lite' : 'cloud';
			if (settings.mode !== mode) {
				settings.mode = mode;
				// Only the other mode's default address is replaced, so a custom one survives.
				if (mode === 'lite' && settings.apiUrl === CLOUD_URL) settings.apiUrl = LITE_DAEMON_URL;
				else if (mode === 'cloud' && settings.apiUrl === LITE_DAEMON_URL) settings.apiUrl = CLOUD_URL;
			}
			// Saved at once, not after a pause: the client must run in the new
			// mode before the redrawn tab can be used.
			void plugin.saveSettings();
			host.redraw();
		})));
}

function keyRow(host: SettingsHost): SettingsRow {
	const { plugin } = host;
	return row('API key', 'Generate from your SmartMemory web UI. Or set SMARTMEMORY_API_KEY env var.', setting => setting
		.addText((text) => {
			text.setPlaceholder('sm_...')
				.setValue(plugin.settings.apiKey)
				.onChange((value) => {
					host.saveSoon(() => { plugin.settings.apiKey = value; });
				});
			text.inputEl.type = 'password';
			text.inputEl.autocomplete = 'off';
		}));
}

function keyWarning(plugin: SmartMemoryPlugin): SettingsRow {
	const file = `${plugin.app.vault.configDir}/plugins/${plugin.manifest.id}/data.json`;
	return row(
		'Your API key is stored on this device in plain text',
		`If you sync your vault via git, add \`${file}\` to \`.gitignore\`.`,
		setting => setting.settingEl.addClass('smartmemory-warning'),
	);
}

function workspaceRow(host: SettingsHost): SettingsRow {
	const { plugin } = host;
	return textRow(host, {
		name: 'Workspace ID override',
		desc: 'Leave blank to use the workspace your API key is bound to. Set only when you belong to multiple workspaces and want to target a non-default one.',
		placeholder: 'Auto-discovered',
	}, plugin.settings.workspaceId, (value) => { plugin.settings.workspaceId = value.trim(); }, true);
}

function ingestRows(host: SettingsHost): SettingsRow[] {
	const { plugin } = host;
	return [
		toggleRow(host, 'Auto-ingest on save', 'Automatically ingest notes after editing (debounced)', 'autoIngestOnSave'),
		toggleRow(host, 'Auto-ingest on create', 'Ingest new notes when created', 'autoIngestOnCreate'),
		textRow(host, {
			name: 'Exclude folders',
			desc: 'Comma-separated path prefixes excluded from all note sends and edits (e.g. templates/, archive/). Case-insensitive, including subfolders. Without a trailing /, an entry also matches sibling names that start with it. Add / to match only that folder and its subfolders.',
		}, plugin.settings.excludeFolders.join(','), (value) => {
			plugin.settings.excludeFolders = value.split(',').map(s => s.trim()).filter(Boolean);
		}),
	];
}

function frontmatterRows(host: SettingsHost): SettingsRow[] {
	return [
		toggleRow(host, 'Keep notes OKF-conformant', 'Writes native OKF type and resource fields. Resource links each note version to its SmartMemory item and is required for contextual panels and mapping recovery.', 'okfConformance'),
		toggleRow(host, 'Write SmartMemory OKF extension', 'Adds optional extracted entities, typed graph edges and the auto-links you accept under one nested smartmemory block. Existing unknown extension keys are preserved.', 'writeSmartMemoryExtension'),
	];
}

function suggestionRows(host: SettingsHost): SettingsRow[] {
	const { plugin } = host;
	return [
		toggleRow(host, 'Enable inline suggestions', 'Show related-memory suggestions while typing (off by default)', 'inlineSuggestionsEnabled'),
		row('Suggestion frequency', 'How aggressively to surface suggestions while typing', setting => setting.addDropdown(dropdown => dropdown
			.addOption('aggressive', 'Aggressive (1s)')
			.addOption('balanced', 'Balanced (2s)')
			.addOption('minimal', 'Minimal (5s)')
			.setValue(plugin.settings.suggestionFrequency)
			.onChange(async (value) => {
				plugin.settings.suggestionFrequency = value as SmartMemorySettings['suggestionFrequency'];
				await plugin.saveSettings();
			}))),
	];
}

function graphRows(host: SettingsHost): SettingsRow[] {
	const { plugin } = host;
	return [
		row('Default hops', 'Default neighborhood depth for the graph pane', setting => setting.addSlider((slider) => {
			slider.setLimits(1, 3, 1)
				.setValue(plugin.settings.graphDefaultHops)
				.onChange(async (value) => {
					plugin.settings.graphDefaultHops = value;
					await plugin.saveSettings();
				});
			if (!requireApiVersion('1.13.1')) showSliderValue(slider);
		})),
		textRow(host, { name: 'Max nodes', desc: 'Maximum nodes shown in the graph pane' }, String(plugin.settings.graphMaxNodes), (value) => {
			const n = parseInt(value, 10);
			if (!isNaN(n) && n > 0) plugin.settings.graphMaxNodes = n;
		}),
	];
}

/** Since 1.13.1 every slider shows its value by itself. Before, a plugin has to ask for it. */
function showSliderValue(slider: { setDynamicTooltip?(): unknown }): void {
	slider.setDynamicTooltip?.();
}
