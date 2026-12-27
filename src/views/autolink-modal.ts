import { App, Modal, TFile, Notice } from 'obsidian';
import type { LinkProposal } from '../bridge/wikilinks';
import { applyLinkInsertions, bodyStart, linkInPlace } from '../bridge/wikilinks';
import type SmartMemoryPlugin from '../main';
import { isPathExcluded } from '../util/exclusions';
import { noteLink } from '../util/note-link';

export class AutolinkModal extends Modal {
	private file: TFile;
	private originalText: string;
	private proposals: LinkProposal[];
	private accepted: Set<number> = new Set();

	constructor(app: App, file: TFile, originalText: string, proposals: LinkProposal[], private plugin: SmartMemoryPlugin) {
		super(app);
		this.file = file;
		this.originalText = originalText;
		this.proposals = proposals;
		// Default: all selected
		for (let i = 0; i < proposals.length; i++) this.accepted.add(i);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('smartmemory-autolink-modal');

		contentEl.createEl('h2', {
			text: `Auto-link: ${this.proposals.length} proposed link${this.proposals.length === 1 ? '' : 's'}`,
		});

		if (this.proposals.length === 0) {
			contentEl.createDiv({ text: 'No new entity mentions found in this note.' });
			const closeBtn = contentEl.createEl('button', { text: 'Close' });
			closeBtn.addEventListener('click', () => this.close());
			return;
		}

		const list = contentEl.createDiv({ cls: 'smartmemory-autolink-list' });
		this.proposals.forEach((p, i) => this.renderProposal(list, p, i));

		const actions = contentEl.createDiv({ cls: 'smartmemory-autolink-actions' });

		const allBtn = actions.createEl('button', { text: 'Accept all' });
		allBtn.addEventListener('click', () => {
			this.accepted = new Set(this.proposals.map((_, i) => i));
			// applyAndClose handles its own errors; void the promise so a
			// rejection never escapes the click handler unhandled.
			void this.applyAndClose();
		});

		const selectedBtn = actions.createEl('button', { text: 'Apply selected', cls: 'mod-cta' });
		selectedBtn.addEventListener('click', () => void this.applyAndClose());

		const cancelBtn = actions.createEl('button', { text: 'Cancel' });
		cancelBtn.addEventListener('click', () => this.close());
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private renderProposal(container: HTMLElement, p: LinkProposal, idx: number): void {
		const row = container.createDiv({ cls: 'smartmemory-autolink-row' });

		const checkbox = row.createEl('input', { type: 'checkbox' });
		checkbox.checked = true;
		checkbox.addEventListener('change', () => {
			if (checkbox.checked) this.accepted.add(idx);
			else this.accepted.delete(idx);
		});

		const preview = row.createDiv({ cls: 'smartmemory-autolink-preview' });

		// Only the note's own text around the match, never its header.
		const body = bodyStart(this.originalText);
		const from = Math.max(body, p.start - 30);
		const to = p.end + 30;
		const before = (from > body ? '…' : '') + this.originalText.slice(from, p.start);
		const after = this.originalText.slice(p.end, to) + (to < this.originalText.length ? '…' : '');

		preview.createSpan({ cls: 'smartmemory-autolink-context', text: before });
		preview.createSpan({ cls: 'smartmemory-autolink-match', text: p.matchedText });
		preview.createSpan({ cls: 'smartmemory-autolink-arrow', text: ' → ' });
		preview.createSpan({ cls: 'smartmemory-autolink-target', text: this.linkFor(p) });
		preview.createSpan({ cls: 'smartmemory-autolink-context', text: after });
	}

	/** What the preview shows is what is written. */
	private linkFor(p: LinkProposal): string {
		return linkInPlace(this.originalText, p.start, noteLink(this.app, p.target, this.file.path, p.matchedText));
	}

	private async applyAndClose(): Promise<void> {
		if (isPathExcluded(this.file.path, this.plugin.settings, 'autolink-apply', true)) {
			this.close();
			return;
		}
		let accepted = this.proposals.filter((_, i) => this.accepted.has(i));
		if (accepted.length === 0) {
			this.close();
			return;
		}

		try {
			// Vault.process reads and writes in one step, so nothing can edit the
			// note between the check below and our write.
			let outcome: 'written' | 'changed' | 'excluded' = 'written';
			await this.app.vault.process(this.file, (current) => {
				// Offsets in `accepted` are relative to `originalText`; if the file
				// was edited since the modal opened (auto-ingest re-enriching
				// frontmatter, user typing, sync, etc.), applying our patch would
				// clobber those edits.
				if (current !== this.originalText) {
					outcome = 'changed';
					return current;
				}
				// Check current settings, they can change while the preview is open.
				accepted = accepted.filter(p => !isPathExcluded(p.target, this.plugin.settings, 'autolink-target', true));
				if (accepted.length === 0 || isPathExcluded(this.file.path, this.plugin.settings, 'autolink-apply', true)) {
					outcome = 'excluded';
					return current;
				}
				return applyLinkInsertions(current, accepted, p => this.linkFor(p));
			});
			if ((outcome as string) === 'changed') {
				new Notice('SmartMemory: note changed since auto-link preview. Aborted to prevent data loss.');
				return;
			}
			if ((outcome as string) === 'excluded') return;
			new Notice(`SmartMemory: inserted ${accepted.length} link${accepted.length === 1 ? '' : 's'}`);
		} catch (err) {
			// Vault read/modify can fail (file deleted, permissions, sync lock).
			// Surface it rather than leaking an unhandled rejection.
			new Notice(`SmartMemory: auto-link failed — ${err instanceof Error ? err.message : String(err)}`);
		} finally {
			this.close();
		}
	}
}
