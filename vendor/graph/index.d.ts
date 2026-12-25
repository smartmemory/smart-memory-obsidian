import type { FunctionComponent } from 'react';

/** Reads and writes the graph through a SmartMemory client. Made by createSDKAdapter, used by GraphExplorer. */
export interface GraphAdapter {
	readonly [method: string]: unknown;
}

export interface GraphNode {
	id?: string;
	item_id?: string;
}

/** The properties this plugin sets. */
export interface GraphExplorerProps {
	adapter: GraphAdapter;
	/** The graph reloads in the background when this changes. */
	refreshSignal?: number;
	theme?: {
		mode: 'dark' | 'light';
		palette: { edge: string; label: string; labelOutline: string; selectionBorder: string };
	};
	showOriginLegend?: boolean;
	hideSelectionToolbar?: boolean;
	onNodeOpen?: (node: GraphNode) => void;
	className?: string;
}

/** Where the graph keeps its view choices between sessions. */
export interface GraphStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export const GraphExplorer: FunctionComponent<GraphExplorerProps>;
export function createSDKAdapter(client: object): GraphAdapter;
/** Until this is called the choices live in memory only. */
export function setGraphStorage(storage: GraphStorage): void;
