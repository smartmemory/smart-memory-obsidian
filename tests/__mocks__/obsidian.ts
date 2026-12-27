/**
 * Vitest mock of the Obsidian API surface used by the plugin.
 *
 * Scope: enough to mount panels under jsdom + vitest and assert their
 * rendered DOM. Production code paths get an extended `HTMLElement` with
 * `createDiv`/`createEl`/`createSpan`/`empty`/`addClass` at runtime via
 * Obsidian's prototype patching; we polyfill the same methods here on
 * `globalThis.HTMLElement.prototype` so panel code under test sees the
 * exact same surface.
 *
 * Filed under DIST-OBSIDIAN-E2E-1 — Tier 1 (jsdom panel-rendering harness).
 * Tier 2 (real Obsidian Electron drive-the-app E2E) is out of scope here.
 */

// ---------------------------------------------------------------------------
// Polyfill Obsidian-flavored HTMLElement helpers onto jsdom's HTMLElement.
// ---------------------------------------------------------------------------

interface ElementOpts {
	cls?: string | string[];
	text?: string;
	href?: string;
	attr?: Record<string, string>;
}

function applyOpts(el: HTMLElement, opts?: ElementOpts): void {
	if (!opts) return;
	if (opts.cls) {
		const classes = Array.isArray(opts.cls) ? opts.cls : opts.cls.split(/\s+/).filter(Boolean);
		for (const c of classes) el.classList.add(c);
	}
	if (typeof opts.text === 'string') el.textContent = opts.text;
	if (typeof opts.href === 'string') (el as HTMLAnchorElement).href = opts.href;
	if (opts.attr) for (const [k, v] of Object.entries(opts.attr)) el.setAttribute(k, v);
}

// Only polyfill once. In a jsdom environment, HTMLElement is the global.
const HE = (globalThis as any).HTMLElement;
if (HE && !(HE.prototype as any).__sm_obsidian_polyfilled) {
	HE.prototype.createEl = function (tag: string, opts?: ElementOpts): HTMLElement {
		const child = (this as HTMLElement).ownerDocument!.createElement(tag);
		applyOpts(child, opts);
		(this as HTMLElement).appendChild(child);
		return child;
	};
	HE.prototype.createDiv = function (opts?: ElementOpts | string): HTMLElement {
		const normalized = typeof opts === 'string' ? { cls: opts } : opts;
		return (this as any).createEl('div', normalized);
	};
	HE.prototype.createSpan = function (opts?: ElementOpts | string): HTMLElement {
		const normalized = typeof opts === 'string' ? { cls: opts } : opts;
		return (this as any).createEl('span', normalized);
	};
	HE.prototype.empty = function (): void {
		const self = this as HTMLElement;
		while (self.firstChild) self.removeChild(self.firstChild);
	};
	HE.prototype.addClass = function (cls: string): void {
		(this as HTMLElement).classList.add(cls);
	};
	HE.prototype.removeClass = function (cls: string): void {
		(this as HTMLElement).classList.remove(cls);
	};
	HE.prototype.toggleClass = function (cls: string, on?: boolean): void {
		if (typeof on === 'boolean') (this as HTMLElement).classList.toggle(cls, on);
		else (this as HTMLElement).classList.toggle(cls);
	};
	HE.prototype.setCssProps = function (props: Record<string, string>): void {
		for (const [k, v] of Object.entries(props)) (this as HTMLElement).style.setProperty(k, v);
	};
	HE.prototype.setText = function (text: string): void {
		(this as HTMLElement).textContent = text;
	};
	(HE.prototype as any).__sm_obsidian_polyfilled = true;
}

/** Convenience for tests that want a fresh detached root element. */
export function newDom(): HTMLElement {
	const root = document.createElement('div');
	document.body.appendChild(root);
	return root;
}

// ---------------------------------------------------------------------------
// Obsidian class stubs.
// ---------------------------------------------------------------------------

export interface RequestUrlResponse {
	status: number;
	headers: Record<string, string>;
	text: string;
	json: any;
	arrayBuffer: ArrayBuffer;
}

export interface RequestUrlParam {
	url: string;
	method?: string;
	headers?: Record<string, string>;
	body?: string | ArrayBuffer;
	contentType?: string;
	throw?: boolean;
}

export const requestUrl = async (_param: RequestUrlParam): Promise<RequestUrlResponse> => {
	throw new Error('requestUrl mock not configured — use vi.mocked(requestUrl).mockResolvedValue(...)');
};

export class Plugin {
	app: any;
	manifest: any;
	async onload(): Promise<void> {}
	onunload(): void {}
	addCommand(_cmd: any): void {}
	registerView(_type: string, _factory: any): void {}
	registerEvent(_ref: any): void {}
}

export class PluginSettingTab {
	app: any;
	plugin: any;
	containerEl: any = document.createElement('div');
	constructor(app?: any, plugin?: any) {
		this.app = app;
		this.plugin = plugin;
	}
	update(): void {}
}

/**
 * ItemView stub with a real two-child containerEl (header + content),
 * matching what Obsidian's runtime provides; `contentEl` is the second.
 */
export class ItemView {
	containerEl: HTMLElement;
	contentEl: HTMLElement;
	leaf: any;
	private _registeredEvents: any[] = [];

	constructor(leaf?: any) {
		this.leaf = leaf;
		this.containerEl = document.createElement('div');
		// children[0] = header, children[1] = content (Obsidian convention).
		this.containerEl.appendChild(document.createElement('div'));
		this.contentEl = this.containerEl.appendChild(document.createElement('div'));
	}

	getViewType(): string { return ''; }
	getDisplayText(): string { return ''; }
	getIcon(): string { return ''; }

	registerEvent(ref: any): void {
		this._registeredEvents.push(ref);
	}
	register(_cleanup: () => void): void {}
}

export class WorkspaceLeaf {
	view: any;
}

export const MarkdownView = class {
	editor: any;
};

export class Modal {
	app: any;
	contentEl: any;
	constructor(app: any) {
		this.app = app;
		this.contentEl = document.createElement('div');
	}
	open(): void { void (this as any).onOpen?.(); }
	close(): void { (this as any).onClose?.(); }
}

export class TAbstractFile {
	path: string = '';
}

export class TFile extends TAbstractFile {
	extension: string = 'md';
	parent: TFolder | null = null;
	basename: string = '';
}

/** Notes outside the vault, Obsidian 1.14.4 and later. */
export class TExternalFile extends TFile {}

const CURRENT_APP = '99.0.0';
let appVersion = CURRENT_APP;

/** The stand-in behaves like the current app, unless a test asks for an older one. */
export function setAppVersion(version: string = CURRENT_APP): void {
	appVersion = version;
}

export function requireApiVersion(version: string): boolean {
	return appVersion.localeCompare(version, 'en', { numeric: true }) >= 0;
}

/** One control of a settings row. Every setter is recorded, `change` plays the user. */
export class Control {
	value: unknown;
	options: Record<string, string> = {};
	inputEl = document.createElement('input');
	private onChangeFn: (value: any) => unknown = () => undefined;
	private onClickFn: () => unknown = () => undefined;

	setValue(value: unknown): this { this.value = value; return this; }
	setPlaceholder(_text: string): this { return this; }
	setButtonText(_text: string): this { return this; }
	setLimits(_min: number, _max: number, _step: number): this { return this; }
	setDynamicTooltip(): this { return this; }
	addOption(key: string, label: string): this { this.options[key] = label; return this; }
	onChange(fn: (value: any) => unknown): this { this.onChangeFn = fn; return this; }
	onClick(fn: () => unknown): this { this.onClickFn = fn; return this; }
	change(value: unknown): unknown { this.value = value; return this.onChangeFn(value); }
	click(): unknown { return this.onClickFn(); }
}

export class Setting {
	/** Every row drawn since a test last emptied this list. */
	static drawn: Setting[] = [];
	name = '';
	desc = '';
	heading = false;
	controls: Control[] = [];
	settingEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		this.settingEl = containerEl.appendChild(document.createElement('div'));
		Setting.drawn.push(this);
	}
	setName(name: string): this { this.name = name; return this; }
	setDesc(desc: string): this { this.desc = desc; return this; }
	setHeading(): this { this.heading = true; return this; }
	addText(fn: (c: Control) => unknown): this { return this.add(fn); }
	addToggle(fn: (c: Control) => unknown): this { return this.add(fn); }
	addDropdown(fn: (c: Control) => unknown): this { return this.add(fn); }
	addSlider(fn: (c: Control) => unknown): this { return this.add(fn); }
	addButton(fn: (c: Control) => unknown): this { return this.add(fn); }
	private add(fn: (c: Control) => unknown): this {
		const control = new Control();
		this.controls.push(control);
		fn(control);
		return this;
	}
}

export class TFolder {
	path: string = '';
	children: Array<TFile | TFolder> = [];
}

export class Notice {
	static lastMessage: string | null = null;
	static all: string[] = [];
	constructor(msg: string) {
		Notice.lastMessage = msg;
		Notice.all.push(msg);
	}
}
