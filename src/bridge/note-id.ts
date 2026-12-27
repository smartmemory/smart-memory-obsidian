import type { TFile } from 'obsidian';
import type SmartMemoryPlugin from '../main';
import { readSmartMemoryId } from './frontmatter';
import { resourceWorkspace } from './resource-workspace';

/** The memory a note was saved as: from our own list, else from the id written in the note. */
export function noteMemoryId(plugin: SmartMemoryPlugin, file: TFile): string | null {
	return plugin.mappingStore.getMemoryId(file.path)
		?? readSmartMemoryId(plugin.app, file, resourceWorkspace(plugin.settings));
}
