import { TFile, type App } from 'obsidian';
import type { MemoryItem, MemoryNeighbor, MemoryRelation, SmartMemoryClient } from '@smartmemory/sdk-js/core';
import type { MappingStore } from '../bridge/mapping-store';
import type { SmartMemorySettings } from '../types';
import { writeSmartMemoryFrontmatter } from '../bridge/frontmatter';
import { noteMemoryId, notesNaming, type NoteIdHost } from '../bridge/note-id';
import { parseOkf, parseResource, type OkfDocument } from '../bridge/okf';
import { resourceWorkspace } from '../bridge/resource-workspace';
import { inTurn } from './save-queue';
import { isPathExcluded } from '../util/exclusions';
import { onDisk } from '../util/in-time';
import { logReason } from '../util/safe-reason';
import { readSaveReceipt, storedDespiteFailure, type SavedItem } from './save-receipt';

export type IngestEvent =
	| { type: 'ingest-start'; path: string }
	| { type: 'ingest-complete'; path: string; itemId: string }
	/** `thrown`: the error is also thrown to the caller, which shows it; otherwise only this event carries it. */
	| { type: 'ingest-error'; path: string; error: string; thrown?: boolean }
	/** The note was saved in another workspace before, and is a new memory in this one. */
	| { type: 'foreign-note'; path: string }
	| { type: 'enrichment-start'; path: string; itemId: string }
	| { type: 'enrichment-complete'; path: string; itemId: string }
	| { type: 'enrichment-timeout'; path: string; itemId: string }
	| { type: 'batch-progress'; processed: number; total: number };

export interface IngestServiceConfig {
	client: SmartMemoryClient;
	app: App;
	mappingStore: MappingStore;
	settings: SmartMemorySettings;
	/** Delay between enrichment poll attempts (ms). Default 3000. */
	pollDelayMs?: number;
	/** Max enrichment poll attempts before timeout. Default 4 (~12s total). */
	pollMaxAttempts?: number;
	/** Max concurrent ingests during folder batch. Default 3. */
	concurrency?: number;
	onEvent?: (event: IngestEvent) => void;
	/** Invoked after each successful mapping mutation so the host plugin can
	 *  persist `mappingStore.toJSON()` to plugin data. Without this hook,
	 *  mappings live only in memory and `memory→file` lookups silently fail
	 *  on the next plugin reload. */
	onMappingsChanged?: () => void | Promise<void>;
	/** False once the connection of `client` has ended. Nothing is started or written then. */
	isLive?: () => boolean;
	/** Runs `fn` when that connection ends. Returns how to take that back. */
	onEnd?: (fn: () => void) => () => void;
}

export interface BatchResult {
	succeeded: number;
	failed: number;
	skipped: number;
}

export interface IngestFileOptions {
	/** Force PUT update path even if content changed. */
	metadataOnly?: boolean;
	/** Skip auto-enrichment poll after ingest. */
	skipEnrichment?: boolean;
	/**
	 * The user asked for this ingest (command, folder batch). Only then may a
	 * note whose item id matches no server item be uploaded; automatic saves
	 * never upload an unmatched note (G136).
	 */
	userInitiated?: boolean;
}

export interface IngestFileResult {
	itemId: string;
	/** `stopped`: the connection changed before the note was finished. `deleted`: the note is gone from the vault. */
	skipped?: 'excluded' | 'empty' | 'unmatched' | 'stopped' | 'deleted';
	/** The note's own item id matched a server item, so it was adopted without a save. */
	adopted?: boolean;
}

/**
 * djb2 hash — fast, deterministic, sufficient for content-change detection.
 * Not cryptographic; we only need to know if a file's content has changed.
 */
export function hashContent(s: string): string {
	let hash = 5381;
	for (let i = 0; i < s.length; i++) {
		hash = ((hash << 5) + hash + s.charCodeAt(i)) | 0;
	}
	return (hash >>> 0).toString(36);
}

export class IngestService {
	private client: SmartMemoryClient;
	private app: App;
	private store: MappingStore;
	private settings: SmartMemorySettings;
	private pollDelayMs: number;
	private pollMaxAttempts: number;
	private concurrency: number;
	private onEvent?: (event: IngestEvent) => void;
	private onMappingsChanged?: () => void | Promise<void>;
	private isLive: () => boolean;
	private onEnd: (fn: () => void) => () => void;
	/** Notes that are being saved now. */
	private saving = 0;
	/** False when the list of notes could not be written to disk. */
	private stored: Promise<boolean> = Promise.resolve(true);
	/** Older items are removed only while nothing is saved: the hosted service may answer a save at the old path of a renamed note with one of them. */
	private removing: Promise<void> = Promise.resolve();
	/** Items whose removal failed. They go last, so that one of them cannot keep the others waiting in every pass. */
	private notRemoved = new Set<string>();
	public get inProgress(): number {
		return this.saving;
	}
	/** When true, file modify events are suppressed (set during folder batch
	 *  to prevent feedback loops with auto-ingest-on-save). */
	public batchInProgress = false;
	/** Per-path self-write suppression. When the plugin writes frontmatter,
	 *  Obsidian fires a `modify` event for our own write. Without this guard
	 *  the event handler still burns a debounce timer (and would re-ingest
	 *  if the body hash differed). The mapping path → expiry-timestamp lets
	 *  vault-events skip events fired within the suppression window. */
	private selfWrites = new Map<string, number>();
	public isSelfWrite(path: string): boolean {
		const expiry = this.selfWrites.get(path);
		if (expiry === undefined) return false;
		if (Date.now() > expiry) {
			this.selfWrites.delete(path);
			return false;
		}
		return true;
	}
	private markSelfWrite(path: string, windowMs = 2000): void {
		this.selfWrites.set(path, Date.now() + windowMs);
	}

	constructor(cfg: IngestServiceConfig) {
		this.client = cfg.client;
		this.app = cfg.app;
		this.store = cfg.mappingStore;
		this.settings = cfg.settings;
		this.pollDelayMs = cfg.pollDelayMs ?? 3000;
		this.pollMaxAttempts = cfg.pollMaxAttempts ?? 4;
		this.concurrency = cfg.concurrency ?? 3;
		this.onEvent = cfg.onEvent;
		this.onMappingsChanged = cfg.onMappingsChanged;
		this.isLive = cfg.isLive ?? (() => true);
		this.onEnd = cfg.onEnd ?? (() => () => {});
	}

	private notifyMappingsChanged(): void {
		// Not awaited: a list that cannot be written should not break ingest.
		// Only the removal of an older item waits for it.
		const write = async () => this.onMappingsChanged?.();
		this.stored = onDisk(write(), 'the list of notes could not be written').then(() => true, () => {
			console.warn('[smartmemory] the list of notes could not be written');
			return false;
		});
	}

	private get host(): NoteIdHost {
		return { app: this.app, mappingStore: this.store, settings: this.settings };
	}

	/** Deleted, also when another note has its path now. */
	private isGone(file: TFile): boolean {
		const there = this.app.vault.getAbstractFileByPath(file.path);
		return !there || (there instanceof TFile && there !== file);
	}

	/**
	 * A request other than a save, which fails when the connection ends. Else the
	 * next save of the note, perhaps on a new connection, would wait up to five
	 * minutes for an answer that is of no use any more (connection.ts drops it).
	 */
	private async ask<T>(request: () => Promise<T>): Promise<T> {
		if (!this.isLive()) throw new Error('the connection has ended');
		let undo = () => {};
		const ended = new Promise<never>((_resolve, reject) => {
			undo = this.onEnd(() => { reject(new Error('the connection has ended')); });
		});
		try {
			return await Promise.race([request(), ended]);
		} finally {
			undo();
		}
	}

	private knownId(file: TFile): string | null {
		return noteMemoryId(this.host, file);
	}

	/** The server item for `id`, or null when it is gone (404, or a 200 naming no item). Other failures rethrow so the caller can retry. */
	private async remoteItem(id: string): Promise<MemoryItem | null> {
		try {
			const remote = await this.ask(() => this.client.memories.get(id));
			return remote?.item_id ? remote : null;
		} catch (err) {
			if (isNotFound(err)) return null;
			throw err;
		}
	}

	/** True only when the server says so. When it cannot be asked, the edit is saved. */
	private async isMissing(id: string): Promise<boolean> {
		try {
			return await this.remoteItem(id) === null;
		} catch (err) {
			console.warn(`[smartmemory] could not look at the item of an edited note: ${logReason(err)}`);
			return false;
		}
	}

	/** Saves the text of a note. Null when it may no longer be sent. */
	private async saveNote(content: string, file: TFile, okf: OkfDocument | null): Promise<SavedItem | null> {
		const stop = () => !this.isLive() || this.isGone(file) || isPathExcluded(file.path, this.settings, 'ingest-file');
		if (this.settings.mode !== 'lite') {
			await this.removing;
			return stop() ? null : this.saveContent(content, file.path, okf);
		}
		if (stop()) return null;

		// Lite does not know the path of a note, so a text it stored without us
		// hearing of it stays beside the next one. The text is kept until it is
		// answered and is sent again before the next one. That does not find the
		// lost item: Lite gives every save a new one.
		const lost = this.store.getUnanswered(file.path);
		if (lost !== undefined && lost !== content) {
			try {
				this.store.replace((await this.saveContent(lost, file.path, null)).itemId);
			} catch (err) {
				if (!isRefused(err)) throw err;
			}
		}
		this.store.setUnanswered(file.path, content);
		this.notifyMappingsChanged();
		await this.stored;
		if (stop()) return null;
		try {
			const saved = await this.saveContent(content, file.path, okf);
			this.store.setUnanswered(file.path, undefined);
			return saved;
		} catch (err) {
			if (isRefused(err)) {
				this.store.setUnanswered(file.path, undefined);
				this.notifyMappingsChanged();
			}
			throw err;
		}
	}

	/** The older items of edited notes, once the list that names the newer ones is on disk. */
	private async removeReplaced(): Promise<void> {
		const waiting = this.store.replacedItems(true);
		const gone = this.store.replacedItems(false);
		if (waiting.length + gone.length === 0 || !this.isLive()) return;
		if (!await this.stored) this.notifyMappingsChanged();
		if (!await this.stored) {
			console.warn('[smartmemory] older items stay until the list of notes can be written');
			return;
		}
		const failed = (id: string) => Number(this.notRemoved.has(id));
		waiting.sort((a, b) => failed(a) - failed(b));
		let tried = false;
		for (const id of waiting) {
			if (!this.isLive()) return;
			// A hosted save waits for this pass, so it waits for one removal only. The pass after it does the rest.
			if (tried && this.saving > 0 && this.settings.mode !== 'lite') break;
			if (this.store.getFilePath(id)) {
				this.store.forgetReplaced(id);
				continue;
			}
			// A copy that was not saved yet still names it. The copy never takes it
			// over (ownHeaderId), and it goes once the copy has a memory of its own.
			if (notesNaming(this.app, id).some(file => !this.store.getMemoryId(file.path) && !isPathExcluded(file.path, this.settings, 'ingest-file'))) continue;
			tried = true;
			try {
				await this.ask(() => this.client.memories.delete(id));
			} catch (err) {
				if (!isNotFound(err)) {
					this.notRemoved.add(id);
					console.warn(`[smartmemory] an older item was not removed, the next save tries again: ${logReason(err)}`);
					continue;
				}
			}
			this.notRemoved.delete(id);
			this.store.replacedRemoved(id);
		}
		for (const id of gone) if (notesNaming(this.app, id).length === 0) this.store.forgetReplaced(id);
		this.notifyMappingsChanged();
	}

	private async saveContent(content: string, path: string, okf: OkfDocument | null): Promise<SavedItem> {
		let receipt: unknown;
		try {
			receipt = await this.client.memories.ingest(content, { context: ingestContext(path, okf) });
		} catch (err) {
			receipt = storedDespiteFailure(err);
			if (!receipt) throw err;
			console.warn('[smartmemory] the note is stored, but the server could not process it further');
		}
		return readSaveReceipt(receipt, path);
	}

	/** A note whose item id matches no server item: nothing is uploaded; the user decides. */
	private unmatched(path: string, id: string): IngestFileResult {
		console.warn('[smartmemory] a note carries an item id no server item matches; not uploading it until you ingest it yourself');
		this.emit({ type: 'ingest-error', path, error: `unmatched: item ${id} not found on the server; run "Ingest current note" to upload it` });
		return { itemId: '', skipped: 'unmatched' };
	}

	/** Saves a note. The saves of one note run one after another, and each reads the note when its turn comes. */
	async ingestFile(file: TFile, options: IngestFileOptions = {}): Promise<IngestFileResult> {
		const excluded = () => isPathExcluded(file.path, this.settings, 'ingest-file');
		if (excluded()) return { itemId: '', skipped: 'excluded' };
		if (!this.isLive()) return { itemId: '', skipped: 'stopped' };
		this.emit({ type: 'ingest-start', path: file.path });
		this.saving++;
		try {
			return await inTurn(this.store, file, () => this.saveInTurn(file, options, excluded));
		} catch (err) {
			if (!this.isLive()) {
				console.warn(`[smartmemory] a save failed after the connection changed: ${logReason(err)}`);
				return { itemId: '', skipped: 'stopped' };
			}
			const message = err instanceof Error ? err.message : String(err);
			this.emit({ type: 'ingest-error', path: file.path, error: message, thrown: true });
			throw err;
		} finally {
			if (--this.saving === 0) {
				this.removing = this.removing.then(() => this.removeReplaced()).catch(() => {
					console.warn('[smartmemory] older items were not removed, the next save tries again');
				});
			}
		}
	}

	private async saveInTurn(file: TFile, options: IngestFileOptions, excluded: () => boolean): Promise<IngestFileResult> {
		if (!this.isLive()) return { itemId: '', skipped: 'stopped' };
		if (excluded()) return { itemId: '', skipped: 'excluded' };
		if (this.isGone(file)) return { itemId: '', skipped: 'deleted' };
		const raw = await onDisk(this.app.vault.read(file), 'the note could not be read');
		if (!this.isLive()) return { itemId: '', skipped: 'stopped' };
		if (excluded()) return { itemId: '', skipped: 'excluded' };
		// Parse OKF rather than discarding frontmatter wholesale. The body is
		// still the ingest text, while native fields, extension data, and
		// preserved producer keys travel in structured context.
		let okf: OkfDocument | null = null;
		if (raw.startsWith('---')) {
			try {
				okf = parseOkf(raw);
			} catch {
				console.warn('[smartmemory] Note frontmatter is not valid OKF; ingesting as an unconverted note');
			}
		}
		const content = okf?.body ?? stripLeadingFrontmatter(raw);
		if (!content.trim()) {
			console.warn('[smartmemory] ingest skipped: note is empty');
			return { itemId: '', skipped: 'empty' };
		}
		const newHash = hashContent(content);
		const oldHash = this.store.getContentHash(file.path);
		const existingId = this.knownId(file);
		// The address and envelope of another memory do not describe this one.
		const names = okf ? namedMemory(okf, raw, existingId, resourceWorkspace(this.settings)) : 'own';
		if (okf && names !== 'own') okf = { ...okf, resource: null, smartmemory: {} };

		let itemId: string;
		let saved: SavedItem | null = null;
		let adopted = false;
		if (options.metadataOnly && existingId) {
			// Metadata-only: PUT update, skip pipeline re-extraction.
			// MemoriesAPI.update accepts { metadata } directly (deep-merged).
			await this.ask(() => this.client.memories.update(existingId, {
				metadata: { source_path: file.path },
			}));
			itemId = existingId;
		} else if (existingId && oldHash === newHash) {
			// Content unchanged — verify the remote memory still exists before
			// short-circuiting. Only re-ingest on a true 404; on transient
			// failures (5xx, network) we re-throw so the caller can retry,
			// rather than silently creating a duplicate remote memory.
			const remote = await this.remoteItem(existingId);
			if (excluded()) return { itemId: '', skipped: 'excluded' };
			if (remote) {
				this.emit({ type: 'ingest-complete', path: file.path, itemId: existingId });
				return { itemId: existingId };
			}
			// The note's item is gone from the server. Uploading it again is a
			// new save of an unmatched note: only when the user asked.
			if (!options.userInitiated) return this.unmatched(file.path, existingId);
			saved = await this.saveNote(content, file, okf);
			itemId = saved?.itemId ?? '';
		} else if (existingId && oldHash === undefined) {
			// Adoption (G136). The note already carries an item id (frontmatter
			// or a restored mapping) but this device never synced it. When the
			// server holds that item, adopt it by id: record the mapping, the
			// content baseline and the revision, and make NO ingest call. When
			// nothing matches, it is an unmatched note and is not uploaded
			// unless the user asked.
			const remote = await this.remoteItem(existingId);
			if (excluded()) return { itemId: '', skipped: 'excluded' };
			if (remote) {
				itemId = existingId;
				adopted = true;
				if (typeof remote.revision === 'number') saved = { itemId, revision: remote.revision };
			} else {
				if (!options.userInitiated) return this.unmatched(file.path, existingId);
				saved = await this.saveNote(content, file, okf);
				itemId = saved?.itemId ?? '';
			}
		} else {
			// First time OR content changed. The new text is saved first. The
			// hosted service finds the item by the path and changes it in place.
			// Lite answers with a new one, and the older one goes when the new
			// one is on record (removeReplaced).
			if (existingId && !options.userInitiated && await this.isMissing(existingId)) {
				return this.unmatched(file.path, existingId);
			}
			if (excluded()) return { itemId: '', skipped: 'excluded' };
			saved = await this.saveNote(content, file, okf);
			itemId = saved?.itemId ?? '';
		}
		if (!itemId) return { itemId: '', skipped: !this.isLive() ? 'stopped' : this.isGone(file) ? 'deleted' : 'excluded' };

		if (existingId && existingId !== itemId) this.store.replace(existingId);
		if (this.isGone(file)) {
			// Its memory stays on the server, as with every deleted note, and out of the lists.
			// Unless a new note at the same path got it: the hosted service goes by the path.
			const owner = this.store.getFilePath(itemId);
			if (!owner || !this.app.vault.getAbstractFileByPath(owner)) this.store.memoryDeleted(itemId, file.path);
			this.notifyMappingsChanged();
			return { itemId, skipped: 'deleted' };
		}
		this.store.set(file.path, itemId);
		this.store.setContentHash(file.path, newHash);
		if (saved) this.store.setRevision(file.path, saved.revision);
		this.notifyMappingsChanged();
		// The note is saved in the old workspace, and only its list knows it.
		if (!this.isLive()) return { itemId, skipped: 'stopped' };
		if (excluded()) return { itemId: '', skipped: 'excluded' };

		if (names === 'foreign' && !existingId) this.emit({ type: 'foreign-note', path: file.path });

		// Mark before writing so the modify event fired by our own write
		// is suppressed at the vault-events layer.
		this.markSelfWrite(file.path);
		// Always write the ID + sync timestamp; entities/relations come from enrichFile()
		const writeResult = await writeSmartMemoryFrontmatter(this.app, file, { id: itemId }, this.settings, this.isLive);
		if (!writeResult.ok) {
			// Frontmatter write failed (malformed YAML in the note) — surface
			// to caller. Mapping is still updated so re-running enrichment
			// can recover when the file is fixed.
			this.emit({
				type: 'ingest-error',
				path: file.path,
				error: `frontmatter write failed: ${writeResult.error.message}`,
			});
		}

		this.emit({ type: 'ingest-complete', path: file.path, itemId });

		if (!options.skipEnrichment) {
			console.debug('[smartmemory] kicking off enrichment poll');
			// Fire-and-forget enrichment poll — don't block ingest completion
			void this.enrichFile(file).catch((err) => {
				console.error(`[smartmemory] enrichFile threw: ${logReason(err)}`);
			});
		} else {
			console.debug('[smartmemory] enrichment skipped (skipEnrichment=true)');
		}

		return adopted ? { itemId, adopted } : { itemId };
	}

	/**
	 * Two-step enrichment: poll GET /memory/{itemId} until extracted entities
	 * are available, then write them to the note's frontmatter. Times out
	 * after pollMaxAttempts attempts.
	 *
	 * Guards against duplicate-ingest races: before writing frontmatter we
	 * check that the file is still mapped to the same itemId. If a newer
	 * ingest has remapped the file to a different itemId, this enrichment
	 * is stale and we skip the write.
	 */
	async enrichFile(file: TFile): Promise<void> {
		const excluded = () => isPathExcluded(file.path, this.settings, 'enrichment');
		if (excluded()) return;
		const itemId = this.knownId(file);
		if (!itemId) {
			console.warn('[smartmemory] enrichFile skipped — no itemId');
			return;
		}

		this.emit({ type: 'enrichment-start', path: file.path, itemId });
		console.debug('[smartmemory] enrichment polling start');

		// Extracted entities live as graph neighbors (link_type=CONTAINS_ENTITY,
		// memory_type=entity), NOT as item.entities. The MemoryItem.entities
		// field is always null for graph-extracted items. We poll
		// /memory/{id}/neighbors and synthesize the entity list from the
		// CONTAINS_ENTITY edges. We also fetch the item once for memory_type.
		let memoryType: string | undefined;
		let itemRelations: MemoryRelation[] = [];
		try {
			const item = await this.client.memories.get(itemId);
			memoryType = item?.memory_type;
			// MemoryItem.relations is sometimes populated directly by the
			// pipeline (LLM extractor path). When present, prefer it over
			// the synthesized form. Otherwise we fall back to deriving
			// relations from non-CONTAINS_ENTITY neighbor edges below.
			if (Array.isArray(item?.relations)) {
				itemRelations = item.relations;
			}
		} catch {
			// non-fatal — memory_type is optional in the writeback
		}

		for (let attempt = 0; attempt < this.pollMaxAttempts; attempt++) {
			if (this.pollDelayMs > 0) {
				await sleep(this.pollDelayMs);
			}
			if (excluded() || !this.isLive() || this.isGone(file)) return;

			let neighbors: MemoryNeighbor[] = [];
			try {
				const resp = await this.client.memories.getNeighbors(itemId);
				neighbors = Array.isArray(resp?.neighbors) ? resp.neighbors : [];
			} catch (err) {
				console.warn(`[smartmemory] enrichment neighbors error (will retry): ${logReason(err)}`);
				continue;
			}

			const entityNeighbors = neighbors.filter(
				n => (n?.link_type || '').toUpperCase() === 'CONTAINS_ENTITY',
			);

			console.debug(`[smartmemory] enrichment poll attempt ${attempt + 1}: ${entityNeighbors.length} entities, ${neighbors.length} neighbors`);

			// Pipeline reports done when at least one entity is linked OR when
			// neighbors are present at all (server may have completed with
			// zero entities). We treat the first non-empty neighbors response
			// as terminal; otherwise keep polling.
			if (neighbors.length > 0) {
				if (excluded() || this.isGone(file)) return;
				// Stale check: did a newer ingest replace our mapping?
				const currentMapping = this.store.getMemoryId(file.path);
				if (currentMapping && currentMapping !== itemId) {
					return;
				}

				const entities = entityNeighbors.map(n => ({
					name: (n.content || '').trim(),
					type: undefined as string | undefined,
				})).filter(e => e.name.length > 0);

				// Derive relations from non-CONTAINS_ENTITY, non-infrastructure
				// edges among the returned neighbors. The /neighbors endpoint
				// already filters out infra edges server-side, so anything
				// surviving here that isn't CONTAINS_ENTITY is a real semantic
				// link the user cares about (RELATES_TO, IS_A, WORKS_FOR, etc.).
				const relationNeighbors = neighbors.filter(
					n => (n?.link_type || '').toUpperCase() !== 'CONTAINS_ENTITY',
				);
				const derivedRelations = relationNeighbors.map(n => ({
					subject: file.basename || file.name,
					predicate: (n.link_type || 'RELATES_TO').toLowerCase(),
					object: (n.content || n.item_id || '').trim(),
				})).filter(r => !!r.object);
				const relations = itemRelations.length > 0 ? itemRelations : derivedRelations;

				this.markSelfWrite(file.path);
				const writeResult = await writeSmartMemoryFrontmatter(this.app, file, {
					id: itemId,
					memoryType,
					entities,
					relations,
				}, this.settings, this.isLive);
				if (!writeResult.ok) {
					this.emit({
						type: 'ingest-error',
						path: file.path,
						error: `enrichment write failed: ${writeResult.error.message}`,
					});
					return;
				}

				const entityNames = entities.map(e => e.name);
				this.store.replaceEntitiesForFile(file.path, entityNames);
				this.notifyMappingsChanged();

				this.emit({ type: 'enrichment-complete', path: file.path, itemId });
				console.debug(`[smartmemory] enrichment complete: ${entities.length} entities`);
				return;
			}
		}

		this.emit({ type: 'enrichment-timeout', path: file.path, itemId });
		console.warn('[smartmemory] enrichment timed out — no neighbors returned');
	}

	async ingestFolder(files: TFile[]): Promise<BatchResult> {
		this.batchInProgress = true;
		try {
			const queue = files.filter(f => !isPathExcluded(f.path, this.settings, 'folder-ingest'));
			let skipped = files.length - queue.length;
			let succeeded = 0;
			let failed = 0;
			let processed = 0;
			const total = queue.length;

			// Bounded concurrency via worker pool pattern
			const workers: Promise<void>[] = [];
			let nextIndex = 0;

			const runWorker = async (): Promise<void> => {
				while (nextIndex < queue.length) {
					const idx = nextIndex++;
					const file = queue[idx];
					try {
						const result = await this.ingestFile(file, { skipEnrichment: true, userInitiated: true });
						if (result.skipped) skipped++;
						else succeeded++;
					} catch {
						failed++;
					}
					processed++;
					this.emit({ type: 'batch-progress', processed, total });
				}
			};

			for (let i = 0; i < Math.min(this.concurrency, queue.length); i++) {
				workers.push(runWorker());
			}
			await Promise.all(workers);

			return { succeeded, failed, skipped };
		} finally {
			this.batchInProgress = false;
		}
	}

	updateSettings(settings: SmartMemorySettings): void {
		this.settings = settings;
	}

	/** A listener that fails must not end a save or a folder import. */
	private emit(event: IngestEvent): void {
		try {
			this.onEvent?.(event);
		} catch (err) {
			console.warn(`[smartmemory] showing the state of a save failed: ${logReason(err)}`);
		}
	}
}

/** Whose memory the header names: the note's own, one of another workspace, or that of the note it was copied from. */
function namedMemory(okf: OkfDocument, raw: string, ownId: string | null, workspace: string): 'own' | 'foreign' | 'copy' {
	const { resource } = okf;
	if (typeof resource !== 'string') return 'own';
	let named: [workspace: string, id: string];
	try {
		named = parseResource(resource);
	} catch {
		if (resource.startsWith('smartmemory:')) return 'copy';
		// Any other address is the user's own. Without one, this is the bare id of an old version.
		if (/^["']?resource["']?\s*:/m.test(raw.slice(0, raw.length - okf.body.length))) return 'own';
		named = [workspace, resource];
	}
	if (named[0] !== workspace) return workspace ? 'foreign' : 'copy';
	return named[1] === ownId ? 'own' : 'copy';
}

function ingestContext(path: string, okf: OkfDocument | null): Record<string, unknown> {
	const context: Record<string, unknown> = { origin: 'import:obsidian', source_path: path };
	if (okf) {
		context.okf = {
			type: okf.type,
			title: okf.title,
			description: okf.description,
			resource: okf.resource,
			tags: okf.tags,
			timestamp: okf.timestamp,
			smartmemory: okf.smartmemory,
			preserved_unknown: okf.preserved_unknown,
			okf_version: okf.okf_version,
		};
	}
	return context;
}

/** Match the pre-OKF adapter: YAML metadata is excluded from body ingestion. */
function stripLeadingFrontmatter(raw: string): string {
	if (!raw.startsWith('---')) return raw;
	const match = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
	return match ? raw.slice(match[0].length) : raw;
}

function isNotFound(err: unknown): boolean {
	return (err as { status?: number } | null)?.status === 404;
}

/** The server did not take it. After any other failure it may have it. */
function isRefused(err: unknown): boolean {
	const status = (err as { status?: number } | null)?.status;
	return typeof status === 'number' && status >= 400 && status < 500;
}

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => window.setTimeout(resolve, ms));
}