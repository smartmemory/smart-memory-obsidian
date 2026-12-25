/**
 * Read the SmartMemory 2.0 save receipt a `client.memories.ingest(...)` call
 * resolves to (smart-memory-docs docs/features/SM2-SAVE-1/save-receipt-contract.json).
 *
 * In the pinned `@smartmemory/sdk-js`, `ingest` resolves to a `SaveReceipt` whose
 * `item_id` delegates to `subject.item_id` and whose `revision` is a wire field.
 * The SDK itself throws on an unknown major, subject kind or state, so a
 * receipt that reaches this function is already a readable 1.x receipt.
 *
 * A receipt that names no item is a typed refusal. It is never read as success.
 */

export type SaveReceiptErrorCode = 'admission_error' | 'no_item_id';

export class SaveReceiptError extends Error {
	readonly code: SaveReceiptErrorCode;
	readonly runId?: string;
	readonly statusUrl?: string;
	constructor(code: SaveReceiptErrorCode, message: string, runId?: string, statusUrl?: string) {
		super(`${code}: ${message}${runId ? ` (run_id ${runId})` : ''}`);
		this.name = 'SaveReceiptError';
		this.code = code;
		this.runId = runId;
		this.statusUrl = statusUrl;
	}
}

export interface SavedItem {
	itemId: string;
	/** Item revision the receipt reports; absent when the receipt carries none. */
	revision?: number;
	runId?: string;
}

/** The receipt fields read here, each checked before use. */
interface WireReceipt {
	run_id?: unknown;
	item_id?: unknown;
	revision?: unknown;
	status_url?: string;
	subject?: { item_id?: unknown };
	result?: { revision?: unknown };
	admission_error?: { code?: string; message?: string };
}

export function readSaveReceipt(result: unknown, path: string): SavedItem {
	const r = result as WireReceipt | null | undefined;
	const runId = typeof r?.run_id === 'string' ? r.run_id : undefined;
	if (r?.admission_error) {
		const e = r.admission_error;
		console.warn('[smartmemory] save refused at admission; note not saved', path, e?.code);
		throw new SaveReceiptError('admission_error', `${e?.code}: ${e?.message}`, runId, r.status_url);
	}
	const itemId = r?.subject?.item_id ?? r?.item_id;
	if (typeof itemId !== 'string' || !itemId) {
		console.warn('[smartmemory] save receipt names no item_id; note not mapped', path, runId);
		throw new SaveReceiptError('no_item_id', 'the save receipt carries no item_id', runId, r?.status_url);
	}
	const rev = r?.revision ?? r?.result?.revision;
	return { itemId, revision: typeof rev === 'number' ? rev : undefined, runId };
}

/**
 * The receipt inside an SDK error, when the server stored the item and only its
 * processing failed. The SDK refuses the stage `failed`, but the item is there:
 * treating this as a failed save would leave the note without its item id.
 */
export function storedDespiteFailure(err: unknown): unknown {
	const { code, raw } = (err ?? {}) as { code?: unknown; raw?: { processing_stage?: unknown; subject?: { item_id?: unknown } } };
	const stored = code === 'unsupported_state' && raw?.processing_stage === 'failed' && raw.subject?.item_id;
	return stored ? raw : null;
}
