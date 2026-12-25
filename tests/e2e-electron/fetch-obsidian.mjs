#!/usr/bin/env node
/**
 * Fetch one Obsidian desktop version for the in-app tests (OBSIDIAN-PLUGIN-CURRENT-1).
 *
 *   node tests/e2e-electron/fetch-obsidian.mjs 1.16.2     prints the binary path
 *
 * Source: the release assets of github.com/obsidianmd/obsidian-releases, nothing
 * else. The file must match the SHA-256 pinned in obsidian-versions.json, and the
 * macOS app must carry Obsidian's own code signature. Kept in the test cache
 * (tests/e2e-electron/.obsidian-app-cache, or OBSIDIAN_APP_CACHE), never in
 * /Applications. macOS and Linux arm64 only: elsewhere set OBSIDIAN_BIN yourself.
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
if (!VERSIONS[version]) {
	console.error(`[fetch-obsidian] no pinned checksum for "${version}". Known: ${Object.keys(VERSIONS).join(', ')}`);
	process.exit(2);
}
const mac = process.platform === 'darwin';
const pin = VERSIONS[version][mac ? 'darwin' : `${process.platform}-${process.arch}`];
if (!pin) {
	console.error(`[fetch-obsidian] no ${process.platform} ${process.arch} build pinned. Set OBSIDIAN_BIN to an Obsidian binary instead.`);
	process.exit(2);
}

const binary = mac
	? join(CACHE, version, 'Obsidian.app', 'Contents', 'MacOS', 'Obsidian')
	: join(CACHE, version, 'obsidian');
if (!existsSync(binary)) {
	mkdirSync(CACHE, { recursive: true });
	const work = mkdtempSync(join(CACHE, `.fetch-${version}-`));
	const mount = join(work, 'mnt');
	let mounted = false;
	try {
		const download = join(work, pin.asset);
		const url = `https://github.com/obsidianmd/obsidian-releases/releases/download/v${version}/${pin.asset}`;
		console.error(`[fetch-obsidian] ${url}`);
		execFileSync('curl', ['-fsSL', '--retry', '3', '-o', download, url], { stdio: ['ignore', 'inherit', 'inherit'] });
		const got = await sha256(download);
		if (got !== pin.sha256) throw new Error(`checksum mismatch for ${pin.asset}: got ${got}, pinned ${pin.sha256}`);
		const staged = join(work, 'out');
		mkdirSync(staged);
		if (mac) {
			mkdirSync(mount);
			execFileSync('hdiutil', ['attach', '-nobrowse', '-readonly', '-quiet', '-mountpoint', mount, download]);
			mounted = true;
			execFileSync('ditto', [join(mount, 'Obsidian.app'), join(staged, 'Obsidian.app')]);
			execFileSync('codesign', ['--verify', '--strict', '-R', '=anchor apple generic and identifier "md.obsidian"', join(staged, 'Obsidian.app')], { stdio: 'inherit' });
		} else {
			execFileSync('tar', ['-xzf', download, '--strip-components=1', '-C', staged]);
		}
		rmSync(join(CACHE, version), { recursive: true, force: true });
		renameSync(staged, join(CACHE, version));
	} finally {
		if (mounted) execFileSync('hdiutil', ['detach', '-quiet', '-force', mount]);
		rmSync(work, { recursive: true, force: true });
	}
}
console.log(binary);
