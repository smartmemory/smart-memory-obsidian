/** Accepted auto-links as typed edges in the note's header, for users with "Write SmartMemory OKF extension" on. */
import { logReason } from '../util/safe-reason';
import { TFile } from 'obsidian';
import type SmartMemoryPlugin from '../main';
import { type TypedEdge, withEdges } from './edge-mirror';
import { smartMemoryExtensionEnabled } from './frontmatter';
import { noteMemoryId } from './note-id';
import { buildResource } from './okf';
import { ensureResourceWorkspace } from './resource-workspace';

export interface RecordedLinks {
	text: string;
	/** What was not recorded and why, for the notice. Empty when all was, or nothing had to be. */
	missing: string;
}

/** The workspace the edges name, or '' when they are not wanted or it is not known. */
export async function edgeWorkspace(plugin: SmartMemoryPlugin): Promise<string> {
	if (!smartMemoryExtensionEnabled(plugin.settings)) return '';
	try {
		return await ensureResourceWorkspace(plugin.settings);
	} catch (err) {
		console.warn(`[smartmemory] No workspace for the links, they are not recorded in the note: ${logReason(err)}`);
		return '';
	}
}

/** Puts the links to `paths` in the header of `text`, which has them in its body already. */
export function recordLinks(plugin: SmartMemoryPlugin, workspace: string, text: string, paths: string[]): RecordedLinks {
	if (!smartMemoryExtensionEnabled(plugin.settings) || paths.length === 0) return { text, missing: '' };
	const edges: TypedEdge[] = [];
	const unknown: string[] = [];
	for (const path of new Set(paths)) {
		const file = plugin.app.vault.getAbstractFileByPath(path);
		const id = workspace && file instanceof TFile ? noteMemoryId(plugin, file) : null;
		if (id) edges.push({ type: 'LINKS_TO', target: buildResource(workspace, id) });
		else unknown.push(path);
	}
	const recorded = withEdges(text, edges);
	if (recorded === null) {
		console.warn('[smartmemory] The note header cannot take the links, they are only in the text');
		return { text, missing: 'Not recorded in the properties, because they cannot be read safely.' };
	}
	if (unknown.length === 0) return { text: recorded, missing: '' };
	console.warn(`[smartmemory] ${unknown.length} link(s) not recorded in the note header: no memory known for the target`);
	const reason = workspace ? 'not saved in SmartMemory yet' : 'the workspace is not known';
	return { text: recorded, missing: `Not recorded in the properties (${reason}): ${unknown.join(', ')}.` };
}
