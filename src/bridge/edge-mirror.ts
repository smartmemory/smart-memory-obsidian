/**
 * Records links in a note's header as typed edges (`smartmemory.edges`), next to
 * the links in its text. Works on the text, so it can go in the same write as the
 * links, and changes nothing in the header but the `smartmemory` block.
 */
import { type Document, isMap, isScalar, isSeq, Pair, parseDocument, type YAMLMap } from 'yaml';
import { bodyStart, headerIsOpen, markLength } from './markdown-text';
import { edgeKey } from './frontmatter';

/** The contract names the target by its resource: CORE-OKF-1/okf-envelope-contract.json, `edges`. */
export interface TypedEdge {
	type: string;
	target: string;
}

const BLOCK = 'smartmemory';

/** The text with the edges in its header, or null when the header cannot take them safely. */
export function withEdges(text: string, edges: TypedEdge[]): string | null {
	if (edges.length === 0) return text;
	if (headerIsOpen(text)) return null;
	const end = bodyStart(text);
	const mark = markLength(text);
	const eol = /^[^\n]*\r\n/.test(text) ? '\r\n' : '\n';
	if (end === mark) return text.slice(0, mark) + ['---', blockWith(edges), '---', ''].join('\n').replace(/\n/g, eol) + text.slice(mark);

	const from = text.indexOf('\n') + 1;
	const to = text.slice(0, end).search(/---[ \t]*\r?\n?$/);
	const header = text.slice(from, to);
	const changed = headerWithEdges(header, edges);
	if (changed === null || !saysTheSame(header, changed, edges)) return null;
	return text.slice(0, from) + changed.replace(/\r?\n/g, eol) + text.slice(to);
}

function headerWithEdges(header: string, edges: TypedEdge[]): string | null {
	const doc = parseDocument(header, { logLevel: 'error' });
	if (doc.errors.length > 0) return null;
	if (doc.contents === null) return header + blockWith(edges) + '\n';
	if (!isMap(doc.contents) || doc.contents.flow) return null;

	const pair = doc.contents.items.find(p => isScalar(p.key) && p.key.value === BLOCK) as Pair | undefined;
	if (!pair) {
		const known = legacyEdges(doc);
		return known && header.replace(/([^\n])$/, '$1\n') + blockWith(addEdges(known, edges)) + '\n';
	}
	const block = isScalar(pair.value) && pair.value.value === null ? doc.createNode({}) as YAMLMap : pair.value;
	if (!isMap(block) || !isScalar(pair.key) || !pair.key.range) return null;
	const list = block.get('edges');
	const known = list === undefined ? legacyEdges(doc) : list === null ? [] : isSeq(list) ? list.toJS(doc) as unknown[] : null;
	if (!known) return null;
	const merged = addEdges(known, edges);
	if (isSeq(list)) for (const edge of merged.slice(known.length)) list.add(doc.createNode(edge));
	else block.set('edges', doc.createNode(merged));

	const start = pair.key.range[0];
	const end = (pair.value as YAMLMap | null)?.range?.[1] ?? pair.key.range[1];
	const written = parseDocument('').createNode({}) as YAMLMap;
	written.items.push(new Pair(BLOCK, block));
	return header.slice(0, start) + stringified(written) + (/\s*$/.exec(header.slice(start, end))![0] || '') + header.slice(end);
}

/** The old list of a note that was never migrated. The migration keeps an existing list, so it goes in here. */
function legacyEdges(doc: Document): unknown[] | null {
	const old: unknown = (doc.toJS() as Record<string, unknown>)[BLOCK + '_relations'];
	return old === undefined || old === null ? [] : Array.isArray(old) ? old : null;
}

function addEdges(known: unknown[], edges: TypedEdge[]): unknown[] {
	const merged = [...known];
	const seen = new Set(known.map(edgeKey));
	for (const edge of edges) {
		if (!seen.has(edgeKey(edge))) merged.push(edge);
		seen.add(edgeKey(edge));
	}
	return merged;
}

function blockWith(edges: unknown[]): string {
	return stringified({ [BLOCK]: { edges } });
}

function stringified(value: unknown): string {
	const doc = parseDocument('');
	doc.contents = doc.createNode(value) as never;
	return doc.toString({ lineWidth: 0 }).replace(/\s+$/, '');
}

/** Everything the header said is still there, and the edges are. */
function saysTheSame(before: string, after: string, edges: TypedEdge[]): boolean {
	const doc = parseDocument(after, { logLevel: 'error' });
	if (doc.errors.length > 0) return false;
	const read = (source: Document): [string, Set<string>] => {
		const all = { ...(source.toJS() as Record<string, unknown> | null) };
		const { edges: list, ...block } = { ...(all[BLOCK] as Record<string, unknown> | null) };
		delete all[BLOCK];
		return [JSON.stringify([all, block]), new Set((Array.isArray(list) ? list as unknown[] : []).map(e => JSON.stringify(e)))];
	};
	const [oldRest, oldEdges] = read(parseDocument(before, { logLevel: 'error' }));
	const [newRest, newEdges] = read(doc);
	const keys = new Set([...newEdges].map(e => edgeKey(JSON.parse(e))));
	return oldRest === newRest && [...oldEdges].every(e => newEdges.has(e)) && edges.every(e => keys.has(edgeKey(e)));
}
