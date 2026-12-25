/**
 * global-setup.ts — DIST-OBSIDIAN-E2E-2 (Tier 2)
 *
 * Runs once before the Electron specs: builds the plugin and installs the
 * binaries into the fixture vault. Per-test runtime config (data.json + mock
 * port) is written by the launcher fixture, not here.
 *
 * On a Mac every test opens an Obsidian window on the user's screen, so there the
 * suite only starts when that is asked for. The normal way is run-linux.sh.
 */
import { installPlugin } from './install-plugin';

export default async function globalSetup() {
	if (process.platform === 'darwin' && process.env.E2E_WINDOWS_ON_MY_SCREEN !== '1') {
		throw new Error('This would open Obsidian windows on your screen. Run tests/e2e-electron/run-linux.sh instead, or set E2E_WINDOWS_ON_MY_SCREEN=1.');
	}
	const build = process.env.E2E_SKIP_BUILD !== '1';
	installPlugin({ build });
}
