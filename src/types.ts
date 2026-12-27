export type SmartMemoryMode = 'cloud' | 'lite';

export interface SmartMemorySettings {
	// Connection mode (DIST-OBSIDIAN-LITE-1)
	mode: SmartMemoryMode;

	// Auth
	apiKey: string;
	apiUrl: string;
	workspaceId: string;

	// Ingest
	autoIngestOnSave: boolean;
	autoIngestOnCreate: boolean;
	ingestDebounceMs: number;
	includeFolders: string[];
	excludeFolders: string[];

	// OKF frontmatter. Native conformance writes type/resource; the optional
	// extension adds SmartMemory-specific annotations and typed edges.
	okfConformance: boolean;
	writeSmartMemoryExtension: boolean;
	migratedOkfSettings: boolean;
	/** Deprecated persisted keys read only during settings migration. */
	writeFrontmatterId?: boolean;
	writeFrontmatterEnrichment?: boolean;
	migratedFrontmatterToggle?: boolean;

	// Suggestions
	inlineSuggestionsEnabled: boolean;
	suggestionConfidenceThreshold: number;
	suggestionFrequency: 'aggressive' | 'balanced' | 'minimal';

	// Contradiction detection
	contradictionBannerEnabled: boolean;
	contradictionSweepIntervalMin: number;

	// Graph
	graphDefaultHops: number;
	graphMaxNodes: number;

	// Onboarding
	hasCompletedOnboarding: boolean;
	hasSeenIngestTour: boolean;
}

export const DEFAULT_SETTINGS: SmartMemorySettings = {
	mode: 'cloud',
	apiKey: '',
	apiUrl: 'https://api.smartmemory.ai',
	workspaceId: '',

	// Seamless by default: edited and new notes flow into SmartMemory without
	// requiring a command. Users can disable in settings if they prefer
	// command-driven ingest.
	autoIngestOnSave: true,
	autoIngestOnCreate: true,
	ingestDebounceMs: 5000,
	includeFolders: ['**/*'],
	excludeFolders: ['templates/'],

	okfConformance: true,
	writeSmartMemoryExtension: false,
	migratedOkfSettings: false,

	inlineSuggestionsEnabled: false,
	suggestionConfidenceThreshold: 0.7,
	suggestionFrequency: 'balanced',

	contradictionBannerEnabled: true,
	contradictionSweepIntervalMin: 60,

	graphDefaultHops: 2,
	graphMaxNodes: 100,

	hasCompletedOnboarding: false,
	hasSeenIngestTour: false,
};

/** The defaults for one vault. Its config folder is excluded too, whatever the vault calls it. */
export function defaultSettings(configDir: string): SmartMemorySettings {
	return { ...DEFAULT_SETTINGS, excludeFolders: [...DEFAULT_SETTINGS.excludeFolders, `${configDir}/`] };
}

export type ConnectionStatus = 'connected' | 'disconnected' | 'syncing';

/** DIST-OBSIDIAN-LITE-1: daemon defaults for the local-only path. */
export const LITE_DAEMON_URL = 'http://127.0.0.1:9014';

/**
 * Settings text for the lite API URL field. `sm start` does not print the port
 * (smartmemory_app/cli.py start_cmd), `sm config` prints `daemon_port`.
 */
export const LITE_API_URL_DESC =
	'Local daemon endpoint. The stock default is http://127.0.0.1:9014. If your daemon runs on another port, run "sm config" and use the daemon_port it shows.';

export interface PluginData {
	settings: SmartMemorySettings;
	/** The notes of the workspace the settings name. */
	mappings: VaultMappings;
	/** Which workspace that is, and the lists of the others. Absent in data saved up to 2.0.11. */
	mappingsScope?: string;
	otherMappings?: Record<string, VaultMappings>;
}

export interface VaultMappings {
	fileToMemory: Record<string, string>;
	memoryToFile: Record<string, string>;
	entityToFile: Record<string, string>;
	contentHashes: Record<string, string>;
	/** file path -> item revision from the last save receipt (absent in older saved data). */
	revisions?: Record<string, number>;
	/** item id -> last path of a note the user deleted (absent in older saved data). */
	deleted?: Record<string, string>;
	/** item id of a deleted note -> notes that already carried that id then. They are copies, not the note. */
	copies?: Record<string, string[]>;
	/** item id -> true while an older item of an edited note waits for its removal, false once it is removed. */
	replaced?: Record<string, boolean>;
	/** file path -> text sent to Lite whose answer never came. */
	unanswered?: Record<string, string>;
	lastSyncTimestamp: string;
}

export const EMPTY_MAPPINGS: VaultMappings = {
	fileToMemory: {},
	memoryToFile: {},
	entityToFile: {},
	contentHashes: {},
	lastSyncTimestamp: '',
};
