/* Project Tracker (PJT). Projects, phases, milestones and a timeline. Every PDT project is a PJT project;
   production and dispatch numbers come from PDT (only for people with PDT access), tasks are ordinary TT tasks. */
{
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const TT = () => window.TT;
const api = () => TT().api;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = n => TT().ic(n);
const toast = m => TT().toast(m);
const allow = k => TT().allow(k);
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = () => iso(new Date());
const D = s => new Date(s.slice(0, 10) + "T12:00:00");
const dd = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const addD = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const fd = s => { if (!s) return ""; const [y, m, d] = s.slice(0, 10).split("-"); return `${d}-${MON[+m - 1]}-${y.slice(2)}`; };
const num = v => +v || 0;
const sum = a => a.reduce((x, y) => x + num(y), 0);
const nf = n => Math.round(num(n)).toLocaleString("en-IN");
const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const ST = ["Planning", "Active", "On hold", "Done", "Cancelled"];

const S = { loaded: false, loading: false, failed: "", projects: [], phases: [], ms: [], tasks: [], tab: ls.get("pj-tab") || "list", sel: null,
  filt: ls.get("pj-filt") || "live", q: "", zoom: ls.get("pj-zoom") || "month", sub: false, form: null };
const canEdit = () => allow("pj_edit");
const pById = id => S.projects.find(p => p.id === id);
const pName = p => p ? (p.name || p.code || "") : "";
const phasesOf = id => S.phases.filter(f => f.project_id === id).sort((a, b) => (a.sort - b.sort) || (a.start_date || "9").localeCompare(b.start_date || "9") || a.id - b.id);
const msOf = id => S.ms.filter(m => m.project_id === id).sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || a.id - b.id);
const tasksOf = id => S.tasks.filter(t => t.pj_id === id);
const isOpenT = t => t.status !== "Completed" && t.status !== "Dropped";
const live = p => p.status === "Active" || p.status === "Planning" || p.status === "On hold";
const person = id => (TT().people() || []).find(x => x.id === id);

/* ---------- data ---------- */
async function load(silent) {
  if (S.loading) return; S.loading = true;
  try {
    const d = await api().pjLoad();
    S.projects = d.projects || []; S.phases = d.phases || []; S.ms = d.milestones || []; S.tasks = d.tasks || [];
    S.loaded = true; S.failed = "";
  } catch (e) { S.failed = (e && e.message) || "Could not load projects"; if (!silent) toast(S.failed); }
  S.loading = false;
  if (!S.sub && api().pjSubscribe) { S.sub = true; api().pjSubscribe(() => { clearTimeout(load.t); load.t = setTimeout(() => load(true), 400); }); }
  if (TT().view() === "projects" && !busy()) TT().render();
}
function ensure(again) { if (!S.loaded) { if (!S.loading && !S.failed) load(true); } else if (again) { clearTimeout(load.t); load.t = setTimeout(() => load(true), 300); } return S.loaded; }
function busy() { if (S.force) return false; const a = document.activeElement; return !!(a && a.closest && a.closest("#pj") && a.matches("input, select, textarea")); }
const pdOk = () => allow("production") && window.PD && PD.data;

/* production and dispatch, month by month, for the PDT project behind a PJT project */
function monthly(p) {
  if (!p.pd_project_id || !pdOk()) return null;
  PD.ensure(); const pd = PD.data(); if (!pd) return [];
  const M = new Map();
  pd.plans.filter(x => x.project_id === p.pd_project_id).forEach(x => {
    const c = pd.calc(x), k = x.month, r = M.get(k) || { month: k, target: 0, pplan: 0, prod: 0, dplan: 0, disp: 0 };
    r.target += c.target; r.pplan += c.pplanned; r.prod += c.prod; r.dplan += c.planned; r.disp += c.disp; M.set(k, r);
  });
  return [...M.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/* ---------- progress and health ---------- */
function stats(p) {
  const F = phasesOf(p.id), M = msOf(p.id), T = tasksOf(p.id).filter(t => t.status !== "Dropped"), t0 = TODAY();
  const tDone = T.filter(t => t.status === "Completed").length, tOd = T.filter(t => isOpenT(t) && t.due_date && t.due_date < t0).length;
  const mDone = M.filter(m => m.done).length, mLate = M.filter(m => !m.done && m.due && m.due < t0).length;
  const next = M.find(m => !m.done) || null;
  const w = f => f.start_date && f.end_date ? dd(f.start_date, f.end_date) + 1 : 1;
  const pct = F.length ? Math.round(sum(F.map(f => f.progress * w(f))) / sum(F.map(w))) : T.length ? Math.round(tDone * 100 / T.length) : M.length ? Math.round(mDone * 100 / M.length) : 0;
  const fLate = F.filter(f => f.progress < 100 && f.end_date && f.end_date < t0).length;
  const fBehind = F.filter(f => f.progress < 100 && f.start_date && f.end_date && f.start_date <= t0 && f.end_date >= t0 && (dd(f.start_date, t0) + 1) * 100 / w(f) - f.progress > 25).length;
  const span = projSpan(p);
  const late = live(p) && p.end_date && p.end_date < t0 && pct < 100;
  const planned = F.length || M.length || T.length || p.end_date;
  const health = !live(p) ? p.status : late ? "Late" : tOd || mLate || fLate || fBehind ? "At risk" : p.status === "Planning" ? "Planning" : p.status === "On hold" ? "On hold" : !planned ? "No plan" : "On track";
  return { F, M, T, tDone, tOd, mDone, mLate, next, pct, fLate, fBehind, health, span };
}
const HK = { "No plan": "hold", "On track": "ok", "At risk": "warn", Late: "bad", Done: "done", Planning: "hold", "On hold": "hold", Cancelled: "hold" };
const pill = h => `<span class="pj-h ${HK[h] || "hold"}">${esc(h)}</span>`;
function projSpan(p) {
  const ds = [p.start_date, p.end_date, ...phasesOf(p.id).flatMap(f => [f.start_date, f.end_date]), ...msOf(p.id).map(m => m.due)].filter(Boolean).sort();
  return ds.length ? [p.start_date || ds[0], p.end_date || ds[ds.length - 1]] : null;
}

/* ---------- timeline (Gantt) ---------- */
const ZOOM = { week: 22, month: 6, quarter: 2.2 };
const ZL = [["week", "Weeks"], ["month", "Months"], ["quarter", "Quarters"]];
/* rows: { label, sub, cls, start, end, pct, ms (a single date), attrs, dot } */
function gantt(rows, extraDates) {
  const ds = [...rows.flatMap(r => [r.start, r.end, r.ms]), ...(extraDates || [])].filter(Boolean).sort();
  if (!ds.length) return `<div class="empty">Add dates to phases, milestones or tasks to see them on the timeline.</div>`;
  let ppd = ZOOM[S.zoom] || ZOOM.month; const t0 = TODAY();
  let a = ds[0] < t0 && dd(ds[0], t0) < 400 ? ds[0] : ds[0], b = ds[ds.length - 1];
  if (t0 > b && dd(b, t0) < 60) b = t0; if (t0 < a && dd(t0, a) < 60) a = t0;
  a = addD(a.slice(0, 8) + "01", 0); const be = D(b); be.setMonth(be.getMonth() + 1, 0); b = iso(be); /* whole months */
  const days = dd(a, b) + 1; if (S.gw && days * ppd < S.gw) ppd = S.gw / days; /* short timelines stretch to fill the card */
  const W = Math.round(days * ppd), X = s => Math.round(dd(a, s) * ppd);
  /* month (or quarter) columns */
  const cols = []; let c = a;
  while (c <= b) { const d = D(c), nx = new Date(d.getFullYear(), d.getMonth() + 1, 1), e = iso(nx) > b ? addD(b, 1) : iso(nx);
    cols.push({ x: X(c), w: Math.round(dd(c, e) * ppd), l: S.zoom === "quarter" ? (d.getMonth() % 3 === 0 ? `Q${Math.floor(((d.getMonth() + 9) % 12) / 3) + 1} ${MON[d.getMonth()]}'${String(d.getFullYear()).slice(2)}` : "") : `${MON[d.getMonth()]}${S.zoom === "week" || d.getMonth() === 0 || c === a ? " " + String(d.getFullYear()).slice(2) : ""}`, q: S.zoom !== "quarter" || d.getMonth() % 3 === 0 }); c = e; }
  const weeks = []; if (S.zoom === "week") { let w = a; const wd = D(w).getDay(); w = addD(w, (8 - wd) % 7); while (w <= b) { weeks.push({ x: X(w), l: +w.slice(8) }); w = addD(w, 7); } }
  const bar = r => {
    if (r.ms) return `<span class="gt-ms ${r.cls || ""}" style="left:${X(r.ms) + ppd / 2}px" title="${esc(r.tip || r.label)}"${r.attrs || ""}></span>`;
    if (!r.start && !r.end) return "";
    const s = r.start || r.end, e = r.end || r.start, l = X(s), w = Math.max(Math.round(ppd), Math.round((dd(s, e) + 1) * ppd));
    return `<span class="gt-bar ${r.cls || ""}${r.dot ? " dot" : ""}" style="left:${l}px;width:${w}px" title="${esc(r.tip || r.label)}"${r.attrs || ""}>${r.pct != null ? `<i style="width:${Math.max(0, Math.min(100, r.pct))}%"></i>` : ""}${w > 70 && r.inl ? `<b>${esc(r.inl)}</b>` : ""}</span>`;
  };
  const tx = t0 >= a && t0 <= b ? X(t0) + ppd / 2 : null;
  return `<div class="gt" style="--gw:${W}px"><div class="gt-in">
    <div class="gt-hd"><div class="gt-l gt-lh">${S.zoom === "week" ? "" : ""}</div><div class="gt-t">${cols.map(c => `<span class="gt-m${c.q ? "" : " nq"}" style="left:${c.x}px;width:${c.w}px">${esc(c.l)}</span>`).join("")}${weeks.map(w => `<span class="gt-w" style="left:${w.x}px">${w.l}</span>`).join("")}</div></div>
    <div class="gt-body"><div class="gt-grid">${cols.filter(c => c.q).map(c => `<span style="left:${c.x}px"></span>`).join("")}${tx != null ? `<span class="gt-today" style="left:${tx}px"><b>Today</b></span>` : ""}</div>
    ${rows.map(r => `<div class="gt-row ${r.rc || ""}"><div class="gt-l"${r.lattrs || ""}><span class="gt-lt">${r.label}</span>${r.sub ? `<span class="gt-ls">${r.sub}</span>` : ""}</div><div class="gt-t">${bar(r)}${(r.extra || []).map(bar).join("")}</div></div>`).join("")}
    </div></div></div>`;
}
const zoomSeg = () => `<div class="seg pj-zoom" role="group" aria-label="Zoom">${ZL.map(([k, l]) => `<button class="${S.zoom === k ? "on" : ""}" data-pj="zoom" data-v="${k}">${l}</button>`).join("")}</div>`;

/* ---------- pages ---------- */
const TABS = [["list", "Projects", "gantt"], ["timeline", "Timeline", "cal"]];
function tabs() { const cur = S.sel ? "list" : S.tab; return TABS.map(([k, l, i]) => [k, l, i, k === cur]); }
function head() {
  if (S.sel && pById(S.sel)) { const p = pById(S.sel); return [pName(p), [p.code && p.name ? p.code : "", p.customer].filter(Boolean).join(" · ")]; }
  return S.tab === "timeline" ? ["Timeline", "Every project on one calendar"] : ["Projects", "Phases, milestones, tasks and production for each project"];
}
function view() {
  if (!S.loaded) { ensure(); return `<div id="pj" class="card pj-empty">${S.failed ? `<b>${esc(S.failed)}</b><p class="sub">If this keeps happening, ask your admin to check that the Project Tracker is switched on for you.</p><button class="btn" data-pj="retry">Try again</button>` : `<div class="sub">Loading projects…</div>`}</div>`; }
  if (S.sel && !pById(S.sel)) S.sel = null;
  return `<div id="pj">${S.sel ? vProject(pById(S.sel)) : S.tab === "timeline" ? vTimeline() : vList()}</div>`;
}
function filtered() {
  const q = S.q.trim().toLowerCase();
  return S.projects.filter(p => (S.filt === "all" || (S.filt === "live" ? live(p) : S.filt === "done" ? !live(p) : true)) && (!q || [p.name, p.code, p.customer].join(" ").toLowerCase().includes(q)))
    .sort((a, b) => (live(b) - live(a)) || (a.end_date || "9").localeCompare(b.end_date || "9") || pName(a).localeCompare(pName(b)));
}
function toolbar(withNew) {
  const n = k => k === "all" ? S.projects.length : S.projects.filter(p => k === "live" ? live(p) : !live(p)).length;
  return `<div class="pj-bar"><div class="seg">${[["live", "In progress"], ["done", "Closed"], ["all", "All"]].map(([k, l]) => `<button class="${S.filt === k ? "on" : ""}" data-pj="filt" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>
    <label class="search pj-q">${ic("search")}<input id="pj-q" placeholder="Search projects" value="${esc(S.q)}" autocomplete="off"></label>
    ${withNew && canEdit() ? `<button class="btn pri" data-pj="new">${ic("plus")} New project</button>` : ""}</div>`;
}
function vList() {
  const L = filtered(), all = S.projects.filter(p => p.status === "Active").map(stats);
  let h = `<div class="kpis pj-kpis five"><div class="kpi"><b>${all.length}</b><span>Active</span></div><div class="kpi"><b>${all.filter(s => s.health === "On track").length}</b><span>On track</span></div><div class="kpi"><b>${all.filter(s => s.health === "At risk").length}</b><span>At risk</span></div><div class="kpi"><b>${all.filter(s => s.health === "Late").length}</b><span>Late</span></div><div class="kpi"><b>${all.filter(s => s.health === "No plan").length}</b><span>No plan yet</span></div></div>`;
  h += toolbar(true);
  if (!L.length) return h + `<div class="card"><div class="empty">${S.projects.length ? "No projects match." : canEdit() ? "No projects yet. Add one here, or add a project in PDT and it appears here." : "No projects yet."}</div></div>`;
  const pdOn = pdOk() && L.some(p => p.pd_project_id), mk = TODAY().slice(0, 8) + "01";
  const thisM = p => { const m = monthly(p); const r = m && m.find(x => x.month === mk); return r ? `${nf(r.prod)} / ${nf(r.target)}` : ""; };
  h += `<div class="card pj-tbl"><div class="pj-lh"><span>Project</span><span>Health</span><span>Progress</span><span>Dates</span><span>Next milestone</span>${pdOn ? `<span title="Produced / target this month, from PDT">This month</span>` : ""}</div>
    ${L.map(p => { const s = stats(p), mg = person(p.manager); return `<button class="pj-lr${pdOn ? " pd" : ""}" data-pj="open" data-id="${p.id}">
      <span class="pj-ln"><b>${esc(pName(p))}</b><span class="sub">${[p.name && p.code ? p.code : "", p.customer, mg ? mg.full_name || mg.email : ""].filter(Boolean).map(esc).join(" · ")}${p.pd_project_id ? ` <span class="pj-pd" title="Also in PDT">PDT</span>` : ""}</span></span>
      <span>${pill(s.health)}</span>
      <span class="pj-pg"><span class="prog"><i style="width:${s.pct}%"></i></span><b>${s.pct}%</b></span>
      <span class="pj-dt">${s.span ? `${fd(s.span[0])} to ${fd(s.span[1])}` : `<span class="sub nil">No dates</span>`}</span>
      <span class="pj-nx${s.next ? "" : " nil"}">${s.next ? `${esc(s.next.name)}${s.next.due ? ` <span class="${s.next.due < TODAY() ? "bad" : "sub"}">${fd(s.next.due)}</span>` : ""}` : `<span class="sub">None</span>`}</span>
      ${pdOn ? `<span class="pj-tm">${p.pd_project_id ? (thisM(p) ? `<span class="pj-tml">This month </span>${thisM(p)}` : `<span class="sub nil">Not planned this month</span>`) : ""}</span>` : ""}
    </button>`; }).join("")}</div>`;
  return h;
}
function vTimeline() {
  const L = filtered(), t0 = TODAY();
  const rows = L.filter(p => projSpan(p)).map(p => { const s = stats(p), sp = s.span;
    return { label: `<a href="#projects" data-pj="open" data-id="${p.id}">${esc(pName(p))}</a>`, sub: pill(s.health), start: sp[0], end: sp[1], pct: s.pct, cls: "p-" + (HK[s.health] || "hold"), inl: `${s.pct}%`, tip: `${pName(p)}: ${fd(sp[0])} to ${fd(sp[1])}, ${s.pct}% done`, attrs: ` data-pj="open" data-id="${p.id}"`,
      extra: s.M.filter(m => m.due).map(m => ({ ms: m.due, cls: m.done ? "done" : m.due < t0 ? "late" : "", tip: `${m.name} · ${fd(m.due)}${m.done ? " · done" : ""}` })) }; });
  const nod = L.filter(p => !projSpan(p));
  return toolbar(false) + `<div class="card pj-gcard"><div class="pj-gh"><span class="sub">${pl(rows.length, "project")} with dates</span>${zoomSeg()}</div>${rows.length ? gantt(rows) : `<div class="empty">No project has dates yet.</div>`}</div>`
    + (nod.length ? `<details class="card pj-nodc"><summary>${pl(nod.length, "project")} with no dates yet</summary><div class="pj-nod">${nod.map(p => `<button class="tag" data-pj="open" data-id="${p.id}">${esc(pName(p))}</button>`).join("")}</div></details>` : "");
}
function vProject(p) {
  const s = stats(p), own = canEdit(), mg = person(p.manager), t0 = TODAY(), canT = TT().canTasks();
  let h = `<div class="pj-bar"><button class="btn" data-pj="back">${ic("chevl")} All projects</button><span class="row" style="gap:8px">${own ? `<button class="btn" data-pj="edit">Edit</button>` : ""}${canT ? `<button class="btn pri" data-pj="task">${ic("plus")} New task</button>` : ""}</span></div>`;
  h += `<div class="card pj-head"><div class="pj-top"><div><h2>${esc(pName(p))}</h2><div class="pj-facts">${[p.name && p.code ? `Code ${esc(p.code)}` : "", p.customer ? `Customer ${esc(p.customer)}` : "", `Status ${esc(p.status)}`, mg ? `Manager ${esc(mg.full_name || mg.email)}` : "", p.start_date ? `Start ${fd(p.start_date)}` : "", p.end_date ? `Target ${fd(p.end_date)}` : ""].filter(Boolean).map(x => `<span>${x}</span>`).join("")}</div></div>${pill(s.health)}</div>
    ${p.goal ? `<p class="pj-goal">${esc(p.goal)}</p>` : ""}
    <div class="pj-pbar"><div class="prog"><i style="width:${s.pct}%"></i></div><div class="pj-meta"><span>${s.F.length ? `From ${pl(s.F.length, "phase")}` : s.T.length ? `From ${pl(s.T.length, "task")}` : "Add phases to track progress"}</span><b>${s.pct}%</b></div></div>
    <div class="pj-pdl">${p.pd_project_id ? `<span class="pj-pd">PDT</span> Production project. Its plan and output come from PDT.` : own ? `Not in PDT. <button class="btn sm" data-pj="mkprod">Make it a production project</button>` : "Not a production project."}</div></div>`;
  h += `<div class="kpis pj-kpis"><div class="kpi"><b>${s.F.filter(f => f.progress >= 100).length}/${s.F.length}</b><span>Phases done</span></div><div class="kpi"><b>${s.T.filter(isOpenT).length}</b><span>Open tasks${s.tOd ? ` · <span class="bad">${s.tOd} overdue</span>` : ""}</span></div><div class="kpi"><b>${s.mDone}/${s.M.length}</b><span>Milestones${s.mLate ? ` · <span class="bad">${s.mLate} late</span>` : ""}</span></div><div class="kpi"><b class="pj-kn">${s.next ? esc(s.next.name) : "None"}</b><span>${s.next && s.next.due ? `Next milestone · ${fd(s.next.due)}` : "Next milestone"}</span></div></div>`;
  /* timeline: phases with their tasks under them, then tasks with no phase, milestones as diamonds */
  const rows = [], taskRow = t => ({ label: `<a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a>`, sub: esc(t.person_name || t.owner_name || ""), rc: "sm",
    start: t.start_date || t.created_on, end: t.due_date || t.completed_on || t.start_date || t.created_on, cls: "t " + (t.status === "Completed" ? "done" : isOpenT(t) && t.due_date && t.due_date < t0 ? "late" : "open"), dot: !t.due_date,
    tip: `#${t.no} ${t.title} · ${t.status}${t.due_date ? " · due " + fd(t.due_date) : ""}`, attrs: ` data-pj="otask" data-id="${t.id}"` });
  s.F.forEach(f => { const late = f.progress < 100 && f.end_date && f.end_date < t0;
    rows.push({ label: own ? `<a href="#" data-pj="phase" data-id="${f.id}">${esc(f.name)}</a>` : esc(f.name), sub: `${f.progress}%${f.in_charge ? " · " + esc(f.in_charge) : ""}`, start: f.start_date, end: f.end_date, pct: f.progress, cls: "f" + (f.progress >= 100 ? " done" : late ? " late" : ""), inl: f.name, tip: `${f.name}: ${fd(f.start_date)} to ${fd(f.end_date)}, ${f.progress}%`, attrs: own ? ` data-pj="phase" data-id="${f.id}"` : "" });
    s.T.filter(t => t.pj_phase_id === f.id).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")).forEach(t => rows.push(taskRow(t))); });
  const loose = s.T.filter(t => !t.pj_phase_id || !s.F.some(f => f.id === t.pj_phase_id));
  if (loose.length && s.F.length) rows.push({ label: `<span class="sub">Tasks with no phase</span>`, rc: "gap" });
  loose.sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")).forEach(t => rows.push(taskRow(t)));
  if (s.M.length) rows.push({ label: "Milestones", rc: "msr", extra: s.M.filter(m => m.due).map(m => ({ ms: m.due, cls: m.done ? "done" : m.due < t0 ? "late" : "", tip: `${m.name} · ${fd(m.due)}${m.done ? " · done" : ""}`, attrs: own ? ` data-pj="ms" data-id="${m.id}"` : "" })) });
  h += `<div class="card pj-gcard"><div class="pj-gh"><h2>Timeline</h2>${zoomSeg()}</div>${gantt(rows, [p.start_date, p.end_date])}</div>`;
  /* production and dispatch from PDT */
  if (p.pd_project_id) {
    const m = monthly(p), mk = t0.slice(0, 8) + "01";
    h += `<div class="card pj-pdc"><h2>Production and dispatch</h2>${!pdOk() ? `<div class="empty">Production numbers show to people who have PDT.</div>` : m === null || (PD.failed && PD.failed()) ? `<div class="empty">${esc((PD.failed && PD.failed()) || "Production numbers are not available")}</div>` : !PD.data() ? `<div class="empty">Loading production numbers…</div>` : !m.length ? `<div class="empty">PDT has no plan for this project yet.</div>` : `<div class="tw"><table class="t pj-mt"><thead><tr><th>Month</th><th class="n">Target</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th style="min-width:140px">Dispatched of target</th></tr></thead><tbody>
      ${m.map(r => { const pc = r.target ? Math.round(r.disp * 100 / r.target) : 0; return `<tr class="${r.month === mk ? "cur" : ""}"><td>${MON[+r.month.slice(5, 7) - 1]} ${r.month.slice(0, 4)}${r.month === mk ? ` <span class="tag">This month</span>` : ""}</td><td class="n">${nf(r.target)}</td><td class="n">${nf(r.pplan)}</td><td class="n">${nf(r.prod)}</td><td class="n">${nf(r.dplan)}</td><td class="n">${nf(r.disp)}</td><td><span class="pj-mb"><span class="prog"><i style="width:${Math.min(100, pc)}%"></i></span><b>${r.target ? pc + "%" : "-"}</b></span></td></tr>`; }).join("")}
      <tr class="tot"><td>Total</td><td class="n">${nf(sum(m.map(r => r.target)))}</td><td class="n">${nf(sum(m.map(r => r.pplan)))}</td><td class="n">${nf(sum(m.map(r => r.prod)))}</td><td class="n">${nf(sum(m.map(r => r.dplan)))}</td><td class="n">${nf(sum(m.map(r => r.disp)))}</td><td></td></tr></tbody></table></div>`}</div>`;
  }
  /* phases, milestones, tasks */
  h += `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Phases</h2>${own ? `<button class="btn sm" data-pj="addphase">${ic("plus")} Add phase</button>` : ""}</div>
    ${s.F.length ? `<div class="pj-list">${s.F.map(f => { const n = s.T.filter(t => t.pj_phase_id === f.id), late = f.progress < 100 && f.end_date && f.end_date < t0; return `<div class="pj-it"><div class="pj-itm">${own ? `<a href="#" data-pj="phase" data-id="${f.id}"><b>${esc(f.name)}</b></a>` : `<b>${esc(f.name)}</b>`}<span class="sub">${[f.start_date || f.end_date ? `${fd(f.start_date) || "?"} to ${fd(f.end_date) || "?"}` : "No dates", f.in_charge, n.length ? pl(n.length, "task") : ""].filter(Boolean).map(esc).join(" · ")}${late ? ` · <span class="bad">past end date</span>` : ""}</span></div><span class="pj-pg sm"><span class="prog"><i style="width:${f.progress}%"></i></span><b>${f.progress}%</b></span>${canT ? `<button class="pj-x" data-pj="task" data-phase="${f.id}" title="New task in this phase" aria-label="New task in ${esc(f.name)}">${ic("plus")}</button>` : ""}</div>`; }).join("")}</div>` : `<div class="empty">${own ? "Break the project into phases, e.g. Design, Sampling, PPAP, Pilot, Mass production." : "No phases yet."}</div>`}</div>
    <div class="card"><div class="pj-ch"><h2>Milestones</h2>${own ? `<button class="btn sm" data-pj="addms">${ic("plus")} Add milestone</button>` : ""}</div>
    ${s.M.length ? `<div class="pj-list">${s.M.map(m => `<div class="pj-it"><label class="chk"><input type="checkbox" data-pj="mstick" data-id="${m.id}"${m.done ? " checked" : ""}${own ? "" : " disabled"} aria-label="Done"></label><div class="pj-itm${m.done ? " dn" : ""}">${own ? `<a href="#" data-pj="ms" data-id="${m.id}"><b>${esc(m.name)}</b></a>` : `<b>${esc(m.name)}</b>`}<span class="sub">${m.due ? `<span class="${!m.done && m.due < t0 ? "bad" : ""}">${fd(m.due)}</span>` : "No date"}${m.done && m.done_on ? ` · done ${fd(m.done_on)}` : ""}</span></div></div>`).join("")}</div>` : `<div class="empty">${own ? "Add the dates that matter: PO, FAT, PPAP approval, first dispatch." : "No milestones yet."}</div>`}</div></div>`;
  const open = s.T.filter(isOpenT).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")), closed = s.T.filter(t => !isOpenT(t));
  const fName = id => (s.F.find(f => f.id === id) || {}).name || "";
  h += `<div class="card pj-tc"><div class="pj-ch"><h2>Tasks</h2><span class="row" style="gap:8px">${canT ? `<button class="btn sm" data-pj="link">Link my tasks</button><button class="btn sm pri" data-pj="task">${ic("plus")} New task</button>` : ""}</span></div>
    ${s.T.length ? `<div class="pj-list">${[...open, ...closed].map(t => `<div class="pj-it pj-tr${isOpenT(t) ? "" : " dn"}"><div class="pj-itm"><a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a><span class="sub">${[t.person_name || t.owner_name, t.status, fName(t.pj_phase_id)].filter(Boolean).map(esc).join(" · ")}${t.due_date ? ` · <span class="${isOpenT(t) && t.due_date < t0 ? "bad" : ""}">${fd(t.due_date)}</span>` : ""}</span></div></div>`).join("")}</div>` : `<div class="empty">${canT ? "Add tasks here or from TT. They stay in the TT tracker of whoever adds them." : "No tasks linked yet."}</div>`}</div>`;
  return h;
}

/* ---------- forms ---------- */
const field = (lab, inner, w) => `<label class="f${w ? " w" : ""}">${lab}${inner}</label>`;
const opt = (L, cur, none) => (none != null ? `<option value="">${none}</option>` : "") + L.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("");
function projForm(p) {
  const d = p || { status: "Active", start_date: TODAY() }, people = (TT().people() || []).filter(x => x.email).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
  TT().openModal(p ? "Edit project" : "New project", `<div class="fgrid">
    ${field("Project name", `<input id="pf-name" maxlength="160" value="${esc(d.name || "")}" placeholder="e.g. River 3.3 kW offboard charger">`, 1)}
    ${field("Project code", `<input id="pf-code" maxlength="80" value="${esc(d.code || "")}" placeholder="Needed for production projects">`)}
    ${field("Customer", `<input id="pf-cust" value="${esc(d.customer || "")}">`)}
    ${field("Status", `<select id="pf-status">${opt(ST.map(x => [x, x]), d.status)}</select>`)}
    ${field("Project manager", `<select id="pf-mgr">${opt(people.map(x => [x.id, x.full_name || x.email]), d.manager, "Nobody yet")}</select>`)}
    ${field("Start", `<input type="date" id="pf-start" value="${esc(d.start_date || "")}">`)}
    ${field("Target end", `<input type="date" id="pf-end" value="${esc(d.end_date || "")}">`)}
    ${field("Goal", `<textarea id="pf-goal" rows="2" maxlength="4000" placeholder="What done looks like">${esc(d.goal || "")}</textarea>`, 1)}</div>
    ${d.pd_project_id ? `<p class="sub" style="margin:12px 0 0">This is a production project. Name, code and customer changes also change it in PDT.</p>` : `<label class="chk" style="margin-top:12px"><input type="checkbox" id="pf-prod"> Production project: also add it to PDT so it can be planned there</label>`}`,
    `<button class="btn pri" data-pj="psave">${p ? "Save" : "Create project"}</button><button class="btn" data-act="mclose">Cancel</button>${p && !p.pd_project_id ? `<button class="btn danger" data-pj="pdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "p", id: p ? p.id : null };
  setTimeout(() => $("#pf-name") && $("#pf-name").focus(), 50);
}
function phaseForm(f, pid) {
  const d = f || { progress: 0 };
  TT().openModal(f ? "Edit phase" : "New phase", `<div class="fgrid">
    ${field("Phase", `<input id="ff-name" maxlength="120" value="${esc(d.name || "")}" placeholder="e.g. PPAP">`, 1)}
    ${field("Start", `<input type="date" id="ff-start" value="${esc(d.start_date || "")}">`)}
    ${field("End", `<input type="date" id="ff-end" value="${esc(d.end_date || "")}">`)}
    ${field("In charge", `<input id="ff-who" value="${esc(d.in_charge || "")}">`)}
    ${field(`Progress <output id="ff-pv">${d.progress}%</output>`, `<input type="range" id="ff-prog" min="0" max="100" step="5" value="${d.progress}">`)}</div>`,
    `<button class="btn pri" data-pj="fsave">${f ? "Save" : "Add phase"}</button><button class="btn" data-act="mclose">Cancel</button>${f ? `<button class="btn danger" data-pj="fdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "f", id: f ? f.id : null, pid };
  setTimeout(() => $("#ff-name") && $("#ff-name").focus(), 50);
}
function msForm(m, pid) {
  const d = m || {};
  TT().openModal(m ? "Edit milestone" : "New milestone", `<div class="fgrid">
    ${field("Milestone", `<input id="mf-name" maxlength="120" value="${esc(d.name || "")}" placeholder="e.g. FAT at customer">`, 1)}
    ${field("Date", `<input type="date" id="mf-due" value="${esc(d.due || "")}">`)}</div>
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="mf-done"${d.done ? " checked" : ""}> Done</label>`,
    `<button class="btn pri" data-pj="msave">${m ? "Save" : "Add milestone"}</button><button class="btn" data-act="mclose">Cancel</button>${m ? `<button class="btn danger" data-pj="mdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "m", id: m ? m.id : null, pid };
  setTimeout(() => $("#mf-name") && $("#mf-name").focus(), 50);
}
function linkForm(p) {
  const T = (window.TT && TT().myOpenTasks ? TT().myOpenTasks() : []).filter(t => t.pj_id !== p.id);
  TT().openModal(`Link tasks to ${pName(p)}`, T.length ? `<input id="pl-q" placeholder="Search your open tasks" style="width:100%;margin-bottom:10px"><div class="pj-ll">${T.map(t => `<label class="chk" data-plrow="${esc((t.no + " " + t.title).toLowerCase())}"><input type="checkbox" data-pl="${t.id}"> <span><span class="no">#${t.no}</span> ${esc(t.title)}${t.pj_id && pById(t.pj_id) ? ` <em>(now in ${esc(pName(pById(t.pj_id)))})</em>` : ""}</span></label>`).join("")}</div>` : `<div class="empty">You have no open tasks to link.</div>`,
    `${T.length ? `<button class="btn pri" data-pj="linkgo">Link</button>` : ""}<button class="btn" data-act="mclose">Cancel</button>`);
}
function confirmBox(title, body, ok) {
  return new Promise(res => {
    TT().openModal(title, `<p style="margin-top:0">${body}</p>`, `<button class="btn danger" data-pjc="1">${ok}</button><button class="btn" data-pjc="0">Cancel</button>`);
    const h = e => { const b = e.target.closest && e.target.closest("[data-pjc]"); if (!b && !(e.target.closest && e.target.closest('[data-act="mclose"]'))) return; document.removeEventListener("click", h, true); TT().closeModal(); res(!!b && b.dataset.pjc === "1"); };
    document.addEventListener("click", h, true);
  });
}
const errOf = e => String((e && e.message) || e || "").replace(/^PJT: /, "");
async function run(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); await load(true); return true; } catch (e) { toast(errOf(e)); return false; } }

/* ---------- clicks ---------- */
function go(k) { S.sel = null; if (k === "list" || k === "timeline") { S.tab = k; ls.set("pj-tab", k); } TT().render(); scrollTo(0, 0); }
function openP(id) { TT().pushHist({ pj: { tab: S.tab, sel: id } }); S.sel = id; TT().render(); scrollTo(0, 0); }
document.addEventListener("click", async e => {
  const a = e.target.closest && e.target.closest("[data-pj]"); if (!a) return;
  const k = a.dataset.pj, id = +a.dataset.id || null, p = S.sel ? pById(S.sel) : null;
  if (a.tagName === "A" || k === "otask") e.preventDefault();
  if (k === "tab") { const same = S.tab === a.dataset.v && !S.sel; if (!same) TT().pushHist({ pj: { tab: a.dataset.v, sel: null } }); S.sel = null; S.tab = a.dataset.v; ls.set("pj-tab", S.tab); TT().render(); scrollTo(0, 0); return; }
  if (k === "retry") { S.failed = ""; load(); return; }
  if (k === "filt") { S.filt = a.dataset.v; ls.set("pj-filt", S.filt); TT().render(); return; }
  if (k === "zoom") { const sc = a.closest(".pj-gcard") && a.closest(".pj-gcard").querySelector(".gt"), r = sc ? sc.scrollLeft / Math.max(1, sc.scrollWidth) : null; S.zoom = a.dataset.v; ls.set("pj-zoom", S.zoom); TT().render(); if (r != null) { const n = $(".pj-gcard .gt"); if (n) n.scrollLeft = r * n.scrollWidth; } return; }
  if (k === "open" && id) { openP(id); return; }
  if (k === "back") { if (history.state && history.state.pj && history.state.pj.sel) history.back(); else go(S.tab); return; }
  if (k === "new") { projForm(null); return; }
  if (k === "edit" && p) { projForm(p); return; }
  if (k === "addphase" && p) { phaseForm(null, p.id); return; }
  if (k === "phase" && id) { const f = S.phases.find(x => x.id === id); if (f && canEdit()) phaseForm(f, f.project_id); return; }
  if (k === "addms" && p) { msForm(null, p.id); return; }
  if (k === "ms" && id) { const m = S.ms.find(x => x.id === id); if (m && canEdit()) msForm(m, m.project_id); return; }
  if (k === "mstick" && id) { const m = S.ms.find(x => x.id === id); if (!m || !canEdit()) return; const v = a.checked; m.done = v; await run(() => api().pjSaveMs({ id, done: v })); return; }
  if (k === "otask" && id) { if (TT().tById(id)) TT().openTask(id); else { const t = S.tasks.find(x => x.id === id); toast(t ? `#${t.no} is in ${t.owner_name || "another"}'s tracker. Ask them for an update.` : "That task is not available"); } return; }
  if (k === "task" && p) { if (!TT().canTasks()) return toast("You cannot create tasks"); TT().openTask(null, { pj_id: p.id, pj_phase_id: +a.dataset.phase || null }); return; }
  if (k === "link" && p) { linkForm(p); return; }
  if (k === "linkgo" && p) { const ids = $$("[data-pl]").filter(x => x.checked).map(x => +x.dataset.pl); if (!ids.length) return toast("Tick the tasks to link");
    a.disabled = true; try { await api().updateMany(ids, { pj_id: p.id, pj_phase_id: null }); TT().closeModal(); toast(`${pl(ids.length, "task")} linked to ${pName(p)}`); TT().reload(); } catch (err) { toast(errOf(err)); a.disabled = false; } return; }
  if (k === "mkprod" && p) {
    if (!p.code) { toast("Give the project a code first (Edit). PDT lists projects by code"); return; }
    if (!(await confirmBox("Make it a production project?", `${esc(pName(p))} will be added to PDT with code <b>${esc(p.code)}</b>, so it can be planned there. Its production and dispatch then show here.`, "Add to PDT"))) return;
    await run(() => api().pjMakeProd(p.id), "Added to PDT"); if (window.PD && PD.reload) PD.reload(); return; }
  /* saves */
  if (k === "psave") { const v = x => ($(x) || {}).value || "", name = v("#pf-name").trim(), code = v("#pf-code").trim(), prod = $("#pf-prod") && $("#pf-prod").checked;
    if (!name && !code) { toast("Give the project a name"); $("#pf-name").focus(); return; }
    if (prod && !code) { toast("A production project needs a code. PDT lists projects by code"); $("#pf-code").focus(); return; }
    const st = v("#pf-start") || null, en = v("#pf-end") || null; if (st && en && en < st) { toast("The target end is before the start"); return; }
    const cur = S.form && S.form.id ? pById(S.form.id) : null;
    if (cur && cur.pd_project_id && !code) { toast("A production project needs its code"); return; }
    const row = { id: cur ? cur.id : undefined, name: name || null, code: code || null, customer: v("#pf-cust").trim() || null, status: v("#pf-status"), manager: v("#pf-mgr") || null, start_date: st, end_date: en, goal: v("#pf-goal").trim() };
    a.disabled = true;
    try { const r = await api().pjSave(row); let msg = cur ? "Project saved" : "Project created";
      if (prod) { try { await api().pjMakeProd(r.id); msg += " and added to PDT"; if (window.PD && PD.reload) PD.reload(); } catch (err) { msg = `Project created, but not added to PDT: ${errOf(err)}`; } }
      TT().closeModal(); S.form = null; toast(msg); await load(true); if (!cur) openP(r.id); } catch (err) { toast(errOf(err)); a.disabled = false; } return; }
  if (k === "pdel") { const cur = pById(S.form && S.form.id); if (!cur) return; const n = tasksOf(cur.id).length; TT().closeModal();
    if (!(await confirmBox("Delete this project?", `${esc(pName(cur))}, its phases and milestones will be deleted.${n ? ` Its ${pl(n, "task")} stay in TT, without a project.` : ""}`, "Delete"))) { projForm(cur); return; }
    if (await run(() => api().pjDel(cur.id), "Project deleted")) { S.sel = null; TT().reload(); TT().render(); } return; }
  if (k === "fsave") { const v = x => ($(x) || {}).value || "", name = v("#ff-name").trim(); if (!name) { toast("Name the phase"); $("#ff-name").focus(); return; }
    const st = v("#ff-start") || null, en = v("#ff-end") || null; if (st && en && en < st) { toast("The end is before the start"); return; }
    const f = S.form, row = { id: f.id || undefined, name, start_date: st, end_date: en, in_charge: v("#ff-who").trim() || null, progress: +v("#ff-prog") || 0 };
    if (!f.id) { row.project_id = f.pid; row.sort = phasesOf(f.pid).length; }
    a.disabled = true; if (await run(() => api().pjSavePhase(row), f.id ? "Phase saved" : "Phase added")) { TT().closeModal(); S.form = null; } else a.disabled = false; return; }
  if (k === "fdel") { const f = S.phases.find(x => x.id === (S.form || {}).id); if (!f) return; TT().closeModal();
    if (!(await confirmBox("Delete this phase?", `${esc(f.name)} will be deleted. Its tasks stay in the project.`, "Delete"))) { phaseForm(f, f.project_id); return; }
    await run(() => api().pjDelPhase(f.id), "Phase deleted"); TT().reload(); return; }
  if (k === "msave") { const v = x => ($(x) || {}).value || "", name = v("#mf-name").trim(); if (!name) { toast("Name the milestone"); $("#mf-name").focus(); return; }
    const f = S.form, row = { id: f.id || undefined, name, due: v("#mf-due") || null, done: $("#mf-done").checked };
    if (!f.id) { row.project_id = f.pid; row.sort = msOf(f.pid).length; }
    a.disabled = true; if (await run(() => api().pjSaveMs(row), f.id ? "Milestone saved" : "Milestone added")) { TT().closeModal(); S.form = null; } else a.disabled = false; return; }
  if (k === "mdel") { const m = S.ms.find(x => x.id === (S.form || {}).id); if (!m) return; TT().closeModal(); await run(() => api().pjDelMs(m.id), "Milestone deleted"); return; }
});
document.addEventListener("input", e => {
  if (e.target.id === "pj-q") { S.q = e.target.value; const pos = e.target.selectionStart; S.force = true; try { TT().render(); } finally { S.force = false; } const i = $("#pj-q"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  if (e.target.id === "pl-q") { const q = e.target.value.trim().toLowerCase(); $$("[data-plrow]").forEach(r => r.hidden = q && !r.dataset.plrow.includes(q)); }
  if (e.target.id === "ff-prog") { const o = $("#ff-pv"); if (o) o.textContent = e.target.value + "%"; }
});

/* ---------- inside TT: the Project field on a task, and the project chip on task rows ---------- */
function list() { return S.loaded ? S.projects : []; }
function phaseOpts(pid, cur) { const F = pid ? phasesOf(pid) : []; return F.length ? opt(F.map(f => [f.id, f.name]), cur, "No phase") : ""; }
function taskField(t, own) {
  if (!S.loaded || !allow("projects")) return "";
  const cur = t.pj_id ? pById(t.pj_id) : null;
  if (!own) return cur ? `<div class="f"><span>Project</span><div style="padding-top:6px">${chip(t)}</div></div>` : "";
  const L = S.projects.filter(p => live(p) || p.id === t.pj_id).sort((a, b) => pName(a).localeCompare(pName(b)));
  if (!L.length) return "";
  const ph = phaseOpts(t.pj_id, t.pj_phase_id);
  return `<label class="f">Project<select id="e-pj_id">${opt(L.map(p => [p.id, pName(p) + (p.name && p.code ? ` (${p.code})` : "")]), t.pj_id, "None")}</select></label><label class="f" id="e-pj_phase_w"${ph ? "" : " hidden"}>Phase<select id="e-pj_phase_id">${ph}</select></label>`;
}
document.addEventListener("change", e => { if (e.target.id !== "e-pj_id") return; const w = $("#e-pj_phase_w"), s = $("#e-pj_phase_id"); if (!w || !s) return; const h = phaseOpts(+e.target.value || null, null); s.innerHTML = h; w.hidden = !h; });
function chip(t) { const p = pById(t.pj_id); if (!p) return ""; const f = t.pj_phase_id ? S.phases.find(x => x.id === t.pj_phase_id) : null; return `<span class="tag pj-tag" title="Project: ${esc(pName(p))}${f ? " · " + esc(f.name) : ""}">${ic("gantt")} ${esc(p.code || p.name)}${f ? ` · ${esc(f.name)}` : ""}</span>`; }

function after() {
  const g0 = $(".pj-gcard .gt");
  if (g0) { const lw = parseFloat(getComputedStyle(g0).getPropertyValue("--lw")) || 240, w = Math.floor(g0.clientWidth - lw - 2); if (w > 100 && Math.abs(w - (S.gw || 0)) > 4) { S.gw = w; S.force = true; try { TT().render(); } finally { S.force = false; } return; } }
  const g = $(".pj-gcard .gt"); if (g && !g.dataset.sc) { const t = g.querySelector(".gt-today"); g.dataset.sc = 1; if (t) g.scrollLeft = Math.max(0, parseFloat(t.style.left) - g.clientWidth * 0.35); } }
window.addEventListener("resize", () => { clearTimeout(S.rz); S.rz = setTimeout(() => { if (TT() && TT().view() === "projects" && S.loaded && !busy()) { S.gw = 0; TT().render(); } }, 200); });
const state = () => ({ tab: S.tab, sel: S.sel });
function restore(st) { if (!st) return; S.tab = st.tab || S.tab; S.sel = st.sel || null; }
window.PJ = { view, after, tabs, head, busy, go, ensure, reload: () => load(true), ready: () => S.loaded, state, restore, list, field: taskField, chip };
}
