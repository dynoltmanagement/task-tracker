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

const S = { loaded: false, loading: false, failed: "", month: mOf(now()), tab: ls.get("pd-tab") || "today", mode: "plan", line: "", stat: "", sort: ls.get("pd-sort") || "rating",
  day: "", fy: 0, projects: [], plans: [], months: new Map(), saving: 0, quiet: 0, sub: false, drag: null, x: null, xm: "", mouseAt: 0 };

/* ---------- data ---------- */
async function load(silent) {
  if (S.loading) return; S.loading = true;
  try {
    const d = await api().pdLoad();
    S.projects = d.projects || []; S.plans = d.plans || []; S.months = new Map((d.months || []).map(r => [String(r.month).slice(0, 10), r.off || []]));
    S.plans.forEach(p => { p.month = String(p.month).slice(0, 10); p.days = p.days || {}; snap(p); });
    S.loaded = true; S.failed = "";
  } catch (e) { S.failed = (e && e.message) || "Could not load the planner"; }
  S.loading = false;
  if (!S.sub && api().pdSubscribe) { S.sub = true; api().pdSubscribe(() => { if (Date.now() < S.quiet || S.saving) return; clearTimeout(load.t); load.t = setTimeout(() => load(true), 500); }); }
  if (TT().view() === "production") { if (busy()) S.stale = true; else { S.stale = false; rerender(); } }
}
/* everyone sees the same tracker: live updates, plus a quiet re-check every minute and when the window comes back */
setInterval(() => { if (S.loaded && document.visibilityState === "visible" && TT() && TT().view() === "production" && !S.saving && !saveQ.size && Date.now() > S.quiet) load(true); }, 60000);
document.addEventListener("visibilitychange", () => { if (S.loaded && document.visibilityState === "visible" && TT() && TT().view() === "production") load(true); });
document.addEventListener("focusout", () => setTimeout(() => { if (S.stale && !busy() && TT() && TT().view() === "production") { S.stale = false; rerender(); } }, 50));
const can = k => !!(TT() && TT().allow(k));
/* the grid is read-only until "Edit days" / "Enter quantities" is pressed, so a stray click changes nothing */
const canEdit = () => S.mode === "plan" ? can("pd_days") : can("pd_actual");
const edDays = () => S.edit && S.mode === "plan" && can("pd_days");
const edQty = () => S.edit && S.mode !== "plan" && can("pd_actual");
const VIEWK = { today: "pd_view_today", plan: "pd_view_plan", day: "pd_view_day", report: "pd_view_report", projects: "pd_view_projects" };
const proj = id => S.projects.find(p => p.id === id) || {};
const plansOf = m => S.plans.filter(p => p.month === m);
const planFor = (pid, m) => S.plans.find(p => p.project_id === pid && p.month === m);
const watts = code => { const m = String(code).match(/(\d+(?:\.\d+)?)\s*(k?w)/i); return m ? +m[1] * (/k/i.test(m[2]) ? 1000 : 1) : 1e9; };
const byRating = (a, b) => watts(a.code) - watts(b.code) || String(a.code).localeCompare(String(b.code), "en", { numeric: true });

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
function calc(p) {
  const days = p.days || {}, target = num(p.pending) + num(p.required);
  const sel = Object.keys(days).filter(k => days[k] && days[k].s).map(Number).sort((a, b) => a - b);
  const locked = sel.filter(d => days[d].l), free = sel.filter(d => !days[d].l);
  const rest = Math.max(0, target - sum(locked.map(d => num(days[d].q))));
  const base = free.length ? Math.floor(rest / free.length) : 0, extra = free.length ? rest - base * free.length : 0;
  const plan = {}; locked.forEach(d => plan[d] = num(days[d].q)); free.forEach((d, i) => plan[d] = base + (i < extra ? 1 : 0));
  const prod = sum(Object.values(days).map(x => x && x.ap)), disp = sum(Object.values(days).map(x => x && x.ad));
  const bal = Math.max(0, target - disp), t = todayD(p.month);
  const left = t === 99 ? 0 : sel.filter(d => d >= Math.max(1, t)).length || workLeft(p.month);
  const planned = sum(Object.values(plan)), dueSoFar = sum(sel.filter(d => d < t).map(d => plan[d]));
  return { target, sel, plan, planned, prod, disp, bal, left, need: left ? Math.ceil(bal / left) : bal, perDay: sel.length ? Math.round(target / sel.length) : 0, behind: Math.max(0, dueSoFar - disp) };
}
function monthTotals(m) {
  const L = plansOf(m), C = L.map(p => [p, calc(p)]), O = C.filter(([p]) => counts(p));
  const req = sum(O.map(([, c]) => c.target)), prod = sum(C.map(([, c]) => c.prod)), disp = sum(C.map(([, c]) => c.disp));
  const bal = sum(O.map(([, c]) => c.bal)), wl = workLeft(m);
  return { n: L.length, open: O.length, hold: L.filter(p => p.status === "On Hold").length, cancel: L.filter(p => p.status === "Cancelled").length, req, prod, disp, bal, wl, need: wl ? Math.ceil(bal / wl) : bal, planned: sum(O.map(([, c]) => c.planned)) };
}

/* ---------- page ---------- */
function busy() {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest("#pd") && a.matches("input, select, textarea")) || !!S.drag;
}
function view() {
  if (!S.loaded) { if (!S.loading && !S.failed) setTimeout(load, 0); return `<div id="pd" class="card pd-empty">${S.failed ? `<b>${esc(S.failed)}</b><p class="sub">If this keeps happening, ask your admin to switch Production on for your account.</p><button class="btn" data-pd="reload">Try again</button>` : `<span class="sub">Loading your planner...</span>`}</div>`; }
  const tabs = [["today", "Today"], ["plan", "Month plan"], ["day", "Daily entry"], ["report", "Report"], ["projects", "Projects"]].filter(([k]) => can(VIEWK[k]));
  if (!tabs.length) return `<div id="pd" class="card pd-empty"><b>Nothing in the production tracker is open to you yet</b><p class="sub">Ask your admin to tick the parts you need in the admin console.</p></div>`;
  if (S.tab === "year") S.tab = "report";
  if (!tabs.some(([k]) => k === S.tab)) S.tab = tabs[0][0];
  const head = `<div class="pd-top">${tabs.length > 1 ? "" : "<span></span>"}<div class="seg pd-tabs"${tabs.length > 1 ? "" : " hidden"}>${tabs.map(([k, l]) => `<button class="${S.tab === k ? "on" : ""}" data-pd="tab" data-v="${k}">${l}</button>`).join("")}</div>
    ${S.tab === "plan" || S.tab === "day" ? `<div class="pd-mon"><button class="btn sm icon" data-pd="mprev" title="Previous month" aria-label="Previous month">${TT().ic("chevl")}</button><b>${mName(S.month)}</b><button class="btn sm icon" data-pd="mnext" title="Next month" aria-label="Next month">${TT().ic("chevr")}</button>${S.month !== mOf(now()) ? `<button class="btn sm" data-pd="mnow">This month</button>` : ""}</div>` : ""}</div>`;
  const body = { today: vToday, plan: vPlan, day: vDay, report: vReport, projects: vProjects }[S.tab] || vPlan;
  return `<div id="pd">${head}${body()}</div>`;
}
/* Header that stays on screen: a copy of the dates row pinned under the top bar while the grid scrolls past */
function topOffset() { let t = 0; $$(".side, .mtop").forEach(e => { const cs = getComputedStyle(e); if (e.offsetParent !== null && cs.display !== "none" && (cs.position === "sticky" || cs.position === "fixed")) { const r = e.getBoundingClientRect(); if (r.top <= 1 && r.bottom > t) t = r.bottom; } }); return t; }
function floatHead() {
  const old = $(".pd-fh"); if (old) old.remove(); S.fh = null;
  const w = $(".pd-wrap"); if (!w) return;
  const src = w.querySelector("thead"), tbl = w.querySelector("table"); if (!src) return;
  const fh = document.createElement("div"); fh.className = "pd-fh"; fh.setAttribute("aria-hidden", "true");
  const t = document.createElement("table"); t.className = "pd-g"; t.style.width = tbl.offsetWidth + "px"; t.style.tableLayout = "fixed";
  const cl = src.cloneNode(true), a = src.rows[0].cells, b = cl.rows[0].cells;
  for (let i = 0; i < a.length; i++) { const wd = a[i].getBoundingClientRect().width + "px"; b[i].style.width = b[i].style.minWidth = b[i].style.maxWidth = wd; }
  t.appendChild(cl); fh.appendChild(t); w.parentNode.insertBefore(fh, w); S.fh = fh; placeHead();
}
function placeHead() {
  const fh = S.fh, w = $(".pd-wrap"); if (!fh || !w || !fh.isConnected) return;
  const st = $(".pd-stick"), t0 = topOffset(); if (st) st.style.top = t0 + "px";
  const sr = st && st.getBoundingClientRect(), T = sr && sr.top <= t0 + 1 ? Math.max(t0, sr.bottom) : t0, r = w.getBoundingClientRect(), hh = w.querySelector("thead").offsetHeight;
  const show = r.top < T && r.bottom - hh * 2 > T;
  if (!show) { if (fh.style.display !== "none") fh.style.display = "none"; return; }
  fh.style.display = "block"; fh.style.top = T + "px"; fh.style.left = r.left + "px"; fh.style.width = w.offsetWidth + "px"; fh.scrollLeft = w.scrollLeft;
}
addEventListener("scroll", () => { if (S.fh) placeHead(); }, { passive: true });
addEventListener("resize", () => { if (S.fh) floatHead(); });
function after() {
  if (SEL.cells.size) setTimeout(selPaint, 0); else { const b = $("#pd-bar"); if (b) b.remove(); }
  const w = $(".pd-wrap"); if (!w) { const o = $(".pd-fh"); if (o) o.remove(); S.fh = null; return; }
  setTimeout(floatHead, 0);
  if (S.x !== null && S.xm === S.month) { w.scrollLeft = S.x; return; }
  const t = todayD(S.month), th = t > 0 && t < 99 && w.querySelector(`th[data-pdday="${t}"]`);
  w.scrollLeft = th ? Math.max(0, th.offsetLeft - w.clientWidth / 2) : 0; S.x = w.scrollLeft; S.xm = S.month;
}
function rerender() { const y = scrollY; TT().render(); scrollTo(0, y); }
document.addEventListener("scroll", e => { if (e.target.classList && e.target.classList.contains("pd-wrap")) { S.x = e.target.scrollLeft; S.xm = S.month; if (S.fh && S.fh.style.display !== "none") S.fh.scrollLeft = S.x; } }, true);

/* Month plan */
function rowsFor(m) {
  let L = plansOf(m).map(p => ({ p, j: proj(p.project_id) }));
  if (S.line) L = L.filter(x => (x.p.line || x.j.line || "") === S.line);
  if (S.stat) L = L.filter(x => x.p.status === S.stat);
  const so = { rating: (a, b) => byRating(a.j, b.j), priority: (a, b) => (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j), balance: (a, b) => calc(b.p).bal - calc(a.p).bal || byRating(a.j, b.j) }[S.sort];
  return L.sort(so);
}
function kpis(m) {
  const k = monthTotals(m);
  const box = (l, v, s, cls) => `<div class="kpi${cls ? " " + cls : ""}"><b>${v}</b><span>${l}</span>${s ? `<small class="pd-ks">${s}</small>` : ""}</div>`;
  return `<div class="kpis pd-kpis">${box("Required", fmt(k.req), `${k.open} open projects`)}${box("Planned in days", fmt(k.planned), k.req - k.planned > 0 ? `${fmt(k.req - k.planned)} not given days yet` : "All given days", k.req - k.planned > 0 ? "warn" : "")}${box("Produced", fmt(k.prod), k.req ? Math.round(k.prod * 100 / k.req) + "% of required" : "")}${box("Dispatched", fmt(k.disp), k.req ? Math.round(k.disp * 100 / k.req) + "% of required" : "")}${box("Balance", fmt(k.bal), `${k.wl} working days left`)}${box("Dispatch per day needed", fmt(k.need), k.hold || k.cancel ? `${k.hold} on hold, ${k.cancel} cancelled (not counted)` : "")}</div>`;
}
function vPlan() {
  const m = S.month, n = dim(m), off = offOf(m), t = todayD(m), R = rowsFor(m);
  const modes = [["plan", "Plan"], ["ap", "Produced"], ["ad", "Dispatched"]];
  const tools = `<div class="pd-tools"><div class="seg">${modes.map(([k, l]) => `<button class="${S.mode === k ? "on" : ""}" data-pd="mode" data-v="${k}">${l}</button>`).join("")}</div>
    <select data-pdf="line" aria-label="Line"><option value="">All lines</option>${LINES.map(l => `<option${S.line === l ? " selected" : ""}>${l}</option>`).join("")}</select>
    <select data-pdf="stat" aria-label="Status"><option value="">Every status</option>${STATUS.map(l => `<option${S.stat === l ? " selected" : ""}>${l}</option>`).join("")}</select>
    <select data-pdf="sort" aria-label="Sort"><option value="rating"${S.sort === "rating" ? " selected" : ""}>Sort by rating</option><option value="priority"${S.sort === "priority" ? " selected" : ""}>Sort by priority</option><option value="balance"${S.sort === "balance" ? " selected" : ""}>Sort by balance</option></select>
    <span class="grow"></span>
    ${canEdit() ? `<button class="btn sm${S.edit ? " pri" : ""} pd-editbtn" data-pd="editmode" aria-pressed="${S.edit}">${S.edit ? "Done" : S.mode === "plan" ? "Edit days" : "Enter quantities"}</button>` : ""}
    ${can("pd_plan") || can("pd_export") ? `<details class="pd-more"><summary class="btn sm">More</summary><div class="pd-menu">${can("pd_plan") ? `<button data-pd="add">Add project</button><button data-pd="copy">Copy last month</button><button data-pd="paste">Paste from Excel</button>` : ""}${can("pd_export") ? `<button data-pd="xlsx">Download Excel</button>` : ""}</div></details>` : ""}</div>`;
  const touch = matchMedia("(pointer: coarse)").matches, tp = touch ? "Tap" : "Click";
  const hint = !S.edit ? "" : touch ? `Tap boxes one by one, or press and hold a box and slide to select a block. Then use the bar below: ${S.mode === "plan" ? "Pick days (quantity split equally), " : ""}Set a number, or Clear.${S.mode === "plan" ? " Tap a date to change leave." : ""}`
    : `Click boxes one by one, or drag across a block; both add to the selection (click again to remove). Then type a number and press Enter, press Delete to clear${S.mode === "plan" ? ", or Space to pick the days (quantity split equally). Click a date to change leave" : ""}. Esc unselects.`;
  if (!R.length) return kpis(m) + `<div class="card">${tools}<div class="pd-none"><b>${plansOf(m).length ? "Nothing matches these filters" : "No projects planned for " + mName(m)}</b><p class="sub">${plansOf(m).length ? "Change the line or status filter." : can("pd_plan") ? "Add projects one by one, paste the month's plan from Excel, or copy last month's projects." : "The planner has not added projects for this month yet."}</p></div></div>`;
  const ed = S.edit && can("pd_days") && S.mode === "plan";
  const dh = d => { const lv = off.includes(d); return `<th class="pd-d${lv ? " off" : ""}${d === t ? " td" : ""}${ed ? "" : " ro"}" data-pdday="${d}" title="${esc(dateOf(m, d))}${lv ? " · " + esc(leaveName(m, d)) : ""}${ed ? (lv ? ". Click to make it a working day" : ". Click to mark as leave") : ""}"><span>${d}</span><small>${DOW[dow(m, d)]}</small></th>`; };
  const head = `<tr><th class="pd-pj">Project</th><th class="n">Total</th><th class="n" title="Production days picked">Days</th><th class="n" title="Dispatch per day: total split across the picked days">Per day</th>${Array.from({ length: n }, (_, i) => dh(i + 1)).join("")}</tr>`;
  const foot = footRow(R, m, n, off, t);
  return kpis(m) + `<div class="card pd-card${S.edit ? " editing" : ""}"><div class="pd-stick">${tools}${hint ? `<p class="pd-hint">${hint}</p>` : ""}</div><div class="pd-wrap" tabindex="-1" data-mode="${S.mode}"${S.edit ? ' data-edit="1"' : ""}><table class="pd-g"><thead>${head}</thead><tbody>${R.map(x => rowHtml(x.p, x.j, n, off, t)).join("")}</tbody><tfoot>${foot}</tfoot></table></div>
    <div class="pd-legend"><span><i class="lg sel"></i>Production day</span><span><i class="lg lk"></i>Fixed number</span><span><i class="lg off"></i>Leave</span><span><i class="lg bn"></i>Bottleneck</span><span><i class="dotk short"></i>Days short of required</span></div></div>${bnList(m, R, t)}`;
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
const remOf = (p, c) => counts(p) ? { pl: Math.max(0, c.target - c.planned), pr: Math.max(0, c.target - c.prod), di: c.bal } : null;
function remInner(p, c, k) {
  const r = remOf(p, c); if (!r) return ""; k = k || "pl pr di";
  const v = (l, n, t) => `<span class="rv${n ? "" : " ok"}" title="${t}"><i>${l}</i> <b>${fmt(n)}</b></span>`;
  return (k.includes("pl") ? v("To plan", r.pl, "Required not yet given production days") : "") + (k.includes("pr") ? v("To produce", r.pr, "Required minus produced") : "") + (k.includes("di") ? v("To dispatch", r.di, "Required minus dispatched") : "");
}
const remHtml = (p, c, k) => counts(p) ? `<span class="pd-rem" data-pds="rem" data-k="${k}">${remInner(p, c, k)}</span>` : "";
/* refresh every remaining line in a row, keeping the figures that page shows */
const remSet = (tr, p, c) => tr.querySelectorAll('[data-pds="rem"]').forEach(e => { e.innerHTML = remInner(p, c, e.dataset.k); });
/* picked days that add up to less (or more) than the month's requirement */
const gapOf = (p, c) => counts(p) && c.sel.length ? c.planned - c.target : 0;
const gapMsg = (p, c) => { const g = gapOf(p, c); return g ? `Days add up to ${fmt(c.planned)} against ${fmt(c.target)} required: ${g < 0 ? fmt(-g) + " short" : fmt(g) + " over"}` : ""; };
const shortCls = (p, c) => { const g = gapOf(p, c); return g < 0 ? " pd-short" : g > 0 ? " pd-over" : ""; };
const shortTip = (p, c) => gapOf(p, c) ? ` title="${gapMsg(p, c)}"` : "";
const shortTag = (p, c) => { const g = gapOf(p, c); return g ? `<small class="pd-gap">${g < 0 ? "" : "+"}${fmt(g)}</small>` : ""; };
function rowHtml(p, j, n, off, t) {
  const c = calc(p), on = counts(p), days = p.days || {};
  const cell = d => {
    const x = days[d] || {}, lv = off.includes(d), cls = ["pd-c"];
    if (lv) cls.push("off"); if (d === t) cls.push("td");
    if (x.b) cls.push("bn");
    const tip = x.b ? ` title="Bottleneck: ${esc(x.b)}"` : "";
    if (S.mode === "plan") {
      if (x.s) { cls.push("sel"); if (x.l) cls.push("lk"); if (lv) cls.push("ot"); }
      if (!edDays()) cls.push("ro");
      return `<td class="${cls.join(" ")}"${edDays() ? ` data-pdc="${p.id}:${d}"` : ""}${tip}>${x.s ? fmt(c.plan[d]) : ""}</td>`;
    }
    const v = x[S.mode], ph = x.s ? c.plan[d] : "";
    if (x.s) cls.push("sel");
    const it = S.mode === "ad" && x.inv ? ` title="${esc(x.inv)}${x.b ? " · Bottleneck: " + esc(x.b) : ""}"` : tip;
    if (edQty()) return `<td class="${cls.join(" ")}" data-pdc="${p.id}:${d}"${it}>${v === undefined || v === null || v === "" ? (ph === "" ? "" : `<small class="pd-ph">${fmt(ph)}</small>`) : fmt(v)}</td>`;
    if (!edQty()) return `<td class="${cls.join(" ")} ro"${it}>${v === undefined || v === null || v === "" ? (ph === "" ? "" : `<small class="pd-ph">${fmt(ph)}</small>`) : fmt(v)}</td>`;
    return `<td class="${cls.join(" ")}"${it}><input class="pd-in" inputmode="numeric" data-pdi="${p.id}:${d}" value="${v === undefined || v === null || v === "" ? "" : esc(v)}" placeholder="${ph === "" ? "" : esc(ph)}" aria-label="${esc(j.code)} ${d}"></td>`;
  };
  const st = p.status !== "Open" ? `<span class="tag pd-st ${p.status === "On Hold" ? "hold" : p.status === "Cancelled" ? "can" : "cls"}">${esc(p.status)}</span>` : "";
  const ln = p.line || j.line || "";
  return `<tr class="pd-r${on ? "" : " dim"}" data-pdrow="${p.id}"><th class="pd-pj"><button class="pd-name" data-pd="edit" data-id="${p.id}" title="Open ${esc(j.code)}"><span class="pd-nm1">${p.priority ? `<span class="pd-pri ${esc(p.priority)}">${esc(p.priority)}</span>` : ""}<b title="${esc(j.name || j.code || "")}">${esc(j.code || "?")}</b>${st}${ln ? `<span class="pd-ln">${esc(ln)}</span>` : ""}</span>${remHtml(p, c, "pl")}</button></th>
    <td class="n${shortCls(p, c)}" data-pds="target"${shortTip(p, c)}>${fmt(c.target)}${shortTag(p, c)}${num(p.pending) ? `<small class="pd-pend" title="Includes ${fmt(p.pending)} pending from last month">+${fmt(p.pending)}</small>` : ""}</td><td class="n" data-pds="days">${c.sel.length || "-"}</td><td class="n" data-pds="per">${c.sel.length ? fmt(c.perDay) : "-"}</td>
    ${Array.from({ length: n }, (_, i) => cell(i + 1)).join("")}</tr>`;
}
function footRow(R, m, n, off, t) {
  const C = R.map(x => [x.p, calc(x.p)]);
  const dv = d => sum(C.map(([p, c]) => S.mode === "plan" ? (counts(p) ? c.plan[d] || 0 : 0) : num((p.days[d] || {})[S.mode])));
  const pl = d => sum(C.map(([p, c]) => counts(p) ? c.plan[d] || 0 : 0));
  return `<tr><th class="pd-pj">${S.mode === "plan" ? "Planned per day" : S.mode === "ap" ? "Produced per day" : "Dispatched per day"}</th><td class="n">${fmt(sum(C.filter(([p]) => counts(p)).map(([, c]) => c.target)))}</td><td></td><td></td>
    ${Array.from({ length: n }, (_, i) => { const d = i + 1, v = dv(d), P = pl(d); return `<td class="n pd-ft${off.includes(d) ? " off" : ""}${d === t ? " td" : ""}${S.mode !== "plan" && v && P && v < P ? " short" : ""}" data-pdft="${d}" title="${S.mode === "plan" ? "" : "Plan " + fmt(P)}">${v ? fmt(v) : ""}</td>`; }).join("")}
</tr>`;
}
/* update one row's numbers and the totals without redrawing the grid (keeps the cursor where it is) */
function patchRow(p) {
  const tr = $(`tr[data-pdrow="${p.id}"]`); if (!tr) return;
  const c = calc(p), on = counts(p), set = (k, h) => { const e = tr.querySelector(`[data-pds="${k}"]`); if (e) e.innerHTML = h; };
  set("prod", fmt(c.prod)); set("disp", fmt(c.disp)); set("bal", fmt(c.bal)); set("need", on && c.bal ? fmt(c.need) : "-"); remSet(tr, p, c);
  const m = S.month, n = dim(m), off = offOf(m), t = todayD(m), tf = $(".pd-g tfoot"); if (tf) tf.innerHTML = footRow(rowsFor(m), m, n, off, t);
  const k = $(".pd-kpis"); if (k) k.innerHTML = kpis(m).replace(/^<div class="kpis pd-kpis">/, "").replace(/<\/div>$/, "");
}

/* Daily entry */
/* Today: what is planned, produced and dispatched today, and what is blocking it */
function vToday() {
  const iso = S.tday || isoOf(now()), m = iso.slice(0, 8) + "01", d = +iso.slice(8, 10), isToday = iso === isoOf(now());
  const L = plansOf(m).map(p => ({ p, j: proj(p.project_id), c: calc(p), x: p.days[d] || {} }))
    .filter(r => (counts(r.p) && r.x.s) || num(r.x.ap) || num(r.x.ad) || r.x.b).sort((a, b) => (a.p.priority || "P9").localeCompare(b.p.priority || "P9") || byRating(a.j, b.j));
  const pl = sum(L.map(r => r.x.s && counts(r.p) ? r.c.plan[d] || 0 : 0)), ap = sum(L.map(r => num(r.x.ap))), ad = sum(L.map(r => num(r.x.ad)));
  const lv = leaveName(m, d), pct = (a, b) => b ? Math.round(a * 100 / b) + "%" : "-";
  /* bottlenecks from today for the next 7 days */
  const ahead = []; for (let k = 0; k <= 7; k++) { const di = addD(iso, k), mm = di.slice(0, 8) + "01", dd = +di.slice(8, 10);
    plansOf(mm).forEach(p => { const x = p.days[dd]; if (x && x.b) ahead.push({ di, k, p, j: proj(p.project_id), b: x.b, q: x.s && counts(p) ? calc(p).plan[dd] || 0 : 0 }); }); }
  ahead.sort((a, b) => a.di.localeCompare(b.di) || byRating(a.j, b.j));
  const wd = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dOf(iso).getDay()];
  const rows = L.map(r => { const q = r.x.s && counts(r.p) ? r.c.plan[d] || 0 : 0, gp = num(r.x.ap) - q;
    return `<tr class="click" data-pd="edit" data-id="${r.p.id}"><td><b>${esc(r.j.code)}</b><div class="sub">${[r.p.priority, r.p.line || r.j.line, r.p.in_charge].filter(Boolean).map(esc).join(" · ") || "&nbsp;"}</div>${remHtml(r.p, r.c, "pr di")}</td>
      ${""}<td class="n">${q ? fmt(q) : "-"}</td><td class="n">${r.x.ap !== undefined ? fmt(r.x.ap) : "-"}</td><td class="n">${r.x.ad !== undefined ? fmt(r.x.ad) : "-"}</td>
      <td class="n">${q && r.x.ap !== undefined ? `<span class="${gp < 0 ? "pd-neg" : "pd-pos"}">${gp > 0 ? "+" : ""}${fmt(gp)}</span>` : "-"}</td>
      <td>${r.x.b ? `<span class="pd-bnx">${esc(r.x.b)}</span>` : ""}${r.p.critical ? `<div class="sub">${esc(r.p.critical)}</div>` : ""}${!r.x.b && !r.p.critical ? "-" : ""}</td></tr>`; }).join("");
  return `<div class="pd-tday">
    <div class="pd-tools"><div><h2 style="margin:0">${isToday ? "Today, " : ""}${wd} ${fmtD(iso)}</h2><p class="sub" style="margin:4px 0 0">${lv ? `${lv === "Leave" ? "Marked as leave" : esc(lv)}. ` : ""}${L.length} project${L.length === 1 ? "" : "s"} on the floor${isToday ? "" : " that day"}.</p></div><span class="grow"></span>
      <div class="pd-mon"><button class="btn sm icon" data-pd="tprev" aria-label="Previous day">${TT().ic("chevl")}</button><input type="date" data-pdf="tday" value="${iso}" aria-label="Date"><button class="btn sm icon" data-pd="tnext" aria-label="Next day">${TT().ic("chevr")}</button>${isToday ? "" : `<button class="btn sm" data-pd="tnow">Today</button>`}</div></div>
    <div class="pd-rsum pd-tsum"><div><span>Plan</span><b>${fmt(pl)}</b></div><div><span>Produced</span><b>${fmt(ap)}</b><small>${pct(ap, pl)} of plan</small></div><div><span>Dispatched</span><b>${fmt(ad)}</b><small>${pct(ad, pl)} of plan</small></div><div><span>Bottlenecks today</span><b class="${L.some(r => r.x.b) ? "pd-neg" : ""}">${L.filter(r => r.x.b).length}</b></div></div>
    <div class="card"><h2>Production${isToday ? " today" : ""}</h2>${L.length ? `<div class="tw"><table class="t pd-tt"><thead><tr><th>Project</th><th class="n">Plan</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">Produced vs plan</th><th>Bottleneck / critical points</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td><b>Total</b></td><td class="n"><b>${fmt(pl)}</b></td><td class="n"><b>${fmt(ap)}</b></td><td class="n"><b>${fmt(ad)}</b></td><td class="n">${pl && L.some(r => r.x.ap !== undefined) ? `<span class="${ap - pl < 0 ? "pd-neg" : "pd-pos"}">${ap - pl > 0 ? "+" : ""}${fmt(ap - pl)}</span>` : "-"}</td><td></td></tr></tfoot></table></div>`
      : `<div class="pd-none"><b>Nothing planned${isToday ? " for today" : ""}</b><p class="sub">${lv ? "It is a leave day." : "No production days are picked for this date in Month plan."}</p></div>`}
      ${can("pd_view_day") && can("pd_actual") ? `<p class="sub" style="margin:10px 0 0">Enter today's numbers in <button class="linkb" data-pd="goday" data-v="${iso}">Daily entry</button>.</p>` : ""}</div>
    <div class="card"><h2>Bottlenecks, today and the next 7 days</h2>${ahead.length ? `<div class="pd-bns">${ahead.map(x => `<button class="pd-bnrow${x.k === 0 ? " now" : ""}" data-pd="edit" data-id="${x.p.id}"><span class="pd-bnd">${x.k === 0 ? (isToday ? "Today" : fmtD(x.di).slice(0, -5)) : x.k === 1 && isToday ? "Tomorrow" : fmtD(x.di).slice(0, -5)}<small>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dOf(x.di).getDay()]}${x.q ? ` · plan ${fmt(x.q)}` : ""}</small></span><b>${esc(x.j.code)}</b><span>${esc(x.b)}</span></button>`).join("")}</div>` : `<p class="sub">No bottlenecks logged for this week.</p>`}</div>
  </div>`;
}
function vDay() {
  const m = S.month, n = dim(m), t = todayD(m);
  let d = S.day && S.day.slice(0, 8) === m.slice(0, 8) ? +S.day.slice(8) : t > 0 && t < 99 ? t : 1; d = Math.min(d, n);
  const lv = leaveName(m, d);
  const L = rowsFor(m).filter(x => counts(x.p) || (x.p.days[d] && (x.p.days[d].ap || x.p.days[d].ad)));
  const rows = L.map(({ p, j }) => { const c = calc(p), x = p.days[d] || {};
    return `<tr data-pdrow="${p.id}"><td><b>${esc(j.code)}</b><div class="sub">${[p.priority, p.line || j.line, p.status !== "Open" ? p.status : ""].filter(Boolean).map(esc).join(" · ")}</div>${remHtml(p, c, "pr di")}${x.b ? `<div class="pd-bnx">${esc(x.b)}</div>` : ""}</td><td class="n">${x.s ? fmt(c.plan[d]) : "-"}</td>
      ${can("pd_actual") ? `<td class="n"><input class="pd-in pd-big" inputmode="numeric" data-pdi="${p.id}:${d}:ap" value="${x.ap ?? ""}" placeholder="${x.s ? c.plan[d] : ""}" aria-label="Produced ${esc(j.code)}"></td>
      <td class="n"><input class="pd-in pd-big" inputmode="numeric" data-pdi="${p.id}:${d}:ad" value="${x.ad ?? ""}" placeholder="${x.s ? c.plan[d] : ""}" aria-label="Dispatched ${esc(j.code)}"></td>
      <td><input class="pd-in pd-inv" data-pdt="${p.id}:${d}:inv" value="${esc(x.inv || "")}" placeholder="Invoice / DC" aria-label="Invoice for ${esc(j.code)}"></td>` : `<td class="n">${x.ap ? fmt(x.ap) : "-"}</td><td class="n">${x.ad ? fmt(x.ad) : "-"}</td><td>${esc(x.inv || "-")}</td>`}
</tr>`; }).join("");
  return `<div class="card"><div class="pd-tools pd-dtools"><label class="f pd-date">Date<input type="date" data-pdf="day" value="${dateOf(m, d)}" min="${dateOf(m, 1)}" max="${dateOf(m, n)}"></label>
      <button class="btn sm" data-pd="dprev">Previous day</button><button class="btn sm" data-pd="dnext">Next day</button><span class="grow"></span>
      <span class="pd-dsum" data-pdday-sum>${daySum(L, d)}</span></div>
    ${lv ? `<p class="pd-leave">${lv === "Leave" ? "Marked as leave" : esc(lv)}. Entries still count if the plant worked.</p>` : ""}
    ${L.length ? `<div class="tw"><table class="t pd-dt"><thead><tr><th>Project</th><th class="n">Plan today</th><th class="n">Produced</th><th class="n">Dispatched</th><th>Invoice / DC</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="pd-none"><b>No open projects in ${mName(m)}</b><p class="sub">Add them in Month plan first.</p></div>`}
    <p class="sub" style="margin-top:10px">${can("pd_actual") ? "Each number saves as you leave the box. The month plan updates with it." : "Your admin has not given you permission to enter quantities."}</p></div>`;
}

function daySum(L, d) {
  const pt = sum(L.map(x => calc(x.p).plan[d] || 0)), ap = sum(L.map(x => num((x.p.days[d] || {}).ap))), ad = sum(L.map(x => num((x.p.days[d] || {}).ad)));
  return `<span>Plan <b>${fmt(pt)}</b></span><span>Produced <b>${fmt(ap)}</b></span><span>Dispatched <b>${fmt(ad)}</b></span>`;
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
  const m = S.month, R = reportRows(m), k = monthTotals(m), T = dayTotals(m), t = todayD(m);
  if (!R.length) return `<div class="card"><div class="pd-none"><b>Nothing planned in ${mName(m)}</b><p class="sub">Add projects in Month plan first.</p></div></div>`;
  const wd = T.filter(x => !x.off).length, wdDone = T.filter(x => !x.off && x.d < t).length;
  const st = STATUS.map(s => [s, R.filter(x => x.p.status === s).length]).filter(([, n]) => n);
  const mx = Math.max(1, ...T.map(x => Math.max(x.plan, x.ap, x.ad)));
  const pct = (a, b) => b ? Math.round(a * 100 / b) + "%" : "-";
  return `<div class="card pd-rep">
    <div class="pd-tools"><div><h2 style="margin:0">Production & dispatch report, ${mName(m)}</h2><p class="sub" style="margin:4px 0 0">${wd} working days${t > 0 && t < 99 ? `, ${wdDone} gone` : ""} · ${st.map(([s, n]) => `${n} ${s.toLowerCase()}`).join(", ")}. On hold, closed and cancelled projects are not counted in required.</p></div><span class="grow"></span>${can("pd_export") ? `<button class="btn pri" data-pd="xlrep">${TT().ic("xls")} Download Excel</button>` : ""}</div>
    <div class="pd-rsum">
      <div><span>Required</span><b>${fmt(k.req)}</b></div><div><span>Produced</span><b>${fmt(k.prod)}</b><small>${pct(k.prod, k.req)} of required</small></div>
      <div><span>Dispatched</span><b>${fmt(k.disp)}</b><small>${pct(k.disp, k.req)} of required</small></div><div><span>Balance</span><b>${fmt(k.bal)}</b><small>${k.wl ? fmt(k.need) + " a day needed" : "month over"}</small></div>
      <div><span>Avg produced / working day</span><b>${fmt(wdDone ? Math.round(k.prod / wdDone) : 0)}</b></div><div><span>Avg dispatched / working day</span><b>${fmt(wdDone ? Math.round(k.disp / wdDone) : 0)}</b></div></div>
    <h3 class="pd-h3">Project-wise</h3>
    <div class="tw"><table class="t pd-rt"><thead><tr><th>Project</th><th>Status</th><th class="n">Pending</th><th class="n">This month</th><th class="n">Revision</th><th class="n">Total required</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">To plan</th><th class="n">To produce</th><th class="n">To dispatch</th><th class="n">Dispatched %</th><th class="n">Last dispatch</th><th>Critical points / remark</th></tr></thead><tbody>
    ${R.map(x => `<tr class="click${counts(x.p) ? "" : " dim"}" data-pd="edit" data-id="${x.p.id}"><td><b>${esc(x.j.code)}</b>${x.j.customer ? `<div class="sub">${esc(x.j.customer)}</div>` : ""}</td><td>${x.p.priority ? `<span class="pd-pri ${esc(x.p.priority)}">${esc(x.p.priority)}</span> ` : ""}${esc(x.p.status)}</td>
      <td class="n">${num(x.p.pending) ? fmt(x.p.pending) : "-"}</td><td class="n">${fmt(x.p.required)}</td><td class="n${x.rev < 0 ? " neg" : ""}">${x.rev ? (x.rev > 0 ? "+" : "") + fmt(x.rev) : "-"}</td><td class="n"><b>${fmt(x.c.target)}</b></td>
      <td class="n">${fmt(x.c.prod)}</td><td class="n">${fmt(x.c.disp)}</td>${(() => { const r = remOf(x.p, x.c); return r ? `<td class="n">${fmt(r.pl)}</td><td class="n">${fmt(r.pr)}</td><td class="n"><b>${fmt(r.di)}</b></td>` : `<td class="n">-</td><td class="n">-</td><td class="n">-</td>`; })()}
      <td class="n"><span class="pd-pct" style="--p:${Math.min(100, x.pct || 0)}%">${x.pct === null ? "-" : x.pct + "%"}</span></td><td class="n">${x.lastD ? x.lastD + " " + MON[mParts(m)[1]] : "-"}</td>
      <td class="pd-rc">${esc([x.p.critical, x.p.remark].filter(Boolean).join(" · ") || "-")}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td><b>Total</b></td><td></td><td class="n">${fmt(sum(R.filter(x => counts(x.p)).map(x => num(x.p.pending))))}</td><td class="n">${fmt(sum(R.filter(x => counts(x.p)).map(x => num(x.p.required))))}</td><td></td><td class="n"><b>${fmt(k.req)}</b></td><td class="n"><b>${fmt(k.prod)}</b></td><td class="n"><b>${fmt(k.disp)}</b></td><td class="n"><b>${fmt(sum(R.map(x => (remOf(x.p, x.c) || {}).pl || 0)))}</b></td><td class="n"><b>${fmt(sum(R.map(x => (remOf(x.p, x.c) || {}).pr || 0)))}</b></td><td class="n"><b>${fmt(k.bal)}</b></td><td class="n">${pct(k.disp, k.req)}</td><td></td><td></td></tr></tfoot></table></div>
    <h3 class="pd-h3">Day-wise</h3>
    <div class="pd-days">${T.map(x => `<div class="pd-dcol${x.off ? " off" : ""}${x.d === t ? " td" : ""}" title="${x.d} ${MON[mParts(m)[1]]}: plan ${fmt(x.plan)}, produced ${fmt(x.ap)}, dispatched ${fmt(x.ad)}"><div class="pd-dbars"><i class="b1" style="height:${x.plan * 100 / mx}%"></i><i class="b2" style="height:${x.ap * 100 / mx}%"></i><i class="b3" style="height:${x.ad * 100 / mx}%"></i></div><span>${x.d}</span></div>`).join("")}</div>
    <div class="pd-legend"><span><i class="lg b1"></i>Plan</span><span><i class="lg b2"></i>Produced</span><span><i class="lg b3"></i>Dispatched</span><span><i class="lg off"></i>Leave</span></div></div>`;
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
  const days = []; for (let x = from; x <= to; x = addD(x, 1)) { const m = x.slice(0, 8) + "01", d = +x.slice(8, 10); days.push({ iso: x, m, d, off: offOf(m).includes(d), plan: 0, ap: 0, ad: 0 }); }
  const di = new Map(days.map(x => [x.iso, x])), months = [...new Set(days.map(x => x.m))];
  const rows = new Map(), invs = [], bns = [];
  S.plans.filter(p => months.includes(p.month)).sort((a, b) => a.month.localeCompare(b.month)).forEach(p => {
    const c = calc(p), j = proj(p.project_id), on = counts(p);
    const r = rows.get(p.project_id) || { j, p, req: 0, bal: 0, plan: 0, ap: 0, ad: 0, prodDays: 0, last: "", st: {}, pend: 0, tm: 0, orig: 0, hasOrig: false, rev: 0, tgt: 0, open: false, need: 0, unpl: false };
    r.p = p; r.st[p.status] = 1; if (on) { r.req += c.target; r.bal += c.bal; r.open = true; r.rplan = (r.rplan || 0) + Math.max(0, c.target - c.planned); r.rprod = (r.rprod || 0) + Math.max(0, c.target - c.prod); if (todayD(p.month) > 0 && todayD(p.month) < 99) r.need += c.need; }
    if (p.plan_type === "Unplanned") r.unpl = true;
    /* quantities: open months count; a project with no open month keeps its own numbers (shown grey, not totalled) */
    const q = r.qs || (r.qs = { o: { pend: 0, tm: 0, tgt: 0, orig: 0, rev: 0, ho: false }, a: { pend: 0, tm: 0, tgt: 0, orig: 0, rev: 0, ho: false } });
    [on ? q.o : null, q.a].filter(Boolean).forEach(z => { z.pend += num(p.pending); z.tm += num(p.required); z.tgt += c.target;
      if (p.original !== null && p.original !== undefined) { z.ho = true; z.orig += num(p.original); z.rev += num(p.required) - num(p.original); } else z.orig += num(p.required); });
    Object.entries(p.days || {}).forEach(([d, x]) => { const day = di.get(dateOf(p.month, +d)); if (!day || !x) return;
      const pl = on ? c.plan[d] || 0 : 0, ap = num(x.ap), ad = num(x.ad);
      r.plan += pl; r.ap += ap; r.ad += ad; if (ap) r.prodDays++; if (ad && day.iso > r.last) r.last = day.iso;
      day.plan += pl; day.ap += ap; day.ad += ad;
      if (x.inv) invs.push([day.iso, j, ad, x.inv]); if (x.b) bns.push([day.iso, j, x.b, p.critical || ""]); });
    rows.set(p.project_id, r);
  });
  rows.forEach(r => { const z = r.open ? r.qs.o : r.qs.a; r.pend = z.pend; r.tm = z.tm; r.tgt = z.tgt; r.orig = z.orig; r.rev = z.rev; r.hasOrig = z.ho; });
  const R = [...rows.values()].filter(r => r.tgt || r.plan || r.ap || r.ad).sort((a, b) => b.ad - a.ad || byRating(a.j, b.j));
  invs.sort((a, b) => a[0].localeCompare(b[0])); bns.sort((a, b) => a[0].localeCompare(b[0]));
  return { days, months, R, invs, bns };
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
  const mx = Math.max(1, ...bucket.map(x => Math.max(x.plan, x.ap, x.ad)));
  const multi = D.months.length > 1;
  if (!R.length) return `<div class="card"><h2 style="margin:0 0 6px">Production & dispatch report, ${esc(g.label)}</h2><div class="pd-none"><b>Nothing planned, produced or dispatched in this period</b></div></div>`;
  return `<div class="card pd-rep">
    <div class="pd-tools"><div><h2 style="margin:0">Production & dispatch report, ${esc(g.label)}</h2><p class="sub" style="margin:4px 0 0">${wd.length} working day${wd.length === 1 ? "" : "s"} in the period${wdDone && wdDone < wd.length ? `, ${wdDone} done` : ""} · ${R.length} projects. Planned is the day plan inside the period. Required is the full requirement of ${multi ? "the months it touches" : "the month"}, open projects only.</p></div><span class="grow"></span>${can("pd_export") ? `<button class="btn pri" data-pd="xlrep">${TT().ic("xls")} Download Excel</button>` : ""}</div>
    <div class="pd-rsum">
      <div><span>Planned</span><b>${fmt(tot("plan"))}</b></div><div><span>Produced</span><b>${fmt(tot("ap"))}</b><small>${pct(tot("ap"), tot(basis))} of ${bLab}</small></div>
      <div><span>Dispatched</span><b>${fmt(tot("ad"))}</b><small>${pct(tot("ad"), tot(basis))} of ${bLab}</small></div><div><span>Required${multi ? " (months)" : " (month)"}</span><b>${fmt(tot("req"))}</b><small>${fmt(tot("bal"))} still to dispatch</small></div>
      <div><span>Avg produced / working day</span><b>${fmt(wdDone ? Math.round(tot("ap") / wdDone) : 0)}</b></div><div><span>Avg dispatched / working day</span><b>${fmt(wdDone ? Math.round(tot("ad") / wdDone) : 0)}</b></div></div>
    <h3 class="pd-h3">Project-wise</h3>
    <div class="tw"><table class="t pd-rt"><thead><tr><th>Project</th><th>Status</th><th class="n">Planned</th><th class="n">Produced</th><th class="n">Dispatched</th><th class="n">Dispatched of ${bLab}</th><th class="n">Required${multi ? " (months)" : ""}</th><th class="n">To plan</th><th class="n">To produce</th><th class="n">To dispatch</th><th class="n">Last dispatch</th><th>Critical points / remark</th></tr></thead><tbody>
    ${R.map(r => { const sts = Object.keys(r.st), pc = r[basis] ? Math.round(r.ad * 100 / r[basis]) : null; return `<tr${counts(r.p) ? "" : ' class="dim"'}><td><b>${esc(r.j.code || "?")}</b>${r.j.customer ? `<div class="sub">${esc(r.j.customer)}</div>` : ""}</td><td>${esc(sts.length > 1 ? sts.join(", ") : sts[0])}</td>
      <td class="n">${r.plan ? fmt(r.plan) : "-"}</td><td class="n">${fmt(r.ap)}</td><td class="n">${fmt(r.ad)}</td><td class="n"><span class="pd-pct" style="--p:${Math.min(100, pc || 0)}%">${pc === null ? "-" : pc + "%"}</span></td>
      <td class="n">${r.req ? fmt(r.req) : "-"}</td><td class="n">${r.req ? fmt(r.rplan || 0) : "-"}</td><td class="n">${r.req ? fmt(r.rprod || 0) : "-"}</td><td class="n">${r.req ? `<b>${fmt(r.bal)}</b>` : "-"}</td><td class="n">${r.last ? fmtD(r.last).slice(0, -5) : "-"}</td><td class="pd-rc">${esc([r.p.critical, r.p.remark].filter(Boolean).join(" · ") || "-")}</td></tr>`; }).join("")}</tbody>
    <tfoot><tr><td><b>Total</b></td><td></td><td class="n"><b>${fmt(tot("plan"))}</b></td><td class="n"><b>${fmt(tot("ap"))}</b></td><td class="n"><b>${fmt(tot("ad"))}</b></td><td class="n">${pct(tot("ad"), tot(basis))}</td><td class="n"><b>${fmt(tot("req"))}</b></td><td class="n"><b>${fmt(sum(R.map(r => r.rplan || 0)))}</b></td><td class="n"><b>${fmt(sum(R.map(r => r.rprod || 0)))}</b></td><td class="n"><b>${fmt(tot("bal"))}</b></td><td></td><td></td></tr></tfoot></table></div>
    ${bucket.length > 1 ? `<h3 class="pd-h3">${long ? "Month-wise" : "Day-wise"}</h3>
    <div class="pd-days" style="grid-template-columns:repeat(${bucket.length},minmax(0,1fr))">${bucket.map(x => `<div class="pd-dcol${x.off ? " off" : ""}${x.td ? " td" : ""}" title="${esc(x.title)}: plan ${fmt(x.plan)}, produced ${fmt(x.ap)}, dispatched ${fmt(x.ad)}"><div class="pd-dbars"><i class="b1" style="height:${x.plan * 100 / mx}%"></i><i class="b2" style="height:${x.ap * 100 / mx}%"></i><i class="b3" style="height:${x.ad * 100 / mx}%"></i></div><span>${x.lab}</span></div>`).join("")}</div>
    <div class="pd-legend"><span><i class="lg b1"></i>Plan</span><span><i class="lg b2"></i>Produced</span><span><i class="lg b3"></i>Dispatched</span>${long ? "" : `<span><i class="lg off"></i>Leave</span>`}</div>` : ""}
    ${D.invs.length ? `<h3 class="pd-h3">Dispatches</h3><div class="tw"><table class="t"><thead><tr><th>Date</th><th>Project</th><th class="n">Qty</th><th>Invoice / DC</th></tr></thead><tbody>${D.invs.slice(0, long ? 0 : 200).map(([d, j, q, inv]) => `<tr><td>${fmtD(d)}</td><td>${esc(j.code)}</td><td class="n">${fmt(q)}</td><td>${esc(inv)}</td></tr>`).join("")}</tbody></table></div>${long ? `<p class="sub">${D.invs.length} dispatches. The full list is in the Excel download.</p>` : ""}` : ""}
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
    <div class="card"><h2>Your projects <span class="sub">${P.length}</span></h2>${P.length ? `<div class="tw"><table class="t"><thead><tr><th>Project code</th><th>Full name</th><th>Customer</th><th>Line</th><th class="n">Months planned</th><th>In use</th><th></th></tr></thead><tbody>${P.map(j => `<tr data-pj="${j.id}"><td><input data-pjf="code" value="${esc(j.code)}" maxlength="80" aria-label="Code"${dis}></td><td><input data-pjf="name" value="${esc(j.name || "")}" aria-label="Full name"${dis}></td><td><input data-pjf="customer" value="${esc(j.customer || "")}" aria-label="Customer"${dis}></td><td><select data-pjf="line" aria-label="Line"${dis}><option value="">None</option>${LINES.map(l => `<option${j.line === l ? " selected" : ""}>${l}</option>`).join("")}</select></td><td class="n">${used(j.id)}</td><td><label class="chk"><input type="checkbox" data-pjf="active"${j.active !== false ? " checked" : ""}${dis}> Active</label></td><td>${ep ? "" : "<!--"}<button class="btn sm ghost" data-pd="delproj" data-id="${j.id}"${used(j.id) ? ` title="Used in ${used(j.id)} month plans. Deleting removes those plans too."` : ""}>Delete</button>${ep ? "" : "-->"}</td></tr>`).join("")}</tbody></table></div><p class="sub" style="margin-top:8px">${ep ? "Changes save as you leave a box. Inactive projects stay in old months but are not offered when adding." : "Your admin has not given you permission to change projects."}</p>` : `<p class="sub">No projects yet.</p>`}</div>`;
}

/* ---------- modals ---------- */
const sel = (id, list, v, blank) => `<select id="${id}">${blank !== undefined ? `<option value="">${blank}</option>` : ""}${list.map(x => `<option${x === v ? " selected" : ""}>${x}</option>`).join("")}</select>`;
function openEdit(id) {
  const p = S.plans.find(x => x.id === id); if (!p) return; const j = proj(p.project_id), c = calc(p), prev = planFor(p.project_id, mShift(p.month, -1)), pb = prev ? calc(prev).bal : 0;
  const fixed = c.sel.map(d => `<label class="pd-fx${p.days[d].l ? " lk" : ""}${offOf(p.month).includes(d) ? " ot" : ""}" title="${p.days[d].l ? "Fixed number" : "Split automatically"}"><span>${d}<small>${DOW[dow(p.month, d)]}</small></span><input inputmode="numeric" data-pdq="${d}" value="${c.plan[d]}" data-was="${c.plan[d]}" aria-label="${d} ${MON[mParts(p.month)[1]]}"></label>`).join("");
  TT().openModal(`${j.code} · ${mName(p.month)}`, `<div class="pd-form2">
    <label class="f">Priority${sel("pe-pri", PRI, p.priority || "", "None")}</label><label class="f">Status${sel("pe-st", STATUS, p.status)}</label><label class="f">Line${sel("pe-line", LINES, p.line || j.line || "", "None")}</label>
    <label class="f">This month required<input id="pe-req" inputmode="numeric" value="${num(p.required)}"></label>
    <label class="f">Pending from last month<input id="pe-pend" inputmode="numeric" value="${num(p.pending)}"><span class="sub">${prev ? `Last month's balance: <b>${fmt(pb)}</b> ${pb ? `<button class="linkb" type="button" data-pd="usepb" data-v="${pb}">Use it</button>` : ""}` : "Not planned last month"}</span></label>
    <label class="f">First agreed (original)<input id="pe-orig" inputmode="numeric" value="${p.original ?? ""}" placeholder="${num(p.required)}"><span class="sub">${p.original !== null && p.original !== undefined && num(p.required) !== num(p.original) ? `Revised by ${num(p.required) - num(p.original) > 0 ? "+" : ""}${fmt(num(p.required) - num(p.original))}` : "Kept as agreed in the meeting"}</span></label>
    <label class="f">Plan type${sel("pe-type", ["Planned", "Unplanned"], p.plan_type)}</label><label class="f">In charge<input id="pe-inc" value="${esc(p.in_charge || "")}" maxlength="120"></label><label class="f">Material status<input id="pe-mat" value="${esc(p.material || "")}" list="pd-matl" maxlength="200" placeholder="e.g. PCB - NA"><datalist id="pd-matl">${MAT.map(x => `<option value="${x}">`).join("")}</datalist></label>
    <label class="f">Expected start<input type="date" id="pe-sd" value="${esc(p.start_date || "")}"></label><label class="f">Expected completion<input type="date" id="pe-ed" value="${esc(p.end_date || "")}"></label><span></span>
    <label class="f w">Critical points to track<input id="pe-crit" value="${esc(p.critical || "")}" maxlength="300"></label>
    <label class="f w">Remark<textarea id="pe-rem" rows="2" maxlength="500">${esc(p.remark || "")}</textarea></label></div>
    <div class="pd-msec"><b>Bottlenecks by day</b>${Object.keys(p.days).filter(d => p.days[d].b).sort((a, b) => a - b).map(d => `<label class="pd-bnr"><span>${d} ${MON[mParts(p.month)[1]]}<small>${DOW[dow(p.month, +d)]}</small></span><input data-pdb="${d}" value="${esc(p.days[d].b)}" maxlength="200" aria-label="Bottleneck on ${d}"></label>`).join("") || `<p class="sub">None yet. Clear a box to remove one.</p>`}
      <div class="pd-bnr pd-bnadd"><select id="pe-bnd" aria-label="Day">${Array.from({ length: dim(p.month) }, (_, i) => `<option value="${i + 1}"${i + 1 === Math.max(1, Math.min(dim(p.month), todayD(p.month))) ? " selected" : ""}>${i + 1} ${MON[mParts(p.month)[1]]} ${DOW[dow(p.month, i + 1)]}</option>`).join("")}</select><input id="pe-bnt" maxlength="200" placeholder="e.g. Super Seal connectors short"><button class="btn sm" type="button" data-pd="addbn" data-id="${p.id}">Add</button></div></div>
    <div class="pd-msec"><div class="row" style="gap:6px;flex-wrap:wrap"><b class="grow">Production days</b><button class="btn sm" type="button" data-pd="pickall" data-id="${p.id}">All working days</button><button class="btn sm" type="button" data-pd="pickrest" data-id="${p.id}">Working days from today</button><button class="btn sm" type="button" data-pd="pickclear" data-id="${p.id}">Clear days</button></div>
    ${c.sel.length ? `<p class="sub">Change a day's number to fix it. The rest is split again across the other days.${c.sel.some(d => p.days[d].l) ? ` <button class="linkb" type="button" data-pd="unfix" data-id="${p.id}">Clear fixed numbers</button>` : ""}</p><div class="pd-fxs">${fixed}</div>` : `<p class="sub">No days picked yet. Use the buttons above, or click the boxes in the month grid.</p>`}</div>`,
    `${can("pd_plan") || can("pd_days") ? `<button class="btn pri" data-pd="saveedit" data-id="${p.id}">Save</button><button class="btn ghost" data-pd="close">Cancel</button>` : `<button class="btn ghost" data-pd="close">Close</button>`}<span class="grow"></span>${can("pd_plan") ? `<button class="btn ghost danger" data-pd="delplan" data-id="${p.id}">Remove from ${MON[mParts(p.month)[1]]}</button>` : ""}`);
  if (!can("pd_plan")) $$("#mb .pd-form2 input, #mb .pd-form2 select, #mb .pd-form2 textarea, #mb [data-pd='usepb']").forEach(x => x.disabled = true);
  if (!can("pd_days")) { $$("#mb [data-pdq], #mb [data-pdb]").forEach(x => x.disabled = true); $$("#mb [data-pd='pickall'], #mb [data-pd='pickrest'], #mb [data-pd='pickclear'], #mb [data-pd='unfix'], #mb .pd-bnadd").forEach(x => x.remove()); }
}
function readEdit(p) {
  const g = id => ($("#" + id) || {}).value;
  const was = { ...p, days: JSON.parse(JSON.stringify(p.days || {})) };
  if (!can("pd_plan")) { if (can("pd_days")) readDays(p); return was; }
  p.priority = g("pe-pri") || null; p.status = g("pe-st"); p.line = g("pe-line") || null; p.required = num(g("pe-req")); p.pending = num(g("pe-pend"));
  const o = g("pe-orig"); p.original = o === "" ? (p.original ?? p.required) : num(o);
  const tx = id => (g(id) || "").trim() || null;
  if (can("pd_days")) readDays(p);
  p.plan_type = g("pe-type"); p.material = tx("pe-mat"); p.remark = tx("pe-rem"); p.in_charge = tx("pe-inc"); p.critical = tx("pe-crit"); p.start_date = g("pe-sd") || null; p.end_date = g("pe-ed") || null;
  return was;
}
function readDays(p) {
  $$("[data-pdb]").forEach(i => { const d = i.dataset.pdb, v = i.value.trim(), x = { ...(p.days[d] || {}) }; if (v) x.b = v; else delete x.b; if (Object.keys(x).length) p.days[d] = x; else delete p.days[d]; });
  $$("[data-pdq]").forEach(i => { if (i.value.trim() !== i.dataset.was) { const d = i.dataset.pdq; p.days[d] = { ...(p.days[d] || {}), s: 1, l: 1, q: num(i.value) }; } });
}
function openAdd() {
  const m = S.month, inM = new Set(plansOf(m).map(p => p.project_id)), A = S.projects.filter(j => j.active !== false && !inM.has(j.id)).sort(byRating);
  TT().openModal(`Add to ${mName(m)}`, `${A.length ? `<p class="sub" style="margin-top:0">Tick projects and type this month's required quantity.</p><div class="pd-pick">${A.map(j => `<label class="pd-pk"><input type="checkbox" data-pka="${j.id}"><b>${esc(j.code)}</b><input inputmode="numeric" data-pkq="${j.id}" placeholder="Qty" aria-label="Quantity for ${esc(j.code)}"></label>`).join("")}</div>` : ""}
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
  TT().openModal(`Copy from ${mName(pm)}`, `<p class="sub" style="margin-top:0">Brings the projects across with their priority and line. Type the new required quantity in Month plan after.</p>
    <div class="pd-pick">${L.map(p => { const c = calc(p); return `<label class="pd-pk"><input type="checkbox" data-pcc="${p.id}" checked><b>${esc(proj(p.project_id).code)}</b><span class="sub">balance ${fmt(c.bal)}</span></label>`; }).join("")}</div>
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="pc-carry"> Carry each project's balance as pending</label>`, `<button class="btn pri" data-pd="savecopy">Copy ${L.length}</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}

/* ---------- actions ---------- */
function pickDays(p, how) {
  const m = p.month, off = offOf(m), t = todayD(m), n = dim(m), keep = {};
  Object.entries(p.days || {}).forEach(([d, x]) => { const y = { ...x }; delete y.s; delete y.l; delete y.q; if (Object.keys(y).length) keep[d] = y; });
  if (how !== "clear") for (let d = 1; d <= n; d++) if (!off.includes(d) && (how === "all" || d >= Math.max(1, t)) && t !== 99) keep[d] = { ...(keep[d] || {}), s: 1 };
  if (how !== "clear" && t === 99 && how === "all") for (let d = 1; d <= n; d++) if (!off.includes(d)) keep[d] = { ...(keep[d] || {}), s: 1 };
  p.days = keep;
}
function toggleCell(p, d, on) {
  const x = { ...(p.days[d] || {}) };
  if (on) x.s = 1; else { delete x.s; delete x.l; delete x.q; }
  if (Object.keys(x).length) p.days[d] = x; else delete p.days[d];
}
function askLeave(d) {
  const m = S.month, lv = offOf(m).includes(d), n = plansOf(m).filter(p => p.days[d] && p.days[d].s && !p.days[d].l).length;
  TT().openModal(`${d} ${MON[mParts(m)[1]]} ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow(m, d)]}`, `<p style="margin:0">${lv ? `Make this a working day for every project?` : `Mark this as leave for every project?${n ? ` It is picked as a production day for ${n} project${n > 1 ? "s" : ""}; their quantity will be split across their other days.` : ""}`}</p>`,
    `<button class="btn pri" data-pd="leaveok" data-v="${d}">${lv ? "Make it a working day" : "Mark as leave"}</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
async function toggleLeave(d) {
  const m = S.month, off = [...offOf(m)], was = [...off], i = off.indexOf(d);
  let moved = 0;
  if (i >= 0) off.splice(i, 1); else {
    off.push(d); off.sort((a, b) => a - b);
    plansOf(m).forEach(p => { const x = p.days[d]; if (x && x.s && !x.l) { toggleCell(p, d, false); moved++; queueSave(p, 50); } });
  }
  S.months.set(m, off); rerender();
  try { S.quiet = Date.now() + 4000; await api().pdSaveMonth(m, off); toast(`${d} ${MON[mParts(m)[1]]} is now ${i >= 0 ? "a working day" : "leave"}${moved ? `. Removed from ${moved} plan${moved > 1 ? "s" : ""} and split again` : ""}`); }
  catch (e) { S.months.set(m, was); rerender(); toast("Not saved: " + ((e && e.message) || "")); }
}
async function guard(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { toast((e && e.message) || "Something went wrong"); return false; } }

document.addEventListener("click", async e => {
  if (TT() && TT().view() !== "production") return;
  $$("details.pd-more[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest(".pd-menu button")) d.open = false; });
  const a = e.target.closest("[data-pd]"); const h = e.target.closest("[data-pdday]");
  if (h && h.closest("#pd") && S.mode === "plan" && S.tab === "plan") { if (edDays()) askLeave(+h.dataset.pdday); return; }
  const cc = e.target.closest("[data-pdc]");
  if (cc) { if (!e.target.closest(".pd-cin") && S.ptr !== "mouse" && Date.now() - (S.skipTap || 0) > 500) tapCell(cc); return; }
  if (!a) return;
  const k = a.dataset.pd, id = a.dataset.id, p = id && S.plans.find(x => x.id === id);
  const NEED = { add: "pd_plan", paste: "pd_plan", copy: "pd_plan", saveadd: "pd_plan", savepaste: "pd_plan", savecopy: "pd_plan", delplan: "pd_plan", usepb: "pd_plan", xlsx: "pd_export", xlrep: "pd_export", pickall: "pd_days", pickrest: "pd_days", pickclear: "pd_days", unfix: "pd_days", addbn: "pd_days", newproj: "pd_projects", delproj: "pd_projects" };
  if (NEED[k] && !can(NEED[k])) { toast("Your admin has not given you permission for this"); return; }
  if (k === "tab") { S.tab = a.dataset.v; S.edit = false; ls.set("pd-tab", S.tab); rerender(); }
  else if (k === "mode") { S.mode = a.dataset.v; S.edit = false; selClear(); rerender(); }
  else if (k === "editmode") { S.edit = !S.edit; selClear(); rerender(); }
  else if (k === "selpick") applySel("pick");
  else if (k === "selclear") applySel("clear");
  else if (k === "selnone") selClear();
  else if (k === "selset") { const v = ($("#pd-barnum") || {}).value || ""; if (v.trim() === "") { toast("Type a quantity first"); return; } applySel("set", v.trim()); }
  else if (k === "leaveok") { TT().closeModal(); toggleLeave(+a.dataset.v); }
  else if (k === "mprev" || k === "mnext") { S.month = mShift(S.month, k === "mprev" ? -1 : 1); S.day = ""; S.edit = false; rerender(); }
  else if (k === "mnow") { S.month = mOf(now()); S.day = ""; rerender(); }
  else if (k === "tprev" || k === "tnext") { S.tday = addD(S.tday || isoOf(now()), k === "tprev" ? -1 : 1); rerender(); }
  else if (k === "tnow") { S.tday = ""; rerender(); }
  else if (k === "goday") { S.month = a.dataset.v.slice(0, 8) + "01"; S.day = a.dataset.v; S.tab = "day"; ls.set("pd-tab", "day"); rerender(); }
  else if (k === "dprev" || k === "dnext") { const m = S.month, t = todayD(m); let d = S.day && S.day.slice(0, 8) === m.slice(0, 8) ? +S.day.slice(8) : t > 0 && t < 99 ? t : 1; d += k === "dprev" ? -1 : 1; if (d < 1) { S.month = mShift(m, -1); d = dim(S.month); } else if (d > dim(m)) { S.month = mShift(m, 1); d = 1; } S.day = dateOf(S.month, d); rerender(); }
  else if (k === "gomonth") { S.month = a.dataset.v; S.tab = "plan"; ls.set("pd-tab", "plan"); rerender(); }
  else if (k === "reload") { S.failed = ""; load(); rerender(); }
  else if (k === "close") TT().closeModal();
  else if (k === "edit") openEdit(id);
  else if (k === "add") openAdd();
  else if (k === "paste") openPaste();
  else if (k === "copy") openCopy();
  else if (k === "xlsx") openExport({ from: S.month, to: dateOf(S.month, dim(S.month)), label: mName(S.month) });
  else if (k === "xlrep") openExport(rangeNow());
  else if (k === "xlgo") { const o = readExport(); TT().closeModal(); buildExcel(XG, o); }
  else if (k === "xlall" || k === "xlnone") { $$(a.dataset.v === "cols" ? "#mb [data-xlc]" : "#mb [data-xls]").forEach(c => c.checked = k === "xlall"); }
  else if (k === "rmode") { rangeNow(); S.rp.mode = a.dataset.v; rerender(); }
  else if (k === "rprev" || k === "rnext") { const st = k === "rprev" ? -1 : 1, R = S.rp; if (R.mode === "day") R.day = addD(R.day, st); else if (R.mode === "week") R.day = addD(R.day, 7 * st); else if (R.mode === "month") S.month = mShift(S.month, st); rerender(); }
  else if (k === "usepb") { $("#pe-pend").value = a.dataset.v; }
  else if (k === "addbn") {
    if (!p) return; const v = ($("#pe-bnt").value || "").trim(); if (!v) { toast("Type the bottleneck"); return; }
    readEdit(p); const d = $("#pe-bnd").value; p.days[d] = { ...(p.days[d] || {}), b: v }; queueSave(p, 50); openEdit(p.id); rerender();
  }
  else if (k === "pickall" || k === "pickrest" || k === "pickclear" || k === "unfix") {
    if (!p) return; readEdit(p);
    if (k === "unfix") Object.values(p.days).forEach(x => { delete x.l; delete x.q; }); else pickDays(p, { pickall: "all", pickrest: "rest", pickclear: "clear" }[k]);
    queueSave(p, 50); openEdit(p.id); rerender();
  }
  else if (k === "saveedit") { if (!p) return; readEdit(p); TT().closeModal(); rerender(); clearTimeout(saveQ.get(p.id)); await savePlan(p); toast("Saved"); }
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
  else if (e.key === " " && S.mode === "plan") { e.preventDefault(); applySel("pick"); }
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
  const x = p.days[d] || {}, cur = S.mode === "plan" ? (x.s ? calc(p).plan[d] || "" : "") : (x[S.mode] ?? "");
  td.innerHTML = `<input class="pd-cin" inputmode="numeric" value="${first !== "" ? first : cur}" aria-label="Quantity">`;
  const i = td.querySelector("input"); i.focus(); if (first === "") i.select(); else i.setSelectionRange(i.value.length, i.value.length);
  let done = false;
  const finish = (save, move) => { if (done) return; done = true; if (save) applySel("set", i.value.trim()); else rerender(); if (move) moveActive("ArrowDown", false); };
  i.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); finish(true, SEL.cells.size === 1); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } else if (e.key === "Tab") { e.preventDefault(); finish(true); moveActive("ArrowRight", false); } });
  i.addEventListener("blur", () => finish(true));
}
function applySel(op, val) {
  const f = S.mode, by = new Map();
  SEL.cells.forEach(k => { const [id, d] = k.split(":"); if (!by.has(id)) by.set(id, []); by.get(id).push(+d); });
  let changed = 0;
  by.forEach((ds, id) => { const p = S.plans.find(x => x.id === id); if (!p) return; const off = offOf(p.month);
    if (f === "plan") {
      if (op === "pick") { const work = ds.length > 1 ? ds.filter(d => !off.includes(d)) : ds, all = work.every(d => p.days[d] && p.days[d].s);
        work.forEach(d => { if (all) toggleCell(p, d, false); else { const x = { ...(p.days[d] || {}), s: 1 }; delete x.l; delete x.q; p.days[d] = x; } }); }
      else if (op === "clear" || (op === "set" && (val === "" || num(val) <= 0))) { if (op === "set" && val === "" && ds.every(d => !(p.days[d] && p.days[d].s))) return; ds.forEach(d => toggleCell(p, d, false)); }
      else if (op === "set") ds.forEach(d => { p.days[d] = { ...(p.days[d] || {}), s: 1, l: 1, q: num(val) }; });
    } else {
      ds.forEach(d => { const x = { ...(p.days[d] || {}) };
        if (op === "clear" || (op === "set" && val === "")) delete x[f]; else if (op === "set") x[f] = Math.max(0, num(val)); else return;
        if (Object.keys(x).length) p.days[d] = x; else delete p.days[d]; });
    }
    changed++; queueSave(p, 300); });
  rerender(); if (changed && op === "clear") toast(`Cleared ${SEL.cells.size} box${SEL.cells.size > 1 ? "es" : ""}`);
}
function selBar() {
  let bar = $("#pd-bar"); const n = SEL.cells.size;
  if (!n || !S.edit || S.tab !== "plan") { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement("div"); bar.id = "pd-bar"; const host = $("#pd"); if (!host) return; host.appendChild(bar); }
  const plan = S.mode === "plan";
  bar.innerHTML = `<b>${n} box${n > 1 ? "es" : ""} selected</b>
    ${plan ? `<button class="btn sm" data-pd="selpick">Pick / unpick days</button>` : ""}
    <span class="pd-barset"><input id="pd-barnum" inputmode="numeric" placeholder="${plan ? "Fixed qty" : "Qty"}" aria-label="Quantity for the selected boxes"><button class="btn sm" data-pd="selset">Set</button></span>
    <button class="btn sm danger" data-pd="selclear">Clear</button><button class="btn sm ghost icon" data-pd="selnone" aria-label="Unselect" title="Unselect (Esc)">×</button>`;
}
function paintCells(p) {
  const tr = $(`tr[data-pdrow="${p.id}"]`); if (!tr) return;
  const c = calc(p), off = offOf(p.month);
  tr.querySelectorAll("[data-pdc]").forEach(td => { const d = +td.dataset.pdc.split(":")[1], x = p.days[d] || {}, lv = off.includes(d);
    td.classList.toggle("sel", !!x.s); td.classList.toggle("lk", !!(x.s && x.l)); td.classList.toggle("ot", !!(x.s && lv)); td.classList.toggle("bn", !!x.b);
    td.innerHTML = x.s ? fmt(c.plan[d]) : ""; });
  const set = (k, h) => { const e = tr.querySelector(`[data-pds="${k}"]`); if (e) e.innerHTML = h; };
  set("days", c.sel.length || "-"); set("per", c.sel.length ? fmt(c.perDay) : "-"); remSet(tr, p, c);
  const tg = tr.querySelector('[data-pds="target"]');
  if (tg) { tg.classList.remove("pd-short", "pd-over"); const k = shortCls(p, c).trim(); if (k) tg.classList.add(k); if (gapOf(p, c)) tg.title = gapMsg(p, c); else tg.removeAttribute("title");
    tg.innerHTML = fmt(c.target) + shortTag(p, c) + (num(p.pending) ? `<small class="pd-pend" title="Includes ${fmt(p.pending)} pending from last month">+${fmt(p.pending)}</small>` : ""); }
}

/* typing numbers in the grid or the daily entry */
document.addEventListener("change", e => {
  const i = e.target;
  if (i.matches && i.matches("[data-pdi]")) {
    const [id, d, f0] = i.dataset.pdi.split(":"), f = f0 || S.mode, p = S.plans.find(x => x.id === id); if (!p) return;
    const raw = i.value.trim(), x = { ...(p.days[d] || {}) };
    if (raw === "") delete x[f]; else { x[f] = Math.max(0, num(raw)); i.value = x[f]; }
    if (Object.keys(x).length) p.days[d] = x; else delete p.days[d];
    queueSave(p, 300);
    if (S.tab === "day") {
      const ds = $("[data-pdday-sum]"); if (ds) { const ids = new Set($$("#pd tbody tr[data-pdrow]").map(r => r.dataset.pdrow)); ds.innerHTML = daySum(rowsFor(S.month).filter(x => ids.has(x.p.id)), +d); } }
    else patchRow(p);
    return;
  }
  if (i.matches && i.matches("[data-pdt]")) {
    const [id, d, f] = i.dataset.pdt.split(":"), p = S.plans.find(x => x.id === id); if (!p) return;
    const v = i.value.trim(), x = { ...(p.days[d] || {}) }; if (v) x[f] = v.slice(0, 200); else delete x[f];
    if (Object.keys(x).length) p.days[d] = x; else delete p.days[d]; queueSave(p, 300); return;
  }
  if (i.matches && i.matches("[data-pdf]")) {
    const k = i.dataset.pdf;
    if (k === "day") { if (i.value) { S.month = i.value.slice(0, 8) + "01"; S.day = i.value; } }
    else if (k === "fy") S.fy = +i.value;
    else if (k === "tday") { if (i.value) S.tday = i.value === isoOf(now()) ? "" : i.value; }
    else if (k === "rday") { if (i.value) S.rp.day = i.value; }
    else if (k === "rfy") S.rp.fy = +i.value;
    else if (k === "rfrom" || k === "rto") { if (i.value) S.rp[k === "rfrom" ? "from" : "to"] = i.value; }
    else { S[k] = i.value; if (k === "sort") ls.set("pd-sort", i.value); }
    i.blur(); rerender(); return;
  }
  if (i.matches && i.matches("[data-pjf]")) {
    const tr = i.closest("[data-pj]"), j = S.projects.find(x => x.id === tr.dataset.pj); if (!j) return;
    const f = i.dataset.pjf, v = f === "active" ? i.checked : i.value.trim() || null;
    if (f === "code" && !v) { i.value = j.code; toast("A project needs a code"); return; }
    if (f === "code" && S.projects.some(x => x.id !== j.id && x.code.toLowerCase() === v.toLowerCase())) { i.value = j.code; toast("That code already exists"); return; }
    const old = j[f]; j[f] = v; S.quiet = Date.now() + 4000;
    api().pdSaveProject({ id: j.id, [f]: v }).then(() => toast("Saved")).catch(err => { j[f] = old; i.value = old ?? ""; toast("Not saved: " + ((err && err.message) || "")); });
  }
});
/* Enter in the grid moves down to the same day of the next project, like Excel */
document.addEventListener("keydown", e => {
  const i = e.target; if (!i.matches || !i.matches(".pd-in")) return;
  if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = $$(".pd-in"), col = i.closest("td").cellIndex, rows = $$("#pd tbody tr"), r = rows.indexOf(i.closest("tr"));
  const next = rows[r + (e.key === "ArrowUp" ? -1 : 1)]; if (!next) return;
  const t = next.cells[col] && next.cells[col].querySelector(".pd-in"); if (t && all.includes(t)) { e.preventDefault(); i.dispatchEvent(new Event("change", { bubbles: true })); t.focus(); t.select(); }
});
addEventListener("beforeunload", e => { if (saveQ.size || S.saving) { saveQ.forEach((t, id) => { clearTimeout(t); const p = S.plans.find(x => x.id === id); if (p) savePlan(p); }); e.preventDefault(); } });

/* ---------- Excel download: pick what goes in; laid out like the Dynolt tracker workbook ---------- */
let XL = null, XG = null;
function loadXL() { if (window.ExcelJS) return Promise.resolve(window.ExcelJS); if (XL) return XL; XL = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/exceljs.min.js"; s.onload = () => res(window.ExcelJS); s.onerror = () => { XL = null; rej(new Error("Could not load the Excel tool")); }; document.head.appendChild(s); }); return XL; }
const XSECT = [["summary", "Summary boxes", "Required, produced, dispatched, remaining and % completed for the period"], ["projects", "Project-wise table", "One row per project, with the columns ticked below"], ["daywise", "Day-wise totals", "Plan, produced and dispatched for each day (each month for long periods)"],
  ["gplan", "Plan by day", "Project x day grid of the day plan (by month for long periods)"], ["gprod", "Produced by day", "Project x day grid of produced quantities (by month for long periods)"], ["gdisp", "Dispatched by day", "Project x day grid of dispatched quantities (by month for long periods)"], ["invoices", "Dispatch log", "Every dispatch with its invoice or DC number"], ["bottlenecks", "Bottlenecks", "Day-wise bottlenecks and critical points"]];
const XCOLS = [
  ["priority", "Priority", 9, "t", r => r.p.priority || ""], ["pend", "PM Pending Qty.", 11, "n", r => r.pend, "open"], ["tm", "TM Required Qty.", 11, "n", r => r.tm, "open"],
  ["orig", "Original TM Qty.", 11, "n", r => r.hasOrig ? r.orig : null, "open"], ["rev", "Revision", 10, "r", r => r.rev, "open"], ["tgt", "Total Required Qty.", 12, "n", r => r.tgt, "open"],
  ["plan", "Planned Qty. (period)", 12, "n", r => r.plan, "sum"], ["ap", "Produced Qty.", 11, "n", r => r.ap, "sum"], ["ad", "Dispatched Qty.", 11, "n", r => r.ad, "sum"],
  ["rplan", "Remaining to Plan Qty.", 12, "n", r => r.open ? r.rplan || 0 : null, "open"], ["rprod", "Remaining to Produce Qty.", 12, "n", r => r.open ? r.rprod || 0 : null, "open"], ["bal", "Remaining to Dispatch Qty.", 12, "n", r => r.open ? r.bal : null, "open"], ["pct", "% Completed", 11, "p", null, "pct"], ["need", "PDD Qty. (per day needed)", 12, "n", r => r.open && r.need ? r.need : null, "open"],
  ["status", "Status", 11, "t", r => Object.keys(r.st).join(", ")], ["line", "Line", 7, "t", r => r.p.line || r.j.line || ""], ["incharge", "In Charge", 18, "t", r => r.p.in_charge || ""],
  ["prodDays", "Days with Production", 11, "n", r => r.prodDays], ["last", "Last Dispatch", 12, "d", r => r.last || null], ["start", "Expected Start", 12, "d", r => r.p.start_date || null], ["end", "Expected Completion", 12, "d", r => r.p.end_date || null],
  ["material", "Material Status", 24, "w", r => r.p.material || ""], ["remark", "Remark", 34, "w", r => r.p.remark || ""], ["critical", "Critical Points to Track", 34, "w", r => r.p.critical || ""],
  ["name", "Project Name", 34, "w", r => r.j.name || ""], ["customer", "Customer", 26, "w", r => r.j.customer || ""], ["ptype", "Plan Type", 11, "t", r => r.unpl ? "Unplanned" : "Planned"]];
const XDEF = { s: ["summary", "projects", "daywise", "gprod", "gdisp", "invoices", "bottlenecks"], c: ["priority", "pend", "tm", "tgt", "ap", "ad", "rplan", "rprod", "bal", "pct", "need", "status", "line", "incharge", "material", "remark", "critical"], closed: true };
function openExport(g) {
  XG = g; let o = XDEF; try { o = { ...XDEF, ...JSON.parse(ls.get("pd-xl") || "{}") }; } catch (e) {}
  TT().openModal(`Download Excel: ${g.label}`, `<p class="sub" style="margin-top:0">Pick what goes into the file. Your choice is remembered for next time.</p>
    <div class="row" style="gap:8px"><b class="grow">Sheets</b><button class="linkb" type="button" data-pd="xlall" data-v="sheets">All</button><button class="linkb" type="button" data-pd="xlnone" data-v="sheets">None</button></div>
    <div class="pd-xs">${XSECT.map(([k, l, d]) => `<label class="pd-xo"><input type="checkbox" data-xls="${k}"${o.s.includes(k) ? " checked" : ""}><span><b>${l}</b><small>${d}</small></span></label>`).join("")}</div>
    <div class="pd-msec"><div class="row" style="gap:8px"><b class="grow">Project-wise columns</b><button class="linkb" type="button" data-pd="xlall" data-v="cols">All</button><button class="linkb" type="button" data-pd="xlnone" data-v="cols">None</button></div>
    <p class="sub" style="margin:4px 0 8px">Sl. No. and Project Code are always included.</p>
    <div class="pd-xc">${XCOLS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-xlc="${k}"${o.c.includes(k) ? " checked" : ""}> ${l}</label>`).join("")}</div>
    <label class="chk" style="margin-top:14px"><input type="checkbox" id="xl-closed"${o.closed ? " checked" : ""}> Include closed and cancelled projects (shown in grey, not counted in totals)</label></div>`,
    `<button class="btn pri" data-pd="xlgo">${TT().ic("xls")} Download</button><button class="btn ghost" data-pd="close">Cancel</button>`);
}
function readExport() {
  const o = { s: $$("#mb [data-xls]").filter(c => c.checked).map(c => c.dataset.xls), c: $$("#mb [data-xlc]").filter(c => c.checked).map(c => c.dataset.xlc), closed: !!($("#xl-closed") || {}).checked };
  ls.set("pd-xl", JSON.stringify(o)); return o;
}
async function buildExcel(g, o) {
  if (!o.s.length) { toast("Pick at least one sheet"); return; }
  try {
    const X = await loadXL(), D = rangeData(g.from, g.to), wb = new X.Workbook(), long = D.days.length > 62;
    const R = D.R.filter(r => o.closed || r.open || r.ap || r.ad || r.p.status === "On Hold").sort((a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1) || byRating(a.j, b.j));
    const NAVY = "FF1F3864", LINE = "FFC9D3E3", AR = "Arial";
    const fill = c => ({ type: "pattern", pattern: "solid", fgColor: { argb: c } });
    const bd = { top: { style: "thin", color: { argb: LINE } }, left: { style: "thin", color: { argb: LINE } }, bottom: { style: "thin", color: { argb: LINE } }, right: { style: "thin", color: { argb: LINE } } };
    const NUM = '#,##0;-#,##0;"-"', PCT = '0%;-0%;"-"', REV = '+#,##0;-#,##0;"-"', DT = "dd-mmm-yy";
    const U = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
    const sheet = (name, title, widths) => {
      const ws = wb.addWorksheet(name, { views: [{ showGridLines: false }], properties: { defaultRowHeight: 18 } });
      widths.forEach((w, i) => ws.getColumn(i + 1).width = w);
      const t = ws.getCell("A1"); t.value = title; t.font = { name: AR, size: 15, bold: true, color: { argb: NAVY } }; t.alignment = { vertical: "middle" }; ws.getRow(1).height = 28;
      ws.getRow(2).height = 8.5;
      const sel = (col, lab, val, fmt) => { const a = ws.getCell(3, col), b = ws.getCell(3, col + 1); a.value = lab; a.font = { name: AR, size: 10, bold: true }; a.fill = fill("FFD9E1F2"); b.value = val; b.font = { name: AR, size: 11, bold: true, color: { argb: "FF0000FF" } }; b.fill = fill("FFFFF2CC"); if (fmt) b.numFmt = fmt; [a, b].forEach(c => { c.border = bd; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; }); };
      sel(1, "Period", g.from === g.to ? g.label : `${g.label}  (${fmtD(g.from)} to ${fmtD(g.to)})`); ws.mergeCells(3, 2, 3, 6); for (let c = 3; c <= 6; c++) ws.getCell(3, c).border = bd; ws.getRow(3).height = 30;
      ws.getRow(4).height = 8.5; return ws;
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
    list("invoices", "DISPATCH LOG", "DISPATCH LOG", ["Sl. No.", "Date", "Project Code", "Customer", "Dispatched Qty.", "Invoice / DC No."], [7, 12, 24, 30, 12, 34], D.invs.map(([d, j, q, inv], i) => [i + 1, U(d), j.code, j.customer || "", q, inv]), ["c", "d", "code", "w", "n", "w"]);
    list("bottlenecks", "BOTTLENECKS", "BOTTLENECKS", ["Sl. No.", "Date", "Project Code", "Bottleneck", "Critical Points to Track"], [7, 12, 24, 50, 44], D.bns.map(([d, j, b, c], i) => [i + 1, U(d), j.code, b, c]), ["c", "d", "code", "w", "w"]);
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); a.download = `Dynolt_Production_Dispatch_${g.from}_to_${g.to}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Excel downloaded");
  } catch (e) { toast((e && e.message) || "Download failed"); }
}

window.PD = { view, after, busy, reload: () => S.loaded ? load(true) : null };
if (window.TT && TT().me() && TT().view() === "production") TT().render();
}
