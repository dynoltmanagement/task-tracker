/* Dynolt Tracker: admin console. Its own sign-in (separate from the tracker's), admins only. */
{
const TT_VERSION = "20261224095401";
if (/[?&]u=\d/.test(location.search)) { const u = new URL(location.href); u.searchParams.delete("u"); history.replaceState(null, "", u.pathname + u.search + u.hash); }
const cfg = window.TT_CONFIG || {};
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = d => d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }).replace(/ /g, "-") : "";
const ago = d => { if (!d) return "Never"; const m = (Date.now() - new Date(d)) / 60000; if (m < 60) return "Just now"; if (m < 1440) return `${Math.round(m / 60)} h ago`; const dd = Math.round(m / 1440); return dd < 31 ? `${dd} d ago` : fmt(d); };
const initials = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
function toast(m) { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 3200); }

/* Same keys the tracker uses. Unticked means that person cannot use it. */
/* Parts (TT, PDT, PJT), each switched on or off for a person, with its own features underneath; then settings that apply to both. */
const PARTS = [
  ["tasks", "Task tracker", "Dashboard, Tasks and Settings come with it.", [
    ["Pages", [["calendar", "Calendar"], ["reports", "Reports"], ["team", "Team"], ["templates", "Templates"]]],
    ["Tasks", [["create_tasks", "Create and duplicate tasks"], ["delete_tasks", "Delete tasks"], ["subtasks", "Subtasks and splitting a task"], ["bulk", "Select many tasks at once"], ["board", "Board view"],
      ["recurring", "Repeating tasks"], ["blocked_by", "\"Blocked by\" links"], ["attachments", "Attachments"], ["assign_others", "Give tasks to other people"], ["forward", "Forward and split shared tasks"], ["forward_free", "Forward without the assigner's approval"], ["email", "Email tasks"]]],
    ["Team and data", [["share_tracker", "Let team members sign in to see their tasks"], ["categories", "Add and remove categories"], ["import_export", "Import, export, backup and restore"]]]]],
  ["production", "Production & Dispatch Tracker", "", [
    ["Pages", [["pd_view_today", "Dashboard"], ["pd_view_quick", "Quick entry"], ["pd_view_plan", "Plan (yearly, monthly and daily)"], ["pd_view_day", "Daily entry"], ["pd_view_report", "Report"], ["pd_view_projects", "Projects"]]],
    ["What they can change", [["pd_plan", "Plans: quantities, status, priority, add or remove projects"], ["pd_days", "Plan days, day quantities, leave days and bottlenecks"], ["pd_actual", "Produced and dispatched quantities, invoices and problems of the day"], ["pd_projects", "Add and edit projects"], ["pd_export", "Download Excel"]]]]],
];
PARTS.push(["projects", "Project Tracker", "Projects comes with it. Each person sees the projects they manage or are on the team of.", [
  ["Pages", [["pj_v_dash", "Dashboard"], ["pj_v_timeline", "Timeline"], ["pj_v_ms", "Milestones"], ["pj_v_prod", "Production"], ["pj_v_tasks", "Tasks"], ["pj_v_risks", "Risks and issues"], ["pj_v_load", "Workload"]]],
  ["What they can do", [["pj_add", "Add their own projects: a new one, or an existing one with no manager"], ["pj_manage", "Run the projects they manage: details, team, phases and milestones"], ["pj_risks", "Raise and update risks and issues"], ["pj_tasks", "Add tasks to projects and link their TT tasks"], ["pj_numbers", "See production and dispatch numbers of their projects"]]],
  ["Beyond their own projects", [["pj_all", "See all projects (management view)"], ["pj_edit", "Add projects for anyone and choose their managers (also sees all projects)"]]]]]);
const COMMON = [["App", [["notifications", "Notifications bell"], ["install", "Download the app"], ["dark_mode", "Switch light and dark mode"]]],
  ["Own account", [["change_name", "Change own name"], ["change_picture", "Change profile picture"], ["change_username", "Change own username"], ["change_password", "Change own password"], ["change_email", "Request an email change"], ["delete_account", "Delete own account"]]]];
const PERMS = [...PARTS.flatMap(x => x[3]), ...COMMON];
const ALLKEYS = [...PARTS.map(x => x[0]), ...PERMS.flatMap(g => g[1].map(x => x[0]))];
/* opt-in keys are off unless set to true; every other key is on unless set to false */
const OPTIN = new Set(["projects", "pj_all", "pj_edit", "production", "pd_view_today", "pd_view_quick", "pd_view_plan", "pd_view_day", "pd_view_report", "pd_view_projects", "pd_plan", "pd_days", "pd_actual", "pd_projects", "pd_export"]);
const isOn = (P, k) => OPTIN.has(k) ? (P || {})[k] === true : (P || {})[k] !== false;

function makeApi() {
  if (!window.supabase || !cfg.SUPABASE_URL) return null;
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { storageKey: "tt-admin-auth", persistSession: true } });
  const ok = r => { if (r.error) throw r.error; return r.data; };
  return {
    async user() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; },
    async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    async signOut() { await sb.auth.signOut(); },
    async profile(id) { return ok(await sb.from("profiles").select("*").eq("id", id).maybeSingle()); },
    async profiles() { return ok(await sb.from("profiles").select("*").order("created_at")); },
    async requests() { return ok(await sb.from("email_change_requests").select("*").order("created_at", { ascending: false }).limit(200)); },
    async settings() { return ok(await sb.from("app_settings").select("*").eq("id", 1).maybeSingle()); },
    async updateSettings(p) { return ok(await sb.rpc("admin_update_settings", { p })); },
    async setPerms(uid, p) { ok(await sb.rpc("admin_set_perms", { uid, p })); },
    /* job titles (update 16) */
    async titles() { const r = await sb.from("job_titles").select("*").order("name"); return r.error ? null : r.data; },
    async saveTitle(tid, n, p) { return ok(await sb.rpc("admin_save_title", { tid, n, p })); },
    async deleteTitle(tid, move_to) { ok(await sb.rpc("admin_delete_title", { tid, move_to })); },
    async setTitle(uid, t) { return ok(await sb.rpc("admin_set_title", { uid, t })); },
    async setAdmin(uid, flag) { ok(await sb.rpc("admin_set_admin", { uid, flag })); },
    async setName(uid, n) { ok(await sb.rpc("admin_set_name", { uid, n })); },
    async setUsername(uid, u) { return ok(await sb.rpc("admin_set_username", { uid, u })); },
    async loginEmail(u) { const r = await sb.rpc("login_email", { u }); if (r.error) throw r.error; return r.data; },
    async changeOwnPassword(password) { ok(await sb.auth.updateUser({ password })); },
    async fn(action, body) {
      const { data, error } = await sb.functions.invoke("tt-admin", { body: { action, ...(body || {}) } });
      if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) {} throw new Error(/failed to send|fetch/i.test(m) ? "The admin service is not reachable. Check that the tt-admin function is deployed." : m); }
      if (data && data.error) throw new Error(data.error);
      return data;
    },
  };
}
const api = window.TT_ADMIN_MOCK || makeApi();
let me = null, profiles = [], users = new Map(), reqs = [], settings = null, tab = "accounts", q = "", openId = null, titles = null, openTitle = null;
const titleOf = id => (titles || []).find(t => t.id === id) || null;
const titleName = p => (titleOf(p.job_title_id) || {}).name || "";
/* what a person can use: their title's switches, then anything set for that one person */
const effPerms = p => ({ ...((titleOf(p.job_title_id) || {}).perms || {}), ...(p.perms || {}) });
/* short names of the parts a person can open (admins get every part) */
const PART_SHORT = { tasks: "TT", production: "PDT", projects: "PJT" };
const PART_ABBR = { tasks: "TT", production: "PDT", projects: "PJT" };
const partsOf = p => PARTS.filter(([k]) => p.is_admin || isOn(effPerms(p), k)).map(([k, l]) => PART_SHORT[k] || l);
const offCount = P => Object.entries(P || {}).filter(([k, v]) => v === false && !OPTIN.has(k) && !PARTS.some(x => x[0] === k)).length;
const titleList = (id, value) => `<input type="text" id="${id}" list="${id}-dl" value="${esc(value || "")}" placeholder="e.g. Quality Engineer" maxlength="60"><datalist id="${id}-dl">${(titles || []).map(t => `<option value="${esc(t.name)}"></option>`).join("")}</datalist>`;

const errMsg = e => { const m = (e && e.message) || String(e); const k = m.match(/^TT_[A-Z_]+:\s*(.*)$/s); if (k) return k[1][0].toUpperCase() + k[1].slice(1); if (/invalid login/i.test(m)) return "Wrong email, username or password."; if (/jwt|expired/i.test(m)) return "Your sign-in has expired. Sign in again."; return m; };
const pendingN = () => reqs.filter(r => r.status === "pending").length;
const pName = id => { const p = profiles.find(x => x.id === id); return p ? (p.full_name || p.email) : "Deleted account"; };
const avatar = p => p && p.avatar && p.avatar.startsWith("data:image/") ? `<span class="av"><img src="${esc(p.avatar)}" alt=""></span>` : `<span class="av">${esc(initials(p ? p.full_name || p.email : "?"))}</span>`;
const isDisabled = id => { const u = users.get(id); return !!(u && u.banned_until && new Date(u.banned_until) > new Date()); };

async function load() {
  const [P, R, S, T] = await Promise.all([api.profiles(), api.requests().catch(() => []), api.settings().catch(() => null), api.titles ? api.titles().catch(() => null) : null]);
  profiles = P || []; reqs = R || []; settings = S; titles = T;
  try { const L = await api.fn("list_users"); users = new Map((L.users || []).map(u => [u.id, u])); } catch (e) { users = new Map(); toast(errMsg(e)); }
  const mp = profiles.find(p => p.id === me.id); if (mp) me = { ...me, ...mp };
}

async function start() {
  if (!api) { showLogin("This copy is not connected to a database yet."); return; }
  const u = await api.user().catch(() => null);
  if (!u) return showLogin();
  const p = await api.profile(u.id).catch(() => null);
  if (!p || !p.is_admin) { await api.signOut(); return showLogin("This account is not an admin. Ask an admin to give you admin rights."); }
  me = { id: u.id, email: u.email, ...p };
  try { await load(); } catch (e) { toast(errMsg(e)); }
  $("#login").hidden = true; $("#app").hidden = false; render();
  const pn = document.querySelector(".pname[data-pname-static]"); if (pn && window.PNFIT) PNFIT.set(pn, "Tracker Admin Console");
}
function showLogin(msg) { $("#app").hidden = true; $("#login").hidden = false; $("#lerr").textContent = msg || ""; }
$("#lform").addEventListener("submit", async e => {
  e.preventDefault(); const b = $("#lbtn"); b.disabled = true; $("#lerr").textContent = "";
  try { let id = $("#lemail").value.trim().toLowerCase();
    if (!id.includes("@")) { const em = await api.loginEmail(id).catch(() => null); if (!em) throw new Error("Wrong email, username or password. If usernames are not set up yet, use your email."); id = em; }
    await api.signIn(id, $("#lpass").value); $("#lpass").value = ""; await start(); }
  catch (err) { $("#lerr").textContent = errMsg(err); } finally { b.disabled = false; }
});

/* ---------------- views ---------------- */
const TABS = [["accounts", "Accounts"], ["titles", "Job titles"], ["create", "Create account"], ["requests", "Email requests"], ["settings", "Site settings"], ["mine", "My admin account"]];
function render() {
  $("#who").textContent = `${me.full_name || ""} · ${me.email}`;
  /* switch between the parts (TT, PDT, PJT) and the admin console */
  { let last = "today"; try { last = localStorage.getItem("tt-lastv") || "today"; } catch (e) {}
    const sv = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
    const A = [["./#" + last, "Task tracker", sv('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>'), false],
      ["./#production", "Production", sv('<path d="M3 21V10l5 3V10l5 3V10l5 3V4h3v17z"/><path d="M7 17h2M12 17h2M17 17h2"/>'), false],
      ["./#projects", "Projects", sv('<path d="M4 4v16h16"/><path d="M7 8h7M10 12h8M8 16h5" stroke-width="2.4"/>'), false],
      ["admin.html", "Admin console", sv('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3z"/><path d="m9 12 2 2 4-4"/>'), true]];
    const ap = $("#apps"); if (ap) ap.innerHTML = A.map(([h, l, i, on]) => `<a class="app${on ? " on" : ""}" href="${h}" title="${l}" aria-label="${l}"${on ? ' aria-current="page"' : ""}>${i}<span>${l}</span></a>`).join(""); }
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<button class="tab${tab === k ? " on" : ""}" data-tab="${k}"><span class="tl">${l}</span>${k === "requests" && pendingN() ? `<span class="n">${pendingN()}</span>` : ""}</button>`).join("");
  $("#main").innerHTML = { accounts: vAccounts, titles: vTitles, create: vCreate, requests: vRequests, settings: vSettings, mine: vMine }[tab]();
  if (openId) drawUser(openId); else if (openTitle) drawTitle(openTitle);
}
function vAccounts() {
  const s = q.trim().toLowerCase();
  const list = profiles.filter(p => !s || `${p.full_name} ${p.email} ${p.username || ""} ${titleName(p)}`.toLowerCase().includes(s));
  return `<div class="card glass"><div class="row" style="margin-bottom:12px"><div><h2>Accounts <span class="sub">${profiles.length}</span></h2><div class="sub">Click an account to change its name, email, password, permissions, admin rights or access.</div></div><span class="grow"></span>
    <input type="search" id="aq" placeholder="Search name, email, username or title" value="${esc(q)}" style="max-width:280px" aria-label="Search accounts"></div>
    <div class="tw"><table><thead><tr><th>Name</th><th>Email</th>${titles ? "<th>Job title</th>" : ""}<th>Parts</th><th>Status</th><th class="hide-sm">Joined</th><th class="hide-sm">Last sign-in</th></tr></thead><tbody>
    ${list.map(p => { const u = users.get(p.id), off = offCount(effPerms(p));
      return `<tr class="click" data-user="${p.id}"><td><div class="row" style="gap:10px;flex-wrap:nowrap">${avatar(p)}<b>${esc(p.full_name || "(no name)")}</b></div></td><td>${esc(p.email)}${p.username ? `<div class="sub">${esc(p.username)}</div>` : ""}</td>${titles ? `<td>${titleName(p) ? esc(titleName(p)) : `<span class="chip amber">Not set</span>`}</td>` : ""}
      <td><div class="row" style="gap:5px">${partsOf(p).map(l => `<span class="chip">${l}</span>`).join("") || `<span class="chip amber">None</span>`}</div></td>
      <td><div class="row" style="gap:5px">${p.is_admin ? `<span class="chip ok">Admin</span>` : ""}${isDisabled(p.id) ? `<span class="chip red">Disabled</span>` : `<span class="chip">Active</span>`}${off ? `<span class="chip amber">${off} limited</span>` : ""}${p.id === me.id ? `<span class="chip">You</span>` : ""}</div></td>
      <td class="hide-sm">${esc(fmt(p.created_at))}</td><td class="hide-sm">${esc(u ? ago(u.last_sign_in_at) : "")}</td></tr>`; }).join("") || `<tr><td colspan="${titles ? 7 : 6}" class="empty">No account matches.</td></tr>`}
    </tbody></table></div></div>`;
}
/* One row per part (TT, PDT, and any tracker added later) plus a row for settings shared by all parts.
   The tick box says whether the person gets the part; the arrow on the right opens its features. */
const PEXP = new Set();
/* parts with a standard set: "Default" gives the part and ticks exactly that set */
/* TT: everything except deleting, forwarding without approval, and import/export/backup.
   PDT: every page and entering produced and dispatched quantities; planning, projects and downloads stay off. */
const PART_DEFAULT = {
  tasks: { on: k => !["delete_tasks", "forward_free", "import_export"].includes(k) },
  production: { on: k => k.startsWith("pd_view_") || k === "pd_actual" },
  projects: { on: k => k !== "pj_all" && k !== "pj_edit" } };
const CHEV = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
const featCount = (perms, G) => { const K = G.flatMap(g => g[1].map(x => x[0])); return [K.filter(k => isOn(perms, k)).length, K.length]; };
const permBoxes = (prefix, perms) => {
  let gi = 0;
  const grp = ([g, items], dk) => { const i = gi++; return `<div class="ptitle row" style="gap:8px"><span class="grow">${g}</span>${dk ? `<button class="linkb" type="button" data-pdef="${prefix}:${dk}:${i}">Default</button>` : ""}<button class="linkb" type="button" data-pgrp="${prefix}:${i}" data-v="1">All</button><button class="linkb" type="button" data-pgrp="${prefix}:${i}" data-v="0">None</button></div><div class="perms">${items.map(([k, l]) => `<label class="chk"><input type="checkbox" data-${prefix}="${k}" data-g="${i}"${isOn(perms, k) ? " checked" : ""}> ${l}</label>`).join("")}</div>`; };
  const row = (id, name, short, G, tick) => { const open = PEXP.has(prefix + ":" + id), [n, of] = featCount(perms, G), on = tick === null || isOn(perms, id);
    return `<div class="ppart${on ? "" : " off"}${open ? " open" : ""}${tick === null ? " common" : ""}" data-ppart="${prefix}:${id}">
      <div class="ppart-h">${tick === null ? `<span class="ppart-sp"></span>` : `<input type="checkbox" data-${prefix}="${id}" data-part="1" aria-label="${esc(name)}"${on ? " checked" : ""}>`}
        <button type="button" class="ppart-t" data-pexp="${prefix}:${id}" aria-expanded="${open}"><span class="grow"><b>${short ? `${short} <span class="ppart-full">${esc(name)}</span>` : esc(name)}</b><small data-pcount>${tick !== null && !on ? "Not given" : `${n} of ${of} features on`}</small></span><span class="ppart-x">${CHEV}</span></button></div>
      <div class="ppart-b">${G.map(g => grp(g, PART_DEFAULT[id] ? id : null)).join("")}</div></div>`; };
  return `<div class="row" style="gap:6px;margin-top:6px"><span class="sub grow">Tick the parts this person gets. Use the arrow to choose what they can use in each. Admins always have everything.</span><button class="btn sm" type="button" data-pall="${prefix}" data-v="1">Tick all</button><button class="btn sm" type="button" data-pall="${prefix}" data-v="0">Untick all</button></div>`
    + PARTS.map(([k, l, , G]) => row(k, l, PART_ABBR[k] || "", G, true)).join("")
    + row("common", "Settings for all parts", "", COMMON, null);
};
const genPw = () => { const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; const a = new Uint32Array(12); crypto.getRandomValues(a); return [...a].map(n => c[n % c.length]).join("") + "!7"; };
function vTitles() {
  if (titles === null) return `<div class="card glass"><h2>Job titles</h2><div class="empty">Job titles need the latest database update (update_16.sql). Run it in Supabase, then reload.</div></div>`;
  const count = id => profiles.filter(p => p.job_title_id === id).length, none = profiles.filter(p => !p.job_title_id).length;
  return `<div class="card glass"><div class="row" style="margin-bottom:12px;align-items:flex-end"><div class="grow"><h2>Job titles <span class="sub">${titles.length}</span></h2><div class="sub">Each title decides which features its people can use. Click a title to change its features, rename it or delete it.</div></div>
      <div class="pwrow" style="max-width:360px;flex:1 1 280px"><input type="text" id="t-new" placeholder="New job title, e.g. Store Keeper" maxlength="60"><button class="btn pri" data-act="tadd">Add</button></div></div>
    ${none ? `<div class="note">${none === 1 ? "1 account has" : `${none} accounts have`} no job title yet. They are asked for one the next time they open the tracker, or you can set it from Accounts.</div>` : ""}
    <div class="tw"><table><thead><tr><th>Job title</th><th>People</th><th>Features</th><th class="hide-sm">Added</th></tr></thead><tbody>
    ${titles.map(t => { const off = offCount(t.perms); return `<tr class="click" data-title="${t.id}"><td><b>${esc(t.name)}</b></td><td>${count(t.id)}</td><td>${off ? `<span class="chip amber">${off} switched off</span>` : `<span class="chip ok">Everything</span>`}</td><td class="hide-sm">${esc(fmt(t.created_at))}${t.created_by ? `<div class="sub">by ${esc(pName(t.created_by))}</div>` : ""}</td></tr>`; }).join("") || `<tr><td colspan="4" class="empty">No job titles yet. Add one above, or they are added as people sign up.</td></tr>`}
    </tbody></table></div></div>`;
}
function drawTitle(id) {
  const t = titleOf(id); if (!t) return closeDrawer();
  const ppl = profiles.filter(p => p.job_title_id === t.id);
  $("#drawer").innerHTML = `<div class="row" style="flex-wrap:nowrap"><div class="grow"><h2 style="font-size:17px">${esc(t.name)}</h2><div class="sub">${ppl.length === 1 ? "1 person" : `${ppl.length} people`} with this title</div></div><button class="btn ghost sm" data-act="dclose" aria-label="Close">Close</button></div>
    <div class="dsec"><h3>Name</h3><div class="pwrow"><input type="text" id="t-name" value="${esc(t.name)}" maxlength="60"><button class="btn" data-act="tname">Save</button></div></div>
    <div class="dsec"><h3>What people with this title can use</h3>${permBoxes("tp", t.perms)}<div class="sub" style="margin-top:10px">Applies to everyone with this title, the next time the tracker loads for them. You can still adjust one person from Accounts.</div><div style="margin-top:12px"><button class="btn pri" data-act="tperms">Save features</button></div></div>
    <div class="dsec"><h3>People</h3>${ppl.length ? `<div class="tchips">${ppl.map(p => `<button class="chip" data-user="${p.id}">${esc(p.full_name || p.email)}</button>`).join("")}</div>` : `<div class="sub">Nobody has this title yet.</div>`}</div>
    <div class="dsec"><h3>Delete this title</h3><div class="sub" style="margin-bottom:8px">${ppl.length ? "Its people move to the title you pick here. With no title, they are asked for one next time they open the tracker." : "Nobody has this title, so nothing else changes."}</div>
      <div class="pwrow">${ppl.length ? `<select id="t-move"><option value="">No title (ask them)</option>${titles.filter(x => x.id !== t.id).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>` : ""}<button class="btn danger" data-act="tdel">Delete title</button></div></div>`;
  $("#shade").classList.add("open"); $("#drawer").classList.add("open");
}
function vCreate() {
  const d = settings ? settings.allowed_domain : "dynolt.com";
  return `<div class="card glass" style="max-width:760px"><h2>Create an account</h2><div class="sub">The person can sign in straight away with this email and password, even when self sign-up is switched off. Share the password with them privately and ask them to change it.</div>
    <div class="fg" style="margin-top:14px">
      <label class="f">Full name<input type="text" id="c-name" placeholder="e.g. Priya Sharma"></label>
      <label class="f">Email<input type="email" id="c-email" placeholder="name@${esc(d)}"></label>
      ${profiles.length && !("username" in profiles[0]) ? "" : `<label class="f">Username <span class="sub" style="font-weight:400">optional, starts as the part before @</span><input type="text" id="c-user" autocapitalize="none" spellcheck="false" placeholder="e.g. priya.sharma"></label>`}
      <label class="f">Password<div class="pwrow"><input type="text" id="c-pw" autocomplete="new-password" placeholder="At least 8 characters"><button class="btn" data-act="gen" data-for="c-pw" type="button">Generate</button></div></label>
      ${titles ? `<label class="f">Job title<span class="sub" style="font-weight:400">pick one, or type a new one</span>${titleList("c-title", "")}</label>` : ""}
      <label class="chk"><input type="checkbox" id="c-admin"> Make this person an admin</label>
      ${titles ? `<div class="sub">They get the features of their job title. To adjust one person, open them in Accounts after creating the account.</div>` : `<div><b style="font-size:13.5px">What they can use</b>${permBoxes("cp", {})}</div>`}
      <div class="row"><button class="btn pri" data-act="create">Create account</button><span class="err" id="c-err"></span></div>
    </div></div>`;
}
function vRequests() {
  const P = reqs.filter(r => r.status === "pending"), H = reqs.filter(r => r.status !== "pending").slice(0, 50);
  const st = { approved: "ok", rejected: "red", cancelled: "" };
  return `<div class="card glass"><h2>Waiting for approval <span class="sub">${P.length}</span></h2><div class="sub">People who asked to change the email they sign in with. Approving changes it at once; they sign in with the new email next time.</div>
    ${P.length ? `<div class="tw"><table style="margin-top:10px"><thead><tr><th>Person</th><th>Current email</th><th>New email</th><th>Asked</th><th></th></tr></thead><tbody>${P.map(r => `<tr><td><b>${esc(pName(r.user_id))}</b></td><td>${esc(r.old_email)}</td><td><b>${esc(r.new_email)}</b></td><td>${esc(ago(r.created_at))}</td>
      <td style="white-space:nowrap;text-align:right"><button class="btn sm pri" data-approve="${r.id}">Approve</button> <button class="btn sm danger" data-reject="${r.id}">Reject</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No requests waiting.</div>`}</div>
    ${H.length ? `<div class="card glass"><h2>History</h2><div class="tw"><table style="margin-top:6px"><thead><tr><th>Person</th><th>From</th><th>To</th><th>Result</th><th>Decided</th></tr></thead><tbody>${H.map(r => `<tr><td>${esc(pName(r.user_id))}</td><td>${esc(r.old_email)}</td><td>${esc(r.new_email)}</td><td><span class="chip ${st[r.status] || ""}">${esc(r.status[0].toUpperCase() + r.status.slice(1))}</span>${r.note ? ` <span class="sub">${esc(r.note)}</span>` : ""}</td><td>${esc(fmt(r.decided_at))}</td></tr>`).join("")}</tbody></table></div></div>` : ""}`;
}
function vSettings() {
  const s = settings || {};
  if (!settings) return `<div class="card glass"><h2>Site settings</h2><div class="empty">Site settings need the latest database update (update_11.sql).</div></div>`;
  return `<div class="card glass" style="max-width:760px"><h2>Site settings</h2><div class="sub">These apply to everyone using the tracker.</div>
    <div class="fg" style="margin-top:14px">
      <label class="chk"><input type="checkbox" id="s-signup"${s.allow_signup ? " checked" : ""}><span><b>Anyone with a company email can create their own account</b><br><span class="sub">Off: only admins create accounts, from Create account.</span></span></label>
      <label class="f" style="max-width:340px">Company email domain<input type="text" id="s-domain" value="${esc(s.allowed_domain)}"><span class="sub" style="font-weight:400">Only emails ending in @this domain can have an account. Existing accounts are not affected.</span></label>
      ${"allow_new_titles" in s ? `<label class="chk"><input type="checkbox" id="s-titles"${s.allow_new_titles ? " checked" : ""}><span><b>People can add a new job title when they sign up</b><br><span class="sub">Off: they pick from the titles in Job titles.</span></span></label>` : ""}
      ${"new_title_from" in s ? `<label class="f" style="margin-top:12px">A new title typed at sign-up starts with the features of<select id="s-tfrom"><option value="">Everything switched on</option>${(titles || []).map(x => `<option value="${x.id}"${String(x.id) === String(s.new_title_from || "") ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select><span class="sub">Change its features afterwards under Job titles.</span></label>` : ""}
      <label class="chk"><input type="checkbox" id="s-email"${s.allow_email_change ? " checked" : ""}><span><b>People can request to change their email</b><br><span class="sub">Every change still needs an admin's approval.</span></span></label>
      <label class="chk"><input type="checkbox" id="s-pw"${s.allow_password_change ? " checked" : ""}><span><b>People can change their own password</b><br><span class="sub">Off: they ask an admin, who sets it from Accounts.</span></span></label>
      <div class="row"><button class="btn pri" data-act="savesettings">Save settings</button>${s.updated_at ? `<span class="sub">Last changed ${esc(ago(s.updated_at))}${s.updated_by ? ` by ${esc(pName(s.updated_by))}` : ""}</span>` : ""}</div>
    </div></div>
    <div class="card glass" style="max-width:760px"><h2>Who can use what</h2><div class="sub">${titles ? "Features follow each person's job title (set them in Job titles). To adjust one person, open them in Accounts." : "To switch pages or features on or off for one person, open them in Accounts."}</div></div>`;
}
function vMine() {
  return `<div class="grid2"><div class="card glass"><h2>My admin account</h2><div class="sub">${esc(me.full_name || "")} · ${esc(me.email)}</div>
    <div class="fg" style="margin-top:14px"><label class="f">Change my email<input type="email" id="m-email" value="${esc(me.email)}"></label>
    <div><button class="btn pri" data-act="myemail">Change my email</button></div><div class="sub">Admins change their own email straight away, without approval. Use it the next time you sign in, here and in the tracker.</div></div></div>
    <div class="card glass"><h2>Change my password</h2><div class="fg" style="margin-top:10px">
      <label class="f">Current password<input type="password" id="m-p0" autocomplete="current-password"></label>
      <label class="f">New password<input type="password" id="m-p1" autocomplete="new-password"></label>
      <label class="f">Repeat new password<input type="password" id="m-p2" autocomplete="new-password"></label>
      <div><button class="btn pri" data-act="mypw">Change password</button></div></div></div></div>`;
}
function drawUser(id) {
  const p = profiles.find(x => x.id === id); if (!p) return closeDrawer();
  const self = p.id === me.id, dis = isDisabled(p.id), u = users.get(p.id);
  $("#drawer").innerHTML = `<div class="row" style="flex-wrap:nowrap">${avatar(p)}<div class="grow"><h2 style="font-size:17px">${esc(p.full_name || "(no name)")}</h2><div class="sub">${esc(p.email)}${u ? ` · last sign-in ${esc(ago(u.last_sign_in_at))}` : ""}</div></div><button class="btn ghost sm" data-act="dclose" aria-label="Close">Close</button></div>
    <div class="row" style="gap:6px;margin:10px 0 4px">${p.is_admin ? `<span class="chip ok">Admin</span>` : ""}${dis ? `<span class="chip red">Disabled</span>` : `<span class="chip">Active</span>`}${self ? `<span class="chip">You</span>` : ""}</div>
    <div class="dsec"><h3>Name</h3><div class="pwrow"><input type="text" id="d-name" value="${esc(p.full_name)}"><button class="btn" data-act="dname">Save</button></div></div>
    <div class="dsec"><h3>Preview</h3><div class="sub" style="margin-bottom:8px">Open the tracker exactly as ${self ? "a normal user" : "they"} see it: the same pages, buttons and limits, filled with sample tasks. Your tasks and theirs stay out of it, and nothing done in preview is saved.</div><button class="btn" data-act="dpreview">Preview tracker as ${esc((p.full_name || p.email).split(" ")[0])}</button></div>
    ${"username" in p ? `<div class="dsec"><h3>Username</h3><div class="pwrow"><input type="text" id="d-user" value="${esc(p.username || "")}" autocapitalize="none" spellcheck="false"><button class="btn" data-act="duser">Save</button></div><div class="sub" style="margin-top:6px">They can sign in with this or their email.</div></div>` : ""}
    <div class="dsec"><h3>Email they sign in with</h3><div class="pwrow"><input type="email" id="d-email" value="${esc(p.email)}"><button class="btn" data-act="demail">Change</button></div><div class="sub" style="margin-top:6px">Changes at once, no approval needed. Tell them to sign in with the new email.</div></div>
    <div class="dsec"><h3>Password</h3><div class="pwrow"><input type="text" id="d-pw" autocomplete="new-password" placeholder="New password, at least 8 characters"><button class="btn" data-act="gen" data-for="d-pw" type="button">Generate</button><button class="btn" data-act="dpw">Set</button></div><div class="sub" style="margin-top:6px">Share it with them privately. Their current password stops working.</div></div>
    ${titles ? `<div class="dsec"><h3>Job title</h3><div class="pwrow">${titleList("d-title", titleName(p))}<button class="btn" data-act="dtitle">Save</button></div><div class="sub" style="margin-top:6px">${titleName(p) ? "Their features start from this title." : "Not set: they are asked for one the next time they open the tracker."} Typing a new name creates that title.</div></div>` : ""}
    <div class="dsec"><h3>What they can use</h3>${titles && titleName(p) ? `<div class="sub" style="margin-bottom:4px">Starts from <b>${esc(titleName(p))}</b>. Changes here apply to ${self ? "you" : "this person"} only.${Object.keys(p.perms || {}).length ? ` ${Object.keys(p.perms).length} differ from the title.` : ""}</div>` : ""}${permBoxes("dp", titles ? effPerms(p) : p.perms)}<div class="row" style="margin-top:12px;gap:8px"><button class="btn pri" data-act="dperms">Save permissions</button>${titles && titleName(p) && Object.keys(p.perms || {}).length ? `<button class="btn" data-act="dmatch">Match job title</button>` : ""}</div></div>
    <div class="dsec"><h3>Admin rights</h3><div class="sub" style="margin-bottom:8px">${p.is_admin ? "Admins can open this console and manage every account." : "Not an admin."}</div><button class="btn" data-act="dadmin">${p.is_admin ? "Remove admin rights" : "Make admin"}</button></div>
    ${self ? "" : `<div class="dsec"><h3>Access</h3><div class="sub" style="margin-bottom:8px">${dis ? "Disabled: they cannot sign in. Their tracker is kept." : "Disabling stops them signing in, without deleting anything."}</div><button class="btn${dis ? "" : " danger"}" data-act="ddisable">${dis ? "Enable sign-in" : "Disable sign-in"}</button></div>
    <div class="dsec"><h3>Delete account</h3><div class="sub" style="margin-bottom:8px">Deletes their login and their whole tracker for good. Type DELETE to confirm.</div><div class="pwrow"><input type="text" id="d-del" placeholder="DELETE" style="max-width:160px"><button class="btn danger" data-act="ddelete">Delete account</button></div></div>`}`;
  $("#shade").classList.add("open"); $("#drawer").classList.add("open");
}
function closeDrawer() { openId = null; openTitle = null; $("#shade").classList.remove("open"); $("#drawer").classList.remove("open"); }
const readPerms = prefix => { const o = {}; $$(`[data-${prefix}]`).forEach(c => { const k = c.dataset[prefix]; if (OPTIN.has(k)) { if (c.checked) o[k] = true; } else if (!c.checked) o[k] = false; }); return o; };

/* ---------------- actions ---------------- */
async function act(fn, okMsg, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); await load(); render(); if (okMsg) toast(okMsg); return true; }
  catch (e) { toast(errMsg(e)); return false; } finally { if (btn) btn.disabled = false; }
}
function syncParts() { $$("[data-ppart]").forEach(b => { const [pre, k] = b.dataset.ppart.split(":"), c = b.querySelector(`.ppart-h [data-${pre}="${k}"]`);
  if (c) b.classList.toggle("off", !c.checked);
  const F = [...b.querySelectorAll(`.ppart-b [data-${pre}]`)], n = F.filter(x => x.checked).length, el = b.querySelector("[data-pcount]");
  if (el) el.textContent = c && !c.checked ? "Not given" : `${n} of ${F.length} features on`; }); }
document.addEventListener("change", e => { if (e.target.closest("[data-ppart]")) syncParts(); });
document.addEventListener("click", async e => {
  const px = e.target.closest("[data-pexp]");
  if (px) { const id = px.dataset.pexp, b = px.closest(".ppart"), open = !b.classList.contains("open"); b.classList.toggle("open", open); px.setAttribute("aria-expanded", open); if (open) PEXP.add(id); else PEXP.delete(id); return; }
  const pd = e.target.closest("[data-pdef]");
  if (pd) { const [pre, id, gi] = pd.dataset.pdef.split(":"), d = PART_DEFAULT[id];
    $$(`[data-${pre}][data-g="${gi}"]`).forEach(c => c.checked = d.on(c.dataset[pre])); syncParts(); return; }
  const pa = e.target.closest("[data-pall],[data-pgrp]");
  if (pa) { const on = pa.dataset.v === "1"; if (pa.dataset.pall) { $$(`[data-${pa.dataset.pall}]`).forEach(c => { c.checked = on; }); syncParts(); } else { const [pre, gi] = pa.dataset.pgrp.split(":"); $$(`[data-${pre}][data-g="${gi}"]`).forEach(c => c.checked = on); syncParts(); } return; }
  const t = e.target.closest("[data-tab],[data-user],[data-title],[data-act],[data-approve],[data-reject]"); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; closeDrawer(); render(); return; }
  if (t.dataset.user) { openTitle = null; openId = t.dataset.user; drawUser(openId); return; }
  if (t.dataset.title) { openId = null; openTitle = +t.dataset.title; drawTitle(openTitle); return; }
  if (t.dataset.approve) { const r = reqs.find(x => String(x.id) === t.dataset.approve); await act(() => api.fn("approve_email", { request_id: r.id }), `Approved. ${pName(r.user_id)} now signs in with ${r.new_email}`, t); return; }
  if (t.dataset.reject) { const note = prompt("Reason for rejecting (optional). The person sees it."); if (note === null) return; await act(() => api.fn("reject_email", { request_id: +t.dataset.reject, note }), "Request rejected", t); return; }
  const a = t.dataset.act, p = openId && profiles.find(x => x.id === openId);
  switch (a) {
    case "signout": await api.signOut(); me = null; closeDrawer(); showLogin(); return;
    case "dclose": closeDrawer(); return;
    case "gen": { const i = $("#" + t.dataset.for); i.value = genPw(); i.select(); return; }
    case "create": {
      const name = $("#c-name").value.trim(), email = $("#c-email").value.trim().toLowerCase(), pw = $("#c-pw").value;
      if (!name) return toast("Enter the person's name"); if (!email) return toast("Enter their email"); if (pw.length < 8) return toast("Use a password of at least 8 characters");
      const un = $("#c-user") ? $("#c-user").value.trim().toLowerCase() : ""; if (un && !/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(un)) return toast("Username: use 3 to 30 letters, numbers, dots, dashes or underscores");
      const jt = $("#c-title") ? $("#c-title").value.trim() : ""; if ($("#c-title") && jt.length < 2) return toast("Enter their job title");
      if (await act(async () => { const r = await api.fn("create_user", { full_name: name, email, password: pw, is_admin: $("#c-admin").checked, perms: $("#c-title") ? {} : readPerms("cp") }); if (r && r.id && jt) await api.setTitle(r.id, jt); if (un && r && r.id) await api.setUsername(r.id, un); }, `Account created for ${email}`, t)) tab = "accounts", render();
      return;
    }
    case "savesettings": await act(() => api.updateSettings({ allow_signup: $("#s-signup").checked, allowed_domain: $("#s-domain").value.trim().replace(/^@/, ""), allow_email_change: $("#s-email").checked, allow_password_change: $("#s-pw").checked, ...($("#s-titles") ? { allow_new_titles: $("#s-titles").checked } : {}), ...($("#s-tfrom") ? { new_title_from: $("#s-tfrom").value } : {}) }), "Settings saved", t); return;
    case "myemail": { const v = $("#m-email").value.trim().toLowerCase(); if (v === me.email.toLowerCase()) return toast("That is already your email"); await act(() => api.fn("change_email", { user_id: me.id, email: v }), `Your email is now ${v}`, t); me.email = v; render(); return; }
    case "mypw": {
      const p0 = $("#m-p0").value, p1 = $("#m-p1").value, p2 = $("#m-p2").value;
      if (!p0) return toast("Enter your current password"); if (p1.length < 8) return toast("Use at least 8 characters"); if (p1 !== p2) return toast("The two new passwords differ"); if (p1 === p0) return toast("The new password is the same as the current one");
      t.disabled = true;
      try { try { await api.signIn(me.email, p0); } catch (err) { return toast("Current password is wrong. Password not changed"); } await api.changeOwnPassword(p1); $("#m-p0").value = $("#m-p1").value = $("#m-p2").value = ""; toast("Password changed"); }
      catch (err) { toast(errMsg(err)); } finally { t.disabled = false; }
      return;
    }
  }
  const tt = openTitle && titleOf(openTitle);
  switch (a) {
    case "tadd": { const v = $("#t-new").value.trim(); if (v.length < 2) return toast("Enter a job title"); if ((titles || []).some(x => x.name.toLowerCase() === v.toLowerCase())) return toast("That job title already exists"); await act(() => api.saveTitle(null, v, {}), `Added ${v}`, t); return; }
    case "tname": { if (!tt) return; const v = $("#t-name").value.trim(); if (v.length < 2) return toast("Enter a job title"); if (v === tt.name) return toast("That is already its name"); await act(() => api.saveTitle(tt.id, v, null), "Name saved", t); return; }
    case "tperms": { if (!tt) return; await act(() => api.saveTitle(tt.id, tt.name, readPerms("tp")), "Features saved. They apply the next time the tracker loads for these people.", t); return; }
    case "tdel": { if (!tt) return; const mv = $("#t-move") ? $("#t-move").value : ""; if (!confirm(`Delete the job title "${tt.name}"?`)) return; if (await act(() => api.deleteTitle(tt.id, mv ? +mv : null), `Deleted ${tt.name}`, t)) closeDrawer(); return; }
  }
  if (!p) return;
  switch (a) {
    case "dpreview": window.open(`./?preview=${encodeURIComponent(p.id)}#today`, "_blank"); return;
    case "duser": { const v = $("#d-user").value.trim().toLowerCase(); if (v === (p.username || "")) return toast("That is already their username"); if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(v)) return toast("Use 3 to 30 letters, numbers, dots, dashes or underscores"); await act(() => api.setUsername(p.id, v), `Username set to ${v}`, t); return; }
    case "dname": { const n = $("#d-name").value.trim(); if (!n) return toast("Name cannot be empty"); await act(() => api.setName(p.id, n), "Name saved", t); return; }
    case "demail": { const v = $("#d-email").value.trim().toLowerCase(); if (v === (p.email || "").toLowerCase()) return toast("That is already their email"); await act(() => api.fn("change_email", { user_id: p.id, email: v }), `Email changed to ${v}`, t); return; }
    case "dpw": { const v = $("#d-pw").value; if (v.length < 8) return toast("Use a password of at least 8 characters"); if (await act(() => api.fn("set_password", { user_id: p.id, password: v }), "Password set. Share it with them privately.", t)) $("#d-pw") && ($("#d-pw").value = ""); return; }
    case "dperms": { const base = titles ? ((titleOf(p.job_title_id) || {}).perms || {}) : null, o = {};
      if (base) $$("[data-dp]").forEach(c => { const k = c.dataset.dp; if (c.checked !== isOn(base, k)) o[k] = c.checked; });
      await act(() => api.setPerms(p.id, base ? o : readPerms("dp")), "Permissions saved. They apply the next time the tracker loads for them.", t); return; }
    case "dmatch": await act(() => api.setPerms(p.id, {}), "Now matches their job title", t); return;
    case "dtitle": { const v = $("#d-title").value.trim(); if (v.length < 2) return toast("Enter a job title"); if (v.toLowerCase() === titleName(p).toLowerCase()) return toast("That is already their job title"); await act(() => api.setTitle(p.id, v), `Job title set to ${v}`, t); return; }
    case "dadmin": { const was = p.is_admin; if (p.id === me.id && was && !confirm("Remove your own admin rights? You will be signed out of the admin console.")) return; const done = await act(() => api.setAdmin(p.id, !was), was ? "Admin rights removed" : "Now an admin", t); if (done && p.id === me.id && was) { await api.signOut(); closeDrawer(); showLogin("You removed your own admin rights."); } return; }
    case "ddisable": await act(() => api.fn("set_disabled", { user_id: p.id, disabled: !isDisabled(p.id) }), isDisabled(p.id) ? "Sign-in enabled" : "Sign-in disabled", t); return;
    case "ddelete": { if ($("#d-del").value.trim() !== "DELETE") return toast("Type DELETE to confirm"); const nm = p.full_name || p.email; if (await act(() => api.fn("delete_user", { user_id: p.id }), `${nm} deleted`, t)) closeDrawer(); return; }
  }
});
document.addEventListener("input", e => { if (e.target.id === "aq") { q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#aq"); i.focus(); i.setSelectionRange(pos, pos); } });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
start();
}

/* Tab underline: glides to the chosen tab, bounces as it lands and off the first and last tab, and sits exactly under the word. */
(() => {
  const host = document.getElementById("tabs"); if (!host) return;
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches, k = 260, c = 2 * .49 * Math.sqrt(k);
  const bar = document.createElement("span"); bar.className = "flbar"; bar.setAttribute("aria-hidden", "true");
  const L = { x: null, v: 0 }, R = { x: null, v: 0 }; let tl = 0, tr = 0, raf = 0, t = 0, snap = true;
  const box = el => { const a = host.getBoundingClientRect(), q = el.getBoundingClientRect(); return { l: q.left - a.left + host.scrollLeft, r: q.right - a.left + host.scrollLeft }; };
  const draw = () => { const l = Math.min(L.x, R.x - 6); bar.style.left = l + "px"; bar.style.width = Math.max(6, R.x - l) + "px"; };
  const wall = () => { const max = host.scrollWidth;
    if (R.x > max) { const o = R.x - max; R.x -= o; L.x -= o; if (R.v > 0) { R.v = -R.v * .45; L.v = -Math.abs(L.v) * .45; } }
    if (L.x < 0) { const o = -L.x; L.x += o; R.x += o; if (L.v < 0) { L.v = -L.v * .45; R.v = Math.abs(R.v) * .45; } } };
  const frame = now => { const dt = Math.min(.032, (now - t) / 1000 || .016); t = now;
    for (let s = 0; s < 4; s++) { for (const [e, to] of [[L, tl], [R, tr]]) { e.v += (k * (to - e.x) - c * e.v) * dt / 4; e.x += e.v * dt / 4; } wall(); }
    if (Math.abs(L.x - tl) < .3 && Math.abs(R.x - tr) < .3 && Math.abs(L.v) < 2 && Math.abs(R.v) < 2) { L.x = tl; R.x = tr; L.v = R.v = 0; raf = 0; draw(); return; }
    draw(); raf = requestAnimationFrame(frame); };
  const sync = () => {
    const on = host.querySelector(".tab.on .tl"); if (!on || !host.offsetParent) return;
    if (!host.contains(bar)) host.prepend(bar); host.classList.add("fl");
    const b = box(on); tl = b.l; tr = b.r;
    if (snap || rm || L.x === null) { L.x = tl; R.x = tr; L.v = R.v = 0; snap = false; draw(); return; }
    if (Math.abs(L.x - tl) > .5 || Math.abs(R.x - tr) > .5) { if (!raf) { t = performance.now(); raf = requestAnimationFrame(frame); } } else draw();
  };
  new MutationObserver(() => requestAnimationFrame(sync)).observe(host, { childList: true });
  addEventListener("resize", () => { snap = true; sync(); });
  if (document.fonts) document.fonts.ready.then(() => { snap = true; sync(); });
  sync();

/* ---------- App updates ----------
   Every release stamps the same version into version.json and into the files. If the site has a newer
   version than the one running: on opening, a full screen "Update app"; while in use, a pop-up. */
const UPD = { shown: "", later: 0 };
async function checkUpdate(first) {
  try {
    const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
    const v = String((await r.json()).v || ""); if (!v || v === TT_VERSION) return;
    if (!first && (UPD.shown === v || Date.now() < UPD.later)) return;
    UPD.shown = v; showUpdate(first);
  } catch (e) {}
}
function showUpdate(first) {
  const old = document.getElementById("upd"); if (old) old.remove();
  const el = document.createElement("div"); el.id = "upd"; el.className = first ? "upd full" : "upd pop"; el.setAttribute("role", first ? "dialog" : "status");
  el.innerHTML = first
    ? `<div class="updc"><div class="updi" aria-hidden="true">&#8635;</div><h2>Update available</h2><p>A newer version of the tracker is ready. Update to keep working with everyone on the same version.</p><button class="btn pri" id="upd-go">Update app</button></div>`
    : `<div class="updt"><b>New version available</b><span>Save what you are typing, then update.</span></div><button class="btn pri sm" id="upd-go">Update</button><button class="btn ghost sm" id="upd-later">Later</button>`;
  document.body.appendChild(el);
  el.querySelector("#upd-go").onclick = doUpdate;
  const l = el.querySelector("#upd-later"); if (l) l.onclick = () => { UPD.later = Date.now() + 30 * 60000; UPD.shown = ""; el.remove(); };
  if (!first && document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
    try { new Notification("Dynolt Tracker", { body: "A new version is available. Open the tracker to update.", tag: "tt-update" }); } catch (e) {}
  }
}
async function doUpdate() {
  const b = document.getElementById("upd-go"); if (b) { b.disabled = true; b.textContent = "Updating..."; }
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.update().catch(() => {}))); }
    if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
  } catch (e) {}
  const u = new URL(location.href); u.searchParams.set("u", Date.now()); location.replace(u.toString());
}
checkUpdate(true);
setInterval(() => checkUpdate(false), 120000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkUpdate(false); });
addEventListener("online", () => checkUpdate(false));
})();

/* Back stays in the admin console: the page's first history entry is a guard that sends Back forward again */
if (!window.__adGuard) { window.__adGuard = 1; try { history.replaceState({ adguard: 1 }, ""); history.pushState({ ad: 1 }, ""); } catch (e) {}
  window.addEventListener("popstate", e => { if (e.state && e.state.adguard) { history.go(1); } }); }

/* Jelly press: every button squashes as it is pressed and wobbles back like jelly when let go. */
(() => {
  const SEL = "button, .btn, a.app, .nav a, .tabbar a, .melink, .mavlink, .pd-chip, summary.btn, .seg > button, .tab, .fab, .linkb, .chip, [role=button]";
  const skip = el => !el || el.disabled || el.closest("input, textarea, select, .pd-wrap td, .modal-body table");
  let held = null;
  const release = () => { const el = held; held = null; if (!el) return; el.classList.remove("tt-jp"); el.classList.remove("tt-jr"); void el.offsetWidth; el.classList.add("tt-jr"); clearTimeout(el._jt); el._jt = setTimeout(() => el.classList.remove("tt-jr"), 700); };
  document.addEventListener("pointerdown", e => { if (e.button > 0) return; const el = e.target.closest && e.target.closest(SEL); if (skip(el)) return; held = el; el.classList.remove("tt-jr"); el.classList.add("tt-jp"); }, true);
  ["pointerup", "pointercancel", "dragstart"].forEach(t => document.addEventListener(t, release, true));
  document.addEventListener("pointerout", e => { if (held && e.target === held && !held.contains(e.relatedTarget)) release(); }, true);
  document.addEventListener("keydown", e => { if (e.key !== "Enter" && e.key !== " ") return; const el = document.activeElement; if (!el || !el.matches || !el.matches(SEL) || skip(el)) return; el.classList.remove("tt-jr"); void el.offsetWidth; el.classList.add("tt-jr"); }, true);
  document.addEventListener("animationend", e => { if (e.animationName === "ttJelly") e.target.classList.remove("tt-jr"); }, true);
})();
