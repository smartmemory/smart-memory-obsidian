/**
 * Which parts of a note are plain text, and so may be given a link.
 *
 * One reading for every writer: auto-link and "Insert link" both ask here. A
 * Markdown parser (micromark) reads the note, and only what it calls text counts.
 * Obsidian's own marks, which it does not know, are taken out after that. When a
 * mark is never closed, the rest counts as inside it: no link beats a wrong one.
 */
import { parse, postprocess, preprocess } from 'micromark';
import { gfmTable } from 'micromark-extension-gfm-table';

type Range = [start: number, end: number];

export interface NoteText {
	/** True when a found name at [start, end) may become a link. */
	isText(start: number, end: number): boolean;
	/** True when something may be typed at `pos` without breaking what is around it. */
	canInsertAt(pos: number): boolean;
	/** True when `pos` is in a table, where a plain | starts the next cell. */
	inTable(pos: number): boolean;
}

const HEADER = /^\uFEFF?---[ \t]*\r?\n(?:---|[\s\S]*?\r?\n---)[ \t]*(?:\r?\n|$)/;

/** 1 when the note begins with a byte order mark, which is not part of its text. */
export const markLength = (text: string): number => text.startsWith('\uFEFF') ? 1 : 0;

/** True when the note opens a YAML header and never closes it: someone may still be typing it. */
export function headerIsOpen(text: string): boolean {
	return /^\uFEFF?---[ \t]*(?:\r?\n|$)/.test(text) && !HEADER.test(text);
}

/** Where the note's own text starts: after the YAML header, at the end of the note when that is not finished. */
export function bodyStart(text: string): number {
	return HEADER.exec(text)?.[0].length ?? (headerIsOpen(text) ? text.length : markLength(text));
}

// ---------------------------------------------------------------------------
// What the parser's names mean
// ---------------------------------------------------------------------------

/** Text counts only when everything around it is one of these. A link is not. */
const AROUND_TEXT = new Set([
	'content', 'paragraph', 'blockQuote', 'listOrdered', 'listUnordered',
	'emphasis', 'emphasisText', 'strong', 'strongText',
	'table', 'tableHead', 'tableBody', 'tableRow', 'tableHeader', 'tableData', 'tableContent',
]);

/** No reading of marks goes on in these, so a %% or [ in them opens nothing. */
const OPAQUE = new Set(['codeFenced', 'codeIndented', 'codeText', 'htmlFlow', 'htmlText', 'definition']);

/** Nothing may be typed in these, nor at either end of them. */
const CLOSED_BLOCKS = new Set(['codeFenced', 'codeIndented', 'htmlFlow', 'definition', 'thematicBreak', 'setextHeadingLine', 'tableDelimiterRow']);

/** Nothing may be typed before the end of these. */
const LINE_STARTS = new Set(['listItemPrefix', 'blockQuotePrefix', 'atxHeadingSequence']);

/** Nothing may be typed inside these. */
const CLOSED_SPANS = new Set([
	'link', 'image', 'codeText', 'htmlText', 'autolink', 'characterEscape', 'characterReference',
	'emphasisSequence', 'strongSequence',
]);

// ---------------------------------------------------------------------------
// Reading a note
// ---------------------------------------------------------------------------

/** What was found in a note. Positions are those of the whole note. */
interface Found {
	text: Range[];
	opaque: Range[];
	/** Nothing may be typed strictly between the two ends. */
	spans: Range[];
	/** Nor at the ends of these. */
	blocks: Range[];
	tables: Range[];
}

let last: { text: string; read: NoteText } | null = null;

/** Reads a note. The last one is kept: a preview asks many times for the same text. */
export function readNoteText(text: string): NoteText {
	if (last?.text !== text) last = { text, read: read(text) };
	return last.read;
}

function read(text: string): NoteText {
	const body = bodyStart(text);
	const found = parseBody(text, body);
	const fences = looseFences(text, body);
	const visible = blank(text, [[0, body], ...found.opaque, ...fences]);
	const marks = [...obsidianMarks(visible), ...brackets(visible), ...htmlElements(blank(text, [[0, body], ...found.opaque.filter(r => text[r[0]] !== '<'), ...fences]))];

	const plain = without(merge(found.text), merge([[0, body], ...fences, ...marks]));
	const spans = merge([...found.spans, ...marks], false);
	const blocks = merge([...found.blocks, ...fences]);
	const tables = merge(found.tables);
	// Without a line break after it, the header would run on into what is typed.
	const runsOn = headerIsOpen(text) || (body > markLength(text) && !text.slice(0, body).endsWith('\n'));
	const closedTo = runsOn ? body : body - 1;
	return {
		isText: (start, end) => {
			const range = at(plain, start);
			// ! or \ before a link and [ around it change what the link means.
			return !!range && end <= range[1] && !/[!\\[]/.test(text.charAt(start - 1));
		},
		canInsertAt: (pos) => {
			if (pos <= closedTo) return false;
			const span = at(spans, pos);
			if (span && span[0] < pos) return false;
			return !at(blocks, pos) && !(pos > 0 && at(blocks, pos - 1)?.[1] === pos);
		},
		inTable: (pos) => !!at(tables, pos) || (pos > 0 && !!at(tables, pos - 1)),
	};
}

function parseBody(text: string, body: number): Found {
	const found: Found = { text: [], opaque: [], spans: [], blocks: [], tables: [] };
	const source = text.slice(body);
	// The parser drops a byte order mark without counting it.
	const base = body + (source.startsWith('\uFEFF') ? 1 : 0);
	const tokenizer = parse({ extensions: [gfmTable()] }).document();
	const events = postprocess(tokenizer.write.call(tokenizer, preprocess()(source, undefined, true)) as Parameters<typeof postprocess>[0]);
	const around: string[] = [];
	for (const [kind, token] of events) {
		if (kind === 'exit') {
			around.pop();
			continue;
		}
		const type: string = token.type;
		const range: Range = [base + token.start.offset, base + token.end.offset];
		if (type === 'data' && around.every(name => AROUND_TEXT.has(name))) found.text.push(range);
		if (OPAQUE.has(type)) found.opaque.push(range);
		if (CLOSED_SPANS.has(type)) found.spans.push(range);
		if (CLOSED_BLOCKS.has(type)) found.blocks.push(range);
		if (LINE_STARTS.has(type)) found.spans.push([range[0] - 1, range[1]]);
		if (type === 'table') found.tables.push(range);
		if (type === 'tableRow') found.blocks.push(...rowEnds(text, range));
		around.push(type);
	}
	return found;
}

/** Before the first | of a table row and after the last one, text would make a new cell. */
function rowEnds(text: string, [start, end]: Range): Range[] {
	const ends: Range[] = [];
	if (text[start] === '|') ends.push([start, start]);
	if (text[end - 1] === '|') ends.push([end, end]);
	return ends;
}

// ---------------------------------------------------------------------------
// What the parser does not know
// ---------------------------------------------------------------------------

const FENCE = /^(?:[ \t>]|[-+*][ \t]|\d+[.)][ \t])*(`{3,}|~{3,})(.*)$/;

/** Fences at any indent, as Obsidian's editor shows them. The parser takes some for indented code. */
function looseFences(text: string, body: number): Range[] {
	const fences: Range[] = [];
	let open: { mark: string; start: number } | null = null;
	let pos = body;
	for (const line of text.slice(body).split('\n')) {
		const [, mark, rest] = FENCE.exec(line.replace(/\r$/, '')) ?? [];
		if (mark && open) {
			if (mark.startsWith(open.mark) && rest.trim() === '') {
				fences.push([open.start, pos + line.length]);
				open = null;
			}
		} else if (mark && !(mark.startsWith('`') && rest.includes('`'))) {
			open = { mark, start: pos };
		}
		pos += line.length + 1;
	}
	if (open) fences.push([open.start, text.length]);
	return fences;
}

const OBSIDIAN_MARKS = [
	/%%[\s\S]*?(?:%%|$)/g, // comment
	/\$\$[\s\S]*?(?:\$\$|$)/g, // mathematics
	/\$(?:[^\s$]|[^\s$][^$\n]*[^\s$\\])\$(?!\d)/g,
	/<%[\s\S]*?(?:%>|$)/g, // templates
	/\{\{[^\n]*?(?:\}\}|\n|$)/g,
	/[a-z][a-z0-9+.-]{0,30}:\/\/\S+/gi, // addresses
	/www\.\S+/gi,
	/[^\s@]{1,100}@[^\s@]+/g,
	/(?:^|\s)#[^\s#]+/g, // tag
	/(?:^|\s)\^[\w-]+[ \t]*$/gm, // block name
];

function obsidianMarks(text: string): Range[] {
	const found: Range[] = [];
	for (const mark of OBSIDIAN_MARKS) {
		for (const m of matches(text, mark)) {
			// The space before a tag or a block name is not part of it.
			const lead = /^\s/.test(m[0]) ? 1 : 0;
			found.push([m.index + lead, m.index + m[0].length]);
		}
	}
	return found;
}

function matches(text: string, pattern: RegExp): RegExpExecArray[] {
	const all: RegExpExecArray[] = [];
	const search = new RegExp(pattern.source, pattern.flags);
	for (let m = search.exec(text); m; m = search.exec(text)) {
		all.push(m);
		if (m[0] === '') search.lastIndex++;
	}
	return all;
}

/** Everything in [ ], with the ( ) after it, link or not. An open [[ closes its line. */
function brackets(text: string): Range[] {
	const found: Range[] = [];
	let open: number[] = [];
	const lineEnd = (pos: number): number => (text.indexOf('\n', pos) + 1 || text.length + 1) - 1;
	const dropOpen = (): void => {
		for (const start of open) if (text[start + 1] === '[') found.push([start, lineEnd(start)]);
		open = [];
	};
	for (const { 0: mark, index } of matches(text, /[[\]]|\n[ \t>]*(?=\r?\n)/g)) {
		if (mark === '[') {
			open.push(index);
		} else if (mark !== ']') {
			dropOpen();
		} else {
			const start = open.pop();
			if (start === undefined) continue;
			const address = text[index + 1] === '(' ? text.indexOf(')', index) + 1 : 0;
			found.push([text[start - 1] === '!' ? start - 1 : start, address && address <= lineEnd(index) ? address : index + 1]);
		}
	}
	dropOpen();
	return found;
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** HTML elements with all that is in them. One that is not closed ends with its paragraph. */
function htmlElements(text: string): Range[] {
	const found: Range[] = [];
	const lower = text.toLowerCase();
	let open: { name: string; depth: number; start: number } | null = null;
	for (const m of matches(text, /<(\/?)([a-z][\w-]*)(?:\s[^<>]*)?(\/?)>|\n[ \t>]*(?=\r?\n)/gi)) {
		const name = m[2]?.toLowerCase();
		if (!name) {
			// Blank lines stand inside a closed element only.
			if (open && lower.indexOf(`</${open.name}`, m.index) < 0) {
				found.push([open.start, m.index]);
				open = null;
			}
		} else if (VOID_TAGS.has(name) || m[3]) {
			continue;
		} else if (!open) {
			if (!m[1]) open = { name, depth: 1, start: m.index };
		} else if (name === open.name) {
			open.depth += m[1] ? -1 : 1;
			if (open.depth > 0) continue;
			found.push([open.start, m.index + m[0].length]);
			open = null;
		}
	}
	if (open) found.push([open.start, text.length]);
	return found;
}

// ---------------------------------------------------------------------------
// Ranges
// ---------------------------------------------------------------------------

/** The text with the ranges blanked out, every position kept. */
function blank(text: string, ranges: Range[]): string {
	let out = '';
	let pos = 0;
	for (const [start, end] of merge(ranges)) {
		out += text.slice(pos, start) + text.slice(start, end).replace(/[^\r\n]/g, ' ');
		pos = end;
	}
	return out + text.slice(pos);
}

/** Sorted, none overlapping. Ranges that only touch become one, unless `join` is false. */
function merge(ranges: Range[], join = true): Range[] {
	const merged: Range[] = [];
	for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
		const before = merged[merged.length - 1];
		if (before && (join ? start <= before[1] : start < before[1])) before[1] = Math.max(before[1], end);
		else merged.push([start, end]);
	}
	return merged;
}

/** `ranges` minus `holes`, both sorted. */
function without(ranges: Range[], holes: Range[]): Range[] {
	const left: Range[] = [];
	let i = 0;
	for (const [start, end] of ranges) {
		let pos = start;
		while (i > 0 && holes[i - 1][1] > start) i--;
		for (; i < holes.length && holes[i][0] < end; i++) {
			if (holes[i][0] > pos) left.push([pos, holes[i][0]]);
			pos = Math.max(pos, holes[i][1]);
		}
		if (pos < end) left.push([pos, end]);
	}
	return left;
}

/** The range that `pos` is in: from its start up to, not at, its end. An empty range holds its start. */
function at(ranges: Range[], pos: number): Range | null {
	let low = 0;
	let high = ranges.length - 1;
	while (low <= high) {
		const mid = (low + high) >> 1;
		const [start, end] = ranges[mid];
		if (pos < start) high = mid - 1;
		else if (pos >= end && !(start === end && pos === start)) low = mid + 1;
		else return ranges[mid];
	}
	return null;
}
