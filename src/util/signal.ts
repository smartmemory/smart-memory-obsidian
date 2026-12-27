/** Tells whoever listens that something happened. */
export class Signal<T = void> {
	private listeners = new Set<(value: T) => void>();

	/** Returns how to stop listening. */
	on(fn: (value: T) => void): () => void {
		this.listeners.add(fn);
		return () => { this.listeners.delete(fn); };
	}

	emit(value: T): void {
		for (const fn of [...this.listeners]) fn(value);
	}
}
