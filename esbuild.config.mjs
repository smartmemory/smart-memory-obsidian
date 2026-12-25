import esbuild from 'esbuild';
import process from 'process';
import { readFileSync, writeFileSync, rmSync } from 'fs';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { checkInputs, GRAPH_DIR } from './scripts/inputs.mjs';

const prod = process.argv[2] === 'production';
// A failed release build must not leave an older main.js looking publishable.
if (prod) rmSync('main.js', { force: true });
// The SDK from npm and the graph copy must be the pinned ones.
const inputs = checkInputs(process.cwd());

// Inject the manifest version at build time so main.ts can reference
// __SMARTMEMORY_VERSION__ in code that runs during onload(). Without this
// define, surfaceLoadState() throws a ReferenceError and the plugin fails
// to load.
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));

// ─── CSS pipeline ────────────────────────────────────────────────────────────
// Tailwind scans the graph copy (tailwind.config.cjs `content`) and emits only
// the utilities it uses. They are scoped under .smartmemory-graph-view so the
// names don't leak into Obsidian's own UI. styles.css is: the plugin's own
// styles, the scoped utilities, then the graph's own stylesheet, whose class
// names are all prefixed.
const UTILITIES = '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n';

async function buildStyles() {
	const result = await postcss([
		tailwindcss({ config: './tailwind.config.cjs' }),
		autoprefixer(),
	]).process(UTILITIES, { from: undefined });

	// Flattened: Chromium below 120 (Obsidian 1.5) and older iOS drop native
	// nesting, and with it every utility, which left the graph pane 0 px high.
	const { code: scoped } = await esbuild.transform(`.smartmemory-graph-view {\n${result.css}\n}\n`, {
		loader: 'css',
		supported: { nesting: false },
	});

	const baseStyles = readFileSync('src/styles.base.css', 'utf8');
	const graphStyles = readFileSync(`${GRAPH_DIR}/index.css`, 'utf8');
	writeFileSync('styles.css', `${baseStyles}\n${scoped}${graphStyles}`);
	console.log(`[esbuild] Wrote styles.css (${(scoped.length / 1024).toFixed(1)} KB scoped utilities + ${(baseStyles.length / 1024).toFixed(1)} KB base)`);
}

// ─── JS bundle ───────────────────────────────────────────────────────────────
const options = {
	entryPoints: ['src/main.ts'],
	bundle: true,
	external: ['obsidian', 'electron', '@codemirror/autocomplete', '@codemirror/collab', '@codemirror/commands', '@codemirror/language', '@codemirror/lint', '@codemirror/search', '@codemirror/state', '@codemirror/view', '@lezer/common', '@lezer/highlight', '@lezer/lr'],
	format: 'cjs',
	target: 'es2018',
	logLevel: 'info',
	sourcemap: prod ? false : 'inline',
	treeShaking: true,
	outfile: 'main.js',
	minify: prod,
	jsx: 'automatic',
	banner: { js: inputs.banner },
	define: {
		__SMARTMEMORY_VERSION__: JSON.stringify(manifest.version),
		'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development'),
	},
};

await buildStyles();
if (prod) {
	await esbuild.build(options);
} else {
	await (await esbuild.context(options)).watch();
}
