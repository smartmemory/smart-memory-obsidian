/**
 * Entity mention detection and wikilink insertion.
 *
 * Hard rules (preserve user content):
 * - Never modify text inside fenced code blocks (```...```)
 * - Never modify text inside inline code (`...`)
 * - Never modify text inside YAML frontmatter (--- ... ---)
 * - Never modify text already inside [[wikilinks]]
 * - Never modify text inside markdown links [text](url)
 * - Never modify text inside bare URLs (http://, https://)
 * - Whole-word matches only (entity in middle of larger word doesn't match)
 */

export interface EntityCandidate {
	name: string;
	target: string; // vault path of the note to link to
}

export interface LinkProposal {
	entityName: string;
	matchedText: string;  // exact text in source (preserves casing)
	target: string;
	start: number;
	end: number;
}

export interface OkfTypedEdge {
	type: 'LINKS_TO';
	target: string;
}

/** Where the note's own text starts: after the YAML header, 0 when there is none. */
export function bodyStart(text: string): number {
	return text.match(/^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/)?.[0].length ?? 0;
}

/**
 * Compute regions of `text` that must NOT receive link insertions.
 * Returns sorted, non-overlapping [start, end) ranges.
 */
function findExcludedRegions(text: string): Array<[number, number]> {
	const regions: Array<[number, number]> = [];

	// YAML frontmatter at start of document: --- ... ---
	const body = bodyStart(text);
	if (body > 0) regions.push([0, body]);

	// Fenced code blocks (```...``` or ~~~...~~~)
	const fenceRe = /(^|\n)(```|~~~)[\s\S]*?\n\2/g;
	let match: RegExpExecArray | null;
	while ((match = fenceRe.exec(text)) !== null) {
		regions.push([match.index, match.index + match[0].length]);
	}

	// Inline code: `...` (single backtick spans, not crossing newlines)
	const inlineRe = /`[^`\n]+`/g;
	while ((match = inlineRe.exec(text)) !== null) {
		regions.push([match.index, match.index + match[0].length]);
	}

	// Existing [[wikilinks]]
	const wikilinkRe = /\[\[[^\]]+\]\]/g;
	while ((match = wikilinkRe.exec(text)) !== null) {
		regions.push([match.index, match.index + match[0].length]);
	}

	// Markdown links [text](url)
	const mdLinkRe = /\[[^\]]+\]\([^)]+\)/g;
	while ((match = mdLinkRe.exec(text)) !== null) {
		regions.push([match.index, match.index + match[0].length]);
	}

	// Bare URLs (http://..., https://...)
	const urlRe = /https?:\/\/\S+/g;
	while ((match = urlRe.exec(text)) !== null) {
		regions.push([match.index, match.index + match[0].length]);
	}

	regions.sort((a, b) => a[0] - b[0]);
	return mergeRegions(regions);
}

function mergeRegions(regions: Array<[number, number]>): Array<[number, number]> {
	if (regions.length === 0) return regions;
	const merged: Array<[number, number]> = [regions[0]];
	for (let i = 1; i < regions.length; i++) {
		const last = merged[merged.length - 1];
		const cur = regions[i];
		if (cur[0] <= last[1]) {
			last[1] = Math.max(last[1], cur[1]);
		} else {
			merged.push(cur);
		}
	}
	return merged;
}

function isInExcludedRegion(pos: number, regions: Array<[number, number]>): boolean {
	for (const [start, end] of regions) {
		if (pos >= start && pos < end) return true;
		if (start > pos) return false; // sorted — early exit
	}
	return false;
}

function escapeRegex(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the character just before `pos` belongs to a word. */
function startsInsideWord(text: string, pos: number): boolean {
	const before = Array.from(text.slice(Math.max(0, pos - 2), pos)).pop();
	return before !== undefined && /[\p{L}\p{N}_]/u.test(before);
}

export function findEntityMentions(
	text: string,
	candidates: EntityCandidate[],
): LinkProposal[] {
	if (!text || candidates.length === 0) return [];

	const excluded = findExcludedRegions(text);
	const proposals: LinkProposal[] = [];

	for (const candidate of candidates) {
		if (!candidate.name) continue;
		// \b doesn't work well with non-ASCII, so word boundaries are checked by
		// hand: after the name in the pattern, before it in startsInsideWord (a
		// lookbehind would break the plugin on iOS before 16.4).
		const re = new RegExp(`${escapeRegex(candidate.name)}(?![\\p{L}\\p{N}_])`, 'giu');
		let match: RegExpExecArray | null;
		while ((match = re.exec(text)) !== null) {
			if (startsInsideWord(text, match.index)) {
				// Try again one character on, as the pattern itself would.
				re.lastIndex = match.index + (text.codePointAt(match.index)! > 0xffff ? 2 : 1);
				continue;
			}
			if (isInExcludedRegion(match.index, excluded)) continue;
			proposals.push({
				entityName: candidate.name,
				matchedText: match[0],
				target: candidate.target,
				start: match.index,
				end: match.index + match[0].length,
			});
		}
	}

	proposals.sort((a, b) => a.start - b.start);
	return deconflict(proposals);
}

/**
 * Remove overlapping proposals. When two matches overlap (e.g. "New York"
 * and "York"), keep the longer one — it conveys more specific intent.
 * Proposals must be pre-sorted by start offset.
 */
function deconflict(sorted: LinkProposal[]): LinkProposal[] {
	const out: LinkProposal[] = [];
	for (const p of sorted) {
		const last = out[out.length - 1];
		if (last && p.start < last.end) {
			// Overlap — keep the longer match
			if ((p.end - p.start) > (last.end - last.start)) {
				out[out.length - 1] = p;
			}
			// else: drop the shorter overlapping proposal
			continue;
		}
		out.push(p);
	}
	return out;
}

const TABLE_DELIMITER = /^[ \t>]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t\r]*$/;

/** True when `pos` is in a row of a Markdown table, where a plain | starts the next cell. */
function isInTable(text: string, pos: number): boolean {
	const lines = text.split('\n');
	const row = text.slice(0, pos).split('\n').length - 1;
	const isDelimiter = (line: string | undefined): boolean => !!line?.includes('|') && TABLE_DELIMITER.test(line);
	if (isDelimiter(lines[row + 1])) return true;
	for (let i = row; i >= 0 && lines[i].trim() !== ''; i--) {
		if (isDelimiter(lines[i])) return true;
	}
	return false;
}

/** The link as it has to stand at `pos`: in a table the | of a wikilink is escaped. */
export function linkInPlace(text: string, pos: number, link: string): string {
	return link.includes('|') && isInTable(text, pos) ? link.replace(/\|/g, '\\|') : link;
}

/**
 * Apply accepted proposals back-to-front so earlier offsets remain valid.
 * `linkFor` gives the finished link for a proposal.
 */
export function applyLinkInsertions(
	text: string,
	proposals: LinkProposal[],
	linkFor: (proposal: LinkProposal) => string,
): string {
	let result = text;
	for (const p of [...proposals].sort((a, b) => b.start - a.start)) {
		result = result.slice(0, p.start) + linkFor(p) + result.slice(p.end);
	}
	return result;
}
