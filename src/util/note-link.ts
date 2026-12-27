import { App, TFile } from 'obsidian';
import { usesMarkdownLinks } from './app-internals';

/**
 * What a link cannot hold. Obsidian writes such a link all the same, and it leads
 * to no note or to another one: [[C# plan]] means the heading "plan" in the note "C".
 */
const BREAKS_WIKILINK = /[#|]|\[\[|\]\]/;
const BREAKS_MARKDOWN_LINK = /[#%]/;

/** Why noteLink gives null. */
export const NO_LINK = 'The note is not in the vault any more, or its name has a character that breaks links (# | %).';

/**
 * The link to a note as Obsidian itself would write it, so the user's settings
 * "Use [[Wikilinks]]" and "New link format" apply. `text` is the text to show.
 * Null when the note is not in the vault or its name breaks the link: a link made
 * up here could lead elsewhere.
 */
export function noteLink(app: App, path: string, sourcePath: string, text?: string): string | null {
	const file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) return null;
	const link = app.fileManager.generateMarkdownLink(file, sourcePath, '', text);
	if (leadsNowhere(link, path)) return null;
	return link.replace(/^\[\[([^\]|]+)\|\1\]\]$/, '[[$1]]');
}

function leadsNowhere(link: string, path: string): boolean {
	const wikilink = link.startsWith('[[');
	const breaks = wikilink ? BREAKS_WIKILINK : BREAKS_MARKDOWN_LINK;
	const [name, ...folders] = path.split('/').reverse();
	// A folder only counts when it is in the link. Obsidian leaves it out when the name is enough.
	return breaks.test(name) || folders.some(f => breaks.test(f) && link.includes(`${wikilink ? f : f.replace(/ /g, '%20')}/`));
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
