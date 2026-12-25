declare module '@smartmemory/sdk-js/core' {
	export interface SmartMemoryClientConfig {
		mode?: 'apiKey' | 'sso';
		apiKey?: string;
		apiBaseUrl: string;
		fetchFn?: typeof fetch;
		webAppUrl?: string;
		endpoints?: Record<string, string>;
		storage?: 'localStorage' | 'sessionStorage' | 'memory';
	}

	/** A memory as the server sends it. Fields differ by server version, so nearly all are optional. */
	export interface MemoryItem {
		item_id: string;
		content?: string | null;
		memory_type?: string;
		origin?: string | null;
		metadata?: { origin?: string } | null;
		score?: number | null;
		confidence?: number;
		revision?: number;
		entities?: MemoryEntity[] | null;
		relations?: MemoryRelation[] | null;
	}

	export interface MemoryEntity {
		name: string;
		type?: string;
		item_id?: string;
	}

	export type MemoryRelation = string | {
		type?: string;
		target?: string;
		properties?: Record<string, unknown>;
		subject?: string;
		predicate?: string;
		object?: string;
	};

	/** The other end of a graph edge. */
	export interface MemoryNeighbor extends MemoryItem {
		link_type?: string;
		direction?: string;
	}

	/** Newer servers wrap the results, older ones return the list itself. */
	export type SearchReply = MemoryItem[] | { items?: MemoryItem[]; results?: MemoryItem[] } | null;

	export interface MemoryAPI {
		list(params?: { limit?: number; offset?: number }): Promise<{ items: MemoryItem[]; total: number }>;
		get(itemId: string): Promise<MemoryItem | null>;
		delete(itemId: string): Promise<unknown>;
		ingest(content: string, params?: {
			profileName?: string | null;
			extractorName?: string;
			context?: Record<string, unknown>;
		}): Promise<unknown>;
		update(itemId: string, payload: Record<string, unknown>): Promise<unknown>;
		search(query: string, params?: {
			topK?: number;
			enableHybrid?: boolean;
			memoryType?: string | null;
			expertise?: boolean;
			cite?: boolean;
			decompose?: boolean;
			multiHop?: boolean;
			maxHops?: number;
			budgetMs?: number;
			semanticHops?: boolean;
			includeReference?: boolean;
			includeConsolidated?: boolean;
			consolidationFirst?: boolean;
		}): Promise<SearchReply>;
		// Match the runtime SDK (smart-memory-sdk-js MemoryAPI.js getNeighbors/
		// getLineage). Prior `neighbors`/`lineage` declarations were wishful and
		// caused LineagePanel to silently no-op in production since 0.2.6 —
		// caught by DIST-OBSIDIAN-E2E-1 harness backfill 2026-05-23.
		getNeighbors(itemId: string): Promise<{ neighbors: MemoryNeighbor[]; item_id: string }>;
		getLineage(itemId: string): Promise<{ lineage: MemoryItem[]; depth: number }>;
	}

	/**
	 * DecisionAPI shim (DIST-OBSIDIAN-PANELS-1 Phase 5,
	 * consumes CORE-DECISION-PROVENANCE-LOOKUP-1).
	 *
	 * The runtime SDK's `client.decisions.list(params)` accepts arbitrary
	 * params via `URLSearchParams` pass-through, so any new server query
	 * params are settable without a code change. We type only the ones we
	 * use; unrecognized keys are still accepted.
	 */
	export interface DecisionListParams {
		domain?: string;
		decision_type?: string;
		min_confidence?: number;
		limit?: number;
		/** Inverse-provenance filter (CORE-DECISION-PROVENANCE-LOOKUP-1). */
		provenance_memory_id?: string;
		[key: string]: unknown;
	}

	export interface DecisionListResponse {
		decisions: Array<{
			decision_id: string;
			content?: string;
			status?: string;
			decision_type?: string;
			confidence?: number;
			domain?: string;
			created_at?: string;
			[key: string]: unknown;
		}>;
		count: number;
	}

	export interface DecisionAPI {
		list(params?: DecisionListParams): Promise<DecisionListResponse>;
	}

	/** GET /auth/me: the team sits on the reply itself or on its user, by server version. */
	export interface CurrentUser {
		default_team_id?: string;
		user?: { default_team_id?: string };
	}

	export class SmartMemoryClient {
		constructor(config: SmartMemoryClientConfig);
		memories: MemoryAPI;
		authAPI: { getCurrentUser(): Promise<CurrentUser | null> };
		decisions: DecisionAPI;
		setTeamId(teamId: string): void;
		getTeamId(): string | null;
	}
}
