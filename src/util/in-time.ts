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
