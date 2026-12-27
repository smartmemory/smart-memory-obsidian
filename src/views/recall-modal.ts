import { logReason, safeReason } from '../util/safe-reason';
import { App, Modal, TFile } from 'obsidian';
import type SmartMemoryPlugin from '../main';
import type { Connection } from '../connection';
import { openMemory } from '../bridge/open-memory';
import type { SearchResult } from '../services/search';
import { RECALL_EXCLUDE_ORIGIN_PREFIXES } from '../services/search';
import { insertAtSpot, type InsertSpot } from '../util/insert-link';
import { newNoteLink, noteLink, titleAsName } from '../util/note-link';
import { noteMemoryId, noteWasDeleted } from '../bridge/note-id';
import { isPathExcluded } from '../util/exclusions';

const RESULTS_SHOWN = 5;
/** The open note, notes in excluded folders and memories without text are left out of the answer. */
const RESULTS_ASKED_FOR = 30;

export class RecallModal extends Modal {
	private plugin: SmartMemoryPlugin;
	private query: string;
	private connection: Connection;
	private closed = false;
	private stopWaiting: () => void = () => {};
	private stopListening: () => void = () => {};

	/** `spot` is the note and the place in it that the list was opened for. */
	constructor(
		app: App, plugin: SmartMemoryPlugin, query: string,
		private sourceFile?: TFile, private spot: InsertSpot | null = null,
	) {
		super(app);
		this.plugin = plugin;
		this.query = query;
		this.connection = plugin.connection;
	}

	async onOpen(): Promise<void> {
		if (this.sourceFile && isPathExcluded(this.sourceFile.path, this.plugin.settings, 'recall-query', true)) return;
		this.stopWaiting = this.connection.onEnd(() => this.close());
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('smartmemory-recall-modal');

		contentEl.createEl('h2', { text: 'Recall related memories' });
		const queryPreview = this.query.length > 100 ? this.query.slice(0, 100) + '…' : this.query;
		contentEl.createEl('p', { cls: 'smartmemory-recall-query', text: `Query: ${queryPreview}` });

		const resultsEl = contentEl.createDiv({ cls: 'smartmemory-recall-results' });
		resultsEl.setText('Searching...');

		const search = this.plugin.searchService;
		if (!search) {
			resultsEl.empty();
			resultsEl.setText('SmartMemory not connected.');
			return;
		}

		try {
			const results = await search.search({
				query: this.query,
				topK: RESULTS_ASKED_FOR,
				multiHop: true,
				excludeOriginPrefixes: RECALL_EXCLUDE_ORIGIN_PREFIXES,
				leaveOutItemId: this.sourceFile ? noteMemoryId(this.plugin, this.sourceFile) : null,
			});
			if (this.closed) return;
			// Filter empty-content legacy items — see search-view.ts.
			const visible = results.filter((r) => (r.content || '').trim().length > 0 && !this.isSource(r) && !this.targetExcluded(r));
			this.renderResults(resultsEl, visible);
			this.stopListening = this.plugin.noteDeleted.on((itemId) =>
				this.renderResults(resultsEl, visible.filter(r => r.itemId !== itemId && !noteWasDeleted(this.plugin, r.itemId))));
		} catch (err) {
			if (this.closed) return;
			console.warn(`[smartmemory] recall failed: ${logReason(err)}`);
			resultsEl.empty();
			resultsEl.setText(`Search failed: ${safeReason(err)}`);
		}
	}

	onClose(): void {
		this.closed = true;
		this.stopWaiting();
		this.stopListening();
		this.contentEl.empty();
	}

	private renderResults(container: HTMLElement, results: SearchResult[]): void {
		container.empty();
		if (results.length === 0) {
			container.setText('No related memories found.');
			return;
		}

		for (const result of results.slice(0, RESULTS_SHOWN)) {
			const row = container.createDiv({ cls: 'smartmemory-recall-result' });

			const main = row.createDiv({ cls: 'smartmemory-recall-result-main' });
			main.createDiv({ cls: 'smartmemory-recall-result-title', text: result.title });
			const meta = main.createDiv({ cls: 'smartmemory-recall-result-meta' });
			meta.createSpan({ cls: 'smartmemory-search-type', text: result.memoryType });
			if (result.score !== null) {
				meta.createSpan({
					cls: 'smartmemory-search-score',
					text: result.score.toFixed(2),
				});
			}
			// Short item_id suffix lets the user tell apart two results with
			// identical titles/snippets (real server returns distinct memories
			// that may surface as visual dupes).
			meta.createSpan({
				cls: 'smartmemory-search-id',
				text: `#${result.itemId.slice(-6)}`,
			});
			main.createDiv({ cls: 'smartmemory-search-snippet', text: result.snippet });

			const actions = row.createDiv({ cls: 'smartmemory-recall-result-actions' });
			const insertBtn = actions.createEl('button', { text: 'Insert link' });
			insertBtn.addEventListener('click', () => {
				this.insertLink(result);
				this.close();
			});

			const openBtn = actions.createEl('button', { text: 'Open' });
			openBtn.addEventListener('click', () => {
				void openMemory(this.plugin, result);
				this.close();
			});
		}
	}

	/** An older memory of the open note. */
	private isSource(result: SearchResult): boolean {
		return !!this.sourceFile && this.plugin.mappingStore.getFilePath(result.itemId) === this.sourceFile.path;
	}

	/**
	 * The link for a SearchResult. If the memory was ingested
	 * from this vault, link to the actual file, or null when that file is gone.
	 * A memory that never had a note gets a link with its title, which Obsidian
	 * shows as a note the user can create.
	 */
	private linkTo(result: SearchResult, sourcePath: string): string | null {
		const filePath = this.plugin.mappingStore.getFilePath(result.itemId);
		if (filePath) return noteLink(this.app, filePath, sourcePath);
		if (noteWasDeleted(this.plugin, result.itemId)) return null;
		return newNoteLink(this.app, titleAsName(result.title));
	}

	private targetExcluded(result: SearchResult, notify = false): boolean {
		const mapped = this.plugin.mappingStore.getFilePath(result.itemId);
		// An unresolved title can still resolve to an excluded local note.
		const paths = mapped ? [mapped] : this.app.vault.getMarkdownFiles()
			.filter(f => f.basename === result.title || f.path === result.title || f.path.replace(/\.md$/, '') === result.title)
			.map(f => f.path);
		return paths.some(path => isPathExcluded(path, this.plugin.settings, 'recall-link-target', notify));
	}

	private insertLink(result: SearchResult): void {
		if (this.spot && isPathExcluded(this.spot.path, this.plugin.settings, 'recall-insert-link', true)) return;
		if (this.targetExcluded(result, true)) return;
		insertAtSpot(this.app, this.spot, this.linkTo(result, this.spot?.path ?? ''));
	}
}
