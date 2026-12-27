import type { ItemView, TFile, WorkspaceLeaf } from 'obsidian';
import type SmartMemoryPlugin from '../main';
import { noteMemoryId } from '../bridge/note-id';

/**
 * What a side panel is drawn for: a note and its memory. The panel is drawn
 * again when one of them is another one, and stays otherwise. A click into a
 * panel makes the panel the active pane first, and drawing it again then would
 * take the clicked name or button away before the click arrives.
 */
export class DrawnNote {
	private path: string | null = null;
	private itemId: string | null = null;
	/** The answer, or its error with a Retry button, is on the screen. */
	private shown = false;

	constructor(private plugin: SmartMemoryPlugin) {}

	/** The panel starts to draw `file`. */
	start(file: TFile | null): void {
		this.path = file?.path ?? null;
		this.itemId = file && noteMemoryId(this.plugin, file);
		this.shown = false;
	}

	finish(): void {
		this.shown = true;
	}

	/** True when a click into `view` made it active and nothing changed. */
	private keeps(view: ItemView, active: WorkspaceLeaf | null): boolean {
		return active?.view === view && this.shown && !this.changed();
	}

	/** Draws again when the note, its memory, or what the server knows of it became another. */
	follow(view: ItemView, redraw: () => void): void {
		const check = () => { if (this.changed()) redraw(); };
		view.registerEvent(this.plugin.app.workspace.on('active-leaf-change', (leaf) => { if (!this.keeps(view, leaf)) redraw(); }));
		view.registerEvent(this.plugin.app.workspace.on('file-open', check));
		view.register(this.plugin.noteChanged.on((path) => {
			if (path !== null && path === this.path) redraw();
			else check();
		}));
	}

	private changed(): boolean {
		const file = this.plugin.app.workspace.getActiveFile();
		if ((file?.path ?? null) !== this.path) return true;
		return (file && noteMemoryId(this.plugin, file)) !== this.itemId;
	}
}
