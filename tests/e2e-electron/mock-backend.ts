/**
 * mock-backend.ts — DIST-OBSIDIAN-E2E-2 (Tier 2)
 *
 * Minimal HTTP server standing in for the SmartMemory API. The ONLY network
 * dependency of the Tier 2 harness — no api.smartmemory.ai, no live stack.
 *
 * It is deliberately permissive: every request is logged, and unmatched paths
 * return a 200 with an empty-but-valid envelope so a launch never hangs on a
 * rejected fetch. Canned panel data is keyed off `provenance_memory_id` /
 * memory id so different active notes return different rows — which is what
 * makes the active-leaf-change refresh scenario observable.
 */
import { createServer, type ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';

export interface MockRequest {
	method: string;
	path: string;
	query: Record<string, string>;
	/** Parsed JSON body, when the request carried one. */
	body?: any;
}

/** One saved note, as the plugin sent it. */
export interface MockItem {
	item_id: string;
	content: string;
	memory_type: string;
	origin: string;
	source_path?: string;
	/** Entity names this item mentions (drives neighbors, backlinks and the graph). */
	entities: string[];
}

/** An answer a test puts in place of the normal one. */
export interface MockFault {
	status: number;
	type?: string;
	body?: string;
}

export interface MockBackend {
	/** Answers for one path, until the test takes them out again. */
	faults: Map<string, MockFault>;
	/** How long a search takes. */
	searchDelayMs: number;
	port: number;
	url: string;
	requests: MockRequest[];
	/** Everything saved so far, plus what the test seeded. */
	items: Map<string, MockItem>;
	close: () => Promise<void>;
}

// Canned data keyed by memory id. Distinct content per id so the refresh
// scenario can assert the panel actually changed when the active note changed.
const DECISIONS: Record<string, any[]> = {
	'mem-decisions-001': [
		{
			item_id: 'dec-001',
			content: 'Adopt FalkorDB as the primary graph backend for the memory store.',
			status: 'accepted',
			domain: 'architecture',
			confidence: 0.92,
			provenance_memory_id: 'mem-decisions-001',
		},
		{
			item_id: 'dec-002',
			content: 'Use jsdom for Tier 1 panel tests; real Electron for Tier 2.',
			status: 'accepted',
			domain: 'testing',
			confidence: 0.88,
			provenance_memory_id: 'mem-decisions-001',
		},
	],
	'mem-lineage-001': [
		{
			item_id: 'dec-100',
			content: 'Lineage-source decision: chunk conversations by explicit boundaries.',
			status: 'proposed',
			domain: 'pipeline',
			confidence: 0.71,
			provenance_memory_id: 'mem-lineage-001',
		},
	],
};

const LINEAGE: Record<string, any> = {
	'mem-lineage-001': {
		nodes: [
			{ item_id: 'mem-lineage-001', label: 'Lineage Source', kind: 'origin' },
			{ item_id: 'mem-derived-001', label: 'Derived semantic memory', kind: 'derived' },
		],
		edges: [{ source: 'mem-lineage-001', target: 'mem-derived-001', type: 'DERIVED_FROM' }],
	},
};

const NEIGHBORS: Record<string, any> = {
	'mem-decisions-001': {
		neighbors: [
			{ item_id: 'mem-super-001', direction: 'SUPERSEDED_BY', content: 'Newer fact supersedes this one.' },
		],
	},
};

const entityId = (name: string) => `ent-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

/** Both legs the service writes: note to entity and entity to note. */
function neighborsOf(id: string, items: Map<string, MockItem>): any[] {
	const item = items.get(id);
	if (item) {
		return item.entities.map((name) => ({
			item_id: entityId(name), content: name, memory_type: 'entity', link_type: 'CONTAINS_ENTITY',
		}));
	}
	return [...items.values()]
		.filter((i) => i.entities.some((name) => entityId(name) === id))
		.map((i) => ({ item_id: i.item_id, content: i.content, memory_type: i.memory_type, link_type: 'MENTIONED_IN' }));
}

function fullGraph(items: Map<string, MockItem>): any {
	const nodes: any[] = [];
	const edges: any[] = [];
	const seen = new Set<string>();
	for (const i of items.values()) {
		nodes.push({ item_id: i.item_id, content: i.content, memory_type: i.memory_type, origin: i.origin });
		for (const name of i.entities) {
			const id = entityId(name);
			if (!seen.has(id)) {
				seen.add(id);
				nodes.push({ item_id: id, content: name, name, node_category: 'entity', entity_type: 'concept' });
			}
			edges.push({ source_id: i.item_id, target_id: id, edge_type: 'CONTAINS_ENTITY' });
		}
	}
	return { nodes, edges, total: nodes.length };
}

function send(res: ServerResponse, status: number, body: unknown): void {
	res.writeHead(status, {
		'Content-Type': 'application/json',
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Headers': '*',
		'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
	});
	res.end(JSON.stringify(body));
}

// Pull a memory id out of a path like /memory/mem-lineage-001/lineage
function idFromPath(path: string): string {
	const m = path.match(/\/(mem-[a-z0-9-]+)(?:\/|$)/i);
	return m ? m[1] : '';
}

export function startMockBackend(
	{ log = false, items: seed = [] }: { log?: boolean; items?: MockItem[] } = {},
): Promise<MockBackend> {
	const requests: MockRequest[] = [];
	const items = new Map<string, MockItem>(seed.map((i) => [i.item_id, i]));
	const faults = new Map<string, MockFault>();
	const backend = { requests, items, faults, searchDelayMs: 0 };
	let saves = 0;

	const server = createServer(async (req, res) => {
		const chunks: Buffer[] = [];
		for await (const chunk of req) chunks.push(chunk as Buffer);
		let body: any;
		try {
			body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
		} catch {
			body = undefined;
		}
		const url = new URL(req.url ?? '/', 'http://127.0.0.1');
		const path = url.pathname;
		requests.push({ method: req.method ?? 'GET', path, query: Object.fromEntries(url.searchParams), body });
		if (log) console.log(`[mock-backend] ${req.method} ${req.url}`);

		if (req.method === 'OPTIONS') return send(res, 204, {});

		const fault = faults.get(path);
		if (fault) {
			res.writeHead(fault.status, { ...(fault.type ? { 'Content-Type': fault.type } : {}), 'Access-Control-Allow-Origin': '*' });
			res.end(fault.body ?? '');
			return;
		}

		// Health probe (unauthenticated) — keep the plugin in cloud mode.
		if (path.endsWith('/health')) {
			return send(res, 200, { status: 'ok', mode: 'cloud', service: 'mock-backend' });
		}

		// whoami / me — main.ts reads default_team_id off this.
		if (path.includes('whoami') || path.endsWith('/me') || path.includes('/auth/me')) {
			return send(res, 200, {
				user: { id: 'user-e2e', email: 'e2e@test.com', default_team_id: 'team-e2e' },
				default_team_id: 'team-e2e',
			});
		}

		// The working part: save, read, delete, list, search and graph over `items`.
		if (req.method === 'POST' && path === '/memory/ingest') {
			const context = body?.context ?? {};
			const id = `mem-saved-${++saves}`;
			items.set(id, {
				item_id: id,
				content: String(body?.content ?? ''),
				memory_type: 'semantic',
				origin: context.origin ?? 'unknown',
				source_path: context.source_path,
				// "Extraction": the wikilinks of the note.
				entities: [...String(body?.content ?? '').matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1]),
			});
			return send(res, 200, {
				schema_version: '1.1',
				subject: { kind: 'item_save', item_id: id },
				run_id: `run_${saves}`,
				status_url: `/memory/status/run_${saves}`,
				processing_stage: 'received',
				execution_state: 'queued',
				outcome: null,
				terminal: false,
				result_availability: 'pending',
				status_version: 1,
				revision: 1,
			});
		}
		if (path === '/memory/list') {
			const offset = Number(url.searchParams.get('offset') ?? 0);
			const limit = Number(url.searchParams.get('limit') ?? 50);
			return send(res, 200, { items: [...items.values()].slice(offset, offset + limit), total: items.size });
		}
		if (path === '/memory/search') {
			if (backend.searchDelayMs) await new Promise((r) => setTimeout(r, backend.searchDelayMs));
			const query = String(body?.query ?? '').toLowerCase();
			const hits = [...items.values()].filter((i) => i.content.toLowerCase().includes(query));
			return send(res, 200, { items: hits.slice(0, body?.top_k ?? 10).map((i, n) => ({ ...i, entities: null, score: 0.9 - n / 100 })) });
		}
		if (path === '/memory/graph/full') return send(res, 200, fullGraph(items));
		const known = path.match(/^\/memory\/([^/]+)(\/neighbors)?$/);
		if (known) {
			const id = decodeURIComponent(known[1]);
			if (known[2] && !NEIGHBORS[id]) return send(res, 200, { neighbors: neighborsOf(id, items) });
			if (!known[2] && items.has(id)) {
				if (req.method === 'DELETE') items.delete(id);
				return send(res, 200, { ...items.get(id), item_id: id, revision: 1, entities: null });
			}
			if (!known[2] && id.startsWith('mem-saved-')) return send(res, 404, { detail: 'not found' });
		}

		const memId =
			url.searchParams.get('provenance_memory_id') || url.searchParams.get('memory_id') || idFromPath(path);

		if (path.includes('decision')) {
			const items = DECISIONS[memId] || [];
			return send(res, 200, { items, decisions: items, total: items.length });
		}

		if (path.includes('lineage')) {
			return send(res, 200, LINEAGE[memId] || { nodes: [], edges: [] });
		}

		if (path.includes('neighbor') || path.includes('supersess')) {
			return send(res, 200, NEIGHBORS[memId] || { neighbors: [] });
		}

		// Permissive fallback — never hang a fetch.
		return send(res, 200, { items: [], neighbors: [], nodes: [], edges: [] });
	});

	return new Promise((resolve) => {
		server.listen(0, '127.0.0.1', () => {
			const { port } = server.address() as AddressInfo;
			resolve(Object.assign(backend, {
				port,
				url: `http://127.0.0.1:${port}`,
				close: () => new Promise<void>((r) => {
					server.close(() => r());
					server.closeAllConnections();
				}),
			}));
		});
	});
}
