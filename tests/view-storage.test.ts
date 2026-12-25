import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { App } from 'obsidian';
import { viewStorage } from '../src/services/view-storage';
import { setAppVersion } from './__mocks__/obsidian';

const FILTERS = 'graph:filters:default';

/** A vault's own storage, as Obsidian 1.8.7 and later offers it. */
function vault(): { app: App; kept: Map<string, unknown> } {
	const kept = new Map<string, unknown>();
	const app = {
		loadLocalStorage: (key: string) => kept.get(key) ?? null,
		saveLocalStorage: (key: string, value: unknown) => { if (value === null) kept.delete(key); else kept.set(key, value); },
	};
	return { app: app as unknown as App, kept };
}

beforeEach(() => window.localStorage.clear());
afterEach(() => setAppVersion());

describe('the graph view choices', () => {
	it('takes over what 2.0.8 stored, for every vault, and leaves it in place', () => {
		window.localStorage.setItem(FILTERS, '{"old":1}');
		for (const { app } of [vault(), vault()]) expect(viewStorage(app).getItem(FILTERS)).toBe('{"old":1}');
		expect(window.localStorage.getItem(FILTERS)).toBe('{"old":1}');
	});

	it('does not bring an old value back after a reset or over a newer choice', () => {
		window.localStorage.setItem(FILTERS, 'old');
		window.localStorage.setItem('graph:showExtracted', 'true');
		const { app } = vault();
		viewStorage(app).removeItem(FILTERS);
		viewStorage(app).setItem('graph:showExtracted', 'false');
		expect(viewStorage(app).getItem(FILTERS)).toBeNull();
		expect(viewStorage(app).getItem('graph:showExtracted')).toBe('false');
	});

	it('keeps a choice in its own vault only', () => {
		const one = vault();
		const other = vault();
		viewStorage(one.app).setItem(FILTERS, 'mine');
		expect(viewStorage(other.app).getItem(FILTERS)).toBeNull();
		expect(window.localStorage.getItem(FILTERS)).toBeNull();
	});

	it('stays with the window storage on an app before 1.8.7, then moves after the update', () => {
		setAppVersion('1.5.3');
		const { app, kept } = vault();
		viewStorage(app).setItem(FILTERS, 'chosen');
		expect(window.localStorage.getItem(FILTERS)).toBe('chosen');
		expect(kept.size).toBe(0);
		setAppVersion('1.8.7');
		expect(viewStorage(app).getItem(FILTERS)).toBe('chosen');
	});
});
