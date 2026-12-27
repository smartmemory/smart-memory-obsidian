/**
 * Per-key debouncer. A new call with the same key resets that key's timer;
 * different keys have independent timers.
 */
export class KeyedDebouncer<K> {
	private timers = new Map<K, number>();

	constructor(private delayMs: number) {}

	setDelay(ms: number): void {
		this.delayMs = ms;
	}

	schedule(key: K, fn: () => void): void {
		const existing = this.timers.get(key);
		if (existing !== undefined) window.clearTimeout(existing);
		const t = window.setTimeout(() => {
			this.timers.delete(key);
			fn();
		}, this.delayMs);
		this.timers.set(key, t);
	}

	cancel(key: K): void {
		const existing = this.timers.get(key);
		if (existing !== undefined) {
			window.clearTimeout(existing);
			this.timers.delete(key);
		}
	}

	get waiting(): number {
		return this.timers.size;
	}

	cancelAll(): void {
		for (const t of this.timers.values()) window.clearTimeout(t);
		this.timers.clear();
	}
}
