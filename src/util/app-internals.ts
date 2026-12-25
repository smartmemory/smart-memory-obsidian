import type { App } from 'obsidian';

/** Parts of the app that work in every version but are missing from its published types. */
interface AppInternals {
	setting?: { open?(): void; openTabById?(id: string): void };
	commands?: { executeCommandById?(id: string): void };
}

/** Opens the settings window, on this plugin's tab when `pluginId` is given. */
export function openSettings(app: App, pluginId?: string): void {
	const { setting } = app as AppInternals;
	setting?.open?.();
	if (pluginId) setting?.openTabById?.(pluginId);
}

export function runCommand(app: App, id: string): void {
	(app as AppInternals).commands?.executeCommandById?.(id);
}
