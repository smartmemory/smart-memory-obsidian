import { describe, expect, it } from 'vitest';
import { withEdges } from '../src/bridge/edge-mirror';
import { parseOkf } from '../src/bridge/okf';

const edge = (id: string) => ({ type: 'LINKS_TO', target: `smartmemory://ws/${id}` });
const ada = 'smartmemory:\n  edges:\n    - type: LINKS_TO\n      target: smartmemory://ws/ada\n';

describe('withEdges', () => {
	it.each([
		['a note without a header', 'Text.\n', `---\n${ada}---\nText.\n`],
		['an empty header', '---\n---\nText.', `---\n${ada}---\nText.`],
		['a header of the user', '---\n# mine\ntags: [a,  b]   # odd  spaces\nwhen: 2026-01-02\n---\nText.',
			`---\n# mine\ntags: [a,  b]   # odd  spaces\nwhen: 2026-01-02\n${ada}---\nText.`],
		['an empty block', '---\nsmartmemory:\nzip: 01234\n---\nText.', `---\n${ada}zip: 01234\n---\nText.`],
		['Windows line ends', '---\r\ntype: note\r\n---\r\nText.', `---\r\ntype: note\r\n${ada.replace(/\n/g, '\r\n')}---\r\nText.`],
		['a header behind a byte order mark', '\uFEFF---\ntype: note\n---\nText.', `\uFEFF---\ntype: note\n${ada}---\nText.`],
		['a byte order mark without a header', '\uFEFFText.', `\uFEFF---\n${ada}---\nText.`],
	])('adds to %s and touches nothing else', (_name, text, want) => {
		expect(withEdges(text, [edge('ada')])).toBe(want);
	});

	it('keeps what is in the block, and an edge that is there already', () => {
		const head = 'type: note\n# above\nsmartmemory:\n  confidence: 0.50 # mine\n  edges:\n    - type: LINKS_TO\n      target: smartmemory://ws/ada\n      properties:\n        role: "x"\n  later: 2026-01-02\n# below\ntags:\n  - a\n';
		const text = `---\n${head}---\nText.`;
		expect(withEdges(text, [edge('ada')])).toBe(text);
		expect(withEdges(text, [edge('ada'), edge('bob'), edge('bob')])).toBe(text.replace('role: "x"\n',
			'role: "x"\n    - type: LINKS_TO\n      target: smartmemory://ws/bob\n'));
	});

	it('takes over the old list, which the later migration would drop otherwise', () => {
		const out = withEdges('---\ntype: note\nsmartmemory_relations:\n  - type: PART_OF\n    target: smartmemory://ws/old\n---\nText.', [edge('ada')])!;
		expect(out).toContain('smartmemory_relations:');
		expect(parseOkf(out).smartmemory.edges).toEqual([{ type: 'PART_OF', target: 'smartmemory://ws/old' }, edge('ada')]);
	});

	it.each([
		['a header that is no valid YAML', 'a: [1'],
		['a header in braces', '{type: note}'],
		['a block that is no mapping', 'smartmemory: mine'],
		['a list of edges that is no list', 'smartmemory:\n  edges: mine'],
		['an old list that is no list', 'smartmemory_relations: mine'],
	])('leaves %s alone', (_name, header) => {
		expect(withEdges(`---\n${header}\n---\nText.`, [edge('ada')])).toBeNull();
	});

	it.each(['---\na: 1\n\nText.', '---\na: 1\nx---', '\uFEFF---\na: 1\n'])('leaves a header alone that is not finished: %j', (text) => {
		expect(withEdges(text, [edge('ada')])).toBeNull();
	});

	it('does nothing without edges', () => expect(withEdges('---\na: [1\n---\n', [])).toBe('---\na: [1\n---\n'));
});
