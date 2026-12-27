import { MarkdownView } from 'obsidian';
import type SmartMemoryPlugin from '../main';
import type { SearchResult } from '../services/search';
import { SuggestionEngine } from '../services/suggestions';
import { insertAtSpot, openSpot } from '../util/insert-link';
import { noteLink } from '../util/note-link';
import { noteMemoryId } from '../bridge/note-id';
import { isPathExcluded } from '../util/exclusions';

/** More are asked for, because the note itself and excluded ones are left out. */
const SHOWN = 3;
const WIDGET_CLASS = 'smartmemory-suggestion-widget';

/**
 * Glue between the SuggestionEngine and the active editor:
 * - Listens for editor changes on active markdown views
 * - Extracts the current paragraph and feeds it to SuggestionEngine
 * - Renders results as a dismissable widget below the editor area
 *
 * Off by default (settings.inlineSuggestionsEnabled). Engine handles
 * debounce + stale-discard + threshold filtering; this layer is purely UI.
 */
export class InlineSuggestions {
	private plugin: SmartMemoryPlugin;
	private engine: SuggestionEngine | null = null;

	constructor(plugin: SmartMemoryPlugin) {
		this.plugin = plugin;
	}

	start(): void {
		this.engine = new SuggestionEngine({
			// Lazy getter — resolves the current SearchService each query so
			// settings-triggered client reinits don't leave us with a stale ref
			getSearch: () => this.plugin.searchService,
			settings: this.plugin.settings,
			onSuggestions: (results, query) => this.render(results, query),
		});

		this.plugin.registerEvent(
			this.plugin.app.workspace.on('editor-change', (_editor, info) => {
				if (!this.plugin.settings.inlineSuggestionsEnabled) return;
				if (!this.plugin.searchService) return;

				const view = info as MarkdownView;
				if (!view?.editor) return;
				const source = view.file;
				if (source && isPathExcluded(source.path, this.plugin.settings, 'inline-suggestions')) {
					this.engine?.cancel();
					this.clearWidget();
					return;
				}
				const paragraph = currentParagraph(view);
				this.engine?.queryDebounced(paragraph, () =>
					!source || !isPathExcluded(source.path, this.plugin.settings, 'inline-suggestions'));
			})
		);

		// Clear widget when leaving the active leaf, or its note, to avoid stale floats
		this.plugin.register(this.plugin.noteDeleted.on(() => this.clearWidget()));
		const leave = () => {
			this.clearWidget();
			this.engine?.cancel();
		};
		this.plugin.registerEvent(this.plugin.app.workspace.on('active-leaf-change', leave));
		this.plugin.registerEvent(this.plugin.app.workspace.on('file-open', leave));
	}

	updateSettings(): void {
		this.engine?.updateSettings(this.plugin.settings);
		if (!this.plugin.settings.inlineSuggestionsEnabled) {
			this.clearWidget();
			this.engine?.cancel();
		}
	}

	/** The suggestions came from another workspace. */
	connectionChanged(): void {
		this.clearWidget();
		this.engine?.cancel();
	}

	stop(): void {
		this.clearWidget();
		this.engine?.cancel();
		this.engine = null;
	}

	private render(results: SearchResult[], _query: string): void {
		this.clearWidget();
		if (results.length === 0) return;

		const view = this.plugin.app.workspace.getActiveViewOfType(MarkdownView);
		const spot = openSpot(view);
		if (!view || !spot) return;

		// Filter out the current note's own memory
		const currentItemId = view.file ? noteMemoryId(this.plugin, view.file) : null;
		const filtered = results.filter(r => {
			const path = this.plugin.mappingStore.getFilePath(r.itemId);
			return r.itemId !== currentItemId && (!path || path !== view.file?.path) && (!path || !isPathExcluded(path, this.plugin.settings, 'suggestion-link-target'));
		}).slice(0, SHOWN);
		if (filtered.length === 0) return;

		const widget = view.containerEl.createDiv({ cls: WIDGET_CLASS });
		widget.createSpan({ cls: 'smartmemory-suggestion-label', text: 'Related: ' });

		filtered.forEach((result, idx) => {
			if (idx > 0) widget.createSpan({ text: ', ' });
			const filePath = this.plugin.mappingStore.getFilePath(result.itemId);
			const label = filePath ? filePath.replace(/\.md$/, '') : result.snippet.slice(0, 40);
			const link = widget.createEl('a', {
				cls: 'smartmemory-suggestion-link',
				text: `[[${label}]]`,
			});
			link.addEventListener('click', () => {
				const currentPath = this.plugin.mappingStore.getFilePath(result.itemId);
				if (!currentPath) return;
				if (isPathExcluded(currentPath, this.plugin.settings, 'suggestion-link-target', true)) return;
				if (isPathExcluded(spot.path, this.plugin.settings, 'suggestion-insert-link', true)) return;
				// The bar stays while the user works on, so the link goes to where the cursor is now.
				insertAtSpot(this.plugin.app, { ...spot, selections: null }, noteLink(this.plugin.app, currentPath, spot.path));
				this.clearWidget();
			});
		});

		const dismiss = widget.createEl('button', {
			cls: 'smartmemory-suggestion-dismiss',
			text: '×',
			attr: { 'aria-label': 'Dismiss suggestion' },
		});
		dismiss.addEventListener('click', () => this.clearWidget());
		// Widget already attached to view.containerEl via createDiv above
	}

	private clearWidget(): void {
		this.plugin.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (view instanceof MarkdownView) {
				view.containerEl.querySelectorAll('.' + WIDGET_CLASS).forEach(el => el.remove());
			}
		});
	}
}

function currentParagraph(view: MarkdownView): string {
	const editor = view.editor;
	const cursor = editor.getCursor();
	const lines = editor.getValue().split('\n');

	// Walk up to find the paragraph start (blank line or doc start)
	let start = cursor.line;
	while (start > 0 && lines[start - 1].trim() !== '') start--;
	let end = cursor.line;
	while (end < lines.length - 1 && lines[end + 1].trim() !== '') end++;

	return lines.slice(start, end + 1).join('\n').trim();
}
