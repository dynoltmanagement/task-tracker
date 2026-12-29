/* Production & dispatch planner. A private page inside the tracker, switched on per account
   (perms.production = true). Rows are readable only by their owner (database rules, update 19). */
{
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TT = () => window.TT;
const api = () => TT().api;
const toast = (m, u) => TT().toast(m, u);
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const pad = n => String(n).padStart(2, "0");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const num = v => { const n = Math.round(+String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : 0; };
const fmt = n => (+n || 0).toLocaleString("en-IN");
const sum = a => a.reduce((x, y) => x + (+y || 0), 0);
const now = () => new Date();
const mk = (y, m) => { const d = new Date(y, m, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; };
const mOf = d => mk(d.getFullYear(), d.getMonth());
const mParts = m => [+m.slice(0, 4), +m.slice(5, 7) - 1];
const mShift = (m, k) => { const [y, mo] = mParts(m); return mk(y, mo + k); };
const mName = m => { const [y, mo] = mParts(m); return `${MON[mo]} ${y}`; };
const dim = m => { const [y, mo] = mParts(m); return new Date(y, mo + 1, 0).getDate(); };
const dow = (m, d) => { const [y, mo] = mParts(m); return new Date(y, mo, d).getDay(); };
const dateOf = (m, d) => `${m.slice(0, 8)}${pad(d)}`;
/* fixed-date holidays marked as leave by default, on top of every Sunday. Click a day to change it for the month. */
const HOL = { "01-26": "Republic Day", "05-01": "May Day", "08-15": "Independence Day", "10-02": "Gandhi Jayanti", "11-01": "Rajyotsava", "12-25": "Christmas" };
const LINES = ["L1", "L2", "L3", "L4", "L5"];
const STATUS = ["Open", "On Hold", "Closed", "Cancelled"];
const PRI = ["P0", "P1", "P2"];
const MAT = ["Available", "Partial", "Not Available"];

const FLT0 = { q: "", line: "", stat: "", pri: "", cust: "", inc: "" };
const S = { loaded: false, loading: false, failed: "", month: mOf(now()), tab: (ls.get("pd-tab") || "today").replace("quick", "day"), mode: "pplan", sort: ls.get("pd-sort") || "rating",
  day: "", fy: 0, projects: [], plans: [], months: new Map(), saving: 0, quiet: 0, sub: false, drag: null, x: null, xm: "", mouseAt: 0,
  comments: [], views: [], hasCm: false, hasViews: false, pl: ls.get("pd-pl") || "month", pfy: 0, pday: "", yedit: false, targets: new Map(), hasTg: false, loadedAt: 0, dense: ls.get("pd-dense") === "1", ...FLT0 };
try { Object.assign(S, JSON.parse(ls.get("pd-flt") || "{}")); } catch (e) {}
const saveFlt = () => ls.set("pd-flt", JSON.stringify(Object.fromEntries(Object.keys(FLT0).map(k => [k, S[k] || ""]))));

/* ---------- data ---------- */
async function load(silent) {
  if (S.loading) return; S.loading = true;
  try {
    const [d, cm, vw, tg] = await Promise.all([api().pdLoad(), api().pdComments ? api().pdComments().catch(() => null) : null, api().pdViews ? api().pdViews().catch(() => null) : null, api().pdTargets ? api().pdTargets().catch(() => null) : null]);
    S.targets = new Map((tg || []).map(r => [r.project_id + ":" + r.fy, r.target])); S.hasTg = tg !== null;
    S.projects = d.projects || []; S.plans = d.plans || []; S.months = new Map((d.months || []).map(r => [String(r.month).slice(0, 10), r.off || []]));
    S.comments = cm || []; S.hasCm = cm !== null; S.views = vw || []; S.hasViews = vw !== null; S.loadedAt = Date.now(); FGC.clear();
    S.plans.forEach(p => { p.month = String(p.month).slice(0, 10); p.days = p.days || {}; snap(p); });
    S.loaded = true; S.failed = "";
  } catch (e) { S.failed = (e && e.message) || "Could not load the planner"; }
  S.loading = false;
  if (!S.sub && api().pdSubscribe) { S.sub = true; api().pdSubscribe(() => { if (Date.now() < S.quiet || S.saving) return; clearTimeout(load.t); load.t = setTimeout(() => load(true), 500); }); }
  if (TT().view() === "production") { if (busy()) S.stale = true; else { S.stale = false; rerender(); } }
  else if (TT().view() === "projects" && window.PJ && !PJ.busy()) TT().render();
}
/* everyone sees the same tracker: live updates, plus a quiet re-check every minute and when the window comes back */
setInterval(() => { if (S.loaded && document.visibilityState === "visible" && TT() && TT().view() === "production" && !S.saving && !saveQ.size && Date.now() > S.quiet) load(true); }, 60000);
document.addEventListener("visibilitychange", () => { if (S.loaded && document.visibilityState === "visible" && TT() && TT().view() === "production") load(true); });
document.addEventListener("focusout", () => setTimeout(() => { if (S.stale && !busy() && TT() && TT().view() === "production") { S.stale = false; rerender(); } }, 50));
const can = k => !!(TT() && TT().allow(k));
/* the grid is read-only until "Edit days" / "Enter quantities" is pressed, so a stray click changes nothing */
/* day keys: s/l/q = dispatch plan (picked, fixed, qty); ps/pf/pq = production plan; ap/ad = produced/dispatched */
const PK = { plan: { s: "s", l: "l", q: "q" }, pplan: { s: "ps", l: "pf", q: "pq" } };
const isPlan = m => m === "plan" || m === "pplan";
const canEdit = () => isPlan(S.mode) ? can("pd_days") : can("pd_actual");
const edDays = () => S.edit && isPlan(S.mode) && can("pd_days");
const edQty = () => S.edit && !isPlan(S.mode) && can("pd_actual");
const canBn = () => can("pd_days") || can("pd_actual");
const VIEWK = { today: "pd_view_today", plan: "pd_view_plan", day: "pd_view_day", report: "pd_view_report", projects: "pd_view_projects" };
const proj = id => S.projects.find(p => p.id === id) || {};
const plansOf = m => S.plans.filter(p => p.month === m);
const planFor = (pid, m) => S.plans.find(p => p.project_id === pid && p.month === m);
const watts = code => { const m = String(code).match(/(\d+(?:\.\d+)?)\s*(k?w)/i); return m ? +m[1] * (/k/i.test(m[2]) ? 1000 : 1) : 1e9; };
const byRating = (a, b) => watts(a.code) - watts(b.code) || String(a.code).localeCompare(String(b.code), "en", { numeric: true });
/* rating bands for the month plan sections */
const RANGES = [["r480", "480W range", 0, 600], ["r750", "750W range", 600, 1000], ["r1k2", "1.2KW range", 1000, 2000], ["r3k", "3KW range", 2000, 1e8]];
const rangeOf = j => { const w = watts(j.code); return RANGES.find(r => w >= r[2] && w < r[3]) || ["rx", "Other", 0, 0]; };
const ratingTxt = code => { const m = String(code).match(/(\d+(?:\.\d+)?)\s*(k?w)/i); return m ? m[1] + m[2].toUpperCase() : ""; };
const meName = () => { const m = TT() && TT().me(); return (m && (m.full_name || m.email)) || ""; };
const isMine = p => { const f = meName().toLowerCase().split(/\s+/)[0]; return !!f && f.length > 1 && (p.in_charge || "").toLowerCase().split(/[\s,/&]+/).includes(f); };
/* search and filters, shared by Today, Month plan and Daily entry */
function filt(L) {
  const q = (S.q || "").trim().toLowerCase();
  return L.filter(({ p, j }) => (!S.line || (p.line || j.line || "") === S.line) && (!S.stat || p.status === S.stat) && (!S.pri || (S.pri === "none" ? !p.priority : p.priority === S.pri))
    && (!S.cust || (j.customer || "") === S.cust) && (!S.inc || (S.inc === "@me" ? isMine(p) : (p.in_charge || "") === S.inc))
    && (!q || [j.code, j.name, j.customer, p.in_charge, p.remark, p.critical, p.material].some(v => String(v || "").toLowerCase().includes(q))));
}
const nFlt = () => Object.keys(FLT0).filter(k => k !== "q" && S[k]).length;

const EDIT_COLS = ["priority", "pending", "required", "original", "status", "plan_type", "material", "line", "remark", "in_charge", "start_date", "end_date", "critical", "postponed", "carry", "added_on"];
/* the last saved copy of each plan, so a save sends only the fields and days that changed */
const SNAP = new WeakMap();
const snap = p => SNAP.set(p, JSON.parse(JSON.stringify({ ...Object.fromEntries(EDIT_COLS.map(k => [k, p[k] ?? null])), days: p.days || {} })));
const pdErr = e => String((e && e.message) || "check your connection").replace(/^.*?PD_PERM:\s*/, "").replace(/^.*?PD_GONE:\s*/, "");
const saveQ = new Map();
function queueSave(p, wait = 500) {
  S.quiet = Date.now() + 4000;
  clearTimeout(saveQ.get(p.id)); saveQ.set(p.id, setTimeout(() => savePlan(p), wait));
}
async function savePlan(p) {
  saveQ.delete(p.id); S.saving++; S.quiet = Date.now() + 4000;
  const base = SNAP.get(p) || { days: {} }, cols = {}, dd = {};
  EDIT_COLS.forEach(k => { if (JSON.stringify(p[k] ?? null) !== JSON.stringify(base[k] ?? null)) cols[k] = p[k] ?? null; });
  new Set([...Object.keys(base.days || {}), ...Object.keys(p.days || {})]).forEach(d => { const a = (base.days || {})[d] || null, b = (p.days || {})[d] || null; if (JSON.stringify(a) !== JSON.stringify(b)) dd[d] = b; });
  try {
    if (Object.keys(cols).length) await api().pdSavePlan({ id: p.id, ...cols });
    if (Object.keys(dd).length) { const nd = await api().pdPutDays(p.id, dd); if (nd && typeof nd === "object") { const mine = {}; Object.keys(dd).forEach(d => mine[d] = p.days[d]); p.days = { ...nd }; Object.entries(mine).forEach(([d, v]) => { if (v) p.days[d] = v; else delete p.days[d]; }); } }
    snap(p);
  } catch (e) {
    toast("Not saved: " + pdErr(e));
    const b = SNAP.get(p); if (b) { EDIT_COLS.forEach(k => p[k] = b[k]); p.days = JSON.parse(JSON.stringify(b.days)); if (TT().view() === "production" && !busy()) rerender(); }
  }
  S.saving--;
}
async function insertPlan(row) {
  const r = await api().pdSavePlan(row); r.month = String(r.month).slice(0, 10); r.days = r.days || {}; snap(r); S.plans.push(r); return r;
}

/* ---------- calendar ---------- */
function defaultOff(m) { const o = []; for (let d = 1; d <= dim(m); d++) if (dow(m, d) === 0 || HOL[m.slice(5, 7) + "-" + pad(d)]) o.push(d); return o; }
const offOf = m => S.months.has(m) ? S.months.get(m) : defaultOff(m);
function leaveName(m, d) { if (!offOf(m).includes(d)) return ""; return HOL[m.slice(5, 7) + "-" + pad(d)] || (dow(m, d) === 0 ? "Sunday" : "Leave"); }
const todayD = m => { const t = now(); return mOf(t) === m ? t.getDate() : m < mOf(t) ? 99 : 0; };
function workLeft(m) { const t = todayD(m), off = offOf(m); let n = 0; for (let d = Math.max(1, t); d <= dim(m); d++) if (!off.includes(d)) n++; return t === 99 ? 0 : n; }

/* ---------- numbers for one plan row ---------- */
const counts = p => p.status === "Open";
/* split a quantity across picked days: fixed days keep their number, the rest share what is left equally */
function split(days, target, K) {
  const sel = Object.keys(days).filter(k => days[k] && days[k][K.s]).map(Number).sort((a, b) => a - b);
  const locked = sel.filter(d => days[d][K.l]), free = sel.filter(d => !days[d][K.l]);
  const rest = Math.max(0, target - sum(locked.map(d => num(days[d][K.q]))));
  const base = free.length ? Math.floor(rest / free.length) : 0, extra = free.length ? rest - base * free.length : 0;
  const plan = {}; locked.forEach(d => plan[d] = num(days[d][K.q])); free.forEach((d, i) => plan[d] = base + (i < extra ? 1 : 0));
  return { sel, plan, planned: sum(Object.values(plan)) };
}
function calc(p) {
  const days = p.days || {}, target = num(p.pending) + num(p.required);
  const D = split(days, target, PK.plan), P0 = split(days, target, PK.pplan), pauto = !P0.sel.length, P = pauto ? D : P0;
  const { sel, plan, planned } = D;
  const prod = sum(Object.values(days).map(x => x && x.ap)), disp = sum(Object.values(days).map(x => x && x.ad));
  const bal = Math.max(0, target - disp), t = todayD(p.month);
  const left = t === 99 ? 0 : sel.filter(d => d >= Math.max(1, t)).length || workLeft(p.month);
  const dueSoFar = sum(sel.filter(d => d < t).map(d => plan[d])), pdue = sum(P.sel.filter(d => d < t).map(d => P.plan[d]));
  /* plan vs actual to date: output on days that had a plan, against that plan */
  const prodDone = sum(Object.entries(days).filter(([d]) => +d < t && P.plan[d]).map(([, x]) => x && x.ap)), dispDone = sum(Object.entries(days).filter(([d]) => +d < t && plan[d]).map(([, x]) => x && x.ad));
  return { target, sel, plan, planned, psel: P.sel, pplan: P.plan, pplanned: P.planned, pauto, prod, disp, bal, left, need: left ? Math.ceil(bal / left) : bal,
    perDay: sel.length ? Math.round(target / sel.length) : 0, pperDay: P.sel.length ? Math.round(target / P.sel.length) : 0,
    behind: Math.max(0, dueSoFar - disp), pbehind: Math.max(0, pdue - prod), due: dueSoFar, pdue, prodDone, dispDone,
    /* to plan = still to make (or send) and not planned from today on; today's plan counts only for what is not done yet */
    ptoPlan: Math.max(0, target - prod - sum(P.sel.filter(d => d >= t).map(d => d === t ? Math.max(0, num(P.plan[d]) - num((days[d] || {}).ap)) : num(P.plan[d])))),
    dtoPlan: Math.max(0, target - disp - sum(sel.filter(d => d >= t).map(d => d === t ? Math.max(0, num(plan[d]) - num((days[d] || {}).ad)) : num(plan[d])))) };
}
const pctTxt = (a, b) => b ? Math.round(a * 100 / b) + "%" : "-";

/* ---------- page ---------- */
function busy() {
  if (S.force) return false;
  const a = document.activeElement;
  return !!(a && a.closest && a.closest("#pd") && a.matches("input, select, textarea")) || !!S.drag;
}
const TABS = [["today", "Dashboard", "home"], ["plan", "Plan", "cal"], ["day", "Daily entry", "board"], ["report", "Report", "chart"], ["projects", "Projects", "factory"]];
function tabList() { return TABS.filter(([k]) => can(VIEWK[k])); }
/* the tabs and page title for the top bar; app.js draws them */
function tabs() { const L = tabList(); if (S.tab === "year") S.tab = "report"; if (S.tab === "quick") S.tab = "day"; const cur = L.some(([k]) => k === S.tab) ? S.tab : (L[0] || [])[0]; return L.map(([k, l, i]) => [k, l, i, k === cur]); }
function head() {
  const L = tabList(), t = L.some(([k]) => k === S.tab) ? S.tab : (L[0] || [""])[0];
  return { today: ["", ""], plan: ["Plan", ""], day: ["Daily entry", ""], report: ["Report", ""], projects: ["Projects", ""] }[t] || ["Production & Dispatch Tracker", "What you can see and change is set by your admin."];
}
function view() {
  FGC.clear();
  if (!S.loaded) { if (!S.loading && !S.failed) setTimeout(load, 0); return `<div id="pd" class="card pd-empty">${S.failed ? `<b>${esc(S.failed)}</b><p class="sub">If this keeps happening, ask your admin to switch Production on for your account.</p><button class="btn" data-pd="reload">Try again</button>` : `<span class="sub">Loading your planner...</span>`}</div>`; }
  const tabs = tabList();
  if (!tabs.length) return `<div id="pd" class="card pd-empty"><b>Nothing in the production tracker is open to you yet</b><p class="sub">Ask your admin to tick the parts you need in the admin console.</p></div>`;
  if (S.tab === "year") S.tab = "report"; if (S.tab === "quick") S.tab = "day";
  if (!tabs.some(([k]) => k === S.tab)) S.tab = tabs[0][0];
  /* the tabs live in the top bar (bottom bar on phones), like the task tracker's pages */
  const head = ""; S.mnav = S.tab === "plan" && S.pl === "month" ? `<div class="pd-top"><div class="pd-mon"><button class="btn sm icon" data-pd="mprev" title="Previous month" aria-label="Previous month">${TT().ic("chevl")}</button><b>${mName(S.month)}</b><button class="btn sm icon" data-pd="mnext" title="Next month" aria-label="Next month">${TT().ic("chevr")}</button>${S.month !== mOf(now()) ? `<button class="btn sm" data-pd="mnow">This month</button>` : ""}</div></div>` : "";
  const body = { today: vDash, plan: vPlanTab, day: vEntry, report: vReport, projects: vProjects }[S.tab] || vPlanTab;
  return `<div id="pd">${head}${body()}</div>`;
}
/* Header that stays on screen: a copy of the dates row pinned under the top bar while the grid scrolls past */
function topOffset() { let t = 0; $$(".side, .mtop").forEach(e => { const cs = getComputedStyle(e); if (e.offsetParent !== null && cs.display !== "none" && (cs.position === "sticky" || cs.position === "fixed")) { const r = e.getBoundingClientRect(); if (r.top <= 1 && r.bottom > t) t = r.bottom; } }); return t; }
/* Column headings stay at the top while a table scrolls under them (a copy of the heading row is pinned).
   Works for the month grid and every table marked pd-fhw; it sits just under the card's sticky toolbar. */
function floatHead() {
  document.querySelectorAll(".pd-fh").forEach(x => x.remove()); S.fh = null;
  const W = [...document.querySelectorAll("#pd .pd-wrap, #pd .pd-fhw")].filter(w => w.offsetParent && w.querySelector("thead"));
  if (!W.length) return;
  S.fh = W.map(w => {
    const src = w.querySelector("thead"), tbl = w.querySelector("table");
    const fh = document.createElement("div"); fh.className = "pd-fh"; fh.setAttribute("aria-hidden", "true");
    const t = document.createElement("table"); t.className = tbl.className; t.style.width = tbl.offsetWidth + "px"; t.style.tableLayout = "fixed"; t.style.margin = "0";
    const cl = src.cloneNode(true), a = src.rows[0].cells, b = cl.rows[0].cells;
    for (let i = 0; i < a.length; i++) { const wd = a[i].getBoundingClientRect().width + "px"; b[i].style.width = b[i].style.minWidth = b[i].style.maxWidth = wd; }
    cl.querySelectorAll("input,button,select").forEach(x => x.setAttribute("tabindex", "-1"));
    t.appendChild(cl); fh.appendChild(t); w.parentNode.insertBefore(fh, w);
    fh.addEventListener("click", e => { const th = e.target.closest("th"); if (!th) return; const i = [...th.parentNode.children].indexOf(th), real = src.rows[0].cells[i]; if (real) { const btn = real.querySelector("button,[data-pd]") || real; btn.click(); } });
    return { w, fh };
  });
  placeHead();
}
function placeHead() {
  if (!S.fh) return; const t0 = topOffset();
  document.querySelectorAll("#pd .pd-stick").forEach(st => { st.style.top = t0 + "px"; });
  S.fh.forEach(({ w, fh }) => {
    if (!fh.isConnected || !w.isConnected) return;
    const st = w.closest(".card") && w.closest(".card").querySelector(".pd-stick");
    const sr = st && st.getBoundingClientRect(), T = sr && sr.top <= t0 + 1 ? Math.max(t0, sr.bottom) : t0, r = w.getBoundingClientRect(), hh = w.querySelector("thead").offsetHeight;
    const show = r.top < T && r.bottom - hh * 2 > T;
    if (!show) { if (fh.style.display !== "none") fh.style.display = "none"; return; }
    fh.style.display = "block"; fh.style.top = T + "px"; fh.style.left = r.left + "px"; fh.style.width = w.offsetWidth + "px"; fh.scrollLeft = w.scrollLeft;
    /* if anything on the page shifts fixed positioning (a transform, zoom, a scrolling panel), correct by what was actually drawn */
    const a = fh.getBoundingClientRect(), dy = T - a.top, dx = r.left - a.left;
    if (Math.abs(dy) > .5) fh.style.top = (T + dy) + "px";
    if (Math.abs(dx) > .5) fh.style.left = (r.left + dx) + "px";
  });
}
let fhRaf = 0; const fhLater = () => { if (!S.fh || fhRaf) return; fhRaf = requestAnimationFrame(() => { fhRaf = 0; placeHead(); }); };
document.addEventListener("scroll", () => { if (S.fh) placeHead(); fhLater(); }, { passive: true, capture: true });
addEventListener("resize", () => { if (S.fh) floatHead(); });
function after() {
  setTimeout(() => { try { const st = history.state; if (st && st.tt && !st.pd && TT().view() === "production") history.replaceState({ ...st, pd: pdState() }, ""); } catch (e) {} }, 0);
  if (SEL.cells.size) setTimeout(selPaint, 0); else { const b = $("#pd-bar"); if (b) b.remove(); }
  setTimeout(floatHead, 0);
  const w = $(".pd-wrap"); if (!w) return;
  if (S.x !== null && S.xm === S.month) { w.scrollLeft = S.x; return; }
  const t = todayD(S.month), th = t > 0 && t < 99 && w.querySelector(`th[data-pdday="${t}"]`);
  w.scrollLeft = th ? Math.max(0, th.offsetLeft - w.clientWidth / 2) : 0; S.x = w.scrollLeft; S.xm = S.month;
}
function rerender() { const y = scrollY; TT().render(); scrollTo(0, y); }
document.addEventListener("scroll", e => { if (e.target.classList && e.target.classList.contains("pd-wrap")) { S.x = e.target.scrollLeft; S.xm = S.month; } }, true);

/* ---------- Plan: yearly (project x month), monthly (project x day) and daily (one day) ---------- */
const PLS = [["year", "Yearly plan"], ["month", "Monthly plan"], ["day", "Daily plan"]];
const fyLab = fy => `FY ${fy}-${String(fy + 1).slice(2)}`;
const fyMonths = fy => Array.from({ length: 12 }, (_, i) => mk(fy, 3 + i));
const tgOf = (pid, fy) => S.targets.has(pid + ":" + fy) ? S.targets.get(pid + ":" + fy) : null;
function vPlanTab() {
  const sub = `<div class="pd-tools pd-plsub"><div class="seg">${PLS.map(([k, l]) => `<button class="${S.pl === k ? "on" : ""}" data-pd="plsub" data-v="${k}">${l}</button>`).join("")}</div>${S.mnav || ""}</div>`;
  return sub + (S.pl === "year" ? vYearPlan() : S.pl === "day" ? vDayPlan() : vPlan());
}
/* Yearly plan: each month's required quantity per project. Typing a month's number makes or updates that month's plan; the month plans add up to the year. */
function yRows(fy) {
  const M = fyMonths(fy), q = (S.q || "").trim().toLowerCase();
  return S.projects.filter(j => j.active !== false || M.some(m => planFor(j.id, m)) || tgOf(j.id, fy) !== null)
    .filter(j => (!S.line || (j.line || "") === S.line) && (!S.cust || (j.customer || "") === S.cust) && (!q || [j.code, j.name, j.customer].some(v => String(v || "").toLowerCase().includes(q))))
    .sort(byRating).map(j => ({ j, P: M.map(m => planFor(j.id, m)) }));
}
const yReq = p => p && p.status !== "Cancelled" ? num(p.required) : 0;
function yRowHtml(r, fy, M, ed, curM) {
  const sumR = sum(r.P.map(yReq)), tg = tgOf(r.j.id, fy), gap = tg !== null ? sumR - tg : 0, disp = sum(r.P.map(p => p ? calc(p).disp : 0));
  const cell = (p, i) => { const m = M[i], v = p ? num(p.required) : null, c = p ? calc(p) : null, past = m < curM, cur = m === curM;
    const cls = `n pd-ym${cur ? " td" : ""}${p && p.status === "Cancelled" ? " can" : ""}${p && p.status === "On Hold" ? " hold" : ""}`;
    const tip = p ? ` title="${esc(proj(r.j.id).code)} · ${mName(m)}: required ${fmt(v)}${num(p.pending) ? `, +${fmt(p.pending)} pending` : ""}, produced ${fmt(c.prod)}, dispatched ${fmt(c.disp)}${p.status !== "Open" ? " · " + p.status : ""}"` : "";
    if (ed) return `<td class="${cls}"><input class="pd-yin" inputmode="numeric" data-ypm="${r.j.id}:${m}" value="${v === null || (!v && !p) ? "" : v}" placeholder="-" aria-label="${esc(r.j.code)} ${mName(m)}"></td>`;
    return `<td class="${cls}"${tip}>${p ? `<b>${v ? fmt(v) : "0"}</b>${(past || cur) && c.disp ? `<small class="${c.disp >= c.target && c.target ? "ok" : ""}">${fmt(c.disp)} sent</small>` : ""}` : `<span class="pd-ynil">-</span>`}</td>`; };
  return `<tr data-yrow="${r.j.id}"${r.j.active === false ? ' class="dim"' : ""}><th class="pd-yp1"><span class="pd-yname"><b>${esc(r.j.code)}</b>${r.j.customer ? `<small>${esc(r.j.customer)}</small>` : ""}</span>${ed && can("pd_plan") ? `<button class="linkb" data-pd="ysplit" data-id="${r.j.id}" title="Spread a yearly quantity across months">Split</button>` : ""}</th>
    ${S.hasTg ? `<td class="n pd-ytg">${ed ? `<input class="pd-yin" inputmode="numeric" data-ytg="${r.j.id}" value="${tg ?? ""}" placeholder="-" aria-label="Yearly target ${esc(r.j.code)}">` : tg !== null ? fmt(tg) : "-"}</td>` : ""}
    <td class="n pd-ysum"><b>${sumR ? fmt(sumR) : "-"}</b>${S.hasTg && tg !== null && gap ? `<small class="${gap < 0 ? "neg" : "over"}">${gap > 0 ? "+" : ""}${fmt(gap)}</small>` : ""}</td><td class="n">${disp ? fmt(disp) : "-"}</td>
    ${r.P.map(cell).join("")}</tr>`;
}
function vYearPlan() {
  const fy = S.pfy || fyOf(mOf(now())), M = fyMonths(fy), curM = mOf(now()), ed = !!S.yedit && can("pd_plan"), R = yRows(fy);
  const G = new Map(); R.forEach(x => { const g = rangeOf(x.j); if (!G.has(g[0])) G.set(g[0], { r: g, rows: [] }); G.get(g[0]).rows.push(x); });
  const SG = [...RANGES.map(r => r[0]), "rx"].filter(k => G.has(k)).map(k => G.get(k)), hid = secHidden();
  const tot = rows => ({ tg: sum(rows.map(x => tgOf(x.j.id, fy) || 0)), req: sum(rows.map(x => sum(x.P.map(yReq)))), disp: sum(rows.map(x => sum(x.P.map(p => p ? calc(p).disp : 0)))), m: M.map((m, i) => sum(rows.map(x => yReq(x.P[i])))) });
  const totRow = (lab, t, cls, key, closed, n, span) => `<tr class="${cls}"${key ? ` data-ysec="${key}"` : ""}><th class="pd-yp1">${key ? `<button class="pd-secb pd-ysecb" data-pd="sec" data-v="${key}" aria-expanded="${!closed}"><i class="pd-chev" aria-hidden="true"></i><span><b>${esc(lab)}</b><small>${span ? esc(span) + " · " : ""}${n} project${n === 1 ? "" : "s"}</small></span></button>` : `<b>${esc(lab)}</b>`}</th>${S.hasTg ? `<td class="n">${t.tg ? fmt(t.tg) : "-"}</td>` : ""}<td class="n"><b>${fmt(t.req)}</b></td><td class="n">${t.disp ? fmt(t.disp) : "-"}</td>${t.m.map((v, i) => `<td class="n${M[i] === curM ? " td" : ""}">${v ? fmt(v) : ""}</td>`).join("")}</tr>`;
  const T = tot(R);
  const body = SG.map(g => { const cl = hid.has(g.r[0]); return totRow(g.r[1], tot(g.rows), "pd-ysec" + (cl ? " closed" : ""), g.r[0], cl, g.rows.length, secSpan(g.rows)) + (cl ? "" : g.rows.map(x => yRowHtml(x, fy, M, ed, curM)).join("")); }).join("");
  const box = (l, v, s) => `<div><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ""}</div>`;
  const done = M.filter(m => m < curM), ydisp = T.disp;
  return `<div class="pd-rsum pd-ysum-top">${S.hasTg ? box("Yearly target", fmt(T.tg), T.tg ? (() => { const W = R.filter(x => tgOf(x.j.id, fy) !== null), g = sum(W.map(x => sum(x.P.map(yReq)))); return `${pctTxt(g, T.tg)} given to months · ${W.length} project${W.length === 1 ? "" : "s"}`; })() : "Not set yet") : ""}${box("Planned in months", fmt(T.req), `${R.filter(x => x.P.some(Boolean)).length} projects`)}${box("Dispatched", fmt(ydisp), `${pctTxt(ydisp, T.req)} of planned`)}${box("Months done", `${done.length} of 12`, fyLab(fy))}</div>
    <div class="card pd-card"><div class="pd-stick"><div class="pd-tools"><div class="pd-mon"><button class="btn sm icon" data-pd="yprev" aria-label="Previous year">${TT().ic("chevl")}</button><b>${fyLab(fy)}</b><button class="btn sm icon" data-pd="ynext" aria-label="Next year">${TT().ic("chevr")}</button>${fy !== fyOf(curM) ? `<button class="btn sm" data-pd="ynow">This year</button>` : ""}</div>${fltBar(false)}<span class="grow"></span>
      ${UNDO.length ? `<button class="btn sm" data-pd="undo" title="Undo your last change (Ctrl+Z)">${TT().ic("undo")} Undo</button>` : ""}
      ${can("pd_plan") ? `<button class="btn sm${ed ? " pri" : ""}" data-pd="yedit" aria-pressed="${ed}">${ed ? "Done" : "Edit plan"}</button>` : ""}
      ${can("pd_plan") && S.hasTg ? `<details class="pd-more"><summary class="btn sm">More</summary><div class="pd-menu"><button data-pd="yfill">Fill empty yearly targets from the months</button></div></details>` : ""}</div>
      </div><div class="tw pd-ywrap pd-fhw"><table class="t pd-yp"><thead><tr><th class="pd-yp1">Project</th>${S.hasTg ? `<th class="n">Yearly target</th>` : ""}<th class="n">Planned</th><th class="n">Dispatched</th>${M.map(m => `<th class="n pd-ymh${m === curM ? " td" : ""}"><button class="linkb" data-pd="gomonth" data-v="${m}">${MON[mParts(m)[1]]} ${m.slice(2, 4)}</button></th>`).join("")}</tr></thead>
      <tbody>${body || `<tr><td colspan="${16}" class="pd-none">No projects match the search or filters.</td></tr>`}</tbody><tfoot>${totRow("Total", T, "pd-ytot")}</tfoot></table></div></div>`;
}
function openSplit(pid) {
  const fy = S.pfy || fyOf(mOf(now())), M = fyMonths(fy), j = proj(pid), tg = tgOf(pid, fy), curM = mOf(now()), cur = M.map(m => yReq(planFor(pid, m)));
  const def = M.map(m => m >= curM || fy > fyOf(curM));
  TT().openModal(`Split across months: ${j.code}, ${fyLab(fy)}`, `<div class="pd-form2"><label class="f">Yearly quantity<input id="ys-tot" inputmode="numeric" value="${tg ?? sum(cur) ?? ""}"></label><span></span><span></span></div>
    <div class="pd-ysm">${M.map((m, i) => `<label class="pd-pk"><input type="checkbox" data-ysm="${m}"${def[i] ? " checked" : ""}><b>${MON[mParts(m)[1]]} ${m.slice(2, 4)}</b><span class="sub">${cur[i] ? fmt(cur[i]) : "-"}</span></label>`).join("")}</div>
    <p class="sub" id="ys-prev"></p>${S.hasTg ? `<label class="chk"><input type="checkbox" id="ys-keep" checked> Save this as the yearly target</label>` : ""}`,
    `<button class="btn pri" data-pd="ysplitok" data-id="${pid}">Split</button><button class="btn ghost" data-pd="close">Cancel</button>`);
  ysPreview(pid);
}
function ysCalc(pid) {
  const fy = S.pfy || fyOf(mOf(now())), M = fyMonths(fy), T = num(($("#ys-tot") || {}).value), on = new Set($$("[data-ysm]").filter(c => c.checked).map(c => c.dataset.ysm));
  const keep = sum(M.filter(m => !on.has(m)).map(m => yReq(planFor(pid, m)))), rest = Math.max(0, T - keep), n = on.size, base = n ? Math.floor(rest / n) : 0, ex = n ? rest - base * n : 0;
  const out = {}; [...on].sort().forEach((m, i) => out[m] = base + (i < ex ? 1 : 0));
  return { T, keep, rest, n, out };
}
function ysPreview(pid) { const e = $("#ys-prev"); if (!e) return; const c = ysCalc(pid); e.innerHTML = c.n ? `${fmt(c.rest)} spread over ${c.n} month${c.n > 1 ? "s" : ""}: about ${fmt(Math.floor(c.rest / c.n))} each.${c.keep ? ` ${fmt(c.keep)} stays in the unticked months.` : ""}${c.keep > c.T ? " The unticked months already add up to more than the yearly quantity." : ""}` : "Tick at least one month."; }
document.addEventListener("input", e => { if (e.target && (e.target.id === "ys-tot" || (e.target.matches && e.target.matches("[data-ysm]")))) ysPreview(($('[data-pd="ysplitok"]') || { dataset: {} }).dataset.id); });
document.addEventListener("change", e => { if (e.target && e.target.matches && e.target.matches("[data-ysm]")) ysPreview(($('[data-pd="ysplitok"]') || { dataset: {} }).dataset.id); });
/* set one month's required quantity: makes the month plan if there is none */
async function setMonthQty(pid, m, v) {
  const p = planFor(pid, m);
  if (p) { if (num(p.required) === v) return; remember(`${proj(pid).code} ${mName(m)}`, [p]); if (p.original === null || p.original === undefined) p.original = v; p.required = v; clearTimeout(saveQ.get(p.id)); await savePlan(p); }
  else if (v > 0) { const t = todayD(m); await insertPlan({ project_id: pid, month: m, required: v, original: v, line: proj(pid).line || null, plan_type: t > 1 && t < 99 ? "Unplanned" : "Planned" }); }
}
/* refresh a yearly row's total while you keep typing in it */
function ySum(pid) {
  const tr = $(`tr[data-yrow="${pid}"]`), fy = S.pfy || fyOf(mOf(now())); if (!tr) return;
  const sumR = sum(fyMonths(fy).map(m => yReq(planFor(pid, m)))), tg = tgOf(pid, fy), gap = tg !== null ? sumR - tg : 0, c = tr.querySelector(".pd-ysum");
  if (c) c.innerHTML = `<b>${sumR ? fmt(sumR) : "-"}</b>${S.hasTg && tg !== null && gap ? `<small class="${gap < 0 ? "neg" : "over"}">${gap > 0 ? "+" : ""}${fmt(gap)}</small>` : ""}`;
}
async function saveTarget(pid, fy, v) {
  const k = pid + ":" + fy, was = S.targets.has(k) ? S.targets.get(k) : null;
  if (v === was) return;
  if (v === null) S.targets.delete(k); else S.targets.set(k, v);
  S.quiet = Date.now() + 4000;
  try { await api().pdSaveTarget({ project_id: pid, fy, target: v }); } catch (e) { if (was === null) S.targets.delete(k); else S.targets.set(k, was); toast("Not saved: " + pdErr(e)); throw e; }
}
/* Daily plan: one day's production and dispatch plan for every open project, grouped by line */
function vDayPlan() {
  const iso = S.pday || isoOf(now()), m = iso.slice(0, 8) + "01", d = +iso.slice(8, 10), isToday = iso === isoOf(now()), ed = can("pd_days");
  const A = filt(plansOf(m).map(p => ({ p, j: proj(p.project_id) }))).filter(x => counts(x.p) || (x.p.days[d] && (x.p.days[d].s || x.p.days[d].ps))).map(x => ({ ...x, c: calc(x.p), x: x.p.days[d] || {} }));
  const pq = r => r.c.psel.includes(d) ? r.c.pplan[d] || 0 : 0, dq = r => r.x.s ? r.c.plan[d] || 0 : 0;
  A.sort((a, b) => (pq(b) || dq(b) ? 1 : 0) - (pq(a) || dq(a) ? 1 : 0) || (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j));
  const lines = [...new Set(A.map(r => r.p.line || r.j.line || "No line"))].sort((a, b) => a === "No line" ? 1 : b === "No line" ? -1 : a.localeCompare(b));
  const lv = leaveName(m, d), wd = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dOf(iso).getDay()];
  const inp = (r, k) => { const K = PK[k], on = k === "pplan" ? r.c.psel.includes(d) : !!r.x.s, q = k === "pplan" ? r.c.pplan[d] : r.c.plan[d], fixed = k === "pplan" ? (!r.c.pauto && r.x.pf) : r.x.l, auto = k === "pplan" && r.c.pauto && on;
    return `<input class="pd-in pd-big pd-dpin${on ? " on" : ""}${fixed ? " fx" : ""}${auto ? " auto" : ""}" inputmode="numeric" data-dpq="${r.p.id}:${d}:${k}" value="${on ? q || 0 : ""}" placeholder="-" aria-label="${k === "pplan" ? "Production" : "Dispatch"} plan ${esc(r.j.code)}" title="${on ? (fixed ? "Fixed for this day" : auto ? "Follows the dispatch plan" : "Share of the month, split equally") : "Not planned this day"}"${ed ? "" : " disabled"}>`; };
  const row = r => { const left = Math.max(0, r.c.target - r.c.pplanned);
    return `<tr data-pdrow="${r.p.id}"${counts(r.p) ? "" : ' class="dim"'}><td><b>${esc(r.j.code)}</b>${cmBtn(r.p, d)}<div class="sub">${[r.p.priority, r.p.in_charge].filter(Boolean).map(esc).join(" · ") || "&nbsp;"}</div></td>
      <td class="n">${fmt(r.c.target)}<small class="pd-dpl">${left ? `${fmt(left)} to plan` : "all planned"}</small></td><td class="n">${inp(r, "pplan")}</td><td class="n">${inp(r, "plan")}</td>
      <td>${canBn() ? `<input class="pd-in pd-inv" data-pdt="${r.p.id}:${d}:b" value="${esc(r.x.b || "")}" placeholder="Bottleneck, if any" aria-label="Bottleneck ${esc(r.j.code)}">` : esc(r.x.b || "-")}</td></tr>`; };
  const body = lines.map(l => { const L = A.filter(r => (r.p.line || r.j.line || "No line") === l), tp = sum(L.map(pq)), td = sum(L.map(dq));
    return `<tr class="pd-dpsec"><th colspan="2">${esc(l)} <span class="sub">${L.filter(r => pq(r) || dq(r)).length} of ${L.length} planned</span></th><td class="n"><b>${fmt(tp)}</b></td><td class="n"><b>${fmt(td)}</b></td><td></td></tr>${L.map(row).join("")}`; }).join("");
  const TP = sum(A.map(pq)), TD = sum(A.map(dq));
  return `<div class="card pd-card"><div class="pd-stick"><div class="pd-tools"><div><h2 style="margin:0">Daily plan, ${wd} ${fmtD(iso)}</h2><p class="sub" style="margin:4px 0 0">${lv ? `${lv === "Leave" ? "Marked as leave" : esc(lv)}. ` : ""}Production ${fmt(TP)} · dispatch ${fmt(TD)} planned.</p></div><span class="grow"></span>
      <div class="pd-mon"><button class="btn sm icon" data-pd="dpprev" aria-label="Previous day">${TT().ic("chevl")}</button><input type="date" data-pdf="pday" value="${iso}" aria-label="Date"><button class="btn sm icon" data-pd="dpnext" aria-label="Next day">${TT().ic("chevr")}</button>${isToday ? "" : `<button class="btn sm" data-pd="dpnow">Today</button>`}</div>
      <button class="btn sm" data-pd="printfloor" data-v="${iso}">${TT().ic("print")} Print</button></div>
    <div class="pd-tools pd-tf">${fltBar(false)}${UNDO.length ? `<span class="grow"></span><button class="btn sm" data-pd="undo" title="Undo your last change (Ctrl+Z)">${TT().ic("undo")} Undo</button>` : ""}</div></div>
    ${A.length ? `<div class="tw pd-fhw"><table class="t pd-dt pd-dp"><thead><tr><th>Project</th><th class="n">Month required</th><th class="n">Production plan</th><th class="n">Dispatch plan</th><th>Bottleneck</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td><b>Total</b></td><td></td><td class="n"><b>${fmt(TP)}</b></td><td class="n"><b>${fmt(TD)}</b></td><td></td></tr></tfoot></table></div>`
      : `<div class="pd-none"><b>No open projects in ${mName(m)}</b><p class="sub">Add them in the monthly or yearly plan first.</p></div>`}</div>`;
}

/* Month plan */
function rowsFor(m) {
  const L = filt(plansOf(m).map(p => ({ p, j: proj(p.project_id) })));
  const so = { rating: (a, b) => byRating(a.j, b.j), priority: (a, b) => (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j), balance: (a, b) => calc(b.p).bal - calc(a.p).bal || byRating(a.j, b.j) }[S.sort] || ((a, b) => byRating(a.j, b.j));
  return L.sort(so);
}
/* rows grouped into rating bands (480W, 750W, 1.2KW, 3KW); the chosen sort applies inside each band */
function sections(R) {
  const G = new Map(); R.forEach(x => { const r = rangeOf(x.j); if (!G.has(r[0])) G.set(r[0], { r, rows: [] }); G.get(r[0]).rows.push(x); });
  return [...RANGES.map(r => r[0]), "rx"].filter(k => G.has(k)).map(k => G.get(k));
}
const secHidden = () => { try { return new Set(JSON.parse(ls.get("pd-secx") || "[]")); } catch (e) { return new Set(); } };
function secSpan(rows) {
  const W = rows.map(x => [watts(x.j.code), x.j.code]).filter(([w]) => w < 1e9).sort((a, b) => a[0] - b[0]);
  if (!W.length) return "";
  const wl = w => w >= 1000 ? +(w / 1000).toFixed(3) + "KW" : w + "W", lo = wl(W[0][0]), hi = wl(W[W.length - 1][0]);
  return lo === hi ? lo : `${lo} to ${hi}`;
}
const dayVal = (C, d, mode) => sum(C.map(([p, c]) => mode === "plan" ? (counts(p) ? c.plan[d] || 0 : 0) : mode === "pplan" ? (counts(p) ? c.pplan[d] || 0 : 0) : num((p.days[d] || {})[mode])));
function secInner(g, n, off, t, closed) {
  const C = g.rows.map(x => [x.p, calc(x.p)]), span = secSpan(g.rows);
  return `<th class="pd-pj"><button class="pd-secb" data-pd="sec" data-v="${g.r[0]}" aria-expanded="${!closed}" title="${closed ? "Show" : "Hide"} the ${g.rows.length} ${esc(g.r[1])} project${g.rows.length === 1 ? "" : "s"}${span ? ` (${esc(span)})` : ""}"><i class="pd-chev" aria-hidden="true"></i><b>${esc(g.r[1])}</b>${span ? `<small>${esc(span)}</small>` : ""}</button></th>
    <td class="n">${fmt(sum(C.filter(([p]) => counts(p)).map(([, c]) => c.target)))}</td><td></td><td class="n">${actK() ? fmt(sum(g.rows.map(x => actTot(x.p)))) : ""}</td>
    ${Array.from({ length: n }, (_, i) => { const d = i + 1, v = dayVal(C, d, S.mode); return `<td class="n pd-sv${off.includes(d) ? " off" : ""}${d === t ? " td" : ""}">${v ? fmt(v) : ""}</td>`; }).join("")}`;
}
function monthTotals(m) {
  const L = plansOf(m), C = L.map(p => [p, calc(p)]), O = C.filter(([p]) => counts(p));
  const req = sum(O.map(([, c]) => c.target)), prod = sum(C.map(([, c]) => c.prod)), disp = sum(C.map(([, c]) => c.disp));
  const bal = sum(O.map(([, c]) => c.bal)), wl = workLeft(m), B = L.filter(p => p.base);
  return { n: L.length, open: O.length, hold: L.filter(p => p.status === "On Hold").length, cancel: L.filter(p => p.status === "Cancelled").length, req, prod, disp, bal, wl, need: wl ? Math.ceil(bal / wl) : bal,
    planned: sum(O.map(([, c]) => c.planned)), pplanned: sum(O.map(([, c]) => c.pplanned)), due: sum(O.map(([, c]) => c.due)), pdue: sum(O.map(([, c]) => c.pdue)),
    prodDone: sum(C.map(([, c]) => c.prodDone)), dispDone: sum(C.map(([, c]) => c.dispDone)), baseAt: B.length ? B.map(p => p.base_at || "").sort().pop() : "", baseBy: B.length ? (B.find(p => p.base_by) || {}).base_by || "" : "" };
}
function kpis(m) {
  const k = monthTotals(m);
  const box = (l, v, s, cls, tip) => `<div class="kpi${cls ? " " + cls : ""}"${tip ? ` title="${esc(tip)}"` : ""}><b>${v}</b><span>${l}</span>${s ? `<small class="pd-ks">${s}</small>` : ""}</div>`;
  const pa = k.pdue ? Math.round(k.prodDone * 100 / k.pdue) : null, da = k.due ? Math.round(k.dispDone * 100 / k.due) : null;
  return `<div class="kpis pd-kpis">${box("Required", fmt(k.req), `${k.open} open projects`)}
    ${box("Dispatch planned", fmt(k.planned), k.req - k.planned > 0 ? `${fmt(k.req - k.planned)} not given days yet` : "All given days", k.req - k.planned > 0 ? "warn" : "")}
    ${box("Production planned", fmt(k.pplanned), k.req - k.pplanned > 0 ? `${fmt(k.req - k.pplanned)} not given days yet` : "All given days", k.req - k.pplanned > 0 ? "warn" : "", "Projects with no production days of their own follow their dispatch plan")}
    ${box("Produced", fmt(k.prod), `${pctTxt(k.prod, k.req)} of required${pa !== null ? ` · ${pa}% of plan to date` : ""}`, pa !== null && pa < 90 ? "warn" : "", "Plan to date: output on days that had a production plan, up to yesterday, against that plan")}
    ${box("Dispatched", fmt(k.disp), `${pctTxt(k.disp, k.req)} of required${da !== null ? ` · ${da}% of plan to date` : ""}`, da !== null && da < 90 ? "warn" : "", "Plan to date: dispatches on days that had a dispatch plan, up to yesterday, against that plan")}
    ${box("Balance", fmt(k.bal), `${k.wl} working days left`)}${box("Dispatch per day needed", fmt(k.need), k.hold || k.cancel ? `${k.hold} on hold, ${k.cancel} cancelled (not counted)` : "")}</div>`;
}
/* search box, filters and saved views */
function fltBar(sort) {
  const n = nFlt(), m = S.month, inc = [...new Set(plansOf(m).map(p => (p.in_charge || "").trim()).filter(Boolean))].sort();
  const cust = [...new Set(S.projects.map(j => (j.customer || "").trim()).filter(Boolean))].sort();
  const o = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? " selected" : ""}>${esc(l)}</option>`;
  const views = [["all", "All projects"], ["mine", "My projects (I am in charge)"], ["p0", "P0 only"], ...S.views.map(v => [v.id, v.name])];
  return `<div class="pd-fbar"><label class="pd-search">${TT().ic("search")}<input type="search" data-pdsearch value="${esc(S.q || "")}" placeholder="Search project, customer, in charge" aria-label="Search projects" autocomplete="off"></label>
    <details class="pd-more pd-flt"${S.fltOpen ? " open" : ""}><summary class="btn sm${n ? " on" : ""}">Filters &amp; views${n ? ` <span class="pd-fn">${n}</span>` : ""}</summary><div class="pd-menu pd-fmenu">
      <label class="f">Line<select data-pdf="line"><option value="">All lines</option>${LINES.map(l => o(l, l, S.line)).join("")}</select></label>
      <label class="f">Status<select data-pdf="stat"><option value="">Every status</option>${STATUS.map(l => o(l, l, S.stat)).join("")}</select></label>
      <label class="f">Priority<select data-pdf="pri"><option value="">Any priority</option>${PRI.map(l => o(l, l, S.pri)).join("")}${o("none", "No priority", S.pri)}</select></label>
      <label class="f">Customer<select data-pdf="cust"><option value="">Every customer</option>${cust.map(l => o(l, l, S.cust)).join("")}</select></label>
      <label class="f">In charge<select data-pdf="inc"><option value="">Anyone</option>${o("@me", "Me", S.inc)}${inc.map(l => o(l, l, S.inc)).join("")}</select></label>
      ${sort ? `<label class="f">Sort<select data-pdf="sort">${o("rating", "By rating", S.sort)}${o("priority", "By priority", S.sort)}${o("balance", "By balance", S.sort)}</select></label>` : ""}
      <label class="f pd-fv">Saved views<select class="pd-views" data-pdf="view"><option value="">Pick a view</option>${views.map(([v, l]) => o(v, l, "")).join("")}${S.hasViews ? `<option value="__save">Save current view...</option>${S.views.length ? `<option value="__manage">Manage views...</option>` : ""}` : ""}</select></label>
      ${n || S.q ? `<button class="btn sm ghost" data-pd="fclear">Clear filters</button>` : ""}</div></details></div>`;
}
function moreMenu() {
  const it = [];
  if (can("pd_plan")) it.push(`<button data-pd="add">Add project</button><button data-pd="copy">Copy last month</button><button data-pd="paste">Paste from Excel</button><button data-pd="freeze">Freeze plan as baseline</button>`);
  it.push(`<button data-pd="dense" aria-pressed="${S.dense}">${S.dense ? "Comfortable rows" : "Compact rows"}</button><button data-pd="printfloor">${TT().ic("print")} Print floor plan</button><button data-pd="hist">${TT().ic("hist")} Change history</button>`);
  if (can("pd_export")) it.push(`<button data-pd="xlsx">${TT().ic("dl")} Download report</button>`);
  return `<details class="pd-more"><summary class="btn sm">More</summary><div class="pd-menu">${it.join("")}</div></details>`;
}
const MODES = [["pplan", "Production plan"], ["plan", "Dispatch plan"], ["ap", "Produced"], ["ad", "Dispatched"]];
function vPlan() {
  const m = S.month, n = dim(m), off = offOf(m), t = todayD(m), R = rowsFor(m), k = monthTotals(m);
  const tools = `<div class="pd-tools"><div class="seg pd-modes">${MODES.map(([v, l]) => `<button class="${S.mode === v ? "on" : ""}" data-pd="mode" data-v="${v}">${l}</button>`).join("")}</div>
    ${fltBar(true)}<span class="grow"></span>
    ${UNDO.length ? `<button class="btn sm" data-pd="undo" title="Undo your last change (Ctrl+Z)">${TT().ic("undo")} Undo</button>` : ""}
    ${canEdit() ? `<button class="btn sm${S.edit ? " pri" : ""} pd-editbtn" data-pd="editmode" aria-pressed="${!!S.edit}">${S.edit ? "Done" : isPlan(S.mode) ? "Edit days" : "Enter quantities"}</button>` : ""}
    ${moreMenu()}</div>`;
  const touch = matchMedia("(pointer: coarse)").matches, pm = isPlan(S.mode);
  const hint = !S.edit ? (S.mode === "pplan" ? (touch ? "Striped boxes follow the dispatch plan." : "Production plan: when production runs ahead of dispatch. A project with no production days of its own follows its dispatch plan (striped).") : "")
    : touch ? `Tap boxes to select. Hold and slide for a block. Then use the bar below.${pm ? " Tap a date for leave." : ""}`
    : `Click boxes one by one, or drag across a block; both add to the selection (click again to remove). Then type a number and press Enter, press Delete to clear${pm ? ", or Space to pick the days (quantity split equally). Click a date to change leave" : ""}. Esc unselects.`;
  const base = k.baseAt ? `<span class="pd-basechip" title="Reports compare actuals with this frozen plan">Baseline frozen ${fmtD(k.baseAt.slice(0, 10)).slice(0, -5)}${k.baseBy ? " by " + esc(k.baseBy) : ""}</span>` : "";
  if (!R.length) return kpis(m) + `<div class="card">${tools}<div class="pd-none"><b>${plansOf(m).length ? "Nothing matches the search or filters" : "No projects planned for " + mName(m)}</b><p class="sub">${plansOf(m).length ? `<button class="linkb" data-pd="fclear">Clear the search and filters</button>` : can("pd_plan") ? "Add projects one by one, paste the month's plan from Excel, or copy last month's projects." : "The planner has not added projects for this month yet."}</p></div></div>`;
  const ed = edDays();
  const dh = d => { const lv = off.includes(d); return `<th class="pd-d${lv ? " off" : ""}${d === t ? " td" : ""}${ed ? "" : " ro"}" data-pdday="${d}" title="${esc(dateOf(m, d))}${lv ? " · " + esc(leaveName(m, d)) : ""}${ed ? (lv ? ". Click to make it a working day" : ". Click to mark as leave") : ""}"><span>${d}</span><small>${DOW[dow(m, d)]}</small></th>`; };
  const pr = S.mode === "pplan" || S.mode === "ap";
  const head = actK() ? `<tr><th class="pd-pj">Project</th><th class="n">Total</th><th class="n" title="Days with ${S.mode === "ap" ? "production" : "a dispatch"} entered">Days</th><th class="n" title="Total ${S.mode === "ap" ? "produced" : "dispatched"} so far this month">${S.mode === "ap" ? "Produced" : "Dispatched"}</th>${Array.from({ length: n }, (_, i) => dh(i + 1)).join("")}</tr>`
    : `<tr><th class="pd-pj">Project</th><th class="n">Total</th><th class="n" title="${pr ? "Production" : "Dispatch"} days picked">Days</th><th class="n" title="${pr ? "Production" : "Dispatch"} per day: total split across the picked days">Per day</th>${Array.from({ length: n }, (_, i) => dh(i + 1)).join("")}</tr>`;
  const hid = secHidden(), SG = sections(R);
  const body = SG.map(g => { const cl = hid.has(g.r[0]); return `<tr class="pd-sec${cl ? " closed" : ""}" data-sec="${g.r[0]}">${secInner(g, n, off, t, cl)}</tr>` + (cl ? "" : g.rows.map(x => rowHtml(x.p, x.j, n, off, t)).join("")); }).join("");
  return kpis(m) + `<div class="card pd-card${S.edit ? " editing" : ""}${S.dense ? " pd-dense" : ""}"><div class="pd-stick">${tools}${base ? `<div class="pd-baserow">${base}</div>` : ""}</div><div class="pd-wrap" tabindex="-1" data-mode="${S.mode}"${S.edit ? ' data-edit="1"' : ""}><table class="pd-g"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${footRow(R, m, n, off, t)}</tfoot></table></div>
    <div class="pd-legend">${actK() ? `<span><i class="lg st-met"></i>Met the plan</span><span><i class="lg st-short"></i>Less than planned</span><span><i class="lg st-miss"></i>Missed (nothing entered)</span><span><i class="lg st-extra"></i>${S.mode === "ap" ? "Produced" : "Dispatched"} without a plan</span><span><i class="lg st-due"></i>Planned, still to come</span><span><i class="lg off"></i>Leave</span><span><i class="lg bn"></i>Bottleneck</span>`
      : `<span><i class="lg sel"></i>${S.mode === "pplan" ? "Production" : "Dispatch"} day</span>${S.mode === "pplan" ? `<span><i class="lg sel auto"></i>Follows dispatch plan</span>` : ""}<span><i class="lg lk"></i>Fixed number</span><span><i class="lg off"></i>Leave</span><span><i class="lg bn"></i>Bottleneck</span><span><i class="dotk short"></i>Days short of required</span>`}</div></div>${bnList(m, R, t)}`;
}
function bnList(m, R, t) {
  const B = []; R.forEach(({ p, j }) => Object.entries(p.days || {}).forEach(([d, x]) => { if (x && x.b) B.push({ d: +d, p, j, b: x.b }); }));
  const crit = R.filter(({ p }) => counts(p) && (p.critical || p.material));
  if (!B.length && !crit.length) return "";
  B.sort((a, b) => a.d - b.d || byRating(a.j, b.j));
  return `<div class="card pd-bncard"><h2>Bottlenecks and critical points</h2>
    ${B.length ? `<div class="pd-bns">${B.map(x => `<button class="pd-bnrow${x.d < t ? " past" : ""}" data-pd="edit" data-id="${x.p.id}"><span class="pd-bnd">${x.d} ${MON[mParts(m)[1]]}<small>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow(m, x.d)]}</small></span><b>${esc(x.j.code)}</b><span>${esc(x.b)}</span></button>`).join("")}</div>` : `<p class="sub">No day-wise bottlenecks. Add them from a project's window.</p>`}
    ${crit.length ? `<div class="tw" style="margin-top:14px"><table class="t"><thead><tr><th>Project</th><th>Critical points to track</th><th>Material status</th><th>In charge</th></tr></thead><tbody>${crit.map(({ p, j }) => `<tr class="click" data-pd="edit" data-id="${p.id}"><td><b>${esc(j.code)}</b></td><td>${esc(p.critical || "-")}</td><td>${esc(p.material || "-")}</td><td>${esc(p.in_charge || "-")}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>`;
}
/* what is still left for the month: to plan (not yet given days), to produce, to dispatch */
const remOf = (p, c) => counts(p) ? { pl: S.mode === "pplan" ? c.ptoPlan : c.dtoPlan, pr: Math.max(0, c.target - c.prod), di: c.bal } : null;
function remInner(p, c, k) {
  const r = remOf(p, c); if (!r) return ""; k = k || "pl pr di";
  const v = (l, n, t) => `<span class="rv${n ? "" : " ok"}" title="${t}"><i>${l}</i> <b>${fmt(n)}</b></span>`;
  return (k.includes("pl") ? v("To plan", r.pl, S.mode === "pplan" ? "Still to produce and not planned from today on" : "Still to dispatch and not planned from today on") : "") + (k.includes("pr") ? v("To produce", r.pr, "Required minus produced") : "") + (k.includes("di") ? v("To dispatch", r.di, "Required minus dispatched") : "");
}
const remHtml = (p, c, k) => counts(p) ? `<span class="pd-rem" data-pds="rem" data-k="${k}">${remInner(p, c, k)}</span>` : "";
/* picked days that add up to less (or more) than the month's requirement */
const plannedNow = c => S.mode === "pplan" ? c.pplanned : c.planned;
const selNow = c => S.mode === "pplan" || S.mode === "ap" ? c.psel : c.sel;
const gapOf = (p, c) => isPlan(S.mode) && counts(p) && (S.mode === "pplan" ? c.psel : c.sel).length ? plannedNow(c) - c.target : 0;
const gapMsg = (p, c) => { const g = gapOf(p, c); return g ? `${S.mode === "pplan" ? "Production" : "Dispatch"} days add up to ${fmt(plannedNow(c))} against ${fmt(c.target)} required: ${g < 0 ? fmt(-g) + " short" : fmt(g) + " over"}` : ""; };
const shortCls = (p, c) => { const g = gapOf(p, c); return g < 0 ? " pd-short" : g > 0 ? " pd-over" : ""; };
const shortTip = (p, c) => gapOf(p, c) ? ` title="${gapMsg(p, c)}"` : "";
const shortTag = (p, c) => { const g = gapOf(p, c); return g ? `<small class="pd-gap">${g < 0 ? "" : "+"}${fmt(g)}</small>` : ""; };
/* comments on a plan: count badge */
let CMX = { list: null, map: new Map() };
const cmOf = id => { if (CMX.list !== S.comments) { CMX = { list: S.comments, map: new Map() }; S.comments.forEach(c => { if (!CMX.map.has(c.plan_id)) CMX.map.set(c.plan_id, []); CMX.map.get(c.plan_id).push(c); }); } return CMX.map.get(id) || []; };
const cmBadge = (p, d) => { const n = cmOf(p.id).filter(c => d === undefined || c.day === d).length; return n ? `<span class="pd-cmn" title="${n} comment${n > 1 ? "s" : ""}">${TT().ic("chat")}${n}</span>` : ""; };
function rowHtml(p, j, n, off, t) {
  const c = calc(p), on = counts(p), days = p.days || {}, mode = S.mode, K = PK[mode], PS = new Set(c.psel), auto = mode === "pplan" && c.pauto;
  const cell = d => {
    const x = days[d] || {}, lv = off.includes(d), cls = ["pd-c"];
    if (lv) cls.push("off"); if (d === t) cls.push("td");
    if (x.b) cls.push("bn");
    const tip = x.b ? ` title="Bottleneck: ${esc(x.b)}"` : "";
    if (isPlan(mode)) {
      const on1 = mode === "pplan" ? PS.has(d) : !!x.s, q = mode === "pplan" ? c.pplan[d] : c.plan[d];
      if (on1) { cls.push("sel"); if (!auto && x[K.l]) cls.push("lk"); if (lv) cls.push("ot"); if (auto) cls.push("auto"); }
      if (!edDays()) cls.push("ro");
      return `<td class="${cls.join(" ")}"${edDays() ? ` data-pdc="${p.id}:${d}"` : ""}${tip}>${on1 ? fmt(q) : ""}</td>`;
    }
    const v = x[mode], ph = mode === "ap" ? (PS.has(d) ? c.pplan[d] : "") : (x.s ? c.plan[d] : "");
    /* colour by outcome: met the plan, short, missed (day gone, nothing entered), done without a plan, or planned ahead */
    const has = v !== undefined && v !== null && v !== "", av = num(v), pq = ph === "" ? 0 : num(ph), gone = d < t || (d === t && has);
    if (on && pq) cls.push(has ? (av >= pq ? "st-met" : "st-short") : gone ? "st-miss" : "st-due");
    else if (has && av > 0) cls.push("st-extra");
    const stTxt = on && pq ? (has ? `${fmt(av)} of ${fmt(pq)} planned` : gone ? `Nothing entered, ${fmt(pq)} was planned` : `${fmt(pq)} planned`) : has && av ? `${fmt(av)}, not planned for this day` : "";
    const it = ` title="${esc([stTxt, mode === "ad" && x.inv ? x.inv : "", x.b ? "Bottleneck: " + x.b : ""].filter(Boolean).join(" · "))}"`;
    const inner = v === undefined || v === null || v === "" ? (ph === "" ? "" : `<small class="pd-ph">${fmt(ph)}</small>`) : fmt(v);
    return edQty() ? `<td class="${cls.join(" ")}" data-pdc="${p.id}:${d}"${it}>${inner}</td>` : `<td class="${cls.join(" ")} ro"${it}>${inner}</td>`;
  };
  const st = p.status !== "Open" ? `<span class="tag pd-st ${p.status === "On Hold" ? "hold" : p.status === "Cancelled" ? "can" : "cls"}">${esc(p.status)}</span>` : "";
  const ln = p.line || j.line || "", sl = selNow(c), per = S.mode === "pplan" || S.mode === "ap" ? c.pperDay : c.perDay;
  return `<tr class="pd-r${on ? "" : " dim"}" data-pdrow="${p.id}"><th class="pd-pj"><button class="pd-name" data-pd="edit" data-id="${p.id}" title="Open ${esc(j.code)}"><span class="pd-nm1">${p.priority ? `<span class="pd-pri ${esc(p.priority)}">${esc(p.priority)}</span>` : ""}<b title="${esc(j.name || j.code || "")}">${esc(j.code || "?")}</b>${st}${ln ? `<span class="pd-ln">${esc(ln)}</span>` : ""}${cmBadge(p)}</span>${remHtml(p, c, { pplan: "pl", plan: "pl", ap: "pr", ad: "di" }[S.mode] || "pl")}</button></th>
    <td class="n${shortCls(p, c)}" data-pds="target"${shortTip(p, c)}>${fmt(c.target)}${shortTag(p, c)}${num(p.pending) ? `<small class="pd-pend" title="Includes ${fmt(p.pending)} pending from last month">+${fmt(p.pending)}</small>` : ""}</td>${actK() ? `<td class="n" data-pds="days">${actDays(p) || "-"}</td><td class="n" data-pds="per"><b>${actTot(p) ? fmt(actTot(p)) : "-"}</b></td>` : `<td class="n${auto ? " pd-auto" : ""}" data-pds="days"${auto ? ' title="Follows the dispatch plan"' : ""}>${sl.length || "-"}</td><td class="n${auto ? " pd-auto" : ""}" data-pds="per">${sl.length ? fmt(per) : "-"}</td>`}
    ${Array.from({ length: n }, (_, i) => cell(i + 1)).join("")}</tr>`;
}
function footRow(R, m, n, off, t) {
  const C = R.map(x => [x.p, calc(x.p)]);
  const lab = { plan: "Dispatch planned per day", pplan: "Production planned per day", ap: "Produced per day", ad: "Dispatched per day" }[S.mode];
  return `<tr><th class="pd-pj">${lab}</th><td class="n">${fmt(sum(C.filter(([p]) => counts(p)).map(([, c]) => c.target)))}</td><td></td><td class="n">${actK() ? fmt(sum(R.map(x => actTot(x.p)))) : ""}</td>
    ${Array.from({ length: n }, (_, i) => { const d = i + 1, v = dayVal(C, d, S.mode), P = isPlan(S.mode) ? 0 : dayVal(C, d, S.mode === "ap" ? "pplan" : "plan"); return `<td class="n pd-ft${off.includes(d) ? " off" : ""}${d === t ? " td" : ""}${!isPlan(S.mode) && v && P && v < P ? " short" : ""}" data-pdft="${d}" title="${isPlan(S.mode) ? "" : "Plan " + fmt(P)}">${v ? fmt(v) : ""}</td>`; }).join("")}
</tr>`;
}
/* Produced / Dispatched views: days with an entry and the total so far, in place of the plan's days and per day */
const actK = () => S.mode === "ap" || S.mode === "ad" ? S.mode : "";
const actDays = p => Object.values(p.days || {}).filter(x => x && num(x[S.mode]) > 0).length;
const actTot = p => sum(Object.values(p.days || {}).map(x => x && x[S.mode]));
/* redraw one row, its band's totals, the footer and the boxes, without redrawing the page (keeps scroll and selection) */
function patchRow(p) {
  const tr = $(`tr[data-pdrow="${p.id}"]`); if (!tr) return;
  const m = S.month, n = dim(m), off = offOf(m), t = todayD(m), R = rowsFor(m);
  const tmp = document.createElement("tbody"); tmp.innerHTML = rowHtml(p, proj(p.project_id), n, off, t); tr.replaceWith(tmp.firstElementChild);
  const hid = secHidden(); sections(R).forEach(g => { const s = $(`tr.pd-sec[data-sec="${g.r[0]}"]`); if (s) s.innerHTML = secInner(g, n, off, t, hid.has(g.r[0])); });
  const tf = $(".pd-g tfoot"); if (tf) tf.innerHTML = footRow(R, m, n, off, t);
  const k = $(".pd-kpis"); if (k) k.innerHTML = kpis(m).replace(/^<div class="kpis pd-kpis">/, "").replace(/<\/div>$/, "");
  if (SEL.cells.size) selPaint();
}
const paintCells = patchRow;

/* Daily entry */
/* Finished goods in the plant: opening stock + produced - dispatched, oldest units first out (FIFO) */
const FGC = new Map();
function fgOf(pid, upto) {
  const key = pid + "|" + upto; if (FGC.has(key)) return FGC.get(key);
  const j = proj(pid), ev = []; let out = 0, first = "";
  S.plans.forEach(p => { if (p.project_id !== pid) return; if (!first || p.month < first) first = p.month;
    Object.entries(p.days || {}).forEach(([d, x]) => { if (!x) return; const iso = dateOf(p.month, +d); if (iso > upto) return; if (num(x.ap)) ev.push([iso, num(x.ap)]); out += num(x.ad); }); });
  ev.sort((a, b) => a[0].localeCompare(b[0]));
  const op = num(j.opening_fg); if (op) ev.unshift([first || upto, op]);
  const made = sum(ev.map(e => e[1])); let rem = out, oldest = "";
  for (const [iso, q] of ev) { if (rem >= q) { rem -= q; continue; } oldest = iso; break; }
  const qty = made - out, r = { qty, oldest: qty > 0 ? oldest : "", age: qty > 0 && oldest ? Math.max(0, Math.round((dOf(upto) - dOf(oldest)) / 864e5)) : 0 };
  FGC.set(key, r); return r;
}
function nextDisp(pid, from) {
  for (let k = 0; k < 62; k++) { const iso = addD(from, k), p = planFor(pid, iso.slice(0, 8) + "01"); if (!p || !counts(p)) continue; const d = +iso.slice(8, 10), x = p.days[d]; if (x && x.s) { const q = calc(p).plan[d] || 0; if (q) return [iso, q]; } }
  return null;
}
function fgRows(upto, L) {
  const ids = L ? new Set(L.map(x => x.j.id)) : null;
  return S.projects.filter(j => !ids || ids.has(j.id)).map(j => ({ j, ...fgOf(j.id, upto) })).filter(r => r.qty).sort((a, b) => b.age - a.age || b.qty - a.qty);
}
function fgCard(upto, isToday, L) {
  const F = fgRows(upto, L); if (!F.length) return `<div class="card"><h2>Finished goods in the plant</h2><p class="sub">No finished goods waiting${isToday ? "" : " on that day"}.</p></div>`;
  const tot = sum(F.filter(r => r.qty > 0).map(r => r.qty)), old = F.filter(r => r.age > 7).length;
  return `<div class="card"><h2>Finished goods in the plant <span class="sub">${fmt(tot)} units${old ? ` · ${old} waiting over 7 days` : ""}</span></h2><div class="tw"><table class="t pd-fgt"><thead><tr><th>Project</th><th class="n">FG stock</th><th class="n">Oldest unit</th><th>Next dispatch planned</th></tr></thead><tbody>
    ${F.map(r => { const nd = r.qty > 0 ? nextDisp(r.j.id, upto) : null; return `<tr><td><b>${esc(r.j.code)}</b>${r.j.customer ? `<div class="sub">${esc(r.j.customer)}</div>` : ""}</td><td class="n">${r.qty < 0 ? `<span class="pd-neg" title="Dispatched more than produced. Enter the opening stock on the Projects page.">${fmt(r.qty)}</span>` : `<b>${fmt(r.qty)}</b>`}</td>
      <td class="n">${r.qty > 0 ? `<span class="${r.age > 7 ? "pd-neg" : ""}">${r.age ? r.age + " day" + (r.age > 1 ? "s" : "") : "Today"}</span>` : "-"}</td><td>${nd ? `${fmtD(nd[0]).slice(0, -5)} · ${fmt(nd[1])}` : r.qty > 0 ? `<span class="sub">None planned</span>` : "-"}</td></tr>`; }).join("")}</tbody></table></div></div>`;
}
/* plan vs actual over a run of days (elapsed days only: before today, or today once numbers are in) */
function attOver(from, to, L) {
  const ids = L ? new Set(L.map(x => x.p.id)) : null, t = isoOf(now()); let pp = 0, ap = 0, dp = 0, ad = 0;
  for (let x = from; x <= to; x = addD(x, 1)) { const m = x.slice(0, 8) + "01", d = +x.slice(8, 10);
    const P = plansOf(m).filter(p => !ids || ids.has(p.id)), has = P.some(p => p.days[d] && (p.days[d].ap !== undefined || p.days[d].ad !== undefined));
    if (x > t || (x === t && !has)) continue;
    P.forEach(p => { const c = calc(p), y = p.days[d] || {}; if (!counts(p)) return; const a = c.pplan[d] || 0, b = c.plan[d] || 0; pp += a; dp += b; if (a) ap += num(y.ap); if (b) ad += num(y.ad); }); }
  return { pp, ap, dp, ad };
}
const cmBtn = (p, d) => { const n = cmOf(p.id).filter(c => c.day === d || d === undefined).length; return S.hasCm ? `<button class="btn sm ghost pd-cmb" data-pd="cm" data-id="${p.id}"${d !== undefined ? ` data-d="${d}"` : ""} title="Comments" aria-label="Comments on ${esc(proj(p.project_id).code)}">${TT().ic("chat")}${n ? `<span>${n}</span>` : ""}</button>` : ""; };
/* Today: what is planned, produced and dispatched today, and what is blocking it */
function vToday() {
  const iso = S.tday || isoOf(now()), m = iso.slice(0, 8) + "01", d = +iso.slice(8, 10), isToday = iso === isoOf(now());
  const A = filt(plansOf(m).map(p => ({ p, j: proj(p.project_id) }))).map(r => ({ ...r, c: calc(r.p), x: r.p.days[d] || {} }));
  const L = A.filter(r => (counts(r.p) && (r.x.s || r.c.psel.includes(d))) || num(r.x.ap) || num(r.x.ad) || r.x.b).sort((a, b) => (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j));
  const pq = r => counts(r.p) ? r.c.pplan[d] || 0 : 0, dq = r => counts(r.p) && r.x.s ? r.c.plan[d] || 0 : 0;
  const pp = sum(L.map(pq)), pl = sum(L.map(dq)), ap = sum(L.map(r => num(r.x.ap))), ad = sum(L.map(r => num(r.x.ad)));
  const lv = leaveName(m, d), dd = dOf(iso), wk = addD(iso, -((dd.getDay() + 6) % 7)), W = attOver(wk, iso, A);
  const ahead = []; for (let k = 0; k <= 7; k++) { const di = addD(iso, k), mm = di.slice(0, 8) + "01", d2 = +di.slice(8, 10);
    filt(plansOf(mm).map(p => ({ p, j: proj(p.project_id) }))).forEach(({ p, j }) => { const x = p.days[d2]; if (x && x.b) ahead.push({ di, k, p, j, b: x.b, q: counts(p) ? calc(p).pplan[d2] || 0 : 0 }); }); }
  ahead.sort((a, b) => a.di.localeCompare(b.di) || byRating(a.j, b.j));
  const wd = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dd.getDay()];
  const gap = (a, b, has) => b && has ? `<span class="${a - b < 0 ? "pd-neg" : "pd-pos"}">${a - b > 0 ? "+" : ""}${fmt(a - b)}</span>` : "-";
  const rows = L.map(r => { const p1 = pq(r), d1 = dq(r), last = cmOf(r.p.id).filter(c => c.day === d).slice(-1)[0];
    return `<tr class="click" data-pd="edit" data-id="${r.p.id}"><td><b>${esc(r.j.code)}</b>${cmBtn(r.p, d)}<div class="sub">${[r.p.priority, r.p.line || r.j.line, r.p.in_charge].filter(Boolean).map(esc).join(" · ") || "&nbsp;"}</div>${remHtml(r.p, r.c, "pr di")}</td>
      <td class="n">${p1 ? fmt(p1) : "-"}</td><td class="n">${r.x.ap !== undefined ? fmt(r.x.ap) : "-"}</td><td class="n">${gap(num(r.x.ap), p1, r.x.ap !== undefined)}</td>
      <td class="n">${d1 ? fmt(d1) : "-"}</td><td class="n">${r.x.ad !== undefined ? fmt(r.x.ad) : "-"}</td><td class="n">${gap(num(r.x.ad), d1, r.x.ad !== undefined)}</td>
      <td>${r.x.b ? `<span class="pd-bnx">${esc(r.x.b)}</span>` : ""}${r.p.critical ? `<div class="sub">${esc(r.p.critical)}</div>` : ""}${last ? `<div class="pd-lastcm">${esc(last.by_name || "")}: ${esc(last.body)}</div>` : ""}${!r.x.b && !r.p.critical && !last ? "-" : ""}</td></tr>`; }).join("");
  const F = fgRows(isToday ? isoOf(now()) : iso, A), fgT = sum(F.filter(r => r.qty > 0).map(r => r.qty)), fgOld = Math.max(0, ...F.map(r => r.age));
  return `<div class="pd-tday">
    <div class="pd-tools"><div><h2 style="margin:0">${isToday ? "Today, " : ""}${wd} ${fmtD(iso)}</h2><p class="sub" style="margin:4px 0 0">${lv ? `${lv === "Leave" ? "Marked as leave" : esc(lv)}. ` : ""}${L.length} project${L.length === 1 ? "" : "s"} on the floor${isToday ? "" : " that day"}.</p></div><span class="grow"></span>
      <div class="pd-mon"><button class="btn sm icon" data-pd="tprev" aria-label="Previous day">${TT().ic("chevl")}</button><input type="date" data-pdf="tday" value="${iso}" aria-label="Date"><button class="btn sm icon" data-pd="tnext" aria-label="Next day">${TT().ic("chevr")}</button>${isToday ? "" : `<button class="btn sm" data-pd="tnow">Today</button>`}</div>
      <button class="btn sm" data-pd="share" data-v="${iso}">${TT().ic("share")} Share day report</button><button class="btn sm" data-pd="printfloor" data-v="${iso}">${TT().ic("print")} Print</button></div>
    <div class="pd-tools pd-tf">${fltBar(false)}</div>
    <div class="pd-rsum pd-tsum"><div><span>Production plan</span><b>${fmt(pp)}</b></div><div><span>Produced</span><b>${fmt(ap)}</b><small>${pctTxt(ap, pp)} of plan</small></div>
      <div><span>Dispatch plan</span><b>${fmt(pl)}</b></div><div><span>Dispatched</span><b>${fmt(ad)}</b><small>${pctTxt(ad, pl)} of plan</small></div>
      <div title="Monday to ${wd}, days already done"><span>This week vs plan</span><b>${pctTxt(W.ap, W.pp)} <i class="pd-sl">/</i> ${pctTxt(W.ad, W.dp)}</b><small>produced / dispatched</small></div>
      <div><span>Bottlenecks</span><b class="${L.some(r => r.x.b) ? "pd-neg" : ""}">${L.filter(r => r.x.b).length}</b></div>
      <div><span>FG in plant</span><b>${fmt(fgT)}</b><small>${fgOld ? `oldest ${fgOld} day${fgOld > 1 ? "s" : ""}` : "nothing waiting"}</small></div></div>
    <div class="card"><h2>Production${isToday ? " today" : ""}</h2>${L.length ? `<div class="tw"><table class="t pd-tt"><thead><tr><th>Project</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">vs plan</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th class="n">vs plan</th><th>Bottleneck / critical points / comments</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td><b>Total</b></td><td class="n"><b>${fmt(pp)}</b></td><td class="n"><b>${fmt(ap)}</b></td><td class="n">${gap(ap, pp, L.some(r => r.x.ap !== undefined))}</td><td class="n"><b>${fmt(pl)}</b></td><td class="n"><b>${fmt(ad)}</b></td><td class="n">${gap(ad, pl, L.some(r => r.x.ad !== undefined))}</td><td></td></tr></tfoot></table></div>`
      : `<div class="pd-none"><b>Nothing planned${isToday ? " for today" : ""}</b><p class="sub">${lv ? "It is a leave day." : S.q || nFlt() ? "Nothing matches the search or filters." : "No production or dispatch days are picked for this date in Month plan."}</p></div>`}
      </div>
    <div class="card"><h2>Bottlenecks, today and the next 7 days</h2>${ahead.length ? `<div class="pd-bns">${ahead.map(x => `<button class="pd-bnrow${x.k === 0 ? " now" : ""}" data-pd="edit" data-id="${x.p.id}"><span class="pd-bnd">${x.k === 0 ? (isToday ? "Today" : fmtD(x.di).slice(0, -5)) : x.k === 1 && isToday ? "Tomorrow" : fmtD(x.di).slice(0, -5)}<small>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.di).getDay()]}${x.q ? ` · plan ${fmt(x.q)}` : ""}</small></span><b>${esc(x.j.code)}</b><span>${esc(x.b)}</span></button>`).join("")}</div>` : `<p class="sub">No bottlenecks logged for this week.</p>`}</div>
    ${fgCard(isToday ? isoOf(now()) : iso, isToday, A)}
  </div>`;
}
/* Dashboard: the month at a glance, progress by rating range, what needs attention and the year, then today */
function vDash() {
  const m = mOf(now()), k = monthTotals(m), O = plansOf(m).filter(counts).map(p => ({ p, j: proj(p.project_id), c: calc(p) }));
  const G = new Map(); O.forEach(x => { const r = rangeOf(x.j); if (!G.has(r[0])) G.set(r[0], { r, req: 0, prod: 0, disp: 0, n: 0 }); const g = G.get(r[0]); g.req += x.c.target; g.prod += x.c.prod; g.disp += x.c.disp; g.n++; });
  const RG = [...RANGES.map(r => r[0]), "rx"].filter(x => G.has(x)).map(x => G.get(x));
  const bar = (a, b, req) => { const w = v => Math.min(100, req ? v * 100 / req : 0); return `<div class="pd-rbar" title="Produced ${fmt(a)}, dispatched ${fmt(b)} of ${fmt(req)} required"><i class="pr" style="width:${w(a)}%"></i><i class="di" style="width:${w(b)}%"></i></div>`; };
  const late = O.filter(x => x.c.behind > 0 || x.c.pbehind > 0).sort((a, b) => (b.c.behind + b.c.pbehind) - (a.c.behind + a.c.pbehind));
  const fy = fyOf(m), FM = fyMonths(fy), FP = S.plans.filter(p => FM.includes(p.month)), fPlan = sum(FP.map(yReq)), fDisp = sum(FP.map(p => calc(p).disp)), fProd = sum(FP.map(p => calc(p).prod));
  const fTg = sum([...S.targets].filter(([kk]) => kk.endsWith(":" + fy)).map(([, v]) => v)), mDone = FM.filter(x => x < m).length;
  const B = alertItems(), missed = B.filter(a => a.g === "missed").length, fgOld = B.filter(a => a.g === "fg").length;
  /* the opening line and four numbers, the same way the task tracker's dashboard opens */
  const n2w = n => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] || String(n);
  const nl = late.length, pj = n => n === 1 ? "project is" : "projects are", pl = n => n === 1 ? "plan was" : "plans were";
  const line = nl && missed ? `${n2w(nl)} ${pj(nl)} behind plan and ${n2w(missed).toLowerCase()} ${pl(missed)} missed yesterday.`
    : nl ? `${n2w(nl)} ${pj(nl)} behind plan. Start there.` : missed ? `Nothing is behind plan. ${n2w(missed)} ${pl(missed)} missed yesterday.`
    : k.bal > 0 ? `Everything is on plan. ${fmt(k.bal)} left to dispatch this month.` : k.open ? "All clear. This month is fully dispatched." : "Nothing is planned this month yet.";
  const gp = can("pd_view_plan") ? ` data-pd="gomonth" data-v="${m}"` : " disabled";
  const st = [["Behind plan", nl, nl ? "var(--od)" : ""], ["Missed yesterday", missed, missed ? "var(--soon)" : ""], ["Left to dispatch", k.bal, ""], ["A day needed", k.need, ""]];
  return `<section class="tz-head pd-hero"><h2>${esc(line)}</h2><div class="tz-stats">${st.map(([l, n, c]) => `<button${gp}><b${c ? ` style="color:${c}"` : ""}>${fmt(n)}</b><span>${l}</span></button>`).join("")}</div></section>
    <div class="pd-dash"><div class="pd-dhead"><h2>${mName(m)} at a glance</h2>${can("pd_view_plan") ? `<button class="linkb" data-pd="gomonth" data-v="${m}">Open the monthly plan</button>` : ""}</div>
    ${kpis(m)}
    ${(() => { const C = periodCharts(rangeData(m, dateOf(m, dim(m)))); return chartRow(C, ["cum", "req"], 1); })()}
    <div class="pd-dgrid">
      <div class="card"><h2>By rating range</h2>${RG.length ? RG.map(g => `<div class="pd-rrow"><div class="pd-rtop"><b>${esc(g.r[1])}</b><span class="sub">${g.n} project${g.n === 1 ? "" : "s"}</span><span class="grow"></span><span><b>${fmt(g.disp)}</b> <span class="sub">of ${fmt(g.req)} sent · ${pctTxt(g.disp, g.req)}</span></span></div>${bar(g.prod, g.disp, g.req)}</div>`).join("") + `<div class="pd-legend"><span><i class="lg pr"></i>Produced</span><span><i class="lg di"></i>Dispatched</span><span><i class="lg rq"></i>Required</span></div>` : `<p class="sub">Nothing planned this month yet.</p>`}</div>
      <div class="card"><h2>Needs attention <span class="sub">${late.length ? late.length + " behind plan" : ""}</span></h2>
        ${missed || fgOld ? `<p class="sub" style="margin:0 0 8px">${[missed ? `${missed} plan${missed > 1 ? "s" : ""} missed yesterday` : "", fgOld ? `${fgOld} project${fgOld > 1 ? "s have" : " has"} finished goods waiting over 7 days` : ""].filter(Boolean).join(" · ")}</p>` : ""}
        ${late.length ? `<div class="pd-att-list">${late.slice(0, 7).map(x => `<button class="pd-attrow" data-pd="edit" data-id="${x.p.id}"><span class="grow"><b>${esc(x.j.code)}</b><small>${[x.c.pbehind ? `${fmt(x.c.pbehind)} behind production plan` : "", x.c.behind ? `${fmt(x.c.behind)} behind dispatch plan` : ""].filter(Boolean).join(" · ")}</small></span><span class="pd-attn">${fmt(x.c.need)}<small>a day needed</small></span></button>`).join("")}${late.length > 7 ? `<p class="sub">and ${late.length - 7} more in the monthly plan.</p>` : ""}</div>` : `<p class="sub">Every project is on plan up to yesterday.</p>`}</div>
      <div class="card"><h2>${fyLab(fy)}</h2><div class="pd-fyrow">${fTg ? `<div><span>Yearly target</span><b>${fmt(fTg)}</b></div>` : ""}<div><span>Planned in months</span><b>${fmt(fPlan)}</b></div><div><span>Produced</span><b>${fmt(fProd)}</b></div><div><span>Dispatched</span><b>${fmt(fDisp)}</b><small>${pctTxt(fDisp, fTg || fPlan)} of ${fTg ? "target" : "planned"}</small></div></div>
        ${bar(fProd, fDisp, fTg || fPlan)}<p class="sub" style="margin:8px 0 0">${mDone} of 12 months done.${can("pd_view_plan") ? ` <button class="linkb" data-pd="goyear">Open the yearly plan</button>` : ""}</p></div>
    </div></div>
    <div class="pd-dsep"></div>${vToday()}`;
}
/* Daily entry: one page, two layouts of the same day. Cards for phones and the shop floor, a table for the office.
   It opens in the one that suits the screen and remembers the choice made with the switch. */
const cardsOn = () => { const v = ls.get("pd-el"); return v ? v === "cards" : innerWidth <= 860; };
const entryDay = () => { const t = isoOf(now()), d = S.qday || t; return cardsOn() && d > t ? t : d; };
function vEntry() { return `<div class="pd-tools pd-ebar">${dayBar()}<span class="grow"></span>${layBar()}</div>${cardsOn() ? vQuick() : vDay()}`; }
/* Table layout: the day picker lives above the card; once it scrolls out of sight, a copy shows in the frozen toolbar */
function dayDock() {
  const st = document.querySelector("#pd .pd-stick"), eb = document.querySelector("#pd .pd-ebar"); if (!st) return;
  const top = parseFloat(getComputedStyle(st).top) || 0, on = !eb || eb.getBoundingClientRect().bottom < top + 4;
  if (st.classList.contains("pd-dock") !== on) st.classList.toggle("pd-dock", on);
}
addEventListener("scroll", () => requestAnimationFrame(dayDock), { passive: true, capture: true });
addEventListener("resize", () => requestAnimationFrame(dayDock));
new MutationObserver(() => requestAnimationFrame(dayDock)).observe(document.documentElement, { childList: true, subtree: true });
/* the day picker and the Cards/Table switch sit in the frozen toolbar, beside Filters & views */
function dayBar(cls = "") {
  const iso = entryDay(), t = isoOf(now()), c = cardsOn(), last = c && iso >= t;
  return `<div class="pd-mon pd-dpick ${cls}"><button class="btn sm icon" data-pd="qprev" aria-label="Previous day">${TT().ic("chevl")}</button><input type="date" data-pdf="day" value="${iso}"${c ? ` max="${t}"` : ""} aria-label="Date"><button class="btn sm icon" data-pd="qnext" aria-label="Next day"${last ? " disabled" : ""}>${TT().ic("chevr")}</button>${iso === t ? "" : `<button class="btn sm" data-pd="qnow">Today</button>`}</div>`;
}
function layBar() {
  const c = cardsOn();
  return `<div class="seg pd-elay" role="group" aria-label="Layout"><button class="${c ? "on" : ""}" aria-pressed="${c}" data-pd="elay" data-v="cards">Cards</button><button class="${c ? "" : "on"}" aria-pressed="${!c}" data-pd="elay" data-v="table">Table</button></div>`;
}
/* the cards */
function vQuick() {
  const iso = entryDay(), m = iso.slice(0, 8) + "01", d = +iso.slice(8, 10), isToday = iso === isoOf(now()), ok = can("pd_actual");
  const lines = [...new Set(plansOf(m).filter(counts).map(p => p.line || proj(p.project_id).line).filter(Boolean))].sort();
  const A = filt(plansOf(m).map(p => ({ p, j: proj(p.project_id) }))).map(r => ({ ...r, c: calc(r.p), x: r.p.days[d] || {} }));
  const ex = S.qx || (S.qx = new Set());
  const L = A.filter(r => (counts(r.p) && (r.x.s || r.c.psel.includes(d))) || num(r.x.ap) || num(r.x.ad) || r.x.b || r.x.inv || ex.has(r.p.id))
    .sort((a, b) => String(a.p.line || a.j.line || "L9").localeCompare(String(b.p.line || b.j.line || "L9")) || (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j));
  const others = A.filter(r => counts(r.p) && !L.includes(r)).sort((a, b) => byRating(a.j, b.j));
  const step = (r, lab, f, plan) => { const id = `${r.p.id}:${d}:${f}`, v = r.x[f];
    return `<div class="pd-qs"><span class="pd-ql">${lab}${plan ? ` <small>plan ${fmt(plan)}</small>` : ""}</span><div class="pd-qsr"><button class="pd-qb" type="button" data-pd="qstep" data-i="${id}" data-v="-1" aria-label="One less"${ok ? "" : " disabled"}>${TT().ic("minus")}</button><input class="pd-in pd-qn" inputmode="numeric" data-pdi="${id}" value="${v ?? ""}" placeholder="0" aria-label="${lab}, ${esc(r.j.code)}"${ok ? "" : " disabled"}><button class="pd-qb" type="button" data-pd="qstep" data-i="${id}" data-v="1" aria-label="One more"${ok ? "" : " disabled"}>${TT().ic("plus")}</button></div>${plan && ok ? `<button class="linkb pd-qeq" type="button" data-pd="qset" data-i="${id}" data-v="${plan}">Same as plan</button>` : ""}</div>`; };
  const card = r => { const pp = counts(r.p) ? r.c.pplan[d] || 0 : 0, dp = counts(r.p) && r.x.s ? r.c.plan[d] || 0 : 0, fg = fgOf(r.j.id, iso);
    return `<div class="pd-qc" data-qrow="${r.p.id}"><div class="pd-qh"><div class="grow"><b>${esc(r.j.code)}</b><div class="sub">${[r.p.line || r.j.line, r.p.in_charge, r.j.customer].filter(Boolean).map(esc).join(" · ") || "&nbsp;"}</div></div>${cmBtn(r.p, d)}</div>
      <div class="pd-qg">${step(r, "Produced", "ap", pp)}${step(r, "Dispatched", "ad", dp)}</div>
      <div class="pd-qf"><input class="pd-in pd-qinv" data-pdt="${r.p.id}:${d}:inv" value="${esc(r.x.inv || "")}" placeholder="Invoice / DC no." aria-label="Invoice for ${esc(r.j.code)}"${ok ? "" : " disabled"}>${fg.qty > 0 ? `<span class="pd-qfg" title="Finished goods in the plant">FG ${fmt(fg.qty)}</span>` : ""}</div>
      ${qPlanNote(r, d, iso)}
      <label class="pd-qbn"><span>Problem today</span><input data-pdt="${r.p.id}:${d}:b" value="${esc(r.x.b || "")}" placeholder="What is stopping production? Leave empty if nothing" maxlength="200"${canBn() ? "" : " disabled"}></label><span class="pd-qok" aria-live="polite"></span></div>`; };
  const tp = sum(L.map(r => counts(r.p) ? r.c.pplan[d] || 0 : 0)), td = sum(L.map(r => counts(r.p) && r.x.s ? r.c.plan[d] || 0 : 0));
  return `<div class="pd-quick">
    ${lines.length > 1 ? `<div class="pd-chips">${["", ...lines].map(l => `<button class="pd-chip${(S.line || "") === l ? " on" : ""}" data-pd="qline" data-v="${l}">${l || "All lines"}</button>`).join("")}</div>` : ""}
    <div class="pd-tools pd-tf">${fltBar(false)}</div>
    ${!ok ? `<p class="pd-leave">You can see the numbers but your admin has not given you permission to enter them.</p>` : ""}
    ${L.length ? `<div class="pd-qlist">${L.map(card).join("")}</div>` : `<div class="card pd-none"><b>Nothing planned${isToday ? " for today" : ""}${S.line ? " on " + esc(S.line) : ""}</b></div>`}
    ${others.length && ok ? `<label class="f pd-qadd">Worked on something else?<select data-pdf="qadd"><option value="">Add a project to ${isToday ? "today" : "this day"}</option>${others.map(r => `<option value="${r.p.id}">${esc(r.j.code)}</option>`).join("")}</select></label>` : ""}
    <div class="pd-qtot" data-qtot>${qTot(L, d, tp, td)}</div></div>`;
}
/* "Worked on something else?" and "Change plan": the day's production plan and dispatch plan, each set on its own.
   They are saved into the project's plan, so Plan shows them and they can be edited there too. */
function qAdd(id) {
  (S.qx || (S.qx = new Set())).add(id);
  if (can("pd_days")) openQPlan(id);
}
function qDayPlan(p, d) {
  const c = calc(p), x = p.days[d] || {}, on = counts(p);
  return { pp: on && c.psel.includes(d) && !(x.pf && !num(x.pq)) ? c.pplan[d] || 0 : null, dp: on && x.s ? c.plan[d] || 0 : null };
}
function openQPlan(id) {
  const p = S.plans.find(x => x.id === id); if (!p) return;
  const iso = entryDay(), d = +iso.slice(8, 10), j = proj(p.project_id), cur = qDayPlan(p, d);
  TT().openModal(`${esc(j.code)}: plan for ${fmtD(iso)}`, `<div class="pd-form2">
      <label class="f">To produce<input id="qp-pp" inputmode="numeric" value="${cur.pp ?? ""}" placeholder="Not producing"></label>
      <label class="f">To dispatch<input id="qp-dp" inputmode="numeric" value="${cur.dp ?? ""}" placeholder="Not dispatching"></label><span></span></div>`,
    `<button class="btn pri" data-pd="qplanok" data-id="${id}">Save plan</button><button class="btn ghost" data-pd="close">Cancel</button>`);
  setTimeout(() => { const i = document.getElementById(cur.pp == null && cur.dp != null ? "qp-dp" : "qp-pp"); if (i) { i.focus(); i.select(); } }, 60);
}
function saveQPlan(id) {
  const p = S.plans.find(x => x.id === id); if (!p) return;
  const iso = entryDay(), d = +iso.slice(8, 10), j = proj(p.project_id);
  const rd = k => { const v = (document.getElementById(k) || {}).value; return v == null || String(v).trim() === "" ? null : Math.max(0, num(v)); };
  const pp = rd("qp-pp"), dp = rd("qp-dp");
  TT().closeModal();
  remember(`${j.code} plan for ${fmtD(iso)}`, [p]);
  ensurePP(p); /* the production plan keeps its own days from here, so a dispatch change does not move it */
  if (pp) p.days[d] = { ...(p.days[d] || {}), ps: 1, pf: 1, pq: pp }; else toggleCell(p, d, false, PK.pplan);
  if (dp) p.days[d] = { ...(p.days[d] || {}), s: 1, l: 1, q: dp }; else toggleCell(p, d, false, PK.plan);
  /* a production plan with no days of its own follows the dispatch plan; "dispatch only" therefore marks this day as producing 0 so it stays separate */
  if (!pp && dp && !Object.values(p.days).some(x => x && x.ps)) p.days[d] = { ...(p.days[d] || {}), ps: 1, pf: 1, pq: 0 };
  if (pp || dp) (S.qx || (S.qx = new Set())).add(id);
  queueSave(p, 50); S.stale = true; rerender();
  toast(pp || dp ? `${j.code}: ${[pp ? `produce ${fmt(pp)}` : "", dp ? `dispatch ${fmt(dp)}` : ""].filter(Boolean).join(", ")} on ${fmtD(iso)}` : `${j.code} taken out of the plan for ${fmtD(iso)}`);
}
function qPlanNote(r, d, iso) {
  const cur = qDayPlan(r.p, d), inPlan = cur.pp != null || cur.dp != null;
  const ch = can("pd_days") ? `<button class="linkb" type="button" data-pd="qpe" data-id="${r.p.id}">${inPlan ? "Change plan" : "Add to plan"}</button>` : "";
  const op = can("pd_view_plan") ? `<button class="linkb" type="button" data-pd="qplan" data-v="${iso}">Open in Plan</button>` : "";
  const what = !inPlan ? `Not in the plan for this day${can("pd_days") ? "" : ". Someone with plan rights can add it"}` : cur.pp == null ? "Dispatch only" : cur.dp == null ? "Production only" : "";
  return what || ch || op ? `<div class="pd-qpl">${what ? `<span class="sub">${what}</span>` : ""}<span class="grow"></span>${ch}${op}</div>` : "";
}
function qTot(L, d, tp, td) {
  const ap = sum(L.map(r => num((r.p.days[d] || {}).ap))), ad = sum(L.map(r => num((r.p.days[d] || {}).ad)));
  return `<span>Produced <b>${fmt(ap)}</b> of ${fmt(tp)}</span><span>Dispatched <b>${fmt(ad)}</b> of ${fmt(td)}</span>`;
}
function vDay() {
  const iso = entryDay(), m = iso.slice(0, 8) + "01", d = +iso.slice(8, 10);
  const lv = leaveName(m, d);
  const L = rowsFor(m).filter(x => counts(x.p) || (x.p.days[d] && (x.p.days[d].ap || x.p.days[d].ad)));
  const rows = L.map(({ p, j }) => { const c = calc(p), x = p.days[d] || {}, pp = counts(p) ? c.pplan[d] || 0 : 0, dp = x.s ? c.plan[d] || 0 : 0;
    return `<tr data-pdrow="${p.id}"><td><b>${esc(j.code)}</b>${cmBtn(p, d)}<div class="sub">${[p.priority, p.line || j.line, p.status !== "Open" ? p.status : ""].filter(Boolean).map(esc).join(" · ")}</div>${remHtml(p, c, "pr di")}</td>
      <td class="n">${pp ? fmt(pp) : "-"}</td>
      ${can("pd_actual") ? `<td class="n"><input class="pd-in pd-big" inputmode="numeric" data-pdi="${p.id}:${d}:ap" value="${x.ap ?? ""}" placeholder="${pp || ""}" aria-label="Produced ${esc(j.code)}"></td><td class="n">${dp ? fmt(dp) : "-"}</td>
      <td class="n"><input class="pd-in pd-big" inputmode="numeric" data-pdi="${p.id}:${d}:ad" value="${x.ad ?? ""}" placeholder="${dp || ""}" aria-label="Dispatched ${esc(j.code)}"></td>
      <td><input class="pd-in pd-inv" data-pdt="${p.id}:${d}:inv" value="${esc(x.inv || "")}" placeholder="Invoice / DC" aria-label="Invoice for ${esc(j.code)}"></td>` : `<td class="n">${x.ap ? fmt(x.ap) : "-"}</td><td class="n">${dp ? fmt(dp) : "-"}</td><td class="n">${x.ad ? fmt(x.ad) : "-"}</td><td>${esc(x.inv || "-")}</td>`}
      <td>${canBn() ? `<input class="pd-in pd-inv pd-prb" data-pdt="${p.id}:${d}:b" value="${esc(x.b || "")}" placeholder="Problem" maxlength="200" aria-label="Problem on ${esc(j.code)}">` : esc(x.b || "-")}</td></tr>`; }).join("");
  return `<div class="card pd-card"><div class="pd-stick"><div class="pd-tools pd-dtools"><span class="pd-dsum" data-pdday-sum>${daySum(L, d)}</span></div>
    <div class="pd-tools pd-tf">${fltBar(false)}${dayBar("pd-dstk")}<span class="grow"></span>${UNDO.length ? `<button class="btn sm" data-pd="undo" title="Undo your last change (Ctrl+Z)">${TT().ic("undo")} Undo</button>` : ""}</div></div>
    ${lv ? `<p class="pd-leave">${lv === "Leave" ? "Leave day" : esc(lv)}</p>` : ""}
    ${L.length ? `<div class="tw pd-fhw"><table class="t pd-dt"><thead><tr><th>Project</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th>Invoice / DC</th><th>Problem</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="pd-none"><b>${plansOf(m).length ? "Nothing matches the search or filters" : `No open projects in ${mName(m)}`}</b><p class="sub">${plansOf(m).length ? `<button class="linkb" data-pd="fclear">Clear the search and filters</button>` : "Add them in Month plan first."}</p></div>`}
</div>`;
}

function daySum(L, d) {
  const pp = sum(L.map(x => counts(x.p) ? calc(x.p).pplan[d] || 0 : 0)), pt = sum(L.map(x => counts(x.p) ? calc(x.p).plan[d] || 0 : 0)), ap = sum(L.map(x => num((x.p.days[d] || {}).ap))), ad = sum(L.map(x => num((x.p.days[d] || {}).ad)));
  return `<span>Produced <b>${fmt(ap)}</b> of ${fmt(pp)}</span><span>Dispatched <b>${fmt(ad)}</b> of ${fmt(pt)}</span>`;
}
/* Monthly report: one row per project with the month's numbers, then day-wise totals */
function reportRows(m) {
  return plansOf(m).map(p => ({ p, j: proj(p.project_id), c: calc(p) })).sort((a, b) => STATUS.indexOf(a.p.status) - STATUS.indexOf(b.p.status) || byRating(a.j, b.j)).map(x => {
    const D = x.p.days || {}, dd = Object.keys(D).map(Number);
    const lastD = Math.max(0, ...dd.filter(d => num(D[d].ad))), prodDays = dd.filter(d => num(D[d].ap)).length;
    const rev = x.p.original === null || x.p.original === undefined ? 0 : num(x.p.required) - num(x.p.original);
    return { ...x, lastD, prodDays, rev, pct: x.c.target ? Math.round(x.c.disp * 100 / x.c.target) : null,
      invs: dd.filter(d => D[d].inv).sort((a, b) => a - b).map(d => [d, num(D[d].ad), D[d].inv]), bns: dd.filter(d => D[d].b).sort((a, b) => a - b).map(d => [d, D[d].b]) };
  });
}
function dayTotals(m) {
  const n = dim(m), L = plansOf(m), C = L.map(p => [p, calc(p)]), off = offOf(m);
  return Array.from({ length: n }, (_, i) => { const d = i + 1; return { d, off: off.includes(d), plan: sum(C.filter(([p]) => counts(p)).map(([, c]) => c.plan[d] || 0)), ap: sum(L.map(p => num((p.days[d] || {}).ap))), ad: sum(L.map(p => num((p.days[d] || {}).ad))) }; });
}
function vReportMonth() {
  const m = S.month, R = reportRows(m), k = monthTotals(m), T = dayTotals(m), t = todayD(m), D = rangeData(m, dateOf(m, dim(m))), FG = new Map(D.R.map(r => [r.j.id, r]));
  if (!R.length) return `<div class="card"><div class="pd-none"><b>Nothing planned in ${mName(m)}</b><p class="sub">Add projects in Month plan first.</p></div></div>`;
  const wd = T.filter(x => !x.off).length, wdDone = T.filter(x => !x.off && x.d < t).length;
  const st = STATUS.map(s => [s, R.filter(x => x.p.status === s).length]).filter(([, n]) => n);
  const mx = Math.max(1, ...T.map(x => Math.max(x.plan, x.ap, x.ad)));
  const pct = (a, b) => b ? Math.round(a * 100 / b) + "%" : "-";
  const C = periodCharts(rangeData(m, dateOf(m, dim(m))));
  return `<div class="card pd-rep">
    <div class="pd-tools"><div><h2 style="margin:0">Production & dispatch report, ${mName(m)}</h2><p class="sub" style="margin:4px 0 0">${wd} working days${t > 0 && t < 99 ? `, ${wdDone} gone` : ""} · ${st.map(([s, n]) => `${n} ${s.toLowerCase()}`).join(", ")}</p></div><span class="grow"></span>${can("pd_export") ? `<button class="btn pri" data-pd="xlrep">${TT().ic("dl")} Download report</button>` : ""}</div>
    <div class="pd-rsum">
      <div><span>Required</span><b>${fmt(k.req)}</b></div><div><span>Produced</span><b>${fmt(k.prod)}</b><small>${pct(k.prod, k.req)} of required</small></div>
      <div><span>Dispatched</span><b>${fmt(k.disp)}</b><small>${pct(k.disp, k.req)} of required</small></div><div><span>Balance</span><b>${fmt(k.bal)}</b><small>${k.wl ? fmt(k.need) + " a day needed" : "month over"}</small></div>
      <div><span>Production vs plan</span><b>${pctTxt(k.prodDone, k.pdue)}</b><small>to yesterday</small></div><div><span>Dispatch vs plan</span><b>${pctTxt(k.dispDone, k.due)}</b><small>${D.hasBase ? `${pctTxt(sum(D.R.map(r => r.adBDue || 0)), sum(D.R.map(r => r.bdDue)))} vs baseline` : "to yesterday"}</small></div>
      <div><span>FG in plant</span><b>${fmt(sum(D.R.filter(r => r.fg > 0).map(r => r.fg)))}</b><small>on ${fmtD(D.upto).slice(0, -5)}</small></div>
      <div><span>Avg produced</span><b>${fmt(wdDone ? Math.round(k.prod / wdDone) : 0)}</b><small>per working day</small></div><div><span>Avg dispatched</span><b>${fmt(wdDone ? Math.round(k.disp / wdDone) : 0)}</b><small>per working day</small></div></div>
    </div>${chartRow(C, ["day", "req"], 1)}${chartRow(C, ["cum", "proj", "cust"])}<div class="card pd-rep"><h3 class="pd-h3" style="margin-top:0">Project-wise</h3>
    <div class="tw pd-fhw"><table class="t pd-rt"><thead><tr><th>Project</th><th>Status</th><th class="n">Pending</th><th class="n">This month</th><th class="n">Revision</th><th class="n">Total required</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">To plan</th><th class="n">To produce</th><th class="n">To dispatch</th><th class="n">Dispatched %</th><th class="n" title="To yesterday">Production vs plan</th><th class="n" title="To yesterday">Dispatch vs plan</th><th class="n">FG stock</th><th class="n">Last dispatch</th><th>Critical points / remark</th></tr></thead><tbody>
    ${R.map(x => `<tr class="click${counts(x.p) ? "" : " dim"}" data-pd="edit" data-id="${x.p.id}"><td><b>${esc(x.j.code)}</b>${x.j.customer ? `<div class="sub">${esc(x.j.customer)}</div>` : ""}</td><td>${x.p.priority ? `<span class="pd-pri ${esc(x.p.priority)}">${esc(x.p.priority)}</span> ` : ""}${esc(x.p.status)}</td>
      <td class="n">${num(x.p.pending) ? fmt(x.p.pending) : "-"}</td><td class="n">${fmt(x.p.required)}</td><td class="n${x.rev < 0 ? " neg" : ""}">${x.rev ? (x.rev > 0 ? "+" : "") + fmt(x.rev) : "-"}</td><td class="n"><b>${fmt(x.c.target)}</b></td>
      <td class="n">${counts(x.p) ? fmt(x.c.pplanned) : "-"}</td><td class="n">${fmt(x.c.prod)}</td><td class="n">${fmt(x.c.disp)}</td>${(() => { const r = remOf(x.p, x.c); return r ? `<td class="n">${fmt(x.c.ptoPlan)}</td><td class="n">${fmt(r.pr)}</td><td class="n"><b>${fmt(r.di)}</b></td>` : `<td class="n">-</td><td class="n">-</td><td class="n">-</td>`; })()}
      <td class="n"><span class="pd-pct" style="--p:${Math.min(100, x.pct || 0)}%">${x.pct === null ? "-" : x.pct + "%"}</span></td><td class="n">${counts(x.p) ? pctTxt(x.c.prodDone, x.c.pdue) : "-"}</td><td class="n">${counts(x.p) ? pctTxt(x.c.dispDone, x.c.due) : "-"}</td>${(() => { const f = FG.get(x.j.id); return `<td class="n${f && f.fg < 0 ? " neg" : ""}">${f && f.fg ? fmt(f.fg) : "-"}</td>`; })()}<td class="n">${x.lastD ? x.lastD + " " + MON[mParts(m)[1]] : "-"}</td>
      <td class="pd-rc">${esc([x.p.critical, x.p.remark].filter(Boolean).join(" · ") || "-")}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td><b>Total</b></td><td></td><td class="n">${fmt(sum(R.filter(x => counts(x.p)).map(x => num(x.p.pending))))}</td><td class="n">${fmt(sum(R.filter(x => counts(x.p)).map(x => num(x.p.required))))}</td><td></td><td class="n"><b>${fmt(k.req)}</b></td><td class="n"><b>${fmt(k.pplanned)}</b></td><td class="n"><b>${fmt(k.prod)}</b></td><td class="n"><b>${fmt(k.disp)}</b></td><td class="n"><b>${fmt(sum(R.filter(x => counts(x.p)).map(x => x.c.ptoPlan)))}</b></td><td class="n"><b>${fmt(sum(R.map(x => (remOf(x.p, x.c) || {}).pr || 0)))}</b></td><td class="n"><b>${fmt(k.bal)}</b></td><td class="n">${pct(k.disp, k.req)}</td><td class="n">${pctTxt(k.prodDone, k.pdue)}</td><td class="n">${pctTxt(k.dispDone, k.due)}</td><td class="n"><b>${fmt(sum(D.R.filter(r => r.fg > 0).map(r => r.fg)))}</b></td><td></td><td></td></tr></tfoot></table></div>
    ${attSection(D)}
    </div>`;
}
const xd = (m, d) => new Date(Date.UTC(+m.slice(0, 4), mParts(m)[1], d));
/* Report for any period: a day, a week, a month, a financial year or chosen dates */
const RMODES = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"], ["year", "Yearly"], ["custom", "Custom"]];
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dOf = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const addD = (s, n) => { const d = dOf(s); d.setDate(d.getDate() + n); return isoOf(d); };
const fmtD = s => `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
function rangeNow() {
  const R = S.rp || (S.rp = { mode: "month", day: isoOf(now()), fy: fyOf(mOf(now())), from: mOf(now()), to: isoOf(now()) });
  if (R.mode === "day") return { from: R.day, to: R.day, label: fmtD(R.day) };
  if (R.mode === "week") { const d = dOf(R.day), k = (d.getDay() + 6) % 7, a = addD(R.day, -k), b = addD(a, 6); return { from: a, to: b, label: `Week of ${fmtD(a)} to ${fmtD(b)}` }; }
  if (R.mode === "year") return { from: `${R.fy}-04-01`, to: `${R.fy + 1}-03-31`, label: `FY ${R.fy}-${String(R.fy + 1).slice(2)}` };
  if (R.mode === "custom") { const a = R.from <= R.to ? R.from : R.to, b = R.from <= R.to ? R.to : R.from; return { from: a, to: b, label: `${fmtD(a)} to ${fmtD(b)}` }; }
  return { from: S.month, to: dateOf(S.month, dim(S.month)), label: mName(S.month) };
}
function rangeData(from, to) {
  const t = isoOf(now()), tm = t.slice(0, 8) + "01", td = +t.slice(8, 10);
  const todayHas = plansOf(tm).some(p => p.days[td] && (p.days[td].ap !== undefined || p.days[td].ad !== undefined));
  const days = []; for (let x = from; x <= to; x = addD(x, 1)) { const m = x.slice(0, 8) + "01", d = +x.slice(8, 10); days.push({ iso: x, m, d, off: offOf(m).includes(d), plan: 0, pplan: 0, ap: 0, ad: 0, apP: 0, adP: 0, adB: 0, bd: 0, bp: 0, done: x < t || (x === t && todayHas) }); }
  let hasBase = false;
  const di = new Map(days.map(x => [x.iso, x])), months = [...new Set(days.map(x => x.m))];
  const rows = new Map(), invs = [], bns = [];
  S.plans.filter(p => months.includes(p.month)).sort((a, b) => a.month.localeCompare(b.month)).forEach(p => {
    const c = calc(p), j = proj(p.project_id), on = counts(p);
    const r = rows.get(p.project_id) || { j, p, req: 0, bal: 0, plan: 0, pplan: 0, ap: 0, ad: 0, dueP: 0, dueD: 0, apDue: 0, adDue: 0, bd: 0, bdDue: 0, prodDays: 0, last: "", st: {}, pend: 0, tm: 0, orig: 0, hasOrig: false, rev: 0, tgt: 0, open: false, need: 0, unpl: false };
    r.p = p; r.st[p.status] = 1; if (on) { r.req += c.target; r.bal += c.bal; r.open = true; r.rplan = (r.rplan || 0) + Math.max(0, c.target - c.planned); r.rprod = (r.rprod || 0) + Math.max(0, c.target - c.prod); if (todayD(p.month) > 0 && todayD(p.month) < 99) r.need += c.need; }
    if (p.plan_type === "Unplanned") r.unpl = true;
    /* quantities: open months count; a project with no open month keeps its own numbers (shown grey, not totalled) */
    const q = r.qs || (r.qs = { o: { pend: 0, tm: 0, tgt: 0, orig: 0, rev: 0, ho: false }, a: { pend: 0, tm: 0, tgt: 0, orig: 0, rev: 0, ho: false } });
    [on ? q.o : null, q.a].filter(Boolean).forEach(z => { z.pend += num(p.pending); z.tm += num(p.required); z.tgt += c.target;
      if (p.original !== null && p.original !== undefined) { z.ho = true; z.orig += num(p.original); z.rev += num(p.required) - num(p.original); } else z.orig += num(p.required); });
    Object.entries(p.days || {}).forEach(([d, x]) => { const day = di.get(dateOf(p.month, +d)); if (!day || !x) return;
      const pl = on ? c.plan[d] || 0 : 0, pp = on ? c.pplan[d] || 0 : 0, ap = num(x.ap), ad = num(x.ad);
      r.plan += pl; r.pplan += pp; r.ap += ap; r.ad += ad; if (ap) r.prodDays++; if (ad && day.iso > r.last) r.last = day.iso;
      if (day.done) { r.dueP += pp; r.dueD += pl; if (pp) r.apDue += ap; if (pl) r.adDue += ad; }
      day.plan += pl; day.pplan += pp; day.ap += ap; day.ad += ad; if (pp) day.apP += ap; if (pl) day.adP += ad;
      if (x.inv) invs.push([day.iso, j, ad, x.inv]); if (x.b) bns.push([day.iso, j, x.b, p.critical || ""]); });
    if (p.base && typeof p.base === "object") { hasBase = true; Object.entries(p.base).forEach(([d, v]) => { const day = di.get(dateOf(p.month, +d)); if (!day || !Array.isArray(v)) return; day.bd += num(v[0]); day.bp += num(v[1]); r.bd += num(v[0]); if (num(v[0])) { const a2 = num((p.days[d] || {}).ad); day.adB += a2; if (day.done) { r.bdDue += num(v[0]); r.adBDue = (r.adBDue || 0) + a2; } } }); }
    rows.set(p.project_id, r);
  });
  const upto = to < t ? to : t;
  rows.forEach(r => { const z = r.open ? r.qs.o : r.qs.a; r.pend = z.pend; r.tm = z.tm; r.tgt = z.tgt; r.orig = z.orig; r.rev = z.rev; r.hasOrig = z.ho; const f = fgOf(r.j.id, upto); r.fg = f.qty; r.fgAge = f.age; });
  const R = [...rows.values()].filter(r => r.tgt || r.plan || r.ap || r.ad).sort((a, b) => b.ad - a.ad || byRating(a.j, b.j));
  invs.sort((a, b) => a[0].localeCompare(b[0])); bns.sort((a, b) => a[0].localeCompare(b[0]));
  return { days, months, R, invs, bns, hasBase, upto };
}
/* plan vs actual: day by day (or month by month for long periods) and week by week, days already done only */
function weeksOf(days) {
  const W = new Map(); days.forEach(x => { const k = addD(x.iso, -((dOf(x.iso).getDay() + 6) % 7)); if (!W.has(k)) W.set(k, []); W.get(k).push(x); });
  return [...W].map(([k, X]) => ({ k, lab: `${fmtD(k).slice(0, -5)} to ${fmtD(addD(k, 6)).slice(0, -5)}`, X }));
}
const aggD = X => { const Y = X.filter(x => x.done); return { pp: sum(Y.map(x => x.pplan)), ap: sum(Y.map(x => x.ap)), dp: sum(Y.map(x => x.plan)), ad: sum(Y.map(x => x.ad)), apP: sum(Y.map(x => x.apP)), adP: sum(Y.map(x => x.adP)), adB: sum(Y.map(x => x.adB)), bd: sum(Y.map(x => x.bd)), n: Y.length }; };
function attSection(D) {
  const done = D.days.filter(x => x.done && (x.pplan || x.plan || x.ap || x.ad || x.bd)); if (!done.length) return `<h3 class="pd-h3">Plan vs actual</h3><p class="sub">No days done yet in this period.</p>`;
  const long = D.days.length > 62, B = D.hasBase, T = aggD(D.days);
  const pc = (a, b) => { if (!b) return "-"; const v = Math.round(a * 100 / b); return `<span class="pd-att ${v >= 95 ? "ok" : v >= 80 ? "mid" : "low"}">${v}%</span>`; };
  const row = (lab, a, cls) => `<tr${cls ? ` class="${cls}"` : ""}><td>${lab}</td><td class="n">${fmt(a.pp)}</td><td class="n">${fmt(a.ap)}</td><td class="n">${pc(a.apP, a.pp)}</td><td class="n">${fmt(a.dp)}</td><td class="n">${fmt(a.ad)}</td><td class="n">${pc(a.adP, a.dp)}</td>${B ? `<td class="n">${fmt(a.bd)}</td><td class="n">${pc(a.adB, a.bd)}</td>` : ""}</tr>`;
  const hd = first => `<thead><tr><th>${first}</th><th class="n">Production plan</th><th class="n">Produced</th><th class="n">Production vs plan</th><th class="n">Dispatch plan</th><th class="n">Dispatched</th><th class="n">Dispatch vs plan</th>${B ? `<th class="n" title="The plan as frozen at the start">Baseline dispatch</th><th class="n">Dispatch vs baseline</th>` : ""}</tr></thead>`;
  const by = long ? D.months.map(m => ({ lab: mName(m), a: aggD(D.days.filter(x => x.m === m)) })).filter(x => x.a.n) : done.map(x => ({ lab: `${fmtD(x.iso).slice(0, -5)} <span class="sub">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.iso).getDay()]}</span>`, a: aggD([x]) }));
  const W = weeksOf(D.days).map(w => ({ lab: w.lab, a: aggD(w.X) })).filter(w => w.a.n);
  return `<h3 class="pd-h3">Plan vs actual <span class="sub">days already done${B ? ", against the current plan and the frozen baseline" : ""}</span></h3>
    <div class="pd-attgrid"><div class="tw"><table class="t pd-att-t">${hd(long ? "Month" : "Day")}<tbody>${by.map(x => row(x.lab, x.a)).join("")}</tbody><tfoot>${row("<b>Total</b>", T)}</tfoot></table></div>
    ${W.length > 1 ? `<div class="tw"><table class="t pd-att-t">${hd("Week")}<tbody>${W.map(w => row(w.lab, w.a)).join("")}</tbody></table></div>` : ""}</div>`;
}
function vReport() {
  rangeNow(); const mode = S.rp.mode;
  const seg = `<div class="seg pd-rmodes">${RMODES.map(([k, l]) => `<button class="${mode === k ? "on" : ""}" data-pd="rmode" data-v="${k}">${l}</button>`).join("")}</div>`;
  const nav = l => `<div class="pd-mon"><button class="btn sm icon" data-pd="rprev" aria-label="Previous">${TT().ic("chevl")}</button><b>${l}</b><button class="btn sm icon" data-pd="rnext" aria-label="Next">${TT().ic("chevr")}</button></div>`;
  const fys = []; for (let y = 2025; y <= 2029; y++) fys.push(y);
  const g = rangeNow();
  const ctl = mode === "day" || mode === "week" ? `<input type="date" data-pdf="rday" value="${S.rp.day}" aria-label="Date">${nav(mode === "day" ? fmtD(g.from) : `${fmtD(g.from)} to ${fmtD(g.to)}`)}`
    : mode === "month" ? nav(mName(S.month))
    : mode === "year" ? `<select data-pdf="rfy" aria-label="Financial year">${fys.map(y => `<option value="${y}"${y === S.rp.fy ? " selected" : ""}>FY ${y}-${String(y + 1).slice(2)}</option>`).join("")}</select>`
    : `<label class="f pd-date">From<input type="date" data-pdf="rfrom" value="${S.rp.from}"></label><label class="f pd-date">To<input type="date" data-pdf="rto" value="${S.rp.to}"></label>`;
  const top = `<div class="pd-tools pd-rtools">${seg}${ctl}</div>`;
  return top + (mode === "month" ? vReportMonth() : vReportRange(g));
}
function vReportRange(g) {
  const D = rangeData(g.from, g.to), R = D.R, t = isoOf(now());
  const tot = k => sum(R.map(r => r[k])), wd = D.days.filter(x => !x.off), wdDone = wd.filter(x => x.iso <= t && (x.iso < t || x.ap || x.ad)).length;
  const pct = (a, b) => b ? Math.round(a * 100 / b) + "%" : "-";
  const long = D.days.length > 62, mode = S.rp.mode, byReq = mode === "year" || mode === "custom";
  const basis = byReq ? "req" : "plan", bLab = byReq ? "required" : "planned";
  const bucket = long ? D.months.map(m => { const X = D.days.filter(x => x.m === m); return { k: m, lab: MON[mParts(m)[1]], title: mName(m), off: false, plan: sum(X.map(x => x.plan)), ap: sum(X.map(x => x.ap)), ad: sum(X.map(x => x.ad)) }; })
    : D.days.map(x => ({ k: x.iso, lab: x.d, title: fmtD(x.iso), off: x.off, td: x.iso === t, plan: x.plan, ap: x.ap, ad: x.ad }));
  const C = periodCharts(D);
  const multi = D.months.length > 1;
  if (!R.length) return `<div class="card"><h2 style="margin:0 0 6px">Production & dispatch report, ${esc(g.label)}</h2><div class="pd-none"><b>Nothing planned, produced or dispatched in this period</b></div></div>`;
  return `<div class="card pd-rep">
    <div class="pd-tools"><div><h2 style="margin:0">Production & dispatch report, ${esc(g.label)}</h2><p class="sub" style="margin:4px 0 0">${wd.length} working day${wd.length === 1 ? "" : "s"} in the period${wdDone && wdDone < wd.length ? `, ${wdDone} done` : ""} · ${R.length} projects.</p></div><span class="grow"></span>${can("pd_export") ? `<button class="btn pri" data-pd="xlrep">${TT().ic("dl")} Download report</button>` : ""}</div>
    <div class="pd-rsum">
      <div><span>Planned</span><b>${fmt(tot("plan"))}</b></div><div><span>Produced</span><b>${fmt(tot("ap"))}</b><small>${pct(tot("ap"), tot(basis))} of ${bLab}</small></div>
      <div><span>Dispatched</span><b>${fmt(tot("ad"))}</b><small>${pct(tot("ad"), tot(basis))} of ${bLab}</small></div><div><span>Required${multi ? " (months)" : " (month)"}</span><b>${fmt(tot("req"))}</b><small>${fmt(tot("bal"))} still to dispatch</small></div>
      <div><span>Production vs plan</span><b>${pctTxt(tot("apDue"), tot("dueP"))}</b><small>days done</small></div><div><span>Dispatch vs plan</span><b>${pctTxt(tot("adDue"), tot("dueD"))}</b><small>${D.hasBase ? `${pctTxt(tot("adBDue"), tot("bdDue"))} vs baseline` : "days done"}</small></div>
      <div><span>FG in plant</span><b>${fmt(sum(R.filter(r => r.fg > 0).map(r => r.fg)))}</b><small>on ${fmtD(D.upto).slice(0, -5)}</small></div>
      <div><span>Avg produced</span><b>${fmt(wdDone ? Math.round(tot("ap") / wdDone) : 0)}</b><small>per working day</small></div><div><span>Avg dispatched</span><b>${fmt(wdDone ? Math.round(tot("ad") / wdDone) : 0)}</b><small>per working day</small></div></div>
    </div>${chartRow(C, ["day", "req"], 1)}${chartRow(C, ["cum", "proj", "cust"])}<div class="card pd-rep"><h3 class="pd-h3" style="margin-top:0">Project-wise</h3>
    <div class="tw pd-fhw"><table class="t pd-rt"><thead><tr><th>Project</th><th>Status</th><th class="n">Production plan</th><th class="n">Dispatch plan</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">Dispatched of ${bLab}</th><th class="n">Required${multi ? " (months)" : ""}</th><th class="n">To plan</th><th class="n">To produce</th><th class="n">To dispatch</th><th class="n" title="Days done">Production vs plan</th><th class="n" title="Days done">Dispatch vs plan</th><th class="n">FG stock</th><th class="n">Last dispatch</th><th>Critical points / remark</th></tr></thead><tbody>
    ${R.map(r => { const sts = Object.keys(r.st), pc = r[basis] ? Math.round(r.ad * 100 / r[basis]) : null; return `<tr${counts(r.p) ? "" : ' class="dim"'}><td><b>${esc(r.j.code || "?")}</b>${r.j.customer ? `<div class="sub">${esc(r.j.customer)}</div>` : ""}</td><td>${esc(sts.length > 1 ? sts.join(", ") : sts[0])}</td>
      <td class="n">${r.pplan ? fmt(r.pplan) : "-"}</td><td class="n">${r.plan ? fmt(r.plan) : "-"}</td><td class="n">${fmt(r.ap)}</td><td class="n">${fmt(r.ad)}</td><td class="n"><span class="pd-pct" style="--p:${Math.min(100, pc || 0)}%">${pc === null ? "-" : pc + "%"}</span></td>
      <td class="n">${r.req ? fmt(r.req) : "-"}</td><td class="n">${r.req ? fmt(r.rplan || 0) : "-"}</td><td class="n">${r.req ? fmt(r.rprod || 0) : "-"}</td><td class="n">${r.req ? `<b>${fmt(r.bal)}</b>` : "-"}</td><td class="n">${pctTxt(r.apDue, r.dueP)}</td><td class="n">${pctTxt(r.adDue, r.dueD)}</td><td class="n${r.fg < 0 ? " neg" : ""}">${r.fg ? fmt(r.fg) : "-"}</td><td class="n">${r.last ? fmtD(r.last).slice(0, -5) : "-"}</td><td class="pd-rc">${esc([r.p.critical, r.p.remark].filter(Boolean).join(" · ") || "-")}</td></tr>`; }).join("")}</tbody>
    <tfoot><tr><td><b>Total</b></td><td></td><td class="n"><b>${fmt(tot("pplan"))}</b></td><td class="n"><b>${fmt(tot("plan"))}</b></td><td class="n"><b>${fmt(tot("ap"))}</b></td><td class="n"><b>${fmt(tot("ad"))}</b></td><td class="n">${pct(tot("ad"), tot(basis))}</td><td class="n"><b>${fmt(tot("req"))}</b></td><td class="n"><b>${fmt(sum(R.map(r => r.rplan || 0)))}</b></td><td class="n"><b>${fmt(sum(R.map(r => r.rprod || 0)))}</b></td><td class="n"><b>${fmt(tot("bal"))}</b></td><td class="n">${pctTxt(tot("apDue"), tot("dueP"))}</td><td class="n">${pctTxt(tot("adDue"), tot("dueD"))}</td><td class="n"><b>${fmt(sum(R.filter(r => r.fg > 0).map(r => r.fg)))}</b></td><td></td><td></td></tr></tfoot></table></div>
    ${attSection(D)}
    ${D.invs.length ? `<h3 class="pd-h3">Dispatches</h3><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Project</th><th class="n">Qty</th><th>Invoice / DC</th></tr></thead><tbody>${D.invs.slice(0, long ? 0 : 200).map(([d, j, q, inv]) => `<tr><td>${fmtD(d)}</td><td>${esc(j.code)}</td><td class="n">${fmt(q)}</td><td>${esc(inv)}</td></tr>`).join("")}</tbody></table></div>${long ? `<p class="sub">${D.invs.length} dispatches</p>` : ""}` : ""}
    ${D.bns.length ? `<h3 class="pd-h3">Bottlenecks</h3><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Project</th><th>Bottleneck</th></tr></thead><tbody>${D.bns.map(([d, j, b]) => `<tr><td>${fmtD(d)}</td><td>${esc(j.code)}</td><td>${esc(b)}</td></tr>`).join("")}</tbody></table></div>` : ""}
  </div>`;
}
/* Year (April to March) */
function fyOf(m) { const [y, mo] = mParts(m); return mo >= 3 ? y : y - 1; }
function vYear() {
  const fy = S.fy || fyOf(mOf(now())), M = Array.from({ length: 12 }, (_, i) => mk(fy, 3 + i));
  const T = M.map(m => ({ m, ...monthTotals(m) })), mx = Math.max(1, ...T.map(x => Math.max(x.req, x.disp, x.prod)));
  const tot = k => sum(T.map(x => x[k]));
  const byP = new Map();
  S.plans.filter(p => M.includes(p.month)).forEach(p => { const c = calc(p), r = byP.get(p.project_id) || { req: 0, prod: 0, disp: 0 }; if (counts(p)) r.req += c.target; r.prod += c.prod; r.disp += c.disp; byP.set(p.project_id, r); });
  const P = [...byP].map(([id, r]) => ({ j: proj(id), ...r })).sort((a, b) => b.disp - a.disp || byRating(a.j, b.j));
  const fys = []; for (let y = 2025; y <= 2029; y++) fys.push(y);
  return `<div class="card"><div class="pd-tools"><select data-pdf="fy" aria-label="Financial year">${fys.map(y => `<option value="${y}"${y === fy ? " selected" : ""}>FY ${y}-${String(y + 1).slice(2)}</option>`).join("")}</select><span class="grow"></span><span class="pd-dsum"><span>Required <b>${fmt(tot("req"))}</b></span><span>Produced <b>${fmt(tot("prod"))}</b></span><span>Dispatched <b>${fmt(tot("disp"))}</b></span></span></div>
    <div class="tw"><table class="t pd-yt"><thead><tr><th>Month</th><th class="n">Projects</th><th class="n">Required</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">Dispatched of required</th><th class="pd-barh">Required, produced, dispatched</th></tr></thead><tbody>
    ${T.map(x => `<tr class="click" data-pd="gomonth" data-v="${x.m}"><td><b>${mName(x.m)}</b></td><td class="n">${x.n || "-"}</td><td class="n">${x.req ? fmt(x.req) : "-"}</td><td class="n">${x.prod ? fmt(x.prod) : "-"}</td><td class="n">${x.disp ? fmt(x.disp) : "-"}</td><td class="n">${x.req ? Math.round(x.disp * 100 / x.req) + "%" : "-"}</td>
      <td class="pd-bars"><i class="b1" style="width:${x.req * 100 / mx}%"></i><i class="b2" style="width:${x.prod * 100 / mx}%"></i><i class="b3" style="width:${x.disp * 100 / mx}%"></i></td></tr>`).join("")}</tbody></table></div>
    <div class="pd-legend"><span><i class="lg b1"></i>Required</span><span><i class="lg b2"></i>Produced</span><span><i class="lg b3"></i>Dispatched</span></div></div>
    <div class="card"><h2>By project, FY ${fy}-${String(fy + 1).slice(2)}</h2>${P.length ? `<div class="tw"><table class="t"><thead><tr><th>Project</th><th class="n">Required</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">Dispatched of required</th></tr></thead><tbody>${P.map(r => `<tr><td><b>${esc(r.j.code || "?")}</b>${r.j.customer ? `<div class="sub">${esc(r.j.customer)}</div>` : ""}</td><td class="n">${fmt(r.req)}</td><td class="n">${fmt(r.prod)}</td><td class="n">${fmt(r.disp)}</td><td class="n">${r.req ? Math.round(r.disp * 100 / r.req) + "%" : "-"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="sub">Nothing planned in this year yet.</p>`}</div>`;
}

/* Projects */
function vProjects() {
  const P = [...S.projects].sort(byRating), used = id => S.plans.filter(p => p.project_id === id).length;
  const ep = can("pd_projects"), dis = ep ? "" : " disabled";
  return `${ep ? "" : "<!--"}<div class="card"><h2>Add a project</h2><div class="pd-form"><label class="f">Project code<input id="pd-ncode" placeholder="e.g. 750W IP67 G3 RR" maxlength="80"></label><label class="f">Customer<input id="pd-ncust" placeholder="e.g. River Mobility"></label><label class="f">Line<select id="pd-nline"><option value="">None</option>${LINES.map(l => `<option>${l}</option>`).join("")}</select></label><button class="btn pri" data-pd="newproj">Add project</button></div></div>${ep ? "" : "-->"}
    <div class="card"><h2>Your projects <span class="sub">${P.length}</span></h2>${P.length ? `<div class="tw pd-fhw"><table class="t"><thead><tr><th>Project code</th><th>Project name</th><th>Customer</th><th>Line</th><th class="n" title="Finished goods on hand before the first tracked month">Opening FG</th><th class="n">FG now</th><th class="n">Months planned</th><th>In use</th><th></th></tr></thead><tbody>${P.map(j => `<tr data-pj="${j.id}"><td><input data-pjf="code" value="${esc(j.code)}" maxlength="80" aria-label="Code"${dis}></td><td><input data-pjf="name" value="${esc(j.name || "")}" aria-label="Project name"${dis}></td><td><input data-pjf="customer" value="${esc(j.customer || "")}" aria-label="Customer"${dis}></td><td><select data-pjf="line" aria-label="Line"${dis}><option value="">None</option>${LINES.map(l => `<option${j.line === l ? " selected" : ""}>${l}</option>`).join("")}</select></td><td class="n"><input class="pd-fgin" data-pjf="opening_fg" inputmode="numeric" value="${j.opening_fg ?? ""}" placeholder="0" aria-label="Opening FG for ${esc(j.code)}"${dis}></td><td class="n">${(() => { const f = fgOf(j.id, isoOf(now())); return f.qty ? `<span class="${f.qty < 0 ? "pd-neg" : ""}">${fmt(f.qty)}</span>` : "-"; })()}</td><td class="n">${used(j.id)}</td><td><label class="chk"><input type="checkbox" data-pjf="active"${j.active !== false ? " checked" : ""}${dis}> Active</label></td><td>${ep ? "" : "<!--"}<button class="btn sm ghost" data-pd="delproj" data-id="${j.id}"${used(j.id) ? ` title="Used in ${used(j.id)} month plans. Deleting removes those plans too."` : ""}>Delete</button>${ep ? "" : "-->"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="sub">No projects yet.</p>`}</div>`;
}

/* ---------- modals ---------- */
const sel = (id, list, v, blank) => `<select id="${id}">${blank !== undefined ? `<option value="">${blank}</option>` : ""}${list.map(x => `<option${x === v ? " selected" : ""}>${x}</option>`).join("")}</select>`;
function daysSec(p, c, k) {
  const K = PK[k], pl = k === "pplan" ? c.pplan : c.plan, sl = k === "pplan" ? (c.pauto ? [] : c.psel) : c.sel, M = MON[mParts(p.month)[1]], ed = can("pd_days");
  const fixed = sl.map(d => `<label class="pd-fx${p.days[d][K.l] ? " lk" : ""}${offOf(p.month).includes(d) ? " ot" : ""}" title="${p.days[d][K.l] ? "Fixed number" : "Split automatically"}"><span>${d}<small>${DOW[dow(p.month, d)]}</small></span><input inputmode="numeric" data-pdq="${k}:${d}" value="${pl[d]}" data-was="${pl[d]}" aria-label="${d} ${M}"${ed ? "" : " disabled"}></label>`).join("");
  const btn = (a2, l) => ed ? `<button class="btn sm" type="button" data-pd="${a2}" data-k="${k}" data-id="${p.id}">${l}</button>` : "";
  return `<div class="pd-msec"><div class="row" style="gap:6px;flex-wrap:wrap"><b class="grow">${k === "pplan" ? "Production plan days" : "Dispatch plan days"}</b>${btn("pickall", "All working days")}${btn("pickrest", "Working days from today")}${btn("pickclear", k === "pplan" ? "Follow dispatch plan" : "Clear days")}</div>
    ${sl.length ? `<p class="sub">${sl.some(d => p.days[d][K.l]) && ed ? `<button class="linkb" type="button" data-pd="unfix" data-k="${k}" data-id="${p.id}">Clear fixed numbers</button>` : ""}</p><div class="pd-fxs">${fixed}</div>`
      : k === "pplan" ? `<p class="sub">Follows the dispatch plan</p>` : `<p class="sub">No days picked yet</p>`}</div>`;
}
function openEdit(id) {
  const p = S.plans.find(x => x.id === id); if (!p) return; const j = proj(p.project_id), c = calc(p), prev = planFor(p.project_id, mShift(p.month, -1)), pb = prev ? calc(prev).bal : 0, M = MON[mParts(p.month)[1]];
  TT().openModal(`${j.code} · ${mName(p.month)}`, `<div class="pd-form2">
    <label class="f">Priority${sel("pe-pri", PRI, p.priority || "", "None")}</label><label class="f">Status${sel("pe-st", STATUS, p.status)}</label><label class="f">Line${sel("pe-line", LINES, p.line || j.line || "", "None")}</label>
    <label class="f">This month required<input id="pe-req" inputmode="numeric" value="${num(p.required)}"></label>
    <label class="f">Pending from last month<input id="pe-pend" inputmode="numeric" value="${num(p.pending)}"><span class="sub">${prev ? `Last month's balance: <b>${fmt(pb)}</b> ${pb ? `<button class="linkb" type="button" data-pd="usepb" data-v="${pb}">Use it</button>` : ""}` : "Not planned last month"}</span></label>
    <label class="f">First agreed (original)<input id="pe-orig" inputmode="numeric" value="${p.original ?? ""}" placeholder="${num(p.required)}"><span class="sub">${p.original !== null && p.original !== undefined && num(p.required) !== num(p.original) ? `Revised by ${num(p.required) - num(p.original) > 0 ? "+" : ""}${fmt(num(p.required) - num(p.original))}` : "Kept as agreed in the meeting"}</span></label>
    <label class="f">Plan type${sel("pe-type", ["Planned", "Unplanned"], p.plan_type)}</label><label class="f">In charge<input id="pe-inc" value="${esc(p.in_charge || "")}" maxlength="120"></label><label class="f">Material status<input id="pe-mat" value="${esc(p.material || "")}" list="pd-matl" maxlength="200" placeholder="e.g. PCB - NA"><datalist id="pd-matl">${MAT.map(x => `<option value="${x}">`).join("")}</datalist></label>
    <label class="f">Expected start<input type="date" id="pe-sd" value="${esc(p.start_date || "")}"></label><label class="f">Expected completion<input type="date" id="pe-ed" value="${esc(p.end_date || "")}"></label><span></span>
    <label class="f w">Critical points to track<input id="pe-crit" value="${esc(p.critical || "")}" maxlength="300"></label>
    <label class="f w">Remark<textarea id="pe-rem" rows="2" maxlength="500">${esc(p.remark || "")}</textarea></label></div>
    <div class="pd-msec"><b>Bottlenecks by day</b>${Object.keys(p.days).filter(d => p.days[d].b).sort((a, b) => a - b).map(d => `<label class="pd-bnr"><span>${d} ${M}<small>${DOW[dow(p.month, +d)]}</small></span><input data-pdb="${d}" value="${esc(p.days[d].b)}" maxlength="200" aria-label="Bottleneck on ${d}"></label>`).join("") || `<p class="sub">None yet. Clear a box to remove one.</p>`}
      <div class="pd-bnr pd-bnadd"><select id="pe-bnd" aria-label="Day">${Array.from({ length: dim(p.month) }, (_, i) => `<option value="${i + 1}"${i + 1 === Math.max(1, Math.min(dim(p.month), todayD(p.month))) ? " selected" : ""}>${i + 1} ${M} ${DOW[dow(p.month, i + 1)]}</option>`).join("")}</select><input id="pe-bnt" maxlength="200" placeholder="e.g. Super Seal connectors short"><button class="btn sm" type="button" data-pd="addbn" data-id="${p.id}">Add</button></div></div>
    ${daysSec(p, c, "plan")}${daysSec(p, c, "pplan")}
    ${S.hasCm ? `<div class="pd-msec" id="pd-cmsec">${cmThread(p, undefined)}</div>` : ""}`,
    `${can("pd_plan") || can("pd_days") || canBn() ? `<button class="btn pri" data-pd="saveedit" data-id="${p.id}">Save</button><button class="btn ghost" data-pd="close">Cancel</button>` : `<button class="btn ghost" data-pd="close">Close</button>`}<button class="btn ghost" data-pd="hist" data-id="${p.id}" title="Every change to this project's month">${TT().ic("hist")} History</button><span class="grow"></span>${can("pd_plan") ? `<button class="btn ghost danger" data-pd="delplan" data-id="${p.id}">Remove from ${M}</button>` : ""}`);
  if (!can("pd_plan")) $$("#mb .pd-form2 input, #mb .pd-form2 select, #mb .pd-form2 textarea, #mb [data-pd='usepb']").forEach(x => x.disabled = true);
  if (!canBn()) { $$("#mb [data-pdb]").forEach(x => x.disabled = true); $$("#mb .pd-bnadd").forEach(x => x.remove()); }
}
function readEdit(p) {
  const g = id => ($("#" + id) || {}).value;
  const was = { ...p, days: JSON.parse(JSON.stringify(p.days || {})) };
  readDays(p);
  if (!can("pd_plan")) return was;
  p.priority = g("pe-pri") || null; p.status = g("pe-st"); p.line = g("pe-line") || null; p.required = num(g("pe-req")); p.pending = num(g("pe-pend"));
  const o = g("pe-orig"); p.original = o === "" ? (p.original ?? p.required) : num(o);
  const tx = id => (g(id) || "").trim() || null;
  p.plan_type = g("pe-type"); p.material = tx("pe-mat"); p.remark = tx("pe-rem"); p.in_charge = tx("pe-inc"); p.critical = tx("pe-crit"); p.start_date = g("pe-sd") || null; p.end_date = g("pe-ed") || null;
  return was;
}
function readDays(p) {
  if (canBn()) $$("[data-pdb]").forEach(i => { const d = i.dataset.pdb, v = i.value.trim(), x = { ...(p.days[d] || {}) }; if (v) x.b = v; else delete x.b; if (Object.keys(x).length) p.days[d] = x; else delete p.days[d]; });
  if (can("pd_days")) $$("[data-pdq]").forEach(i => { if (i.value.trim() !== i.dataset.was) { const [k, d] = i.dataset.pdq.split(":"), K = PK[k]; if (k === "pplan") ensurePP(p); p.days[d] = { ...(p.days[d] || {}), [K.s]: 1, [K.l]: 1, [K.q]: num(i.value) }; } });
}
function openAdd() {
  const m = S.month, inM = new Set(plansOf(m).map(p => p.project_id)), A = S.projects.filter(j => j.active !== false && !inM.has(j.id)).sort(byRating);
  TT().openModal(`Add to ${mName(m)}`, `${A.length ? `<div class="pd-pick">${A.map(j => `<label class="pd-pk"><input type="checkbox" data-pka="${j.id}"><b>${esc(j.code)}</b><input inputmode="numeric" data-pkq="${j.id}" placeholder="Qty" aria-label="Quantity for ${esc(j.code)}"></label>`).join("")}</div>` : ""}
    <div class="pd-msec"><b>${A.length ? "Or a new project" : "New project"}</b><div class="pd-form2"><label class="f">Project code<input id="pa-code" placeholder="e.g. 3KW IP65 BO" maxlength="80"></label><label class="f">Customer<input id="pa-cust"></label><label class="f">Required this month<input id="pa-qty" inputmode="numeric"></label><label class="f">Plan type${sel("pa-type", ["Planned", "Unplanned"], todayD(m) > 1 && todayD(m) < 99 ? "Unplanned" : "Planned")}</label></div></div>`,
    `<button class="btn pri" data-pd="saveadd">Add</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
function openPaste() {
  TT().openModal(`Paste the ${mName(S.month)} plan`, `<p class="sub" style="margin-top:0">Copy rows from Excel and paste them here. One project per line: <b>code</b>, <b>quantity</b>, and optionally <b>priority</b> (P0, P1, P2) and <b>line</b>. Columns can be separated by tabs or commas. New codes become new projects. A project already in this month gets its quantity replaced.</p>
    <textarea id="pd-paste" rows="10" placeholder="750W IP67 G3 RR&#9;4000&#9;P0&#9;L3&#10;1325W IP67 IC (EX)&#9;600&#9;P1"></textarea>`, `<button class="btn pri" data-pd="savepaste">Add to ${MON[mParts(S.month)[1]]}</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
function openCopy() {
  const m = S.month, pm = mShift(m, -1), inM = new Set(plansOf(m).map(p => p.project_id)), L = plansOf(pm).filter(p => p.status !== "Cancelled" && p.status !== "Closed" && !inM.has(p.project_id)).sort((a, b) => byRating(proj(a.project_id), proj(b.project_id)));
  if (!L.length) { toast(plansOf(pm).length ? `Every open project from ${mName(pm)} is already in ${mName(m)}` : `Nothing planned in ${mName(pm)}`); return; }
  TT().openModal(`Copy from ${mName(pm)}`, `    <div class="pd-pick">${L.map(p => { const c = calc(p); return `<label class="pd-pk"><input type="checkbox" data-pcc="${p.id}" checked><b>${esc(proj(p.project_id).code)}</b><span class="sub">balance ${fmt(c.bal)}</span></label>`; }).join("")}</div>
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="pc-carry"> Carry each project's balance as pending</label>`, `<button class="btn pri" data-pd="savecopy">Copy ${L.length}</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}

/* ---------- actions ---------- */
function pickDays(p, how, K = PK.plan) {
  const m = p.month, off = offOf(m), t = todayD(m), n = dim(m), keep = {};
  Object.entries(p.days || {}).forEach(([d, x]) => { const y = { ...x }; delete y[K.s]; delete y[K.l]; delete y[K.q]; if (Object.keys(y).length) keep[d] = y; });
  if (how !== "clear") for (let d = 1; d <= n; d++) if (!off.includes(d) && (how === "all" || d >= Math.max(1, t)) && t !== 99) keep[d] = { ...(keep[d] || {}), [K.s]: 1 };
  if (how !== "clear" && t === 99 && how === "all") for (let d = 1; d <= n; d++) if (!off.includes(d)) keep[d] = { ...(keep[d] || {}), [K.s]: 1 };
  p.days = keep;
}
function toggleCell(p, d, on, K = PK.plan) {
  const x = { ...(p.days[d] || {}) };
  if (on) x[K.s] = 1; else { delete x[K.s]; delete x[K.l]; delete x[K.q]; }
  if (Object.keys(x).length) p.days[d] = x; else delete p.days[d];
}
/* the first change to a production plan that follows the dispatch plan starts from a copy of the dispatch days */
function ensurePP(p) {
  const D = p.days || {}; if (Object.values(D).some(x => x && x.ps)) return;
  Object.keys(D).forEach(d => { const x = D[d]; if (x && x.s) { D[d] = { ...x, ps: 1 }; if (x.l) { D[d].pf = 1; D[d].pq = x.q; } } });
}
function askLeave(d) {
  const m = S.month, lv = offOf(m).includes(d), n = plansOf(m).filter(p => p.days[d] && ((p.days[d].s && !p.days[d].l) || (p.days[d].ps && !p.days[d].pf))).length;
  TT().openModal(`${d} ${MON[mParts(m)[1]]} ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow(m, d)]}`, `<p style="margin:0">${lv ? `Make this a working day for every project?` : `Mark this as leave for every project?${n ? ` It is picked as a production day for ${n} project${n > 1 ? "s" : ""}; their quantity will be split across their other days.` : ""}`}</p>`,
    `<button class="btn pri" data-pd="leaveok" data-v="${d}">${lv ? "Make it a working day" : "Mark as leave"}</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
async function toggleLeave(d) {
  const m = S.month, off = [...offOf(m)], was = [...off], i = off.indexOf(d);
  let moved = 0;
  remember(`${i >= 0 ? "Working day" : "Leave"} on ${d} ${MON[mParts(m)[1]]}`, plansOf(m), { m, off: was });
  if (i >= 0) off.splice(i, 1); else {
    off.push(d); off.sort((a, b) => a - b);
    plansOf(m).forEach(p => { const x = p.days[d]; let ch = false; if (x && x.s && !x.l) { toggleCell(p, d, false); ch = true; } const y = p.days[d]; if (y && y.ps && !y.pf) { toggleCell(p, d, false, PK.pplan); ch = true; } if (ch) { moved++; queueSave(p, 50); } });
  }
  S.months.set(m, off); rerender();
  try { S.quiet = Date.now() + 4000; await api().pdSaveMonth(m, off); toast(`${d} ${MON[mParts(m)[1]]} is now ${i >= 0 ? "a working day" : "leave"}${moved ? `. Removed from ${moved} plan${moved > 1 ? "s" : ""} and split again` : ""}`); }
  catch (e) { S.months.set(m, was); rerender(); toast("Not saved: " + ((e && e.message) || "")); }
}
async function guard(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { toast((e && e.message) || "Something went wrong"); return false; } }

document.addEventListener("click", async e => {
  if (TT() && TT().view() !== "production") return;
  $$("details.pd-more[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest(".pd-menu button")) { d.open = false; if (d.classList.contains("pd-flt")) S.fltOpen = false; } });
  const pk = e.target.closest("[data-pd='cmpick']");
  if (pk) { const t = $("#pd-cmtxt"), u = people().find(x => x.id === pk.dataset.v); if (t && u) { const pos = t.selectionStart, pre = t.value.slice(0, pos).replace(/@([^\s@]{0,30})$/, "@" + (u.full_name || u.email) + " "); t.value = pre + t.value.slice(pos); t.dataset.ment = [...new Set([...(t.dataset.ment || "").split(",").filter(Boolean), u.id])].join(","); t.focus(); t.setSelectionRange(pre.length, pre.length); pk.parentNode.hidden = true; } return; }
  const a = e.target.closest("[data-pd]"); const h = e.target.closest("[data-pdday]");
  if (h && h.closest("#pd") && S.tab === "plan") { if (edDays()) askLeave(+h.dataset.pdday); else { S.pday = dateOf(S.month, +h.dataset.pdday); S.pl = "day"; ls.set("pd-pl", "day"); navPush(); rerender(); scrollTo(0, 0); } return; }
  const cc = e.target.closest("[data-pdc]");
  if (cc) { if (!e.target.closest(".pd-cin") && S.ptr !== "mouse" && Date.now() - (S.skipTap || 0) > 500) tapCell(cc); return; }
  if (!a) return;
  const k = a.dataset.pd, id = a.dataset.id, p = id && S.plans.find(x => x.id === id);
  const NEED = { add: "pd_plan", paste: "pd_plan", copy: "pd_plan", saveadd: "pd_plan", savepaste: "pd_plan", savecopy: "pd_plan", delplan: "pd_plan", usepb: "pd_plan", freeze: "pd_plan", freezeok: "pd_plan", xlsx: "pd_export", xlrep: "pd_export", pickall: "pd_days", pickrest: "pd_days", pickclear: "pd_days", unfix: "pd_days", newproj: "pd_projects", delproj: "pd_projects", qstep: "pd_actual", qset: "pd_actual" };
  if (NEED[k] && !can(NEED[k])) { toast("Your admin has not given you permission for this"); return; }
  if (k === "addbn" && !canBn()) { toast("Your admin has not given you permission for this"); return; }
  if (k === "tab") { if (a.tagName === "A") e.preventDefault(); const same = S.tab === a.dataset.v; S.tab = a.dataset.v; S.edit = false; ls.set("pd-tab", S.tab); navPush(); rerender(); if (!same) scrollTo(0, 0); }
  else if (k === "mode") { S.mode = a.dataset.v; S.edit = false; selClear(); rerender(); }
  else if (k === "editmode") { S.edit = !S.edit; selClear(); rerender(); }
  else if (k === "selpick") applySel("pick");
  else if (k === "selclear") applySel("clear");
  else if (k === "selnone") selClear();
  else if (k === "selset") { const v = ($("#pd-barnum") || {}).value || ""; if (v.trim() === "") { toast("Type a quantity first"); return; } applySel("set", v.trim()); }
  else if (k === "leaveok") { TT().closeModal(); toggleLeave(+a.dataset.v); }
  else if (k === "mprev" || k === "mnext") { S.month = mShift(S.month, k === "mprev" ? -1 : 1); S.edit = false; rerender(); }
  else if (k === "mnow") { S.month = mOf(now()); rerender(); }
  else if (k === "tprev" || k === "tnext") { S.tday = addD(S.tday || isoOf(now()), k === "tprev" ? -1 : 1); rerender(); }
  else if (k === "tnow") { S.tday = ""; rerender(); }
  else if (k === "sec") { const x = secHidden(), v = a.dataset.v; if (x.has(v)) x.delete(v); else x.add(v); ls.set("pd-secx", JSON.stringify([...x])); selClear(); rerender(); }
  else if (k === "dense") { S.dense = !S.dense; ls.set("pd-dense", S.dense ? "1" : "0"); rerender(); }
  else if (k === "undo") undoLast();
  else if (k === "fclear") { Object.assign(S, FLT0); saveFlt(); S.fltOpen = false; rerender(); }
  else if (k === "hist") openHistory(id || "");
  else if (k === "hundo") { const en = HIST[+a.dataset.v]; if (en) { if (!a.dataset.sure) { a.dataset.sure = 1; a.textContent = "Click again to confirm"; a.classList.add("danger"); return; } revertEntry(en); } }
  else if (k === "freeze") askFreeze();
  else if (k === "freezeok") { TT().closeModal(); freezeMonth(); }
  else if (k === "printfloor") openPrint(a.dataset.v || (S.tab === "plan" ? (todayD(S.month) > 0 && todayD(S.month) < 99 ? isoOf(now()) : dateOf(S.month, 1)) : isoOf(now())));
  else if (k === "printgo") { const d = ($("#pp-day") || {}).value || isoOf(now()), sp = +(($("#pp-span") || {}).value || 1), bl = !!($("#pp-blank") || {}).checked, bl2 = !!($("#pp-line") || {}).checked, cols = ["#pp-cu", "#pp-ic", "#pp-bn"].map(x => !!($(x) || {}).checked); TT().closeModal(); printFloor(d, sp, bl, bl2, ...cols); }
  else if (k === "share") openShare(a.dataset.v || isoOf(now()));
  else if (k === "sharepdf" || k === "dlpdf") { a.disabled = true; a.textContent = "Making the PDF..."; await sharePdf(a.dataset.v, k === "dlpdf"); a.disabled = false; a.innerHTML = k === "dlpdf" ? `${TT().ic("dl")} Download PDF` : `${TT().ic("share")} Share PDF`; }
  else if (k === "copysum") { try { await navigator.clipboard.writeText(dayText(a.dataset.v).replace(/\*/g, "")); toast("Summary copied"); } catch (err) { toast("Could not copy. Select the text and copy it."); } }
  else if (k === "cm") openComments(id, a.dataset.d !== undefined ? +a.dataset.d : undefined);
  else if (k === "cmall") { const p2 = S.plans.find(x => x.id === id); const box = $("#pd-cmsec"); if (p2 && box) box.innerHTML = cmThread(p2, undefined); }
  else if (k === "cmpost") {
    if (!p) return; const t = $("#pd-cmtxt"), body = ((t || {}).value || "").trim(); if (!body) { toast("Write the comment first"); return; }
    const dv = ($("#pd-cmday") || {}).value, ids = ((t.dataset.ment || "").split(",")).filter(Boolean).filter(uid => { const u = people().find(x => x.id === uid); return u && body.includes("@" + (u.full_name || u.email)); });
    a.disabled = true;
    try { const r = await api().pdAddComment({ plan_id: p.id, day: dv ? +dv : null, body, mentions: ids }); S.comments = [...S.comments, r]; S.quiet = Date.now() + 3000; cmRefresh(p); toast(ids.length ? `Posted. ${ids.length} ${ids.length > 1 ? "people" : "person"} will be told.` : "Comment posted"); if (TT().view() === "production") rerender(); }
    catch (err) { toast("Not posted: " + pdErr(err)); a.disabled = false; }
  }
  else if (k === "cmdel") { const c = S.comments.find(x => x.id === id); if (!c) return; if (!a.dataset.sure) { a.dataset.sure = 1; a.textContent = "Click again to delete"; return; }
    try { await api().pdDelComment(id); S.comments = S.comments.filter(x => x.id !== id); const p2 = S.plans.find(x => x.id === c.plan_id); if (p2) cmRefresh(p2); toast("Comment deleted"); } catch (err) { toast("Not deleted: " + pdErr(err)); } }
  else if (k === "viewsave") { const nm = (($("#pd-vname") || {}).value || "").trim(); if (!nm) { toast("Give the view a name"); return; }
    const cfg = { ...Object.fromEntries(Object.keys(FLT0).map(x => [x, S[x] || ""])), sort: S.sort };
    try { const r = await api().pdSaveView({ name: nm.slice(0, 60), cfg }); S.views = [...S.views, r]; TT().closeModal(); rerender(); toast(`View "${nm}" saved`); } catch (err) { toast("Not saved: " + pdErr(err)); } }
  else if (k === "viewdel") { try { await api().pdDelView(id); S.views = S.views.filter(v => v.id !== id); openViews(); rerender(); toast("View deleted"); } catch (err) { toast("Not deleted: " + pdErr(err)); } }
  else if (k === "viewgo") { TT().closeModal(); applyView(id); }
  else if (k === "qprev" || k === "qnext") { const n = addD(entryDay(), k === "qprev" ? -1 : 1); S.qday = n === isoOf(now()) || (cardsOn() && n > isoOf(now())) ? "" : n; S.qx = null; rerender(); }
  else if (k === "qnow") { S.qday = ""; S.qx = null; rerender(); }
  else if (k === "qline") { S.line = a.dataset.v; saveFlt(); rerender(); }
  else if (k === "qstep" || k === "qset") { const inp = $(`[data-pdi="${a.dataset.i}"]`); if (!inp) return; inp.value = k === "qset" ? a.dataset.v : Math.max(0, num(inp.value || 0) + (+a.dataset.v)); inp.dispatchEvent(new Event("change", { bubbles: true })); }
  else if (k === "goquick") { S.qday = a.dataset.v === isoOf(now()) ? "" : a.dataset.v; S.tab = "day"; ls.set("pd-tab", "day"); navPush(); rerender(); }
  else if (k === "goday") { S.qday = a.dataset.v === isoOf(now()) ? "" : a.dataset.v; S.qx = null; S.tab = "day"; ls.set("pd-tab", "day"); navPush(); rerender(); }
  else if (k === "elay") { ls.set("pd-el", a.dataset.v); S.qday = entryDay() === isoOf(now()) ? "" : entryDay(); S.qx = null; rerender(); }
  else if (k === "gomonth") { S.month = a.dataset.v; S.tab = "plan"; S.pl = "month"; ls.set("pd-tab", "plan"); ls.set("pd-pl", "month"); navPush(); rerender(); }
  else if (k === "goyear") { S.tab = "plan"; S.pl = "year"; S.pfy = 0; ls.set("pd-tab", "plan"); ls.set("pd-pl", "year"); navPush(); rerender(); scrollTo(0, 0); }
  else if (k === "plsub") { S.pl = a.dataset.v; ls.set("pd-pl", S.pl); S.edit = false; S.yedit = false; selClear(); navPush(); rerender(); }
  else if (k === "yprev" || k === "ynext") { S.pfy = (S.pfy || fyOf(mOf(now()))) + (k === "yprev" ? -1 : 1); rerender(); }
  else if (k === "ynow") { S.pfy = 0; rerender(); }
  else if (k === "yedit") { S.yedit = !S.yedit; rerender(); }
  else if (k === "ysplit") openSplit(id);
  else if (k === "ysplitok") { const c = ysCalc(id), fy = S.pfy || fyOf(mOf(now())); if (!c.n) { toast("Tick at least one month"); return; }
    a.disabled = true; a.textContent = "Saving...";
    try { for (const [m, v] of Object.entries(c.out)) await setMonthQty(id, m, v); if (S.hasTg && ($("#ys-keep") || {}).checked) await saveTarget(id, fy, c.T); TT().closeModal(); rerender(); toast(`${proj(id).code}: ${fmt(c.rest)} split over ${c.n} month${c.n > 1 ? "s" : ""}`); }
    catch (err) { toast("Not saved: " + pdErr(err)); a.disabled = false; a.textContent = "Split"; rerender(); } }
  else if (k === "yfill") { const fy = S.pfy || fyOf(mOf(now())); let n = 0; for (const r of yRows(fy)) { const sm = sum(r.P.map(yReq)); if (sm && tgOf(r.j.id, fy) === null) { try { await saveTarget(r.j.id, fy, sm); n++; } catch (err) { break; } } } rerender(); toast(n ? `${n} yearly target${n > 1 ? "s" : ""} filled from the months` : "Every project with months already has a target"); }
  else if (k === "dpprev" || k === "dpnext") { S.pday = addD(S.pday || isoOf(now()), k === "dpprev" ? -1 : 1); if (S.pday === isoOf(now())) S.pday = ""; rerender(); }
  else if (k === "dpnow") { S.pday = ""; rerender(); }
  else if (k === "qpe") openQPlan(a.dataset.id);
  else if (k === "qplanok") saveQPlan(a.dataset.id);
  else if (k === "qplan") { const v = a.dataset.v; S.tab = "plan"; S.pl = "day"; ls.set("pd-tab", "plan"); ls.set("pd-pl", "day"); S.pday = v === isoOf(now()) ? "" : v; S.month = v.slice(0, 8) + "01"; navPush(); rerender(); scrollTo(0, 0); }
  else if (k === "reload") { S.failed = ""; load(); rerender(); }
  else if (k === "close") TT().closeModal();
  else if (k === "edit") openEdit(id);
  else if (k === "add") openAdd();
  else if (k === "paste") openPaste();
  else if (k === "copy") openCopy();
  else if (k === "xlsx") openExport({ from: S.month, to: dateOf(S.month, dim(S.month)), label: mName(S.month) });
  else if (k === "xlrep") openExport(rangeNow());
  else if (k === "rmode") { rangeNow(); S.rp.mode = a.dataset.v; rerender(); }
  else if (k === "rprev" || k === "rnext") { const st = k === "rprev" ? -1 : 1, R = S.rp; if (R.mode === "day") R.day = addD(R.day, st); else if (R.mode === "week") R.day = addD(R.day, 7 * st); else if (R.mode === "month") S.month = mShift(S.month, st); rerender(); }
  else if (k === "usepb") { $("#pe-pend").value = a.dataset.v; }
  else if (k === "addbn") {
    if (!p) return; const v = ($("#pe-bnt").value || "").trim(); if (!v) { toast("Type the bottleneck"); return; }
    remember("Bottleneck", [p]); readEdit(p); const d = $("#pe-bnd").value; p.days[d] = { ...(p.days[d] || {}), b: v }; queueSave(p, 50); openEdit(p.id); rerender();
  }
  else if (k === "pickall" || k === "pickrest" || k === "pickclear" || k === "unfix") {
    if (!p) return; remember("Days changed", [p]); readEdit(p); const K = PK[a.dataset.k || "plan"];
    if (a.dataset.k === "pplan" && k !== "pickclear") ensurePP(p);
    if (k === "unfix") Object.values(p.days).forEach(x => { delete x[K.l]; delete x[K.q]; }); else pickDays(p, { pickall: "all", pickrest: "rest", pickclear: "clear" }[k], K);
    queueSave(p, 50); openEdit(p.id); rerender();
  }
  else if (k === "saveedit") { if (!p) return; remember(`${proj(p.project_id).code} edited`, [p]); readEdit(p); TT().closeModal(); rerender(); clearTimeout(saveQ.get(p.id)); await savePlan(p); toast("Saved"); }
  else if (k === "delplan") {
    if (!p) return; const j = proj(p.project_id), copy = { ...p };
    if (await guard(() => api().pdDeletePlan(p.id))) { S.plans = S.plans.filter(x => x.id !== p.id); TT().closeModal(); rerender();
      toast(`${j.code} removed from ${mName(p.month)}`, async () => { const { id: _, ...row } = copy; await insertPlan(row); rerender(); }); }
  }
  else if (k === "saveadd") {
    const m = S.month, picks = $$("[data-pka]").filter(i => i.checked).map(i => i.dataset.pka);
    const code = ($("#pa-code") || {}).value ? $("#pa-code").value.trim() : "", made = [];
    if (!picks.length && !code) { toast("Tick a project or type a new code"); return; }
    const ok = await guard(async () => {
      for (const pid of picks) { const q = num(($(`[data-pkq="${pid}"]`) || {}).value); made.push(await insertPlan({ project_id: pid, month: m, required: q, original: q, line: proj(pid).line || null, plan_type: todayD(m) > 1 && todayD(m) < 99 ? "Unplanned" : "Planned" })); }
      if (code) {
        let j = S.projects.find(x => x.code.toLowerCase() === code.toLowerCase());
        if (!j) { j = await api().pdSaveProject({ code, customer: ($("#pa-cust").value || "").trim() || null }); S.projects.push(j); }
        if (planFor(j.id, m)) throw new Error(`${j.code} is already in ${mName(m)}`);
        const q = num($("#pa-qty").value); made.push(await insertPlan({ project_id: j.id, month: m, required: q, original: q, line: j.line || null, plan_type: $("#pa-type").value }));
      }
    });
    if (ok) { TT().closeModal(); rerender(); toast(`${made.length} project${made.length > 1 ? "s" : ""} added. Now pick their production days.`); }
  }
  else if (k === "savepaste") {
    const m = S.month, txt = ($("#pd-paste") || {}).value || "", out = { add: 0, upd: 0, newp: 0, skip: [] };
    const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) { toast("Paste at least one line"); return; }
    const ok = await guard(async () => {
      for (const l of lines) {
        const f = (l.includes("\t") ? l.split("\t") : l.split(/\s*,\s*/)).map(x => x.trim());
        const code = f[0], q = f[1] !== undefined && f[1] !== "" ? num(f[1]) : null;
        if (!code || q === null || !/\d/.test(f[1])) { out.skip.push(l); continue; }
        const pr = PRI.includes((f[2] || "").toUpperCase()) ? f[2].toUpperCase() : null, ln = LINES.includes((f[3] || "").toUpperCase()) ? f[3].toUpperCase() : null;
        let j = S.projects.find(x => x.code.toLowerCase() === code.toLowerCase());
        if (!j) { j = await api().pdSaveProject({ code: code.slice(0, 80), line: ln }); S.projects.push(j); out.newp++; }
        const ex = planFor(j.id, m);
        if (ex) { ex.required = q; if (pr) ex.priority = pr; if (ln) ex.line = ln; await savePlan(ex); out.upd++; }
        else { await insertPlan({ project_id: j.id, month: m, required: q, original: q, priority: pr, line: ln || j.line || null }); out.add++; }
      }
    });
    if (ok) { TT().closeModal(); rerender(); toast(`${out.add} added, ${out.upd} updated${out.newp ? `, ${out.newp} new projects` : ""}${out.skip.length ? `. ${out.skip.length} line${out.skip.length > 1 ? "s" : ""} skipped (no quantity)` : ""}`); }
  }
  else if (k === "savecopy") {
    const m = S.month, carry = ($("#pc-carry") || {}).checked, ids = $$("[data-pcc]").filter(i => i.checked).map(i => i.dataset.pcc); let n = 0;
    const ok = await guard(async () => { for (const pid of ids) { const o = S.plans.find(x => x.id === pid); if (!o || planFor(o.project_id, m)) continue; await insertPlan({ project_id: o.project_id, month: m, priority: o.priority, line: o.line, status: o.status === "On Hold" ? "On Hold" : "Open", pending: carry ? calc(o).bal : 0, required: 0 }); n++; } });
    if (ok) { TT().closeModal(); rerender(); toast(`${n} project${n === 1 ? "" : "s"} copied. Type this month's quantities next.`); }
  }
  else if (k === "newproj") {
    const code = $("#pd-ncode").value.trim(); if (!code) { toast("Type a project code"); return; }
    if (S.projects.some(x => x.code.toLowerCase() === code.toLowerCase())) { toast("That code already exists"); return; }
    if (await guard(async () => { S.projects.push(await api().pdSaveProject({ code, customer: $("#pd-ncust").value.trim() || null, line: $("#pd-nline").value || null })); }, `${code} added`)) rerender();
  }
  else if (k === "delproj") {
    const j = proj(id), n = S.plans.filter(p => p.project_id === id).length;
    if (n && !confirmTwice(a)) return;
    if (await guard(() => api().pdDeleteProject(id), `${j.code} deleted`)) { S.projects = S.projects.filter(x => x.id !== id); S.plans = S.plans.filter(p => p.project_id !== id); rerender(); }
  }
});
/* a delete that also removes month plans needs a second click on the same button */
function confirmTwice(b) { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = "Click again to delete"; b.classList.add("danger"); setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = "Delete"; b.classList.remove("danger"); } }, 4000); return false; }

/* ---------- Excel-style selection in edit mode ----------
   Mouse: press and drag to select a block, Shift+click to extend. Touch: tap boxes to add or remove them.
   Then type a number (Enter applies it to every selected box), press Delete to clear, or use the bar below the grid. */
const SEL = { cells: new Set(), anchor: null, active: null, drag: false };
const cellKey = td => td.dataset.pdc;
const gridRows = () => $$("#pd .pd-wrap tbody tr[data-pdrow]").map(tr => tr.dataset.pdrow);
function selPaint() {
  $$("#pd .pd-wrap td[data-pdc]").forEach(td => { const k = cellKey(td); td.classList.toggle("xs", SEL.cells.has(k)); td.classList.toggle("xa", k === SEL.active); });
  selBar();
}
function selRect(a, b) {
  const rows = gridRows(), [ra, da] = a.split(":"), [rb, db] = b.split(":"), i1 = rows.indexOf(ra), i2 = rows.indexOf(rb);
  const out = new Set(); if (i1 < 0 || i2 < 0) return out;
  for (let i = Math.min(i1, i2); i <= Math.max(i1, i2); i++) for (let d = Math.min(+da, +db); d <= Math.max(+da, +db); d++) out.add(`${rows[i]}:${d}`);
  return out;
}
function selClear() { SEL.cells.clear(); SEL.anchor = SEL.active = null; selPaint(); }
function tapCell(td) {
  const k = cellKey(td); if (SEL.cells.has(k)) SEL.cells.delete(k); else SEL.cells.add(k);
  SEL.active = SEL.cells.has(k) ? k : [...SEL.cells].pop() || null; SEL.anchor = SEL.active; selPaint();
}
document.addEventListener("pointerdown", e => {
  S.ptr = e.pointerType;
  const td = e.target.closest && e.target.closest("#pd .pd-wrap td[data-pdc]");
  if (!td) { if (SEL.cells.size && !e.target.closest("#pd-bar, .modal, .pd-cin, .pd-fh, #pd .pd-wrap, #pd .pd-tools")) selClear(); return; }
  if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest(".pd-cin")) return;
  e.preventDefault();
  /* mouse: a click adds or removes one box; dragging adds a whole block; Shift+click adds the block from the last box */
  const k = cellKey(td);
  if (e.shiftKey && SEL.anchor) { SEL.cells = new Set([...SEL.cells, ...selRect(SEL.anchor, k)]); SEL.active = k; selPaint(); return; }
  SEL.drag = { from: k, base: new Set(SEL.cells), moved: false };
  $(".pd-wrap") && $(".pd-wrap").focus({ preventScroll: true });
});
const dragTo = k => { const g = SEL.drag; if (!g || (k === g.from && !g.moved)) return; g.moved = true; SEL.cells = new Set([...g.base, ...selRect(g.from, k)]); SEL.anchor = g.from; SEL.active = k; selPaint(); };
document.addEventListener("pointerover", e => {
  if (!SEL.drag || SEL.drag.touch) return; const td = e.target.closest && e.target.closest("#pd .pd-wrap td[data-pdc]"); if (td) dragTo(cellKey(td));
});
document.addEventListener("pointerup", () => {
  const g = SEL.drag; if (!g || g.touch) return; SEL.drag = null;
  if (!g.moved) { if (SEL.cells.has(g.from)) SEL.cells.delete(g.from); else SEL.cells.add(g.from); SEL.anchor = SEL.active = SEL.cells.has(g.from) ? g.from : [...SEL.cells].pop() || null; selPaint(); }
});
/* touch: tap adds or removes one box; press and hold a box, then slide, to add a whole block (a quick swipe still scrolls) */
const LP = { t: 0, x: 0, y: 0, td: null };
document.addEventListener("touchstart", e => {
  const td = e.target.closest && e.target.closest("#pd .pd-wrap td[data-pdc]"); if (!td || e.touches.length !== 1) return;
  const t = e.touches[0]; LP.x = t.clientX; LP.y = t.clientY; LP.td = td; clearTimeout(LP.t);
  LP.t = setTimeout(() => { SEL.drag = { from: cellKey(LP.td), base: new Set(SEL.cells), moved: false, touch: true }; SEL.cells.add(cellKey(LP.td)); SEL.anchor = SEL.active = cellKey(LP.td); selPaint(); if (navigator.vibrate) navigator.vibrate(15); }, 350);
}, { passive: true });
document.addEventListener("touchmove", e => {
  const t = e.touches[0];
  if (!SEL.drag || !SEL.drag.touch) { if (LP.t && Math.hypot(t.clientX - LP.x, t.clientY - LP.y) > 8) { clearTimeout(LP.t); LP.t = 0; } return; }
  e.preventDefault();
  const el = document.elementFromPoint(t.clientX, t.clientY), td = el && el.closest && el.closest("#pd .pd-wrap td[data-pdc]"); if (td) dragTo(cellKey(td));
}, { passive: false });
const touchEnd = () => { clearTimeout(LP.t); LP.t = 0; if (SEL.drag && SEL.drag.touch) { SEL.drag = null; S.skipTap = Date.now(); } };
document.addEventListener("touchend", touchEnd); document.addEventListener("touchcancel", touchEnd);
document.addEventListener("dblclick", e => { if (S.ptr !== "mouse") return; const td = e.target.closest && e.target.closest("#pd .pd-wrap td[data-pdc]"); if (td) { SEL.cells = new Set([cellKey(td)]); SEL.anchor = SEL.active = cellKey(td); selPaint(); cellType(""); } });
document.addEventListener("keydown", e => {
  if (!SEL.cells.size || !S.edit || TT().view() !== "production") return;
  const t = e.target; if (t && t.matches && t.matches("input, textarea, select") ) return;
  if ($("#modal.open")) return;
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); applySel("clear"); }
  else if (e.key === "Escape") { e.preventDefault(); selClear(); }
  else if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); cellType(""); }
  else if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); cellType(e.key); }
  else if (e.key === " " && isPlan(S.mode)) { e.preventDefault(); applySel("pick"); }
  else if (e.key.startsWith("Arrow") && SEL.active) { e.preventDefault(); moveActive(e.key, e.shiftKey); }
});
function moveActive(key, extend) {
  const rows = gridRows(), [r, d] = SEL.active.split(":"), n = dim(S.month); let i = rows.indexOf(r), dd = +d;
  if (key === "ArrowUp") i = Math.max(0, i - 1); else if (key === "ArrowDown") i = Math.min(rows.length - 1, i + 1); else if (key === "ArrowLeft") dd = Math.max(1, dd - 1); else dd = Math.min(n, dd + 1);
  const k = `${rows[i]}:${dd}`; SEL.active = k; if (extend) SEL.cells = selRect(SEL.anchor, k); else { SEL.cells = new Set([k]); SEL.anchor = k; }
  selPaint(); const td = $(`#pd .pd-wrap td[data-pdc="${k}"]`); if (td) td.scrollIntoView({ block: "nearest", inline: "nearest" });
}
/* type into the active box; Enter puts the number in every selected box */
function cellType(first) {
  const td = SEL.active && $(`#pd .pd-wrap td[data-pdc="${SEL.active}"]`); if (!td) return;
  const [id, d] = SEL.active.split(":"), p = S.plans.find(x => x.id === id); if (!p) return;
  const x = p.days[d] || {}, cc = calc(p), cur = S.mode === "plan" ? (x.s ? cc.plan[d] || "" : "") : S.mode === "pplan" ? (cc.psel.includes(+d) ? cc.pplan[d] || "" : "") : (x[S.mode] ?? "");
  td.innerHTML = `<input class="pd-cin" inputmode="numeric" value="${first !== "" ? first : cur}" aria-label="Quantity">`;
  const i = td.querySelector("input"); i.focus(); if (first === "") i.select(); else i.setSelectionRange(i.value.length, i.value.length);
  let done = false;
  const finish = (save, move) => { if (done) return; done = true; if (save) applySel("set", i.value.trim()); else rerender(); if (move) moveActive("ArrowDown", false); };
  i.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); finish(true, SEL.cells.size === 1); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } else if (e.key === "Tab") { e.preventDefault(); finish(true); moveActive("ArrowRight", false); } });
  i.addEventListener("blur", () => finish(true));
}
function applySel(op, val) {
  const f = S.mode, by = new Map(), K = PK[f];
  SEL.cells.forEach(k => { const [id, d] = k.split(":"); if (!by.has(id)) by.set(id, []); by.get(id).push(+d); });
  const n = SEL.cells.size;
  remember(`${op === "pick" ? "Picked days" : op === "clear" ? "Cleared" : "Set " + val} (${n} box${n > 1 ? "es" : ""})`, [...by.keys()].map(id => S.plans.find(x => x.id === id)));
  let changed = 0;
  by.forEach((ds, id) => { const p = S.plans.find(x => x.id === id); if (!p) return; const off = offOf(p.month);
    if (isPlan(f)) {
      if (f === "pplan") ensurePP(p);
      if (op === "pick") { const work = ds.length > 1 ? ds.filter(d => !off.includes(d)) : ds, all = work.every(d => p.days[d] && p.days[d][K.s]);
        work.forEach(d => { if (all) toggleCell(p, d, false, K); else { const x = { ...(p.days[d] || {}), [K.s]: 1 }; delete x[K.l]; delete x[K.q]; p.days[d] = x; } }); }
      else if (op === "clear" || (op === "set" && (val === "" || num(val) <= 0))) { if (op === "set" && val === "" && ds.every(d => !(p.days[d] && p.days[d][K.s]))) return; ds.forEach(d => toggleCell(p, d, false, K)); }
      else if (op === "set") ds.forEach(d => { p.days[d] = { ...(p.days[d] || {}), [K.s]: 1, [K.l]: 1, [K.q]: num(val) }; });
    } else {
      ds.forEach(d => { const x = { ...(p.days[d] || {}) };
        if (op === "clear" || (op === "set" && val === "")) delete x[f]; else if (op === "set") x[f] = Math.max(0, num(val)); else return;
        if (Object.keys(x).length) p.days[d] = x; else delete p.days[d]; });
    }
    changed++; queueSave(p, 300); });
  rerender(); if (changed && op === "clear") toast(`Cleared ${n} box${n > 1 ? "es" : ""}`, undoLast); else if (!changed) UNDO.pop();
}
function selBar() {
  let bar = $("#pd-bar"); const n = SEL.cells.size;
  if (!n || !S.edit || S.tab !== "plan") { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement("div"); bar.id = "pd-bar"; const host = $("#pd"); if (!host) return; host.appendChild(bar); }
  const plan = isPlan(S.mode);
  bar.innerHTML = `<b>${n} box${n > 1 ? "es" : ""} selected</b>
    ${plan ? `<button class="btn sm" data-pd="selpick">Pick / unpick days</button>` : ""}
    <span class="pd-barset"><input id="pd-barnum" inputmode="numeric" placeholder="${plan ? "Fixed qty" : "Qty"}" aria-label="Quantity for the selected boxes"><button class="btn sm" data-pd="selset">Set</button></span>
    <button class="btn sm danger" data-pd="selclear">Clear</button><button class="btn sm ghost icon" data-pd="selnone" aria-label="Unselect" title="Unselect (Esc)">×</button>`;
}

/* typing numbers in the grid or the daily entry */
document.addEventListener("change", e => {
  const i = e.target;
  if (i.matches && i.matches("[data-pdi]")) {
    const [id, d, f0] = i.dataset.pdi.split(":"), f = f0 || S.mode, p = S.plans.find(x => x.id === id); if (!p) return;
    const raw = i.value.trim(), x = { ...(p.days[d] || {}) };
    remember(`${proj(p.project_id).code} ${f === "ap" ? "produced" : "dispatched"} on ${d}`, [p]);
    if (raw === "") delete x[f]; else { x[f] = Math.max(0, num(raw)); i.value = x[f]; }
    if (Object.keys(x).length) p.days[d] = x; else delete p.days[d];
    queueSave(p, 300);
    if (S.tab === "day" && cardsOn()) qPatch(i, +d);
    else if (S.tab === "day") {
      const ds = $("[data-pdday-sum]"); if (ds) { const ids = new Set($$("#pd tbody tr[data-pdrow]").map(r => r.dataset.pdrow)); ds.innerHTML = daySum(rowsFor(p.month).filter(x => ids.has(x.p.id)), +d); } }
    else patchRow(p);
    return;
  }
  if (i.matches && i.matches("[data-ypm]")) {
    if (!can("pd_plan")) { toast("Your admin has not given you permission for this"); return; }
    const [pid, m] = i.dataset.ypm.split(":"), raw = i.value.trim(), v = raw === "" ? 0 : Math.max(0, num(raw)), p = planFor(pid, m);
    if (raw === "" && !p) return; i.value = raw === "" ? "" : v;
    setMonthQty(pid, m, v).then(() => { S.stale = true; ySum(pid); }).catch(err => { toast("Not saved: " + pdErr(err)); S.stale = true; });
    return;
  }
  if (i.matches && i.matches("[data-ytg]")) {
    const pid = i.dataset.ytg, raw = i.value.trim(), fy = S.pfy || fyOf(mOf(now()));
    saveTarget(pid, fy, raw === "" ? null : Math.max(0, num(raw))).then(() => { S.stale = true; ySum(pid); }).catch(() => { S.stale = true; });
    return;
  }
  if (i.matches && i.matches("[data-dpq]")) {
    if (!can("pd_days")) { toast("Your admin has not given you permission for this"); return; }
    const [id, d, k] = i.dataset.dpq.split(":"), p = S.plans.find(x => x.id === id); if (!p) return;
    const K = PK[k], raw = i.value.trim();
    remember(`${proj(p.project_id).code} ${k === "pplan" ? "production" : "dispatch"} plan on ${d}`, [p]);
    if (k === "pplan") ensurePP(p);
    if (raw === "") toggleCell(p, d, false, K); else p.days[d] = { ...(p.days[d] || {}), [K.s]: 1, [K.l]: 1, [K.q]: Math.max(0, num(raw)) };
    queueSave(p, 200); S.stale = true; return;
  }
  if (i.matches && i.matches("[data-pdt]")) {
    const [id, d, f] = i.dataset.pdt.split(":"), p = S.plans.find(x => x.id === id); if (!p) return;
    remember(`${proj(p.project_id).code} ${f === "b" ? "problem" : "invoice"} on ${d}`, [p]);
    const v = i.value.trim(), x = { ...(p.days[d] || {}) }; if (v) x[f] = v.slice(0, 200); else delete x[f];
    if (Object.keys(x).length) p.days[d] = x; else delete p.days[d]; queueSave(p, 300); if (S.tab === "day" && cardsOn()) qPatch(i, +d); return;
  }
  if (i.matches && i.matches("[data-pdf]")) {
    const k = i.dataset.pdf;
    if (k === "day") { if (i.value) { S.qday = i.value === isoOf(now()) ? "" : i.value; S.qx = null; } }
    else if (k === "fy") S.fy = +i.value;
    else if (k === "tday") { if (i.value) S.tday = i.value === isoOf(now()) ? "" : i.value; }
    else if (k === "rday") { if (i.value) S.rp.day = i.value; }
    else if (k === "pday") { if (i.value) S.pday = i.value === isoOf(now()) ? "" : i.value; }
    else if (k === "rfy") S.rp.fy = +i.value;
    else if (k === "rfrom" || k === "rto") { if (i.value) S.rp[k === "rfrom" ? "from" : "to"] = i.value; }
    else if (k === "view") { const v = i.value; i.value = ""; if (!v) return; if (v === "__save") openSaveView(); else if (v === "__manage") openViews(); else applyView(v); return; }
    else if (k === "qadd") { if (i.value) qAdd(i.value); }
    else { S[k] = i.value; if (k === "sort") ls.set("pd-sort", i.value); else { saveFlt(); S.fltOpen = true; } }
    i.blur(); rerender(); return;
  }
  if (i.matches && i.matches("[data-pjf]")) {
    const tr = i.closest("[data-pj]"), j = S.projects.find(x => x.id === tr.dataset.pj); if (!j) return;
    const f = i.dataset.pjf, v = f === "active" ? i.checked : f === "opening_fg" ? (i.value.trim() === "" ? null : Math.max(0, num(i.value))) : i.value.trim() || null;
    if (f === "code" && !v) { i.value = j.code; toast("A project needs a code"); return; }
    if (f === "code" && S.projects.some(x => x.id !== j.id && x.code.toLowerCase() === v.toLowerCase())) { i.value = j.code; toast("That code already exists"); return; }
    const old = j[f]; j[f] = v; S.quiet = Date.now() + 4000;
    api().pdSaveProject({ id: j.id, [f]: v }).then(() => { toast("Saved"); if (f === "opening_fg") rerender(); }).catch(err => { j[f] = old; i.value = old ?? ""; toast("Not saved: " + ((err && err.message) || "")); });
  }
});
function qPatch(i, d) {
  const card = i.closest("[data-qrow]"), ok = card && card.querySelector(".pd-qok");
  if (ok) { ok.textContent = "Saving..."; clearTimeout(ok._t); ok._t = setTimeout(() => { ok.innerHTML = `${TT().ic("check")} Saved`; }, 900); }
  const ids = new Set($$("[data-qrow]").map(c => c.dataset.qrow)), L = S.plans.filter(p => ids.has(p.id)).map(p => ({ p, c: calc(p) }));
  const tt = $("[data-qtot]"); if (tt) tt.innerHTML = qTot(L, d, sum(L.map(r => counts(r.p) ? r.c.pplan[d] || 0 : 0)), sum(L.map(r => counts(r.p) && (r.p.days[d] || {}).s ? r.c.plan[d] || 0 : 0)));
}
/* search: filters as you type, keeps the cursor in the box */
document.addEventListener("input", e => {
  const i = e.target; if (!i.matches || !i.matches("[data-pdsearch]")) return;
  clearTimeout(S.qt); S.qt = setTimeout(() => { S.q = i.value; saveFlt(); const pos = i.selectionStart; S.force = true; try { rerender(); } finally { S.force = false; } const n = $("[data-pdsearch]"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } }, 250);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && e.target.matches && e.target.matches("[data-pdsearch]") && e.target.value) { e.target.value = ""; S.q = ""; saveFlt(); rerender(); } });
/* Enter in the grid moves down to the same day of the next project, like Excel */
document.addEventListener("keydown", e => {
  const i = e.target; if (!i.matches || !i.matches(".pd-in")) return;
  if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = $$(".pd-in"), col = i.closest("td").cellIndex, rows = $$("#pd tbody tr"), r = rows.indexOf(i.closest("tr"));
  const next = rows[r + (e.key === "ArrowUp" ? -1 : 1)]; if (!next) return;
  const t = next.cells[col] && next.cells[col].querySelector(".pd-in"); if (t && all.includes(t)) { e.preventDefault(); i.dispatchEvent(new Event("change", { bubbles: true })); t.focus(); t.select(); }
});
/* sign out waits for any change still waiting to be saved */
async function flush() {
  const ids = [...saveQ.keys()]; saveQ.forEach(t => clearTimeout(t));
  await Promise.all(ids.map(id => { const p = S.plans.find(x => x.id === id); return p ? savePlan(p) : null; }));
  for (let i = 0; i < 40 && S.saving > 0; i++) await new Promise(r => setTimeout(r, 100));
}
addEventListener("beforeunload", e => { if (saveQ.size || S.saving) { saveQ.forEach((t, id) => { clearTimeout(t); const p = S.plans.find(x => x.id === id); if (p) savePlan(p); }); e.preventDefault(); } });

/* ---------- Excel download: pick what goes in; laid out like the Dynolt tracker workbook ---------- */
const XSECT = [["summary", "Summary numbers", ""], ["charts", "Charts", ""], ["projects", "Project-wise table", "One row per project, with the columns ticked below"], ["daywise", "Day-wise totals", "Plan, produced and dispatched for each day (each month for long periods)"],
  ["gplan", "Plan by day", "Project x day grid of the day plan (by month for long periods)"], ["gprod", "Produced by day", "Project x day grid of produced quantities (by month for long periods)"], ["gdisp", "Dispatched by day", "Project x day grid of dispatched quantities (by month for long periods)"], ["attain", "Plan vs actual", "Production and dispatch against plan (and the frozen baseline), day by day and week by week"], ["fg", "Finished goods", "Finished goods in the plant at the end of the period, with the oldest unit's age"], ["invoices", "Dispatch log", "Every dispatch with its invoice or DC number"], ["bottlenecks", "Bottlenecks", "Day-wise bottlenecks and critical points"]];
const XCOLS = [
  ["priority", "Priority", 9, "t", r => r.p.priority || ""], ["pend", "PM Pending Qty.", 11, "n", r => r.pend, "open"], ["tm", "TM Required Qty.", 11, "n", r => r.tm, "open"],
  ["orig", "Original TM Qty.", 11, "n", r => r.hasOrig ? r.orig : null, "open"], ["rev", "Revision", 10, "r", r => r.rev, "open"], ["tgt", "Total Required Qty.", 12, "n", r => r.tgt, "open"],
  ["pplanq", "Production Plan Qty. (period)", 12, "n", r => r.pplan, "sum"], ["plan", "Dispatch Plan Qty. (period)", 12, "n", r => r.plan, "sum"], ["ap", "Produced Qty.", 11, "n", r => r.ap, "sum"], ["ad", "Dispatched Qty.", 11, "n", r => r.ad, "sum"],
  ["rplan", "Remaining to Plan Qty.", 12, "n", r => r.open ? r.rplan || 0 : null, "open"], ["rprod", "Remaining to Produce Qty.", 12, "n", r => r.open ? r.rprod || 0 : null, "open"], ["bal", "Remaining to Dispatch Qty.", 12, "n", r => r.open ? r.bal : null, "open"], ["pct", "% Completed", 11, "p", null, "pct"], ["need", "PDD Qty. (per day needed)", 12, "n", r => r.open && r.need ? r.need : null, "open"],
  ["patt", "Production vs Plan % (days done)", 12, "p", r => r.dueP ? r.apDue / r.dueP : null, "none"], ["datt", "Dispatch vs Plan % (days done)", 12, "p", r => r.dueD ? r.adDue / r.dueD : null, "none"],
  ["fg", "FG Stock (end of period)", 11, "n", r => r.fg || null, "sum"], ["fgage", "Oldest FG (days)", 10, "n", r => r.fg > 0 ? r.fgAge : null, "none"],
  ["status", "Status", 11, "t", r => Object.keys(r.st).join(", ")], ["line", "Line", 7, "t", r => r.p.line || r.j.line || ""], ["incharge", "In Charge", 18, "t", r => r.p.in_charge || ""],
  ["prodDays", "Days with Production", 11, "n", r => r.prodDays], ["last", "Last Dispatch", 12, "d", r => r.last || null], ["start", "Expected Start", 12, "d", r => r.p.start_date || null], ["end", "Expected Completion", 12, "d", r => r.p.end_date || null],
  ["material", "Material Status", 24, "w", r => r.p.material || ""], ["remark", "Remark", 34, "w", r => r.p.remark || ""], ["critical", "Critical Points to Track", 34, "w", r => r.p.critical || ""],
  ["name", "Project Name", 34, "w", r => r.j.name || ""], ["customer", "Customer", 26, "w", r => r.j.customer || ""], ["ptype", "Plan Type", 11, "t", r => r.unpl ? "Unplanned" : "Planned"]];
const XDEF = { s: ["summary", "charts", "projects", "daywise", "gprod", "gdisp", "attain", "fg", "invoices", "bottlenecks"], c: ["priority", "pend", "tm", "tgt", "pplanq", "ap", "ad", "rplan", "rprod", "bal", "patt", "datt", "fg", "pct", "need", "status", "line", "incharge", "material", "remark", "critical"], closed: true };
function openExport(g) {
  DOC.choose({ key: "pd-rep", title: `Production report, ${g.label}`, formats: ["pdf", "xlsx"], groups: [{ k: "s", title: "Contents", def: XDEF.s, items: XSECT.map(x => [x[0], x[1]]) }, { k: "c", title: "Project-wise columns", only: "xlsx", def: XDEF.c, items: XCOLS.map(x => [x[0], x[1]]) }, { k: "o", title: "Projects", def: ["closed"], items: [["closed", "Include closed and cancelled projects"]] }],
    go: c => c.f === "xlsx" ? buildExcel(g, { s: c.s, c: c.c, closed: c.o.includes("closed") }) : periodDoc(g, c.s, c.o.includes("closed")) });
}
/* charts of a period, used on the pages and in the documents */
function periodCharts(D) {
  const long = D.days.length > 62, B = long ? D.months.map(m => { const X = D.days.filter(x => x.m === m); return { l: MON[mParts(m)[1]], t: mName(m), pp: sum(X.map(x => x.pplan)), plan: sum(X.map(x => x.plan)), ap: sum(X.map(x => x.ap)), ad: sum(X.map(x => x.ad)), done: X.some(x => x.done) }; }) : D.days.map(x => ({ l: String(x.d), t: fmtD(x.iso), pp: x.pplan, plan: x.plan, ap: x.ap, ad: x.ad, done: x.done }));
  const cum = (k, stop) => { let a = 0; return B.map(x => stop && !x.done ? null : (a += x[k])); }, L = B.map(x => x.l), full = B.map(x => x.t), R = D.R.filter(r => r.ap || r.ad || r.pplan || r.plan);
  const cu = new Map(); R.forEach(r => { const k = r.j.customer || r.j.code; cu.set(k, (cu.get(k) || 0) + r.ad); }); const CL = [...cu].filter(x => x[1]).sort((a, b) => b[1] - a[1]), top = CL.slice(0, 5), rest = sum(CL.slice(5).map(x => x[1]));
  const O = D.R.filter(r => r.open), rq = sum(O.map(r => r.tgt)), di = sum(O.map(r => r.ad)), pr = Math.max(0, sum(O.map(r => r.ap)) - di);
  const S = [{ name: "Dispatch plan", color: "c1" }, { name: "Produced", color: "c2" }, { name: "Dispatched", color: "c3" }], out = {};
  if (B.length > 1) { out.day = [long ? "Month by month" : "Day by day", { type: "cols", h: 250, labels: L, full, series: [{ ...S[0], values: B.map(x => x.plan) }, { ...S[1], values: B.map(x => x.ap) }, { ...S[2], values: B.map(x => x.ad) }] }, true];
    out.cum = ["Running total", { type: "lines", h: 230, labels: L, full, series: [{ ...S[0], values: cum("plan") }, { ...S[1], values: cum("ap", 1) }, { ...S[2], values: cum("ad", 1) }] }]; }
  if (rq) out.req = ["Required quantity", { type: "donut", h: 210, center: [pctTxt(di, rq), "dispatched"], parts: [{ name: "Dispatched", value: di, color: "c3" }, { name: "Produced, not sent", value: Math.min(pr, Math.max(0, rq - di)), color: "c2" }, { name: "To produce", value: Math.max(0, rq - di - pr), color: "rest" }] }];
  if (R.length) out.proj = ["Plan against actual by project", { type: "hbar", series: S, rows: R.slice().sort((a, b) => b.plan - a.plan || b.ad - a.ad).slice(0, 10).map(r => ({ name: r.j.code, values: [r.plan, r.ap, r.ad] })) }];
  if (CL.length) out.cust = ["Dispatched by customer", { type: "donut", h: 210, center: [fmt(sum(CL.map(x => x[1]))), "units"], parts: [...top.map(([name, value], i) => ({ name, value, color: "c" + (i + 1) })), ...(rest ? [{ name: "Others", value: rest, color: "rest" }] : [])] }];
  return out;
}
const chartRow = (C, L, wide) => { const X = L.map(k => C[k]).filter(Boolean); return X.length ? `<div class="dv-row${wide ? " wide" : ""}">${X.map(c => DV.card(c[0], c[1])).join("")}</div>` : ""; };
/* production report as PDF. A day, a week, a month and a year all use this one format. */
async function periodDoc(g, sec, closed, asFile) {
  FGC.clear(); const D = rangeData(g.from, g.to), has = k => sec.includes(k), R = D.R.filter(r => closed || r.open || r.ap || r.ad || r.p.status === "On Hold").sort((a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1) || byRating(a.j, b.j)), O = R.filter(r => r.open), T = k => sum(R.map(r => r[k])), To = k => sum(O.map(r => r[k] || 0)), long = D.days.length > 62, one = D.days.length === 1, C = periodCharts(D), n = v => v ? fmt(v) : "-", U = s => s ? xdate(s) : null;
  const tables = [];
  if (has("projects")) tables.push({ title: "Project-wise", head: ["Project", "Customer", "Required", "Prod. plan", "Produced", "vs plan", "Disp. plan", "Dispatched", "vs plan", "To dispatch", "FG stock", "Status"], right: [2, 3, 4, 5, 6, 7, 8, 9, 10], w: { 0: 38, 1: 46 },
    rows: R.map(r => [r.j.code, r.j.customer || "", n(r.tgt), n(r.pplan), n(r.ap), pctTxt(r.apDue, r.dueP), n(r.plan), n(r.ad), pctTxt(r.adDue, r.dueD), r.open ? n(r.bal) : "-", n(r.fg), Object.keys(r.st).join(", ")]), foot: ["Total", "", fmt(To("tgt")), fmt(T("pplan")), fmt(T("ap")), pctTxt(T("apDue"), T("dueP")), fmt(T("plan")), fmt(T("ad")), pctTxt(T("adDue"), T("dueD")), fmt(To("bal")), fmt(sum(R.filter(r => r.fg > 0).map(r => r.fg))), ""] });
  const BK = long ? D.months.map(m => { const X = D.days.filter(x => x.m === m); return { l: mName(m), s: MON[mParts(m)[1]], X }; }) : D.days.map(x => ({ l: `${fmtD(x.iso).slice(0, -5)} ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.iso).getDay()]}`, s: String(x.d), X: [x] }));
  if (has("daywise") && !one) { let a = 0, b = 0; tables.push({ title: long ? "Month-wise totals" : "Day-wise totals", head: [long ? "Month" : "Day", "Production plan", "Dispatch plan", "Produced", "Dispatched", "Produced so far", "Dispatched so far"], right: [1, 2, 3, 4, 5, 6], rows: BK.map(k => { const s = f => sum(k.X.map(x => x[f])); a += s("ap"); b += s("ad"); return [k.l + (k.X.length === 1 && k.X[0].off ? " (leave)" : ""), n(s("pplan")), n(s("plan")), n(s("ap")), n(s("ad")), fmt(a), fmt(b)]; }), foot: ["Total", fmt(sum(D.days.map(x => x.pplan))), fmt(sum(D.days.map(x => x.plan))), fmt(a), fmt(b), "", ""] }); }
  const val = (r, X, f) => sum(X.map(x => { const p = planFor(r.j.id, x.m); if (!p) return 0; const y = p.days[x.d] || {}; return f === "plan" ? (counts(p) && y.s ? calc(p).plan[x.d] || 0 : 0) : num(y[f]); }));
  if (!one) [["gplan", "Dispatch plan", "plan"], ["gprod", "Produced", "ap"], ["gdisp", "Dispatched", "ad"]].forEach(([k, l, f]) => { if (!has(k)) return; const V = R.map(r => [r.j.code, ...BK.map(b => val(r, b.X, f))]).filter(v => v.slice(1).some(Boolean)); tables.push({ title: `${l} by ${long ? "month" : "day"}`, size: BK.length > 20 ? 7 : 8, head: ["Project", ...BK.map(b => b.s), "Total"], right: BK.map((_, i) => i + 1).concat(BK.length + 1), w: BK.length > 20 ? { 0: 30 } : {}, tight: BK.length > 20, rows: V.map(v => [v[0], ...v.slice(1).map(x => x ? fmt(x) : ""), fmt(sum(v.slice(1)))]), foot: ["Total", ...BK.map((_, i) => { const s = sum(V.map(v => v[i + 1])); return s ? fmt(s) : ""; }), fmt(sum(V.map(v => sum(v.slice(1)))))] }); });
  if (has("attain") && !one) { const W = weeksOf(D.days).map(w => [w.lab, aggD(w.X)]).filter(w => w[1].n); if (W.length) { const q = aggD(D.days), rw = (l, a) => [l, fmt(a.pp), fmt(a.ap), pctTxt(a.apP, a.pp), fmt(a.dp), fmt(a.ad), pctTxt(a.adP, a.dp), ...(D.hasBase ? [fmt(a.bd), pctTxt(a.adB, a.bd)] : [])]; tables.push({ title: "Plan against actual, week by week (days done)", head: ["Week", "Production plan", "Produced", "vs plan", "Dispatch plan", "Dispatched", "vs plan", ...(D.hasBase ? ["Baseline", "vs baseline"] : [])], right: [1, 2, 3, 4, 5, 6, 7, 8], rows: W.map(w => rw(w[0], w[1])), foot: rw("Total", q) }); } }
  if (has("fg")) tables.push({ title: `Finished goods in the plant on ${fmtD(D.upto)}`, head: ["Project", "Customer", "Units", "Oldest unit (days)"], right: [2, 3], rows: R.filter(r => r.fg).sort((a, b) => b.fgAge - a.fgAge).map(r => [r.j.code, r.j.customer || "", fmt(r.fg), r.fg > 0 ? String(r.fgAge || 0) : "-"]), empty: "No finished goods waiting." });
  if (has("invoices")) tables.push({ title: "Dispatch log", head: ["Date", "Project", "Customer", "Quantity", "Invoice / DC no."], right: [3], rows: D.invs.map(([d, j, q, inv]) => [fmtD(d), j.code, j.customer || "", fmt(q), inv]), empty: "No dispatches with an invoice number." });
  if (has("bottlenecks")) tables.push({ title: "Bottlenecks", head: ["Date", "Project", "Bottleneck", "Critical points"], w: { 0: 24, 1: 42 }, rows: D.bns.map(([d, j, b, c]) => [fmtD(d), j.code, b, c]), empty: "No bottlenecks recorded." });
  const pc = (a, b) => b && a / b < .9 ? "warn" : "";
  return DOC.build({ title: "Production & dispatch report", sub: `${g.label}   |   ${pl(R.length, "project")}`, landscape: true, file: `Dynolt production report ${one ? g.from : `${g.from} to ${g.to}`}`, asFile,
    tiles: has("summary") ? [["Required", fmt(To("tgt")), "open projects"], ["Production plan", fmt(T("pplan"))], ["Produced", fmt(T("ap")), `${pctTxt(T("apDue"), T("dueP"))} of plan, days done`, pc(T("apDue"), T("dueP"))], ["Dispatch plan", fmt(T("plan"))], ["Dispatched", fmt(T("ad")), `${pctTxt(T("adDue"), T("dueD"))} of plan, days done`, pc(T("adDue"), T("dueD"))], ["FG in plant", fmt(sum(R.filter(r => r.fg > 0).map(r => r.fg))), fmtD(D.upto)]] : [],
    charts: has("charts") ? (one ? [C.proj, C.cust] : [C.day, C.cum, C.req, C.proj, C.cust]).filter(Boolean) : [], tables }, "pdf");
}
const xdate = s => new Date(s + "T00:00:00Z");
const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
async function buildExcel(g, o) {
  {
    const wb = await DOC.workbook(), D = rangeData(g.from, g.to), long = D.days.length > 62;
    const R = D.R.filter(r => o.closed || r.open || r.ap || r.ad || r.p.status === "On Hold").sort((a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1) || byRating(a.j, b.j));
    const NAVY = "FF1F3864", LINE = "FFC9D3E3", AR = "Arial";
    const fill = c => ({ type: "pattern", pattern: "solid", fgColor: { argb: c } });
    const bd = { top: { style: "thin", color: { argb: LINE } }, left: { style: "thin", color: { argb: LINE } }, bottom: { style: "thin", color: { argb: LINE } }, right: { style: "thin", color: { argb: LINE } } };
    const NUM = '#,##0;-#,##0;"-"', PCT = '0%;-0%;"-"', REV = '+#,##0;-#,##0;"-"', DT = "dd-mmm-yy";
    const U = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
    const sheet = (name, title, widths) => {
      const ws = wb.addWorksheet(name, { views: [{ showGridLines: false }], properties: { defaultRowHeight: 18 } });
      widths.forEach((w, i) => ws.getColumn(i + 1).width = w);
      DOC.head(wb, ws, title, g.from === g.to ? g.label : `${g.label} (${fmtD(g.from)} to ${fmtD(g.to)})`, widths.length); DOC.page(ws, { repeat: 5 }); return ws;
    };
    const header = (ws, row, labels) => { labels.forEach((l, i) => { const c = ws.getCell(row, i + 1); c.value = l; c.font = { name: AR, size: 10, bold: true, color: { argb: "FFFFFFFF" } }; c.fill = fill(NAVY); c.border = bd; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; }); ws.getRow(row).height = 39; };
    const totalRow = (ws, row, n) => { for (let i = 1; i <= n; i++) { const c = ws.getCell(row, i); c.font = { name: AR, size: 10, bold: true }; c.fill = fill("FFDDEBF7"); c.border = bd; c.alignment = { horizontal: i === 2 ? "left" : "center", vertical: "middle" }; } ws.getCell(row, 1).value = "TOTAL"; ws.getRow(row).height = 22; };
    const dataCell = (c, kind, grey, band) => { c.font = { name: AR, size: 10, color: grey ? { argb: "FFA6A6A6" } : undefined }; c.border = bd; if (band) c.fill = fill("FFF5F8FC");
      c.alignment = { horizontal: kind === "w" || kind === "code" ? "left" : "center", vertical: "middle", wrapText: kind === "w" };
      if (kind === "n") c.numFmt = NUM; else if (kind === "p") c.numFmt = PCT; else if (kind === "r") c.numFmt = REV; else if (kind === "d") c.numFmt = DT; };
    const tiles = (ws, row, items) => { items.forEach(([lab, f, fmt], i) => { const col = 3 + i * 2; ws.mergeCells(row, col, row, col + 1); ws.mergeCells(row + 1, col, row + 1, col + 1); const h = ws.getCell(row, col), v = ws.getCell(row + 1, col);
      [ws.getCell(row, col + 1), ws.getCell(row + 1, col + 1)].forEach(c => c.border = bd);
      h.value = lab; h.font = { name: AR, size: 9, bold: true, color: { argb: "FFFFFFFF" } }; h.fill = fill(NAVY); v.value = f; v.font = { name: AR, size: 16, bold: true, color: { argb: NAVY } }; v.fill = fill("FFEEF3FA"); v.numFmt = fmt || NUM;
      [h, v].forEach(c => { c.border = bd; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; }); }); ws.getRow(row).height = 26; ws.getRow(row + 1).height = 32; ws.getRow(row + 2).height = 8.5; };
    const cols = XCOLS.filter(([k]) => o.c.includes(k));
    let first = null;
    if (o.s.includes("summary") || o.s.includes("projects")) {
      const ws = first = sheet("SUMMARY", `PRODUCTION & DISPATCH SUMMARY - ${g.label}`, [7, 24, ...cols.map(c => c[2]), 4]);
      let row = 5;
      if (o.s.includes("projects")) {
        const top = o.s.includes("summary") ? 8 : 5, HR = top, TR = top + 1, F = top + 2, L = F + Math.max(R.length, 1) - 1;
        header(ws, HR, ["Sl. No.", "Project Code", ...cols.map(c => c[1])]); totalRow(ws, TR, cols.length + 2);
        const flagCol = cols.length + 3, FL = ws.getColumn(flagCol).letter; ws.getColumn(flagCol).hidden = true; ws.getCell(HR, flagCol).value = "Counted";
        R.forEach((r, i) => { const rr = F + i, grey = !r.open && !(r.p.status === "On Hold"), band = i % 2 === 1;
          const a = ws.getCell(rr, 1); a.value = i + 1; dataCell(a, "c", grey, band);
          const b = ws.getCell(rr, 2); b.value = r.j.code; dataCell(b, "code", grey, band); if (r.unpl) b.fill = fill("FFE4DFEC");
          cols.forEach(([k, , , kind, fn], ci) => { const c = ws.getCell(rr, ci + 3);
            if (k === "pct") { const tg = cols.findIndex(x => x[0] === "tgt"), adI = cols.findIndex(x => x[0] === "ad"); c.value = tg >= 0 && adI >= 0 ? { formula: `IF(N(${ws.getColumn(tg + 3).letter}${rr})=0,"",${ws.getColumn(adI + 3).letter}${rr}/${ws.getColumn(tg + 3).letter}${rr})` } : (r.tgt ? r.ad / r.tgt : null); }
            else { let v = fn(r); if (kind === "d" && v) v = U(v); c.value = v === "" ? null : v; }
            dataCell(c, kind, grey, band);
            if (k === "priority" && !grey) { const pf = { P0: ["FFFFC7CE", "FF9C0006"], P1: ["FFFFEB9C"], P2: ["FFC6EFCE"] }[r.p.priority]; if (pf) { c.fill = fill(pf[0]); if (pf[1]) c.font = { name: AR, size: 10, color: { argb: pf[1] } }; } }
            if (k === "status" && r.p.status === "On Hold") c.fill = fill("FFFFEB9C"); });
          ws.getCell(rr, flagCol).value = r.open ? 1 : 0; });
        cols.forEach(([k, , , kind, , tot], ci) => { const c = ws.getCell(TR, ci + 3), L0 = ws.getColumn(ci + 3).letter; if (!R.length) return;
          if (tot === "sum") c.value = { formula: `SUM(${L0}${F}:${L0}${L})` };
          else if (tot === "open") c.value = { formula: `SUMIFS(${L0}${F}:${L0}${L},${FL}${F}:${FL}${L},1)` };
          else if (tot === "pct") { const tg = cols.findIndex(x => x[0] === "tgt"), adI = cols.findIndex(x => x[0] === "ad"); if (tg >= 0 && adI >= 0) c.value = { formula: `IF(N(${ws.getColumn(tg + 3).letter}${TR})=0,"",${ws.getColumn(adI + 3).letter}${TR}/${ws.getColumn(tg + 3).letter}${TR})` }; }
          c.numFmt = kind === "p" ? PCT : kind === "r" ? REV : NUM; });
        const pc = cols.findIndex(x => x[0] === "pct"); if (pc >= 0 && R.length) ws.addConditionalFormatting({ ref: `${ws.getColumn(pc + 3).letter}${F}:${ws.getColumn(pc + 3).letter}${L}`, rules: [{ type: "dataBar", minLength: 0, maxLength: 100, cfvo: [{ type: "num", value: 0 }, { type: "num", value: 1 }], color: { argb: "FF5B9BD5" } }] });
        ws.views = [{ state: "frozen", xSplit: 2, ySplit: TR, showGridLines: false }];
        if (o.s.includes("summary") && R.length) { const L1 = c => { const i = cols.findIndex(x => x[0] === c); return i >= 0 ? `${ws.getColumn(i + 3).letter}${TR}` : null; };
          const it = [["Total Required", L1("tgt") ? { formula: L1("tgt") } : sum(R.filter(r => r.open).map(r => r.tgt))], ["Produced", L1("ap") ? { formula: L1("ap") } : sum(R.map(r => r.ap))], ["Dispatched", L1("ad") ? { formula: L1("ad") } : sum(R.map(r => r.ad))], ["Remaining", L1("bal") ? { formula: L1("bal") } : sum(R.filter(r => r.open).map(r => r.bal))]];
          it.push(["% Completed", { formula: `IF(N(C6)=0,"",G6/C6)` }, PCT]); tiles(ws, 5, it); }
      } else { const it = [["Total Required", sum(R.filter(r => r.open).map(r => r.tgt))], ["Produced", sum(R.map(r => r.ap))], ["Dispatched", sum(R.map(r => r.ad))], ["Remaining", sum(R.filter(r => r.open).map(r => r.bal))], ["% Completed", { formula: `IF(N(C6)=0,"",G6/C6)` }, PCT]]; tiles(ws, 5, it); }
    }
    if (o.s.includes("charts")) { const C = periodCharts(D), L = [C.day, C.cum, C.req, C.proj, C.cust].filter(Boolean); if (L.length) await DOC.chartSheet(wb, "Production & dispatch report", g.label, L); }
    if (o.s.includes("daywise")) {
      const ws = sheet(long ? "MONTH-WISE" : "DAY-WISE", `${long ? "MONTH" : "DAY"}-WISE PRODUCTION & DISPATCH - ${g.label}`, long ? [14, 13, 13, 13, 13, 13] : [12, 8, 10, 13, 13, 13, 14, 14]);
      const labs = long ? ["Month", "Planned", "Produced", "Dispatched", "Produced (cumulative)", "Dispatched (cumulative)"] : ["Date", "Day", "Working", "Planned", "Produced", "Dispatched", "Produced (cumulative)", "Dispatched (cumulative)"];
      header(ws, 5, labs); totalRow(ws, 6, labs.length); ws.getCell(6, 1).value = "TOTAL";
      const rows = long ? D.months.map(m => { const Xs = D.days.filter(x => x.m === m); return [mName(m), sum(Xs.map(x => x.plan)), sum(Xs.map(x => x.ap)), sum(Xs.map(x => x.ad)), false]; })
        : D.days.map(x => [U(x.iso), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.iso).getDay()], x.off ? "Leave" : "Working", x.plan, x.ap, x.ad, x.off]);
      const q0 = long ? 2 : 4, F = 7, L = F + rows.length - 1;
      rows.forEach((v, i) => { const rr = F + i, off = v[v.length - 1], band = i % 2 === 1; v.slice(0, -1).forEach((val, ci) => { const c = ws.getCell(rr, ci + 1); c.value = val; dataCell(c, ci === 0 && !long ? "d" : ci + 1 >= q0 ? "n" : "t", false, band); if (off) c.fill = fill("FFEDEDED"); });
        for (let k = 0; k < 2; k++) { const L0 = ws.getColumn(q0 + 1 + k).letter, c = ws.getCell(rr, q0 + 3 + k); c.value = { formula: `SUM(${L0}$${F}:${L0}${rr})` }; dataCell(c, "n", false, band); if (off) c.fill = fill("FFEDEDED"); } });
      for (let k = 0; k < 3; k++) { const L0 = ws.getColumn(q0 + k).letter, c = ws.getCell(6, q0 + k); c.value = { formula: `SUM(${L0}${F}:${L0}${L})` }; c.numFmt = NUM; }
      ws.views = [{ state: "frozen", ySplit: 6, showGridLines: false }];
    }
    const grid = (key, name, title, f) => {
      if (!o.s.includes(key)) return;
      const buckets = long ? D.months.map(m => ({ lab: MON[mParts(m)[1]] + " " + m.slice(2, 4), m, off: false })) : D.days.map(x => ({ lab: `${x.d}\n${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.iso).getDay()]}`, x, off: x.off }));
      const ws = sheet(name, `${title} - ${g.label}`, [7, 24, ...buckets.map(() => long ? 9 : 6.5), 11]);
      header(ws, 5, ["Sl. No.", "Project Code", ...buckets.map(b => b.lab), "Total"]); totalRow(ws, 6, buckets.length + 3);
      const F = 7, L = F + R.length - 1, TL = ws.getColumn(buckets.length + 3).letter;
      R.forEach((r, i) => { const rr = F + i, grey = !r.open && r.p.status !== "On Hold", band = i % 2 === 1;
        const a = ws.getCell(rr, 1); a.value = i + 1; dataCell(a, "c", grey, band); const b = ws.getCell(rr, 2); b.value = r.j.code; dataCell(b, "code", grey, band);
        buckets.forEach((bk, bi) => { const c = ws.getCell(rr, bi + 3); let v = 0;
          if (long) { const p = planFor(r.j.id, bk.m); if (p) { const cc = calc(p); Object.entries(p.days || {}).forEach(([d, x]) => { const iso = dateOf(p.month, +d); if (iso < g.from || iso > g.to || !x) return; v += f === "plan" ? (counts(p) ? cc.plan[d] || 0 : 0) : num(x[f]); }); } }
          else { const p = planFor(r.j.id, bk.x.m); if (p) { const x = p.days[bk.x.d] || {}; v = f === "plan" ? (counts(p) && x.s ? calc(p).plan[bk.x.d] || 0 : 0) : num(x[f]); } }
          c.value = v || null; dataCell(c, "n", grey, band); if (bk.off) c.fill = fill("FFEDEDED"); });
        const t = ws.getCell(rr, buckets.length + 3); t.value = { formula: `SUM(C${rr}:${ws.getColumn(buckets.length + 2).letter}${rr})` }; dataCell(t, "n", grey, band); t.font = { name: AR, size: 10, bold: true, color: grey ? { argb: "FFA6A6A6" } : undefined }; });
      if (R.length) for (let bi = 0; bi <= buckets.length; bi++) { const L0 = ws.getColumn(bi + 3).letter, c = ws.getCell(6, bi + 3); c.value = { formula: `SUM(${L0}${F}:${L0}${L})` }; c.numFmt = NUM; }
      ws.views = [{ state: "frozen", xSplit: 2, ySplit: 6, showGridLines: false }];
    };
    const per = long ? "MONTH" : "DAY";
    grid("gplan", `PLAN BY ${per}`, `${long ? "MONTHLY" : "DAY"} PLAN`, "plan"); grid("gprod", `PRODUCED BY ${per}`, `PRODUCTION BY ${per}`, "ap"); grid("gdisp", `DISPATCHED BY ${per}`, `DISPATCH BY ${per}`, "ad");
    const list = (key, name, title, labels, widths, rows, kinds) => {
      if (!o.s.includes(key)) return;
      const ws = sheet(name, `${title} - ${g.label}`, widths); header(ws, 5, labels);
      rows.forEach((v, i) => v.forEach((val, ci) => { const c = ws.getCell(6 + i, ci + 1); c.value = val; dataCell(c, kinds[ci], false, i % 2 === 1); }));
      if (!rows.length) ws.getCell(6, 1).value = "Nothing in this period";
      ws.views = [{ state: "frozen", ySplit: 5, showGridLines: false }];
    };
    if (o.s.includes("attain")) {
      const B = D.hasBase, ws = sheet("PLAN VS ACTUAL", `PLAN VS ACTUAL - ${g.label}`, [24, 9, 13, 12, 13, 13, 12, 13, ...(B ? [13, 13] : [])]);
      const labs = [long ? "Month" : "Date", long ? "Days Done" : "Day", "Production Plan", "Produced", "Production vs Plan % (planned days)", "Dispatch Plan", "Dispatched", "Dispatch vs Plan % (planned days)", ...(B ? ["Baseline Dispatch Plan", "Dispatch vs Baseline %"] : [])];
      const q = (a, b) => b ? a / b : null;
      const put = (rr, first, second, a, band, bold) => { const v = [first, second, a.pp, a.ap, q(a.apP, a.pp), a.dp, a.ad, q(a.adP, a.dp), ...(B ? [a.bd, q(a.adB, a.bd)] : [])];
        v.forEach((val, ci) => { const c = ws.getCell(rr, ci + 1); c.value = val; dataCell(c, ci === 0 ? (long || typeof first === "string" ? "t" : "d") : ci === 1 ? "t" : [4, 7, 9].includes(ci) ? "p" : "n", false, band); if (bold) c.font = { name: AR, size: 10, bold: true }; }); };
      header(ws, 5, labs);
      const rowsA = long ? D.months.map(m => [mName(m), aggD(D.days.filter(x => x.m === m))]).filter(x => x[1].n) : D.days.filter(x => x.done && (x.pplan || x.plan || x.ap || x.ad || x.bd)).map(x => [U(x.iso), aggD([x]), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.iso).getDay()]]);
      let rr = 6; rowsA.forEach((x, i) => put(rr++, x[0], long ? x[1].n : x[2], x[1], i % 2 === 1));
      if (!rowsA.length) ws.getCell(6, 1).value = "No days done yet in this period";
      else { totalRow(ws, rr, labs.length); [3, 4, 6, 7, ...(B ? [9] : [])].forEach(ci => { const L0 = ws.getColumn(ci).letter, c = ws.getCell(rr, ci); c.value = { formula: `SUM(${L0}6:${L0}${rr - 1})` }; c.numFmt = NUM; });
        const T0 = aggD(D.days); [[5, q(T0.apP, T0.pp)], [8, q(T0.adP, T0.dp)], ...(B ? [[10, q(T0.adB, T0.bd)]] : [])].forEach(([pc, v]) => { const c = ws.getCell(rr, pc); c.value = v; c.numFmt = PCT; }); rr++;
        const nt = ws.getCell(rr, 1); nt.value = "The % columns count output on days that had a plan, against that plan."; nt.font = { name: AR, size: 9, color: { argb: "FF6B7280" } }; rr++; }
      const W = weeksOf(D.days).map(w => [w.lab, aggD(w.X), w.X.filter(x => x.done).length]).filter(w => w[1].n);
      if (W.length > 1) { rr += 1; const t = ws.getCell(rr, 1); t.value = "WEEK BY WEEK"; t.font = { name: AR, size: 12, bold: true, color: { argb: NAVY } }; rr++;
        header(ws, rr, ["Week", "Days Done", ...labs.slice(2)]); rr++; W.forEach((w, i) => put(rr++, w[0], w[2], w[1], i % 2 === 1)); }
      ws.views = [{ state: "frozen", ySplit: 5, showGridLines: false }];
    }
    if (o.s.includes("fg")) {
      const F = R.filter(r => r.fg).sort((a, b) => b.fgAge - a.fgAge || b.fg - a.fg);
      list("fg", "FINISHED GOODS", `FINISHED GOODS IN THE PLANT ON ${fmtD(D.upto).toUpperCase()}`, ["Sl. No.", "Project Code", "Customer", "FG Stock Qty.", "Oldest Unit (days)"], [7, 24, 30, 13, 13], F.map((r, i) => [i + 1, r.j.code, r.j.customer || "", r.fg, r.fg > 0 ? r.fgAge : null]), ["c", "code", "w", "n", "n"]);
    }
    list("invoices", "DISPATCH LOG", "DISPATCH LOG", ["Sl. No.", "Date", "Project Code", "Customer", "Dispatched Qty.", "Invoice / DC No."], [7, 12, 24, 30, 12, 34], D.invs.map(([d, j, q, inv], i) => [i + 1, U(d), j.code, j.customer || "", q, inv]), ["c", "d", "code", "w", "n", "w"]);
    list("bottlenecks", "BOTTLENECKS", "BOTTLENECKS", ["Sl. No.", "Date", "Project Code", "Bottleneck", "Critical Points to Track"], [7, 12, 24, 50, 44], D.bns.map(([d, j, b, c], i) => [i + 1, U(d), j.code, b, c]), ["c", "d", "code", "w", "w"]);
    await DOC.saveXl(wb, `Dynolt production report ${g.from} to ${g.to}`);
  }
}

/* ---------- undo: your own recent changes in this session (Ctrl+Z or the Undo button) ---------- */
const UNDO = [];
function remember(label, plans, month) {
  UNDO.push({ label, items: plans.filter(Boolean).map(p => ({ id: p.id, st: JSON.parse(JSON.stringify({ ...Object.fromEntries(EDIT_COLS.map(k => [k, p[k] ?? null])), days: p.days || {} })) })), month: month || null });
  if (UNDO.length > 30) UNDO.shift();
}
async function undoLast() {
  const u = UNDO.pop(); if (!u) { toast("Nothing to undo"); return; }
  u.items.forEach(({ id, st }) => { const p = S.plans.find(x => x.id === id); if (!p) return; EDIT_COLS.forEach(k => p[k] = st[k]); p.days = JSON.parse(JSON.stringify(st.days)); queueSave(p, 50); });
  if (u.month) { S.months.set(u.month.m, u.month.off); try { S.quiet = Date.now() + 4000; await api().pdSaveMonth(u.month.m, u.month.off); } catch (e) { toast("Not saved: " + pdErr(e)); } }
  rerender(); toast("Undone: " + u.label);
}
document.addEventListener("keydown", e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z" || !TT() || TT().view() !== "production") return;
  const t = e.target; if (t && t.matches && t.matches("input, textarea, select")) return; if ($("#modal.open")) return;
  e.preventDefault(); undoLast();
});

/* ---------- change history: every change by everyone, from the database log ---------- */
const FL = { s: "dispatch day", l: "dispatch number fixed", q: "dispatch qty", ps: "production day", pf: "production number fixed", pq: "production qty", ap: "produced", ad: "dispatched", inv: "invoice / DC", b: "bottleneck" };
const CL = { required: "This month required", pending: "Pending from last month", original: "First agreed", status: "Status", priority: "Priority", line: "Line", plan_type: "Plan type", material: "Material status", remark: "Remark", in_charge: "In charge", start_date: "Expected start", end_date: "Expected completion", critical: "Critical points", postponed: "Postponed", carry: "Carry", code: "Code", name: "Project name", customer: "Customer", active: "Active", opening_fg: "Opening FG", base: "Baseline" };
const hv = v => v === null || v === undefined || v === "" ? "empty" : v === true || v === 1 ? "yes" : v === false ? "no" : typeof v === "number" ? fmt(v) : String(v);
let HIST = [];
function histLines(e) {
  const L = [], ch = e.changes || {}, M = e.month ? MON[+String(e.month).slice(5, 7) - 1] : "";
  if (e.tbl === "pd_months") { const [o, n] = ch.off || [[], []], O = new Set(o || []), N = new Set(n || []); [...N].filter(d => !O.has(d)).forEach(d => L.push(`${d} ${M} marked as leave`)); [...O].filter(d => !N.has(d)).forEach(d => L.push(`${d} ${M} made a working day`)); return L; }
  if (e.tbl === "pd_targets") { const [o, n] = ch.target || [null, null], fy = ch.fy ? (ch.fy[1] || ch.fy[0]) : (e.month ? +String(e.month).slice(0, 4) : ""); return e.action === "delete" ? [`Yearly target ${fyLab(+(ch.row || {}).fy || fy)} removed`] : [`Yearly target ${fy ? fyLab(+fy) : ""}: ${hv(o)} → ${hv(n)}`]; }
  if (e.action === "insert") return [e.tbl === "pd_plans" ? `Added to ${mName(String(e.month).slice(0, 10))}` : "Project created"];
  if (e.action === "delete") return [e.tbl === "pd_plans" ? `Removed from ${mName(String(e.month).slice(0, 10))}` : "Project deleted"];
  Object.entries(ch).forEach(([k, [o, n]]) => { if (k === "base_at" || k === "base_by" || k === "id" || k === "owner") return; const m = k.match(/^d(\d+)\.(\w+)$/);
    if (m) { const f = m[2], lab = FL[f] || f; if (f === "s" || f === "ps") L.push(`${m[1]} ${M}: ${n ? "picked as " : "no longer a "}${lab}`); else if (f === "l" || f === "pf") { if (!n) L.push(`${m[1]} ${M}: ${lab.replace("fixed", "split again")}`); } else L.push(`${m[1]} ${M} ${lab}: ${hv(o)} → ${hv(n)}`); }
    else if (k === "base") L.push(n ? "Baseline frozen" : "Baseline removed");
    else L.push(`${CL[k] || k}: ${hv(o)} → ${hv(n)}`); });
  return L;
}
const canRevert = e => (e.tbl === "pd_plans" && (e.action === "update" || (e.action === "delete" && can("pd_plan")))) || (e.tbl === "pd_months" && e.action === "update" && can("pd_days")) || (e.tbl === "pd_projects" && e.action === "update" && can("pd_projects"));
async function openHistory(rowId) {
  const p = rowId && S.plans.find(x => x.id === rowId);
  TT().openModal(p ? `History: ${proj(p.project_id).code} · ${mName(p.month)}` : `Change history: ${mName(S.month)}`, `<div id="pd-hist"><p class="sub">Loading...</p></div>`, `<button class="btn ghost" data-pd="close">Close</button>`);
  try { HIST = await api().pdLog(rowId ? { row: rowId } : { month: S.month }); } catch (e) { const h = $("#pd-hist"); if (h) h.innerHTML = `<p class="sub">Change history is not available yet. It starts recording once the latest database update is in.</p>`; return; }
  const h = $("#pd-hist"); if (!h) return;
  if (!HIST.length) { h.innerHTML = `<p class="sub">No changes recorded yet.</p>`; return; }
  let day = "";
  h.innerHTML = HIST.map((e, i) => { const at = new Date(e.at), d = isoOf(at), lines = histLines(e); if (!lines.length) return "";
    const who = e.by_name || "Someone", what = e.tbl === "pd_months" ? "Leave days" : (proj(e.project_id).code || "Deleted project") + (e.tbl === "pd_plans" && !p ? ` · ${MON[+String(e.month).slice(5, 7) - 1]}` : "");
    const head = d !== day ? `<h4 class="pd-hday">${fmtD(d)}</h4>` : ""; day = d;
    return `${head}<div class="pd-hrow"><span class="pd-htime">${pad(at.getHours())}:${pad(at.getMinutes())}</span><div class="grow"><div><b>${esc(who)}</b> <span class="sub">${esc(what)}</span></div><ul>${lines.slice(0, 12).map(l => `<li>${esc(l)}</li>`).join("")}${lines.length > 12 ? `<li class="sub">and ${lines.length - 12} more</li>` : ""}</ul></div>${canRevert(e) ? `<button class="btn sm ghost" data-pd="hundo" data-v="${i}">${e.action === "delete" ? "Restore" : "Undo"}</button>` : ""}</div>`; }).join("") + (HIST.length >= 200 ? `<p class="sub">Showing the latest 200 changes.</p>` : "");
}
async function revertEntry(e) {
  const ch = e.changes || {};
  try {
    if (e.tbl === "pd_plans" && e.action === "update") {
      const p = S.plans.find(x => x.id === e.row_id); if (!p) { toast("That plan no longer exists"); return; }
      remember("Undo from history", [p]);
      Object.entries(ch).forEach(([k, [o]]) => { const m = k.match(/^d(\d+)\.(\w+)$/);
        if (m) { const x = { ...(p.days[m[1]] || {}) }; if (o === null || o === undefined) delete x[m[2]]; else x[m[2]] = o; if (Object.keys(x).length) p.days[m[1]] = x; else delete p.days[m[1]]; }
        else if (EDIT_COLS.includes(k)) p[k] = o; });
      clearTimeout(saveQ.get(p.id)); await savePlan(p);
    } else if (e.tbl === "pd_plans" && e.action === "delete") {
      const { id: _, updated_at: __, ...row } = ch.row || {}; if (planFor(row.project_id, String(row.month).slice(0, 10))) { toast("That project is already back in the month"); return; }
      await insertPlan(row);
    } else if (e.tbl === "pd_months") { const o = (ch.off || [])[0] || [], m = String(e.month).slice(0, 10); S.months.set(m, o); await api().pdSaveMonth(m, o); }
    else if (e.tbl === "pd_projects") { const j = S.projects.find(x => x.id === e.row_id); if (!j) { toast("That project no longer exists"); return; } const patch = {}; Object.entries(ch).forEach(([k, [o]]) => { if (k in CL || k === "line") patch[k] = o; }); await api().pdSaveProject({ id: j.id, ...patch }); Object.assign(j, patch); }
    TT().closeModal(); rerender(); toast("Change undone");
  } catch (err) { toast("Not undone: " + pdErr(err)); }
}

/* ---------- comments on a project's month or a single day, with @mentions ---------- */
const ago = s => { const m = Math.round((Date.now() - new Date(s)) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : fmtD(isoOf(new Date(s))).slice(0, -5); };
const initials = n => String(n || "?").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
const people = () => ((TT() && TT().people && TT().people()) || []).filter(x => x.full_name || x.email);
function cmBody(c) {
  let h = esc(c.body); (c.mentions || []).forEach(id => { const u = people().find(x => x.id === id); if (u) { const n = esc(u.full_name || u.email); h = h.split("@" + n).join(`<b class="pd-at">@${n}</b>`); } });
  return h.replace(/\n/g, "<br>");
}
function cmThread(p, day) {
  const me = TT().me(), M = MON[mParts(p.month)[1]], L = cmOf(p.id).filter(c => day === undefined || c.day === day).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const all = cmOf(p.id).length;
  return `<div data-cmp="${p.id}" data-cmd="${day === undefined ? "" : day}"><b>Comments${day !== undefined ? ` on ${day} ${M}` : ""}</b>${day !== undefined && all > L.length ? ` <button class="linkb" data-pd="cmall" data-id="${p.id}">See all ${all} for the month</button>` : ""}
    <div class="pd-cms">${L.map(c => `<div class="pd-cm"><span class="pd-cav" aria-hidden="true">${esc(initials(c.by_name))}</span><div class="grow"><div class="pd-cmh"><b>${esc(c.by_name || "Someone")}</b><span class="sub">${c.day && day === undefined ? `${c.day} ${M} · ` : ""}${ago(c.at)}</span>${c.by === me.id || can("pd_plan") ? `<button class="linkb" data-pd="cmdel" data-id="${c.id}">Delete</button>` : ""}</div><div class="pd-cmt">${cmBody(c)}</div></div></div>`).join("") || `<p class="sub">No comments yet.</p>`}</div>
    <div class="pd-cmnew"><select id="pd-cmday" aria-label="About">${day === undefined ? `<option value="">Whole month</option>${Array.from({ length: dim(p.month) }, (_, i) => `<option value="${i + 1}">${i + 1} ${M}</option>`).join("")}` : `<option value="${day}">${day} ${M}</option><option value="">Whole month</option>`}</select>
      <div class="pd-cmta"><textarea id="pd-cmtxt" rows="2" maxlength="2000" placeholder="Write a comment. Type @ to mention someone."></textarea><div class="pd-mention" hidden></div></div><button class="btn sm pri" data-pd="cmpost" data-id="${p.id}">Post</button></div></div>`;
}
function openComments(id, day) {
  const p = S.plans.find(x => x.id === id); if (!p) return;
  TT().openModal(`${proj(p.project_id).code} · ${day !== undefined ? `${day} ${MON[mParts(p.month)[1]]}` : mName(p.month)}`, `<div class="pd-msec" id="pd-cmsec" style="border:0;padding-top:0;margin-top:0">${cmThread(p, day)}</div>`, `<button class="btn ghost" data-pd="close">Close</button><span class="grow"></span><button class="btn ghost" data-pd="edit" data-id="${p.id}">Open project</button>`);
  setTimeout(() => { const t = $("#pd-cmtxt"); if (t) t.focus(); }, 50);
}
function cmRefresh(p) { const box = $("#pd-cmsec"), w = box && box.querySelector("[data-cmp]"); if (!w) return; const d = w.dataset.cmd; box.innerHTML = cmThread(p, d === "" ? undefined : +d); }
document.addEventListener("input", e => {
  const t = e.target; if (!t || t.id !== "pd-cmtxt") return;
  const box = t.parentNode.querySelector(".pd-mention"), m = t.value.slice(0, t.selectionStart).match(/@([^\s@]{0,30})$/);
  if (!m) { box.hidden = true; return; }
  const q = m[1].toLowerCase(), L = people().filter(u => (u.full_name || u.email).toLowerCase().includes(q)).slice(0, 6);
  box.hidden = !L.length; box.innerHTML = L.map(u => `<button type="button" data-pd="cmpick" data-v="${u.id}">${esc(u.full_name || u.email)}</button>`).join("");
});

/* ---------- baseline: a frozen copy of the month's plan to measure against ---------- */
function askFreeze() {
  const k = monthTotals(S.month);
  TT().openModal(`Freeze the ${mName(S.month)} plan`, `<p style="margin-top:0">Freeze today's production and dispatch plans for ${mName(S.month)} as the baseline for reports.</p>${k.baseAt ? `<p class="sub">A baseline was frozen on ${fmtD(k.baseAt.slice(0, 10))}${k.baseBy ? " by " + esc(k.baseBy) : ""}. Freezing again replaces it.</p>` : ""}`,
    `<button class="btn pri" data-pd="freezeok">Freeze plan</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
async function freezeMonth() {
  const L = plansOf(S.month), at = new Date().toISOString(), by = meName(); let n = 0;
  S.quiet = Date.now() + 8000;
  for (const p of L) { const c = calc(p), b = {}; if (counts(p)) new Set([...c.sel, ...c.psel]).forEach(d => { b[d] = [c.plan[d] || 0, c.pplan[d] || 0]; });
    try { await api().pdSavePlan({ id: p.id, base: b, base_at: at, base_by: by }); p.base = b; p.base_at = at; p.base_by = by; n++; } catch (e) { toast("Not frozen: " + pdErr(e)); break; } }
  rerender(); if (n) toast(`Baseline frozen for ${n} project${n === 1 ? "" : "s"}`);
}

/* ---------- saved views ---------- */
function applyView(v) {
  const keep = { sort: S.sort };
  if (v === "all") Object.assign(S, FLT0);
  else if (v === "mine") Object.assign(S, FLT0, { inc: "@me" });
  else if (v === "p0") Object.assign(S, FLT0, { pri: "P0" });
  else { const w = S.views.find(x => x.id === v); if (!w) return; Object.assign(S, FLT0, w.cfg || {}); if (w.cfg && w.cfg.sort) { S.sort = w.cfg.sort; ls.set("pd-sort", S.sort); } else S.sort = keep.sort; }
  saveFlt(); rerender();
}
function openSaveView() {
  TT().openModal("Save this view", `<label class="f">Name<input id="pd-vname" maxlength="60" placeholder="e.g. River projects on L3"></label>`, `<button class="btn pri" data-pd="viewsave">Save view</button><button class="btn ghost" data-pd="close">Cancel</button>`);
  setTimeout(() => { const i = $("#pd-vname"); if (i) i.focus(); }, 50);
}
function openViews() {
  TT().openModal("Your saved views", S.views.length ? `<div class="pd-vlist">${S.views.map(v => `<div class="pd-vrow"><b class="grow">${esc(v.name)}</b><button class="btn sm ghost" data-pd="viewgo" data-id="${v.id}">Use</button><button class="btn sm ghost danger" data-pd="viewdel" data-id="${v.id}">Delete</button></div>`).join("")}</div>` : `<p class="sub">No saved views yet.</p>`, `<button class="btn ghost" data-pd="close">Close</button>`);
}

/* ---------- print the floor plan ---------- */
function openPrint(iso) {
  TT().openModal("Print the floor plan", `<div class="pd-form2"><label class="f">From<input type="date" id="pp-day" value="${iso || isoOf(now())}"></label><label class="f">Days<select id="pp-span"><option value="1">That day</option><option value="3">That day and the next two working days</option><option value="6">Six working days</option></select></label><span></span>
    <label class="chk w"><input type="checkbox" id="pp-blank" checked> Empty boxes for produced and dispatched</label><label class="chk w"><input type="checkbox" id="pp-line" checked> Start each line on its own section</label><label class="chk"><input type="checkbox" id="pp-cu" checked> Customer</label><label class="chk"><input type="checkbox" id="pp-ic" checked> In charge</label><label class="chk"><input type="checkbox" id="pp-bn" checked> Bottlenecks</label></div>`, `<button class="btn pri" data-pd="printgo">${TT().ic("print")} Print</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
async function printFloor(iso, span, blank, byLine, cu = true, ic = true, bn = true) {
  const lg = await DOC.logo(), nc = 1 + (cu ? 1 : 0) + (ic ? 1 : 0);
  const D = []; for (let x = iso, k = 0; D.length < span && k < 40; x = addD(x, 1), k++) { const m = x.slice(0, 8) + "01", d = +x.slice(8, 10); if (D.length && offOf(m).includes(d)) continue; D.push(x); }
  const by = new Map();
  D.forEach(x => { const m = x.slice(0, 8) + "01", d = +x.slice(8, 10); filt(plansOf(m).map(p => ({ p, j: proj(p.project_id) }))).forEach(({ p, j }) => { if (!counts(p)) return; const c = calc(p), y = p.days[d] || {}; const pp = c.pplan[d] || 0, dp = y.s ? c.plan[d] || 0 : 0; if (!pp && !dp && !y.b) return;
    const r = by.get(j.id) || { j, p, line: p.line || j.line || "No line", v: {}, b: [] }; r.v[x] = [pp, dp]; if (y.b) r.b.push(`${+x.slice(8, 10)}: ${y.b}`); by.set(j.id, r); }); });
  const R = [...by.values()].sort((a, b) => (byLine ? a.line.localeCompare(b.line) : 0) || (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j));
  const e = esc, dl = x => `${+x.slice(8, 10)} ${MON[+x.slice(5, 7) - 1]} ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x).getDay()]}`;
  const one = D.length === 1, cols = nc + D.length * 2 + (bn ? 1 : 0) + (blank ? (one ? 3 : 1) : 0);
  let body = "", cur = null;
  const tot = R2 => D.map(x => [sum(R2.map(r => (r.v[x] || [0])[0])), sum(R2.map(r => (r.v[x] || [0, 0])[1]))]);
  const totRow = (lab, R2) => `<tr class="tot"><td colspan="${nc}">${lab}</td>${tot(R2).map(([a, b]) => `<td class="n">${a ? fmt(a) : ""}</td><td class="n">${b ? fmt(b) : ""}</td>`).join("")}${bn ? "<td></td>" : ""}${blank ? (one ? "<td></td><td></td><td></td>" : "<td></td>") : ""}</tr>`;
  R.forEach(r => { if (byLine && r.line !== cur) { if (cur !== null) body += totRow(`${e(cur)} total`, R.filter(x => x.line === cur)); cur = r.line; body += `<tr class="ln"><td colspan="${cols}">${e(cur)}</td></tr>`; }
    body += `<tr><td><b>${e(r.j.code)}</b>${r.p.priority ? ` <span class="pri">${e(r.p.priority)}</span>` : ""}</td>${cu ? `<td>${e(r.j.customer || "")}</td>` : ""}${ic ? `<td>${e(r.p.in_charge || "")}</td>` : ""}${D.map(x => { const [a, b] = r.v[x] || [0, 0]; return `<td class="n"><b>${a ? fmt(a) : ""}</b></td><td class="n">${b ? fmt(b) : ""}</td>`; }).join("")}${bn ? `<td>${e([...r.b, r.p.critical].filter(Boolean).join("; "))}</td>` : ""}${blank ? (one ? "<td></td><td></td><td></td>" : "<td></td>") : ""}</tr>`; });
  if (byLine && cur !== null) body += totRow(`${e(cur)} total`, R.filter(x => x.line === cur));
  body += totRow("Total", R);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Floor plan ${e(D[0])}</title><style>
    @page{size:A4 landscape;margin:9mm}body{font:10.5px Arial,Helvetica,sans-serif;color:#111;margin:0}.hd{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1F3864;padding-bottom:5px;margin-bottom:8px;color:#555}.hd img{height:20px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{font-size:16px;color:#1F3864;margin:0 0 2px}p{margin:0 0 8px;color:#555}
    table{border-collapse:collapse;width:100%}th,td{border:1px solid #9AA6BA;padding:4px 5px;vertical-align:top}th{background:#1F3864;color:#fff;font-weight:bold;text-align:center}
    td.n{text-align:right;white-space:nowrap}tr.ln td{background:#D9E1F2;font-weight:bold;font-size:11.5px}tr.tot td{background:#EEF3FA;font-weight:bold}.pri{border:1px solid #9C0006;color:#9C0006;border-radius:3px;padding:0 3px;font-size:9px}
    td:empty{height:20px}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body>
    <div class="hd">${lg ? `<img src="${lg}" alt="Dynolt">` : ""}<span>${TT().esc(meName())}</span></div><h1>Production floor plan</h1><p>${one ? dl(D[0]) : `${dl(D[0])} to ${dl(D[D.length - 1])}`} · ${R.length} projects · printed ${fmtD(isoOf(now()))} ${pad(now().getHours())}:${pad(now().getMinutes())}${S.q || nFlt() ? " · filtered" : ""}</p>
    <table><thead><tr><th rowspan="2">Project</th>${cu ? `<th rowspan="2">Customer</th>` : ""}${ic ? `<th rowspan="2">In charge</th>` : ""}${D.map(x => `<th colspan="2">${dl(x)}</th>`).join("")}${bn ? `<th rowspan="2">Bottlenecks / critical points</th>` : ""}${blank ? (one ? `<th rowspan="2">Produced</th><th rowspan="2">Dispatched</th><th rowspan="2">Remarks</th>` : `<th rowspan="2">Remarks</th>`) : ""}</tr>
    <tr>${D.map(() => `<th>Make</th><th>Ship</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></body></html>`;
  const f = document.createElement("iframe"); f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; f.setAttribute("aria-hidden", "true"); document.body.appendChild(f);
  f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (err) { toast("Could not open the printer"); } setTimeout(() => f.remove(), 60000); }, 150); };
  f.srcdoc = html;
}

/* ---------- share the day report: PDF to WhatsApp or email, or a short text summary ---------- */
function dayData(iso) {
  const m = iso.slice(0, 8) + "01", d = +iso.slice(8, 10);
  const A = plansOf(m).map(p => ({ p, j: proj(p.project_id), c: calc(p), x: p.days[d] || {} }));
  const L = A.filter(r => (counts(r.p) && (r.x.s || r.c.psel.includes(d))) || num(r.x.ap) || num(r.x.ad) || r.x.b).sort((a, b) => (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j));
  const R = L.map(r => ({ code: r.j.code, line: r.p.line || r.j.line || "", pp: counts(r.p) ? r.c.pplan[d] || 0 : 0, ap: num(r.x.ap), dp: counts(r.p) && r.x.s ? r.c.plan[d] || 0 : 0, ad: num(r.x.ad), inv: r.x.inv || "", b: r.x.b || "" }));
  const T = { pp: sum(R.map(r => r.pp)), ap: sum(R.map(r => r.ap)), dp: sum(R.map(r => r.dp)), ad: sum(R.map(r => r.ad)) };
  const F = fgRows(iso < isoOf(now()) ? iso : isoOf(now())).filter(r => r.qty > 0);
  return { iso, R, T, F, B: R.filter(r => r.b) };
}
function dayText(iso) {
  const D = dayData(iso), T = D.T;
  const L = [`*Dynolt production, ${fmtD(iso)}*`, `Produced: ${fmt(T.ap)} of ${fmt(T.pp)} planned (${pctTxt(T.ap, T.pp)})`, `Dispatched: ${fmt(T.ad)} of ${fmt(T.dp)} planned (${pctTxt(T.ad, T.dp)})`];
  const short = D.R.filter(r => r.dp && r.ad < r.dp); if (short.length) L.push("", `Dispatch short (${short.length}):`, ...short.slice(0, 10).map(r => `- ${r.code}: ${fmt(r.ad)} of ${fmt(r.dp)}`));
  if (D.B.length) L.push("", "Bottlenecks:", ...D.B.map(r => `- ${r.code}: ${r.b}`));
  if (D.F.length) L.push("", `FG in plant: ${fmt(sum(D.F.map(r => r.qty)))} units${D.F.some(r => r.age > 7) ? ` (${D.F.filter(r => r.age > 7).length} projects waiting over 7 days)` : ""}`);
  return L.join("\n");
}
function openShare(iso) {
  const txt = dayText(iso);
  let on = DSEC.map(x => x[0]); try { on = JSON.parse(ls.get("pd-dsec")) || on; } catch (e) {}
  TT().openModal(`Share the day report, ${fmtD(iso)}`, `<div class="dc-l" style="margin-bottom:14px">${DSEC.map(([k, l]) => `<label class="chk"><input type="checkbox" data-dsec="${k}"${on.includes(k) ? " checked" : ""}> ${l}</label>`).join("")}</div>
    <div class="pd-share"><button class="btn pri" data-pd="sharepdf" data-v="${iso}">${TT().ic("share")} Share PDF</button><button class="btn" data-pd="dlpdf" data-v="${iso}">${TT().ic("dl")} Download PDF</button></div>
    <pre class="pd-sumtxt">${esc(txt)}</pre>
    <div class="pd-share"><a class="btn" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Send summary on WhatsApp</a><a class="btn" href="mailto:?subject=${encodeURIComponent("Dynolt production " + fmtD(iso))}&body=${encodeURIComponent(txt.replace(/\*/g, ""))}">Email summary</a><button class="btn" data-pd="copysum" data-v="${iso}">Copy summary</button></div>`,
    `<button class="btn ghost" data-pd="close">Close</button>`);
}
const DSEC = [["summary", "Summary numbers"], ["charts", "Charts"], ["projects", "Project-wise"], ["bottlenecks", "Bottlenecks"], ["fg", "Finished goods"], ["invoices", "Dispatch log"]];
const dayPdf = (iso, sec) => periodDoc({ from: iso, to: iso, label: `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dOf(iso).getDay()]} ${fmtD(iso)}` }, sec, false, true);
async function sharePdf(iso, dl) {
  try {
    const sec = $$("#mb [data-dsec]").filter(x => x.checked).map(x => x.dataset.dsec); if (!sec.length) return toast("Pick at least one"); ls.set("pd-dsec", JSON.stringify(sec));
    const f = await dayPdf(iso, sec);
    if (!dl && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: `Dynolt production ${fmtD(iso)}`, text: dayText(iso).split("\n").slice(0, 3).join("\n").replace(/\*/g, "") }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(dl ? "PDF downloaded" : "PDF downloaded. Attach it in WhatsApp or your email.");
  } catch (e) { toast((e && e.message) || "Could not make the PDF"); }
}

/* ---------- alerts: missed plan, behind plan, new bottlenecks, ageing finished goods, mentions, end-of-day summary ---------- */
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h.toString(36); };
function alertItems() {
  const me = TT() && TT().me(); if (!S.loaded || !me || !can("production")) return [];
  FGC.clear();
  const out = [], tIso = isoOf(now()), m = mOf(now()), t = now().getDate(), all = can("pd_plan"), watch = p => all || isMine(p);
  let y = addD(tIso, -1); for (let k = 0; k < 7 && offOf(y.slice(0, 8) + "01").includes(+y.slice(8, 10)); k++) y = addD(y, -1);
  const yd = +y.slice(8, 10);
  plansOf(y.slice(0, 8) + "01").filter(counts).forEach(p => { if (!watch(p)) return; const c = calc(p), x = p.days[yd] || {}, j = proj(p.project_id), dq = x.s ? c.plan[yd] || 0 : 0, pq = c.pplan[yd] || 0;
    if (dq && num(x.ad) < dq) out.push({ k: `md:${p.id}:${y}`, g: "missed", kind: "od", t: `Dispatch missed: ${j.code}`, b: `${fmtD(y).slice(0, -5)}: ${fmt(num(x.ad))} of ${fmt(dq)} dispatched`, go: `edit:${p.id}`, code: j.code });
    if (pq && num(x.ap) < pq) out.push({ k: `mp:${p.id}:${y}`, g: "missed", kind: "od", t: `Production short: ${j.code}`, b: `${fmtD(y).slice(0, -5)}: ${fmt(num(x.ap))} of ${fmt(pq)} produced`, go: `edit:${p.id}`, code: j.code }); });
  const wk = addD(tIso, -((now().getDay() + 6) % 7));
  plansOf(m).filter(counts).forEach(p => { if (!watch(p)) return; const c = calc(p), j = proj(p.project_id);
    if (c.behind > 0) out.push({ k: `bh:${p.id}:${wk}`, g: "behind", kind: "od", t: `${j.code} is behind the dispatch plan`, b: `${fmt(c.behind)} short of the plan to date · ${fmt(c.need)} a day needed now`, go: `edit:${p.id}`, code: j.code }); });
  if (can("pd_view_today")) [addD(tIso, -1), tIso, addD(tIso, 1)].forEach(iso => { const d = +iso.slice(8, 10); plansOf(iso.slice(0, 8) + "01").forEach(p => { const x = p.days[d]; if (x && x.b) out.push({ k: `bn:${p.id}:${iso}:${hash(x.b)}`, g: "bn", kind: "new", t: `Bottleneck: ${proj(p.project_id).code}`, b: `${fmtD(iso).slice(0, -5)}: ${x.b}`, go: "today", code: proj(p.project_id).code, iso }); }); });
  if (all) fgRows(tIso).filter(r => r.qty > 0 && r.age > 7).forEach(r => out.push({ k: `fg:${r.j.id}:${r.oldest}`, g: "fg", kind: "od", t: `Finished goods waiting: ${r.j.code}`, b: `${fmt(r.qty)} units, oldest ${r.age} days`, go: "today", code: r.j.code }));
  S.comments.filter(c => (c.mentions || []).includes(me.id) && c.by !== me.id).forEach(c => { const p = S.plans.find(x => x.id === c.plan_id); out.push({ k: `cm:${c.id}`, g: "cm", kind: "new", t: `${c.by_name || "Someone"} mentioned you`, b: `${p ? proj(p.project_id).code + ": " : ""}${c.body}`, go: `cm:${c.plan_id}${c.day ? ":" + c.day : ""}`, at: c.at }); });
  if (can("pd_view_today") && now().getHours() >= 18 && !offOf(m).includes(t)) { const D = dayData(tIso), T = D.T; if (T.pp || T.dp || T.ap || T.ad) out.push({ k: `eod:${tIso}`, g: "eod", kind: "new", t: "Today's production summary", b: `Produced ${fmt(T.ap)} of ${fmt(T.pp)} · dispatched ${fmt(T.ad)} of ${fmt(T.dp)}${D.B.length ? ` · ${D.B.length} bottleneck${D.B.length > 1 ? "s" : ""}` : ""}`, go: "today" }); }
  return out;
}
function pops(show) {
  if (!can("production") || !TT().me()) return;
  if (!S.loaded) { if (!S.loading && !S.failed) load(true); return; }
  if (TT().view() !== "production" && Date.now() - S.loadedAt > 300000 && !S.loading) load(true);
  const key = "pd-al-" + TT().me().id; let st = null; try { st = JSON.parse(ls.get(key) || "null"); } catch (e) {}
  const first = !st, seen = new Set(st ? st.seen : []), A = alertItems(), fresh = A.filter(a => !seen.has(a.k));
  A.forEach(a => seen.add(a.k)); ls.set(key, JSON.stringify({ seen: [...seen].slice(-1500) }));
  if (first || !show || !fresh.length) return;
  const G = new Map(); fresh.forEach(a => { if (!G.has(a.g)) G.set(a.g, []); G.get(a.g).push(a); });
  const many = { missed: n => `${n} projects missed yesterday's plan`, behind: n => `${n} projects are behind the dispatch plan`, bn: n => `${n} new bottlenecks`, fg: n => `${n} projects have finished goods waiting over 7 days`, cm: n => `${n} new mentions` };
  G.forEach((L, g) => { if (L.length > 2 && many[g]) show(L[0].kind, many[g](L.length), [...new Set(L.map(a => a.code).filter(Boolean))].slice(0, 4).join(", ") + (L.length > 4 ? "..." : ""), { pd: g === "cm" ? L[0].go : "today" });
    else L.forEach(a => show(a.kind, a.t, a.b, { pd: a.go })); });
}
const bellKey = () => "pd-bell-" + ((TT().me() || {}).id || "");
function bellItems() {
  const A = alertItems(), seenAt = ls.get(bellKey()) || "", d0 = isoOf(now());
  return { A, unread: A.filter(a => a.g === "cm" && String(a.at) > seenAt), missed: A.filter(a => a.g === "missed"), behind: A.filter(a => a.g === "behind"), bn: A.filter(a => a.g === "bn" && a.iso === d0), fg: A.filter(a => a.g === "fg"), eod: A.find(a => a.g === "eod") };
}
function bell() {
  if (!S.loaded || !can("production")) return "";
  const B = bellItems(); if (!B.A.length) return "";
  const row = (txt, sub, go) => `<a href="#production" data-pdgo="${go}">${TT().ic("factory")}<span><b>${esc(txt)}</b><br><span class="sub">${esc(sub)}</span></span></a>`;
  const codes = L => [...new Set(L.map(a => a.code))].slice(0, 3).join(", ") + (L.length > 3 ? "..." : "");
  let h = "";
  B.unread.slice(-3).reverse().forEach(a => h += row(a.t, a.b.slice(0, 90), a.go));
  if (B.missed.length) h += row(`${B.missed.length} missed yesterday's plan`, codes(B.missed), "today");
  if (B.behind.length) h += row(`${B.behind.length} project${B.behind.length > 1 ? "s" : ""} behind the dispatch plan`, codes(B.behind), "plan");
  if (B.bn.length) h += row(`${B.bn.length} bottleneck${B.bn.length > 1 ? "s" : ""} today`, codes(B.bn), "today");
  if (B.fg.length) h += row(`Finished goods waiting over 7 days`, codes(B.fg), "today");
  if (B.eod) h += row(B.eod.t, B.eod.b, "today");
  return h ? `<h4>Production</h4>${h}` : "";
}
const bellCount = () => { if (!S.loaded || !can("production")) return 0; const B = bellItems(); return B.unread.length + (B.missed.length ? 1 : 0) + (B.bn.length ? 1 : 0); };
const bellSeen = () => ls.set(bellKey(), new Date().toISOString());
function go(spec) {
  const [k, id, d] = String(spec || "today").replace(/^quick/, "day").split(":");
  if ((k === "edit" || k === "cm") && id) { const p = S.plans.find(x => x.id === id); if (p) S.month = p.month; if (can("pd_view_plan")) { S.tab = "plan"; S.pl = "month"; ls.set("pd-pl", "month"); } }
  else if (VIEWK[k] && can(VIEWK[k])) S.tab = k;
  ls.set("pd-tab", S.tab); S.edit = false;
  if (location.hash !== "#production") location.hash = "production"; else { navPush(); TT().render(); }
  setTimeout(() => { if (k === "edit" && id) openEdit(id); if (k === "cm" && id) openComments(id, d ? +d : undefined); }, 120);
}
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("[data-pdgo]"); if (!a) return; e.preventDefault(); const pop = $("#pop"); if (pop) pop.innerHTML = ""; go(a.dataset.pdgo); }, true);

/* Back and Forward step through Production's tabs and plan levels */
const pdState = () => ({ tab: S.tab, pl: S.pl, month: S.month });
function navPush() { const st = history.state || {}, cur = st.pd || {}; if (cur.tab === S.tab && cur.pl === S.pl && cur.month === S.month) return; if (TT().pushHist && TT().view() === "production") TT().pushHist({ pd: pdState() }); }
function restore(pd) { if (!pd) return; if (pd.tab) { S.tab = pd.tab; ls.set("pd-tab", S.tab); } if (pd.pl) { S.pl = pd.pl; ls.set("pd-pl", S.pl); } if (pd.month) S.month = pd.month; S.edit = false; S.yedit = false; selClear(); }
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && /^qp-(pp|dp)$/.test(e.target.id)) { e.preventDefault(); const b = document.querySelector('[data-pd="qplanok"]'); if (b) b.click(); } });
/* a dropdown that opens near the screen edge is moved back inside the screen */
document.addEventListener("toggle", e => {
  const d = e.target; if (!(d instanceof HTMLDetailsElement) || !d.open || !d.closest("#pd")) return;
  const m = d.querySelector(".pd-menu"); if (!m) return;
  m.style.transform = "";
  requestAnimationFrame(() => { const r = m.getBoundingClientRect(), W = document.documentElement.clientWidth, pad = 12; let dx = 0;
    if (r.right > W - pad) dx = W - pad - r.right; if (r.left + dx < pad) dx = pad - r.left; if (dx) m.style.transform = `translateX(${Math.round(dx)}px)`; });
}, true);
/* PJT reads production numbers from here (same rules: only people with PDT access have them) */
function data() { return S.loaded ? { projects: S.projects, plans: S.plans, calc } : null; }
function ensure() { if (!S.loaded && !S.loading && !S.failed) load(true); return S.loaded; }
window.PD = { calc, data, ensure, failed: () => S.failed, view, after, tabs, head, flush, busy, reload: () => S.loaded ? load(true) : null, pops, bell, bellCount, bellSeen, go, restore };
if (window.TT && TT().me() && TT().view() === "production") TT().render();
}
