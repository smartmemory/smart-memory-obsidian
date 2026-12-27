import { logReason } from '../util/safe-reason';
import type { App, TFile } from 'obsidian';
import type { SmartMemorySettings } from '../types';
import { buildResource, parseResource } from './okf';
import { isPathExcluded } from '../util/exclusions';
import { onDisk } from '../util/in-time';
import { ensureResourceWorkspace } from './resource-workspace';

export interface EnrichmentData {
	id: string;
	memoryType?: string;
	entities?: Array<{ name: string; type?: string }>;
	relations?: RelationInput[];
}

type RelationInput = {
	type?: string;
	target?: string;
	properties?: Record<string, unknown>;
	subject?: string;
	predicate?: string;
	object?: string;
} | string;

/** A note's YAML as Obsidian hands it over: any key, any value. */
export type Frontmatter = Record<string, unknown>;

const LEGACY_KEYS = [
	'smartmemory_id',
	'smartmemory_type',
	'smartmemory_entities',
	'smartmemory_relations',
	'smartmemory_last_sync',
] as const;

/**
 * Write the OKF native envelope through Obsidian's YAML-preserving adapter.
 * Existing external keys and unknown SmartMemory extension keys are only
 * merged; they are never replaced wholesale.
 */
export async function writeSmartMemoryFrontmatter(
	app: App,
	file: TFile,
	data: EnrichmentData,
	settings: SmartMemorySettings,
	/** False once the connection `data.id` came from has ended. Its id must not get the new workspace's name. */
	isLive: () => boolean = () => true,
): Promise<{ ok: true } | { ok: false; error: Error }> {
	if (isPathExcluded(file.path, settings, 'frontmatter-write')) return { ok: true };
	let givenUp = false;
	try {
		// BUG-OBSIDIAN-LITE-SAVE-RECEIPT-1: Lite has no workspace id; its resources use the install's OKF namespace.
		const workspace = await ensureResourceWorkspace(settings);
		if (okfConformanceEnabled(settings) && !workspace) {
			throw new Error(settings.mode === 'lite'
				? 'SmartMemory Lite did not report its OKF namespace (/health okf_namespace); update SmartMemory Lite to write note ids'
				: 'SmartMemory resource workspace must be non-empty');
		}
		await onDisk(app.fileManager.processFrontMatter(file, (fm: Frontmatter) => {
			if (!isLive()) throw new Error('the connection changed, nothing was written');
			// By now a later save may have written a newer id.
			if (givenUp) throw new Error('the note was free too late, nothing was written');
			if (okfConformanceEnabled(settings)) dropForeign(fm, workspace);
			if (fm.smartmemory !== undefined && fm.smartmemory !== null && !isMapping(fm.smartmemory)) {
				console.warn('[smartmemory] Rejecting invalid OKF smartmemory extension: expected a mapping');
				throw new Error('OKF smartmemory extension must be a mapping');
			}
			migrateLegacyFrontmatter(fm, workspace);
			if (okfConformanceEnabled(settings)) {
				fm.resource = buildResource(workspace, data.id);
				fm.type = data.memoryType || (typeof fm.type === 'string' && fm.type) || 'semantic';
			}
			if (smartMemoryExtensionEnabled(settings)) {
				const extension = ensureExtension(fm);
				if (data.entities) extension.entities = data.entities.map(formatEntity);
				if (data.relations) mergeEdges(extension, data.relations.map(formatEdge));
			}
		}), 'the note could not be written');
		return { ok: true };
	} catch (err) {
		givenUp = true;
		console.warn(`[smartmemory] OKF frontmatter write rejected: ${logReason(err)}`);
		return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };
	}
}

/** The memory a note header names, in any workspace. A bare id of an old version has no workspace. */
export function headerMemory(fm: Frontmatter | undefined): { workspace: string | null; id: string } | null {
	for (const key of ['resource', 'smartmemory_id']) {
		const value = fm?.[key];
		if (typeof value !== 'string' || !value) continue;
		try {
			const [workspace, id] = parseResource(value);
			return { workspace, id };
		} catch {
			if (key === 'smartmemory_id') return { workspace: null, id: value };
			console.warn('[smartmemory] the resource of a note is not a SmartMemory address, looking for an older id');
		}
	}
	return null;
}

/** The item id in the note header, when it is one of this workspace. */
export function readSmartMemoryId(app: App, file: TFile, workspaceId: string): string | null {
	const named = headerMemory(app.metadataCache.getFileCache(file)?.frontmatter);
	if (!named) return null;
	if (named.workspace !== null && named.workspace !== workspaceId) {
		console.warn('[smartmemory] a note names a memory of another workspace, it counts as not saved here');
		return null;
	}
	if (named.workspace === null) console.warn('[smartmemory] a note has its memory id in the form of an old version');
	return named.id;
}

/** What a note brought along from another workspace does not belong to its memory in this one. */
function dropForeign(fm: Frontmatter, workspace: string): void {
	const from = headerMemory(fm)?.workspace;
	if (!from || from === workspace) return;
	for (const key of ['resource', 'smartmemory', 'smartmemory_id', 'smartmemory_entities', 'smartmemory_relations']) delete fm[key];
}

/**
 * Remove only the SmartMemory-owned identity/extension surfaces. Native OKF
 * type/tags/timestamp and every external producer key remain untouched.
 */
export async function clearSmartMemoryFrontmatter(
	app: App,
	file: TFile,
	settings: Pick<SmartMemorySettings, 'excludeFolders'>,
): Promise<{ ok: true } | { ok: false; error: Error }> {
	if (isPathExcluded(file.path, settings, 'purge-frontmatter-clear')) return { ok: true };
	try {
		await app.fileManager.processFrontMatter(file, (fm: Frontmatter) => {
			delete fm.resource;
			delete fm.smartmemory;
			for (const key of LEGACY_KEYS) delete fm[key];
		});
		return { ok: true };
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };
	}
}

/** Migrate legacy proprietary keys in-place without replacing nested extensions. */
export function migrateLegacyFrontmatter(fm: Frontmatter, workspace: string): boolean {
	const legacy = LEGACY_KEYS.filter(key => Object.prototype.hasOwnProperty.call(fm, key));
	if (legacy.length === 0) return false;
	console.warn(`[smartmemory] Migrating legacy OKF frontmatter keys: ${legacy.sort().join(', ')}`);

	const hadNoResource = fm.resource === undefined;
	let hasUsableResource = false;
	if (typeof fm.resource === 'string') {
		try {
			parseResource(fm.resource);
			hasUsableResource = true;
		} catch {
			// Warned below if a legacy id needs this unusable resource for recovery.
		}
	}

	if (!hasUsableResource && hadNoResource && typeof fm.smartmemory_id === 'string' && fm.smartmemory_id) {
		try {
			parseResource(fm.smartmemory_id);
			fm.resource = fm.smartmemory_id;
			hasUsableResource = true;
		} catch {
			if (workspace) {
				fm.resource = buildResource(workspace, fm.smartmemory_id);
				hasUsableResource = true;
			} else {
				console.warn('[smartmemory] Cannot migrate smartmemory_id to resource without a workspace id');
			}
		}
	}
	if (typeof fm.smartmemory_id === 'string' && fm.smartmemory_id && !hasUsableResource) {
		console.warn('[smartmemory] Legacy smartmemory_id retained: no usable OKF resource to migrate to');
	}
	if (fm.type === undefined && typeof fm.smartmemory_type === 'string') fm.type = fm.smartmemory_type;
	if (fm.smartmemory_relations !== undefined || fm.smartmemory_entities !== undefined) {
		const extension = ensureExtension(fm);
		if (fm.smartmemory_relations !== undefined && extension.edges === undefined) {
			extension.edges = fm.smartmemory_relations;
		}
		if (fm.smartmemory_entities !== undefined) {
			const preserved = extension.preserved === undefined ? {} : extension.preserved;
			if (!isMapping(preserved)) {
				console.warn('[smartmemory] Rejecting invalid OKF smartmemory.preserved: expected a mapping');
				throw new Error('OKF smartmemory.preserved must be a mapping');
			}
			if (preserved.legacy_entities === undefined) preserved.legacy_entities = fm.smartmemory_entities;
			extension.preserved = preserved;
		}
	}

	for (const key of LEGACY_KEYS) {
		if (key === 'smartmemory_id' && !hasUsableResource) continue;
		delete fm[key];
	}
	return true;
}

function okfConformanceEnabled(settings: SmartMemorySettings): boolean {
	return settings.okfConformance ?? settings.writeFrontmatterId ?? true;
}

export function smartMemoryExtensionEnabled(settings: SmartMemorySettings): boolean {
	return settings.writeSmartMemoryExtension ?? settings.writeFrontmatterEnrichment ?? false;
}

function ensureExtension(fm: Frontmatter): Frontmatter {
	if (fm.smartmemory === undefined || fm.smartmemory === null) fm.smartmemory = {};
	if (!isMapping(fm.smartmemory)) {
		console.warn('[smartmemory] Rejecting invalid OKF smartmemory extension: expected a mapping');
		throw new Error('OKF smartmemory extension must be a mapping');
	}
	return fm.smartmemory;
}

function mergeEdges(extension: Frontmatter, additions: Array<Record<string, unknown>>): void {
	if (extension.edges !== undefined && !Array.isArray(extension.edges)) {
		console.warn('[smartmemory] Rejecting invalid OKF smartmemory.edges: expected an array');
		throw new Error('OKF smartmemory.edges must be an array');
	}
	const edges: unknown[] = extension.edges === undefined ? [] : [...extension.edges as unknown[]];
	const seen = new Set(edges.map(edgeKey));
	for (const edge of additions) {
		const key = edgeKey(edge);
		if (seen.has(key)) continue;
		edges.push(edge);
		seen.add(key);
	}
	extension.edges = edges;
}

/** Two edges are the same when they have the same type and target. */
export function edgeKey(edge: unknown): string {
	const { type, target } = isMapping(edge) ? edge : {};
	return JSON.stringify([type, target]);
}

export function isMapping(value: unknown): value is Frontmatter {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatEntity(entity: { name: string; type?: string }): string {
	return entity.type ? `${entity.name} (${entity.type})` : entity.name;
}

function formatEdge(rel: RelationInput): Record<string, unknown> {
	if (typeof rel === 'string') return { type: 'RELATES_TO', target: rel };
	const type = rel.type || rel.predicate?.toUpperCase().replace(/[^A-Z0-9]+/g, '_') || 'RELATES_TO';
	const target = rel.target || rel.object || '';
	const edge: Record<string, unknown> = { type, target };
	const properties = { ...(rel.properties || {}) };
	if (rel.subject) properties.subject = rel.subject;
	if (Object.keys(properties).length > 0) edge.properties = properties;
	return edge;
}
