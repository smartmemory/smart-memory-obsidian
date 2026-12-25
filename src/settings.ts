import { App, PluginSettingTab, Setting, Notice, requireApiVersion, type SettingDefinitionItem } from 'obsidian';
import type SmartMemoryPlugin from './main';
import { settingsGroups, type SettingsHost } from './settings-rows';

const TEXT_DEBOUNCE_MS = 500;

export class SmartMemorySettingTab extends PluginSettingTab {
	plugin: SmartMemoryPlugin;
	private saveTimer: number | null = null;
	/** Tracks an in-flight saveSettings() launched by the debounce timer
	 *  so flushPendingSave() can wait for it to complete before testing. */
	private inFlightSave: Promise<void> | null = null;

	constructor(app: App, plugin: SmartMemoryPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	hide(): void {
		// Flush any pending text debounce when leaving the settings tab.
		// Track the save in inFlightSave (like debouncedSave/flushPendingSave)
		// so a concurrent flush can await it, and catch failures so a rejected
		// save doesn't surface as an unhandled rejection.
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
			this.inFlightSave = this.plugin.saveSettings()
				.catch((err) => {
					new Notice(`SmartMemory: failed to save settings — ${err instanceof Error ? err.message : String(err)}`);
				})
				.finally(() => {
					this.inFlightSave = null;
				});
		}
	}

	private debouncedSave(): void {
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			this.inFlightSave = this.plugin.saveSettings().finally(() => {
				this.inFlightSave = null;
			});
		}, TEXT_DEBOUNCE_MS);
	}

	private async flushPendingSave(): Promise<void> {
		// Case 1: a debounce timer is queued — fire it now and await
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
			this.inFlightSave = this.plugin.saveSettings().finally(() => {
				this.inFlightSave = null;
			});
		}
		// Case 2: a debounce-triggered save is already in-flight — await it
		if (this.inFlightSave) {
			await this.inFlightSave;
		}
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
			saveSoon: () => this.debouncedSave(),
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
