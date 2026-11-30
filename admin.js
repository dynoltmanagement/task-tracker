/* Dynolt Task Tracker: admin console. Its own sign-in (separate from the tracker's), admins only. */
{
const cfg = window.TT_CONFIG || {};
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = d => d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }).replace(/ /g, "-") : "";
const ago = d => { if (!d) return "Never"; const m = (Date.now() - new Date(d)) / 60000; if (m < 60) return "Just now"; if (m < 1440) return `${Math.round(m / 60)} h ago`; const dd = Math.round(m / 1440); return dd < 31 ? `${dd} d ago` : fmt(d); };
const initials = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
function toast(m) { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 3200); }

/* Same keys the tracker uses. Unticked means that person cannot use it. */
const PERMS = [
  ["Pages", [["calendar", "Calendar"], ["reports", "Reports"], ["team", "Team"], ["templates", "Templates"]]],
  ["Tasks", [["create_tasks", "Create and duplicate tasks"], ["delete_tasks", "Delete tasks"], ["subtasks", "Subtasks and splitting a task"], ["bulk", "Select many tasks at once"], ["board", "Board view"],
    ["recurring", "Repeating tasks"], ["blocked_by", "\"Blocked by\" links"], ["attachments", "Attachments"], ["forward", "Forward and split shared tasks"], ["email", "Email tasks"]]],
  ["Team and data", [["share_tracker", "Let team members sign in to see their tasks"], ["categories", "Add and remove categories"], ["import_export", "Import, export, backup and restore"]]],
  ["App", [["notifications", "Notifications bell"], ["install", "Download the app"], ["dark_mode", "Switch light and dark mode"]]],
  ["Own account", [["change_name", "Change own name"], ["change_picture", "Change profile picture"], ["change_username", "Change own username"], ["change_password", "Change own password"], ["change_email", "Request an email change"], ["delete_account", "Delete own account"]]],
];
const ALLKEYS = PERMS.flatMap(g => g[1].map(x => x[0]));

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
let me = null, profiles = [], users = new Map(), reqs = [], settings = null, tab = "accounts", q = "", openId = null;

const errMsg = e => { const m = (e && e.message) || String(e); const k = m.match(/^TT_[A-Z_]+:\s*(.*)$/s); if (k) return k[1][0].toUpperCase() + k[1].slice(1); if (/invalid login/i.test(m)) return "Wrong email, username or password."; if (/jwt|expired/i.test(m)) return "Your sign-in has expired. Sign in again."; return m; };
const pendingN = () => reqs.filter(r => r.status === "pending").length;
const pName = id => { const p = profiles.find(x => x.id === id); return p ? (p.full_name || p.email) : "Deleted account"; };
const avatar = p => p && p.avatar && p.avatar.startsWith("data:image/") ? `<span class="av"><img src="${esc(p.avatar)}" alt=""></span>` : `<span class="av">${esc(initials(p ? p.full_name || p.email : "?"))}</span>`;
const isDisabled = id => { const u = users.get(id); return !!(u && u.banned_until && new Date(u.banned_until) > new Date()); };

async function load() {
  const [P, R, S] = await Promise.all([api.profiles(), api.requests().catch(() => []), api.settings().catch(() => null)]);
  profiles = P || []; reqs = R || []; settings = S;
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
const TABS = [["accounts", "Accounts"], ["create", "Create account"], ["requests", "Email requests"], ["settings", "Site settings"], ["mine", "My admin account"]];
function render() {
  $("#who").textContent = `${me.full_name || ""} · ${me.email}`;
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<button class="tab${tab === k ? " on" : ""}" data-tab="${k}">${l}${k === "requests" && pendingN() ? `<span class="n">${pendingN()}</span>` : ""}</button>`).join("");
  $("#main").innerHTML = { accounts: vAccounts, create: vCreate, requests: vRequests, settings: vSettings, mine: vMine }[tab]();
  if (openId) drawUser(openId);
}
function vAccounts() {
  const s = q.trim().toLowerCase();
  const list = profiles.filter(p => !s || `${p.full_name} ${p.email} ${p.username || ""}`.toLowerCase().includes(s));
  return `<div class="card glass"><div class="row" style="margin-bottom:12px"><div><h2>Accounts <span class="sub">${profiles.length}</span></h2><div class="sub">Click an account to change its name, email, password, permissions, admin rights or access.</div></div><span class="grow"></span>
    <input type="search" id="aq" placeholder="Search name, email or username" value="${esc(q)}" style="max-width:280px" aria-label="Search accounts"></div>
    <div class="tw"><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th class="hide-sm">Joined</th><th class="hide-sm">Last sign-in</th></tr></thead><tbody>
    ${list.map(p => { const u = users.get(p.id), off = Object.values(p.perms || {}).filter(v => v === false).length;
      return `<tr class="click" data-user="${p.id}"><td><div class="row" style="gap:10px;flex-wrap:nowrap">${avatar(p)}<b>${esc(p.full_name || "(no name)")}</b></div></td><td>${esc(p.email)}${p.username ? `<div class="sub">${esc(p.username)}</div>` : ""}</td>
      <td><div class="row" style="gap:5px">${p.is_admin ? `<span class="chip ok">Admin</span>` : ""}${isDisabled(p.id) ? `<span class="chip red">Disabled</span>` : `<span class="chip">Active</span>`}${off ? `<span class="chip amber">${off} limited</span>` : ""}${p.id === me.id ? `<span class="chip">You</span>` : ""}</div></td>
      <td class="hide-sm">${esc(fmt(p.created_at))}</td><td class="hide-sm">${esc(u ? ago(u.last_sign_in_at) : "")}</td></tr>`; }).join("") || `<tr><td colspan="5" class="empty">No account matches.</td></tr>`}
    </tbody></table></div></div>`;
}
const permBoxes = (prefix, perms) => `<div class="row" style="gap:6px;margin-top:6px"><span class="sub grow">Ticked means they can use it. Today, Tasks, Settings and My profile are always available. Admins always have everything.</span><button class="btn sm" type="button" data-pall="${prefix}" data-v="1">Tick all</button><button class="btn sm" type="button" data-pall="${prefix}" data-v="0">Untick all</button></div>`
  + PERMS.map(([g, items], gi) => `<div class="ptitle row" style="gap:8px;margin-top:16px"><span class="grow">${g}</span><button class="linkb" type="button" data-pgrp="${prefix}:${gi}" data-v="1">All</button><button class="linkb" type="button" data-pgrp="${prefix}:${gi}" data-v="0">None</button></div><div class="perms">${items.map(([k, l]) => `<label class="chk"><input type="checkbox" data-${prefix}="${k}" data-g="${gi}"${(perms || {})[k] === false ? "" : " checked"}> ${l}</label>`).join("")}</div>`).join("");
const genPw = () => { const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; const a = new Uint32Array(12); crypto.getRandomValues(a); return [...a].map(n => c[n % c.length]).join("") + "!7"; };
function vCreate() {
  const d = settings ? settings.allowed_domain : "dynolt.com";
  return `<div class="card glass" style="max-width:760px"><h2>Create an account</h2><div class="sub">The person can sign in straight away with this email and password, even when self sign-up is switched off. Share the password with them privately and ask them to change it.</div>
    <div class="fg" style="margin-top:14px">
      <label class="f">Full name<input type="text" id="c-name" placeholder="e.g. Priya Sharma"></label>
      <label class="f">Email<input type="email" id="c-email" placeholder="name@${esc(d)}"></label>
      ${profiles.length && !("username" in profiles[0]) ? "" : `<label class="f">Username <span class="sub" style="font-weight:400">optional, starts as the part before @</span><input type="text" id="c-user" autocapitalize="none" spellcheck="false" placeholder="e.g. priya.sharma"></label>`}
      <label class="f">Password<div class="pwrow"><input type="text" id="c-pw" autocomplete="new-password" placeholder="At least 8 characters"><button class="btn" data-act="gen" data-for="c-pw" type="button">Generate</button></div></label>
      <label class="chk"><input type="checkbox" id="c-admin"> Make this person an admin</label>
      <div><b style="font-size:13.5px">What they can use</b>${permBoxes("cp", {})}</div>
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
      <label class="chk"><input type="checkbox" id="s-email"${s.allow_email_change ? " checked" : ""}><span><b>People can request to change their email</b><br><span class="sub">Every change still needs an admin's approval.</span></span></label>
      <label class="chk"><input type="checkbox" id="s-pw"${s.allow_password_change ? " checked" : ""}><span><b>People can change their own password</b><br><span class="sub">Off: they ask an admin, who sets it from Accounts.</span></span></label>
      <div class="row"><button class="btn pri" data-act="savesettings">Save settings</button>${s.updated_at ? `<span class="sub">Last changed ${esc(ago(s.updated_at))}${s.updated_by ? ` by ${esc(pName(s.updated_by))}` : ""}</span>` : ""}</div>
    </div></div>
    <div class="card glass" style="max-width:760px"><h2>Per-person permissions</h2><div class="sub">To switch pages or features on or off for one person, open them in Accounts.</div></div>`;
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
    <div class="dsec"><h3>What they can use</h3>${permBoxes("dp", p.perms)}<div style="margin-top:12px"><button class="btn pri" data-act="dperms">Save permissions</button></div></div>
    <div class="dsec"><h3>Admin rights</h3><div class="sub" style="margin-bottom:8px">${p.is_admin ? "Admins can open this console and manage every account." : "Not an admin."}</div><button class="btn" data-act="dadmin">${p.is_admin ? "Remove admin rights" : "Make admin"}</button></div>
    ${self ? "" : `<div class="dsec"><h3>Access</h3><div class="sub" style="margin-bottom:8px">${dis ? "Disabled: they cannot sign in. Their tracker is kept." : "Disabling stops them signing in, without deleting anything."}</div><button class="btn${dis ? "" : " danger"}" data-act="ddisable">${dis ? "Enable sign-in" : "Disable sign-in"}</button></div>
    <div class="dsec"><h3>Delete account</h3><div class="sub" style="margin-bottom:8px">Deletes their login and their whole tracker for good. Type DELETE to confirm.</div><div class="pwrow"><input type="text" id="d-del" placeholder="DELETE" style="max-width:160px"><button class="btn danger" data-act="ddelete">Delete account</button></div></div>`}`;
  $("#shade").classList.add("open"); $("#drawer").classList.add("open");
}
function closeDrawer() { openId = null; $("#shade").classList.remove("open"); $("#drawer").classList.remove("open"); }
const readPerms = prefix => { const o = {}; $$(`[data-${prefix}]`).forEach(c => { if (!c.checked) o[c.dataset[prefix]] = false; }); return o; };

/* ---------------- actions ---------------- */
async function act(fn, okMsg, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); await load(); render(); if (okMsg) toast(okMsg); return true; }
  catch (e) { toast(errMsg(e)); return false; } finally { if (btn) btn.disabled = false; }
}
document.addEventListener("click", async e => {
  const pa = e.target.closest("[data-pall],[data-pgrp]");
  if (pa) { const on = pa.dataset.v === "1"; if (pa.dataset.pall) $$(`[data-${pa.dataset.pall}]`).forEach(c => c.checked = on); else { const [pre, gi] = pa.dataset.pgrp.split(":"); $$(`[data-${pre}][data-g="${gi}"]`).forEach(c => c.checked = on); } return; }
  const t = e.target.closest("[data-tab],[data-user],[data-act],[data-approve],[data-reject]"); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; closeDrawer(); render(); return; }
  if (t.dataset.user) { openId = t.dataset.user; drawUser(openId); return; }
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
      if (await act(async () => { const r = await api.fn("create_user", { full_name: name, email, password: pw, is_admin: $("#c-admin").checked, perms: readPerms("cp") }); if (un && r && r.id) await api.setUsername(r.id, un); }, `Account created for ${email}`, t)) tab = "accounts", render();
      return;
    }
    case "savesettings": await act(() => api.updateSettings({ allow_signup: $("#s-signup").checked, allowed_domain: $("#s-domain").value.trim().replace(/^@/, ""), allow_email_change: $("#s-email").checked, allow_password_change: $("#s-pw").checked }), "Settings saved", t); return;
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
  if (!p) return;
  switch (a) {
    case "dpreview": window.open(`./?preview=${encodeURIComponent(p.id)}#today`, "_blank"); return;
    case "duser": { const v = $("#d-user").value.trim().toLowerCase(); if (v === (p.username || "")) return toast("That is already their username"); if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(v)) return toast("Use 3 to 30 letters, numbers, dots, dashes or underscores"); await act(() => api.setUsername(p.id, v), `Username set to ${v}`, t); return; }
    case "dname": { const n = $("#d-name").value.trim(); if (!n) return toast("Name cannot be empty"); await act(() => api.setName(p.id, n), "Name saved", t); return; }
    case "demail": { const v = $("#d-email").value.trim().toLowerCase(); if (v === (p.email || "").toLowerCase()) return toast("That is already their email"); await act(() => api.fn("change_email", { user_id: p.id, email: v }), `Email changed to ${v}`, t); return; }
    case "dpw": { const v = $("#d-pw").value; if (v.length < 8) return toast("Use a password of at least 8 characters"); if (await act(() => api.fn("set_password", { user_id: p.id, password: v }), "Password set. Share it with them privately.", t)) $("#d-pw") && ($("#d-pw").value = ""); return; }
    case "dperms": await act(() => api.setPerms(p.id, readPerms("dp")), "Permissions saved. They apply the next time the tracker loads for them.", t); return;
    case "dadmin": { const was = p.is_admin; if (p.id === me.id && was && !confirm("Remove your own admin rights? You will be signed out of the admin console.")) return; const done = await act(() => api.setAdmin(p.id, !was), was ? "Admin rights removed" : "Now an admin", t); if (done && p.id === me.id && was) { await api.signOut(); closeDrawer(); showLogin("You removed your own admin rights."); } return; }
    case "ddisable": await act(() => api.fn("set_disabled", { user_id: p.id, disabled: !isDisabled(p.id) }), isDisabled(p.id) ? "Sign-in enabled" : "Sign-in disabled", t); return;
    case "ddelete": { if ($("#d-del").value.trim() !== "DELETE") return toast("Type DELETE to confirm"); const nm = p.full_name || p.email; if (await act(() => api.fn("delete_user", { user_id: p.id }), `${nm} deleted`, t)) closeDrawer(); return; }
  }
});
document.addEventListener("input", e => { if (e.target.id === "aq") { q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#aq"); i.focus(); i.setSelectionRange(pos, pos); } });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
start();
}
