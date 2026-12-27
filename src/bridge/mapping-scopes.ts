/**
 * Which note is which memory, kept apart per workspace. An id means nothing in
 * another workspace, so only the list of the connected one is ever read.
 */
import { EMPTY_MAPPINGS, type PluginData, type SmartMemorySettings } from '../types';
import { MappingStore } from './mapping-store';

export interface MappingHost {
	/** The list of the connected workspace. */
	mappingStore: MappingStore;
	mappingsScope: string;
	otherMappings: Map<string, MappingStore>;
}

type SavedMappings = Pick<PluginData, 'mappings' | 'mappingsScope' | 'otherMappings'>;

/** Without the API key: this is written to data.json, and a new key for the same workspace keeps the list. */
export function mappingScope(settings: Pick<SmartMemorySettings, 'mode' | 'apiUrl' | 'workspaceId'>): string {
	return JSON.stringify([settings.mode, settings.apiUrl, settings.workspaceId]);
}

/** Cloud before the workspace was found. The next connection may be another account. */
function unknownWorkspace(scope: string): boolean {
	const [mode, , workspaceId] = JSON.parse(scope) as string[];
	return mode !== 'lite' && !workspaceId;
}

/** Data saved before lists were kept apart has no scope, and belongs to the workspace of its settings. */
export function loadMappings(host: MappingHost, saved: Partial<SavedMappings> | null, scope: string): void {
	host.otherMappings = new Map();
	host.mappingsScope = saved?.mappingsScope ?? scope;
	host.mappingStore = new MappingStore(saved?.mappings ?? EMPTY_MAPPINGS);
	addMissing(host, saved?.otherMappings ?? {});
	switchMappings(host, scope);
}

/** Lists another device saved for workspaces that this one has no list for. */
export function adoptMappings(host: MappingHost, saved: Partial<SavedMappings>): void {
	addMissing(host, saved.otherMappings ?? {});
	if (saved.mappingsScope && saved.mappings) addMissing(host, { [saved.mappingsScope]: saved.mappings });
}

function addMissing(host: MappingHost, saved: NonNullable<SavedMappings['otherMappings']>): void {
	for (const [scope, mappings] of Object.entries(saved)) {
		if (scope === host.mappingsScope || host.otherMappings.has(scope)) continue;
		host.otherMappings.set(scope, new MappingStore(mappings));
	}
}

/** Puts the list of the old workspace away and takes the one of the new. */
export function switchMappings(host: MappingHost, scope: string): void {
	if (scope === host.mappingsScope) return;
	if (!unknownWorkspace(host.mappingsScope)) host.otherMappings.set(host.mappingsScope, host.mappingStore);
	else if (!host.mappingStore.isEmpty()) {
		console.warn('[smartmemory] notes saved before the workspace was known are not remembered after the switch');
	}
	host.mappingStore = host.otherMappings.get(scope) ?? new MappingStore(EMPTY_MAPPINGS);
	host.otherMappings.delete(scope);
	host.mappingsScope = scope;
}

/** The workspace of the same connection became known: its earlier list joins the current one. */
export function nameMappings(host: MappingHost, scope: string): void {
	if (scope === host.mappingsScope) return;
	const earlier = host.otherMappings.get(scope);
	if (earlier) host.mappingStore.addMissing(earlier);
	host.otherMappings.delete(scope);
	host.mappingsScope = scope;
}

/** A renamed or deleted note is that in every workspace. */
export function everyMappingStore(host: MappingHost): MappingStore[] {
	return [host.mappingStore, ...host.otherMappings.values()];
}

/** `mappings` stays the current list alone, as older versions read it. */
export function savedMappings(host: MappingHost): SavedMappings {
	const others: NonNullable<SavedMappings['otherMappings']> = {};
	for (const [scope, store] of host.otherMappings) {
		if (!store.isEmpty()) others[scope] = store.toJSON();
	}
	return { mappings: host.mappingStore.toJSON(), mappingsScope: host.mappingsScope, otherMappings: others };
}
