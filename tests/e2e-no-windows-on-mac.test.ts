// The in-app suite opens an Obsidian window per test. On a Mac it must not start by accident.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./e2e-electron/install-plugin', () => ({ installPlugin: vi.fn() }));
import { installPlugin } from './e2e-electron/install-plugin';
import globalSetup from './e2e-electron/global-setup';

describe('in-app suite on a Mac', () => {
	const real = process.platform;
	const on = (platform: string) => Object.defineProperty(process, 'platform', { value: platform });
	afterEach(() => {
		on(real);
		vi.unstubAllEnvs();
		vi.clearAllMocks();
	});

	it('stops before anything starts and names the container script', async () => {
		on('darwin');
		vi.stubEnv('E2E_WINDOWS_ON_MY_SCREEN', '');
		await expect(globalSetup()).rejects.toThrow(/run-linux\.sh/);
		expect(installPlugin).not.toHaveBeenCalled();
	});

	it('runs on a Mac when that is asked for, and on Linux', async () => {
		on('darwin');
		vi.stubEnv('E2E_WINDOWS_ON_MY_SCREEN', '1');
		await globalSetup();
		on('linux');
		vi.stubEnv('E2E_WINDOWS_ON_MY_SCREEN', '');
		await globalSetup();
		expect(installPlugin).toHaveBeenCalledTimes(2);
	});
});
