import { type App, type TFile } from 'obsidian';
import type { SmartMemorySettings } from '../types';
import { readSmartMemoryId } from './frontmatter';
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
	if (!id || host.mappingStore.isReplaced(id)) return null;
	const owner = host.mappingStore.getFilePath(id);
	if (owner && owner !== file.path && host.app.vault.getAbstractFileByPath(owner)) {
		console.debug('[smartmemory] the memory id in this note belongs to another note', file.path, owner);
		return null;
	}
	return id;
}

/** The notes whose header names this memory. */
export function notesNaming(host: NoteIdHost, itemId: string): TFile[] {
	const workspace = resourceWorkspace(host.settings);
	return host.app.vault.getMarkdownFiles().filter(file => readSmartMemoryId(host.app, file, workspace) === itemId);
}

/**
 * The note of this memory was deleted here. The memory is still on the server,
 * but its text must not come back by itself. A note that carries the id again,
 * restored or synced, ends that.
 */
export function noteWasDeleted(host: NoteIdHost, itemId: string): boolean {
	// An older text of a note that was edited since.
	if (host.mappingStore.isReplaced(itemId)) return true;
	if (!host.mappingStore.wasDeleted(itemId)) return false;
	const [back] = notesNaming(host, itemId);
	if (!back) return true;
	host.mappingStore.set(back.path, itemId);
	return false;
}
