/**
 * The two packages of our own that end up in main.js, and the proof that they
 * are the pinned ones: the SDK from npm (and every other bundled package) at the
 * exact version in package.json, and the graph copy in vendor/graph with the hashes in its SOURCE.json.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const GRAPH_DIR = 'vendor/graph';
export const SDK = '@smartmemory/sdk-js';

export function sha256(text) {
	return createHash('sha256').update(text).digest('hex');
}

/** Throws unless both inputs are the pinned ones. Returns what main.js is stamped with. */
export function checkInputs(root) {
	const json = (...path) => JSON.parse(readFileSync(join(root, ...path), 'utf8'));
	const { dependencies } = json('package.json');
	for (const [name, pinned] of Object.entries(dependencies)) {
		if (!/^\d+\.\d+\.\d+$/.test(pinned)) throw new Error(`${name} must be pinned to an exact version, got ${pinned}`);
		const installed = json('node_modules', name, 'package.json').version;
		if (installed !== pinned) throw new Error(`${name} ${installed} is installed, package.json pins ${pinned}: install again`);
	}

	const source = json(GRAPH_DIR, 'SOURCE.json');
	if (!/^[0-9a-f]{40}$/.test(source.commit)) throw new Error(`${GRAPH_DIR}/SOURCE.json names no commit`);
	for (const name of ['index.js', 'index.css']) {
		if (sha256(readFileSync(join(root, GRAPH_DIR, name), 'utf8')) !== source.files[name]) {
			throw new Error(`${GRAPH_DIR}/${name} was changed by hand: run node scripts/vendor-graph.mjs <graph checkout>`);
		}
	}
	return { sdk: dependencies[SDK], graph: source.commit, banner: `// SmartMemory SDK ${dependencies[SDK]}, graph ${source.commit}` };
}
