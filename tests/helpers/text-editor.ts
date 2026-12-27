/** The parts of Obsidian's editor that the plugin uses, over a plain text. Positions are { line, ch } as in Obsidian. */
interface Pos { line: number; ch: number }

export function textEditor(read: () => string, save: (text: string) => void, from = 0, to = from) {
	const offsetToPos = (offset: number): Pos => {
		const before = read().slice(0, Math.max(0, offset)).split('\n');
		return { line: before.length - 1, ch: before[before.length - 1].length };
	};
	const posToOffset = (pos: Pos): number => {
		const lines = read().split('\n');
		return Math.min(read().length, lines.slice(0, pos.line).reduce((sum, line) => sum + line.length + 1, 0) + pos.ch);
	};
	const editor = {
		/** Every selection as [anchor, head], in characters from the start. The first is the main one. */
		ranges: [[from, to]] as Array<[number, number]>,
		edits: 0,
		getValue: read, offsetToPos, posToOffset,
		main: () => [Math.min(...editor.ranges[0]), Math.max(...editor.ranges[0])],
		somethingSelected: () => editor.ranges.some(([a, h]) => a !== h),
		getSelection: () => read().slice(editor.main()[0], editor.main()[1]),
		getRange: (start: Pos, end: Pos) => read().slice(posToOffset(start), posToOffset(end)),
		getCursor: () => offsetToPos(editor.ranges[0][1]),
		listSelections: () => editor.ranges.map(([a, h]) => ({ anchor: offsetToPos(a), head: offsetToPos(h) })),
		setSelection: (anchor: Pos, head: Pos = anchor) => { editor.ranges = [[posToOffset(anchor), posToOffset(head)]]; },
		setSelections: (all: Array<{ anchor: Pos; head?: Pos }>) => {
			editor.ranges = all.map(s => [posToOffset(s.anchor), posToOffset(s.head ?? s.anchor)]);
		},
		/** Obsidian puts the text in place of every selection. */
		replaceSelection: (text: string) => {
			editor.edits++;
			for (const [a, h] of [...editor.ranges].sort((x, y) => y[0] - x[0])) {
				save(read().slice(0, Math.min(a, h)) + text + read().slice(Math.max(a, h)));
			}
		},
		replaceRange: (text: string, start: Pos, end: Pos = start) => {
			editor.edits++;
			const [a, b] = [posToOffset(start), posToOffset(end)];
			save(read().slice(0, a) + text + read().slice(b));
			const move = (o: number) => (o < a ? o : o >= b ? o + text.length - (b - a) : a + text.length);
			editor.ranges = editor.ranges.map(([x, y]) => [move(x), move(y)]);
		},
	};
	return editor;
}
