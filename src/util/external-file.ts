import { Notice, TExternalFile, type TFile } from 'obsidian';

/**
 * Obsidian 1.14.4 can open notes that are not in the vault. They have no vault
 * path to map a memory to, so they are never sent. Older apps do not have the
 * class at all.
 */
export function isOutsideVault(file: TFile): boolean {
	if (!TExternalFile || !(file instanceof TExternalFile)) return false;
	console.warn('[smartmemory] note outside the vault: skipped', file.path);
	new Notice('SmartMemory: this note is not in the vault');
	return true;
}
