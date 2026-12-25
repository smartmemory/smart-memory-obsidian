import { type App, TFile } from 'obsidian';

/** Opens a vault note. False when there is no note at that path any more. */
export async function openNote(app: App, path: string): Promise<boolean> {
	const file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) return false;
	await app.workspace.getLeaf().openFile(file);
	return true;
}
