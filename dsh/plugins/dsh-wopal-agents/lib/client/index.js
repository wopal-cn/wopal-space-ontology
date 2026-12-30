window.__ModuleLoader__.load({ id: "@wopal/dsh-wopal-agents", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react3 = require("react");

// src/shared/contract.ts
var PLUGIN_ENTRY_ID = "wopal-agents";
var EXPERIMENTAL_WARNING_ZH = "\u5B9E\u9A8C\u529F\u80FD\uFF1A\u53EF\u80FD\u521B\u5EFA Wopal \u5B50\u4F1A\u8BDD\uFF0C\u4E0D\u9075\u5FAA Fae/Rook \u89D2\u8272\u88C5\u914D\u53CA\u666E\u901A\u59D4\u6D3E\u6DF1\u5EA6\u9650\u5236";
var RESTRICTED_ROLES = ["fae", "rook"];
var HIDDEN_MAIN_SESSION_PRESETS = new Set(RESTRICTED_ROLES);
var FORBIDDEN_RESTRICTED_TOOLS = /* @__PURE__ */ new Set([
  "run_code",
  "subagent",
  "subagent_fae",
  "subagent_rook",
  "subagent_fork",
  "subagent_codex",
  "subagent_claude_code",
  "wopal_agents",
  "workflow",
  "ralph",
  "wait_agent",
  "interrupt_agent",
  "plugin_manager",
  "install_bundle",
  "remove_bundle",
  "update_bundle",
  "enable_bundle",
  "disable_bundle",
  "set_config",
  "reset_config"
]);
var MCP_LOADER_PATTERN = /^mcp__.*__load_tools$/;
function isForbiddenRestrictedTool(name2) {
  if (FORBIDDEN_RESTRICTED_TOOLS.has(name2)) return true;
  if (MCP_LOADER_PATTERN.test(name2)) return true;
  if (name2.startsWith("subagent_")) return true;
  if (name2.startsWith("plugin_")) return true;
  if (name2.includes("*")) return true;
  return false;
}
function validateExactToolList(value, field) {
  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array of exact tool names`);
  }
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new Error(`${field} entries must be non-empty strings`);
    }
    const trimmed = item.trim();
    if (!trimmed || trimmed !== item) {
      throw new Error(`${field} entries must be exact non-empty strings without surrounding whitespace`);
    }
    if (trimmed.includes("*") || trimmed.includes("?")) {
      throw new Error(`${field} does not allow wildcards: "${trimmed}"`);
    }
    if (isForbiddenRestrictedTool(trimmed)) {
      throw new Error(`${field} cannot include forbidden tool "${trimmed}"`);
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}
function validateExactSkillList(value, field) {
  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array of exact skill names`);
  }
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new Error(`${field} entries must be non-empty strings`);
    }
    const trimmed = item.trim();
    if (!trimmed || trimmed !== item) {
      throw new Error(`${field} entries must be exact non-empty strings without surrounding whitespace`);
    }
    if (trimmed.includes("*") || trimmed.includes("?")) {
      throw new Error(`${field} does not allow wildcards: "${trimmed}"`);
    }
    if (trimmed.includes("/") || trimmed.includes("\\") || trimmed === "." || trimmed === ".." || trimmed.startsWith("~")) {
      throw new Error(`${field} does not allow paths: "${trimmed}"`);
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}
var DEFAULT_PRESET_SETTINGS_NS = "agent-preset-registry";

// src/client/WopalAgentsSection.tsx
var import_react = require("react");

// src/client/preset-filter.ts
var BUILT_IN_IDS = /* @__PURE__ */ new Set(["standard", "chat", "ptc", "minimal", "cordis"]);
function isBuiltInPresetLike(preset) {
  return preset.name === void 0 && BUILT_IN_IDS.has(preset.id);
}
function requiresCodingTools(preset) {
  return isBuiltInPresetLike(preset) && (preset.id === "ptc" || preset.id === "minimal");
}
function filterSelectablePresets(presets, options) {
  return presets.filter((preset) => {
    if (HIDDEN_MAIN_SESSION_PRESETS.has(preset.id)) return false;
    if (!options.includeBroken && preset.broken !== void 0) return false;
    if (!options.codingToolsEnabled && requiresCodingTools(preset)) return false;
    return true;
  });
}
function resolveWopalAgentsApiUrl(subpath) {
  const normalized = subpath.startsWith("/") ? subpath : `/${subpath}`;
  if (typeof window !== "undefined" && window.location) {
    const pathname = window.location.pathname;
    const dshIdx = pathname.indexOf("/dsh");
    if (dshIdx >= 0) {
      return `${pathname.slice(0, dshIdx + 4)}/api/wopal-agents${normalized}`;
    }
  }
  return `/api/wopal-agents${normalized}`;
}

// src/client/settings-options.ts
function modelGroups(catalog, query) {
  const q = query.trim().toLowerCase();
  return (catalog?.groups ?? []).map((group) => ({
    ...group,
    models: group.models.filter((model) => `${group.id} ${group.name} ${model.id} ${model.name}`.toLowerCase().includes(q))
  })).filter((group) => group.models.length > 0).sort((a, b) => Number(b.id === "wopal") - Number(a.id === "wopal"));
}
function selectModelRoute(provider, model, current, withEffort) {
  const route = { provider, model: model.id };
  if (!withEffort) return route;
  const efforts = model.reasoning?.efforts ?? [];
  const valid = (effort2) => effort2 !== void 0 && efforts.some((e) => e.id === effort2);
  const previous = current?.provider === provider && current.model === model.id ? current.reasoningEffort : void 0;
  const effort = valid(previous) ? previous : model.reasoning?.defaultEffort;
  return valid(effort) ? { ...route, reasoningEffort: effort } : route;
}
function capabilityChoices(entries, selected, kind) {
  const byName = new Map(entries.filter((e) => e.kind === kind).map((e) => [e.name, e]));
  for (const name2 of selected) {
    if (!byName.has(name2)) byName.set(name2, { kind, name: name2, source: "", available: false, scope: "restricted-default" });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
    const checked = selected.includes(entry.name);
    let allowed = entry.available && entry.scope !== "forbidden" && entry.scope !== "orchestrator-only";
    try {
      if (kind === "tool") validateExactToolList([entry.name], "tools");
      else validateExactSkillList([entry.name], "skills");
    } catch {
      allowed = false;
    }
    return { ...entry, selected: checked, canToggle: checked || allowed };
  });
}

// src/client/WopalAgentsSection.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var CONFIG_FIELD_META = [
  { name: "faeTools", label: "\u5DE5\u5177", kind: "string-array", scopeNote: "\u4EC5\u5F71\u54CD\u65B0\u5EFA Fae \u4F1A\u8BDD" },
  { name: "rookTools", label: "\u5DE5\u5177", kind: "string-array", scopeNote: "\u4EC5\u5F71\u54CD\u65B0\u5EFA Rook \u4F1A\u8BDD" },
  { name: "faeSkills", label: "\u6280\u80FD", kind: "string-array", scopeNote: "\u4EC5\u5F71\u54CD\u65B0\u5EFA Fae \u4F1A\u8BDD" },
  { name: "rookSkills", label: "\u6280\u80FD", kind: "string-array", scopeNote: "\u4EC5\u5F71\u54CD\u65B0\u5EFA Rook \u4F1A\u8BDD" },
  { name: "wopalModel", label: "Wopal \u9ED8\u8BA4\u6A21\u578B", kind: "model-route", scopeNote: "\u65B0\u4F1A\u8BDD\u672A\u624B\u52A8\u9009\u6A21\u65F6\u751F\u6548" },
  { name: "faeModel", label: "Fae \u9ED8\u8BA4\u6A21\u578B", kind: "model-route", scopeNote: "\u65B0\u59D4\u6D3E\u672A\u6307\u5B9A\u6A21\u578B\u65F6\u751F\u6548" },
  { name: "rookModel", label: "Rook \u9ED8\u8BA4\u6A21\u578B", kind: "model-route", scopeNote: "\u65B0\u59D4\u6D3E\u672A\u6307\u5B9A\u6A21\u578B\u65F6\u751F\u6548" },
  { name: "compactionModel", label: "\u538B\u7F29\u6458\u8981\u6A21\u578B", kind: "compaction-model", scopeNote: "\u65B0 Wopal \u4F1A\u8BDD\u751F\u6548" },
  { name: "ralphEnabled", label: "Ralph \u5FAA\u73AF", kind: "boolean", scopeNote: "\u4EC5 Wopal \xB7 \u65B0\u4F1A\u8BDD\u751F\u6548" },
  { name: "workflowEnabled", label: "Workflow \u59D4\u6D3E", kind: "boolean", scopeNote: "\u4EC5 Wopal \xB7 \u65B0\u4F1A\u8BDD\u751F\u6548" }
];
var line = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" };
var muted = { color: "var(--dsw-alias-label-secondary, inherit)", opacity: 0.8, fontSize: 12, lineHeight: 1.5 };
var edge = "1px solid rgba(128,128,128,.26)";
var input = { width: "100%", boxSizing: "border-box", color: "inherit", background: "var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08))", border: edge, borderRadius: 6, padding: "7px 9px", font: "inherit" };
var button = { ...input, width: "auto", cursor: "pointer", whiteSpace: "nowrap" };
var panel = { border: edge, borderRadius: 8, padding: 12, display: "grid", gap: 12 };
var summary = { cursor: "pointer", padding: "6px 0", overflowWrap: "anywhere" };
var warning = { border: edge, borderRadius: 6, padding: 10, lineHeight: 1.5, overflowWrap: "anywhere" };
function ResetButton({ meta, snapshot, disabled, reset }) {
  if (!snapshot.overriddenFields.includes(meta.name)) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: button, disabled, onClick: () => void reset(meta.name), children: "\u6062\u590D\u9ED8\u8BA4" });
}
function FieldHeading({ meta, snapshot, disabled, reset }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: line, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: meta.label }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: muted, children: [
        meta.scopeNote,
        " \xB7 ",
        snapshot.overriddenFields.includes(meta.name) ? "\u81EA\u5B9A\u4E49" : "\u7EE7\u627F\u9ED8\u8BA4"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ResetButton, { ...{ meta, snapshot, disabled, reset } })
  ] });
}
function inheritedLabel(field) {
  if (field === "compactionModel") return "\u6CBF\u7528\u4F1A\u8BDD\u6458\u8981\u8DEF\u7531";
  if (field === "wopalModel") return "\u6CBF\u7528 DSH \u9ED8\u8BA4\u6A21\u578B";
  return "\u6CBF\u7528\u5B50 Agent \u9ED8\u8BA4\u8DEF\u7531";
}
function ModelRoutePicker({ meta, snapshot, catalog, catalogLoading, disabled, save, reset }) {
  const [query, setQuery] = (0, import_react.useState)("");
  const details = (0, import_react.useRef)(null);
  const current = snapshot.effective[meta.name];
  const group = catalog?.groups.find((g) => g.id === current?.provider);
  const selected = group?.models.find((m) => m.id === current?.model);
  const groups = modelGroups(catalog, query);
  const withEffort = meta.kind === "model-route";
  const efforts = selected?.reasoning?.efforts ?? [];
  const unavailable = current !== null && !selected;
  const disabledSelection = disabled || catalogLoading || !catalog;
  const choose = async (value) => {
    if (await save(meta.name, value)) {
      if (details.current) details.current.open = false;
      setQuery("");
    }
  };
  const title = current ? selected ? `${selected.name} \xB7 ${group.name}` : `${current.model} \xB7 ${current.provider}` : inheritedLabel(meta.name);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 6 }, "data-field": meta.name, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FieldHeading, { ...{ meta, snapshot, disabled, reset } }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { ref: details, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { style: { ...summary, ...input }, "aria-label": `${meta.label}\uFF1A${title}`, children: [
        title,
        unavailable && !catalogLoading ? "\uFF08\u5F53\u524D\u4E0D\u53EF\u7528\uFF09" : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 8, paddingTop: 8 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "search", style: input, "aria-label": `\u641C\u7D22${meta.label}`, placeholder: "\u641C\u7D22\u6A21\u578B\u6216\u4F9B\u5E94\u5546", value: query, onChange: (e) => setQuery(e.target.value) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { maxHeight: 260, overflowY: "auto", display: "grid", gap: 6 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", style: { ...button, textAlign: "left" }, disabled: disabled || current === null, onClick: async () => {
            if (await reset(meta.name)) {
              if (details.current) details.current.open = false;
              setQuery("");
            }
          }, children: [
            current === null ? "\u2713 " : "",
            inheritedLabel(meta.name)
          ] }),
          catalogLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: muted, children: "\u6B63\u5728\u83B7\u53D6\u6A21\u578B\u76EE\u5F55\u2026" }) : groups.map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 4 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { style: muted, children: g.name }),
            g.models.map((model) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", style: { ...button, whiteSpace: "normal", textAlign: "left", overflowWrap: "anywhere" }, disabled: disabledSelection, onClick: () => void choose(selectModelRoute(g.id, model, current, withEffort)), children: [
              current?.provider === g.id && current.model === model.id ? "\u2713 " : "",
              model.name
            ] }, model.id))
          ] }, g.id)),
          !catalogLoading && groups.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: muted, children: catalog ? "\u6CA1\u6709\u5339\u914D\u7684\u53EF\u7528\u6A21\u578B" : "\u6A21\u578B\u76EE\u5F55\u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5237\u65B0\u91CD\u8BD5" })
        ] })
      ] })
    ] }),
    current && withEffort && (efforts.length > 0 || current.reasoningEffort !== void 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { style: line, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u601D\u8003\u7B49\u7EA7" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { "aria-label": `${meta.label}\u601D\u8003\u7B49\u7EA7`, style: { ...input, width: "auto", maxWidth: "100%" }, value: current.reasoningEffort ?? "", disabled: disabledSelection || !selected, onChange: (e) => void save(meta.name, {
        provider: current.provider,
        model: current.model,
        ...e.target.value ? { reasoningEffort: e.target.value } : {}
      }), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: "", children: [
          "\u6A21\u578B\u9ED8\u8BA4",
          selected?.reasoning?.defaultEffort ? `\uFF08${selected.reasoning.defaultEffort}\uFF09` : ""
        ] }),
        current.reasoningEffort && !efforts.some((e) => e.id === current.reasoningEffort) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: current.reasoningEffort, disabled: true, children: [
          current.reasoningEffort,
          "\uFF08\u5F53\u524D\u4E0D\u53EF\u7528\uFF09"
        ] }),
        efforts.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: e.id, children: e.name }, e.id))
      ] })
    ] }),
    current && withEffort && selected && efforts.length === 0 && current.reasoningEffort === void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: muted, children: "\u6B64\u6A21\u578B\u672A\u63D0\u4F9B\u53EF\u9009\u601D\u8003\u7B49\u7EA7\u3002" })
  ] });
}
function CapabilityPicker({ meta, snapshot, report, disabled, save, reset }) {
  const [query, setQuery] = (0, import_react.useState)("");
  const selected = snapshot.effective[meta.name];
  const kind = meta.name.endsWith("Tools") ? "tool" : "skill";
  const rows = capabilityChoices((kind === "tool" ? report?.tools : report?.skills) ?? [], selected, kind);
  const q = query.trim().toLowerCase();
  const filtered = rows.filter((row) => row.name.toLowerCase().includes(q));
  const unavailable = rows.filter((row) => row.selected && !row.available).length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { "data-field": meta.name, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { style: summary, children: [
      meta.label,
      " \xB7 \u5DF2\u9009 ",
      selected.length,
      " \u9879",
      unavailable ? `\uFF08${unavailable} \u9879\u6682\u4E0D\u53EF\u7528\uFF09` : ""
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 8, padding: "6px 0 10px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FieldHeading, { ...{ meta, snapshot, disabled, reset } }),
      !report && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: muted, children: "\u80FD\u529B\u76EE\u5F55\u6682\u4E0D\u53EF\u7528\u3002\u5DF2\u4FDD\u5B58\u7684\u9879\u76EE\u4ECD\u4FDD\u7559\uFF0C\u53EF\u5237\u65B0\u91CD\u8BD5\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { style: input, type: "search", "aria-label": `\u641C\u7D22${meta.name}`, placeholder: `\u641C\u7D22${meta.label}`, value: query, onChange: (e) => setQuery(e.target.value) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 5, maxHeight: 240, overflowY: "auto" }, children: [
        filtered.map((row) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { title: row.reason ?? row.source, style: { display: "flex", alignItems: "center", gap: 8, minWidth: 0, opacity: row.canToggle ? 1 : 0.55 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: row.selected, disabled: disabled || !row.canToggle, onChange: (e) => void save(meta.name, e.target.checked ? [...selected, row.name] : selected.filter((name2) => name2 !== row.name)) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { overflowWrap: "anywhere" }, children: [
            row.name,
            !row.available ? "\uFF08\u6682\u4E0D\u53EF\u7528\uFF09" : !row.canToggle ? "\uFF08\u4E0D\u53EF\u6388\u6743\uFF09" : ""
          ] })
        ] }, row.name)),
        filtered.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: muted, children: "\u6CA1\u6709\u5339\u914D\u9879" })
      ] })
    ] })
  ] });
}
function WopalAgentsIcon({ size = 16 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: "1.8", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 18L12 5L19 18H5Z", strokeLinejoin: "round" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "14", r: "2" })
  ] });
}
async function request(path, options) {
  const res = await fetch(resolveWopalAgentsApiUrl(path), { credentials: "same-origin", ...options });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
function WopalAgentsSection({ loadModelCatalog, subscribeModelCatalog, getCwd, onConfigSnapshot }) {
  const [snapshot, setSnapshot] = (0, import_react.useState)(null);
  const [catalog, setCatalog] = (0, import_react.useState)(null);
  const [catalogLoading, setCatalogLoading] = (0, import_react.useState)(true);
  const [catalogError, setCatalogError] = (0, import_react.useState)(null);
  const [reports, setReports] = (0, import_react.useState)({});
  const [cwd, setCwd] = (0, import_react.useState)(void 0);
  const [capError, setCapError] = (0, import_react.useState)(null);
  const [loading, setLoading] = (0, import_react.useState)(true);
  const [configLoadFailed, setConfigLoadFailed] = (0, import_react.useState)(false);
  const [savingField, setSavingField] = (0, import_react.useState)(null);
  const [error, setError] = (0, import_react.useState)(null);
  const [notice, setNotice] = (0, import_react.useState)(null);
  const writing = (0, import_react.useRef)(false);
  const modelGeneration = (0, import_react.useRef)(0);
  const refreshGeneration = (0, import_react.useRef)(0);
  const publish = (0, import_react.useCallback)((snap) => {
    setSnapshot(snap);
    onConfigSnapshot(snap);
  }, [onConfigSnapshot]);
  const reloadModels = (0, import_react.useCallback)(async () => {
    const generation = ++modelGeneration.current;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const next = await loadModelCatalog();
      if (generation === modelGeneration.current) setCatalog(next);
    } catch (err) {
      if (generation === modelGeneration.current) {
        setCatalog(null);
        setCatalogError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (generation === modelGeneration.current) setCatalogLoading(false);
    }
  }, [loadModelCatalog]);
  const refresh = (0, import_react.useCallback)(async () => {
    if (writing.current) return;
    const generation = ++refreshGeneration.current;
    const activeCwd = getCwd();
    setCwd(activeCwd);
    setLoading(true);
    setError(null);
    setNotice(null);
    setCapError(null);
    setConfigLoadFailed(false);
    void reloadModels();
    const roles = ["fae", "rook"];
    const tasks = [
      request("/config").then((snap) => {
        if (generation === refreshGeneration.current) publish(snap);
      }).catch((err) => {
        if (generation === refreshGeneration.current) {
          setConfigLoadFailed(true);
          setError(err instanceof Error ? err.message : String(err));
        }
      }),
      Promise.allSettled(roles.map((role) => request(`/capabilities?${new URLSearchParams({ role, ...activeCwd ? { cwd: activeCwd } : {} })}`))).then((results) => {
        if (generation !== refreshGeneration.current) return;
        const next = {};
        const failures = [];
        results.forEach((r, i) => {
          if (r.status === "fulfilled") next[roles[i]] = r.value;
          else failures.push(`${roles[i]}: ${String(r.reason)}`);
        });
        setReports(next);
        setCapError(failures.length ? failures.join("\uFF1B") : null);
      })
    ];
    await Promise.all(tasks);
    if (generation === refreshGeneration.current) setLoading(false);
  }, [getCwd, publish, reloadModels]);
  (0, import_react.useEffect)(() => {
    void refresh();
    const unsubscribe = subscribeModelCatalog(() => void reloadModels());
    return () => {
      unsubscribe();
      modelGeneration.current++;
      refreshGeneration.current++;
    };
  }, [refresh, reloadModels, subscribeModelCatalog]);
  const mutate = (0, import_react.useCallback)(async (field, operation, value) => {
    if (!snapshot || loading || configLoadFailed || !snapshot.diagnostic.writable || writing.current) return false;
    writing.current = true;
    setSavingField(field);
    setError(null);
    setNotice(null);
    try {
      const next = await request(`/config/${operation}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ field, revision: snapshot.revision, ...operation === "set" ? { value } : {} })
      });
      publish(next);
      setNotice(operation === "set" ? "\u5DF2\u4FDD\u5B58" : "\u5DF2\u6062\u590D\u9ED8\u8BA4");
      return true;
    } catch (err) {
      setConfigLoadFailed(true);
      setError(`\u4FDD\u5B58\u672A\u5B8C\u6210\uFF1A${err instanceof Error ? err.message : String(err)}\u3002\u8BF7\u5237\u65B0\u914D\u7F6E\u540E\u91CD\u8BD5\u3002`);
      return false;
    } finally {
      writing.current = false;
      setSavingField(null);
    }
  }, [snapshot, loading, configLoadFailed, publish]);
  const save = (field, value) => mutate(field, "set", value);
  const reset = (field) => mutate(field, "reset");
  const disabled = loading || configLoadFailed || savingField !== null || snapshot?.diagnostic.writable !== true;
  const meta = (name2) => CONFIG_FIELD_META.find((f) => f.name === name2);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 16, padding: "8px 0 24px", color: "inherit", fontSize: 13 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: line, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { style: { margin: 0 }, children: "Wopal Agents" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: button, disabled: loading || savingField !== null, onClick: () => void refresh(), children: "\u5237\u65B0" })
    ] }),
    loading && !snapshot && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: muted, children: "\u6B63\u5728\u52A0\u8F7D\u8BBE\u7F6E\u2026" }),
    error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { role: "alert", style: warning, children: error }),
    notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { role: "status", style: muted, children: notice }),
    savingField !== null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { role: "status", style: muted, children: "\u6B63\u5728\u4FDD\u5B58\u2026" }),
    snapshot && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: muted, children: ["wopal", "fae", "rook"].map((role) => {
        const st = snapshot.presetStatus[role];
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { marginRight: 14 }, children: [
          role,
          " ",
          st.registered && !st.broken ? "\u2713 \u5DF2\u5C31\u7EEA" : "\xB7 \u672A\u5C31\u7EEA"
        ] }, role);
      }) }),
      !snapshot.diagnostic.writable && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "alert", style: warning, children: [
        "\u5F53\u524D\u914D\u7F6E\u53EA\u8BFB\uFF0C\u65E0\u6CD5\u4FDD\u5B58\u6216\u6062\u590D\u9ED8\u8BA4\u3002",
        snapshot.diagnostic.reason,
        "\uFF08\u8BE6\u60C5\u89C1\u9AD8\u7EA7\u914D\u7F6E\u4E0E\u8BCA\u65AD\uFF09"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { style: panel, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6A21\u578B\u8BBE\u7F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: muted, children: "\u4ECE\u5DF2\u8FDE\u63A5\u7684\u6A21\u578B\u4F9B\u5E94\u5546\u81EA\u52A8\u83B7\u53D6\u76EE\u5F55\u3002\u89D2\u8272\u9ED8\u8BA4\u914D\u7F6E\u4E0D\u4F1A\u8986\u76D6\u4F60\u5728\u4F1A\u8BDD\u4E2D\u7684\u624B\u52A8\u9009\u62E9\u3002" }),
        catalogError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "alert", style: warning, children: [
          "\u6A21\u578B\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\uFF1A",
          catalogError
        ] }),
        catalog?.failures.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: muted, children: [
          f.name,
          "\uFF1A\u6682\u4E0D\u53EF\u7528\uFF08",
          f.message,
          "\uFF09"
        ] }, f.id)),
        ["wopalModel", "faeModel", "rookModel", "compactionModel"].map((name2) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ModelRoutePicker, { meta: meta(name2), ...{ snapshot, catalog, catalogLoading, disabled, save, reset } }, name2))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { style: panel, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u89D2\u8272\u80FD\u529B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: muted, children: "\u9009\u62E9\u540E\u81EA\u52A8\u4FDD\u5B58\uFF0C\u4EC5\u5F71\u54CD\u4E4B\u540E\u65B0\u5EFA\u7684\u5B50\u4F1A\u8BDD\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: muted, children: reports.fae?.spaceRoot ?? reports.rook?.spaceRoot ?? (cwd ? "\u5F53\u524D\u4F1A\u8BDD\u4E0D\u5728\u53EF\u8BC6\u522B\u7A7A\u95F4\u5185" : "\u672A\u9009\u62E9\u7A7A\u95F4\u4F1A\u8BDD\uFF1B\u6253\u5F00\u5BF9\u5E94\u7A7A\u95F4\u7684\u4F1A\u8BDD\u53EF\u53D1\u73B0\u5176\u6280\u80FD") }),
        capError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "alert", style: warning, children: [
          "\u80FD\u529B\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\uFF1A",
          capError
        ] }),
        ["fae", "rook"].map((role) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { borderTop: edge, paddingTop: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: role === "fae" ? "Fae \xB7 \u6267\u884C" : "Rook \xB7 \u5BA1\u67E5" }),
          [`${role}Tools`, `${role}Skills`].map((name2) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CapabilityPicker, { meta: meta(name2), report: reports[role], ...{ snapshot, disabled, save, reset } }, name2))
        ] }, role))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: { borderTop: edge, paddingTop: 8 }, "data-section": "experimental", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { style: summary, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u9AD8\u7EA7\u5B9E\u9A8C\u529F\u80FD" }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gap: 12, padding: "8px 0" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: warning, children: EXPERIMENTAL_WARNING_ZH }),
          ["ralphEnabled", "workflowEnabled"].map((name2) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { "data-field": name2, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FieldHeading, { meta: meta(name2), ...{ snapshot, disabled, reset } }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { style: line, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u5B9E\u9645\u6FC0\u6D3B\uFF1A",
                snapshot.presetStatus.wopal.experimental?.[name2 === "ralphEnabled" ? "ralphActive" : "workflowActive"] === true ? "\u662F" : "\u5426"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", role: "switch", checked: snapshot.effective[name2], disabled, onChange: (e) => void save(name2, e.target.checked) }),
                " ",
                snapshot.effective[name2] ? "\u5DF2\u5F00\u542F" : "\u5DF2\u5173\u95ED"
              ] })
            ] })
          ] }, name2))
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: { borderTop: edge, paddingTop: 8 }, "data-section": "diagnostics", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { style: summary, children: "\u9AD8\u7EA7\u914D\u7F6E\u4E0E\u8BCA\u65AD" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...muted, overflowWrap: "anywhere" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: "\u914D\u7F6E\u6761\u76EE\uFF1Awopal-agents \xB7 Web Profile \u5355\u5B57\u6BB5\u8986\u76D6" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            "\u4FEE\u8BA2\uFF1A",
            snapshot.revision
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            "\u72B6\u6001\uFF1A",
            snapshot.diagnostic.status
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            "\u8986\u76D6\u5B57\u6BB5\uFF1A",
            snapshot.overriddenFields.join(", ") || "\u65E0"
          ] }),
          snapshot.diagnostic.sources.map((source) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: source }, source)),
          snapshot.diagnostic.reason && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: snapshot.diagnostic.reason }),
          ["wopal", "fae", "rook"].map((role) => snapshot.presetStatus[role].broken ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            role,
            ": ",
            snapshot.presetStatus[role].broken
          ] }, role) : null)
        ] })
      ] })
    ] })
  ] });
}

// src/client/model-default-view.ts
function bindRoleDefaultModelView(directory, inputs) {
  const { store } = directory;
  let owned;
  let native;
  let writing = false;
  let disposed = false;
  const sameRoute = (a, b) => a === b || a !== null && b !== null && a.provider === b.provider && a.model === b.model && a.reasoningEffort === b.reasoningEffort;
  const sameView = (a, b) => sameRoute(a.current, b.current) && a.routable === b.routable && a.retainedEffort === b.retainedEffort;
  const withSelection = (state, current) => {
    const model = state.groups.find((g) => g.id === current?.provider)?.models.find((m) => m.id === current?.model);
    const effort = current?.reasoningEffort ?? model?.reasoning?.defaultEffort;
    const retainedEffort = effort === void 0 ? void 0 : model?.reasoning?.efforts.find((e) => e.id === effort)?.name ?? effort;
    const { retainedEffort: _old, ...rest } = state;
    return {
      ...rest,
      current,
      routable: state.status === "ready" || state.status === "selecting" ? model !== void 0 : null,
      ...retainedEffort === void 0 ? {} : { retainedEffort }
    };
  };
  const write = (next) => {
    writing = true;
    try {
      store.set(next);
    } finally {
      writing = false;
    }
  };
  const projection = () => inputs.projected.getSnapshot();
  const release = () => {
    if (owned === void 0) return;
    const state = store.getSnapshot();
    const recorded = projection()?.next ?? projection()?.lastUsed;
    if (sameRoute(state.current, owned.current)) {
      const next = withSelection(state, recorded ?? native?.current ?? null);
      if (!sameView(state, next)) write(next);
    }
    owned = void 0;
    native = void 0;
    if (!recorded) void directory.load().catch(() => {
    });
  };
  const reconcile = () => {
    if (disposed || writing) return;
    const state = store.getSnapshot();
    const selected = projection();
    const role = inputs.role.getSnapshot();
    if (!inputs.blank.getSnapshot().blank || inputs.preset.getSnapshot() !== "wopal" || !selected || selected.next || selected.lastUsed || role === null) {
      release();
      return;
    }
    if (owned === void 0 || !sameRoute(state.current, owned.current)) native = state;
    const next = withSelection(state, role ?? null);
    owned = next;
    if (!sameView(state, next)) write(next);
  };
  const subscriptions = [store, inputs.blank, inputs.preset, inputs.projected, inputs.role].map((source) => source.subscribe(reconcile));
  reconcile();
  return () => {
    if (disposed) return;
    disposed = true;
    for (const off of subscriptions) off();
    release();
  };
}

// src/client/preset-seat-store.ts
function createLocalSnapshotStore(initial) {
  let value = initial;
  const listeners = /* @__PURE__ */ new Set();
  return {
    getSnapshot: () => value,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next) {
      if (Object.is(value, next)) return;
      value = next;
      for (const listener of [...listeners]) {
        listener();
      }
    }
  };
}
async function readHostPresetRoster(bridge) {
  try {
    const raw = await bridge.remote?.agentPresets?.list?.();
    if (!raw) return { ok: true, presets: [] };
    if (Array.isArray(raw)) return { ok: true, presets: raw };
    if ("ok" in raw) {
      if (!raw.ok) {
        if (raw.error?.code === "gateway/invocation-unavailable") return { ok: true, presets: [] };
        return { ok: false, error: raw.error?.message ?? "Failed to load agent presets." };
      }
      return { ok: true, presets: raw.value?.presets ?? [] };
    }
    return { ok: true, presets: raw.presets ?? [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
async function writeHostDefaultPreset(bridge, id, expectedRevision) {
  const response = await bridge.remote?.settings?.update?.(
    DEFAULT_PRESET_SETTINGS_NS,
    { selectedDefault: id },
    expectedRevision
  );
  if (!response) return "Settings service unavailable.";
  return response.ok ? void 0 : response.error?.message ?? "Failed to save default preset.";
}
function toPresetOptions(presets, excludeRestricted) {
  return presets.filter((preset) => preset.broken === void 0 && (!excludeRestricted || !HIDDEN_MAIN_SESSION_PRESETS.has(preset.id))).map((preset) => ({
    id: preset.id,
    ...preset.name === void 0 ? {} : { name: preset.name },
    ...preset.description === void 0 ? {} : { description: preset.description }
  }));
}
var INITIAL_SEAT_STATE = {
  options: [],
  current: "",
  error: null,
  busy: false,
  introduce: false
};
var UNCHANGED = { kind: "unchanged" };
function sessionRecordedPreset(session) {
  const value = session?.projectionValues?.agentPreset;
  return typeof value === "string" ? value : void 0;
}
var PresetSeatController = class {
  constructor(bridge, currentSession, staged = { id: void 0, introduce: false }) {
    this.bridge = bridge;
    this.currentSession = currentSession;
    this.staged = staged;
  }
  store = createLocalSnapshotStore(INITIAL_SEAT_STATE);
  fallback = "";
  composed;
  loadGeneration = 0;
  pendingSelection;
  set(patch) {
    this.store.set({ ...this.store.getSnapshot(), ...patch });
  }
  clearStage() {
    this.staged.id = void 0;
    this.staged.introduce = false;
  }
  async load() {
    const generation = ++this.loadGeneration;
    const roster = await readHostPresetRoster(this.bridge);
    if (generation !== this.loadGeneration) return;
    if (!roster.ok) {
      const announced = this.store.getSnapshot().error;
      if (typeof announced !== "object" || announced === null) this.set({ error: roster.error });
      return;
    }
    const options = toPresetOptions(roster.presets, true);
    const defaultRow = roster.presets.find((p) => p.isDefault && p.broken === void 0 && !HIDDEN_MAIN_SESSION_PRESETS.has(p.id));
    this.fallback = defaultRow?.id ?? options[0]?.id ?? "";
    const session = this.currentSession();
    if (session !== void 0 && sessionRecordedPreset(session) === void 0) {
      const preset = await this.readComposed(session.id);
      if (generation !== this.loadGeneration) return;
      this.composed = preset === void 0 ? void 0 : { sessionId: session.id, preset };
    }
    const error = this.store.getSnapshot().error;
    this.set({
      options,
      current: this.shown(session),
      error: typeof error === "object" ? error : null,
      introduce: this.staged.introduce
    });
    await this.apply();
  }
  async readComposed(sessionId) {
    try {
      const result = await this.bridge.remote?.agentPresets?.composed?.(sessionId);
      return result?.ok && result.value !== null ? result.value : void 0;
    } catch {
      return void 0;
    }
  }
  shown(session) {
    return this.staged.id ?? (session === void 0 ? this.fallback : this.presetOfSession(session) ?? "");
  }
  presetOfSession(session) {
    return sessionRecordedPreset(session) ?? (this.composed?.sessionId === session.id ? this.composed.preset : void 0);
  }
  async select(id) {
    if (this.store.getSnapshot().busy) return UNCHANGED;
    const session = this.currentSession();
    if (session !== void 0 && !session.blank) {
      if (session.projectionValues?.agentPresetSelectable !== true || this.presetOfSession(session) === id) {
        return UNCHANGED;
      }
      return await this.commit(session, id);
    }
    this.stage(id);
    return await this.apply();
  }
  stage(id, introduce = false) {
    this.staged.id = id;
    this.staged.introduce = introduce;
    this.set({ current: id, error: null, introduce });
  }
  dismissRefusal(refusal) {
    if (refusal !== null && typeof refusal === "object" && this.store.getSnapshot().error === refusal) {
      this.set({ error: refusal.reason });
    }
  }
  blankSessionId() {
    const session = this.currentSession();
    return session?.blank === true ? session.id : void 0;
  }
  async syncBlankSession(expectedSessionId, id) {
    while (this.pendingSelection !== void 0) await this.pendingSelection;
    const session = this.currentSession();
    if (session === void 0 || !session.blank || session.id !== expectedSessionId) return void 0;
    this.stage(id);
    const outcome = await this.apply();
    return outcome.kind === "refused" ? outcome.reason : void 0;
  }
  introduced() {
    if (!this.store.getSnapshot().introduce) return;
    this.staged.introduce = false;
    this.set({ introduce: false });
  }
  async apply() {
    if (this.store.getSnapshot().busy) return UNCHANGED;
    const staged = this.staged.id;
    const session = this.currentSession();
    if (staged === void 0) {
      const current = this.shown(session);
      if (current !== this.store.getSnapshot().current) this.set({ current });
      return UNCHANGED;
    }
    if (session === void 0) return { kind: "staged" };
    if (!session.blank || sessionRecordedPreset(session) === staged) {
      this.clearStage();
      return UNCHANGED;
    }
    this.clearStage();
    return await this.commit(session, staged);
  }
  async commit(session, id) {
    let resolveDone;
    this.pendingSelection = new Promise((resolve) => {
      resolveDone = () => resolve(void 0);
    });
    const refuse = (reason) => {
      this.set({
        error: { reason, preset: this.store.getSnapshot().options.find((opt) => opt.id === id) ?? { id } },
        current: this.staged.id ?? this.presetOfSession(session) ?? ""
      });
      return { kind: "refused", reason };
    };
    try {
      this.set({ busy: true, error: null });
      const selectFn = this.bridge.remote?.agentPresets?.select;
      if (!selectFn) return refuse("Agent preset selection service is unavailable.");
      const result = await selectFn(session.id, id);
      if (!result.ok) {
        const details = result.error?.details;
        const reason = details && typeof details.reason === "string" ? details.reason : result.error?.message ?? "Failed to switch agent preset.";
        return refuse(reason);
      }
      this.composed = { sessionId: session.id, preset: result.value };
      this.set({ current: this.staged.id ?? result.value });
      return result.value === id ? { kind: "applied" } : UNCHANGED;
    } catch (err) {
      return refuse(err instanceof Error ? err.message : String(err));
    } finally {
      this.pendingSelection = void 0;
      this.set({ busy: false });
      resolveDone();
    }
  }
};
var INITIAL_ROSTER_STATE = {
  status: "idle",
  error: null,
  options: []
};
var PresetRosterController = class {
  constructor(bridge) {
    this.bridge = bridge;
  }
  store = createLocalSnapshotStore(INITIAL_ROSTER_STATE);
  async load() {
    const before = this.store.getSnapshot();
    if (before.status === "loading") return;
    this.store.set({ ...before, status: "loading", error: null });
    const roster = await readHostPresetRoster(this.bridge);
    if (!roster.ok) {
      this.store.set({ ...this.store.getSnapshot(), status: "error", error: roster.error });
      return;
    }
    if (roster.presets.length === 0) {
      this.store.set({ status: "unavailable", error: null, options: [] });
      return;
    }
    this.store.set({
      status: "ready",
      error: null,
      options: toPresetOptions(roster.presets, false)
    });
  }
};
var INITIAL_SECTION_STATE = {
  status: "idle",
  error: null,
  saving: false,
  rows: [],
  view: null
};
var PresetSectionController = class {
  constructor(bridge) {
    this.bridge = bridge;
  }
  store = createLocalSnapshotStore(INITIAL_SECTION_STATE);
  loading;
  pendingSave;
  viewRequest = 0;
  set(patch) {
    this.store.set({ ...this.store.getSnapshot(), ...patch });
  }
  load() {
    return this.loading ??= this.readRoster().finally(() => {
      this.loading = void 0;
    });
  }
  async readRoster() {
    const roster = await readHostPresetRoster(this.bridge);
    if (!roster.ok) {
      this.set({ status: "error", error: roster.error });
      return;
    }
    this.set({ status: "ready", error: null, rows: roster.presets });
  }
  async view(id) {
    const request2 = ++this.viewRequest;
    this.set({ error: null, view: null });
    try {
      const readFn = this.bridge.remote?.agentPresets?.read;
      if (!readFn) throw new Error("Preset composition viewer is unavailable.");
      const result = await readFn(id);
      if (request2 !== this.viewRequest) return;
      if (!result.ok) throw new Error(result.error?.message ?? "Failed to read preset configuration.");
      this.set({
        view: {
          id,
          title: result.value.name ?? id,
          content: result.value.content
        }
      });
    } catch (err) {
      if (request2 === this.viewRequest) {
        this.set({ error: err instanceof Error ? err.message : String(err) });
      }
    }
  }
  closeView() {
    this.viewRequest += 1;
    this.set({ view: null });
  }
  async makeDefault(id, sync) {
    await this.save(() => writeHostDefaultPreset(this.bridge, id), sync);
  }
  async reconcileCodingTools(shouldReset) {
    while (this.pendingSave !== void 0) await this.pendingSave;
    if (!shouldReset()) return;
    const settings = this.bridge.configForms?.get?.(DEFAULT_PRESET_SETTINGS_NS)?.getSnapshot();
    if (!settings || settings.status !== "ready" || !settings.writable || settings.revision === void 0) return;
    await this.load();
    if (!shouldReset() || this.store.getSnapshot().status !== "ready") return;
    const rows = this.store.getSnapshot().rows;
    const currentDefault = rows.find((row) => row.isDefault);
    if (!currentDefault || !requiresCodingTools(currentDefault)) return;
    if (!rows.some((row) => row.id === "standard" && row.broken === void 0)) {
      this.set({ error: "Standard mode is unavailable. Restore it or choose another available mode." });
      return;
    }
    await this.save(() => writeHostDefaultPreset(this.bridge, "standard", settings.revision));
  }
  async save(write, sync) {
    if (this.store.getSnapshot().saving) return;
    let resolveSave;
    this.pendingSave = new Promise((resolve) => {
      resolveSave = resolve;
    });
    this.set({ saving: true, error: null });
    try {
      const writeError = await write();
      await this.load();
      if (writeError !== void 0) throw new Error(writeError);
      const selected = this.store.getSnapshot().rows.find((row) => row.isDefault);
      if (selected !== void 0) {
        const syncError = await sync?.(selected.id);
        if (syncError !== void 0) throw new Error(syncError);
      }
    } catch (err) {
      this.set({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      this.pendingSave = void 0;
      this.set({ saving: false });
      resolveSave();
    }
  }
};
var WopalModelDefaultController = class {
  store = createLocalSnapshotStore(void 0);
  inflight;
  generation = 0;
  acceptSnapshot(snapshot) {
    this.generation++;
    this.store.set(snapshot.effective.wopalModel ?? null);
  }
  load() {
    return this.inflight ??= this.fetchDefault(this.generation).finally(() => {
      this.inflight = void 0;
    });
  }
  async fetchDefault(generation) {
    if (typeof fetch !== "function") return;
    try {
      const res = await fetch(resolveWopalAgentsApiUrl("/config"), { credentials: "same-origin" });
      if (!res.ok) return;
      const snap = await res.json();
      if (this.generation === generation) this.store.set(snap.effective?.wopalModel ?? null);
    } catch {
    }
  }
};

// src/client/preset-surfaces.tsx
var import_react2 = require("react");
var import_client = require("@deepseek-ai/dsh-client-ui-primitives/client");
var import_jsx_runtime2 = require("react/jsx-runtime");
var REFUSAL_HOLD_MS = 8e3;
var STYLE_ELEMENT_ID = "wopal-agents-preset-surfaces-css";
var SURFACE_CSS = `
.wa-hero-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}
.wa-menu-anchor {
  min-width: 54px;
  max-width: 100%;
}
.wa-seat-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: min(100%, 240px);
  min-height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.wa-seat-trigger[aria-expanded='true'],
.wa-seat-trigger:not(:disabled):hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
}
.wa-seat-trigger:disabled {
  cursor: default;
  color: var(--dsw-alias-label-quaternary, rgba(128, 128, 128, 0.55));
}
.wa-composer-trigger {
  padding: 0 4px 0 12px;
  max-width: 220px;
  height: 28px;
  color: var(--dsw-alias-label-secondary, inherit);
}
.wa-seat-icon {
  flex: none;
  color: currentColor;
}
.wa-seat-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wa-seat-chevron {
  flex: none;
  color: var(--dsw-alias-label-caption, currentColor);
  opacity: 0.78;
}
.wa-menu-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  max-width: 280px;
}
.wa-menu-item-name {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}
.wa-menu-item-desc {
  font-size: 12px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.85));
  white-space: normal;
}
.wa-header-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 180px;
  padding: 0 6px 0 4px;
  height: 22px;
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsw-alias-fill-tsp-secondary, rgba(128, 128, 128, 0.12));
  font-size: 12px;
  line-height: 22px;
  color: var(--dsw-alias-label-tertiary, inherit);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@container (max-width: 540px) {
  .wa-header-label {
    display: none;
  }
}
.wa-section {
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 8px 0 24px;
  color: var(--dsw-alias-label-primary, inherit);
}
.wa-section-title {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  line-height: 28px;
}
.wa-section-intro {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.85));
}
.wa-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wa-group-head {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 22px;
  color: var(--dsw-alias-label-primary, inherit);
}
.wa-cards {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wa-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--dsw-alias-settings-card-stroke, rgba(128, 128, 128, 0.25));
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-settings-card-fill, transparent);
  overflow: hidden;
}
.wa-card-active {
  border-color: var(--dsw-alias-state-business-primary, rgba(100, 160, 240, 0.85));
}
.wa-card-main {
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.wa-card-main:disabled {
  cursor: default;
}
.wa-card-main:not(:disabled):hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08));
}
.wa-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.wa-card-identity {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.wa-card-name {
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wa-card-id {
  font-size: 11px;
  opacity: 0.65;
}
.wa-card-desc {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.85));
}
.wa-card-foot {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding: 4px 10px 8px;
  gap: 6px;
}
.wa-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  cursor: pointer;
}
.wa-icon-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
}
.wa-creator-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 14px;
  border: 1px dashed var(--dsw-alias-settings-card-stroke, rgba(128, 128, 128, 0.35));
  border-radius: var(--dsw-radius-xl, 12px);
  background: transparent;
  color: inherit;
  font-size: 13px;
  cursor: pointer;
}
.wa-creator-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
}
.wa-viewer-code {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background: var(--dsw-alias-fill-tsp-secondary, rgba(128, 128, 128, 0.12));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.5;
  overflow: auto;
  max-height: 60vh;
}
`;
var styleMounted = false;
function ensurePresetSurfaceStyles() {
  if (styleMounted || typeof document === "undefined") return;
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    styleMounted = true;
    return;
  }
  const style = document.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = SURFACE_CSS;
  document.head.appendChild(style);
  styleMounted = true;
}
function isZhLocale() {
  if (typeof document !== "undefined") {
    const lang = document.documentElement?.lang?.toLowerCase();
    if (lang) return lang.startsWith("zh");
  }
  if (typeof navigator !== "undefined" && typeof navigator.language === "string") {
    return navigator.language.toLowerCase().startsWith("zh");
  }
  return true;
}
var BUILT_IN_COPY_ZH = {
  standard: {
    name: "\u6807\u51C6\u6A21\u5F0F",
    description: "\u5904\u7406\u4EE3\u7801\u3001\u6587\u4EF6\u548C\u8D44\u6599\uFF0C\u9002\u5408\u5927\u591A\u6570\u4EFB\u52A1\u3002Agent \u4F1A\u6309\u9700\u4F7F\u7528\u68C0\u7D22\u3001\u7F16\u8F91\u548C\u7EC8\u7AEF\u7B49\u5DE5\u5177\u3002"
  },
  chat: {
    name: "\u804A\u5929\u6A21\u5F0F",
    description: "\u6309\u9700\u8054\u7F51\u641C\u7D22\u3001\u9605\u8BFB\u94FE\u63A5\u540E\u4F5C\u7B54\u3002\u4E0D\u8BFB\u5199\u6587\u4EF6\uFF0C\u4E5F\u4E0D\u8FD0\u884C\u547D\u4EE4\u3002"
  },
  ptc: {
    name: "PTC \u6A21\u5F0F",
    description: "\u5305\u542B\u6807\u51C6\u6A21\u5F0F\u7684\u6240\u6709\u80FD\u529B\uFF0C\u66F4\u9002\u5408\u6279\u91CF\u8C03\u7528\u5DE5\u5177\u5E76\u7B5B\u9009\u3001\u6574\u7406\u3001\u6C47\u603B\u7ED3\u679C\u3002"
  },
  minimal: {
    name: "\u6781\u7B80\u6A21\u5F0F",
    description: "\u4EC5\u63D0\u4F9B\u7EC8\u7AEF\u4E0E\u56FE\u7247\u8BFB\u53D6\u4EE5\u53CA\u4E0A\u4E0B\u6587\u538B\u7F29\uFF0C\u9002\u5408\u6D4B\u8BD5\u548C\u5BF9\u6BD4\u57FA\u7840\u80FD\u529B\u3002"
  },
  cordis: {
    name: "\u521B\u9020\u6A21\u5F0F",
    description: "\u901A\u8FC7\u5BF9\u8BDD\u5B9A\u5236 DSH\uFF0C\u8BA9 Agent \u7F16\u5199\u6269\u5C55\u529F\u80FD\u3001\u754C\u9762\u6216\u7EC4\u5408\u5DE5\u5177\u4E0E\u63D0\u793A\u8BCD\u3002"
  }
};
var BUILT_IN_COPY_EN = {
  standard: {
    name: "Standard mode",
    description: "Work with code, files, and information. Suitable for most tasks."
  },
  chat: {
    name: "Chat mode",
    description: "Searches the web and reads links as needed, without reading or editing files or running commands."
  },
  ptc: {
    name: "PTC mode",
    description: "Includes all Standard mode capabilities, suited to batching and summarizing tool calls."
  },
  minimal: {
    name: "Minimal mode",
    description: "Terminal, image reading, and context compaction for comparing baseline capability."
  },
  cordis: {
    name: "Creator mode",
    description: "Customize DSH through conversation by authoring plugins or custom presets."
  }
};
function resolvePresetDisplayText(preset, zh = isZhLocale()) {
  if (preset.name === void 0) {
    const table = zh ? BUILT_IN_COPY_ZH : BUILT_IN_COPY_EN;
    const builtIn = table[preset.id];
    if (builtIn) return builtIn;
  }
  return {
    name: preset.name ?? preset.id,
    ...preset.description === void 0 ? {} : { description: preset.description }
  };
}
function PresetMenuChip({
  state,
  developerTools,
  select,
  dismissRefusal,
  hint,
  side,
  composer = false,
  zh
}) {
  const [open, setOpen] = (0, import_react2.useState)(false);
  const toastSeq = (0, import_react2.useRef)(0);
  const [toast, setToast] = (0, import_react2.useState)(null);
  (0, import_react2.useEffect)(() => {
    ensurePresetSurfaceStyles();
  }, []);
  (0, import_react2.useEffect)(() => {
    if (state.error !== null && typeof state.error === "object") {
      toastSeq.current += 1;
      setToast({ seq: toastSeq.current, error: state.error });
    } else {
      setToast(null);
    }
  }, [state.error]);
  const options = (0, import_react2.useMemo)(
    () => state.options.filter((option) => developerTools || !requiresCodingTools(option)),
    [state.options, developerTools]
  );
  (0, import_react2.useEffect)(() => {
    setOpen(false);
  }, [developerTools, options.length]);
  const closeMenu = (0, import_react2.useCallback)(() => {
    setOpen(false);
  }, []);
  const selectPreset = (0, import_react2.useCallback)((id) => {
    setOpen(false);
    void select(id);
  }, [select]);
  const chosen = state.options.find((option) => option.id === state.current);
  const label = chosen ? resolvePresetDisplayText(chosen, zh).name : state.current;
  const ready = state.options.length > 0 && state.current !== "";
  const menuOpen = open && options.length > 0;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    ready && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      import_client.Menu,
      {
        open: menuOpen,
        onClose: closeMenu,
        items: options.map((option) => {
          const text = resolvePresetDisplayText(option, zh);
          return {
            id: option.id,
            label: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wa-menu-item", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-menu-item-name", children: text.name }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-menu-item-desc", children: text.description ?? (zh ? "\u6682\u65E0\u8BF4\u660E\u3002" : "No description.") })
            ] })
          };
        }),
        selectedId: state.current,
        onSelect: selectPreset,
        align: "start",
        ...side === void 0 ? {} : { side },
        portal: true,
        className: composer ? void 0 : "wa-menu-anchor",
        anchor: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: composer ? "wa-seat-trigger wa-composer-trigger" : "wa-seat-trigger",
            "aria-haspopup": "menu",
            "aria-expanded": menuOpen,
            title: (typeof state.error === "object" ? state.error?.reason : state.error) ?? hint,
            disabled: state.busy || options.length === 0,
            onClick: () => {
              setOpen((prev) => !prev);
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconAgentPresetOutlineRegular, { size: 16, className: "wa-seat-icon" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-seat-label", children: label }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconChevronDownOutlineRegular, { size: 14, className: "wa-seat-chevron" })
            ]
          }
        )
      }
    ),
    toast !== null && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      import_client.Toast,
      {
        text: zh ? `\u65E0\u6CD5\u5207\u6362\u5230 ${resolvePresetDisplayText(toast.error.preset, zh).name}\uFF1A${toast.error.reason}` : `Could not switch to ${resolvePresetDisplayText(toast.error.preset, zh).name}: ${toast.error.reason}`,
        icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconWarningOutlineRegular, {}),
        holdMs: REFUSAL_HOLD_MS,
        anchor: typeof document !== "undefined" ? document.querySelector("[data-composer-card]") : null,
        onDone: () => {
          dismissRefusal(toast.error);
        }
      },
      toast.seq
    )
  ] });
}
function HeroAgentPresetSeat({
  sessionId,
  useSessionRetainInfo,
  useAgentPresetSeat,
  useDeveloperTools,
  load,
  select,
  dismissRefusal
}) {
  const developerTools = useDeveloperTools((v) => v);
  const state = useAgentPresetSeat((s) => s);
  const main = useSessionRetainInfo ? useSessionRetainInfo((info) => sessionId === void 0 || (info?.retainedBy?.mainView ?? 0) > 0) : true;
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load]);
  if (!main) return null;
  const zh = isZhLocale();
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wa-hero-wrap", "data-surface": "hero-agent-preset", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    PresetMenuChip,
    {
      state,
      developerTools,
      select,
      dismissRefusal,
      hint: zh ? "\u9009\u62E9\u65B0\u4EFB\u52A1\u4F7F\u7528\u7684 Agent \u9884\u8BBE" : "Choose the agent preset for your new task",
      zh
    }
  ) });
}
function ComposerAgentPresetSeat({
  sessionId,
  useSessions,
  useSessionRetainInfo,
  useAgentPresetSeat,
  useDeveloperTools,
  load,
  select,
  dismissRefusal
}) {
  const developerTools = useDeveloperTools((v) => v);
  const state = useAgentPresetSeat((s) => s);
  const main = useSessionRetainInfo((info) => (info?.retainedBy?.mainView ?? 0) > 0);
  const offered = useSessions((sessions) => {
    const values = sessions.byId[sessionId]?.projectionValues;
    return values?.sessionListMetadata?.blank === false && values.agentPresetSelectable === true;
  }) && main;
  (0, import_react2.useEffect)(() => {
    if (offered) void load();
  }, [offered, load]);
  if (!offered) return null;
  const zh = isZhLocale();
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "data-surface": "composer-agent-preset", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    PresetMenuChip,
    {
      state,
      developerTools,
      select,
      dismissRefusal,
      hint: zh ? "\u9009\u62E9\u7EE7\u7EED\u672C\u4EFB\u52A1\u4F7F\u7528\u7684 Agent \u9884\u8BBE" : "Choose the agent preset this task continues with",
      side: "top",
      composer: true,
      zh
    }
  ) });
}
function SessionHeaderPresetLabel({
  sessionId,
  useSessions,
  useAgentPresets,
  load
}) {
  const preset = useSessions((state) => {
    const values = state.byId[sessionId]?.projectionValues;
    if (typeof values?.agentPreset !== "string") return void 0;
    return values.sessionListMetadata?.blank === false && values.agentPresetSelectable === true ? void 0 : values.agentPreset;
  });
  const options = useAgentPresets((state) => state.options);
  (0, import_react2.useEffect)(() => {
    ensurePresetSurfaceStyles();
  }, []);
  (0, import_react2.useEffect)(() => {
    if (preset !== void 0) void load();
  }, [preset, load]);
  if (preset === void 0) return null;
  const zh = isZhLocale();
  const option = options.find((entry) => entry.id === preset);
  const text = option === void 0 ? void 0 : resolvePresetDisplayText(option, zh);
  const title = text?.description ?? (zh ? "\u672C\u4EFB\u52A1\u7684 Agent \u9884\u8BBE\uFF0C\u5728\u4EFB\u52A1\u5F00\u59CB\u65F6\u786E\u5B9A" : "The agent preset chosen when this task started");
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wa-header-label", "data-surface": "header-agent-preset", title, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconAgentPresetOutlineRegular, { size: 14, className: "wa-seat-icon" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: text?.name ?? preset })
  ] });
}
function AgentPresetsSettingsSection({
  close,
  useAgentPresetSection,
  useDeveloperTools,
  load,
  view,
  closeView,
  makeDefault,
  startCreatorDraft
}) {
  const state = useAgentPresetSection((v) => v);
  const developerTools = useDeveloperTools((v) => v);
  const zh = isZhLocale();
  (0, import_react2.useEffect)(() => {
    ensurePresetSurfaceStyles();
    void load();
    return () => {
      closeView();
    };
  }, [load, closeView]);
  const visible = (0, import_react2.useMemo)(
    () => filterSelectablePresets(state.rows, { codingToolsEnabled: developerTools, includeBroken: true }),
    [state.rows, developerTools]
  );
  const builtIn = visible.filter((row) => isBuiltInPresetLike(row));
  const custom = visible.filter((row) => !isBuiltInPresetLike(row));
  const hasCreator = startCreatorDraft !== void 0 && state.rows.some((row) => row.id === "cordis");
  const renderGroup = (title, rows, showCreator) => {
    if (rows.length === 0 && !showCreator) return null;
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wa-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "wa-group-head", children: title }),
      rows.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { className: "wa-cards", children: rows.map((row) => {
        const display = resolvePresetDisplayText(row, zh);
        const isBroken = row.broken !== void 0;
        const isCurrent = row.isDefault === true;
        const actionLabel = isBroken ? zh ? "\u52A0\u8F7D\u5931\u8D25" : "Failed to load" : isCurrent ? zh ? "\u65B0\u4EFB\u52A1\u9ED8\u8BA4" : "New task default" : zh ? "\u8BBE\u4E3A\u65B0\u4EFB\u52A1\u9ED8\u8BA4" : "Set as new task default";
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "li",
          {
            "data-agent-preset-id": row.id,
            className: isCurrent ? "wa-card wa-card-active" : "wa-card",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "button",
                {
                  type: "button",
                  className: "wa-card-main",
                  "aria-pressed": isCurrent,
                  disabled: isCurrent || isBroken === false && state.saving,
                  "aria-disabled": isBroken,
                  title: actionLabel,
                  onClick: () => {
                    if (!isBroken) void makeDefault(row.id);
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wa-card-head", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wa-card-identity", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-card-name", children: display.name }),
                        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.Tag, { tone: isCurrent ? "solid" : "outline", children: isBroken ? zh ? "\u52A0\u8F7D\u5931\u8D25" : "Failed to load" : isCurrent ? zh ? "\u65B0\u4EFB\u52A1\u9ED8\u8BA4" : "New task default" : isBuiltInPresetLike(row) ? zh ? "\u5185\u7F6E" : "Built-in" : zh ? "\u81EA\u5B9A\u4E49" : "Custom" })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("code", { className: "wa-card-id", children: row.id })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-card-desc", children: display.description ?? (zh ? "\u6682\u65E0\u8BF4\u660E\u3002" : "No description.") }),
                    isBroken && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary, #d04545)" }, role: "alert", children: String(row.broken) })
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wa-card-foot", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "button",
                {
                  type: "button",
                  className: "wa-icon-btn",
                  "aria-label": `${zh ? "\u67E5\u770B\u914D\u7F6E" : "View configuration"}: ${display.name}`,
                  title: zh ? "\u67E5\u770B\u914D\u7F6E" : "View configuration",
                  onClick: () => {
                    void view(row.id);
                  },
                  children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconBrowseOutlineRegular, { size: 15 })
                }
              ) })
            ]
          },
          row.id
        );
      }) }),
      showCreator && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          className: "wa-creator-btn",
          disabled: state.saving,
          onClick: () => {
            startCreatorDraft?.();
            close?.();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconPlusOutlineRegular, { size: 14 }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: zh ? "\u8BA9 Agent \u5E2E\u6211\u521B\u5EFA\u9884\u8BBE" : "Let the agent help me create a preset" })
          ]
        }
      )
    ] });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wa-section", "data-surface": "settings-agent-presets", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { className: "wa-section-title", children: zh ? "Agent \u9884\u8BBE" : "Agent presets" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wa-section-intro", children: zh ? "\u9009\u62E9 Agent \u7684\u5DE5\u5177\u548C\u5DE5\u4F5C\u65B9\u5F0F\u3002\u65E5\u5E38\u4EFB\u52A1\u53EF\u7528\u300Cwopal(\u5A32\u5A46)\u300D\u6216\u300C\u6807\u51C6\u6A21\u5F0F\u300D\u3002" : "Choose the agent\u2019s tools and how it works." })
    ] }),
    state.error !== null && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { style: { margin: 0, fontSize: 12, color: "var(--dsw-alias-state-error-primary, #d04545)" }, role: "alert", children: state.error }),
    renderGroup(zh ? "\u5185\u7F6E" : "Built-in", builtIn, false),
    renderGroup(zh ? "\u81EA\u5B9A\u4E49" : "Custom", custom, hasCreator),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.78))" }, children: zh ? "Fae / Rook \u4E3A\u53D7\u9650\u5B50\u89D2\u8272\uFF0C\u4EC5\u7531 Wopal \u6309\u4EFB\u52A1\u59D4\u6D3E\uFF0C\u4E0D\u4F5C\u4E3A\u4E3B\u4F1A\u8BDD\u6216\u9ED8\u8BA4\u9884\u8BBE\u5019\u9009\u3002" : "Fae and Rook are restricted subagent roles delegated by Wopal and are excluded from main-session defaults." }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      import_client.Modal,
      {
        open: state.view !== null,
        onClose: closeView,
        closeLabel: zh ? "\u5173\u95ED" : "Close",
        title: state.view === null ? "" : `${zh ? "\u67E5\u770B\u914D\u7F6E" : "View configuration"} \xB7 ${state.view.title}`,
        footer: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.Button, { variant: "outline", autoFocus: true, onClick: closeView, children: zh ? "\u5173\u95ED" : "Close" }),
        children: state.view !== null && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("pre", { className: "wa-viewer-code", children: state.view.content })
      }
    )
  ] });
}
function CreatePluginActionItem({
  onDismiss,
  useAgentPresets,
  load,
  startCreatorDraft
}) {
  const roster = useAgentPresets((s) => s);
  const zh = isZhLocale();
  const enabled = roster.status === "ready" && roster.options.some((option) => option.id === "cordis");
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load]);
  const description = roster.status === "idle" || roster.status === "loading" ? zh ? "\u6B63\u5728\u68C0\u67E5\u521B\u9020\u6A21\u5F0F\u662F\u5426\u53EF\u7528" : "Checking whether Creator mode is available" : roster.status === "error" || roster.status === "unavailable" ? zh ? "\u6682\u4E0D\u53EF\u7528\uFF0C\u91CD\u65B0\u6253\u5F00\u83DC\u5355\u53EF\u91CD\u8BD5" : "Temporarily unavailable. Reopen this menu to retry" : enabled ? zh ? "\u8FDB\u5165\u521B\u9020\u6A21\u5F0F\uFF0C\u5236\u4F5C\u81EA\u5DF1\u7684 DSH \u63D2\u4EF6" : "Enter Creator mode and make your own DSH plugin" : zh ? "\u5F53\u524D\u914D\u7F6E\u672A\u5305\u542B\u521B\u9020\u6A21\u5F0F" : "Creator mode is not included in this configuration";
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    import_client.MenuItemButton,
    {
      icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client.IconAgentPresetOutlineRegular, { size: 14 }),
      disabled: !enabled,
      onSelect: () => {
        onDismiss?.();
        startCreatorDraft();
      },
      children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wa-menu-item", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-menu-item-name", children: zh ? "\u8BA9 Agent \u521B\u5EFA\u63D2\u4EF6" : "Let the agent create a plugin" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wa-menu-item-desc", title: description, children: description })
      ] })
    }
  );
}

// src/client/index.tsx
var name = PLUGIN_ENTRY_ID;
var inject = [
  "slots",
  "sessions",
  "locale",
  "remote",
  "remote.agentPresets",
  "remote.models",
  "remote.settings",
  "configForms",
  "uiResponsive",
  "uiWorkspace"
];
var REPLACEMENT_SLOT_PRIORITY = -10;
function readService(ctx, key) {
  const getter = ctx.get;
  if (typeof getter === "function") {
    return getter.call(ctx, key);
  }
  return ctx[key];
}
function isZhHostLocale() {
  if (typeof document !== "undefined") {
    const lang = document.documentElement?.lang?.toLowerCase();
    if (lang) return lang.startsWith("zh");
  }
  if (typeof navigator !== "undefined" && typeof navigator.language === "string") {
    return navigator.language.toLowerCase().startsWith("zh");
  }
  return true;
}
function apply(ctx, _config) {
  const slots = readService(ctx, "slots");
  if (!slots) return;
  const sessions = readService(ctx, "sessions");
  const remote = readService(ctx, "remote");
  const configForms = readService(ctx, "configForms");
  const uiWorkspace = readService(ctx, "uiWorkspace");
  const hostBridge = { remote, configForms };
  const toolsSettings = configForms?.get?.("ui-settings");
  const presetSettings = configForms?.get?.(DEFAULT_PRESET_SETTINGS_NS);
  const fallbackDevTools = createLocalSnapshotStore(
    toolsSettings?.getSnapshot?.().value?.enabled !== false
  );
  const developerTools = configForms?.developerTools?.enabled ?? fallbackDevTools;
  let active = true;
  const codingToolsDisabled = () => active && toolsSettings?.getSnapshot?.().value?.enabled === false;
  const rosterController = new PresetRosterController(hostBridge);
  const sectionController = new PresetSectionController(hostBridge);
  const wopalModelController = new WopalModelDefaultController();
  const staged = { id: void 0, introduce: false };
  const seats = /* @__PURE__ */ new WeakMap();
  const liveSeats = /* @__PURE__ */ new Set();
  const boundSeatDisposers = /* @__PURE__ */ new Set();
  const unboundSeat = new PresetSeatController(hostBridge, () => void 0, staged);
  const seatFor = (binding) => {
    const existing = seats.get(binding);
    if (existing !== void 0) return existing;
    const seat = new PresetSeatController(hostBridge, () => {
      if (sessions?.binding?.(binding.sessionId) !== binding) return void 0;
      const summary2 = sessions?.list?.getSnapshot().byId[binding.sessionId];
      const retained = sessions?.retainInfo?.(binding.sessionId)?.getSnapshot().retainedBy?.mainView;
      const isMain = retained === void 0 ? (summary2?.retainedBy?.mainView ?? 0) > 0 : retained > 0;
      return summary2 !== void 0 && isMain ? summary2 : void 0;
    }, staged);
    seats.set(binding, seat);
    liveSeats.add(seat);
    const subscribeList = sessions?.list?.subscribe;
    if (subscribeList) {
      const stopList = subscribeList(() => {
        void seat.apply();
      });
      const cleanup = () => {
        stopList();
        seats.delete(binding);
        liveSeats.delete(seat);
        boundSeatDisposers.delete(disposeRef);
      };
      const disposeRef = binding.ctx?.effect ? binding.ctx.effect(() => cleanup, "wopal-agents:seat-binding") : cleanup;
      boundSeatDisposers.add(disposeRef);
    }
    return seat;
  };
  const mainBlank = () => {
    const byId = sessions?.list?.getSnapshot().byId;
    if (!byId) return void 0;
    return Object.values(byId).find(
      (session) => session !== void 0 && session.blank === true && (session.retainedBy?.mainView ?? 0) > 0
    );
  };
  const mainBlankSeat = () => {
    const summary2 = mainBlank();
    const binding = summary2 === void 0 ? void 0 : sessions?.binding?.(summary2.id);
    return binding === void 0 ? void 0 : seatFor(binding);
  };
  const captureBlankSessionSync = () => {
    const summary2 = mainBlank();
    const binding = summary2 === void 0 ? void 0 : sessions?.binding?.(summary2.id);
    const seat = binding === void 0 ? void 0 : seatFor(binding);
    const sessionId = seat?.blankSessionId();
    return async (id) => {
      if (seat === void 0 || sessionId === void 0 || binding === void 0 || seats.get(binding) !== seat) {
        return void 0;
      }
      return await seat.syncBlankSession(sessionId, id);
    };
  };
  const startCreatorDraft = uiWorkspace?.startSession ? () => {
    const listed = mainBlank()?.projectionValues?.agentPreset;
    if (typeof listed !== "string" || listed === "cordis") {
      (mainBlankSeat() ?? unboundSeat).stage("cordis", true);
    }
    uiWorkspace.startSession?.(void 0, { clearPreviousDraft: false, agentPreset: "cordis" });
  } : void 0;
  const runtimeDisposers = [];
  const injectServices = ctx.inject;
  if (typeof injectServices === "function") {
    injectServices.call(
      ctx,
      ["modelDirectories"],
      (scope) => {
        const directories = readService(scope, "modelDirectories");
        const views = /* @__PURE__ */ new Map();
        const sync = () => {
          const wanted = /* @__PURE__ */ new Set();
          for (const row of Object.values(sessions?.list?.getSnapshot().byId ?? {})) {
            if (!row?.blank || (row.retainedBy?.mainView ?? 0) === 0 || row.parentId) continue;
            const binding = sessions?.binding?.(row.id);
            if (!binding?.session) continue;
            wanted.add(binding);
            if (views.has(binding)) continue;
            const session = binding.session;
            const off = bindRoleDefaultModelView(directories.directoryFor(row.id), {
              blank: session,
              preset: session.projections.faceOf("agentPreset"),
              projected: session.projections.faceOf("modelSelection"),
              role: wopalModelController.store
            });
            views.set(binding, off);
            void wopalModelController.load();
          }
          for (const [binding, off] of views) {
            if (wanted.has(binding)) continue;
            views.delete(binding);
            off();
          }
        };
        const effect = scope.effect;
        effect.call(scope, () => {
          const offList = sessions?.list?.subscribe(sync);
          sync();
          return () => {
            offList?.();
            for (const off of views.values()) off();
            views.clear();
          };
        }, "wopal-agents:role-model-view");
      }
    );
  }
  let reconcileRequested = 0;
  let reconcilePending;
  const reconcile = () => {
    reconcileRequested += 1;
    reconcilePending ??= Promise.resolve().then(async () => {
      try {
        for (; ; ) {
          const rev = reconcileRequested;
          await sectionController.reconcileCodingTools(codingToolsDisabled);
          if (!active || reconcileRequested === rev) return;
        }
      } finally {
        reconcilePending = void 0;
      }
    });
  };
  const refreshAll = () => {
    void rosterController.load();
    if (sectionController.store.getSnapshot().status !== "idle") void sectionController.load();
    void unboundSeat.load();
    for (const seat of liveSeats) void seat.load();
    void wopalModelController.load();
    reconcile();
  };
  if (developerTools.subscribe) {
    runtimeDisposers.push(developerTools.subscribe(() => {
      if (developerTools.getSnapshot()) return;
      staged.id = void 0;
      staged.introduce = false;
      void unboundSeat.apply();
      for (const seat of liveSeats) void seat.apply();
    }));
  }
  if (toolsSettings?.subscribe) {
    runtimeDisposers.push(toolsSettings.subscribe(() => {
      fallbackDevTools.set(toolsSettings.getSnapshot().value?.enabled !== false);
      reconcile();
    }));
  }
  if (presetSettings?.subscribe) {
    runtimeDisposers.push(presetSettings.subscribe(reconcile));
  }
  if (typeof remote?.$on === "function") {
    runtimeDisposers.push(remote.$on("settings/document-updated", (ns) => {
      if (ns === DEFAULT_PRESET_SETTINGS_NS) refreshAll();
      else void wopalModelController.load();
    }));
  }
  const onEvent = ctx.on;
  if (typeof onEvent === "function") {
    const offReset = onEvent.call(
      ctx,
      "connection/reset",
      refreshAll
    );
    if (typeof offReset === "function") runtimeDisposers.push(offReset);
  }
  reconcile();
  const seatInjected = (sessionId) => {
    const binding = sessionId === void 0 ? void 0 : sessions?.binding?.(sessionId);
    const seat = binding === void 0 ? unboundSeat : seatFor(binding);
    return {
      hooks: {
        agentPresetSeat: seat.store,
        developerTools
      },
      load: async () => {
        await Promise.all([seat.load(), wopalModelController.load()]);
      },
      select: async (id) => {
        const outcome = await seat.select(id);
        return outcome.kind === "refused" ? outcome.reason : void 0;
      },
      dismissRefusal: (error) => {
        seat.dismissRefusal(error);
      }
    };
  };
  const slotDisposers = [];
  slotDisposers.push(slots.inject("conversation.hero.agentPreset", () => slots.register({
    name: "conversation.hero.agentPreset",
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: seatInjected
  }, HeroAgentPresetSeat)));
  slotDisposers.push(slots.inject("conversation.input.left", () => slots.register({
    name: "conversation.input.left",
    id: "agent-preset",
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: (sessionId) => seatInjected(sessionId)
  }, ComposerAgentPresetSeat)));
  slotDisposers.push(slots.inject("conversation.session.header.actions", () => slots.register({
    name: "conversation.session.header.actions",
    id: "agent-preset",
    order: -10,
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: () => ({
      hooks: { agentPresets: rosterController.store },
      load: () => rosterController.load()
    })
  }, SessionHeaderPresetLabel)));
  slotDisposers.push(slots.inject("settings.section", () => slots.register({
    name: "settings.section",
    id: "agent-presets",
    order: 20,
    priority: REPLACEMENT_SLOT_PRIORITY,
    label: () => isZhHostLocale() ? "Agent \u9884\u8BBE" : "Agent presets",
    inject: () => ({
      hooks: {
        agentPresetSection: sectionController.store,
        developerTools
      },
      load: () => sectionController.load(),
      view: (id) => sectionController.view(id),
      closeView: () => {
        sectionController.closeView();
      },
      makeDefault: (id) => sectionController.makeDefault(id, captureBlankSessionSync()),
      ...startCreatorDraft === void 0 ? {} : { startCreatorDraft }
    })
  }, AgentPresetsSettingsSection)));
  slotDisposers.push(slots.inject("plugins.add.actions", () => slots.register({
    name: "plugins.add.actions",
    id: "create-plugin",
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: () => ({
      hooks: { agentPresets: rosterController.store },
      load: () => rosterController.load(),
      startCreatorDraft: startCreatorDraft ?? (() => {
      })
    })
  }, CreatePluginActionItem)));
  const settingsProps = {
    loadModelCatalog: async () => {
      if (!remote?.models) throw new Error("DSH \u6A21\u578B\u76EE\u5F55\u670D\u52A1\u4E0D\u53EF\u7528");
      const response = await remote.models.catalog();
      if (!response.ok) throw new Error(response.error.message);
      return response.value;
    },
    subscribeModelCatalog: (refresh) => {
      const disposers = ["llm/adapters-updated", "llm/models-updated", "settings/document-updated", "credentials/record-updated", "credentials/reference-updated"].map((event) => remote?.$on?.(event, refresh)).filter((off) => typeof off === "function");
      if (typeof ctx.on === "function") {
        const off = ctx.on.call(ctx, "connection/reset", refresh);
        if (typeof off === "function") disposers.push(off);
      }
      return () => {
        for (const off of disposers) off();
      };
    },
    getCwd: () => {
      const rows = Object.values(sessions?.list?.getSnapshot().byId ?? {}).filter((row) => row !== void 0 && (row.retainedBy?.mainView ?? 0) > 0);
      return rows.length === 1 ? rows[0]?.cwd : void 0;
    },
    onConfigSnapshot: (snap) => wopalModelController.acceptSnapshot(snap)
  };
  slotDisposers.push(slots.inject("settings.section", () => slots.register({
    name: "settings.section",
    id: "wopal-agents",
    order: 25,
    label: () => "Wopal Agents"
  }, () => (0, import_react3.createElement)(WopalAgentsSection, settingsProps))));
  slotDisposers.push(slots.inject("settings.section.icon", () => slots.register({
    name: "settings.section.icon",
    id: "wopal-agents"
  }, (props) => (0, import_react3.createElement)(WopalAgentsIcon, props))));
  if (typeof ctx.effect === "function") {
    ctx.effect(() => async () => {
      active = false;
      for (const dispose of slotDisposers) dispose();
      for (const dispose of runtimeDisposers) dispose();
      await Promise.all([...boundSeatDisposers].map((dispose) => dispose()));
      await reconcilePending;
    }, "wopal-agents:client-surfaces");
  }
}
return module.exports; } });
