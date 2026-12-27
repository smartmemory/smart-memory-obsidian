/**
 * Waits for `work` at most `limitMs`, then fails with `late()`. The work itself
 * cannot be stopped, so what comes of it later is dropped.
 */
export function inTime<T>(work: Promise<T>, limitMs: number, late: () => Error): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = window.setTimeout(() => { reject(late()); }, limitMs);
		void work.then(resolve, reject).finally(() => { window.clearTimeout(timer); });
	});
}

/** Long for a disk, but a synced folder may fetch a file first. */
const DISK_LIMIT_MS = 60_000;

/** Waits for the vault or for the plugin's own data. `what` completes the sentence for the user. */
export function onDisk<T>(work: Promise<T>, what: string): Promise<T> {
	return inTime(work, DISK_LIMIT_MS, () => new Error(`${what} in time`));
}
