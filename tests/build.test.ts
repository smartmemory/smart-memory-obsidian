// @vitest-environment node
// Real production builds of a copy of this repository, with nothing beside it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync, execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const repo = process.cwd();
const text = (...path: string[]) => readFileSync(join(...path), 'utf8');
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8' })
	.split('\0').filter((file) => file && existsSync(join(repo, file)));
let plugin: string;

function build() {
	const result = spawnSync(process.execPath, ['esbuild.config.mjs', 'production'], { cwd: plugin, encoding: 'utf8', timeout: 60_000 });
	return { status: result.status, output: result.stdout + result.stderr };
}

/** Change one file, build, put the file back. */
function buildWith(file: string, change: (path: string) => void) {
	const path = join(plugin, file);
	const before = readFileSync(path);
	writeFileSync(join(plugin, 'main.js'), '// an older bundle');
	change(path);
	try {
		return build();
	} finally {
		writeFileSync(path, before);
	}
}

beforeAll(() => {
	mkdirSync(join(repo, '.build'), { recursive: true });
	plugin = mkdtempSync(join(repo, '.build/test_build_'));
	for (const file of files) {
		mkdirSync(dirname(join(plugin, file)), { recursive: true });
		cpSync(join(repo, file), join(plugin, file));
	}
	symlinkSync(join(repo, 'node_modules'), join(plugin, 'node_modules'), 'dir');
});
afterAll(() => { if (plugin) rmSync(plugin, { recursive: true, force: true }); });

describe('production build', () => {
	it('names the SDK version and the graph commit in main.js and reproduces the committed styles.css', () => {
		const result = build();
		expect(result.status, result.output).toBe(0);
		const sdk = JSON.parse(text(repo, 'package.json')).dependencies['@smartmemory/sdk-js'];
		const graph = JSON.parse(text(repo, 'vendor/graph/SOURCE.json')).commit;
		expect(text(plugin, 'main.js').split('\n')[0]).toBe(`// SmartMemory SDK ${sdk}, graph ${graph}`);
		expect(text(plugin, 'styles.css')).toBe(text(repo, 'styles.css'));
		expect(text(plugin, 'styles.css')).toContain('.sm-decision-actions');
		expect(existsSync(join(plugin, 'main.css')), 'Obsidian never loads main.css').toBe(false);
	}, 60_000);

	it.each([
		['a graph copy changed by hand', 'vendor/graph/index.js', (path: string) => appendFileSync(path, '\n'), /vendor\/graph\/index\.js was changed by hand/],
		['another SDK version than the pinned one', 'package.json', (path: string) => writeFileSync(path, readFileSync(path, 'utf8').replace(/("@smartmemory\/sdk-js": ")[^"]+/, '$10.0.1')), /sdk-js .* is installed, package\.json pins 0\.0\.1/],
		['a version range', 'package.json', (path: string) => writeFileSync(path, readFileSync(path, 'utf8').replace(/("react": ")/, '$1^')), /react must be pinned/],
		['broken source', 'src/main.ts', (path: string) => appendFileSync(path, '\nexport const = 1;'), /Build failed/],
	])('refuses %s and leaves no main.js', (_name, file, change, message) => {
		const result = buildWith(file, change);
		expect(result.status, result.output).not.toBe(0);
		expect(result.output).toMatch(message);
		expect(existsSync(join(plugin, 'main.js'))).toBe(false);
	}, 60_000);
});

describe('what a clone brings', () => {
	it('needs no folder beside it', () => {
		const { dependencies, devDependencies } = JSON.parse(text(repo, 'package.json'));
		for (const [name, range] of Object.entries({ ...dependencies, ...devDependencies })) expect(range, name).toMatch(/^\d+\.\d+\.\d+$/);
	});

	it('carries no internal path or id in the graph copy', () => {
		for (const name of ['index.js', 'index.css', 'SOURCE.json', 'README.md']) {
			expect(text(repo, 'vendor/graph', name)).not.toMatch(/\/Users\/|\/home\/|\.worktrees|\b[A-Z]{3,}(-[A-Z0-9]+)+-\d+\b/);
		}
	});
});
