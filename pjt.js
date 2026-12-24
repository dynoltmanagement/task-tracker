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

const S = { loaded: false, loading: false, failed: "", projects: [], phases: [], plans: [], openPl: new Map(), ms: [], tasks: [], risks: [], tab: ls.get("pj-tab") || "dash", sel: null, scope: ls.get("pj-scope") || "",
  filt: ls.get("pj-filt") || "live", q: "", zoom: ls.get("pj-zoom") || "month", sub: false, form: null };
const meId = () => (TT().me() || {}).id;
const canAdd = () => allow("pj_edit");                                   /* adds projects for anyone and picks their managers */
const canAddOwn = () => canAdd() || allow("pj_add");                    /* adds their own: new, or an existing one with no manager */
const seesAll = () => allow("pj_all") || allow("pj_edit");
const isMine = p => p.manager === meId() || (p.team || []).includes(meId());
const canEditP = p => !!p && (canAdd() || (allow("pj_manage") && p.manager === meId()));   /* the manager runs their own project */
const canTask = () => TT().canTasks() && allow("pj_tasks");
const canRisk = p => allow("pj_risks") || canEditP(p);
const canEdit = () => { const p = S.sel ? pById(S.sel) : null; return p ? canEditP(p) : canAdd(); };
/* everyone sees their own projects; people who see all can switch to every project */
const scopeAll = () => seesAll() && (S.scope ? S.scope === "all" : !S.projects.some(isMine));
const scoped = () => scopeAll() ? S.projects : S.projects.filter(isMine);
const pplName = id => { const x = person(id); return x ? x.full_name || x.email : ""; };
const pById = id => S.projects.find(p => p.id === id);
const pName = p => p ? (p.name || p.code || "") : "";
const phasesOf = id => S.phases.filter(f => f.project_id === id).sort((a, b) => (a.sort - b.sort) || (a.start_date || "9").localeCompare(b.start_date || "9") || a.id - b.id);
const plansOf = id => S.plans.filter(x => x.project_id === id).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
const stepsOf = id => S.phases.filter(f => f.plan_id === id).sort((a, b) => (a.sort - b.sort) || a.id - b.id);
const phName = f => { const x = f && f.plan_id && S.plans.find(y => y.id === f.plan_id); return f ? (x ? `${x.name}: ` : "") + f.name : ""; };
/* days a step finished late, or is late by today */
const lateBy = f => !f.end_date ? 0 : Math.max(0, f.progress >= 100 ? (f.act_end ? dd(f.end_date, f.act_end) : 0) : dd(f.end_date, TODAY()));
const plOpen = (x, n) => S.openPl.has(x.id) ? S.openPl.get(x.id) : n === 1;
function planStat(x) {
  const F = stepsOf(x.id), w = f => f.start_date && f.end_date ? dd(f.start_date, f.end_date) + 1 : 1, ds = k => F.map(f => f[k]).filter(Boolean).sort();
  const late = F.filter(f => f.progress < 100 && lateBy(f)), pct = F.length ? Math.round(sum(F.map(f => f.progress * w(f))) / sum(F.map(w))) : 0, s = ds("start_date"), e = ds("end_date");
  return { F, pct, start: s[0] || null, end: e[e.length - 1] || null, late, days: Math.max(0, ...late.map(lateBy)), done: F.filter(f => f.progress >= 100).length, now: F.find(f => f.progress < 100) || null };
}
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
    S.projects = d.projects || []; S.phases = d.phases || []; S.plans = d.plans || []; S.ms = d.milestones || []; S.tasks = d.tasks || []; S.risks = d.risks || []; S.pdSpan = new Map((d.span || []).map(x => [x.pj_id, x])); S.pdRows = d.pdPlans || [];
    S.loaded = true; S.failed = "";
  } catch (e) { S.failed = (e && e.message) || "Could not load projects"; if (!silent) toast(S.failed); }
  S.loading = false;
  if (!S.sub && api().pjSubscribe) { S.sub = true; api().pjSubscribe(() => { clearTimeout(load.t); load.t = setTimeout(() => load(true), 400); }); }
  if (TT().view() === "projects" && !busy()) TT().render();
}
function ensure(again) { if (!S.loaded) { if (!S.loading && !S.failed) load(true); } else if (again) { clearTimeout(load.t); load.t = setTimeout(() => load(true), 300); } return S.loaded; }
function busy() { if (S.force) return false; const a = document.activeElement; return !!(a && a.closest && a.closest("#pj") && a.matches("input, select, textarea")); }
/* the months PDT plans a production project in (no quantities, so it works without PDT access) */
const pdPlan = p => { const x = S.pdSpan && S.pdSpan.get(p.id); if (!x) return null; const e = D(x.last_month); e.setMonth(e.getMonth() + 1, 0); return [x.first_month, iso(e), x.months]; };
/* production numbers of a person's projects come with PJT itself (no PDT needed); "pj_numbers" switches them off */
const pdOk = () => allow("pj_numbers") && !!(window.PD && PD.calc);

/* production and dispatch, month by month, for the PDT project behind a PJT project */
function monthly(p) {
  if (!p.pd_project_id || !pdOk()) return null;
  const M = new Map();
  (S.pdRows || []).filter(x => x.pj_id === p.id).forEach(x => {
    const c = PD.calc(x), k = x.month, r = M.get(k) || { month: k, target: 0, pplan: 0, prod: 0, dplan: 0, disp: 0 };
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
  const pp = pdPlan(p), planned = F.length || M.length || T.length || p.end_date || pp;
  /* this month's dispatch against PDT's target, pro rata, once a week of the month has gone */
  let pdBehind = false;
  if (pp && pdOk() && live(p)) { const m = monthly(p), mk = t0.slice(0, 8) + "01", r = m && m.find(x => x.month === mk), day = +t0.slice(8), dim = new Date(+t0.slice(0, 4), +t0.slice(5, 7), 0).getDate();
    if (r && r.target > 0 && day >= 7) pdBehind = r.disp < 0.75 * r.target * day / dim; }
  const health = !live(p) ? p.status : late ? "Late" : tOd || mLate || fLate || fBehind || pdBehind ? "At risk" : p.status === "Planning" ? "Planning" : p.status === "On hold" ? "On hold" : !planned ? "No plan" : "On track";
  return { F, M, T, tDone, tOd, mDone, mLate, next, pct, fLate, fBehind, pdBehind, health, span };
}
const HK = { "No plan": "hold", "On track": "ok", "At risk": "warn", Late: "bad", Done: "done", Planning: "hold", "On hold": "hold", Cancelled: "hold" };
const pill = h => `<span class="pj-h ${HK[h] || "hold"}">${esc(h)}</span>`;
function projSpan(p) {
  const pp = pdPlan(p), ds = [p.start_date, p.end_date, ...(pp ? [pp[0], pp[1]] : []), ...phasesOf(p.id).flatMap(f => [f.start_date, f.end_date]), ...msOf(p.id).map(m => m.due)].filter(Boolean).sort();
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
const TABS = [["dash", "Dashboard", "home"], ["list", "Projects", "gantt"], ["timeline", "Timeline", "cal"], ["ms", "Milestones", "flag"], ["prod", "Production", "factory"], ["tasks", "Tasks", "tasks"], ["risks", "Risks", "shield"], ["load", "Workload", "team"]];
const TKEY = { dash: "pj_v_dash", timeline: "pj_v_timeline", ms: "pj_v_ms", prod: "pj_v_prod", tasks: "pj_v_tasks", risks: "pj_v_risks", load: "pj_v_load" };
const tabOk = k => !TKEY[k] || allow(TKEY[k]);
const TABS_OK = () => TABS.filter(([k]) => tabOk(k));
function tabs() { const cur = S.sel ? "list" : S.tab; return TABS_OK().map(([k, l, i]) => [k, l, i, k === cur]); }
function head() {
  if (S.sel && pById(S.sel)) { const p = pById(S.sel); return [pName(p), [p.code && p.name ? p.code : "", p.customer].filter(Boolean).join(" · ")]; }
  return { dash: [greet(), ""], timeline: ["Timeline", "Every project on one calendar"], ms: ["Milestones", "Late and coming up, across your projects"], prod: ["Production", "Plan, produced and dispatched for your production projects"], tasks: ["Tasks", "Every task on your projects, whoever's tracker it is in"], risks: ["Risks and issues", "What could stop your projects, who owns it and by when"], load: ["Workload", "Who is working on what across your projects"] }[S.tab] || ["Projects", "Phases, milestones, tasks and production for each project"];
}
function view() {
  if (!S.loaded) { ensure(); return `<div id="pj" class="card pj-empty">${S.failed ? `<b>${esc(S.failed)}</b><p class="sub">If this keeps happening, ask your admin to check that the Project Tracker is switched on for you.</p><button class="btn" data-pj="retry">Try again</button>` : `<div class="sub">Loading projects…</div>`}</div>`; }
  if (S.sel && !pById(S.sel)) S.sel = null;
  if (!TABS_OK().some(([k]) => k === S.tab)) S.tab = TABS_OK()[0][0];
  return `<div id="pj">${S.sel ? vProject(pById(S.sel)) : ({ dash: vDash, timeline: vTimeline, ms: vMs, prod: vProd, tasks: vTasks, risks: vRisks, load: vLoad }[S.tab] || vList)()}</div>`;
}
function filtered() {
  const q = S.q.trim().toLowerCase();
  return scoped().filter(p => (S.filt === "all" || (S.filt === "live" ? live(p) : S.filt === "done" ? !live(p) : true)) && (!q || [p.name, p.code, p.customer].join(" ").toLowerCase().includes(q)))
    .sort((a, b) => (live(b) - live(a)) || (a.end_date || "9").localeCompare(b.end_date || "9") || pName(a).localeCompare(pName(b)));
}
const scopeSeg = () => seesAll() ? `<div class="seg pj-scope">${[["mine", "My projects"], ["all", "All projects"]].map(([k, l]) => `<button class="${(scopeAll() ? "all" : "mine") === k ? "on" : ""}" data-pj="scope" data-v="${k}">${l}<span>${k === "all" ? S.projects.length : S.projects.filter(isMine).length}</span></button>`).join("")}</div>` : "";
function toolbar(withNew) {
  const L = scoped(), n = k => k === "all" ? L.length : L.filter(p => k === "live" ? live(p) : !live(p)).length;
  return `${seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : ""}<div class="pj-bar"><div class="seg">${[["live", "In progress"], ["done", "Closed"], ["all", "All"]].map(([k, l]) => `<button class="${S.filt === k ? "on" : ""}" data-pj="filt" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>
    <label class="search pj-q">${ic("search")}<input id="pj-q" placeholder="Search projects" value="${esc(S.q)}" autocomplete="off"></label>
    ${withNew && S.projects.some(p => live(p) && canEditP(p)) ? `<button class="btn" data-pj="upchart">${ic("upload")} Upload Gantt charts</button>` : ""}${withNew && canAddOwn() ? `<button class="btn pri" data-pj="new">${ic("plus")} Add project</button>` : ""}</div>`;
}
const noneYet = () => seesAll() ? (canAdd() ? "No projects yet. Add one here, or add a project in PDT and it appears here." : "No projects yet.")
  : `You have no projects yet. A project shows here when you manage it or are on its team.${canAddOwn() ? `<div style="margin-top:14px"><button class="btn pri" data-pj="new">${ic("plus")} Add project</button></div>` : ""}`;
function vList() {
  const L = filtered(), all = scoped().filter(p => p.status === "Active").map(stats);
  let h = `<div class="kpis pj-kpis five"><div class="kpi"><b>${all.length}</b><span>Active</span></div><div class="kpi"><b>${all.filter(s => s.health === "On track").length}</b><span>On track</span></div><div class="kpi"><b>${all.filter(s => s.health === "At risk").length}</b><span>At risk</span></div><div class="kpi"><b>${all.filter(s => s.health === "Late").length}</b><span>Late</span></div><div class="kpi"><b>${all.filter(s => s.health === "No plan").length}</b><span>No plan yet</span></div></div>`;
  h += toolbar(true);
  if (!L.length) return h + `<div class="card"><div class="empty">${scoped().length ? "No projects match." : noneYet()}</div></div>`;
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
  const s = stats(p), own = canEditP(p), mg = person(p.manager), t0 = TODAY(), canT = canTask();
  const own1 = s.F.filter(f => !f.plan_id), PL = plansOf(p.id);
  let h = `<div class="pj-bar"><button class="btn" data-pj="back">${ic("chevl")} All projects</button><span class="row" style="gap:8px">${own ? `<button class="btn" data-pj="edit">Edit</button>` : ""}${canT ? `<button class="btn pri" data-pj="task">${ic("plus")} New task</button>` : ""}</span></div>`;
  h += `<div class="card pj-head"><div class="pj-top"><div><h2>${esc(pName(p))}</h2><div class="pj-facts">${[p.name && p.code ? `Code ${esc(p.code)}` : "", p.customer ? `Customer ${esc(p.customer)}` : "", `Status ${esc(p.status)}`, mg ? `Manager ${esc(mg.full_name || mg.email)}` : "", p.start_date ? `Start ${fd(p.start_date)}` : "", p.end_date ? `Target ${fd(p.end_date)}` : ""].filter(Boolean).map(x => `<span>${x}</span>`).join("")}</div></div>${pill(s.health)}</div>
    ${p.goal ? `<p class="pj-goal">${esc(p.goal)}</p>` : ""}
    <div class="pj-pbar"><div class="prog"><i style="width:${s.pct}%"></i></div><div class="pj-meta"><span>${s.F.length ? `From ${pl(s.F.length, s.F.some(f => f.plan_id) ? "step" : "phase")}` : s.T.length ? `From ${pl(s.T.length, "task")}` : pdPlan(p) ? `Planned in PDT for ${pl(pdPlan(p)[2], "month")}. Add phases to track progress here` : "Add phases to track progress"}</span><b>${s.pct}%</b></div></div>
    ${(p.team || []).length ? `<div class="pj-team"><span class="sub">Team</span>${p.team.map(id => `<span class="tag">${esc(pplName(id) || "Removed account")}</span>`).join("")}</div>` : ""}
    <div class="pj-pdl">${p.pd_project_id ? `<span class="pj-pd">PDT</span> Production project. Its plan and output come from PDT.` : canAdd() ? `Not in PDT. <button class="btn sm" data-pj="mkprod">Make it a production project</button>` : "Not a production project."}</div></div>`;
  h += `<div class="kpis pj-kpis"><div class="kpi"><b>${s.F.filter(f => f.progress >= 100).length}/${s.F.length}</b><span>${PL.length ? "Steps done" : "Phases done"}</span></div><div class="kpi"><b>${s.T.filter(isOpenT).length}</b><span>Open tasks${s.tOd ? ` · <span class="bad">${s.tOd} overdue</span>` : ""}</span></div><div class="kpi"><b>${s.mDone}/${s.M.length}</b><span>Milestones${s.mLate ? ` · <span class="bad">${s.mLate} late</span>` : ""}</span></div><div class="kpi"><b class="pj-kn">${s.next ? esc(s.next.name) : "None"}</b><span>${s.next && s.next.due ? `Next milestone · ${fd(s.next.due)}` : "Next milestone"}</span></div></div>`;
  /* timeline: phases with their tasks under them, then tasks with no phase, milestones as diamonds */
  const rows = [], taskRow = t => ({ label: `<a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a>`, sub: esc(t.person_name || t.owner_name || ""), rc: "sm",
    start: t.start_date || t.created_on, end: t.due_date || t.completed_on || t.start_date || t.created_on, cls: "t " + (t.status === "Completed" ? "done" : isOpenT(t) && t.due_date && t.due_date < t0 ? "late" : "open"), dot: !t.due_date,
    tip: `#${t.no} ${t.title} · ${t.status}${t.due_date ? " · due " + fd(t.due_date) : ""}`, attrs: ` data-pj="otask" data-id="${t.id}"` });
  const pp = pdPlan(p); if (pp) rows.push({ label: "Production plan (PDT)", sub: pl(pp[2], "month"), start: pp[0], end: pp[1], cls: "pdp", tip: `Planned in PDT: ${fd(pp[0])} to ${fd(pp[1])}`, inl: "PDT plan" });
  PL.forEach(x => { const q = planStat(x), op = plOpen(x, PL.length);
    rows.push({ label: `<a href="#" data-pj="pltog" data-id="${x.id}" class="pj-tg${op ? " on" : ""}">${ic("chevr")}${esc(x.name)}</a>`, sub: `${q.pct}% · ${q.done}/${q.F.length} steps${q.days ? ` · <span class="bad">${q.days} d late</span>` : ""}`, start: q.start, end: q.end, pct: q.pct, cls: "f" + (q.pct >= 100 ? " done" : q.days ? " late" : ""), inl: x.name, tip: `${x.name}: ${fd(q.start)} to ${fd(q.end)}, ${q.pct}%`, attrs: ` data-pj="pltog" data-id="${x.id}"` });
    if (op) q.F.forEach(f => { const lt = lateBy(f), at = own ? ` data-pj="phase" data-id="${f.id}"` : "", ae = f.act_start ? f.act_end || f.act_start : null;
      rows.push({ rc: "sm", label: own ? `<a href="#"${at}>${esc(f.name)}</a>` : esc(f.name), sub: `${f.progress}%${lt ? ` · <span class="bad">${lt} d late</span>` : ""}`, start: f.start_date, end: f.end_date, cls: "pln", tip: `Planned ${fd(f.start_date)} to ${fd(f.end_date)}`, attrs: at,
        extra: ae ? [{ start: f.act_start, end: ae, cls: "act" + (lt ? " late" : ""), tip: `Actual ${fd(f.act_start)} to ${fd(ae)}`, attrs: at }] : [] }); }); });
  own1.forEach(f => { const late = f.progress < 100 && f.end_date && f.end_date < t0;
    rows.push({ label: own ? `<a href="#" data-pj="phase" data-id="${f.id}">${esc(f.name)}</a>` : esc(f.name), sub: `${f.progress}%${f.in_charge ? " · " + esc(f.in_charge) : ""}`, start: f.start_date, end: f.end_date, pct: f.progress, cls: "f" + (f.progress >= 100 ? " done" : late ? " late" : ""), inl: f.name, tip: `${f.name}: ${fd(f.start_date)} to ${fd(f.end_date)}, ${f.progress}%`, attrs: own ? ` data-pj="phase" data-id="${f.id}"` : "" });
    s.T.filter(t => t.pj_phase_id === f.id).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")).forEach(t => rows.push(taskRow(t))); });
  const loose = s.T.filter(t => !t.pj_phase_id || !s.F.some(f => f.id === t.pj_phase_id));
  if (loose.length && s.F.length) rows.push({ label: `<span class="sub">Tasks with no phase</span>`, rc: "gap" });
  loose.sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")).forEach(t => rows.push(taskRow(t)));
  if (s.M.length) rows.push({ label: "Milestones", rc: "msr", extra: s.M.filter(m => m.due).map(m => ({ ms: m.due, cls: m.done ? "done" : m.due < t0 ? "late" : "", tip: `${m.name} · ${fd(m.due)}${m.done ? " · done" : ""}`, attrs: own ? ` data-pj="ms" data-id="${m.id}"` : "" })) });
  h += `<div class="card pj-gcard"><div class="pj-gh"><h2>Timeline</h2><span class="row" style="gap:14px">${PL.length ? `<span class="pj-key"><i class="p"></i>Planned<i class="a"></i>Actual</span>` : ""}${zoomSeg()}</span></div>${gantt(rows, [p.start_date, p.end_date])}</div>`;
  /* production and dispatch from PDT */
  if (p.pd_project_id) {
    const m = monthly(p), mk = t0.slice(0, 8) + "01";
    h += `<div class="card pj-pdc"><h2>Production and dispatch</h2>${!pdOk() ? `<div class="empty">Production numbers are switched off for you.</div>` : !m.length ? `<div class="empty">PDT has no plan for this project yet.</div>` : `<div class="tw"><table class="t pj-mt"><thead><tr><th>Month</th><th class="n">Target</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th style="min-width:140px">Dispatched of target</th></tr></thead><tbody>
      ${m.map(r => { const pc = r.target ? Math.round(r.disp * 100 / r.target) : 0; return `<tr class="${r.month === mk ? "cur" : ""}"><td>${MON[+r.month.slice(5, 7) - 1]} ${r.month.slice(0, 4)}${r.month === mk ? ` <span class="tag">This month</span>` : ""}</td><td class="n">${nf(r.target)}</td><td class="n">${nf(r.pplan)}</td><td class="n">${nf(r.prod)}</td><td class="n">${nf(r.dplan)}</td><td class="n">${nf(r.disp)}</td><td><span class="pj-mb"><span class="prog"><i style="width:${Math.min(100, pc)}%"></i></span><b>${r.target ? pc + "%" : "-"}</b></span></td></tr>`; }).join("")}
      <tr class="tot"><td>Total</td><td class="n">${nf(sum(m.map(r => r.target)))}</td><td class="n">${nf(sum(m.map(r => r.pplan)))}</td><td class="n">${nf(sum(m.map(r => r.prod)))}</td><td class="n">${nf(sum(m.map(r => r.dplan)))}</td><td class="n">${nf(sum(m.map(r => r.disp)))}</td><td></td></tr></tbody></table></div>`}</div>`;
  }
  /* tooling: one block per supplier chart */
  if (PL.length || own) h += `<div class="card pj-pdc"><div class="pj-ch"><h2>Tooling and parts${PL.length ? ` <span class="sub">${PL.length}</span>` : ""}</h2>${own ? `<button class="btn sm${PL.length ? "" : " pri"}" data-pj="upchart">${ic("upload")} Upload Gantt charts</button>` : ""}</div>${PL.length ? PL.map(x => planBlock(x, own, PL.length, canT)).join("") : `<div class="empty">Upload the supplier's Gantt chart (Excel, PDF or Word). Each tooling becomes steps with planned and actual dates.</div>`}</div>`;
  /* phases, milestones, tasks */
  h += `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Phases</h2>${own ? `<button class="btn sm" data-pj="addphase">${ic("plus")} Add phase</button>` : ""}</div>
    ${own1.length ? `<div class="pj-list">${own1.map(f => { const n = s.T.filter(t => t.pj_phase_id === f.id), late = f.progress < 100 && f.end_date && f.end_date < t0; return `<div class="pj-it"><div class="pj-itm">${own ? `<a href="#" data-pj="phase" data-id="${f.id}"><b>${esc(f.name)}</b></a>` : `<b>${esc(f.name)}</b>`}<span class="sub">${[f.start_date || f.end_date ? `${fd(f.start_date) || "?"} to ${fd(f.end_date) || "?"}` : "No dates", f.in_charge, n.length ? pl(n.length, "task") : ""].filter(Boolean).map(esc).join(" · ")}${late ? ` · <span class="bad">past end date</span>` : ""}</span></div><span class="pj-pg sm"><span class="prog"><i style="width:${f.progress}%"></i></span><b>${f.progress}%</b></span>${canT ? `<button class="pj-x" data-pj="task" data-phase="${f.id}" title="New task in this phase" aria-label="New task in ${esc(f.name)}">${ic("plus")}</button>` : ""}</div>`; }).join("")}</div>` : `<div class="empty">${own ? "Break the project into phases, e.g. Design, Sampling, PPAP, Pilot, Mass production." : "No phases yet."}</div>`}</div>
    <div class="card"><div class="pj-ch"><h2>Milestones</h2>${own ? `<button class="btn sm" data-pj="addms">${ic("plus")} Add milestone</button>` : ""}</div>
    ${s.M.length ? `<div class="pj-list">${s.M.map(m => `<div class="pj-it"><label class="chk"><input type="checkbox" data-pj="mstick" data-id="${m.id}"${m.done ? " checked" : ""}${own ? "" : " disabled"} aria-label="Done"></label><div class="pj-itm${m.done ? " dn" : ""}">${own ? `<a href="#" data-pj="ms" data-id="${m.id}"><b>${esc(m.name)}</b></a>` : `<b>${esc(m.name)}</b>`}<span class="sub">${m.due ? `<span class="${!m.done && m.due < t0 ? "bad" : ""}">${fd(m.due)}</span>` : "No date"}${m.done && m.done_on ? ` · done ${fd(m.done_on)}` : ""}</span></div></div>`).join("")}</div>` : `<div class="empty">${own ? "Add the dates that matter: PO, FAT, PPAP approval, first dispatch." : "No milestones yet."}</div>`}</div></div>`;
  const R = S.risks.filter(r => r.project_id === p.id), ro = R.filter(r => r.status !== "Closed");
  h += `<div class="card pj-rc"><div class="pj-ch"><h2>Risks and issues${ro.length ? ` <span class="sub">${ro.length} open</span>` : ""}</h2>${canRisk(p) ? `<button class="btn sm" data-pj="addrisk">${ic("plus")} Raise</button>` : ""}</div>${R.length ? riskTable(R, false) : `<div class="empty">Nothing raised. Log blockers here so they are tracked, not lost in chats.</div>`}</div>`;
  const open = s.T.filter(isOpenT).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")), closed = s.T.filter(t => !isOpenT(t));
  const fName = id => phName(s.F.find(f => f.id === id));
  h += `<div class="card pj-tc"><div class="pj-ch"><h2>Tasks</h2><span class="row" style="gap:8px">${canT ? `<button class="btn sm" data-pj="link">Link my tasks</button><button class="btn sm pri" data-pj="task">${ic("plus")} New task</button>` : ""}</span></div>
    ${s.T.length ? `<div class="pj-list">${[...open, ...closed].map(t => `<div class="pj-it pj-tr${isOpenT(t) ? "" : " dn"}"><div class="pj-itm"><a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a><span class="sub">${[t.person_name || t.owner_name, t.status, fName(t.pj_phase_id)].filter(Boolean).map(esc).join(" · ")}${t.due_date ? ` · <span class="${isOpenT(t) && t.due_date < t0 ? "bad" : ""}">${fd(t.due_date)}</span>` : ""}</span></div></div>`).join("")}</div>` : `<div class="empty">${canT ? "Add tasks here or from TT. They stay in the TT tracker of whoever adds them." : "No tasks linked yet."}</div>`}</div>`;
  return h;
}



/* ---------- production across projects (numbers come with PJT, no PDT needed) ---------- */
function vProd() {
  let h = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : "";
  if (!pdOk()) return h + `<div class="card"><div class="empty">Production numbers are switched off for you.</div></div>`;
  const P = scoped().filter(p => p.pd_project_id);
  if (!P.length) return h + `<div class="card"><div class="empty">${scoped().length ? "None of your projects is a production project." : noneYet()}</div></div>`;
  const t0 = TODAY(), cur = t0.slice(0, 8) + "01", mk = S.pm || cur, mi = +mk.slice(5, 7) - 1, y = +mk.slice(0, 4);
  const shift = n => { const d = new Date(y, mi + n, 1); return iso(d); };
  const rows = P.map(p => { const m = monthly(p) || [], r = m.find(x => x.month === mk); return { p, r }; });
  const has = rows.filter(x => x.r && (x.r.target || x.r.pplan || x.r.prod || x.r.dplan || x.r.disp)), none = rows.filter(x => !has.includes(x));
  const T = k => sum(has.map(x => x.r[k]));
  const day = +t0.slice(8), dim = new Date(+t0.slice(0, 4), +t0.slice(5, 7), 0).getDate();
  const behind = r => mk === cur && r.target > 0 && day >= 7 && r.disp < 0.75 * r.target * day / dim;
  h += `<div class="pj-bar"><div class="row pj-mnav"><button class="btn icon" data-pj="pm" data-v="${shift(-1)}" aria-label="Previous month">${ic("chevl")}</button><b>${MON[mi]} ${y}</b><button class="btn icon" data-pj="pm" data-v="${shift(1)}" aria-label="Next month">${ic("chevr")}</button>${mk !== cur ? `<button class="btn sm" data-pj="pm" data-v="${cur}">This month</button>` : ""}</div></div>`;
  h += `<div class="kpis pj-kpis five"><div class="kpi"><b>${nf(T("target"))}</b><span>Target</span></div><div class="kpi"><b>${nf(T("pplan"))}</b><span>Production plan</span></div><div class="kpi"><b>${nf(T("prod"))}</b><span>Produced</span></div><div class="kpi"><b>${nf(T("dplan"))}</b><span>Dispatch plan</span></div><div class="kpi"><b>${nf(T("disp"))}</b><span>Dispatched${T("target") ? ` · ${Math.round(T("disp") * 100 / T("target"))}% of target` : ""}</span></div></div>`;
  h += `<div class="card pj-pdc">${has.length ? `<div class="tw"><table class="t pj-mt"><thead><tr><th>Project</th><th class="n">Target</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th style="min-width:150px">Dispatched of target</th></tr></thead><tbody>
    ${has.sort((a, b) => (a.r.target ? a.r.disp / a.r.target : 1) - (b.r.target ? b.r.disp / b.r.target : 1)).map(({ p, r }) => { const pc = r.target ? Math.round(r.disp * 100 / r.target) : 0, bh = behind(r);
      return `<tr><td><a href="#projects" data-pj="open" data-id="${p.id}">${esc(p.code || pName(p))}</a>${bh ? ` <span class="pj-h warn">Behind</span>` : ""}<div class="sub">${esc(p.customer || "")}</div></td><td class="n">${nf(r.target)}</td><td class="n">${nf(r.pplan)}</td><td class="n">${nf(r.prod)}</td><td class="n">${nf(r.dplan)}</td><td class="n">${nf(r.disp)}</td><td><span class="pj-mb"><span class="prog"><i style="width:${Math.min(100, pc)}%"></i></span><b>${r.target ? pc + "%" : "-"}</b></span></td></tr>`; }).join("")}
    <tr class="tot"><td>Total</td><td class="n">${nf(T("target"))}</td><td class="n">${nf(T("pplan"))}</td><td class="n">${nf(T("prod"))}</td><td class="n">${nf(T("dplan"))}</td><td class="n">${nf(T("disp"))}</td><td></td></tr></tbody></table></div>` : `<div class="empty">No PDT plan for ${MON[mi]} ${y}.</div>`}</div>`;
  if (none.length && has.length) h += `<p class="sub" style="margin:10px 2px 0">Not planned this month: ${none.map(x => esc(x.p.code || pName(x.p))).join(", ")}</p>`;
  return h;
}
/* ---------- every task on the person's projects ---------- */
function vTasks() {
  const ids = new Set(scoped().map(p => p.id)), t0 = TODAY(), f = S.tf || "open", pf = S.tp || "", q = (S.tq || "").trim().toLowerCase();
  const all = S.tasks.filter(t => ids.has(t.pj_id) && t.status !== "Dropped");
  const cat = t => !isOpenT(t) ? "done" : t.due_date && t.due_date < t0 ? "overdue" : "open";
  const n = k => all.filter(t => k === "all" || (k === "open" ? isOpenT(t) : cat(t) === k)).length;
  const L = all.filter(t => (f === "all" || (f === "open" ? isOpenT(t) : cat(t) === f)) && (!pf || t.pj_id === +pf) && (!q || [t.no, t.title, t.person_name, t.owner_name].join(" ").toLowerCase().includes(q)))
    .sort((a, b) => (cat(a) === "overdue") - (cat(b) === "overdue") ? (cat(b) === "overdue") - (cat(a) === "overdue") : (a.due_date || "9").localeCompare(b.due_date || "9") || a.no - b.no);
  const P = scoped().filter(p => all.some(t => t.pj_id === p.id)).sort((a, b) => pName(a).localeCompare(pName(b)));
  let h = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : "";
  if (!all.length) return h + `<div class="card"><div class="empty">${scoped().length ? `No tasks are linked to your projects yet.${canTask() ? " Add them from a project, or pick the project on a task in TT." : ""}` : noneYet()}</div></div>`;
  h += `<div class="pj-bar"><div class="seg">${[["open", "Open"], ["overdue", "Overdue"], ["done", "Done"], ["all", "All"]].map(([k, l]) => `<button class="${f === k ? "on" : ""}" data-pj="tf" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>
    <select id="pj-tp" aria-label="Project">${opt(P.map(p => [p.id, pName(p)]), pf, "All projects")}</select>
    <label class="search pj-q">${ic("search")}<input id="pj-tq" placeholder="Search tasks or people" value="${esc(S.tq || "")}" autocomplete="off"></label></div>`;
  const fName = id => phName(S.phases.find(x => x.id === id));
  return h + `<div class="card pj-tbl">${L.length ? `<div class="pj-th"><span>Task</span><span>Project</span><span>Given to</span><span>Status</span><span>Due</span></div>${L.map(t => `<button class="pj-trw${isOpenT(t) ? "" : " dn"}" data-pj="otask" data-id="${t.id}"><span class="pj-tt"><span class="no">#${t.no}</span> ${esc(t.title)}</span><span class="sub">${esc(pName(pById(t.pj_id)))}${t.pj_phase_id ? ` · ${esc(fName(t.pj_phase_id))}` : ""}</span><span>${esc(t.person_name || t.owner_name || "")}</span><span class="sub">${esc(t.status)}</span><span class="${cat(t) === "overdue" ? "bad" : ""}">${t.due_date ? fd(t.due_date) : "-"}</span></button>`).join("")}` : `<div class="empty">Nothing here.</div>`}</div>`;
}

/* ---------- dashboard, milestones, risks, workload ---------- */
const greet = () => { const h = new Date().getHours(), n = ((TT().me() || {}).full_name || "").split(" ")[0]; return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}${n ? ", " + n : ""}`; };
const IMP = { High: 3, Medium: 2, Low: 1 };
function reasons(s) { return [s.health === "Late" ? "past its target date" : "", s.tOd ? pl(s.tOd, "overdue task") : "", s.mLate ? pl(s.mLate, "late milestone") : "", s.fLate ? pl(s.fLate, s.F.some(f => f.plan_id) ? "step" : "phase") + " past end date" : "", s.fBehind ? pl(s.fBehind, s.F.some(f => f.plan_id) ? "step" : "phase") + " behind schedule" : "", s.pdBehind ? "dispatch behind the PDT plan this month" : ""].filter(Boolean).join(" · "); }
function vDash() {
  const L = scoped(), A = L.filter(live), St = new Map(A.map(p => [p.id, stats(p)])), t0 = TODAY(), in14 = addD(t0, 14);
  if (!L.length) return `${seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : ""}<div class="card"><div class="empty">${noneYet()}</div></div>`;
  const atRisk = A.filter(p => St.get(p.id).health === "At risk"), late = A.filter(p => St.get(p.id).health === "Late"), noPlan = A.filter(p => St.get(p.id).health === "No plan");
  const ids = new Set(L.map(p => p.id)), M = S.ms.filter(m => ids.has(m.project_id) && !m.done && m.due), mLate = M.filter(m => m.due < t0), mSoon = M.filter(m => m.due >= t0 && m.due <= in14);
  const T = S.tasks.filter(t => ids.has(t.pj_id) && isOpenT(t)), tOd = T.filter(t => t.due_date && t.due_date < t0);
  const R = S.risks.filter(r => ids.has(r.project_id) && r.status !== "Closed"), rHigh = R.filter(r => r.impact === "High");
  const line = late.length || atRisk.length ? `${[late.length ? pl(late.length, "project") + " " + (late.length === 1 ? "is" : "are") + " late" : "", atRisk.length ? pl(atRisk.length, "project") + " " + (atRisk.length === 1 ? "is" : "are") + " at risk" : ""].filter(Boolean).join(" and ")}.` : A.length ? (noPlan.length === A.length ? "None of your projects has a plan yet." : "Every planned project is on track.") : "No live projects.";
  let h = `${seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : ""}<div class="card pj-hero"><div><h2 class="pj-hl">${esc(line)}</h2><p class="sub">${scopeAll() ? "All projects" : "Projects you manage or are on the team of"} · ${pl(A.length, "live project")}${noPlan.length ? ` · ${noPlan.length} with no plan yet` : ""}</p></div>
    <div class="pj-hn">${[[late.length, "Late", late.length ? "bad" : ""], [atRisk.length, "At risk", atRisk.length ? "warn" : ""], [mLate.length, "Late milestones", mLate.length ? "bad" : ""], [tOd.length, "Overdue tasks", tOd.length ? "bad" : ""], [rHigh.length, "High risks open", rHigh.length ? "warn" : ""]].map(([n, l, c]) => `<div><b class="${c}">${n}</b><span>${l}</span></div>`).join("")}</div></div>`;
  const att = [...late, ...atRisk].map(p => ({ p, s: St.get(p.id) }));
  h += `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Needs attention</h2></div>${att.length ? `<div class="pj-list">${att.map(({ p, s }) => `<button class="pj-it pj-btn" data-pj="open" data-id="${p.id}"><div class="pj-itm"><b>${esc(pName(p))}</b><span class="sub">${esc(reasons(s))}${p.manager ? ` · ${esc(pplName(p.manager))}` : ""}</span></div>${pill(s.health)}</button>`).join("")}</div>` : `<div class="empty">Nothing late or at risk.</div>`}</div>
    <div class="card"><div class="pj-ch"><h2>Milestones</h2><a href="#projects" class="sub" data-pj="tab" data-v="ms">All milestones</a></div>${mLate.length || mSoon.length ? `<div class="pj-list">${[...mLate, ...mSoon].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 8).map(m => msRow(m)).join("")}</div>` : `<div class="empty">No milestones late or due in the next 2 weeks.</div>`}</div></div>`;
  /* production this month, for production projects (only people with PDT have the numbers) */
  const PP = A.filter(p => p.pd_project_id);
  if (PP.length && pdOk()) { const mk = t0.slice(0, 8) + "01", rows = PP.map(p => { const m = monthly(p); return { p, r: m && m.find(x => x.month === mk) }; }).filter(x => x.r && x.r.target);
    h += `<div class="card pj-pdc"><div class="pj-ch"><h2>Production this month</h2><span class="sub">From PDT</span></div>${rows.length ? `<div class="tw"><table class="t pj-mt"><thead><tr><th>Project</th><th class="n">Target</th><th class="n">Produced</th><th class="n">Dispatched</th><th style="min-width:140px">Dispatched of target</th></tr></thead><tbody>${rows.sort((a, b) => a.r.disp / a.r.target - b.r.disp / b.r.target).map(({ p, r }) => { const pc = Math.round(r.disp * 100 / r.target); return `<tr><td><a href="#projects" data-pj="open" data-id="${p.id}">${esc(p.code || pName(p))}</a></td><td class="n">${nf(r.target)}</td><td class="n">${nf(r.prod)}</td><td class="n">${nf(r.disp)}</td><td><span class="pj-mb"><span class="prog"><i style="width:${Math.min(100, pc)}%"></i></span><b>${pc}%</b></span></td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">None of these projects has a PDT plan this month.</div>`}</div>`; }
  h += `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Open risks and issues</h2><a href="#projects" class="sub" data-pj="tab" data-v="risks">All risks</a></div>${R.length ? riskTable(R.sort((a, b) => IMP[b.impact] - IMP[a.impact] || (a.due || "9").localeCompare(b.due || "9")).slice(0, 6), true) : `<div class="empty">Nothing open.</div>`}</div>
    <div class="card"><div class="pj-ch"><h2>Overdue tasks</h2><a href="#projects" class="sub" data-pj="tab" data-v="load">Workload</a></div>${tOd.length ? `<div class="pj-list">${tOd.sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 8).map(t => `<div class="pj-it"><div class="pj-itm"><a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a><span class="sub">${esc(t.person_name || t.owner_name || "")} · ${esc(pName(pById(t.pj_id)))} · <span class="bad">${fd(t.due_date)}</span></span></div></div>`).join("")}</div>` : `<div class="empty">No overdue tasks.</div>`}</div></div>`;
  return h;
}
function msRow(m, withTick) {
  const p = pById(m.project_id), t0 = TODAY(), late = !m.done && m.due && m.due < t0, ed = canEditP(p);
  return `<div class="pj-it">${withTick ? `<label class="chk"><input type="checkbox" data-pj="mstick" data-id="${m.id}"${m.done ? " checked" : ""}${ed ? "" : " disabled"} aria-label="Done"></label>` : `<span class="pj-dia${m.done ? " done" : late ? " late" : ""}"></span>`}<div class="pj-itm${m.done ? " dn" : ""}"><b>${esc(m.name)}</b><span class="sub"><a href="#projects" data-pj="open" data-id="${p.id}">${esc(pName(p))}</a></span></div><span class="pj-md ${late ? "bad" : ""}">${m.due ? fd(m.due) : "No date"}${late ? `<em>${dd(m.due, t0)} d late</em>` : !m.done && m.due ? `<em>in ${dd(t0, m.due)} d</em>` : ""}</span></div>`;
}
function vMs() {
  const ids = new Set(scoped().map(p => p.id)), t0 = TODAY(), M = S.ms.filter(m => ids.has(m.project_id)).sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
  const wk = addD(t0, 7), mo = addD(t0, 30);
  const G = [["Late", M.filter(m => !m.done && m.due && m.due < t0)], ["This week", M.filter(m => !m.done && m.due && m.due >= t0 && m.due <= wk)], ["Next 30 days", M.filter(m => !m.done && m.due && m.due > wk && m.due <= mo)], ["Later", M.filter(m => !m.done && m.due && m.due > mo)], ["No date", M.filter(m => !m.done && !m.due)]];
  const done = M.filter(m => m.done).sort((a, b) => (b.done_on || "").localeCompare(a.done_on || ""));
  let h = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : "";
  if (!M.length) return h + `<div class="card"><div class="empty">${scoped().length ? "No milestones yet. Add them on each project." : noneYet()}</div></div>`;
  h += G.filter(([, L]) => L.length).map(([l, L]) => `<div class="card pj-msg"><div class="pj-ch"><h2${l === "Late" ? ' class="bad"' : ""}>${l} <span class="sub">${L.length}</span></h2></div><div class="pj-list">${L.map(m => msRow(m, true)).join("")}</div></div>`).join("");
  if (done.length) h += `<details class="card pj-nodc"><summary>Done <span class="sub">${done.length}</span></summary><div class="pj-list">${done.map(m => msRow(m, true)).join("")}</div></details>`;
  return h;
}
function riskTable(R, showProj) {
  const t0 = TODAY();
  return `<div class="pj-list">${R.map(r => { const p = pById(r.project_id), late = r.status !== "Closed" && r.due && r.due < t0; return `<button class="pj-it pj-btn pj-risk${r.status === "Closed" ? " dn" : ""}" data-pj="risk" data-id="${r.id}"><span class="pj-imp ${r.impact.toLowerCase()}" title="${r.impact} impact">${r.impact[0]}</span><div class="pj-itm"><b>${esc(r.title)}</b><span class="sub">${[r.kind, showProj ? pName(p) : "", r.owner ? pplName(r.owner) : "No owner", r.status].filter(Boolean).map(esc).join(" · ")}${r.due ? ` · <span class="${late ? "bad" : ""}">${fd(r.due)}</span>` : ""}</span></div></button>`; }).join("")}</div>`;
}
function vRisks() {
  const ids = new Set(scoped().map(p => p.id)), all = S.risks.filter(r => ids.has(r.project_id)), f = S.rf || "open";
  const R = all.filter(r => f === "all" || (f === "open" ? r.status !== "Closed" : r.status === "Closed")).sort((a, b) => (a.status === "Closed") - (b.status === "Closed") || IMP[b.impact] - IMP[a.impact] || (a.due || "9").localeCompare(b.due || "9"));
  const n = k => all.filter(r => k === "all" || (k === "open" ? r.status !== "Closed" : r.status === "Closed")).length;
  let h = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : "";
  h += `<div class="pj-bar"><div class="seg">${[["open", "Open"], ["closed", "Closed"], ["all", "All"]].map(([k, l]) => `<button class="${f === k ? "on" : ""}" data-pj="rf" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>${scoped().length && allow("pj_risks") ? `<button class="btn pri" data-pj="addrisk">${ic("plus")} Raise a risk or issue</button>` : ""}</div>`;
  return h + `<div class="card">${R.length ? riskTable(R, true) : `<div class="empty">${!scoped().length ? noneYet() : f === "open" ? "Nothing open. Raise anything that could stop a project, with an owner and a date." : "Nothing here."}</div>`}</div>`;
}
function vLoad() {
  const ids = new Set(scoped().map(p => p.id)), t0 = TODAY(), wk = addD(t0, 7), T = S.tasks.filter(t => ids.has(t.pj_id) && isOpenT(t));
  const by = new Map(); T.forEach(t => { const k = t.person_name || t.owner_name || "Unassigned", r = by.get(k) || { name: k, open: 0, od: 0, wk: 0, P: new Map() }; r.open++; if (t.due_date && t.due_date < t0) r.od++; else if (t.due_date && t.due_date <= wk) r.wk++; r.P.set(t.pj_id, (r.P.get(t.pj_id) || 0) + 1); by.set(k, r); });
  const L = [...by.values()].sort((a, b) => b.od - a.od || b.open - a.open), mx = Math.max(1, ...L.map(r => r.open));
  let h = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : "";
  if (!L.length) return h + `<div class="card"><div class="empty">${scoped().length ? "No open tasks are linked to your projects yet. Add them from a project, or pick the project on a task in TT." : noneYet()}</div></div>`;
  return h + `<div class="card pj-tbl"><div class="pj-wh"><span>Person</span><span>Open tasks</span><span class="n">Overdue</span><span class="n">Due in 7 days</span><span>Projects</span></div>
    ${L.map(r => `<div class="pj-wr"><b>${esc(r.name)}</b><span class="pj-wb"><span class="prog"><i style="width:${Math.round(r.open * 100 / mx)}%"></i>${r.od ? `<i class="od" style="width:${Math.round(r.od * 100 / mx)}%"></i>` : ""}</span><b>${r.open}</b></span><span class="n${r.od ? " bad" : ""}">${r.od || "-"}</span><span class="n">${r.wk || "-"}</span><span class="pj-wp">${[...r.P.entries()].map(([id, n]) => `<button class="tag" data-pj="open" data-id="${id}">${esc((pById(id) || {}).code || pName(pById(id)))} ${n}</button>`).join("")}</span></div>`).join("")}</div>`;
}
function riskForm(r, pid) {
  const d = r || { kind: "Issue", impact: "Medium", status: "Open" }, people = (TT().people() || []).filter(x => x.email).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
  const P = scoped().filter(p => live(p) && canRisk(p)).sort((a, b) => pName(a).localeCompare(pName(b))), ed = !r || canEditP(pById(r.project_id)) || (allow("pj_risks") && (r.owner === meId() || r.created_by === meId()));
  TT().openModal(r ? "Risk or issue" : "Raise a risk or issue", `<div class="fgrid">
    ${field("What is it", `<input id="rf-title" maxlength="200" value="${esc(d.title || "")}" placeholder="e.g. PCB supplier slipping by 2 weeks"${ed ? "" : " disabled"}>`, 1)}
    ${field("Project", r || pid ? `<input value="${esc(pName(pById(r ? r.project_id : pid)))}" disabled>` : `<select id="rf-proj">${opt(P.map(x => [x.id, pName(x)]), "", "Choose")}</select>`, 1)}
    ${field("Type", `<select id="rf-kind"${ed ? "" : " disabled"}>${opt([["Issue", "Issue (happening now)"], ["Risk", "Risk (could happen)"]], d.kind)}</select>`)}
    ${field("Impact", `<select id="rf-imp"${ed ? "" : " disabled"}>${opt([["High", "High"], ["Medium", "Medium"], ["Low", "Low"]], d.impact)}</select>`)}
    ${field("Owner", `<select id="rf-owner"${ed ? "" : " disabled"}>${opt(people.map(x => [x.id, x.full_name || x.email]), d.owner, "Nobody yet")}</select>`)}
    ${field("Resolve by", `<input type="date" id="rf-due" value="${esc(d.due || "")}"${ed ? "" : " disabled"}>`)}
    ${field("Status", `<select id="rf-status"${ed ? "" : " disabled"}>${opt(["Open", "In progress", "Closed"].map(x => [x, x]), d.status)}</select>`)}
    ${field("Notes", `<textarea id="rf-note" rows="3" maxlength="2000" placeholder="Impact, what is being done, what is needed"${ed ? "" : " disabled"}>${esc(d.note || "")}</textarea>`, 1)}</div>`,
    `${ed ? `<button class="btn pri" data-pj="rsave">${r ? "Save" : "Raise it"}</button>` : ""}<button class="btn" data-act="mclose">${ed ? "Cancel" : "Close"}</button>${r && canEditP(pById(r.project_id)) ? `<button class="btn danger" data-pj="rdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "r", id: r ? r.id : null, pid: r ? r.project_id : pid || null };
  setTimeout(() => $("#rf-title") && !r && $("#rf-title").focus(), 50);
}

/* ---------- forms ---------- */
const field = (lab, inner, w) => `<label class="f${w ? " w" : ""}">${lab}${inner}</label>`;
const opt = (L, cur, none) => (none != null ? `<option value="">${none}</option>` : "") + L.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("");
function projForm(p) {
  const d = p || { status: "Active", start_date: TODAY(), team: [], manager: canAdd() ? null : meId() }, people = (TT().people() || []).filter(x => x.email).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
  const boss = canAdd(), lock = p && p.pd_project_id && !boss ? " disabled" : "", team = new Set(d.team || []);
  TT().openModal(p ? "Edit project" : "New project", `<div class="fgrid">
    ${field("Project name", `<input id="pf-name" maxlength="160" value="${esc(d.name || "")}" placeholder="e.g. River 3.3 kW offboard charger"${lock}>`, 1)}
    ${field("Project code", `<input id="pf-code" maxlength="80" value="${esc(d.code || "")}" placeholder="Needed for production projects"${lock}>`)}
    ${field("Customer", `<input id="pf-cust" value="${esc(d.customer || "")}"${lock}>`)}
    ${field("Status", `<select id="pf-status">${opt(ST.map(x => [x, x]), d.status)}</select>`)}
    ${field("Project manager", `<select id="pf-mgr"${boss ? "" : " disabled"}>${opt(people.map(x => [x.id, x.full_name || x.email]), d.manager, "Nobody yet")}</select>`)}
    ${field("Start", `<input type="date" id="pf-start" value="${esc(d.start_date || "")}">`)}
    ${field("Target end", `<input type="date" id="pf-end" value="${esc(d.end_date || "")}">`)}
    ${field("Goal", `<textarea id="pf-goal" rows="2" maxlength="4000" placeholder="What done looks like">${esc(d.goal || "")}</textarea>`, 1)}</div>
    <div class="f w pj-tf"><span>Team <em class="sub">They see this project in PJT</em></span><input id="pf-tq" placeholder="Search people" autocomplete="off"><div class="pj-tl">${people.map(x => `<label class="chk" data-tfrow="${esc((x.full_name + " " + x.email).toLowerCase())}"><input type="checkbox" data-team="${x.id}"${team.has(x.id) ? " checked" : ""}> ${esc(x.full_name || x.email)}</label>`).join("")}</div></div>
    ${d.pd_project_id ? `<p class="sub" style="margin:12px 0 0">${boss ? "This is a production project. Name, code and customer changes also change it in PDT." : "Production project: name, code and customer are changed in PDT."}</p>` : boss ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="pf-prod"> Production project: also add it to PDT so it can be planned there</label>` : ""}`,
    `<button class="btn pri" data-pj="psave">${p ? "Save" : "Create project"}</button><button class="btn" data-act="mclose">Cancel</button>${p && !p.pd_project_id && boss ? `<button class="btn danger" data-pj="pdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "p", id: p ? p.id : null };
  setTimeout(() => $("#pf-name") && $("#pf-name").focus(), 50);
}
function addChooser() {
  TT().openModal("Add project", `<div class="pj-add2"><button class="pj-addc" data-pj="addnew"><b>New project</b><span>Start a project that is not in the tracker yet. You manage it.</span></button>
    <button class="pj-addc" data-pj="addold"><b>Existing project</b><span>Take on a project that is already listed, for example from PDT, and has no manager yet.</span></button></div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
}
async function existingForm() {
  TT().openModal("Take on an existing project", `<div class="sub">Loading…</div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
  let L = []; try { L = await api().pjUnclaimed(); } catch (e) { $("#mb").innerHTML = `<div class="empty">${esc(errOf(e))}</div>`; return; }
  if (!$("#mb")) return;
  $("#mb").innerHTML = L.length ? `<p class="sub" style="margin-top:0">Projects with no manager yet. Taking one on makes you its manager. A project that already has a manager is not listed: ask that manager to add you to its team.</p>
    <input id="px-q" placeholder="Search by name, code or customer" style="width:100%;margin-bottom:10px" autocomplete="off"><div class="pj-ll">${L.map(x => `<div class="pj-it" data-pxrow="${esc([x.name, x.code, x.customer].join(" ").toLowerCase())}"><div class="pj-itm"><b>${esc(x.name || x.code)}</b><span class="sub">${[x.name && x.code ? x.code : "", x.customer, x.status].filter(Boolean).map(esc).join(" · ")}${x.pd ? ` <span class="pj-pd">PDT</span>` : ""}</span></div><button class="btn sm pri" data-pj="claim" data-id="${x.id}">Take it on</button></div>`).join("")}</div>`
    : `<div class="empty">Every project already has a manager. Ask the manager to add you to its team, or add a new project.</div>`;
}
function phaseForm(f, pid) {
  const d = f || { progress: 0 };
  const pn = d.plan_id ? S.plans.find(x => x.id === d.plan_id) : null;
  TT().openModal(pn ? `Edit step · ${pn.name}` : f ? "Edit phase" : "New phase", `<div class="fgrid">
    ${field(pn ? "Step" : "Phase", `<input id="ff-name" maxlength="120" value="${esc(d.name || "")}" placeholder="e.g. PPAP">`, 1)}
    ${field(pn ? "Planned start" : "Start", `<input type="date" id="ff-start" value="${esc(d.start_date || "")}">`)}
    ${field(pn ? "Planned end" : "End", `<input type="date" id="ff-end" value="${esc(d.end_date || "")}">`)}${pn ? field("Actual start", `<input type="date" id="ff-as" value="${esc(d.act_start || "")}">`) + field("Actual end", `<input type="date" id="ff-ae" value="${esc(d.act_end || "")}">`) : ""}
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

/* ---------- supplier Gantt charts ---------- */
function planBlock(x, own, n, canT) {
  const q = planStat(x), op = plOpen(x, n), r = (a, b) => a || b ? `${fd(a) || "?"} to ${fd(b) || "?"}` : "-";
  return `<div class="pj-plan"><div class="pj-plh"><button class="pj-tg${op ? " on" : ""}" data-pj="pltog" data-id="${x.id}" aria-expanded="${op}">${ic("chevr")}<span class="pj-itm"><b>${esc(x.name)}</b><span class="sub">${[x.part_no, x.supplier, q.now ? "Now: " + q.now.name : "All steps done"].filter(Boolean).map(esc).join(" · ")}</span></span></button>
    ${q.days ? `<span class="pj-h bad">${q.days} d late</span>` : `<span class="pj-h ${q.pct >= 100 ? "done" : "ok"}">${q.pct >= 100 ? "Done" : "On time"}</span>`}<span class="pj-pg sm"><span class="prog"><i style="width:${q.pct}%"></i></span><b>${q.pct}%</b></span>${own ? `<button class="pj-x" data-pj="pldel" data-id="${x.id}" title="Delete" aria-label="Delete ${esc(x.name)}">${ic("x")}</button>` : ""}</div>
    ${op ? `<div class="tw"><table class="t pj-st"><thead><tr><th>Step</th><th>Planned</th><th>Actual</th><th class="n">Late</th><th class="n">Progress</th>${canT ? "<th></th>" : ""}</tr></thead><tbody>${q.F.map(f => { const lt = lateBy(f), nt = S.tasks.filter(t => t.pj_phase_id === f.id).length; return `<tr><td>${own ? `<a href="#" data-pj="phase" data-id="${f.id}">${esc(f.name)}</a>` : esc(f.name)}${f.flag ? ` <span class="pj-h ${f.flag === "Delay" ? "bad" : "hold"}">${f.flag}</span>` : ""}${nt ? ` <span class="sub">${pl(nt, "task")}</span>` : ""}</td><td>${r(f.start_date, f.end_date)}</td><td>${f.act_start && f.progress < 100 ? `From ${fd(f.act_start)}` : r(f.act_start, f.act_end)}</td><td class="n${lt ? " bad" : ""}">${lt ? lt + " d" : "-"}</td><td class="n">${f.progress}%</td>${canT ? `<td class="n"><button class="pj-x" data-pj="task" data-phase="${f.id}" title="New task for this step" aria-label="New task for ${esc(f.name)}">${ic("plus")}</button></td>` : ""}</tr>`; }).join("")}</tbody></table></div><div class="sub pj-src">${esc(x.file_name || "")} · uploaded ${fd(iso(new Date(x.updated_at)))}</div>` : ""}</div>`;
}
function loadReader() {
  if (window.PJX) return Promise.resolve();
  return new Promise((res, rej) => { const me = document.querySelector('script[src^="pjt.js"]'), s = document.createElement("script"); s.src = "pjx.js" + (me && me.src.includes("?") ? "?" + me.src.split("?")[1] : ""); s.onload = res; s.onerror = () => { s.remove(); rej(new Error("Could not load the chart reader. Check your connection.")); }; document.head.append(s); });
}
function pickCharts(p) {
  const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.accept = ".xlsx,.xlsm,.pdf,.docx,.xls,.doc";
  i.onchange = async () => { const F = [...i.files]; if (!F.length) return;
    TT().openModal("Upload Gantt charts", `<div class="empty">Reading ${F.length === 1 ? esc(F[0].name) : pl(F.length, "file")}…</div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
    const up = S.up = { L: [], bad: [] };
    try { await loadReader(); for (const f of F) { try { (await PJX.read(f)).forEach(c => up.L.push({ ...c, pid: p ? p.id : null })); } catch (e) { up.bad.push([f.name, errOf(e)]); } } } catch (e) { up.bad.push(["", errOf(e)]); }
    if (S.up === up && $("#modal").classList.contains("open")) reviewCharts(); };
  i.click();
}
const upMatch = c => c.pid ? plansOf(c.pid).find(x => x.name.trim().toLowerCase() === c.name.trim().toLowerCase()) || null : null;
/* steps keep their identity (and their tasks) when the same tooling is uploaded again */
function upSteps(c, x) { const old = x ? stepsOf(x.id) : [], left = old.slice(); const steps = c.steps.map(s => { const i = left.findIndex(o => o.name.trim().toLowerCase() === s.name.trim().toLowerCase()); return { ...s, id: i >= 0 ? left.splice(i, 1)[0].id : null }; }); return { steps, gone: left }; }
function upNote(c) { if (!c.pid) return `<span class="pj-h warn">Choose the project</span>`; const x = upMatch(c); if (!x) return `<span class="pj-h ok">New tooling</span>`; const g = upSteps(c, x).gone.length; return `<span class="pj-h done">Updates the one uploaded ${fd(iso(new Date(x.updated_at)))}</span>${g ? ` <span class="pj-h warn">${pl(g, "step")} no longer in the chart will be removed</span>` : ""}`; }
function reviewCharts() {
  const { L, bad } = S.up, P = S.projects.filter(p => (live(p) || L.some(c => c.pid === p.id)) && canEditP(p)).sort((a, b) => pName(a).localeCompare(pName(b)));
  const d = (i, j, k, v, l) => `<td data-l="${l}"><input type="date" data-up="${i}.${j}.${k}" value="${esc(v || "")}" aria-label="${l}"></td>`;
  TT().openModal(L.length ? `Check ${L.length === 1 ? "the chart" : L.length + " charts"}` : "Nothing could be read", `<div class="pju">${bad.map(([n, m]) => `<div class="pju-bad">${n ? `<b>${esc(n)}</b> ` : ""}${esc(m)}</div>`).join("")}
    ${L.map((c, i) => `<section class="pju-c"><div class="pju-h"><div class="fgrid">
      ${field("Project", `<select data-up="${i}.pid">${opt(P.map(p => [p.id, pName(p) + (p.name && p.code ? ` (${p.code})` : "")]), c.pid, "Choose")}</select>`)}
      ${field("Tooling or part", `<input data-up="${i}.name" maxlength="120" value="${esc(c.name)}">`)}
      ${field("Part no.", `<input data-up="${i}.part_no" maxlength="80" value="${esc(c.part_no)}">`)}
      ${field("Supplier", `<input data-up="${i}.supplier" maxlength="120" value="${esc(c.supplier)}">`)}
      ${c.monthGuess ? field("The chart does not name its month. It starts in", `<input type="month" data-up="${i}.month" value="${c.from.slice(0, 7)}">`) : ""}</div>
      <button class="pj-x" data-pj="updrop" data-i="${i}" title="Leave this chart out" aria-label="Leave this chart out">${ic("x")}</button></div>
      <div class="pju-n"><span data-upn="${i}">${upNote(c)}</span><span class="sub">${esc(c.file)}</span></div>
      <div class="tw"><table class="t pju-t"><thead><tr><th>Step</th><th>Planned start</th><th>Planned end</th><th>Actual start</th><th>Actual end</th><th>Done %</th></tr></thead><tbody>${c.steps.map((s, j) => `<tr><td><input data-up="${i}.${j}.name" maxlength="120" value="${esc(s.name)}" aria-label="Step">${s.flag ? `<span class="pj-h ${s.flag === "Delay" ? "bad" : "hold"}">${s.flag}</span>` : ""}</td>${d(i, j, "start_date", s.start_date, "Planned start")}${d(i, j, "end_date", s.end_date, "Planned end")}${d(i, j, "act_start", s.act_start, "Actual start")}${d(i, j, "act_end", s.act_end, "Actual end")}<td data-l="Done %"><input type="number" min="0" max="100" data-up="${i}.${j}.progress" value="${s.progress}" aria-label="Done %"></td></tr>`).join("")}</tbody></table></div></section>`).join("")}</div>`,
    `${L.length ? `<button class="btn pri" data-pj="upsave">Save ${L.length === 1 ? "chart" : L.length + " charts"}</button>` : `<button class="btn pri" data-pj="upchart">Choose another file</button>`}<button class="btn" data-act="mclose">${L.length ? "Cancel" : "Close"}</button>`);
}
function readUp() { $$("[data-up]").forEach(el => { const k = el.dataset.up.split("."), c = S.up.L[+k[0]]; if (!c || k[1] === "month") return;
  if (k.length === 2) c[k[1]] = k[1] === "pid" ? +el.value || null : el.value.trim(); else c.steps[+k[1]][k[2]] = k[2] === "progress" ? Math.max(0, Math.min(100, Math.round(+el.value || 0))) : k[2] === "name" ? el.value.trim() : el.value || null; }); }
document.addEventListener("change", e => { const u = e.target.dataset && e.target.dataset.up; if (!u || !S.up) return; readUp(); const [i, k] = u.split("."), c = S.up.L[+i];
  if (k === "month") { if (e.target.value) { PJX.shift(c, e.target.value); reviewCharts(); } return; } const n = $(`[data-upn="${i}"]`); if (n) n.innerHTML = upNote(c); });
async function saveCharts(btn) {
  readUp(); const L = S.up.L, seen = new Set();
  for (const c of L) { const n = c.name || c.file;
    if (!c.pid) return toast(`Choose the project for ${n}`); if (!c.name) return toast(`Name the tooling in ${c.file}`);
    const key = c.pid + "|" + c.name.toLowerCase(); if (seen.has(key)) return toast(`${c.name} is there twice. Give each a different name, or leave one out`); seen.add(key);
    for (const s of c.steps) { if (!s.name) return toast(`A step in ${n} has no name`); if (s.start_date && s.end_date && s.end_date < s.start_date) return toast(`${s.name}: the planned end is before the start`); if (s.act_start && s.act_end && s.act_end < s.act_start) return toast(`${s.name}: the actual end is before the start`); } }
  btn.disabled = true; let n = 0; const pids = new Set(L.map(c => c.pid));
  try { while (L.length) { const c = L[0], x = upMatch(c); const id = await api().pjSavePlan({ id: x ? x.id : null, project_id: c.pid, name: c.name, part_no: c.part_no, supplier: c.supplier, file_name: c.file.slice(0, 255), steps: upSteps(c, x).steps }); if (id) S.openPl.set(id, true); L.shift(); n++; } }
  catch (e) { toast(errOf(e)); await load(true); reviewCharts(); return; }
  TT().closeModal(); S.up = null; toast(`${pl(n, "chart")} saved`); await load(true); TT().reload();
  if (pids.size === 1 && S.sel !== [...pids][0]) openP([...pids][0]);
}

/* ---------- clicks ---------- */
function go(k) { S.sel = null; if (!tabOk(k)) k = TABS_OK()[0][0]; if (TABS.some(([x]) => x === k)) { S.tab = k; ls.set("pj-tab", k); } TT().render(); scrollTo(0, 0); }
function openP(id) { TT().pushHist({ pj: { tab: S.tab, sel: id } }); S.sel = id; TT().render(); scrollTo(0, 0); }
document.addEventListener("click", async e => {
  const a = e.target.closest && e.target.closest("[data-pj]"); if (!a) return;
  const k = a.dataset.pj, id = +a.dataset.id || null, p = S.sel ? pById(S.sel) : null;
  if (a.tagName === "A" || k === "otask") e.preventDefault();
  if (k === "tab" && !tabOk(a.dataset.v)) { toast("That section is not switched on for you"); return; }
  if (k === "tab") { const same = S.tab === a.dataset.v && !S.sel; if (!same) TT().pushHist({ pj: { tab: a.dataset.v, sel: null } }); S.sel = null; S.tab = a.dataset.v; ls.set("pj-tab", S.tab); TT().render(); scrollTo(0, 0); return; }
  if (k === "retry") { S.failed = ""; load(); return; }
  if (k === "scope") { S.scope = a.dataset.v; ls.set("pj-scope", S.scope); TT().render(); return; }
  if (k === "rf") { S.rf = a.dataset.v; TT().render(); return; }
  if (k === "pm") { S.pm = a.dataset.v; TT().render(); return; }
  if (k === "tf") { S.tf = a.dataset.v; TT().render(); return; }
  if (k === "addrisk") { riskForm(null, p ? p.id : null); return; }
  if (k === "risk" && id) { const r = S.risks.find(x => x.id === id); if (r) riskForm(r); return; }
  if (k === "rsave") { const f = S.form, v = x => ($(x) || {}).value || "", title = v("#rf-title").trim(); if (!title) { toast("Say what the risk or issue is"); $("#rf-title").focus(); return; }
    const pid = f.pid || +v("#rf-proj") || null; if (!pid) { toast("Choose the project"); return; }
    const row = { id: f.id || undefined, title, kind: v("#rf-kind"), impact: v("#rf-imp"), owner: v("#rf-owner") || null, due: v("#rf-due") || null, status: v("#rf-status"), note: v("#rf-note").trim() };
    if (!f.id) row.project_id = pid;
    a.disabled = true; if (await run(() => api().pjSaveRisk(row), f.id ? "Saved" : "Raised")) { TT().closeModal(); S.form = null; } else a.disabled = false; return; }
  if (k === "rdel") { const r = S.risks.find(x => x.id === (S.form || {}).id); if (!r) return; TT().closeModal(); if (await confirmBox("Delete this?", `${esc(r.title)} will be deleted. Closing it keeps the record.`, "Delete")) await run(() => api().pjDelRisk(r.id), "Deleted"); return; }
  if (k === "filt") { S.filt = a.dataset.v; ls.set("pj-filt", S.filt); TT().render(); return; }
  if (k === "zoom") { const sc = a.closest(".pj-gcard") && a.closest(".pj-gcard").querySelector(".gt"), r = sc ? sc.scrollLeft / Math.max(1, sc.scrollWidth) : null; S.zoom = a.dataset.v; ls.set("pj-zoom", S.zoom); TT().render(); if (r != null) { const n = $(".pj-gcard .gt"); if (n) n.scrollLeft = r * n.scrollWidth; } return; }
  if (k === "open" && id) { openP(id); return; }
  if (k === "back") { if (history.state && history.state.pj && history.state.pj.sel) history.back(); else go(S.tab); return; }
  if (k === "new") { if (!canAddOwn()) return; addChooser(); return; }
  if (k === "addnew") { TT().closeModal(); projForm(null); return; }
  if (k === "addold") { existingForm(); return; }
  if (k === "claim" && id) { a.disabled = true; try { const r = await api().pjClaim(id); TT().closeModal(); toast(`You now manage ${pName(r)}`); await load(true); openP(r.id); } catch (err) { toast(errOf(err)); a.disabled = false; } return; }
  if (k === "edit" && p) { projForm(p); return; }
  if (k === "addphase" && p) { phaseForm(null, p.id); return; }
  if (k === "upchart") { pickCharts(p); return; }
  if (k === "pltog" && id) { const x = S.plans.find(y => y.id === id); if (x) { S.openPl.set(id, !plOpen(x, plansOf(x.project_id).length)); TT().render(); } return; }
  if (k === "pldel" && id) { const x = S.plans.find(y => y.id === id); if (!x || !canEditP(pById(x.project_id))) return;
    if (await confirmBox("Delete this tooling?", `${esc(x.name)} and its ${pl(stepsOf(id).length, "step")} will be deleted. Tasks stay in the project.`, "Delete")) { await run(() => api().pjDelPlan(id), "Tooling deleted"); TT().reload(); } return; }
  if (k === "updrop") { readUp(); S.up.L.splice(+a.dataset.i, 1); if (S.up.L.length) reviewCharts(); else { TT().closeModal(); S.up = null; } return; }
  if (k === "upsave") { saveCharts(a); return; }
  if (k === "phase" && id) { const f = S.phases.find(x => x.id === id); if (f && canEditP(pById(f.project_id))) phaseForm(f, f.project_id); return; }
  if (k === "addms" && p) { msForm(null, p.id); return; }
  if (k === "ms" && id) { const m = S.ms.find(x => x.id === id); if (m && canEditP(pById(m.project_id))) msForm(m, m.project_id); return; }
  if (k === "mstick" && id) { const m = S.ms.find(x => x.id === id); if (!m || !canEditP(pById(m.project_id))) return; const v = a.checked; m.done = v; await run(() => api().pjSaveMs({ id, done: v })); return; }
  if (k === "otask" && id) { if (allow("tasks") && TT().tById(id)) { TT().openTask(id); return; } const t = S.tasks.find(x => x.id === id); if (!t) return toast("That task is not available");
    const f = t.pj_phase_id && S.phases.find(x => x.id === t.pj_phase_id), t0 = TODAY();
    TT().openModal(`#${t.no} ${t.title}`, `<div class="pj-tv">${[["Status", esc(t.status)], ["Given to", esc(t.person_name || t.owner_name || "")], ["In the tracker of", esc(t.owner_name || "")], ["Project", esc(pName(pById(t.pj_id)))], ["Phase", f ? esc(phName(f)) : "None"], ["Start", t.start_date ? fd(t.start_date) : "Not set"], ["Due", t.due_date ? `<span class="${isOpenT(t) && t.due_date < t0 ? "bad" : ""}">${fd(t.due_date)}</span>` : "Not set"], ["Completed", t.completed_on ? fd(t.completed_on) : "Not yet"]].map(([l, v]) => `<div><span class="sub">${l}</span><b>${v}</b></div>`).join("")}</div>`, `<button class="btn" data-act="mclose">Close</button>`); return; }
  if (k === "task" && p) { if (!canTask()) return toast("You cannot add tasks to projects"); TT().openTask(null, { pj_id: p.id, pj_phase_id: +a.dataset.phase || null }); return; }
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
    if (cur && cur.pd_project_id && !code && !$("#pf-code").disabled) { toast("A production project needs its code"); return; }
    const row = { id: cur ? cur.id : undefined, status: v("#pf-status"), start_date: st, end_date: en, goal: v("#pf-goal").trim(), team: $$("[data-team]").filter(x => x.checked).map(x => x.dataset.team) };
    if (!$("#pf-name").disabled) Object.assign(row, { name: name || null, code: code || null, customer: v("#pf-cust").trim() || null });
    if (canAdd()) row.manager = v("#pf-mgr") || null; else if (!cur) row.manager = meId();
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
    if ($("#ff-as")) { row.act_start = v("#ff-as") || null; row.act_end = v("#ff-ae") || null; if (row.act_start && row.act_end && row.act_end < row.act_start) { toast("The actual end is before the actual start"); return; } }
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
  if (e.target.id === "pj-tq") { S.tq = e.target.value; const pos = e.target.selectionStart; S.force = true; try { TT().render(); } finally { S.force = false; } const i = $("#pj-tq"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  if (e.target.id === "px-q") { const q = e.target.value.trim().toLowerCase(); $$("[data-pxrow]").forEach(r => r.hidden = q && !r.dataset.pxrow.includes(q)); }
  if (e.target.id === "pf-tq") { const q = e.target.value.trim().toLowerCase(); $$("[data-tfrow]").forEach(r => r.hidden = q && !r.dataset.tfrow.includes(q)); }
  if (e.target.id === "pl-q") { const q = e.target.value.trim().toLowerCase(); $$("[data-plrow]").forEach(r => r.hidden = q && !r.dataset.plrow.includes(q)); }
  if (e.target.id === "ff-prog") { const o = $("#ff-pv"); if (o) o.textContent = e.target.value + "%"; }
});

/* ---------- inside TT: the Project field on a task, and the project chip on task rows ---------- */
function list() { return S.loaded ? S.projects : []; }
function phaseOpts(pid, cur) { const F = pid ? phasesOf(pid) : []; return F.length ? opt(F.map(f => [f.id, phName(f)]), cur, "No phase") : ""; }
function taskField(t, own) {
  if (!S.loaded || !allow("projects")) return "";
  if (own && !allow("pj_tasks") && !t.pj_id) return "";
  const cur = t.pj_id ? pById(t.pj_id) : null;
  if (!own || !allow("pj_tasks")) return cur ? `<div class="f"><span>Project</span><div style="padding-top:6px">${chip(t)}</div></div>` : "";
  const L = S.projects.filter(p => live(p) || p.id === t.pj_id).sort((a, b) => pName(a).localeCompare(pName(b)));
  if (!L.length) return "";
  const ph = phaseOpts(t.pj_id, t.pj_phase_id);
  return `<label class="f">Project<select id="e-pj_id">${opt(L.map(p => [p.id, pName(p) + (p.name && p.code ? ` (${p.code})` : "")]), t.pj_id, "None")}</select></label><label class="f" id="e-pj_phase_w"${ph ? "" : " hidden"}>Phase<select id="e-pj_phase_id">${ph}</select></label>`;
}
document.addEventListener("change", e => { if (e.target.id === "pj-tp") { S.tp = e.target.value; TT().render(); return; } if (e.target.id !== "e-pj_id") return; const w = $("#e-pj_phase_w"), s = $("#e-pj_phase_id"); if (!w || !s) return; const h = phaseOpts(+e.target.value || null, null); s.innerHTML = h; w.hidden = !h; });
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
