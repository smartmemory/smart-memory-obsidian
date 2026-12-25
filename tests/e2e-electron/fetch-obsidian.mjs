#!/usr/bin/env node
/**
 * Fetch one Obsidian desktop version for the in-app tests (OBSIDIAN-PLUGIN-CURRENT-1).
 *
 *   node tests/e2e-electron/fetch-obsidian.mjs 1.16.2     prints the binary path
 *
 * Source: the release assets of github.com/obsidianmd/obsidian-releases, nothing
 * else. The file must match the SHA-256 pinned in obsidian-versions.json and the
 * app must carry Obsidian's own code signature. Kept in the test cache
 * (tests/e2e-electron/.obsidian-app-cache, or OBSIDIAN_APP_CACHE), never in
 * /Applications. macOS only: elsewhere set OBSIDIAN_BIN yourself.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERSIONS = JSON.parse(readFileSync(join(HERE, 'obsidian-versions.json'), 'utf8')).versions;
const CACHE = resolve(process.env.OBSIDIAN_APP_CACHE || join(HERE, '.obsidian-app-cache'));

async function sha256(file) {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(file)) hash.update(chunk);
	return hash.digest('hex');
}

const version = process.argv[2];
const pin = VERSIONS[version];
if (!pin) {
	console.error(`[fetch-obsidian] no pinned checksum for "${version}". Known: ${Object.keys(VERSIONS).join(', ')}`);
	process.exit(2);
}
if (process.platform !== 'darwin') {
	console.error('[fetch-obsidian] macOS only. Set OBSIDIAN_BIN to an Obsidian binary instead.');
	process.exit(2);
}

const app = join(CACHE, version, 'Obsidian.app');
const binary = join(app, 'Contents', 'MacOS', 'Obsidian');
if (!existsSync(binary)) {
	mkdirSync(CACHE, { recursive: true });
	const work = mkdtempSync(join(CACHE, `.fetch-${version}-`));
	const mount = join(work, 'mnt');
	let mounted = false;
	try {
		const dmg = join(work, pin.asset);
		const url = `https://github.com/obsidianmd/obsidian-releases/releases/download/v${version}/${pin.asset}`;
		console.error(`[fetch-obsidian] ${url}`);
		execFileSync('curl', ['-fsSL', '--retry', '3', '-o', dmg, url], { stdio: ['ignore', 'inherit', 'inherit'] });
		const got = await sha256(dmg);
		if (got !== pin.sha256) throw new Error(`checksum mismatch for ${pin.asset}: got ${got}, pinned ${pin.sha256}`);
		mkdirSync(mount);
		execFileSync('hdiutil', ['attach', '-nobrowse', '-readonly', '-quiet', '-mountpoint', mount, dmg]);
		mounted = true;
		const staged = join(work, 'out');
		mkdirSync(staged);
		execFileSync('ditto', [join(mount, 'Obsidian.app'), join(staged, 'Obsidian.app')]);
		execFileSync('codesign', ['--verify', '--strict', '-R', '=anchor apple generic and identifier "md.obsidian"', join(staged, 'Obsidian.app')], { stdio: 'inherit' });
		rmSync(join(CACHE, version), { recursive: true, force: true });
		renameSync(staged, join(CACHE, version));
	} finally {
		if (mounted) execFileSync('hdiutil', ['detach', '-quiet', '-force', mount]);
		rmSync(work, { recursive: true, force: true });
	}
}
console.log(binary);
