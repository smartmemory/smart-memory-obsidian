import { type App, type TFile } from 'obsidian';
import type { SmartMemorySettings } from '../types';
import { headerMemory, readSmartMemoryId, type Frontmatter } from './frontmatter';
import type { MappingStore } from './mapping-store';
import { resourceWorkspace } from './resource-workspace';

export interface NoteIdHost {
	app: App;
	mappingStore: MappingStore;
	settings: SmartMemorySettings;
}

/** The memory a note was saved as: from our own list, else from the id written in the note. */
export function noteMemoryId(host: NoteIdHost, file: TFile): string | null {
	return host.mappingStore.getMemoryId(file.path) ?? ownHeaderId(host, file);
}

/** The id written in the note, unless it came along when another note was copied. */
export function ownHeaderId(host: NoteIdHost, file: TFile): string | null {
	const id = readSmartMemoryId(host.app, file, resourceWorkspace(host.settings));
	// The note has a newer item, only its header does not say so yet.
	if (!id || host.mappingStore.isReplaced(id) || host.mappingStore.isCopy(id, file.path)) return null;
	const owner = host.mappingStore.getFilePath(id);
	if (owner && owner !== file.path && host.app.vault.getAbstractFileByPath(owner)) {
		console.debug('[smartmemory] the memory id in this note belongs to another note');
		return null;
	}
	return id;
}

/** The notes whose header names this memory. */
export function notesNaming(app: App, itemId: string): TFile[] {
	return app.vault.getMarkdownFiles().filter(file => {
		const fm: Frontmatter | undefined = app.metadataCache.getFileCache(file)?.frontmatter;
		return headerMemory(fm)?.id === itemId;
	});
}

/** The note was deleted. What carries its id now is a copy of it, what comes later is the note restored. */
export function forgetNote(app: App, store: MappingStore, path: string): void {
	const itemId = store.getMemoryId(path);
	store.noteDeleted(path, itemId ? notesNaming(app, itemId).map(file => file.path).filter(other => other !== path) : []);
}

/**
 * The note of this memory was deleted here. The memory is still on the server,
 * but its text must not come back by itself. A note that carries the id again,
 * restored or synced, ends that. A copy made before does not.
 */
export function noteWasDeleted(host: NoteIdHost, itemId: string): boolean {
	// An older text of a note that was edited since.
	if (host.mappingStore.isReplaced(itemId)) return true;
	if (!host.mappingStore.wasDeleted(itemId)) return false;
	const back = notesNaming(host.app, itemId).find(file => ownHeaderId(host, file) === itemId);
	if (!back) return true;
	host.mappingStore.set(back.path, itemId);
	return false;
}
