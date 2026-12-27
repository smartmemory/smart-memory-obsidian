import type { TFile } from 'obsidian';
import type { MappingStore } from '../bridge/mapping-store';

/**
 * The last save of each note, per list of notes. The key is the note itself, not
 * its path: Obsidian keeps the same object when a note is renamed. A new
 * connection to the same workspace has the same list, so it waits here too.
 */
const last = new WeakMap<MappingStore, WeakMap<TFile, Promise<void>>>();

/** Runs `work` when the earlier saves of this note have ended, however they ended. It must end by itself: every wait in it needs a limit. Other notes have their own queue. */
export function inTurn<T>(store: MappingStore, file: TFile, work: () => Promise<T>): Promise<T> {
	const notes = last.get(store) ?? new WeakMap<TFile, Promise<void>>();
	last.set(store, notes);
	const before = notes.get(file);
	const mine = before ? before.then(work) : work();
	notes.set(file, mine.then(() => {}, () => {}));
	return mine;
}
