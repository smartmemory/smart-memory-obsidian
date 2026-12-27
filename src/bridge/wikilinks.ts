/**
 * Finds the names of notes in a note and puts links in their place.
 *
 * What may be linked at all is decided in one place, bridge/markdown-text.ts.
 * Here only whole words count (a name inside a longer word is not a match).
 */
import { readNoteText } from './markdown-text';

export { bodyStart } from './markdown-text';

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

function escapeRegex(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the character just before `pos` belongs to a word. */
function startsInsideWord(text: string, pos: number): boolean {
	const before = Array.from(text.slice(Math.max(0, pos - 2), pos)).pop();
	return before !== undefined && /[\p{L}\p{N}\p{M}_]/u.test(before);
}

export function findEntityMentions(
	text: string,
	candidates: EntityCandidate[],
): LinkProposal[] {
	if (!text || candidates.length === 0) return [];

	const note = readNoteText(text);
	const proposals: LinkProposal[] = [];

	for (const candidate of candidates) {
		if (!candidate.name) continue;
		// \b doesn't work well with non-ASCII, so word boundaries are checked by
		// hand: after the name in the pattern, before it in startsInsideWord (a
		// lookbehind would break the plugin on iOS before 16.4).
		const re = new RegExp(`${escapeRegex(candidate.name)}(?![\\p{L}\\p{N}\\p{M}_])`, 'giu');
		let match: RegExpExecArray | null;
		while ((match = re.exec(text)) !== null) {
			if (startsInsideWord(text, match.index)) {
				// Try again one character on, as the pattern itself would.
				re.lastIndex = match.index + (text.codePointAt(match.index)! > 0xffff ? 2 : 1);
				continue;
			}
			if (!note.isText(match.index, match.index + match[0].length)) continue;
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

/** The link as it has to stand at `pos`: in a table the | of a wikilink is escaped. */
export function linkInPlace(text: string, pos: number, link: string): string {
	return link.includes('|') && readNoteText(text).inTable(pos) ? link.replace(/\|/g, '\\|') : link;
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
