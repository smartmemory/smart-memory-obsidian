import { logReason, safeReason } from '../util/safe-reason';
import { Notice, TFile, TFolder } from 'obsidian';
import type SmartMemoryPlugin from '../main';
import { handleQuotaError } from '../util/quota-errors';
import { isPathExcluded } from '../util/exclusions';
import { isOutsideVault } from '../util/external-file';

const WHY_SKIPPED = {
	empty: 'note is empty',
	excluded: 'note is in an excluded folder',
	unmatched: 'the server does not have the memory of this note any more',
	deleted: 'the note was deleted',
	stopped: 'the connection changed before the note was finished',
};

export function registerIngestCommands(plugin: SmartMemoryPlugin): void {
	plugin.addCommand({
		id: 'ingest-current-note',
		name: 'Ingest current note',
		callback: async () => {
			const file = plugin.app.workspace.getActiveFile();
			if (!file) {
				new Notice('SmartMemory: no active note');
				return;
			}
			if (isOutsideVault(file)) return;
			if (!plugin.ingestService) {
				new Notice('SmartMemory: not connected');
				return;
			}
			try {
				if (isPathExcluded(file.path, plugin.settings, 'manual-ingest', true)) return;
				const result = await plugin.ingestService.ingestFile(file, { userInitiated: true });
				if (result.skipped) {
					new Notice(`SmartMemory: ${WHY_SKIPPED[result.skipped]}`);
					return;
				}
				new Notice('SmartMemory: ingested');
			} catch (err) {
				if (!handleQuotaError(plugin.app, err, { isLite: plugin.isLite })) {
					console.warn(`[smartmemory] ingest failed: ${logReason(err)}`);
					new Notice(`SmartMemory: ingest failed: ${safeReason(err)}`);
				}
			}
		},
	});

	plugin.addCommand({
		id: 'ingest-folder',
		name: 'Ingest folder of current note',
		callback: async () => {
			const file = plugin.app.workspace.getActiveFile();
			if (!file || !file.parent) {
				new Notice('SmartMemory: no folder selected');
				return;
			}
			if (!plugin.ingestService) {
				new Notice('SmartMemory: not connected');
				return;
			}
			const files = collectMarkdownFiles(file.parent);
			if (files.length === 0) {
				new Notice('SmartMemory: no markdown files in folder');
				return;
			}

			new Notice(`SmartMemory: ingesting ${files.length} notes...`);
			const { connection } = plugin;
			const result = await plugin.ingestService.ingestFolder(files);
			if (!connection.live) return; // a notice said that it was not finished (main.ts)
			new Notice(
				`SmartMemory: ${result.succeeded} ingested, ${result.failed} failed, ${result.skipped} skipped (empty or excluded)`
			);
		},
	});

	plugin.addCommand({
		id: 'enrich-current-note',
		name: 'Enrich current note',
		callback: async () => {
			const file = plugin.app.workspace.getActiveFile();
			if (!file) {
				new Notice('SmartMemory: no active note');
				return;
			}
			if (isOutsideVault(file)) return;
			if (!plugin.ingestService) {
				new Notice('SmartMemory: not connected');
				return;
			}
			if (isPathExcluded(file.path, plugin.settings, 'enrichment', true)) return;
			await plugin.ingestService.enrichFile(file);
		},
	});
}

function collectMarkdownFiles(folder: TFolder): TFile[] {
	const out: TFile[] = [];
	const visit = (f: TFolder) => {
		for (const child of f.children) {
			if (child instanceof TFile && child.extension === 'md') {
				out.push(child);
			} else if (child instanceof TFolder) {
				visit(child);
			}
		}
	};
	visit(folder);
	return out;
}
