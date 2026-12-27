import { describe, it, expect } from 'vitest';
import {
	findEntityMentions,
	applyLinkInsertions,
	bodyStart,
	linkInPlace,
	LinkProposal,
} from '../src/bridge/wikilinks';

describe('findEntityMentions', () => {
	it('finds whole-word matches in prose', () => {
		const text = 'Isaac Asimov wrote the Foundation series.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
		expect(proposals[0].entityName).toBe('Isaac Asimov');
		expect(proposals[0].target).toBe('people/asimov.md');
	});

	it('is case-insensitive', () => {
		const text = 'isaac asimov wrote books.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
	});

	it('does not match partial words', () => {
		const text = 'The Asimovian style is unique.';
		const proposals = findEntityMentions(text, [
			{ name: 'Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(0);
	});

	it('skips mentions inside fenced code blocks', () => {
		const text = '```\nIsaac Asimov is a name in code\n```\nIsaac Asimov outside.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
		// Match must be in the prose part, not the code block
		expect(proposals[0].start).toBeGreaterThan(text.indexOf('```\n', 4));
	});

	it('skips mentions inside inline code', () => {
		const text = '`Isaac Asimov` is in code. But Isaac Asimov here is prose.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
	});

	it('skips mentions inside YAML frontmatter', () => {
		const text = '---\ntitle: Isaac Asimov\n---\n\nMain body about Isaac Asimov.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
		expect(proposals[0].start).toBeGreaterThan(text.indexOf('---', 4) + 3);
	});

	it('skips mentions already wrapped in [[wikilink]]', () => {
		const text = 'See [[Isaac Asimov]] for more. Isaac Asimov elsewhere.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
		expect(proposals[0].start).toBeGreaterThan(text.indexOf(']]'));
	});

	it('skips mentions inside markdown links [text](url)', () => {
		const text = 'See [Isaac Asimov](https://example.com). Isaac Asimov in prose.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		expect(proposals).toHaveLength(1);
	});

	it('skips bare URLs containing entity name', () => {
		const text = 'Visit https://example.com/Isaac-Asimov for more. Then Isaac Asimov.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'people/asimov.md' },
		]);
		// Hyphenated URL won't match whole word anyway, but if entity were "Asimov":
		const proposals2 = findEntityMentions(text, [
			{ name: 'example.com', target: 'sites/example.md' },
		]);
		// example.com appears in URL — should be skipped
		expect(proposals2).toHaveLength(0);
	});

	it('finds multiple distinct entity matches', () => {
		const text = 'Isaac Asimov wrote about Foundation. Foundation is a great work.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'asimov.md' },
			{ name: 'Foundation', target: 'foundation.md' },
		]);
		expect(proposals).toHaveLength(3); // 1 Asimov + 2 Foundation
	});

	it('returns proposals in document order', () => {
		const text = 'Foundation came first. Then Isaac Asimov.';
		const proposals = findEntityMentions(text, [
			{ name: 'Isaac Asimov', target: 'asimov.md' },
			{ name: 'Foundation', target: 'foundation.md' },
		]);
		expect(proposals[0].entityName).toBe('Foundation');
		expect(proposals[1].entityName).toBe('Isaac Asimov');
	});

	it('deconflicts overlapping matches: keeps the longer match', () => {
		const text = 'I live in New York City.';
		const proposals = findEntityMentions(text, [
			{ name: 'New York', target: 'newyork.md' },
			{ name: 'York', target: 'york.md' },
		]);
		expect(proposals).toHaveLength(1);
		expect(proposals[0].entityName).toBe('New York');
	});

	it('deconflicts when shorter match comes first in candidate list', () => {
		const text = 'The Empire State Building stands tall.';
		const proposals = findEntityMentions(text, [
			{ name: 'State', target: 'state.md' },
			{ name: 'Empire State Building', target: 'esb.md' },
		]);
		expect(proposals).toHaveLength(1);
		expect(proposals[0].entityName).toBe('Empire State Building');
	});

	it('handles empty entity list', () => {
		expect(findEntityMentions('any text', [])).toEqual([]);
	});

	it('handles empty text', () => {
		expect(findEntityMentions('', [{ name: 'x', target: 'x.md' }])).toEqual([]);
	});
});

describe('findEntityMentions word starts', () => {
	const starts = (text: string, name: string) =>
		findEntityMentions(text, [{ name, target: 'T.md' }]).map((p) => p.start);

	it('skips a name inside a word and finds the next one', () => {
		expect(starts('bobcat cat_cat cat', 'cat')).toEqual([15]);
		expect(starts('École cole', 'cole')).toEqual([6]);
	});

	it('finds a match that starts inside a skipped one', () => {
		// "a a" at 1 starts inside the word "xa"; the one at 3 does not.
		expect(starts('xa a a', 'a a')).toEqual([3]);
	});

	it('reads letters outside the basic plane as letters', () => {
		// U+20000 is one letter made of two UTF-16 units.
		expect(starts('\u{20000}cat cat', 'cat')).toEqual([6]);
		expect(starts('x\u{20000} \u{20000}', '\u{20000}')).toEqual([4]);
	});
});

describe('bodyStart', () => {
	it.each([
		['no header', 'Text\n---\nmore', ''],
		['a header', '---\na: 1\n---\nText', '---\na: 1\n---\n'],
		['Windows line ends', '---\r\na: 1\r\n---\r\nText', '---\r\na: 1\r\n---\r\n'],
		['an empty header', '---\n---\nText', '---\n---\n'],
		['spaces after the marks', '--- \na: 1\n---  \nText', '--- \na: 1\n---  \n'],
		['a longer rule inside', '---\na: 1\n----\nb: 2\n---\nText', '---\na: 1\n----\nb: 2\n---\n'],
		['a header that never ends', '---\na: 1\nText\n', '---\na: 1\nText\n'],
		['a header behind a byte order mark', '\uFEFF---\na: 1\n---\nText', '\uFEFF---\na: 1\n---\n'],
		['a byte order mark and no header', '\uFEFFText', '\uFEFF'],
	])('%s', (_name, text, header) => {
		expect(bodyStart(text)).toBe(header.length);
	});

	it('proposes no link inside a header with Windows line ends', () => {
		const text = '---\r\ntitle: Ada Lovelace\r\n---\r\nAda Lovelace wrote.';
		const found = findEntityMentions(text, [{ name: 'Ada Lovelace', target: 'Ada.md' }]);
		expect(found.map(p => p.start)).toEqual([text.lastIndexOf('Ada')]);
	});
});

describe('applyLinkInsertions', () => {
	const at = (text: string, word: string): LinkProposal => (
		{ entityName: word, matchedText: word, target: `${word}.md`, start: text.indexOf(word), end: text.indexOf(word) + word.length }
	);

	it('puts every link in its place', () => {
		const text = 'A wrote about B.';
		expect(applyLinkInsertions(text, [at(text, 'A'), at(text, 'B')], p => `[[${p.matchedText}]]`))
			.toBe('[[A]] wrote about [[B]].');
	});

	it('returns unchanged text when no proposals are accepted', () => {
		expect(applyLinkInsertions('abc', [], () => 'x')).toBe('abc');
	});
});

describe('linkInPlace', () => {
	const table = 'Intro a | b\n\n| Who | What |\n| --- | :-: |\n| Ada | code |\n\nAfter Ada | x';
	it.each([
		['before the table', table.indexOf('Intro'), false],
		['the head row', table.indexOf('Who'), true],
		['a body row', table.indexOf('| Ada') + 2, true],
		['after the table', table.lastIndexOf('Ada'), false],
	])('escapes the bar of a wikilink only in a table: %s', (_name, pos, escaped) => {
		expect(linkInPlace(table, pos, '[[Ada Lovelace|Ada]]')).toBe(escaped ? '[[Ada Lovelace\\|Ada]]' : '[[Ada Lovelace|Ada]]');
	});

	it('does not take a rule or a heading underline for a table', () => {
		expect(linkInPlace('Ada\n---\nmore', 0, '[[X|Ada]]')).toBe('[[X|Ada]]');
	});
});
