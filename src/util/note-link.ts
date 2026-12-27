import { App, Editor, TFile } from 'obsidian';
import { linkInPlace } from '../bridge/wikilinks';
import { toWikilinkTarget } from './wikilink-path';

/**
 * The link to a note as Obsidian itself would write it, so the user's settings
 * "Use [[Wikilinks]]" and "New link format" apply. `text` is the text to show.
 */
export function noteLink(app: App, path: string, sourcePath: string, text?: string): string {
	const file = app.vault.getAbstractFileByPath(path);
	const link = file instanceof TFile
		? app.fileManager.generateMarkdownLink(file, sourcePath, '', text)
		// Not in the vault any more: a wikilink the user can still fill.
		: `[[${toWikilinkTarget(path)}${text ? `|${text}` : ''}]]`;
	return link.replace(/^\[\[([^\]|]+)\|\1\]\]$/, '[[$1]]');
}

/**
 * Put a link into the note without taking anything away: after the selected
 * text, which stays selected, or at the cursor. One edit, so one undo.
 */
export function insertLink(editor: Editor, link: string): void {
	const note = editor.getValue();
	if (!editor.somethingSelected()) {
		editor.replaceSelection(linkInPlace(note, editor.posToOffset(editor.getCursor()), link));
		return;
	}
	const selections = editor.listSelections();
	const start = editor.posToOffset(editor.getCursor('from'));
	const selected = editor.getSelection();
	// A selected line often ends with its line break: the link belongs before it.
	const text = selected.replace(/\s+$/, '');
	const offset = start + (text || selected).length;
	const end = editor.offsetToPos(offset);
	const gap = /^[\p{L}\p{N}_]/u.test(editor.getRange(end, editor.offsetToPos(offset + 2))) ? ' ' : '';
	editor.replaceRange(`${text ? ' ' : ''}${linkInPlace(note, offset, link)}${gap}`, end);
	editor.setSelections(selections);
}
