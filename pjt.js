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

const S = { loaded: false, loading: false, failed: "", projects: [], phases: [], plans: [], items: [], ptab: "over", stage: null, openPl: new Map(), ms: [], tasks: [], risks: [], tab: ls.get("pj-tab") || "dash", sel: null, scope: ls.get("pj-scope") || "",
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
const wasEnd = f => f.base_end && f.end_date && f.base_end !== f.end_date ? `<div class="sub">first planned to end ${fd(f.base_end)}</div>` : "";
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
    S.projects = d.projects || []; S.phases = d.phases || []; S.plans = d.plans || []; S.items = d.items || []; S.files = d.files || []; S.ms = d.milestones || []; S.tasks = d.tasks || []; S.risks = d.risks || []; S.pdSpan = new Map((d.span || []).map(x => [x.pj_id, x])); S.pdRows = d.pdPlans || [];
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
  const sg = sgSum(p), pct = sg.devUsed ? sg.pct : F.length ? Math.round(sum(F.map(f => f.progress * w(f))) / sum(F.map(w))) : T.length ? Math.round(tDone * 100 / T.length) : M.length ? Math.round(mDone * 100 / M.length) : 0;
  const fLate = F.filter(f => f.progress < 100 && f.end_date && f.end_date < t0).length;
  const fBehind = F.filter(f => f.progress < 100 && f.start_date && f.end_date && f.start_date <= t0 && f.end_date >= t0 && (dd(f.start_date, t0) + 1) * 100 / w(f) - f.progress > 25).length;
  const span = projSpan(p);
  const late = live(p) && p.end_date && p.end_date < t0 && pct < 100;
  const pp = pdPlan(p), planned = sg.used || F.length || M.length || T.length || p.end_date || pp;
  /* this month's dispatch against PDT's target, pro rata, once a week of the month has gone */
  let pdBehind = false;
  if (pp && pdOk() && live(p)) { const m = monthly(p), mk = t0.slice(0, 8) + "01", r = m && m.find(x => x.month === mk), day = +t0.slice(8), dim = new Date(+t0.slice(0, 4), +t0.slice(5, 7), 0).getDate();
    if (r && r.target > 0 && day >= 7) pdBehind = r.disp < 0.75 * r.target * day / dim; }
  const I = S.items.filter(x => x.project_id === p.id), bLate = I.filter(x => x.kind === "buy" && itLate(x)).length, cFail = I.filter(x => x.kind === "check" && x.status === "Failed").length, fc = live(p) ? forecast(p) : null;
  const health = !live(p) ? p.status : late ? "Late" : tOd || mLate || fLate || fBehind || pdBehind || bLate || sg.late || cFail || (fc && fc.over) ? "At risk" : p.status === "Planning" ? "Planning" : p.status === "On hold" ? "On hold" : !planned ? "No plan" : "On track";
  return { F, M, T, tDone, tOd, mDone, mLate, next, pct, fLate, fBehind, pdBehind, bLate, cFail, fc, health, span, sg };
}
const HK = { "No plan": "hold", "On track": "ok", "At risk": "warn", Late: "bad", Done: "done", Planning: "hold", "On hold": "hold", Cancelled: "hold" };
const pill = h => `<span class="pj-h ${HK[h] || "hold"}">${esc(h)}</span>`;
function projSpan(p) {
  const pp = pdPlan(p), ds = [p.start_date, p.end_date, ...(pp ? [pp[0], pp[1]] : []), ...phasesOf(p.id).flatMap(f => [f.start_date, f.end_date]), ...msOf(p.id).map(m => m.due), ...sgOf(p.id).flatMap(x => [x.data.start, x.due])].filter(Boolean).sort();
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
  return { dash: [greet(), ""], timeline: ["Timeline", ""], ms: ["Milestones", ""], prod: ["Production", ""], tasks: ["Tasks", ""], risks: ["Risks and issues", ""], load: ["Workload", ""] }[S.tab] || ["Projects", ""];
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
  return `<div class="pj-bar">${scopeSeg()}<div class="seg">${[["live", "In progress"], ["done", "Closed"], ["all", "All"]].map(([k, l]) => `<button class="${S.filt === k ? "on" : ""}" data-pj="filt" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>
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
  let h = `<div class="pj-bar"><button class="btn" data-pj="back">${ic("chevl")} All projects</button><span class="row" style="gap:8px"><button class="btn" data-pj="report">${ic("report")} Status report</button>${own ? `<button class="btn" data-pj="edit">Edit</button>` : ""}${canT ? `<button class="btn pri" data-pj="task">${ic("plus")} New task</button>` : ""}</span></div>`;
  h += `<div class="card pj-head"><div class="pj-top"><div><h2>${esc(pName(p))}${p.pd_project_id ? ` <span class="pj-pd" title="Also in PDT">PDT</span>` : ""}</h2><div class="pj-facts">${[p.name && p.code ? `Code ${esc(p.code)}` : "", p.customer ? `Customer ${esc(p.customer)}` : "", `Status ${esc(p.status)}`, s.sg.used || s.sg.life !== "Development" ? esc(s.sg.life) : "", mg ? `Manager ${esc(mg.full_name || mg.email)}` : "", p.start_date ? `Start ${fd(p.start_date)}` : "", p.end_date ? `Target ${fd(p.end_date)}${p.base_end && p.base_end !== p.end_date ? ` (was ${fd(p.base_end)})` : ""}` : "", s.fc ? (s.fc.over ? `<b class="bad">Expected ${fd(s.fc.date)}, ${s.fc.over} d late</b>` : `Expected ${fd(s.fc.date)}`) : ""].filter(Boolean).map(x => `<span>${x}</span>`).join("")}</div></div>${pill(s.health)}</div>
    ${p.goal ? `<p class="pj-goal">${esc(p.goal)}</p>` : ""}
    <div class="pj-pbar"><div class="prog"><i style="width:${s.pct}%"></i></div><div class="pj-meta"><span>${s.sg.devUsed ? `${s.sg.full} of ${pl(s.sg.dev.length, "stage")} complete before production` : s.F.length ? `From ${pl(s.F.length, s.F.some(f => f.plan_id) ? "step" : "phase")}` : s.T.length ? `From ${pl(s.T.length, "task")}` : pdPlan(p) ? `Planned in PDT for ${pl(pdPlan(p)[2], "month")}` : "No plan yet"}</span><b>${s.pct}%</b></div></div>
    ${(p.team || []).length ? `<div class="pj-team"><span class="sub">Team</span>${p.team.map(id => `<span class="tag">${esc(pplName(id) || "Removed account")}</span>`).join("")}</div>` : ""}
    ${p.pd_project_id || !canAdd() ? "" : `<div class="pj-pdl"><button class="btn sm" data-pj="mkprod">Make it a production project</button></div>`}</div>`;
  const hd = h; h = "";
  h += `<div class="kpis pj-kpis"><div class="kpi"><b>${s.F.filter(f => f.progress >= 100).length}/${s.F.length}</b><span>${PL.length ? "Steps done" : "Phases done"}</span></div><div class="kpi"><b>${s.T.filter(isOpenT).length}</b><span>Open tasks${s.tOd ? ` · <span class="bad">${s.tOd} overdue</span>` : ""}</span></div><div class="kpi"><b>${s.mDone}/${s.M.length}</b><span>Milestones${s.mLate ? ` · <span class="bad">${s.mLate} late</span>` : ""}</span></div><div class="kpi"><b class="pj-kn">${s.next ? esc(s.next.name) : "None"}</b><span>${s.next && s.next.due ? `Next milestone · ${fd(s.next.due)}` : "Next milestone"}</span></div></div>`;
  const kp = h; h = "";
  /* timeline: phases with their tasks under them, then tasks with no phase, milestones as diamonds */
  const rows = [], taskRow = t => ({ label: `<a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a>`, sub: esc(t.person_name || t.owner_name || ""), rc: "sm",
    start: t.start_date || t.created_on, end: t.due_date || t.completed_on || t.start_date || t.created_on, cls: "t " + (t.status === "Completed" ? "done" : isOpenT(t) && t.due_date && t.due_date < t0 ? "late" : "open"), dot: !t.due_date,
    tip: `#${t.no} ${t.title} · ${t.status}${t.due_date ? " · due " + fd(t.due_date) : ""}`, attrs: ` data-pj="otask" data-id="${t.id}"` });
  const pp = pdPlan(p); if (pp) rows.push({ label: "Production plan (PDT)", sub: pl(pp[2], "month"), start: pp[0], end: pp[1], cls: "pdp", tip: `Planned in PDT: ${fd(pp[0])} to ${fd(pp[1])}`, inl: "PDT plan" });
  s.sg.R.filter(({ d, s: q }) => !d.log && d.n !== "Production" && d.n !== "Tooling" && !q.skip && (q.start || q.end)).forEach(({ d, s: q }) => rows.push({ label: `<a href="#" data-pj="stage" data-v="${esc(d.n)}">${esc(d.n)}</a>`, sub: `${q.done}/${q.n}${q.late ? ` · <span class="bad">${q.late} late</span>` : ""}`, start: q.start, end: q.end, pct: q.pct, cls: "f" + (q.st === "Complete" ? " done" : q.late ? " late" : ""), inl: d.n, tip: `${d.n}: ${fd(q.start) || "?"} to ${fd(q.end) || "?"}, ${q.done} of ${q.n}`, attrs: ` data-pj="stage" data-v="${esc(d.n)}"` }));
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
  const tl = rows.length ? h : ""; h = "";
  /* production and dispatch from PDT */
  if (p.pd_project_id) {
    const m = monthly(p), mk = t0.slice(0, 8) + "01";
    h += `<div class="card pj-pdc"><h2>Production and dispatch</h2>${!pdOk() ? `<div class="empty">Production numbers are switched off for you.</div>` : !m.length ? `<div class="empty">PDT has no plan for this project yet.</div>` : `<div class="tw"><table class="t pj-mt"><thead><tr><th>Month</th><th class="n">Target</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th style="min-width:140px">Dispatched of target</th></tr></thead><tbody>
      ${m.map(r => { const pc = r.target ? Math.round(r.disp * 100 / r.target) : 0; return `<tr class="${r.month === mk ? "cur" : ""}"><td>${MON[+r.month.slice(5, 7) - 1]} ${r.month.slice(0, 4)}${r.month === mk ? ` <span class="tag">This month</span>` : ""}</td><td class="n">${nf(r.target)}</td><td class="n">${nf(r.pplan)}</td><td class="n">${nf(r.prod)}</td><td class="n">${nf(r.dplan)}</td><td class="n">${nf(r.disp)}</td><td><span class="pj-mb"><span class="prog"><i style="width:${Math.min(100, pc)}%"></i></span><b>${r.target ? pc + "%" : "-"}</b></span></td></tr>`; }).join("")}
      <tr class="tot"><td>Total</td><td class="n">${nf(sum(m.map(r => r.target)))}</td><td class="n">${nf(sum(m.map(r => r.pplan)))}</td><td class="n">${nf(sum(m.map(r => r.prod)))}</td><td class="n">${nf(sum(m.map(r => r.dplan)))}</td><td class="n">${nf(sum(m.map(r => r.disp)))}</td><td></td></tr></tbody></table></div>`}</div>`;
  }
  const prod = h; h = "";
  /* tooling: one block per supplier chart */
  if (PL.length || own) h += `<div class="card pj-pdc"><div class="pj-ch"><h2>Tooling and parts${PL.length ? ` <span class="sub">${PL.length}</span>` : ""}</h2>${own ? `<button class="btn sm${PL.length ? "" : " pri"}" data-pj="upchart">${ic("upload")} Upload Gantt charts</button>` : ""}</div>${PL.length ? PL.map(x => planBlock(x, own, PL.length, canT)).join("") : `<div class="empty">No tooling yet.</div>`}</div>`;
  const tool = h; h = "";
  /* phases, milestones, tasks */
  h += `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Phases</h2>${own ? `<button class="btn sm" data-pj="addphase">${ic("plus")} Add phase</button>` : ""}</div>
    ${own1.length ? `<div class="pj-list">${own1.map(f => { const n = s.T.filter(t => t.pj_phase_id === f.id), late = f.progress < 100 && f.end_date && f.end_date < t0; return `<div class="pj-it"><div class="pj-itm">${own ? `<a href="#" data-pj="phase" data-id="${f.id}"><b>${esc(f.name)}</b></a>` : `<b>${esc(f.name)}</b>`}<span class="sub">${[f.start_date || f.end_date ? `${fd(f.start_date) || "?"} to ${fd(f.end_date) || "?"}` : "No dates", f.in_charge, n.length ? pl(n.length, "task") : ""].filter(Boolean).map(esc).join(" · ")}${late ? ` · <span class="bad">${lateBy(f)} d late</span>` : ""}${f.base_end && f.end_date && f.base_end !== f.end_date ? ` · was ${fd(f.base_end)}` : ""}</span></div><span class="pj-pg sm"><span class="prog"><i style="width:${f.progress}%"></i></span><b>${f.progress}%</b></span>${canT ? `<button class="pj-x" data-pj="task" data-phase="${f.id}" title="New task in this phase" aria-label="New task in ${esc(f.name)}">${ic("plus")}</button>` : ""}</div>`; }).join("")}</div>` : `<div class="empty">No phases yet.</div>`}</div>
    <div class="card"><div class="pj-ch"><h2>Milestones</h2>${own ? `<button class="btn sm" data-pj="addms">${ic("plus")} Add milestone</button>` : ""}</div>
    ${s.M.length ? `<div class="pj-list">${s.M.map(m => `<div class="pj-it"><label class="chk"><input type="checkbox" data-pj="mstick" data-id="${m.id}"${m.done ? " checked" : ""}${own ? "" : " disabled"} aria-label="Done"></label><div class="pj-itm${m.done ? " dn" : ""}">${own ? `<a href="#" data-pj="ms" data-id="${m.id}"><b>${esc(m.name)}</b></a>` : `<b>${esc(m.name)}</b>`}<span class="sub">${m.due ? `<span class="${!m.done && m.due < t0 ? "bad" : ""}">${fd(m.due)}</span>${m.base_due && m.base_due !== m.due ? ` · was ${fd(m.base_due)}` : ""}` : "No date"}${m.done && m.done_on ? ` · done ${fd(m.done_on)}` : ""}</span></div></div>`).join("")}</div>` : `<div class="empty">No milestones yet.</div>`}</div></div>`;
  const pm = h; h = "";
  const R = S.risks.filter(r => r.project_id === p.id), ro = R.filter(r => r.status !== "Closed");
  h += `<div class="card pj-rc"><div class="pj-ch"><h2>Risks and issues${ro.length ? ` <span class="sub">${ro.length} open</span>` : ""}</h2>${canRisk(p) ? `<button class="btn sm" data-pj="addrisk">${ic("plus")} Raise</button>` : ""}</div>${R.length ? riskTable(R, false) : `<div class="empty">Nothing raised.</div>`}</div>`;
  const rk = h; h = "";
  const open = s.T.filter(isOpenT).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")), closed = s.T.filter(t => !isOpenT(t));
  const fName = id => phName(s.F.find(f => f.id === id));
  h += `<div class="card pj-tc"><div class="pj-ch"><h2>Tasks</h2><span class="row" style="gap:8px">${canT ? `<button class="btn sm" data-pj="link">Link my tasks</button><button class="btn sm pri" data-pj="task">${ic("plus")} New task</button>` : ""}</span></div>
    ${s.T.length ? `<div class="pj-list">${[...open, ...closed].map(t => `<div class="pj-it pj-tr${isOpenT(t) ? "" : " dn"}"><div class="pj-itm"><a href="#" data-pj="otask" data-id="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a><span class="sub">${[t.person_name || t.owner_name, t.status, fName(t.pj_phase_id)].filter(Boolean).map(esc).join(" · ")}${t.due_date ? ` · <span class="${isOpenT(t) && t.due_date < t0 ? "bad" : ""}">${fd(t.due_date)}</span>` : ""}</span></div></div>`).join("")}</div>` : `<div class="empty">No tasks linked yet.</div>`}</div>`;
  const tk = h, cnt = k => itemsOf(p.id, k).filter(x => KD[k].st ? itOpen(x) : false).length, bad = k => itemsOf(p.id, k).some(itLate);
  const sl = sum(s.sg.R.map(x => x.s.late)), any = k => itemsOf(p.id, k).length;
  if (S.ptab === "buy") { S.ptab = "stages"; S.stage = "Procurement"; }
  const Tb = [["over", "Overview"], ["stages", "Stages", sl, sl], ["plan", "Plan", 0, s.fLate], ["work", "Tasks and risks", s.T.filter(isOpenT).length + ro.length, s.tOd], ...(any("check") || !s.sg.used ? [["check", "Checklist", cnt("check"), bad("check")]] : []), ...(any("doc") || !s.sg.used ? [["doc", "Documents", cnt("doc"), bad("doc")]] : []), ...(own ? [["cost", "Costs"]] : []), ["files", "Files", (S.files || []).filter(f => f.project_id === p.id).length], ["log", "Updates"]];
  if (!Tb.some(([k]) => k === S.ptab)) S.ptab = "over";
  const tabsH = `<div class="pj-tabs" role="tablist">${Tb.map(([k, l, n, b]) => `<button role="tab" aria-selected="${S.ptab === k}" class="${S.ptab === k ? "on" : ""}" data-pj="ptab" data-v="${k}">${l}${n ? `<span class="${b ? "bad" : ""}">${n}</span>` : ""}</button>`).join("")}</div>`;
  const setup = own && !s.sg.used && !s.F.length ? `<div class="card pj-setup"><div><h2>Set up the project</h2></div><span class="row" style="gap:8px"><button class="btn pri" data-pj="sgset">Set up stages</button><button class="btn" data-pj="upchart">${ic("upload")} Upload Gantt charts</button></span></div>` : "";
  const logs = itemsOf(p.id, "log").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const body = { over: () => setup + kp + `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Late and next 7 days</h2></div>${upList(comingUp(p, 7), 10)}</div><div class="card"><div class="pj-ch"><h2>Latest updates</h2>${addBtn("log", p)}</div>${logs.length ? logList(logs.slice(0, 5)) : `<div class="empty">${KD.log.none}</div>`}</div></div>` + (() => { const C = projCharts(p), X = [C.prog, C.check, C.task].filter(Boolean); return X.length ? `<div class="dv-row">${X.map(x => DV.card(...x)).join("")}</div>` : ""; })() + prod,
    plan: () => setup + `${own ? `<div class="pj-bar" style="justify-content:flex-end"><button class="btn sm" data-pj="setup">Add from template</button><button class="btn sm" data-pj="rebase">Set as original plan</button></div>` : ""}` + tl + tool + pm,
    stages: () => vStages(p, prod),
    files: () => vFiles(p),
    work: () => tk + rk }[S.ptab];
  return hd + tabsH + `<div class="pj-body">${body ? body() : vItems(p, S.ptab)}</div>`;
}



/* ---------- production across projects (numbers come with PJT, no PDT needed) ---------- */
function vProd() {
  const h0 = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : ""; let h = h0;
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
  h = `<div class="pj-bar">${scopeSeg()}<div class="row pj-mnav"><button class="btn icon" data-pj="pm" data-v="${shift(-1)}" aria-label="Previous month">${ic("chevl")}</button><b>${MON[mi]} ${y}</b><button class="btn icon" data-pj="pm" data-v="${shift(1)}" aria-label="Next month">${ic("chevr")}</button>${mk !== cur ? `<button class="btn sm" data-pj="pm" data-v="${cur}">This month</button>` : ""}</div></div>`;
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
  if (!all.length) return h + `<div class="card"><div class="empty">${scoped().length ? `No tasks are linked to your projects yet.` : noneYet()}</div></div>`;
  h = `<div class="pj-bar">${scopeSeg()}<div class="seg">${[["open", "Open"], ["overdue", "Overdue"], ["done", "Done"], ["all", "All"]].map(([k, l]) => `<button class="${f === k ? "on" : ""}" data-pj="tf" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>
    <select id="pj-tp" aria-label="Project">${opt(P.map(p => [p.id, pName(p)]), pf, "All projects")}</select>
    <label class="search pj-q">${ic("search")}<input id="pj-tq" placeholder="Search tasks or people" value="${esc(S.tq || "")}" autocomplete="off"></label></div>`;
  const fName = id => phName(S.phases.find(x => x.id === id));
  return h + `<div class="card pj-tbl">${L.length ? `<div class="pj-th"><span>Task</span><span>Project</span><span>Given to</span><span>Status</span><span>Due</span></div>${L.map(t => `<button class="pj-trw${isOpenT(t) ? "" : " dn"}" data-pj="otask" data-id="${t.id}"><span class="pj-tt"><span class="no">#${t.no}</span> ${esc(t.title)}</span><span class="sub">${esc(pName(pById(t.pj_id)))}${t.pj_phase_id ? ` · ${esc(fName(t.pj_phase_id))}` : ""}</span><span>${esc(t.person_name || t.owner_name || "")}</span><span class="sub">${esc(t.status)}</span><span class="${cat(t) === "overdue" ? "bad" : ""}">${t.due_date ? fd(t.due_date) : "-"}</span></button>`).join("")}` : `<div class="empty">Nothing here.</div>`}</div>`;
}

/* ---------- dashboard, milestones, risks, workload ---------- */
const greet = () => { const h = new Date().getHours(), n = ((TT().me() || {}).full_name || "").split(" ")[0]; return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}${n ? ", " + n : ""}`; };
const IMP = { High: 3, Medium: 2, Low: 1 };
function reasons(s) { return [s.health === "Late" ? "past its target date" : "", s.tOd ? pl(s.tOd, "overdue task") : "", s.mLate ? pl(s.mLate, "late milestone") : "", s.fLate ? pl(s.fLate, s.F.some(f => f.plan_id) ? "step" : "phase") + " past end date" : "", s.fBehind ? pl(s.fBehind, s.F.some(f => f.plan_id) ? "step" : "phase") + " behind schedule" : "", s.fc && s.fc.over ? `expected ${s.fc.over} d after target` : "", s.bLate ? pl(s.bLate, "part") + " late" : "", s.sg.late ? pl(s.sg.late, "stage item") + " late" : "", s.cFail ? pl(s.cFail, "failed check") : "", s.pdBehind ? "dispatch behind the PDT plan this month" : ""].filter(Boolean).join(" · "); }
function vDash() {
  const L = scoped(), A = L.filter(live), St = new Map(A.map(p => [p.id, stats(p)])), t0 = TODAY();
  if (!L.length) return `${seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : ""}<div class="card"><div class="empty">${noneYet()}</div></div>`;
  const atRisk = A.filter(p => St.get(p.id).health === "At risk"), late = A.filter(p => St.get(p.id).health === "Late"), noPlan = A.filter(p => St.get(p.id).health === "No plan");
  const ids = new Set(L.map(p => p.id)), M = S.ms.filter(m => ids.has(m.project_id) && !m.done && m.due), mLate = M.filter(m => m.due < t0);
  const T = S.tasks.filter(t => ids.has(t.pj_id) && isOpenT(t)), tOd = T.filter(t => t.due_date && t.due_date < t0);
  const R = S.risks.filter(r => ids.has(r.project_id) && r.status !== "Closed"), rHigh = R.filter(r => r.impact === "High");
  const line = late.length || atRisk.length ? `${[late.length ? pl(late.length, "project") + " " + (late.length === 1 ? "is" : "are") + " late" : "", atRisk.length ? pl(atRisk.length, "project") + " " + (atRisk.length === 1 ? "is" : "are") + " at risk" : ""].filter(Boolean).join(" and ")}.` : A.length ? (noPlan.length === A.length ? "None of your projects has a plan yet." : "Every planned project is on track.") : "No live projects.";
  let h = `${seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : ""}<div class="card pj-hero"><div><h2 class="pj-hl">${esc(line)}</h2><p class="sub">${scopeAll() ? "All projects" : "Projects you manage or are on the team of"} · ${pl(A.length, "live project")}${noPlan.length ? ` · ${noPlan.length} with no plan yet` : ""}</p></div>
    <div class="pj-hn">${[[late.length, "Late", late.length ? "bad" : ""], [atRisk.length, "At risk", atRisk.length ? "warn" : ""], [mLate.length, "Late milestones", mLate.length ? "bad" : ""], [tOd.length, "Overdue tasks", tOd.length ? "bad" : ""], [rHigh.length, "High risks open", rHigh.length ? "warn" : ""]].map(([n, l, c]) => `<div><b class="${c}">${n}</b><span>${l}</span></div>`).join("")}</div></div>`;
  const riskCard = `<div class="card"><div class="pj-ch"><h2>Open risks and issues</h2><a href="#projects" class="sub" data-pj="tab" data-v="risks">All risks</a></div>${R.length ? riskTable(R.sort((a, b) => IMP[b.impact] - IMP[a.impact] || (a.due || "9").localeCompare(b.due || "9")).slice(0, 6), true) : `<div class="empty">Nothing open.</div>`}</div>`;
  const att = [...late, ...atRisk].map(p => ({ p, s: St.get(p.id) }));
  h += `<div class="grid2 pj-cols"><div class="card"><div class="pj-ch"><h2>Needs attention</h2></div>${att.length ? `<div class="pj-list">${att.map(({ p, s }) => `<button class="pj-it pj-btn" data-pj="open" data-id="${p.id}"><div class="pj-itm"><b>${esc(pName(p))}</b><span class="sub">${esc(reasons(s))}${p.manager ? ` · ${esc(pplName(p.manager))}` : ""}</span></div>${pill(s.health)}</button>`).join("")}</div>` : `<div class="empty">Nothing late or at risk.</div>`}</div>
    ${riskCard}</div>`;
  const up7 = A.flatMap(p => comingUp(p, 14)).filter(x => !x.start).sort((a, b) => a.date.localeCompare(b.date));
  if (up7.length) h += `<div class="card pj-pdc"><div class="pj-ch"><h2>Late and next 14 days</h2><span class="sub">${up7.length}</span></div>${upList(up7, 15, true)}</div>`;
  const lv = A.map(p => St.get(p.id)), hn = k => lv.filter(s => s.health === k).length;
  if (A.length) h += `<div class="dv-row">${DV.card("Project health", { type: "donut", h: 190, center: [String(A.length), "live"], parts: [{ name: "On track", value: hn("On track"), color: "good" }, { name: "At risk", value: hn("At risk"), color: "warn" }, { name: "Late", value: hn("Late"), color: "bad" }, { name: "Planning", value: hn("Planning"), color: "c1" }, { name: "On hold", value: hn("On hold"), color: "c7" }, { name: "No plan", value: hn("No plan"), color: "rest" }] })}${DV.card("Progress by project", { type: "hbar", max: 100, track: true, fmt: v => Math.round(v) + "%", series: [{ name: "Done", color: "c1" }], rows: A.filter(p => St.get(p.id).health !== "No plan").map(p => ({ name: p.code || pName(p), values: [St.get(p.id).pct], colors: [{ Late: "bad", "At risk": "warn" }[St.get(p.id).health] || "c1"] })).sort((a, b) => a.values[0] - b.values[0]).slice(0, 10) })}</div>`;
  /* production this month, for production projects (only people with PDT have the numbers) */
  const PP = A.filter(p => p.pd_project_id);
  if (PP.length && pdOk()) { const mk = t0.slice(0, 8) + "01", rows = PP.map(p => { const m = monthly(p); return { p, r: m && m.find(x => x.month === mk) }; }).filter(x => x.r && x.r.target);
    h += `<div class="card pj-pdc"><div class="pj-ch"><h2>Production this month</h2><span class="sub">From PDT</span></div>${rows.length ? `<div class="tw"><table class="t pj-mt"><thead><tr><th>Project</th><th class="n">Target</th><th class="n">Produced</th><th class="n">Dispatched</th><th style="min-width:140px">Dispatched of target</th></tr></thead><tbody>${rows.sort((a, b) => a.r.disp / a.r.target - b.r.disp / b.r.target).map(({ p, r }) => { const pc = Math.round(r.disp * 100 / r.target); return `<tr><td><a href="#projects" data-pj="open" data-id="${p.id}">${esc(p.code || pName(p))}</a></td><td class="n">${nf(r.target)}</td><td class="n">${nf(r.prod)}</td><td class="n">${nf(r.disp)}</td><td><span class="pj-mb"><span class="prog"><i style="width:${Math.min(100, pc)}%"></i></span><b>${pc}%</b></span></td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">None of these projects has a PDT plan this month.</div>`}</div>`; }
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
  if (!M.length) return h + `<div class="card"><div class="empty">${scoped().length ? "No milestones yet." : noneYet()}</div></div>`;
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
  let h = `<div class="pj-bar">${scopeSeg()}<div class="seg">${[["open", "Open"], ["closed", "Closed"], ["all", "All"]].map(([k, l]) => `<button class="${f === k ? "on" : ""}" data-pj="rf" data-v="${k}">${l}<span>${n(k)}</span></button>`).join("")}</div>${scoped().length && allow("pj_risks") ? `<button class="btn pri" data-pj="addrisk">${ic("plus")} Raise a risk or issue</button>` : ""}</div>`;
  return h + `<div class="card">${R.length ? riskTable(R, true) : `<div class="empty">${!scoped().length ? noneYet() : f === "open" ? "Nothing open." : "Nothing here."}</div>`}</div>`;
}
function vLoad() {
  const ids = new Set(scoped().map(p => p.id)), t0 = TODAY(), wk = addD(t0, 7), T = S.tasks.filter(t => ids.has(t.pj_id) && isOpenT(t));
  const by = new Map(); T.forEach(t => { const k = t.person_name || t.owner_name || "Unassigned", r = by.get(k) || { name: k, open: 0, od: 0, wk: 0, P: new Map() }; r.open++; if (t.due_date && t.due_date < t0) r.od++; else if (t.due_date && t.due_date <= wk) r.wk++; r.P.set(t.pj_id, (r.P.get(t.pj_id) || 0) + 1); by.set(k, r); });
  const L = [...by.values()].sort((a, b) => b.od - a.od || b.open - a.open), mx = Math.max(1, ...L.map(r => r.open));
  let h = seesAll() ? `<div class="pj-bar">${scopeSeg()}</div>` : "";
  if (!L.length) return h + `<div class="card"><div class="empty">${scoped().length ? "No open tasks yet." : noneYet()}</div></div>`;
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
    <div class="f w pj-tf"><span>Team</span><input id="pf-tq" placeholder="Search people" autocomplete="off"><div class="pj-tl">${people.map(x => `<label class="chk" data-tfrow="${esc((x.full_name + " " + x.email).toLowerCase())}"><input type="checkbox" data-team="${x.id}"${team.has(x.id) ? " checked" : ""}> ${esc(x.full_name || x.email)}</label>`).join("")}</div></div>
    ${d.pd_project_id ? `<p class="sub" style="margin:12px 0 0">${boss ? "Name, code and customer also change in PDT." : "Name, code and customer are changed in PDT."}</p>` : boss ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="pf-prod"> Production project (also in PDT)</label>` : ""}`,
    `<button class="btn pri" data-pj="psave">${p ? "Save" : "Create project"}</button><button class="btn" data-act="mclose">Cancel</button>${p && !p.pd_project_id && boss ? `<button class="btn danger" data-pj="pdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "p", id: p ? p.id : null };
  setTimeout(() => $("#pf-name") && $("#pf-name").focus(), 50);
}
function addChooser() {
  TT().openModal("Add project", `<div class="pj-add2"><button class="pj-addc" data-pj="addnew"><b>New project</b></button>
    <button class="pj-addc" data-pj="addold"><b>Existing project</b><span>With no manager yet</span></button></div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
}
async function existingForm() {
  TT().openModal("Take on an existing project", `<div class="sub">Loading…</div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
  let L = []; try { L = await api().pjUnclaimed(); } catch (e) { $("#mb").innerHTML = `<div class="empty">${esc(errOf(e))}</div>`; return; }
  if (!$("#mb")) return;
  $("#mb").innerHTML = L.length ? `
    <input id="px-q" placeholder="Search by name, code or customer" style="width:100%;margin-bottom:10px" autocomplete="off"><div class="pj-ll">${L.map(x => `<div class="pj-it" data-pxrow="${esc([x.name, x.code, x.customer].join(" ").toLowerCase())}"><div class="pj-itm"><b>${esc(x.name || x.code)}</b><span class="sub">${[x.name && x.code ? x.code : "", x.customer, x.status].filter(Boolean).map(esc).join(" · ")}${x.pd ? ` <span class="pj-pd">PDT</span>` : ""}</span></div><button class="btn sm pri" data-pj="claim" data-id="${x.id}">Take it on</button></div>`).join("")}</div>`
    : `<div class="empty">Every project already has a manager. Ask the manager to add you to its team, or add a new project.</div>`;
}
function phaseForm(f, pid, plan) {
  const d = f || { progress: 0, plan_id: plan || null };
  const pn = d.plan_id ? S.plans.find(x => x.id === d.plan_id) : null;
  TT().openModal(pn ? `${f ? "Edit" : "Add"} step · ${pn.name}` : f ? "Edit phase" : "New phase", `<div class="fgrid">
    ${field(pn ? "Step" : "Phase", `<input id="ff-name" maxlength="120" value="${esc(d.name || "")}" placeholder="e.g. PPAP">`, 1)}
    ${field(pn ? "Planned start" : "Start", `<input type="date" id="ff-start" value="${esc(d.start_date || "")}">`)}
    ${field(pn ? "Planned end" : "End", `<input type="date" id="ff-end" value="${esc(d.end_date || "")}">`)}${pn ? field("Actual start", `<input type="date" id="ff-as" value="${esc(d.act_start || "")}">`) + field("Actual end", `<input type="date" id="ff-ae" value="${esc(d.act_end || "")}">`) : ""}
    ${field("In charge", `<input id="ff-who" value="${esc(d.in_charge || "")}">`)}
    ${field(`Progress <output id="ff-pv">${d.progress}%</output>`, `<input type="range" id="ff-prog" min="0" max="100" step="5" value="${d.progress}" style="--p:${(d.progress || 0) / 100}">`)}</div>`,
    `<button class="btn pri" data-pj="fsave">${f ? "Save" : pn ? "Add step" : "Add phase"}</button><button class="btn" data-act="mclose">Cancel</button>${f ? `<button class="btn danger" data-pj="fdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "f", id: f ? f.id : null, pid, plan: d.plan_id };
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

/* ---------- parts, checklist, documents, costs and updates of a project ---------- */
const KD = {
  buy: { tab: "Parts", add: "Add part or order", one: "part or order", what: "Part or service", ph: "e.g. Enclosure casting", st: ["To order", "Ordered", "Partly received", "Received", "Not needed"], done: ["Received", "Not needed"], due: "Promised delivery", dn: "Received on", ownerL: "Followed up by", x: [["supplier", "Supplier"], ["part_no", "Part no."], ["tool", "Tooling", "tool"], ["lead", "Bulk lead time (days)", "num"], ["need", "Required in-house by", "date"], ["qty", "Order quantity", "num"], ["got", "Received quantity", "num"], ["moq", "MOQ", "num"], ["po", "PO no."], ["ordered_on", "Ordered on", "date"], ["iqc", "Incoming inspection", ["Pending", "Accepted", "Rejected", "Deviation"]]], none: "Nothing here yet." },
  check: { tab: "Checklist", add: "Add check", one: "check", what: "What must be true", ph: "e.g. Thermal test passed at 45 °C", st: ["Open", "Passed", "Failed", "Not needed"], done: ["Passed", "Not needed"], due: "By", dn: "Closed on", ownerL: "Owner", g: "Gate", gs: ["Design review", "Validation", "Certification", "PPAP", "Production release"], x: [["link", "Link to proof", "url"]], none: "Nothing here yet." },
  doc: { tab: "Documents", add: "Add document", one: "document", what: "Document", ph: "e.g. Enclosure 2D drawing", st: ["Draft", "For approval", "Approved", "Superseded"], done: ["Approved", "Superseded"], due: "Approval by", dn: "Approved on", ownerL: "Owner", g: "Type", gs: ["Drawing", "Specification", "BOM", "Test report", "Certificate", "Quotation or PO", "Other"], x: [["rev", "Revision"], ["link", "Link", "url"]], none: "Nothing here yet." },
  cost: { tab: "Costs", add: "Add cost", one: "cost", what: "Cost", ph: "e.g. Enclosure tooling", g: "Head", gs: ["Tooling", "Samples", "Testing and certification", "Equipment", "Travel", "Other"], x: [["planned", "Budget (₹)", "num"], ["committed", "Committed (₹)", "num"], ["paid", "Paid (₹)", "num"], ["supplier", "Supplier"]], none: "Nothing here yet." },
  log: { tab: "Updates", add: "Add update", one: "update", what: "In one line", ph: "e.g. T0 samples received, 2 of 5 rejected", g: "Type", gs: ["Update", "Decision", "Meeting", "Change"], x: [], none: "Nothing here yet." }
};
const itemsOf = (id, k) => S.items.filter(x => x.project_id === id && x.kind === k).sort((a, b) => (a.sort - b.sort) || (a.due || "9").localeCompare(b.due || "9") || a.id - b.id);
const itOpen = x => KD[x.kind].st && !KD[x.kind].done.includes(x.status);
const itLate = x => itOpen(x) && ((x.due && x.due < TODAY()) || x.status === "Failed");
const canItem = x => canEditP(pById(x.project_id)) || (x.kind !== "cost" && x.grp !== "Date change" && (x.owner === meId() || x.created_by === meId()));
const safeUrl = u => /^https?:\/\/\S+$/i.test(u || "") ? u : "";
const rs = n => "₹" + nf(n);
const byWho = x => pplName(x.created_by);

/* open steps push the end of their tooling (or of the phases) by the days they are late */
function forecast(p) {
  const F = phasesOf(p.id).filter(f => f.end_date), G = new Map(); F.forEach(f => { const k = f.plan_id || 0; G.set(k, [...(G.get(k) || []), f]); });
  let exp = null; G.forEach(L => { const slip = Math.max(0, ...L.filter(f => f.progress < 100).map(lateBy)), e = addD(L.map(f => f.end_date).sort().pop(), slip); if (L.some(f => f.progress < 100) && (!exp || e > exp)) exp = e; });
  if (!exp) return null; const t = p.end_date; return { date: t && t > exp ? t : exp, over: t && exp > t ? dd(t, exp) : 0 };
}
/* everything late, or due or starting in the next days */
function comingUp(p, n) {
  const t0 = TODAY(), to = addD(t0, n), out = [], put = (date, what, sub, attrs, start) => { if (date && date <= to) out.push({ p, date, what, sub, attrs, start }); };
  phasesOf(p.id).filter(f => f.progress < 100).forEach(f => { const a = canEditP(p) ? `data-pj="phase" data-id="${f.id}"` : ""; if (f.start_date > t0 && !f.act_start) put(f.start_date, phName(f), "Starts", a, true); else put(f.end_date, phName(f), `Ends · ${f.progress}% done`, a); });
  msOf(p.id).filter(m => !m.done).forEach(m => put(m.due, m.name, "Milestone", canEditP(p) ? `data-pj="ms" data-id="${m.id}"` : ""));
  S.items.filter(x => x.project_id === p.id && KD[x.kind].st && itOpen(x)).forEach(x => put(x.due, x.title, (x.kind === "stage" ? x.grp : { buy: "Part expected", check: "Check", doc: "Document" }[x.kind]) + (x.owner ? " · " + pplName(x.owner) : ""), `data-pj="item" data-id="${x.id}"`));
  tasksOf(p.id).filter(isOpenT).forEach(t => put(t.due_date, `#${t.no} ${t.title}`, `Task · ${t.person_name || t.owner_name || ""}`, `data-pj="otask" data-id="${t.id}"`));
  S.risks.filter(r => r.project_id === p.id && r.status !== "Closed").forEach(r => put(r.due, r.title, `${r.kind}${r.owner ? " · " + pplName(r.owner) : ""}`, `data-pj="risk" data-id="${r.id}"`));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function upList(L, max, showP) {
  const t0 = TODAY(), more = L.length - max;
  return L.length ? `<div class="pj-list">${L.slice(0, max).map(x => `<button class="pj-it pj-btn" ${x.attrs || "disabled"}><div class="pj-itm"><b>${esc(x.what)}</b><span class="sub">${[showP ? pName(x.p) : "", x.sub].filter(Boolean).map(esc).join(" · ")}</span></div><span class="pj-md ${x.date < t0 ? "bad" : ""}">${fd(x.date)}<em>${x.date < t0 ? `${dd(x.date, t0)} d late` : x.date === t0 ? "today" : `in ${dd(t0, x.date)} d`}</em></span></button>`).join("")}</div>${more > 0 ? `<div class="sub" style="padding-top:8px">and ${more} more</div>` : ""}` : `<div class="empty">Nothing late or due in the next 7 days.</div>`;
}
const stSel = x => canItem(x) ? `<select class="pj-ss s-${x.status === "Failed" || itLate(x) ? "bad" : itOpen(x) ? "open" : "ok"}" data-pjs="${x.id}" aria-label="Status">${opt(KD[x.kind].st.map(s => [s, s]), x.status)}</select>` : pill(x.status);
const linkOf = x => { const u = safeUrl(x.data.link); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open</a>` : ""; };
function itemRow(x) {
  const d = x.data || {}, late = itLate(x) && x.due && x.due < TODAY(), sub = { buy: [d.part_no, d.supplier, d.qty ? "Qty " + d.qty : "", d.po ? "PO " + d.po : ""], check: [pplName(x.owner), x.note], doc: [x.grp, d.rev ? "Rev " + d.rev : "", pplName(x.owner)] }[x.kind].filter(Boolean).map(esc).join(" · ");
  return `<div class="pj-it pj-ir k-${x.kind}"><div class="pj-itm">${canItem(x) ? `<a href="#" data-pj="item" data-id="${x.id}"><b>${esc(x.title)}</b></a>` : `<b>${esc(x.title)}</b>`}${sub ? `<span class="sub">${sub}</span>` : ""}</div>${linkOf(x)}<span class="pj-md ${late ? "bad" : ""}">${itOpen(x) ? (x.due ? fd(x.due) + (late ? `<em>${dd(x.due, TODAY())} d late</em>` : "") : "") : x.done_on ? fd(x.done_on) : ""}</span>${stSel(x)}</div>`;
}
const addBtn = (k, p) => k !== "cost" || canEditP(p) ? `<button class="btn sm pri" data-pj="additem" data-v="${k}">${ic("plus")} ${KD[k].add}</button>` : "";
function vItems(p, k) {
  const L = itemsOf(p.id, k), K = KD[k];
  if (k === "cost") {
    const T = f => sum(L.map(x => x.data[f])), b = T("planned"), c = T("committed"), pd = T("paid");
    return `${L.length ? `<div class="kpis pj-kpis"><div class="kpi"><b>${rs(b)}</b><span>Budget</span></div><div class="kpi"><b>${rs(c)}</b><span>Committed${b ? ` · ${Math.round(c * 100 / b)}%` : ""}</span></div><div class="kpi"><b>${rs(pd)}</b><span>Paid</span></div><div class="kpi"><b class="${c > b ? "bad" : ""}">${rs(Math.abs(b - c))}</b><span>${c > b ? "Over budget" : "Budget left"}</span></div></div><div class="dv-row" style="margin:0 0 16px">${DV.card(...projCharts(p).cost)}</div>` : ""}<div class="card"><div class="pj-ch"><h2>Costs</h2>${addBtn(k, p)}</div>${L.length ? `<div class="tw"><table class="t pj-mt pj-st"><thead><tr><th>Cost</th><th>Head</th><th class="n">Budget</th><th class="n">Committed</th><th class="n">Paid</th></tr></thead><tbody>${L.map(x => `<tr><td><a href="#" data-pj="item" data-id="${x.id}">${esc(x.title)}</a>${x.data.supplier ? `<div class="sub">${esc(x.data.supplier)}</div>` : ""}</td><td>${esc(x.grp || "")}</td><td class="n">${nf(x.data.planned)}</td><td class="n${num(x.data.committed) > num(x.data.planned) ? " bad" : ""}">${nf(x.data.committed)}</td><td class="n">${nf(x.data.paid)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">${K.none}</div>`}</div>`;
  }
  if (k === "log") return `<div class="card"><div class="pj-ch"><h2>Updates and decisions</h2>${addBtn(k, p)}</div>${L.length ? logList(L.sort((a, b) => b.created_at.localeCompare(a.created_at))) : `<div class="empty">${K.none}</div>`}</div>`;
  if (k === "check" && L.length) {
    const G = [...new Set([...K.gs, ...L.map(x => x.grp || "")])].map(g => [g, L.filter(x => (x.grp || "") === g)]).filter(([, l]) => l.length);
    return `<div class="card"><div class="pj-ch"><h2>Checklist</h2>${addBtn(k, p)}</div>${G.map(([g, l]) => { const d = l.filter(x => !itOpen(x)).length; return `<div class="pj-gate"><div class="pj-gth"><b>${esc(g || "Other")}</b><span class="pj-pg sm"><span class="prog"><i style="width:${Math.round(d * 100 / l.length)}%"></i></span><b>${d}/${l.length}</b></span></div><div class="pj-list">${l.map(itemRow).join("")}</div></div>`; }).join("")}</div>`;
  }
  return `<div class="card"><div class="pj-ch"><h2>${k === "buy" ? "Parts and orders" : K.tab}</h2>${addBtn(k, p)}</div>${L.length ? `<div class="pj-list">${[...L.filter(itOpen), ...L.filter(x => !itOpen(x))].map(itemRow).join("")}</div>` : `<div class="empty">${K.none}</div>`}</div>`;
}
function logList(L) {
  return `<div class="pj-log">${L.map(x => { const d = x.data || {}, dt = iso(new Date(x.created_at)), mv = d.from && d.to ? `${fd(d.from)} to ${fd(d.to)}${dd(d.from, d.to) ? ` <span class="${d.to > d.from ? "bad" : ""}">${Math.abs(dd(d.from, d.to))} d ${d.to > d.from ? "later" : "earlier"}</span>` : ""}` : d.from ? `${fd(d.from)} removed` : "";
    return `<div class="pj-le"><span class="pj-ld">${fd(dt)}</span><div class="pj-itm"><span><span class="tag">${esc(x.grp || "Update")}</span> ${canItem(x) && !["Date change", "Chart"].includes(x.grp) ? `<a href="#" data-pj="item" data-id="${x.id}"><b>${esc(x.title)}</b></a>` : `<b>${esc(x.title)}</b>`}</span>${mv ? `<span class="sub">${mv}</span>` : ""}${x.note ? `<span class="pj-lt">${esc(x.note)}</span>` : ""}<span class="sub">${esc(byWho(x))}</span></div></div>`; }).join("")}</div>`;
}
function itemForm(k, x, pid) {
  if (k === "stage") return stageForm(x ? x.grp : S.stage, x, pid);
  const K = KD[k], d = x || { status: K.st && K.st[0], data: {}, owner: k === "log" || k === "cost" ? null : meId() }, people = (TT().people() || []).filter(y => y.email).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email)), v = d.data || {};
  TT().openModal(x ? "Edit " + K.one : K.add, `<div class="fgrid">
    ${field(K.what, `<input id="it-title" maxlength="200" value="${esc(d.title || "")}" placeholder="${esc(K.ph)}">`, 1)}
    ${K.g ? field(K.g, `<select id="it-grp">${opt([...new Set([...K.gs, ...(d.grp ? [d.grp] : [])])].map(g => [g, g]), d.grp || K.gs[0])}</select>`) : ""}
    ${K.st ? field("Status", `<select id="it-st">${opt(K.st.map(s => [s, s]), d.status)}</select>`) : ""}
    ${K.ownerL ? field(K.ownerL, `<select id="it-owner">${opt(people.map(y => [y.id, y.full_name || y.email]), d.owner, "Nobody yet")}</select>`) : ""}
    ${K.due ? field(K.due, `<input type="date" id="it-due" value="${esc(d.due || "")}">`) : ""}
    ${K.x.map(([f, l, t]) => field(l, t === "tool" ? `<select data-itx="tool">${opt(plansOf(x ? x.project_id : pid).map(y => [y.id, y.name]), v.tool, "None needed")}</select>` : Array.isArray(t) ? `<select data-itx="${f}">${opt(t.map(y => [y, y]), v[f], "Not set")}</select>` : `<input data-itx="${f}" ${t === "date" ? 'type="date"' : t === "num" ? 'type="number" min="0" step="any" inputmode="decimal"' : t === "url" ? 'type="url" placeholder="https://"' : 'maxlength="300"'} value="${esc(v[f] ?? "")}">`)).join("")}
    ${field(k === "log" ? "Details" : "Notes", `<textarea id="it-note" rows="3" maxlength="4000">${esc(d.note || "")}</textarea>`, 1)}</div>`,
    `<button class="btn pri" data-pj="itsave">${x ? "Save" : "Add"}</button><button class="btn" data-act="mclose">Cancel</button>${x ? `<button class="btn danger" data-pj="itdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "i", k, id: x ? x.id : null, pid: x ? x.project_id : pid };
  setTimeout(() => $("#it-title") && !x && $("#it-title").focus(), 50);
}
const doneOn = (k, st, cur) => KD[k].st ? (KD[k].done.includes(st) ? cur || TODAY() : null) : null;
async function saveItem(btn) {
  const f = S.form, cur = f.id ? S.items.find(x => x.id === f.id) : null, v = x => ($(x) || {}).value || "", title = v("#it-title").trim(); if (!title) { toast("Fill in the first field"); $("#it-title").focus(); return; }
  const data = { ...(cur ? cur.data : {}) }; let bad = "";
  $$("[data-itx]").forEach(el => { const k = el.dataset.itx, y = el.value.trim(); if (!y) delete data[k]; else if (el.type === "url") { if (!safeUrl(y)) bad = "The link must start with https://"; data[k] = y; } else data[k] = el.type === "number" ? Math.max(0, +y || 0) : y; }); if (bad) return toast(bad);
  const row = { id: f.id || undefined, title, grp: f.grp || v("#it-grp") || null, status: v("#it-st") || null, owner: v("#it-owner") || null, due: v("#it-due") || null, note: v("#it-note").trim(), data, done_on: doneOn(f.k, v("#it-st"), $("#it-dn") ? v("#it-dn") || null : cur && cur.done_on) };
  if (row.due && data.start && row.due < data.start) return toast("The finish is before the start");
  if (!f.id) Object.assign(row, { project_id: f.pid, kind: f.k, ...(f.k === "stage" ? { sort: sgOf(f.pid, f.grp).length } : {}) });
  btn.disabled = true; if (await run(() => api().pjSaveItem(row), f.id ? "Saved" : "Added")) { TT().closeModal(); S.form = null; } else btn.disabled = false;
}
document.addEventListener("change", async e => { const id = e.target.dataset && +e.target.dataset.pjs; if (!id) return; const x = S.items.find(y => y.id === id); if (!x) return; const st = e.target.value; e.target.blur(); x.done_on = doneOn(x.kind, st, null); x.status = st; await run(() => api().pjSaveItem({ id, status: st, done_on: x.done_on })); TT().render(); });

/* ---------- project stages: from kickoff to the end of production ----------
   Items of a stage are pj_items of kind "stage" with the stage name in grp. Tooling uses the tooling charts,
   Procurement the parts list, Production the PDT numbers. p.stage_set keeps { skip: [stage], units, hours }. */
const SG_ST = ["Not started", "In progress", "On hold", "Done", "Not needed"];
KD.stage = { st: SG_ST, done: ["Done", "Not needed"] };
const YNC = ["Yes", "No", "To confirm"], PF = ["Pending", "Pass", "Fail"];
const W1 = L => L.map(t => [t]), WF = (L, k) => L.map(([t, v]) => [t, { [k]: v }]);
/* f: [key, label, type or list, hide in the table] */
const SG = [
  { n: "Kickoff", g: "dev", who: "Sales and R&D", exit: "Specification signed, feasibility approved", one: "document or information", f: [["must", "What it must contain"], ["value", "Value or details"]],
    std: WF([["Customer specification / RFQ", "Input, output, connector, IP rating, communication, cable length"], ["Scope and responsibility split", "What the customer supplies, what Dynolt supplies"], ["Volume forecast", "Monthly quantity, ramp plan, annual volume"], ["Target price and target cost", "Selling price, BOM cost target, tooling amortisation"], ["Technical feasibility review", "Power, thermal, size, IP and firmware gaps"], ["Applicable standards list", "Safety, EMC, IP, BIS / AIS, customer standards"], ["Risk list", "Technical, supply and timeline risks with owners"], ["Project timeline", "Key dates agreed with the customer"], ["Project team", "One named owner per department"], ["Quotation and commercial terms", "Price, tooling, MOQ, payment, warranty"], ["Customer LoI / PO", "Order number, date, quantity, validity"]], "must") },
  { n: "Drawings", g: "dev", who: "R&D Mechanical and Electrical", exit: "All drawings approved and released", one: "drawing", f: [["no", "Drawing no."], ["type", "Type", ["Mechanical", "Electrical", "PCB", "Harness", "Label", "Packaging"]], ["rev", "Revision"], ["checked", "Checked by", 0, 1], ["approved", "Approved by", 0, 1], ["released", "Released to supplier", "date"]],
    std: WF([["General assembly drawing", "Mechanical"], ["Exploded view", "Mechanical"], ["Enclosure top cover", "Mechanical"], ["Enclosure bottom cover", "Mechanical"], ["Heat sink", "Mechanical"], ["Gasket / sealing", "Mechanical"], ["Fan mounting", "Mechanical"], ["Circuit schematic: power", "Electrical"], ["Circuit schematic: control", "Electrical"], ["PCB layout and Gerber: power", "PCB"], ["PCB layout and Gerber: control", "PCB"], ["Transformer / magnetics", "Electrical"], ["Internal wiring harness", "Harness"], ["Output cable and connector assembly", "Harness"], ["AC input cord", "Harness"], ["Rating and warning labels", "Label"], ["Packing box and inserts", "Packaging"]], "type") },
  { n: "EBOM", g: "dev", who: "R&D", exit: "EBOM frozen, alternate for every critical part", one: "part", f: [["part_no", "Part no."], ["cat", "Category", ["Electronic", "Magnetics", "Electromech", "PCB", "Mechanical", "Cable", "Label"]], ["qty", "Qty per unit", "num"], ["uom", "UOM", 0, 1], ["make", "Make"], ["mpn", "Make part no."], ["alt", "Alternate make and part no."], ["crit", "Critical", ["Yes", "No"]], ["dno", "Drawing no.", 0, 1], ["rev", "BOM revision", 0, 1]],
    std: WF([["Power MOSFET", "Electronic"], ["Output rectifier", "Electronic"], ["Controller IC", "Electronic"], ["Microcontroller", "Electronic"], ["Bulk capacitor", "Electronic"], ["Output capacitor", "Electronic"], ["Transformer", "Magnetics"], ["Inductor / EMI choke", "Magnetics"], ["Input fuse", "Electronic"], ["MOV / surge protection", "Electronic"], ["NTC / temperature sensor", "Electronic"], ["Relay", "Electromech"], ["Cooling fan", "Electromech"], ["Power PCB", "PCB"], ["Control PCB", "PCB"], ["Heat sink", "Mechanical"], ["Thermal pad", "Mechanical"], ["Enclosure top cover", "Mechanical"], ["Enclosure bottom cover", "Mechanical"], ["Gasket", "Mechanical"], ["Fasteners", "Mechanical"], ["Internal harness", "Cable"], ["Output cable and connector", "Cable"], ["AC input cord", "Cable"], ["Rating label", "Label"]], "cat") },
  { n: "Validation", g: "dev", who: "R&D and Quality", exit: "All tests passed, design frozen", one: "test", f: [["build", "Build", ["EVT", "DVT", "PVT"]], ["ref", "Standard or spec"], ["crit", "Acceptance criteria"], ["qty", "Samples", "num"], ["at", "Tested at", ["Internal", "External lab", "Customer"], 1], ["result", "Result", PF]],
    std: WF([["Efficiency, power factor and THD", "EVT"], ["Output voltage, current and ripple", "EVT"], ["Charging profile with actual battery / BMS", "EVT"], ["Over voltage, over current and short circuit", "EVT"], ["Over temperature and blocked fan", "EVT"], ["Reverse polarity", "EVT"], ["Hi-pot, insulation and leakage current", "DVT"], ["Earth continuity", "DVT"], ["Full load thermal test", "DVT"], ["Input voltage fluctuation and brownout", "DVT"], ["Surge, ESD and EMI / EMC pre-check", "DVT"], ["Thermal cycling", "DVT"], ["Damp heat", "DVT"], ["Vibration", "DVT"], ["Drop test: unit and packed box", "DVT"], ["IP ingress test", "DVT"], ["Cable pull and connector mating cycles", "DVT"], ["Burn-in and life test", "DVT"], ["Firmware validation", "DVT"], ["Vehicle level test with customer", "DVT"]], "build") },
  { n: "Certification", g: "dev", who: "Quality and R&D", exit: "Certificates match the production configuration", one: "certificate", f: [["std", "Standard"], ["app", "Applicable", YNC], ["lab", "Lab or authority"], ["sent", "Samples sent", "date"], ["cert", "Certificate no."], ["valid", "Valid until", "date"]],
    std: [["Charger safety certification", "IS 17017 (relevant part)"], ["BIS licence / registration", "Scheme to confirm with BIS"], ["AIS approval", "AIS-138 (relevant part)"], ["EMI / EMC test report", "As per product standard"], ["IP rating test report", "IS/IEC 60529"], ["Certificates of safety critical parts", "Cord, plug, fuse, relay, MOV"], ["Wireless approval, if BLE / Wi-Fi used", "WPC ETA"], ["E-waste EPR registration", "CPCB"], ["Customer homologation", "Customer standard"]].map(([t, v]) => [t, { std: v, app: "To confirm" }]) },
  { n: "MBOM", g: "dev", who: "Production and Supply Chain", exit: "MBOM released with consumables and packing", one: "item", f: [["part_no", "Part no."], ["type", "Item type", ["EBOM part", "Sub-assembly", "Consumable", "Packaging"]], ["qty", "Qty per unit", "num"], ["uom", "UOM", 0, 1], ["scrap", "Scrap %", "num"], ["station", "Used at station"], ["mb", "Make or buy", ["Make", "Buy"]]],
    calc: [["Qty with scrap", x => x.data.qty ? +(num(x.data.qty) * (1 + num(x.data.scrap) / 100)).toFixed(3) : ""], ["In EBOM", (x, p) => x.data.type !== "EBOM part" ? "" : !x.data.part_no ? "Part no. missing" : sgOf(p.id, "EBOM").some(e => (e.data.part_no || "").toLowerCase() === x.data.part_no.toLowerCase()) ? "Yes" : "!Not in EBOM"]],
    std: WF([["PCBA: power board", "Sub-assembly"], ["PCBA: control board", "Sub-assembly"], ["Heat sink sub-assembly", "Sub-assembly"], ["Solder wire / bar", "Consumable"], ["Flux", "Consumable"], ["Thermal paste", "Consumable"], ["RTV silicone / sealant", "Consumable"], ["Conformal coating", "Consumable"], ["Potting compound, if used", "Consumable"], ["Thread locker", "Consumable"], ["Heat shrink sleeve", "Consumable"], ["Cable ties", "Consumable"], ["Serial number / QR label", "Consumable"], ["User manual and warranty card", "Packaging"], ["Inner box and inserts", "Packaging"], ["Master carton", "Packaging"], ["Tape and strapping", "Packaging"]], "type") },
  { n: "Tooling", g: "dev", who: "Mechanical and Production", exit: "Tools trialled, samples approved, handed over", own: 1 },
  { n: "Procurement", g: "dev", who: "Supply Chain", exit: "Pilot material in stock, bulk on confirmed PO", own: 1, one: "part" },
  { n: "Line setup", g: "dev", who: "Production", exit: "Stations ready, operators trained, within takt", one: "station", f: [["st", "Station no."], ["equip", "Equipment"], ["need", "Needed", "num"], ["have", "Available", "num"], ["ops", "Operators", "num"], ["ct", "Cycle time (s)", "num"], ["train", "Trained", ["Yes", "No"]]],
    calc: [["Gap", x => x.data.need ? (n => (n ? "!" : "") + n)(Math.max(0, num(x.data.need) - num(x.data.have))) : ""], ["Within takt", (x, p) => { const k = takt(p); return !k || !x.data.ct ? "" : num(x.data.ct) / Math.max(1, num(x.data.have)) <= k ? "Yes" : "!No"; }]],
    std: WF([["Line layout and process flow", "Layout drawing"], ["Power, ESD, air and lighting", "ESD mats, earthing, compressor"], ["Kitting", "Bins and trolleys"], ["PCBA loading and through-hole insertion", "Insertion bench"], ["Soldering", "Wave or manual solder station"], ["PCBA visual inspection", "Magnifier or AOI"], ["Firmware flashing and calibration", "Flashing jig, PC"], ["PCBA functional test", "Test jig, DC load"], ["Conformal coating / potting", "Dispensing set-up"], ["Heat sink assembly", "Torque driver, jig"], ["Final assembly and enclosure closing", "Torque driver, fixture"], ["Hi-pot, insulation and earth test", "Safety tester"], ["Burn-in", "Rack, loads, data logging"], ["End of line functional test", "AC source, DC load, test software"], ["Labelling and serialisation", "Label printer, scanner"], ["Final quality inspection", "Checklist, gauges"], ["Packing", "Packing table, weighing scale"], ["Rework station", "Solder and debug tools"]], "equip") },
  { n: "Quality documents", g: "dev", who: "Quality", exit: "Approved and displayed at the point of use", one: "document", f: [["use", "Purpose"], ["no", "Document no."], ["rev", "Revision"], ["approved", "Approved by"]],
    std: WF([["Process flow diagram", "Sequence of every operation and inspection"], ["DFMEA", "Design failure risks and actions"], ["PFMEA", "Process failure risks and actions"], ["Control plan", "What is checked, how, how often, by whom"], ["Work instructions per station", "Photo steps, torque and settings"], ["Incoming inspection plan", "Checks and sampling per critical part"], ["In-process inspection checklist", "Line checks and patrol inspection"], ["Final and pre-dispatch inspection checklist", "Checks before release to customer"], ["End of line test specification", "Test sequence and pass limits"], ["Burn-in specification", "Load, temperature, duration, limits"], ["Traceability plan", "Serial number linked to parts and test data"], ["MSA / Gage R&R", "Measurement systems are reliable"], ["Calibration list", "Instruments, due dates, certificates"], ["Operator skill matrix", "Who is qualified for which station"], ["Nonconformance and rework procedure", "Reaction when a unit or part fails"], ["Limit samples", "Accept and reject references"], ["Packing standard", "Pack quantity, orientation, labels"], ["Service manual and spares list", "Troubleshooting, spares, field support"]], "use") },
  { n: "PPAP", g: "dev", who: "Quality", exit: "PSW signed by the customer", one: "element", f: [["req", "Required", YNC], ["sent", "Submitted", "date"], ["dec", "Customer decision", ["Pending", "Approved", "Interim approval", "Rejected"]], ["com", "Customer comment"]],
    std: WF(["Design records", "Engineering change documents", "Customer engineering approval", "DFMEA", "Process flow diagram", "PFMEA", "Control plan", "Measurement system analysis", "Dimensional results", "Material and performance test results", "Initial process studies (Cpk / Ppk)", "Qualified laboratory documents", "Appearance approval report", "Sample production parts", "Master sample", "Checking aids", "Customer specific requirements", "Part submission warrant (PSW)"].map((t, i) => [`${i + 1}. ${t}`, "To confirm"]), "req") },
  { n: "Pilot run", g: "dev", who: "Production and Quality", exit: "Yield and takt met by regular operators", one: "check", f: [["target", "Target"], ["actual", "Actual"], ["result", "Result", PF]],
    std: W1(["Pilot build quantity completed", "Built by regular operators, not engineers", "Built on production tools, jigs and line", "Material from approved production suppliers", "First pass yield", "Cycle time against takt", "End of line test failures", "Burn-in failures", "Process capability of critical parameters", "Rework percentage and top defects", "Traceability check: serial number to test data", "Packing and transit check", "Customer sample approval", "Pilot run report and lessons learned"]) },
  { n: "Production sign-off", g: "dev", who: "Quality", exit: "Every department has approved with evidence", one: "department", f: [["what", "What is confirmed"], ["by", "Approver"], ["dec", "Decision", ["Pending", "Approved", "Conditional", "Rejected"]], ["cond", "Condition"]],
    std: WF([["R&D: Electrical", "Design frozen, validation passed"], ["R&D: Mechanical", "Drawings, tooling and samples approved"], ["R&D: Firmware", "Production firmware released"], ["Quality", "Control plan, PPAP and inspection ready"], ["Production", "Line, manpower and work instructions ready"], ["Supply Chain", "Material and supplier capacity secured"], ["Certification", "Certificates match production configuration"], ["Service", "Manual, spares and warranty process ready"], ["Sales", "Customer approval, PO and dispatch schedule"], ["Finance", "Product cost and margin verified"], ["Management", "Release for mass production"]], "what") },
  { n: "Ramp-up", g: "prod", who: "Production and Quality", exit: "Rate, yield and quality stable at full volume", one: "check", f: [["target", "Target"], ["actual", "Actual"], ["result", "Result", PF]],
    std: W1(["First mass production lot built", "First lot approved by customer", "Tighter inspection for the first lots", "Full daily rate reached", "First pass yield at target", "Supplier capacity proven at full rate", "Early field failures reviewed", "Tighter inspection closed"]) },
  { n: "Production", g: "prod", who: "Production and Dispatch", own: 1 },
  { n: "Monthly review", g: "prod", log: 1, who: "Project manager", one: "month", f: [["fpy", "First pass yield %", "num"], ["rej", "Line rejection %", "num"], ["otd", "On time dispatch %", "num"], ["ret", "Field returns (units)", "num"], ["cust", "Customer rejection (units)", "num"], ["act", "Main problem and action"]], due: "Review by" },
  { n: "Field quality", g: "prod", log: 1, who: "Quality and Service", one: "complaint", f: [["cno", "Complaint no."], ["raised", "Raised on", "date"], ["qty", "Units", "num"], ["sev", "Severity", ["High", "Medium", "Low"]], ["cause", "Root cause"], ["act", "Corrective action"], ["from", "Fixed from serial no.", 0, 1]], due: "Close by" },
  { n: "Changes", g: "prod", log: 1, who: "R&D and Quality", one: "change", f: [["ecn", "ECN no."], ["why", "Reason"], ["cert", "Affects certificate", YNC], ["cust", "Customer approval", ["Not needed", "Pending", "Approved", "Rejected"]], ["from", "Effective from (serial or date)"]], due: "Implement by" },
  { n: "End of production", g: "end", who: "Project manager", exit: "Production stopped, service supply secured", one: "action", f: [["detail", "Details"], ["qty", "Quantity", "num"]],
    std: WF([["Stop notice received or agreed with customer", "Letter or email, with the last date"], ["Last order quantity confirmed", "Final PO"], ["Last production date fixed", "Close the plan in PDT"], ["Raw material and finished stock cleared", "Use, return, sell or scrap"], ["Open supplier POs closed or cancelled", "Liability agreed"], ["Service spares stock built", "Quantity for the full warranty period"], ["Tooling and jigs returned or stored", "Owner, location, condition"], ["Line and equipment released", "Reassign or store"], ["Certificates and licences closed or kept", "As needed for warranty units"], ["Drawings, BOM and test data archived", "Final revision"], ["Payments and claims settled", "Customer and suppliers"], ["Lessons learned recorded", "For the next project"]], "detail") }
];
const GRP = { dev: "Before production", prod: "In production", end: "Closing" };
const sgDef = n => SG.find(s => s.n === n);
const sgOf = (id, n) => S.items.filter(x => x.kind === "stage" && x.project_id === id && (!n || x.grp === n)).sort((a, b) => (a.sort - b.sort) || a.id - b.id);
const sgSet = p => p.stage_set || {};
const sgSkip = (p, n) => (sgSet(p).skip || []).includes(n);
const takt = p => { const s = sgSet(p); return s.units ? Math.round((s.hours || 8) * 3600 / s.units) : 0; };
const need = x => x.status !== "Not needed";

/* ---- a tool: expected dates follow the days it is late today ---- */
const planEnd = f => f.progress >= 100 ? f.act_end || f.end_date : null;
function toolDates(x) {
  const q = planStat(x), smp = q.F.find(f => /\bT[01]\b|first sample|sample.*(receiv|submi)|trial/i.test(f.name)), exp = f => planEnd(f) || (f.end_date ? addD(f.end_date, q.days) : null);
  const over = q.F.length && q.pct >= 100, last = q.F.map(f => over ? planEnd(f) : f.end_date).filter(Boolean).sort().pop();
  return { q, sample: smp ? exp(smp) : null, end: last ? (over ? last : addD(last, q.days)) : null, over };
}
/* ---- a bought part: the tooling and sample time first, then the bulk lead time ---- */
function buyDates(x) {
  const d = x.data || {}, t = d.tool ? S.plans.find(y => y.id === +d.tool) : null, k = t ? toolDates(t) : null, lead = num(d.lead), t0 = TODAY();
  const tl = k && k.q.start && k.end ? dd(k.q.start, k.end) + 1 : null;
  const exp = x.status === "Received" ? x.done_on : x.due || (!lead ? null : d.ordered_on ? addD(d.ordered_on, lead) : k ? (k.end ? addD(k.end > t0 ? k.end : t0, lead) : null) : addD(t0, lead));
  return { t, k, tl, lead: lead || null, total: lead && (!d.tool || tl) ? lead + (tl || 0) : null, exp, late: exp && d.need && exp > d.need ? dd(d.need, exp) : 0, by: d.need && lead ? addD(d.need, -lead) : null };
}
const madeQty = p => { const m = monthly(p); return m ? sum(m.map(r => r.prod)) : 0; };

/* ---- one stage, in numbers ---- */
function sgStat(p, d) {
  const t0 = TODAY(); let L = [], done = 0, late = 0, begun = 0, s = [], e = [];
  if (d.n === "Tooling") { const P = plansOf(p.id).map(planStat); L = P; done = P.filter(q => q.pct >= 100).length; late = P.filter(q => q.days).length; begun = P.filter(q => q.pct > 0 || (q.start && q.start <= t0)).length; s = P.map(q => q.start); e = P.map(q => q.end); }
  else if (d.n === "Procurement") { L = itemsOf(p.id, "buy").filter(need); done = L.filter(x => x.status === "Received").length; late = L.filter(x => itLate(x) || (itOpen(x) && buyDates(x).late)).length; begun = L.filter(x => x.status !== "To order").length; s = L.map(x => buyDates(x).by); e = L.map(x => x.data.need || x.due); }
  else if (d.n === "Production") { const pp = pdPlan(p); s = pp ? [pp[0]] : []; e = pp ? [pp[1]] : []; }
  else { const A = sgOf(p.id, d.n); L = A.filter(need); done = L.filter(x => x.status === "Done").length; late = L.filter(itLate).length; begun = L.filter(x => x.status !== "Not started").length; s = L.map(x => x.data.start); e = L.map(x => x.due); if (A.length && !L.length) return { n: 0, done: 0, late: 0, pct: 100, st: "Not needed", k: "hold", start: null, end: null }; }
  s = s.filter(Boolean).sort(); e = e.filter(Boolean).sort();
  const n = L.length, skip = sgSkip(p, d.n), pct = n ? Math.round(done * 100 / n) : 0;
  let st, k;
  if (skip) [st, k] = ["Not needed", "hold"];
  else if (d.n === "Production") { const m = madeQty(p); [st, k] = p.status === "Done" ? ["Stopped", "done"] : m ? ["Running", "ok"] : s[0] ? ["Planned", "warn"] : ["Not started", "hold"]; }
  else if (d.log) [st, k] = !n ? ["No entries", "hold"] : late ? [`${late} late`, "bad"] : n > done ? [`${n - done} open`, "warn"] : ["All closed", "done"];
  else [st, k] = !n ? ["Not started", "hold"] : done === n ? ["Complete", "done"] : late ? ["Late", "bad"] : begun ? ["In progress", "ok"] : ["Not started", "hold"];
  return { n, done, late, pct, st, k, start: s[0] || null, end: e.pop() || null, skip };
}
/* the whole project: how far development is, and which part of its life it is in */
function sgSum(p) {
  const used = sgOf(p.id).length > 0, R = SG.map(d => ({ d, s: sgStat(p, d) })), dev = R.filter(r => r.d.g === "dev" && r.s.st !== "Not needed"), full = dev.filter(r => r.s.st === "Complete").length;
  const high = S.risks.filter(r => r.project_id === p.id && r.status !== "Closed" && r.impact === "High").length, pp = pdPlan(p);
  const made = madeQty(p) > 0 || !!(pp && !pdOk() && pp[0] <= TODAY()), stop = sgOf(p.id, "End of production").some(x => x.status === "In progress" || x.status === "Done");
  const life = p.status === "Done" || p.status === "Cancelled" ? "Closed" : stop ? "Closing" : made || (used && dev.length && full === dev.length) ? "In production" : "Development";
  /* a charger already running whose development was never tracked here is not shown as unfinished */
  const devUsed = dev.some(r => r.s.n), run = life !== "Development" && !devUsed;
  if (run) dev.forEach(r => { r.s.st = "Not tracked"; });
  return { used, devUsed, run, R, dev, full, high, life, ready: full === dev.length && !high, pct: dev.length ? Math.round(sum(dev.map(r => r.s.pct)) / dev.length) : 0, late: sum(R.map(r => r.d.own ? 0 : r.s.late)) };
}

/* ---- screens ---- */
const LIFE = ["Development", "In production", "Closing", "Closed"];
const lifeBar = l => `<div class="pj-life">${LIFE.map((x, i) => `<span class="${i < LIFE.indexOf(l) ? "past" : x === l ? "on" : ""}">${x}</span>`).join("")}</div>`;
function vStages(p, prodH) {
  const d = S.stage && sgDef(S.stage); if (d) return vStage(p, d, prodH);
  const s = sgSum(p), own = canEditP(p);
  const bar = `<div class="pj-bar">${lifeBar(s.life)}<span class="row" style="gap:8px"><button class="btn" data-pj="sgdoc">${ic("dl")} Download</button>${own ? `<button class="btn${s.used ? "" : " pri"}" data-pj="sgset">${ic("plus")} ${s.used ? "Add standard items" : "Set up stages"}</button>` : ""}</span></div>`;
  const kp = `<div class="kpis pj-kpis">${s.run ? `<div class="kpi"><b>${nf(sum((monthly(p) || []).map(r => r.disp)))}</b><span>Dispatched so far</span></div>` : `<div class="kpi"><b>${s.full}/${s.dev.length}</b><span>Stages complete before production</span></div>`}<div class="kpi"><b class="${s.R.some(r => r.s.late) ? "bad" : ""}">${sum(s.R.map(r => r.s.late))}</b><span>Items late</span></div><div class="kpi"><b class="${s.high ? "bad" : ""}">${s.high}</b><span>High issues open</span></div>${s.life === "Development" ? `<div class="kpi"><b class="pj-kn ${s.ready ? "" : "bad"}">${s.ready ? "Ready" : "Not ready"}</b><span>For mass production</span></div>` : `<div class="kpi"><b>${nf(madeQty(p))}</b><span>Produced so far</span></div>`}</div>`;
  return bar + kp + Object.entries(GRP).map(([g, gl]) => `<div class="card pj-tbl pj-sgc"><h2>${gl}</h2><div class="pj-sgh"><span>Stage</span><span>Status</span><span>Progress</span><span>Dates</span><span>To finish</span></div>${s.R.filter(r => r.d.g === g).map(({ d, s: q }) => `<button class="pj-sgr" data-pj="stage" data-v="${esc(d.n)}"><span class="pj-ln"><b>${SG.indexOf(d) + 1}. ${esc(d.n)}</b><span class="sub">${esc(d.who)}</span></span><span>${`<span class="pj-h ${q.k}">${esc(q.st)}</span>`}</span><span class="pj-pg">${d.n === "Production" ? `<span class="sub">${madeQty(p) ? nf(madeQty(p)) + " produced" : ""}</span>` : d.log ? `<span class="sub">${q.n ? `${q.done} of ${q.n} closed` : ""}</span>` : q.st === "Not needed" || !q.n ? "" : `<span class="prog"><i style="width:${q.pct}%"></i></span><b>${q.done}/${q.n}</b>`}</span><span class="pj-dt">${q.start || q.end ? `${fd(q.start) || "?"} to ${fd(q.end) || "?"}` : ""}${q.late ? ` <span class="bad">${q.late} late</span>` : ""}</span><span class="sub pj-sgx">${esc(d.exit || "")}</span></button>`).join("")}</div>`).join("");
}
const val = v => typeof v === "string" && v[0] === "!" ? `<span class="bad">${esc(v.slice(1))}</span>` : esc(v);
const show = (v, t) => v == null || v === "" ? "" : t === "date" ? fd(v) : t === "num" ? (+v).toLocaleString("en-IN", { maximumFractionDigits: 3 }) : ["Fail", "Rejected"].includes(v) ? `<span class="bad">${v}</span>` : esc(v);
function vStage(p, d, prodH) {
  const own = canEditP(p), q = sgStat(p, d), i = SG.indexOf(d), A = SG[i - 1], B = SG[i + 1], nav = (x, ico, l) => `<button class="btn" ${x ? `data-pj="stage" data-v="${esc(x.n)}" title="${esc(x.n)}"` : "disabled"} aria-label="${l}">${ic(ico)}</button>`;
  const L = d.own ? [] : sgOf(p.id, d.n), std = d.std && own && !q.skip && !L.length;
  const acts = { Tooling: own ? `<button class="btn" data-pj="upchart">${ic("upload")} Upload Gantt charts</button><button class="btn pri" data-pj="addtool">${ic("plus")} Add tooling</button>` : "", Procurement: `${own && sgOf(p.id, "EBOM").length ? `<button class="btn" data-pj="frombom">Add from EBOM</button>` : ""}<button class="btn" data-pj="sgfile">${ic("upload")} Upload file</button><button class="btn" data-pj="sgpaste">Paste from Excel</button><button class="btn pri" data-pj="additem" data-v="buy">${ic("plus")} Add part</button>`, Production: "" }[d.n]
    ?? `${d.n === "MBOM" && own && sgOf(p.id, "EBOM").length ? `<button class="btn" data-pj="frombom">Add from EBOM</button>` : ""}${d.n === "Line setup" && own ? `<button class="btn" data-pj="takt">${takt(p) ? `Takt ${takt(p)} s` : "Set takt"}</button>` : ""}<button class="btn" data-pj="sgfile">${ic("upload")} Upload file</button><button class="btn" data-pj="sgpaste">Paste from Excel</button>${std ? `<button class="btn" data-pj="sgstd">Add standard list</button>` : ""}<button class="btn pri" data-pj="addstage">${ic("plus")} Add ${d.one}</button>`;
  const bar = `<div class="pj-bar"><button class="btn" data-pj="stages">${ic("chevl")} All stages</button><span class="row" style="gap:6px">${nav(A, "chevl", "Previous stage")}${nav(B, "chevr", "Next stage")}</span><span class="row" style="gap:8px">${q.skip ? "" : acts}</span></div>`;
  const hd = `<div class="card pj-sgt"><div class="pj-top"><div><h2>${i + 1}. ${esc(d.n)}</h2><div class="pj-facts"><span>${esc(d.who)}</span>${d.exit ? `<span>To finish: ${esc(d.exit)}</span>` : ""}${q.start || q.end ? `<span>${fd(q.start) || "?"} to ${fd(q.end) || "?"}</span>` : ""}</div></div><span class="row" style="gap:8px"><span class="pj-h ${q.k}">${esc(q.st)}</span>${own && d.g === "dev" ? `<button class="btn sm" data-pj="sgskip">${q.skip ? "Bring back" : "Not needed"}</button>` : ""}</span></div>${!d.own && !d.log && q.n || (d.n === "Tooling" || d.n === "Procurement") && q.n ? `<div class="pj-pbar"><div class="prog"><i style="width:${q.pct}%"></i></div><div class="pj-meta"><span>${q.done} of ${q.n} done${q.late ? ` · <b class="bad">${q.late} late</b>` : ""}</span><b>${q.pct}%</b></div></div>` : ""}</div>`;
  if (q.skip) return bar + hd;
  if (d.n === "Tooling") return bar + hd + vTools(p, own);
  if (d.n === "Procurement") return bar + hd + vBuy(p);
  if (d.n === "Production") return bar + hd + vMade(p) + (prodH || `<div class="card"><div class="empty">This project is not in PDT yet.${canAdd() && !p.pd_project_id ? `<div style="margin-top:14px"><button class="btn pri" data-pj="mkprod">Make it a production project</button></div>` : ""}</div></div>`);
  const F = d.f.filter(f => !f[3]), C = d.calc || [];
  const ch = d.n === "Monthly review" && L.some(x => x.data.fpy) ? `<div class="dv-row">${DV.card("First pass yield and on time dispatch (%)", { type: "line", series: [{ name: "First pass yield", color: "c3", values: L.map(x => x.data.fpy ?? null) }, { name: "On time dispatch", color: "c1", values: L.map(x => x.data.otd ?? null) }], labels: L.map(x => x.title), fmt: v => v + "%" })}${DV.card("Field returns and customer rejection (units)", { type: "cols", series: [{ name: "Field returns", color: "c2", values: L.map(x => num(x.data.ret)) }, { name: "Customer rejection", color: "c8", values: L.map(x => num(x.data.cust)) }], labels: L.map(x => x.title) })}</div>` : "";
  return bar + hd + ch + `<div class="card pj-sgi">${L.length ? `<div class="tw"><table class="t pj-st pj-sg"><thead><tr><th>${esc(d.one[0].toUpperCase() + d.one.slice(1))}</th>${F.map(f => `<th class="${f[2] === "num" ? "n" : ""}">${esc(f[1])}</th>`).join("")}${C.map(c => `<th>${c[0]}</th>`).join("")}<th>Owner</th>${d.log ? "" : "<th>Start</th>"}<th>${d.due || "Finish"}</th><th>Status</th><th></th></tr></thead><tbody>${L.map(x => { const lt = itLate(x) && x.due; return `<tr class="${need(x) ? "" : "pj-na"}"><td>${canItem(x) ? `<a href="#" data-pj="item" data-id="${x.id}">${esc(x.title)}</a>` : esc(x.title)}</td>${F.map(f => `<td class="${f[2] === "num" ? "n" : f[2] ? "" : "tx"}">${show(x.data[f[0]], f[2])}</td>`).join("")}${C.map(c => `<td>${val(c[1](x, p))}</td>`).join("")}<td>${esc(pplName(x.owner))}</td>${d.log ? "" : `<td>${fd(x.data.start)}</td>`}<td class="${lt ? "bad" : ""}">${x.status === "Done" ? fd(x.done_on) : fd(x.due)}${lt ? `<div class="sub bad">${dd(x.due, TODAY())} d late</div>` : ""}</td><td>${stSel(x)}</td><td>${linkOf(x)}</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">Nothing here yet.</div>`}</div>`;
}
function toolChart(x, own) {
  const q = planStat(x); if (!q.F.some(f => f.start_date)) return "";
  return `<div class="pj-gcard pj-tgt">${gantt(q.F.map(f => { const lt = lateBy(f), at = own ? ` data-pj="phase" data-id="${f.id}"` : "", ae = f.act_start || f.act_end ? f.act_end || (f.act_start > TODAY() ? f.act_start : TODAY()) : null;
    return { rc: "sm", label: own ? `<a href="#"${at}>${esc(f.name)}</a>` : esc(f.name), sub: `${f.progress}%${lt ? ` · <span class="bad">${lt} d late</span>` : ""}`, start: f.start_date, end: f.end_date, cls: "pln", tip: `Planned ${fd(f.start_date)} to ${fd(f.end_date)}`, attrs: at, extra: ae ? [{ start: f.act_start || f.start_date, end: ae, cls: "act" + (lt ? " late" : ""), tip: `Actual ${fd(f.act_start)} to ${f.act_end ? fd(f.act_end) : "now"}`, attrs: at }] : [] }; }))}</div>`;
}
function vTools(p, own) {
  const PL = plansOf(p.id); if (!PL.length) return `<div class="card"><div class="empty">No tooling yet.</div></div>`;
  return `<div class="card pj-pdc" style="margin-top:0"><div class="pj-ch"><h2>Tooling <span class="sub">${PL.length}</span></h2><span class="row" style="gap:14px"><span class="pj-key"><i class="p"></i>Planned<i class="a"></i>Actual</span>${zoomSeg()}</span></div>${PL.map(x => planBlock(x, own, PL.length, canTask(), true)).join("")}</div>`;
}
function toolFacts(x) {
  const k = toolDates(x), d = x.data || {};
  return `<div class="pj-facts pj-tf2">${[d.type, d.qty ? `Qty ${esc(d.qty)}` : "", d.result ? `Trial ${esc(d.result)}` : "", k.q.start ? `Start ${fd(k.q.start)}` : "", k.sample ? `First samples ${fd(k.sample)}` : "", k.end ? (k.over ? `Finished ${fd(k.end)}` : k.q.days ? `<b class="bad">Expected ${fd(k.end)}, ${k.q.days} d late</b>` : `Expected ${fd(k.end)}`) : ""].filter(Boolean).map(t => `<span>${t}</span>`).join("")}</div>`;
}
function vBuy(p) {
  const L = itemsOf(p.id, "buy"); if (!L.length) return `<div class="card"><div class="empty">No parts yet.</div></div>`;
  const D0 = v => v == null ? "" : v + " d";
  return `<div class="card pj-sgi"><div class="tw"><table class="t pj-st pj-sg pj-buy"><thead><tr><th colspan="3"></th><th colspan="4" class="g1">Lead time 1: tooling and samples</th><th colspan="5" class="g2">Lead time 2: bulk procurement</th><th colspan="3"></th></tr><tr><th>Part</th><th>Status</th><th>Supplier</th><th class="g1">Tooling</th><th class="n">Time</th><th>First samples</th><th>Samples approved</th><th class="n g2">Time</th><th class="n">Total</th><th>Order by</th><th>In-house by</th><th>Expected</th><th class="n">Qty</th><th>PO no.</th><th>Followed up by</th></tr></thead><tbody>${L.map(x => { const b = buyDates(x), d = x.data, open = itOpen(x), od = open && b.by && !d.ordered_on && b.by < TODAY(); return `<tr class="${need(x) ? "" : "pj-na"}"><td>${canItem(x) ? `<a href="#" data-pj="item" data-id="${x.id}">${esc(x.title)}</a>` : esc(x.title)}${d.part_no ? `<div class="sub">${esc(d.part_no)}</div>` : ""}</td><td>${stSel(x)}</td><td>${esc(d.supplier || "")}</td><td class="g1">${b.t ? `<a href="#" data-pj="totool" data-id="${b.t.id}">${esc(b.t.name)}</a>` : d.tool ? "Deleted" : ""}</td><td class="n">${D0(b.tl)}</td><td>${b.k ? fd(b.k.sample) : ""}</td><td>${b.k ? fd(b.k.end) : ""}</td><td class="n g2">${D0(b.lead)}</td><td class="n">${D0(b.total)}</td><td class="${od ? "bad" : ""}">${fd(b.by)}</td><td>${fd(d.need)}</td><td class="${open && b.late ? "bad" : ""}">${fd(b.exp)}${open && b.late ? `<div class="sub bad">${b.late} d late</div>` : ""}</td><td class="n">${d.qty ? `${esc(d.got || 0)} / ${esc(d.qty)}` : ""}</td><td>${esc(d.po || "")}</td><td>${esc(pplName(x.owner))}</td></tr>`; }).join("")}</tbody></table></div></div>`;
}
function vMade(p) {
  const m = monthly(p); if (!m || !m.length) return "";
  const T = k => sum(m.map(r => r[k])), l = r => `${MON[+r.month.slice(5, 7) - 1]} ${r.month.slice(2, 4)}`, first = m.find(r => r.prod), last = [...m].reverse().find(r => r.prod);
  return `<div class="kpis pj-kpis"><div class="kpi"><b>${nf(T("prod"))}</b><span>Produced so far</span></div><div class="kpi"><b>${nf(T("disp"))}</b><span>Dispatched so far</span></div><div class="kpi"><b class="pj-kn">${first ? l(first) : "Not yet"}</b><span>First produced</span></div><div class="kpi"><b class="pj-kn">${last ? l(last) : "Not yet"}</b><span>Last produced</span></div></div><div class="dv-row">${DV.card("Produced and dispatched by month", { type: "cols", labels: m.map(l), series: [{ name: "Target", color: "c1", values: m.map(r => r.target) }, { name: "Produced", color: "c2", values: m.map(r => r.prod) }, { name: "Dispatched", color: "c3", values: m.map(r => r.disp) }] })}</div>`;
}

/* ---- setting up ---- */
function setupForm(p) {
  const src = S.sgs || "std", from = +src ? pById(+src) : null, run1 = sgSum(p).life !== "Development", O = S.projects.filter(x => x.id !== p.id && sgOf(x.id).length).sort((a, b) => pName(a).localeCompare(pName(b)));
  const n = d => from ? sgOf(from.id, d.n).length : (d.std || []).length, L = SG.filter(d => !d.own && !(d.log) && n(d));
  TT().openModal("Set up stages", `${O.length ? `<div class="fgrid">${field("Start from", `<select id="sg-src">${opt([["std", "Dynolt standard list"], ...O.map(x => [x.id, pName(x)])], src)}</select>`, 1)}</div>` : ""}${Object.entries(GRP).map(([g, gl]) => { const G = L.filter(d => d.g === g); return G.length ? `<div class="pj-sgk"><b>${gl}</b>${G.map(d => { const has = sgOf(p.id, d.n).length; return `<label class="chk"><input type="checkbox" data-sgk="${esc(d.n)}"${!has && (g !== "end") && !(run1 && g === "dev") && !sgSkip(p, d.n) ? " checked" : ""}> <span>${esc(d.n)} <span class="sub">${pl(n(d), "item")}${has ? `, ${has} already there` : ""}</span></span></label>`; }).join("")}</div>` : ""; }).join("")}`,
    `<button class="btn pri" data-pj="sgsave">Add to project</button><button class="btn" data-act="mclose">Cancel</button>`);
  S.form = { kind: "sg", pid: p.id, src };
}
const DROP = ["start", "link", "released", "sent", "actual", "result", "dec", "com", "cert", "valid", "checked", "approved", "have", "train", "by", "cond", "value"];
function stdRows(pid, d, from) {
  const have = new Set(sgOf(pid, d.n).map(x => x.title.toLowerCase())), L = from ? sgOf(from, d.n).map(x => [x.title, Object.fromEntries(Object.entries(x.data).filter(([k]) => !DROP.includes(k)))]) : d.std || []; let i = have.size;
  return L.filter(([t]) => !have.has(t.toLowerCase())).map(([t, v]) => ({ project_id: pid, kind: "stage", grp: d.n, title: t, status: "Not started", data: v || {}, sort: i++ }));
}
async function saveSetup(btn) {
  const { pid, src } = S.form, R = $$("[data-sgk]").filter(x => x.checked).flatMap(x => stdRows(pid, sgDef(x.dataset.sgk), +src || null)); if (!R.length) return toast("Tick at least one stage with something new to add");
  btn.disabled = true; if (await run(() => addAll(R), `${pl(R.length, "item")} added`)) { TT().closeModal(); S.form = null; S.sgs = ""; S.ptab = "stages"; S.stage = null; TT().render(); } else btn.disabled = false;
}
const addAll = async R => { for (let i = 0; i < R.length; i += 300) await api().pjAddMany("pj_items", R.slice(i, i + 300)); };
const setStage = (p, o) => run(() => api().pjSave({ id: p.id, stage_set: { ...sgSet(p), ...o } }), "Saved");
function taktForm(p) {
  const s = sgSet(p); TT().openModal("Takt time", `<div class="fgrid">${field("Units per shift", `<input type="number" id="tk-u" min="1" step="1" value="${esc(s.units || "")}">`)}${field("Working hours per shift", `<input type="number" id="tk-h" min="1" max="24" step="0.5" value="${esc(s.hours || 8)}">`)}</div>`, `<button class="btn pri" data-pj="taktsave">Save</button><button class="btn" data-act="mclose">Cancel</button>`); S.form = { kind: "tk", pid: p.id };
}

/* ---- tooling without a supplier chart ---- */
const TOOLS = { "Mould or die": { n: ["Enclosure top cover mould", "Enclosure bottom cover mould", "Gasket mould", "Heat sink die"], s: [["Part 3D data and drawing released", 3], ["DFM review and approval", 5], ["Quotation, negotiation and tool PO", 7], ["Tool design and approval", 7], ["Tool manufacturing", 30], ["T1 trial and first samples received", 3], ["Sample inspection and report", 4], ["Tool correction", 10], ["T2 trial and final samples received", 3], ["Sample approval and tool handover", 5]] },
  "Jig or fixture": { n: ["SMT stencil", "Wave solder pallet", "Lead cutting / forming fixture", "Heat sink assembly jig", "Enclosure closing fixture", "Cable crimping tool and die", "Firmware flashing jig", "PCBA functional test jig", "Hi-pot and earth test fixture", "End of line test jig", "Burn-in rack and loads", "Leak / IP test fixture", "Checking gauges"], s: [["Requirement and part data released", 2], ["Jig design", 5], ["Jig design approval", 2], ["Quotation and PO", 4], ["Jig fabrication", 10], ["Trial and first sample received", 2], ["Trial check and report", 2], ["Correction", 4], ["Second trial", 1], ["Approval and handover to production", 1]] } };
function toolForm(p, x) {
  const ty = x ? (x.data || {}).type || "" : S.tty || "Mould or die", d = x ? x.data || {} : {}, have = new Set(plansOf(p.id).map(y => y.name.toLowerCase())), T = TOOLS[ty];
  TT().openModal(x ? "Edit tooling" : "Add tooling", `<div class="fgrid">${x ? field("Tooling", `<input id="tl-name" maxlength="120" value="${esc(x.name)}">`, 1) : ""}
    ${field("Type", `<select id="tl-type">${opt(Object.keys(TOOLS).map(k => [k, k]), ty, x ? "Not set" : null)}</select>`)}${field(x ? "Move the plan to start on" : "Start", `<input type="date" id="tl-start" value="${esc(x ? planStat(x).start || "" : S.tls || TODAY())}">`)}
    ${field("Supplier", `<input id="tl-sup" maxlength="120" value="${esc(x ? x.supplier || "" : "")}">`)}${x ? field("Part no.", `<input id="tl-pn" maxlength="80" value="${esc(x.part_no || "")}">`) + field("Quantity", `<input id="tl-qty" type="number" min="0" value="${esc(d.qty || "")}">`) + field("Trial result", `<select id="tl-res">${opt(PF.map(k => [k, k]), d.result, "Not yet")}</select>`) : ""}</div>
    ${x ? "" : `<div class="pj-sgk"><b>Tools</b><div class="pj-tl">${T.n.map(n => `<label class="chk"><input type="checkbox" data-tln="${esc(n)}"${have.has(n.toLowerCase()) ? " disabled" : ""}> ${esc(n)}</label>`).join("")}</div></div><div class="fgrid">${field("Another tool", `<input id="tl-other" maxlength="120" placeholder="Name">`, 1)}</div>
    <div class="pj-pw"><div class="sub pj-pwh"><span>Step</span><span>Days</span><span>Ends</span></div>${T.s.map(([n, w], i) => `<div><input data-tls="${i}" value="${esc(n)}" maxlength="120" aria-label="Step"><input data-tlw="${i}" type="number" min="0" max="365" step="1" value="${w}" aria-label="Days"><span data-tle="${i}"></span></div>`).join("")}</div>`}`,
    `<button class="btn pri" data-pj="tlsave">${x ? "Save" : "Add tooling"}</button><button class="btn" data-act="mclose">Cancel</button>`);
  S.form = { kind: "tl", pid: p.id, id: x ? x.id : null }; if (!x) toolEnds();
}
function toolSteps() { let s = $("#tl-start").value || TODAY(); return $$("[data-tls]").map((el, i) => { const n = Math.max(0, Math.round(+$(`[data-tlw="${i}"]`).value || 0)), nm = el.value.trim(); if (!n || !nm) return null; const r = { name: nm, start_date: s, end_date: addD(s, n - 1), act_start: null, act_end: null, progress: 0, flag: null, id: null }; s = addD(s, n); return r; }); }
function toolEnds() { toolSteps().forEach((r, i) => { const o = $(`[data-tle="${i}"]`); if (o) o.textContent = r ? fd(r.end_date) : "Left out"; }); }
async function saveTool(btn) {
  const f = S.form, v = q => ($(q) || {}).value || "", x = f.id ? S.plans.find(y => y.id === f.id) : null;
  if (x) { const name = v("#tl-name").trim(); if (!name) return toast("Name the tooling"); const q = planStat(x), st = v("#tl-start"), by = st && q.start ? dd(q.start, st) : 0, mv = s => s ? addD(s, by) : null;
    if (plansOf(f.pid).some(y => y.id !== x.id && y.name.toLowerCase() === name.toLowerCase())) return toast("Another tooling has that name");
    const data = { ...(x.data || {}), type: v("#tl-type") || undefined, qty: v("#tl-qty") || undefined, result: v("#tl-res") || undefined };
    btn.disabled = true; if (await run(() => api().pjSavePlan({ id: x.id, project_id: f.pid, name, part_no: v("#tl-pn"), supplier: v("#tl-sup"), file_name: x.file_name, data, steps: q.F.map(s => ({ id: s.id, name: s.name, start_date: mv(s.start_date), end_date: mv(s.end_date), act_start: s.act_start, act_end: s.act_end, progress: s.progress, flag: s.flag })) }), "Saved")) { TT().closeModal(); S.form = null; } else btn.disabled = false; return; }
  const N = [...$$("[data-tln]").filter(e => e.checked).map(e => e.dataset.tln), v("#tl-other").trim()].filter(Boolean), steps = toolSteps().filter(Boolean), have = new Set(plansOf(f.pid).map(y => y.name.toLowerCase()));
  if (!N.length) return toast("Tick a tool, or name one"); if (!steps.length) return toast("Give at least one step its days"); const dup = N.find((n, i) => have.has(n.toLowerCase()) || N.findIndex(m => m.toLowerCase() === n.toLowerCase()) !== i); if (dup) return toast(`${dup} is already there`);
  btn.disabled = true; if (await run(async () => { for (const n of N) { const id = await api().pjSavePlan({ id: null, project_id: f.pid, name: n, supplier: v("#tl-sup"), file_name: null, data: { type: v("#tl-type") }, steps }); if (id && N.length === 1) S.openPl.set(id, true); } }, `${N.length === 1 ? N[0] : N.length + " tools"} added`)) { TT().closeModal(); S.form = null; TT().reload(); } else { btn.disabled = false; await load(true); }
}

/* ---- pasting rows from Excel ---- */
const pasteCols = n => n === "Procurement" ? [["title", "Part"], ...KD.buy.x.filter(f => f[0] !== "tool").map(f => [f[0], f[1], f[2]]), ["due", KD.buy.due, "date"]] : (d => [["title", d.one[0].toUpperCase() + d.one.slice(1)], ...d.f.map(f => [f[0], f[1], f[2]]), ...(d.log ? [] : [["start", "Start", "date"]]), ["due", d.due || "Finish", "date"]])(sgDef(n));
function pasteForm(p) {
  const C = pasteCols(S.stage); TT().openModal(`Paste into ${S.stage}`, `<div class="pj-cols2">${C.map((c, i) => `<span class="tag">${i + 1}. ${esc(c[1])}</span>`).join("")}</div>${`<textarea id="ps-t" rows="9" placeholder="Copy the rows in Excel and paste them here" aria-label="Rows from Excel"></textarea>`}<p id="ps-n" class="sub"></p>`, `<button class="btn pri" data-pj="pssave" disabled>Add</button><button class="btn" data-act="mclose">Cancel</button>`); S.form = { kind: "ps", pid: p.id, n: S.stage }; setTimeout(() => $("#ps-t") && $("#ps-t").focus(), 50);
}
function tsv(t) { const R = []; let r = [], c = "", q = false; t = t.replace(/\r\n?/g, "\n"); for (let i = 0; i < t.length; i++) { const h = t[i]; if (q) { if (h === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += h; } else if (h === '"' && !c) q = true; else if (h === "\t") { r.push(c); c = ""; } else if (h === "\n") { r.push(c); R.push(r); r = []; c = ""; } else c += h; } r.push(c); R.push(r); return R.map(x => x.map(y => y.replace(/\s+/g, " ").trim())).filter(x => x.some(Boolean)); }
function dateIn(s) { let r, y, m, d; if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) [, y, m, d] = r; else if ((r = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})$/.exec(s))) [, d, m, y] = r; else if ((r = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s,-]*(\d{4}|\d{2})$/i.exec(s))) { [, d, m, y] = r; m = MON.findIndex(x => x.toLowerCase() === m.toLowerCase()) + 1; } else return null; y = +y < 100 ? 2000 + +y : +y; const t = new Date(y, m - 1, +d); return +m && t.getMonth() === m - 1 && t.getDate() === +d ? iso(t) : null; }
function pasteRows() {
  const { pid, n } = S.form, R = tsv($("#ps-t").value), key = s => s.toLowerCase().replace(/[^a-z0-9%]/g, ""); let C = pasteCols(n), bad = 0; if (!R.length) return { rows: [], bad: 0 };
  const H = R[0].map(h => C.find(c => key(c[1]) === key(h))); if (H.filter(Boolean).length >= Math.min(2, R[0].filter(Boolean).length)) { R.shift(); C = H; }
  const seen = n === "Procurement" ? itemsOf(pid, "buy").length : sgOf(pid, n).length, rows = [];
  R.forEach(r => { const o = { project_id: pid, kind: n === "Procurement" ? "buy" : "stage", grp: n === "Procurement" ? null : n, status: n === "Procurement" ? "To order" : "Not started", title: "", due: null, data: {}, sort: seen + rows.length };
    r.forEach((s, i) => { const c = C[i]; if (!c || !s) return; let v = s; if (c[2] === "date") { v = dateIn(s); if (!v) bad++; } else if (c[2] === "num") { v = parseFloat(s.replace(/[,₹%\s]/g, "")); if (!isFinite(v) || v < 0) { v = null; bad++; } } else if (Array.isArray(c[2])) { v = c[2].find(y => y.toLowerCase() === s.toLowerCase()) || null; if (!v) bad++; }
      if (v == null) return; if (c[0] === "title") o.title = String(v).slice(0, 200); else if (c[0] === "due") o.due = v; else o.data[c[0]] = typeof v === "string" ? v.slice(0, 300) : v; }); if (o.title) rows.push(o); else bad++; });
  return { rows: rows.slice(0, 1000), bad };
}
async function savePaste(btn) { const { rows } = pasteRows(); if (!rows.length) return; btn.disabled = true; if (await run(() => addAll(rows), `${pl(rows.length, "row")} added`)) { TT().closeModal(); S.form = null; } else btn.disabled = false; }
async function fromBom(p) {
  const B = sgOf(p.id, "EBOM").filter(need), mb = S.stage === "MBOM", have = new Set((mb ? sgOf(p.id, "MBOM") : itemsOf(p.id, "buy")).flatMap(x => [x.title.toLowerCase(), (x.data.part_no || "").toLowerCase()]).filter(Boolean));
  const N = B.filter(x => !(x.data.part_no ? have.has(x.data.part_no.toLowerCase()) : have.has(x.title.toLowerCase()))); if (!N.length) return toast("Every EBOM part is already here"); let i = mb ? sgOf(p.id, "MBOM").length : itemsOf(p.id, "buy").length;
  await run(() => addAll(N.map(x => mb ? { project_id: p.id, kind: "stage", grp: "MBOM", title: x.title, status: "Not started", sort: i++, data: { part_no: x.data.part_no, type: "EBOM part", qty: x.data.qty, uom: x.data.uom, mb: "Buy" } } : { project_id: p.id, kind: "buy", title: x.title, status: "To order", sort: i++, data: { part_no: x.data.part_no, supplier: x.data.make } })), `${pl(N.length, "part")} added`);
}

/* ---- one item of a stage ---- */
function stageForm(n, x, pid) {
  const D1 = sgDef(n), d = x || { status: n === "Field quality" ? "In progress" : "Not started", data: n === "Field quality" ? { raised: TODAY() } : {}, owner: meId() }, v = d.data || {}, people = (TT().people() || []).filter(y => y.email).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email)), inp = (f, t) => Array.isArray(t) ? `<select data-itx="${f}">${opt(t.map(k => [k, k]), v[f], "Not set")}</select>` : `<input data-itx="${f}" ${t === "date" ? 'type="date"' : t === "num" ? 'type="number" min="0" step="any" inputmode="decimal"' : t === "url" ? 'type="url" placeholder="https://"' : 'maxlength="300"'} value="${esc(v[f] ?? "")}">`;
  const who = D1.one[0].toUpperCase() + D1.one.slice(1);
  TT().openModal(`${x ? "Edit" : "Add"} ${D1.one} · ${n}`, `<div class="fgrid">
    ${field(who, `<input id="it-title" maxlength="200" value="${esc(d.title || (n === "Monthly review" && !x ? `${MON[new Date().getMonth()]} ${new Date().getFullYear()}` : ""))}">`, 1)}
    ${D1.f.map(([f, l, t]) => field(l, inp(f, t))).join("")}
    ${field("Owner", `<select id="it-owner">${opt(people.map(y => [y.id, y.full_name || y.email]), d.owner, "Nobody yet")}</select>`)}${field("Status", `<select id="it-st">${opt(SG_ST.map(s => [s, s]), d.status)}</select>`)}
    ${D1.log ? "" : field("Planned start", inp("start", "date"))}${field(D1.due || "Planned finish", `<input type="date" id="it-due" value="${esc(d.due || "")}">`)}${field("Finished on", `<input type="date" id="it-dn" value="${esc(d.done_on || "")}">`)}${field("Link to file", inp("link", "url"))}
    ${field("Notes", `<textarea id="it-note" rows="2" maxlength="4000">${esc(d.note || "")}</textarea>`, 1)}</div>`,
    `<button class="btn pri" data-pj="itsave">${x ? "Save" : "Add"}</button><button class="btn" data-act="mclose">Cancel</button>${x ? `<button class="btn danger" data-pj="itdel" style="margin-left:auto">Delete</button>` : ""}`);
  S.form = { kind: "i", k: "stage", grp: n, id: x ? x.id : null, pid: x ? x.project_id : pid };
  setTimeout(() => $("#it-title") && !x && $("#it-title").focus(), 50);
}

/* ---- the stage tracker as a document ---- */
function stageDoc(p) {
  const N = SG.filter(d => d.n !== "Production" || monthly(p)), has = d => d.n === "Tooling" ? plansOf(p.id).length : d.n === "Procurement" ? itemsOf(p.id, "buy").length : d.n === "Production" ? (monthly(p) || []).length : sgOf(p.id, d.n).length;
  DOC.choose({ key: "pj-stages", title: `Stage tracker, ${pName(p)}`, formats: ["xlsx", "pdf"], groups: [{ k: "s", title: "Contents", items: [["sum", "Summary"], ...N.map(d => [d.n, d.n])], def: ["sum", ...N.filter(has).map(d => d.n)] }], go: async c => {
    const s = sgSum(p), T = [], cs = r => typeof r === "string" ? r.replace(/^!/, "") : r;
    if (c.s.includes("sum")) T.push({ title: "Stages", name: "STAGES", head: ["No.", "Stage", "Responsible", "Status", "Done", "Items", "Late", "Start", "Finish"], right: [4, 5, 6], rows: s.R.map(({ d, s: q }, i) => [i + 1, d.n, d.who, q.st, q.done, q.n, q.late, fd(q.start), fd(q.end)]) });
    N.filter(d => c.s.includes(d.n)).forEach(d => { const base = { title: d.n, name: d.n.toUpperCase(), empty: "Nothing yet." };
      if (d.n === "Tooling") return T.push({ ...base, head: ["Tooling", "Step", "Planned start", "Planned end", "Actual start", "Actual end", "Done", "Late (days)"], right: [6, 7], rows: plansOf(p.id).flatMap(x => stepsOf(x.id).map(f => [x.name, f.name, fd(f.start_date), fd(f.end_date), fd(f.act_start), fd(f.act_end), f.progress + "%", lateBy(f) || ""])) });
      if (d.n === "Procurement") return T.push({ ...base, head: ["Part", "Part no.", "Supplier", "Tooling", "Tooling days", "First samples", "Samples approved", "Bulk days", "Total days", "Order by", "In-house by", "Expected", "Qty", "PO no.", "Status"], right: [4, 7, 8, 12], rows: itemsOf(p.id, "buy").map(x => { const b = buyDates(x), y = x.data; return [x.title, y.part_no || "", y.supplier || "", b.t ? b.t.name : "", b.tl ?? "", b.k ? fd(b.k.sample) : "", b.k ? fd(b.k.end) : "", b.lead ?? "", b.total ?? "", fd(b.by), fd(y.need), fd(b.exp), y.qty || "", y.po || "", x.status]; }) });
      if (d.n === "Production") return T.push({ ...base, head: ["Month", "Target", "Production plan", "Produced", "Dispatch plan", "Dispatched"], right: [1, 2, 3, 4, 5], rows: monthly(p).map(r => [`${MON[+r.month.slice(5, 7) - 1]} ${r.month.slice(0, 4)}`, r.target, r.pplan, r.prod, r.dplan, r.disp]) });
      const C = d.calc || []; T.push({ ...base, head: [d.one[0].toUpperCase() + d.one.slice(1), ...d.f.map(f => f[1]), ...C.map(x => x[0]), "Owner", "Start", "Finish", "Finished on", "Status", "Notes"], rows: sgOf(p.id, d.n).map(x => [x.title, ...d.f.map(f => f[2] === "date" ? fd(x.data[f[0]]) : x.data[f[0]] ?? ""), ...C.map(k => cs(k[1](x, p))), pplName(x.owner), fd(x.data.start), fd(x.due), fd(x.done_on), x.status, x.note]) }); });
    await DOC.build({ title: pName(p), short: pName(p), landscape: true, sub: ["Stage tracker on " + fd(TODAY()), p.code !== pName(p) ? p.code : "", p.customer].filter(Boolean).join("   |   "), status: s.life, file: `Dynolt stage tracker ${p.code || pName(p)} ${TODAY()}`, tiles: [["Stage of life", s.life, ""], ["Before production", s.run ? "Not tracked" : `${s.full} of ${s.dev.length}`, s.run ? "" : "stages complete"], ["High issues open", String(s.high), "", s.high ? "bad" : ""], ["Produced so far", nf(madeQty(p)), ""]], tables: T }, c.f); } });
}
document.addEventListener("input", e => { const t = e.target; if (t.id === "tl-start") S.tls = t.value; if (S.form && S.form.kind === "tl" && !S.form.id && (t.id === "tl-start" || t.dataset.tlw)) toolEnds();
  if (t.id === "ps-t") { const { rows, bad } = pasteRows(); $("#ps-n").innerHTML = t.value.trim() ? `${pl(rows.length, "row")} to add${bad ? ` · <b class="bad">${pl(bad, "cell")} could not be read and will be left empty</b>` : ""}` : ""; const b = $('[data-pj="pssave"]'); b.disabled = !rows.length; b.textContent = rows.length ? `Add ${pl(rows.length, "row")}` : "Add"; }
  if (t.id === "ff-ae" && t.value && $("#ff-prog")) { $("#ff-prog").value = 100; $("#ff-prog").style.setProperty("--p", 1); $("#ff-pv").textContent = "100%"; } });
document.addEventListener("change", e => { const t = e.target; if (t.id === "sg-src") { S.sgs = t.value; setupForm(pById(S.form.pid)); } if (t.id === "tl-type" && S.form && !S.form.id) { S.tty = t.value; toolForm(pById(S.form.pid)); } });

/* ---------- starting a plan: template or another project ---------- */
const TPL = {
  npd: { name: "New charger development", ph: [["Requirements and feasibility", 2], ["Design", 6], ["Prototype build", 4], ["Design validation", 5], ["Tooling and samples", 8], ["Certification", 6], ["PPAP", 3], ["Pilot build", 2], ["Production release", 1]],
    ms: [["Specification signed by customer", 0], ["Design freeze", 1], ["Validation passed", 3], ["T1 samples approved", 4], ["Certificate received", 5], ["PPAP approved", 6], ["Start of production", 8]],
    ck: [["Design review", ["Customer specification reviewed and agreed", "Schematic and PCB layout reviewed", "Mechanical drawings and tolerance stack reviewed", "Thermal design reviewed", "DFMEA done", "BOM cost within target"]], ["Validation", ["Output voltage, current and efficiency within specification", "Thermal test at rated load and maximum ambient", "Protections tested: over voltage, over current, short circuit, over temperature", "Vibration and drop test", "Ingress protection test", "EMI and EMC pre-check", "Burn-in or endurance test", "Communication tested with the customer's battery and vehicle"]], ["Certification", ["Applicable standards and test lab agreed", "Samples and documents sent to the lab", "Test reports received", "Certificate received"]], ["PPAP", ["Control plan and PFMEA approved", "Dimensional report for all tooled parts", "Material certificates", "Measurement system study", "Process capability on critical dimensions", "PSW signed by customer"]], ["Production release", ["Work instructions released", "Test jigs and end of line tester ready", "Operators trained", "Critical spares and service manual ready", "Packaging approved", "Pilot build yield within target"]]] },
  variant: { name: "Customer variant of an existing charger", ph: [["Change review", 1], ["Design update", 3], ["Samples", 3], ["Validation", 3], ["PPAP", 2], ["Production release", 1]], ms: [["Changes agreed with customer", 0], ["Samples approved", 2], ["PPAP approved", 4], ["First dispatch", 5]],
    ck: [["Design review", ["Differences from the base charger listed", "Changed drawings and BOM released", "Firmware changes reviewed"]], ["Validation", ["Changed functions tested", "Thermal test repeated if power or enclosure changed", "Tested with the customer's battery and vehicle"]], ["Certification", ["Effect on the existing certificate checked with the lab"]], ["PPAP", ["Dimensional report for changed parts", "Control plan updated", "PSW signed by customer"]], ["Production release", ["Work instructions updated", "Test limits updated at end of line", "Label and packaging approved"]]] },
  tool: { name: "Tooling only", ph: [["Quotation and supplier selection", 2], ["PO and design freeze", 1], ["Tool design", 2], ["Tool manufacture", 6], ["T0 and T1 trials", 2], ["Corrections", 2], ["Part approval", 1]], ms: [["PO released", 1], ["Tool design approved", 2], ["T0 samples", 4], ["Part approved", 6]],
    ck: [["Design review", ["DFM closed with supplier", "Tool design approved"]], ["PPAP", ["Dimensional report of T1 samples", "Material certificate", "Fit check in assembly", "Tool ownership, life and spares agreed"]]] }
};
function planForm(p) {
  const src = S.pf || "npd", T = TPL[src], from = !T && pById(+src), O = S.projects.filter(x => x.id !== p.id && S.phases.some(f => f.project_id === x.id && !f.plan_id)).sort((a, b) => pName(a).localeCompare(pName(b))), st = S.pfs || p.start_date || TODAY();
  TT().openModal("Set up the plan", `<div class="fgrid pj-pf">${field("Start from", `<select id="pp-src"><optgroup label="Templates">${opt(Object.entries(TPL).map(([k, x]) => [k, x.name]), src)}</optgroup>${O.length ? `<optgroup label="Copy a project">${opt(O.map(x => [x.id, pName(x)]), src)}</optgroup>` : ""}</select>`)}${field("Project starts", `<input type="date" id="pp-start" value="${esc(st)}">`)}</div>
    ${T ? `<div class="pj-pw"><div class="sub pj-pwh"><span>Phase</span><span>Weeks</span><span>Ends</span></div>${T.ph.map(([n, w], i) => `<div><input data-ppn="${i}" value="${esc(n)}" maxlength="120" aria-label="Phase"><input data-ppw="${i}" type="number" min="0" max="104" step="1" value="${w}" aria-label="Weeks"><span data-ppe="${i}"></span></div>`).join("")}</div><p class="sub"><b class="bad" id="pp-over"></b></p>` : `<p>${[[phasesOf(from.id).filter(f => !f.plan_id).length, "phase"], [msOf(from.id).length, "milestone"], [itemsOf(from.id, "check").length, "check"]].map(([n, w]) => pl(n, w)).join(", ")} will be copied and moved to the new start date. Nothing is marked done.</p>`}
    <label class="chk"><input type="checkbox" id="pp-ms" checked> Milestones</label><label class="chk"><input type="checkbox" id="pp-ck" checked> Checklist</label>`,
    `<button class="btn pri" data-pj="ppsave">Add to project</button><button class="btn" data-act="mclose">Cancel</button>`);
  S.form = { kind: "pp", pid: p.id, src }; ppEnds();
}
function ppRows() { let s = ($("#pp-start") || {}).value || TODAY(); return $$("[data-ppn]").map((el, i) => { const w = Math.max(0, Math.round(+$(`[data-ppw="${i}"]`).value || 0)), n = el.value.trim(); if (!w || !n) return null; const r = { name: n, start_date: s, end_date: addD(s, w * 7 - 1) }; s = addD(s, w * 7); return r; }); }
function ppEnds() { ppRows().forEach((r, i) => { const o = $(`[data-ppe="${i}"]`); if (o) o.textContent = r ? fd(r.end_date) : "Left out"; }); const R = ppRows().filter(Boolean), e = R.length && R[R.length - 1].end_date, p = pById(S.form.pid), o = $("#pp-over"); if (o) o.textContent = e && p.end_date && e > p.end_date ? `This plan ends ${dd(p.end_date, e)} days after the target of ${fd(p.end_date)}.` : ""; }
document.addEventListener("input", e => { if (e.target.id === "pp-start") S.pfs = e.target.value; if (e.target.id === "pp-start" || (e.target.dataset && e.target.dataset.ppw)) ppEnds(); });
document.addEventListener("change", e => { if (e.target.id === "pp-src") { S.pf = e.target.value; planForm(pById(S.form.pid)); } });
async function savePlan(btn) {
  const { pid, src } = S.form, T = TPL[src], ms = $("#pp-ms").checked, ck = $("#pp-ck").checked, base = phasesOf(pid).filter(f => !f.plan_id).length, F = [], M = [], C = [];
  if (T) { const R = ppRows(); R.forEach(r => r && F.push({ ...r, project_id: pid, sort: base + F.length })); if (!F.length) return toast("Keep at least one phase");
    if (ms) T.ms.forEach(([n, i]) => R[i] && M.push({ project_id: pid, name: n, due: R[i].end_date, sort: M.length })); if (ck) T.ck.forEach(([g, L]) => L.forEach(t => C.push({ project_id: pid, kind: "check", grp: g, title: t, status: "Open", sort: C.length }))); }
  else { const id = +src, P = phasesOf(id).filter(f => !f.plan_id), a = P.map(f => f.start_date).filter(Boolean).sort()[0], mv = x => x && a ? addD($("#pp-start").value || TODAY(), dd(a, x)) : null;
    P.forEach(f => F.push({ project_id: pid, name: f.name, in_charge: f.in_charge || null, start_date: mv(f.start_date), end_date: mv(f.end_date), sort: base + F.length })); if (ms) msOf(id).forEach(m => M.push({ project_id: pid, name: m.name, due: mv(m.due), sort: M.length })); if (ck) itemsOf(id, "check").forEach(c => C.push({ project_id: pid, kind: "check", grp: c.grp, title: c.title, status: "Open", sort: C.length })); }
  const has = new Set(itemsOf(pid, "check").map(c => c.title.toLowerCase())), C2 = C.filter(c => !has.has(c.title.toLowerCase()));
  btn.disabled = true; if (await run(async () => { await api().pjAddMany("pj_phases", F); if (M.length) await api().pjAddMany("pj_milestones", M); if (C2.length) await api().pjAddMany("pj_items", C2); }, "Plan added")) { TT().closeModal(); S.form = null; S.ptab = "plan"; TT().render(); } else btn.disabled = false;
}

/* ---------- status report ---------- */
const checkGates = id => { const L = itemsOf(id, "check"), G = [...new Set([...KD.check.gs, ...L.map(x => x.grp || "Other")])]; return G.map(g => { const l = L.filter(x => (x.grp || "Other") === g); return { name: g, values: [l.filter(x => !itOpen(x)).length, l.filter(x => x.status === "Failed").length, l.filter(x => x.status === "Open").length] }; }).filter(r => r.values.some(Boolean)); };
function projCharts(p) {
  const s = stats(p), PL = plansOf(p.id), own1 = s.F.filter(f => !f.plan_id), C = {}, pc = v => Math.round(v) + "%", st = (q, late) => q >= 100 ? "good" : late ? "bad" : "c1", K = itemsOf(p.id, "cost");
  const rows = [...PL.map(x => { const q = planStat(x); return { name: x.name, values: [q.pct], colors: [st(q.pct, q.days)] }; }), ...own1.map(f => ({ name: f.name, values: [f.progress], colors: [st(f.progress, f.progress < 100 && lateBy(f))] }))];
  if (rows.length) C.prog = ["Progress", { type: "hbar", series: [{ name: "Done", color: "c1" }], max: 100, track: true, fmt: pc, rows }];
  const G = checkGates(p.id); if (G.length) C.check = ["Checklist by gate", { type: "hbar", stacked: true, series: [{ name: "Closed", color: "good" }, { name: "Failed", color: "bad" }, { name: "Open", color: "rest" }], rows: G }];
  if (K.length && canEditP(p)) { const m = new Map(); K.forEach(x => { const k = x.grp || "Other", v = m.get(k) || [0, 0, 0]; ["planned", "committed", "paid"].forEach((f, i) => v[i] += num(x.data[f])); m.set(k, v); }); C.cost = ["Costs by head (₹)", { type: "hbar", fmt: DV.short, series: [{ name: "Budget", color: "c1" }, { name: "Committed", color: "c2" }, { name: "Paid", color: "c3" }], rows: [...m].map(([name, values]) => ({ name, values })) }]; }
  const T = s.T, t0 = TODAY(), od = T.filter(t => isOpenT(t) && t.due_date && t.due_date < t0).length; if (T.length) C.task = ["Tasks", { type: "donut", h: 190, parts: [{ name: "Done", value: s.tDone, color: "good" }, { name: "Overdue", value: od, color: "bad" }, { name: "Open", value: T.length - s.tDone - od, color: "c1" }], center: [String(T.length), "tasks"] }];
  return C;
}
function report(p) {
  const own = canEditP(p);
  DOC.choose({ key: "pj-status", title: `Status report, ${pName(p)}`, formats: ["pdf", "xlsx"], groups: [{ k: "s", title: "Contents", def: ["tiles", "charts", "log", "next", "tool", "phase", "ms", "risk", "buy"], items: [["tiles", "Summary numbers"], ["charts", "Charts"], ["log", "Latest updates"], ["next", "Late and next 14 days"], ["tool", "Tooling"], ["phase", "Phases"], ["ms", "Milestones"], ["risk", "Risks and issues"], ["buy", "Parts not received"], ["check", "Checklist"], ["doc", "Documents"], ...(own ? [["cost", "Costs"]] : [])] }], go: c => statusDoc(p, c) });
}
async function statusDoc(p, c) {
  const s = stats(p), t0 = TODAY(), fc = s.fc, has = k => c.s.includes(k), C = projCharts(p), late = n => n > 0 ? n + " d late" : "", log = itemsOf(p.id, "log").filter(x => !["Date change", "Chart"].includes(x.grp)).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8), K = itemsOf(p.id, "cost"), T = [];
  const add = (k, t) => { if (has(k)) T.push({ name: t.title.toUpperCase(), ...t }); };
  add("log", { title: "Latest updates", head: ["Date", "Type", "Update"], w: { 0: 22, 1: 22 }, rows: log.map(x => [fd(iso(new Date(x.created_at))), x.grp || "", x.title + (x.note ? "\n" + x.note : "")]), empty: "No updates yet." });
  add("next", { title: "Late and next 14 days", head: ["Date", "What", "Detail", "Late"], w: { 0: 22, 3: 20 }, rows: comingUp(p, 14).slice(0, 40).map(x => [fd(x.date), x.what, x.sub, x.date < t0 ? late(dd(x.date, t0)) : ""]), empty: "Nothing late or due." });
  add("tool", { title: "Tooling", head: ["Tooling", "Supplier", "Current step", "Planned end", "Done", "Late"], right: [4], rows: plansOf(p.id).map(x => { const q = planStat(x); return [x.name, x.supplier || "", q.now ? q.now.name : "All steps done", fd(q.end), q.pct + "%", late(q.days)]; }), empty: "No tooling." });
  add("phase", { title: "Phases", head: ["Phase", "Start", "End", "Original end", "Done", "Late"], right: [4], rows: s.F.filter(f => !f.plan_id).map(f => [f.name, fd(f.start_date), fd(f.end_date), fd(f.base_end), f.progress + "%", late(lateBy(f))]), empty: "No phases." });
  add("ms", { title: "Milestones", head: ["Milestone", "Date", "Original date", "Status"], rows: s.M.map(m => [m.name, fd(m.due), fd(m.base_due), m.done ? "Done " + fd(m.done_on) : m.due && m.due < t0 ? late(dd(m.due, t0)) : "Open"]), empty: "No milestones." });
  add("risk", { title: "Risks and issues", head: ["Risk or issue", "Impact", "Owner", "By"], w: { 1: 20, 3: 22 }, rows: S.risks.filter(r => r.project_id === p.id && r.status !== "Closed").sort((a, b) => IMP[b.impact] - IMP[a.impact]).map(r => [r.title + (r.note ? "\n" + r.note : ""), r.impact, pplName(r.owner), fd(r.due)]), empty: "Nothing open." });
  add("buy", { title: "Parts not received", head: ["Part", "Supplier", "PO no.", "Status", "Expected", "Late"], rows: itemsOf(p.id, "buy").filter(itOpen).map(x => [x.title, x.data.supplier || "", x.data.po || "", x.status, fd(x.due), x.due && x.due < t0 ? late(dd(x.due, t0)) : ""]), empty: "All parts received." });
  add("check", { title: "Checklist", head: ["Gate", "Check", "Status", "Owner", "By"], rows: itemsOf(p.id, "check").map(x => [x.grp || "", x.title, x.status, pplName(x.owner), fd(x.due)]), empty: "No checks." });
  add("doc", { title: "Documents", head: ["Document", "Type", "Revision", "Status", "Owner"], rows: itemsOf(p.id, "doc").map(x => [x.title, x.grp || "", x.data.rev || "", x.status, pplName(x.owner)]), empty: "No documents." });
  if (canEditP(p)) add("cost", { title: "Costs", head: ["Cost", "Head", "Budget (₹)", "Committed (₹)", "Paid (₹)"], right: [2, 3, 4], rows: K.map(x => [x.title, x.grp || "", num(x.data.planned), num(x.data.committed), num(x.data.paid)]), foot: ["Total", "", ...["planned", "committed", "paid"].map(k => sum(K.map(x => x.data[k])))], empty: "No costs." });
  await DOC.build({ title: pName(p), short: "status report", sub: ["Project status report on " + fd(t0), p.code !== pName(p) ? p.code : "", p.customer, p.manager && "Manager " + pplName(p.manager)].filter(Boolean).join("   |   "), status: s.health, statusColor: { ok: [26, 138, 74], warn: [165, 103, 0], bad: [194, 52, 52] }[HK[s.health]], progress: s.pct, file: `Dynolt status report ${p.code || pName(p)} ${t0}`,
    tiles: has("tiles") ? [["Progress", s.pct + "%", s.F.length ? `${s.F.filter(f => f.progress >= 100).length} of ${pl(s.F.length, "step")} done` : ""], ["Target", fd(p.end_date) || "Not set", p.base_end && p.base_end !== p.end_date ? "Original " + fd(p.base_end) : ""], ["Expected finish", fc ? fd(fc.date) : "Not known", fc && fc.over ? `${fc.over} d after target` : "", fc && fc.over ? "bad" : ""], ["Open tasks", String(s.T.filter(isOpenT).length), s.tOd ? `${s.tOd} overdue` : "", s.tOd ? "warn" : ""]] : [],
    charts: has("charts") ? [C.prog, C.check, C.task, has("cost") && C.cost].filter(Boolean) : [], tables: T }, c.f);
}

/* ---------- supplier Gantt charts ---------- */
function planBlock(x, own, n, canT, chart) {
  const q = planStat(x), op = plOpen(x, n), r = (a, b) => a || b ? `${fd(a) || "?"} to ${fd(b) || "?"}` : "-";
  return `<div class="pj-plan"><div class="pj-plh"><button class="pj-tg${op ? " on" : ""}" data-pj="pltog" data-id="${x.id}" aria-expanded="${op}">${ic("chevr")}<span class="pj-itm"><b>${esc(x.name)}</b><span class="sub">${[x.part_no, x.supplier, q.now ? "Now: " + q.now.name : "All steps done"].filter(Boolean).map(esc).join(" · ")}</span></span></button>
    ${q.days ? `<span class="pj-h bad">${q.days} d late</span>` : `<span class="pj-h ${q.pct >= 100 ? "done" : "ok"}">${q.pct >= 100 ? "Done" : "On time"}</span>`}<span class="pj-pg sm"><span class="prog"><i style="width:${q.pct}%"></i></span><b>${q.pct}%</b></span>${own ? `<button class="btn sm" data-pj="pledit" data-id="${x.id}">Edit</button><button class="pj-x" data-pj="pldel" data-id="${x.id}" title="Delete" aria-label="Delete ${esc(x.name)}">${ic("x")}</button>` : ""}</div>
    ${op ? `${toolFacts(x)}${chart ? toolChart(x, own) : ""}<div class="tw"><table class="t pj-st"><thead><tr><th>Step</th><th>Planned</th><th>Actual</th><th class="n">Late</th><th class="n">Progress</th>${canT ? "<th></th>" : ""}</tr></thead><tbody>${q.F.map(f => { const lt = lateBy(f), nt = S.tasks.filter(t => t.pj_phase_id === f.id).length; return `<tr><td>${own ? `<a href="#" data-pj="phase" data-id="${f.id}">${esc(f.name)}</a>` : esc(f.name)}${f.flag ? ` <span class="pj-h ${f.flag === "Delay" ? "bad" : "hold"}">${f.flag}</span>` : ""}${nt ? ` <span class="sub">${pl(nt, "task")}</span>` : ""}</td><td>${r(f.start_date, f.end_date)}${wasEnd(f)}</td><td>${f.act_start && f.progress < 100 ? `From ${fd(f.act_start)}` : r(f.act_start, f.act_end)}</td><td class="n${lt ? " bad" : ""}">${lt ? lt + " d" : "-"}</td><td class="n">${f.progress}%</td>${canT ? `<td class="n"><button class="pj-x" data-pj="task" data-phase="${f.id}" title="New task for this step" aria-label="New task for ${esc(f.name)}">${ic("plus")}</button></td>` : ""}</tr>`; }).join("")}</tbody></table></div><div class="sub pj-src">${x.file_name ? `${esc(x.file_name)} · uploaded ${fd(iso(new Date(x.updated_at)))}` : ""}${own ? `${x.file_name ? " · " : ""}<a href="#" data-pj="addstep" data-id="${x.id}">Add step</a>` : ""}</div>` : ""}</div>`;
}
function loadReader() {
  if (window.PJX) return Promise.resolve();
  return new Promise((res, rej) => { const me = document.querySelector('script[src^="pjt.js"]'), s = document.createElement("script"); s.src = "pjx.js" + (me && me.src.includes("?") ? "?" + me.src.split("?")[1] : ""); s.onload = res; s.onerror = () => { s.remove(); rej(new Error("Could not load the chart reader. Check your connection.")); }; document.head.append(s); });
}
function pickCharts(p) {
  const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.accept = ".xlsx,.xlsm,.pdf,.docx,.xls,.doc";
  i.onchange = async () => { const F = [...i.files]; if (!F.length) return;
    TT().openModal("Upload Gantt charts", `<div class="empty">Reading ${F.length === 1 ? esc(F[0].name) : pl(F.length, "file")}…</div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
    const up = S.up = { L: [], bad: [], files: F };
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
  S.up.done = []; try { while (L.length) { const c = L[0], x = upMatch(c); S.up.done.push(c); const id = await api().pjSavePlan({ id: x ? x.id : null, project_id: c.pid, name: c.name, part_no: c.part_no, supplier: c.supplier, file_name: c.file.slice(0, 255), steps: upSteps(c, x).steps }); if (id) S.openPl.set(id, true); L.shift(); n++; } }
  catch (e) { toast(errOf(e)); await load(true); reviewCharts(); return; }
  const keepF = (S.up.files || []).flatMap(f => [...new Set(S.up.done.filter(c => c.file === f.name).map(c => c.pid))].map(pid => [pid, f]));
  TT().closeModal(); S.up = null; toast(`${pl(n, "chart")} saved`);
  for (const [pid, f] of keepF) { try { await api().pjUpload(pid, "Tooling", f); } catch (e) { toast(`${f.name} was read, but could not be kept in Files: ${errOf(e)}`); } }
  await load(true); TT().reload();
  if (pids.size === 1) { if (S.sel !== [...pids][0]) openP([...pids][0]); S.ptab = "plan"; TT().render(); }
}

/* ---------- clicks ---------- */
function go(k) { S.sel = null; if (!tabOk(k)) k = TABS_OK()[0][0]; if (TABS.some(([x]) => x === k)) { S.tab = k; ls.set("pj-tab", k); } TT().render(); scrollTo(0, 0); }
function openP(id) { TT().pushHist({ pj: { tab: S.tab, sel: id } }); S.sel = id; S.ptab = "over"; S.stage = null; TT().render(); scrollTo(0, 0); }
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
  if (k === "ptab") { S.ptab = a.dataset.v; S.stage = null; TT().render(); return; }
  if (k === "stage" && p) { S.ptab = "stages"; S.stage = a.dataset.v; TT().render(); scrollTo(0, Math.min(scrollY, ($(".pj-tabs") || {}).offsetTop || 0)); return; }
  if (k === "stages") { S.stage = null; TT().render(); return; }
  if (k === "sgset" && p) { S.sgs = ""; setupForm(p); return; }
  if (k === "sgsave") { saveSetup(a); return; }
  if (k === "sgstd" && p) { const R = stdRows(p.id, sgDef(S.stage)); a.disabled = true; await run(() => addAll(R), `${pl(R.length, "item")} added`); return; }
  if (k === "sgskip" && p) { const L = sgSet(p).skip || []; await setStage(p, { skip: L.includes(S.stage) ? L.filter(x => x !== S.stage) : [...L, S.stage] }); return; }
  if (k === "takt" && p) { taktForm(p); return; }
  if (k === "taktsave" && p) { const u = Math.round(+$("#tk-u").value), h = +$("#tk-h").value; if (!(u > 0) || !(h > 0 && h <= 24)) return toast("Enter the units and hours"); a.disabled = true; if (await setStage(p, { units: u, hours: h })) TT().closeModal(); else a.disabled = false; return; }
  if (k === "addstage" && p) { stageForm(S.stage, null, p.id); return; }
  if (k === "sgpaste" && p) { pasteForm(p); return; }
  if (k === "sgfile" && p) { pickImport(p); return; }
  if (k === "imgo" && S.imp) { impSave(a); return; }
  if (k === "fupload" && p) { uploadForm(p); return; }
  if (k === "fgo" && S.form && S.form.kind === "fu") { filesGo(a); return; }
  if (k === "fget" && id) { getFile(id); return; }
  if (k === "fdel" && id) { delFile(id); return; }
  if (k === "pssave") { savePaste(a); return; }
  if (k === "frombom" && p) { a.disabled = true; await fromBom(p); a.disabled = false; return; }
  if (k === "sgdoc" && p) { stageDoc(p); return; }
  if (k === "addtool" && p) { toolForm(p); return; }
  if (k === "pledit" && id) { const x = S.plans.find(y => y.id === id); if (x) toolForm(pById(x.project_id), x); return; }
  if (k === "tlsave") { saveTool(a); return; }
  if (k === "addstep" && id) { const x = S.plans.find(y => y.id === id); if (x) phaseForm(null, x.project_id, id); return; }
  if (k === "totool" && id) { S.openPl.clear(); plansOf(p.id).forEach(x => S.openPl.set(x.id, x.id === id)); S.stage = "Tooling"; TT().render(); const el = $(`[data-pj="pltog"][data-id="${id}"]`); if (el) el.scrollIntoView({ block: "center" }); return; }
  if (k === "setup" && p) { S.pf = ""; S.pfs = ""; planForm(p); return; }
  if (k === "ppsave") { savePlan(a); return; }
  if (k === "rebase" && p) { if (await confirmBox("Set as original plan?", "Today's planned dates become the original plan. Slippage is counted from them from now on. The log keeps the earlier date changes.", "Set as original")) await run(() => api().pjRebase(p.id), "Original plan set"); return; }
  if (k === "report" && p) { report(p); return; }
  if (k === "additem" && p) { itemForm(a.dataset.v, null, p.id); return; }
  if (k === "item" && id) { const x = S.items.find(y => y.id === id); if (!x) return; if (canItem(x)) itemForm(x.kind, x); else if (S.sel !== x.project_id) { openP(x.project_id); if (x.kind === "stage") { S.ptab = "stages"; S.stage = x.grp; } else S.ptab = x.kind; TT().render(); } else { if (x.kind === "stage") { S.ptab = "stages"; S.stage = x.grp; } else S.ptab = x.kind; TT().render(); } return; }
  if (k === "itsave") { saveItem(a); return; }
  if (k === "itdel") { const x = S.items.find(y => y.id === (S.form || {}).id); if (!x) return; TT().closeModal(); if (await confirmBox("Delete this?", `${esc(x.title)} will be deleted.`, "Delete")) await run(() => api().pjDelItem(x.id), "Deleted"); return; }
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
    if (!f.id) { row.project_id = f.pid; row.plan_id = f.plan || null; row.sort = f.plan ? Math.max(-1, ...stepsOf(f.plan).map(x => x.sort)) + 1 : phasesOf(f.pid).length; }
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
  if (e.target.id === "ff-prog") { e.target.style.setProperty("--p", e.target.value / 100); const o = $("#ff-pv"); if (o) o.textContent = e.target.value + "%"; }
});


/* ---------- Files: every upload is kept in the project's folder of the "project" store ---------- */
const FOLDERS = ["Tooling", "Drawings", "EBOM", "MBOM", "Procurement", "Validation", "Certification", "Quality documents", "PPAP", "Line setup", "Pilot run", "Customer", "Other"];
const READS = n => n === "Tooling" || n === "Procurement" || !!(sgDef(n) && sgDef(n).f && !sgDef(n).own);
const kb = n => n == null ? "" : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
function vFiles(p) {
  const F = (S.files || []).filter(f => f.project_id === p.id), G = [...new Set([...FOLDERS.filter(x => F.some(f => f.folder === x)), ...F.map(f => f.folder)])];
  let h = `<div class="pj-bar"><span class="sub">Kept in Project › ${esc(p.code || pName(p))}. Only people on this project can open them.</span><button class="btn pri" data-pj="fupload">${ic("upload")} Upload files</button></div>`;
  if (!F.length) return h + `<div class="card"><div class="empty">No files yet. Upload Gantt charts, BOMs, drawings and reports here. Charts and lists are read into the project as they are uploaded.</div></div>`;
  return h + G.map(g => { const L = F.filter(f => f.folder === g); return `<div class="card pj-tbl pj-fc"><h2>${esc(g)} <span class="sub">${L.length}</span></h2>${L.map(f => `<div class="pj-fr"><span class="pj-fn">${esc(f.name)}</span><span class="sub">${kb(f.size)}</span><span class="sub">${esc(pplName(f.uploaded_by) || "")}</span><span class="sub">${fd(f.created_at.slice(0, 10))}</span><span class="row" style="gap:6px;justify-content:flex-end"><button class="btn sm" data-pj="fget" data-id="${f.id}">${ic("dl")} Download</button>${canEditP(p) || f.uploaded_by === meId() ? `<button class="pj-x" data-pj="fdel" data-id="${f.id}" aria-label="Delete ${esc(f.name)}">${ic("x")}</button>` : ""}</span></div>`).join("")}</div>`; }).join("");
}
function uploadForm(p, folder) {
  const f0 = folder || (S.ptab === "stages" && S.stage ? S.stage : "Other");
  TT().openModal("Upload files", `<div class="fgrid">${field("Folder", `<select id="fu-f">${opt([...new Set([...FOLDERS, f0])].map(x => [x, x]), f0)}</select>`)}${field("Files", `<input type="file" id="fu-in" multiple accept=".xlsx,.xlsm,.xls,.csv,.pdf,.docx,.doc,.pptx,.png,.jpg,.jpeg,.dwg,.dxf,.step,.stp,.zip">`)}</div>
    <label class="chk" id="fu-rw" style="margin-top:12px"><input type="checkbox" id="fu-read" checked> <span id="fu-rl"></span></label><p class="sub">Up to 50 MB a file.</p>`,
    `<button class="btn pri" data-pj="fgo">Upload</button><button class="btn" data-act="mclose">Cancel</button>`);
  S.form = { kind: "fu", pid: p.id }; fuNote();
}
function fuNote() { const f = ($("#fu-f") || {}).value, w = $("#fu-rw"), l = $("#fu-rl"); if (!w) return; const r = READS(f); w.hidden = !r; if (l) l.textContent = f === "Tooling" ? "Read Gantt charts into Tooling" : `Read the rows into ${f}`; }
async function filesGo(btn) {
  const p = pById(S.form.pid), folder = $("#fu-f").value, F = [...($("#fu-in").files || [])], read = READS(folder) && $("#fu-read").checked;
  if (!F.length) return toast("Choose the files"); const big = F.find(f => f.size > 52428800); if (big) return toast(`${big.name} is larger than 50 MB`);
  btn.disabled = true; let n = 0;
  if (read && folder === "Tooling") { TT().closeModal(); return readCharts(F, p); }
  for (const f of F) { try { await api().pjUpload(p.id, folder, f); n++; } catch (e) { toast(`${f.name}: ${errOf(e)}`); } }
  TT().closeModal(); if (n) toast(`${pl(n, "file")} kept in ${folder}`); await load(true);
  if (read) { const T = F.filter(f => /\.(xlsx|xlsm|csv|pdf)$/i.test(f.name)); if (T.length) importFile(p, folder, T[0], true, T.slice(1)); }
}
async function getFile(id) { const f = (S.files || []).find(x => x.id === id); if (!f) return; try { const u = await api().pjFileUrl(f); const a = document.createElement("a"); a.href = u; a.rel = "noopener"; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast(errOf(e)); } }
async function delFile(id) { const f = (S.files || []).find(x => x.id === id); if (!f) return; if (!(await confirmBox("Delete this file?", `${esc(f.name)} will be deleted from the project's files. Rows already read from it stay.`, "Delete"))) return; await run(() => api().pjFileDel(f), "File deleted"); }
/* Tooling charts picked from Files: read as usual, kept after saving */
async function readCharts(F, p) {
  TT().openModal("Upload Gantt charts", `<div class="empty">Reading ${F.length === 1 ? esc(F[0].name) : pl(F.length, "file")}…</div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
  const up = S.up = { L: [], bad: [], files: F };
  try { await loadReader(); for (const f of F) { try { (await PJX.read(f)).forEach(c => up.L.push({ ...c, pid: p.id })); } catch (e) { up.bad.push([f.name, errOf(e)]); } } } catch (e) { up.bad.push(["", errOf(e)]); }
  if (S.up === up && $("#modal").classList.contains("open")) reviewCharts();
}

/* ---------- reading a BOM or any stage list from Excel, CSV or PDF ---------- */
const SYN = { title: ["description", "part description", "item description", "part name", "component", "material description", "particulars", "item", "name", "details"],
  part_no: ["part no", "part number", "part code", "item code", "material code", "item no", "p/n", "pn", "code", "dynolt part no", "internal part no"], qty: ["qty", "quantity", "qty/unit", "qty per unit", "usage", "req qty", "required qty", "nos"],
  uom: ["uom", "unit", "units", "unit of measure"], make: ["make", "manufacturer", "mfr", "brand", "maker"], mpn: ["mpn", "mfr part no", "manufacturer part no", "manufacturer part number", "make part no", "mfg part no", "mfr pn"],
  cat: ["category", "commodity", "type", "group"], supplier: ["supplier", "vendor", "source"], due: ["due", "due date", "finish", "target date", "end date", "delivery date", "promised date"], start: ["start", "start date"],
  rev: ["rev", "revision", "rev no"], no: ["drawing no", "dwg no", "document no", "doc no"], ref: ["ref", "reference", "designator", "ref des", "standard"], lead: ["lead time", "bulk lead time", "lt", "lead time days"], moq: ["moq", "min order qty"], po: ["po", "po no", "po number"], scrap: ["scrap", "scrap %", "wastage"] };
const nk = s => String(s || "").toLowerCase().replace(/[^a-z0-9%/]+/g, " ").trim();
function guessCol(c, H) { const words = [nk(c[1]), ...(SYN[c[0]] || [])].map(nk); let best = -1, bs = 0; H.forEach((h, i) => { const x = nk(h); if (!x) return; const s = words.includes(x) ? 3 : words.some(w => w.length > 2 && (x.startsWith(w + " ") || x.endsWith(" " + w) || x === w + "s")) ? 2 : words.some(w => w.length > 3 && x.includes(w)) ? 1 : 0; if (s > bs) { bs = s; best = i; } }); return best; }
async function importFile(p, n, file, kept, rest) {
  TT().openModal(`Read ${n} from a file`, `<div class="empty">Reading ${esc(file.name)}…</div>`, `<button class="btn" data-act="mclose">Cancel</button>`);
  const C = pasteCols(n), hint = w => C.some(c => guessCol(c, [w]) === 0);
  let sh; try { await loadReader(); sh = await PJX.table(file, hint); } catch (e) { $("#mb").innerHTML = `<div class="empty">${esc(errOf(e))}</div>`; return; }
  if (!sh.length) { $("#mb").innerHTML = `<div class="empty">Nothing could be read from ${esc(file.name)}.</div>`; return; }
  S.imp = { pid: p.id, n, file, kept, rest: rest || [], sh, si: 0, upd: true }; impHead(); impForm();
}
function impHead() { const I = S.imp, R = I.sh[I.si].rows, C = pasteCols(I.n); let hr = 0, bs = -1; R.slice(0, 30).forEach((r, i) => { const s = C.filter(c => guessCol(c, r) >= 0).length; if (s > bs) { bs = s; hr = i; } }); I.hr = hr; impGuess(); }
function impGuess() { const I = S.imp, H = I.sh[I.si].rows[I.hr] || [], C = pasteCols(I.n), used = new Set(); I.map = C.map(c => { const g = guessCol(c, H); if (g < 0 || used.has(g)) return -1; used.add(g); return g; }); }
function impRows() {
  const I = S.imp, R = I.sh[I.si].rows.slice(I.hr + 1), C = pasteCols(I.n), proc = I.n === "Procurement", rows = []; let bad = 0;
  const base = proc ? itemsOf(I.pid, "buy").length : sgOf(I.pid, I.n).length;
  R.forEach(r => { const o = { project_id: I.pid, kind: proc ? "buy" : "stage", grp: proc ? null : I.n, status: proc ? "To order" : "Not started", title: "", due: null, data: {}, sort: base + rows.length };
    C.forEach((c, k) => { const j = I.map[k]; if (j < 0) return; const s = String(r[j] ?? "").trim(); if (!s) return; let v = s;
      if (c[2] === "date") { v = dateIn(s); if (!v) { bad++; return; } } else if (c[2] === "num") { v = parseFloat(s.replace(/[,₹%\s]/g, "")); if (!isFinite(v) || v < 0) { bad++; return; } } else if (Array.isArray(c[2])) { v = c[2].find(y => y.toLowerCase() === s.toLowerCase()) || null; if (!v) return; }
      if (c[0] === "title") o.title = String(v).slice(0, 200); else if (c[0] === "due") o.due = v; else o.data[c[0]] = typeof v === "string" ? v.slice(0, 300) : v; });
    if (!o.title && o.data.part_no) o.title = String(o.data.part_no); if (o.title && !/^(total|grand total|sub ?total)$/i.test(o.title)) rows.push(o); });
  return { rows: rows.slice(0, 3000), bad };
}
const impKey = x => (x.data && x.data.part_no ? "p:" + String(x.data.part_no).toLowerCase() : "t:" + String(x.title || "").toLowerCase());
function impForm() {
  const I = S.imp, S0 = I.sh[I.si], H = S0.rows[I.hr] || [], C = pasteCols(I.n), { rows, bad } = impRows(), E = new Set((I.n === "Procurement" ? itemsOf(I.pid, "buy") : sgOf(I.pid, I.n)).map(impKey)), m = rows.filter(r => E.has(impKey(r))).length;
  const colName = (h, i) => `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ""}: ${h || "(no title)"}`, shown = C.map((c, k) => [c, I.map[k]]).filter(([, j]) => j >= 0);
  TT().openModal(`Read ${I.n} from ${I.file.name}`, `<div class="pj-imx">
    <div class="fgrid">${I.sh.length > 1 ? field("Sheet", `<select id="im-sh">${opt(I.sh.map((s, i) => [i, `${s.name} (${s.rows.length} rows)`]), I.si)}</select>`) : ""}${field("Column titles are in row", `<input id="im-hr" type="number" min="1" max="${S0.rows.length}" value="${I.hr + 1}">`)}</div>
    <h3>Which column holds what</h3><div class="pj-imm">${C.map((c, k) => `<label class="f"><span>${esc(c[1])}${k === 0 ? " *" : ""}</span><select data-imm="${k}">${opt(H.map((h, i) => [i, colName(h, i)]), I.map[k] >= 0 ? I.map[k] : "", "Not in the file")}</select></label>`).join("")}</div>
    <h3>First rows</h3>${rows.length ? `<div class="tw"><table class="t pj-imt"><thead><tr>${shown.map(([c]) => `<th>${esc(c[1])}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 6).map(r => `<tr>${shown.map(([c]) => `<td>${esc(c[0] === "title" ? r.title : c[0] === "due" ? fd(r.due) : r.data[c[0]] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<div class="empty">No rows yet. Pick the column that holds the ${esc(C[0][1].toLowerCase())}.</div>`}
    <p class="sub">${pl(rows.length, "row")} to read${bad ? ` · ${bad} values could not be read (dates or numbers) and are left empty` : ""}${I.kept ? "" : ` · the file is kept in Files › ${esc(I.n)}`}</p>
    ${m ? `<label class="chk"><input type="checkbox" id="im-upd"${I.upd ? " checked" : ""}> Update the ${pl(m, "row")} already here with the same part no. (or name), instead of adding them again</label>` : ""}</div>`,
    `<button class="btn pri" data-pj="imgo"${rows.length ? "" : " disabled"}>Read ${pl(rows.length, "row")}</button><button class="btn" data-act="mclose">Cancel</button>`);
}
async function impSave(btn) {
  const I = S.imp, { rows } = impRows(), p = pById(I.pid), E = I.n === "Procurement" ? itemsOf(I.pid, "buy") : sgOf(I.pid, I.n), byKey = new Map(E.map(x => [impKey(x), x])), upd = I.upd && !!$("#im-upd") ? $("#im-upd").checked : I.upd;
  const add = [], chg = []; let skip = 0;
  rows.forEach(r => { const x = byKey.get(impKey(r)); if (!x || !upd) { if (x && !upd) add.push(r); else if (!x) add.push(r); return; } if (!(canEditP(p) || x.created_by === meId())) { skip++; return; } chg.push({ id: x.id, title: r.title || x.title, due: r.due || x.due, data: { ...(x.data || {}), ...r.data } }); });
  btn.disabled = true;
  try { if (add.length) await addAll(add); for (const c of chg) await api().pjSaveItem(c); } catch (e) { toast(errOf(e)); btn.disabled = false; await load(true); return; }
  let kept = I.kept; if (!kept) { try { await api().pjUpload(I.pid, I.n, I.file); kept = true; } catch (e) { toast(`Rows read, but the file could not be kept in Files: ${errOf(e)}`); } }
  TT().closeModal(); const rest = I.rest; S.imp = null;
  toast([add.length ? `${pl(add.length, "row")} added` : "", chg.length ? `${chg.length} updated` : "", skip ? `${skip} not changed (added by someone else)` : ""].filter(Boolean).join(", ") + ` in ${I.n}`);
  await load(true); if (rest.length) importFile(p, I.n, rest[0], true, rest.slice(1));
}
function pickImport(p) { const i = document.createElement("input"); i.type = "file"; i.accept = ".xlsx,.xlsm,.csv,.pdf"; i.onchange = () => { const f = i.files[0]; if (!f) return; if (f.size > 52428800) return toast("The file is larger than 50 MB"); importFile(p, S.stage, f, false, []); }; i.click(); }
document.addEventListener("change", e => { const t = e.target; if (t.id === "fu-f") return fuNote(); if (!S.imp || !t.closest || !t.closest(".pj-imx")) return;
  if (t.id === "im-sh") { S.imp.si = +t.value; impHead(); } else if (t.id === "im-hr") { S.imp.hr = Math.max(0, Math.min(S.imp.sh[S.imp.si].rows.length - 1, (+t.value || 1) - 1)); impGuess(); } else if (t.id === "im-upd") { S.imp.upd = t.checked; return; } else if (t.dataset.imm != null) { const k = +t.dataset.imm, v = t.value === "" ? -1 : +t.value; if (v >= 0) S.imp.map = S.imp.map.map((j, i) => i !== k && j === v ? -1 : j); S.imp.map[k] = v; }
  impForm(); });

/* ---------- TT: people without PJT still put their task on a project ---------- */
async function pick() { if (S.pickL && Date.now() - S.pickT < 60000) return; S.pickT = Date.now(); try { S.pickL = await api().pjPick(); } catch (e) { S.pickL = S.pickL || []; } }

/* ---------- inside TT: the Project field on a task, and the project chip on task rows ---------- */
function list() { return S.loaded ? S.projects : []; }
function phaseOpts(pid, cur) { const F = pid ? phasesOf(pid) : []; return F.length ? opt(F.map(f => [f.id, phName(f)]), cur, "No phase") : ""; }
function taskField(t, own) {
  if (!allow("projects")) { const L = S.pickL || [], cur = L.find(x => x.id === t.pj_id); if (!own) return cur ? `<div class="f"><span>Project</span><div style="padding-top:6px">${chip(t)}</div></div>` : "";
    if (!L.length && !t.pj_id) return ""; return `<label class="f">Project<select id="e-pj_id">${opt(L.map(x => [x.id, (x.name || x.code) + (x.name && x.code ? ` (${x.code})` : "")]), t.pj_id, "None")}</select></label>`; }
  if (!S.loaded) return "";
  if (own && !allow("pj_tasks") && !t.pj_id) return "";
  const cur = t.pj_id ? pById(t.pj_id) : null;
  if (!own || !allow("pj_tasks")) return cur ? `<div class="f"><span>Project</span><div style="padding-top:6px">${chip(t)}</div></div>` : "";
  const L = S.projects.filter(p => live(p) || p.id === t.pj_id).sort((a, b) => pName(a).localeCompare(pName(b)));
  if (!L.length) return "";
  const ph = phaseOpts(t.pj_id, t.pj_phase_id);
  return `<label class="f">Project<select id="e-pj_id">${opt(L.map(p => [p.id, pName(p) + (p.name && p.code ? ` (${p.code})` : "")]), t.pj_id, "None")}</select></label><label class="f" id="e-pj_phase_w"${ph ? "" : " hidden"}>Phase<select id="e-pj_phase_id">${ph}</select></label>`;
}
document.addEventListener("change", e => { if (e.target.id === "pj-tp") { S.tp = e.target.value; TT().render(); return; } if (e.target.id !== "e-pj_id") return; const w = $("#e-pj_phase_w"), s = $("#e-pj_phase_id"); if (!w || !s) return; const h = phaseOpts(+e.target.value || null, null); s.innerHTML = h; w.hidden = !h; });
function chip(t) { const p = pById(t.pj_id) || (S.pickL || []).find(x => x.id === t.pj_id); if (!p) return ""; const f = t.pj_phase_id ? S.phases.find(x => x.id === t.pj_phase_id) : null; return `<span class="tag pj-tag" title="Project: ${esc(pName(p))}${f ? " · " + esc(f.name) : ""}">${ic("gantt")} ${esc(p.code || p.name)}${f ? ` · ${esc(f.name)}` : ""}</span>`; }

function after() {
  const tb = $(".pj-tabs"), on = tb && tb.querySelector(".on"); if (on && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = on.offsetLeft - tb.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2;
  const g0 = $(".pj-gcard .gt");
  $$(".pj-tgt .gt").slice(1).forEach(g => { const t = g.querySelector(".gt-today"); if (t && !g.dataset.sc) { g.dataset.sc = 1; g.scrollLeft = Math.max(0, parseFloat(t.style.left) - g.clientWidth * 0.35); } });
  if (g0) { const lw = parseFloat(getComputedStyle(g0).getPropertyValue("--lw")) || 240, w = Math.floor(g0.clientWidth - lw - 2); if (w > 100 && Math.abs(w - (S.gw || 0)) > 4) { S.gw = w; S.force = true; try { TT().render(); } finally { S.force = false; } return; } }
  const g = $(".pj-gcard .gt"); if (g && !g.dataset.sc) { const t = g.querySelector(".gt-today"); g.dataset.sc = 1; if (t) g.scrollLeft = Math.max(0, parseFloat(t.style.left) - g.clientWidth * 0.35); } }
window.addEventListener("resize", () => { clearTimeout(S.rz); S.rz = setTimeout(() => { if (TT() && TT().view() === "projects" && S.loaded && !busy()) { S.gw = 0; TT().render(); } }, 200); });
const state = () => ({ tab: S.tab, sel: S.sel, pt: S.sel ? S.ptab : undefined });
function restore(st) { if (!st) return; S.tab = st.tab || S.tab; S.sel = st.sel || null; }
window.PJ = { pick, view, after, tabs, head, busy, go, ensure, reload: () => load(true), ready: () => S.loaded, state, restore, list, field: taskField, chip };
}
