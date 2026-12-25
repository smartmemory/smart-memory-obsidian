#!/usr/bin/env node
/**
 * Refresh vendor/graph, the built copy of the shared graph package.
 *
 *   node scripts/vendor-graph.mjs <graph checkout>          rebuild the copy
 *   node scripts/vendor-graph.mjs <graph checkout> --check  exit 1 unless the
 *                                                           copy is what that checkout builds
 *
 * The checkout must be clean. Its commit goes into vendor/graph/SOURCE.json with
 * a hash of each file, which every production build checks (scripts/inputs.mjs).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import { GRAPH_DIR, sha256 } from './inputs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const parts = join(root, 'scripts/graph-copy');

/** Resolves the storage module and leaves out the decision-effects view, which the plugin never opens. */
const pluginParts = {
	name: 'plugin-parts',
	setup(build) {
		build.onResolve({ filter: /^graph-copy:host-storage$/ }, () => ({ path: 'host-storage', namespace: 'graph-copy' }));
		build.onLoad({ filter: /^host-storage$/, namespace: 'graph-copy' }, () => ({ contents: readFileSync(join(parts, 'host-storage.js'), 'utf8') }));
		build.onResolve({ filter: /\/effects\/DecisionEffects$/ }, () => ({ path: 'DecisionEffects', namespace: 'left-out' }));
		// The data files carry notes for their editors under "_" keys. Only the route table is read.
		build.onLoad({ filter: /\.json$/ }, ({ path }) => ({
			contents: JSON.stringify(JSON.parse(readFileSync(path, 'utf8')), (key, value) => (/^_(?!routes$)/.test(key) ? undefined : value)),
			loader: 'json',
		}));
		build.onLoad({ filter: /.*/, namespace: 'left-out' }, () => ({ contents: 'export default function DecisionEffects() { return null; }' }));
	},
};

function git(checkout, ...args) {
	return execFileSync('git', ['--no-optional-locks', '-C', checkout, ...args], { encoding: 'utf8' }).trim();
}

/** Drop whole-line comments (maintainer notes, paths), and prove that nothing else changed. */
async function withoutComments(text, loader) {
	const stripped = text
		.replace(/^[ \t]*\/\*(?! @__PURE__)[\s\S]*?\*\/[ \t]*\n/gm, '')
		.replace(loader === 'js' ? /^[ \t]*\/\/.*\n/gm : /$^/, '');
	const code = async (source) => (await esbuild.transform(source, { loader, minify: true, legalComments: 'none' })).code;
	if ((await code(stripped)) !== (await code(text))) throw new Error('removing the comments changed the code');
	return stripped;
}

/** Build the copy in memory: file name to text. */
export async function buildCopy(checkout) {
	if (git(checkout, 'status', '--porcelain', '--untracked-files=all')) throw new Error(`${checkout} has uncommitted changes`);
	const pkg = JSON.parse(readFileSync(join(checkout, 'package.json'), 'utf8'));
	const result = await esbuild.build({
		stdin: { contents: readFileSync(join(parts, 'entry.js'), 'utf8'), resolveDir: checkout, sourcefile: 'entry.js' },
		absWorkingDir: checkout,
		bundle: true,
		write: false,
		outdir: 'out',
		format: 'esm',
		target: 'es2022',
		jsx: 'automatic',
		charset: 'utf8',
		legalComments: 'none',
		external: ['react', 'react-dom', '@smartmemory/sdk-js', ...Object.keys(pkg.dependencies)],
		inject: ['graph-copy:host-storage'],
		plugins: [pluginParts],
	});
	const files = {};
	for (const file of result.outputFiles) {
		const loader = file.path.endsWith('.css') ? 'css' : 'js';
		files[`index.${loader}`] = await withoutComments(file.text, loader);
	}
	const source = {
		package: pkg.name,
		version: pkg.version,
		repository: 'https://github.com/smartmemory/smart-memory-graph',
		commit: git(checkout, 'rev-parse', 'HEAD'),
		files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, sha256(text)])),
	};
	return { ...files, 'SOURCE.json': JSON.stringify(source, null, '\t') + '\n' };
}

async function main([checkoutArg, flag]) {
	if (!checkoutArg) throw new Error('usage: node scripts/vendor-graph.mjs <graph checkout> [--check]');
	const files = await buildCopy(resolve(checkoutArg));
	const dir = join(root, GRAPH_DIR);
	if (flag === '--check') {
		const changed = Object.keys(files).filter((name) => readFileSync(join(dir, name), 'utf8') !== files[name]);
		if (changed.length) throw new Error(`${GRAPH_DIR} is not what this checkout builds: ${changed.join(', ')}`);
	} else {
		mkdirSync(dir, { recursive: true });
		for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
	}
	console.log(`[vendor-graph] ${JSON.parse(files['SOURCE.json']).commit} ${flag === '--check' ? 'matches' : 'written'}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	main(process.argv.slice(2)).catch((error) => {
		console.error(`[vendor-graph] ${error.message}`);
		process.exit(1);
	});
}
