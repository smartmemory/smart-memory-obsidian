import { describe, expect, it, vi } from 'vitest';
import SmartMemoryPlugin from '../src/main';
import { Connection } from '../src/connection';
import { PerIdCache } from '../src/services/per-id-cache';
import { Signal } from '../src/util/signal';
import { MappingStore } from '../src/bridge/mapping-store';
import { DEFAULT_SETTINGS } from '../src/types';

vi.mock('../src/views/onboarding-modal', () => ({ showFirstIngestTour: vi.fn() }));

function setup(list: () => Promise<{ total: number }>) {
	const statusBar = { setStatus: vi.fn(), setCount: vi.fn(), setLastSync: vi.fn() };
	const p: any = Object.assign(Object.create(SmartMemoryPlugin.prototype), {
		settings: { ...DEFAULT_SETTINGS },
		mappingStore: new MappingStore({ fileToMemory: {}, memoryToFile: {}, entityToFile: {}, contentHashes: {} }),
		app: {},
		client: { memories: { list: vi.fn(list) } },
		connection: new Connection(),
		noteChanged: new Signal(),
		panelCache: new PerIdCache(),
		graphRevision: 0,
		statusBar,
	});
	p.maybeStartIngestService();
	const emit = (event: unknown) => p.ingestService.onEvent(event);
	return { p, statusBar, emit };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('status bar after a sync', () => {
	it('a folder sync asks for the count once, at its end, and leaves "syncing"', async () => {
		const { p, statusBar, emit } = setup(async () => ({ total: 3 }));
		p.ingestService.batchInProgress = true;
		for (let i = 1; i <= 3; i++) {
			emit({ type: 'ingest-complete', path: `${i}.md`, itemId: `${i}` });
			emit({ type: 'batch-progress', processed: i, total: 3 });
			if (i < 3) expect(p.client.memories.list).not.toHaveBeenCalled();
		}
		await settle();
		expect(p.client.memories.list).toHaveBeenCalledTimes(1);
		expect(statusBar.setStatus.mock.calls.at(-1)).toEqual(['connected']);
		expect(statusBar.setCount).toHaveBeenLastCalledWith(3);
	});

	it('a single save updates the count', async () => {
		const { statusBar, emit } = setup(async () => ({ total: 8 }));
		emit({ type: 'ingest-complete', path: 'a.md', itemId: 'a' });
		await settle();
		expect(statusBar.setCount).toHaveBeenLastCalledWith(8);
	});

	it('an unreachable server at the end of a sync shows as disconnected, not as syncing', async () => {
		const { statusBar, emit } = setup(async () => { throw new Error('offline'); });
		emit({ type: 'batch-progress', processed: 1, total: 1 });
		await settle();
		expect(statusBar.setStatus.mock.calls.at(-1)).toEqual(['disconnected']);
	});

	it('an answer from an earlier connection is ignored', async () => {
		const { p, statusBar, emit } = setup(async () => ({ total: 8 }));
		emit({ type: 'ingest-complete', path: 'a.md', itemId: 'a' });
		p.connection.end();
		await settle();
		expect(statusBar.setCount).not.toHaveBeenCalled();
	});
});
