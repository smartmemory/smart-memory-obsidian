/**
 * Tailwind config for the Obsidian plugin.
 *
 * The graph uses Tailwind utility classes. They are read from the copy in
 * vendor/graph, and only the used ones reach styles.css, scoped under
 * .smartmemory-graph-view (see buildStyles in esbuild.config.mjs).
 */
module.exports = {
	content: ['./src/**/*.{ts,tsx}', './vendor/graph/index.js'],
	// Program code that only looks like a class name (`!visible`), not used as one.
	blocklist: ['!visible', '!hidden', '!ring'],
	theme: { extend: { fontFamily: { mono: 'var(--font-monospace)' } } },
	// The plain property instead of Tailwind's `text-decoration-line`, which older engines know in part.
	plugins: [({ addUtilities }) => addUtilities({ '.underline': { textDecoration: 'underline' } })],
	corePlugins: {
		preflight: false, // Don't reset Obsidian's base styles
		textDecoration: false, // Replaced above
	},
};
