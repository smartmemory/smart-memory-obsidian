import type { VaultMappings } from '../types';

/**
 * Bidirectional store mapping vault file paths to SmartMemory item IDs.
 *
 * Maintains:
 * - fileToMemory / memoryToFile (bidirectional, kept in sync on every mutation)
 * - entityToFile (entity name → vault note that represents it, used for auto-linking)
 * - contentHashes (file path → hash, used to detect content changes for re-ingest path selection)
 */
export class MappingStore {
	private fileToMemory: Record<string, string>;
	private memoryToFile: Record<string, string>;
	private entityToFile: Record<string, string>;
	private contentHashes: Record<string, string>;
	private revisions: Record<string, number>;
	/** Memories whose note the user deleted, with the path it had. */
	private deleted: Record<string, string>;
	/** Notes that carried the id of a deleted note when that was deleted, by that id. */
	private copies: Record<string, string[]>;
	/** Older items of edited notes: true while one waits for its removal, false when only a header still names it. */
	private replaced: Record<string, boolean>;
	/** Texts that were sent and never answered, by the path of their note. */
	private unanswered: Record<string, string>;

	constructor(initial: VaultMappings) {
		this.fileToMemory = { ...initial.fileToMemory };
		this.memoryToFile = { ...initial.memoryToFile };
		this.entityToFile = { ...initial.entityToFile };
		this.contentHashes = { ...initial.contentHashes };
		this.revisions = { ...(initial.revisions ?? {}) };
		this.deleted = { ...(initial.deleted ?? {}) };
		this.copies = { ...(initial.copies ?? {}) };
		this.replaced = { ...(initial.replaced ?? {}) };
		this.unanswered = { ...(initial.unanswered ?? {}) };
	}

	set(filePath: string, itemId: string): void {
		// Clear stale reverse mapping if this file was previously mapped to a different itemId
		const oldItemId = this.fileToMemory[filePath];
		if (oldItemId && oldItemId !== itemId) {
			delete this.memoryToFile[oldItemId];
		}
		// Clear stale forward mapping if this itemId was previously mapped to a different file
		const oldFilePath = this.memoryToFile[itemId];
		if (oldFilePath && oldFilePath !== filePath) {
			delete this.fileToMemory[oldFilePath];
			delete this.contentHashes[oldFilePath];
		}
		this.fileToMemory[filePath] = itemId;
		this.memoryToFile[itemId] = filePath;
		delete this.deleted[itemId];
		delete this.copies[itemId];
		delete this.replaced[itemId];
	}

	/** The note got a newer item. This one is removed when the newer one is safe. */
	replace(itemId: string): void {
		this.replaced[itemId] = true;
	}

	isReplaced(itemId: string): boolean {
		return itemId in this.replaced && !this.memoryToFile[itemId];
	}

	/** The older items: those that wait for their removal, or those that are gone. */
	replacedItems(waiting: boolean): string[] {
		return Object.keys(this.replaced).filter(id => this.replaced[id] === waiting);
	}

	replacedRemoved(itemId: string): void {
		this.replaced[itemId] = false;
	}

	forgetReplaced(itemId: string): void {
		delete this.replaced[itemId];
	}

	setUnanswered(filePath: string, text: string | undefined): void {
		if (text === undefined) delete this.unanswered[filePath];
		else this.unanswered[filePath] = text;
	}

	getUnanswered(filePath: string): string | undefined {
		return this.unanswered[filePath];
	}

	/** The user deleted the note. Its memory stays on the server and must not become a new note. */
	noteDeleted(filePath: string, copies: string[] = []): string | null {
		const itemId = this.getMemoryId(filePath);
		this.handleDelete(filePath);
		for (const id of Object.keys(this.copies)) this.copies[id] = this.copies[id].filter(path => path !== filePath);
		if (itemId) {
			this.memoryDeleted(itemId, filePath);
			if (copies.length > 0) this.copies[itemId] = copies;
		}
		return itemId;
	}

	/** The memory of a note that was deleted before its save was answered. */
	memoryDeleted(itemId: string, filePath: string): void {
		this.deleted[itemId] = filePath;
	}

	/** The note got its id by being copied from one that was deleted since. */
	isCopy(itemId: string, filePath: string): boolean {
		return this.copies[itemId]?.includes(filePath) ?? false;
	}

	wasDeleted(itemId: string): boolean {
		return itemId in this.deleted;
	}

	getMemoryId(filePath: string): string | null {
		return this.fileToMemory[filePath] ?? null;
	}

	getFilePath(itemId: string): string | null {
		return this.memoryToFile[itemId] ?? null;
	}

	handleRename(oldPath: string, newPath: string): void {
		const text = this.unanswered[oldPath];
		if (text !== undefined) {
			delete this.unanswered[oldPath];
			this.unanswered[newPath] = text;
		}
		for (const id of Object.keys(this.copies)) this.copies[id] = this.copies[id].map(path => path === oldPath ? newPath : path);
		const itemId = this.fileToMemory[oldPath];
		if (!itemId) return;

		// Clear any stale mapping for newPath before overwriting
		const displacedItemId = this.fileToMemory[newPath];
		if (displacedItemId && displacedItemId !== itemId) {
			delete this.memoryToFile[displacedItemId];
		}

		delete this.fileToMemory[oldPath];
		this.fileToMemory[newPath] = itemId;
		this.memoryToFile[itemId] = newPath;

		const hash = this.contentHashes[oldPath];
		if (hash !== undefined) {
			delete this.contentHashes[oldPath];
			this.contentHashes[newPath] = hash;
		}
		const rev = this.revisions[oldPath];
		if (rev !== undefined) {
			delete this.revisions[oldPath];
			this.revisions[newPath] = rev;
		}

		// Re-point any entity → file mappings that referenced the old path so
		// auto-link does not propose stale wikilinks.
		for (const [entity, path] of Object.entries(this.entityToFile)) {
			if (path === oldPath) {
				this.entityToFile[entity] = newPath;
			}
		}
	}

	handleDelete(filePath: string): void {
		const itemId = this.fileToMemory[filePath];
		if (itemId) {
			delete this.memoryToFile[itemId];
		}
		delete this.fileToMemory[filePath];
		delete this.contentHashes[filePath];
		delete this.revisions[filePath];
		delete this.unanswered[filePath];

		// Drop entity → file mappings that pointed at the deleted note.
		for (const [entity, path] of Object.entries(this.entityToFile)) {
			if (path === filePath) {
				delete this.entityToFile[entity];
			}
		}
	}

	setContentHash(filePath: string, hash: string): void {
		this.contentHashes[filePath] = hash;
	}

	getContentHash(filePath: string): string | undefined {
		return this.contentHashes[filePath];
	}

	setRevision(filePath: string, revision: number | undefined): void {
		if (revision === undefined) delete this.revisions[filePath];
		else this.revisions[filePath] = revision;
	}

	getRevision(filePath: string): number | undefined {
		return this.revisions[filePath];
	}

	setEntityFile(entityName: string, filePath: string): void {
		this.entityToFile[entityName] = filePath;
	}

	getEntityFile(entityName: string): string | null {
		return this.entityToFile[entityName] ?? null;
	}

	/**
	 * Replace all entity → file mappings owned by `filePath` with `entityNames`.
	 * Drops any prior entity that pointed at this file but is no longer in the
	 * extracted set, so re-enrichment with shrunken/empty entities does not
	 * leave stale auto-link targets behind. Other files' mappings are
	 * untouched.
	 */
	replaceEntitiesForFile(filePath: string, entityNames: string[]): void {
		for (const [entity, path] of Object.entries(this.entityToFile)) {
			if (path === filePath) {
				delete this.entityToFile[entity];
			}
		}
		for (const name of entityNames) {
			if (name) this.entityToFile[name] = filePath;
		}
	}

	isEmpty(): boolean {
		return [this.fileToMemory, this.deleted, this.replaced, this.unanswered].every(list => Object.keys(list).length === 0);
	}

	/** Takes over the notes of `other` that have no memory here. */
	addMissing(other: MappingStore): void {
		for (const [path, itemId] of Object.entries(other.fileToMemory)) {
			if (this.fileToMemory[path] || this.memoryToFile[itemId]) continue;
			this.set(path, itemId);
			if (other.contentHashes[path] !== undefined) this.contentHashes[path] = other.contentHashes[path];
			this.setRevision(path, other.revisions[path]);
		}
		this.entityToFile = { ...other.entityToFile, ...this.entityToFile };
		for (const [itemId, path] of Object.entries(other.deleted)) {
			if (this.memoryToFile[itemId]) continue;
			this.deleted[itemId] = path;
			if (other.copies[itemId]) this.copies[itemId] = other.copies[itemId];
		}
		for (const [itemId, waiting] of Object.entries(other.replaced)) {
			if (!this.memoryToFile[itemId]) this.replaced[itemId] = waiting;
		}
		this.unanswered = { ...other.unanswered, ...this.unanswered };
	}

	toJSON(): VaultMappings {
		return {
			fileToMemory: { ...this.fileToMemory },
			memoryToFile: { ...this.memoryToFile },
			entityToFile: { ...this.entityToFile },
			contentHashes: { ...this.contentHashes },
			revisions: { ...this.revisions },
			deleted: { ...this.deleted },
			copies: { ...this.copies },
			replaced: { ...this.replaced },
			unanswered: { ...this.unanswered },
			lastSyncTimestamp: new Date().toISOString(),
		};
	}
}
