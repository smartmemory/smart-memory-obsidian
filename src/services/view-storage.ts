import { requireApiVersion, type App } from 'obsidian';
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
	// Older apps keep the window's storage, as up to 2.0.8. Once the app is
	// updated, the choices are taken over from there.
	if (!requireApiVersion('1.8.7')) return window.localStorage;
	const storage: GraphStorage = {
		getItem: (key) => {
			const value: unknown = requireApiVersion('1.8.7') ? app.loadLocalStorage(key) : null;
			return typeof value === 'string' ? value : null;
		},
		setItem: (key, value) => { if (requireApiVersion('1.8.7')) app.saveLocalStorage(key, value); },
		removeItem: (key) => { if (requireApiVersion('1.8.7')) app.saveLocalStorage(key, null); },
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
