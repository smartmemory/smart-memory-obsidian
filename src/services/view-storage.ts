import type { App } from 'obsidian';
import type { GraphStorage } from '../../vendor/graph';

/** What the graph view keeps: relation and type filters, "show extracted", the cascade filter, playback speed. */
const VIEW_CHOICES = ['graph:filters:default', 'graph:showExtracted', 'graph:cascadeEdgeFilter', 'graph:dripInterval'];
const MOVED = 'smartmemory:graph-choices-moved';

/**
 * The graph's view choices, kept by Obsidian for this vault on this device.
 * They are not plugin data on purpose: plugin data syncs, and a filter chosen on
 * a phone must not change the desktop.
 */
export function viewStorage(app: App): GraphStorage {
	const storage: GraphStorage = {
		getItem: (key) => {
			const value: unknown = app.loadLocalStorage(key);
			return typeof value === 'string' ? value : null;
		},
		setItem: (key, value) => app.saveLocalStorage(key, value),
		removeItem: (key) => app.saveLocalStorage(key, null),
	};
	moveOldChoices(storage);
	return storage;
}

/**
 * Up to 2.0.8 the graph wrote these to the window's own storage, shared by all
 * vaults on the device. Each vault takes them over once. The old values stay,
 * because another vault may not have taken them yet.
 */
function moveOldChoices(storage: GraphStorage): void {
	if (storage.getItem(MOVED)) return;
	for (const key of VIEW_CHOICES) {
		const old = window.localStorage.getItem(key);
		if (old !== null && storage.getItem(key) === null) storage.setItem(key, old);
	}
	storage.setItem(MOVED, '1');
}
