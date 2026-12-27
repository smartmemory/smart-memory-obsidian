/** Opens a memory as a note. One that never had a note here gets one. */
import { logReason } from '../util/safe-reason';
import { Notice } from 'obsidian';
import type { MemoryItem } from '@smartmemory/sdk-js/core';
import type SmartMemoryPlugin from '../main';
import { memoryTitle, type SearchResult } from '../services/search';
import { isPathExcluded } from '../util/exclusions';
import { titleAsName } from '../util/note-link';
import { openNote } from '../util/open-note';
import { writeSmartMemoryFrontmatter } from './frontmatter';
import { noteWasDeleted } from './note-id';

const FOLDER = 'SmartMemory Imports';

export async function openMemory(plugin: SmartMemoryPlugin, result: Pick<SearchResult, 'itemId' | 'title'>): Promise<void> {
	const { connection, client } = plugin;
	if (await openedOrGone(plugin, result.itemId)) return;
	if (importExcluded(plugin, result.title)) return;
	// The answer in the list may be old: the memory can be changed or deleted since.
	const item = await readNow(client, result.itemId);
	// During the wait the workspace can be left, and the note created or deleted.
	if (!connection.live || await openedOrGone(plugin, result.itemId)) return;
	if (!item) {
		new Notice('SmartMemory: this memory could not be read from the server. No note was created.');
		return;
	}
	const title = memoryTitle(item.content);
	if (importExcluded(plugin, title)) return;
	try {
		await createNote(plugin, title, item);
	} catch (err) {
		console.error(`[smartmemory] could not create a note for memory ${result.itemId}: ${logReason(err)}`);
		new Notice('SmartMemory: could not create the note.');
	}
}

/** True when there is nothing to create: the memory has its note, or that note was deleted. */
async function openedOrGone(plugin: SmartMemoryPlugin, itemId: string): Promise<boolean> {
	const path = plugin.mappingStore.getFilePath(itemId);
	if (path && await openNote(plugin.app, path)) return true;
	if (!path && !noteWasDeleted(plugin, itemId)) return false;
	new Notice('SmartMemory: the note of this memory was deleted here. No note was created.');
	return true;
}

/** Null when the server does not have the memory, cannot be asked, or has no text for it. */
async function readNow(client: SmartMemoryPlugin['client'], itemId: string): Promise<(MemoryItem & { content: string }) | null> {
	try {
		const item = await client?.memories.get(itemId);
		if (item?.item_id === itemId && item.content?.trim()) return { ...item, content: item.content };
		console.warn(`[smartmemory] the server has no text for memory ${itemId}`);
	} catch (err) {
		console.warn(`[smartmemory] could not read memory ${itemId} again: ${logReason(err)}`);
	}
	return null;
}

function importExcluded(plugin: SmartMemoryPlugin, title: string): boolean {
	return isPathExcluded(freePath(plugin, title), plugin.settings, 'recall-import-note', true);
}

/** Never the path of a note that is there already. */
function freePath(plugin: SmartMemoryPlugin, title: string): string {
	const base = `${FOLDER}/${titleAsName(title)}`;
	let path = `${base}.md`;
	for (let i = 2; plugin.app.vault.getAbstractFileByPath(path); i++) path = `${base} (${i}).md`;
	return path;
}

async function createNote(plugin: SmartMemoryPlugin, title: string, item: MemoryItem & { content: string }): Promise<void> {
	const { app, connection, mappingStore } = plugin;
	if (!app.vault.getAbstractFileByPath(FOLDER)) await app.vault.createFolder(FOLDER);
	if (!connection.live) return;
	const file = await app.vault.create(freePath(plugin, title), item.content);
	// In our own list and in the header, so that the note is found again after a restart.
	mappingStore.set(file.path, item.item_id);
	await plugin.saveMappings();
	await writeSmartMemoryFrontmatter(app, file, { id: item.item_id }, plugin.settings, () => connection.live);
	await app.workspace.getLeaf().openFile(file);
}
