import { type App, type Editor, MarkdownView, Notice, type TFile } from 'obsidian';
import { readNoteText } from '../bridge/markdown-text';
import { linkInPlace } from '../bridge/wikilinks';
import { NO_LINK } from './note-link';

/** The note and the place in it that a list of results was opened for. */
export interface InsertSpot {
	view: MarkdownView;
	file: TFile;
	path: string;
	editor: Editor;
	mode: string;
	text: string;
	/** Null when the link may go wherever the cursor is by then. */
	selections: string | null;
}

/** Remembers where a link would go now. Null without an open note. */
export function openSpot(view: MarkdownView | null): InsertSpot | null {
	if (!view?.file) return null;
	const { file, editor } = view;
	return { view, file, path: file.path, editor, mode: view.getMode(), text: editor.getValue(), selections: selectionsOf(editor) };
}

/** True while the place is as it was: same note, editor, mode, text and selection. */
export function isSameSpot(app: App, spot: InsertSpot): boolean {
	const { view } = spot;
	return app.workspace.getActiveViewOfType(MarkdownView) === view
		&& view.file === spot.file && spot.file.path === spot.path && view.editor === spot.editor
		&& view.getMode() === spot.mode
		&& spot.editor.getValue() === spot.text
		&& (spot.selections === null || selectionsOf(spot.editor) === spot.selections);
}

/**
 * Puts a link where the results were opened for. When that place is not there any
 * more, or a link would break what is around it, nothing is written and the user
 * is told why. True when the link is in the note.
 */
export function insertAtSpot(app: App, spot: InsertSpot | null, link: string | null): boolean {
	const problem = !spot ? 'open a note first to insert links.'
		: !link ? `no link was inserted. ${NO_LINK}`
			: !isSameSpot(app, spot) ? 'the note or the cursor changed in the meantime. No link was inserted.'
				: spot.mode !== 'source' ? 'this note is in reading view. Switch to editing to insert a link.'
					: insertLink(spot.editor, link);
	if (problem) new Notice(`SmartMemory: ${problem}`);
	return !problem;
}

/**
 * Puts a link into the note without taking anything away: after the selected text,
 * which stays selected, or at the cursor. One edit, so one undo. Gives back why
 * when it cannot, and has changed nothing then.
 */
export function insertLink(editor: Editor, link: string): string | null {
	const selections = editor.listSelections();
	if (selections.length !== 1) return 'several places are selected. Select one place to insert a link.';
	const note = editor.getValue();
	const anchor = editor.posToOffset(selections[0].anchor);
	const head = editor.posToOffset(selections[0].head);
	const start = Math.min(anchor, head);
	const selected = note.slice(start, Math.max(anchor, head));
	// A selected line often ends with its line break: the link belongs before it.
	const text = selected.replace(/\s+$/, '');
	const at = start + (text || selected).length;
	if (!readNoteText(note).canInsertAt(at)) {
		return 'the cursor is in code, a link or another place where a link would break the note. Put it in the text.';
	}
	const written = spaceBefore(note, at, !!text) + linkInPlace(note, at, link) + (selected && /^[\p{L}\p{N}_]/u.test(note.slice(at)) ? ' ' : '');
	editor.replaceRange(written, editor.offsetToPos(at));
	// The edit moves everything after it, so the selection is set again: the text itself, without the link.
	const [from, to] = text ? [start, at] : [at + written.length, at + written.length];
	const [newAnchor, newHead] = anchor <= head ? [from, to] : [to, from];
	editor.setSelection(editor.offsetToPos(newAnchor), editor.offsetToPos(newHead));
	return null;
}

/** ! [ ] and \ change what a link right after them means, and an address or a tag would swallow it. */
function spaceBefore(note: string, at: number, afterText: boolean): string {
	const line = note.slice(note.lastIndexOf('\n', at - 1) + 1, at);
	return afterText || /(?:[!\\[\]]|:\/\/\S+|www\.\S+|(?:^|\s)#[^\s#]+)$/i.test(line) ? ' ' : '';
}

function selectionsOf(editor: Editor): string {
	return JSON.stringify(editor.listSelections().map(s => [editor.posToOffset(s.anchor), editor.posToOffset(s.head)]));
}
