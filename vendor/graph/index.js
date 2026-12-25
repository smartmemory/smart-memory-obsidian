var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

function memoryStorage() {
  const values = /* @__PURE__ */ new Map();
  return {
    getItem: (key2) => values.has(key2) ? values.get(key2) : null,
    setItem: (key2, value) => {
      values.set(key2, String(value));
    },
    removeItem: (key2) => {
      values.delete(key2);
    }
  };
}
function setGraphStorage(storage) {
  host = storage;
}
var host, deviceStore, windowStore;
var init_host_storage = __esm({
  "graph-copy:host-storage"() {
    host = memoryStorage();
    deviceStore = {
      getItem: (key2) => host.getItem(key2),
      setItem: (key2, value) => host.setItem(key2, String(value)),
      removeItem: (key2) => host.removeItem(key2)
    };
    windowStore = memoryStorage();
  }
});

var eventStore_exports = {};
__export(eventStore_exports, {
  clearRecordings: () => clearRecordings,
  getAllRecordings: () => getAllRecordings,
  getLastRecording: () => getLastRecording,
  getRecordingByRunId: () => getRecordingByRunId,
  saveRecording: () => saveRecording,
  shouldSaveToIDB: () => shouldSaveToIDB
});
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
        store.createIndex("timestamp", "timestamp");
        store.createIndex("traceId", "traceId");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function shouldSaveToIDB(reason = null) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  if (offline) {
    console.warn("[EventStore] falling back to IDB: offline (navigator.onLine === false)");
    return true;
  }
  if (reason != null) {
    console.warn(`[EventStore] falling back to IDB: ${reason}`);
    return true;
  }
  return false;
}
async function saveRecording(recording) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const keys = await new Promise((resolve, reject) => {
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (keys.length >= MAX_RECORDINGS) {
      keys.sort().slice(0, keys.length - MAX_RECORDINGS + 1).forEach((k) => store.delete(k));
    }
    store.add({
      ...recording,
      timestamp: Date.now()
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn("[EventStore] Failed to save recording:", err);
  }
}
async function getLastRecording() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const all = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (all.length === 0) return null;
    return all.sort((a, b) => b.timestamp - a.timestamp)[0];
  } catch (err) {
    console.warn("[EventStore] Failed to load recording:", err);
    return null;
  }
}
async function getRecordingByRunId(traceId) {
  if (!traceId) return null;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const idx = store.index("traceId");
    const match = await new Promise((resolve, reject) => {
      const req = idx.getAll(IDBKeyRange.only(traceId));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!match || match.length === 0) return null;
    return match.sort((a, b) => b.timestamp - a.timestamp)[0];
  } catch (err) {
    console.warn("[EventStore] Failed to load recording by runId:", err);
    return null;
  }
}
async function getAllRecordings() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const all = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return all.sort((a, b) => b.timestamp - a.timestamp);
  } catch (err) {
    console.warn("[EventStore] Failed to load recordings:", err);
    return [];
  }
}
async function clearRecordings() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn("[EventStore] Failed to clear recordings:", err);
  }
}
var DB_NAME, DB_VERSION, STORE_NAME, MAX_RECORDINGS;
var init_eventStore = __esm({
  "src/core/eventStore.js"() {
    init_host_storage();
    DB_NAME = "smartmemory-viewer-events";
    DB_VERSION = 1;
    STORE_NAME = "recordings";
    MAX_RECORDINGS = 20;
  }
});

init_host_storage();

init_host_storage();
import { useState as useState21, useEffect as useEffect18, useLayoutEffect as useLayoutEffect2, useCallback as useCallback14, useRef as useRef18, useMemo as useMemo5 } from "react";

init_host_storage();

var decisions_default = { _routes: { effects: { route: "GET /memory/decisions/{id}/effects", request: "decision-effects.json#/$defs/EffectsRequest", reply: "decision-effects.json#/$defs/DecisionEffectsSnapshot", errors: { "404": "Unknown or unreadable decision id", "429": "Budget exhausted" } }, effects_map: { route: "GET /memory/decisions/effects/map", request: "decision-effects.json#/$defs/MapRequest", reply: "decision-effects.json#/$defs/DecisionMap", errors: { "422": "limit outside 1 through 500", "503": "decision_map_timeout: the read passed its time limit; nothing returned" } }, effects_preview: { route: "POST /memory/decisions/effects/preview", request: "decision-effects.json#/$defs/PreviewRequest", reply: "decision-effects.json#/$defs/PreviewResponse", errors: { "404": "Unknown or unreadable decision id", "429": "Budget exhausted" } }, effects_commit: { route: "POST /memory/decisions/effects/commit", request: "decision-effects.json#/$defs/CommitRequest", reply: "decision-effects.json#/$defs/CommitReply", errors: { "404": "Unknown or unreadable decision id", "409": { description: "Unsettled conflict. No writes.", reply: "decision-effects.json#/$defs/UnsettledConflict" }, "429": "Budget exhausted" } }, depends_on: { route: "POST /memory/decisions/{id}/depends-on", request: "decision-effects.json#/$defs/DependsOnRequest", reply: "decision-effects.json#/$defs/DependsOnReply", errors: { "404": "Unknown or unreadable decision id", "429": "Budget exhausted" } }, get_depends_on: { route: "GET /memory/decisions/{id}/depends-on", reply: "decision-effects.json#/$defs/DependsOnLinks", errors: { "404": "Unknown or unreadable decision id" } }, confirm_depends_on: "POST /memory/decisions/{id}/depends-on/{target_id}/confirm", remove_depends_on: "DELETE /memory/decisions/{id}/depends-on/{target_id}", list_active: "GET /memory/decisions", search: "GET /memory/decisions/search", pending: "GET /memory/decisions/pending", get: "GET /memory/decisions/{decision_id}", supersede: "POST /memory/decisions/{decision_id}/supersede", retract: "POST /memory/decisions/{decision_id}/retract", reinforce: "POST /memory/decisions/{decision_id}/reinforce", contradict: "POST /memory/decisions/{decision_id}/contradict", provenance: "GET /memory/decisions/{decision_id}/provenance", causal_chain: "GET /memory/decisions/{decision_id}/causal-chain", conflicts: "POST /memory/decisions/{decision_id}/conflicts" }, decisionTypes: ["inference", "preference", "classification", "choice", "belief", "policy"], statuses: { active: { color: "#10b981", label: "Active", border_style: "solid", border_width: 2 }, superseded: { color: "#f59e0b", label: "Superseded", border_style: "dashed", border_width: 2 }, retracted: { color: "#ef4444", label: "Retracted", border_style: "dotted", border_width: 2.5 }, pending: { color: "#94a3b8", label: "Pending", border_style: "dashed", border_width: 1.5 }, completed: { color: "#3b82f6", label: "Completed", border_style: "solid", border_width: 2 }, failed: { color: "#dc2626", label: "Failed", border_style: "solid", border_width: 2 }, abandoned: { color: "#6b7280", label: "Abandoned", border_style: "dotted", border_width: 1.5 }, unknown: { color: "#ef4444", label: "Unknown status (untagged)", border_style: "dashed", border_width: 2.5 } }, edges: { SUPERSEDES: { color: "#f59e0b", width: 2.5, line_style: "solid", arrow: "triangle", label: "supersedes" }, CONFLICTS_WITH: { color: "#ef4444", width: 2.5, line_style: "dashed", arrow: "triangle-cross", label: "conflicts" }, CHAIN_HIGHLIGHT_COLOR: "#fbbf24" }, node: { shape: "hexagon", size: 32, label_position: "bottom" }, overlay: { contradiction_pulse_color: "#ef4444", contradiction_pulse_padding: 8, contradiction_pulse_opacity: 0.35 } };

var DECISION_STATUSES = decisions_default.statuses;
var DECISION_EDGE_STYLES = decisions_default.edges;
var DECISION_NODE_SHAPE = decisions_default.node.shape;
var DECISION_NODE_SIZE = decisions_default.node.size;
var DECISION_OVERLAY = decisions_default.overlay;
var DECISION_TYPES = decisions_default.decisionTypes;
var DECISION_ROUTES = decisions_default._routes;
var VALID_STATUS_KEYS = new Set(Object.keys(DECISION_STATUSES));
var _warnedUnknownStatus = false;
function resolveDecisionStatus(status) {
  const key2 = typeof status === "string" && VALID_STATUS_KEYS.has(status) ? status : "unknown";
  if (key2 === "unknown" && status !== "unknown") {
    if (!_warnedUnknownStatus) {
      _warnedUnknownStatus = true;
      console.warn(
        `[smartmemory/graph] Decision arrived without a recognized status (received ${JSON.stringify(status)}); falling back to "unknown" style. Producer should set status to one of: ` + Array.from(VALID_STATUS_KEYS).filter((k) => k !== "unknown").join(", ")
      );
    }
  }
  return { ...DECISION_STATUSES[key2], _resolvedKey: key2 };
}
function isDecisionNode(node) {
  if (!node) return false;
  if (node.type === "decision") return true;
  if (node.category === "decision") return true;
  return false;
}
var HISTORY_ONLY_DECISION_STATUSES = /* @__PURE__ */ new Set(["superseded", "retracted", "archived", "retired"]);
var HISTORY_ONLY_EXPAND_NOTE = "This decision is no longer current, so its links are shown only in its history (Provenance).";
function isHistoryOnlyDecision(node) {
  return isDecisionNode(node) && HISTORY_ONLY_DECISION_STATUSES.has(node?.status);
}
var DECISION_STATUS_CLASS_PREFIX = "decision-status-";
var DECISION_CONTRADICTION_CLASS = "decision-contradiction";
var DECISION_CHAIN_HIGHLIGHT_CLASS = "decision-chain-highlight";
var DECISION_SUPERSEDES_EDGE_TYPE = "SUPERSEDES";
var DECISION_CONFLICT_EDGE_TYPE = "CONFLICTS_WITH";

init_host_storage();
function DecisionEffects() {
  return null;
}

init_host_storage();
import { jsx, jsxs } from "react/jsx-runtime";
function CytoscapeCanvas({ setContainerRef, children }) {
  return /* @__PURE__ */ jsxs("div", { className: "flex-1 relative", children: [
    /* @__PURE__ */ jsx("div", { ref: setContainerRef, "data-testid": "graph-canvas", className: "cytoscape-container absolute inset-0" }),
    children
  ] });
}

init_host_storage();
import { useState, useCallback, useEffect, useRef } from "react";

init_host_storage();

init_host_storage();
function resolveMode(mode) {
  return mode === "light" ? "light" : "dark";
}
function readColorToken(el, name) {
  if (!el || typeof getComputedStyle !== "function") return null;
  const raw = getComputedStyle(el).getPropertyValue(name).trim();
  if (!raw) return null;
  const triplet = raw.match(/^(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%$/);
  if (triplet) return `hsl(${triplet[1]}, ${triplet[2]}%, ${triplet[3]}%)`;
  return raw;
}
var EXPORT_BACKGROUND = { dark: "#0f172a", light: "#ffffff" };
var MODE_SCRATCH_KEY = "_smMode";
function modeOf(cy) {
  return resolveMode(cy?.scratch?.(MODE_SCRATCH_KEY));
}
var PULSE_COLOR = { dark: "#a5f3fc", light: "#0891b2" };
function hexToTriplet(hex) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const f = (v) => String(Number(v.toFixed(2)));
  if (mx === mn) return `0 0% ${f(l * 100)}%`;
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let hue;
  if (mx === r) hue = (g - b) / d % 6;
  else if (mx === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  return `${f((hue * 60 + 360) % 360)} ${f(s * 100)}% ${f(l * 100)}%`;
}
function tokenColor(name, fallbackHex) {
  const fb = hexToTriplet(fallbackHex);
  if (!fb) throw new Error(`tokenColor(${name}): fallback must be #rgb or #rrggbb, got ${fallbackHex}`);
  return `hsl(var(--${name}, ${fb}))`;
}

function exportPNG(cy, filename = "graph.png") {
  const png = cy.png({ output: "blob", bg: EXPORT_BACKGROUND[modeOf(cy)], full: true, scale: 2 });
  downloadBlob(png, filename);
}
function exportSVG(cy, filename = "graph.svg") {
  const svg = cy.svg({ full: true, bg: EXPORT_BACKGROUND[modeOf(cy)] });
  const blob = new Blob([svg], { type: "image/svg+xml" });
  downloadBlob(blob, filename);
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

init_host_storage();
var RECIPROCAL_PAIRS = /* @__PURE__ */ new Set(["CONTAINS_ENTITY", "MENTIONED_IN"]);
var ENTITY_TYPES = [
  "person",
  "organization",
  "location",
  "event",
  "product",
  "work_of_art",
  "temporal",
  "concept",
  "technology",
  "award",
  "nationality",
  "language"
];
var LAYOUT_OPTIONS = [
  { id: "cose-bilkent", label: "Force Directed" },
  { id: "dagre", label: "Hierarchical" },
  { id: "circle", label: "Circle" },
  { id: "concentric", label: "Concentric" },
  { id: "grid", label: "Grid" }
];

import { jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
function Toolbar({
  layout,
  onLayoutChange,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onRefresh,
  readOnlyReason,
  onToggleFilters,
  onPathMode,
  pathMode,
  pathUnavailable,
  timeUnavailable,
  selectionMode,
  onSelectionModeChange,
  stats,
  viewCounts = null,
  showExtracted = true,
  onShowExtractedChange,
  cy,
  onCopyLink,
  onToggleTimeTravelSlider,
  timeTravelActive,
  autoFit,
  onAutoFitChange,
  isFullscreen,
  onToggleFullscreen,
  rightActions,
  contradictionOverlay = false,
  onToggleContradictionOverlay,
  originLegendVisible = false,
  onToggleOriginLegend,
  svgExportEnabled = false,
  timeTravelEnabled = false
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [exportError, setExportError] = useState(false);
  const toolbarRef = useRef(null);
  const linkTimerRef = useRef(null);
  useEffect(() => {
    return () => {
      if (linkTimerRef.current) clearTimeout(linkTimerRef.current);
    };
  }, []);
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setExportOpen(false);
        setLayoutOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  const handleExport = useCallback((format) => {
    const cyInstance = cy?.current;
    if (!cyInstance) return;
    try {
      setExportError(false);
      if (format === "png") exportPNG(cyInstance);
      if (format === "svg" && svgExportEnabled) exportSVG(cyInstance);
    } catch {
      setExportError(true);
    }
    setExportOpen(false);
  }, [cy, svgExportEnabled]);
  return /* @__PURE__ */ jsxs2("div", { ref: toolbarRef, "data-testid": "graph-toolbar", className: "min-h-[3rem] py-1 flex-wrap bg-card dark:bg-slate-800 border-b border-border dark:border-slate-700 flex items-center px-4 gap-2 shrink-0 z-40", children: [
    /* @__PURE__ */ jsxs2("div", { className: "flex items-center gap-2 mr-4", children: [
      /* @__PURE__ */ jsx2("div", { className: "w-6 h-6 rounded bg-blue-600 flex items-center justify-center text-xs font-bold text-white", children: "G" }),
      /* @__PURE__ */ jsx2("span", { className: "text-foreground dark:text-slate-200 font-medium text-sm hidden sm:inline", children: "Graph Viewer" })
    ] }),
    /* @__PURE__ */ jsx2("div", { className: "w-px h-6 bg-muted dark:bg-slate-700" }),
    /* @__PURE__ */ jsx2(
      "button",
      {
        onClick: onToggleFilters,
        className: "px-3 py-1.5 text-sm text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors",
        title: "Toggle filters",
        children: "Filters"
      }
    ),
    /* @__PURE__ */ jsxs2("div", { className: "relative", children: [
      /* @__PURE__ */ jsxs2(
        "button",
        {
          onClick: () => {
            setLayoutOpen(!layoutOpen);
            setExportOpen(false);
          },
          className: "px-3 py-1.5 text-sm text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors flex items-center gap-1",
          children: [
            "Layout",
            /* @__PURE__ */ jsx2("svg", { className: "w-3 h-3", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M19 9l-7 7-7-7" }) })
          ]
        }
      ),
      layoutOpen && /* @__PURE__ */ jsx2("div", { className: "absolute top-full left-0 mt-1 bg-muted dark:bg-slate-700 border border-input dark:border-slate-600 rounded-lg shadow-xl py-1 min-w-[160px] z-50", children: LAYOUT_OPTIONS.map((l) => /* @__PURE__ */ jsx2(
        "button",
        {
          onClick: () => {
            onLayoutChange(l.id);
            setLayoutOpen(false);
          },
          className: `block w-full text-left px-3 py-1.5 text-sm transition-colors ${layout === l.id ? "text-blue-700 dark:text-blue-200 bg-accent dark:bg-slate-600" : "text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-accent dark:hover:bg-slate-600"}`,
          children: l.label
        },
        l.id
      )) })
    ] }),
    /* @__PURE__ */ jsx2("div", { className: "w-px h-6 bg-muted dark:bg-slate-700" }),
    /* @__PURE__ */ jsxs2("div", { className: "flex items-center gap-1", children: [
      /* @__PURE__ */ jsx2("button", { onClick: onZoomOut, className: "p-1.5 text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors", title: "Zoom out", children: /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M20 12H4" }) }) }),
      /* @__PURE__ */ jsx2("button", { onClick: onFitToScreen, className: "px-2 py-1 text-xs text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors", title: "Fit to screen", children: "Fit" }),
      /* @__PURE__ */ jsx2("button", { onClick: onZoomIn, className: "p-1.5 text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors", title: "Zoom in", children: /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }) }),
      /* @__PURE__ */ jsxs2("label", { className: "flex items-center gap-1 ml-1 cursor-pointer", title: "Auto-fit graph to viewport on resize", children: [
        /* @__PURE__ */ jsx2(
          "input",
          {
            type: "checkbox",
            checked: autoFit,
            onChange: (e) => onAutoFitChange?.(e.target.checked),
            className: "w-3.5 h-3.5 rounded border-input dark:border-slate-500 bg-muted dark:bg-slate-700 text-blue-700 dark:text-blue-500 focus:ring-blue-300 dark:focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
          }
        ),
        /* @__PURE__ */ jsx2("span", { className: "text-xs text-muted-foreground dark:text-slate-400 select-none", children: "Auto" })
      ] })
    ] }),
    /* @__PURE__ */ jsx2("div", { className: "w-px h-6 bg-muted dark:bg-slate-700" }),
    (onPathMode || pathUnavailable || readOnlyReason) && /* @__PURE__ */ jsx2(
      "button",
      {
        disabled: !!(pathUnavailable || readOnlyReason),
        onClick: onPathMode,
        "data-testid": "graph-path-button",
        "aria-pressed": !!pathMode,
        className: `px-3 py-1.5 text-sm rounded transition-colors ${pathMode ? "bg-amber-600 dark:bg-amber-700 text-white" : "text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700"}`,
        title: readOnlyReason || "Find shortest path between two nodes",
        children: pathUnavailable ? "Path unavailable in the local viewer" : "Path"
      }
    ),
    /* @__PURE__ */ jsxs2("div", { className: "relative", children: [
      /* @__PURE__ */ jsxs2(
        "button",
        {
          onClick: () => {
            setExportOpen(!exportOpen);
            setLayoutOpen(false);
          },
          className: "px-3 py-1.5 text-sm text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors flex items-center gap-1",
          children: [
            "Export",
            /* @__PURE__ */ jsx2("svg", { className: "w-3 h-3", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M19 9l-7 7-7-7" }) })
          ]
        }
      ),
      exportOpen && /* @__PURE__ */ jsxs2("div", { className: "absolute top-full left-0 mt-1 bg-muted dark:bg-slate-700 border border-input dark:border-slate-600 rounded-lg shadow-xl py-1 min-w-[120px] z-50", children: [
        /* @__PURE__ */ jsx2("button", { onClick: () => handleExport("png"), className: "block w-full text-left px-3 py-1.5 text-sm text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-accent dark:hover:bg-slate-600 transition-colors", children: "PNG (2x)" }),
        svgExportEnabled && /* @__PURE__ */ jsx2("button", { onClick: () => handleExport("svg"), className: "block w-full text-left px-3 py-1.5 text-sm text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-accent dark:hover:bg-slate-600 transition-colors", children: "SVG" })
      ] })
    ] }),
    /* @__PURE__ */ jsx2("div", { className: "w-px h-6 bg-muted dark:bg-slate-700" }),
    exportError && /* @__PURE__ */ jsx2("span", { role: "alert", className: "text-xs", children: "Could not export graph." }),
    (onToggleTimeTravelSlider || timeTravelEnabled && (timeUnavailable || readOnlyReason)) && /* @__PURE__ */ jsxs2(
      "button",
      {
        disabled: !!(timeUnavailable || readOnlyReason),
        onClick: onToggleTimeTravelSlider,
        className: `px-3 py-1.5 text-sm rounded transition-colors ${timeTravelActive ? "bg-purple-600 text-white" : "text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700"}`,
        title: readOnlyReason || "Time travel — view graph at a past point in time",
        children: [
          /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4 inline -mt-0.5 mr-1", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" }) }),
          timeUnavailable ? "Time unavailable in the local viewer" : "Time"
        ]
      }
    ),
    onToggleContradictionOverlay && /* @__PURE__ */ jsx2(
      "button",
      {
        "aria-pressed": contradictionOverlay,
        onClick: () => onToggleContradictionOverlay(!contradictionOverlay),
        className: `px-3 py-1.5 text-sm rounded transition-colors ${contradictionOverlay ? "bg-red-600 text-white" : "text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700"}`,
        title: "Highlight conflicting decisions on the canvas",
        "data-testid": "toolbar-contradiction-overlay",
        children: "Conflicts"
      }
    ),
    /* @__PURE__ */ jsxs2(
      "button",
      {
        disabled: copying || !onCopyLink,
        onClick: async () => {
          setLinkCopied(false);
          setLinkError(false);
          setCopying(true);
          clearTimeout(linkTimerRef.current);
          try {
            await onCopyLink();
            setLinkCopied(true);
            linkTimerRef.current = setTimeout(() => setLinkCopied(false), 2e3);
          } catch {
            setLinkError(true);
          } finally {
            setCopying(false);
          }
        },
        className: `px-3 py-1.5 text-sm rounded transition-colors ${linkCopied ? "bg-green-600 dark:bg-green-700 text-white" : "text-foreground dark:text-slate-300 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700"}`,
        title: "Copy shareable link to clipboard",
        children: [
          /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4 inline -mt-0.5 mr-1", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" }) }),
          copying ? "Copying…" : linkCopied ? "Copied!" : "Link"
        ]
      }
    ),
    linkError && /* @__PURE__ */ jsx2("span", { role: "alert", className: "text-xs", children: "Could not copy link." }),
    /* @__PURE__ */ jsx2("div", { className: "flex-1" }),
    /* @__PURE__ */ jsxs2("div", { className: "flex items-center gap-3 text-xs text-muted-foreground dark:text-slate-400", "data-testid": "graph-view-counts", children: [
      viewCounts && viewCounts.hidden > 0 ? /* @__PURE__ */ jsxs2(
        "span",
        {
          title: `Shown on the canvas, and loaded but hidden by the filters. ${viewCounts.bridges || 0} of the links are dashed: two items that mention the same hidden thing.`,
          "data-bridge-links": viewCounts.bridges || 0,
          children: [
            viewCounts.shown,
            " shown, ",
            viewCounts.hidden,
            " hidden"
          ]
        }
      ) : /* @__PURE__ */ jsxs2("span", { children: [
        stats.nodes,
        " nodes"
      ] }),
      /* @__PURE__ */ jsxs2("span", { children: [
        viewCounts && viewCounts.hidden > 0 ? viewCounts.links : stats.edges,
        " ",
        viewCounts && viewCounts.hidden > 0 ? "links" : "edges"
      ] }),
      viewCounts && viewCounts.hidden > 0 && viewCounts.bridgeCut && /* @__PURE__ */ jsx2(
        "span",
        {
          "data-testid": "graph-bridge-cut",
          "data-bridge-cut": viewCounts.bridgeCut,
          title: viewCounts.bridgeCut === "total" ? `At most ${viewCounts.bridgeMax} dashed links are drawn; the ones sharing the most specific things come first.` : "This graph is dense: dashed links were worked out for the most specific shared things only.",
          children: "(dashed links capped)"
        }
      )
    ] }),
    onShowExtractedChange && /* @__PURE__ */ jsxs2(
      "label",
      {
        className: "flex items-center gap-1.5 cursor-pointer select-none",
        title: "Show the people, products, concepts and other things found inside your notes",
        children: [
          /* @__PURE__ */ jsx2(
            "input",
            {
              type: "checkbox",
              checked: !!showExtracted,
              onChange: (e) => onShowExtractedChange(e.target.checked),
              className: "accent-blue-500 w-3 h-3",
              "data-testid": "show-extracted-toggle"
            }
          ),
          /* @__PURE__ */ jsx2("span", { className: "text-xs text-muted-foreground dark:text-slate-400", children: "Show extracted details" })
        ]
      }
    ),
    onToggleOriginLegend && /* @__PURE__ */ jsxs2("label", { className: "flex items-center gap-1.5 cursor-pointer select-none", title: "Show origin provenance legend", children: [
      /* @__PURE__ */ jsx2(
        "input",
        {
          type: "checkbox",
          checked: originLegendVisible,
          onChange: onToggleOriginLegend,
          className: "accent-blue-500 w-3 h-3"
        }
      ),
      /* @__PURE__ */ jsx2("span", { className: "text-xs text-muted-foreground dark:text-slate-400", children: "Legend" })
    ] }),
    (onRefresh || readOnlyReason) && /* @__PURE__ */ jsx2(
      "button",
      {
        disabled: !!readOnlyReason,
        "aria-label": "Refresh graph",
        onClick: onRefresh,
        className: "p-1.5 text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors",
        title: readOnlyReason || "Refresh graph",
        children: /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" }) })
      }
    ),
    /* @__PURE__ */ jsx2(
      "button",
      {
        onClick: onToggleFullscreen,
        className: "p-1.5 text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-white hover:bg-muted dark:hover:bg-slate-700 rounded transition-colors",
        title: isFullscreen ? "Exit fullscreen (Esc)" : "Enter fullscreen",
        children: isFullscreen ? (
          /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M9 9V4m0 5H4m0 0l5-5M15 9h5m-5 0V4m0 5l5-5M9 15v5m0-5H4m0 0l5 5M15 15h5m-5 0v5m0-5l5 5" }) })
        ) : (
          /* @__PURE__ */ jsx2("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx2("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5h-4m4 0v-4m0 4l-5-5" }) })
        )
      }
    ),
    rightActions ? /* @__PURE__ */ jsx2("div", { className: "flex items-center gap-1", children: rightActions }) : null
  ] });
}

init_host_storage();

init_host_storage();

var graph_colors_default = { memoryTypes: { semantic: "#f59e0b", episodic: "#f97316", procedural: "#ef4444", pending: "#fb923c", zettel: "#eab308", decision: "#8b5cf6", reasoning: "#6366f1", opinion: "#ec4899", observation: "#06b6d4", code: "#a78bfa" }, entityTypes: { concept: "#3b82f6", person: "#f472b6", organization: "#a855f7", location: "#10b981", event: "#6366f1", tool: "#06b6d4", skill: "#14b8a6", technology: "#0ea5e9", temporal: "#d946ef", activity: "#84cc16", category: "#8b5cf6", work_of_art: "#d946ef", product: "#22d3ee", document: "#a3e635" }, special: { grounding: "#9ca3af", default: "#94a3b8", memory: "#f59e0b" }, originPrefixes: { user: null, conversation: "#6366f1", code: "#22c55e", evolver: "#f59e0b", enricher: "#14b8a6", hook: "#9ca3af", import: "#3b82f6", unknown: "#ef4444" }, decisionStatus: { active: "#10b981", superseded: "#f59e0b", retracted: "#ef4444", pending: "#94a3b8", unknown: "#ef4444" }, decisionEdges: { SUPERSEDES: "#f59e0b", CONFLICTS_WITH: "#ef4444", CHAIN_HIGHLIGHT: "#fbbf24" } };

var graph_annotations_default = { annotationKinds: { diff: { description: "A/B comparison annotations", values: ["only_a", "only_b", "common", "modified"], channels: ["fill", "border"], labels: { only_a: "Only in A", only_b: "Only in B", common: "In both", modified: "Modified" } }, provenance: { description: "Origin of the node/edge", values: ["extractor", "evolver", "manual", "grounding"], channels: ["fill", "opacity"], labels: { extractor: "Extracted", evolver: "Evolved", manual: "Manual", grounding: "Grounded" } }, confidence: { description: "Confidence level buckets", values: ["high", "medium", "low", "unscored"], channels: ["fill", "opacity"], labels: { high: "High confidence", medium: "Medium confidence", low: "Low confidence", unscored: "Unscored" } }, ontology_status: { description: "Ontology type governance status", values: ["confirmed", "provisional", "seed", "unknown"], channels: ["fill", "border", "badge"], labels: { confirmed: "Confirmed type", provisional: "Provisional type", seed: "Seed type", unknown: "Unknown type" } }, pipeline_stage: { description: "Pipeline stage that created or last modified the element", values: ["classify", "extract", "store", "link", "enrich", "ground", "evolve"], channels: ["fill", "opacity"], labels: { classify: "Classify", extract: "Extract", store: "Store", link: "Link", enrich: "Enrich", ground: "Ground", evolve: "Evolve" } }, search_match: { description: "Search result relevance — channel-locked to overlay, does not compete in precedence", values: ["exact", "partial", "none"], channels: ["overlay"], channelLocked: true, labels: { exact: "Exact match", partial: "Partial match", none: "No match" } } }, colors: { diff: { only_a: "#ef4444", only_b: "#22c55e", common: "#6b7280", modified: "#f59e0b" }, provenance: { extractor: "#06b6d4", evolver: "#a855f7", manual: "#3b82f6", grounding: "#9ca3af" }, confidence: { high: "#22c55e", medium: "#f59e0b", low: "#ef4444", unscored: "#6b7280" }, ontology_status: { confirmed: "#3b82f6", provisional: "#f59e0b", seed: "#9ca3af", unknown: "#ef4444" }, pipeline_stage: { classify: "#8b5cf6", extract: "#06b6d4", store: "#f59e0b", link: "#3b82f6", enrich: "#22c55e", ground: "#9ca3af", evolve: "#a855f7" }, search_match: { exact: { color: "#fbbf24", opacity: 0.3, padding: 6 }, partial: { color: "#fcd34d", opacity: 0.15, padding: 4 }, none: { color: "transparent", opacity: 0, padding: 0 } } }, borders: { diff: { only_a: { style: "dashed", color: "#ef4444", width: 2 }, only_b: { style: "solid", color: "#22c55e", width: 2 }, common: { style: "solid", color: "#6b7280", width: 0 }, modified: { style: "dotted", color: "#f59e0b", width: 2 } }, ontology_status: { confirmed: { style: "solid", color: "#3b82f6", width: 2 }, provisional: { style: "dashed", color: "#f59e0b", width: 2 }, seed: { style: "dotted", color: "#9ca3af", width: 1 }, unknown: { style: "dashed", color: "#ef4444", width: 1 } } }, visualChannels: ["fill", "border", "badge", "glyph", "opacity", "pattern", "overlay"], defaultPrecedence: ["diff", "ontology_status", "confidence", "provenance", "pipeline_stage"], channelLockedKinds: { search_match: "overlay" }, annotationScopes: ["session", "derived", "persisted"], legendItem: { kind: { type: "string", description: "Annotation kind (e.g., 'diff')" }, key: { type: "string", description: "Kind-specific value (e.g., 'only_a')" }, label: { type: "string", description: "Human-readable label" }, color: { type: "string", description: "Hex color for swatch" }, count: { type: "number", description: "Number of elements with this annotation" }, styleToken: { type: "string", description: "Channel-scoped Cytoscape class (e.g., 'anno-fill-diff-only_a')" } }, classPrefix: "anno-", classFormat: "anno-{channel}-{kind}-{value}" };

var MEMORY_COLORS = {
  memory: graph_colors_default.special.memory,
  ...graph_colors_default.memoryTypes
};
var ENTITY_COLORS = { ...graph_colors_default.entityTypes };
var SPECIAL_COLORS = {
  grounding: graph_colors_default.special.grounding,
  default: graph_colors_default.special.default
};
var ORIGIN_BORDER_COLORS = { ...graph_colors_default.originPrefixes || {}, unknown: null };
var PREFIX_GROUP_MAP = {
  cli: "user",
  api: "user",
  mcp: "user",
  structured: "hook",
  user: "user",
  conversation: "conversation",
  code: "code",
  evolver: "evolver",
  enricher: "enricher",
  hook: "hook",
  import: "import"
};
function getOriginPrefix(origin) {
  if (!origin || origin === "unknown") return "unknown";
  const raw = origin.split(":")[0];
  return PREFIX_GROUP_MAP[raw] ?? "unknown";
}
function getOriginBorderColor(origin) {
  const prefix = getOriginPrefix(origin);
  return ORIGIN_BORDER_COLORS[prefix] ?? null;
}
function getNodeColor(type, category) {
  if (category === "memory" || MEMORY_COLORS[type]) return MEMORY_COLORS[type] || MEMORY_COLORS.memory;
  if (ENTITY_COLORS[type]) return ENTITY_COLORS[type];
  if (SPECIAL_COLORS[type]) return SPECIAL_COLORS[type];
  return SPECIAL_COLORS.default;
}
function desaturateColor(hex, ratio) {
  if (!hex || !hex.startsWith("#") || hex.length < 7) return hex;
  const grey = [148, 163, 184];
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const nr = Math.round(r + (grey[0] - r) * ratio);
  const ng = Math.round(g + (grey[1] - g) * ratio);
  const nb = Math.round(b + (grey[2] - b) * ratio);
  return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
}
var DARK_PANEL = [30, 41, 59];
var TINT = 34 / 255;
function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => v / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function textOnDark(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return hex;
  const own = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ground = luminance(own.map((v, i) => v * TINT + DARK_PANEL[i] * (1 - TINT)));
  let text = own;
  for (let mix = 0.05; mix < 1 && (luminance(text) + 0.05) / (ground + 0.05) < 4.6; mix += 0.05) {
    text = own.map((v) => Math.round(v + (255 - v) * mix));
  }
  return `#${text.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
var ALL_MEMORY_TYPES = Object.keys(MEMORY_COLORS);
var ALL_ENTITY_TYPES = Object.keys(ENTITY_COLORS);
var MEMORY_TYPE_SET = new Set(ALL_MEMORY_TYPES.filter((t) => t !== "memory"));
var ANNOTATION_COLORS = graph_annotations_default.colors;
var ANNOTATION_BORDERS = graph_annotations_default.borders;
var ANNOTATION_KINDS = Object.keys(graph_annotations_default.annotationKinds);
var ANNOTATION_PRECEDENCE = graph_annotations_default.defaultPrecedence;
var CHANNEL_LOCKED_KINDS = graph_annotations_default.channelLockedKinds;

import { jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
function FilterPanel({
  filters,
  onClose,
  searchBar,
  typeCounts
}) {
  const {
    activeMemoryTypes,
    activeEntityTypes,
    activeEdgeTypes,
    availableTypes,
    toggleMemoryType,
    toggleEntityType,
    toggleRelationType,
    selectAllMemoryTypes,
    deselectAllMemoryTypes,
    selectAllEntityTypes,
    deselectAllEntityTypes,
    selectAllRelationTypes,
    deselectAllRelationTypes,
    cascadeEdgeFilter,
    toggleCascadeEdgeFilter
  } = filters;
  const counts = typeCounts || {};
  return /* @__PURE__ */ jsxs3("div", { "data-testid": "graph-filter-panel", className: "w-56 bg-card dark:bg-slate-800 border-r border-border dark:border-slate-700 shrink-0 flex flex-col", children: [
    /* @__PURE__ */ jsxs3("div", { className: "flex items-center justify-between p-3 border-b border-border dark:border-slate-700", children: [
      /* @__PURE__ */ jsx3("span", { className: "text-sm font-medium text-foreground dark:text-slate-200", children: "Filters" }),
      /* @__PURE__ */ jsx3(
        "button",
        {
          onClick: onClose,
          className: "text-muted-foreground dark:text-slate-500 hover:text-foreground dark:hover:text-slate-300 transition-colors",
          children: /* @__PURE__ */ jsx3("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx3("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) })
        }
      )
    ] }),
    /* @__PURE__ */ jsxs3("div", { className: "p-3 flex-1 overflow-y-auto space-y-4", children: [
      searchBar ? /* @__PURE__ */ jsx3("section", { children: searchBar }) : null,
      availableTypes.memoryTypes.length > 0 && /* @__PURE__ */ jsxs3("section", { children: [
        /* @__PURE__ */ jsxs3("div", { className: "flex items-center justify-between mb-2", children: [
          /* @__PURE__ */ jsx3("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider", children: "Memory Types" }),
          /* @__PURE__ */ jsxs3("div", { className: "flex gap-1", children: [
            /* @__PURE__ */ jsx3("button", { onClick: selectAllMemoryTypes, className: "text-[10px] text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300", children: "All" }),
            /* @__PURE__ */ jsx3("span", { className: "text-muted-foreground dark:text-slate-400", children: "|" }),
            /* @__PURE__ */ jsx3("button", { onClick: deselectAllMemoryTypes, className: "text-[10px] text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300", children: "None" })
          ] })
        ] }),
        /* @__PURE__ */ jsx3("div", { className: "space-y-1", children: availableTypes.memoryTypes.map((type) => /* @__PURE__ */ jsx3(
          TypeCheckbox,
          {
            type,
            color: getNodeColor(type, "memory"),
            checked: activeMemoryTypes.has(type),
            onChange: () => toggleMemoryType(type),
            count: counts[type]
          },
          type
        )) })
      ] }),
      availableTypes.entityTypes.length > 0 && /* @__PURE__ */ jsxs3("section", { children: [
        /* @__PURE__ */ jsxs3("div", { className: "flex items-center justify-between mb-2", children: [
          /* @__PURE__ */ jsx3("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider", children: "Entity Types" }),
          /* @__PURE__ */ jsxs3("div", { className: "flex gap-1", children: [
            /* @__PURE__ */ jsx3("button", { onClick: selectAllEntityTypes, className: "text-[10px] text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300", children: "All" }),
            /* @__PURE__ */ jsx3("span", { className: "text-muted-foreground dark:text-slate-400", children: "|" }),
            /* @__PURE__ */ jsx3("button", { onClick: deselectAllEntityTypes, className: "text-[10px] text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300", children: "None" })
          ] })
        ] }),
        /* @__PURE__ */ jsx3("div", { className: "space-y-1", children: availableTypes.entityTypes.map((type) => /* @__PURE__ */ jsx3(
          TypeCheckbox,
          {
            type,
            color: getNodeColor(type, "entity"),
            checked: activeEntityTypes.has(type),
            onChange: () => toggleEntityType(type),
            count: counts[type]
          },
          type
        )) })
      ] }),
      availableTypes.relationTypes.length > 0 && /* @__PURE__ */ jsxs3("section", { children: [
        /* @__PURE__ */ jsxs3("div", { className: "flex items-center justify-between mb-2", children: [
          /* @__PURE__ */ jsx3("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider", children: "Relations" }),
          /* @__PURE__ */ jsxs3("div", { className: "flex gap-1", children: [
            /* @__PURE__ */ jsx3("button", { onClick: selectAllRelationTypes, className: "text-[10px] text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300", children: "All" }),
            /* @__PURE__ */ jsx3("span", { className: "text-muted-foreground dark:text-slate-400", children: "|" }),
            /* @__PURE__ */ jsx3("button", { onClick: deselectAllRelationTypes, className: "text-[10px] text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300", children: "None" })
          ] })
        ] }),
        /* @__PURE__ */ jsx3("div", { className: "space-y-1", children: availableTypes.relationTypes.map((type) => /* @__PURE__ */ jsx3(
          TypeCheckbox,
          {
            type,
            color: tokenColor("muted-foreground", "#64748b"),
            checked: activeEdgeTypes.has(type),
            onChange: () => toggleRelationType(type),
            count: counts[type]
          },
          type
        )) }),
        /* @__PURE__ */ jsxs3("label", { className: "flex items-center gap-2 mt-2 pt-2 border-t border-border/50 dark:border-slate-700/50 py-0.5 px-1 rounded hover:bg-muted/50 dark:hover:bg-slate-700/50 cursor-pointer transition-colors", children: [
          /* @__PURE__ */ jsx3(
            "input",
            {
              type: "checkbox",
              checked: cascadeEdgeFilter,
              onChange: toggleCascadeEdgeFilter,
              className: "sr-only"
            }
          ),
          /* @__PURE__ */ jsx3(
            "div",
            {
              className: `w-3 h-3 rounded-sm border flex items-center justify-center transition-colors ${cascadeEdgeFilter ? "border-transparent bg-blue-500" : "border-input dark:border-slate-500 bg-transparent"}`,
              children: cascadeEdgeFilter && /* @__PURE__ */ jsx3("svg", { className: "w-2 h-2 text-foreground dark:text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: 4, children: /* @__PURE__ */ jsx3("path", { strokeLinecap: "round", strokeLinejoin: "round", d: "M5 13l4 4L19 7" }) })
            }
          ),
          /* @__PURE__ */ jsx3("span", { className: "text-[10px] text-muted-foreground dark:text-slate-400", children: "Hide orphaned nodes" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx3("div", { className: "border-t border-border dark:border-slate-700 p-2 bg-card/95 dark:bg-slate-800/95", children: /* @__PURE__ */ jsxs3("p", { className: "text-[11px] text-muted-foreground dark:text-slate-400 text-center select-none", children: [
      "Press ",
      /* @__PURE__ */ jsx3("span", { className: "text-foreground dark:text-slate-300", children: "?" }),
      " for shortcuts"
    ] }) })
  ] });
}
function TypeCheckbox({ type, color, checked, onChange, count }) {
  return /* @__PURE__ */ jsxs3("label", { className: "flex items-center gap-2 py-0.5 px-1 rounded hover:bg-muted/50 dark:hover:bg-slate-700/50 cursor-pointer transition-colors", children: [
    /* @__PURE__ */ jsx3(
      "input",
      {
        type: "checkbox",
        checked,
        onChange,
        className: "sr-only"
      }
    ),
    /* @__PURE__ */ jsx3(
      "div",
      {
        className: `w-3 h-3 rounded-sm border flex items-center justify-center transition-colors ${checked ? "border-transparent" : "border-input dark:border-slate-500 bg-transparent"}`,
        style: { backgroundColor: checked ? color : void 0 },
        children: checked && /* @__PURE__ */ jsx3("svg", { className: "w-2 h-2 text-foreground dark:text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: 4, children: /* @__PURE__ */ jsx3("path", { strokeLinecap: "round", strokeLinejoin: "round", d: "M5 13l4 4L19 7" }) })
      }
    ),
    /* @__PURE__ */ jsx3("span", { className: "text-xs text-foreground dark:text-slate-300 capitalize flex-1", children: type.replace(/_/g, " ") }),
    count != null && /* @__PURE__ */ jsx3("span", { className: "text-[10px] text-muted-foreground dark:text-slate-400 tabular-nums", children: count })
  ] });
}

init_host_storage();
import { useState as useState6, useEffect as useEffect4 } from "react";

init_host_storage();

var origin_contract_default = { origins: { "cli:add": { tier: 1, description: "CLI add command" }, "cli:watch": { tier: 1, description: "CLI watch auto-ingest" }, "api:ingest": { tier: 1, description: "REST API ingest" }, "api:add": { tier: 1, description: "REST API add" }, "mcp:memory_add": { tier: 2, description: "MCP memory_add tool" }, "mcp:memory_save": { tier: 2, description: "MCP memory_save tool" }, "mcp:memory_save_document": { tier: 2, description: "MCP memory_save_document tool" }, "mcp:memory_save_conversation": { tier: 2, description: "MCP memory_save_conversation tool" }, "conversation:distill": { tier: 3, description: "MCP distillation turns" }, "evolver:episodic_to_semantic": { tier: 2, description: "Episodic graduated to semantic" }, "evolver:working_to_episodic": { tier: 2, description: "Working buffer summarized" }, "evolver:working_to_procedural": { tier: 2, description: "Procedural pattern extracted" }, "evolver:episodic_to_zettel": { tier: 2, description: "Episodic refined to zettel" }, "evolver:opinion_synthesis": { tier: 3, description: "Opinion synthesized" }, "evolver:observation_synthesis": { tier: 3, description: "Observation synthesized" }, "evolver:opinion_reinforcement": { tier: 3, description: "Opinion confidence updated" }, "evolver:decision_confidence": { tier: 3, description: "Decision confidence adjusted" }, "code:index": { tier: 1, description: "Directly indexed code entities" }, "code:derived": { tier: 2, description: "Code-derived insights" }, "hook:session_end": { tier: 4, description: "Session-end hook persist" }, "structured:anchor": { tier: 4, description: "Structured anchor ingestion" }, unknown: { tier: 4, description: "Untagged write path (bug)" } }, tiers: { "1": { label: "User content", recall_default: true, search_default: true }, "2": { label: "Graduated evolved", recall_default: true, search_default: true }, "3": { label: "Speculative derived", recall_default: false, search_default: true }, "4": { label: "System infrastructure", recall_default: false, search_default: false } } };

var tierCache = /* @__PURE__ */ new Map();
var GROUP_TIERS = {
  user: 1,
  conversation: 3,
  code: 1,
  evolver: 2,
  enricher: 3,
  hook: 4,
  import: 1,
  unknown: 4
};
function getOriginTier(origin) {
  if (!origin) return 4;
  if (tierCache.has(origin)) return tierCache.get(origin);
  if (origin_contract_default.origins[origin]) {
    const tier = origin_contract_default.origins[origin].tier;
    tierCache.set(origin, tier);
    return tier;
  }
  for (const [fullOrigin, info] of Object.entries(origin_contract_default.origins)) {
    if (origin.startsWith(fullOrigin + ":") || fullOrigin.startsWith(origin + ":")) {
      tierCache.set(origin, info.tier);
      return info.tier;
    }
  }
  if (GROUP_TIERS[origin] !== void 0) {
    tierCache.set(origin, GROUP_TIERS[origin]);
    return GROUP_TIERS[origin];
  }
  tierCache.set(origin, 4);
  return 4;
}
function getTierLabel(tier) {
  return origin_contract_default.tiers[String(tier)]?.label ?? "Unknown";
}

init_host_storage();
import { useState as useState2, useEffect as useEffect2, useRef as useRef2 } from "react";

init_host_storage();
async function searchWikipedia(entityName) {
  const encoded = encodeURIComponent(entityName);
  const searchRes = await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encoded}&limit=5&format=json&origin=*`);
  if (!searchRes.ok) throw new Error("Wikipedia search failed.");
  const [, titles, , urls] = await searchRes.json();
  if (!titles || titles.length === 0) return [];
  const results = await Promise.all(
    titles.slice(0, 5).map(async (title, i) => {
      try {
        const summaryRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
        if (!summaryRes.ok) return { title, url: urls[i], summary: "", categories: [] };
        const data = await summaryRes.json();
        return {
          title: data.title || title,
          summary: data.extract || "",
          url: data.content_urls?.desktop?.page || urls[i],
          categories: [],
          description: data.description || ""
        };
      } catch {
        return { title, url: urls[i], summary: "", categories: [] };
      }
    })
  );
  return results;
}

function useEntityCorrections({ node, adapter, onNodeUpdate }) {
  const [typeDropdownOpen, setTypeDropdownOpen] = useState2(false);
  const [customType, setCustomType] = useState2("");
  const [editingLabel, setEditingLabel] = useState2(false);
  const [labelValue, setLabelValue] = useState2("");
  const [typeSaved, setTypeSaved] = useState2(false);
  const [labelSaved, setLabelSaved] = useState2(false);
  const [saving, setSaving] = useState2(false);
  const [correctionError, setCorrectionError] = useState2(null);
  const [groundingError, setGroundingError] = useState2(null);
  const [wikiError, setWikiError] = useState2(null);
  const savingRef = useRef2(false);
  const saveTimer = useRef2(null);
  useEffect2(() => () => clearTimeout(saveTimer.current), []);
  const [grounding, setGrounding] = useState2(null);
  const [groundingLoading, setGroundingLoading] = useState2(false);
  const [wikiResults, setWikiResults] = useState2(null);
  const [wikiLoading, setWikiLoading] = useState2(false);
  const [showWikiOverlay, setShowWikiOverlay] = useState2(false);
  const labelInputRef = useRef2(null);
  const nodeId = node?.id;
  useEffect2(() => {
    setTypeDropdownOpen(false);
    setEditingLabel(false);
    setTypeSaved(false);
    setLabelSaved(false);
    setGrounding(null);
    setShowWikiOverlay(false);
    setWikiResults(null);
  }, [nodeId]);
  useEffect2(() => {
    if (!nodeId || !adapter?.getGroundingStatus) return;
    setGroundingError(null);
    let cancelled = false;
    setGroundingLoading(true);
    adapter.getGroundingStatus(nodeId).then((data) => {
      if (!cancelled) setGrounding(data);
    }).catch(() => {
      if (!cancelled) setGroundingError("Could not load grounding status.");
    }).finally(() => {
      if (!cancelled) setGroundingLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [nodeId, adapter]);
  useEffect2(() => {
    if (editingLabel && labelInputRef.current) {
      labelInputRef.current.focus();
      labelInputRef.current.select();
    }
  }, [editingLabel]);
  async function saveCorrection(updates, setSaved, learnRename) {
    if (savingRef.current || !adapter?.updateEntityNode) return;
    savingRef.current = true;
    setSaving(true);
    setCorrectionError(null);
    setTypeSaved(false);
    setLabelSaved(false);
    clearTimeout(saveTimer.current);
    try {
      await adapter.updateEntityNode(node.id, updates);
      const displayUpdates = updates.entity_type ? { ...updates, type: updates.entity_type } : updates;
      onNodeUpdate?.(node.id, displayUpdates);
      if (learnRename && adapter.createOntologyPattern) {
        try {
          await adapter.createOntologyPattern(updates.label, node.type, 1);
        } catch {
          setCorrectionError("Name saved. Could not update the ontology pattern.");
          return;
        }
      }
      setSaved(true);
      saveTimer.current = setTimeout(() => setSaved(false), 1500);
    } catch {
      setCorrectionError("Could not save the entity change.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  async function handleTypeChange(newType) {
    setTypeDropdownOpen(false);
    setCustomType("");
    if (!newType || newType === node.type) return;
    await saveCorrection({ entity_type: newType }, setTypeSaved, false);
  }
  async function handleLabelSave() {
    setEditingLabel(false);
    const newLabel = labelValue.trim();
    if (!newLabel || newLabel === node.label) return;
    await saveCorrection({ label: newLabel }, setLabelSaved, true);
  }
  async function handleGround() {
    setWikiLoading(true);
    setWikiError(null);
    setShowWikiOverlay(true);
    try {
      const results = await searchWikipedia(node.label);
      setWikiResults(Array.isArray(results) ? results : []);
    } catch {
      setWikiError("Could not search Wikipedia.");
    } finally {
      setWikiLoading(false);
    }
  }
  async function handleUnground() {
    try {
      await adapter.removeGrounding(node.id);
      setGrounding({ grounded: false, wikipedia: null });
    } catch {
      setGroundingError("Could not remove grounding.");
    }
  }
  async function handleGroundAccept() {
    setWikiError("Saving a Wikipedia match is coming soon.");
  }
  return {
    typeDropdownOpen,
    setTypeDropdownOpen,
    customType,
    setCustomType,
    editingLabel,
    setEditingLabel,
    labelValue,
    setLabelValue,
    typeSaved,
    labelSaved,
    saving,
    correctionError,
    groundingError,
    wikiError,
    grounding,
    groundingLoading,
    wikiResults,
    wikiLoading,
    showWikiOverlay,
    setShowWikiOverlay,
    labelInputRef,
    handleTypeChange,
    handleLabelSave,
    handleGround,
    handleUnground,
    handleGroundAccept
  };
}

init_host_storage();
import { useState as useState3 } from "react";
import { jsx as jsx4, jsxs as jsxs4 } from "react/jsx-runtime";
function WikipediaOverlay({ results, onAccept, onCancel, loading, error }) {
  const [selectedIdx, setSelectedIdx] = useState3(0);
  if (error) {
    return /* @__PURE__ */ jsxs4("div", { role: "alert", className: "text-xs", children: [
      error,
      " ",
      /* @__PURE__ */ jsx4("button", { onClick: onCancel, children: "Close" })
    ] });
  }
  if (loading) {
    return /* @__PURE__ */ jsx4("div", { className: "mt-3 p-3 bg-background/80 dark:bg-slate-900/80 border border-input dark:border-slate-600 rounded-lg", children: /* @__PURE__ */ jsxs4("div", { className: "flex items-center gap-2 text-xs text-muted-foreground dark:text-slate-400", children: [
      /* @__PURE__ */ jsx4("div", { className: "w-3 h-3 border-2 border-blue-300 dark:border-blue-400 border-t-transparent rounded-full animate-spin" }),
      "Searching Wikipedia..."
    ] }) });
  }
  if (!results || results.length === 0) {
    return /* @__PURE__ */ jsxs4("div", { className: "mt-3 p-3 bg-background/80 dark:bg-slate-900/80 border border-input dark:border-slate-600 rounded-lg", children: [
      /* @__PURE__ */ jsx4("p", { className: "text-xs text-muted-foreground dark:text-slate-400", children: "No Wikipedia results found." }),
      /* @__PURE__ */ jsx4(
        "button",
        {
          onClick: onCancel,
          className: "mt-2 text-xs text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300 transition-colors",
          children: "Close"
        }
      )
    ] });
  }
  const selected = results[selectedIdx];
  return /* @__PURE__ */ jsxs4("div", { className: "mt-3 p-3 bg-background/80 dark:bg-slate-900/80 border border-input dark:border-slate-600 rounded-lg space-y-3", children: [
    /* @__PURE__ */ jsxs4("div", { className: "flex items-center justify-between", children: [
      /* @__PURE__ */ jsx4("h4", { className: "text-xs font-semibold text-foreground dark:text-slate-300 uppercase tracking-wider", children: "Wikipedia Grounding" }),
      /* @__PURE__ */ jsx4(
        "button",
        {
          onClick: onCancel,
          className: "text-muted-foreground dark:text-slate-500 hover:text-foreground dark:hover:text-slate-300 transition-colors",
          children: /* @__PURE__ */ jsx4("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx4("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) })
        }
      )
    ] }),
    results.length > 1 && /* @__PURE__ */ jsx4("div", { className: "space-y-1 max-h-32 overflow-y-auto", children: results.map((r, i) => /* @__PURE__ */ jsxs4(
      "button",
      {
        onClick: () => setSelectedIdx(i),
        className: `w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${i === selectedIdx ? "bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-600/30" : "text-muted-foreground dark:text-slate-400 hover:bg-card dark:hover:bg-slate-800"}`,
        children: [
          /* @__PURE__ */ jsx4("span", { className: "font-medium", children: r.title }),
          (r.description || r.summary) && /* @__PURE__ */ jsxs4("span", { className: "text-muted-foreground dark:text-slate-400 ml-1", children: [
            "— ",
            (r.description || r.summary).substring(0, 60),
            (r.description || r.summary).length > 60 ? "..." : ""
          ] })
        ]
      },
      i
    )) }),
    selected && /* @__PURE__ */ jsxs4("div", { className: "space-y-2", children: [
      /* @__PURE__ */ jsx4("h5", { className: "text-xs font-medium text-foreground dark:text-slate-200", children: selected.title }),
      selected.summary && /* @__PURE__ */ jsx4("p", { className: "text-xs text-muted-foreground dark:text-slate-400 leading-relaxed max-h-24 overflow-y-auto", children: selected.summary }),
      selected.categories && selected.categories.length > 0 && /* @__PURE__ */ jsx4("div", { className: "flex flex-wrap gap-1", children: selected.categories.slice(0, 5).map((cat, i) => /* @__PURE__ */ jsx4(
        "span",
        {
          className: "text-[10px] px-1.5 py-0.5 bg-muted dark:bg-slate-700 text-muted-foreground dark:text-slate-300 rounded",
          children: cat
        },
        i
      )) }),
      selected.url && /* @__PURE__ */ jsxs4(
        "a",
        {
          href: selected.url,
          target: "_blank",
          rel: "noopener noreferrer",
          className: "inline-flex items-center gap-1 text-[10px] text-blue-700 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors",
          children: [
            /* @__PURE__ */ jsx4("svg", { className: "w-3 h-3", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx4("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" }) }),
            "Wikipedia"
          ]
        }
      ),
      selected.suggested_type && /* @__PURE__ */ jsxs4("div", { className: "flex items-center gap-1.5 px-2 py-1 bg-amber-100 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700/30 rounded text-[10px] text-amber-700 dark:text-amber-400", children: [
        /* @__PURE__ */ jsx4("svg", { className: "w-3 h-3 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx4("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" }) }),
        "Suggests type: ",
        /* @__PURE__ */ jsx4("span", { className: "font-medium", children: selected.suggested_type })
      ] })
    ] }),
    /* @__PURE__ */ jsxs4("div", { className: "flex gap-2 pt-1", children: [
      /* @__PURE__ */ jsx4(
        "button",
        {
          disabled: !onAccept,
          onClick: () => onAccept?.(selected),
          className: "flex-1 px-3 py-1.5 text-xs font-medium bg-green-600/20 text-green-700 dark:text-green-400 border border-green-300 dark:border-green-600/30 rounded hover:bg-green-600/30 transition-colors",
          children: onAccept ? "Accept" : "Accept unavailable until article matches can be saved"
        }
      ),
      /* @__PURE__ */ jsx4(
        "button",
        {
          onClick: onCancel,
          className: "flex-1 px-3 py-1.5 text-xs font-medium bg-muted dark:bg-slate-700 text-muted-foreground dark:text-slate-300 border border-input dark:border-slate-600 rounded hover:bg-accent dark:hover:bg-slate-600 transition-colors",
          children: "Cancel"
        }
      )
    ] })
  ] });
}

init_host_storage();

init_host_storage();
import { useLayoutEffect, useRef as useRef3, useState as useState4 } from "react";

init_host_storage();

init_host_storage();
var STEP_MS = 450;
var MAX_MS = 4e3;
var effectRelation = /* @__PURE__ */ new Map([["derived_from", "comes_from"], ["replaces", "supersedes"]]);
function planRipple(snapshot, canvasIds, canvasEdges, reducedMotion = false) {
  const nodes = indexedNodes(snapshot);
  const visible = new Set(canvasIds);
  let maxHop = 1;
  const overflow = (snapshot.overflow || []).reduce((sum, row) => sum + row.count, 0);
  let offScreen = overflow;
  for (const node of nodes.values()) {
    maxHop = Math.max(maxHop, node.hop);
    if (!visible.has(node.id) && node.id !== snapshot.focus) offScreen++;
  }
  const step = reducedMotion ? 0 : Math.min(STEP_MS, MAX_MS / maxHop);
  const events = [];
  for (const { id, hop, kind } of nodes.values()) {
    if (visible.has(id)) events.push({ element: "node", id, kind, at: hop * step });
  }
  const links = edgeEvents(snapshot.data.edges, canvasEdges, nodes, visible, step);
  const ordered = events.concat(links).sort((a, b) => a.at - b.at);
  return { events: ordered, offScreen, affected: nodes.size - 1 + overflow };
}
function indexedNodes(snapshot) {
  const kinds = new Map((snapshot.review || []).filter((r) => r.state !== "reviewed").map((r) => [r.id, "review"]));
  for (const { id } of snapshot.conflicts || []) kinds.set(id, "conflict");
  for (const id of snapshot.replaces || []) kinds.set(id, "replaced");
  const nodes = /* @__PURE__ */ new Map([[snapshot.focus, { id: snapshot.focus, hop: 0, kind: "focus" }]]);
  for (const { id, hop, retirement } of snapshot.data.nodes) {
    if (!Number.isInteger(hop) || hop <= 0 || nodes.get(id)?.hop <= hop) continue;
    const kind = retirement === "replaced" ? "replaced" : kinds.get(id) || "affected";
    nodes.set(id, { id, hop, kind });
  }
  return nodes;
}
function edgeKey({ source, target, type }) {
  const name = type?.toLowerCase();
  return JSON.stringify([source, target, effectRelation.get(name) || name]);
}
function edgeEvents(snapshotEdges, canvasEdges, nodes, visible, step) {
  const keys = new Set(snapshotEdges.map(edgeKey));
  const ids = new Set(snapshotEdges.map((edge) => edge.id));
  const events = [];
  for (const edge of canvasEdges) {
    if (!ids.has(edge.id) && !keys.has(edgeKey(edge))) continue;
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    if (!source || !target || source === target || !visible.has(source.id) || !visible.has(target.id)) continue;
    const far = source.hop > target.hop ? source : target;
    events.push({ element: "edge", id: edge.id, kind: far.kind, at: (far.hop - 0.2) * step });
  }
  return events;
}

var classes = "ripple-muted ripple-focus ripple-affected ripple-review ripple-conflict ripple-replaced ripple-flash";
var FLASH_MS = 160;
function playRipple(cy, snapshot, onProjection) {
  const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const started = performance.now();
  let cancelFrame, refreshFrame;
  let hidden = /* @__PURE__ */ new Map();
  function project() {
    refreshFrame = void 0;
    cancelFrame?.();
    if (cy.destroyed()) return;
    const nodes = cy.nodes();
    hidden = new Map(nodes.map((n) => [n.id(), n.hasClass("dimmed")]));
    const ids = nodes.filter((n) => n.visible()).map((n) => n.id());
    const edges = cy.edges(":visible").map((e) => e.data());
    const plan = planRipple(snapshot, ids, edges, motion?.matches);
    onProjection({ offScreen: plan.offScreen, empty: plan.affected === 0 });
    cy.batch(() => {
      cy.elements().removeClass(classes);
      if (plan.affected) cy.elements().addClass("ripple-muted");
    });
    if (plan.affected) cancelFrame = animate(cy, snapshot.focus, plan.events, started, motion?.matches);
  }
  function refresh(event) {
    const el = event?.target;
    if (event?.type === "style" && (!el.isNode?.() || hidden.get(el.id()) === el.hasClass("dimmed"))) return;
    if (refreshFrame == null) refreshFrame = requestAnimationFrame(project);
  }
  project();
  cy.on("add remove style", refresh);
  motion?.addEventListener("change", refresh);
  return () => {
    cy.off("add remove style", refresh);
    motion?.removeEventListener("change", refresh);
    cancelAnimationFrame(refreshFrame);
    cancelFrame?.();
    if (!cy.destroyed()) cy.elements().removeClass(classes);
  };
}
function animate(cy, focus, arrivals, started, reduced) {
  const end = arrivals.at(-1)?.at || 0;
  const ring = reduced ? null : sourceRing(cy, focus, arrivals);
  let next = 0, settled = 0, frame;
  function draw() {
    const elapsed = performance.now() - started;
    cy.batch(() => {
      while (next < arrivals.length && arrivals[next].at <= elapsed) {
        const { id, kind } = arrivals[next++];
        const el = cy.getElementById(id).removeClass("ripple-muted").addClass("ripple-" + kind);
        if (!reduced) el.addClass("ripple-flash");
      }
      while (!reduced && settled < next && arrivals[settled].at + FLASH_MS <= elapsed) {
        cy.getElementById(arrivals[settled++].id).removeClass("ripple-flash");
      }
    });
    if (!reduced && elapsed < end + FLASH_MS) {
      ring?.draw(elapsed / (end + FLASH_MS));
      frame = requestAnimationFrame(draw);
    } else ring?.remove();
  }
  draw();
  return () => {
    cancelAnimationFrame(frame);
    ring?.remove();
  };
}
function sourceRing(cy, focus, arrivals) {
  const origin = cy.getElementById(focus);
  if (!origin.length || !origin.visible()) return;
  const ring = document.createElement("div");
  ring.className = "sm-ripple-ring";
  ring.setAttribute("aria-hidden", "true");
  cy.container().appendChild(ring);
  const start = origin.position();
  let reach = 40;
  for (const { element, id } of arrivals) {
    if (element !== "node") continue;
    const pos = cy.getElementById(id).position();
    reach = Math.max(reach, Math.hypot(pos.x - start.x, pos.y - start.y));
  }
  return {
    draw(progress) {
      const { x, y } = origin.renderedPosition();
      const radius = (origin.width() / 2 + progress * reach) * cy.zoom();
      ring.style.cssText = `left:${x}px;top:${y}px;width:${2 * radius}px;height:${2 * radius}px;opacity:${0.82 * (1 - progress)}`;
    },
    remove: () => ring.remove()
  };
}

import { jsx as jsx5, jsxs as jsxs5 } from "react/jsx-runtime";
var inFlight = /* @__PURE__ */ new WeakMap();
function RippleControl({ cy, id, adapter }) {
  const { status, projection, show, clear } = useRipple(cy, id, adapter);
  const busy = status === "loading";
  const ready = status === "ready";
  return /* @__PURE__ */ jsxs5("div", { className: "sm-ripple-controls", role: "group", "aria-label": "Decision ripple", children: [
    /* @__PURE__ */ jsxs5("button", { type: "button", disabled: busy, "aria-busy": busy, onClick: show, children: [
      busy && /* @__PURE__ */ jsx5("span", { className: "sm-ripple-spinner", "aria-hidden": "true" }),
      busy ? "Loading ripple…" : ready && !projection.empty ? "Replay" : "Show ripple"
    ] }),
    (busy || ready) && /* @__PURE__ */ jsx5("button", { type: "button", onClick: clear, children: "Clear" }),
    /* @__PURE__ */ jsxs5("span", { role: "status", children: [
      projection.empty && "This decision touches nothing yet",
      projection.offScreen > 0 && /* @__PURE__ */ jsxs5("span", { className: "sm-ripple-chip", children: [
        "+",
        projection.offScreen,
        " off screen"
      ] })
    ] }),
    status === "error" && /* @__PURE__ */ jsx5("span", { role: "alert", children: "Could not load this ripple. Try again." })
  ] });
}
function useRipple(cy, id, adapter) {
  const [status, setStatus] = useState4("idle");
  const [projection, setProjection] = useState4({});
  const [run, setRun] = useState4(null);
  const request = useRef3(null);
  useLayoutEffect(() => {
    clear();
    return () => {
      request.current = null;
    };
  }, [cy, id, adapter]);
  useLayoutEffect(() => {
    if (run) return playRipple(cy, run.snapshot, setProjection);
  }, [cy, run]);
  function clear() {
    request.current = null;
    setRun(null);
    setProjection({});
    setStatus("idle");
  }
  async function show() {
    if (request.current) return;
    if (run && !projection.empty) {
      setRun({ snapshot: run.snapshot });
      return;
    }
    const ticket = {};
    request.current = ticket;
    setStatus("loading");
    setProjection({});
    setRun(null);
    try {
      const current = () => request.current === ticket;
      const snapshot = await readSnapshot(cy, adapter, id, current);
      if (!current()) return;
      setRun({ snapshot });
      setStatus("ready");
    } catch {
      if (request.current === ticket) setStatus("error");
    } finally {
      if (request.current === ticket) request.current = null;
    }
  }
  return { status, projection, show, clear };
}
async function readSnapshot(cy, adapter, id, current) {
  const previous = inFlight.get(cy);
  if (previous?.current()) await previous.pending.catch(() => {
  });
  if (!current()) return;
  const pending = adapter.getDecisionEffects(id);
  const entry = { pending, current };
  inFlight.set(cy, entry);
  try {
    const snapshot = await pending;
    if (snapshot?.focus !== id || !Array.isArray(snapshot.data?.nodes) || !Array.isArray(snapshot.data?.edges)) {
      throw new Error("Incomplete decision effects");
    }
    return snapshot;
  } finally {
    if (inFlight.get(cy) === entry) inFlight.delete(cy);
  }
}

import { useEffect as useEffect3, useRef as useRef4, useState as useState5 } from "react";
import { Fragment, jsx as jsx6, jsxs as jsxs6 } from "react/jsx-runtime";
function DecisionDetailBlock({ node, rippleCanvas, adapter, onChainHighlight, onSelectId, toolsEnabled = true, quietTools = false, renderDecisionAction, daemon = false, decisionUnavailable = daemon ? "Unavailable through this daemon" : null }) {
  const [conflicts, setConflicts] = useState5(null);
  const [conflictError, setConflictError] = useState5(null);
  const [conflictLoading, setConflictLoading] = useState5(false);
  const [provenance, setProvenance] = useState5(null);
  const [provenanceLoading, setProvenanceLoading] = useState5(false);
  const [chainLoading, setChainLoading] = useState5(false);
  const [chainError, setChainError] = useState5(null);
  const chainRequest = useRef4(0);
  useEffect3(() => {
    setConflicts(null);
    setConflictError(null);
    setProvenance(null);
    if (onChainHighlight) onChainHighlight(null);
    return () => {
      chainRequest.current++;
      onChainHighlight?.(null);
    };
  }, [node?.id, onChainHighlight]);
  if (!isDecisionNode(node)) return null;
  const status = resolveDecisionStatus(node.status);
  const supersedes = Array.isArray(node.supersedes) ? node.supersedes : node.supersedes ? [node.supersedes] : [];
  const supersededBy = node.superseded_by || null;
  const handleHighlightChain = async () => {
    const request = ++chainRequest.current;
    const ids = new Set([node.id, ...supersedes, supersededBy].filter(Boolean));
    setChainError(null);
    setChainLoading(true);
    try {
      if (!daemon && adapter?.getDecisionCausalChain) {
        const chain = await adapter.getDecisionCausalChain(node.id);
        for (const direction of ["causes", "effects"]) {
          const pending = [...chain?.[direction] || []];
          while (pending.length) {
            const entry = pending.pop();
            if (entry.node_id) ids.add(entry.node_id);
            pending.push(...entry[direction] || []);
          }
        }
      }
      if (request === chainRequest.current) onChainHighlight?.([...ids]);
    } catch {
      if (request === chainRequest.current) setChainError("Could not load the decision chain.");
    } finally {
      if (request === chainRequest.current) setChainLoading(false);
    }
  };
  const handleClearChain = () => {
    chainRequest.current++;
    setChainLoading(false);
    setChainError(null);
    onChainHighlight?.(null);
  };
  const handleLoadConflicts = async () => {
    if (!adapter || typeof adapter.findDecisionConflicts !== "function") {
      setConflictError("Adapter does not expose findDecisionConflicts");
      return;
    }
    setConflictLoading(true);
    setConflictError(null);
    try {
      const result = await adapter.findDecisionConflicts(node.id);
      setConflicts(result?.conflicts || []);
    } catch (err) {
      setConflictError(err?.message || String(err));
    } finally {
      setConflictLoading(false);
    }
  };
  const handleLoadProvenance = async () => {
    if (!adapter || typeof adapter.getDecisionProvenance !== "function") return;
    setProvenanceLoading(true);
    try {
      const result = await adapter.getDecisionProvenance(node.id);
      setProvenance(result || null);
    } catch (err) {
      setProvenance({ _error: err?.message || String(err) });
    } finally {
      setProvenanceLoading(false);
    }
  };
  const statusMissing = node.status == null || node.status === "";
  return /* @__PURE__ */ jsxs6(
    "section",
    {
      "data-testid": "decision-detail-block",
      className: "space-y-2 border-t border-border dark:border-slate-700 pt-3 mt-1",
      children: [
        /* @__PURE__ */ jsxs6("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsx6("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider", children: "Decision" }),
          /* @__PURE__ */ jsx6(
            "span",
            {
              "data-testid": "decision-status-badge",
              className: `text-[10px] px-2 py-0.5 rounded-full ${statusMissing ? "bg-muted text-muted-foreground dark:bg-slate-800 dark:text-slate-400" : "font-bold uppercase tracking-wide text-[color:var(--sm-hue)] dark:text-[color:var(--sm-hue-dark)]"}`,
              style: statusMissing ? void 0 : {
                backgroundColor: status.color + "22",
                "--sm-hue": status.color,
                "--sm-hue-dark": textOnDark(status.color),
                border: `1px ${status.border_style} ${status.color}`
              },
              children: statusMissing ? "Status not set" : status.label
            }
          )
        ] }),
        /* @__PURE__ */ jsx6(DecisionActions, { node, rippleCanvas, adapter, renderDecisionAction }),
        node.decision_type && DECISION_TYPES.includes(node.decision_type) && /* @__PURE__ */ jsxs6("div", { className: "text-xs text-foreground dark:text-slate-300", children: [
          /* @__PURE__ */ jsx6("span", { className: "text-muted-foreground dark:text-slate-400", children: "Type:" }),
          " ",
          /* @__PURE__ */ jsx6("span", { className: "capitalize", children: node.decision_type })
        ] }),
        (node.reinforcement_count != null || node.contradiction_count != null) && /* @__PURE__ */ jsxs6("div", { className: "flex gap-3 text-xs text-muted-foreground dark:text-slate-400", children: [
          /* @__PURE__ */ jsxs6("span", { children: [
            /* @__PURE__ */ jsx6("span", { className: "text-emerald-700 dark:text-emerald-400", children: "+" }),
            node.reinforcement_count ?? 0,
            " reinforced"
          ] }),
          /* @__PURE__ */ jsxs6("span", { children: [
            /* @__PURE__ */ jsx6("span", { className: "text-red-700 dark:text-red-400", children: "-" }),
            node.contradiction_count ?? 0,
            " contradicted"
          ] })
        ] }),
        /* @__PURE__ */ jsxs6("div", { "data-testid": "decision-chain-block", className: "space-y-1", children: [
          supersedes.length > 0 && /* @__PURE__ */ jsxs6("div", { className: "text-xs", children: [
            /* @__PURE__ */ jsx6("span", { className: "text-muted-foreground dark:text-slate-400", children: "Supersedes:" }),
            /* @__PURE__ */ jsx6("ul", { className: "ml-3 mt-0.5 space-y-0.5", children: supersedes.map((id) => /* @__PURE__ */ jsx6("li", { children: /* @__PURE__ */ jsx6(
              "button",
              {
                disabled: !onSelectId,
                onClick: () => onSelectId?.(id),
                className: "text-amber-700 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 underline truncate font-mono text-[11px]",
                title: id,
                children: id
              }
            ) }, id)) })
          ] }),
          supersededBy && /* @__PURE__ */ jsxs6("div", { className: "text-xs", children: [
            /* @__PURE__ */ jsx6("span", { className: "text-muted-foreground dark:text-slate-400", children: "Superseded by:" }),
            " ",
            /* @__PURE__ */ jsx6(
              "button",
              {
                disabled: !onSelectId,
                onClick: () => onSelectId?.(supersededBy),
                className: "text-amber-700 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 underline font-mono text-[11px]",
                title: supersededBy,
                children: supersededBy
              }
            )
          ] }),
          (supersedes.length > 0 || supersededBy) && /* @__PURE__ */ jsxs6("div", { className: "flex gap-2 mt-1", children: [
            /* @__PURE__ */ jsx6(
              "button",
              {
                onClick: handleHighlightChain,
                disabled: !onChainHighlight || chainLoading,
                className: "text-[11px] px-2 py-0.5 rounded bg-amber-600/20 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-600/40 hover:bg-amber-600/30",
                children: chainLoading ? "Loading chain…" : "Highlight chain"
              }
            ),
            /* @__PURE__ */ jsx6(
              "button",
              {
                onClick: handleClearChain,
                disabled: !onChainHighlight,
                className: "text-[11px] px-2 py-0.5 rounded bg-muted/40 dark:bg-slate-700/40 text-foreground dark:text-slate-300 border border-input/40 dark:border-slate-600/40 hover:bg-muted/60 dark:hover:bg-slate-700/60",
                children: "Clear"
              }
            )
          ] })
        ] }),
        chainError && /* @__PURE__ */ jsx6("p", { role: "alert", className: "text-xs", children: chainError }),
        toolsEnabled && /* @__PURE__ */ jsxs6(Fragment, { children: [
          /* @__PURE__ */ jsxs6("div", { className: "space-y-1", children: [
            conflicts == null ? /* @__PURE__ */ jsx6(
              "button",
              {
                onClick: handleLoadConflicts,
                disabled: !!decisionUnavailable || conflictLoading || !adapter?.findDecisionConflicts,
                className: quietTools ? "text-[11px] px-2 py-0.5 rounded border border-border dark:border-slate-600 text-muted-foreground dark:text-slate-300 hover:bg-muted dark:hover:bg-slate-700 disabled:opacity-40" : "text-[11px] px-2 py-0.5 rounded bg-red-600/20 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-600/40 hover:bg-red-600/30 disabled:opacity-40",
                children: decisionUnavailable ? `Find conflicts · ${decisionUnavailable}` : conflictLoading ? "Checking…" : "Find conflicts"
              }
            ) : /* @__PURE__ */ jsxs6("div", { "data-testid": "decision-conflicts", children: [
              /* @__PURE__ */ jsxs6("div", { className: "text-xs text-muted-foreground dark:text-slate-400", children: [
                "Conflicts: ",
                /* @__PURE__ */ jsx6("span", { className: "text-red-700 dark:text-red-300", children: conflicts.length })
              ] }),
              conflicts.length > 0 && /* @__PURE__ */ jsx6("ul", { className: "ml-3 mt-0.5 space-y-0.5", children: conflicts.slice(0, 10).map((c) => /* @__PURE__ */ jsxs6("li", { children: [
                /* @__PURE__ */ jsxs6(
                  "button",
                  {
                    disabled: !onSelectId,
                    onClick: () => onSelectId?.(c.decision_id || c.id),
                    className: "text-red-700 dark:text-red-300 hover:text-red-700 dark:hover:text-red-200 underline truncate font-mono text-[11px]",
                    title: c.decision_id || c.id,
                    children: [
                      (c.decision_id || c.id || "").toString().slice(0, 24),
                      "…"
                    ]
                  }
                ),
                c.content && /* @__PURE__ */ jsx6("span", { className: "ml-1 text-muted-foreground dark:text-slate-400 text-[11px]", children: c.content.slice(0, 60) })
              ] }, c.decision_id || c.id)) })
            ] }),
            conflictError && /* @__PURE__ */ jsx6("div", { className: "text-[11px] text-red-700 dark:text-red-400", children: conflictError })
          ] }),
          /* @__PURE__ */ jsx6("div", { children: provenance == null ? /* @__PURE__ */ jsx6(
            "button",
            {
              onClick: handleLoadProvenance,
              disabled: !!decisionUnavailable || provenanceLoading || !adapter?.getDecisionProvenance,
              className: "text-[11px] px-2 py-0.5 rounded bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-600/40 hover:bg-blue-600/30 disabled:opacity-40",
              children: decisionUnavailable ? `Load provenance · ${decisionUnavailable}` : provenanceLoading ? "Loading…" : "Load provenance"
            }
          ) : provenance._error ? /* @__PURE__ */ jsx6("div", { className: "text-[11px] text-red-700 dark:text-red-400", children: provenance._error }) : /* @__PURE__ */ jsxs6("div", { "data-testid": "decision-provenance", className: "text-xs text-foreground dark:text-slate-300 space-y-0.5", children: [
            /* @__PURE__ */ jsx6("div", { className: "text-muted-foreground dark:text-slate-400", children: "Provenance" }),
            provenance.evidence?.length > 0 && /* @__PURE__ */ jsxs6("div", { className: "text-[11px]", children: [
              "Evidence: ",
              provenance.evidence.length,
              " items"
            ] }),
            provenance.superseded?.length > 0 && /* @__PURE__ */ jsxs6("div", { className: "text-[11px]", children: [
              "Superseded chain: ",
              provenance.superseded.length,
              " prior"
            ] }),
            provenance.reasoning_trace && /* @__PURE__ */ jsx6("div", { className: "text-[11px]", children: "Has reasoning trace" })
          ] }) })
        ] })
      ]
    }
  );
}
function DecisionActions({ node, rippleCanvas, adapter, renderDecisionAction }) {
  const ripple = rippleCanvas && adapter?.getDecisionEffects;
  const hostAction = renderDecisionAction ? renderDecisionAction(node.id) : null;
  if (!ripple && !hostAction) return null;
  return /* @__PURE__ */ jsxs6("div", { className: "sm-decision-actions", children: [
    ripple && /* @__PURE__ */ jsx6(RippleControl, { cy: rippleCanvas, id: node.id, adapter }, node.id),
    hostAction && /* @__PURE__ */ jsx6("div", { className: "sm-ripple-controls", "data-testid": "decision-host-action", children: hostAction })
  ] });
}

import { Fragment as Fragment2, jsx as jsx7, jsxs as jsxs7 } from "react/jsx-runtime";
var EDGES_PAGE_SIZE = 10;
function DetailPanel({ node, rippleCanvas, edges = [], onClose, onExpand, expanding, onNodeUpdate, onDelete, adapter, onDecisionChainHighlight, onSelectId, onHopReplay, hopReplayState, enableEntityEditing = false, enableGrounding = false, enableDecisionTools = false, presentation = false, renderDecisionAction, daemon = false, decisionUnavailable, readOnlyReason, deleteUnavailable, expandStatus }) {
  const [edgesShown, setEdgesShown] = useState6(EDGES_PAGE_SIZE);
  const [confirmDelete, setConfirmDelete] = useState6(false);
  const [deleting, setDeleting] = useState6(false);
  const historyOnly2 = isHistoryOnlyDecision(node);
  useEffect4(() => {
    setConfirmDelete(false);
    setDeleting(false);
  }, [node?.id]);
  const isEntity = node?.category === "entity";
  const canEditEntity = isEntity && enableEntityEditing && !daemon && !!adapter?.updateEntityNode;
  const corrections = useEntityCorrections({
    node,
    adapter: isEntity && !daemon ? adapter : null,
    onNodeUpdate
  });
  const nodeId = node?.id;
  useEffect4(() => {
    setEdgesShown(EDGES_PAGE_SIZE);
  }, [nodeId]);
  if (!node) return null;
  const color = getNodeColor(node.type, node.category);
  const created = node.created_at ? new Date(node.created_at).toLocaleString() : null;
  const updated = node.updated_at ? new Date(node.updated_at).toLocaleString() : null;
  const paginatedEdges = edges.slice(0, edgesShown);
  const hasMore = edges.length > edgesShown;
  return /* @__PURE__ */ jsxs7("div", { className: "w-72 h-full bg-card dark:bg-slate-800 border-l border-border dark:border-slate-700 overflow-y-auto shrink-0 flex flex-col shadow-2xl", children: [
    /* @__PURE__ */ jsxs7("div", { className: "flex items-center justify-between p-3 border-b border-border dark:border-slate-700", children: [
      /* @__PURE__ */ jsx7("span", { className: "text-sm font-medium text-foreground dark:text-slate-200", children: "Node Details" }),
      /* @__PURE__ */ jsx7(
        "button",
        {
          onClick: onClose,
          className: "text-muted-foreground dark:text-slate-500 hover:text-foreground dark:hover:text-slate-300 transition-colors",
          children: /* @__PURE__ */ jsx7("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) })
        }
      )
    ] }),
    /* @__PURE__ */ jsxs7("div", { className: "p-3 space-y-4 flex-1 overflow-y-auto", children: [
      /* @__PURE__ */ jsxs7("div", { children: [
        /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-2 mb-2 flex-wrap", children: [
          /* @__PURE__ */ jsx7("div", { className: "w-4 h-4 rounded-full shrink-0", style: { backgroundColor: color } }),
          isEntity && enableEntityEditing ? /* @__PURE__ */ jsxs7("div", { className: "relative", children: [
            /* @__PURE__ */ jsxs7(
              "button",
              {
                disabled: !canEditEntity || corrections.saving,
                onClick: () => corrections.setTypeDropdownOpen(!corrections.typeDropdownOpen),
                className: `text-xs font-medium px-2 py-0.5 rounded-full capitalize text-[color:var(--sm-hue)] dark:text-[color:var(--sm-hue-dark)] cursor-pointer hover:ring-1 hover:ring-border dark:hover:ring-white/20 transition-all ${corrections.typeSaved ? "ring-2 ring-green-300 dark:ring-green-500" : ""}`,
                style: { backgroundColor: color + "20", "--sm-hue": color, "--sm-hue-dark": textOnDark(color) },
                title: readOnlyReason || (canEditEntity ? "Click to change entity type" : void 0),
                children: [
                  node.type,
                  /* @__PURE__ */ jsx7("svg", { className: "w-2.5 h-2.5 inline ml-1 -mt-0.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M19 9l-7 7-7-7" }) })
                ]
              }
            ),
            corrections.typeDropdownOpen && /* @__PURE__ */ jsxs7("div", { className: "absolute top-full left-0 mt-1 z-50 w-40 bg-background dark:bg-slate-900 border border-input dark:border-slate-600 rounded-lg shadow-xl overflow-hidden", children: [
              /* @__PURE__ */ jsx7("div", { className: "max-h-48 overflow-y-auto", children: ENTITY_TYPES.map((t) => /* @__PURE__ */ jsx7(
                "button",
                {
                  onClick: () => corrections.handleTypeChange(t),
                  className: `w-full text-left px-3 py-1.5 text-xs capitalize hover:bg-muted dark:hover:bg-slate-700 transition-colors ${t === node.type ? "text-blue-700 dark:text-blue-300 font-medium" : "text-foreground dark:text-slate-300"}`,
                  children: t
                },
                t
              )) }),
              /* @__PURE__ */ jsx7("div", { className: "border-t border-border dark:border-slate-700 p-2", children: /* @__PURE__ */ jsx7(
                "input",
                {
                  type: "text",
                  value: corrections.customType,
                  onChange: (e) => corrections.setCustomType(e.target.value),
                  onKeyDown: (e) => {
                    if (e.key === "Enter" && corrections.customType.trim()) corrections.handleTypeChange(corrections.customType.trim().toLowerCase());
                  },
                  placeholder: "Custom type...",
                  className: "w-full text-xs px-2 py-1 bg-card dark:bg-slate-800 border border-input dark:border-slate-600 rounded text-foreground dark:text-slate-300 placeholder-muted-foreground dark:placeholder-slate-400 focus:outline-none focus:border-blue-300 dark:focus:border-blue-500"
                }
              ) })
            ] })
          ] }) : /* @__PURE__ */ jsx7(
            "span",
            {
              className: "text-xs font-medium px-2 py-0.5 rounded-full capitalize text-[color:var(--sm-hue)] dark:text-[color:var(--sm-hue-dark)]",
              style: { backgroundColor: color + "20", "--sm-hue": color, "--sm-hue-dark": textOnDark(color) },
              children: node.type
            }
          ),
          node.category && node.category !== node.type && /* @__PURE__ */ jsxs7("span", { className: "text-xs text-muted-foreground dark:text-slate-400", children: [
            "(",
            node.category,
            ")"
          ] })
        ] }),
        canEditEntity && corrections.editingLabel ? /* @__PURE__ */ jsx7(
          "input",
          {
            ref: corrections.labelInputRef,
            type: "text",
            value: corrections.labelValue,
            onChange: (e) => corrections.setLabelValue(e.target.value),
            onBlur: corrections.handleLabelSave,
            onKeyDown: (e) => {
              if (e.key === "Enter") corrections.handleLabelSave();
              if (e.key === "Escape") corrections.setEditingLabel(false);
            },
            className: "text-sm font-medium text-foreground dark:text-slate-100 bg-background dark:bg-slate-900 border border-input dark:border-slate-600 rounded px-1.5 py-0.5 w-full focus:outline-none focus:border-blue-300 dark:focus:border-blue-500"
          }
        ) : /* @__PURE__ */ jsx7(
          "h2",
          {
            className: `text-sm font-medium text-foreground dark:text-slate-100 break-words ${canEditEntity && !corrections.saving ? "cursor-pointer hover:bg-muted/50 dark:hover:bg-slate-700/50 rounded px-1 -mx-1 transition-colors" : ""} ${corrections.labelSaved ? "ring-1 ring-green-300 dark:ring-green-500 rounded" : ""}`,
            onClick: () => {
              if (canEditEntity && !corrections.saving) {
                corrections.setLabelValue(node.label);
                corrections.setEditingLabel(true);
              }
            },
            title: isEntity ? readOnlyReason || (canEditEntity ? "Click to rename" : void 0) : void 0,
            children: node.label
          }
        )
      ] }),
      !corrections.groundingLoading && corrections.grounding && /* @__PURE__ */ jsx7("div", { children: corrections.grounding.grounded ? /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-1.5 text-xs", children: [
        /* @__PURE__ */ jsx7("span", { className: "w-2 h-2 rounded-full bg-green-500 shrink-0" }),
        /* @__PURE__ */ jsx7("span", { className: "text-green-700 dark:text-green-400 font-medium", children: "Grounded" }),
        corrections.grounding.wikipedia?.url && /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-1 ml-auto", children: [
          /* @__PURE__ */ jsx7(
            "a",
            {
              href: corrections.grounding.wikipedia.url,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "text-blue-700 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors",
              title: corrections.grounding.wikipedia.title || "Wikipedia",
              children: /* @__PURE__ */ jsx7("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" }) })
            }
          ),
          enableEntityEditing && /* @__PURE__ */ jsx7(
            "button",
            {
              onClick: corrections.handleUnground,
              className: "text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors",
              title: "Remove grounding",
              children: /* @__PURE__ */ jsx7("svg", { className: "w-3 h-3", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" }) })
            }
          )
        ] })
      ] }) : enableGrounding && isEntity ? /* @__PURE__ */ jsxs7(
        "button",
        {
          onClick: corrections.handleGround,
          disabled: corrections.wikiLoading,
          className: "flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-purple-600/20 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-600/30 rounded hover:bg-purple-600/30 disabled:opacity-40 transition-colors",
          children: [
            /* @__PURE__ */ jsx7("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" }) }),
            "Ground"
          ]
        }
      ) : null }),
      isEntity && readOnlyReason && /* @__PURE__ */ jsx7("p", { className: "text-xs", children: "Entity names and types are read-only here." }),
      isEntity && daemon && /* @__PURE__ */ jsx7("p", { className: "text-xs", children: "The local viewer cannot change entity types or names." }),
      corrections.saving && /* @__PURE__ */ jsx7("p", { role: "status", className: "text-xs", children: "Saving entity…" }),
      corrections.correctionError && /* @__PURE__ */ jsx7("p", { role: "alert", className: "text-xs", children: corrections.correctionError }),
      corrections.groundingLoading && /* @__PURE__ */ jsx7("p", { role: "status", className: "text-xs", children: "Checking grounding…" }),
      corrections.groundingError && /* @__PURE__ */ jsx7("p", { role: "alert", className: "text-xs", children: corrections.groundingError }),
      enableGrounding && corrections.showWikiOverlay && /* @__PURE__ */ jsx7(
        WikipediaOverlay,
        {
          results: corrections.wikiResults,
          loading: corrections.wikiLoading,
          error: corrections.wikiError,
          onCancel: () => corrections.setShowWikiOverlay(false)
        }
      ),
      onHopReplay && /* @__PURE__ */ jsx7(
        "button",
        {
          onClick: () => onHopReplay(node.id),
          disabled: hopReplayState === "playing",
          className: "w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium bg-cyan-600/20 text-cyan-700 dark:text-cyan-400 border border-cyan-300 dark:border-cyan-600/30 rounded-lg hover:bg-cyan-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors",
          children: hopReplayState === "playing" ? /* @__PURE__ */ jsxs7(Fragment2, { children: [
            /* @__PURE__ */ jsx7("div", { className: "w-3 h-3 border-2 border-cyan-300 dark:border-cyan-400 border-t-transparent rounded-full animate-spin" }),
            "Replaying hops..."
          ] }) : /* @__PURE__ */ jsxs7(Fragment2, { children: [
            /* @__PURE__ */ jsx7("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }),
            "Explore Hops"
          ] })
        }
      ),
      node.gone && /* @__PURE__ */ jsx7("p", { className: "text-xs text-muted-foreground dark:text-slate-400", "data-testid": "detail-note-gone", children: "This note was deleted." }),
      node.content && /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-1.5 mb-1", children: [
          /* @__PURE__ */ jsx7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider", children: "Content" }),
          corrections.grounding?.grounded && corrections.grounding.wikipedia?.url && /* @__PURE__ */ jsx7(
            "a",
            {
              href: corrections.grounding.wikipedia.url,
              target: "_blank",
              rel: "noopener noreferrer",
              className: "text-blue-700 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors ml-auto",
              title: `Wikipedia: ${corrections.grounding.wikipedia.title || ""}`,
              children: /* @__PURE__ */ jsx7("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" }) })
            }
          )
        ] }),
        /* @__PURE__ */ jsx7(
          "p",
          {
            tabIndex: isDecisionNode(node) && node.content !== node.label ? 0 : void 0,
            className: "text-xs text-foreground dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words max-h-48 overflow-y-auto bg-background/50 dark:bg-slate-900/50 rounded p-2 focus-visible:ring-2 focus-visible:ring-blue-500",
            children: node.content
          }
        )
      ] }),
      isDecisionNode(node) && /* @__PURE__ */ jsx7(
        DecisionDetailBlock,
        {
          rippleCanvas,
          node,
          daemon,
          decisionUnavailable,
          adapter,
          onChainHighlight: onDecisionChainHighlight,
          onSelectId,
          toolsEnabled: enableDecisionTools,
          quietTools: presentation,
          renderDecisionAction
        }
      ),
      (onExpand || readOnlyReason) && /* @__PURE__ */ jsx7(
        "button",
        {
          onClick: () => onExpand(node.id),
          disabled: expanding || !!readOnlyReason || historyOnly2,
          title: readOnlyReason || (historyOnly2 ? HISTORY_ONLY_EXPAND_NOTE : void 0),
          className: "w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-600/30 rounded-lg hover:bg-blue-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors",
          children: expanding ? /* @__PURE__ */ jsxs7(Fragment2, { children: [
            /* @__PURE__ */ jsx7("div", { className: "w-3 h-3 border-2 border-blue-300 dark:border-blue-400 border-t-transparent rounded-full animate-spin" }),
            "Expanding..."
          ] }) : /* @__PURE__ */ jsxs7(Fragment2, { children: [
            /* @__PURE__ */ jsx7("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx7("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" }) }),
            "Expand Neighbors"
          ] })
        }
      ),
      (onExpand || readOnlyReason) && historyOnly2 && !readOnlyReason && /* @__PURE__ */ jsx7("p", { className: "text-xs text-muted-foreground dark:text-slate-400", children: HISTORY_ONLY_EXPAND_NOTE }),
      expandStatus && /* @__PURE__ */ jsx7("p", { role: expandStatus.error ? "alert" : "status", className: "text-xs", children: expandStatus.message }),
      edges.length > 0 && /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsxs7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1", children: [
          "Connections (",
          edges.length,
          ")"
        ] }),
        /* @__PURE__ */ jsxs7("div", { className: "space-y-1 max-h-48 overflow-y-auto", children: [
          paginatedEdges.map((edge) => {
            const srcId = typeof edge.source === "string" ? edge.source : edge.source?.toString?.() || edge.source;
            const tgtId = typeof edge.target === "string" ? edge.target : edge.target?.toString?.() || edge.target;
            const isSource = srcId === node.id;
            const otherId = isSource ? tgtId : srcId;
            const direction = isSource ? "→" : "←";
            return /* @__PURE__ */ jsxs7(
              "div",
              {
                className: "flex items-center gap-1.5 text-xs py-1 px-2 bg-background/50 dark:bg-slate-900/50 rounded",
                children: [
                  /* @__PURE__ */ jsx7("span", { className: "text-muted-foreground dark:text-slate-400", children: direction }),
                  /* @__PURE__ */ jsx7("span", { className: "text-blue-700 dark:text-blue-400 font-medium truncate", children: edge.label }),
                  /* @__PURE__ */ jsx7("span", { className: "text-muted-foreground dark:text-slate-400 truncate ml-auto", title: otherId, children: edge._otherLabel || (otherId.length > 16 ? otherId.substring(0, 16) + "..." : otherId) })
                ]
              },
              edge.id
            );
          }),
          hasMore && /* @__PURE__ */ jsxs7(
            "button",
            {
              onClick: () => setEdgesShown((prev) => prev + EDGES_PAGE_SIZE),
              className: "w-full text-center text-xs text-blue-700 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 py-1 transition-colors",
              children: [
                "Show more (",
                edges.length - edgesShown,
                " remaining)"
              ]
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsx7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1", children: "ID" }),
        /* @__PURE__ */ jsx7("p", { className: "text-xs text-muted-foreground dark:text-slate-400 font-mono break-all select-all", children: node.id })
      ] }),
      node.confidence != null && /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsx7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1", children: "Confidence" }),
        /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsx7("div", { className: "flex-1 h-1.5 bg-muted dark:bg-slate-700 rounded-full overflow-hidden", children: /* @__PURE__ */ jsx7(
            "div",
            {
              className: "h-full rounded-full transition-all",
              style: {
                width: `${(node.confidence * 100).toFixed(0)}%`,
                backgroundColor: node.confidence > 0.7 ? "#10b981" : node.confidence > 0.4 ? "#f59e0b" : "#ef4444"
              }
            }
          ) }),
          /* @__PURE__ */ jsxs7("span", { className: "text-xs text-muted-foreground dark:text-slate-400", children: [
            (node.confidence * 100).toFixed(0),
            "%"
          ] })
        ] })
      ] }),
      node.origin && !isEntity && /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsx7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1", children: "Origin" }),
        /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-2", children: [
          (() => {
            const borderColor = getOriginBorderColor(node.origin);
            return borderColor ? /* @__PURE__ */ jsx7("span", { className: "w-2.5 h-2.5 rounded-full inline-block flex-shrink-0", style: { backgroundColor: borderColor } }) : null;
          })(),
          /* @__PURE__ */ jsx7("span", { className: "text-xs font-mono text-foreground dark:text-slate-300", children: node.origin })
        ] }),
        node.origin !== "unknown" && /* @__PURE__ */ jsx7("div", { className: "text-[10px] mt-0.5 text-muted-foreground dark:text-slate-400", children: getTierLabel(getOriginTier(node.origin)) })
      ] }),
      (created || updated) && /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsx7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1", children: "Timestamps" }),
        /* @__PURE__ */ jsxs7("div", { className: "space-y-1 text-xs text-muted-foreground dark:text-slate-400", children: [
          created && /* @__PURE__ */ jsxs7("p", { children: [
            "Created: ",
            created
          ] }),
          updated && /* @__PURE__ */ jsxs7("p", { children: [
            "Updated: ",
            updated
          ] })
        ] })
      ] }),
      node.metadata && Object.keys(node.metadata).length > 0 && /* @__PURE__ */ jsxs7("section", { children: [
        /* @__PURE__ */ jsx7("h3", { className: "text-xs font-semibold text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1", children: "Metadata" }),
        /* @__PURE__ */ jsx7("div", { className: "bg-background/50 dark:bg-slate-900/50 rounded p-2 text-xs text-foreground dark:text-slate-300 font-mono overflow-x-auto max-h-48 overflow-y-auto", children: /* @__PURE__ */ jsx7("pre", { children: JSON.stringify(node.metadata, null, 2) }) })
      ] })
    ] }),
    !presentation && (onDelete || deleteUnavailable || readOnlyReason) && /* @__PURE__ */ jsx7("div", { className: "border-t border-border dark:border-slate-700 p-3 bg-card dark:bg-slate-800 shrink-0", children: confirmDelete ? /* @__PURE__ */ jsxs7("div", { className: "flex items-center gap-2", children: [
      /* @__PURE__ */ jsx7("span", { className: "text-xs text-foreground dark:text-slate-300 flex-1", children: "Delete this node?" }),
      /* @__PURE__ */ jsx7(
        "button",
        {
          type: "button",
          disabled: deleting,
          onClick: async () => {
            setDeleting(true);
            try {
              await onDelete(node.id);
            } finally {
              setDeleting(false);
              setConfirmDelete(false);
            }
          },
          className: "px-2 py-1 text-xs font-medium bg-red-600 hover:bg-red-500 dark:hover:bg-red-700 text-white rounded transition-colors disabled:opacity-50",
          children: deleting ? "Deleting…" : "Confirm"
        }
      ),
      /* @__PURE__ */ jsx7(
        "button",
        {
          type: "button",
          disabled: deleting,
          onClick: () => setConfirmDelete(false),
          className: "px-2 py-1 text-xs text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-200 transition-colors",
          children: "Cancel"
        }
      )
    ] }) : /* @__PURE__ */ jsx7(
      "button",
      {
        type: "button",
        disabled: !!(deleteUnavailable || readOnlyReason),
        onClick: () => setConfirmDelete(true),
        className: "w-full px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:text-foreground dark:hover:text-white hover:bg-red-600/80 border border-red-300 dark:border-red-600/40 hover:border-red-300 dark:hover:border-red-500 rounded transition-colors",
        title: readOnlyReason || "Delete this node from the graph",
        children: deleteUnavailable || "Delete Node"
      }
    ) })
  ] });
}

init_host_storage();
import { useState as useState7, useCallback as useCallback2, useMemo, useRef as useRef5, useEffect as useEffect5 } from "react";

init_host_storage();
var EDITABLE_TAGS = /* @__PURE__ */ new Set(["INPUT", "TEXTAREA", "SELECT"]);
function isEditableTarget(el) {
  if (!el || el.nodeType !== 1) return false;
  if (EDITABLE_TAGS.has(el.tagName)) return true;
  if (el.isContentEditable) return true;
  const host2 = typeof el.closest === "function" ? el.closest("[contenteditable]") : null;
  return !!host2 && host2.getAttribute("contenteditable") !== "false";
}
function classifyGraphKey(e, surface, activeElement = null) {
  if (!surface || e.target !== surface) return null;
  if (e.defaultPrevented || e.isComposing || e.repeat) return null;
  if (isEditableTarget(e.target) || isEditableTarget(activeElement)) return null;
  const key2 = typeof e.key === "string" ? e.key : "";
  if (key2 === "Delete" || key2 === "Backspace") {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return null;
    return "delete";
  }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && key2.toLowerCase() === "a") {
    return "select-all";
  }
  return null;
}
function describeDeletion({ memories = 0, entities = 0 }) {
  const total = memories + entities;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  if (entities === 0) return `Delete ${plural(memories, "memory", "memories")} from SmartMemory?`;
  if (memories === 0) return `Delete ${plural(entities, "entity", "entities")} from SmartMemory?`;
  return `Delete ${total} items (${plural(memories, "memory", "memories")}, ${plural(entities, "entity", "entities")}) from SmartMemory?`;
}
function shortcutAppliesTo(target, { ownInput = null, activeElement = null } = {}) {
  const blocks = (el) => !!el && el !== ownInput && isEditableTarget(el);
  return !blocks(target) && !blocks(activeElement);
}

import { jsx as jsx8, jsxs as jsxs8 } from "react/jsx-runtime";
function SearchBar({ nodes, onSearch, onNodeSelect }) {
  const [query, setQuery] = useState7("");
  const [isFocused, setIsFocused] = useState7(false);
  const inputRef = useRef5(null);
  const debounceRef = useRef5(null);
  const [results, setResults] = useState7([]);
  const doSearch = useCallback2(
    (q) => {
      if (!q.trim()) {
        setResults([]);
        onSearch([]);
        return;
      }
      const lower = q.toLowerCase();
      const matched = (nodes || []).filter((n) => {
        const label = (n.label || "").toLowerCase();
        const content = (n.content || "").toLowerCase();
        const type = (n.type || "").toLowerCase();
        const id = (n.id || "").toLowerCase();
        return label.includes(lower) || content.includes(lower) || type.includes(lower) || id.includes(lower);
      }).slice(0, 20);
      setResults(matched);
      onSearch(matched.map((n) => n.id));
    },
    [nodes, onSearch]
  );
  const handleChange = useCallback2(
    (e) => {
      const val = e.target.value;
      setQuery(val);
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => doSearch(val), 200);
    },
    [doSearch]
  );
  const handleClear = useCallback2(() => {
    setQuery("");
    setResults([]);
    onSearch([]);
    inputRef.current?.focus();
  }, [onSearch]);
  const handleSelect = useCallback2(
    (id) => {
      onNodeSelect(id);
      setIsFocused(false);
    },
    [onNodeSelect]
  );
  useEffect5(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);
  useEffect5(() => {
    const input = inputRef.current;
    const listenOn = input?.closest("[data-graph-explorer]") ?? window;
    const handler = (e) => {
      if (!shortcutAppliesTo(e.target, { ownInput: input, activeElement: input?.ownerDocument.activeElement })) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        input?.focus();
      }
      if (e.key === "Escape") {
        input?.blur();
        setIsFocused(false);
      }
    };
    listenOn.addEventListener("keydown", handler);
    return () => listenOn.removeEventListener("keydown", handler);
  }, []);
  return /* @__PURE__ */ jsxs8("div", { className: "w-full", children: [
    isFocused && results.length > 0 && /* @__PURE__ */ jsx8("div", { className: "mb-2 bg-background dark:bg-slate-900 border border-input dark:border-slate-600 rounded-lg shadow-xl max-h-60 overflow-y-auto", children: results.map((r) => /* @__PURE__ */ jsx8(
      "button",
      {
        onClick: () => handleSelect(r.id),
        className: "block w-full text-left px-3 py-2 hover:bg-muted dark:hover:bg-slate-700 transition-colors border-b border-border/50 dark:border-slate-700/50 last:border-b-0",
        children: /* @__PURE__ */ jsxs8("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsx8(
            "div",
            {
              className: "w-2.5 h-2.5 rounded-full shrink-0",
              style: { backgroundColor: getNodeColor(r.type, r.category) }
            }
          ),
          /* @__PURE__ */ jsx8("span", { className: "text-sm text-foreground dark:text-slate-200 truncate", children: r.label }),
          /* @__PURE__ */ jsx8("span", { className: "text-xs text-muted-foreground dark:text-slate-300 capitalize shrink-0", children: r.type })
        ] })
      },
      r.id
    )) }),
    /* @__PURE__ */ jsxs8("div", { className: "relative", children: [
      /* @__PURE__ */ jsx8("div", { className: "absolute inset-y-0 left-3 flex items-center pointer-events-none", children: /* @__PURE__ */ jsx8("svg", { className: "w-4 h-4 text-muted-foreground dark:text-slate-500", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx8("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }) }),
      /* @__PURE__ */ jsx8(
        "input",
        {
          ref: inputRef,
          type: "text",
          value: query,
          onChange: handleChange,
          onFocus: () => setIsFocused(true),
          onBlur: () => setTimeout(() => setIsFocused(false), 200),
          placeholder: "Search nodes... (Cmd+K)",
          className: "w-full bg-background dark:bg-slate-900 border border-input dark:border-slate-600 rounded-lg pl-10 pr-16 py-2.5 text-sm text-foreground dark:text-slate-100 placeholder-muted-foreground dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-300 dark:focus:ring-blue-500 focus:border-transparent"
        }
      ),
      /* @__PURE__ */ jsxs8("div", { className: "absolute inset-y-0 right-2 flex items-center gap-1", children: [
        query && /* @__PURE__ */ jsx8("button", { onClick: handleClear, className: "p-1 text-muted-foreground dark:text-slate-500 hover:text-foreground dark:hover:text-slate-300 transition-colors", children: /* @__PURE__ */ jsx8("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx8("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) }),
        !query && /* @__PURE__ */ jsxs8("kbd", { className: "text-[10px] text-muted-foreground dark:text-slate-300 bg-muted dark:bg-slate-700 rounded px-1.5 py-0.5 border border-input dark:border-slate-600", children: [
          navigator.platform?.includes("Mac") ? "Cmd" : "Ctrl",
          "+K"
        ] })
      ] })
    ] }),
    query && /* @__PURE__ */ jsxs8("div", { className: "mt-1 text-xs text-muted-foreground dark:text-slate-400", children: [
      results.length,
      " ",
      results.length === 1 ? "match" : "matches"
    ] })
  ] });
}

init_host_storage();
import { useState as useState8, useCallback as useCallback3, useRef as useRef6, useEffect as useEffect6 } from "react";
import { jsx as jsx9, jsxs as jsxs9 } from "react/jsx-runtime";
var THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1e3;
function TimeTravelSlider({ onTimeChange, onClose, asOfTime, loading, error, empty }) {
  const mountTime = useRef6(Date.now());
  const thirtyDaysAgo = mountTime.current - THIRTY_DAYS_MS;
  const appliedTime = asOfTime ? Date.parse(asOfTime) : mountTime.current;
  const [preview, setPreview] = useState8(null);
  const timer = useRef6(null);
  const onChangeRef = useRef6(onTimeChange);
  onChangeRef.current = onTimeChange;
  const cancelPending = useCallback3(() => {
    clearTimeout(timer.current);
    setPreview(null);
  }, []);
  useEffect6(() => () => clearTimeout(timer.current), []);
  useEffect6(() => {
    if (preview === Date.parse(asOfTime)) setPreview(null);
  }, [asOfTime, preview]);
  const handleLive = () => {
    cancelPending();
    onTimeChange(null);
  };
  const handleSliderChange = (event) => {
    const timestamp = Number(event.target.value);
    clearTimeout(timer.current);
    if (timestamp >= mountTime.current - 6e4) {
      handleLive();
      return;
    }
    setPreview(timestamp);
    timer.current = setTimeout(() => onChangeRef.current(new Date(timestamp).toISOString()), 500);
  };
  const formatted = asOfTime ? new Date(appliedTime).toLocaleString() : "Live (current)";
  return /* @__PURE__ */ jsxs9("div", { className: "absolute bottom-16 left-1/2 -translate-x-1/2 bg-card dark:bg-slate-800 border border-input dark:border-slate-600 rounded-xl shadow-2xl px-5 py-3 z-50 w-96 max-w-[calc(100vw-2rem)]", children: [
    /* @__PURE__ */ jsxs9("div", { className: "flex items-center justify-between mb-2", children: [
      /* @__PURE__ */ jsxs9("div", { className: "flex items-center gap-2", children: [
        /* @__PURE__ */ jsx9("svg", { className: "w-4 h-4 text-purple-700 dark:text-purple-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx9("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" }) }),
        /* @__PURE__ */ jsx9("span", { className: "text-xs font-medium text-foreground dark:text-slate-300", children: "Time Travel" })
      ] }),
      /* @__PURE__ */ jsxs9("div", { className: "flex items-center gap-2", children: [
        (asOfTime || preview || loading) && /* @__PURE__ */ jsx9(
          "button",
          {
            onClick: handleLive,
            className: "text-xs text-green-700 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 font-medium transition-colors",
            children: "Back to Live"
          }
        ),
        /* @__PURE__ */ jsx9(
          "button",
          {
            "aria-label": "Close time travel",
            onClick: () => {
              cancelPending();
              onClose();
            },
            className: "text-muted-foreground dark:text-slate-500 hover:text-foreground dark:hover:text-slate-300 transition-colors",
            children: /* @__PURE__ */ jsx9("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx9("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) })
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsx9(
      "input",
      {
        type: "range",
        min: thirtyDaysAgo,
        max: mountTime.current,
        "aria-label": "Snapshot time",
        value: preview ?? appliedTime,
        onChange: handleSliderChange,
        className: "w-full h-1.5 bg-muted dark:bg-slate-700 rounded-full appearance-none cursor-pointer\n                   [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4\n                   [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-purple-500\n                   [&::-webkit-slider-thumb]:hover:bg-purple-400 [&::-webkit-slider-thumb]:transition-colors"
      }
    ),
    /* @__PURE__ */ jsxs9("div", { className: "flex items-center justify-between mt-1.5", children: [
      /* @__PURE__ */ jsx9("span", { className: "text-[10px] text-muted-foreground dark:text-slate-400", children: "30 days ago" }),
      /* @__PURE__ */ jsx9("span", { className: `text-xs font-medium ${!asOfTime ? "text-green-700 dark:text-green-400" : "text-purple-700 dark:text-purple-400"}`, children: formatted }),
      /* @__PURE__ */ jsx9("span", { className: "text-[10px] text-muted-foreground dark:text-slate-400", children: "Now" })
    ] }),
    preview && preview !== appliedTime && !error && /* @__PURE__ */ jsxs9("p", { className: "text-xs", children: [
      "Selected ",
      new Date(preview).toLocaleString()
    ] }),
    loading && /* @__PURE__ */ jsx9("p", { role: "status", className: "text-xs", children: "Loading historical snapshot…" }),
    error && /* @__PURE__ */ jsx9("p", { role: "alert", className: "text-xs", children: error }),
    empty && /* @__PURE__ */ jsx9("p", { role: "status", className: "text-xs", children: "No memories at this time." })
  ] });
}

init_host_storage();
import { useState as useState9, useRef as useRef7, useEffect as useEffect7, useMemo as useMemo2 } from "react";
import { Fragment as Fragment3, jsx as jsx10, jsxs as jsxs10 } from "react/jsx-runtime";
var CATEGORY_ICONS = {
  node_added: { icon: "●", color: "text-green-700 dark:text-green-400" },
  edge_added: { icon: "→", color: "text-blue-700 dark:text-blue-400" },
  node_removed: { icon: "○", color: "text-red-700 dark:text-red-300" },
  pipeline_stage: { icon: "◐", color: "text-yellow-700 dark:text-yellow-400" },
  search_highlight: { icon: "🔍", color: "text-purple-700 dark:text-purple-400" },
  ingest_started: { icon: "⊕", color: "text-muted-foreground dark:text-slate-400" },
  graph_cleared: { icon: "✖", color: "text-red-700 dark:text-red-300" }
};
var STATUS_COLORS = {
  connected: "bg-green-500",
  connecting: "bg-yellow-500 animate-pulse",
  disconnected: "bg-red-500",
  reconnecting: "bg-yellow-500"
};
var ROW_HEIGHTS = [40, 72, 104];
var MAX_ROWS = 3;
function formatTime(timestamp) {
  if (!timestamp) return "";
  try {
    const d = new Date(timestamp);
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  } catch {
    return "";
  }
}
function OperationsBar({
  status,
  operations,
  opsPerSecond,
  isPaused,
  onPause,
  onResume,
  onOperationClick,
  dripInterval,
  onDripIntervalChange,
  replayControl
}) {
  const tickerRef = useRef7(null);
  const [expandedRows, setExpandedRows] = useState9(1);
  const seenIdsRef = useRef7(/* @__PURE__ */ new Set());
  const newIds = useMemo2(() => {
    const fresh = /* @__PURE__ */ new Set();
    for (const op of operations) {
      if (!seenIdsRef.current.has(op.id)) {
        fresh.add(op.id);
        seenIdsRef.current.add(op.id);
      }
    }
    if (seenIdsRef.current.size > 200) {
      const ids = [...seenIdsRef.current];
      seenIdsRef.current = new Set(ids.slice(ids.length - 150));
    }
    return fresh;
  }, [operations]);
  useEffect7(() => {
    if (tickerRef.current && !isPaused && expandedRows === 1) {
      tickerRef.current.scrollLeft = 0;
    }
  }, [operations.length, isPaused, expandedRows]);
  const toggleExpand = () => {
    setExpandedRows((prev) => prev >= MAX_ROWS ? 1 : prev + 1);
  };
  const height = ROW_HEIGHTS[expandedRows - 1];
  const isExpanded = expandedRows > 1;
  return /* @__PURE__ */ jsxs10(
    "div",
    {
      "data-testid": "graph-operations-bar",
      className: "bg-card dark:bg-slate-800 border-t border-border dark:border-slate-700 flex px-3 gap-3 shrink-0 text-xs transition-all duration-200",
      style: { height },
      children: [
        /* @__PURE__ */ jsxs10("div", { className: "flex flex-col justify-center gap-1 shrink-0 py-1", children: [
          /* @__PURE__ */ jsxs10("div", { className: "flex items-center gap-2", children: [
            /* @__PURE__ */ jsx10("div", { "data-testid": "graph-ops-status-dot", "data-status": status, className: `w-2 h-2 rounded-full ${STATUS_COLORS[status] || STATUS_COLORS.disconnected}` }),
            /* @__PURE__ */ jsx10("span", { "data-testid": "graph-ops-rate", className: "text-muted-foreground dark:text-slate-400 tabular-nums w-16", children: status === "connected" ? `${opsPerSecond} ops/s` : status })
          ] }),
          /* @__PURE__ */ jsxs10("div", { className: "flex items-center gap-1", children: [
            /* @__PURE__ */ jsx10(
              "button",
              {
                onClick: isPaused ? onResume : onPause,
                className: "text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-200 transition-colors px-1 py-0.5 rounded hover:bg-muted dark:hover:bg-slate-700",
                title: isPaused ? "Resume live feed" : "Pause live feed",
                children: isPaused ? "▶" : "⏸"
              }
            ),
            /* @__PURE__ */ jsx10(
              "button",
              {
                onClick: toggleExpand,
                className: "text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-200 transition-colors px-1 py-0.5 rounded hover:bg-muted dark:hover:bg-slate-700",
                title: isExpanded ? `Showing ${expandedRows} rows (click to ${expandedRows >= MAX_ROWS ? "collapse" : "expand"})` : "Expand event bar",
                children: expandedRows >= MAX_ROWS ? "▼" : "▲"
              }
            )
          ] })
        ] }),
        dripInterval != null && /* @__PURE__ */ jsxs10("div", { className: "flex flex-col justify-center gap-0.5 shrink-0 py-1", children: [
          /* @__PURE__ */ jsx10("span", { className: "text-muted-foreground dark:text-slate-400 text-[10px] leading-none", children: "Speed" }),
          /* @__PURE__ */ jsxs10("div", { className: "flex items-center gap-1", children: [
            /* @__PURE__ */ jsx10(
              "input",
              {
                type: "range",
                min: 100,
                max: 1e3,
                step: 50,
                value: dripInterval,
                onChange: (e) => onDripIntervalChange?.(Number(e.target.value)),
                className: "w-16 h-1 accent-cyan-500 cursor-pointer",
                title: `${dripInterval}ms per element`
              }
            ),
            /* @__PURE__ */ jsxs10("span", { className: "text-muted-foreground dark:text-slate-400 tabular-nums w-10 text-[10px]", children: [
              dripInterval,
              "ms"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsx10("div", { className: "w-px bg-muted dark:bg-slate-700 shrink-0 my-1" }),
        /* @__PURE__ */ jsxs10(
          "div",
          {
            ref: tickerRef,
            className: isExpanded ? "flex-1 overflow-y-auto overflow-x-hidden flex flex-wrap content-start gap-1 py-1 scrollbar-hide" : "flex-1 overflow-x-auto whitespace-nowrap scrollbar-hide flex items-center gap-3",
            children: [
              operations.length === 0 && status === "connected" && /* @__PURE__ */ jsx10("span", { className: "text-muted-foreground dark:text-slate-400 italic", children: "Waiting for events..." }),
              operations.length === 0 && status !== "connected" && /* @__PURE__ */ jsx10("span", { className: "text-muted-foreground dark:text-slate-400 italic", children: status === "connecting" ? "Connecting..." : "Not connected to event stream" }),
              operations.map((op) => {
                const config = CATEGORY_ICONS[op.category] || CATEGORY_ICONS.ingest_started;
                const isNew = newIds.has(op.id);
                return /* @__PURE__ */ jsxs10(
                  "button",
                  {
                    onClick: () => onOperationClick?.(op),
                    className: `flex items-center gap-1.5 hover:bg-muted/50 dark:hover:bg-slate-700/50 rounded px-1.5 py-0.5 transition-colors cursor-pointer ${isExpanded ? "" : "shrink-0"} ${isNew ? "animate-fade-in" : ""}`,
                    title: `${op.label}
${formatTime(op.timestamp)}
Trace: ${op.traceId || "none"}`,
                    children: [
                      /* @__PURE__ */ jsx10("span", { className: config.color, children: config.icon }),
                      /* @__PURE__ */ jsx10("span", { className: `text-foreground dark:text-slate-300 truncate ${isExpanded ? "max-w-36" : "max-w-48"}`, children: op.label }),
                      /* @__PURE__ */ jsx10("span", { className: "text-muted-foreground dark:text-slate-400", children: formatTime(op.timestamp) })
                    ]
                  },
                  op.id
                );
              })
            ]
          }
        ),
        replayControl ? /* @__PURE__ */ jsxs10(Fragment3, { children: [
          /* @__PURE__ */ jsx10("div", { className: "w-px bg-muted dark:bg-slate-700 shrink-0 my-1" }),
          /* @__PURE__ */ jsx10("div", { className: "flex items-center shrink-0 py-1", children: replayControl })
        ] }) : null
      ]
    }
  );
}

init_host_storage();
init_eventStore();
import { useState as useState10, useCallback as useCallback4 } from "react";
import { jsx as jsx11, jsxs as jsxs11 } from "react/jsx-runtime";
function ReplayButton({ onReplay, disabled, className = "", floating = true }) {
  const [hasRecording, setHasRecording] = useState10(null);
  const handleClick = useCallback4(async () => {
    const recording = await getLastRecording();
    if (!recording) {
      setHasRecording(false);
      setTimeout(() => setHasRecording(null), 2e3);
      return;
    }
    setHasRecording(true);
    onReplay(recording);
  }, [onReplay]);
  return /* @__PURE__ */ jsx11("div", { className: floating ? "absolute bottom-2 right-4 z-40" : className, children: /* @__PURE__ */ jsxs11(
    "button",
    {
      onClick: handleClick,
      disabled,
      className: "bg-card dark:bg-slate-800 hover:bg-muted dark:hover:bg-slate-700 disabled:opacity-50 text-foreground dark:text-slate-300 px-3 py-1.5 rounded-lg text-xs border border-border dark:border-slate-700 transition-colors flex items-center gap-1.5",
      title: "Replay last session",
      children: [
        /* @__PURE__ */ jsx11("svg", { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", children: /* @__PURE__ */ jsx11("polygon", { points: "5 3 19 12 5 21 5 3" }) }),
        hasRecording === false ? "No recording" : "Replay"
      ]
    }
  ) });
}

init_host_storage();
import { jsx as jsx12, jsxs as jsxs12 } from "react/jsx-runtime";
var BTN = "px-2 py-0.5 text-xs rounded border border-cyan-300 dark:border-cyan-600 hover:bg-cyan-200 dark:hover:bg-cyan-800 disabled:opacity-40 disabled:cursor-not-allowed";
function moreText(more, limit) {
  if (more === "checking") return "checking for more…";
  if (more === "none") return "nothing further";
  if (more === "tooMany") return `more than ${limit} nodes at this step, expand one of them`;
  if (more === "partial") return "some neighbours could not be loaded";
  if (more === "error") return "some neighbours could not be loaded";
  return null;
}
function HopStepper({ multiHop }) {
  const { replayState, step, nextHop, prevHop, retryMore, showAll, HOP_COLORS: HOP_COLORS2, fetchFrontierLimit } = multiHop;
  if (replayState !== "stepping" || !step) return null;
  const more = moreText(step.more, fetchFrontierLimit);
  const color = HOP_COLORS2[step.active % HOP_COLORS2.length];
  const added = step.active === 0 ? step.total === 0 ? "start node, no connections" : "start node" : `+${step.added} ${step.added === 1 ? "node" : "nodes"}`;
  return /* @__PURE__ */ jsxs12(
    "div",
    {
      role: "group",
      "aria-label": "Explore hops",
      className: "absolute top-16 left-1/2 -translate-x-1/2 bg-cyan-100 dark:bg-cyan-900/90 border border-cyan-300 dark:border-cyan-600 text-cyan-700 dark:text-cyan-200 px-3 py-2 rounded-lg text-sm z-50 flex items-center gap-3",
      children: [
        /* @__PURE__ */ jsx12("button", { type: "button", onClick: prevHop, disabled: step.active <= 0, className: BTN, children: "Back" }),
        /* @__PURE__ */ jsxs12("span", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsx12("span", { className: "w-2.5 h-2.5 rounded-full", style: { backgroundColor: color } }),
          /* @__PURE__ */ jsxs12("span", { role: "status", className: "text-xs", children: [
            "hop ",
            step.active,
            " of ",
            step.total
          ] }),
          /* @__PURE__ */ jsxs12("span", { className: "text-xs opacity-80", children: [
            added,
            step.capped ? " (capped)" : ""
          ] })
        ] }),
        more && /* @__PURE__ */ jsx12("span", { className: "text-xs opacity-80", children: more }),
        (step.more === "partial" || step.more === "error") && retryMore && /* @__PURE__ */ jsx12("button", { type: "button", onClick: retryMore, className: BTN, children: "Retry" }),
        /* @__PURE__ */ jsx12("button", { type: "button", onClick: nextHop, disabled: step.active >= step.total && step.more !== "available" && step.more !== "partial", className: BTN, children: "Next hop" }),
        /* @__PURE__ */ jsx12("button", { type: "button", onClick: showAll, className: `${BTN} font-medium`, children: "Show all" })
      ]
    }
  );
}

init_host_storage();
import React from "react";
import { jsx as jsx13, jsxs as jsxs13 } from "react/jsx-runtime";
function OriginLegend({ visible = true }) {
  if (!visible) return null;
  const entries = Object.entries(ORIGIN_BORDER_COLORS);
  return /* @__PURE__ */ jsxs13("div", { className: "absolute bottom-3 left-3 bg-background/90 dark:bg-slate-900/90 backdrop-blur-sm rounded-lg px-3 py-2 text-[10px] z-50 border border-border/50 dark:border-slate-700/50 max-w-[180px]", children: [
    /* @__PURE__ */ jsx13("div", { className: "text-muted-foreground dark:text-slate-400 uppercase tracking-wider mb-1.5 font-medium", children: "Origin" }),
    entries.map(([prefix, color]) => /* @__PURE__ */ jsxs13("div", { className: "flex items-center gap-2 py-0.5", children: [
      color ? /* @__PURE__ */ jsx13(
        "span",
        {
          className: "w-2.5 h-2.5 rounded-full inline-block flex-shrink-0",
          style: { backgroundColor: color }
        }
      ) : /* @__PURE__ */ jsx13("span", { className: "w-2.5 h-2.5 rounded-full inline-block flex-shrink-0 border border-input dark:border-slate-600" }),
      /* @__PURE__ */ jsx13("span", { className: "text-foreground dark:text-slate-300", children: prefix }),
      /* @__PURE__ */ jsx13("span", { className: "text-muted-foreground dark:text-slate-400 ml-auto", children: getTierLabel(getOriginTier(prefix)) })
    ] }, prefix))
  ] });
}

init_host_storage();
import { useRef as useRef8, useEffect as useEffect8, useCallback as useCallback5, useState as useState11, useMemo as useMemo3 } from "react";
import cytoscape from "cytoscape";
import cola from "cytoscape-cola";
import coseBilkent from "cytoscape-cose-bilkent";
import dagre from "cytoscape-dagre";

init_host_storage();

init_host_storage();
function rippleStyles(mode, container) {
  const light = mode === "light";
  const color = (name, fallback) => readColorToken(container, name) || fallback;
  const teal = color("--sm-cat-8", light ? "hsl(172,80%,27%)" : "hsl(172,78%,68%)");
  const palette = {
    focus: color("--ring", "hsl(215,80%,50%)"),
    affected: teal,
    conflict: color("--danger", light ? "hsl(0,73.7%,41.8%)" : "hsl(0,90.6%,70.8%)"),
    review: color("--warning", light ? "hsl(26,90.5%,37.1%)" : "hsl(47.9,95.8%,53.1%)"),
    replaced: teal
  };
  const styles = [{ selector: ".ripple-muted", style: { opacity: 0.22 } }];
  for (const [kind, tint] of Object.entries(palette)) {
    const opacity = kind === "replaced" ? 0.6 : 1;
    styles.push(
      { selector: "node.ripple-" + kind, style: {
        opacity,
        "border-color": tint,
        "border-width": 3,
        "border-style": kind === "replaced" ? "dashed" : "solid",
        "border-opacity": 1,
        "underlay-color": tint,
        "underlay-padding": 3,
        "underlay-opacity": 0.18
      } },
      { selector: "edge.ripple-" + kind, style: {
        opacity,
        "line-color": tint,
        "target-arrow-color": tint,
        "source-arrow-color": tint,
        width: 3,
        "underlay-color": tint
      } }
    );
  }
  styles.push({ selector: ".ripple-flash", style: { "underlay-opacity": 0.45, "underlay-padding": 8 } });
  return styles;
}

function entityNodeSize(ele) {
  const deg = ele.degree();
  return Math.min(24, Math.max(12, 12 + deg * 1.5));
}
function getCytoscapeStyles(theme = null, container = null) {
  const mode = resolveMode(theme?.mode);
  const palette = theme?.palette || {};
  const labelColor = palette.label || (mode === "light" ? "#0f172a" : "#cbd5e1");
  const labelOutline = palette.labelOutline || (mode === "light" ? "#f8fafc" : "#0f172a");
  const selectionBorder = palette.selectionBorder || (mode === "light" ? theme?.ring || "#0f172a" : "#f8fafc");
  const edgeBaseColor = palette.edge || (mode === "light" ? "#94a3b8" : "#475569");
  const edgeLabelBase = palette.edge || "#475569";
  const edgeLabelHover = palette.edge || (mode === "light" ? "#334155" : "#64748b");
  const defaultNodeFill = palette.node || "#94a3b8";
  const nodeFillFor = (typeColor) => palette.node || typeColor;
  const clusterLabelColor = mode === "light" ? "#475569" : "#94a3b8";
  const styles = [
    {
      selector: "node",
      style: {
        label: "data(label)",
        "text-valign": "bottom",
        "text-halign": "center",
        "font-size": "10px",
        color: labelColor,
        "text-outline-width": 2,
        "text-outline-color": labelOutline,
        "background-color": defaultNodeFill,
        width: 16,
        height: 16,
        "border-width": (ele) => {
          const prefix = ele.data("origin_prefix");
          if (!prefix || prefix === "user" || !ORIGIN_BORDER_COLORS[prefix]) return 0;
          return 2;
        },
        "border-color": (ele) => {
          const prefix = ele.data("origin_prefix");
          return ORIGIN_BORDER_COLORS[prefix] || "#94a3b8";
        },
        "border-opacity": (ele) => {
          const prefix = ele.data("origin_prefix");
          return prefix && prefix !== "user" && ORIGIN_BORDER_COLORS[prefix] ? 0.85 : 0;
        },
        "border-style": "solid",
        "text-max-width": "100px",
        "text-wrap": "ellipsis"
      }
    },
    {
      selector: "node:selected",
      style: {
        "border-width": 3,
        "border-color": selectionBorder,
        "border-opacity": 1,
        width: 24,
        height: 24,
        "font-size": "12px",
        "font-weight": "bold",
        "z-index": 999
      }
    },
    {
      selector: "node.highlighted",
      style: {
        "border-width": 3,
        "border-color": "#fbbf24",
        width: 22,
        height: 22
      }
    },
    {
      selector: "node.dimmed",
      style: {
        display: "none"
      }
    },
    {
      selector: "node.neighbor",
      style: {
        "border-width": 2,
        "border-color": "#60a5fa",
        opacity: 1
      }
    },
    {
      selector: "node.hovered",
      style: {
        "border-width": 4,
        "border-color": (ele) => ele.style("background-color"),
        "border-opacity": 0.9,
        "overlay-color": (ele) => ele.style("background-color"),
        "overlay-padding": 6,
        "overlay-opacity": 0.15,
        "z-index": 100
      }
    },
    {
      selector: "node.hover-dimmed",
      style: {
        opacity: 0.25
      }
    },
    {
      selector: "edge.hover-dimmed",
      style: {
        opacity: 0.1
      }
    },
    {
      selector: "edge",
      style: {
        width: (ele) => {
          const w = ele.data("weight") || ele.data("strength") || 1;
          return Math.min(4, Math.max(0.5, w * 1.5));
        },
        "line-color": edgeBaseColor,
        "target-arrow-shape": "triangle",
        "target-arrow-color": edgeBaseColor,
        "target-arrow-width": 0.8,
        "curve-style": "bezier",
        opacity: 0.6,
        label: (ele) => {
          const t = ele.data("type") || ele.data("label") || "";
          return t === "RELATED_ENTITY" ? "" : t;
        },
        "font-size": "8px",
        color: edgeLabelBase,
        "text-outline-width": 1,
        "text-outline-color": labelOutline,
        "text-rotation": "autorotate"
      }
    },
    {
      selector: "edge.bridge",
      style: {
        width: 1,
        "line-style": "dashed",
        "line-dash-pattern": [4, 4],
        "target-arrow-shape": "none",
        opacity: 0.4,
        label: ""
      }
    },
    {
      selector: "edge:selected",
      style: {
        width: 2,
        "line-color": selectionBorder,
        opacity: 1,
        color: edgeLabelHover
      }
    },
    {
      selector: "edge.highlighted",
      style: {
        width: 3,
        "line-color": "#fbbf24",
        opacity: 1,
        "z-index": 999
      }
    },
    {
      selector: "edge.dimmed",
      style: {
        display: "none"
      }
    },
    {
      selector: "edge.hover-edge-visible",
      style: {
        color: edgeLabelHover
      }
    },
    {
      selector: "edge.bridge.hover-edge-visible",
      style: {
        label: "data(bridgeLabel)",
        opacity: 0.9,
        "font-size": "9px"
      }
    },
    {
      selector: "edge.bridge.hover-dimmed",
      style: {
        opacity: 0.1
      }
    }
  ];
  for (const [type, color] of Object.entries(MEMORY_COLORS)) {
    styles.push({
      selector: `node[type="${type}"]`,
      style: { "background-color": nodeFillFor(color), width: 28, height: 28 }
    });
  }
  for (const [type, color] of Object.entries(ENTITY_COLORS)) {
    styles.push({
      selector: `node[type="${type}"]`,
      style: {
        "background-color": nodeFillFor(color),
        width: entityNodeSize,
        height: entityNodeSize
      }
    });
  }
  styles.push({
    selector: 'node[type="decision"]',
    style: {
      shape: DECISION_NODE_SHAPE,
      "background-color": nodeFillFor(MEMORY_COLORS.decision),
      width: DECISION_NODE_SIZE,
      height: DECISION_NODE_SIZE,
      "font-weight": "bold"
    }
  });
  for (const [statusKey, statusDef] of Object.entries(DECISION_STATUSES)) {
    styles.push({
      selector: `node[type="decision"].decision-status-${statusKey}`,
      style: {
        "border-color": statusDef.color,
        "border-style": statusDef.border_style,
        "border-width": statusDef.border_width,
        "border-opacity": 1
      }
    });
  }
  styles.push({
    selector: 'node[type="decision"].decision-status-retracted',
    style: { opacity: 0.55 }
  });
  styles.push({
    selector: `node.${DECISION_CONTRADICTION_CLASS}`,
    style: {
      "overlay-color": DECISION_OVERLAY.contradiction_pulse_color,
      "overlay-padding": DECISION_OVERLAY.contradiction_pulse_padding,
      "overlay-opacity": DECISION_OVERLAY.contradiction_pulse_opacity,
      "border-color": DECISION_OVERLAY.contradiction_pulse_color,
      "border-width": 3,
      "border-opacity": 1,
      "z-index": 1500
    }
  });
  styles.push({
    selector: `node.${DECISION_CHAIN_HIGHLIGHT_CLASS}`,
    style: {
      "border-color": DECISION_EDGE_STYLES.CHAIN_HIGHLIGHT_COLOR,
      "border-width": 4,
      "border-opacity": 1,
      "z-index": 1200
    }
  });
  styles.push({
    selector: `edge[type="${DECISION_SUPERSEDES_EDGE_TYPE}"]`,
    style: {
      "line-color": DECISION_EDGE_STYLES.SUPERSEDES.color,
      "target-arrow-color": DECISION_EDGE_STYLES.SUPERSEDES.color,
      "target-arrow-shape": DECISION_EDGE_STYLES.SUPERSEDES.arrow,
      width: DECISION_EDGE_STYLES.SUPERSEDES.width,
      "line-style": DECISION_EDGE_STYLES.SUPERSEDES.line_style,
      opacity: 0.95,
      "z-index": 50
    }
  });
  styles.push({
    selector: `edge[type="${DECISION_SUPERSEDES_EDGE_TYPE}"].${DECISION_CHAIN_HIGHLIGHT_CLASS}`,
    style: {
      "line-color": DECISION_EDGE_STYLES.CHAIN_HIGHLIGHT_COLOR,
      "target-arrow-color": DECISION_EDGE_STYLES.CHAIN_HIGHLIGHT_COLOR,
      width: DECISION_EDGE_STYLES.SUPERSEDES.width + 1.5,
      "z-index": 1300
    }
  });
  styles.push({
    selector: `edge[type="${DECISION_CONFLICT_EDGE_TYPE}"]`,
    style: {
      "line-color": DECISION_EDGE_STYLES.CONFLICTS_WITH.color,
      "target-arrow-color": DECISION_EDGE_STYLES.CONFLICTS_WITH.color,
      "target-arrow-shape": DECISION_EDGE_STYLES.CONFLICTS_WITH.arrow,
      width: DECISION_EDGE_STYLES.CONFLICTS_WITH.width,
      "line-style": DECISION_EDGE_STYLES.CONFLICTS_WITH.line_style,
      opacity: 0.9,
      "z-index": 60
    }
  });
  styles.push({
    selector: 'node[category="grounding"]',
    style: { "background-color": nodeFillFor(SPECIAL_COLORS.grounding), width: 16, height: 16 }
  });
  for (const sel of ["node.grounded", "node[grounded]"]) {
    styles.push({
      selector: sel,
      style: {
        "border-width": 1.5,
        "border-color": "#64748b",
        "border-opacity": 1
      }
    });
  }
  styles.push({
    selector: "node.streaming-new",
    style: {
      "border-width": 4,
      "border-color": "#22d3ee",
      "border-opacity": 1,
      "overlay-color": "#22d3ee",
      "overlay-padding": 6,
      "overlay-opacity": 0.25,
      "z-index": 1e3
    }
  });
  styles.push({
    selector: "node.grounding-flash",
    style: {
      "border-width": 5,
      "border-color": "#4ade80",
      "border-opacity": 1,
      "overlay-color": "#4ade80",
      "overlay-padding": 8,
      "overlay-opacity": 0.3,
      "z-index": 1e3
    }
  });
  styles.push({
    selector: "node.lod-cluster",
    style: {
      "background-opacity": 0.08,
      "background-color": "#64748b",
      "border-width": 2,
      "border-color": (ele) => ENTITY_COLORS[ele.data("type")] || "#64748b",
      "border-opacity": 0.4,
      shape: "round-rectangle",
      "text-valign": "top",
      "text-halign": "center",
      "font-size": "11px",
      "font-weight": "bold",
      color: clusterLabelColor,
      "padding": "12px"
    }
  });
  const decayBuckets = [
    { bucket: "recent", ratio: 0.15 },
    { bucket: "aging", ratio: 0.35 },
    { bucket: "old", ratio: 0.55 }
  ];
  for (const { bucket, ratio } of decayBuckets) {
    styles.push({
      selector: `node[age_bucket="${bucket}"]`,
      style: {
        "background-color": (ele) => {
          const base = palette.node || getNodeColor(ele.data("type"), ele.data("category"));
          return desaturateColor(base, ratio);
        }
      }
    });
  }
  for (const [kind, values] of Object.entries(ANNOTATION_COLORS)) {
    if (kind === "search_match") continue;
    for (const [value, color] of Object.entries(values)) {
      if (typeof color !== "string") continue;
      styles.push({
        selector: `node.anno-fill-${kind}-${value}`,
        style: { "background-color": color }
      });
      styles.push({
        selector: `edge.anno-fill-${kind}-${value}`,
        style: { "line-color": color }
      });
    }
  }
  for (const [kind, values] of Object.entries(ANNOTATION_BORDERS || {})) {
    for (const [value, border] of Object.entries(values)) {
      styles.push({
        selector: `node.anno-border-${kind}-${value}`,
        style: {
          "border-color": border.color,
          "border-style": border.style,
          "border-width": border.width
        }
      });
    }
  }
  const opacityMap = { high: 1, medium: 0.7, low: 0.4, unscored: 0.5 };
  const confidenceColors = ANNOTATION_COLORS.confidence;
  if (confidenceColors) {
    for (const value of Object.keys(confidenceColors)) {
      styles.push({
        selector: `node.anno-opacity-confidence-${value}`,
        style: { opacity: opacityMap[value] || 0.7 }
      });
    }
  }
  const searchColors = ANNOTATION_COLORS.search_match || {};
  for (const [value, config] of Object.entries(searchColors)) {
    if (typeof config === "object" && config.color) {
      styles.push({
        selector: `node.anno-overlay-search_match-${value}`,
        style: {
          "overlay-color": config.color,
          "overlay-opacity": config.opacity || 0,
          "overlay-padding": config.padding || 0
        }
      });
    }
  }
  return styles.concat(rippleStyles(mode, container));
}

init_host_storage();
var isDataClass = (cls) => cls === "grounded" || cls.startsWith(DECISION_STATUS_CLASS_PREFIX);
var isEdgeDef = (el) => el.group === "edges" || el.data && "source" in el.data;
var NEW_NODE_RADIUS = 90;
var GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
function syncDataClasses(ele, classes2) {
  const wanted = new Set(String(classes2 || "").split(/\s+/).filter(Boolean));
  for (const cls of ele.classes()) {
    if (isDataClass(cls) && !wanted.has(cls)) ele.removeClass(cls);
  }
  for (const cls of wanted) ele.addClass(cls);
}
function graphCentre(cy, placedIds) {
  const placed = cy.nodes().filter((n) => placedIds.has(n.id()));
  if (placed.length) {
    const bb = placed.boundingBox();
    return { x: (bb.x1 + bb.x2) / 2, y: (bb.y1 + bb.y2) / 2 };
  }
  return { x: 0, y: 0 };
}
function placeNewNodes(cy, newIds, edgeDefs, survivorIds) {
  const neighbours = /* @__PURE__ */ new Map();
  for (const e of edgeDefs) {
    const { source, target } = e.data;
    if (!neighbours.has(source)) neighbours.set(source, []);
    if (!neighbours.has(target)) neighbours.set(target, []);
    neighbours.get(source).push(target);
    neighbours.get(target).push(source);
  }
  const placed = new Set(survivorIds);
  const pending = new Set(newIds);
  const childCount = /* @__PURE__ */ new Map();
  const place = (id, anchorPos, anchorKey) => {
    const k = childCount.get(anchorKey) || 0;
    childCount.set(anchorKey, k + 1);
    const r = NEW_NODE_RADIUS * (1 + Math.floor(k / 8) * 0.6);
    const angle = k * GOLDEN_ANGLE;
    cy.getElementById(id).position({ x: anchorPos.x + r * Math.cos(angle), y: anchorPos.y + r * Math.sin(angle) });
    placed.add(id);
    pending.delete(id);
  };
  let progressed = true;
  while (pending.size && progressed) {
    progressed = false;
    for (const id of [...pending]) {
      const anchor = (neighbours.get(id) || []).find((n) => placed.has(n));
      if (anchor) {
        place(id, cy.getElementById(anchor).position(), anchor);
        progressed = true;
      }
    }
  }
  if (pending.size) {
    const centre = graphCentre(cy, survivorIds);
    for (const id of [...pending]) place(id, centre, "__centre__");
  }
}
function applyGraphMerge(cy, elements, { afterMerge } = {}) {
  const isInitial = cy.nodes().length === 0;
  const nodeDefs = /* @__PURE__ */ new Map();
  const edgeDefs = /* @__PURE__ */ new Map();
  for (const el of elements || []) {
    const id = el?.data?.id;
    if (!id) continue;
    (isEdgeDef(el) ? edgeDefs : nodeDefs).set(id, el);
  }
  const added = [];
  const removed = [];
  const skippedEdges = [];
  cy.batch(() => {
    cy.edges().forEach((e) => {
      if (e.data("bridge")) return;
      const def = edgeDefs.get(e.id());
      if (!def || def.data.source !== e.data("source") || def.data.target !== e.data("target")) {
        removed.push(e.id());
        e.remove();
      }
    });
    cy.nodes().forEach((n) => {
      if (n.removed() || nodeDefs.has(n.id())) return;
      if (n.isParent()) n.children().move({ parent: null });
      removed.push(n.id());
      n.remove();
    });
    const survivorIds = /* @__PURE__ */ new Set();
    for (const [id, def] of nodeDefs) {
      const existing = cy.getElementById(id);
      if (existing.length && existing.isNode()) {
        existing.data(def.data);
        syncDataClasses(existing, def.classes);
        survivorIds.add(id);
      } else {
        if (existing.length) existing.remove();
        cy.add(def);
        added.push(id);
      }
    }
    const liveEdgeDefs = [];
    for (const [id, def] of edgeDefs) {
      const { source, target } = def.data;
      if (!cy.getElementById(source).length || !cy.getElementById(target).length) {
        skippedEdges.push(id);
        continue;
      }
      liveEdgeDefs.push(def);
      const existing = cy.getElementById(id);
      if (existing.length && existing.isEdge()) {
        existing.data(def.data);
      } else {
        if (existing.length) existing.remove();
        cy.add(def);
        added.push(id);
      }
    }
    const newNodeIds = added.filter((id) => nodeDefs.has(id));
    if (!isInitial && newNodeIds.length) placeNewNodes(cy, newNodeIds, liveEdgeDefs, survivorIds);
    afterMerge?.(cy);
  });
  if (skippedEdges.length) {
    console.warn(
      `[graphMerge] skipped ${skippedEdges.length} edge(s) whose endpoint is not in the graph payload: ` + skippedEdges.slice(0, 5).join(", ") + (skippedEdges.length > 5 ? ", …" : "")
    );
  }
  return { isInitial, added, removed, skippedEdges };
}

init_host_storage();
function containerHasArea(cy) {
  const el = cy && typeof cy.container === "function" ? cy.container() : null;
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

init_host_storage();
var DEFAULT_LAYOUT_NAME = "cose-bilkent";
var COUNT_RELAYOUT_DELAY_MS = 250;
function graphCounts(cy) {
  const real = (ele) => !ele.data("_isPulse");
  return { nodes: cy.nodes().filter(real).length, edges: cy.edges().filter(real).length };
}
function countsChanged(prev, next) {
  return !prev || prev.nodes !== next.nodes || prev.edges !== next.edges;
}
function countRelayoutRequest(lastLayoutName, autoFit) {
  return {
    layoutName: lastLayoutName || DEFAULT_LAYOUT_NAME,
    options: { randomize: false, fit: !!autoFit }
  };
}
function shouldScheduleAfterAdd(addedCount, { relayout = true } = {}) {
  return addedCount > 0 && relayout !== false;
}
function revealRelayoutRequest(lastLayoutName) {
  return {
    layoutName: lastLayoutName || DEFAULT_LAYOUT_NAME,
    options: { animate: false, randomize: true }
  };
}
function createCountRelayout({
  getCy,
  run,
  delayMs = COUNT_RELAYOUT_DELAY_MS,
  setTimer = setTimeout,
  clearTimer = clearTimeout
}) {
  let lastCounts = null;
  let timer = null;
  const fire = () => {
    timer = null;
    const cy = getCy();
    if (!cy || lastCounts === null || cy.nodes().length === 0) return;
    if (!containerHasArea(cy)) return;
    if (!countsChanged(lastCounts, graphCounts(cy))) return;
    run();
  };
  return {
    markLaidOut() {
      const cy = getCy();
      if (cy) lastCounts = graphCounts(cy);
    },
    schedule() {
      if (timer !== null) clearTimer(timer);
      timer = setTimer(fire, delayMs);
    },
    cancel() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      lastCounts = null;
    }
  };
}

init_host_storage();
var MAX_LAYOUT_RETRIES = 2;
var isHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
var isGone = (cy) => typeof cy.destroyed === "function" && cy.destroyed();
var key = (p) => `${Math.round(p.x)},${Math.round(p.y)}`;
function snapshotPositions(nodes) {
  const out = /* @__PURE__ */ new Map();
  nodes.forEach((n) => out.set(n.id(), key(n.position())));
  return out;
}
function layoutLeftNodesStacked(nodes, before) {
  if (nodes.length < 2) return false;
  const seen = /* @__PURE__ */ new Set();
  let moved = false;
  let stacked = false;
  nodes.forEach((n) => {
    const now = key(n.position());
    if (before.get(n.id()) !== now) moved = true;
    if (seen.has(now)) stacked = true;
    seen.add(now);
  });
  return !moved && stacked;
}
function runCheckedLayout(cy, config, { onStop, label = "graph", attempt = 0 } = {}) {
  let cancelled = false;
  let waiting = null;
  const cancel = () => {
    cancelled = true;
    if (waiting) document.removeEventListener("visibilitychange", waiting);
    waiting = null;
  };
  const start = (n) => {
    if (cancelled || isGone(cy)) return;
    if (isHidden()) {
      waiting = () => {
        if (isHidden()) return;
        document.removeEventListener("visibilitychange", waiting);
        waiting = null;
        start(n);
      };
      document.addEventListener("visibilitychange", waiting);
      return;
    }
    const nodes = config.eles ? config.eles.nodes() : cy.nodes();
    const before = snapshotPositions(nodes);
    const layout = cy.layout(config);
    layout.one("layoutstop", () => {
      if (cancelled || isGone(cy)) return;
      if (layoutLeftNodesStacked(nodes, before)) {
        if (n < MAX_LAYOUT_RETRIES) {
          console.warn(`[${label}] layout "${config.name}" stopped before moving any of its ${nodes.length} nodes (stacked); re-running it (retry ${n + 1} of ${MAX_LAYOUT_RETRIES}).`);
          start(n + 1);
          return;
        }
        console.warn(`[${label}] layout "${config.name}" stopped before moving any of its ${nodes.length} nodes ${MAX_LAYOUT_RETRIES + 1} times; giving up, stacked nodes stay stacked until the next layout.`);
      }
      onStop?.();
    });
    layout.run();
  };
  start(attempt);
  return cancel;
}

function removeIdsFromSelection(selectedIds, removedIds) {
  const removed = new Set(removedIds);
  const next = /* @__PURE__ */ new Set();
  selectedIds.forEach((id) => {
    if (!removed.has(id)) next.add(id);
  });
  return next;
}
var registered = false;
if (!registered) {
  cytoscape.use(cola);
  cytoscape.use(coseBilkent);
  cytoscape.use(dagre);
  registered = true;
}
var STREAMING_LAYOUT = {
  name: "cola",
  animate: true,
  animationDuration: 150,
  refresh: 2,
  maxSimulationTime: 1200,
  ungrabifyWhileSimulating: false,
  fit: false,
  padding: 20,
  nodeSpacing: () => 12,
  edgeLength: 110,
  randomize: false,
  avoidOverlap: true
};
function getFitElements(cy) {
  const active = cy.elements(":visible").not(".dimmed");
  return active.length > 0 ? active : cy.elements(":visible");
}
function planContainerResize({ hadArea, hasArea, hasPendingLayout, nodeCount, autoFit }) {
  if (nodeCount === 0) return "none";
  if (!hadArea && hasArea) return hasPendingLayout ? "run-pending-layout" : "relayout";
  if (hasArea && autoFit) return "fit";
  return "none";
}
function getFitPadding(cy) {
  return Math.round(Math.max(12, Math.min(48, Math.min(cy.width(), cy.height()) * 0.03)));
}
function effectiveTheme(theme, mode, container) {
  const resolved = resolveMode(theme?.mode ?? mode);
  if (resolved !== "light") return { ...theme || {}, mode: resolved };
  const ring = readColorToken(container, "--ring") || void 0;
  if (!ring && !warnedNoRing) {
    warnedNoRing = true;
    console.warn("[smart-memory-graph] light mode but --ring is not defined on the graph container: the selection border falls back to #0f172a. Load the design-system tokens on the host.");
  }
  return { ...theme || {}, mode: resolved, ring };
}
var warnedNoRing = false;
function useCytoscape(containerRef, options = {}) {
  const { theme = null, mode = null, keepView = false } = options;
  const cyRef = useRef8(null);
  const [containerReady, setContainerReady] = useState11(false);
  const [cyReady, setCyReady] = useState11(false);
  const [autoFit, setAutoFit] = useState11(true);
  const autoFitRef = useRef8(true);
  useEffect8(() => {
    autoFitRef.current = autoFit;
  }, [autoFit]);
  const lastLayoutNameRef = useRef8(null);
  const countRelayoutRef = useRef8(null);
  if (countRelayoutRef.current === null) {
    countRelayoutRef.current = createCountRelayout({
      getCy: () => cyRef.current,
      run: () => {
        const { layoutName, options: options2 } = countRelayoutRequest(lastLayoutNameRef.current, autoFitRef.current);
        runLayoutRef.current?.(layoutName, options2);
      }
    });
  }
  const [selectedNodeIds, setSelectedNodeIds] = useState11(/* @__PURE__ */ new Set());
  const [selectionMode, setSelectionModeState] = useState11(false);
  const selectionModeRef = useRef8(false);
  const onNodeClickRef = useRef8(null);
  const onNodeDblClickRef = useRef8(null);
  const onNodeHoverRef = useRef8(null);
  const onNodeHoverOutRef = useRef8(null);
  const onBgClickRef = useRef8(null);
  const lastFilterArgsRef = useRef8(null);
  const isolationRef = useRef8(false);
  const isolatedIdsRef = useRef8(null);
  const setContainerRef = useCallback5((node) => {
    containerRef.current = node;
    setContainerReady(!!node);
  }, [containerRef]);
  useEffect8(() => {
    if (!containerRef.current) return;
    if (cyRef.current) return;
    const container = containerRef.current;
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    const cy = cytoscape({
      container,
      style: getCytoscapeStyles(effectiveTheme(theme, mode, container), container),
      elements: [],
      layout: { name: "preset" },
      minZoom: 0.1,
      maxZoom: 5,
      wheelSensitivity: 0.3,
      boxSelectionEnabled: false,
      autounselectify: false
    });
    cy.on("tap", "node", (evt) => {
      const node = evt.target;
      if (!node.isNode() || node === cy) return;
      if (selectionModeRef.current) return;
      if (onNodeClickRef.current) onNodeClickRef.current(node.data());
    });
    cy.on("dbltap", "node", (evt) => {
      const node = evt.target;
      if (node !== cy && node.isNode() && onNodeDblClickRef.current) {
        onNodeDblClickRef.current(node.data());
      }
    });
    cy.on("mouseover", "node", (evt) => {
      const node = evt.target;
      if (node === cy || !node.isNode()) return;
      cy.batch(() => {
        const neighborhood = node.closedNeighborhood();
        cy.elements(":visible").not(neighborhood).not(".dimmed").addClass("hover-dimmed");
        node.connectedEdges(":visible").addClass("hover-edge-visible");
        node.addClass("hovered");
      });
      if (onNodeHoverRef.current) {
        const pos = evt.renderedPosition || evt.position;
        onNodeHoverRef.current(node.data(), pos);
      }
    });
    cy.on("mouseover", "edge.bridge", (evt) => {
      evt.target.addClass("hover-edge-visible");
    });
    cy.on("mouseout", "edge.bridge", (evt) => {
      evt.target.removeClass("hover-edge-visible");
    });
    cy.on("mouseout", "node", () => {
      cy.batch(() => {
        cy.elements().removeClass("hover-dimmed hover-edge-visible hovered");
      });
      onNodeHoverOutRef.current?.();
    });
    cy.on("tap", (evt) => {
      if (evt.target === cy) {
        cy.elements().unselect();
        cy.elements().removeClass("neighbor");
        onBgClickRef.current?.();
      }
    });
    const syncSelection = () => {
      setSelectedNodeIds(new Set(cy.nodes(":selected").map((n) => n.id())));
    };
    cy.on("select unselect", "node", syncSelection);
    let hadArea = false;
    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const hasArea = (rect?.width || 0) > 0 && (rect?.height || 0) > 0;
      if (keepView && !hasArea) {
        hadArea = false;
        return;
      }
      cy.resize();
      const action = planContainerResize({
        hadArea,
        hasArea,
        hasPendingLayout: pendingLayoutRef.current !== null,
        nodeCount: cy.nodes().length,
        autoFit: autoFitRef.current
      });
      if (action === "run-pending-layout") {
        const pending = pendingLayoutRef.current;
        pendingLayoutRef.current = null;
        runLayoutRef.current?.(pending.layoutName, pending.options);
      } else if (!keepView && action === "relayout") {
        const { layoutName, options: options2 } = revealRelayoutRequest(lastLayoutNameRef.current);
        runLayoutRef.current?.(layoutName, options2);
      } else if (!keepView && action === "fit") {
        cy.fit(getFitElements(cy), getFitPadding(cy));
      }
      hadArea = hasArea;
    });
    resizeObserver.observe(container);
    cyRef.current = cy;
    setCyReady(true);
    return () => {
      resizeObserver.disconnect();
      countRelayoutRef.current.cancel();
      cy.destroy();
      cyRef.current = null;
      setCyReady(false);
    };
  }, [containerReady, containerRef, keepView]);
  function restoreDimmingState(cy) {
    if (!cy) return;
    if (isolationRef.current && isolatedIdsRef.current) {
      const ids = isolatedIdsRef.current;
      cy.batch(() => {
        cy.nodes().forEach((n) => {
          if (!ids.has(n.id())) n.addClass("dimmed");
        });
        cy.edges().forEach((e) => {
          if (!ids.has(e.source().id()) || !ids.has(e.target().id())) {
            e.addClass("dimmed");
          }
        });
      });
    } else if (lastFilterArgsRef.current) {
      const { visibleNodeIds, visibleEdgeTypes, cascade } = lastFilterArgsRef.current;
      cy.batch(() => {
        const nodesWithVisibleEdge = /* @__PURE__ */ new Set();
        cy.edges().forEach((edge) => {
          const srcOk = visibleNodeIds.has(edge.source().id());
          const tgtOk = visibleNodeIds.has(edge.target().id());
          const edgeOk = !visibleEdgeTypes || edge.data("bridge") || visibleEdgeTypes.has(edge.data("type"));
          if (srcOk && tgtOk && edgeOk) {
            edge.removeClass("dimmed");
            nodesWithVisibleEdge.add(edge.source().id());
            nodesWithVisibleEdge.add(edge.target().id());
          } else {
            edge.addClass("dimmed");
          }
        });
        cy.nodes().forEach((node) => {
          if (!visibleNodeIds.has(node.id())) {
            node.addClass("dimmed");
          } else if (!cascade || nodesWithVisibleEdge.has(node.id())) {
            node.removeClass("dimmed");
          } else {
            node.addClass("dimmed");
          }
        });
      });
    }
  }
  const setElements = useCallback5((elements) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().remove();
      cy.add(elements);
      restoreDimmingState(cy);
    });
  }, []);
  const mergeElements = useCallback5((elements) => {
    const cy = cyRef.current;
    if (!cy) return { isInitial: true };
    const result = applyGraphMerge(cy, elements, { afterMerge: restoreDimmingState });
    if (!keepView && (result.added.length || result.removed.length)) countRelayoutRef.current.schedule();
    return result;
  }, [keepView]);
  const firstLayoutRef = useRef8(true);
  const runLayoutRef = useRef8(null);
  const pendingLayoutRef = useRef8(null);
  const runLayout = useCallback5((layoutName = "cose-bilkent", options2 = {}) => {
    const cy = cyRef.current;
    if (!cy || cy.nodes().length === 0) return;
    if (!containerHasArea(cy)) {
      pendingLayoutRef.current = { layoutName, options: options2 };
      return;
    }
    lastLayoutNameRef.current = layoutName;
    const isFirstLayout = firstLayoutRef.current;
    const shouldAnimate = !isFirstLayout;
    firstLayoutRef.current = false;
    const layoutDefaults = {
      "cose-bilkent": {
        name: "cose-bilkent",
        quality: "default",
        animate: shouldAnimate,
        animationDuration: 600,
        animationEasing: "ease-in-out-sine",
        nodeDimensionsIncludeLabels: true,
        fit: true,
        padding: 30,
        idealEdgeLength: 110,
        edgeElasticity: 0.12,
        nodeRepulsion: 1e4,
        nestingFactor: 0.05,
        gravity: 1.6,
        gravityRange: 2.4,
        gravityCompound: 1,
        gravityRangeCompound: 2,
        numIter: 1200,
        tile: false,
        randomize: true
      },
      dagre: {
        name: "dagre",
        rankDir: "TB",
        animate: shouldAnimate,
        animationDuration: 600,
        animationEasing: "ease-in-out-sine",
        fit: true,
        padding: 30,
        nodeSep: 50,
        rankSep: 80
      },
      circle: {
        name: "circle",
        animate: shouldAnimate,
        animationDuration: 600,
        animationEasing: "ease-in-out-sine",
        fit: true,
        padding: 30
      },
      concentric: {
        name: "concentric",
        animate: shouldAnimate,
        animationDuration: 600,
        animationEasing: "ease-in-out-sine",
        fit: true,
        padding: 30,
        concentric: (node) => node.degree(),
        levelWidth: () => 2
      },
      grid: {
        name: "grid",
        animate: shouldAnimate,
        animationDuration: 600,
        animationEasing: "ease-in-out-sine",
        fit: true,
        padding: 30,
        condense: true
      }
    };
    const { onComplete, ...layoutOptions } = options2;
    const config = {
      ...layoutDefaults[layoutName] || { name: layoutName },
      ...layoutOptions
    };
    if (isFirstLayout) {
      if (layoutOptions.fit !== false) config.fit = true;
      if (Object.prototype.hasOwnProperty.call(config, "randomize")) {
        config.randomize = true;
      }
    }
    const fitOnStop = () => {
      if (config.fit !== false) {
        cy.resize();
        cy.fit(getFitElements(cy), getFitPadding(cy));
      }
      onComplete?.();
    };
    const run = () => {
      countRelayoutRef.current.markLaidOut();
      const runConfig = { ...config };
      if (!layoutOptions.eles) {
        const shown = cy.elements().not(".dimmed");
        if (shown.nodes().length > 0 && shown.length < cy.elements().length) runConfig.eles = shown;
      }
      runCheckedLayout(cy, runConfig, { onStop: fitOnStop, label: "graph" });
    };
    if (isFirstLayout) {
      requestAnimationFrame(() => {
        cy.resize();
        if (!containerHasArea(cy)) {
          pendingLayoutRef.current = { layoutName, options: options2 };
          firstLayoutRef.current = true;
          return;
        }
        run();
      });
      return;
    }
    run();
  }, []);
  runLayoutRef.current = runLayout;
  const zoomIn = useCallback5(() => {
    const cy = cyRef.current;
    if (cy) cy.zoom({ level: cy.zoom() * 1.3, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }, []);
  const zoomOut = useCallback5(() => {
    const cy = cyRef.current;
    if (cy) cy.zoom({ level: cy.zoom() / 1.3, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }, []);
  const fitToScreen = useCallback5(() => {
    const cy = cyRef.current;
    if (cy) cy.fit(getFitElements(cy), getFitPadding(cy));
  }, []);
  const applyFilter = useCallback5((visibleNodeIds, visibleEdgeTypes, cascade = true) => {
    const cy = cyRef.current;
    if (!cy) return;
    lastFilterArgsRef.current = { visibleNodeIds, visibleEdgeTypes, cascade };
    cy.batch(() => {
      const nodesWithVisibleEdge = /* @__PURE__ */ new Set();
      const targetsOfFilteredEdges = /* @__PURE__ */ new Set();
      cy.edges().forEach((edge) => {
        const srcTypeOk = visibleNodeIds.has(edge.source().id());
        const tgtTypeOk = visibleNodeIds.has(edge.target().id());
        const edgeTypeOk = !visibleEdgeTypes || edge.data("bridge") || visibleEdgeTypes.has(edge.data("type"));
        if (srcTypeOk && tgtTypeOk && edgeTypeOk) {
          edge.removeClass("dimmed");
          nodesWithVisibleEdge.add(edge.source().id());
          nodesWithVisibleEdge.add(edge.target().id());
        } else {
          edge.addClass("dimmed");
          if (srcTypeOk && tgtTypeOk && !edgeTypeOk) {
            targetsOfFilteredEdges.add(edge.target().id());
          }
        }
      });
      cy.nodes().forEach((node) => {
        if (!visibleNodeIds.has(node.id())) {
          node.addClass("dimmed");
          return;
        }
        if (!cascade) {
          node.removeClass("dimmed");
          return;
        }
        const hasVisibleEdge = nodesWithVisibleEdge.has(node.id());
        if (!hasVisibleEdge) {
          node.addClass("dimmed");
        } else {
          node.removeClass("dimmed");
        }
      });
    });
  }, []);
  const reapplyFilters = useCallback5(() => {
    const args = lastFilterArgsRef.current;
    if (args) {
      applyFilter(args.visibleNodeIds, args.visibleEdgeTypes, args.cascade);
    }
  }, [applyFilter]);
  const applyAnnotations = useCallback5((annotations) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().forEach((ele) => {
        const classes2 = ele.classes();
        classes2.forEach((cls) => {
          if (cls.startsWith("anno-")) ele.removeClass(cls);
        });
      });
      if (!annotations || !annotations.activeKinds?.length) return;
      const precedence = annotations.precedence || ANNOTATION_PRECEDENCE;
      const availableChannels = ["fill", "border", "opacity"];
      const lockedKinds = CHANNEL_LOCKED_KINDS || {};
      const resolveChannels = (annoList) => {
        const assignment = {};
        for (const anno of annoList) {
          if (lockedKinds[anno.kind]) {
            assignment[anno.kind] = lockedKinds[anno.kind];
          }
        }
        const presentKinds = new Set(annoList.map((a) => a.kind));
        let chIdx = 0;
        for (const kind of precedence) {
          if (!presentKinds.has(kind)) continue;
          if (assignment[kind]) continue;
          if (chIdx < availableChannels.length) {
            assignment[kind] = availableChannels[chIdx++];
          }
        }
        return assignment;
      };
      const applyToElement = (eleId, annoList) => {
        const ele = cy.getElementById(eleId);
        if (!ele.length) return;
        const assignment = resolveChannels(annoList);
        for (const anno of annoList) {
          const channel = assignment[anno.kind];
          if (!channel) continue;
          ele.addClass(`anno-${channel}-${anno.kind}-${anno.value}`);
        }
      };
      if (annotations.nodes) {
        for (const [nodeId, annoList] of Object.entries(annotations.nodes)) {
          applyToElement(nodeId, annoList);
        }
      }
      if (annotations.edges) {
        for (const [edgeId, annoList] of Object.entries(annotations.edges)) {
          applyToElement(edgeId, annoList);
        }
      }
    });
  }, []);
  const clearAnnotations = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().forEach((ele) => {
        const classes2 = ele.classes();
        classes2.forEach((cls) => {
          if (cls.startsWith("anno-")) ele.removeClass(cls);
        });
      });
    });
  }, []);
  const clearHighlights = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("highlighted dimmed neighbor");
    });
    if (isolationRef.current && isolatedIdsRef.current) {
      const ids = isolatedIdsRef.current;
      cy.batch(() => {
        cy.nodes().forEach((n) => {
          if (!ids.has(n.id())) n.addClass("dimmed");
        });
        cy.edges().forEach((e) => {
          if (!ids.has(e.source().id()) || !ids.has(e.target().id())) {
            e.addClass("dimmed");
          }
        });
      });
    } else {
      reapplyFilters();
    }
  }, [reapplyFilters]);
  const highlightElements = useCallback5((nodeIds, edgeIds = []) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("highlighted");
      nodeIds.forEach((id) => {
        const node = cy.getElementById(id);
        if (node.length) node.addClass("highlighted");
      });
      edgeIds.forEach((id) => {
        const edge = cy.getElementById(id);
        if (edge.length) edge.addClass("highlighted");
      });
    });
  }, []);
  const addElements = useCallback5((newElements, addOptions) => {
    const cy = cyRef.current;
    if (!cy) return 0;
    let addedCount = 0;
    cy.batch(() => {
      for (const el of newElements) {
        const id = el.data?.id;
        if (id && !cy.getElementById(id).length) {
          cy.add(el);
          addedCount++;
        }
      }
      if (addedCount > 0) restoreDimmingState(cy);
    });
    if (shouldScheduleAfterAdd(addedCount, addOptions)) countRelayoutRef.current.schedule();
    return addedCount;
  }, []);
  const selectNode = useCallback5((nodeId) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("neighbor");
      const node = cy.getElementById(nodeId);
      if (node.length) {
        node.select();
        node.connectedEdges().not(".bridge").connectedNodes().not(node).addClass("neighbor");
      }
    });
  }, []);
  const setBridgeLinks = useCallback5((elements) => {
    const cy = cyRef.current;
    if (!cy) return;
    const wanted = new Map((elements || []).map((el) => [el.data.id, el]));
    cy.batch(() => {
      cy.edges(".bridge").forEach((e) => {
        const def = wanted.get(e.id());
        if (!def) e.remove();
        else {
          e.data(def.data);
          wanted.delete(e.id());
        }
      });
      for (const def of wanted.values()) {
        if (!cy.getElementById(def.data.source).length || !cy.getElementById(def.data.target).length) continue;
        const existing = cy.getElementById(def.data.id);
        if (existing.length) existing.remove();
        cy.add(def);
      }
    });
  }, []);
  const getConnectedEdges = useCallback5((nodeId) => {
    const cy = cyRef.current;
    if (!cy) return [];
    const node = cy.getElementById(nodeId);
    if (!node.length) return [];
    return node.connectedEdges().not(".bridge").map((e) => {
      const data = e.data();
      const otherId = data.source === nodeId ? data.target : data.source;
      const otherNode = cy.getElementById(otherId);
      return { ...data, _otherLabel: otherNode.length ? otherNode.data("label") : null };
    });
  }, []);
  const LOD_THRESHOLD = 500;
  const removeClustering = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.nodes().forEach((n) => n.move({ parent: null }));
      cy.nodes(".lod-cluster").remove();
    });
  }, []);
  const applyClustering = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    const visibleNodes = cy.nodes(":visible").not(":parent");
    if (visibleNodes.length <= LOD_THRESHOLD) {
      removeClustering();
      return;
    }
    const groups = {};
    visibleNodes.forEach((node) => {
      const type = node.data("type") || "unknown";
      if (!groups[type]) groups[type] = [];
      groups[type].push(node);
    });
    cy.batch(() => {
      cy.nodes().forEach((n) => {
        if (n.parent().hasClass("lod-cluster")) {
          n.move({ parent: null });
        }
      });
      cy.nodes(".lod-cluster").remove();
      for (const [type, nodes] of Object.entries(groups)) {
        if (nodes.length < 5) continue;
        const clusterId = `__cluster_${type}`;
        cy.add({
          group: "nodes",
          data: {
            id: clusterId,
            label: `${type} (${nodes.length})`,
            type,
            category: "cluster"
          },
          classes: "lod-cluster"
        });
        for (const node of nodes) {
          node.move({ parent: clusterId });
        }
      }
    });
  }, [removeClustering]);
  const setOnNodeClick = useCallback5((fn) => {
    onNodeClickRef.current = fn;
  }, []);
  const setOnNodeDblClick = useCallback5((fn) => {
    onNodeDblClickRef.current = fn;
  }, []);
  const setOnNodeHover = useCallback5((fn) => {
    onNodeHoverRef.current = fn;
  }, []);
  const setOnNodeHoverOut = useCallback5((fn) => {
    onNodeHoverOutRef.current = fn;
  }, []);
  const setOnBgClick = useCallback5((fn) => {
    onBgClickRef.current = fn;
  }, []);
  const setSelectionMode = useCallback5((enabled) => {
    selectionModeRef.current = enabled;
    setSelectionModeState(enabled);
    const cy = cyRef.current;
    if (!cy) return;
    cy.boxSelectionEnabled(enabled);
    cy.userPanningEnabled(!enabled);
    if (enabled) {
      cy.nodes().ungrabify();
    } else {
      cy.nodes().grabify();
      cy.elements().unselect();
      setSelectedNodeIds(/* @__PURE__ */ new Set());
      if (moveModeRef.current) {
        moveModeRef.current = false;
        setMoveModeState(false);
      }
      if (isolationRef.current) {
        cy.elements().removeClass("dimmed");
        isolationRef.current = false;
        isolatedIdsRef.current = null;
        setIsolated(false);
        reapplyFilters();
      }
    }
  }, [reapplyFilters]);
  const selectAll = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.nodes().not(".dimmed").select();
  }, []);
  const [isolated, setIsolated] = useState11(false);
  const isolateSelected = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    const selected = cy.nodes(":selected");
    if (selected.length === 0) return;
    const selectedIds = new Set(selected.map((n) => n.id()));
    cy.batch(() => {
      cy.nodes().forEach((n) => {
        if (!selectedIds.has(n.id())) n.addClass("dimmed");
        else n.removeClass("dimmed");
      });
      cy.edges().forEach((e) => {
        if (selectedIds.has(e.source().id()) && selectedIds.has(e.target().id())) {
          e.removeClass("dimmed");
        } else {
          e.addClass("dimmed");
        }
      });
    });
    isolationRef.current = true;
    isolatedIdsRef.current = selectedIds;
    setIsolated(true);
    cy.fit(selected, getFitPadding(cy));
  }, []);
  const clearIsolation = useCallback5(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("dimmed");
    });
    isolationRef.current = false;
    isolatedIdsRef.current = null;
    setIsolated(false);
    reapplyFilters();
    cy.fit(getFitElements(cy), getFitPadding(cy));
  }, [reapplyFilters]);
  const [moveMode, setMoveModeState] = useState11(false);
  const moveModeRef = useRef8(false);
  const setMoveMode = useCallback5((enabled) => {
    moveModeRef.current = enabled;
    setMoveModeState(enabled);
    const cy = cyRef.current;
    if (!cy) return;
    if (enabled) {
      cy.nodes(":selected").grabify();
      cy.boxSelectionEnabled(false);
      cy.userPanningEnabled(false);
    } else {
      cy.nodes().ungrabify();
      if (selectionModeRef.current) {
        cy.boxSelectionEnabled(true);
        cy.userPanningEnabled(false);
      } else {
        cy.boxSelectionEnabled(false);
        cy.userPanningEnabled(true);
        cy.nodes().grabify();
      }
    }
  }, []);
  const removeNodes = useCallback5((ids) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      ids.forEach((id) => {
        const el = cy.getElementById(id);
        if (el.length) cy.remove(el.closedNeighborhood().filter((e) => e.isEdge()).union(el));
      });
    });
    setSelectedNodeIds((current) => {
      const next = removeIdsFromSelection(current, ids);
      return next.size === current.size ? current : next;
    });
  }, []);
  const themeKey = JSON.stringify([theme || null, mode || null]);
  useEffect8(() => {
    const cy = cyRef.current;
    if (!cy || !cyReady) return;
    const container = containerRef.current;
    const apply = () => {
      const eff = effectiveTheme(theme, mode, container);
      cy.scratch(MODE_SCRATCH_KEY, resolveMode(eff.mode));
      cy.style().fromJson(getCytoscapeStyles(eff, container)).update();
      return eff.ring;
    };
    const ring = apply();
    if (ring === void 0 || typeof requestAnimationFrame !== "function") return void 0;
    const raf = requestAnimationFrame(() => {
      if (cyRef.current !== cy || cy.destroyed()) return;
      if (effectiveTheme(theme, mode, container).ring !== ring) apply();
    });
    return () => {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    };
  }, [themeKey, cyReady]);
  return useMemo3(() => ({
    cy: cyRef,
    ready: cyReady,
    setContainerRef,
    setElements,
    mergeElements,
    addElements,
    runLayout,
    zoomIn,
    zoomOut,
    fitToScreen,
    applyFilter,
    applyAnnotations,
    clearAnnotations,
    clearHighlights,
    highlightElements,
    selectNode,
    getConnectedEdges,
    setBridgeLinks,
    applyClustering,
    removeClustering,
    setOnNodeClick,
    setOnNodeDblClick,
    setOnNodeHover,
    setOnNodeHoverOut,
    setOnBgClick,
    autoFit,
    setAutoFit,
    selectedNodeIds,
    removeNodes,
    selectAll,
    selectionMode,
    setSelectionMode,
    isolateSelected,
    clearIsolation,
    isolated,
    moveMode,
    setMoveMode
  }), [cyReady, autoFit, selectedNodeIds, selectionMode, isolated, moveMode]);
}

init_host_storage();
import { useEffect as useEffect9, useState as useState12 } from "react";
function useDaemonCapabilities(adapter) {
  const [result, setResult] = useState12(null);
  const daemon = typeof adapter?.getDaemonCapabilities === "function";
  useEffect9(() => {
    if (!daemon) return;
    let active = true;
    adapter.getDaemonCapabilities().then(
      (capabilities) => {
        if (active) setResult({ adapter, capabilities });
      },
      () => {
        if (active) setResult({ adapter, error: true });
      }
    );
    return () => {
      active = false;
    };
  }, [adapter, daemon]);
  return { daemon, ...result?.adapter === adapter ? result : {} };
}

init_host_storage();
import { useCallback as useCallback6, useEffect as useEffect10, useRef as useRef9, useState as useState13 } from "react";

init_host_storage();
function classifyNode(item) {
  const isEntity = item.node_category === "entity" || item.category === "entity" || !!item.entity_type;
  const type = isEntity ? item.entity_type || item.memory_type || item.type || "concept" : item.memory_type || item.type || "semantic";
  return { type, category: isEntity ? "entity" : "memory" };
}
function normalizeAPIResponse(apiData) {
  if (!apiData) return { nodes: [], edges: [] };
  const nodes = [];
  const edges = [];
  const seenNodeIds = /* @__PURE__ */ new Set();
  const seenEdgeIds = /* @__PURE__ */ new Set();
  const groundedIds = /* @__PURE__ */ new Set();
  const KB_PREFIXES = ["wikipedia:", "wikidata:"];
  const isKbNode = (nodeId) => typeof nodeId === "string" && KB_PREFIXES.some((p) => nodeId.startsWith(p));
  for (const edge of apiData.edges || apiData.links || []) {
    const edgeType = edge.edge_type || edge.type || "";
    if (edgeType === "GROUNDED_IN") {
      const src = edge.source_id || edge.source || "";
      const tgt = edge.target_id || edge.target || "";
      if (src && !isKbNode(src)) groundedIds.add(src);
      if (tgt && !isKbNode(tgt)) groundedIds.add(tgt);
    }
  }
  const rawNodes = apiData.nodes || apiData.items || [];
  for (const item of rawNodes) {
    const id = item.item_id || item.id;
    if (!id || seenNodeIds.has(id)) continue;
    if (id.startsWith("version_") || isKbNode(id)) continue;
    seenNodeIds.add(id);
    const hasGroundingProps = (() => {
      const flat = item || {};
      const nested = item.properties || {};
      const meta = item.metadata || {};
      const sources = [flat, nested, meta];
      for (const src of sources) {
        if (!src || typeof src !== "object") continue;
        for (const key2 of Object.keys(src)) {
          if (key2.startsWith("grounding_") && src[key2] != null && src[key2] !== 0 && src[key2] !== "") {
            return true;
          }
        }
      }
      return false;
    })();
    if (hasGroundingProps) {
      groundedIds.add(id);
    }
    const { type, category } = classifyNode(item);
    const origin = item.origin || item.properties?.origin || item.metadata?.origin || "unknown";
    nodes.push({
      id,
      label: item.label || item.name || item.title || item.properties?.name || item.content?.substring(0, 40) || id.substring(0, 12),
      type,
      category,
      content: item.content || "",
      confidence: item.confidence,
      created_at: item.created_at,
      parentId: item.parent_memory_id || null,
      metadata: item.metadata,
      grounded: groundedIds.has(id),
      origin,
      status: item.status ?? item.properties?.status ?? item.metadata?.status,
      supersedes: item.supersedes ?? item.metadata?.supersedes,
      superseded_by: item.superseded_by ?? item.metadata?.superseded_by
    });
  }
  const rawEdges = apiData.edges || apiData.links || [];
  for (const edge of rawEdges) {
    const source = edge.source_id || edge.source;
    const target = edge.target_id || edge.target;
    if (!source || !target) continue;
    const edgeType = edge.edge_type || edge.type || "RELATES_TO";
    if (edgeType === "GROUNDED_IN") continue;
    if (isKbNode(source) || isKbNode(target)) continue;
    const id = edge.edge_id || `${source}->${target}:${edgeType}`;
    if (seenEdgeIds.has(id)) continue;
    seenEdgeIds.add(id);
    edges.push({
      id,
      source,
      target,
      label: edgeType,
      type: edgeType,
      confidence: edge.confidence,
      metadata: edge.metadata
    });
  }
  return { nodes, edges };
}

init_host_storage();
var ONE_DAY_MS = 864e5;
function computeAgeBucket(createdAt) {
  if (!createdAt) return null;
  const ageMs = Date.now() - new Date(createdAt).getTime();
  if (ageMs < ONE_DAY_MS) return "fresh";
  if (ageMs < 7 * ONE_DAY_MS) return "recent";
  if (ageMs < 30 * ONE_DAY_MS) return "aging";
  return "old";
}
function graphNodeToCyElement(node) {
  const isDecision = isDecisionNode(node);
  const status = isDecision ? node.status ?? node.metadata?.status : void 0;
  const decisionStatus = isDecision ? resolveDecisionStatus(status) : null;
  const classList = [];
  if (node.grounded) classList.push("grounded");
  if (isDecision) {
    classList.push(`${DECISION_STATUS_CLASS_PREFIX}${decisionStatus._resolvedKey}`);
  }
  return {
    group: "nodes",
    data: {
      id: node.id,
      label: node.label,
      type: node.type,
      category: node.category || "entity",
      content: node.content || "",
      confidence: node.confidence,
      created_at: node.created_at,
      age_bucket: computeAgeBucket(node.created_at),
      origin: node.origin || "unknown",
      origin_prefix: getOriginPrefix(node.origin),
      parentId: node.parentId || null,
      metadata: node.metadata,
      grounded: node.grounded ? true : void 0,
      status,
      decision_status: isDecision ? decisionStatus._resolvedKey : void 0,
      decision_type: isDecision ? node.decision_type ?? node.metadata?.decision_type : void 0,
      supersedes: isDecision ? node.supersedes ?? node.metadata?.supersedes : void 0,
      superseded_by: isDecision ? node.superseded_by ?? node.metadata?.superseded_by : void 0,
      contradiction_count: isDecision ? node.contradiction_count ?? node.metadata?.contradiction_count ?? 0 : void 0,
      reinforcement_count: isDecision ? node.reinforcement_count ?? node.metadata?.reinforcement_count ?? 0 : void 0
    },
    classes: classList.length ? classList.join(" ") : void 0
  };
}
function graphEdgeToCyElement(edge) {
  const id = edge.id || `${edge.source}->${edge.target}:${edge.label}`;
  return {
    group: "edges",
    data: {
      id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      type: edge.type || edge.label,
      confidence: edge.confidence,
      metadata: edge.metadata
    }
  };
}

function useExplorerFocus({ adapter, daemon, snapshot, asOfTime, loading, urlState, cytoscape: cytoscape2, filters, interaction, historicalRef, restoredView }) {
  const [focusStatus, setFocusStatus] = useState13(null);
  const focusRequest = useRef9(0);
  const { selectNode, handleLayoutChange, closeDetailPanel, timeTravelError } = interaction;
  const currentUrlState = useRef9(urlState);
  currentUrlState.current = urlState;
  const revealRef = useRef9(null);
  revealRef.current = (eles) => {
    if (filters.showExtracted !== false || !filters.revealNodes) return;
    const shown = filters.shownWithoutSearch || filters.visibleNodeIds;
    const hidden = eles.nodes().filter((n) => n.data("category") === "entity" && !(shown && shown.has(n.id())));
    if (!hidden.length) return;
    filters.revealNodes("pick", hidden.map((n) => n.id()));
    eles.removeClass("dimmed");
  };
  const focusNode = useCallback6(async (id, { decision = false, center = true } = {}) => {
    const cy = cytoscape2.cy.current;
    if (!cy) return;
    const request = ++focusRequest.current;
    setFocusStatus(null);
    let node = cy.$id(id);
    if (!node.isNode()) {
      const read = decision && !daemon ? adapter?.getDecision || adapter?.getMemory : adapter?.getMemory;
      if (!snapshot && read) {
        setFocusStatus({ message: "Loading the selected node…" });
        try {
          const response = await read(id);
          if (request !== focusRequest.current || historicalRef.current) return;
          const item = response?.decision ?? response?.item ?? response;
          const { nodes: found } = normalizeAPIResponse({ nodes: item ? [{
            ...item,
            item_id: item.item_id ?? item.decision_id ?? item.id,
            memory_type: decision ? "decision" : item.memory_type,
            metadata: decision ? { ...item, ...item.metadata } : item.metadata
          }] : [] });
          if (found[0]?.id === id) {
            cytoscape2.addElements([graphNodeToCyElement(found[0])], { relayout: false });
            filters.registerStreamedElements(found);
            node = cy.$id(id);
          }
        } catch {
          if (request === focusRequest.current) setFocusStatus({ error: true, message: "Could not load the selected node." });
          return;
        }
      }
    }
    if (!node.isNode()) {
      setFocusStatus({ error: true, message: "The selected node is unavailable in this graph." });
      return;
    }
    revealRef.current(node);
    cy.elements(":selected").unselect();
    cytoscape2.clearHighlights();
    selectNode(node.data());
    if (center) cy.center(node);
    setFocusStatus(!node.visible() ? { message: "The selected node is hidden by graph filters." } : null);
  }, [adapter, daemon, snapshot, cytoscape2.cy, cytoscape2.addElements, cytoscape2.clearHighlights, historicalRef, filters.registerStreamedElements, selectNode]);
  useEffect10(() => () => {
    focusRequest.current++;
  }, [urlState, snapshot, adapter]);
  useEffect10(() => {
    const cy = cytoscape2.cy.current;
    if (!cytoscape2.ready || !cy || restoredView.current === urlState) return;
    if (!urlState.focusOnly && urlState.asOfTime && asOfTime !== urlState.asOfTime && !timeTravelError) return;
    if (!urlState.focusOnly && !urlState.asOfTime && snapshot) return;
    if (loading && !snapshot) return;
    const previous = restoredView.current;
    restoredView.current = urlState;
    if (!previous && Object.keys(urlState).length === 0) return;
    const { selected, relation, zoom, pan, filters: types } = urlState;
    const layout = LAYOUT_OPTIONS.find(({ id }) => id === urlState.layout)?.id || "cose-bilkent";
    const focusSelection = () => {
      if (relation) {
        const byId = cy.$id(relation);
        const edge = byId.isEdge() && !byId.hasClass("bridge") ? byId : cy.edges().not(".bridge").filter(
          (candidate) => `${candidate.source().id()}->${candidate.target().id()}:${candidate.data("type")}` === relation
        ).first();
        cy.elements(":selected").unselect();
        closeDetailPanel();
        cytoscape2.clearHighlights();
        if (edge.length) revealRef.current(edge.union(edge.connectedNodes()));
        if (!edge.length || !edge.connectedNodes().every((n) => n.visible()) || !edge.visible()) {
          setFocusStatus({ error: true, message: "The selected relation is unavailable in this graph view." });
          return;
        }
        edge.select();
        cytoscape2.highlightElements([edge.source().id(), edge.target().id()], [edge.id()]);
        if (!pan) cy.fit(edge.connectedNodes(), 50);
        setFocusStatus(null);
      } else if (selected) {
        void focusNode(selected, { center: !pan });
      } else {
        setFocusStatus(null);
        cy.elements().unselect();
        cytoscape2.clearHighlights();
        closeDetailPanel();
      }
    };
    if (urlState.focusOnly) {
      focusSelection();
      return;
    }
    filters.restoreTypes(types);
    const restoreViewport = () => {
      if (currentUrlState.current !== urlState) return;
      if (Number.isFinite(zoom) && zoom > 0) cy.zoom(zoom);
      if (pan) cy.pan(pan);
      focusSelection();
    };
    if (cy.nodes().length) {
      handleLayoutChange(layout, { animate: false, fit: !zoom && !pan && !selected && !relation, onComplete: restoreViewport });
    } else {
      handleLayoutChange(layout);
      restoreViewport();
    }
  }, [asOfTime, snapshot, loading, urlState, cytoscape2, focusNode, filters, restoredView, timeTravelError, handleLayoutChange, closeDetailPanel]);
  const handleDecisionSelect = useCallback6((id) => focusNode(id, { decision: true }), [focusNode]);
  return { focusStatus, handleDecisionSelect };
}

init_host_storage();
import { useState as useState14, useEffect as useEffect12, useCallback as useCallback7, useRef as useRef11 } from "react";

init_host_storage();
function normalizeLabel(label) {
  if (!label) return "";
  return label.toLowerCase().replace(/^(the|a|an)\s+/i, "").replace(/\s+/g, " ").trim();
}
function coalesceGraphData(nodes, edges, canonicalMap = {}) {
  const idRemap = {};
  const dedupedNodes = [];
  for (const node of nodes) {
    if (node.category !== "entity") {
      dedupedNodes.push(node);
      continue;
    }
    const key2 = normalizeLabel(node.label);
    if (!key2) {
      dedupedNodes.push(node);
      continue;
    }
    if (canonicalMap[key2] && canonicalMap[key2] !== node.id) {
      idRemap[node.id] = canonicalMap[key2];
    } else {
      canonicalMap[key2] = node.id;
      dedupedNodes.push(node);
    }
  }
  const rawEdges = [];
  for (const edge of edges) {
    const src = idRemap[edge.source] || edge.source;
    const tgt = idRemap[edge.target] || edge.target;
    if (src === tgt) continue;
    rawEdges.push({ ...edge, source: src, target: tgt });
  }
  const reciprocalGroups = /* @__PURE__ */ new Map();
  const nonReciprocalEdges = [];
  for (const edge of rawEdges) {
    if (RECIPROCAL_PAIRS.has(edge.type)) {
      const pairKey2 = [edge.source, edge.target].sort().join("||");
      if (!reciprocalGroups.has(pairKey2)) reciprocalGroups.set(pairKey2, []);
      reciprocalGroups.get(pairKey2).push(edge);
    } else {
      nonReciprocalEdges.push(edge);
    }
  }
  const seenEdges = /* @__PURE__ */ new Set();
  const remappedEdges = [];
  for (const [pairKey2, group] of reciprocalGroups) {
    const isPaired = new Set(group.map((e) => e.type)).size > 1;
    if (isPaired) {
      const [a, b] = pairKey2.split("||");
      const edgeKey2 = `${a}->${b}:RELATED_ENTITY`;
      if (seenEdges.has(edgeKey2)) continue;
      seenEdges.add(edgeKey2);
      remappedEdges.push({
        id: edgeKey2,
        source: a,
        target: b,
        label: "",
        type: "RELATED_ENTITY"
      });
    } else {
      for (const edge of group) {
        const edgeKey2 = `${edge.source}->${edge.target}:${edge.type}`;
        if (seenEdges.has(edgeKey2)) continue;
        seenEdges.add(edgeKey2);
        remappedEdges.push({ ...edge, id: edgeKey2 });
      }
    }
  }
  for (const edge of nonReciprocalEdges) {
    const edgeKey2 = `${edge.source}->${edge.target}:${edge.type}`;
    if (seenEdges.has(edgeKey2)) continue;
    seenEdges.add(edgeKey2);
    remappedEdges.push({ ...edge, id: edgeKey2 });
  }
  return { nodes: dedupedNodes, edges: remappedEdges, idRemap };
}

init_host_storage();
import { useEffect as useEffect11, useRef as useRef10 } from "react";

init_host_storage();
function createRefreshScheduler(run) {
  let inFlight2 = 0;
  let dirty = false;
  let reasons = /* @__PURE__ */ new Set();
  let freshEpoch = 0;
  let active = true;
  let stopWaiting = null;
  const isHidden2 = () => typeof document !== "undefined" && document.visibilityState === "hidden";
  const waitForVisible = () => {
    if (stopWaiting) return;
    const onVisibilityChange = () => {
      if (isHidden2()) return;
      stopWaiting?.();
      drain();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    stopWaiting = () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopWaiting = null;
    };
  };
  function drain() {
    if (!active || !dirty || inFlight2 > 0) return void 0;
    if (isHidden2()) {
      waitForVisible();
      return void 0;
    }
    stopWaiting?.();
    const covered = [...reasons];
    dirty = false;
    reasons = /* @__PURE__ */ new Set();
    return run(covered);
  }
  return {
    trigger(reason = "signal") {
      if (!active) return void 0;
      dirty = true;
      reasons.add(reason);
      return drain();
    },
    begin({ fresh = true } = {}) {
      inFlight2 += 1;
      const epoch = fresh ? ++freshEpoch : null;
      if (fresh) {
        dirty = false;
        reasons = /* @__PURE__ */ new Set();
      }
      let ended = false;
      return ({ superseded = false } = {}) => {
        if (ended) return;
        ended = true;
        inFlight2 -= 1;
        if (superseded && epoch !== null && epoch === freshEpoch) {
          dirty = true;
          reasons.add("superseded");
        }
        drain();
      };
    },
    start() {
      active = true;
      drain();
    },
    stop() {
      active = false;
      stopWaiting?.();
    }
  };
}

function useRefreshScheduler(run) {
  const runRef = useRef10(run);
  runRef.current = run;
  const schedulerRef = useRef10(null);
  if (schedulerRef.current === null) {
    schedulerRef.current = createRefreshScheduler((reasons) => runRef.current(reasons));
  }
  useEffect11(() => {
    const scheduler = schedulerRef.current;
    scheduler.start();
    return () => scheduler.stop();
  }, []);
  return schedulerRef.current;
}

var GRAPH_FRESH_MS = 3e4;
var DEGRADED_LINKS = "Some links could not be loaded.";
var DEGRADED_REFRESH = "The graph could not be refreshed.";
function useGraphData(adapter, { refreshSignal, active = true } = {}) {
  const [nodes, setNodes] = useState14([]);
  const [edges, setEdges] = useState14([]);
  const [loading, setLoading] = useState14(true);
  const [error, setError] = useState14(null);
  const [stats, setStats] = useState14({ nodes: 0, edges: 0, types: {} });
  const [degraded, setDegraded] = useState14(null);
  const seqRef = useRef11(0);
  const lastDataRef = useRef11(null);
  const lastRawRef = useRef11(null);
  const loadedAtRef = useRef11(0);
  const shownRef = useRef11(false);
  const fetchRef = useRef11(null);
  const refreshScheduler = useRefreshScheduler(() => active && fetchRef.current?.({ background: true }));
  const fetchGraph = useCallback7(async (options) => {
    if (!adapter) return;
    const background = options?.background === true;
    const end = refreshScheduler.begin();
    const seq = ++seqRef.current;
    const isCurrent = () => seq === seqRef.current;
    if (!background) setError(null);
    if (!background && !shownRef.current) setLoading(true);
    const publish = (nextNodes, nextEdges, nextStats) => {
      shownRef.current = true;
      const key2 = JSON.stringify([nextNodes, nextEdges]);
      if (key2 === lastDataRef.current) return;
      lastDataRef.current = key2;
      setNodes(nextNodes);
      setEdges(nextEdges);
      setStats(nextStats);
    };
    let rawForThisFetch = null;
    let degradedNote = null;
    try {
      let graphNodes, graphEdges;
      try {
        const graphData = await adapter.getFullGraph();
        if (background && graphData && graphData === lastRawRef.current) {
          if (isCurrent()) {
            loadedAtRef.current = Date.now();
            setError(null);
          }
          return;
        }
        rawForThisFetch = graphData;
        const normalized = normalizeAPIResponse(graphData);
        graphNodes = normalized.nodes;
        graphEdges = normalized.edges;
      } catch (fullGraphErr) {
        const status = fullGraphErr?.status;
        if (status === 401 || status === 403) throw fullGraphErr;
        if (background || shownRef.current) throw fullGraphErr;
        console.warn("[useGraphData] getFullGraph failed, falling back to listMemories:", fullGraphErr?.message || fullGraphErr);
        degradedNote = DEGRADED_LINKS;
        const memoriesRes = await adapter.listMemories(2e3);
        const rawMemories = memoriesRes?.items || memoriesRes?.memories || memoriesRes || [];
        const memories = Array.isArray(rawMemories) ? rawMemories.filter((m) => {
          const id = m.item_id || m.id || "";
          return !id.startsWith("version_");
        }) : [];
        if (memories.length === 0) {
          if (isCurrent()) publish([], [], { nodes: 0, edges: 0, types: {} });
          return;
        }
        const nodeIds = memories.map((m) => m.item_id || m.id);
        const linksByNode = {};
        try {
          const edgesRes = await adapter.getEdgesBulk(nodeIds);
          for (const edge of edgesRes?.edges || []) {
            const link = { source_id: edge.source_id, target_id: edge.target_id, link_type: edge.edge_type };
            if (!linksByNode[edge.source_id]) linksByNode[edge.source_id] = [];
            linksByNode[edge.source_id].push(link);
          }
        } catch (bulkErr) {
          console.warn("[useGraphData] getEdgesBulk failed, falling back to individual getLinks:", bulkErr?.message || bulkErr);
          degradedNote = DEGRADED_LINKS;
          const results = await Promise.allSettled(
            memories.slice(0, 100).map((m) => {
              const id = m.item_id || m.id;
              return adapter.getLinks(id).then((links) => ({ id, links }));
            })
          );
          for (const result of results) {
            if (result.status === "fulfilled") {
              const { id, links } = result.value;
              linksByNode[id] = Array.isArray(links) ? links : links?.links || [];
            }
          }
        }
        graphNodes = [];
        graphEdges = [];
        const seenEdges = /* @__PURE__ */ new Set();
        for (const item of memories) {
          const id = item.item_id || item.id;
          const type = item.memory_type || item.type || "semantic";
          const label = item.label || item.name || item.title || item.properties?.name || item.content?.substring(0, 40) || id.substring(0, 12);
          const category = MEMORY_TYPE_SET.has(type) ? "memory" : "entity";
          graphNodes.push({ id, label, type, category, content: item.content || "" });
          const links = linksByNode[id] || [];
          for (const link of links) {
            const sourceId = link.source_id || link.source;
            const targetId = link.target_id || link.target;
            const edgeType = link.link_type || link.relation_type || link.type || "RELATES_TO";
            const edgeKey2 = `${sourceId}->${targetId}:${edgeType}`;
            if (!seenEdges.has(edgeKey2)) {
              seenEdges.add(edgeKey2);
              graphEdges.push({ id: edgeKey2, source: sourceId, target: targetId, label: edgeType, type: edgeType });
            }
          }
        }
        const nodeIdSet = new Set(graphNodes.map((n) => n.id));
        graphEdges = graphEdges.filter((e) => nodeIdSet.has(e.source) && nodeIdSet.has(e.target));
      }
      const { nodes: coalescedNodes, edges: coalescedEdges } = coalesceGraphData(graphNodes, graphEdges, {});
      const typeCounts = {};
      for (const node of coalescedNodes) {
        typeCounts[node.type] = (typeCounts[node.type] || 0) + 1;
      }
      if (!isCurrent()) return;
      lastRawRef.current = rawForThisFetch;
      loadedAtRef.current = Date.now();
      setError(null);
      setDegraded(degradedNote);
      publish(coalescedNodes, coalescedEdges, { nodes: coalescedNodes.length, edges: coalescedEdges.length, types: typeCounts });
    } catch (err) {
      if (!isCurrent()) return;
      if (background || shownRef.current) {
        console.warn(background ? "[useGraphData] background refresh failed, keeping the current graph:" : "[useGraphData] refresh failed over a shown graph, keeping it:", err?.message || err);
        if (!background) setDegraded((prev) => prev || DEGRADED_REFRESH);
      } else {
        setError(err.message);
      }
    } finally {
      if (isCurrent()) setLoading(false);
      end();
    }
  }, [adapter, refreshScheduler]);
  fetchRef.current = fetchGraph;
  useEffect12(() => {
    fetchGraph();
    return () => {
      seqRef.current++;
    };
  }, [fetchGraph]);
  const lastActiveRef = useRef11(active);
  const lastSignalRef = useRef11(refreshSignal);
  useEffect12(() => {
    const returning = active && !lastActiveRef.current;
    lastActiveRef.current = active;
    if (!active || !returning && Object.is(lastSignalRef.current, refreshSignal)) return;
    lastSignalRef.current = refreshSignal;
    refreshScheduler.trigger("signal");
  }, [active, refreshSignal, refreshScheduler]);
  const incrementStats = useCallback7((addedNodes, addedEdges) => {
    const nodeArr = Array.isArray(addedNodes) ? addedNodes : [];
    const edgeNum = typeof addedEdges === "number" ? addedEdges : 0;
    if (nodeArr.length === 0 && edgeNum === 0) return;
    setStats((prev) => {
      const types = { ...prev.types };
      for (const node of nodeArr) {
        const t = node.type || "semantic";
        types[t] = (types[t] || 0) + 1;
      }
      return { nodes: prev.nodes + nodeArr.length, edges: prev.edges + edgeNum, types };
    });
  }, []);
  const refresh = useCallback7(() => fetchGraph(), [fetchGraph]);
  const refreshIfStale = useCallback7((maxAgeMs = GRAPH_FRESH_MS) => {
    const age = Date.now() - loadedAtRef.current;
    if (loadedAtRef.current && age < maxAgeMs) return false;
    refreshScheduler.trigger("stale");
    return true;
  }, [refreshScheduler]);
  return { nodes, edges, loading, error, degraded, stats, refresh, refreshIfStale, incrementStats };
}

init_host_storage();
import { useState as useState15, useCallback as useCallback8, useMemo as useMemo4, useRef as useRef12 } from "react";
function resolveActiveTypes(state, available) {
  if (state === null) return new Set(available);
  if (state.only) return new Set(available.filter((type) => state.only.has(type)));
  return new Set(available.filter((t) => !state.hidden.has(t)));
}
function isTypeActive(state, type) {
  return resolveActiveTypes(state, [type]).has(type);
}
function enableTypesState(state, types) {
  if (state === null || types.length === 0) return state;
  const key2 = state.only ? "only" : "hidden";
  const next = new Set(state[key2]);
  for (const type of types) {
    if (state.only) next.add(type);
    else next.delete(type);
  }
  return { [key2]: next };
}
function toggleTypeState(state, type) {
  if (state === null) return { hidden: /* @__PURE__ */ new Set([type]) };
  const key2 = state.only ? "only" : "hidden";
  const next = new Set(state[key2]);
  if (next.has(type)) next.delete(type);
  else next.add(type);
  return { [key2]: next };
}
function fromActiveSet(active) {
  return active == null ? null : { only: new Set(active) };
}
var FILTER_STORAGE_VERSION = 1;
var FAMILIES = ["memory", "entity", "relation"];
function filterStorageKey(persistKey) {
  return `graph:filters:${persistKey || "default"}`;
}
function warnFilters(msg, err) {
  console.warn(`[graph] filter persistence: ${msg}; using defaults`, err || "");
}
function parseFamily(v) {
  if (v == null) return null;
  if (v.none === true) return { only: /* @__PURE__ */ new Set() };
  if (Array.isArray(v.hidden) && v.hidden.every((t) => typeof t === "string")) return { hidden: new Set(v.hidden) };
  throw new Error("bad family shape");
}
function loadFilterStates(persistKey) {
  const defaults = { memory: null, entity: null, relation: null };
  let raw;
  try {
    raw = deviceStore.getItem(filterStorageKey(persistKey));
  } catch (err) {
    warnFilters("storage unavailable for read", err);
    return defaults;
  }
  if (raw == null) return defaults;
  try {
    const obj = JSON.parse(raw);
    if (!obj || obj.v !== FILTER_STORAGE_VERSION) throw new Error(`unsupported version ${obj && obj.v}`);
    return { memory: parseFamily(obj.memory), entity: parseFamily(obj.entity), relation: parseFamily(obj.relation) };
  } catch (err) {
    warnFilters("saved value is corrupt", err);
    return defaults;
  }
}
function serializeFamily(state, available) {
  if (state === null) return void 0;
  if (!state.only) return { hidden: Array.from(state.hidden).sort() };
  if (state.only.size === 0) return { none: true };
  return { hidden: available.filter((t) => !state.only.has(t)).sort() };
}
var SHOW_EXTRACTED_KEY = "graph:showExtracted";
function loadShowExtracted(extractedDefault = "hidden") {
  const fallback = extractedDefault === "shown";
  let raw;
  try {
    raw = deviceStore.getItem(SHOW_EXTRACTED_KEY);
  } catch (err) {
    warnFilters("storage unavailable for show-extracted read", err);
    return fallback;
  }
  if (raw === "1") return true;
  if (raw === "0") return false;
  if (raw != null) warnFilters(`show-extracted value ${JSON.stringify(raw)} is not '1' or '0'`);
  return fallback;
}
function saveShowExtracted(on) {
  try {
    deviceStore.setItem(SHOW_EXTRACTED_KEY, on ? "1" : "0");
  } catch (err) {
    warnFilters("storage unavailable for show-extracted write", err);
  }
}
function saveFilterStates(persistKey, states, available) {
  const body = { v: FILTER_STORAGE_VERSION };
  let any = false;
  for (const f of FAMILIES) {
    const ser = serializeFamily(states[f], available[f]);
    if (ser !== void 0) {
      body[f] = ser;
      any = true;
    }
  }
  try {
    const key2 = filterStorageKey(persistKey);
    if (any) deviceStore.setItem(key2, JSON.stringify(body));
    else deviceStore.removeItem(key2);
  } catch (err) {
    warnFilters("storage unavailable for write", err);
  }
}
function useGraphFilters(nodes, edges, persistKey, options = {}) {
  const { extractedDefault = "hidden" } = options;
  const [initial] = useState15(() => loadFilterStates(persistKey));
  const [showExtracted, setShowExtractedRaw] = useState15(() => loadShowExtracted(extractedDefault));
  const [revealed, setRevealed] = useState15(() => ({ search: /* @__PURE__ */ new Set(), pick: /* @__PURE__ */ new Set() }));
  const [memoryTypeState, setMemoryTypeStateRaw] = useState15(initial.memory);
  const [entityTypeState, setEntityTypeStateRaw] = useState15(initial.entity);
  const [relationTypeState, setRelationTypeStateRaw] = useState15(initial.relation);
  const [loadedKey, setLoadedKey] = useState15(persistKey);
  if (loadedKey !== persistKey) {
    const next = loadFilterStates(persistKey);
    setLoadedKey(persistKey);
    setMemoryTypeStateRaw(next.memory);
    setEntityTypeStateRaw(next.entity);
    setRelationTypeStateRaw(next.relation);
  }
  const stateRef = useRef12({});
  const showExtractedRef = useRef12(showExtracted);
  showExtractedRef.current = showExtracted;
  const availableRef = useRef12({ memory: [], entity: [], relation: [] });
  const keyRef = useRef12(persistKey);
  keyRef.current = persistKey;
  stateRef.current = { memory: memoryTypeState, entity: entityTypeState, relation: relationTypeState };
  const rawSetters = { memory: setMemoryTypeStateRaw, entity: setEntityTypeStateRaw, relation: setRelationTypeStateRaw };
  const applyFamily = useCallback8((family, fn) => {
    const next = fn(stateRef.current[family]);
    stateRef.current = { ...stateRef.current, [family]: next };
    rawSetters[family](next);
    saveFilterStates(keyRef.current, stateRef.current, availableRef.current);
  }, []);
  const setMemoryTypeState = useCallback8((fn) => applyFamily("memory", fn), [applyFamily]);
  const setEntityTypeState = useCallback8((fn) => applyFamily("entity", fn), [applyFamily]);
  const setRelationTypeState = useCallback8((fn) => applyFamily("relation", fn), [applyFamily]);
  const [streamedTypes, setStreamedTypes] = useState15({ memory: /* @__PURE__ */ new Set(), entity: /* @__PURE__ */ new Set(), relation: /* @__PURE__ */ new Set() });
  const [streamedNodeMap, setStreamedNodeMap] = useState15(/* @__PURE__ */ new Map());
  const [streamedEdgeMap, setStreamedEdgeMap] = useState15(/* @__PURE__ */ new Map());
  const [cascadeEdgeFilter, setCascadeEdgeFilter] = useState15(() => {
    try {
      const stored = deviceStore.getItem("graph:cascadeEdgeFilter");
      return stored !== null ? stored === "true" : false;
    } catch (err) {
      warnFilters("storage unavailable for cascade-edge read", err);
      return false;
    }
  });
  const registerStreamedElements = useCallback8((els) => {
    if (!els || els.length === 0) return;
    setStreamedTypes((prev) => {
      let changed = false;
      const memory = new Set(prev.memory);
      const entity = new Set(prev.entity);
      const relation = new Set(prev.relation);
      for (const el of els) {
        if ("source" in el) {
          if (!relation.has(el.type)) {
            relation.add(el.type);
            changed = true;
          }
        } else {
          if (el.category === "memory" && !memory.has(el.type)) {
            memory.add(el.type);
            changed = true;
          } else if (el.category === "entity" && !entity.has(el.type)) {
            entity.add(el.type);
            changed = true;
          }
        }
      }
      return changed ? { memory, entity, relation } : prev;
    });
    setStreamedNodeMap((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const el of els) {
        if (!("source" in el) && !next.has(el.id)) {
          next.set(el.id, { type: el.type, category: el.category });
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setStreamedEdgeMap((prev) => {
      const fresh = els.filter((el) => "source" in el && !prev.has(`${el.source}->${el.target}:${el.type}`));
      if (!fresh.length) return prev;
      const next = new Map(prev);
      for (const el of fresh) next.set(`${el.source}->${el.target}:${el.type}`, el.type);
      return next;
    });
  }, []);
  const availableTypes = useMemo4(() => {
    const memoryTypes = new Set(streamedTypes.memory);
    const entityTypes = new Set(streamedTypes.entity);
    const relationTypes = new Set(streamedTypes.relation);
    for (const node of nodes || []) {
      if (node.category === "memory") memoryTypes.add(node.type);
      else if (node.category === "entity") entityTypes.add(node.type);
    }
    for (const edge of edges || []) {
      relationTypes.add(edge.type);
    }
    return {
      memoryTypes: Array.from(memoryTypes).sort(),
      entityTypes: Array.from(entityTypes).sort(),
      relationTypes: Array.from(relationTypes).sort()
    };
  }, [nodes, edges, streamedTypes]);
  availableRef.current = { memory: availableTypes.memoryTypes, entity: availableTypes.entityTypes, relation: availableTypes.relationTypes };
  const activeMemorySet = useMemo4(
    () => resolveActiveTypes(memoryTypeState, availableTypes.memoryTypes),
    [memoryTypeState, availableTypes.memoryTypes]
  );
  const activeEntitySet = useMemo4(
    () => showExtracted ? resolveActiveTypes(entityTypeState, availableTypes.entityTypes) : /* @__PURE__ */ new Set(),
    [showExtracted, entityTypeState, availableTypes.entityTypes]
  );
  const activeEdgeTypes = useMemo4(
    () => resolveActiveTypes(relationTypeState, availableTypes.relationTypes),
    [relationTypeState, availableTypes.relationTypes]
  );
  const shownWithoutSearch = useMemo4(() => {
    const ids = /* @__PURE__ */ new Set();
    for (const node of nodes || []) {
      if (node.category === "memory" && activeMemorySet.has(node.type)) {
        ids.add(node.id);
      } else if (node.category === "entity" && activeEntitySet.has(node.type)) {
        ids.add(node.id);
      }
    }
    for (const [nodeId, { type, category }] of streamedNodeMap) {
      if (category === "memory" && activeMemorySet.has(type)) {
        ids.add(nodeId);
      } else if (category === "entity" && activeEntitySet.has(type)) {
        ids.add(nodeId);
      }
    }
    for (const id of revealed.pick) ids.add(id);
    return ids;
  }, [nodes, activeMemorySet, activeEntitySet, streamedNodeMap, revealed.pick]);
  const visibleNodeIds = useMemo4(() => {
    if (revealed.search.size === 0) return shownWithoutSearch;
    const ids = new Set(shownWithoutSearch);
    for (const id of revealed.search) ids.add(id);
    return ids;
  }, [shownWithoutSearch, revealed.search]);
  const extractedHiddenCount = useMemo4(() => {
    let n = 0;
    const seen = /* @__PURE__ */ new Set();
    for (const node of nodes || []) {
      seen.add(node.id);
      if (node.category === "entity" && !visibleNodeIds.has(node.id)) n += 1;
    }
    for (const [id, { category }] of streamedNodeMap) {
      if (!seen.has(id) && category === "entity" && !visibleNodeIds.has(id)) n += 1;
    }
    return n;
  }, [nodes, streamedNodeMap, visibleNodeIds]);
  const setShowExtracted = useCallback8((on) => {
    setShowExtractedRaw(!!on);
    saveShowExtracted(!!on);
    if (!on) setRevealed({ search: /* @__PURE__ */ new Set(), pick: /* @__PURE__ */ new Set() });
  }, []);
  const revealNodes = useCallback8((channel, ids) => {
    setRevealed((prev) => {
      const list = (ids || []).filter(Boolean);
      if (channel === "search") {
        if (list.length === prev.search.size && list.every((id) => prev.search.has(id))) return prev;
        return { ...prev, search: new Set(list) };
      }
      if (list.every((id) => prev.pick.has(id))) return prev;
      return { ...prev, pick: /* @__PURE__ */ new Set([...prev.pick, ...list]) };
    });
  }, []);
  const toggleMemoryType = useCallback8((type) => setMemoryTypeState((prev) => toggleTypeState(prev, type)), []);
  const toggleEntityType = useCallback8((type) => {
    if (!showExtractedRef.current) {
      setShowExtracted(true);
      setEntityTypeState(() => ({ only: /* @__PURE__ */ new Set([type]) }));
      return;
    }
    setEntityTypeState((prev) => toggleTypeState(prev, type));
  }, [setShowExtracted]);
  const toggleRelationType = useCallback8((type) => setRelationTypeState((prev) => toggleTypeState(prev, type)), []);
  const revealTypes = useCallback8((els) => {
    const typesOf = (pick) => [...new Set(els.filter(pick).map((el) => el.type))];
    registerStreamedElements(els);
    setMemoryTypeState((prev) => enableTypesState(prev, typesOf((el) => !("source" in el) && el.category === "memory")));
    const entityEls = els.filter((el) => !("source" in el) && el.category === "entity");
    if (showExtractedRef.current) setEntityTypeState((prev) => enableTypesState(prev, [...new Set(entityEls.map((el) => el.type))]));
    else revealNodes("pick", entityEls.map((el) => el.id));
    setRelationTypeState((prev) => enableTypesState(prev, typesOf((el) => "source" in el)));
  }, [registerStreamedElements, revealNodes]);
  const selectAllMemoryTypes = useCallback8(() => setMemoryTypeState(() => null), []);
  const deselectAllMemoryTypes = useCallback8(() => setMemoryTypeState(() => ({ only: /* @__PURE__ */ new Set() })), []);
  const selectAllEntityTypes = useCallback8(() => {
    setEntityTypeState(() => null);
    setShowExtracted(true);
  }, [setShowExtracted]);
  const deselectAllEntityTypes = useCallback8(() => setShowExtracted(false), [setShowExtracted]);
  const selectAllRelationTypes = useCallback8(() => setRelationTypeState(() => null), []);
  const deselectAllRelationTypes = useCallback8(() => setRelationTypeState(() => ({ only: /* @__PURE__ */ new Set() })), []);
  const setActiveRelationTypes = useCallback8((active) => setRelationTypeState(() => fromActiveSet(active)), []);
  const restoreTypes = useCallback8((types) => {
    if (types != null && [...types].some((t) => availableRef.current.entity.includes(t))) setShowExtractedRaw(true);
    setMemoryTypeState(() => fromActiveSet(types));
    setEntityTypeState(() => fromActiveSet(types));
    setRelationTypeState(() => null);
  }, []);
  return {
    showExtracted,
    setShowExtracted,
    extractedHiddenCount,
    revealNodes,
    shownWithoutSearch,
    restoreTypes,
    activeMemoryTypes: activeMemorySet,
    activeEntityTypes: activeEntitySet,
    activeRelationTypes: relationTypeState === null ? null : activeEdgeTypes,
    activeEdgeTypes,
    isRelationTypeActive: (type) => isTypeActive(relationTypeState, type),
    availableTypes,
    visibleNodeIds,
    toggleMemoryType,
    toggleEntityType,
    toggleRelationType,
    setActiveRelationTypes,
    selectAllMemoryTypes,
    deselectAllMemoryTypes,
    selectAllEntityTypes,
    deselectAllEntityTypes,
    selectAllRelationTypes,
    deselectAllRelationTypes,
    registerStreamedElements,
    streamedNodeMap,
    streamedEdgeMap,
    revealTypes,
    cascadeEdgeFilter,
    toggleCascadeEdgeFilter: () => setCascadeEdgeFilter((prev) => {
      const next = !prev;
      try {
        deviceStore.setItem("graph:cascadeEdgeFilter", String(next));
      } catch (err) {
        warnFilters("storage unavailable for cascade-edge write", err);
      }
      return next;
    })
  };
}

init_host_storage();
import { useState as useState16, useEffect as useEffect13, useRef as useRef13, useCallback as useCallback9 } from "react";

init_host_storage();

init_host_storage();
function eventToGraphNode(data, payload) {
  if (!data) return null;
  const id = data.memory_id || data.item_id || data.node_id || data.id;
  if (!id) return null;
  if (id.startsWith("version_") || id.startsWith("wikipedia:")) return null;
  const label = data.label || data.title || data.content?.substring(0, 40) || id.substring(0, 12);
  const isEntity = data.node_category === "entity" || !!data.entity_type;
  const type = isEntity ? data.entity_type || data.type || "concept" : data.memory_type || data.type || "semantic";
  const category = isEntity ? "entity" : MEMORY_TYPE_SET.has(type) ? "memory" : "entity";
  const node = {
    id,
    label,
    type,
    category,
    content: data.content || "",
    parentId: data.parent_memory_id || null
  };
  const original_ts = payload?.original_ts;
  if (typeof original_ts === "number") {
    node.original_ts = original_ts;
  }
  return node;
}
function eventToGraphEdge(data, payload) {
  if (!data) return null;
  const src = data.source_id || data.source;
  const tgt = data.target_id || data.target;
  if (!src || !tgt) return null;
  const edgeType = data.edge_type || data.link_type || "RELATES_TO";
  if (edgeType === "GROUNDED_IN") return null;
  if (src.startsWith("wikipedia:") || tgt.startsWith("wikipedia:")) return null;
  const edge = {
    id: `${src}->${tgt}:${edgeType}`,
    source: src,
    target: tgt,
    label: edgeType,
    type: edgeType
  };
  const original_ts = payload?.original_ts;
  if (typeof original_ts === "number") {
    edge.original_ts = original_ts;
  }
  return edge;
}
function extractionEntityToData(entity) {
  if (!entity || typeof entity !== "object") return null;
  const name = entity.name;
  if (!name) return null;
  const id = entity.id || `entity:${name}`;
  const type = entity.type || entity.entity_type || "concept";
  return {
    id,
    label: name,
    entity_type: type,
    node_category: "entity",
    confidence: entity.confidence
  };
}
function extractionRelationToData(relation) {
  if (!relation || typeof relation !== "object") return null;
  const src = relation.source_id || (relation.subject ? `entity:${relation.subject}` : null);
  const tgt = relation.target_id || (relation.object ? `entity:${relation.object}` : null);
  if (!src || !tgt) return null;
  const edgeType = relation.type || relation.relation_type || relation.predicate || "RELATES_TO";
  return {
    id: `${src}->${tgt}:${edgeType}`,
    source_id: src,
    target_id: tgt,
    edge_type: edgeType,
    raw_predicate: relation.raw_predicate,
    confidence: relation.confidence
  };
}

init_eventStore();
import { subscribeProgress } from "@smartmemory/sdk-js/progress";
function useGraphStream(options = {}) {
  const {
    sseBaseUrl = "",
    token,
    auth,
    workspaceId,
    enabled = true,
    bufferSize = 100,
    runId,
    onElementAdded,
    onElementRemoved,
    onSearchHighlight,
    onPipelineProgress,
    onGraphCleared,
    onReconnect,
    onGroundingFlash,
    onReplayNotFound,
    clock = null
  } = options;
  const [status, setStatus] = useState16("disconnected");
  const [streamError, setStreamError] = useState16(null);
  const [operations, setOperations] = useState16(() => {
    try {
      const saved = windowStore.getItem("graph:operations");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [opsPerSecond, setOpsPerSecond] = useState16(0);
  const isPausedRef = useRef13(false);
  const [isPaused, setIsPaused] = useState16(false);
  const callbacksRef = useRef13({ onElementAdded, onElementRemoved, onSearchHighlight, onPipelineProgress, onGraphCleared, onReconnect, onGroundingFlash, onReplayNotFound });
  callbacksRef.current = { onElementAdded, onElementRemoved, onSearchHighlight, onPipelineProgress, onGraphCleared, onReconnect, onGroundingFlash, onReplayNotFound };
  const batchRef = useRef13([]);
  const batchTimerRef = useRef13(null);
  const opsTimestampsRef = useRef13([]);
  const unmountedRef = useRef13(false);
  const pendingElementsRef = useRef13([]);
  const recordingBufferRef = useRef13({});
  const RECORDING_FLUSH_DELAY = 2e3;
  const canonicalMapRef = useRef13({});
  const sseFailedReasonRef = useRef13(null);
  const flushBatch = useCallback9(() => {
    if (unmountedRef.current || isPausedRef.current) return;
    const batch = batchRef.current;
    batchRef.current = [];
    if (batch.length === 0) return;
    const now = Date.now();
    opsTimestampsRef.current.push(...batch.map(() => now));
    const cutoff = now - 5e3;
    opsTimestampsRef.current = opsTimestampsRef.current.filter((t) => t > cutoff);
    const timestamps = opsTimestampsRef.current;
    const elapsed = timestamps.length > 1 ? Math.max((now - timestamps[0]) / 1e3, 1) : 1;
    const windowSec = Math.min(elapsed, 5);
    setOpsPerSecond(Math.round(timestamps.length / windowSec * 10) / 10);
    setOperations((prev) => {
      const next = [...batch, ...prev];
      const result = next.length > bufferSize ? next.slice(0, bufferSize) : next;
      try {
        windowStore.setItem("graph:operations", JSON.stringify(result));
      } catch {
      }
      return result;
    });
    const cbs = callbacksRef.current;
    const searchIds = [];
    const removedNodeIds = [];
    const removedEdgeIds = [];
    const removedEdges = [];
    const rawElements = [];
    const rawElementIndex = /* @__PURE__ */ new Map();
    let graphCleared = false;
    for (const op of batch) {
      if (op.category === "graph_cleared") {
        graphCleared = true;
      } else if (op.category === "node_added") {
        const el = eventToGraphNode(op.meta?.data, op.meta?.payload);
        if (el) {
          const previousIndex = rawElementIndex.get(el.id);
          if (previousIndex != null) rawElements[previousIndex] = null;
          rawElementIndex.set(el.id, rawElements.length);
          rawElements.push(el);
        }
      } else if (op.category === "edge_added") {
        const el = eventToGraphEdge(op.meta?.data, op.meta?.payload);
        if (el) {
          const previousIndex = rawElementIndex.get(el.id);
          if (previousIndex != null) rawElements[previousIndex] = null;
          rawElementIndex.set(el.id, rawElements.length);
          rawElements.push(el);
        }
      } else if (op.category === "node_removed" && op.nodeId) {
        const pendingIndex = rawElementIndex.get(op.nodeId);
        if (pendingIndex != null) rawElements[pendingIndex] = null;
        removedNodeIds.push(op.nodeId);
      } else if (op.category === "edge_removed") {
        if (op.edgeId) removedEdgeIds.push(op.edgeId);
        const pendingIndex = op.edgeId ? rawElementIndex.get(op.edgeId) : null;
        if (pendingIndex != null) rawElements[pendingIndex] = null;
        const sourceId = op.meta?.data?.source_id || op.meta?.data?.source || null;
        const targetId = op.meta?.data?.target_id || op.meta?.data?.target || null;
        const edgeType = op.meta?.data?.edge_type || op.meta?.data?.link_type || null;
        if (sourceId || targetId || edgeType) {
          rawElements.forEach((el, idx) => {
            if (!el || !("source" in el)) return;
            if (sourceId && el.source !== sourceId) return;
            if (targetId && el.target !== targetId) return;
            if (edgeType && el.type !== edgeType && el.edge_type !== edgeType) return;
            rawElements[idx] = null;
          });
        }
        removedEdges.push({
          edgeId: op.edgeId || null,
          sourceId,
          targetId,
          edgeType
        });
      } else if (op.category === "search_highlight" && op.matchIds?.length) {
        searchIds.push(...op.matchIds);
      } else if (op.category === "pipeline_stage" && cbs.onPipelineProgress) {
        cbs.onPipelineProgress({ nodeId: op.nodeId, stage: op.meta?.operation, durationMs: op.meta?.duration_ms });
      } else if (op.category === "grounding_flash" && op.nodeId && cbs.onGroundingFlash) {
        cbs.onGroundingFlash(op.nodeId);
      }
    }
    if (graphCleared && cbs.onGraphCleared) {
      pendingElementsRef.current = [];
      canonicalMapRef.current = {};
      cbs.onGraphCleared();
      return;
    }
    if ((removedNodeIds.length > 0 || removedEdgeIds.length > 0 || removedEdges.length > 0) && cbs.onElementRemoved) {
      cbs.onElementRemoved({
        nodeIds: [...new Set(removedNodeIds)],
        edgeIds: [...new Set(removedEdgeIds)],
        edges: removedEdges
      });
    }
    const orderedElements = rawElements.filter(Boolean);
    const rawNodes = orderedElements.filter((el) => !("source" in el));
    const rawEdges = orderedElements.filter((el) => "source" in el);
    const { nodes: coalescedNodes, edges: coalescedEdges, idRemap } = coalesceGraphData(
      rawNodes,
      rawEdges,
      canonicalMapRef.current
    );
    const coalescedNodeIds = new Set(coalescedNodes.map((n) => n.id));
    const coalescedNodeMap = Object.fromEntries(coalescedNodes.map((n) => [n.id, n]));
    const emittedIds = /* @__PURE__ */ new Set();
    const interleavedElements = [];
    for (const raw of orderedElements) {
      if (!("source" in raw)) {
        if (idRemap[raw.id]) continue;
        if (coalescedNodeIds.has(raw.id) && !emittedIds.has(raw.id)) {
          interleavedElements.push(coalescedNodeMap[raw.id]);
          emittedIds.add(raw.id);
        }
      } else {
        const src = idRemap[raw.source] || raw.source;
        const tgt = idRemap[raw.target] || raw.target;
        for (const ce of coalescedEdges) {
          if (emittedIds.has(ce.id)) continue;
          if (ce.source === src && ce.target === tgt || ce.source === tgt && ce.target === src) {
            interleavedElements.push(ce);
            emittedIds.add(ce.id);
            break;
          }
        }
      }
    }
    for (const ce of coalescedEdges) {
      if (!emittedIds.has(ce.id)) {
        interleavedElements.push(ce);
        emittedIds.add(ce.id);
      }
    }
    pendingElementsRef.current.push(...interleavedElements);
    const batchKey = batch[0]?.traceId || `batch-${Date.now()}`;
    for (const op of batch) {
      if (op.category === "pipeline_stage") {
        const groupKey2 = op.traceId || batchKey;
        const buf2 = recordingBufferRef.current;
        if (!buf2[groupKey2]) buf2[groupKey2] = { elements: [], label: "", timer: null };
        buf2[groupKey2].elements.push({
          category: "pipeline_stage",
          meta: op.meta,
          label: op.label,
          timestamp: op.timestamp
        });
        continue;
      }
      if (op.category === "grounding_flash" && op.nodeId) {
        const groupKey2 = op.traceId || batchKey;
        const buf2 = recordingBufferRef.current;
        if (buf2[groupKey2]) {
          buf2[groupKey2].elements.push({ category: "grounding_flash", nodeId: op.nodeId, timestamp: op.timestamp });
        }
        continue;
      }
      const el = op.category === "node_added" ? eventToGraphNode(op.meta?.data, op.meta?.payload) : op.category === "edge_added" ? eventToGraphEdge(op.meta?.data, op.meta?.payload) : null;
      if (!el) continue;
      const groupKey = op.traceId || batchKey;
      const buf = recordingBufferRef.current;
      if (!buf[groupKey]) {
        buf[groupKey] = { elements: [], label: "", timer: null };
      }
      const rec = buf[groupKey];
      rec.elements.push({ category: op.category, element: el, timestamp: op.timestamp });
      if (!rec.label && op.category === "node_added" && el.content) {
        rec.label = el.content.substring(0, 60);
      }
      if (rec.timer) clearTimeout(rec.timer);
      const capturedKey = groupKey;
      rec.timer = setTimeout(() => {
        const finalRec = buf[capturedKey];
        if (finalRec && finalRec.elements.length > 0) {
          if (shouldSaveToIDB(sseFailedReasonRef.current)) {
            saveRecording({
              traceId: capturedKey,
              label: finalRec.label || `Recording ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`,
              events: finalRec.elements
            });
          }
        }
        delete buf[capturedKey];
      }, RECORDING_FLUSH_DELAY);
    }
    if (interleavedElements.length > 0 && cbs.onElementAdded) {
      for (const el of interleavedElements) {
        cbs.onElementAdded(el);
      }
    }
    if (searchIds.length > 0 && cbs.onSearchHighlight) {
      cbs.onSearchHighlight([...new Set(searchIds)]);
    }
  }, [bufferSize]);
  const clockSubscribe = clock?.subscribe;
  const clockSubscribeReset = clock?.subscribeReset;
  useEffect13(() => {
    if (!enabled || !clockSubscribe) return void 0;
    unmountedRef.current = false;
    setStatus("connected");
    const handleEvent = (progressEvent) => {
      if (unmountedRef.current || isPausedRef.current) return;
      const classified = classifyProgressEvent(progressEvent);
      if (!classified) return;
      batchRef.current.push(classified);
      flushBatch();
    };
    const unsubEvents = clockSubscribe(handleEvent);
    const resetStreamState = ({ notifyGraphCleared }) => {
      batchRef.current = [];
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      pendingElementsRef.current = [];
      canonicalMapRef.current = {};
      opsTimestampsRef.current = [];
      const buf = recordingBufferRef.current;
      for (const key2 of Object.keys(buf)) {
        if (buf[key2]?.timer) clearTimeout(buf[key2].timer);
      }
      recordingBufferRef.current = {};
      if (notifyGraphCleared) {
        callbacksRef.current.onGraphCleared?.();
      }
    };
    const unsubReset = clockSubscribeReset ? clockSubscribeReset(() => resetStreamState({ notifyGraphCleared: true })) : () => {
    };
    return () => {
      unmountedRef.current = true;
      try {
        unsubEvents();
      } catch (_) {
      }
      try {
        unsubReset();
      } catch (_) {
      }
      resetStreamState({ notifyGraphCleared: false });
    };
  }, [enabled, clockSubscribe, clockSubscribeReset, flushBatch]);
  useEffect13(() => {
    unmountedRef.current = false;
    setStreamError(null);
    if (!enabled) {
      setStatus("disconnected");
      return;
    }
    if (clockSubscribe) {
      return void 0;
    }
    let unmounted = false;
    let subscription = null;
    let terminal = false;
    sseFailedReasonRef.current = null;
    setStatus("connecting");
    const seen = /* @__PURE__ */ new Set();
    const subscribeOpts = {
      baseUrl: sseBaseUrl,
      auth,
      workspaceId,
      onEvent(progressEvent) {
        if (unmounted) return;
        setStatus("connected");
        sseFailedReasonRef.current = null;
        if (isPausedRef.current) return;
        const eventKey = `${progressEvent.run_id}:${progressEvent.seq}`;
        if (seen.has(eventKey)) return;
        seen.add(eventKey);
        if (seen.size > 1e4) seen.delete(seen.values().next().value);
        const classified = classifyProgressEvent(progressEvent);
        if (!classified) return;
        batchRef.current.push(classified);
        if (!batchTimerRef.current) {
          batchTimerRef.current = setTimeout(() => {
            batchTimerRef.current = null;
            flushBatch();
          }, 200);
        }
      },
      onError(err) {
        if (unmounted) return;
        const errMsg = err?.message || String(err) || "";
        const reason = errMsg || "SSE connection failed after retries";
        console.warn("[useGraphStream] SSE error:", err);
        terminal = true;
        setStreamError(reason);
        setStatus("disconnected");
        sseFailedReasonRef.current = reason;
        if (runId && errMsg.includes("404")) {
          Promise.resolve().then(() => (init_eventStore(), eventStore_exports)).then(
            ({ getRecordingByRunId: getRecordingByRunId2 }) => getRecordingByRunId2(runId)
          ).then((recording) => {
            if (unmounted) return;
            callbacksRef.current.onReplayNotFound?.(recording);
          });
        }
      },
      onReconnect() {
        if (unmounted) return;
        setStatus("reconnecting");
        sseFailedReasonRef.current = "SSE reconnecting";
        callbacksRef.current.onReconnect?.();
      }
    };
    if (token) {
      subscribeOpts.token = token;
    }
    if (runId) {
      subscribeOpts.runId = runId;
      subscribeOpts.fromSeq = 0;
    }
    const unsubscribeConnection = auth?.connection?.subscribe((snapshot) => {
      if (!unmounted && !terminal) setStatus(snapshot.status === "signed_out" ? "disconnected" : snapshot.status);
    });
    subscription = subscribeProgress(subscribeOpts);
    return () => {
      unmounted = true;
      unsubscribeConnection?.();
      unmountedRef.current = true;
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      const buf = recordingBufferRef.current;
      for (const key2 of Object.keys(buf)) {
        if (buf[key2]?.timer) clearTimeout(buf[key2].timer);
      }
      recordingBufferRef.current = {};
      batchRef.current = [];
      pendingElementsRef.current = [];
      canonicalMapRef.current = {};
      if (subscription) {
        subscription.close();
      }
    };
  }, [sseBaseUrl, token, auth, workspaceId, enabled, runId, flushBatch, clockSubscribe]);
  const pause = useCallback9(() => {
    isPausedRef.current = true;
    setIsPaused(true);
    if (batchTimerRef.current) {
      clearTimeout(batchTimerRef.current);
      batchTimerRef.current = null;
    }
    batchRef.current = [];
  }, []);
  const resume = useCallback9(() => {
    isPausedRef.current = false;
    setIsPaused(false);
  }, []);
  const drainPending = useCallback9(() => {
    const elements = pendingElementsRef.current;
    pendingElementsRef.current = [];
    return elements;
  }, []);
  const clearOperations = useCallback9(() => {
    setOperations([]);
    setOpsPerSecond(0);
    opsTimestampsRef.current = [];
    try {
      windowStore.removeItem("graph:operations");
    } catch {
    }
  }, []);
  const pushOperation = useCallback9((op) => {
    setOperations((prev) => {
      const next = [op, ...prev];
      return next.length > bufferSize ? next.slice(0, bufferSize) : next;
    });
  }, [bufferSize]);
  const getStateUpTo = useCallback9((opId) => {
    const idx = operations.findIndex((o) => o.id === opId);
    if (idx === -1) return null;
    const relevant = operations.slice(idx);
    const nodes = [];
    const edges = [];
    for (const op of relevant) {
      if (op.category === "node_added") {
        const el = eventToGraphNode(op.meta?.data, op.meta?.payload);
        if (el) nodes.push(el);
      } else if (op.category === "edge_added") {
        const el = eventToGraphEdge(op.meta?.data, op.meta?.payload);
        if (el) edges.push(el);
      }
    }
    const { nodes: cn, edges: ce } = coalesceGraphData(nodes, edges, {});
    return { nodes: cn, edges: ce };
  }, [operations]);
  return { status, error: streamError, operations, opsPerSecond, isPaused, pause, resume, drainPending, clearOperations, pushOperation, getStateUpTo, recordingBufferRef };
}
function classifyProgressEvent(progressEvent) {
  if (!progressEvent) return null;
  const { kind, stage, status, payload, run_id, seq, ts } = progressEvent;
  const id = `pe-${run_id}-${seq}`;
  const timestamp = ts ? new Date(ts * 1e3).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
  const traceId = run_id;
  const base = { id, timestamp, traceId, meta: progressEvent };
  const deletionActions = /* @__PURE__ */ new Set(["delete", "deleted", "remove", "removed"]);
  const updateActions = /* @__PURE__ */ new Set(["update", "updated", "replace", "replaced"]);
  const actionFor = (data) => String(payload?.action || payload?.operation || data?.action || data?.operation || "").toLowerCase();
  if (kind === "graph.node" && payload?.data) {
    const data = payload.data;
    const nodeId = data.memory_id || data.item_id || data.node_id || data.id || null;
    if (nodeId && nodeId.startsWith("wikipedia:")) return null;
    const action = actionFor(data);
    if (deletionActions.has(action)) {
      return {
        ...base,
        category: "node_removed",
        label: `Node "${data.label || nodeId || "unknown"}" removed`,
        nodeId,
        meta: { ...progressEvent, data, operation: "delete_node" }
      };
    }
    return {
      ...base,
      category: "node_added",
      label: `Node "${data.label || nodeId || "unknown"}" ${updateActions.has(action) ? "updated" : "added"}`,
      nodeId,
      meta: { ...progressEvent, data, operation: updateActions.has(action) ? "update_node" : "add_node" }
    };
  }
  if (kind === "graph.edge" && payload?.data) {
    const data = payload.data;
    const src = data.source_id || data.source || "";
    const tgt = data.target_id || data.target || "";
    const edgeType = data.edge_type || data.link_type || "RELATES_TO";
    const action = actionFor(data);
    const edgeId = data.edge_id || (src && tgt ? `${src}->${tgt}` : null);
    if (deletionActions.has(action)) {
      return {
        ...base,
        category: "edge_removed",
        label: `Edge "${edgeType}" removed`,
        nodeId: src || null,
        edgeId,
        meta: { ...progressEvent, data, operation: "delete_edge" }
      };
    }
    if (edgeType === "GROUNDED_IN" || src.startsWith("wikipedia:") || tgt.startsWith("wikipedia:")) {
      const groundedNodeId = src.startsWith("wikipedia:") ? tgt : src;
      const wikiId = src.startsWith("wikipedia:") ? src : tgt;
      const wikiName = wikiId.replace("wikipedia:", "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      return { ...base, category: "grounding_flash", label: `Grounded "${wikiName}"`, nodeId: groundedNodeId };
    }
    return {
      ...base,
      category: "edge_added",
      label: `Edge "${edgeType}"`,
      nodeId: src || null,
      edgeId,
      meta: { ...progressEvent, data, operation: "add_edge" }
    };
  }
  if (kind === "pipeline.dag") {
    const pipeline = payload?.pipeline || "pipeline";
    const nodeCount = payload?.nodes?.length || 0;
    return {
      ...base,
      category: "pipeline_dag",
      label: `Pipeline DAG: ${pipeline} (${nodeCount} stages)`,
      nodeId: null,
      meta: { ...progressEvent, operation: "pipeline_dag" }
    };
  }
  if (kind === "pipeline.stage") {
    if (stage === "llm_extract" && payload?.entity) {
      const data = extractionEntityToData(payload.entity);
      if (data) {
        return {
          ...base,
          category: "node_added",
          label: `Extracted entity "${payload.entity.name}"`,
          nodeId: data.id,
          meta: { ...progressEvent, data, operation: "add_node" }
        };
      }
      console.warn(
        "[useGraphStream] llm_extract drip entity payload unprojectable; skipping graph element",
        payload.entity
      );
    }
    if (stage === "llm_extract" && payload?.relation) {
      const data = extractionRelationToData(payload.relation);
      if (data) {
        return {
          ...base,
          category: "edge_added",
          label: `Extracted relation "${data.edge_type}"`,
          nodeId: data.source_id,
          edgeId: data.id,
          meta: { ...progressEvent, data, operation: "add_edge" }
        };
      }
      console.warn(
        "[useGraphStream] llm_extract drip relation payload unprojectable; skipping graph element",
        payload.relation
      );
    }
    const stageName = stage || "unknown";
    const durationMs = payload?.duration_ms;
    const durationStr = durationMs != null ? ` (${Math.round(durationMs)}ms)` : "";
    return {
      ...base,
      category: "pipeline_stage",
      label: `Pipeline: ${stageName.replace(/_/g, " ")}${durationStr}`,
      nodeId: payload?.memory_id || null,
      meta: { ...progressEvent, operation: stageName, duration_ms: durationMs }
    };
  }
  if (kind === "graph.cleared") {
    return { ...base, category: "graph_cleared", label: "Graph cleared", nodeId: null };
  }
  if (kind === "search.result" && payload?.result_ids) {
    return {
      ...base,
      category: "search_highlight",
      label: `Search: ${payload.result_ids.length} results`,
      nodeId: null,
      matchIds: payload.result_ids
    };
  }
  if (kind === "ingest.started") {
    const preview = payload?.content?.substring(0, 30) || payload?.memory_id || "";
    return { ...base, category: "ingest_started", label: `Ingesting: "${preview}..."`, nodeId: payload?.memory_id || null };
  }
  return null;
}

init_host_storage();
import { useState as useState17, useEffect as useEffect14, useCallback as useCallback10, useRef as useRef14 } from "react";
var GLOW_DURATION = 2500;
var SPEED_FACTORS = { "1x": 1, "2x": 2, "4x": 4, fast: Infinity };
function computeEventDelay(curr, prev, speedFactor = 1, fallbackMs = 200) {
  const MAX_DELAY = 500;
  const MIN_DELAY = 0;
  const currTs = curr?.payload?.original_ts;
  const prevTs = prev?.payload?.original_ts;
  if (currTs == null || prevTs == null) {
    console.warn(
      "[useDripFeed] original_ts missing on event — falling back to wall-clock delta",
      { curr, prev }
    );
    return Math.max(MIN_DELAY, Math.min(MAX_DELAY, fallbackMs));
  }
  const rawDeltaMs = (currTs - prevTs) * 1e3;
  const scaled = speedFactor === Infinity ? 0 : rawDeltaMs / speedFactor;
  return Math.max(MIN_DELAY, Math.min(MAX_DELAY, scaled));
}
function pulseStreamingNode(node) {
  if (!node.inside()) return;
  const step = (from, to, next) => node.animate(
    { style: { "border-width": to } },
    { duration: 200, easing: "ease-in-out-sine", complete: next || void 0 }
  );
  step(
    4,
    6,
    () => step(
      6,
      4,
      () => step(
        4,
        6,
        () => step(6, 4, () => {
          if (node.inside()) node.removeClass("streaming-new");
        })
      )
    )
  );
}
function useDripFeed({ cytoscape: cytoscape2, filters, incrementStats, layout, keepView = false, stream, onGroundingFlash, onStageChange, speedMultiplier = "1x" }) {
  const [dripInterval, setDripInterval] = useState17(() => {
    const stored = deviceStore.getItem("graph:dripInterval");
    return stored ? Number(stored) : 200;
  });
  const dripIntervalRef = useRef14(dripInterval);
  useEffect14(() => {
    dripIntervalRef.current = dripInterval;
    deviceStore.setItem("graph:dripInterval", String(dripInterval));
  }, [dripInterval]);
  const [isReplaying, setIsReplaying] = useState17(false);
  const userInteractedRef = useRef14(false);
  const entityIndexRef = useRef14(0);
  const relayoutTimerRef = useRef14(null);
  const panTimerRef = useRef14(null);
  const dripTimersRef = useRef14([]);
  const dripQueueRef = useRef14([]);
  const pendingNodesRef = useRef14(/* @__PURE__ */ new Map());
  const positionStreamedNode = useCallback10((cy, cyEl) => {
    if (cyEl.group !== "nodes") return;
    const node = cy.getElementById(cyEl.data.id);
    if (!node.length) return;
    const parentId = cyEl.data.parentId;
    if (parentId) {
      const parent = cy.getElementById(parentId);
      if (parent.length) {
        node.position({ x: parent.position().x, y: parent.position().y });
      }
    } else {
      const pan = cy.pan();
      const zoom = cy.zoom();
      const cx = (cy.width() / 2 - pan.x) / zoom;
      const cyy = (cy.height() / 2 - pan.y) / zoom;
      const memoryNodes = cy.nodes().filter((n) => n.data("category") === "memory");
      const count = memoryNodes.length;
      node.position({ x: cx + (count - 1) * 200, y: cyy });
      entityIndexRef.current = 0;
    }
  }, []);
  const animateEdgePulse = useCallback10((edge) => {
    const cy = edge.cy();
    if (!cy) return;
    const ghostId = `_pulse_${edge.id()}`;
    if (cy.getElementById(ghostId).length > 0) return;
    const ghost = cy.add({
      group: "edges",
      data: { id: ghostId, source: edge.data("source"), target: edge.data("target"), _isPulse: true }
    });
    ghost.style({
      "curve-style": "bezier",
      "line-style": "dashed",
      "line-dash-pattern": [10, 9999],
      "line-dash-offset": 0,
      "line-cap": "round",
      "line-color": PULSE_COLOR[modeOf(cy)],
      width: 7,
      opacity: 0.85,
      "target-arrow-shape": "none",
      label: "",
      "z-index": 1002
    });
    ghost.animate(
      { style: { "line-dash-offset": -10009, opacity: 0 } },
      {
        duration: dripIntervalRef.current,
        easing: "ease-in-out-sine",
        complete: () => {
          if (ghost.inside()) cy.remove(ghost);
        }
      }
    );
  }, []);
  const addNodeAnimated = useCallback10((cy, el, cyEl) => {
    if (cy.getElementById(cyEl.data.id).length > 0) return;
    filters.registerStreamedElements([el]);
    try {
      const added = cy.add(cyEl);
      positionStreamedNode(cy, cyEl);
      incrementStats([el], 0);
      const targetW = added.style("width");
      const targetH = added.style("height");
      added.style({ width: 0, height: 0, opacity: 0 });
      added.animate(
        { style: { width: targetW, height: targetH, opacity: 1 } },
        {
          duration: 250,
          easing: "ease-out-cubic",
          complete: () => {
            added.addClass("streaming-new");
            pulseStreamingNode(added);
          }
        }
      );
    } catch {
    }
  }, [filters, incrementStats, positionStreamedNode]);
  const scheduleQuietLayout = useCallback10(() => {
    if (relayoutTimerRef.current) clearTimeout(relayoutTimerRef.current);
    relayoutTimerRef.current = setTimeout(() => {
      relayoutTimerRef.current = null;
      const cy = cytoscape2.cy.current;
      if (!cy || cy.nodes().length === 0) return;
      if (pendingNodesRef.current.size > 0) {
        for (const { el, cyEl } of pendingNodesRef.current.values()) {
          addNodeAnimated(cy, el, cyEl);
        }
        pendingNodesRef.current.clear();
      }
      if (keepView || !containerHasArea(cy)) return;
      runCheckedLayout(cy, { ...STREAMING_LAYOUT, eles: cy.elements().not("[_isPulse]") }, {
        label: "drip-feed",
        onStop: () => {
          if (!userInteractedRef.current) {
            cy.animate(
              { fit: { eles: getFitElements(cy), padding: getFitPadding(cy) } },
              { duration: 400, easing: "ease-in-out-sine" }
            );
          }
        }
      });
    }, 800);
  }, [cytoscape2, addNodeAnimated, keepView]);
  const processNextDrip = useCallback10(() => {
    const queue = dripQueueRef.current;
    if (queue.length === 0) {
      scheduleQuietLayout();
      return;
    }
    const el = queue.shift();
    const cy = cytoscape2.cy.current;
    if (!cy) return;
    const cyEl = "source" in el ? graphEdgeToCyElement(el) : graphNodeToCyElement(el);
    const isNode = !("source" in el);
    if (cy.getElementById(cyEl.data.id).length > 0) {
      const existing = cy.getElementById(cyEl.data.id);
      existing.data({ ...existing.data(), ...cyEl.data });
      const timer = setTimeout(processNextDrip, 50);
      dripTimersRef.current.push(timer);
      return;
    }
    if (isNode && el.parentId) {
      pendingNodesRef.current.set(cyEl.data.id, { el, cyEl });
      const timer = setTimeout(processNextDrip, 0);
      dripTimersRef.current.push(timer);
      return;
    }
    filters.registerStreamedElements([el]);
    try {
      if (isNode) {
        const added = cy.add(cyEl);
        positionStreamedNode(cy, cyEl);
        incrementStats([el], 0);
        const targetW = added.style("width");
        const targetH = added.style("height");
        added.style({ width: 0, height: 0, opacity: 0 });
        added.animate(
          { style: { width: targetW, height: targetH, opacity: 1 } },
          {
            duration: 250,
            easing: "ease-out-cubic",
            complete: () => {
              added.addClass("streaming-new");
              pulseStreamingNode(added);
            }
          }
        );
      } else {
        for (const nodeId of [el.source, el.target]) {
          const buffered = pendingNodesRef.current.get(nodeId);
          if (buffered) {
            pendingNodesRef.current.delete(nodeId);
            addNodeAnimated(cy, buffered.el, buffered.cyEl);
          }
        }
        incrementStats(0, 1);
        const added = cy.add(cyEl);
        added.style({ opacity: 0 });
        added.animate(
          { style: { opacity: 1 } },
          {
            duration: 150,
            easing: "ease-out-sine",
            complete: () => {
              animateEdgePulse(added);
            }
          }
        );
      }
    } catch {
    }
    if (queue.length > 0) {
      const timer = setTimeout(processNextDrip, dripIntervalRef.current);
      dripTimersRef.current.push(timer);
    } else {
      scheduleQuietLayout();
    }
  }, [cytoscape2, filters, incrementStats, positionStreamedNode, scheduleQuietLayout, addNodeAnimated, animateEdgePulse]);
  const enqueue = useCallback10((el) => {
    const wasEmpty = dripQueueRef.current.length === 0;
    dripQueueRef.current.push(el);
    if (wasEmpty) {
      if (relayoutTimerRef.current) {
        clearTimeout(relayoutTimerRef.current);
        relayoutTimerRef.current = null;
      }
      const timer = setTimeout(processNextDrip, dripIntervalRef.current);
      dripTimersRef.current.push(timer);
    }
  }, [processNextDrip]);
  const removeElements = useCallback10(({ nodeIds = [], edgeIds = [], edges = [] } = {}) => {
    const nodeIdSet = new Set(nodeIds);
    const edgeIdSet = new Set(edgeIds);
    const edgeMatches = (el, edge) => {
      if (!edge || !("source" in el)) return false;
      if (edge.edgeId && el.id !== edge.edgeId) return false;
      if (edge.sourceId && el.source !== edge.sourceId) return false;
      if (edge.targetId && el.target !== edge.targetId) return false;
      if (edge.edgeType && el.type !== edge.edgeType && el.edge_type !== edge.edgeType) return false;
      return Boolean(edge.edgeId || edge.sourceId || edge.targetId || edge.edgeType);
    };
    dripQueueRef.current = dripQueueRef.current.filter((el) => {
      if (!("source" in el)) {
        return !nodeIdSet.has(el.id);
      }
      if (edgeIdSet.has(el.id)) return false;
      if (nodeIdSet.has(el.source) || nodeIdSet.has(el.target)) return false;
      return !edges.some((edge) => edgeMatches(el, edge));
    });
    for (const nodeId of nodeIdSet) {
      pendingNodesRef.current.delete(nodeId);
    }
  }, []);
  const replayRecording = useCallback10(async (recording) => {
    if (!recording?.events?.length) return;
    dripTimersRef.current.forEach(clearTimeout);
    dripTimersRef.current = [];
    dripQueueRef.current = [];
    entityIndexRef.current = 0;
    cytoscape2.setElements([]);
    userInteractedRef.current = false;
    stream?.clearOperations?.();
    setIsReplaying(true);
    const rawNodes = recording.events.filter((e) => e.category === "node_added").map((e) => e.element);
    const rawEdges = recording.events.filter((e) => e.category === "edge_added").map((e) => e.element);
    const { nodes: coalescedNodes, edges: coalescedEdges, idRemap } = coalesceGraphData(rawNodes, rawEdges, {});
    const coalescedNodeMap = Object.fromEntries(coalescedNodes.map((n) => [n.id, n]));
    const emittedIds = /* @__PURE__ */ new Set();
    const allItems = [];
    const elementOriginalTs = /* @__PURE__ */ new Map();
    for (const evt of recording.events) {
      const ts = evt.meta?.payload?.original_ts ?? (evt.timestamp ? Date.parse(evt.timestamp) / 1e3 : null);
      const elId = evt.element?.id || evt.nodeId || null;
      if (elId && ts != null) elementOriginalTs.set(elId, ts);
    }
    for (const evt of recording.events) {
      if (evt.category === "pipeline_stage") {
        const stage = evt.meta?.operation || evt.label?.replace(/^Pipeline:\s*/i, "").replace(/\s*\(\d+ms\)$/, "");
        const ts = evt.meta?.payload?.original_ts ?? (evt.timestamp ? Date.parse(evt.timestamp) / 1e3 : null);
        if (stage) allItems.push({ _stageChange: true, stage, durationMs: evt.meta?.duration_ms ?? null, payload: { original_ts: ts } });
        continue;
      }
      if (evt.category === "grounding_flash" && evt.nodeId) {
        const ts = elementOriginalTs.get(evt.nodeId) ?? null;
        allItems.push({ _groundingFlash: true, nodeId: evt.nodeId, payload: { original_ts: ts } });
        continue;
      }
      const el = evt.element;
      if (!el) continue;
      const elTs = elementOriginalTs.get(el.id) ?? null;
      if (!("source" in el)) {
        if (idRemap[el.id]) continue;
        if (coalescedNodeMap[el.id] && !emittedIds.has(el.id)) {
          allItems.push({ ...coalescedNodeMap[el.id], payload: { original_ts: elTs } });
          emittedIds.add(el.id);
        }
      } else {
        const src = idRemap[el.source] || el.source;
        const tgt = idRemap[el.target] || el.target;
        for (const ce of coalescedEdges) {
          if (emittedIds.has(ce.id)) continue;
          if (ce.source === src && ce.target === tgt || ce.source === tgt && ce.target === src) {
            allItems.push({ ...ce, payload: { original_ts: elTs } });
            emittedIds.add(ce.id);
            break;
          }
        }
      }
    }
    for (const ce of coalescedEdges) {
      if (!emittedIds.has(ce.id)) {
        allItems.push({ ...ce, payload: { original_ts: null } });
        emittedIds.add(ce.id);
      }
    }
    if (allItems.length === 0) {
      setIsReplaying(false);
      return;
    }
    const replayPendingNodes = /* @__PURE__ */ new Map();
    const speedFactor = SPEED_FACTORS[speedMultiplier] ?? 1;
    const cumulativeDelays = new Array(allItems.length).fill(0);
    for (let i = 1; i < allItems.length; i++) {
      const delay = computeEventDelay(
        allItems[i],
        allItems[i - 1],
        speedFactor,
        dripIntervalRef.current
      );
      cumulativeDelays[i] = cumulativeDelays[i - 1] + delay;
    }
    allItems.forEach((el, i) => {
      const timer = setTimeout(() => {
        if (el._stageChange) {
          if (onStageChange) onStageChange({ stage: el.stage, durationMs: el.durationMs });
          return;
        }
        if (el._groundingFlash) {
          if (onGroundingFlash) onGroundingFlash(el.nodeId);
          return;
        }
        const cy = cytoscape2.cy.current;
        if (!cy) return;
        const cyEl = "source" in el ? graphEdgeToCyElement(el) : graphNodeToCyElement(el);
        if (cy.getElementById(cyEl.data.id).length > 0) return;
        const isNode = !("source" in el);
        if (isNode && el.parentId) {
          replayPendingNodes.set(cyEl.data.id, { el, cyEl });
          return;
        }
        filters.registerStreamedElements([el]);
        try {
          if (!isNode) {
            for (const nodeId of [el.source, el.target]) {
              const buffered = replayPendingNodes.get(nodeId);
              if (buffered) {
                replayPendingNodes.delete(nodeId);
                addNodeAnimated(cy, buffered.el, buffered.cyEl);
                stream?.pushOperation?.({
                  id: `replay-node-${i}-${buffered.el.id}`,
                  timestamp: (/* @__PURE__ */ new Date()).toISOString(),
                  category: "node_added",
                  label: `Node "${buffered.el.label || buffered.el.id}"`,
                  nodeId: buffered.el.id,
                  meta: { data: buffered.el }
                });
              }
            }
            incrementStats(0, 1);
            const added = cy.add(cyEl);
            added.style({ opacity: 0 });
            added.animate(
              { style: { opacity: 1 } },
              {
                duration: 150,
                easing: "ease-out-sine",
                complete: () => {
                  animateEdgePulse(added);
                }
              }
            );
          } else {
            const added = cy.add(cyEl);
            positionStreamedNode(cy, cyEl);
            incrementStats([el], 0);
            const targetW = added.style("width");
            const targetH = added.style("height");
            added.style({ width: 0, height: 0, opacity: 0 });
            added.animate(
              { style: { width: targetW, height: targetH, opacity: 1 } },
              {
                duration: 250,
                easing: "ease-out-cubic",
                complete: () => {
                  added.addClass("streaming-new");
                  pulseStreamingNode(added);
                }
              }
            );
          }
          const category = !("source" in el) ? "node_added" : "edge_added";
          const label = !("source" in el) ? `Node "${el.label || el.id}"` : `Edge "${el.label || el.type || "link"}"`;
          stream?.pushOperation?.({
            id: `replay-${i}-${el.id}`,
            timestamp: (/* @__PURE__ */ new Date()).toISOString(),
            category,
            label,
            nodeId: !("source" in el) ? el.id : el.source,
            meta: { data: el }
          });
        } catch {
        }
        if (i === allItems.length - 1) {
          scheduleQuietLayout();
          setTimeout(() => setIsReplaying(false), GLOW_DURATION);
        }
      }, cumulativeDelays[i]);
      dripTimersRef.current.push(timer);
    });
  }, [cytoscape2, incrementStats, positionStreamedNode, scheduleQuietLayout, filters, stream, addNodeAnimated, animateEdgePulse, onGroundingFlash, onStageChange, speedMultiplier]);
  useEffect14(() => {
    const cy = cytoscape2.cy.current;
    if (!cy) return;
    const markInteracted = () => {
      userInteractedRef.current = true;
    };
    cy.on("scrollzoom", markInteracted);
    cy.on("dragpan", markInteracted);
    return () => {
      cy.off("scrollzoom", markInteracted);
      cy.off("dragpan", markInteracted);
    };
  }, [cytoscape2.cy, cytoscape2.ready]);
  useEffect14(() => () => {
    dripTimersRef.current.forEach(clearTimeout);
    if (relayoutTimerRef.current) clearTimeout(relayoutTimerRef.current);
    if (panTimerRef.current) clearTimeout(panTimerRef.current);
    const cy = cytoscape2.cy.current;
    if (cy) cy.remove("[_isPulse]");
  }, [cytoscape2.cy]);
  const resetDrip = useCallback10(() => {
    dripTimersRef.current.forEach(clearTimeout);
    dripTimersRef.current = [];
    dripQueueRef.current = [];
    entityIndexRef.current = 0;
    userInteractedRef.current = false;
    pendingNodesRef.current.clear();
    if (relayoutTimerRef.current) {
      clearTimeout(relayoutTimerRef.current);
      relayoutTimerRef.current = null;
    }
    if (panTimerRef.current) {
      clearTimeout(panTimerRef.current);
      panTimerRef.current = null;
    }
  }, []);
  return {
    enqueue,
    replayRecording,
    isReplaying,
    setIsReplaying,
    dripInterval,
    setDripInterval,
    removeElements,
    resetDrip,
    userInteractedRef,
    dripTimersRef
  };
}

init_host_storage();
import { useState as useState18, useCallback as useCallback11, useEffect as useEffect15, useRef as useRef15 } from "react";

init_host_storage();
function needsNoteHydration(node, adapter) {
  return !!(node && node.id && !node.content && node.category === "memory" && typeof adapter?.getMemory === "function");
}
function statusOf(error) {
  return error?.status ?? error?.statusCode ?? error?.response?.status ?? null;
}
async function hydrateStreamedNote(adapter, node) {
  if (!needsNoteHydration(node, adapter)) return null;
  try {
    const response = await adapter.getMemory(node.id);
    const item = response?.item ?? response;
    const content = typeof item?.content === "string" ? item.content : "";
    if (!item || !content) return { gone: true };
    return { content };
  } catch (error) {
    if (statusOf(error) === 404) return { gone: true };
    console.warn(`graph: could not read note ${node.id} for its detail (${statusOf(error) ?? error?.name ?? "error"})`);
    return { error: true };
  }
}
function createHydrationGuard() {
  let generation = 0;
  return {
    begin: () => ++generation,
    invalidate: () => {
      generation += 1;
    },
    isCurrent: (token) => token === generation
  };
}
function applyNoteHydration(current, id, result) {
  if (!current || current.id !== id || !result) return current;
  if (result.content) return { ...current, content: result.content, gone: false };
  if (result.gone) return { ...current, content: "", gone: true };
  return { ...current, hydrationFailed: true };
}

function classifyNeighbor(item, cy) {
  const loaded = cy?.getElementById(item.item_id);
  if (loaded?.length && loaded.data("category")) {
    return { type: loaded.data("type"), category: loaded.data("category") };
  }
  if (item.node_category || item.category || item.entity_type) return classifyNode(item);
  const type = item.memory_type || "semantic";
  return { type, category: MEMORY_TYPE_SET.has(type) ? "memory" : "entity" };
}
function historyOnly(cytoscape2, nodeId) {
  const node = cytoscape2.cy?.current?.getElementById(nodeId);
  return !!node?.length && isHistoryOnlyDecision(node.data());
}
function neighborElements(nodeId, neighbors, cy) {
  const cyElements = [];
  const filterEls = [];
  for (const item of neighbors) {
    const id = item.item_id;
    if (!id) continue;
    const { type, category } = classifyNeighbor(item, cy);
    const label = item.entity_name || item.content?.substring(0, 40) || id.substring(0, 12);
    const status = type === "decision" && item.status ? { status: item.status } : {};
    cyElements.push({ group: "nodes", data: { id, label, type, category, content: item.content || "", ...status } });
    const edgeType = item.link_type || "RELATES_TO";
    const [source, target] = item.direction === "incoming" ? [id, nodeId] : [nodeId, id];
    filterEls.push({ id, type, category }, { source, target, type: edgeType });
    if (cy?.edges(`[source = "${source}"][target = "${target}"][type = "${edgeType}"]`).length) continue;
    cyElements.push({
      group: "edges",
      data: { id: `${source}->${target}:${edgeType}`, source, target, label: edgeType, type: edgeType }
    });
  }
  return { cyElements, filterEls };
}
function showFetchedNeighbors(cytoscape2, filters, filterEls) {
  filters?.revealTypes?.(filterEls);
  const cy = cytoscape2.cy?.current;
  if (!cy) return;
  for (const el of filterEls) {
    const found = "source" in el ? cy.edges(`[source = "${el.source}"][target = "${el.target}"][type = "${el.type}"]`) : cy.getElementById(el.id);
    found.removeClass("dimmed");
  }
}
function placeRadially(cy, nodeId, ids) {
  const origin = cy?.getElementById(nodeId);
  if (!origin?.length) return;
  const pos = origin.position();
  const angle = 2 * Math.PI / (ids.length || 1);
  ids.forEach((nid, i) => {
    const node = cy.getElementById(nid);
    if (!node.length) return;
    const nodePos = node.position();
    if (nodePos.x !== 0 || nodePos.y !== 0) return;
    node.position({ x: pos.x + 120 * Math.cos(angle * i), y: pos.y + 120 * Math.sin(angle * i) });
  });
}
function addNeighborRows(cytoscape2, filters, nodeId, rows) {
  const { cyElements: newCyElements, filterEls } = neighborElements(nodeId, rows, cytoscape2.cy?.current);
  cytoscape2.addElements(newCyElements, { relayout: false });
  showFetchedNeighbors(cytoscape2, filters, filterEls);
  const ids = [...new Set(rows.map((n) => n.item_id).filter(Boolean))];
  placeRadially(cytoscape2.cy?.current, nodeId, ids);
  return ids;
}
function useGraphInteraction({
  cytoscape: cytoscape2,
  adapter,
  stream,
  filters,
  urlState: rawUrlState,
  enableTimeTravel = false,
  data,
  refresh,
  getShareableUrl,
  saveToUrl,
  onNodeOpen,
  manageCanvas = true,
  temporalUnavailable = false,
  onNeighborsLoaded,
  getViewToken
}) {
  const urlState = enableTimeTravel ? rawUrlState : rawUrlState ? { ...rawUrlState, asOfTime: void 0 } : rawUrlState;
  const [selectedNode, setSelectedNode] = useState18(null);
  const [connectedEdges, setConnectedEdges] = useState18([]);
  const [detailPanelOpen, setDetailPanelOpen] = useState18(false);
  const [pathMode, setPathMode] = useState18(false);
  const [pathNodes, setPathNodes] = useState18([]);
  const [pathResult, setPathResult] = useState18(null);
  const [expanding, setExpanding] = useState18(false);
  const [expandStatus, setExpandStatus] = useState18(null);
  const [snapshot, setSnapshot] = useState18(null);
  const [timeTravelError, setTimeTravelError] = useState18(null);
  const snapshotRequest = useRef15(0);
  const viewRef = useRef15(0);
  const selectedIdRef = useRef15(null);
  const noteSelection = (id) => {
    if (selectedIdRef.current !== id) viewRef.current++;
    selectedIdRef.current = id;
  };
  const hydrationGuard = useRef15(null);
  if (!hydrationGuard.current) hydrationGuard.current = createHydrationGuard();
  useEffect15(() => () => {
    snapshotRequest.current++;
    hydrationGuard.current.invalidate();
  }, [adapter]);
  const [timeTravelOpen, setTimeTravelOpen] = useState18(!!urlState?.asOfTime);
  const [asOfTime, setAsOfTime] = useState18(null);
  const [timeTravelLoading, setTimeTravelLoading] = useState18(false);
  const [layout, setLayout] = useState18(() => LAYOUT_OPTIONS.some((o) => o.id === urlState?.layout) ? urlState.layout : "cose-bilkent");
  const selectNode = useCallback11((nodeData) => {
    noteSelection(nodeData.id);
    const hydrationToken = hydrationGuard.current.begin();
    setExpandStatus(null);
    setSelectedNode(nodeData);
    setDetailPanelOpen(true);
    cytoscape2.selectNode(nodeData.id);
    setConnectedEdges(cytoscape2.getConnectedEdges(nodeData.id));
    if (needsNoteHydration(nodeData, adapter)) {
      const id = nodeData.id;
      hydrateStreamedNote(adapter, nodeData).then((result) => {
        if (selectedIdRef.current !== id || !hydrationGuard.current.isCurrent(hydrationToken)) return;
        setSelectedNode((current) => applyNoteHydration(current, id, result));
      });
    }
  }, [cytoscape2.selectNode, cytoscape2.getConnectedEdges, adapter]);
  const handleNodeClick = useCallback11((nodeData) => {
    selectNode(nodeData);
    if (pathMode) {
      if (!pathNodes.length) {
        setPathNodes([nodeData.id]);
        return;
      }
      setPathMode(false);
      setPathNodes([]);
      if (!adapter?.findPath) return;
      setPathResult({ loading: true });
      adapter.findPath(pathNodes[0], nodeData.id).then((result) => {
        if (!result?.path?.length || result?.path_found === false) {
          setPathResult({ error: "No path between these nodes" });
          return;
        }
        setPathResult(result);
        const ids = result.path.map((n) => n.item_id || n.id);
        const cy = cytoscape2.cy?.current;
        const edgeIds = [];
        for (let i = 1; cy && i < ids.length; i += 1) {
          cy.getElementById(ids[i - 1]).edgesWith(cy.getElementById(ids[i])).not(".bridge").forEach((e) => {
            edgeIds.push(e.id());
          });
        }
        cytoscape2.highlightElements(ids, edgeIds);
      }).catch(() => setPathResult({ error: "Could not find a path." }));
    }
  }, [pathMode, pathNodes, cytoscape2, adapter, selectNode]);
  const handleNodeDblClick = useCallback11((nodeData) => {
    if (typeof onNodeOpen === "function") {
      onNodeOpen(nodeData);
      return;
    }
    noteSelection(nodeData.id);
    setExpandStatus(null);
    setSelectedNode(nodeData);
    setDetailPanelOpen(true);
    cytoscape2.selectNode(nodeData.id);
    setConnectedEdges(cytoscape2.getConnectedEdges(nodeData.id));
  }, [cytoscape2, onNodeOpen]);
  const handleNodeUpdate = useCallback11((nodeId, updates) => {
    const cy = cytoscape2.cy?.current;
    if (cy) {
      const cyNode = cy.$id(nodeId);
      if (cyNode.length) {
        if (updates.label) cyNode.data("label", updates.label);
        if (updates.type) cyNode.data("type", updates.type);
        if (updates.entity_type) cyNode.data("entity_type", updates.entity_type);
      }
    }
    setSelectedNode((prev) => prev?.id === nodeId ? { ...prev, ...updates } : prev);
  }, [cytoscape2]);
  useEffect15(() => {
    cytoscape2.setOnNodeClick(handleNodeClick);
  }, [handleNodeClick, cytoscape2]);
  useEffect15(() => {
    cytoscape2.setOnNodeDblClick(handleNodeDblClick);
  }, [handleNodeDblClick, cytoscape2]);
  const handleExpand = useCallback11(async (nodeId) => {
    if (!adapter?.getNeighbors) return;
    if (historyOnly(cytoscape2, nodeId)) {
      setExpandStatus({ nodeId, message: HISTORY_ONLY_EXPAND_NOTE });
      return;
    }
    const context = snapshotRequest.current;
    const view = [viewRef.current, getViewToken?.()];
    setExpanding(true);
    setExpandStatus(null);
    try {
      const res = await adapter.getNeighbors(nodeId);
      if (context !== snapshotRequest.current) return;
      const neighbors = res?.neighbors || [];
      if (!Array.isArray(neighbors)) throw new Error("Invalid neighbor response.");
      if (neighbors.length === 0) {
        setExpandStatus({ nodeId, message: "No neighbors found." });
        return;
      }
      const ids = addNeighborRows(cytoscape2, filters, nodeId, neighbors);
      setExpandStatus({ nodeId, message: `Loaded ${neighbors.length} neighbor links.` });
      if (view[0] === viewRef.current && view[1] === getViewToken?.()) onNeighborsLoaded?.(nodeId, ids);
    } catch {
      if (context === snapshotRequest.current) {
        setExpandStatus({ nodeId, error: true, message: "Could not expand neighbors." });
      }
    } finally {
      setExpanding(false);
    }
  }, [adapter, cytoscape2, filters, onNeighborsLoaded, getViewToken]);
  const fetchNeighborRows = useCallback11(async (nodeId) => {
    if (historyOnly(cytoscape2, nodeId)) return [];
    const res = await adapter.getNeighbors(nodeId);
    const rows = res?.neighbors || [];
    if (!Array.isArray(rows)) throw new Error("Invalid neighbor response.");
    return rows;
  }, [adapter, cytoscape2]);
  const addFetchedRows = useCallback11(
    (nodeId, rows) => addNeighborRows(cytoscape2, filters, nodeId, rows),
    [cytoscape2, filters]
  );
  useEffect15(() => {
    if (!expandStatus?.error && selectedNode?.id && expandStatus?.nodeId === selectedNode.id) {
      setConnectedEdges(cytoscape2.getConnectedEdges(selectedNode.id));
    }
  }, [expandStatus, selectedNode, cytoscape2.getConnectedEdges]);
  const handleRefresh = useCallback11(() => {
    stream?.drainPending?.();
    refresh?.();
  }, [refresh, stream]);
  const handleLayoutChange = useCallback11((newLayout, options) => {
    setLayout(newLayout);
    cytoscape2.runLayout(newLayout, options);
  }, [cytoscape2]);
  const handleSearch = useCallback11((matchingIds) => {
    if (matchingIds.length > 0) {
      cytoscape2.highlightElements(matchingIds);
    } else {
      cytoscape2.clearHighlights();
    }
  }, [cytoscape2]);
  const handlePathMode = useCallback11(() => {
    setPathMode((prev) => !prev);
    setPathNodes([]);
    setPathResult(null);
    cytoscape2.clearHighlights();
  }, [cytoscape2]);
  const handleTimeTravel = useCallback11(async (isoTimestamp) => {
    const request = ++snapshotRequest.current;
    setTimeTravelError(null);
    if (!isoTimestamp) {
      setAsOfTime(null);
      setSnapshot(null);
      setTimeTravelLoading(false);
      handleRefresh();
      return;
    }
    if (temporalUnavailable || !adapter?.getTemporalSnapshot) {
      setTimeTravelError(temporalUnavailable ? "The local viewer supports only the live graph." : "Historical snapshots are unavailable.");
      return;
    }
    setTimeTravelLoading(true);
    try {
      const res = await adapter.getTemporalSnapshot(isoTimestamp);
      if (request !== snapshotRequest.current) return;
      const items = res?.state ?? res?.items ?? res?.memories;
      if (!Array.isArray(items)) throw new Error("Invalid historical snapshot.");
      const nextSnapshot = normalizeAPIResponse({ nodes: items });
      setSnapshot(nextSnapshot);
      setAsOfTime(isoTimestamp);
      if (manageCanvas) {
        cytoscape2.setElements(nextSnapshot.nodes.map(graphNodeToCyElement));
        cytoscape2.runLayout(layout);
      }
    } catch {
      if (request === snapshotRequest.current) setTimeTravelError("Could not load the historical snapshot.");
    } finally {
      if (request === snapshotRequest.current) setTimeTravelLoading(false);
    }
  }, [adapter, cytoscape2, handleRefresh, layout, manageCanvas, temporalUnavailable]);
  const handleCopyLink = useCallback11(async () => {
    const cy = cytoscape2.cy.current;
    const state = {
      layout,
      selected: selectedNode?.id || null,
      relation: !selectedNode ? cy?.edges(":selected").first().id() : null,
      filters: [...filters?.activeMemoryTypes || [], ...filters?.activeEntityTypes || []],
      zoom: cy?.zoom() || 1,
      pan: cy?.pan() || { x: 0, y: 0 },
      asOfTime
    };
    const url = getShareableUrl?.(state);
    if (!url || !navigator.clipboard?.writeText) throw new Error("Clipboard unavailable.");
    await navigator.clipboard.writeText(url);
    saveToUrl?.(state);
  }, [layout, selectedNode, filters, asOfTime, cytoscape2, getShareableUrl, saveToUrl]);
  const urlRestoredRef = useRef15(false);
  useEffect15(() => {
    if (!manageCanvas || urlRestoredRef.current) return;
    if ((data?.nodes?.length || 0) === 0 && !urlState?.asOfTime) return;
    urlRestoredRef.current = true;
    if (urlState?.asOfTime) {
      handleTimeTravel(urlState.asOfTime);
      return;
    }
    const cy = cytoscape2.cy.current;
    if (!cy || cy.nodes().length === 0) return;
    if (urlState?.zoom) cy.zoom(urlState.zoom);
    if (urlState?.pan) cy.pan(urlState.pan);
    if (urlState?.selected) {
      const node = cy.getElementById(urlState.selected);
      if (node.length) {
        handleNodeClick(node.data());
        cy.animate({ center: { eles: node }, duration: 300 });
      }
    }
  }, [data?.nodes?.length]);
  const closeDetailPanel = useCallback11(() => {
    noteSelection(null);
    setDetailPanelOpen(false);
    setSelectedNode(null);
    setConnectedEdges([]);
  }, []);
  return {
    selectedNode,
    connectedEdges,
    detailPanelOpen,
    pathMode,
    pathStart: pathNodes[0],
    pathResult,
    expanding,
    expandStatus: expandStatus?.nodeId === selectedNode?.id ? expandStatus : null,
    timeTravelOpen,
    setTimeTravelOpen,
    asOfTime,
    timeTravelLoading,
    timeTravelError,
    snapshot,
    layout,
    adapterAvailable: !!adapter,
    handleNodeClick,
    selectNode,
    handleNodeDblClick,
    handleNodeUpdate,
    handleExpand,
    fetchNeighborRows: adapter?.getNeighbors ? fetchNeighborRows : null,
    addFetchedRows,
    handleRefresh,
    handleLayoutChange,
    handleSearch,
    handlePathMode,
    handleTimeTravel,
    handleCopyLink,
    closeDetailPanel,
    setPathResult
  };
}

init_host_storage();
import { useState as useState19, useCallback as useCallback12, useRef as useRef16, useEffect as useEffect16 } from "react";

init_host_storage();
function buildAdjacency(edges, { directed = false } = {}) {
  const adj = /* @__PURE__ */ new Map();
  for (const e of edges) {
    if (!e || !e.source || !e.target) continue;
    if (!adj.has(e.source)) adj.set(e.source, []);
    adj.get(e.source).push({ id: e.target, edge: e });
    if (!directed) {
      if (!adj.has(e.target)) adj.set(e.target, []);
      adj.get(e.target).push({ id: e.source, edge: e });
    }
  }
  return adj;
}

init_host_storage();
var HOP_COLORS = ["#3b82f6", "#06b6d4", "#8b5cf6", "#22c55e"];
var HOP_DELAY_MS = 700;
var FADE_DURATION_MS = 350;
var SEED_BORDER_WIDTH = 6;
var HOP_BORDER_WIDTH = 4;
function buildReplayPlan(hopNodeSets, { seedNodeId = null } = {}) {
  const sets = Array.isArray(hopNodeSets) ? hopNodeSets : [];
  const groups = seedNodeId ? [[seedNodeId], ...sets] : sets;
  const frames = groups.map((nodeIds, hop) => {
    const isSeed = !!seedNodeId && hop === 0;
    return {
      hop,
      nodeIds: Array.isArray(nodeIds) ? nodeIds.filter((id) => typeof id === "string" && id) : [],
      color: HOP_COLORS[hop % HOP_COLORS.length],
      delayMs: hop * HOP_DELAY_MS,
      borderWidth: isSeed ? SEED_BORDER_WIDTH : HOP_BORDER_WIDTH,
      isSeed
    };
  });
  const totalMs = frames.length ? frames[frames.length - 1].delayMs + FADE_DURATION_MS : 0;
  return { frames, totalMs };
}
function planSteppedHops({ seedId, adjacency, isVisible = () => true, forced = [], maxPerHop = 50 }) {
  const hopNodeSets = [];
  const visited = /* @__PURE__ */ new Set([seedId]);
  let frontier = [seedId];
  let capped = false;
  for (let hop = 1; frontier.length; hop++) {
    const hopNodes = [];
    const reachable = /* @__PURE__ */ new Set();
    for (const fid of frontier) for (const { id } of adjacency.get(fid) || []) reachable.add(id);
    for (const id of forced[hop] || []) {
      if (visited.has(id) || !isVisible(id) || !reachable.has(id)) continue;
      visited.add(id);
      hopNodes.push(id);
    }
    let room = maxPerHop;
    for (const fid of frontier) {
      for (const { id } of adjacency.get(fid) || []) {
        if (visited.has(id)) continue;
        if (room === 0) {
          capped = true;
          continue;
        }
        visited.add(id);
        hopNodes.push(id);
        room--;
      }
    }
    if (hopNodes.length) hopNodeSets.push(hopNodes);
    frontier = hopNodes;
  }
  return { hopNodeSets, capped };
}

var REPLAY_OWNED_STYLES = "opacity border-width border-color line-color width";
var FETCH_FRONTIER_LIMIT = 10;
function dimAll(cy, keep = null) {
  const els = cy.elements();
  els.stop(true);
  els.removeStyle(REPLAY_OWNED_STYLES.replace("opacity ", ""));
  const toFade = keep ? els.filter((el) => el.isNode() ? !keep.has(el.id()) : !(keep.has(el.source().id()) && keep.has(el.target().id()))) : els;
  toFade.animate({ style: { opacity: 0.08 } }, { duration: FADE_DURATION_MS, queue: keep === null });
}
function hideFrame(cy, frame, revealed) {
  for (const nid of frame.nodeIds) {
    revealed.delete(nid);
    const node = cy.getElementById(nid);
    if (!node.length) continue;
    node.stop(true).removeStyle("border-width border-color").animate({ style: { opacity: 0.08 } }, { duration: FADE_DURATION_MS, queue: false });
    node.connectedEdges().stop(true).removeStyle("line-color width").animate({ style: { opacity: 0.08 } }, { duration: FADE_DURATION_MS, queue: false });
  }
}
function revealFrame(cy, frame, revealed, queue = false) {
  for (const nid of frame.nodeIds) revealed.add(nid);
  for (const nid of frame.nodeIds) {
    const node = cy.getElementById(nid);
    if (!node.length) continue;
    node.animate(
      { style: { opacity: 1, "border-width": frame.borderWidth, "border-color": frame.color } },
      { duration: FADE_DURATION_MS, queue }
    );
    node.connectedEdges().not(".bridge").forEach((edge) => {
      if (!revealed.has(edge.source().id()) || !revealed.has(edge.target().id())) return;
      edge.animate(
        { style: { opacity: 0.7, "line-color": frame.color, width: 2 } },
        { duration: FADE_DURATION_MS, queue }
      );
    });
  }
}
function planFromCanvas(cy, explore, reveal = null) {
  const canShow = reveal?.canShow;
  const usable = (node) => !node.hasClass("dimmed") || (canShow ? canShow(node) : false);
  const relationOk = (e) => !reveal?.edgeAllowed || reveal.edgeAllowed(e);
  const edges = [];
  cy.edges().not(".bridge").forEach((e) => {
    if (!usable(e.source()) || !usable(e.target()) || !relationOk(e)) return;
    if (e.hasClass("dimmed") && !e.source().hasClass("dimmed") && !e.target().hasClass("dimmed")) return;
    edges.push({ id: e.id(), source: e.source().id(), target: e.target().id() });
  });
  const isVisible = (id) => {
    const node = cy.getElementById(id);
    return node.length > 0 && usable(node);
  };
  const { hopNodeSets, capped } = planSteppedHops({
    seedId: explore.seedId,
    adjacency: buildAdjacency(edges),
    isVisible,
    forced: explore.forced
  });
  return { frames: buildReplayPlan(hopNodeSets, { seedNodeId: explore.seedId }).frames, capped };
}
function unhideFrames(cy, frames, reveal) {
  if (!reveal?.canShow) return;
  const ids = [];
  for (const frame of frames) {
    for (const nid of frame?.nodeIds || []) {
      const node = cy.getElementById(nid);
      if (!node.length || !node.hasClass("dimmed") || !reveal.canShow(node)) continue;
      node.removeClass("dimmed");
      ids.push(nid);
    }
  }
  if (!ids.length) return;
  for (const nid of ids) {
    cy.getElementById(nid).connectedEdges().forEach((e) => {
      if (!e.source().hasClass("dimmed") && !e.target().hasClass("dimmed") && (!reveal.edgeAllowed || reveal.edgeAllowed(e))) e.removeClass("dimmed");
    });
  }
  reveal.show(ids);
}
var frameKey = (frame) => frame ? frame.nodeIds.join("\n") : "";
var sameFrames = (a, b) => a.length === b.length && a.every((f, i) => frameKey(f) === frameKey(b[i]));
function useMultiHopReplay({ cytoscape: cytoscape2, fetchNeighbors = null, addNeighbors = null, rootRef = null, active = true, revealRef = null }) {
  const [replayState, setReplayState] = useState19("idle");
  const [replayMode, setReplayMode] = useState19(null);
  const [activeHop, setActiveHop] = useState19(-1);
  const [hopStats, setHopStats] = useState19(null);
  const [frameCount, setFrameCount] = useState19(0);
  const [step, setStep] = useState19(null);
  const stepFramesRef = useRef16([]);
  const stepRef = useRef16(null);
  const exploreRef = useRef16(null);
  const generationRef = useRef16(0);
  const activeRef = useRef16(active);
  activeRef.current = active;
  const revealedRef = useRef16(/* @__PURE__ */ new Set());
  const cancelRef = useRef16(false);
  const timersRef = useRef16([]);
  const clearTimers = useCallback12(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);
  const playPlan = useCallback12((plan, mode) => {
    const cy = cytoscape2?.cy?.current;
    if (!cy) return;
    if (!plan.frames.length) return;
    clearTimers();
    cancelRef.current = false;
    setReplayMode(mode);
    setFrameCount(plan.frames.length);
    setReplayState("playing");
    setActiveHop(0);
    dimAll(cy);
    const revealed = /* @__PURE__ */ new Set();
    const renderFrame = (frame) => {
      if (cancelRef.current) return;
      setActiveHop(frame.hop);
      revealFrame(cy, frame, revealed, true);
    };
    plan.frames.forEach((frame, idx) => {
      const isLast = idx === plan.frames.length - 1;
      const finish = () => {
        if (isLast) {
          const doneTimer = setTimeout(() => {
            if (!cancelRef.current) setReplayState("done");
          }, FADE_DURATION_MS + 200);
          timersRef.current.push(doneTimer);
        }
      };
      if (frame.delayMs === 0) {
        renderFrame(frame);
        finish();
        return;
      }
      const timer = setTimeout(() => {
        if (cancelRef.current) return;
        renderFrame(frame);
        finish();
      }, frame.delayMs);
      timersRef.current.push(timer);
    });
  }, [cytoscape2, clearTimers]);
  const applyStep = useCallback12((frames, active2, capped, redraw) => {
    const cy = cytoscape2?.cy?.current;
    const explore = exploreRef.current;
    if (!cy || !explore) return;
    stepFramesRef.current = frames;
    unhideFrames(cy, frames.slice(0, active2 + 1), revealRef?.current);
    if (redraw) {
      revealedRef.current = /* @__PURE__ */ new Set();
      dimAll(cy, new Set(frames.slice(0, active2 + 1).flatMap((f) => f.nodeIds)));
      for (let i = 0; i <= active2; i++) revealFrame(cy, frames[i], revealedRef.current);
    }
    const prev = stepRef.current;
    const total = frames.length - 1;
    const same = prev && prev.active === active2 && prev.total === total && prev.frontier === frameKey(frames[active2]);
    const next = {
      seedId: explore.seedId,
      active: active2,
      total,
      added: frames[active2].nodeIds.length,
      capped,
      frontier: frameKey(frames[active2]),
      more: same ? prev.more : active2 === total ? "idle" : null
    };
    stepRef.current = next;
    setStep(next);
    setFrameCount(frames.length);
    setActiveHop(active2);
  }, [cytoscape2]);
  const setMore = useCallback12((more) => {
    if (!stepRef.current) return;
    stepRef.current = { ...stepRef.current, more };
    setStep(stepRef.current);
  }, []);
  const startReplay = useCallback12((seedId, { toHop = 0, firstHop = null } = {}) => {
    const cy = cytoscape2?.cy?.current;
    if (!cy || !seedId || !cy.getElementById(seedId).length) return;
    generationRef.current++;
    clearTimers();
    cancelRef.current = false;
    exploreRef.current = {
      seedId,
      forced: firstHop ? [[], firstHop] : [],
      fetched: new Set(firstHop ? [seedId] : []),
      pending: /* @__PURE__ */ new Map()
    };
    stepRef.current = null;
    const { frames, capped } = planFromCanvas(cy, exploreRef.current, revealRef?.current);
    setHopStats(null);
    setReplayMode("step");
    setReplayState("stepping");
    applyStep(frames, Math.min(toHop, frames.length - 1), capped, true);
  }, [cytoscape2, clearTimers, applyStep]);
  const refreshStep = useCallback12(() => {
    const cy = cytoscape2?.cy?.current;
    const s = stepRef.current;
    const explore = exploreRef.current;
    if (!cy || !s || !explore || !cy.getElementById(explore.seedId).length) return;
    const { frames, capped } = planFromCanvas(cy, explore, revealRef?.current);
    if (capped === s.capped && sameFrames(frames, stepFramesRef.current)) return;
    applyStep(frames, Math.min(s.active, frames.length - 1), capped, true);
  }, [cytoscape2, applyStep]);
  const pendingNewIds = useCallback12(() => {
    const shown = new Set(stepFramesRef.current.flatMap((f) => f.nodeIds));
    const ids = [...exploreRef.current.pending.values()].flat().map((r) => r?.item_id);
    return ids.filter((id) => id && !shown.has(id));
  }, []);
  const probeMore = useCallback12(async () => {
    const explore = exploreRef.current;
    const s = stepRef.current;
    if (!explore || !s) return;
    if (!fetchNeighbors || !addNeighbors) {
      setMore("off");
      return;
    }
    const frontier = stepFramesRef.current[s.active].nodeIds.filter((id) => !explore.fetched.has(id));
    if (!frontier.length) {
      setMore(pendingNewIds().length ? "available" : "none");
      return;
    }
    if (frontier.length > FETCH_FRONTIER_LIMIT) {
      setMore("tooMany");
      return;
    }
    const generation = generationRef.current;
    setMore("checking");
    const settled = await Promise.allSettled(frontier.map(async (id) => [id, await fetchNeighbors(id)]));
    if (generation !== generationRef.current) return;
    let failed = 0;
    for (const res of settled) {
      if (res.status !== "fulfilled") {
        failed++;
        continue;
      }
      const [id, rows] = res.value;
      explore.fetched.add(id);
      if (rows.length) explore.pending.set(id, rows);
    }
    if (failed) console.warn(`[useMultiHopReplay] ${failed} of ${frontier.length} neighbour fetches failed`);
    const found = pendingNewIds().length > 0;
    stepRef.current = { ...stepRef.current, failed };
    setMore(failed ? found ? "partial" : "error" : found ? "available" : "none");
  }, [fetchNeighbors, addNeighbors, setMore, pendingNewIds]);
  useEffect16(() => {
    if (step?.more === "idle") probeMore();
  }, [step, probeMore]);
  const retryMore = useCallback12(() => {
    if (stepRef.current && (stepRef.current.more === "error" || stepRef.current.more === "partial")) setMore("idle");
  }, [setMore]);
  const revealFetched = useCallback12(() => {
    const cy = cytoscape2?.cy?.current;
    const explore = exploreRef.current;
    const s = stepRef.current;
    const ids = [];
    for (const [nodeId, rows] of explore.pending) ids.push(...addNeighbors(nodeId, rows));
    explore.pending.clear();
    const hop = s.active + 1;
    explore.forced[hop] = [...explore.forced[hop] || [], ...ids];
    const { frames, capped } = planFromCanvas(cy, explore, revealRef?.current);
    applyStep(frames, Math.min(hop, frames.length - 1), capped, true);
  }, [cytoscape2, addNeighbors, applyStep]);
  const nextHop = useCallback12(() => {
    const cy = cytoscape2?.cy?.current;
    const s = stepRef.current;
    if (!cy || !s) return;
    if (s.active < s.total) {
      unhideFrames(cy, [stepFramesRef.current[s.active + 1]], revealRef?.current);
      revealFrame(cy, stepFramesRef.current[s.active + 1], revealedRef.current);
      applyStep(stepFramesRef.current, s.active + 1, s.capped, false);
    } else if (s.more === "available" || s.more === "partial") {
      revealFetched();
    }
  }, [cytoscape2, applyStep, revealFetched]);
  const prevHop = useCallback12(() => {
    const s = stepRef.current;
    if (!s || s.active <= 0) return;
    const cy = cytoscape2?.cy?.current;
    if (!cy) return;
    hideFrame(cy, stepFramesRef.current[s.active], revealedRef.current);
    applyStep(stepFramesRef.current, s.active - 1, s.capped, false);
  }, [cytoscape2, applyStep]);
  const endExploration = useCallback12(() => {
    generationRef.current++;
    exploreRef.current = null;
    stepRef.current = null;
  }, []);
  const startRetrievalReplay = useCallback12((hopNodeSets) => {
    const cy = cytoscape2?.cy?.current;
    if (!cy) return;
    if (!Array.isArray(hopNodeSets) || hopNodeSets.length === 0) return;
    endExploration();
    setHopStats(null);
    playPlan(buildReplayPlan(hopNodeSets), "retrieval");
  }, [cytoscape2, playPlan, endExploration]);
  const cancelReplay = useCallback12(() => {
    endExploration();
    cancelRef.current = true;
    clearTimers();
    setReplayState("idle");
    setReplayMode(null);
    setActiveHop(-1);
    setHopStats(null);
    setFrameCount(0);
    setStep(null);
    revealedRef.current = /* @__PURE__ */ new Set();
    const cy = cytoscape2?.cy?.current;
    if (cy) {
      try {
        cy.elements().stop(true);
        cy.elements().removeStyle(REPLAY_OWNED_STYLES);
      } catch (_) {
      }
    }
  }, [cytoscape2, clearTimers, endExploration]);
  const stopReplay = useCallback12(() => {
    endExploration();
    cancelRef.current = true;
    clearTimers();
    setReplayState("idle");
    setReplayMode(null);
    setActiveHop(-1);
    setHopStats(null);
    setFrameCount(0);
    setStep(null);
    revealedRef.current = /* @__PURE__ */ new Set();
    const cy = cytoscape2?.cy?.current;
    if (cy) {
      cy.elements().stop(true);
      cy.elements().removeStyle("border-color line-color");
      cy.elements().animate(
        { style: { opacity: 1, "border-width": 2 } },
        {
          duration: FADE_DURATION_MS,
          complete: () => {
            try {
              cy.elements().removeStyle(REPLAY_OWNED_STYLES);
            } catch (_) {
            }
          }
        }
      );
    }
  }, [cytoscape2, clearTimers, endExploration]);
  const stepping = replayState === "stepping";
  useEffect16(() => {
    const cy = cytoscape2?.cy?.current;
    if (!stepping || !cy) return void 0;
    const lit = (el) => el.isNode() ? revealedRef.current.has(el.id()) : revealedRef.current.has(el.source().id()) && revealedRef.current.has(el.target().id());
    const onTap = (evt) => {
      if (evt.target !== cy && lit(evt.target)) return;
      stopReplay();
    };
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || isEditableTarget(e.target)) return;
      if (!activeRef.current) return;
      const root = rootRef?.current;
      const doc = root?.ownerDocument;
      const fromPage = !e.target || e.target === doc || e.target === doc?.body || e.target === doc?.documentElement;
      if (root && !fromPage && !root.contains(e.target)) return;
      stopReplay();
    };
    cy.on("tap", onTap);
    document.addEventListener("keydown", onKey);
    return () => {
      cy.off("tap", onTap);
      document.removeEventListener("keydown", onKey);
    };
  }, [stepping, cytoscape2, stopReplay]);
  useEffect16(() => () => {
    cancelRef.current = true;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);
  return {
    replayState,
    replayMode,
    activeHop,
    hopStats,
    frameCount,
    step,
    startReplay,
    refreshStep,
    viewGeneration: () => generationRef.current,
    fetchFrontierLimit: FETCH_FRONTIER_LIMIT,
    nextHop,
    prevHop,
    retryMore,
    showAll: stopReplay,
    startRetrievalReplay,
    stopReplay,
    cancelReplay,
    HOP_COLORS,
    HOP_DELAY_MS
  };
}

init_host_storage();
import { useState as useState20, useCallback as useCallback13, useEffect as useEffect17, useRef as useRef17 } from "react";
function encodeState(state) {
  const params = new URLSearchParams();
  if (state.layout) params.set("layout", state.layout);
  if (state.relation) params.set("relation", state.relation);
  if (state.selected) params.set("selected", state.selected);
  if (Array.isArray(state.filters)) params.set("filters", state.filters.join(","));
  if (state.zoom != null && typeof state.zoom === "number" && !isNaN(state.zoom)) {
    params.set("zoom", state.zoom.toFixed(2));
  }
  if (state.pan) params.set("pan", `${Math.round(state.pan.x)},${Math.round(state.pan.y)}`);
  if (state.asOfTime) params.set("asof", state.asOfTime);
  return params.toString();
}
function decodeState(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const state = {};
  if (params.has("layout")) state.layout = params.get("layout");
  if (params.has("relation")) state.relation = params.get("relation");
  if (params.has("selected")) state.selected = params.get("selected");
  if (params.has("filters")) state.filters = params.get("filters").split(",").filter(Boolean);
  if (params.has("zoom")) state.zoom = parseFloat(params.get("zoom"));
  if (params.has("pan")) {
    const [x, y] = params.get("pan").split(",").map(Number);
    if (!isNaN(x) && !isNaN(y)) state.pan = { x, y };
  }
  if (params.has("asof")) state.asOfTime = params.get("asof");
  return state;
}
function useUrlState(focusRequest) {
  const [initialState] = useState20(() => decodeState(window.location.hash));
  const lastHash = useRef17(window.location.hash);
  const [urlState, setUrlState] = useState20(initialState);
  useEffect17(() => {
    if (!focusRequest) return;
    window.history.replaceState(null, "", focusRequest.hash);
    lastHash.current = window.location.hash;
    setUrlState({ ...decodeState(lastHash.current), focusOnly: true });
  }, [focusRequest]);
  useEffect17(() => {
    const onPop = () => {
      if (lastHash.current === window.location.hash) return;
      const newState = decodeState(window.location.hash);
      setUrlState(newState);
      lastHash.current = window.location.hash;
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, []);
  const saveToUrl = useCallback13((state) => {
    const hash = "#" + encodeState(state);
    if (hash !== lastHash.current) {
      window.history.pushState(null, "", hash);
      lastHash.current = hash;
    }
  }, []);
  const getShareableUrl = useCallback13((state) => {
    const hash = "#" + encodeState(state);
    return `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
  }, []);
  const clearHistoricalUrl = useCallback13(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (!params.has("asof")) return;
    params.delete("asof");
    const hash = params.size ? `#${params}` : "";
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
    lastHash.current = hash;
  }, []);
  return { urlState, saveToUrl, getShareableUrl, clearHistoricalUrl };
}

init_host_storage();
var BRIDGE_EDGE_TYPE = "SHARED_DETAIL";
var BRIDGE_LIMITS = Object.freeze({
  MAX_SHARERS: 40,
  PER_NODE: 3,
  MAX_TOTAL: 400,
  MAX_LABELS: 3,
  MAX_PAIR_WORK: 2e4
});
var pairKey = (a, b) => a < b ? `${a}\0${b}` : `${b}\0${a}`;
function computeBridges(nodes, edges, shownIds, opts = {}) {
  const limits = { ...BRIDGE_LIMITS, ...opts.limits || {} };
  const shownEdge = opts.shownEdge || (() => true);
  const byId = /* @__PURE__ */ new Map();
  for (const n of nodes || []) if (n && n.id) byId.set(n.id, n);
  const isShownMemory = (id) => shownIds.has(id) && byId.get(id)?.category !== "entity";
  const isHiddenEntity = (id) => !shownIds.has(id) && byId.get(id)?.category === "entity";
  const sharers = /* @__PURE__ */ new Map();
  const direct = /* @__PURE__ */ new Set();
  const addSharer = (entityId, memId) => {
    if (!sharers.has(entityId)) sharers.set(entityId, /* @__PURE__ */ new Set());
    sharers.get(entityId).add(memId);
  };
  for (const e of edges || []) {
    const { source, target } = e;
    if (!source || !target || source === target) continue;
    if (shownIds.has(source) && shownIds.has(target) && shownEdge(e)) direct.add(pairKey(source, target));
    if (isHiddenEntity(source) && isShownMemory(target)) addSharer(source, target);
    else if (isHiddenEntity(target) && isShownMemory(source)) addSharer(target, source);
  }
  const order = [];
  for (const [entityId, mems] of sharers) {
    if (mems.size >= 2 && mems.size <= limits.MAX_SHARERS) order.push([entityId, mems.size]);
  }
  order.sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  const pairs = /* @__PURE__ */ new Map();
  let work = 0;
  let cut = null;
  for (const [entityId, size] of order) {
    if (work + size * (size - 1) / 2 > limits.MAX_PAIR_WORK) {
      cut = "work";
      break;
    }
    const list = [...sharers.get(entityId)].sort();
    const label = byId.get(entityId)?.label || entityId;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        work += 1;
        const key2 = pairKey(list[i], list[j]);
        if (direct.has(key2)) continue;
        let p = pairs.get(key2);
        if (!p) {
          p = { a: list[i], b: list[j], via: [], rarest: size };
          pairs.set(key2, p);
        }
        p.via.push(label);
      }
    }
  }
  const ranked = [...pairs.values()].sort((x, y) => y.via.length - x.via.length || x.rarest - y.rarest || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0) || (x.b < y.b ? -1 : 1));
  const perNode = /* @__PURE__ */ new Map();
  const out = [];
  for (const p of ranked) {
    if ((perNode.get(p.a) || 0) >= limits.PER_NODE || (perNode.get(p.b) || 0) >= limits.PER_NODE) continue;
    if (out.length >= limits.MAX_TOTAL) {
      cut = cut || "total";
      break;
    }
    perNode.set(p.a, (perNode.get(p.a) || 0) + 1);
    perNode.set(p.b, (perNode.get(p.b) || 0) + 1);
    out.push({ id: `bridge:${pairKey(p.a, p.b).replace("\0", "|")}`, source: p.a, target: p.b, via: p.via, shared: p.via.length });
  }
  return { links: out, cut, work };
}
function bridgeLabel(via, max = BRIDGE_LIMITS.MAX_LABELS) {
  const list = via || [];
  const head = list.slice(0, max).join(", ");
  return list.length > max ? `Both mention ${head} +${list.length - max}` : `Both mention ${head}`;
}
function bridgeToCyElement(bridge) {
  return {
    group: "edges",
    data: {
      id: bridge.id,
      source: bridge.source,
      target: bridge.target,
      type: BRIDGE_EDGE_TYPE,
      bridge: true,
      via: bridge.via,
      bridgeLabel: bridgeLabel(bridge.via),
      weight: Math.min(2, 0.4 + 0.2 * bridge.shared)
    },
    classes: "bridge"
  };
}

init_host_storage();
var realNode = (n) => !n.data("_isPulse") && !n.hasClass("lod-cluster");
var realEdge = (e) => !e.data("_isPulse");
function drawnCounts(cy) {
  if (!cy || typeof cy.destroyed === "function" && cy.destroyed()) return null;
  let shown = 0;
  let total = 0;
  cy.nodes().forEach((n) => {
    if (!realNode(n)) return;
    total += 1;
    if (!n.hasClass("dimmed")) shown += 1;
  });
  let links = 0;
  let bridges = 0;
  cy.edges().forEach((e) => {
    if (!realEdge(e) || e.hasClass("dimmed")) return;
    if (e.source().hasClass("dimmed") || e.target().hasClass("dimmed")) return;
    links += 1;
    if (e.hasClass("bridge")) bridges += 1;
  });
  return { shown, hidden: total - shown, links, bridges };
}

import { Fragment as Fragment4, jsx as jsx14, jsxs as jsxs14 } from "react/jsx-runtime";
function GraphExplorer({ enableDecisionEffects = false, decisionEffects, decisionEffectsActions, decisionEffectsLoading = false, ...props }) {
  if (enableDecisionEffects) {
    if (decisionEffectsLoading) return /* @__PURE__ */ jsx14("p", { role: "status", children: "Loading decision effects…" });
    if (!props.data || !decisionEffects) return /* @__PURE__ */ jsx14("p", { role: "status", children: "Decision effects unavailable." });
    return /* @__PURE__ */ jsx14(
      DecisionEffects,
      {
        theme: props.theme,
        mode: props.mode,
        data: props.data,
        effects: decisionEffects,
        actions: decisionEffectsActions,
        className: props.className
      },
      JSON.stringify([props.workspaceId, decisionEffects.focus, decisionEffects.phase, decisionEffects.today, decisionEffects.revision])
    );
  }
  return /* @__PURE__ */ jsx14(WorkspaceGraph, { ...props });
}
function WorkspaceGraph({
  adapter,
  data: externalData,
  readOnlyReason,
  annotations,
  wsToken,
  sseBaseUrl,
  sseToken,
  auth,
  workspaceId,
  replayRunId,
  clock = null,
  toolbarRightActions,
  hopGroups = null,
  autoReplayKey = null,
  showOriginLegend = true,
  hideSelectionToolbar = false,
  enableTimeTravel = false,
  showPlaybackBar = false,
  enableEntityEditing = false,
  enableGrounding = false,
  enableDecisionTools = false,
  presentation = false,
  renderDecisionAction,
  enableSvgExport = false,
  className = "",
  onNodeOpen,
  theme = null,
  mode = "dark",
  refreshSignal,
  focusRequest,
  active: attached = true,
  documentVisible = true,
  keepView = false,
  extractedDetails = "hidden"
}) {
  const controlledReason = !adapter && readOnlyReason;
  const { daemon, capabilities, error: capabilityError } = useDaemonCapabilities(adapter);
  const active = attached && documentVisible;
  const internalData = useGraphData(adapter || null, { refreshSignal, active: attached });
  const externalNodes = externalData?.nodes || [];
  const externalEdges = externalData?.edges || [];
  const hasExternal = externalNodes.length > 0 || externalEdges.length > 0;
  const { nodes, edges, loading, error, stats, refresh, incrementStats } = useMemo5(() => {
    if (adapter) {
      const _refresh = internalData.refresh;
      const _incrementStats = internalData.incrementStats;
      const _error = internalData.error;
      if (hasExternal) {
        const seenNodeIds = /* @__PURE__ */ new Set();
        const mergedNodes = [];
        for (const n of [...externalNodes, ...internalData.nodes || []]) {
          if (!seenNodeIds.has(n.id)) {
            seenNodeIds.add(n.id);
            mergedNodes.push(n);
          }
        }
        const seenEdgeIds = /* @__PURE__ */ new Set();
        const mergedEdges = [];
        for (const e of [...externalEdges, ...internalData.edges || []]) {
          if (!seenEdgeIds.has(e.id)) {
            seenEdgeIds.add(e.id);
            mergedEdges.push(e);
          }
        }
        return {
          nodes: mergedNodes,
          edges: mergedEdges,
          loading: false,
          error: _error,
          stats: { nodes: mergedNodes.length, edges: mergedEdges.length, types: internalData.stats?.types || {} },
          refresh: _refresh,
          incrementStats: _incrementStats
        };
      }
      return {
        nodes: internalData.nodes,
        edges: internalData.edges,
        loading: internalData.loading,
        error: _error,
        stats: internalData.stats,
        refresh: _refresh,
        incrementStats: _incrementStats
      };
    }
    const _nodes = externalNodes;
    const _edges = externalEdges;
    return {
      nodes: _nodes,
      edges: _edges,
      loading: false,
      error: null,
      stats: { nodes: _nodes.length, edges: _edges.length, types: {} },
      refresh: () => {
      },
      incrementStats: () => {
      }
    };
  }, [
    adapter,
    hasExternal,
    externalNodes,
    externalEdges,
    internalData.nodes,
    internalData.edges,
    internalData.loading,
    internalData.error,
    internalData.stats,
    internalData.refresh,
    internalData.incrementStats
  ]);
  const [filterSnapshot, setFilterSnapshot] = useState21(null);
  const filters = useGraphFilters(filterSnapshot?.nodes ?? nodes, filterSnapshot?.edges ?? edges, workspaceId, { extractedDefault: extractedDetails });
  const typeCounts = useMemo5(() => {
    const counts = {};
    const add = (t) => {
      if (t) counts[t] = (counts[t] || 0) + 1;
    };
    const nodeIds = new Set((nodes || []).map((node) => {
      add(node.type);
      return node.id;
    }));
    for (const [id, { type }] of filters.streamedNodeMap) if (!nodeIds.has(id)) add(type);
    const edgeKeys = new Set((edges || []).map((edge) => {
      add(edge.type);
      return `${edge.source}->${edge.target}:${edge.type}`;
    }));
    for (const [key2, type] of filters.streamedEdgeMap) if (!edgeKeys.has(key2)) add(type);
    return counts;
  }, [nodes, edges, filters.streamedNodeMap, filters.streamedEdgeMap]);
  const containerRef = useRef18(null);
  const rootRef = useRef18(null);
  const cytoscape2 = useCytoscape(containerRef, { theme, mode, keepView });
  useLayoutEffect2(() => {
    const cy = cytoscape2.cy.current;
    if (active || !cy) return;
    cy.startBatch();
    return () => {
      if (!cy.destroyed()) cy.endBatch();
    };
  }, [active, cytoscape2.cy, cytoscape2.ready]);
  const { urlState, saveToUrl, getShareableUrl, clearHistoricalUrl } = useUrlState(focusRequest);
  const restoredView = useRef18(null);
  const [contradictionOverlay, setContradictionOverlay] = useState21(false);
  const [filterPanelOpen, setFilterPanelOpen] = useState21(true);
  const [originLegendOpen, setOriginLegendOpen] = useState21(false);
  const [isFullscreen, setIsFullscreen] = useState21(false);
  useEffect18(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);
  const handleToggleFullscreen = useCallback14(() => {
    if (!document.fullscreenElement) {
      rootRef.current?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, []);
  const [currentStage, setCurrentStage] = useState21(null);
  const stageDismissRef = useRef18(null);
  const handleStageChange = useCallback14(({ stage, durationMs }) => {
    if (!stage) return;
    setCurrentStage({ name: stage, durationMs: durationMs ?? null });
    if (stageDismissRef.current) clearTimeout(stageDismissRef.current);
    stageDismissRef.current = setTimeout(() => setCurrentStage(null), 2e3);
  }, []);
  const dripFeedRef = useRef18(null);
  const streamRef = useRef18(null);
  const [replayNotAvailable, setReplayNotAvailable] = useState21(false);
  const effectiveSseBase = sseBaseUrl || "";
  const effectiveSseToken = sseToken || wsToken;
  const sseEnabled = !!(auth || sseBaseUrl || sseToken || replayRunId || clock);
  const historicalRef = useRef18(false);
  const stream = useGraphStream({
    sseBaseUrl: effectiveSseBase,
    token: effectiveSseToken,
    auth,
    workspaceId,
    enabled: active && sseEnabled,
    runId: replayRunId,
    clock,
    onElementAdded: (el) => {
      if (historicalRef.current) return;
      if (clock) {
        const cy = cytoscape2.cy?.current;
        if (!cy) return;
        try {
          const cyEl = "source" in el ? graphEdgeToCyElement(el) : graphNodeToCyElement(el);
          const existing = cy.getElementById(cyEl.data.id);
          if (existing.length) existing.data(cyEl.data);
          else cy.add(cyEl);
        } catch (_) {
        }
        return;
      }
      dripFeedRef.current?.enqueue(el);
    },
    onElementRemoved: ({ nodeIds = [], edgeIds = [], edges: edges2 = [] }) => {
      if (historicalRef.current) return;
      const cy = cytoscape2.cy?.current;
      dripFeedRef.current?.removeElements?.({ nodeIds, edgeIds, edges: edges2 });
      if (!cy) return;
      if (nodeIds.length) {
        cytoscape2.removeNodes(nodeIds);
      }
      if (!edgeIds.length && !edges2.length) return;
      cy.batch(() => {
        edgeIds.forEach((id) => {
          const edge = cy.getElementById(id);
          if (edge.length) edge.remove();
        });
        edges2.forEach(({ edgeId, sourceId, targetId, edgeType }) => {
          if (edgeId) {
            const edge = cy.getElementById(edgeId);
            if (edge.length) edge.remove();
            return;
          }
          if (!sourceId && !targetId && !edgeType) return;
          cy.edges().filter((edge) => {
            if (sourceId && edge.source().id() !== sourceId) return false;
            if (targetId && edge.target().id() !== targetId) return false;
            if (edgeType && edge.data("type") !== edgeType && edge.data("edge_type") !== edgeType) return false;
            return true;
          }).remove();
        });
      });
    },
    onSearchHighlight: (ids) => {
      if (!historicalRef.current) cytoscape2.highlightElements(ids);
    },
    onGroundingFlash: (nodeId) => {
      if (historicalRef.current) return;
      const cy = cytoscape2.cy?.current;
      if (!cy) return;
      const node = cy.getElementById(nodeId);
      if (node && node.length) {
        node.addClass("grounding-flash");
        setTimeout(() => node.removeClass("grounding-flash"), 2500);
      }
    },
    onPipelineProgress: handleStageChange,
    onGraphCleared: () => {
      if (historicalRef.current) {
        refresh();
        return;
      }
      dripFeedRef.current?.resetDrip();
      streamRef.current?.clearOperations();
      if (clock) {
        try {
          cytoscape2.cy?.current?.elements()?.remove();
        } catch (_) {
        }
        return;
      }
      refresh();
    },
    onReconnect: () => {
      internalData.refreshIfStale();
    },
    onReplayNotFound: (idbRecording) => {
      if (idbRecording) {
        if (!historicalRef.current) dripFeedRef.current?.replayRecording(idbRecording);
      } else {
        setReplayNotAvailable(true);
      }
    }
  });
  streamRef.current = stream;
  const multiHopRef = useRef18(null);
  const interaction = useGraphInteraction({
    cytoscape: cytoscape2,
    adapter,
    stream,
    filters,
    urlState,
    enableTimeTravel,
    data: { nodes, edges },
    refresh,
    getShareableUrl,
    saveToUrl,
    onNodeOpen,
    manageCanvas: false,
    temporalUnavailable: daemon,
    onNeighborsLoaded: (id, ids) => multiHopRef.current?.startReplay(id, { toHop: 1, firstHop: ids }),
    getViewToken: () => multiHopRef.current?.viewGeneration()
  });
  const { snapshot, asOfTime, handleTimeTravel } = interaction;
  const bridgeResult = useMemo5(() => {
    if (snapshot || filters.extractedHiddenCount === 0) return { links: [], cut: null };
    const activeEdges = filters.activeEdgeTypes;
    return computeBridges(nodes, edges, filters.visibleNodeIds, {
      shownEdge: (e) => !activeEdges || activeEdges.has(e.type || e.label)
    });
  }, [snapshot, nodes, edges, filters.visibleNodeIds, filters.activeEdgeTypes, filters.extractedHiddenCount]);
  const bridges = bridgeResult.links;
  const [drawn, setDrawn] = useState21(null);
  const drawnRaf = useRef18(0);
  const scheduleDrawnCount = useCallback14(() => {
    if (drawnRaf.current) return;
    const run = () => {
      drawnRaf.current = 0;
      setDrawn(drawnCounts(cytoscape2.cy.current));
    };
    drawnRaf.current = typeof requestAnimationFrame === "function" ? requestAnimationFrame(run) : setTimeout(run, 0);
  }, [cytoscape2.cy]);
  useEffect18(() => {
    const cy = cytoscape2.cy.current;
    if (!cytoscape2.ready || !cy) return void 0;
    cy.on("add remove class", scheduleDrawnCount);
    scheduleDrawnCount();
    return () => {
      cy.removeListener("add remove class", scheduleDrawnCount);
    };
  }, [cytoscape2.ready, cytoscape2.cy, scheduleDrawnCount]);
  const viewCounts = useMemo5(() => {
    if (snapshot || !drawn) return null;
    return { ...drawn, bridgeCut: drawn.bridges > 0 ? bridgeResult.cut : null, bridgeMax: BRIDGE_LIMITS.MAX_TOTAL };
  }, [snapshot, drawn, bridgeResult.cut]);
  historicalRef.current = !!snapshot;
  const temporalHandler = useRef18(handleTimeTravel);
  temporalHandler.current = handleTimeTravel;
  const lastTimeHash = useRef18(null);
  useEffect18(() => {
    if (urlState.focusOnly) return;
    if (urlState.asOfTime && enableTimeTravel) {
      interaction.setTimeTravelOpen(!!adapter?.getTemporalSnapshot && !daemon);
      temporalHandler.current(urlState.asOfTime);
    } else if (lastTimeHash.current) {
      interaction.setTimeTravelOpen(false);
      temporalHandler.current(null);
    }
    lastTimeHash.current = urlState;
  }, [urlState, daemon, adapter?.getTemporalSnapshot, interaction.setTimeTravelOpen]);
  const hopRevealRef = useRef18(null);
  hopRevealRef.current = filters.showExtracted ? null : {
    canShow: (node) => node.data("category") === "entity",
    edgeAllowed: (edge) => filters.isRelationTypeActive(edge.data("type")),
    show: (ids) => filters.revealNodes("pick", ids)
  };
  const multiHop = useMultiHopReplay({
    cytoscape: cytoscape2,
    revealRef: hopRevealRef,
    fetchNeighbors: !snapshot ? interaction.fetchNeighborRows : null,
    addNeighbors: interaction.addFetchedRows,
    rootRef,
    active
  });
  multiHopRef.current = multiHop;
  const hopGroupsRef = useRef18(hopGroups);
  hopGroupsRef.current = hopGroups;
  const hasHopGroups = Array.isArray(hopGroups) && hopGroups.length > 0;
  const { startRetrievalReplay, cancelReplay } = multiHop;
  const replayHopGroups = useCallback14(() => {
    const groups = hopGroupsRef.current;
    if (!Array.isArray(groups) || groups.length === 0) return;
    startRetrievalReplay(groups);
  }, [startRetrievalReplay]);
  useEffect18(() => {
    cancelReplay();
  }, [nodes, edges]);
  useEffect18(() => {
    if (autoReplayKey == null || snapshot) return;
    if (!cytoscape2.ready) return;
    if (!hasHopGroups) return;
    if (!nodes.length) return;
    const timer = setTimeout(replayHopGroups, 250);
    return () => clearTimeout(timer);
  }, [snapshot, autoReplayKey, cytoscape2.ready, hasHopGroups, nodes.length]);
  useEffect18(() => {
    cytoscape2.setOnNodeClick(interaction.handleNodeClick);
    cytoscape2.setOnNodeDblClick(interaction.handleNodeDblClick);
  }, [cytoscape2, interaction.handleNodeClick, interaction.handleNodeDblClick]);
  const dripFeed = useDripFeed({
    cytoscape: cytoscape2,
    filters,
    incrementStats,
    layout: interaction.layout,
    keepView,
    stream,
    onGroundingFlash: (nodeId) => {
      if (historicalRef.current) return;
      const cy = cytoscape2.cy?.current;
      if (!cy) return;
      const node = cy.getElementById(nodeId);
      if (node?.length) {
        node.addClass("grounded");
        node.data("grounded", true);
        node.addClass("grounding-flash");
        setTimeout(() => node.removeClass("grounding-flash"), 2500);
      }
    },
    onStageChange: handleStageChange
  });
  dripFeedRef.current = dripFeed;
  useEffect18(() => {
    if (!active) dripFeed.resetDrip();
  }, [active, dripFeed.resetDrip]);
  const mergedData = useRef18(null);
  const wasHistorical = useRef18(false);
  const snapshotInCanvas = useRef18(null);
  useEffect18(() => {
    if (!active || !cytoscape2.ready) return;
    const pendingView = restoredView.current !== urlState && Object.keys(urlState).length > 0;
    if (snapshot) {
      if (snapshotInCanvas.current !== snapshot) {
        dripFeed.resetDrip();
        multiHop.stopReplay();
        stream.drainPending();
        interaction.closeDetailPanel();
        setFilterSnapshot(snapshot);
        cytoscape2.setElements(snapshot.nodes.map(graphNodeToCyElement));
        if (!pendingView) cytoscape2.runLayout(interaction.layout);
        snapshotInCanvas.current = snapshot;
      }
      wasHistorical.current = true;
      return;
    }
    if (wasHistorical.current) {
      mergedData.current = null;
      wasHistorical.current = false;
      snapshotInCanvas.current = null;
      setFilterSnapshot(null);
      interaction.closeDetailPanel();
      cytoscape2.setElements([]);
    }
    if (nodes.length > 0 || edges.length > 0) {
      if (keepView && mergedData.current?.nodes === nodes && mergedData.current?.edges === edges && cytoscape2.cy.current?.nodes().length) return;
      mergedData.current = { nodes, edges };
      const cyElements = [
        ...nodes.map(graphNodeToCyElement),
        ...edges.map(graphEdgeToCyElement)
      ];
      const { isInitial } = cytoscape2.mergeElements(cyElements);
      if (isInitial && !pendingView) cytoscape2.runLayout(interaction.layout);
      const pending = stream.drainPending();
      if (pending.length > 0) {
        const pendingCyEls = pending.map(
          (el) => "source" in el ? graphEdgeToCyElement(el) : graphNodeToCyElement(el)
        );
        cytoscape2.addElements(pendingCyEls);
      }
      const retryTimer = setTimeout(() => {
        const cy = cytoscape2.cy.current;
        if (cy && cy.nodes().length === 0 && nodes.length > 0) {
          cytoscape2.mergeElements(cyElements);
          cytoscape2.runLayout(interaction.layout);
        }
      }, 300);
      return () => clearTimeout(retryTimer);
    } else if (!loading) {
      cytoscape2.setElements([]);
    }
  }, [nodes, edges, cytoscape2.ready, loading, snapshot, active]);
  useEffect18(() => {
    if (!active || !cytoscape2.ready) return;
    cytoscape2.setBridgeLinks(bridges.map(bridgeToCyElement));
    scheduleDrawnCount();
  }, [bridges, cytoscape2.ready, active]);
  const lastShowExtracted = useRef18(filters.showExtracted);
  useEffect18(() => {
    if (lastShowExtracted.current === filters.showExtracted) return;
    lastShowExtracted.current = filters.showExtracted;
    if (!active || !cytoscape2.ready || snapshot) return;
    const raf = requestAnimationFrame(() => cytoscape2.runLayout(interaction.layout));
    return () => cancelAnimationFrame(raf);
  }, [filters.showExtracted]);
  useEffect18(() => {
    if (filterSnapshot !== snapshot) return;
    cytoscape2.applyFilter(filters.visibleNodeIds, filters.activeEdgeTypes, filters.cascadeEdgeFilter);
    scheduleDrawnCount();
    multiHop.refreshStep();
  }, [filters.visibleNodeIds, filters.activeEdgeTypes, filters.cascadeEdgeFilter, cytoscape2.ready, filterSnapshot, snapshot]);
  useEffect18(() => {
    const cy = cytoscape2.cy.current;
    if (!cytoscape2.ready || !cy || !contradictionOverlay) return;
    const selector = `edge[type="${DECISION_CONFLICT_EDGE_TYPE}"]`;
    const highlight = () => {
      cy.nodes().removeClass(DECISION_CONTRADICTION_CLASS);
      cy.edges(selector).connectedNodes().addClass(DECISION_CONTRADICTION_CLASS);
    };
    highlight();
    cy.on("add remove data", "edge", highlight);
    return () => {
      cy.off("add remove data", "edge", highlight);
      cy.nodes().removeClass(DECISION_CONTRADICTION_CLASS);
    };
  }, [cytoscape2.ready, cytoscape2.cy, contradictionOverlay]);
  useEffect18(() => {
    if (!cytoscape2.ready) return;
    if (annotations) {
      cytoscape2.applyAnnotations(annotations);
    } else {
      cytoscape2.clearAnnotations();
    }
  }, [annotations, cytoscape2.ready, nodes, edges]);
  const [pendingDelete, setPendingDelete] = useState21(null);
  const [deleteFailure, setDeleteFailure] = useState21(null);
  const deletingRef = useRef18(false);
  const deleteNodes = useCallback14(async (ids) => {
    if (!ids || ids.length === 0 || deletingRef.current) return { deleted: [], failed: [] };
    deletingRef.current = true;
    try {
      const cy = cytoscape2.cy.current;
      const results = await Promise.allSettled(
        ids.map(async (id) => {
          if (!adapter) throw new Error("no adapter to delete with");
          const category = cy?.getElementById(id)?.data("category");
          if (daemon && (category !== "memory" || capabilities?.delete !== true)) {
            throw new Error("The daemon does not support deleting this node.");
          }
          if (category === "memory") {
            await adapter.deleteNode(id);
          } else {
            await adapter.deleteEntityNode(id);
          }
        })
      );
      const deleted = [];
      const failed = [];
      results.forEach((r, i) => {
        if (r.status === "fulfilled") deleted.push(ids[i]);
        else {
          failed.push(ids[i]);
          console.warn(`[GraphExplorer] delete failed for ${ids[i]}; node kept in graph:`, r.reason);
        }
      });
      if (deleted.length > 0) cytoscape2.removeNodes(deleted);
      setDeleteFailure(failed.length > 0 ? { failed: failed.length, total: ids.length } : null);
      return { deleted, failed };
    } finally {
      deletingRef.current = false;
    }
  }, [adapter, cytoscape2, daemon, capabilities]);
  const requestDelete = useCallback14(() => {
    const ids = [...cytoscape2.selectedNodeIds];
    if (ids.length === 0) return;
    if (!adapter) {
      console.warn("[GraphExplorer] delete requested with no adapter; nothing was deleted and the nodes were kept.");
      setDeleteFailure({ message: "This graph is read-only: there is no adapter to delete with." });
      return;
    }
    const cy = cytoscape2.cy.current;
    let memories = 0;
    for (const id of ids) {
      if (cy?.getElementById(id)?.data("category") === "memory") memories += 1;
    }
    setDeleteFailure(null);
    setPendingDelete({ ids, message: describeDeletion({ memories, entities: ids.length - memories }) });
  }, [adapter, cytoscape2]);
  const closePendingDelete = useCallback14(() => {
    setPendingDelete(null);
    rootRef.current?.focus({ preventScroll: true });
  }, []);
  const confirmPendingDelete = useCallback14(async () => {
    const ids = pendingDelete?.ids;
    setPendingDelete(null);
    rootRef.current?.focus({ preventScroll: true });
    if (ids) await deleteNodes(ids);
  }, [pendingDelete, deleteNodes]);
  const handleDeleteNode = useCallback14(async (id) => {
    const { failed } = await deleteNodes([id]);
    if (failed.length === 0) interaction.closeDetailPanel?.();
  }, [deleteNodes, interaction]);
  const handleRootKeyDown = useCallback14((e) => {
    const action = classifyGraphKey(e, rootRef.current, document.activeElement);
    if (action === "delete") {
      if (hideSelectionToolbar || snapshot) return;
      e.preventDefault();
      requestDelete();
    } else if (action === "select-all") {
      e.preventDefault();
      cytoscape2.selectAll();
    }
  }, [requestDelete, cytoscape2, hideSelectionToolbar, snapshot]);
  const handleRootMouseDown = useCallback14((e) => {
    const t = e.target;
    if (isEditableTarget(t)) return;
    const own = t.closest?.('button, a, [role="button"], [tabindex]');
    if (own && own !== rootRef.current) return;
    rootRef.current?.focus({ preventScroll: true });
  }, []);
  const handleOperationClick = useCallback14((op) => {
    const cy = cytoscape2.cy.current;
    if (!cy || historicalRef.current) return;
    if (op.category === "node_added" || op.category === "edge_added" || op.category === "graph_cleared") {
      dripFeed.dripTimersRef.current.forEach(clearTimeout);
      dripFeed.dripTimersRef.current = [];
      if (op.category === "graph_cleared") {
        const cyElements = [
          ...nodes.map(graphNodeToCyElement),
          ...edges.map(graphEdgeToCyElement)
        ];
        cytoscape2.setElements(cyElements);
      } else {
        const streamState = stream.getStateUpTo(op.id);
        if (streamState) {
          const baseCyEls = [
            ...nodes.map(graphNodeToCyElement),
            ...edges.map(graphEdgeToCyElement)
          ];
          const baseIds = new Set(baseCyEls.map((e) => e.data.id));
          const newCyEls = [
            ...streamState.nodes.map(graphNodeToCyElement),
            ...streamState.edges.map(graphEdgeToCyElement)
          ].filter((e) => !baseIds.has(e.data.id));
          cytoscape2.setElements([...baseCyEls, ...newCyEls]);
        }
      }
      cytoscape2.runLayout(interaction.layout);
      stream.pause();
    }
    const ids = [];
    if (op.nodeId) ids.push(op.nodeId);
    if (op.matchIds?.length) ids.push(...op.matchIds);
    if (ids.length === 0) return;
    setTimeout(() => {
      cytoscape2.highlightElements(ids);
      const primary = cy.getElementById(ids[0]);
      if (primary.length) {
        interaction.handleNodeClick(primary.data());
        cy.animate({ center: { eles: primary }, duration: 300 });
      }
    }, 50);
  }, [cytoscape2, nodes, edges, stream, interaction, dripFeed]);
  const { highlightElements: cyHighlight, clearHighlights: cyClearHighlights } = cytoscape2;
  const handleDecisionChainHighlight = useCallback14((ids) => {
    if (ids && ids.length) cyHighlight(ids);
    else cyClearHighlights();
  }, [cyHighlight, cyClearHighlights]);
  const legendAvailable = showOriginLegend !== false && nodes.some((n) => n.origin && n.origin !== "unknown");
  const placeBesideShown = useCallback14((ids) => {
    const cy = cytoscape2.cy.current;
    if (!cy) return;
    for (const id of ids) {
      const node = cy.getElementById(id);
      if (!node.length || !node.hasClass("dimmed")) continue;
      const anchor = node.connectedEdges().not(".bridge").connectedNodes().not(node).not(".dimmed").first();
      if (!anchor.length) continue;
      const p = anchor.position();
      const angle = Math.random() * Math.PI * 2;
      node.position({ x: p.x + 70 * Math.cos(angle), y: p.y + 70 * Math.sin(angle) });
    }
  }, [cytoscape2.cy]);
  const baseShown = filters.shownWithoutSearch || filters.visibleNodeIds;
  const hiddenOf = useCallback14((ids) => (ids || []).filter((id) => !baseShown.has(id)), [baseShown]);
  const { handleSearch: interactionSearch } = interaction;
  const { revealNodes } = filters;
  const handleSearch = useCallback14((ids) => {
    const hidden = hiddenOf(ids);
    placeBesideShown(hidden);
    revealNodes("search", hidden);
    interactionSearch(ids);
  }, [hiddenOf, placeBesideShown, revealNodes, interactionSearch]);
  useEffect18(() => {
    const path = interaction.pathResult?.path;
    if (!path?.length) return;
    const hidden = hiddenOf(path.map((n) => n.item_id || n.id));
    if (!hidden.length) return;
    placeBesideShown(hidden);
    revealNodes("pick", hidden);
  }, [interaction.pathResult]);
  const handleSearchNodeSelect = useCallback14((id) => {
    const cy = cytoscape2.cy.current;
    if (hiddenOf([id]).length) {
      placeBesideShown([id]);
      revealNodes("pick", [id]);
    }
    if (cy) {
      const node = cy.getElementById(id);
      if (node.length) {
        interaction.handleNodeClick(node.data());
        cy.animate({ center: { eles: node }, duration: 300 });
      }
    }
  }, [cytoscape2, interaction, hiddenOf, placeBesideShown, revealNodes]);
  const { focusStatus, handleDecisionSelect } = useExplorerFocus({
    adapter,
    daemon,
    snapshot,
    asOfTime,
    loading,
    urlState,
    cytoscape: cytoscape2,
    filters,
    interaction,
    historicalRef,
    restoredView
  });
  const highlightDecisionChain = useCallback14((ids) => {
    const cy = cytoscape2.cy.current;
    if (!ids) {
      cytoscape2.clearHighlights();
      return;
    }
    const chainIds = new Set(ids);
    const chainTypes = /* @__PURE__ */ new Set(["SUPERSEDES", "DERIVED_FROM", "CAUSED_BY", "CAUSES", "INFLUENCES", "PRODUCED"]);
    const edgeIds = cy?.edges().filter((edge) => chainIds.has(edge.source().id()) && chainIds.has(edge.target().id()) && chainTypes.has(edge.data("type"))).map((edge) => edge.id());
    cytoscape2.highlightElements(ids, edgeIds);
  }, [cytoscape2.cy, cytoscape2.clearHighlights, cytoscape2.highlightElements]);
  const changeTime = (timestamp) => {
    if (!timestamp) clearHistoricalUrl();
    handleTimeTravel(timestamp);
  };
  const closeTimeTravel = () => {
    interaction.setTimeTravelOpen(false);
    changeTime(null);
  };
  const capabilityStatus = capabilityError ? "Could not check daemon capabilities." : "Checking daemon capabilities…";
  let deleteUnavailable = null;
  if (daemon && interaction.selectedNode?.category !== "memory") {
    deleteUnavailable = "The local viewer cannot delete entities.";
  } else if (daemon && capabilities?.delete !== true) {
    deleteUnavailable = capabilities?.delete === false ? "Memory deletion is unavailable through this daemon." : capabilityStatus;
  }
  const decisionUnavailable = daemon && capabilities?.decisions !== true ? capabilities?.decisions === false ? "Unavailable through this daemon" : capabilityStatus : null;
  if (error && nodes.length === 0 && !snapshot) {
    return /* @__PURE__ */ jsx14("div", { className: `flex items-center justify-center bg-background dark:bg-slate-900 ${className || "h-screen"}`, children: /* @__PURE__ */ jsxs14("div", { className: "text-center max-w-md", children: [
      /* @__PURE__ */ jsx14("div", { className: "text-red-700 dark:text-red-400 text-4xl mb-4", children: "!" }),
      /* @__PURE__ */ jsx14("p", { className: "text-red-700 dark:text-red-300 font-medium mb-2", children: "Failed to load graph" }),
      /* @__PURE__ */ jsx14("p", { className: "text-muted-foreground dark:text-slate-400 text-sm mb-4", children: error }),
      /* @__PURE__ */ jsx14(
        "button",
        {
          onClick: interaction.handleRefresh,
          className: "bg-muted dark:bg-slate-700 hover:bg-accent dark:hover:bg-slate-600 text-foreground dark:text-white px-4 py-2 rounded-lg transition-colors",
          children: "Retry"
        }
      )
    ] }) });
  }
  if (replayNotAvailable) {
    return /* @__PURE__ */ jsx14("div", { className: `flex items-center justify-center bg-background dark:bg-slate-900 ${className || "h-screen"}`, children: /* @__PURE__ */ jsxs14("div", { className: "text-center max-w-md", children: [
      /* @__PURE__ */ jsx14("div", { className: "text-muted-foreground dark:text-slate-400 text-4xl mb-4", children: "⌛" }),
      /* @__PURE__ */ jsx14("p", { className: "text-foreground dark:text-slate-200 font-medium mb-2", children: "Recording not available" }),
      /* @__PURE__ */ jsxs14("p", { className: "text-muted-foreground dark:text-slate-400 text-sm mb-4", children: [
        "This replay link has expired. The stream window for run ",
        /* @__PURE__ */ jsx14("code", { className: "text-foreground dark:text-slate-300", children: replayRunId }),
        " is no longer available on the server, and no local recording was found."
      ] })
    ] }) });
  }
  return /* @__PURE__ */ jsxs14(
    "div",
    {
      ref: rootRef,
      "data-graph-explorer": "",
      tabIndex: 0,
      onKeyDown: handleRootKeyDown,
      onMouseDown: handleRootMouseDown,
      className: `flex min-w-0 flex-col bg-background dark:bg-slate-900 overflow-hidden outline-none ${className || "h-full w-full"}`,
      children: [
        adapter && internalData.degraded && !loading && /* @__PURE__ */ jsxs14("div", { role: "status", className: "absolute top-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-1 text-xs rounded bg-amber-100 dark:bg-amber-900/90 text-amber-800 dark:text-amber-100 border border-amber-300 dark:border-amber-700", children: [
          /* @__PURE__ */ jsx14("span", { children: internalData.degraded }),
          /* @__PURE__ */ jsx14("button", { type: "button", onClick: refresh, className: "underline font-medium", children: "Retry" })
        ] }),
        stream.error && /* @__PURE__ */ jsxs14("div", { role: "alert", className: "px-4 py-2 text-sm text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-950", children: [
          "Event stream unavailable: ",
          stream.error
        ] }),
        loading && /* @__PURE__ */ jsx14("div", { className: "absolute inset-0 z-50 flex items-center justify-center bg-background/80 dark:bg-slate-900/80 pointer-events-none", children: /* @__PURE__ */ jsxs14("div", { className: "text-center", children: [
          /* @__PURE__ */ jsx14("div", { className: "animate-spin rounded-full h-12 w-12 border-b-2 border-blue-300 dark:border-blue-500 mx-auto mb-4" }),
          /* @__PURE__ */ jsx14("p", { className: "text-muted-foreground dark:text-slate-400", children: "Loading knowledge graph..." })
        ] }) }),
        controlledReason && /* @__PURE__ */ jsx14("p", { className: "px-4 py-1 text-xs", children: controlledReason }),
        /* @__PURE__ */ jsx14(
          Toolbar,
          {
            contradictionOverlay,
            onToggleContradictionOverlay: setContradictionOverlay,
            readOnlyReason: controlledReason,
            layout: interaction.layout,
            onLayoutChange: interaction.handleLayoutChange,
            onZoomIn: cytoscape2.zoomIn,
            onZoomOut: cytoscape2.zoomOut,
            onFitToScreen: cytoscape2.fitToScreen,
            onRefresh: adapter && !snapshot ? interaction.handleRefresh : void 0,
            onToggleFilters: () => setFilterPanelOpen((p) => !p),
            onPathMode: !daemon && !snapshot && adapter?.findPath ? interaction.handlePathMode : void 0,
            pathUnavailable: daemon,
            pathMode: interaction.pathMode,
            selectionMode: cytoscape2.selectionMode,
            onSelectionModeChange: cytoscape2.setSelectionMode,
            stats: snapshot ? { nodes: snapshot.nodes.length, edges: snapshot.edges.length } : stats,
            viewCounts,
            showExtracted: filters.showExtracted,
            onShowExtractedChange: !snapshot && (filters.availableTypes.entityTypes.length > 0 || filters.showExtracted !== (extractedDetails === "shown")) ? filters.setShowExtracted : void 0,
            cy: cytoscape2.cy,
            onCopyLink: interaction.handleCopyLink,
            timeUnavailable: enableTimeTravel && daemon,
            timeTravelEnabled: enableTimeTravel,
            onToggleTimeTravelSlider: enableTimeTravel && !daemon && adapter?.getTemporalSnapshot ? () => {
              if (interaction.timeTravelOpen) closeTimeTravel();
              else interaction.setTimeTravelOpen(true);
            } : void 0,
            timeTravelActive: interaction.timeTravelOpen || !!interaction.asOfTime,
            autoFit: cytoscape2.autoFit,
            onAutoFitChange: cytoscape2.setAutoFit,
            isFullscreen,
            onToggleFullscreen: handleToggleFullscreen,
            rightActions: toolbarRightActions,
            originLegendVisible: legendAvailable && originLegendOpen,
            onToggleOriginLegend: legendAvailable ? () => setOriginLegendOpen((p) => !p) : void 0,
            svgExportEnabled: enableSvgExport
          }
        ),
        /* @__PURE__ */ jsxs14("div", { className: "flex-1 flex overflow-hidden relative", children: [
          filterPanelOpen && /* @__PURE__ */ jsx14(
            FilterPanel,
            {
              filters,
              onClose: () => setFilterPanelOpen(false),
              typeCounts,
              searchBar: /* @__PURE__ */ jsx14(
                SearchBar,
                {
                  nodes: snapshot?.nodes ?? nodes,
                  onSearch: handleSearch,
                  onNodeSelect: handleSearchNodeSelect
                }
              )
            }
          ),
          /* @__PURE__ */ jsx14(
            CytoscapeCanvas,
            {
              setContainerRef: cytoscape2.setContainerRef,
              children: /* @__PURE__ */ jsx14(OriginLegend, { visible: legendAvailable && originLegendOpen })
            }
          ),
          interaction.detailPanelOpen && interaction.selectedNode && /* @__PURE__ */ jsx14("div", { className: "absolute right-0 top-0 bottom-0 z-30", children: /* @__PURE__ */ jsx14(
            DetailPanel,
            {
              rippleCanvas: !daemon && !snapshot ? cytoscape2.cy.current : null,
              node: interaction.selectedNode,
              edges: interaction.connectedEdges,
              onClose: interaction.closeDetailPanel,
              onExpand: !snapshot && adapter?.getNeighbors ? interaction.handleExpand : void 0,
              expandStatus: interaction.expandStatus,
              expanding: interaction.expanding,
              onHopReplay: !snapshot ? (nodeId) => multiHop.startReplay(nodeId) : void 0,
              hopReplayState: multiHop.replayState,
              onNodeUpdate: interaction.handleNodeUpdate,
              onDelete: !snapshot && adapter && !deleteUnavailable ? handleDeleteNode : void 0,
              readOnlyReason: controlledReason,
              deleteUnavailable: !snapshot ? deleteUnavailable : null,
              daemon,
              decisionUnavailable,
              adapter: !snapshot ? adapter : null,
              onSelectId: handleDecisionSelect,
              onDecisionChainHighlight: highlightDecisionChain,
              enableEntityEditing,
              enableGrounding,
              enableDecisionTools,
              presentation,
              renderDecisionAction: !snapshot ? renderDecisionAction : void 0
            },
            JSON.stringify([workspaceId, interaction.selectedNode.id])
          ) })
        ] }),
        enableTimeTravel && interaction.timeTravelOpen && /* @__PURE__ */ jsx14(
          TimeTravelSlider,
          {
            onTimeChange: changeTime,
            onClose: closeTimeTravel,
            asOfTime,
            loading: interaction.timeTravelLoading,
            error: interaction.timeTravelError,
            empty: !!snapshot && snapshot.nodes.length === 0
          }
        ),
        !interaction.timeTravelOpen && interaction.timeTravelError && /* @__PURE__ */ jsx14("p", { role: "alert", className: "absolute bottom-16 left-1/2 -translate-x-1/2 z-50 bg-card px-3 py-2 text-xs", children: interaction.timeTravelError }),
        focusStatus && /* @__PURE__ */ jsx14("p", { role: focusStatus.error ? "alert" : "status", className: "absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-card px-3 py-2 text-xs", children: focusStatus.message }),
        /* @__PURE__ */ jsx14(HopStepper, { multiHop }),
        multiHop.replayState !== "idle" && multiHop.replayState !== "stepping" && /* @__PURE__ */ jsxs14("div", { className: "absolute top-16 left-1/2 -translate-x-1/2 bg-cyan-100 dark:bg-cyan-900/90 border border-cyan-300 dark:border-cyan-600 text-cyan-700 dark:text-cyan-200 px-4 py-2 rounded-lg text-sm z-50 flex items-center gap-3", children: [
          multiHop.replayState === "playing" && /* @__PURE__ */ jsx14("div", { className: "w-3 h-3 border-2 border-cyan-300 dark:border-cyan-400 border-t-transparent rounded-full animate-spin" }),
          /* @__PURE__ */ jsx14("div", { className: "flex items-center gap-2", children: Array.from({ length: multiHop.frameCount }, (_, i) => /* @__PURE__ */ jsxs14(
            "div",
            {
              className: "flex items-center gap-1",
              style: { opacity: i <= multiHop.activeHop ? 1 : 0.3 },
              children: [
                /* @__PURE__ */ jsx14(
                  "div",
                  {
                    className: "w-2.5 h-2.5 rounded-full",
                    style: { backgroundColor: multiHop.HOP_COLORS[i % multiHop.HOP_COLORS.length] }
                  }
                ),
                /* @__PURE__ */ jsx14("span", { className: "text-xs", children: `hop ${i}` })
              ]
            },
            i
          )) }),
          multiHop.replayState === "done" && /* @__PURE__ */ jsxs14(Fragment4, { children: [
            multiHop.replayMode === "retrieval" && hasHopGroups && /* @__PURE__ */ jsx14(
              "button",
              {
                onClick: replayHopGroups,
                className: "ml-2 text-xs text-cyan-700 dark:text-cyan-400 hover:text-foreground dark:hover:text-white underline",
                children: "Replay"
              }
            ),
            /* @__PURE__ */ jsx14(
              "button",
              {
                onClick: multiHop.stopReplay,
                className: "ml-2 text-xs text-cyan-700 dark:text-cyan-400 hover:text-foreground dark:hover:text-white underline",
                children: "Reset"
              }
            )
          ] })
        ] }),
        enableTimeTravel && interaction.timeTravelLoading && /* @__PURE__ */ jsxs14("div", { className: "absolute top-16 left-1/2 -translate-x-1/2 bg-purple-100 dark:bg-purple-900/90 border border-purple-300 dark:border-purple-600 text-purple-700 dark:text-purple-200 px-4 py-2 rounded-lg text-sm z-50 flex items-center gap-2", children: [
          /* @__PURE__ */ jsx14("div", { className: "w-3 h-3 border-2 border-purple-300 dark:border-purple-400 border-t-transparent rounded-full animate-spin" }),
          "Loading temporal snapshot..."
        ] }),
        enableTimeTravel && interaction.asOfTime && !interaction.timeTravelLoading && /* @__PURE__ */ jsxs14("div", { className: "absolute top-16 right-4 bg-purple-100 dark:bg-purple-900/80 border border-purple-300 dark:border-purple-600 text-purple-700 dark:text-purple-200 px-3 py-1.5 rounded-lg text-xs z-50", children: [
          "Viewing: ",
          new Date(interaction.asOfTime).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
        ] }),
        currentStage && /* @__PURE__ */ jsxs14("div", { className: "absolute bottom-16 left-4 z-50 bg-background/90 dark:bg-slate-900/90 border border-yellow-300 dark:border-yellow-700/60 text-yellow-700 dark:text-yellow-300 px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 pointer-events-none", children: [
          /* @__PURE__ */ jsx14("span", { className: "w-1.5 h-1.5 bg-yellow-400 rounded-full animate-pulse flex-shrink-0" }),
          currentStage.name.replace(/_/g, " "),
          currentStage.durationMs != null && /* @__PURE__ */ jsxs14("span", { className: "text-yellow-600 ml-0.5", children: [
            currentStage.durationMs,
            "ms"
          ] })
        ] }),
        showPlaybackBar && dripFeed.isReplaying && /* @__PURE__ */ jsxs14("div", { className: "absolute bottom-16 left-1/2 -translate-x-1/2 z-50 bg-cyan-100 dark:bg-cyan-900/90 border border-cyan-300 dark:border-cyan-700 text-cyan-700 dark:text-cyan-200 px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-2", children: [
          /* @__PURE__ */ jsx14("div", { className: "w-2 h-2 bg-cyan-400 rounded-full animate-pulse" }),
          "Replaying recording...",
          /* @__PURE__ */ jsx14(
            "button",
            {
              onClick: () => {
                dripFeed.dripTimersRef.current.forEach(clearTimeout);
                dripFeed.dripTimersRef.current = [];
                dripFeed.setIsReplaying(false);
              },
              className: "ml-2 text-cyan-700 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-200",
              children: "Stop"
            }
          )
        ] }),
        !hideSelectionToolbar && !snapshot && adapter && cytoscape2.selectedNodeIds.size > 0 && /* @__PURE__ */ jsxs14("div", { className: "absolute bottom-16 right-4 z-50 flex items-center gap-2 bg-card dark:bg-slate-800 border border-input dark:border-slate-600 rounded-lg px-3 py-1.5 shadow-lg", children: [
          /* @__PURE__ */ jsxs14("span", { className: "text-foreground dark:text-slate-300 text-xs", children: [
            cytoscape2.selectedNodeIds.size,
            " selected"
          ] }),
          /* @__PURE__ */ jsx14("div", { className: "w-px h-4 bg-accent dark:bg-slate-600" }),
          /* @__PURE__ */ jsx14(
            "button",
            {
              type: "button",
              onClick: () => cytoscape2.setMoveMode(!cytoscape2.moveMode),
              className: `text-xs font-medium transition-colors ${cytoscape2.moveMode ? "text-blue-700 dark:text-blue-400" : "text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-200"}`,
              title: "Drag to move selected nodes as a group",
              children: "Move"
            }
          ),
          /* @__PURE__ */ jsx14(
            "button",
            {
              type: "button",
              onClick: cytoscape2.isolateSelected,
              className: "text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-200 text-xs font-medium transition-colors",
              title: "Show only selected nodes, hide everything else",
              children: "Isolate"
            }
          ),
          /* @__PURE__ */ jsx14(
            "button",
            {
              type: "button",
              onClick: requestDelete,
              className: "text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 text-xs font-medium transition-colors",
              children: "Delete"
            }
          ),
          /* @__PURE__ */ jsx14(
            "button",
            {
              type: "button",
              onClick: () => {
                cytoscape2.setMoveMode(false);
                cytoscape2.cy.current?.elements().unselect();
              },
              className: "text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-300 text-xs transition-colors",
              children: "✕"
            }
          )
        ] }),
        pendingDelete && /* @__PURE__ */ jsxs14(
          "div",
          {
            role: "alertdialog",
            "aria-modal": "false",
            "aria-label": "Confirm delete",
            "data-testid": "graph-delete-confirm-dialog",
            onKeyDown: (e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                closePendingDelete();
              }
            },
            className: "absolute bottom-28 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-card dark:bg-slate-800 border border-red-300 dark:border-red-700 text-foreground dark:text-slate-200 px-4 py-2 rounded-lg text-sm shadow-lg",
            children: [
              /* @__PURE__ */ jsx14("span", { children: pendingDelete.message }),
              /* @__PURE__ */ jsx14(
                "button",
                {
                  type: "button",
                  "data-testid": "graph-delete-confirm",
                  onClick: confirmPendingDelete,
                  className: "text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-medium",
                  children: "Delete"
                }
              ),
              /* @__PURE__ */ jsx14(
                "button",
                {
                  type: "button",
                  "data-testid": "graph-delete-cancel",
                  autoFocus: true,
                  onClick: closePendingDelete,
                  className: "text-muted-foreground dark:text-slate-400 hover:text-foreground dark:hover:text-slate-200",
                  children: "Cancel"
                }
              )
            ]
          }
        ),
        deleteFailure && /* @__PURE__ */ jsxs14("div", { role: "alert", "data-testid": "graph-delete-failure", className: "absolute bottom-28 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-red-100 dark:bg-red-950 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-200 px-4 py-2 rounded-lg text-sm shadow-lg", children: [
          /* @__PURE__ */ jsx14("span", { children: deleteFailure.message || `Could not delete ${deleteFailure.failed} of ${deleteFailure.total} ${deleteFailure.total === 1 ? "item" : "items"}. ${deleteFailure.failed === 1 ? "It is" : "They are"} still in the graph.` }),
          /* @__PURE__ */ jsx14("button", { type: "button", onClick: () => setDeleteFailure(null), className: "text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-200 underline", children: "Dismiss" })
        ] }),
        cytoscape2.isolated && /* @__PURE__ */ jsxs14("div", { className: "absolute bottom-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-indigo-100 dark:bg-indigo-900/90 border border-indigo-300 dark:border-indigo-600 text-indigo-700 dark:text-indigo-200 px-4 py-1.5 rounded-lg text-xs font-medium", children: [
          "Isolated view",
          /* @__PURE__ */ jsx14(
            "button",
            {
              onClick: cytoscape2.clearIsolation,
              className: "ml-1 text-indigo-700 dark:text-indigo-300 hover:text-indigo-700 dark:hover:text-indigo-200 underline",
              children: "Show all"
            }
          )
        ] }),
        showPlaybackBar && !snapshot && sseEnabled && stream.status === "connected" && /* @__PURE__ */ jsx14(
          OperationsBar,
          {
            status: stream.status,
            operations: stream.operations,
            opsPerSecond: stream.opsPerSecond,
            isPaused: stream.isPaused,
            onPause: stream.pause,
            onResume: stream.resume,
            dripInterval: dripFeed.dripInterval,
            onDripIntervalChange: dripFeed.setDripInterval,
            onOperationClick: handleOperationClick,
            replayControl: /* @__PURE__ */ jsx14(
              ReplayButton,
              {
                onReplay: dripFeed.replayRecording,
                disabled: dripFeed.isReplaying,
                floating: false
              }
            )
          }
        ),
        interaction.pathMode && /* @__PURE__ */ jsxs14("div", { className: "absolute top-16 left-1/2 -translate-x-1/2 bg-amber-100 dark:bg-amber-900/90 border border-amber-300 dark:border-amber-600 text-amber-700 dark:text-amber-200 px-4 py-2 rounded-lg text-sm z-50", children: [
          interaction.pathStart ? "Click the END node" : "Click the START node",
          /* @__PURE__ */ jsx14("button", { onClick: interaction.handlePathMode, className: "ml-3 text-amber-700 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 underline", children: "Cancel" })
        ] }),
        cytoscape2.selectionMode && /* @__PURE__ */ jsxs14("div", { className: "absolute top-16 left-1/2 -translate-x-1/2 bg-blue-100 dark:bg-blue-900/90 border border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-200 px-4 py-2 rounded-lg text-sm z-50", children: [
          "Selection mode — click or drag to select nodes, then Delete to remove",
          /* @__PURE__ */ jsx14("button", { onClick: () => cytoscape2.setSelectionMode(false), className: "ml-3 text-blue-700 dark:text-blue-300 hover:text-blue-700 dark:hover:text-blue-200 underline", children: "Exit" })
        ] }),
        interaction.pathResult?.loading && /* @__PURE__ */ jsx14("p", { role: "status", className: "absolute top-16 left-1/2 z-50 bg-card px-3 py-2 text-xs", children: "Finding path…" }),
        interaction.pathResult?.error && /* @__PURE__ */ jsxs14("div", { className: "absolute top-16 left-1/2 -translate-x-1/2 bg-red-100 dark:bg-red-900/90 border border-red-300 dark:border-red-600 text-red-700 dark:text-red-200 px-4 py-2 rounded-lg text-sm z-50", children: [
          interaction.pathResult.error,
          /* @__PURE__ */ jsx14("button", { onClick: () => interaction.setPathResult(null), className: "ml-3 text-red-700 dark:text-red-300 hover:text-red-700 dark:hover:text-red-200 underline", children: "Dismiss" })
        ] })
      ]
    }
  );
}

init_host_storage();
function createSDKAdapter(client) {
  const decisionMethod = (name) => async (...args) => {
    if (typeof client.decisions?.[name] !== "function") throw new Error(`Decision SDK method ${name} unavailable`);
    return client.decisions[name](...args);
  };
  return {
    getFullGraph: (limit) => client.graph.getFullGraph(limit),
    getEdgesBulk: (nodeIds) => client.graph.getEdgesBulk(nodeIds),
    getGroundingStatus: (id) => client.graph.getGroundingStatus(id),
    updateEntityNode: (id, updates) => client.graph.updateEntityNode(id, updates),
    removeGrounding: (id) => client.graph.removeGrounding(id),
    createOntologyPattern: (name, type, confidence = 1) => client.ontology.createPattern({ name, entityType: type, confidence }),
    deleteOntologyPattern: (name, type) => client.ontology.deletePattern(name, type),
    getTemporalSnapshot: (ts, limit = 2e3) => client.temporal.timeTravel(ts, { limit }),
    searchMemories: (query, topK = 20) => client.memories.search(query, { topK, enableHybrid: true }),
    ask: (question, { limit = 5, reasoning = true } = {}) => {
      if (client.memories?.ask) return client.memories.ask(question, { limit, reasoning });
      const body = { question, limit };
      if (reasoning !== true) body.reasoning = reasoning;
      return (client.http || client._http || client).post?.("/memory/ask", body);
    },
    getMemory: (id) => client.memories.get(id),
    getLinks: (id) => client.graph.getLinks(id),
    getNeighbors: (id) => client.graph.getNeighbors(id),
    findPath: (startId, endId, maxHops = 5) => client.graph.findShortestPath(startId, endId, maxHops),
    listMemories: (limit = 2e3, offset = 0) => client.memories.list({ limit, offset }),
    deleteNode: (id) => client.memories.delete(id),
    deleteEntityNode: (id) => client.graph.deleteEntityNode(id),
    listActiveDecisions: (params = {}) => client.decisions?.list ? client.decisions.list(params) : (client.http || client._http || client).get?.("/memory/decisions", { params }),
    getDecision: (id) => client.decisions?.get ? client.decisions.get(id) : (client.http || client._http || client).get?.(`/memory/decisions/${encodeURIComponent(id)}`),
    getDecisionMap: ({ limit } = {}, opts = {}) => {
      if (typeof client.decisions?.getDecisionMap === "function") return client.decisions.getDecisionMap({ limit }, opts);
      const base = client._api || client.http || client._http;
      if (typeof base?.get !== "function") throw new Error("Decision SDK method getDecisionMap unavailable");
      return base.get(`/memory/decisions/effects/map${limit == null ? "" : `?limit=${encodeURIComponent(limit)}`}`, opts);
    },
    getDecisionEffects: decisionMethod("getDecisionEffects"),
    previewDecisionEffects: decisionMethod("previewDecisionEffects"),
    commitDecisionEffects: decisionMethod("commitDecisionEffects"),
    addDecisionDependsOn: decisionMethod("addDecisionDependsOn"),
    confirmDecisionDependsOn: decisionMethod("confirmDecisionDependsOn"),
    removeDecisionDependsOn: decisionMethod("removeDecisionDependsOn"),
    getDecisionProvenance: (id) => client.decisions?.getProvenance ? client.decisions.getProvenance(id) : (client.http || client._http || client).get?.(`/memory/decisions/${encodeURIComponent(id)}/provenance`),
    getDecisionCausalChain: (id, opts = {}) => client.decisions?.getCausalChain ? client.decisions.getCausalChain(id, opts) : (client.http || client._http || client).get?.(`/memory/decisions/${encodeURIComponent(id)}/causal-chain`, { params: opts }),
    findDecisionConflicts: (id) => client.decisions?.findConflicts ? client.decisions.findConflicts(id) : (client.http || client._http || client).post?.(`/memory/decisions/${encodeURIComponent(id)}/conflicts`),
    getAuthToken: () => client.auth.tokenManager.getAccessToken()
  };
}

init_host_storage();
export {
  GraphExplorer,
  createSDKAdapter,
  setGraphStorage
};
