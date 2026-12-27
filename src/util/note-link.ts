import { App, TFile } from 'obsidian';
import { usesMarkdownLinks } from './app-internals';

/**
 * The link to a note as Obsidian itself would write it, so the user's settings
 * "Use [[Wikilinks]]" and "New link format" apply. `text` is the text to show.
 * Null when the note is not in the vault: a link made up here could lead elsewhere.
 */
export function noteLink(app: App, path: string, sourcePath: string, text?: string): string | null {
	const file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) return null;
	return app.fileManager.generateMarkdownLink(file, sourcePath, '', text)
		.replace(/^\[\[([^\]|]+)\|\1\]\]$/, '[[$1]]');
}

/** A memory's title as a file name and as a link: none of the characters that mean something in either. */
export function titleAsName(title: string): string {
	return title.replace(/[\\/:*?"<>|#^[\]]/g, '-').trim() || 'Recalled memory';
}

/** A link to a note that does not exist yet. Obsidian makes the note when the user follows it. */
export function newNoteLink(app: App, name: string): string {
	if (!usesMarkdownLinks(app)) return `[[${name}]]`;
	return `[${name}](${encodeURI(name).replace(/[()]/g, c => (c === '(' ? '%28' : '%29'))}.md)`;
}
