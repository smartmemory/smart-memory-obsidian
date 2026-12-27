import type { App } from 'obsidian';

/** Parts of the app that work in every version but are missing from its published types. */
interface AppInternals {
	setting?: { open?(): void; openTabById?(id: string): void };
	commands?: { executeCommandById?(id: string): void };
	vault?: { getConfig?(name: string): unknown };
}

/** Opens the settings window, on this plugin's tab when `pluginId` is given. */
export function openSettings(app: App, pluginId?: string): void {
	const { setting } = app as AppInternals;
	setting?.open?.();
	if (pluginId) setting?.openTabById?.(pluginId);
}

/** Whether the user turned "Use [[Wikilinks]]" off. */
export function usesMarkdownLinks(app: App): boolean {
	return (app as AppInternals).vault?.getConfig?.('useMarkdownLinks') === true;
}

export function runCommand(app: App, id: string): void {
	(app as AppInternals).commands?.executeCommandById?.(id);
}
