import { safeReason } from '../util/safe-reason';
import { App, Modal, TFile, Notice } from 'obsidian';
import type { LinkProposal } from '../bridge/wikilinks';
import { applyLinkInsertions, bodyStart, linkInPlace } from '../bridge/wikilinks';
import { edgeWorkspace, recordLinks } from '../bridge/link-edges';
import type { Connection } from '../connection';
import type SmartMemoryPlugin from '../main';
import { isPathExcluded } from '../util/exclusions';
import { NO_LINK, noteLink } from '../util/note-link';

export class AutolinkModal extends Modal {
	private file: TFile;
	private originalText: string;
	private proposals: LinkProposal[];
	private accepted: Set<LinkProposal>;
	/** The links on the screen. Only these are written. */
	private shown = new Map<LinkProposal, string>();
	private connection: Connection;
	private unlinkable: string[] = [];
	private stopWaiting: () => void = () => {};

	constructor(app: App, file: TFile, originalText: string, proposals: LinkProposal[], private plugin: SmartMemoryPlugin) {
		super(app);
		this.file = file;
		this.originalText = originalText;
		this.proposals = proposals;
		// Default: all selected
		this.accepted = new Set(proposals);
		this.connection = plugin.connection;
	}

	onOpen(): void {
		this.stopWaiting();
		this.stopWaiting = this.connection.onEnd(() => this.close());
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('smartmemory-autolink-modal');
		this.readLinks();

		contentEl.createEl('h2', {
			text: `Auto-link: ${this.proposals.length} proposed link${this.proposals.length === 1 ? '' : 's'}`,
		});
		if (this.unlinkable.length > 0) {
			contentEl.createEl('p', { cls: 'smartmemory-autolink-left-out', text: `Not linked: ${this.unlinkable.join(', ')}. ${NO_LINK}` });
		}

		if (this.proposals.length === 0) {
			contentEl.createDiv({ text: this.unlinkable.length > 0 ? 'There is no link to add.' : 'No new entity mentions found in this note.' });
			const closeBtn = contentEl.createEl('button', { text: 'Close' });
			closeBtn.addEventListener('click', () => this.close());
			return;
		}

		const list = contentEl.createDiv({ cls: 'smartmemory-autolink-list' });
		for (const p of this.proposals) this.renderProposal(list, p);

		const actions = contentEl.createDiv({ cls: 'smartmemory-autolink-actions' });

		const allBtn = actions.createEl('button', { text: 'Accept all' });
		allBtn.addEventListener('click', () => {
			this.accepted = new Set(this.proposals);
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
		this.stopWaiting();
		this.contentEl.empty();
	}

	/** Reads the links as they are now. What cannot be linked is not proposed, but named. */
	private readLinks(): void {
		this.shown.clear();
		for (const p of this.proposals) {
			const link = this.linkFor(p);
			if (link) this.shown.set(p, link);
			else if (!this.unlinkable.includes(p.target)) this.unlinkable.push(p.target);
		}
		this.proposals = this.proposals.filter(p => this.shown.has(p));
	}

	private renderProposal(container: HTMLElement, p: LinkProposal): void {
		const row = container.createDiv({ cls: 'smartmemory-autolink-row' });

		const checkbox = row.createEl('input', { type: 'checkbox' });
		checkbox.checked = this.accepted.has(p);
		checkbox.addEventListener('change', () => {
			if (checkbox.checked) this.accepted.add(p);
			else this.accepted.delete(p);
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
		preview.createSpan({ cls: 'smartmemory-autolink-target', text: this.shown.get(p) });
		preview.createSpan({ cls: 'smartmemory-autolink-context', text: after });
	}

	/** What the preview shows is what is written. */
	private linkFor(p: LinkProposal): string | null {
		const link = noteLink(this.app, p.target, this.file.path, p.matchedText);
		return link && linkInPlace(this.originalText, p.start, link);
	}

	private async applyAndClose(): Promise<void> {
		if (isPathExcluded(this.file.path, this.plugin.settings, 'autolink-apply', true)) {
			this.close();
			return;
		}
		let accepted = this.proposals.filter(p => this.accepted.has(p));
		if (accepted.length === 0) {
			this.close();
			return;
		}

		let keepOpen = false;
		let missing = '';
		try {
			const workspace = await edgeWorkspace(this.plugin);
			// Vault.process reads and writes in one step, so nothing can edit the
			// note between the check below and our write.
			let outcome: 'written' | 'changed' | 'excluded' | 'outdated' | 'ended' = 'written';
			await this.app.vault.process(this.file, (current) => {
				if (!this.connection.live) {
					outcome = 'ended';
					return current;
				}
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
				// A note that is gone, or another link setting, gives another link than the preview shows.
				if (accepted.some(p => this.linkFor(p) !== this.shown.get(p))) {
					outcome = 'outdated';
					return current;
				}
				const linked = applyLinkInsertions(current, accepted, p => this.shown.get(p)!);
				const recorded = recordLinks(this.plugin, workspace, linked, accepted.map(p => p.target));
				missing = recorded.missing;
				return recorded.text;
			});
			if ((outcome as string) === 'ended') {
				new Notice('SmartMemory: the connection changed. Nothing was written.');
				return;
			}
			if ((outcome as string) === 'changed') {
				new Notice('SmartMemory: note changed since auto-link preview. Aborted to prevent data loss.');
				return;
			}
			if ((outcome as string) === 'outdated') {
				new Notice('SmartMemory: a linked note or your link settings changed. Nothing was written. Check the new preview.');
				keepOpen = true;
				this.onOpen();
				return;
			}
			if ((outcome as string) === 'excluded') return;
			new Notice(`SmartMemory: inserted ${accepted.length} link${accepted.length === 1 ? '' : 's'}${missing && `. ${missing}`}`);
		} catch (err) {
			// Vault read/modify can fail (file deleted, permissions, sync lock).
			// Surface it rather than leaking an unhandled rejection.
			new Notice(`SmartMemory: auto-link failed: ${safeReason(err)}`);
		} finally {
			if (!keepOpen) this.close();
		}
	}
}
