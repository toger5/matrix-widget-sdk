#!/usr/bin/env node
// Turn widget-mscs.md into the "are we widget yet" page, widget-mscs.html (README.md of this folder).
//
//   node spec/are_we_widget_yet/overview.mjs                    widget-mscs.md -> widget-mscs.html, next to it
//   node spec/are_we_widget_yet/overview.mjs <in.md> <out.html>
//   node spec/are_we_widget_yet/overview.mjs --check [<in.md>]  validate only, write nothing
//   … --repo-url <url>   link repository files as <url>/<path> (a GitHub "blob" URL) instead of by
//                        relative path: for a page that is hosted outside of a checkout
//
// The markdown is the only source. Its format is described in the comment at its top; this script
// refuses to write a page while the file has errors. No dependencies, no network.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
/** Removes a flag (with its value, if it takes one) from the arguments. */
function flag(name, takesValue) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, takesValue ? 2 : 1);
  if (takesValue && !value) throw new Error(`${name} needs a value`);
  return takesValue ? value : true;
}
const checkOnly = !!flag("--check");
const repoUrl = flag("--repo-url", true)?.replace(/\/+$/, "");
const input = args[0] ?? join(here, "widget-mscs.md");
const output = args[1] ?? input.replace(/\.md$/, "") + ".html";

export const STATES = ["open", "draft", "legacy", "merged", "closed", "unpublished", "missing"];
export const PRIORITIES = ["high", "medium", "low"];
export const PLANS = ["continue", "replace", "remove", "undecided"];
const REQUIRED = ["description", "state", "priority", "capabilities", "implementations", "plan", "link"];
const OPTIONAL = ["patches", "depends on", "updated", "next"];
export const IMPLEMENTATIONS = ["this repo", "compat wrapper", "matrix-widget-api", "Element Web", "matrix-rust-sdk", "Element Call"];
const root = join(here, "..", "..");

/**
 * Parse the markdown.
 * Returns { title, intro, areas: [{ name, features: [{ name, summary, line, mscs: [entry] }] }], errors }.
 * entry: { id ("MSC4412" | "MSCXXXX"), title, line, description, state, stateNote, priority, plan, planNote,
 *          capabilities: [string], implementations: [{ name, note }], link, patches: [string],
 *          dependsOn: [string], updated, owner, next }
 */
export function parse(text) {
  const errors = [];
  const err = (line, message) => errors.push(`${line}: ${message}`);
  const warnings = [];
  const warn = (line, message) => warnings.push(`${line}: ${message}`);
  const doc = { title: "", statesRead: "", areas: [], errors, warnings };
  let area, feature, entry, inComment = false, skip = false;

  text.split("\n").forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trimEnd();
    if (inComment) { inComment = !line.includes("-->"); return; }
    if (line.startsWith("<!--")) { inComment = !line.includes("-->"); return; }
    let m;
    if ((m = /^# (.+)$/.exec(line))) { doc.title = m[1]; return; }
    if ((m = /^## (.+)$/.exec(line))) {
      // A section without features (like "How to read this") is prose for the markdown reader.
      area = { name: m[1], line: n, features: [] };
      doc.areas.push(area);
      feature = entry = undefined;
      skip = false;
      return;
    }
    if ((m = /^### (.+)$/.exec(line))) {
      const name = m[1].replace(/^`|`$/g, "");
      if (!area) return err(n, `feature "${name}" is outside of an area (## heading)`);
      if (!/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(name)) err(n, `feature name "${name}" is not snake case`);
      if (doc.areas.some((a) => a.features.some((f) => f.name === name))) err(n, `feature "${name}" is defined twice`);
      feature = { name, summary: "", line: n, mscs: [] };
      area.features.push(feature);
      entry = undefined;
      return;
    }
    if ((m = /^#### (.+)$/.exec(line))) {
      if (!feature) return err(n, `"${m[1]}" is outside of a feature (### heading)`);
      const h = /^(MSC(?:\d+|XXXX)): (.+)$/.exec(m[1]);
      if (!h) return err(n, `heading "${m[1]}" is not "MSC1234: Title" or "MSCXXXX: Title"`);
      entry = { id: h[1], title: h[2], line: n, fields: {} };
      feature.mscs.push(entry);
      return;
    }
    if (!line) return;
    if ((m = /^- \*\*states read:\*\*\s*(.*)$/.exec(line))) { doc.statesRead = m[1]; return; }
    if ((m = /^- \*\*([a-z ]+):\*\*\s*(.*)$/.exec(line))) {
      if (!entry && !feature) return; // a legend bullet in prose
      if (!entry) return err(n, `bullet "${m[1]}" is outside of an MSC (#### heading)`);
      if (![...REQUIRED, ...OPTIONAL].includes(m[1])) return err(n, `unknown bullet "${m[1]}"`);
      if (m[1] in entry.fields) return err(n, `bullet "${m[1]}" is given twice`);
      entry.fields[m[1]] = m[2];
      return;
    }
    if (feature && !entry) { feature.summary += (feature.summary ? " " : "") + line; return; }
    if (entry) err(n, `unexpected text inside ${entry.id}: "${line.slice(0, 40)}"`);
    // anything else: prose of an area or the introduction
  });

  doc.areas = doc.areas.filter((a) => a.features.length);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.statesRead)) err(1, 'no "- **states read:** YYYY-MM-DD" line');
  const titles = new Map(), states = new Map(), shared = new Map(), priorities = new Map();
  for (const a of doc.areas) for (const f of a.features) {
    if (!f.summary) err(f.line, `feature "${f.name}" has no description line`);
    if (!f.mscs.length) err(f.line, `feature "${f.name}" has no MSC`);
    const plans = f.mscs.map((e) => splitNote(e.fields.plan)[0]);
    if (plans.filter((x) => x === "continue").length > 1) err(f.line, `feature "${f.name}" has more than one "continue": only one MSC can win`);
    if (plans.includes("replace") && !plans.includes("continue")) warn(f.line, `feature "${f.name}" replaces an MSC but nothing continues`);
    for (const e of f.mscs) {
      const fields = e.fields;
      delete e.fields;
      for (const k of REQUIRED) if (!fields[k]) err(e.line, `${e.id} in "${f.name}" has no "${k}" bullet`);
      const [state, stateNote] = splitNote(fields.state);
      const [plan, planNote] = splitNote(fields.plan);
      if (fields.state && !STATES.includes(state)) err(e.line, `${e.id}: unknown state "${state}" (${STATES.join(", ")})`);
      const priority = fields.priority ?? "";
      if (priority && !PRIORITIES.includes(priority)) err(e.line, `${e.id}: unknown priority "${priority}" (${PRIORITIES.join(", ")})`);
      // The priority belongs to the MSC, like the state. Unpublished ones are told apart by title.
      const key = e.id === "MSCXXXX" ? `MSCXXXX: ${e.title}` : e.id;
      if (priorities.has(key) && priorities.get(key) !== priority) err(e.line, `${e.id} has two priorities: "${priorities.get(key)}" and "${priority}"`);
      priorities.set(key, priority);
      if (fields.plan && !PLANS.includes(plan)) err(e.line, `${e.id}: unknown plan "${plan}" (${PLANS.join(", ")})`);
      if (e.id === "MSCXXXX" && fields.state && !["unpublished", "missing"].includes(state)) err(e.line, `MSCXXXX "${e.title}" cannot be "${state}": it has no number`);
      if (e.id !== "MSCXXXX" && ["unpublished", "missing"].includes(state)) err(e.line, `${e.id} has a number, so it cannot be "${state}"`);
      if (e.id !== "MSCXXXX") {
        if (titles.has(e.id) && titles.get(e.id) !== e.title) err(e.line, `${e.id} has two titles: "${titles.get(e.id)}" and "${e.title}"`);
        titles.set(e.id, e.title);
        if (states.has(e.id) && states.get(e.id) !== state) err(e.line, `${e.id} has two states: "${states.get(e.id)}" and "${state}"`);
        states.set(e.id, state);
        const same = JSON.stringify([fields.state, fields.updated, fields.link]);
        if (shared.has(e.id) && shared.get(e.id) !== same) err(e.line, `${e.id}: state (with its note), updated and link must be the same in every feature`);
        shared.set(e.id, same);
        if (!fields.updated) warn(e.line, `${e.id} has no "updated" bullet`);
      }
      if (fields.updated && !/^\d{4}-(0[1-9]|1[0-2])$/.test(fields.updated)) err(e.line, `${e.id}: "updated" is not YYYY-MM`);
      if (plan === "continue" && state === "closed") warn(e.line, `${e.id} is closed but its plan is "continue"`);
      const words = (fields.description ?? "").split(/\s+/).filter(Boolean).length;
      if (fields.description && (words < 3 || words > 10)) err(e.line, `${e.id}: the description has ${words} words, not 3 to 10`);
      Object.assign(e, {
        description: fields.description ?? "",
        state, stateNote, priority, plan, planNote,
        capabilities: list(fields.capabilities).map((c) => c.replace(/^`|`$/g, "")),
        capabilitiesNote: /^none\b/.test(fields.capabilities ?? "") ? splitNote(fields.capabilities)[1] : "",
        implementations: list(fields.implementations).map((s) => {
          const p = /^(.*?)\s*\((.*)\)$/.exec(s);
          return p ? { name: p[1], note: p[2] } : { name: s, note: "" };
        }),
        link: fields.link ?? "",
        patches: list(fields.patches).map((c) => c.replace(/^`|`$/g, "")),
        dependsOn: list(fields["depends on"]),
        updated: fields.updated ?? "", next: fields.next ?? "",
      });
      for (const im of e.implementations) if (!IMPLEMENTATIONS.includes(im.name)) err(e.line, `${e.id}: unknown implementation "${im.name}" (${IMPLEMENTATIONS.join(", ")})`);
      for (const path of [...e.patches, ...(/^https?:/.test(e.link) ? [] : [e.link])]) {
        if (path && !existsSync(join(root, path))) err(e.line, `${e.id}: "${path}" does not exist in the repository`);
      }
    }
  }
  return doc;
}

/** "open - untouched since 2022" -> ["open", "untouched since 2022"] */
function splitNote(value = "") {
  const i = value.indexOf(" - ");
  return i < 0 ? [value.trim(), ""] : [value.slice(0, i).trim(), value.slice(i + 3).trim()];
}

/** A comma separated bullet; "none" (with or without a note) is the empty list. Commas in () or `` do not split. */
function list(value = "") {
  if (!value || /^none\b/.test(value)) return [];
  const out = [];
  let depth = 0, code = false, cur = "";
  for (const ch of value) {
    if (ch === "`") code = !code;
    else if (!code && ch === "(") depth++;
    else if (!code && ch === ")") depth--;
    if (ch === "," && !code && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// ---------------------------------------------------------------------------------------------
// Derived data

const OUTCOMES = {
  decided: "one MSC continues, nothing open",
  contested: "one MSC continues, another is undecided",
  "no winner": "no MSC is planned to continue yet",
  dropped: "the feature is removed",
};

/** Months between "YYYY-MM" and the "states read" date. */
const monthsBefore = (updated, read) =>
  (Number(read.slice(0, 4)) - Number(updated.slice(0, 4))) * 12 + Number(read.slice(5, 7)) - Number(updated.slice(5, 7));

/** Adds winner, outcome and stale flags to the parsed document; returns the index of distinct MSCs. */
export function derive(doc) {
  const index = new Map();
  for (const a of doc.areas) for (const f of a.features) {
    f.area = a.name;
    f.winner = f.mscs.find((e) => e.plan === "continue");
    f.others = f.mscs.filter((e) => e !== f.winner);
    f.outcome = f.winner
      ? f.mscs.some((e) => e.plan === "undecided") ? "contested" : "decided"
      : f.mscs.every((e) => e.plan === "remove") ? "dropped" : "no winner";
    for (const e of f.mscs) {
      e.feature = f.name;
      e.stale = ["open", "draft", "legacy"].includes(e.state) && !!e.updated && monthsBefore(e.updated, doc.statesRead) > 18;
      const key = e.id === "MSCXXXX" ? `MSCXXXX: ${e.title}` : e.id;
      // "msc-" cannot collide with a feature name (snake case, no hyphen).
      e.mscAnchor = e.id === "MSCXXXX" ? `msc-x-${e.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : `msc-${e.id.slice(3)}`;
      if (!index.has(key)) index.set(key, { id: e.id, title: e.title, state: e.state, priority: e.priority, updated: e.updated, stale: e.stale, link: e.link, anchor: e.mscAnchor, entries: [] });
      index.get(key).entries.push(e);
    }
  }
  const num = (m) => (m.id === "MSCXXXX" ? 0 : Number(m.id.slice(3)));
  return [...index.values()].sort((x, y) => num(y) - num(x) || x.title.localeCompare(y.title));
}

// ---------------------------------------------------------------------------------------------
// HTML

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Escaped text with `code` spans. */
const text = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

const CSS = `
:root {
  color-scheme: light dark;
  --bg: #ffffff; --fg: #1f2937; --muted: #4b5563; --faint: #6b7280; --line: #d1d5db; --soft: #f3f4f6;
  --blue: #2563eb; --purple: #7c3aed; --green: #15803d; --red: #b91c1c; --amber: #b45309; --grey: #6b7280;
}
@media (prefers-color-scheme: dark) { :root {
  --bg: #111827; --fg: #e5e7eb; --muted: #9ca3af; --faint: #9ca3af; --line: #374151; --soft: #1f2937;
  --blue: #60a5fa; --purple: #a78bfa; --green: #4ade80; --red: #f87171; --amber: #fbbf24; --grey: #9ca3af;
} }
* { box-sizing: border-box; }
body { margin: 0 auto; padding: 24px; max-width: 1400px; background: var(--bg); color: var(--fg);
  font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
h1 { font-size: 24px; margin: 0 0 4px; }
h2 { font-size: 18px; margin: 40px 0 12px; padding-bottom: 4px; border-bottom: 1px solid var(--line); display: flex; gap: 12px; align-items: baseline; }
h2 button { font: inherit; font-size: 12px; font-weight: 400; color: var(--blue); background: none; border: 0; padding: 0; cursor: pointer; }
h2 button:first-of-type { margin-left: auto; }
a { color: var(--blue); text-decoration: none; } a:hover { text-decoration: underline; }
code { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; background: var(--soft); padding: 1px 4px; border-radius: 3px; overflow-wrap: anywhere; }
.sub, .note { color: var(--muted); } .note { font-size: 13px; }
.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
nav { margin: 8px 0 0; font-size: 13px; } nav a { margin-right: 14px; }
.legend { margin: 16px 0 0; font-size: 13px; color: var(--muted); line-height: 2; }
.legend b { color: var(--fg); margin-right: 4px; } .legend span.g { margin-right: 18px; white-space: nowrap; }

.chip { display: inline-block; font-size: 11px; line-height: 16px; padding: 0 6px; border-radius: 9px; border: 1px solid; white-space: nowrap; vertical-align: 1px; }
.s-open { color: var(--blue); } .s-draft { color: var(--grey); } .s-merged { color: var(--green); }
.s-closed { color: var(--bg); background: var(--grey); border-color: var(--grey); }
.s-legacy { color: var(--bg); background: var(--amber); border-color: var(--amber); }
.pr-high { color: var(--red); font-weight: 600; } .pr-medium { color: var(--amber); } .pr-low { color: var(--grey); }
.s-unpublished { color: var(--purple); } .s-missing { color: var(--red); border-style: dashed; }
.b-stale, .b-contested { color: var(--amber); } .b-nowinner { color: var(--red); border-style: dashed; } .b-dropped { color: var(--grey); }
.b-patches { color: var(--purple); border-style: dotted; }

.msc { white-space: nowrap; font-weight: 600; }
.p-replace .msc, .p-replace.msc { font-weight: 400; color: var(--muted); }
.p-remove .msc, .p-remove.msc { font-weight: 400; color: var(--faint); text-decoration: line-through; }
.p-undecided .msc::after, .p-undecided.msc::after { content: " ?"; color: var(--amber); font-weight: 700; }
a.msc.p-continue, a.msc.p-undecided { color: var(--blue); }

.summary { display: flex; flex-wrap: wrap; gap: 12px; margin: 20px 0 8px; }
.stat { border: 1px solid var(--line); border-radius: 8px; padding: 8px 14px; min-width: 110px; }
.stat b { display: block; font-size: 22px; line-height: 1.2; }
.bar { display: block; width: 100%; height: 14px; border-radius: 4px; margin: 12px 0 4px; }
.o-decided { fill: var(--green); color: var(--green); } .o-contested { fill: var(--amber); color: var(--amber); }
.o-nowinner { fill: var(--red); color: var(--red); } .o-dropped { fill: var(--grey); color: var(--grey); }

/* Rows that unfold: a <details> whose <summary> is a grid row; .head is the column header with the same tracks. */
.row { display: grid; gap: 0 12px; padding: 6px 8px; align-items: start; }
.mscs .row { grid-template-columns: 12px 84px minmax(180px, 2fr) 190px 70px minmax(180px, 2fr); }
.features .row { grid-template-columns: 12px minmax(180px, 2fr) minmax(170px, 1.5fr) minmax(250px, 1.7fr) repeat(6, 44px) minmax(120px, 1.3fr); gap: 0 8px; }
.head { position: sticky; top: 0; z-index: 1; background: var(--bg); border-bottom: 1px solid var(--line); font-size: 12px; font-weight: 600; color: var(--muted); align-items: end; }
.group { background: var(--soft); padding: 6px 8px; font-size: 13px; font-weight: 600; border-bottom: 1px solid var(--line); }
.group .note { font-weight: 400; margin-left: 8px; }
/* The gap between the priorities of the MSC list. */
.group.prio { margin-top: 36px; border-left: 4px solid currentColor; } .head + .group.prio { margin-top: 0; }
.group.prio > span:first-child { color: var(--fg); }
details { border-bottom: 1px solid var(--line); scroll-margin-top: 40px; }
summary { cursor: pointer; list-style: none; } summary::-webkit-details-marker { display: none; }
summary::before { content: "▸"; color: var(--muted); } details[open] > summary::before { content: "▾"; }
summary:hover, details[open] > summary { background: var(--soft); }
details:target > summary { box-shadow: inset 3px 0 0 var(--blue); }
.body { padding: 10px 8px 16px 28px; }
.impl { text-align: center; font-size: 11px; line-height: 1.15; } summary .impl { font-size: 15px; line-height: 1.3; } .impl.old { color: var(--faint); }
.fname { font: 600 13px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--blue); }
.others > div { margin-bottom: 2px; white-space: nowrap; }

.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
.card { border: 1px solid var(--line); border-left: 4px solid var(--line); border-radius: 6px; padding: 10px 12px; break-inside: avoid; background: var(--bg); max-width: 900px; }
.card.p-continue { border-left-color: var(--blue); }
.card.p-replace, .card.p-remove { background: var(--soft); }
.card.p-undecided { border-style: dashed; border-left-style: dashed; border-left-color: var(--amber); }
.card h4 { margin: 0 0 2px; font-size: 14px; }
.card p { margin: 4px 0; } dl { margin: 8px 0 0; display: grid; grid-template-columns: max-content 1fr; gap: 3px 10px; font-size: 13px; }
dt { color: var(--muted); } dd { margin: 0; min-width: 0; }
.plan { font-weight: 600; }
.part { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); }
.part h5 { margin: 0; font-size: 13px; font-weight: 400; }

@media (max-width: 900px) {
  .row.head, summary .impl { display: none; }
  .mscs summary.row, .features summary.row { display: block; } summary::before { float: left; margin-right: 6px; }
  summary.row > span { margin-right: 8px; }
  .body { padding-left: 8px; }
}
@media print {
  @page { size: landscape; margin: 12mm; }
  body { padding: 0; font-size: 11px; max-width: none; } .head { position: static; } nav, h2 button { display: none; }
  a { color: inherit; } .card a[href^="http"]::after { content: " (" attr(href) ")"; font-weight: 400; font-size: 10px; }
}
`;

// Opens the row the location hash points to (no browser opens a targeted <details> itself), adds
// "expand all / collapse all", and unfolds the features for printing. The page works without it.
const SCRIPT = `
function openTarget() {
  var t = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!t) return;
  for (var d = t.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
  t.scrollIntoView();
}
addEventListener("hashchange", openTarget); openTarget();
document.querySelectorAll("section[data-rows]").forEach(function (s) {
  [["expand all", true], ["collapse all", false]].forEach(function (b) {
    var el = document.createElement("button"); el.type = "button"; el.textContent = b[0];
    el.onclick = function () { s.querySelectorAll("details").forEach(function (d) { d.open = b[1]; }); };
    s.querySelector("h2").append(el);
  });
});
var before;
addEventListener("beforeprint", function () {
  before = [].map.call(document.querySelectorAll("details"), function (d) { return [d, d.open]; });
  before.forEach(function (p) { p[0].open = !!p[0].closest(".features"); });
});
addEventListener("afterprint", function () { (before || []).forEach(function (p) { p[0].open = p[1]; }); });
`;

const PRIORITY_NOTES = {
  high: "the core: needed for a specced MVP",
  medium: "needed by the widgets in use today",
  low: "later, or on its way out",
};

/**
 * Renders the whole page. `source`: the markdown's path as shown on the page.
 * `linkBase`: what a repository path (written relative to the repository root) is appended to:
 * the relative path from the page to the root, or a URL.
 */
export function render(doc, source, linkBase = "../../") {
  const mscs = derive(doc);
  const features = doc.areas.flatMap((a) => a.features);
  const byName = new Map(features.map((f) => [f.name, f]));
  const href = (path) => (/^https?:/.test(path) ? path : `${linkBase}${path}`);
  const priority = (e) => `<span class="chip pr-${e.priority}">${e.priority}</span>`;
  const state = (e) => `<span class="chip s-${e.state}">${e.state}</span>`;
  const stale = (e) => (e.stale ? ` <span class="chip b-stale" title="no activity since ${e.updated}">stale ${e.updated.slice(0, 4)}</span>` : "");
  const patchChip = (n) => (n ? ` <span class="chip b-patches" title="pending changes written in this repository">${n} patch${n > 1 ? "es" : ""}</span>` : "");
  const short = (e) => (e.id === "MSCXXXX" ? e.title : e.id);
  /** An MSC by number (or title), styled by its plan in that feature: plain text in a row, a link in a body. */
  const mscText = (e) => `<span class="msc p-${e.plan}">${e.id === "MSCXXXX" ? "no number" : e.id}</span>`;
  const mscLink = (e) => `<a class="msc p-${e.plan}" href="#${e.mscAnchor}" title="${esc(`${e.title} (${e.plan})`)}">${text(short(e))}</a>`;
  const outcomeChip = (f) =>
    f.outcome === "decided" ? "" : ` <span class="chip b-${f.outcome.replace(" ", "")}" title="${OUTCOMES[f.outcome]}">${f.outcome}</span>`;
  const count = (list, pred) => list.filter(pred).length;
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : "");
  const depends = (list) => list.map((d) => (/^MSC\d+$/.test(d) ? `<a href="https://github.com/matrix-org/matrix-spec-proposals/pull/${d.slice(3)}">${d}</a>` : esc(d))).join(", ");
  const textLink = (e) => row(e.state === "missing" ? "evidence" : "text", `<a href="${esc(href(e.link))}">${esc(e.link.replace(/^https:\/\/github\.com\/matrix-org\//, ""))}</a>`);
  /** What an MSC is and does in one feature. */
  const part = (e) => `
    ${row("plan", `<span class="plan">${e.plan}</span>${e.planNote ? ` – ${text(e.planNote)}` : ""}`)}
    ${row("next", text(e.next))}
    ${row("capabilities", e.capabilities.length ? e.capabilities.map((c) => `<code>${esc(c)}</code>`).join("<br>") : `none${e.capabilitiesNote ? ` – ${text(e.capabilitiesNote)}` : ""}`)}
    ${row("implemented", e.implementations.length ? e.implementations.map((i) => esc(i.name) + (i.note ? ` <span class="note">(${text(i.note)})</span>` : "")).join(", ") : "nowhere")}
    ${row("patches", e.patches.map((p) => `<a href="${esc(href(p))}">${esc(p)}</a>`).join("<br>"))}`;

  // --- summary
  const byOutcome = Object.keys(OUTCOMES).map((o) => [o, count(features, (f) => f.outcome === o)]);
  let x = 0;
  const bar = byOutcome.map(([o, n]) => {
    const r = `<rect class="o-${o.replace(" ", "")}" x="${x}" y="0" width="${n}" height="1"><title>${o}: ${n}</title></rect>`;
    x += n;
    return r;
  }).join("");
  const patchFiles = new Set(mscs.flatMap((m) => m.entries.flatMap((e) => e.patches)));
  const summary = `
<div class="summary">
  <div class="stat"><b>${count(mscs, (m) => m.id !== "MSCXXXX")}</b>MSCs with a number</div>
  <div class="stat"><b>${count(mscs, (m) => m.state === "unpublished")}</b>unpublished drafts</div>
  <div class="stat"><b>${count(mscs, (m) => m.state === "missing")}</b>MSCs missing</div>
  <div class="stat"><b>${count(mscs, (m) => m.state === "legacy")}</b>legacy MSCs to convert</div>
  <div class="stat"><b>${count(mscs, (m) => m.stale)}</b>stale MSCs</div>
  <div class="stat"><b>${patchFiles.size}</b>pending patches</div>
  <div class="stat"><b>${features.length}</b>features</div>
</div>
<svg class="bar" viewBox="0 0 ${features.length} 1" preserveAspectRatio="none" role="img" aria-label="Features by outcome">${bar}</svg>
<div class="note">Features: ${byOutcome.map(([o, n]) => `<span class="o-${o.replace(" ", "")}">■</span> ${n} ${o} <span class="sub">(${OUTCOMES[o]})</span>`).join(" &nbsp; ")}</div>`;

  // --- MSC list: a row per MSC; opened, the MSC's card with the other MSCs of its feature(s)
  const sameFeature = (e) => {
    const rest = byName.get(e.feature).mscs.filter((o) => o !== e);
    return row("same feature", rest.length ? rest.map(mscLink).join(", ") : `<span class="note">no other MSC</span>`);
  };
  const featureLink = (e) => `<a href="#${e.feature}"><code>${e.feature}</code></a>`;
  const mscCard = (m) => {
    const [first] = m.entries;
    const one = m.entries.length === 1;
    const dependsOn = [...new Set(m.entries.flatMap((e) => e.dependsOn))];
    return `
<div class="card${one ? ` p-${first.plan}` : ""}">
  <h4>${m.id === "MSCXXXX" ? "" : `${m.id}: `}${text(m.title)}</h4>
  <div>${state(m)}${stale(m)} <span class="note">${text(first.stateNote)}</span></div>
  ${one ? `<p>${text(first.description)}</p>` : ""}
  <dl>
    ${row("priority", priority(m))}
    ${one ? row("feature", featureLink(first)) + part(first) + sameFeature(first) : ""}
    ${row("depends on", depends(dependsOn))}
    ${row("updated", esc(m.updated))}
    ${textLink(first)}
  </dl>${one ? "" : m.entries.map((e) => `
  <div class="part">
    <h5>In ${featureLink(e)}: ${text(e.description)}</h5>
    <dl>${part(e)}${sameFeature(e)}</dl>
  </div>`).join("")}
</div>`;
  };
  const mscRow = (m) => `
<details id="${m.anchor}">
  <summary class="row">
    <span class="msc">${m.id === "MSCXXXX" ? "–" : m.id}</span>
    <span>${text(m.title)}</span>
    <span>${state(m)}${stale(m)}${patchChip(new Set(m.entries.flatMap((e) => e.patches)).size)}</span>
    <span class="note">${esc(m.updated)}</span>
    <span>${m.entries.map((e) => `<code>${e.feature}</code> <span class="note">${e.plan}</span>`).join(", ")}</span>
  </summary>
  <div class="body">${mscCard(m)}</div>
</details>`;
  // Grouped by priority, so the top of the list is what to work on. In a group: newest number
  // first, then the ones without a number (drafts in this repository, features without an MSC).
  const mscList = `
<div class="row head"><span></span><span>MSC</span><span>Title</span><span>State</span><span>Updated</span><span>Feature and plan</span></div>
${PRIORITIES.map((p) => {
    const group = mscs.filter((m) => m.priority === p);
    return group.length ? `<div class="group prio pr-${p}"><span>${p[0].toUpperCase()}${p.slice(1)} priority</span><span class="note">${PRIORITY_NOTES[p]} · ${group.length}</span></div>${group.map(mscRow).join("")}` : "";
  }).join("\n")}`;

  // --- feature list: a row per feature; opened, a card per MSC of the feature
  const implCell = (f, name) => {
    const inWinner = f.winner?.implementations.find((i) => i.name === name);
    const inOther = f.others.flatMap((e) => e.implementations.filter((i) => i.name === name).map((i) => ({ ...i, e })))[0];
    const cell = (cls, dot, says) => `<span class="impl${cls}" title="${esc(`${name}: ${says}`)}">${dot}<span class="vh">${esc(`${name}: ${says}`)}</span></span>`;
    if (inWinner) return cell("", "●", `implements ${short(f.winner)}${inWinner.note ? ` (${inWinner.note.replace(/`/g, "")})` : ""}`);
    if (inOther) return cell(" old", "○", `implements only ${short(inOther.e)}, which is not the MSC that continues`);
    return `<span class="impl"></span>`;
  };
  const entryCard = (e) => `
<div class="card p-${e.plan}">
  <h4><a href="#${e.mscAnchor}">${e.id === "MSCXXXX" ? "" : `${e.id}: `}${text(e.title)}</a></h4>
  <div>${state(e)}${stale(e)} <span class="note">${text(e.stateNote)}</span></div>
  <p>${text(e.description)}</p>
  <dl>${row("priority", priority(e))}${part(e)}
    ${row("depends on", depends(e.dependsOn))}
    ${row("updated", esc(e.updated))}
    ${textLink(e)}
  </dl>
</div>`;
  const featureRow = (f) => `
<details id="${f.name}">
  <summary class="row">
    <span><span class="fname">${f.name}</span><br><span class="note">${text(f.summary)}</span></span>
    <span>${f.winner ? `${mscText(f.winner)} ${state(f.winner)}${stale(f.winner)}<br><span class="note">${text(f.winner.title)}</span><br>` : ""}${outcomeChip(f)}${patchChip(new Set(f.mscs.flatMap((e) => e.patches)).size)}</span>
    <span class="others">${f.others.map((e) => `<div class="p-${e.plan}">${mscText(e)} ${state(e)}${stale(e)} <span class="note">${e.plan}</span></div>`).join("")}</span>
    ${IMPLEMENTATIONS.map((n) => implCell(f, n)).join("")}
    <span class="note">${text(f.winner ? f.winner.next || f.winner.planNote : f.mscs.map((e) => e.next || e.planNote).filter(Boolean)[0] ?? "")}</span>
  </summary>
  <div class="body"><div class="cards">${[f.winner, ...f.others].filter(Boolean).map(entryCard).join("")}</div></div>
</details>`;
  const featureList = `
<div class="row head"><span></span><span>Feature</span><span>MSC that continues</span><span>Other MSCs</span>${IMPLEMENTATIONS.map((n) => `<span class="impl">${esc(n).replace(/-/g, "-<wbr>").replace(/ /g, "<br>")}</span>`).join("")}<span>Note</span></div>
${doc.areas.map((a) => `<div class="group">${esc(a.name)}</div>${a.features.map(featureRow).join("")}`).join("\n")}
<p class="note">● implements the MSC that continues &nbsp; ○ implements only an MSC that is replaced, removed or undecided &nbsp; Hover a dot for details.</p>`;

  return `<!DOCTYPE html>
<!-- Generated by spec/are_we_widget_yet/overview.mjs from ${esc(source)}. Do not edit: change the markdown and run the script. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)}</title>
<style>${CSS}</style>
</head>
<body>
<h1>${esc(doc.title)}</h1>
<div class="sub">Every widget MSC, published or not, and the feature it provides. MSC states read ${esc(doc.statesRead)}. Source: <a href="${esc(/^https?:/.test(linkBase) ? linkBase + source : source)}">${esc(source)}</a></div>
<nav><a href="#mscs">MSCs</a><a href="#features">Features</a></nav>
<div class="legend">
  <span class="g"><b>State</b> ${STATES.map((s) => `<span class="chip s-${s}">${s}</span>`).join(" ")}</span>
  <span class="g"><b>Priority</b> ${PRIORITIES.map((p) => `<span class="chip pr-${p}">${p}</span>`).join(" ")}</span>
  <span class="g"><b>Plan</b> <span class="msc p-continue">continue</span> · <span class="msc p-replace">replace</span> · <span class="msc p-remove">remove</span> · <span class="msc p-undecided">undecided</span></span>
  <span class="g"><span class="chip b-stale">stale</span> open or draft, no activity for 18 months</span>
  <br><span class="chip s-legacy">legacy</span> still written in the legacy action and capability format: convert to MSC4412 first &nbsp; <span class="chip s-unpublished">unpublished</span> a draft only in this repository &nbsp; <span class="chip s-missing">missing</span> implemented, no proposal text &nbsp; <span class="chip s-merged">merged</span> accepted; no widget MSC is in the spec yet &nbsp; <span class="chip b-patches">patches</span> changes to the MSC written here, not proposed upstream
</div>
${summary}
<section class="mscs" data-rows>
<h2 id="mscs">MSCs <span class="note">click a row for the details</span></h2>
${mscList}
</section>
<section class="features" data-rows>
<h2 id="features">Features <span class="note">click a row for its MSCs</span></h2>
${featureList}
</section>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const shown = (path) => relative(process.cwd(), path);
  const doc = parse(readFileSync(input, "utf8"));
  for (const w of doc.warnings) console.error(`${shown(input)}:${w} (warning)`);
  if (doc.errors.length) {
    for (const e of doc.errors) console.error(`${shown(input)}:${e}`);
    console.error(`${doc.errors.length} error(s); nothing written`);
    process.exit(1);
  }
  // A hosted page (--repo-url) links into the repository; a local one links the files next to it.
  const toRoot = relative(dirname(output), root).split("\\").join("/");
  const html = repoUrl
    ? render(doc, relative(root, input).split("\\").join("/"), `${repoUrl}/`)
    : render(doc, relative(dirname(output), input).split("\\").join("/"), toRoot ? `${toRoot}/` : "");
  const features = doc.areas.reduce((n, a) => n + a.features.length, 0);
  const entries = doc.areas.reduce((n, a) => n + a.features.reduce((k, f) => k + f.mscs.length, 0), 0);
  const counts = `${doc.areas.length} areas, ${features} features, ${entries} entries`;
  if (checkOnly) {
    console.log(`ok: ${counts}`);
  } else {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, html);
    console.log(`${shown(output)}: ${counts}`);
  }
}
