// The rules the Obsidian community directory reviews a plugin with.
import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';

export default defineConfig([
	// The bundle, the built graph copy, build scripts and tests are not plugin source.
	globalIgnores(['node_modules', 'main.js', '.build', 'vendor', 'scripts', 'tests', '*.config.*']),
	...obsidianmd.configs.recommended,
	{ languageOptions: { parserOptions: { projectService: true } } },
]);
