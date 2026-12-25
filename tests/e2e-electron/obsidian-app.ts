/**
 * obsidian-app.ts — DIST-OBSIDIAN-E2E-2 (Tier 2)
 *
 * Playwright fixture that boots the REAL Obsidian Electron binary into the
 * committed fixture vault with the built plugin live, talking to a local mock
 * backend. This is the substrate the whole tier rests on; the spec assertions
 * are thin by comparison.
 *
 * Why not Playwright's `_electron.launch`?
 *   That attaches to the Electron MAIN process via the Node inspector
 *   (`--inspect`). Obsidian is a packaged app with the
 *   `EnableNodeCliInspectArguments` Electron fuse disabled, so `--inspect` is
 *   ignored and the launch never connects. Obsidian DOES expose the renderer
 *   CDP via `--remote-debugging-port`, so we spawn it ourselves and
 *   `chromium.connectOverCDP()` to that endpoint, driving the window as a
 *   normal Page. (Same approach the mature wdio-obsidian-service uses.)
 *
 * Which Obsidian: OBSIDIAN_BIN, else OBSIDIAN_VERSION, else `current` in
 * obsidian-versions.json, fetched and checked by fetch-obsidian.mjs. The version
 * is read back inside the running app and printed, never assumed.
 *
 * Boot mechanism (Obsidian has no --open-vault flag):
 *   1. Build + install plugin binaries into the fixture vault (global-setup),
 *      then copy the vault into the run folder: tests write notes, the committed
 *      vault stays as it is.
 *   2. Start the mock backend on an ephemeral port.
 *   3. Write data.json into the copy's plugin dir pointing apiUrl at the mock,
 *      with onboarding pre-completed and background ingest/sweeps disabled.
 *   4. Seed a fresh per-run <userData>/obsidian.json registering the fixture
 *      vault with open:true AND updateDisabled:true (pins the bundled app asar,
 *      so Obsidian doesn't hot-update + relaunch and sever the CDP connection).
 *   5. Spawn Obsidian with --remote-debugging-port=0, parse the DevTools ws
 *      endpoint from its output, and connectOverCDP to it.
 */
import { test as base, expect, chromium, type Browser, type Page } from '@playwright/test';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { startMockBackend, type MockBackend, type MockItem } from './mock-backend';

const FIXTURE_VAULT = resolve(__dirname, 'fixture-vault');
const RUNS_DIR = resolve(__dirname, '.obsidian-test-runs');
const VERSIONS = JSON.parse(readFileSync(resolve(__dirname, 'obsidian-versions.json'), 'utf8'));

/** The binary to run and, when we picked it by version, the version it must report. */
function resolveObsidian(): { binary: string; expected: string | null } {
	if (process.env.OBSIDIAN_BIN) return { binary: process.env.OBSIDIAN_BIN, expected: null };
	const expected = process.env.OBSIDIAN_VERSION || VERSIONS.current;
	if (process.platform !== 'darwin') {
		throw new Error(`Set OBSIDIAN_BIN to an Obsidian ${expected} binary: versions are fetched on macOS only`);
	}
	const binary = execFileSync(process.execPath, [resolve(__dirname, 'fetch-obsidian.mjs'), expected], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'inherit'],
	}).trim();
	return { binary, expected };
}

export interface ObsidianHarness {
	page: Page;
	/** Version the running app reports about itself. */
	appVersion: string;
	/** Absolute path of this run's copy of the vault. */
	vaultDir: string;
	consoleErrors: string[];
	mock: MockBackend;
	mockRequests: MockBackend['requests'];
	/** Open a vault note by path (e.g. "Decisions Source.md") via Obsidian's own API. */
	openNote(path: string): Promise<void>;
	/** Current text of a note, read through Obsidian. */
	readNote(path: string): Promise<string>;
	/** Run a plugin command by id (e.g. "open-decisions-panel"). */
	runCommand(id: string): Promise<void>;
	/** Path of the currently active markdown file, or null. */
	activeNotePath(): Promise<string | null>;
	/** Registered command ids (for palette-registration assertions). */
	commandIds(): Promise<string[]>;
	/** Start the app's window again, as "Reload app without saving" does, and wait for the plugin. */
	reload(): Promise<void>;
}

export interface ObsidianOptions {
	/** Merged over the quiet default settings in data.json. */
	pluginSettings: Record<string, unknown>;
	/** Merged into data.json's mappings (file path to item id). */
	mappings: Record<string, string>;
	/** Items the backend already holds. In an object: Playwright reads a bare two-item array as [value, options]. */
	backend: { items: MockItem[] };
	/** Changes the vault copy before the app starts. */
	prepareVault: (vaultDir: string) => void;
}

export const test = base.extend<{ obsidian: ObsidianHarness } & ObsidianOptions>({
	pluginSettings: [{}, { option: true }],
	mappings: [{}, { option: true }],
	backend: [{ items: [] }, { option: true }],
	prepareVault: [async ({}, use) => use(() => {}), { option: true }],

	obsidian: async ({ pluginSettings, mappings, backend, prepareVault }, use, testInfo) => {
		const { binary, expected } = resolveObsidian();
		const runDir = resolve(RUNS_DIR, `run-${testInfo.workerIndex}-${testInfo.testId}`);
		const userDataDir = resolve(runDir, 'userData');
		const vaultDir = resolve(runDir, 'fixture-vault');
		// Guarantee a genuinely fresh userData: testIds are deterministic, so a
		// failed prior run (whose teardown was skipped) could leave a downloaded
		// obsidian-<ver>.asar here — which makes Obsidian do a two-stage
		// installer->app relaunch that severs the CDP connection.
		rmSync(runDir, { recursive: true, force: true });
		mkdirSync(userDataDir, { recursive: true });
		cpSync(FIXTURE_VAULT, vaultDir, { recursive: true });
		prepareVault(vaultDir);

		// 1. Mock backend.
		const mock = await startMockBackend({
			log: !!process.env.E2E_VERBOSE,
			items: backend.items.map((i) => ({ ...i })),
		});

		// 2. Runtime plugin settings — point at the mock, skip onboarding, no bg noise.
		writeFileSync(
			resolve(vaultDir, '.obsidian', 'plugins', 'smartmemory', 'data.json'),
			JSON.stringify(
				{
					settings: {
						mode: 'cloud',
						apiKey: 'e2e-key',
						apiUrl: mock.url,
						workspaceId: 'team-e2e',
						autoIngestOnSave: false,
						autoIngestOnCreate: false,
						contradictionBannerEnabled: false,
						inlineSuggestionsEnabled: false,
						hasCompletedOnboarding: true,
						hasSeenIngestTour: true,
						...pluginSettings,
					},
					mappings: {
						fileToMemory: mappings,
						memoryToFile: Object.fromEntries(Object.entries(mappings).map(([file, id]) => [id, file])),
						entityToFile: {},
						contentHashes: {},
						lastSyncTimestamp: '',
					},
				},
				null,
				2,
			),
		);

		// 3. Seed the vault registry. updateDisabled pins the bundled app asar so
		// Obsidian won't hot-update + relaunch (which severs CDP).
		writeFileSync(
			resolve(userDataDir, 'obsidian.json'),
			JSON.stringify({
				updateDisabled: true,
				vaults: {
					e2efixturevault00: { path: vaultDir, ts: 1717545600000, open: true },
				},
			}),
		);

		// 4. Spawn Obsidian with the renderer CDP open. The mock keychain keeps the
		// app away from the user's real one.
		const args = [
			`--user-data-dir=${userDataDir}`,
			'--remote-debugging-port=0',
			'--disable-gpu',
			'--use-mock-keychain',
		];
		if (process.platform === 'linux') args.push('--no-sandbox');

		// detached so the child is its own process-group leader — lets teardown
		// kill the whole Electron process tree via process.kill(-pid).
		const proc = spawn(binary, args, {
			stdio: ['ignore', 'pipe', 'pipe'],
			detached: process.platform !== 'win32',
		});

		let browser: Browser | undefined;
		try {
			const wsEndpoint = await parseDevtoolsEndpoint(proc, 45_000);
			// noDefaults: the oldest version's Electron rejects Playwright's
			// download and focus overrides, and the tests need neither.
			browser = await chromium.connectOverCDP(wsEndpoint, { noDefaults: true });
			const page = await waitForVaultPage(browser, 45_000);

			// Console-error collection — wired to the renderer so the
			// "loads without console errors" assertion is real, not a no-op. The
			// first start is already under way here, `reload()` catches a whole one.
			const consoleErrors: string[] = [];
			page.on('console', (msg) => {
				if (msg.type() === 'error') consoleErrors.push(`${msg.text()} (${msg.location().url})`);
			});
			page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));

			// Wait for our plugin to finish loading before any test runs.
			await turnOnCommunityPlugins(page);
			await waitForPluginLoaded(page);

			const appVersion = await readAppVersion(page);
			console.log(`[obsidian-app] running Obsidian ${appVersion}`);
			testInfo.annotations.push({ type: 'obsidian', description: appVersion });
			if (expected && appVersion !== expected) {
				throw new Error(`asked for Obsidian ${expected}, the running app says ${appVersion}`);
			}

			const harness: ObsidianHarness = {
				page,
				appVersion,
				vaultDir,
				consoleErrors,
				mock,
				mockRequests: mock.requests,
				openNote: (path) =>
					page.evaluate(async (p) => {
						const a = (window as any).app;
						const file = a.vault.getAbstractFileByPath(p);
						if (!file) throw new Error(`fixture note not found: ${p}`);
						await a.workspace.getLeaf(false).openFile(file);
					}, path),
				readNote: (path) =>
					page.evaluate(async (p) => {
						const a = (window as any).app;
						return a.vault.read(a.vault.getAbstractFileByPath(p));
					}, path),
				runCommand: (id) =>
					page.evaluate((cmdId) => {
						// Obsidian namespaces command ids as `<pluginId>:<id>`.
						const full = cmdId.includes(':') ? cmdId : `smartmemory:${cmdId}`;
						return (window as any).app.commands.executeCommandById(full);
					}, id),
				activeNotePath: () =>
					page.evaluate(() => (window as any).app.workspace.getActiveFile()?.path ?? null),
				commandIds: () =>
					page.evaluate(() => Object.keys((window as any).app.commands.commands)),
				reload: async () => {
					await page.reload();
					await waitForPluginLoaded(page);
				},
			};

			await use(harness);
		} finally {
			// Teardown — disconnect CDP, then kill the Obsidian process tree.
			await browser?.close().catch(() => {});
			await stopApp(proc);
			await mock.close().catch(() => {});
			rmSync(runDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
		}
	},
});

/** The user agent of Obsidian's window carries `obsidian/<app version>`. */
async function readAppVersion(page: Page): Promise<string> {
	const agent = await page.evaluate(() => navigator.userAgent);
	const version = agent.match(/obsidian\/(\d+\.\d+\.\d+)/i)?.[1];
	if (!version) throw new Error(`no Obsidian version in the user agent: ${agent}`);
	return version;
}

/** Parse the "DevTools listening on ws://..." endpoint Obsidian prints when --remote-debugging-port is set. */
function parseDevtoolsEndpoint(proc: ChildProcess, timeoutMs: number): Promise<string> {
	return new Promise<string>((resolveEndpoint, reject) => {
		const timer = setTimeout(
			() => reject(new Error('Obsidian did not print a DevTools endpoint within timeout')),
			timeoutMs,
		);
		const scan = (buf: Buffer | string) => {
			const m = String(buf).match(/DevTools listening on (ws:\/\/\S+)/);
			if (m) {
				clearTimeout(timer);
				resolveEndpoint(m[1]);
			}
		};
		proc.stderr?.on('data', scan);
		proc.stdout?.on('data', scan);
		proc.on('exit', (code) => {
			clearTimeout(timer);
			reject(new Error(`Obsidian exited before exposing CDP (code ${code})`));
		});
	});
}

/** Find the connected page that actually hosts the vault workspace (not devtools/loader). */
async function waitForVaultPage(browser: Browser, timeoutMs: number): Promise<Page> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const pages = browser.contexts().flatMap((c) => c.pages());
		for (const p of pages) {
			const ready = await p
				.evaluate(() => !!document.querySelector('.workspace') && !!(window as any).app?.workspace)
				.catch(() => false);
			if (ready) return p;
		}
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error('Obsidian vault window did not appear within timeout (vault registry may not have been honored)');
}

/**
 * A vault this app has never seen opens with "Do you trust the author of this
 * vault?" and community plugins off. Answer it with the button a user clicks,
 * and close the plugin settings the app then opens.
 */
async function turnOnCommunityPlugins(page: Page): Promise<void> {
	await page.waitForFunction(() => (window as any).app?.workspace?.layoutReady === true, undefined, { timeout: 30_000 });
	if (await page.evaluate(() => (window as any).app.plugins.isEnabled())) return;
	const trust = page.locator('.mod-trust-folder');
	await trust.getByRole('button', { name: 'Trust author and enable plugins' }).click({ timeout: 15_000 });
	await trust.waitFor({ state: 'hidden', timeout: 5_000 });
	await page.waitForFunction(() => (window as any).app.plugins.isEnabled() && (window as any).app.plugins.plugins.smartmemory, undefined, { timeout: 15_000 });
	// The settings open a moment later, over the window in older versions and beside it in current ones.
	await page.waitForFunction(() => (window as any).app.setting.activeTab, undefined, { timeout: 3_000 }).catch(() => {});
	await page.evaluate(() => (window as any).app.setting.close());
	await page.locator('.modal-container').first().waitFor({ state: 'hidden', timeout: 5_000 });
	console.log('[obsidian-app] new vault: trusted the author and turned community plugins on');
}

/**
 * Wait until the smartmemory plugin has finished loading. Obsidian lists the
 * plugin before its async onload is done, so wait for the last command onload
 * registers, and for the layout, after which vault events are ours.
 */
async function waitForPluginLoaded(page: Page, timeoutMs = 30_000): Promise<void> {
	await page.waitForFunction(
		() => {
			const app = (window as any).app;
			return !!app?.plugins?.plugins?.smartmemory
				&& app.plugins.enabledPlugins?.has?.('smartmemory')
				&& !!app.commands?.commands?.['smartmemory:diagnose-loop']
				&& app.workspace?.layoutReady === true;
		},
		undefined,
		{ timeout: timeoutMs },
	).catch(async (err) => {
		const state = await page.evaluate(() => {
			const app = (window as any).app;
			return {
				listed: !!app?.plugins?.plugins?.smartmemory,
				known: Object.keys(app?.plugins?.manifests ?? {}),
				enabled: [...(app?.plugins?.enabledPlugins ?? [])],
				communityPluginsOn: app?.plugins?.isEnabled?.(),
				layoutReady: app?.workspace?.layoutReady,
				commands: Object.keys(app?.commands?.commands ?? {}).filter((id) => id.startsWith('smartmemory:')).length,
				dialogs: [...document.querySelectorAll('.modal, .notice')].map((el) => el.textContent?.slice(0, 300)),
			};
		}).catch((e) => `unreadable: ${e}`);
		throw new Error(`the plugin did not finish loading: ${JSON.stringify(state)}`, { cause: err });
	});
}

/** End the app and its helper processes, and wait until it is gone before its folder is removed. */
async function stopApp(proc: ChildProcess): Promise<void> {
	if (proc.exitCode !== null || proc.signalCode !== null) return;
	const gone = new Promise<void>((done) => proc.once('exit', () => done()));
	const kill = (signal: NodeJS.Signals) => {
		try {
			if (proc.pid && process.platform !== 'win32') process.kill(-proc.pid, signal);
			else proc.kill(signal);
		} catch {
			/* already gone */
		}
	};
	kill('SIGTERM');
	const timer = setTimeout(() => kill('SIGKILL'), 5_000);
	await gone;
	clearTimeout(timer);
}

export { expect };
