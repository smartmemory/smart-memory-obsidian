import { describe, expect, it } from 'vitest';
import { readNoteText } from '../src/bridge/markdown-text';
import { bodyStart, findEntityMentions, linkInPlace } from '../src/bridge/wikilinks';

/** Every place a link to Ada is proposed for, marked in the text. */
function marked(text: string): string {
	return findEntityMentions(text, [{ name: 'Ada', target: 'Ada.md' }])
		.reverse().reduce((out, p) => `${out.slice(0, p.start)}<${p.matchedText}>${out.slice(p.end)}`, text);
}

describe('auto-link leaves everything alone that is not plain text', () => {
	it.each([
		['a fence of tildes, indented', '  ~~~js\nAda\n  ~~~'],
		['a fence of backticks, indented', '   ```\nAda\n   ```'],
		['a fence indented by four spaces', 'x\n\n    ```\nAda\n    ```'],
		['a fence in a list', '- a\n\n  ```\n  Ada\n  ```'],
		['a fence that starts on the list line', '- ```\n  Ada\n  ```'],
		['a fence in a quote', '> ```\n> Ada\n> ```'],
		['a fence in a callout in a list', '- > ~~~\n  > Ada\n  > ~~~'],
		['a longer fence around a shorter one', '````\n```\nAda\n```\nAda\n````'],
		['a fence of the other kind inside', '~~~\n```\nAda\n~~~'],
		['a fence that never ends', '```\nAda\n\nAda'],
		['code indented by four spaces', 'x\n\n    Ada'],
		['code indented by a tab', 'x\n\n\tAda'],
		['indented code in a quote', '>     Ada'],
		['code in a line with two marks', '`` a ` Ada ``'],
		['code over two lines', '`a\nAda`'],
		['a link whose address has brackets', '[x](a(b)/Ada.md)'],
		['a link whose address is in angle brackets', '[x](<a b/Ada.md>)'],
		['a link title', '[x](y.md "Ada")'],
		['a link text with brackets', '[a [b] Ada](y.md)'],
		['a reference link', '[Ada][ref]\n\n[ref]: b.md'],
		['the name of a reference', '[x][Ada]\n\n[Ada]: b.md'],
		['a definition', '[ref]: Ada.md "Ada"'],
		['a definition over two lines', '[ref]:\n  Ada.md'],
		['a reference without a definition', 'see [Ada] and [Ada][x]'],
		['a footnote mark', 'x[^Ada]\n\n[^Ada]: y z'],
		['a picture', '![Ada](a.md)'],
		['a picture in a link', '[![Ada](a.png)](Ada.md)'],
		['an embed', '![[Ada]] ![[x#Ada|Ada]]'],
		['a wikilink', '[[Ada]] [[x|Ada]] [[x\\|Ada]]'],
		['a wikilink that never ends', 'x [[Ada and Ada'],
		['a link after an exclamation mark or a bracket', 'x !Ada [Ada'],
		['a tag in HTML', '<a href="Ada">x</a>'],
		['the text of an HTML element', 'x <a href="y">Ada <b>x</b> Ada</a>'],
		['a block of HTML', '<div>\nAda\n</div>'],
		['a block of HTML with blank lines', '<div>\n\nAda\n\n</div>'],
		['an HTML comment', 'x <!-- Ada --> y\n\n<!--\nAda\n\nAda\n-->'],
		['an Obsidian comment', 'x %% Ada %% y'],
		['an Obsidian comment over blocks', '%%\nAda\n\nAda\n%%'],
		['an Obsidian comment that never ends', 'x %% Ada\n\nAda'],
		['mathematics', '$Ada$ $$Ada$$\n\n$$\nAda\n\n$$'],
		['an address', 'https://x.org/Ada obsidian://open?vault=Ada <https://x.org/Ada> www.x.org/Ada Ada@x.org'],
		['a tag', '#Ada #x/Ada'],
		['a block name', 'x ^Ada'],
		['a template', '{{Ada}} <% Ada %>'],
		['a heading, whose name other links use', '# Ada\n\nAda x\n==='],
		['the header', '---\na: Ada\n---\n'],
		['a header that is not finished', '---\naliases: Ada\nx: 1\n\nAda'],
		['a header behind a byte order mark', '\uFEFF---\na: Ada\n---\n'],
		['such a header that is not finished', '\uFEFF---\r\na: Ada\r\n'],
		['an escaped letter', 'x \\Ada'],
	])('%s', (_name, text) => {
		expect(marked(text)).toBe(text);
	});

	it.each([
		['after an indented fence', '  ~~~js\nAda\n  ~~~\nAda', '  ~~~js\nAda\n  ~~~\n<Ada>'],
		['after a fence that ended with its quote', '> ```\n> Ada\n> ```\n\nAda', '> ```\n> Ada\n> ```\n\n<Ada>'],
		['in lists, tasks, quotes and callouts', '- Ada\n- [ ] Ada\n\n> [!note] Ada\n> Ada', '- <Ada>\n- [ ] <Ada>\n\n> [!note] <Ada>\n> <Ada>'],
		['in bold, italics and marks', '**Ada** *Ada* ==Ada== ~~Ada~~', '**<Ada>** *<Ada>* ==<Ada>== ~~<Ada>~~'],
		['in a table and after it', '|x|\n|-|\n|Ada|\n\nAda', '|x|\n|-|\n|<Ada>|\n\n<Ada>'],
		['between prices', 'costs $5, Ada $6', 'costs $5, <Ada> $6'],
		['after a line break in HTML', 'x<br>Ada', 'x<br><Ada>'],
		['next to code, links and comments', '`Ada` Ada [Ada](x) Ada %%Ada%% Ada', '`Ada` <Ada> [Ada](x) <Ada> %%Ada%% <Ada>'],
		['with Windows line ends', '---\r\na: Ada\r\n---\r\nx\r\nAda', '---\r\na: Ada\r\n---\r\nx\r\n<Ada>'],
		['after a tab and an entity', 'a\tb &amp; Ada', 'a\tb &amp; <Ada>'],
		['after a byte order mark', '\uFEFFAda', '\uFEFF<Ada>'],
		['after a header behind one', '\uFEFF---\na: Ada\n---\nAda', '\uFEFF---\na: Ada\n---\n<Ada>'],
		['after an empty header', '---\n---\nAda\n---\nmore Ada', '---\n---\nAda\n---\nmore <Ada>'],
	])('and still finds the name %s', (_name, text, want) => {
		expect(marked(text)).toBe(want);
	});

	it('reads an accent as part of the word', () => {
		expect(marked('Ada\u0301 \u0301Ada Ada')).toBe('Ada\u0301 \u0301Ada <Ada>');
		expect(marked('e\u0301Ada Ada')).toBe('e\u0301Ada <Ada>');
	});

	it('stays fast on a long note full of open marks', () => {
		const text = '<b> [ $ %% `x ``` {{ Ada\n'.repeat(4000);
		const start = Date.now();
		marked(text);
		expect(Date.now() - start).toBeLessThan(5000);
	});
});

describe('where something may be typed', () => {
	it.each([
		['nowhere in a header that is not finished', '---\na: 1\n', []],
		['behind a byte order mark', '\uFEFFab', [1, 2, 3]],
		['after a header behind one', '\uFEFF---\n---\nab', [9, 10, 11]],
		['anywhere in a line of text', 'ab', [0, 1, 2]],
	])('%s', (_name, text, want) => {
		const note = readNoteText(text);
		expect([...Array(text.length + 1).keys()].filter(pos => note.canInsertAt(pos))).toEqual(want);
	});
});

describe('where blocks end', () => {
	it('an empty header ends at once', () => {
		expect(bodyStart('---\n---\nAda\n---\nmore')).toBe(8);
	});

	it.each(['# Ada', '> Ada', '```\nAda', '- Ada', '---\nAda'])('a table ends before %j', (next) => {
		const text = `|x|\n|-|\n|y|\n${next}`;
		expect(linkInPlace(text, text.indexOf('Ada'), '[[X|Ada]]')).toBe('[[X|Ada]]');
		expect(linkInPlace(text, text.indexOf('y'), '[[X|Ada]]')).toBe('[[X\\|Ada]]');
	});
});
