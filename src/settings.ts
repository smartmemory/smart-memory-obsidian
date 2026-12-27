import { App, PluginSettingTab, Setting, Notice, requireApiVersion, type SettingDefinitionItem } from 'obsidian';
import type SmartMemoryPlugin from './main';
import { settingsGroups, type SettingsHost } from './settings-rows';
import { logReason } from './util/safe-reason';

const TEXT_DEBOUNCE_MS = 500;

export class SmartMemorySettingTab extends PluginSettingTab {
	plugin: SmartMemoryPlugin;
	private saveTimer: number | null = null;
	/** Typed changes that are made only when the pause is over. */
	private typed: (() => void)[] = [];
	/** Tracks an in-flight saveSettings() launched by the debounce timer
	 *  so flushPendingSave() can wait for it to complete before testing. */
	private inFlightSave: Promise<void> | null = null;

	constructor(app: App, plugin: SmartMemoryPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	/** What was typed just before the tab closed is saved now. */
	hide(): void {
		void this.flushPendingSave();
	}

	private debouncedSave(): void {
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			this.startSave();
		}, TEXT_DEBOUNCE_MS);
	}

	/** Makes the typed changes and saves them. Until here the old settings were in use. */
	private startSave(): void {
		for (const change of this.typed.splice(0)) change();
		const save = this.plugin.saveSettings()
			.catch((err) => {
				console.error(`[smartmemory] settings were not saved: ${logReason(err)}`);
				new Notice('SmartMemory: failed to save settings');
			})
			.finally(() => {
				if (this.inFlightSave === save) this.inFlightSave = null;
			});
		this.inFlightSave = save;
	}

	/** Saves now what waits for the pause, and waits for a save that is under way. */
	private async flushPendingSave(): Promise<void> {
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
			this.startSave();
		}
		if (this.inFlightSave) await this.inFlightSave;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return settingsGroups(this.host());
	}

	/** Obsidian before 1.13 calls this instead of reading the definitions. */
	display(): void {
		this.drawRows();
	}

	private drawRows(): void {
		const { containerEl } = this;
		containerEl.empty();
		for (const group of settingsGroups(this.host())) {
			new Setting(containerEl).setName(group.heading).setHeading();
			for (const row of group.items) row.render(new Setting(containerEl));
		}
	}

	private host(): SettingsHost {
		return {
			plugin: this.plugin,
			saveSoon: (change) => {
				if (change) this.typed.push(change);
				this.debouncedSave();
			},
			saveNow: () => { void this.flushPendingSave(); },
			redraw: () => {
				if (requireApiVersion('1.13.0')) this.update();
				else this.drawRows();
			},
			testConnection: async () => {
				// A key typed a moment ago is saved first, so the test uses it.
				await this.flushPendingSave();
				const ok = await this.plugin.testConnection();
				new Notice(ok ? 'SmartMemory: connected' : 'SmartMemory: connection failed');
			},
		};
	}
}
