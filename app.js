/* Dynolt Tracker v3. Each login is a private team tracker. Data and logins live in Supabase. */
{
const TT_VERSION = "20261222144429";
if (/[?&]u=\d/.test(location.search)) { const u = new URL(location.href); u.searchParams.delete("u"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); }
/* Password reset links arrive with the tokens (or an error) in the address; read them before Supabase clears it. */
const LINK_HASH = location.hash || "";
const LINK_RECOVERY = /(^|[#&])type=recovery(&|$)/.test(LINK_HASH);
const LINK_ERROR = /(^|[#&])error(_code)?=/.test(LINK_HASH) ? (/otp_expired|expired/i.test(LINK_HASH) ? "This reset link has expired or was already used. Request a new one below." : "This link did not work. Request a new reset link below.") : "";
if (LINK_ERROR) try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
/* =========================================================== constants and helpers */
const STAT = ["Not Started", "In Progress", "On Hold", "Completed", "Dropped"];
const SCOL = { "Not Started": "#9aa0aa", "In Progress": "#3767d6", "On Hold": "#c27a00", "Completed": "#1ec79a", "Dropped": "#d93f3f" };
const REPEAT = [["", "Does not repeat"], ["daily", "Every day"], ["weekly", "Every week"], ["fortnightly", "Every 2 weeks"], ["monthly", "Every month"], ["quarterly", "Every 3 months"]];
const STALE_DAYS = 7, SOON_DAYS = 10;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
const TODAY = () => iso(new Date());
const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
const days = (a, b) => Math.round((new Date(b + (b.length === 10 ? "T12:00:00" : "")) - new Date(a + (a.length === 10 ? "T12:00:00" : ""))) / 864e5);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = s => { if (!s) return ""; const [y, m, d] = s.slice(0, 10).split("-"); return `${d}-${MON[+m - 1]}-${y.slice(2)}`; };
const fmtTime = s => { const d = new Date(s); return `${fmt(iso(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const ago = s => { const m = Math.round((Date.now() - new Date(s)) / 6e4); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : m < 2880 ? "yesterday" : fmt(iso(new Date(s))); };
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const initials = n => (n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const HUES = ["#e4f8f1:#0d7a5b", "#e8eefc:#3767d6", "#fff3dc:#8a5300", "#fdecec:#b42318", "#f1e8fc:#6b3fc4", "#e6f4fb:#126b93", "#fbe8f3:#a3326f"];
const avStyle = n => { let h = 0; for (const c of n || "") h = (h * 31 + c.charCodeAt(0)) >>> 0; const [bg, fg] = HUES[h % HUES.length].split(":"); return `background:${bg};color:${fg}`; };
/* Profile picture: an uploaded photo (small JPEG data URL), a built-in avatar ("preset:N"), or initials */
const PRESETS = [
  ["#d6f5ea", "#0f8a6b", "person"], ["#e4e9fb", "#3f5bb5", "person"], ["#fbe7de", "#b4532a", "person"], ["#efe3fb", "#7446b8", "person"],
  ["#1a1a1a", "#3ff0bf", "bolt"], ["#d6f5ea", "#0f8a6b", "plug"], ["#fff1d6", "#a86d0b", "chart"], ["#e7ecea", "#2b3640", "gear"]];
function presetSvg(i) {
  const [bg, fg, kind] = PRESETS[i] || PRESETS[0];
  const g = { person: `<circle cx="32" cy="25" r="11" fill="${fg}"/><path d="M12 56c2-12 10-18 20-18s18 6 20 18z" fill="${fg}"/>`,
    bolt: `<path d="M36 10 20 36h11l-4 18 17-27H33z" fill="${fg}"/>`,
    plug: `<rect x="22" y="18" width="20" height="22" rx="5" fill="${fg}"/><path d="M27 10v8M37 10v8M32 40v12" stroke="${fg}" stroke-width="4" stroke-linecap="round"/>`,
    chart: `<rect x="15" y="34" width="8" height="14" rx="2" fill="${fg}"/><rect x="28" y="25" width="8" height="23" rx="2" fill="${fg}"/><rect x="41" y="16" width="8" height="32" rx="2" fill="${fg}"/>`,
    gear: `<circle cx="32" cy="32" r="9" fill="none" stroke="${fg}" stroke-width="5"/><path d="M32 12v7M32 45v7M12 32h7M45 32h7M18 18l5 5M41 41l5 5M18 46l5-5M41 23l5-5" stroke="${fg}" stroke-width="5" stroke-linecap="round"/>` }[kind];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${g}</svg>`;
}
function meAv(cls) {
  const nm = (me && (me.full_name || me.email)) || "", a = me && me.avatar;
  if (a && a.startsWith("data:image/")) return `<span class="av pic ${cls || ""}"><img src="${esc(a)}" alt=""></span>`;
  if (a && a.startsWith("preset:")) return `<span class="av pic ${cls || ""}">${presetSvg(+a.slice(7))}</span>`;
  return `<span class="av ${cls || ""}" style="${avStyle(nm)}">${esc(initials(nm))}</span>`;
}
async function photoToDataUrl(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file is not a picture this browser can read. Use a JPG or PNG.")); i.src = url; });
    const S = 256, c = document.createElement("canvas"); c.width = c.height = S;
    const m = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - m) / 2, sy = (img.naturalHeight - m) / 2;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, S, S); x.drawImage(img, sx, sy, m, m, 0, 0, S, S);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}
async function setAvatar(v, msg) {
  try { await api.updateAvatar(me.id, v); me.avatar = v; render(); toast(msg); }
  catch (e) { toast(/avatar/i.test(e.message || "") ? "Profile pictures need the latest database update (update_10.sql)" : errMsg(e)); }
}
const av = (n, sm) => `<span class="av${sm ? " sm" : ""}" style="${avStyle(n)}">${esc(initials(n))}</span>`;
const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const IC = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  factory: '<path d="M3 21V10l5 3V10l5 3V10l5 3V4h3v17z"/><path d="M7 17h2M12 17h2M17 17h2"/>',
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  tasks: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>',
  tpl: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  invite: '<circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 12-4.9M19 14v6M16 17h6"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  xls: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13l4 5M12 13l-4 5"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  clip: '<path d="m21 11-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8L13.2 3.2a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  dl: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M3 3l18 18M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  chevl: '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>',
  chevr: '<path d="m13 17 5-5-5-5M6 17l5-5-5-5"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  minus: '<path d="M5 12h14"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3z"/><path d="m9 12 2 2 4-4"/>'
};
const ic = (n, cls) => `<svg class="i${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

/* =========================================================== data layer */
function makeApi() {
  const cfg = window.TT_CONFIG || {};
  if (!window.supabase || !cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes("YOUR-PROJECT")) return null;
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const B = () => sb.storage.from("attachments");
  return {
    async user() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; },
    async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    async signUp(full_name, email, password, job_title) { const d = ok(await sb.auth.signUp({ email, password, options: { data: { full_name, job_title } } })); return !!d.session; },
    /* job titles (update 16): null when the database does not have them yet, so nothing is gated */
    async jobTitles() { const r = await sb.from("job_titles").select("*").order("name"); return r.error ? null : r.data; },
    async titleNames() { const r = await sb.rpc("job_title_names"); return r.error ? null : r.data; },
    async setMyTitle(t) { return ok(await sb.rpc("set_my_job_title", { t })); },
    /* forward requests (update 17): null when the database does not have them yet */
    async fwdReqs() { const r = await sb.from("forward_requests").select("*").order("created_at", { ascending: false }).limit(300); return r.error ? null : r.data; },
    async requestForward(p_task, p_to, p_note) { return ok(await sb.rpc("request_forward", { p_task, p_to, p_note })); },
    async decideForward(p_id, p_ok, p_reason) { return ok(await sb.rpc("decide_forward", { p_id, p_ok, p_reason })); },
    async cancelForward(p_id) { ok(await sb.rpc("cancel_forward", { p_id })); },
    async signOut() { await sb.auth.signOut(); },
    async changePassword(password) { ok(await sb.auth.updateUser({ password })); },
    async verifyPassword(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    onRecovery(cb) { sb.auth.onAuthStateChange(ev => { if (ev === "PASSWORD_RECOVERY") cb(); }); },
    async loadAll() {
      const [t, p, c, pr, tp] = await Promise.all([
        sb.from("tasks").select("*").order("no"),
        sb.from("people").select("*").order("name"),
        sb.from("categories").select("id,name").order("name"),
        sb.from("profiles").select("*").order("created_at"),
        sb.from("templates").select("*").order("name")]);
      return { tasks: ok(t), people: ok(p), categories: ok(c), profiles: ok(pr) || [], templates: tp.error ? [] : tp.data };
    },
    async activity() { return ok(await sb.from("task_updates").select("id,task_id,author_id,author_name,body,kind,created_at").order("created_at", { ascending: false }).limit(60)); },
    async deleteAccount() { ok(await sb.rpc("delete_my_account")); try { await sb.auth.signOut(); } catch (e) {} },
    async forwarded() { const r = await sb.rpc("forwarded_progress"); return r.error ? [] : r.data || []; },
    async notes() { return ok(await sb.from("task_updates").select("task_id,author_id,author_name,body,created_at").eq("kind", "note").order("created_at", { ascending: false }).limit(5000)); },
    async addNotes(task_id, bodies) { if (bodies.length) ok(await sb.from("task_updates").insert(bodies.map(body => ({ task_id, body })))); },
    async history(task_id) { return ok(await sb.from("task_updates").select("id,author_name,body,kind,created_at").eq("task_id", task_id).order("created_at", { ascending: false })); },
    async historyFor(ids) {
      const out = [];
      for (let i = 0; i < ids.length; i += 150) out.push(...ok(await sb.from("task_updates").select("task_id,author_name,body,kind,created_at").in("task_id", ids.slice(i, i + 150)).order("created_at")));
      return out;
    },
    async initiatives() { const r = await sb.from("initiatives").select("*").order("target_date", { nullsFirst: false }); return r.error ? null : r.data; },
    async addInitiative(row) { return ok(await sb.from("initiatives").insert(row).select().single()); },
    async updInitiative(id, patch) { return ok(await sb.from("initiatives").update(patch).eq("id", id).select().single()); },
    async delInitiative(id) { ok(await sb.from("initiatives").delete().eq("id", id)); },
    async insertTask(row) { return ok(await sb.from("tasks").insert(row).select().single()); },
    async updateTask(id, patch) { return ok(await sb.from("tasks").update(patch).eq("id", id).select().single()); },
    async updateMany(ids, patch) { ok(await sb.from("tasks").update(patch).in("id", ids)); },
    async deleteTask(id) { ok(await sb.from("tasks").delete().eq("id", id)); },
    async addNote(task_id, body) { ok(await sb.from("task_updates").insert({ task_id, body })); },
    async updateName(id, full_name) { ok(await sb.from("profiles").update({ full_name }).eq("id", id)); },
    async updateAvatar(id, avatar) { ok(await sb.from("profiles").update({ avatar }).eq("id", id)); },
    async addPerson(row) { return ok(await sb.from("people").insert(row).select().single()); },
    async updatePerson(id, patch) { ok(await sb.from("people").update(patch).eq("id", id)); },
    async loginEmail(u) { const r = await sb.rpc("login_email", { u }); if (r.error) throw r.error; return r.data; },
    async setUsername(u) { return ok(await sb.rpc("set_my_username", { u })); },
    async forwardTree() { const r = await sb.rpc("forward_tree"); return r.error ? [] : r.data || []; },
    async subtaskParents() { const r = await sb.rpc("my_subtask_parents"); return r.error ? [] : r.data || []; },
    async siteSettings() { const r = await sb.from("app_settings").select("*").eq("id", 1).maybeSingle(); return r.error ? null : r.data; },
    async signupRules() { const r = await sb.rpc("signup_rules"); return r.error ? null : r.data; },
    async emailRequest() { const r = await sb.from("email_change_requests").select("*").eq("user_id", (await sb.auth.getSession()).data.session.user.id).order("created_at", { ascending: false }).limit(1); return r.error ? null : (r.data || [])[0] || null; },
    async requestEmailChange(new_email) { ok(await sb.rpc("request_email_change", { new_email })); },
    async cancelEmailChange() { ok(await sb.rpc("cancel_email_change")); },
    async suggestions() { const r = await sb.rpc("account_suggestions"); return r.error ? [] : r.data || []; },
    async deletePerson(id) { ok(await sb.from("people").delete().eq("id", id)); },
    async addCategory(name) { ok(await sb.from("categories").insert({ name })); },
    async deleteCategory(id) { ok(await sb.from("categories").delete().eq("id", id)); },
    async addTemplate(row) { ok(await sb.from("templates").insert(row)); },
    async deleteTemplate(id) { ok(await sb.from("templates").delete().eq("id", id)); },
    async files(owner, taskId) { const d = ok(await B().list(`${owner}/${taskId}`, { limit: 100, sortBy: { column: "created_at", order: "asc" } })); return (d || []).filter(f => f.name && f.id !== null); },
    async upload(owner, taskId, file) { const safe = file.name.replace(/[^\w.\- ]+/g, "_").slice(-90); ok(await B().upload(`${owner}/${taskId}/${Date.now()}_${safe}`, file, { upsert: false })); },
    async fileUrl(owner, taskId, name) { return ok(await B().createSignedUrl(`${owner}/${taskId}/${name}`, 600)).signedUrl; },
    async removeFile(owner, taskId, name) { ok(await B().remove([`${owner}/${taskId}/${name}`])); },
    /* production planner (update 19): private rows, owner only */
    async pdLoad() { const [p, l, m] = await Promise.all([sb.from("pd_projects").select("*").order("code"), sb.from("pd_plans").select("*").order("month"), sb.from("pd_months").select("*")]); return { projects: ok(p), plans: ok(l), months: ok(m) }; },
    async pdSaveProject(row) { return ok(await (row.id ? sb.from("pd_projects").update(row).eq("id", row.id) : sb.from("pd_projects").insert(row)).select().single()); },
    async pdDeleteProject(id) { ok(await sb.from("pd_projects").delete().eq("id", id)); },
    async pdSavePlan(row) { return ok(await (row.id ? sb.from("pd_plans").update(row).eq("id", row.id) : sb.from("pd_plans").insert(row)).select().single()); },
    async pdDeletePlan(id) { ok(await sb.from("pd_plans").delete().eq("id", id)); },
    async pdSaveMonth(month, off) { ok(await sb.from("pd_months").upsert({ month, off }, { onConflict: "month" })); },
    async pdPutDays(p_id, p_days) { return ok(await sb.rpc("pd_put_days", { p_id, p_days })); },
    pdSubscribe(cb) { sb.channel("pd-live").on("postgres_changes", { event: "*", schema: "public", table: "pd_plans" }, cb).on("postgres_changes", { event: "*", schema: "public", table: "pd_projects" }, cb).on("postgres_changes", { event: "*", schema: "public", table: "pd_months" }, cb).on("postgres_changes", { event: "*", schema: "public", table: "pd_comments" }, cb).on("postgres_changes", { event: "*", schema: "public", table: "pd_targets" }, cb).subscribe(); },
    async pdLog(q) { let r = sb.from("pd_log").select("*").order("at", { ascending: false }).limit(200); if (q.row) r = r.eq("row_id", q.row); else if (q.month) r = r.eq("month", q.month); return ok(await r); },
    async pdComments() { return ok(await sb.from("pd_comments").select("*").gte("at", new Date(Date.now() - 200 * 864e5).toISOString()).order("at").limit(5000)); },
    async pdAddComment(row) { return ok(await sb.from("pd_comments").insert(row).select().single()); },
    async pdDelComment(id) { ok(await sb.from("pd_comments").delete().eq("id", id)); },
    async pdTargets() { return ok(await sb.from("pd_targets").select("project_id,fy,target")); },
    async pdSaveTarget(r) { if (r.target === null) ok(await sb.from("pd_targets").delete().eq("project_id", r.project_id).eq("fy", r.fy)); else ok(await sb.from("pd_targets").upsert({ project_id: r.project_id, fy: r.fy, target: r.target, updated_at: new Date().toISOString() }, { onConflict: "project_id,fy" })); },
    async pdViews() { return ok(await sb.from("pd_views").select("*").order("created_at")); },
    async pdSaveView(row) { return ok(await sb.from("pd_views").insert(row).select().single()); },
    async pdDelView(id) { ok(await sb.from("pd_views").delete().eq("id", id)); },
    subscribe(cb, onState) {
      sb.channel("tt-live").on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "task_updates" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "forward_requests" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "people" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "initiatives" }, cb)
        .subscribe(st => onState && onState(st));
    }
  };
}
const api = window.TT_MOCK_API || makeApi();
/* In admin preview nothing is saved: every write is refused with a clear message. */
/* Admin accounts are admin-only: their tracker always shows sample tasks and saves nothing.
   Real work happens in each person's own (non-admin) account. */
const ADMIN_ONLY = false; // turn on once the admin uses a separate account from their personal tracker
const PREVIEW_MSG = "Preview only: nothing is saved here.";
const ADMIN_MSG = "This is the admin account. The tracker here shows sample tasks and saves nothing. Use your personal account for real work.";
if (api) ["insertTask", "updateTask", "updateMany", "deleteTask", "addNote", "addNotes", "updateName", "updateAvatar", "addPerson", "updatePerson", "deletePerson", "addCategory", "deleteCategory", "addTemplate", "deleteTemplate", "upload", "removeFile", "changePassword", "verifyPassword", "deleteAccount", "setUsername", "requestEmailChange", "cancelEmailChange"].forEach(k => {
  const f = api[k]; if (typeof f !== "function") return;
  api[k] = function (...a) { if (preview || (ADMIN_ONLY && me && me.is_admin)) return Promise.reject(new Error(preview ? PREVIEW_MSG : ADMIN_MSG)); return f.apply(api, a); };
});
/* The owner marking a task completed closes it at once (yours or someone else's).
   Only a completion made by the person it is given to, from their own login, waits for validation. */
if (api) {
  const u1 = api.updateTask, um = api.updateMany;
  const closeIt = (t, p) => p && p.status === "Completed" && p.validated === undefined && t && mine(t) && !(t.status === "Completed" && t.validated);
  api.updateTask = function (id, p) { const t = tById(id); return u1.call(api, id, closeIt(t, p) ? { ...p, validated: true } : p); };
  const ins = api.insertTask;
  if (ins) api.insertTask = function (row) {
    let r = row && row.status === "Completed" && row.validated === undefined && (!row.owner_id || row.owner_id === me.id) ? { ...row, validated: true } : row;
    if (r && r.assignee_can_see === undefined && r.person_id) r = { ...r, assignee_can_see: false }; // the person sees a new task only when you tick it
    return ins.call(api, r);
  };
  if (um) api.updateMany = async function (ids, p) {
    if (!(p && p.status === "Completed" && p.validated === undefined)) return um.call(api, ids, p);
    const own = ids.filter(id => closeIt(tById(id), p)), rest = ids.filter(id => !own.includes(id));
    if (own.length) await um.call(api, own, { ...p, validated: true });
    if (rest.length) await um.call(api, rest, p);
  };
}
/* Sample tracker shown during admin preview, so the admin's own tasks never mix in. */
function sampleData(owner) {
  const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const now = new Date().toISOString();
  const people = ["Arjun Rao", "Priya Nair", "Gagan S", "Murli K"].map((name, i) => ({ id: -(i + 1), name, email: null, shared: false, owner_id: owner, teams: [i < 2 ? "Quality" : "Production"] }));
  const T = [["Close supplier SCAR for connector defect", "Quality", "High", "In Progress", 0, -2], ["Burn-in report for weekly review", "Quality", "Urgent", "Not Started", 1, 0], ["Line 2 shift plan", "Production", "Medium", "In Progress", 2, 4],
    ["Calibration records for test benches", "Quality", "Low", "On Hold", 3, 9], ["Operator skill test for new joiners", "Production", "Medium", "Completed", 2, -1], ["Update incoming inspection checklist", "Quality", "Medium", "Not Started", 0, 2]];
  const tasks = T.map(([title, category, priority, status, pi, du], i) => ({ id: -(i + 1), no: i + 1, title, category, priority, status, due_date: d(du), person_id: -(pi + 1), owner_id: owner,
    checklist: i === 0 ? [{ text: "Get 8D from supplier", done: true }, { text: "Verify containment", done: false }] : [], validated: false, assignee_can_see: true, assignee_can: ["status", "waiting_on", "checklist", "notes"], parent_id: null,
    created_on: d(-10), updated_on: d(-1), changed_at: now, completed_on: status === "Completed" ? d(-1) : null, latest_update: "", waiting_on: "", recurrence: null, blocked_by: null }));
  return { tasks, people, categories: [{ id: -1, name: "Quality" }, { id: -2, name: "Production" }], templates: [] };
}

/* =========================================================== state */
let jobTitles = null, fwdReqs = [], fwdOk = false, signupTitles = null, site = null, emailReq = null, rules = null, avMode = null, parentInfo = new Map();
/* Team members can be allowed to see every checklist item and subtask given to them (update 13). */
const partsReady = () => people.some(p => "see_parts" in p);
/* Admin preview: an admin opens the tracker as a chosen person sees it (their pages, buttons and limits),
   on the admin's own data. Their tasks are never shown. Set from admin.html with ?preview=<user id>. */
try { const q = new URLSearchParams(location.search).get("preview"); if (q) { sessionStorage.setItem("tt_preview", q); history.replaceState(history.state, "", location.pathname + location.hash); } } catch (e) {}
let preview = null;
const isAdmin = () => !!(me && me.is_admin && !preview);
/* Admin-controlled access. A key set to false in the person's perms switches that page or feature off.
   Site-wide switches (app_settings) can also turn off password and email changes for everyone. */
const PAGE_PERM = { initiatives: 1, calendar: 1, reports: 1, team: 1, templates: 1, production: 1 };
/* A person's switches = their job title's switches, then anything the admin set for that one person. */
const titleOf = id => (jobTitles || []).find(x => x.id === id) || null;
const effPerms = p => ({ ...((titleOf(p && p.job_title_id) || {}).perms || {}), ...((p && p.perms) || {}) });
function allow(k) {
  if (k === "production" || k.startsWith("pd_")) { if (!me) return false; if (me.is_admin && !preview) return true; const Q = preview ? preview.perms : effPerms(me); return !!(Q && Q[k] === true); }
  if (!me) return true;
  if (me.is_admin && !preview) return true;
  const P = preview ? preview.perms : effPerms(me);
  if (P && P[k] === false) return false;
  if (k === "change_password" && site && site.allow_password_change === false) return false;
  if (k === "change_email" && site && site.allow_email_change === false) return false;
  return true;
}
const OFF_MSG = "Your admin has switched this off for your account";
const ACT_PERM = { fwdask: "forward", frsend: "forward", impundo: "import_export", impundogo: "import_export", bulkdel: "delete_tasks", backup: "import_export", restore: "import_export", export: "import_export", import: "import_export", exportsel: "import_export", exportrep: "import_export", xlgo: "import_export", impgo: "import_export", rstgo: "import_export",
  forward: "forward", bulkfwd: "forward", bfgo: "forward", mailone: "email", mailsel: "email", pmwrite: "email", mailgo: "email", mailcopy: "email", savepw: "change_password", delacct: "delete_account", delacctgo: "delete_account", emreq: "change_email", saveuser: "change_username",
  new: "create_tasks", dup: "create_tasks", del: "delete_tasks", delyes: "delete_tasks", addsub: "subtasks", nsubadd: "subtasks", splitsub: "subtasks", bulkdone: "bulk", bulkurgent: "bulk",
  addcat: "categories", install: "install", savename: "change_name", avclear: "change_picture", bell: "notifications" };
/* Every key the admin can switch off per person. Shown as body classes (np-<key>) so the matching controls disappear. */
const PERM_KEYS = ["calendar", "reports", "team", "templates", "create_tasks", "delete_tasks", "subtasks", "bulk", "board", "recurring", "blocked_by", "attachments", "forward", "forward_free", "assign_others", "email",
  "share_tracker", "categories", "import_export", "notifications", "install", "dark_mode", "change_name", "change_picture", "change_username", "change_password", "change_email", "delete_account"];
function paintPerms() { PERM_KEYS.forEach(k => document.body.classList.toggle("np-" + k, !allow(k))); if (!allow("board") && LAY.tasks === "board") LAY.tasks = "list"; }
let fwdTree = new Map(); // your task id -> copies of it in other people's trackers (update 14)
/* Back stays inside one part: task tracker or production (see popstate) */
let lastV = "", lastHref = "", curPart = "", guardSet = false, hintAt = 0; const skipHash = new Set();
/* the top bar's links adapt to the space: full labels, then tighter spacing, then icons only (names on hover) */
function fitNav() {
  const n = document.getElementById("nav"), sd = n && n.closest(".side"); if (!n || !n.offsetParent) return;
  const cut = () => n.scrollWidth > n.clientWidth + 1 || [...n.querySelectorAll(".nl")].some(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1);
  n.classList.remove("nv-c", "nv-i"); sd && sd.classList.remove("nv-c");
  if (!cut()) return;
  n.classList.add("nv-c"); sd && sd.classList.add("nv-c"); if (!cut()) return;
  n.classList.remove("nv-c"); n.classList.add("nv-i");
}
{ let t = 0; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(fitNav, 80); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitNav()); }
/* The parts of Dynolt Tracker. Each is switched on or off per person in the admin console (same keys there).
   A new tracker is one more entry here, with its pages; the switcher, the name under the logo and access all follow. */
const PARTS = [
  { key: "tasks", name: "Task Tracker", label: "Task tracker", icon: "tasks", views: null, home: v => "#" + (partOf(v) === "tasks" ? v : (ls.get("tt-lastv") || "today")) },
  { key: "production", name: "Production & Dispatch Tracker", label: "Production", icon: "factory", views: ["production"], home: () => "#production" },
];
const PNAME = Object.fromEntries(PARTS.map(x => [x.key, x.name]));
/* which part a page belongs to: a part that lists the page, else the task tracker; My profile belongs to none */
const partOf = v => v === "profile" ? "" : (PARTS.find(x => x.views && x.views.includes(v)) || PARTS[0]).key;
const partOn = k => allow(k);
const firstPart = () => PARTS.find(x => partOn(x.key));
function partHint() { /* Back simply stops at the edge of a part; no message */ }
/* the page's first history entry becomes a guard; Back from the first page lands on it and is sent forward again */
function setGuard() {
  if (guardSet) return; guardSet = true;
  /* after a reload the page's history is already set up: keep it, so Back still reaches the earlier pages */
  if (history.state && (history.state.tt || history.state.ttguard)) return;
  try { const st = history.state || {}; history.replaceState({ ttguard: 1 }, "", location.href); history.pushState({ ...st, ix: 0 }, "", location.href); } catch (e) {}
}
let sugg = [], teamSel = "", newTeamOpen = false, me = null, tasks = [], people = [], cats = [], profiles = [], templates = [], activity = [], notesBy = new Map(), fwd = new Map();
const openUpd = new Set(), openCl = new Set();
let scope = "mine", editing = null, loading = false, signup = false, lmode = LINK_RECOVERY ? "recover" : LINK_ERROR ? "forgot" : "", calMonth = null, repDays = 90;
let F = { q: "", person: "", cat: "", status: "", urgent: false, flag: "", view: "open", group: ls.get("tt-group") || "none" };
let sort = { k: "urgency", d: 1 }, showF = false;
/* Largest attachment. Supabase Free allows 50 MB a file; on Pro raise this and the bucket limit together. */
const MAX_MB = 50;
let teamSort = ls.get("tt-team-sort") || "open-asc";
const LAY = { tasks: ls.get("tt-lay-tasks") || "list", team: ls.get("tt-lay-team") || "cards", templates: ls.get("tt-lay-templates") || "list", board: ls.get("tt-board") || "status" };
const laySeg = (k, opts) => `<div class="seg lay" role="group" aria-label="Layout">${opts.map(([v, l, i]) => `<button class="${LAY[k] === v ? "on" : ""}" data-lay="${k}:${v}" title="${l}">${ic(i)} ${l}</button>`).join("")}</div>`;
const selected = new Set();
/* Filters hold several choices, kept as "a|b|c" so every existing shortcut that sets one value still works.
   A task shows when it matches any ticked choice in a filter, and every filter that has choices. */
const fv = k => String(F[k] ?? "").split("|").filter(x => x !== "");
function flagIs(f, t) {
  if (f === "stale") return isStale(t); if (f === "closed7") return closed7(t); if (f === "missing") return missing(t); if (f === "blocked") return !!blockedT(t);
  if (f === "today") return isOpen(t) && left(t) === 0; if (f === "repeat") return !!t.recurrence; if (f === "dropreq") return !!dropReq(t);
  return flag(t) === f;
}
let openMS = "";
function msel(key, items, allLabel, noun) {
  const cur = fv(key), names = items.filter(([v]) => cur.includes(String(v))).map(([, l]) => l);
  const label = !cur.length ? allLabel : names.length <= 2 ? names.join(", ") : `${names.length} ${noun}`;
  return `<details class="msel${cur.length ? " on" : ""}" data-ms="${key}"${openMS === key ? " open" : ""}><summary title="${esc(names.join(", ") || allLabel)}"><span class="ml">${esc(label)}</span></summary><div class="mopts">
    ${cur.length ? `<button type="button" class="mclr" data-mclear="${key}">${ic("x")} Clear ${cur.length > 1 ? `all ${cur.length}` : "selection"}</button>` : ""}
    ${items.map(([v, l]) => `<label class="chk"><input type="checkbox" data-mf="${key}" value="${esc(v)}"${cur.includes(String(v)) ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div></details>`;
}
const blankF = () => ({ q: "", person: "", team: "", cat: "", status: "", urgent: false, flag: "", view: "open", group: F.group });

const team = () => people.filter(p => p.owner_id === me.id);
/* Teams: named groups of people. A person can be in several. Empty new teams are kept in this browser until someone is added. */
const pTeams = p => Array.isArray(p.teams) ? p.teams : [];
const extraTeamsKey = () => `tt_teams_${me && me.id}`;
const extraTeams = () => { try { return JSON.parse(localStorage.getItem(extraTeamsKey()) || "[]"); } catch (e) { return []; } };
const setExtraTeams = a => { try { localStorage.setItem(extraTeamsKey(), JSON.stringify(a)); } catch (e) {} };
const allTeams = () => [...new Set([...team().flatMap(pTeams), ...extraTeams()])].sort((a, b) => a.localeCompare(b));
const dismissKey = () => `tt_sugg_noteclosed_${me && me.id}`;
const dismissed = () => { try { return new Set(JSON.parse(localStorage.getItem(dismissKey()) || "[]")); } catch (e) { return new Set(); } };
function suggestions() {
  const T = team(), em = new Set(T.map(p => (p.email || "").toLowerCase()).filter(Boolean)), nm = new Set(T.map(p => p.name.trim().toLowerCase())), hid = dismissed();
  return sugg.filter(a => a.email && !em.has(a.email.toLowerCase()) && !nm.has((a.full_name || "").trim().toLowerCase()));
}
/* new colleagues show as notifications; closing one keeps them under Colleagues on the Team page */
const noteSugg = () => { const hid = dismissed(); return suggestions().filter(a => !hid.has(a.id)); };
const sgName = a => (a.full_name || a.email.split("@")[0]).trim();
const sgRow = (a, inPop) => `<div class="sgi">${av(sgName(a), 1)}<div class="grow"><b>${esc(sgName(a))}</b><div class="sub">${inPop ? "Joined the tracker · " : ""}${esc(a.email)}</div></div><button class="btn sm pri" data-sgadd="${a.id}">Add</button>${inPop ? `<button class="btn sm ghost icon sgx" data-sghide="${a.id}" title="Close. They stay under Colleagues on the Team page." aria-label="Close notification">${ic("x")}</button>` : ""}</div>`;
const pName = id => (people.find(p => p.id === id) || {}).name || "";
const tById = id => tasks.find(t => t.id === id);
const mine = t => t.owner_id === me.id;
/* "You" on your own team list: same email as your account, or the same name (spaces and capitals ignored). */
const nmKey = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const selfPids = () => !me ? [] : people.filter(p => p.owner_id === me.id && ((p.email && me.email && p.email.toLowerCase() === me.email.toLowerCase()) || (nmKey(p.name) && nmKey(p.name) === nmKey(me.full_name)))).map(p => p.id);
const selfTask = t => mine(t) && !!t.person_id && selfPids().includes(t.person_id);
/* "Assigned to me": tasks others gave you, plus tasks in your own tracker that are in your name. */
const forMe = t => !mine(t) || selfTask(t);
/* Without "give tasks to other people", your own tasks and the ones given to you are one tracker. */
const canAssign = () => allow("assign_others");
const inScope = t => !canAssign() ? true : scope === "shared" ? forMe(t) : mine(t);
const isOpen = t => t.status !== "Completed" && t.status !== "Dropped";
const awaiting = t => t.status === "Completed" && !t.validated;
const needsAction = t => isOpen(t) || awaiting(t);
const urgentT = t => t.priority === "HIGH";
const left = t => t.due_date ? days(TODAY(), t.due_date) : null;
const blockedT = t => { if (!t.blocked_by || !isOpen(t)) return null; const b = tById(t.blocked_by); return b && isOpen(b) ? b : null; };
const cl = t => Array.isArray(t.checklist) ? t.checklist : [];
/* Optional due time: "17:00:00" -> "5:00 PM". Times are the wall clock where the tracker is used. */
const hm = s => { if (!s) return ""; let [h, m] = s.split(":").map(Number); const ap = h < 12 ? "AM" : "PM"; h = h % 12 || 12; return `${h}:${String(m).padStart(2, "0")} ${ap}`; };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const dueMin = t => t.due_time ? (+t.due_time.slice(0, 2)) * 60 + (+t.due_time.slice(3, 5)) : null;
const minsLeftToday = t => left(t) === 0 && t.due_time ? dueMin(t) - nowMin() : null;
const dueText = t => t.due_date ? fmt(t.due_date) + (t.due_time ? " " + hm(t.due_time) : "") : "";
const dueToday = t => isOpen(t) && left(t) === 0 && flag(t) !== "Overdue";
const dur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h` + (m % 60 && m < 600 ? ` ${m % 60} min` : "");
function flag(t) {
  if (t.status === "Completed") return t.validated ? "Done" : "Awaiting validation";
  if (t.status === "Dropped") return "Dropped";
  if (!t.due_date) return "No due date";
  const d = left(t); if (d < 0) return "Overdue"; if (d === 0 && t.due_time && dueMin(t) <= nowMin()) return "Overdue"; if (d <= SOON_DAYS) return "Due soon"; return "On track";
}
const dropReq = t => !!t.drop_requested && isOpen(t);
const isStale = t => isOpen(t) && (!t.updated_on || days(t.updated_on, TODAY()) > STALE_DAYS);
const missingList = t => isOpen(t) && mine(t) ? [!t.person_id && canAssign() && "assignee", !t.due_date && "due date", !t.category && "category", !t.status && "status"].filter(Boolean) : [];
const missing = t => missingList(t).length > 0;
const closed7 = t => !needsAction(t) && t.updated_on && days(t.updated_on, TODAY()) <= 7;
const urgency = t => { if (!needsAction(t)) return 1e7; if (awaiting(t)) return -0.5; const d = left(t); return (d === null ? 1e6 : d) + (t.due_time ? dueMin(t) / 1440 * 0.5 : 0.5) - (urgentT(t) ? 0.25 : 0); };
const statOpts = t => mine(t) ? STAT : STAT.filter(s => s !== "Dropped");
/* What I may do on a task: owner = everything; assignee = per-task access set by the owner. */
/* What the assignee may change, field by field. The owner can change everything. */
const RIGHTS = [["status", "Change the status"], ["waiting_on", "Edit \"waiting on\""], ["checklist", "Tick and edit the checklist"], ["notes", "Add updates"], ["title", "Edit the title"], ["category", "Change the category"], ["priority", "Mark or unmark urgent"], ["due", "Change the due date and time"]];
const DEF_CAN = ["status", "waiting_on", "checklist", "notes"];
/* My own entries on other people's team lists (visible only for people who were given sign-in). */
const myPids = () => people.filter(p => p.owner_id !== me.id).map(p => p.id);
const isAssignee = t => !mine(t) && t.assignee_can_see !== false && (myPids().includes(t.person_id) || coP(t).some(id => myPids().includes(id)));
const isMember = t => !mine(t) && !isAssignee(t);
const itemWho = x => x.person_id ? (pName(x.person_id) || x.person_name || "") : "";
/* A checklist item written as "Name - what" or "Name: what" belongs to that team member even when the
   person picker was not used. One wrong letter in a name of 5 or more letters still matches ("Sai Gabesh"). */
function near1(a, b) {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return d + (a.length - i) + (b.length - j) <= 1;
}
function guessItemPid(t, x) {
  const m = String((x && x.text) || "").match(/^\s*([^\-:\u2013\u2014(|,]{2,40}?)\s*[-:\u2013\u2014(|,]/); if (!m) return null;
  const k = nmKey(m[1]); if (k.length < 3) return null;
  const pool = people.filter(p => p.owner_id === t.owner_id);
  const exact = pool.find(p => nmKey(p.name) === k); if (exact) return exact.id;
  const near = pool.filter(p => nmKey(p.name).length >= 5 && near1(nmKey(p.name), k));
  return near.length === 1 ? near[0].id : null;
}
const itemPid = (t, x) => (x && x.person_id) || guessItemPid(t, x);
/* More than one person on a task (update 14): the main person plus "also working on it". */
const coP = t => (t && Array.isArray(t.co_people) ? t.co_people : []).filter(id => people.some(p => p.id === id));
const hasPerson = (t, pid) => t.person_id === pid || coP(t).includes(pid);
const coReady = () => tasks.some(t => Array.isArray(t.co_people));
const coNames = t => coP(t).map(pName).filter(Boolean);
const myItem = (t, x) => isMember(t) && (x.share || x.seen) && myPids().includes(x.person_id);
const canArr0 = t => Array.isArray(t.assignee_can) ? t.assignee_can : t.assignee_access === "view" ? [] : t.assignee_access === "edit" ? RIGHTS.map(r => r[0]) : DEF_CAN;
const canArr = t => !mine(t) && isMember(t) ? ["notes"] : canArr0(t);
const can = (t, k) => mine(t) || canArr(t).includes(k);
const canAny = t => mine(t) || canArr(t).length > 0;
const rightsText = arr => arr.length ? arr.map(k => (RIGHTS.find(r => r[0] === k) || [k, k])[1].toLowerCase()).join(", ") : "nothing (view only)";
const sameSet = (x, y) => x.length === y.length && x.every(k => y.includes(k));
/* Changing the title, an existing assignee or an existing due date needs a reason. */
const tm5 = s => s ? String(s).slice(0, 5) : null;
function importantChanges(t, p) {
  const r = [];
  if ("title" in p && p.title !== t.title) r.push("title");
  if ("person_id" in p && t.person_id && (p.person_id || null) !== (t.person_id || null)) r.push("assignee");
  if (t.due_date && (("due_date" in p && (p.due_date || null) !== t.due_date) || ("due_time" in p && tm5(p.due_time) !== tm5(t.due_time)))) r.push("due date");
  return r;
}
const withReason = (p, reason) => ({ ...p, change_reason: reason, change_reason_at: new Date().toISOString() });
let RSN = null;
function askReason(what, taskLabel, msg) {
  return new Promise(res => {
    RSN = res;
    const wasOpen = $("#modal").classList.contains("open") ? { t: $("#mt").textContent, b: $("#mb").innerHTML, f: $("#mf").innerHTML } : null; RSN.prev = wasOpen;
    openModal(msg ? "Request to drop" : "Reason for this change", `<p style="margin-top:0">${msg ? esc(msg) : `You are changing the <b>${esc(what.join(", "))}</b>${taskLabel ? ` of ${esc(taskLabel)}` : ""}. Write why. It is saved in the task history with your name.`}</p><label class="f">Reason<textarea id="rsn" rows="3" placeholder="e.g. Supplier delayed samples by a week"></textarea></label>`, `<button class="btn pri" data-act="rsnok">Save change</button><button class="btn ghost" data-act="rsnno">Cancel</button>`);
    setTimeout(() => $("#rsn") && $("#rsn").focus(), 50);
  });
}
function askConfirm(title, html, ok, danger) {
  return new Promise(res => {
    const prev = $("#modal").classList.contains("open") ? { t: $("#mt").textContent, b: $("#mb").innerHTML, f: $("#mf").innerHTML } : null;
    RSN = res; RSN.prev = prev;
    openModal(title, html, `<button class="btn ${danger ? "danger" : "pri"}" data-act="cnfok">${esc(ok)}</button><button class="btn ghost" data-act="rsnno">Cancel</button>`);
  });
}
function endReason(v) { const r = RSN; RSN = null; if (!r) return; if (r.prev) { $("#mt").textContent = r.prev.t; $("#mb").innerHTML = r.prev.b; $("#mf").innerHTML = r.prev.f; } else closeModal(); r(v); }
const kids = t => tasks.filter(x => x.parent_id === t.id && x.owner_id === t.owner_id);
/* Someone working on another person's task (main person, also working on it, or holding a checklist item in it)
   can break it down: their subtasks go into their own tracker, linked to the task. */
const canBreak = t => !!t && !mine(t) && allow("subtasks") && (isAssignee(t) || cl(t).some(x => myItem(t, x)));
const myKids = t => tasks.filter(x => x.parent_id === t.id && mine(x));
const parentOf = t => t.parent_id ? tById(t.parent_id) : null;
function subInfo(t) { const K = kids(t), f = fwd.get(t.id); const total = K.length + (f ? f.total : 0), done = K.filter(k => k.status === "Completed").length + (f ? f.done : 0); return total ? { total, done, fw: f } : null; }
const personOf = t => people.find(p => p.id === t.person_id);
function countdown(t) {
  const f = flag(t);
  if (f === "Awaiting validation") return `<span class="chip c-await">Awaiting validation</span>`;
  if (f === "Done") return `<span class="chip c-ok">${ic("check")} Done</span>`;
  if (f === "Dropped") return `<span class="chip">Dropped</span>`;
  if (f === "No due date") return `<span class="chip">No due date</span>`;
  const d = left(t);
  if (d < 0) return `<span class="chip c-over">${pl(-d, "day")} overdue</span>`;
  if (d === 0 && t.due_time) { const m = minsLeftToday(t); return m <= 0 ? `<span class="chip c-over">${dur(-m)} overdue</span>` : `<span class="chip c-today">${dur(m)} left</span>`; }
  if (d === 0) return `<span class="chip c-today">Due today</span>`;
  if (d <= SOON_DAYS) return `<span class="chip ${d <= 3 ? "c-urgent" : "c-soon"}">${pl(d, "day")} left</span>`;
  return `<span class="chip c-ok">On track</span>`;
}
const cdText = t => { const d = left(t); if (!isOpen(t) || d === null) return ""; if (d === 0 && t.due_time) { const m = minsLeftToday(t); return m <= 0 ? `${dur(-m)} overdue` : `${dur(m)} left`; } return d < 0 ? `${pl(-d, "day")} overdue` : d === 0 ? "due today" : `${pl(d, "day")} left`; };
function toast(m, undo) {
  const e = $("#toast"); e.innerHTML = ""; const sp = document.createElement("span"); sp.textContent = m; e.appendChild(sp);
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = async () => { e.style.display = "none"; try { await undo(); await reload(); toast("Undone"); } catch (err) { toast(errMsg(err)); } }; e.appendChild(b); }
  e.style.display = "flex"; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = "none", undo ? 7000 : 2800);
}
function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || "Something went wrong";
  if (/fetch|network/i.test(m)) return "No connection. Check your internet and try again.";
  if (/NOT_INVITED|Database error saving new user/i.test(m)) return "This email has not been invited. Ask the person who runs this site to invite you.";
  const k = m.match(/TT_[A-Z_]+:\s*(.*)$/s); if (k) return k[1][0].toUpperCase() + k[1].slice(1) + (/[.!?]$/.test(k[1]) ? "" : ".");
  return m.replace(/^.*?ERROR:\s*/, "");
}
const undoTo = t => () => api.updateTask(t.id, { status: t.status, validated: !!t.validated && t.status === "Completed" });

/* =========================================================== shell */
const VIEWS = { profile: ["My profile", "team"], today: ["Dashboard", "home"], tasks: ["Tasks", "tasks"], initiatives: ["Initiatives", "flag"], calendar: ["Calendar", "cal"], reports: ["Reports", "chart"], production: ["Production", "factory"], team: ["Team", "team"], templates: ["Templates", "tpl"], settings: ["Settings", "gear"], accounts: ["Accounts", "invite"], more: ["More", "more"] };
function view() {
  let v = (location.hash || "#today").slice(1); if (v === "accounts") v = "today"; if (PAGE_PERM[v] && !allow(v)) v = "today"; if (!VIEWS[v]) v = "today";
  /* a part switched off for this person sends them to the first part they have, or to My profile when they have none */
  const pt = partOf(v); if (me && pt && !partOn(pt)) { const f = firstPart(); return f ? (f.views ? f.views[0] : "today") : "profile"; }
  return v;
}
function attention() { const T = tasks.filter(mine); return T.filter(dropReq).length + T.filter(t => flag(t) === "Overdue").length + T.filter(dueToday).length + T.filter(awaiting).length; }
function appsHtml(v) {
  const part = partOf(v);
  const A = PARTS.filter(x => partOn(x.key)).map(x => [x.key, x.label, x.home(v), x.icon, part === x.key]);
  if (isAdmin()) A.push(["admin", "Admin console", "admin.html", "shield", false]);
  if (A.length < 2) return "";
  return A.map(([k, l, h, i, on]) => `<a href="${h}" class="app${on ? " on" : ""}" data-app="${k}" title="${l}" aria-label="${l}"${on ? ' aria-current="page"' : ""}>${ic(i)}<span class="al">${l}</span></a>`).join("");
}
function renderShell() {
  const v = view(), T = tasks.filter(t => mine(t) || (!canAssign() && forMe(t)));
  const nav = [["today", attention()], ["tasks", T.filter(needsAction).length], ["initiatives", inits.filter(i => iMine(i) && i.status === "Active").length || ""], ["calendar"], ["reports"], ["team", team().length], ["templates", templates.length || ""], ["settings"]].filter(([k]) => !PAGE_PERM[k] || allow(k));
  const mi = nav.findIndex(([k]) => ["team", "templates", "settings"].includes(k));
  /* Production shows its own tabs in the same places: the top bar on wide screens, the bottom bar on phones */
  const pt = v === "production" && window.PD && PD.tabs ? PD.tabs() : null;
  document.body.classList.toggle("pd-solo", !!pt && pt.length < 2);
  $$("[data-pname]").forEach(e => { const n = PNAME[partOf(v) || curPart] || (firstPart() || {}).name || ""; if (window.PNFIT) PNFIT.set(e, n); else e.textContent = n; });
  if (pt) {
    $("#nav").innerHTML = pt.length > 1 ? pt.map(([k, l, i, on]) => `<a href="#production" data-pd="tab" data-v="${k}" class="${on ? "on" : ""}" title="${l}">${ic(i)}<span class="nl">${l}</span></a>`).join("") : "";
    const tb = $("#tabbar"); tb.innerHTML = pt.length > 1 ? pt.map(([k, l, i, on]) => `<a href="#production" data-pd="tab" data-v="${k}" class="${on ? "on" : ""}">${ic(i)}${l}</a>`).join("") : ""; tb.style.gridTemplateColumns = `repeat(${Math.max(pt.length, 1)},1fr)`;
  } else $("#nav").innerHTML = nav.map(([k, c], i) => `${i === mi ? `<div class="navlabel">Manage</div>` : ""}<a href="#${k}" class="${v === k ? "on" : ""}" title="${VIEWS[k][0]}">${ic(VIEWS[k][1])}<span class="nl">${VIEWS[k][0]}</span>${c ? `<span class="cnt${k === "today" ? " hot" : ""}">${c}</span>` : ""}</a>`).join("")
    ;
  fitNav();
  /* switch between the three parts: task tracker, production, admin console */
  if (partOf(v) === "tasks") ls.set("tt-lastv", v);
  const ah = appsHtml(v); ["#apps", "#apps2"].forEach(sel => { const e = $(sel); if (e) { e.innerHTML = ah; e.hidden = !ah; } }); document.body.classList.toggle("has-apps", !!ah);
  paintPerms();
  if (!pt) { $("#tabbar").style.gridTemplateColumns = ""; $("#tabbar").innerHTML = ["today", "tasks", "calendar", "reports", "more"].filter(k => !PAGE_PERM[k] || allow(k)).map(k => `<a href="#${k}" class="${v === k || (k === "more" && ["initiatives", "team", "templates", "settings", "accounts", "profile"].includes(v)) ? "on" : ""}">${ic(VIEWS[k][1])}${VIEWS[k][0]}</a>`).join(""); }
  const nm = me.full_name || me.email;
  $("#meav").innerHTML = meAv(); const mav = $("#mav"); if (mav) mav.innerHTML = meAv("sm");
  $$("a.melink, a#mav").forEach(x => { const on = v === "profile"; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); x.title = on ? "Close my profile" : "My profile"; x.setAttribute("aria-label", x.title); });
  const jt = (titleOf(me.job_title_id) || {}).name || ""; /* sidebar card: name and job title only */
  $("#menm").textContent = nm; $("#meem").textContent = jt; $("#meem").title = jt; $("#meem").hidden = !jt;
  const mini = $(".shell").classList.contains("mini"), sb = $(".sbtn");
  sb.innerHTML = ic(mini ? "chevr" : "chevl"); sb.title = sb.ariaLabel = mini ? "Expand sidebar" : "Collapse sidebar";
  let pdn = 0; try { pdn = window.PD && PD.bellCount ? PD.bellCount() : 0; } catch (e) {}
  const n = (partOn("tasks") ? attention() + newOthers().length + noteSugg().length + frToDecide().length : 0) + pdn;
  $$("[data-badge]").forEach(b => { b.hidden = !n; b.textContent = n > 99 ? "99+" : n; });
  $$('[data-act="bell"]').forEach(b => b.innerHTML = ic("bell"));
  $("#add").innerHTML = `${ic("plus")} New task`; $("#fab").innerHTML = ic("plus");
  $("#px").innerHTML = ic("x"); $("#mx").innerHTML = ic("x");
  paintMode();
}
function render() {
  if (!api) { showLogin(); $("#lerr").textContent = "This copy is not connected to a database yet. Fill in config.js (see README)."; return; }
  if (!me) { showLogin(); return; }
  $("#login").hidden = true; $("#app").hidden = false;
  const v = view(); if (v !== "initiatives") iniSel = null; lastV = v; lastHref = location.href; if (partOf(v)) curPart = partOf(v); if (me) setGuard();
  document.body.dataset.page = v; setTimeout(paintInstall, 0); setTimeout(saveState, 0);
  renderShell();
  const T = tasks.filter(inScope);
  const titles = { today: [greeting(), ""], tasks: ["Tasks", `${T.filter(needsAction).length} open · ${T.filter(t => flag(t) === "Overdue").length} overdue`], initiatives: ["Initiatives", "Goals you are driving and the tasks behind them"], calendar: ["Calendar", "Due dates by day"], reports: ["Reports", "How the team is delivering"], team: ["Team", "The people you give tasks to. They sign in only if you let them."], templates: ["Templates", "Reusable tasks with their checklist"], settings: ["Settings", "Categories, data and how the tracker works"], profile: ["My profile", "Your photo, account and password"], accounts: ["Accounts", "Admin only. Everyone who has signed up; you see names, never their tasks."], more: ["More", ""], production: (window.PD && PD.head ? PD.head() : ["", ""]).map((x, i) => i || x ? x : greeting()) };
  if (v === "profile" && !firstPart()) titles.profile = ["Nothing is open to you yet", "Ask your admin to give you the Task tracker, Production or both."];
  $("#ptitle").textContent = titles[v][0]; $("#psub").textContent = titles[v][1];
  const ae = document.activeElement, keep = ae && ae.id === "q2" ? ae.selectionStart : null;
  if (v === "production") { if (!window.PD) { $("#page").innerHTML = ""; setTimeout(() => { if (window.PD && view() === "production") render(); }, 60); } else if (!PD.busy()) { $("#page").innerHTML = PD.view(); PD.after(); } paintTitleGate(); return; }
  $("#page").innerHTML = { today: viewToday, tasks: viewTasks, initiatives: viewInitiatives, calendar: viewCalendar, reports: viewReports, team: viewTeam, templates: viewTemplates, settings: viewSettings, more: viewMore, profile: viewProfile }[v]();
  if (keep !== null && $("#q2")) { const i = $("#q2"); i.focus(); i.setSelectionRange(keep, keep); }
  paintTitleGate();
}
/* Switches and the top navigation: the dark pill (or the green underline) glides to the new choice and
   bounces as it lands. Both edges are springs; the first and last options bounce off the end of the switch.
   White text is a copy of the labels clipped to the pill, so letters turn white only where the pill covers them. */
document.documentElement.classList.add("flon");
const FL = { last: new Map(), live: new Set(), raf: 0, t: 0, zeta: .49, k: 260, rm: matchMedia("(prefers-reduced-motion: reduce)").matches, snap: false };
function flBox(host, el) { const r = host.getBoundingClientRect(), q = el.getBoundingClientRect(); return { l: q.left - r.left - host.clientLeft + host.scrollLeft, r: q.right - r.left - host.clientLeft + host.scrollLeft, t: q.top - r.top - host.clientTop, h: q.height }; }
function fluid() {
  const hosts = [...document.querySelectorAll(".seg:not(.flov), #nav, .apps:not(.flov)")];
  hosts.forEach((host, i) => {
    if (!host.offsetParent) return;
    const nav = host.id === "nav", on = nav ? host.querySelector("a.on .nl") : host.querySelector(":scope > button.on, :scope > a.on");
    if (!on) return;
    const key = (host.classList.contains("apps") ? "apps" : view()) + "|" + (host.id || host.className.replace(/\bfl\b/g, "").trim()) + "|" + [...host.children].filter(c => c.matches("button, a")).map(c => c.textContent.replace(/[\d\s]+/g, "")).join(",");
    const tgt = flBox(host, on);
    let it = host._fl;
    if (!it) {
      const pill = document.createElement("span"); pill.className = nav ? "flp flbar" : "flp"; pill.setAttribute("aria-hidden", "true");
      host.prepend(pill); host.classList.add("fl");
      const ov = nav ? null : flOverlay(host);
      const prev = !FL.snap && !FL.rm ? FL.last.get(key) : null;
      it = host._fl = { host, nav, pill, ov, key, L: { x: prev ? prev.l : tgt.l, v: 0 }, R: { x: prev ? prev.r : tgt.r, v: 0 }, tl: tgt.l, tr: tgt.r, top: tgt.t, h: tgt.h };
    } else {
      /* the same switch was redrawn inside: put the pill back where it was and copy the new labels */
      if (!host.contains(it.pill)) { host.prepend(it.pill); host.classList.add("fl"); if (!nav) { if (it.ov) it.ov.remove(); it.ov = flOverlay(host); } }
      it.tl = tgt.l; it.tr = tgt.r; it.top = tgt.t; it.h = tgt.h;
    }
    flDraw(it);
    if (Math.abs(it.L.x - it.tl) > .5 || Math.abs(it.R.x - it.tr) > .5) { FL.live.add(it); flKick(); } else FL.last.set(key, { l: it.tl, r: it.tr });
  });
  FL.snap = false;
}
function flOverlay(host) {
  const ov = host.cloneNode(true); ov.classList.add("flov"); ov.classList.remove("fl"); ov.removeAttribute("id"); ov.setAttribute("aria-hidden", "true"); ov.inert = true;
  ov.querySelectorAll("[id]").forEach(x => x.removeAttribute("id")); ov.querySelectorAll(".flp, .flov").forEach(x => x.remove());
  ov.style.cssText = `position:absolute;left:${-host.clientLeft}px;top:${-host.clientTop}px;width:${host.offsetWidth}px;height:${host.offsetHeight}px;margin:0;pointer-events:none;z-index:2;overflow:hidden`;
  host.appendChild(ov); ov.scrollLeft = host.scrollLeft; return ov;
}
function flDraw(it) {
  const L = Math.min(it.L.x, it.R.x - 6), R = it.R.x, p = it.pill;
  if (it.nav) { p.style.left = L + "px"; p.style.width = Math.max(6, R - L) + "px"; return; }
  p.style.left = L + "px"; p.style.width = Math.max(8, R - L) + "px"; p.style.top = it.top + "px"; p.style.height = it.h + "px";
  if (it.ov) { const W = it.host.offsetWidth, H = it.host.offsetHeight, cl = it.host.clientLeft, ct = it.host.clientTop, sl = it.host.scrollLeft;
    it.ov.style.clipPath = `inset(${it.top + ct}px ${Math.max(0, W - (R + cl - sl))}px ${Math.max(0, H - (it.top + ct + it.h))}px ${L + cl - sl}px round 10px)`; }
}
function flWall(it) {
  const pad = it.nav ? 0 : 3, max = (it.nav ? it.host.scrollWidth : it.host.scrollWidth) - pad;
  if (it.R.x > max) { const o = it.R.x - max; it.R.x -= o; it.L.x -= o; if (it.R.v > 0) { it.R.v = -it.R.v * .45; it.L.v = -Math.abs(it.L.v) * .45; } }
  if (it.L.x < pad) { const o = pad - it.L.x; it.L.x += o; it.R.x += o; if (it.L.v < 0) { it.L.v = -it.L.v * .45; it.R.v = Math.abs(it.R.v) * .45; } }
}
function flFrame(now) {
  const dt = Math.min(.032, (now - FL.t) / 1000 || .016); FL.t = now;
  const c = 2 * FL.zeta * Math.sqrt(FL.k);
  for (const it of [...FL.live]) {
    if (!it.host.isConnected) { FL.live.delete(it); continue; }
    for (let s = 0; s < 4; s++) { for (const [e, to] of [[it.L, it.tl], [it.R, it.tr]]) { e.v += (FL.k * (to - e.x) - c * e.v) * dt / 4; e.x += e.v * dt / 4; } flWall(it); }
    const done = Math.abs(it.L.x - it.tl) < .3 && Math.abs(it.R.x - it.tr) < .3 && Math.abs(it.L.v) < 2 && Math.abs(it.R.v) < 2;
    if (done) { it.L.x = it.tl; it.R.x = it.tr; FL.live.delete(it); }
    FL.last.set(it.key, { l: it.L.x, r: it.R.x });
    flDraw(it);
  }
  FL.raf = FL.live.size ? requestAnimationFrame(flFrame) : 0;
}
function flKick() { if (!FL.raf) { FL.t = performance.now(); FL.raf = requestAnimationFrame(flFrame); } }
function flSnap() { FL.snap = true; document.querySelectorAll(".seg:not(.flov), #nav, .apps:not(.flov)").forEach(h => { if (h._fl) { h._fl.pill.remove(); h._fl.ov && h._fl.ov.remove(); h.classList.remove("fl"); h._fl = null; } }); FL.live.clear(); fluid(); }
let flQ = 0; new MutationObserver(R => { if (R.every(r => r.target.closest && r.target.closest(".pd-wrap, .pd-kpis, .pd-dsum"))) return; if (!flQ) flQ = requestAnimationFrame(() => { flQ = 0; fluid(); }); }).observe(document.body, { childList: true, subtree: true });
document.addEventListener("click", () => setTimeout(fluid, 0), true);
addEventListener("resize", () => { clearTimeout(flSnap.t); flSnap.t = setTimeout(flSnap, 120); });
if (document.fonts) document.fonts.ready.then(flSnap);

/* Keep the clock, greeting and time-based countdowns current. */
setInterval(() => { if (!me || document.hidden) return; if (view() === "today") { $("#ptitle").textContent = greeting(); const c = heroClock(); if ($("#hclock")) { $("#hclock").textContent = c.t; $("#hdate").textContent = c.d; } } }, 10000);
let lastMin = -1; setInterval(() => { const m = nowMin(); if (m === lastMin || !me || document.hidden) return; lastMin = m; const busy = document.body.classList.contains("p-open") || $("#modal").classList.contains("open") || (document.activeElement && document.activeElement.matches && document.activeElement.matches("#page input, #page textarea, #page select")); if (!busy && tasks.some(t => isOpen(t) && t.due_time && left(t) === 0)) render(); }, 15000);
const greeting = () => { const h = new Date().getHours(), n = (me.full_name || "").split(" ")[0]; return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}${n ? ", " + n : ""}`; };
function showLogin() {
  $("#app").hidden = true; $("#login").hidden = false; setTimeout(paintInstall, 0); if ($("#pvbar")) $("#pvbar").hidden = true;
  const fg = lmode === "forgot", rc = lmode === "recover", su = signup && !lmode;
  $("#lname-wrap").hidden = !su; $("#lname").required = su;
  if (su && signupTitles === null && api.titleNames && !showLogin.tAsked) { showLogin.tAsked = 1; api.titleNames().then(r => { signupTitles = r || false; if ($("#app").hidden) showLogin(); }).catch(() => { signupTitles = false; }); }
  const tOn = su && !!signupTitles; $("#ltitle-wrap").hidden = !tOn;
  if (tOn && !$("#ljtitle")) { $("#ltitle-box").innerHTML = titleField("ljtitle", "ljtitles", signupTitles.titles || [], signupTitles.allow_new !== false, ""); $("#ltitle-hint").textContent = signupTitles.allow_new !== false ? "Pick from the list or type yours. It decides which features you see." : "Pick from the list. Ask your admin if yours is missing."; }
  if ($("#ljtitle")) $("#ljtitle").required = tOn;
  $("#lemail-wrap").hidden = rc; $("#lemail").required = !rc;
  $("#lpass-wrap").hidden = fg; $("#lpass").required = !fg;
  $("#lpass2-wrap").hidden = !rc; $("#lpass2").required = rc;
  $("#lpass-lbl").textContent = rc ? "New password" : "Password";
  $("#ltitle").textContent = rc ? "Set a new password" : fg ? "Reset your password" : su ? "Create your account" : "Dynolt Tracker";
  $("#lintro").textContent = rc ? "Choose a new password of at least 8 characters." : fg ? "Enter your account email. We will send you a link to set a new password." : su ? "You get your own private team tracker. Nobody else can see your tasks." : "Sign in to your private team tracker.";
  $("#lbtn").textContent = rc ? "Save new password" : fg ? "Send reset link" : su ? "Create account" : "Sign in";
  $("#lswitch").textContent = lmode ? "Back to sign in" : su ? "I already have an account" : "New here? Create an account";
  $("#lforgot").hidden = !!lmode || su;
  $("#lswitch").hidden = !lmode && !su && rules && rules.allow_signup === false;
  if (showLogin.unames === undefined && api && api.loginEmail) { showLogin.unames = null; api.loginEmail("__probe__").then(() => { showLogin.unames = true; if ($("#app").hidden) showLogin(); }).catch(() => { showLogin.unames = false; if ($("#app").hidden) showLogin(); }); }
  const un = showLogin.unames === true;
  $("#lemail-lbl").textContent = su ? "Company email" : un ? "Email or username" : "Email";
  $("#lemail").type = su ? "email" : "text";
  $("#lemail").placeholder = su || !un ? `name@${(rules && rules.domain) || "dynolt.com"}` : `name@${(rules && rules.domain) || "dynolt.com"} or username`;
  if (!rules && api && api.signupRules && !showLogin.asked) { showLogin.asked = 1; api.signupRules().then(r => { rules = r; if (r && $("#app").hidden) showLogin(); }).catch(() => {}); }
  $("#lpass").autocomplete = rc || su ? "new-password" : "current-password";
  paintMode();
}
function scopeBar() {
  if (!canAssign()) return "";
  if (!tasks.some(forMe)) { scope = "mine"; return ""; }
  const c = k => tasks.filter(t => k === "shared" ? forMe(t) : mine(t)).filter(needsAction).length;
  return `<div class="seg" style="margin-bottom:14px">${[["mine", "My tracker"], ["shared", "Assigned to me"]].map(([k, l]) => `<button class="${scope === k ? "on" : ""}" data-scope="${k}">${l}<span>${c(k)}</span></button>`).join("")}</div>`;
}

/* =========================================================== notifications */
/* The bell list lives at page level so it shows on phones too, where the desktop header is hidden. */
document.body.appendChild($("#pop"));
const lastSeen = () => ls.get("tt-seen-" + me.id) || "1970-01-01";
const byOther = a => a.author_id ? a.author_id !== me.id : !!a.author_name && a.author_name !== me.full_name;
const newOthers = () => activity.filter(a => byOther(a) && a.created_at > lastSeen() && tById(a.task_id));
function bellPop() {
  const TO = partOn("tasks"), T = TO ? tasks.filter(mine) : [], od = T.filter(t => flag(t) === "Overdue"), td = T.filter(dueToday), aw = T.filter(awaiting), bl = T.filter(blockedT), no = TO ? newOthers() : [];
  const row = (icon, txt, sub, attrs) => `<a href="#tasks" ${attrs}>${ic(icon)}<span><b>${txt}</b><br><span class="sub">${sub}</span></span></a>`;
  let h = `<div class="pop">`;
  if (od.length) h += row("flag", pl(od.length, "task") + " overdue", "Oldest: " + esc(od.sort((a, b) => left(a) - left(b))[0].title), 'data-pf="Overdue"');
  if (td.length) h += row("cal", pl(td.length, "task") + " due today", esc(td.map(t => t.title + (t.due_time ? " (" + hm(t.due_time) + ")" : "")).slice(0, 2).join(", ")), 'data-pf="today"');
  const dr = T.filter(dropReq); if (dr.length) h += row("flag", pl(dr.length, "drop request") + " to confirm", esc(dr.map(t => "#" + t.no + " " + t.title).slice(0, 2).join(", ")), 'data-pf="dropreq"');
  const fq = TO ? frToDecide() : []; if (fq.length) h += `<h4>Forward requests to approve</h4>` + fq.slice(0, 6).map(r => { const t = tById(r.task_id); return `<a href="#tasks" data-open="${t.id}">${ic("up")}<span><b>#${t.no} ${esc(t.title)}</b><br><span class="sub">${esc(r.by_name || "Someone")} asks to pass it to ${esc(r.to_name)} · ${ago(r.created_at)}</span></span></a>`; }).join("");
  if (aw.length) h += row("check", pl(aw.length, "task") + " awaiting your validation", "Check the work, then press Validate & close", 'data-pf="Awaiting validation"');
  if (bl.length) h += row("lock", pl(bl.length, "task") + " blocked", "Waiting for another task to finish", 'data-pf="blocked"');
  if (no.length) h += `<h4>New from others</h4>` + no.slice(0, 6).map(a => { const t = tById(a.task_id); return `<a href="#today" data-open="${t.id}">${av(a.author_name, 1)}<span><b>#${t.no} ${esc(t.title)}</b><br><span class="sub">${esc(a.author_name)}: ${esc(a.body)} · ${ago(a.created_at)}</span></span></a>`; }).join("");
  const ns = TO ? noteSugg() : []; if (ns.length) h += `<h4>New colleagues</h4><div class="sglist pops">${ns.slice(0, 6).map(a => sgRow(a, true)).join("")}</div>${ns.length > 6 ? `<a href="#team" data-gocol="1"><span class="sub">See all ${ns.length} under Colleagues</span></a>` : ""}`;
  let pdb = ""; try { pdb = window.PD && PD.bell ? PD.bell() : ""; } catch (e) { console.error(e); } h += pdb;
  if (!od.length && !td.length && !aw.length && !bl.length && !no.length && !ns.length && !fq.length && !pdb) h += `<div class="empty">All clear. Nothing needs you right now.</div>`;
  return h + `</div>`;
}
function toggleBell(btn) {
  const host = $("#pop"), open = host.innerHTML !== "";
  try { host.innerHTML = open ? "" : bellPop(); } catch (e) { host.innerHTML = `<div class="pop"><div class="empty">Could not load notifications. Refresh the page.</div></div>`; console.error(e); }
  if (!open) { ls.set("tt-seen-" + me.id, new Date().toISOString()); try { if (window.PD && PD.bellSeen) PD.bellSeen(); } catch (e) {} setTimeout(renderShell, 50); }
}

/* =========================================================== popup alerts */
/* After every refresh (live updates, the one-minute check, coming back to the tab) look for:
   tasks that just went overdue, and tasks, checklist items or subtasks newly given to you.
   Each thing pops up once per device. The first run after installing this only marks what is
   already assigned, so nobody gets a flood. With permission, the same alert also shows as a
   phone or desktop notification while the tracker is in the background. */
const alertKey = () => "tt-alerts-" + me.id;
const popsOn = () => ls.get("tt-pops") !== "off" && allow("notifications");
function alertCandidates() {
  if (!partOn("tasks")) return { fr: [], frd: [], od: [], asg: [], its: [] };
  const od = tasks.filter(t => isOpen(t) && flag(t) === "Overdue" && (mine(t) || isAssignee(t)));
  const asg = tasks.filter(t => !mine(t) && isOpen(t) && isAssignee(t));
  const its = []; tasks.filter(t => !mine(t) && isOpen(t)).forEach(t => cl(t).forEach(x => { if (!x.done && myItem(t, x)) its.push({ t, x }); }));
  const fr = frToDecide().map(r => ({ r, t: tById(r.task_id), k: `fr:${r.id}` }));
  const frd = fwdReqs.filter(r => r.requested_by === me.id && (r.status === "approved" || r.status === "declined") && tById(r.task_id)).map(r => ({ r, t: tById(r.task_id), k: `frd:${r.id}` }));
  return { fr, frd, od: od.map(t => ({ t, k: `od:${t.id}:${t.due_date}${t.due_time || ""}` })), asg: asg.map(t => ({ t, k: `as:${t.id}` })), its: its.map(o => ({ ...o, k: `it:${o.t.id}:${nmKey(o.x.text)}` })) };
}
function checkAlerts() {
  if (!me || preview || (ADMIN_ONLY && me.is_admin) || !tasks) return;
  let st; try { st = JSON.parse(ls.get(alertKey()) || "null"); } catch (e) { st = null; }
  const first = !st, seen = new Set(st ? st.seen : []), C = alertCandidates();
  const fresh = k => !seen.has(k);
  const nOd = C.od.filter(o => fresh(o.k)), nAs = first ? [] : C.asg.filter(o => fresh(o.k)), nIt = first ? [] : C.its.filter(o => fresh(o.k));
  const nFr = first ? [] : C.fr.filter(o => fresh(o.k)), nFd = first ? [] : C.frd.filter(o => fresh(o.k));
  [...C.od, ...C.asg, ...C.its, ...C.fr, ...C.frd].forEach(o => seen.add(o.k));
  ls.set(alertKey(), JSON.stringify({ seen: [...seen].slice(-800) }));
  try { if (window.PD && PD.pops) PD.pops(popsOn() ? showAlert : null); } catch (e) { console.error(e); }
  if (!popsOn()) return;
  const giver = t => { const o = sugg.find(x => x.id === t.owner_id); return o ? o.full_name || o.email : ""; };
  if (nAs.length === 1) { const t = nAs[0].t; showAlert("new", "New task for you", `#${t.no} ${t.title}${giver(t) ? " · from " + giver(t) : ""}${t.due_date ? " · due " + fmt(t.due_date) : ""}`, { open: t.id }); }
  else if (nAs.length > 1) showAlert("new", `${pl(nAs.length, "new task")} for you`, nAs.slice(0, 3).map(o => o.t.title).join(", ") + (nAs.length > 3 ? "..." : ""), { scope: "shared" });
  if (nIt.length === 1) { const { t, x } = nIt[0]; showAlert("new", "New checklist item for you", `${x.text} · in ${t.title}${x.due ? " · due " + fmt(x.due) : ""}`, { open: t.id }); }
  else if (nIt.length > 1) showAlert("new", `${pl(nIt.length, "new checklist item")} for you`, nIt.slice(0, 3).map(o => o.x.text).join(", ") + (nIt.length > 3 ? "..." : ""), { scope: "shared" });
  nFr.slice(0, 3).forEach(({ r, t }) => showAlert("new", "Forward request", `${r.by_name || "Someone"} asks to pass #${t.no} ${t.title} to ${r.to_name}`, { open: t.id }));
  nFd.slice(0, 3).forEach(({ r, t }) => showAlert(r.status === "approved" ? "new" : "od", r.status === "approved" ? "Forward approved" : "Forward declined", `#${t.no} ${t.title} · ${r.to_name}${r.reason ? " · " + r.reason : ""}`, { open: t.id }));
  if (nOd.length === 1) { const t = nOd[0].t; showAlert("od", "Task overdue", `#${t.no} ${t.title} · ${cdText(t) || "past its due date"}`, { open: t.id }); }
  else if (nOd.length > 1) showAlert("od", `${pl(nOd.length, "task")} overdue`, nOd.slice(0, 3).map(o => o.t.title).join(", ") + (nOd.length > 3 ? "..." : ""), { flag: "Overdue" });
}
let alertN = 0;
function showAlert(kind, title, body, go) {
  const box = $("#alerts"), id = "al" + (++alertN);
  const act = go.pd ? `data-alpd="${esc(go.pd)}"` : go.open ? `data-alopen="${go.open}"` : go.scope ? `data-alscope="${go.scope}"` : `data-alflag="${go.flag}"`;
  box.insertAdjacentHTML("afterbegin", `<div class="alert ${kind}" id="${id}" role="status"><span class="ai">${ic(go.pd ? "factory" : kind === "od" ? "flag" : "bell")}</span><span class="grow"><b>${esc(title)}</b><span>${esc(body)}</span></span><span class="aa"><button class="btn sm pri" ${act} data-alid="${id}">${go.open || go.pd ? "Open" : "View"}</button><button class="btn icon ghost sm" data-alx="${id}" aria-label="Dismiss">${ic("x")}</button></span></div>`);
  [...box.children].slice(4).forEach(x => x.remove());
  const el = $("#" + id); let t = setTimeout(() => el && el.remove(), 15000);
  el.addEventListener("mouseenter", () => clearTimeout(t)); el.addEventListener("mouseleave", () => { t = setTimeout(() => el.remove(), 6000); });
  sysNotify(title, body, go.open || null, go.pd ? "production" : "");
}
async function sysNotify(title, body, taskId, hash) {
  if (!("Notification" in window) || Notification.permission !== "granted" || ls.get("tt-sys") === "off" || (!document.hidden && document.hasFocus())) return;
  const opts = { body, icon: "icon-192.png", badge: "icon-192.png", tag: "tt-" + (taskId || title), data: { id: taskId, url: location.pathname + (taskId ? "?open=" + taskId : "") + (hash ? "#" + hash : "") } };
  try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) return r.showNotification(title, opts); new Notification(title, opts); } catch (e) {}
}
document.body.insertAdjacentHTML("beforeend", `<div id="alerts" aria-live="polite"></div>`);
setInterval(() => { if (me) checkAlerts(); }, 30000);
/* Spelling and grammar: the browser checks every text box you type in. */
document.addEventListener("focusin", e => { const el = e.target; if (el.matches && el.matches("textarea, input[type=text], input:not([type])")) el.spellcheck = true; });
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.tt === "open" && me) openTask(+e.data.id); });

/* =========================================================== Today */
/* Five-block progress bar: how far a task has got, coloured by how urgent it is. */
function chargeBar(t) {
  const k = segKind(t), c = cl(t), r = c.length ? c.filter(x => x.done).length / c.length : 0;
  const n = t.status === "Completed" ? 5 : t.status === "On Hold" ? 2 : t.status === "In Progress" ? 2 + Math.round(r * 2) : 1;
  return `<span class="chgb ${k}" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => `<i${i < n ? ' class="on"' : ""}></i>`).join("")}</span>`;
}
function duePill(t) {
  const f = flag(t), k = segKind(t), d = left(t);
  const txt = f === "Awaiting validation" ? "Waiting for you" : f === "No due date" ? "No due date" : d < 0 ? `${pl(-d, "day")} late` : d === 0 ? (t.due_time ? "Today, " + hm(t.due_time) : "Due today") : d === 1 ? "Tomorrow" : `In ${d} days`;
  return `<span class="dpill ${k}">${txt}</span>`;
}
/* ---------- quick add: "Hemanth check bay 4 earth fault Monday 5pm #Service urgent" ---------- */
let qaFiles = [];
function parseQuick(raw) {
  let s = " " + String(raw || "").replace(/\s+/g, " ").trim() + " ";
  const out = { title: "", person_id: null, due_date: null, due_time: null, category: null, urgent: false };
  s = s.replace(/#([\w&/.-]+)/g, (m, c) => { out.category = allCats().find(x => x.toLowerCase() === c.toLowerCase()) || c; return " "; });
  s = s.replace(/ (urgent|asap|high priority) /gi, () => { out.urgent = true; return " "; });
  s = s.replace(/ (?:at |by )?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm) /i, (m, h, mi, ap) => { out.due_time = String(+h % 12 + (ap.toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0") + ":" + (mi || "00"); return " "; });
  if (!out.due_time) s = s.replace(/ (?:at |by )([01]?\d|2[0-3]):([0-5]\d) /, (m, h, mi) => { out.due_time = String(+h).padStart(2, "0") + ":" + mi; return " "; });
  const T0 = TODAY(), wd = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], mon = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const tries = [
    [/ (?:by |on |due )?(today|tonight) /i, () => T0],
    [/ (?:by |on |due )?(?:tomorrow|tmrw|tmr) /i, () => addDays(T0, 1)],
    [/ (?:by |on |due )?day after tomorrow /i, () => addDays(T0, 2)],
    [/ (?:by |on |due )?next week /i, () => addDays(T0, 7)],
    [/ in (\d{1,3}) days? /i, m => addDays(T0, +m[1])],
    [/ (?:by |on |due )?(?:next )?(sun|mon|tue|wed|thu|fri|sat)[a-z]* /i, m => { const want = wd.indexOf(m[1].toLowerCase()), now = new Date(T0 + "T12:00:00").getDay(); let n = (want - now + 7) % 7; if (n === 0) n = 7; return addDays(T0, n); }],
    [/ (?:by |on |due )?(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* /i, m => { const y = +T0.slice(0, 4), mm = mon.indexOf(m[2].toLowerCase()) + 1; let d = `${y}-${String(mm).padStart(2, "0")}-${String(+m[1]).padStart(2, "0")}`; if (d < T0) d = `${y + 1}` + d.slice(4); return d; }],
    [/ (?:by |on |due )?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))? /, m => { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +T0.slice(0, 4); let d = `${y}-${String(+m[2]).padStart(2, "0")}-${String(+m[1]).padStart(2, "0")}`; if (!m[3] && d < T0) d = `${y + 1}` + d.slice(4); return d; }]
  ];
  for (const [re, fn] of tries) { const m = s.match(re); if (m) { const v = fn(m); if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + "T12:00:00"))) { out.due_date = v; s = s.replace(re, " "); } break; } }
  if (out.due_time && !out.due_date) out.due_date = T0;
  if (canAssign()) {
    let best = null;
    for (const p of team()) for (const nm of [p.name, p.name.split(" ")[0]]) {
      if (!nm || nm.length < 2) continue;
      const re = new RegExp(" (?:for |to |ask )?" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:'s)? ", "i");
      if (re.test(s) && (!best || nm.length > best.nm.length)) best = { p, nm, re };
    }
    if (best) { out.person_id = best.p.id; s = s.replace(best.re, " "); }
  }
  let title = s.replace(/\s+/g, " ").trim().replace(/^(to|for|and|please)\s+/i, "").replace(/[,;:\-]+$/, "").trim();
  out.title = title ? title[0].toUpperCase() + title.slice(1) : "";
  return out;
}
function quickAdd() {
  if (!allow("create_tasks")) return "";
  return `<form class="qa" id="qa" aria-label="Quick add" autocomplete="off">
    ${ic("plus")}
    <input type="text" id="qa-in" spellcheck="true" aria-label="New task" placeholder="${canAssign() ? "Add a task: who, what, when. Try “Hemanth check bay 4 earth fault Monday 5pm”" : "Add a task: what and when. Try “Send FAT report Friday 5pm”"}">
    <input type="file" id="qa-file" multiple hidden>
    ${allow("attachments") ? `<button type="button" class="btn icon" data-act="qafile" aria-label="Attach files" title="Attach files">${CLIP}</button>` : ""}
    <button type="button" class="qa-more" data-act="qamore">More options</button>
    <button type="submit" class="btn brand">Add</button>
  </form><div class="qa-chips" id="qa-chips"></div>`;
}
const CLIP = `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.5 12.6 21a5.5 5.5 0 0 1-7.8-7.8l8.9-8.9a3.7 3.7 0 0 1 5.2 5.2l-8.9 8.9a1.8 1.8 0 0 1-2.6-2.6L15.5 8.6"/></svg>`;
function paintQa() {
  const box = $("#qa-chips"), inp = $("#qa-in"); if (!box || !inp) return;
  const q = parseQuick(inp.value), c = [];
  if (inp.value.trim()) {
    if (q.person_id) c.push(`<span>${esc(pName(q.person_id))}</span>`);
    if (q.due_date) c.push(`<span>${esc(fmt(q.due_date))}${q.due_time ? ", " + esc(hm(q.due_time)) : ""}</span>`);
    if (q.category) c.push(`<span>${esc(q.category)}</span>`);
    if (q.urgent) c.push(`<span>Urgent</span>`);
  }
  qaFiles.forEach((f, i) => c.push(`<span class="f">${esc(f.name)}<button type="button" data-qarm="${i}" aria-label="Remove ${esc(f.name)}">×</button></span>`));
  box.innerHTML = c.join("");
}
async function qaCreate() {
  const inp = $("#qa-in"), raw = inp.value.trim();
  if (!raw) { inp.focus(); return; }
  const q = parseQuick(raw);
  if (!q.title) { toast("Write what needs to be done"); return; }
  const btn = $('#qa [type="submit"]'); btn.disabled = true;
  try {
    const row = { title: q.title, category: q.category || null, priority: q.urgent ? "HIGH" : null, status: "Not Started", due_date: q.due_date, due_time: q.due_date && q.due_time ? q.due_time : null, waiting_on: null, person_id: q.person_id, owner_id: me.id, recurrence: null, blocked_by: null, checklist: [], assignee_can_see: true, assignee_can: DEF_CAN };
    const sight = await ensureSight({ person_id: q.person_id, co_people: [], assignee_can_see: true });
    const n = await api.insertTask(row);
    let fail = 0; for (const f of qaFiles) { try { await api.upload(me.id, n.id, f); } catch (e) { fail++; } }
    const nf = qaFiles.length - fail; qaFiles = []; inp.value = ""; paintQa();
    await reload();
    toast(`#${n.no} added${q.person_id ? " for " + pName(q.person_id) : ""}${nf ? ` with ${pl(nf, "file")}` : ""}.${fail ? ` ${pl(fail, "file")} did not upload; attach ${fail > 1 ? "them" : "it"} from the task.` : ""}${sight}`);
  } catch (e) { toast(errMsg(e)); }
  finally { btn.disabled = false; }
}
document.addEventListener("submit", e => { if (e.target.id === "qa") { e.preventDefault(); qaCreate(); } });
document.addEventListener("input", e => { if (e.target.id === "qa-in") paintQa(); });
document.addEventListener("change", e => {
  if (e.target.id !== "qa-file") return;
  for (const f of e.target.files) { if (f.size > MAX_MB * 1048576) toast(`${f.name} is over ${MAX_MB} MB`); else qaFiles.push(f); }
  e.target.value = ""; paintQa();
});
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-qarm]"); if (b) { qaFiles.splice(+b.dataset.qarm, 1); paintQa(); } });

function viewToday() {
  const T = tasks.filter(inScope), O = T.filter(isOpen);
  let h = scopeBar();
  if (!tasks.length) return h + quickAdd() + `<div class="card" style="margin-top:20px"><h2>Welcome. This tracker is private to you.</h2><p class="sub" style="margin:0 0 12px">Your team members do not need a login and cannot see it.</p><div class="row"><a class="btn pri" href="#team">${ic("team")} Add your team</a><button class="btn" data-act="new">${ic("plus")} Create the first task</button><button class="btn" data-goto="settings#data">${ic("xls")} Import from Excel</button></div></div>`;
  const late = T.filter(t => flag(t) === "Overdue"), aw = T.filter(t => awaiting(t) && mine(t)), drops = T.filter(t => dropReq(t) && mine(t)), frs = frToDecide();
  const waitN = aw.length + drops.length + frs.length, week = O.filter(t => { const d = left(t); return d !== null && d >= 0 && d <= 7; }).length;
  const k = [["Late", late.length, "od", { flag: "Overdue" }], ["Waiting on you", waitN, "aw", { flag: "Awaiting validation" }], ["Due in 7 days", week, "soon", { flag: "Due soon" }], ["Open", O.length, "", { view: "open" }]];
  viewToday.k = k;
  const n2w = n => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] || String(n);
  const head = late.length && waitN ? `${n2w(late.length)} ${late.length === 1 ? "task is" : "tasks are"} late and ${n2w(waitN).toLowerCase()} ${waitN === 1 ? "is" : "are"} waiting on you.`
    : late.length ? `${n2w(late.length)} ${late.length === 1 ? "task is" : "tasks are"} late. Start there.` : waitN ? `Nothing is late. ${n2w(waitN)} ${waitN === 1 ? "thing is" : "things are"} waiting on you.`
    : week ? `Nothing is late. ${n2w(week)} due in the next 7 days.` : O.length ? "All clear. Everything open is on track." : "All clear. Nothing open.";
  const kc = { od: "var(--od)", aw: "var(--aw)", soon: "var(--soon)" };
  h += `<section class="tz-head"><h2>${esc(head)}</h2><div class="tz-stats">${k.map((x, i) => `<button data-act="kpi" data-i="${i}"><b style="color:${x[1] && kc[x[2]] ? kc[x[2]] : "var(--ink)"}">${x[1]}</b><span>${x[0]}</span></button>`).join("")}</div></section>`;
  h += quickAdd();
  /* up next: the five most urgent open tasks, in order */
  const next = T.filter(needsAction).sort((x, y) => urgency(x) - urgency(y)).slice(0, 5);
  const who = t => mine(t) ? (t.person_id ? pName(t.person_id) : canAssign() ? "Unassigned" : me.full_name) : "From " + frOwnerName(t);
  h += `<div class="tz-grid"><div class="tz-main"><section aria-labelledby="h-next"><div class="tz-sh"><h3 id="h-next">Up next, in order</h3><a href="#tasks">All ${O.length} open ${O.length === 1 ? "task" : "tasks"}</a></div>`;
  h += next.length ? `<ol class="tz-next">${next.map((t, i) => `<li><a href="#today" data-open="${t.id}"><span class="rk">${i + 1}</span><span style="min-width:0"><span class="tt">${esc(t.title)}</span><span class="mt">${av(who(t).replace(/^From /, ""), 1)}${esc(who(t))}${t.category ? " · " + esc(t.category) : ""} · #${t.no}</span></span><span class="cb">${chargeBar(t)}<span class="st">${esc(t.status === "Completed" ? "Done" : t.status || "")}</span></span>${duePill(t)}</a></li>`).join("")}</ol>`
    : `<div class="tz-card sub">Nothing open. Add a task above.</div>`;
  h += `</section>`;
  /* this week: Monday to Sunday with what is due each day */
  const t0 = TODAY(), dow = (new Date(t0 + "T12:00:00").getDay() + 6) % 7, mon = addDays(t0, -dow), DN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  h += `<section aria-labelledby="h-week"><div class="tz-sh"><h3 id="h-week">This week</h3><a href="#calendar">Calendar</a></div><div class="tz-week">${DN.map((dn, i) => { const day = addDays(mon, i), its = T.filter(t => needsAction(t) && t.due_date === day);
    return `<div class="tz-day${day === t0 ? " today" : ""}"><div class="dh">${dn}<b>${+day.slice(8)}</b></div>${its.slice(0, 3).map(t => `<a href="#today" data-open="${t.id}" class="${segKind(t)}" title="#${t.no} ${esc(t.title)}">#${t.no} ${esc(t.title)}</a>`).join("")}${its.length > 3 ? `<a href="#calendar" class="more">+${its.length - 3} more</a>` : ""}</div>`; }).join("")}</div></section></div>`;
  /* right: what is waiting on you, team load, latest */
  h += `<aside class="tz-side"><section class="tz-wait" aria-labelledby="h-wait"><h3 id="h-wait">Waiting on you</h3><p>${waitN ? "Nothing moves until you decide." : "Nothing is waiting for your decision."}</p>`;
  h += aw.slice(0, 3).map(t => `<div class="tz-wi"><div class="k">${esc(t.person_id ? pName(t.person_id) : "Someone")} marked done</div><a class="ti" href="#today" data-open="${t.id}">#${t.no} ${esc(t.title)}</a><div class="row2"><button class="go" data-val="${t.id}">Validate and close</button><button class="no" data-open="${t.id}">Open</button></div></div>`).join("");
  h += frs.slice(0, 3).map(r => { const t = tById(r.task_id); return `<div class="tz-wi"><div class="k">Forward request from ${esc(r.by_name || "someone")}</div><a class="ti" href="#today" data-open="${t.id}">#${t.no} ${esc(t.title)} → ${esc(r.to_name)}</a><div class="row2"><button class="go" data-fra="${r.id}">Approve</button><button class="no" data-frd="${r.id}">Decline</button></div></div>`; }).join("");
  h += drops.slice(0, 3).map(t => `<div class="tz-wi"><div class="k">Asked to drop${t.person_id ? " by " + esc(pName(t.person_id)) : ""}</div><a class="ti" href="#today" data-open="${t.id}">#${t.no} ${esc(t.title)}</a><div class="row2"><button class="go" data-open="${t.id}">Review</button></div></div>`).join("");
  if (waitN > 9) h += `<a href="#tasks" data-pf="Awaiting validation" style="display:block;margin-top:12px;color:inherit;opacity:.8">See all ${waitN}</a>`;
  h += `</section>`;
  const groups = {}; for (const t of T.filter(needsAction)) { const p = mine(t) ? (canAssign() ? String(t.person_id || 0) : "0") : "s" + t.owner_id; (groups[p] = groups[p] || []).push(t); }
  const giver = id => { const o = sugg.find(x => x.id === id); return o ? o.full_name || o.email : "Shared with me"; };
  const rows = Object.entries(groups).map(([p, G]) => ({ p, open: G.filter(isOpen).length, od: G.filter(t => flag(t) === "Overdue").length, av: G.filter(awaiting).length })).sort((a, b) => b.od - a.od || b.open - a.open);
  const lab = p => p[0] === "s" ? giver(p.slice(1)) : +p ? pName(+p) : canAssign() ? "Unassigned" : "Your own tasks", pf = p => p[0] === "s" ? -1 : p;
  const mx = Math.max(3, ...rows.map(r => r.open + r.av));
  h += `<section class="tz-card" aria-labelledby="h-load"><h3 id="h-load">${!canAssign() ? "Where your work comes from" : "Team load"}</h3>${rows.slice(0, 8).map(r => `<button class="tz-load" data-pf-person="${pf(r.p)}" title="${r.open} open, ${r.od} late, ${r.av} to validate"><span class="nm">${esc(lab(r.p))}</span><span class="bar"><i style="width:${r.od / mx * 100}%;background:var(--f-od)"></i><i style="width:${(r.open - r.od) / mx * 100}%;background:var(--ink)"></i><i style="width:${r.av / mx * 100}%;background:var(--f-aw)"></i></span><b>${r.open}</b></button>`).join("") || `<span class="sub">Nothing open.</span>`}</section>`;
  const ids = new Set(T.map(t => t.id)), A = activity.filter(a => ids.has(a.task_id)).slice(0, 6);
  h += `<section class="tz-card tz-feed" aria-labelledby="h-feed"><h3 id="h-feed">Latest</h3>${A.map(a => { const t = tById(a.task_id); return `<a href="#today" data-open="${t.id}">${av(a.author_name || "?", 1)}<span><span class="w"><b>${esc(a.author_name || "")}</b> <span>on #${t.no} · ${ago(a.created_at)}</span></span><span class="m">${esc(a.body)}</span></span></a>`; }).join("") || `<span class="sub">Updates from your team show here.</span>`}</section></aside></div>`;
  return h;
}

/* Today hero: a charger-style load bar with one block per open task, most urgent first. */
const segKind = t => flag(t) === "Overdue" ? "od" : awaiting(t) ? "aw" : flag(t) === "Due soon" ? "soon" : flag(t) === "On track" ? "ok" : "nd";
const SEG_ORDER = ["od", "soon", "aw", "ok", "nd"];
function heroClock() { const d = new Date(); return { t: hm(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")), d: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) }; }
function heroPanel(T, k) {
  const NA = T.filter(needsAction), cnt = Object.fromEntries(SEG_ORDER.map(x => [x, 0]));
  NA.forEach(t => cnt[segKind(t)]++);
  const N = NA.length, MAX = 48;
  let blocks = [];
  if (N <= MAX) SEG_ORDER.forEach(x => { for (let i = 0; i < cnt[x]; i++) blocks.push(x); });
  else {
    const raw = SEG_ORDER.map(x => ({ x, v: cnt[x] * MAX / N })), base = raw.map(r => ({ ...r, n: cnt[r.x] ? Math.max(1, Math.floor(r.v)) : 0 }));
    let left2 = MAX - base.reduce((a, r) => a + r.n, 0);
    [...base].sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v))).forEach(r => { if (left2 > 0 && cnt[r.x]) { r.n++; left2--; } });
    base.forEach(r => { for (let i = 0; i < r.n; i++) blocks.push(r.x); });
  }
  const parts = [cnt.od && `${cnt.od} overdue`, cnt.aw && `${cnt.aw} waiting for your validation`, cnt.soon && `${cnt.soon} due in the next ${SOON_DAYS} days`].filter(Boolean);
  const sum = !N ? "Nothing open. Add a task to get started." : parts.length ? parts.join(", ").replace(/, ([^,]*)$/, " and $1") + "." : "Everything open is on track.";
  const label = `${N} open: ${cnt.od} overdue, ${cnt.soon} due soon, ${cnt.aw} to validate, ${cnt.ok} on track, ${cnt.nd} without a due date`;
  const sw = { 1: "od", 2: "soon", 3: "aw" }, c = heroClock();
  return `<section class="hero">
    <div class="hl"><div class="hclock" id="hclock">${esc(c.t)}</div><div class="hdate" id="hdate">${esc(c.d)}</div><p class="hsum">${esc(sum)}</p></div>
    <div class="hr">
      <div class="chg${N ? "" : " empty"}" role="img" aria-label="${esc(label)}">${(N ? blocks : Array(24).fill("x")).map(x => `<i class="s-${x}"></i>`).join("")}</div>
      <p class="chgcap">${N ? `One block per open task, most urgent first.${N > MAX ? ` Scaled to ${MAX} blocks.` : ""} Green is on track, grey has no due date.` : "No open tasks."}</p>
      <div class="reads">${k.map((x, i) => `<button class="read ${x[2]}" data-act="kpi" data-i="${i}"><b>${x[1]}</b><span>${sw[i] ? `<i class="sw s-${sw[i]}"></i>` : ""}${esc(x[0])}</span></button>`).join("")}</div>
    </div></section>`;
}

/* =========================================================== Download app (installable web app) */
let installEvt = null;
const isStandalone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } };
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function paintInstall() { const hide = isStandalone(); $$("[data-act=install]").forEach(b => { b.hidden = hide; }); }
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; paintInstall(); });
window.addEventListener("appinstalled", () => { installEvt = null; paintInstall(); closeModal(); toast("App installed. Open Dynolt Tracker from your home screen or apps list."); });
if ("serviceWorker" in navigator && location.protocol === "https:") window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
async function installApp() {
  if (isStandalone()) return toast("You are already using the app");
  if (installEvt) { const e = installEvt; installEvt = null; e.prompt(); try { const r = await e.userChoice; if (r && r.outcome === "dismissed") toast("Not installed. You can install it any time from here."); } catch (err) {} paintInstall(); return; }
  const ios = isIOS(), android = /android/i.test(navigator.userAgent);
  const steps = ios ? `<ol class="isteps"><li>Open this site in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li><li>Scroll and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>`
    : android ? `<ol class="isteps"><li>Open this site in <b>Chrome</b>, <b>Edge</b> or <b>Samsung Internet</b>.</li><li>Tap the browser menu (three dots or lines).</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>, then confirm.</li></ol>`
    : `<ol class="isteps"><li>Open this site in <b>Microsoft Edge</b> or <b>Google Chrome</b>.</li><li>Click the install icon at the right end of the address bar (a small screen with an arrow), or open the menu (three dots) and choose <b>Apps</b> then <b>Install this site as an app</b>.</li><li>Click <b>Install</b>. Dynolt Tracker opens in its own window and appears in the Start menu.</li></ol>`;
  openModal("Download the app", `<div class="iapp"><img src="icon-192.png" alt="" width="64" height="64"><div><b>Dynolt Tracker</b><div class="sub">Opens in its own window, with its own icon, like any other app.</div></div></div>${steps}
    <p class="sub" style="margin:12px 0 0">The app always shows the latest version of the site. When the site is updated, the app updates on its own the next time it opens. No downloads from an app store.</p>`, `<button class="btn" data-act="mclose">Close</button>`);
}

/* =========================================================== Tasks */
function filtered(src) {
  const q = (F.q || "").toLowerCase();
  return (src || tasks.filter(inScope)).filter(t => {
    if (F.view === "open" && !needsAction(t)) return false;
    if (F.view === "closed" && needsAction(t)) return false;
    const fp = fv("person"); if (fp.length && !fp.includes(String(t.person_id || 0)) && !coP(t).some(id => fp.includes(String(id)))) return false;
    const ft = fv("team"); if (ft.length && !(t.person_id && pTeams(people.find(p => p.id === t.person_id) || {}).some(x => ft.includes(x)))) return false;
    const fc = fv("cat"); if (fc.length && !fc.includes(t.category || "(none)")) return false;
    const fs = fv("status"); if (fs.length && !fs.includes(t.status)) return false;
    if (F.urgent && !urgentT(t)) return false;
    const ff = fv("flag"); if (ff.length && !ff.some(f => flagIs(f, t))) return false;
    if (q && !`${t.no} ${t.title} ${t.latest_update || ""} ${t.waiting_on || ""} ${pName(t.person_id)} ${t.category || ""} ${cl(t).map(c => c.text).join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => { if (sort.k === "urgency") return urgency(a) - urgency(b) || a.no - b.no; const x = a[sort.k] ?? "", y = b[sort.k] ?? ""; if (x === y) return a.no - b.no; if (x === "") return 1; if (y === "") return -1; return (x < y ? -1 : 1) * sort.d; });
}
const opt = (arr, cur, all) => (all !== null ? `<option value="">${all}</option>` : "") + arr.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(l)}</option>`).join("");
const allCats = () => [...new Set([...cats.map(c => c.name), ...tasks.filter(mine).map(t => t.category).filter(Boolean)])].sort();
/* Latest update on the row, with the earlier ones one tap away. */
function updBlock(t) {
  const N = notesBy.get(t.id) || [];
  if (!N.length) return t.latest_update ? `<div class="upd">${esc(t.latest_update)}</div>` : "";
  const more = N.length - 1, open = openUpd.has(t.id);
  return `<div class="upd"><span class="ud">${esc(shortDate(N[0].created_at))}</span> ${esc(N[0].body)}</div>${more ? `<button type="button" class="updmore" data-upd="${t.id}">${open ? "Hide" : "Show"} ${pl(more, "earlier update")}</button>` : ""}${open ? `<div class="updlist">${N.slice(1).map(n => `<div><span class="ud">${esc(shortDate(n.created_at))}${n.author_name ? " · " + esc(n.author_name) : ""}</span>${esc(n.body)}</div>`).join("")}</div>` : ""}`;
}
const shortDate = s => { const d = new Date(s); return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? " " + String(d.getFullYear()).slice(2) : ""}`; };
function taskRow(t) {
  const ago2 = t.updated_on ? days(t.updated_on, TODAY()) : null, c = cl(t), cd = c.filter(x => x.done).length, b = blockedT(t);
  const cn = coNames(t);
  /* titles that cannot give tasks out: every task is theirs, so show their own name (who gave it shows on hover) */
  const selfWho = x => `<span class="who"${mine(x) ? "" : ` title="Given by ${esc(frOwnerName(x))}"`}>${av(me.full_name || me.email, 1)}${esc(me.full_name || me.email)}</span>`;
  const who = mine(t) ? (t.person_id ? `<span class="who">${av(pName(t.person_id), 1)}${esc(pName(t.person_id))}${cn.length ? ` <span class="coplus" title="Also working on it: ${esc(cn.join(", "))}">+${cn.length}</span>` : ""}</span>` : cn.length ? `<span class="who sub">With ${esc(cn.join(", "))}</span>` : canAssign() ? `<span class="who sub">Unassigned</span>` : selfWho(t)) : canAssign() ? `<span class="chip c-blue">Shared with you</span>` : selfWho(t);
  return `<div class="trow${needsAction(t) ? "" : " closed"}${flag(t) === "Overdue" ? " od" : ""}${selected.has(t.id) ? " sel" : ""}${openUpd.has(t.id) ? " xo" : ""}" data-u="${needsAction(t) ? segKind(t) : "done"}" data-id="${t.id}">
    <span class="ckc">${true ? `<input type="checkbox" data-sel="${t.id}" aria-label="Select task ${t.no}"${selected.has(t.id) ? " checked" : ""}>` : ""}</span>
    <span class="no">#${t.no}</span>
    <div class="mn"><div class="tt">${urgentT(t) ? `<span class="flag-urgent">${ic("flag")} Urgent</span> ` : ""}${esc(t.title)}</div>
      <div class="meta">${who}${t.parent_id && !tById(t.parent_id) && parentInfo.has(t.parent_id) ? `<span class="tag ptag" title="Part of ${esc(parentInfo.get(t.parent_id).title)}">&#8627; ${esc(parentInfo.get(t.parent_id).title)}</span>` : ""}${t.initiative_id && iById(t.initiative_id) ? iniChip(iById(t.initiative_id)) : ""}${t.category ? `<span class="tag">${esc(t.category)}</span>` : ""}${c.length ? `<button type="button" class="clchip${openCl.has(t.id) ? " on" : ""}" data-clrow="${t.id}" title="Show checklist">${ic("check")} ${cd}/${c.length}</button>` : ""}${dropReq(t) ? `<span class="chip c-over">Drop requested</span>` : ""}${(() => { const s = subInfo(t); return s ? `<span class="chip c-blue" title="Subtasks done">${ic("tasks")} ${s.done}/${s.total} subtasks</span>` : ""; })()}${mine(t) && cl(t).some(x => x.share || x.seen) ? `<span class="tag" title="Checklist items shared with: ${esc([...new Set(cl(t).filter(x => x.share).map(x => pName(x.person_id)))].join(", "))}">${ic("team")} shared items</span>` : ""}${t.parent_id && !parentInfo.has(t.parent_id) ? `<span class="sub" title="Subtask">&#8627; ${parentOf(t) ? "part of #" + parentOf(t).no + (parentOf(t).owner_id !== t.owner_id ? " (shared with you)" : "") : "part of another task"}</span>` : ""}${mine(t) && t.person_id && personOf(t) && personOf(t).shared ? (t.assignee_can_see === false ? `<span class="tag" title="Hidden from ${esc(pName(t.person_id))}">${ic("lock")} hidden</span>` : !canArr(t).length ? `<span class="tag">view only</span>` : !sameSet(canArr(t), DEF_CAN) ? `<span class="tag" title="${esc(pName(t.person_id))} may change: ${esc(rightsText(canArr(t)))}">custom rights</span>` : "") : ""}${!mine(t) && isMember(t) ? `<span class="chip c-blue">checklist item for you</span>` : !mine(t) && !canArr(t).length ? `<span class="tag">view only</span>` : ""}${t.recurrence ? `<span title="Repeats">${ic("repeat")} ${esc(REPEAT.find(r => r[0] === t.recurrence)[1])}</span>` : ""}${b ? `<span class="chip c-blue">${ic("lock")} Blocked by #${b.no}</span>` : ""}${t.waiting_on ? `<span>Waiting on: ${esc(t.waiting_on)}</span>` : ""}${missing(t) ? `<span class="miss" title="Fill these in so the task can be tracked">Missing: ${missingList(t).join(", ")}</span>` : ""}</div>
      ${openCl.has(t.id) && c.length ? `<div class="rowcl">${c.map((x, i) => `<label class="chk"><input type="checkbox" data-rcl="${t.id}:${i}"${x.done ? " checked" : ""}${can(t, "checklist") || myItem(t, x) ? "" : " disabled"}> <span${x.done ? ' class="dn"' : ""}>${esc(x.text)}</span>${itemWho(x) ? ` <span class="tag">${esc(itemWho(x))}</span>` : ""}</label>`).join("")}${can(t, "checklist") && cd < c.length ? `<button type="button" class="linkb" data-rclall="${t.id}">Tick all</button>` : ""}</div>` : ""}
      ${updBlock(t)}</div>
    <span class="stc"><select data-qs="${t.id}" data-st="${esc(t.status || "")}" aria-label="Status"${can(t, "status") ? "" : " disabled title=\"You cannot change the status\""}>${statOpts(t).map(s => `<option${s === t.status ? " selected" : ""}>${s}</option>`).join("")}</select>${awaiting(t) && mine(t) ? ` <button class="btn sm brand" data-val="${t.id}">Validate &amp; close</button>` : ""}</span>
    <span class="due">${t.due_date ? `<span>${esc(dueText(t))}</span>` : ""}${countdown(t)}${needsAction(t) ? chargeBar(t) : ""}</span>
    <span class="ago${isStale(t) ? " stale" : ""}">${ago2 === null ? "Never" : ago2 === 0 ? "Today" : ago2 + "d ago"}</span></div>`;
}
function viewTasks() {
  const S = tasks.filter(inScope), R = filtered(S);
  const vc = { open: S.filter(needsAction).length, closed: S.filter(t => !needsAction(t)).length, all: S.length };
  const nf = ["person", "team", "cat", "status", "flag"].reduce((n, k) => n + fv(k).length, 0) + (F.urgent ? 1 : 0);
  const fl = [["Overdue", "Overdue"], ["today", "Due today"], ["Due soon", "Due in 10 days"], ["No due date", "No due date"], ["On track", "On track"], ["Awaiting validation", "Awaiting validation"], ["blocked", "Blocked"], ["dropreq", "Drop requested"], ["repeat", "Repeating"], ["stale", `No update ${STALE_DAYS}+ days`], ["missing", "Missing details"], ["closed7", "Closed this week"], ["Done", "Done and validated"], ["Dropped", "Dropped"]];
  let h = scopeBar() + `<label class="search m">${ic("search")}<input type="search" id="q2" placeholder="Search tasks" value="${esc(F.q)}"></label>
  <div class="toolbar"><div class="seg">${[["open", "Open"], ["closed", "Closed"], ["all", "All"]].map(([k, l]) => `<button class="${F.view === k ? "on" : ""}" data-view="${k}">${l}<span>${vc[k]}</span></button>`).join("")}</div>
  ${laySeg("tasks", [["list", "List", "list"], ["board", "Board", "board"]])}
  <button class="btn" data-act="ftog">${ic("list")} Filters${nf ? ` (${nf})` : ""}</button>
  ${LAY.tasks === "board" ? `<select data-boardby style="width:auto;min-height:38px;font-size:13.5px" aria-label="Board columns">${opt([["status", "Columns: status"], ["person", "Columns: person"]], LAY.board, null)}</select>` : `<select data-group style="width:auto;min-height:38px;font-size:13.5px" aria-label="Group by">${opt([["none", "No grouping"], ["person", "Group by person"], ["category", "Group by category"], ["status", "Group by status"], ["due", "Group by due week"]], F.group, null)}</select>`}
  <span class="grow"></span><button class="btn" data-goto="settings#data" title="Import and export live in Settings, Your data">${ic("xls")} Import / export</button></div>`;
  /* each chosen value shows as a small chip with an x; Clear all appears once anything is chosen */
  const FI = { person: [...team().map(p => [p.id, p.name]), [0, "Unassigned"]], team: allTeams().map(x => [x, x]), cat: [...allCats(), "(none)"].map(c => [c, c]), status: STAT.map(s => [s, s]), flag: fl };
  const FN = { person: "Person", team: "Team", cat: "Category", status: "Status", flag: "Flag" };
  const chip = (k, v, l) => `<span class="fchip"><span class="fk">${FN[k] || k}</span>${esc(l)}<button type="button" data-fchip="${k}" data-fv="${esc(v)}" aria-label="Remove ${esc((FN[k] || k) + " " + l)}">${ic("x")}</button></span>`;
  const chips = Object.keys(FN).flatMap(k => fv(k).map(v => { const m = FI[k].find(([x]) => String(x) === v); return chip(k, v, m ? m[1] : v); }));
  if (F.urgent) chips.push(`<span class="fchip">Urgent only<button type="button" data-fchip="urgent" aria-label="Remove Urgent only">${ic("x")}</button></span>`);
  if (showF || nf) h += `<div class="filters">
    ${scope === "mine" && canAssign() ? msel("person", FI.person, "Everyone", "people") : ""}
    ${scope === "mine" && canAssign() && FI.team.length ? msel("team", FI.team, "All teams", "teams") : ""}
    ${msel("cat", FI.cat, "All categories", "categories")}
    ${msel("status", FI.status, "All statuses", "statuses")}
    ${msel("flag", fl, "Any flag", "flags")}
    <label class="chk" style="flex:0 0 auto"><input type="checkbox" data-t="urgent"${F.urgent ? " checked" : ""}> Urgent only</label>
    ${chips.length ? `<div class="fchips">${chips.join("")}<button class="linkb" data-act="clear">Clear all</button></div>` : ""}</div>`;
  const SEL = tasks.filter(t => selected.has(t.id)), selOwn = SEL.filter(mine).length, selShared = SEL.length - selOwn;
  if (selected.size) h += `<div class="selbar"><b>${selected.size} selected${selShared ? ` <span class="sub" style="color:inherit;opacity:.75">(${selShared} shared with you)</span>` : ""}</b>
    <select data-bulk="status" aria-label="Set status"><option value="">Set status</option>${STAT.filter(s => s !== "Dropped").map(s => `<option>${s}</option>`).join("")}</select>
    ${selOwn && canAssign() ? `<select data-bulk="person_id" aria-label="Assign to"><option value="">Assign to</option>${team().map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}<option value="0">Unassigned</option></select>` : ""}
    <select data-bulk="category" aria-label="Category"><option value="">Category</option>${allCats().map(c => `<option>${esc(c)}</option>`).join("")}</select>
    <input type="date" data-bulk="due_date" aria-label="Set due date" title="Set due date">
    ${selOwn ? `<select data-bulk="access" aria-label="Assignee access"><option value="">Assignee access</option><option value="hide">Hide from assignee</option><option value="show">Show to assignee</option><option value="view">View only (no edits)</option><option value="update">Default rights</option><option value="edit">Allow all edits</option></select>` : ""}
    <button class="btn" data-act="bulkdone">${ic("check")} Mark completed</button>
    <button class="btn" data-act="bulkfwd">${ic("up")} Forward</button>
    <button class="btn" data-act="bulkurgent">${ic("flag")} Urgent on/off</button>
    <button class="btn" data-act="mailsel">${ic("mail")} Email</button>
    <button class="btn" data-act="exportsel">${ic("xls")} Excel</button>
    ${selOwn ? `<button class="btn danger" data-act="bulkdel">${ic("x")} Delete</button>` : ""}
    <span class="grow"></span><button class="btn" data-act="selnone">Clear</button></div>`;
  if (LAY.tasks === "board") return h + viewBoard(R);
  const allSel = R.length && R.every(t => selected.has(t.id));
  const head = `<div class="thead"><span><input type="checkbox" data-selall="1" aria-label="Select all shown"${allSel ? " checked" : ""}></span><span data-sort="no">No.</span><span data-sort="title">Task</span><span data-sort="status">Status</span><span data-sort="due_date">Due</span><span data-sort="updated_on">Updated</span></div>`;
  if (!R.length) { const pib = personItemsBlock(); return h + `<div class="tlist">${head}<div class="empty">${pib && scope === "mine" && fv("person").some(Number) ? `No tasks with ${esc(fv("person").map(Number).filter(Boolean).map(pName).join(", "))} as the person. Their checklist items are below.` : S.length ? "No tasks match. Try another tab or clear the filters." : "No tasks yet."}</div></div>${pib}`; }
  let body = "";
  if (F.group === "none") body = R.map(taskRow).join("");
  else {
    const key = t => F.group === "person" ? (mine(t) ? pName(t.person_id) || "Unassigned" : "Shared with you") : F.group === "category" ? t.category || "No category" : F.group === "status" ? t.status : (() => { const d = left(t); if (!needsAction(t)) return "Closed"; if (d === null) return "No due date"; if (d < 0) return "Overdue"; if (d <= 7) return "This week"; if (d <= 14) return "Next week"; return "Later"; })();
    const order = F.group === "status" ? STAT : F.group === "due" ? ["Overdue", "This week", "Next week", "Later", "No due date", "Closed"] : null;
    const G = {}; R.forEach(t => (G[key(t)] = G[key(t)] || []).push(t));
    const names = Object.keys(G).sort((a, b) => order ? order.indexOf(a) - order.indexOf(b) : a.localeCompare(b));
    body = names.map(n => `<div class="ghead">${F.group === "person" ? av(n, 1) : ""}${esc(n)} <span class="sub">${G[n].length}</span></div>` + G[n].map(taskRow).join("")).join("");
  }
  return h + `<div class="tlist">${head}${body}</div>${personItemsBlock()}<p class="tiny" style="margin-top:8px">${R.length} shown · ${sort.k === "urgency" ? "most urgent first" : "sorted by column; Clear filters resets it"}<span class="kbhint"> · press N for a new task</span></p>`;
}

/* =========================================================== Board */
function boardCols(R) {
  if (LAY.board === "person" && scope === "mine") {
    const cols = [...team().map(p => ({ key: "p" + p.id, label: p.name, pid: p.id, av: true })), { key: "p0", label: "Unassigned", pid: null }];
    return cols.map(c => ({ ...c, items: R.filter(t => (t.person_id || null) === c.pid) })).filter(c => c.items.length || c.pid !== null || true);
  }
  const cols = [["Not Started", t => t.status === "Not Started"], ["In Progress", t => t.status === "In Progress"], ["On Hold", t => t.status === "On Hold"], ["Awaiting validation", awaiting]];
  if (F.view !== "open") cols.push(["Closed", t => !needsAction(t)]);
  return cols.map(([label, f]) => ({ key: "s" + label, label, items: R.filter(f) }));
}
function viewBoard(R) {
  const cols = boardCols(R);
  const card = t => `<div class="bcard${flag(t) === "Overdue" ? " od" : ""}" data-u="${needsAction(t) ? segKind(t) : "done"}" draggable="${can(t, "status") || mine(t)}" data-bid="${t.id}" data-open="${t.id}" tabindex="0">
    <div class="bt">${urgentT(t) ? `<span class="flag-urgent">${ic("flag")}</span> ` : ""}<span class="no">#${t.no}</span> ${esc(t.title)}</div>
    <div class="bm">${LAY.board === "status" && t.person_id && mine(t) ? `<span class="who">${av(pName(t.person_id), 1)}${esc(pName(t.person_id))}</span>` : ""}${!mine(t) ? `<span class="chip c-blue">Shared</span>` : ""}${(() => { const s = subInfo(t); return s ? `<span class="tag">${s.done}/${s.total} sub</span>` : ""; })()}${cl(t).length ? `<span class="tag">${ic("check")} ${cl(t).filter(x => x.done).length}/${cl(t).length}</span>` : ""}</div>
    ${needsAction(t) ? `<div class="bcb">${chargeBar(t)}</div>` : ""}<div class="bd">${t.due_date ? `<span class="sub">${esc(dueText(t))}</span>` : ""}${countdown(t)}</div></div>`;
  return `<div class="board">${cols.map(c => `<div class="bcol" data-col="${c.key}"><div class="bh">${c.av ? av(c.label, 1) : `<i class="dot" style="background:${SCOL[c.label] || (c.label === "Awaiting validation" ? "var(--s-aw)" : "var(--faint)")}"></i>`}<b>${esc(c.label)}</b><span class="sub">${c.items.length}</span></div><div class="bl">${c.items.map(card).join("") || `<div class="bempty">Drop tasks here</div>`}</div></div>`).join("")}</div>
  <p class="tiny" style="margin-top:8px">${R.length} shown · drag a card to another column to ${LAY.board === "person" ? "reassign it" : "change its status"} · tap a card to open it</p>`;
}
async function boardDrop(id, col) {
  const t = tById(id); if (!t) return;
  try {
    if (col.startsWith("p")) {
      if (!mine(t)) return toast("Only the owner can reassign a task");
      const pid = col === "p0" ? null : +col.slice(1); if ((t.person_id || null) === pid) return;
      let patch = { person_id: pid };
      if (importantChanges(t, patch).length) { const r = await askReason(["assignee"], `#${t.no}`); if (!r) return; patch = withReason(patch, r); }
      await api.updateTask(t.id, patch); await reload(); toast(`#${t.no} assigned to ${pid ? pName(pid) : "nobody"}`, () => api.updateTask(t.id, withReason({ person_id: t.person_id }, "Undo of a board move"))); return;
    }
    const label = col.slice(1);
    if (!can(t, "status")) return toast("You are not allowed to change the status of this task");
    if (label === "Closed") { if (!mine(t)) return toast("Only the owner can close a task"); if (!awaiting(t) && t.status !== "Completed") return toast("Mark it completed first, then validate it"); return quickValidate(t.id); }
    const s = label === "Awaiting validation" ? "Completed" : label;
    if (label === "Awaiting validation" && t.status !== "Completed") { try { await api.updateTask(t.id, { status: "Completed", validated: false }); await reload(); toast(`#${t.no} moved to Awaiting validation`, undoTo(t)); } catch (err) { toast(errMsg(err)); } return; }
    if (t.status === s && !(s === "Completed" && t.validated)) return;
    if (s === "Completed" && t.validated) { await api.updateTask(t.id, { validated: false }); await reload(); toast(`#${t.no} reopened for validation`, () => api.updateTask(t.id, { validated: true })); return; }
    quickStatus(t, s);
  } catch (e) { toast(errMsg(e)); }
}

/* =========================================================== Calendar */
/* Calendar: a compact month with small arrows; dates with work get a dot; the chosen date lists its tasks and checklist items. */
let calDay = null;
function viewCalendar() {
  const base = calMonth || TODAY().slice(0, 7);
  const [y, m] = base.split("-").map(Number), first = new Date(y, m - 1, 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const T = tasks.filter(inScope).filter(t => t.due_date && t.status !== "Dropped");
  const byDay = {}; T.forEach(t => (byDay[t.due_date] = byDay[t.due_date] || []).push(t));
  const items = itemsFor((t, x) => inScope(t) && !!x.due), itemDay = {}; items.forEach(o => (itemDay[o.x.due] = itemDay[o.x.due] || []).push(o));
  const inMonth = k => k.startsWith(base);
  const day = calDay && inMonth(calDay) ? calDay : inMonth(TODAY()) ? TODAY() : base + "-01";
  const tone = k => { const L = byDay[k] || [], I = itemDay[k] || [];
    if (L.some(t => flag(t) === "Overdue") || I.some(o => o.x.due < TODAY())) return "od";
    if (L.some(needsAction) || I.length) return k <= addDays(TODAY(), 3) ? "soon" : "ok";
    return L.length ? "done" : ""; };
  const tri = d => `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d < 0 ? "M7 1.5 2.5 5 7 8.5z" : "M3 1.5 7.5 5 3 8.5z"}"/></svg>`;
  let g = `<div class="card mcal"><div class="mhead"><button class="tri" data-cal="-1" aria-label="Previous month">${tri(-1)}</button><h2>${first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h2><button class="tri" data-cal="1" aria-label="Next month">${tri(1)}</button></div>
    <div class="mgrid">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<span class="mw">${d}</span>`).join("")}`;
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const k = iso(d);
    if (i === 35 && d.getMonth() !== m - 1) break;
    const out = d.getMonth() !== m - 1, n = (byDay[k] || []).length + (itemDay[k] || []).length, tn = tone(k);
    g += `<button class="md${out ? " out" : ""}${k === TODAY() ? " today" : ""}${k === day ? " on" : ""}" data-cday="${k}" aria-label="${esc(d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }))}${n ? `, ${n} due` : ""}"${k === day ? ' aria-pressed="true"' : ""}>${d.getDate()}${n ? `<i class="dot ${tn}"></i>` : ""}</button>`;
  }
  const mN = T.filter(t => inMonth(t.due_date)).length + items.filter(o => inMonth(o.x.due)).length;
  g += `</div><div class="mfoot"><span class="sub">${mN ? `${mN} due this month` : "Nothing due this month"}</span>${base !== TODAY().slice(0, 7) || day !== TODAY() ? `<button class="linkb" data-cal="0">Today</button>` : ""}</div></div>`;
  const L = (byDay[day] || []).sort((a, b) => urgency(a) - urgency(b)), I = itemDay[day] || [];
  const dLabel = new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  let r = `<div class="cday"><div class="cdh"><h2>${day === TODAY() ? "Today, " : ""}${esc(dLabel)}</h2><span class="sub">${L.length || I.length ? [L.length ? pl(L.length, "task") : "", I.length ? pl(I.length, "checklist item") : ""].filter(Boolean).join(" · ") : ""}</span></div>`;
  r += L.length ? `<div class="tlist">${L.map(taskRow).join("")}</div>` : "";
  r += itemSection("Checklist items due", I);
  if (!L.length && !I.length) r += `<div class="card empty">Nothing due on this day.${allow("create_tasks") ? ` <button class="linkb" data-act="newon" data-day="${day}">Add a task for this day</button>` : ""}</div>`;
  return scopeBar() + `<div class="calwrap">${g}${r}</div></div>`;
}

/* =========================================================== Reports */
function stats(G, since) {
  const closedIn = G.filter(t => t.status === "Completed" && t.completed_on && t.completed_on >= since);
  const withDue = closedIn.filter(t => t.due_date), onTime = withDue.filter(t => t.completed_on <= t.due_date).length;
  const spans = closedIn.map(t => days(t.created_at.slice(0, 10), t.completed_on)).filter(x => x >= 0);
  return { open: G.filter(isOpen).length, closed: closedIn.length, onTime: withDue.length ? Math.round(onTime / withDue.length * 100) : null, avg: spans.length ? Math.round(spans.reduce((a, b) => a + b, 0) / spans.length) : null, od: G.filter(t => flag(t) === "Overdue").length, av: G.filter(awaiting).length, created: G.filter(t => t.created_at.slice(0, 10) >= since).length, dropped: G.filter(t => t.status === "Dropped" && t.updated_on >= since).length };
}
function viewReports() {
  const T = tasks.filter(mine), since = addDays(TODAY(), -repDays), all = stats(T, since);
  let h = `<div class="toolbar"><div class="seg">${[[30, "30 days"], [90, "90 days"], [180, "6 months"], [365, "12 months"]].map(([d, l]) => `<button class="${repDays === d ? "on" : ""}" data-rep="${d}">${l}</button>`).join("")}</div><span class="grow"></span><button class="btn" data-act="exportrep">${ic("xls")} Export report</button></div>`;
  h += `<div class="kpis">${[["Created", all.created, ""], ["Completed", all.closed, "green"], ["On time", all.onTime === null ? "n/a" : all.onTime + "%", all.onTime !== null && all.onTime < 70 ? "red" : "green"], ["Avg days to close", all.avg ?? "n/a", ""], ["Overdue now", all.od, all.od ? "red" : "", "od"], ["Dropped", all.dropped, ""]].map(x => x[3] ? `<button class="kpi ${x[2]}" data-goto="tasks" data-gof="Overdue" title="Open the overdue tasks"><b>${x[1]}</b><span>${x[0]}</span></button>` : `<div class="kpi ${x[2]}"><b>${x[1]}</b><span>${x[0]}</span></div>`).join("")}</div>`;
  const rows = [...team().map(p => [p.name, T.filter(t => t.person_id === p.id)]), ["Unassigned", T.filter(t => !t.person_id)]].filter(r => r[1].length).map(([n, G]) => [n, stats(G, since)]);
  h += `<div class="grid2"><div class="card"><h2>By person <span class="sub">completed in the last ${repDays} days</span></h2><p class="tiny mhint" style="margin:-4px 0 6px">Swipe the table sideways to see On time, Avg days and To validate.</p><div class="tw"><table class="t"><thead><tr><th>Person</th><th class="n">Open</th><th class="n">Overdue</th><th class="n">Completed</th><th>On time</th><th class="n">Avg days</th><th class="n">To validate</th></tr></thead><tbody>${rows.map(([n, s]) => `<tr><td><span class="row" style="gap:8px">${av(n, 1)}${esc(n)}</span></td><td class="n">${s.open}</td><td class="n${s.od ? " hot" : ""}">${s.od}</td><td class="n">${s.closed}</td><td>${s.onTime === null ? `<span class="sub">n/a</span>` : `<div class="row" style="gap:8px;flex-wrap:nowrap"><div class="meter grow"><i style="width:${s.onTime}%;background:${s.onTime < 70 ? "var(--red)" : "var(--brand)"}"></i></div><b style="font-size:12.5px">${s.onTime}%</b></div>`}</td><td class="n">${s.avg ?? "-"}</td><td class="n">${s.av}</td></tr>`).join("") || `<tr><td colspan="7" class="sub">No data yet.</td></tr>`}</tbody></table></div><p class="tiny" style="margin-top:10px">On time = completed on or before the due date. Avg days = from creation to completion.</p></div>`;
  const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(iso(d).slice(0, 7)); }
  const md = months.map(mk => [mk, T.filter(t => t.created_at.slice(0, 7) === mk).length, T.filter(t => t.completed_on && t.completed_on.slice(0, 7) === mk).length]);
  const mx = Math.max(1, ...md.map(r => Math.max(r[1], r[2])));
  h += `<div class="card"><h2>Created vs completed <span class="sub">last 6 months</span></h2><div class="bars">${md.map(([mk, c, d]) => `<div class="m"><div class="pair"><div class="b" style="height:${c / mx * 100}%;background:var(--faint)"><span>${c || ""}</span></div><div class="b" style="height:${d / mx * 100}%;background:var(--brand)"><span>${d || ""}</span></div></div><span class="lbl">${MON[+mk.slice(5) - 1]}</span></div>`).join("")}</div><div class="legend"><span><i class="dot" style="background:var(--faint)"></i> Created</span><span><i class="dot" style="background:var(--brand)"></i> Completed</span></div></div></div>`;
  const cg = {}; T.filter(isOpen).forEach(t => { const c = t.category || "No category"; cg[c] = cg[c] || [0, 0]; cg[c][0]++; if (flag(t) === "Overdue") cg[c][1]++; });
  h += `<div class="card" style="margin-top:16px"><h2>Open work by category</h2><div class="tw"><table class="t"><thead><tr><th>Category</th><th class="n">Open</th><th class="n">Overdue</th><th style="width:45%"></th></tr></thead><tbody>${Object.entries(cg).sort((a, b) => b[1][0] - a[1][0]).map(([c, [o, d]]) => `<tr><td>${esc(c)}</td><td class="n">${o}</td><td class="n${d ? " hot" : ""}">${d}</td><td><div class="meter"><i style="width:${o / Math.max(1, ...Object.values(cg).map(v => v[0])) * 100}%"></i></div></td></tr>`).join("") || `<tr><td colspan="4" class="sub">No open tasks.</td></tr>`}</tbody></table></div></div>`;
  return h;
}

/* =========================================================== Team */
function viewTeam() {
  const TT = allTeams(); if (teamSel && !TT.includes(teamSel)) teamSel = "";
  /* one count per person (their own tasks and ones they share), used by cards, list and sorting */
  const ST = new Map(team().map(p => { const P = tasks.filter(t => mine(t) && hasPerson(t, p.id)), o = P.filter(isOpen); return [p.id, { o: o.length, od: o.filter(t => flag(t) === "Overdue").length, av: P.filter(awaiting).length, hid: P.filter(t => t.assignee_can_see === false).length }]; }));
  const byName = (a, b) => a.name.localeCompare(b.name), st = p => ST.get(p.id);
  const SORTS = { "open-asc": (a, b) => st(a).o - st(b).o || byName(a, b), "open-desc": (a, b) => st(b).o - st(a).o || byName(a, b), overdue: (a, b) => st(b).od - st(a).od || st(b).o - st(a).o || byName(a, b), name: byName };
  const T = team().filter(p => !teamSel || pTeams(p).includes(teamSel)).sort(SORTS[teamSort] || SORTS["open-asc"]);
  let h = `<div class="card" style="margin-bottom:16px"><h2 id="pform-t">Add a team member</h2><div class="fgrid">
    <label class="f">Name<input id="p-name" placeholder="e.g. John Doe"></label>
    <label class="f">Email (optional, for emailing tasks)<input id="p-email" type="email" placeholder="name@dynolt.com"></label>
    <div class="f w"><span>Teams</span><div class="teamchk" id="p-teams">${TT.map(x => `<label class="chk"><input type="checkbox" value="${esc(x)}"${teamSel === x ? " checked" : ""}> ${esc(x)}</label>`).join("")}<input id="p-newteam" placeholder="${TT.length ? "Or type a new team name" : "Team name, e.g. Quality (optional)"}"></div></div>
    <label class="chk w"><input type="checkbox" id="p-shared"> Let this person sign in and see their own tasks (off keeps the tracker fully private)</label>
    ${partsReady() || !people.length ? `<label class="chk w" id="p-parts-l"><input type="checkbox" id="p-parts"> Also let them see the checklist items and subtasks you give them inside other people's tasks</label>` : ""}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-act="savep">Add</button><button class="btn" data-act="cancelp" hidden>Cancel</button><span class="grow"></span><button class="btn danger" data-act="delp" hidden>Remove</button></div>
    <div class="confirm" id="pcf"><span>Remove this person? Their tasks stay, marked Unassigned.</span><button class="btn danger sm" data-act="delpyes">Remove</button><button class="btn sm" data-act="delpno">Keep</button></div></div>`;
  const S = suggestions();
  const notIds = new Set(S.map(a => a.id));
  const colRow = a => notIds.has(a.id) ? `<div class="colr" data-q="${esc((sgName(a) + " " + a.email).toLowerCase())}">${sgRow(a, false)}</div>`
    : `<div class="colr onteam" data-q="${esc((sgName(a) + " " + a.email).toLowerCase())}" hidden><div class="sgi">${av(sgName(a), 1)}<div class="grow"><b>${esc(sgName(a))}</b><div class="sub">${esc(a.email)}</div></div><span class="chip c-ok">On your team</span></div></div>`;
  const colleagues = () => sugg.length ? `<div class="card sugg" id="colleagues" style="margin-top:16px"><h2>Colleagues <span class="sub">${S.length ? `${S.length} not on your team` : "everyone is on your team"}</span></h2><p class="sub" style="margin:-6px 0 10px">People who signed up to this tracker with your company email. Add the ones you work with${teamSel ? ` (they go into ${esc(teamSel)})` : ""}. Adding is optional.</p>
    <div class="search colsearch">${ic("search")}<input id="colq" type="search" placeholder="Search colleagues by name or email" aria-label="Search colleagues" autocomplete="off"></div>
    <div class="sglist" id="collist">${sugg.map(colRow).join("")}</div><div class="empty" id="colnone" hidden>No colleague matches. They may not have signed up yet, or they use a different email domain.</div></div>` : "";
  h += `<div class="toolbar teambar"><div class="seg tseg">${[["", `All <span>${team().length}</span>`], ...TT.map(x => [x, `${esc(x)} <span>${team().filter(p => pTeams(p).includes(x)).length}</span>`])].map(([k, l]) => `<button class="${teamSel === k ? "on" : ""}" data-teamsel="${esc(k)}">${l}</button>`).join("")}</div>
    ${newTeamOpen ? `<span class="row" style="gap:6px"><input id="nt-name" placeholder="New team name" style="width:200px;min-height:36px"><button class="btn sm pri" data-act="ntsave">Create</button><button class="btn sm" data-act="ntcancel">Cancel</button></span>` : `<button class="btn" data-act="ntopen">${ic("plus")} New team</button>`}
    ${teamSel ? `<button class="btn ghost" data-act="ntdel">Delete team</button>` : ""}<span class="grow"></span><select data-tsort aria-label="Sort team">${opt([["open-asc", "Fewest open first"], ["open-desc", "Most open first"], ["overdue", "Most overdue first"], ["name", "Name A to Z"]], teamSort)}</select>${laySeg("team", [["cards", "Cards", "team"], ["list", "List", "list"]])}</div>
    <div class="confirm" id="ntcf"><span>Delete the team "${esc(teamSel)}"? People stay on your list; only the team label is removed.</span><button class="btn danger sm" data-act="ntdelyes">Delete team</button><button class="btn sm" data-act="ntdelno">Keep</button></div>`;
  if (LAY.team === "list") return h + colleagues() + (T.length ? `<div class="card" style="padding:6px 14px"><div class="tw"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Sign-in</th><th class="n">Open</th><th class="n">Overdue</th><th class="n">To validate</th><th class="n">Hidden from them</th><th></th></tr></thead><tbody>${T.map(p => { const { o: oN, od, av: avN, hid } = st(p); return `<tr><td><span class="row" style="gap:8px;flex-wrap:nowrap">${av(p.name, 1)}<b>${esc(p.name)}</b></span></td><td class="sub">${esc(p.email || "")}</td><td>${p.shared ? `<span class="chip c-blue">On</span>` : `<span class="sub">Off</span>`}</td><td class="n">${oN}</td><td class="n${od ? " hot" : ""}">${od}</td><td class="n">${avN}</td><td class="n">${hid}</td><td style="white-space:nowrap;text-align:right"><button class="btn sm" data-pf-person="${p.id}">Tasks</button> <button class="btn icon ghost sm pmail" data-pmail="${p.id}" aria-label="Email ${esc(p.name)} their tasks" title="Email their tasks, checklist items and subtasks">${ic("mail")}</button> <button class="btn sm ghost" data-editp="${p.id}">Edit</button></td></tr>`; }).join("")}</tbody></table></div></div>` : `<div class="empty">${teamSel ? `Nobody in ${esc(teamSel)} yet. Add someone above, or edit a person and tick ${esc(teamSel)}.` : "No team members yet. Add the first one above."}</div>`);
  h += `<div class="pgrid">${T.map(p => { const S2 = st(p); return `<div class="pcard"><div class="hd">${av(p.name)}<div class="grow"><b>${esc(p.name)}</b><div class="sub">${esc(p.email || "No email saved")}</div></div>${p.shared ? `<span class="chip c-blue">${p.see_parts ? "Sees own tasks and parts" : "Can see own tasks"}</span>` : ""}</div>${pTeams(p).length ? `<div class="row" style="gap:5px">${pTeams(p).map(x => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : ""}
    <div class="pstats"><div><b>${S2.o}</b><span>Open</span></div><div><b class="${S2.od ? "hot" : ""}">${S2.od}</b><span>Overdue</span></div><div><b>${S2.av}</b><span>To validate</span></div></div>
    <div class="row"><button class="btn sm" data-pf-person="${p.id}">View tasks</button><button class="btn icon ghost sm pmail" data-pmail="${p.id}" aria-label="Email ${esc(p.name)} their tasks" title="Email their tasks, checklist items and subtasks">${ic("mail")}</button><span class="grow"></span><button class="btn sm ghost" data-editp="${p.id}">Edit</button></div></div>`; }).join("") || `<div class="empty">${teamSel ? `Nobody in ${esc(teamSel)} yet. Add someone above, or edit a person and tick ${esc(teamSel)}.` : "No team members yet. Add the first one above."}</div>`}</div>`;
  return h + colleagues();
}
let editP = null;
function fillPersonForm(p) {
  editP = p; $("#pform-t").textContent = p ? `Edit ${p.name}` : "Add a team member";
  $("#p-name").value = p ? p.name : ""; $("#p-email").value = p ? (p.email || "") : ""; $("#p-shared").checked = p ? p.shared : false; if ($("#p-parts")) $("#p-parts").checked = !!(p && p.see_parts); paintParts();
  $$("#p-teams input[type=checkbox]").forEach(c => { c.checked = p ? pTeams(p).includes(c.value) : c.value === teamSel; }); if ($("#p-newteam")) $("#p-newteam").value = "";
  $('[data-act="savep"]').textContent = p ? "Save" : "Add"; $('[data-act="cancelp"]').hidden = !p; $('[data-act="delp"]').hidden = !p; $("#pcf").style.display = "none";
  $("#p-name").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
}
function paintParts() { const l = $("#p-parts-l"); if (!l) return; const on = $("#p-shared").checked; $("#p-parts").disabled = !on; l.style.opacity = on ? "" : ".55"; if (!on) $("#p-parts").checked = false; }
async function savePerson() {
  const name = $("#p-name").value.trim(), email = $("#p-email").value.trim().toLowerCase() || null, sh = $("#p-shared").checked;
  if (!name) return toast("Name is required");
  if (sh && !email) return toast("Add their email to let them sign in");
  const nt = ($("#p-newteam") ? $("#p-newteam").value : "").trim().replace(/\s+/g, " ");
  const teams = [...new Set([...$$("#p-teams input[type=checkbox]:checked").map(c => c.value), ...(nt ? [nt] : [])])];
  const row = { name, email, shared: sh }; if (teams.length || (editP && pTeams(editP).length)) row.teams = teams;
  if ($("#p-parts")) row.see_parts = sh && $("#p-parts").checked;
  const put = r => editP ? api.updatePerson(editP.id, r) : api.addPerson(r);
  try { try { await put(row); } catch (e1) { if (!/see_parts/i.test(e1.message || "") ) throw e1; delete row.see_parts; await put(row); toast("Saved. Showing checklist items and subtasks needs the latest database update (update_13.sql)"); } if (nt) setExtraTeams(extraTeams().filter(x => x !== nt)); toast(editP ? "Saved" : `${name} added`); editP = null; await reload(); }
  catch (e) { toast(/duplicate/i.test(e.message || "") ? "That name is already on your team" : /teams/i.test(e.message || "") ? "Teams need the latest database update (update_9.sql)" : errMsg(e)); }
}

/* =========================================================== Templates */
function viewTemplates() {
  const tplCards = () => `<div class="pgrid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${templates.map(t => `<div class="pcard"><b>${esc(t.name)}</b><div class="sub">${esc(t.title)}</div><div class="row" style="gap:6px">${t.category ? `<span class="tag">${esc(t.category)}</span>` : ""}${(t.checklist || []).length ? `<span class="tag">${ic("check")} ${(t.checklist || []).length} items</span>` : ""}${t.recurrence ? `<span class="tag">${ic("repeat")} ${esc(REPEAT.find(r => r[0] === t.recurrence)[1])}</span>` : ""}</div><div class="row"><button class="btn sm pri" data-usetpl="${t.id}">Use</button><span class="grow"></span><button class="btn sm ghost" data-deltpl="${t.id}" aria-label="Delete template">${ic("x")}</button></div></div>`).join("")}</div>`;
  let h = `<div class="grid2"><div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Your templates</h2>${laySeg("templates", [["list", "List", "list"], ["cards", "Cards", "tpl"]])}</div>${templates.length && LAY.templates === "cards" ? tplCards() : templates.length ? `<div class="tw"><table class="t"><thead><tr><th>Name</th><th>Category</th><th class="n">Checklist</th><th>Repeats</th><th></th></tr></thead><tbody>${templates.map(t => `<tr><td><b>${esc(t.name)}</b><div class="sub">${esc(t.title)}</div></td><td>${esc(t.category || "")}</td><td class="n">${(t.checklist || []).length}</td><td>${esc((REPEAT.find(r => r[0] === (t.recurrence || "")) || ["", ""])[1])}</td><td style="white-space:nowrap;text-align:right"><button class="btn sm pri" data-usetpl="${t.id}">Use</button> <button class="btn sm ghost" data-deltpl="${t.id}" aria-label="Delete template">${ic("x")}</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No templates yet. Create one in New template, or open any task and choose More, then Save as template.</div>`}</div>`;
  h += `<div class="card"><h2>New template</h2><div class="fgrid">
    <label class="f w">Template name<input id="tp-name" placeholder="e.g. PPAP submission"></label>
    <label class="f w">Task title<input id="tp-title" placeholder="e.g. PPAP documents for ..."></label>
    <label class="f">Category<select id="tp-cat">${opt(allCats().map(c => [c, c]), "", "None")}</select></label>
    <label class="f">Repeats<select id="tp-rep">${opt(REPEAT, "", null)}</select></label>
    <label class="chk w"><input type="checkbox" id="tp-urg"> Urgent</label>
    <label class="f w">Checklist (one item per line)<textarea id="tp-cl" rows="6" placeholder="PSW&#10;Control plan&#10;PFMEA"></textarea></label></div>
    <div style="margin-top:12px"><button class="btn pri" data-act="savetpl">Save template</button></div></div></div>`;
  return h;
}

/* =========================================================== Initiatives (TT)
   A goal with a status, dates and milestones. Ordinary tasks are linked to it and its progress comes from them. */
let inits = [], iniOk = false, iniSel = null, INI = null;
const iById = id => inits.find(x => x.id === id);
const iMine = i => i.owner_id === me.id;
const INI_ST = ["Active", "On hold", "Done", "Cancelled"];
function iniStats(i) {
  const T = tasks.filter(t => t.initiative_id === i.id && t.status !== "Dropped"), done = T.filter(t => t.status === "Completed").length;
  const od = T.filter(t => isOpen(t) && t.due_date && t.due_date < TODAY()).length;
  const ms = Array.isArray(i.milestones) ? i.milestones : [], mDone = ms.filter(m => m.done).length;
  const next = ms.filter(m => !m.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"))[0] || null;
  const mLate = ms.filter(m => !m.done && m.due && m.due < TODAY()).length;
  const pct = T.length ? Math.round(done / T.length * 100) : 0;
  const late = i.status === "Active" && i.target_date && i.target_date < TODAY() && !(T.length && done === T.length);
  const health = i.status !== "Active" ? i.status : late ? "Late" : od || mLate ? "At risk" : "On track";
  return { T, done, od, ms, mDone, next, mLate, pct, health };
}
const iniHk = h => ({ "On track": "ok", "At risk": "warn", Late: "bad", Done: "done", "On hold": "hold", Cancelled: "hold" })[h] || "hold";
function iniField(t, own) {
  if (!iniOk) return "";
  const cur = t.initiative_id ? iById(t.initiative_id) : null;
  if (!own) return cur ? `<div class="f"><span>Initiative</span><div style="padding-top:6px">${iniChip(cur)}</div></div>` : "";
  const L = inits.filter(i => iMine(i) && (i.status === "Active" || i.status === "On hold" || i.id === t.initiative_id));
  if (!L.length) return "";
  return `<label class="f">Initiative<select id="e-initiative_id">${opt(L.map(i => [i.id, i.name]), t.initiative_id || "", "None")}</select></label>`;
}
const iniChip = i => i ? `<span class="tag ini-tag" title="Initiative: ${esc(i.name)}">${ic("flag")} ${esc(i.name)}</span>` : "";
function iniCard(i) {
  const s = iniStats(i);
  return `<button class="pcard ini-card" data-iopen="${i.id}">
    <div class="ini-top"><b>${esc(i.name)}</b><span class="ini-h ${iniHk(s.health)}">${s.health}</span></div>
    ${i.goal ? `<div class="ini-goal">${esc(i.goal)}</div>` : ""}
    <div><div class="prog"><i style="width:${s.pct}%"></i></div><div class="ini-meta"><span>${s.T.length ? `${s.done} of ${pl(s.T.length, "task")} done` : "No tasks linked yet"}</span><b>${s.pct}%</b></div></div>
    <div class="ini-facts">${i.target_date ? `<span>Target ${fmt(i.target_date)}</span>` : ""}${s.od ? `<span class="bad">${s.od} overdue</span>` : ""}${s.ms.length ? `<span>Milestones ${s.mDone}/${s.ms.length}</span>` : ""}${s.next ? `<span>Next: ${esc(s.next.name)}${s.next.due ? ` (${fmt(s.next.due)})` : ""}</span>` : ""}</div>
  </button>`;
}
function viewInitiatives() {
  if (!iniOk) return `<div class="card"><div class="empty">Initiatives are not set up on this database yet.</div></div>`;
  if (iniSel && iById(iniSel)) return iniDetail(iById(iniSel));
  iniSel = null;
  const M = inits.filter(iMine), O = inits.filter(i => !iMine(i)), st = ls.get("tt-inist") || "Active";
  const shown = st === "All" ? M : M.filter(i => st === "Active" ? i.status === "Active" || i.status === "On hold" : i.status === st);
  const cnt = k => k === "All" ? M.length : k === "Active" ? M.filter(i => i.status === "Active" || i.status === "On hold").length : M.filter(i => i.status === k).length;
  const S = M.filter(i => i.status === "Active").map(iniStats);
  let h = `<div class="kpis ini-kpis"><div class="kpi"><b>${M.filter(i => i.status === "Active").length}</b><span>Active</span></div><div class="kpi"><b>${S.filter(s => s.health === "On track").length}</b><span>On track</span></div><div class="kpi"><b>${S.filter(s => s.health === "At risk").length}</b><span>At risk</span></div><div class="kpi"><b>${S.filter(s => s.health === "Late").length}</b><span>Late</span></div></div>`;
  h += `<div class="row ini-bar"><div class="seg">${["Active", "Done", "Cancelled", "All"].map(k => `<button data-inist="${k}" class="${st === k ? "on" : ""}">${k === "Active" ? "In progress" : k}<span>${cnt(k)}</span></button>`).join("")}</div><button class="btn pri" data-iact="new">${ic("plus")} New initiative</button></div>`;
  h += shown.length ? `<div class="pgrid ini-grid">${shown.sort((a, b) => (a.target_date || "9999").localeCompare(b.target_date || "9999")).map(iniCard).join("")}</div>`
    : `<div class="card"><div class="empty">${M.length ? "Nothing here." : "No initiatives yet. Make one for each goal you are driving, then link its tasks to it."}</div></div>`;
  if (O.length) h += `<h2 class="ini-h2">Shared with you</h2><div class="pgrid ini-grid">${O.map(iniCard).join("")}</div>`;
  return h;
}
function iniDetail(i) {
  const s = iniStats(i), own = iMine(i), byNo = (a, b) => a.no - b.no;
  const open = s.T.filter(needsAction).sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999") || byNo(a, b)), closed = s.T.filter(t => !needsAction(t)).sort(byNo);
  const owner = own ? "" : (profiles.find(p => p.id === i.owner_id) || {}).full_name || "";
  let h = `<div class="row ini-bar"><button class="btn" data-iact="back">${ic("chevl")} All initiatives</button>${own ? `<span class="row" style="gap:8px"><button class="btn" data-iact="edit">Edit</button><button class="btn pri" data-iact="addtask">${ic("plus")} New task</button></span>` : ""}</div>`;
  h += `<div class="card ini-head"><div class="ini-top"><h2 style="margin:0">${esc(i.name)}</h2><span class="ini-h ${iniHk(s.health)}">${s.health}</span></div>
    ${i.goal ? `<p class="ini-goal" style="margin:8px 0 0">${esc(i.goal)}</p>` : ""}
    <div class="ini-facts" style="margin-top:12px"><span>Status ${esc(i.status)}</span>${i.start_date ? `<span>Start ${fmt(i.start_date)}</span>` : ""}${i.target_date ? `<span>Target ${fmt(i.target_date)}</span>` : ""}${owner ? `<span>Owner ${esc(owner)}</span>` : ""}</div>
    <div style="margin-top:14px"><div class="prog"><i style="width:${s.pct}%"></i></div><div class="ini-meta"><span>${s.T.length ? `${s.done} of ${pl(s.T.length, "task")} done${s.od ? ` · <span class="bad">${s.od} overdue</span>` : ""}` : "No tasks linked yet"}</span><b>${s.pct}%</b></div></div></div>`;
  h += `<div class="grid2 ini-cols"><div class="card"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Tasks</h2>${own ? `<button class="btn sm" data-iact="link">Link tasks</button>` : ""}</div>
    ${s.T.length ? `<div class="ini-tl">${[...open, ...closed].map(t => `<div class="ini-tr${needsAction(t) ? "" : " dn"}"><a href="#" data-open="${t.id}"><span class="no">#${t.no}</span> ${esc(t.title)}</a><span class="ini-ts">${t.person_id && mine(t) ? esc(pName(t.person_id)) + " · " : ""}${esc(t.status)}${t.due_date ? ` · ${needsAction(t) && t.due_date < TODAY() ? `<span class="bad">${fmt(t.due_date)}</span>` : fmt(t.due_date)}` : ""}</span>${own && mine(t) ? `<button class="ini-x" data-iunl="${t.id}" title="Remove from this initiative" aria-label="Remove #${t.no} from this initiative">${ic("x")}</button>` : ""}</div>`).join("")}</div>`
      : `<div class="empty">${own ? "Link existing tasks or make a new one." : "No tasks you can see."}</div>`}</div>
    <div class="card"><h2>Milestones</h2>${s.ms.length ? `<div class="ini-ms">${s.ms.map((m, k) => `<label class="chk${m.done ? " dn" : ""}"><input type="checkbox" data-ims="${k}"${m.done ? " checked" : ""}${own ? "" : " disabled"}> <span>${esc(m.name)}</span>${m.due ? `<em class="${!m.done && m.due < TODAY() ? "bad" : ""}">${fmt(m.due)}</em>` : ""}</label>`).join("")}</div>` : `<div class="empty">${own ? "Add milestones from Edit." : "No milestones."}</div>`}</div></div>`;
  return h;
}
function iniForm() {
  const d = INI;
  return `<div class="fgrid">
    <label class="f w">Name<input id="in-name" maxlength="120" value="${esc(d.name || "")}" placeholder="What you are driving"></label>
    <label class="f w">Goal<textarea id="in-goal" rows="2" maxlength="2000" placeholder="What done looks like">${esc(d.goal || "")}</textarea></label>
    <label class="f">Status<select id="in-status">${opt(INI_ST.map(x => [x, x]), d.status || "Active", null)}</select></label>
    <label class="f">Start<input type="date" id="in-start" value="${esc(d.start_date || "")}"></label>
    <label class="f">Target date<input type="date" id="in-target" value="${esc(d.target_date || "")}"></label></div>
    <div class="ini-msf"><b>Milestones</b>${d.milestones.map((m, k) => `<div class="ini-mr"><input type="checkbox" data-inmd="${k}"${m.done ? " checked" : ""} aria-label="Done"><input data-inmn="${k}" value="${esc(m.name)}" placeholder="Milestone"><input type="date" data-inmu="${k}" value="${esc(m.due || "")}" aria-label="Due"><button class="ini-x" data-inmx="${k}" aria-label="Remove milestone">${ic("x")}</button></div>`).join("")}
    <button class="btn sm" data-iact="addms">${ic("plus")} Add milestone</button></div>`;
}
function iniSync() {
  if (!INI || !$("#in-name")) return;
  Object.assign(INI, { name: $("#in-name").value, goal: $("#in-goal").value, status: $("#in-status").value, start_date: $("#in-start").value || null, target_date: $("#in-target").value || null });
  INI.milestones = INI.milestones.map((m, k) => ({ name: ($(`[data-inmn="${k}"]`) || {}).value ?? m.name, due: ($(`[data-inmu="${k}"]`) || {}).value || null, done: !!($(`[data-inmd="${k}"]`) || {}).checked }));
}
function iniOpenForm(i) {
  INI = i ? { ...i, milestones: (i.milestones || []).map(m => ({ ...m })) } : { name: "", goal: "", status: "Active", start_date: TODAY(), target_date: null, milestones: [] };
  openModal(i ? "Edit initiative" : "New initiative", iniForm(), `<button class="btn pri" data-iact="save">${i ? "Save" : "Create initiative"}</button><button class="btn" data-act="mclose">Cancel</button>${i ? `<button class="btn danger" data-iact="del" style="margin-left:auto">Delete</button>` : ""}`);
  setTimeout(() => $("#in-name") && $("#in-name").focus(), 50);
}
function iniLinkModal(i) {
  const L = tasks.filter(t => mine(t) && needsAction(t) && t.initiative_id !== i.id).sort((a, b) => a.no - b.no);
  openModal(`Link tasks to ${i.name}`, L.length ? `<input id="il-q" placeholder="Search tasks" style="width:100%;margin-bottom:10px"><div class="ini-ll">${L.map(t => `<label class="chk" data-ilrow="${esc((t.no + " " + t.title).toLowerCase())}"><input type="checkbox" data-il="${t.id}"> <span><span class="no">#${t.no}</span> ${esc(t.title)}${t.initiative_id && iById(t.initiative_id) ? ` <em>(now in ${esc(iById(t.initiative_id).name)})</em>` : ""}</span></label>`).join("")}</div>` : `<div class="empty">No open tasks to link.</div>`,
    `${L.length ? `<button class="btn pri" data-iact="linkgo">Link</button>` : ""}<button class="btn" data-act="mclose">Cancel</button>`);
}
document.addEventListener("input", e => { if (e.target.id === "il-q") { const q = e.target.value.trim().toLowerCase(); $$("[data-ilrow]").forEach(r => r.hidden = q && !r.dataset.ilrow.includes(q)); } });
document.addEventListener("click", async e => {
  const c = s => e.target.closest && e.target.closest(s);
  const op = c("[data-iopen]"); if (op) { const id = +op.dataset.iopen; pushHist({ ini: id }); iniSel = id; render(); scrollTo(0, 0); return; }
  const fs = c("[data-inist]"); if (fs) { ls.set("tt-inist", fs.dataset.inist); render(); return; }
  const mx = c("[data-inmx]"); if (mx) { iniSync(); INI.milestones.splice(+mx.dataset.inmx, 1); $("#mb").innerHTML = iniForm(); return; }
  const ms = c("[data-ims]"); if (ms) { const i = iById(iniSel); if (!i || !iMine(i)) return; const M = (i.milestones || []).map(m => ({ ...m })), k = +ms.dataset.ims; if (!M[k]) return; M[k].done = ms.checked;
    try { await api.updInitiative(i.id, { milestones: M }); i.milestones = M; render(); } catch (err) { toast(errMsg(err)); render(); } return; }
  const un = c("[data-iunl]"); if (un) { const t = tById(+un.dataset.iunl); if (!t) return; try { await api.updateTask(t.id, { initiative_id: null }); await reload(); toast(`#${t.no} removed from the initiative`); } catch (err) { toast(errMsg(err)); } return; }
  const a = c("[data-iact]"); if (!a) return;
  const k = a.dataset.iact, cur = iById(iniSel);
  if (k === "back") { if (history.state && history.state.ini) history.back(); else { iniSel = null; render(); } return; }
  if (k === "new") { if (!allow("create_tasks")) return toast(OFF_MSG); iniOpenForm(null); return; }
  if (k === "edit" && cur) { iniOpenForm(cur); return; }
  if (k === "addms") { iniSync(); INI.milestones.push({ name: "", due: null, done: false }); $("#mb").innerHTML = iniForm(); const n = $(`[data-inmn="${INI.milestones.length - 1}"]`); if (n) n.focus(); return; }
  if (k === "save") { iniSync(); const d = INI; if (!d.name.trim()) { toast("Give the initiative a name"); $("#in-name").focus(); return; }
    if (d.start_date && d.target_date && d.target_date < d.start_date) { toast("The target date is before the start"); return; }
    const row = { name: d.name.trim(), goal: (d.goal || "").trim(), status: d.status, start_date: d.start_date, target_date: d.target_date, milestones: d.milestones.filter(m => (m.name || "").trim()).map(m => ({ name: m.name.trim(), due: m.due || null, done: !!m.done })) };
    a.disabled = true;
    try { if (d.id) { await api.updInitiative(d.id, row); toast("Initiative saved"); } else { const n = await api.addInitiative(row); iniSel = n.id; toast("Initiative created. Link its tasks or make new ones"); }
      closeModal(); INI = null; await reload(); } catch (err) { toast(errMsg(err)); a.disabled = false; } return; }
  if (k === "del" && INI && INI.id) { const id = INI.id, n = tasks.filter(t => t.initiative_id === id).length; closeModal();
    if (!(await askConfirm("Delete this initiative?", `<p style="margin-top:0">${esc(INI.name)} will be deleted. ${n ? `Its ${pl(n, "task")} stay, without an initiative.` : ""}</p>`, "Delete", true))) { iniOpenForm(iById(id)); return; }
    try { await api.delInitiative(id); iniSel = null; INI = null; await reload(); toast("Initiative deleted"); } catch (err) { toast(errMsg(err)); } return; }
  if (k === "addtask" && cur) { if (!allow("create_tasks")) return toast(OFF_MSG); openTask(null, { initiative_id: cur.id }); return; }
  if (k === "link" && cur) { iniLinkModal(cur); return; }
  if (k === "linkgo" && cur) { const ids = $$("[data-il]").filter(x => x.checked).map(x => +x.dataset.il); if (!ids.length) { toast("Tick the tasks to link"); return; }
    a.disabled = true; try { await api.updateMany(ids, { initiative_id: cur.id }); closeModal(); await reload(); toast(`${pl(ids.length, "task")} linked to ${cur.name}`); } catch (err) { toast(errMsg(err)); a.disabled = false; } return; }
});

/* =========================================================== Settings, invites, more */
function viewProfile() {
  const a = me.avatar || "", cur = a.startsWith("preset:") ? +a.slice(7) : -1;
  /* no photo or avatar means initials; there is no separate initials option */
  const mode = avMode || (a.startsWith("preset:") ? "avatar" : a.startsWith("data:") ? "photo" : "");
  const rm = what => `<button class="btn danger sm" data-act="avclear">${ic("x")} Remove ${what}</button>`;
  const R = emailReq && emailReq.status === "pending" ? emailReq : null, last = emailReq && !R && emailReq.decided_at && Date.now() - new Date(emailReq.decided_at) < 14 * 864e5 ? emailReq : null;
  const emailCard = allow("change_email") ? `<div class="card"><h2>Change my email</h2>
    ${R ? `<p class="sub" style="margin-top:-4px">Waiting for admin approval: <b>${esc(R.new_email)}</b>. Keep signing in with ${esc(me.email)} until it is approved.</p><button class="btn" data-act="emcancel">Cancel request</button>`
      : `<p class="sub" style="margin-top:-4px">An admin approves every change. Until then you keep signing in with your current email.</p>
    ${last ? `<p class="sub">${last.status === "approved" ? `Your last request was approved.` : last.status === "rejected" ? `Your request for ${esc(last.new_email)} was rejected${last.note ? `: ${esc(last.note)}` : ""}.` : ""}</p>` : ""}
    <div class="row nowrap"><input type="email" id="a-newemail" placeholder="name@${esc((site && site.allowed_domain) || "dynolt.com")}" aria-label="New email"><button class="btn pri" data-act="emreq">Request change</button></div>`}</div>` : "";
  return `<div class="grid2"><div class="stack">
  <div class="card profhead"><div class="row" style="gap:18px;flex-wrap:nowrap">${meAv("xl")}<div class="grow" style="min-width:0"><h2 style="margin:0 0 2px">${esc(me.full_name || me.email)}</h2><div class="sub ellip">${esc(me.email)}</div></div><button class="btn danger sm" data-act="signout">${ic("out")} Sign out</button></div>
    <h3 class="ph3">Profile picture</h3>
    <div class="seg avseg" role="tablist">${[["photo", "Photo"], ["avatar", "Avatar"]].map(([k, l]) => `<button class="${mode === k ? "on" : ""}" data-avmode="${k}" role="tab" aria-selected="${mode === k}">${l}</button>`).join("")}</div>
    <div class="avbody">${mode === "photo" ? `<div class="row" style="gap:8px"><label class="btn pri">${ic("up")} ${a.startsWith("data:") ? "Change photo" : "Upload a photo"}<input type="file" id="a-photo" accept="image/*" hidden></label>${a.startsWith("data:") ? rm("photo") : ""}</div><p class="sub" style="margin:8px 0 0">JPG or PNG. It is cropped to a circle.${a.startsWith("data:") ? "" : " Until you add one, your initials show."}</p>`
      : mode === "avatar" ? `<div class="avgrid">${PRESETS.map((_, i) => `<button class="avpick${cur === i ? " on" : ""}" data-avpick="${i}" aria-label="Avatar ${i + 1}" aria-pressed="${cur === i}">${presetSvg(i)}</button>`).join("")}</div>${cur >= 0 ? `<div style="margin-top:12px">${rm("avatar")}</div>` : `<p class="sub" style="margin:10px 0 0">Until you pick one, your initials show.</p>`}`
      : `<p class="sub" style="margin:0">Showing your initials. Upload a photo or pick an avatar to change it.</p>`}</div></div>
  <div class="card"><h2>Your account</h2><div class="fgrid"><label class="f w">Your name<input id="a-name" value="${esc(me.full_name)}"${allow("change_name") ? "" : " disabled"}></label><label class="f w">Email<input value="${esc(me.email)}" disabled></label></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-act="savename">Save name</button></div>
    ${me.has_title && jobTitles !== null ? `<div class="f w" style="margin-top:16px"><span>Job title</span><div class="jtrow"><b>${esc((titleOf(me.job_title_id) || {}).name || "Not set")}</b><span class="sub">Only your admin can change it.</span></div></div>` : ""}
    ${me.has_user ? `<div class="f w" style="margin-top:16px"><span>Username for signing in</span>${allow("change_username") ? `<div class="row nowrap"><input id="a-user" value="${esc(me.username || "")}" autocapitalize="none" spellcheck="false" aria-label="Username"><button class="btn" data-act="saveuser">Save username</button></div>` : `<input value="${esc(me.username || "")}" disabled aria-label="Username">`}</div>
    <p class="sub" style="margin:6px 0 0">Sign in with this or your email.${allow("change_username") ? " 3 to 30 letters, numbers, dots, dashes or underscores." : " Ask your admin to change it."}</p>` : ""}</div>
  </div><div class="stack">
  ${emailCard}
  ${allow("change_password") ? `<div class="card"><h2>Change password</h2><div class="fgrid"><label class="f w">Current password<input type="password" id="a-p0" autocomplete="current-password"></label><label class="f">New password<input type="password" id="a-p1" autocomplete="new-password"></label><label class="f">Repeat it<input type="password" id="a-p2" autocomplete="new-password"></label></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-act="savepw">Change password</button><span class="sub" style="font-size:12.5px">Forgot it? Sign out and use "Forgot password?"</span></div></div>` : `<div class="card"><h2>Password</h2><p class="sub" style="margin:-4px 0 0">To change your password, ask your admin.</p></div>`}
  ${allow("delete_account") ? `<div class="card danger-zone"><h2>Delete my account</h2><p class="sub" style="margin:-4px 0 10px">Removes your login and your whole tracker for good: tasks, team list, categories, templates and their history. Download a backup first if you may need any of it.</p>
    <button class="btn danger" data-act="delacct">${ic("x")} Delete my account</button></div>` : ""}
  </div></div>`;
}
function notifCard() {
  const has = "Notification" in window, perm = has ? Notification.permission : "unsupported";
  const sys = perm === "granted" ? `<label class="chk"><input type="checkbox" id="a-sys"${ls.get("tt-sys") !== "off" ? " checked" : ""}> Also alert me on this device when the tracker is in the background</label>`
    : perm === "denied" ? `<p class="sub" style="margin:0">Alerts on this device are blocked. Allow notifications for this site in your browser settings, then reload.</p>`
    : perm === "default" ? `<div class="row" style="gap:10px"><button class="btn" data-act="sysask">${ic("bell")} Allow alerts on this device</button><span class="sub">Shows them even when the tracker is in the background.</span></div>`
    : `<p class="sub" style="margin:0">This browser cannot show alerts outside the page. On iPhone, install the app first (Download app), then allow alerts here.</p>`;
  return `<div class="card" id="notifcard"><h2>Notifications</h2><div class="stack" style="gap:12px">
    <label class="chk"><input type="checkbox" id="a-pops"${ls.get("tt-pops") !== "off" ? " checked" : ""}> Pop up when a task goes overdue or a new task, checklist item or subtask is given to me</label>
    ${sys}<p class="tiny" style="margin:0">Alerts come while the tracker is open, in a tab or as the installed app, including in the background. Closed fully, it catches up the next time you open it.</p></div></div>`;
}
function viewSettings() {
  return `<div class="grid2"><div class="stack">
  <div class="card" id="catcard"><h2>Categories</h2><div class="row" style="gap:6px">${cats.map(c => `<span class="tag" style="padding:4px 4px 4px 10px;gap:4px">${esc(c.name)} <button class="btn icon ghost sm" style="width:24px;min-height:24px" data-delcat="${c.id}" aria-label="Remove ${esc(c.name)}">${ic("x")}</button></span>`).join("") || `<span class="sub">No categories yet.</span>`}</div>
    <div class="row" style="margin-top:10px;flex-wrap:nowrap"><input id="a-cat" placeholder="New category, e.g. CQA"><button class="btn" data-act="addcat">Add</button></div></div>
  ${allow("notifications") ? notifCard() : ""}</div>
  <div class="stack"><div class="card" id="data"><h2>Your data</h2><p class="sub" style="margin-top:-4px">Download a full backup now and then and keep it somewhere safe, such as OneDrive. If anything is ever lost, use <b>Restore from backup</b> with that file.</p>
    <div class="row"><button class="btn pri" data-act="backup">${ic("xls")} Download full backup</button><button class="btn" data-act="restore">${ic("up")} Restore from backup</button><button class="btn" data-act="export">${ic("xls")} Custom Excel export</button><button class="btn" data-act="import">${ic("up")} Import from Excel</button></div>${impUndoCard()}</div>
  <div class="card"><h2>How it works</h2><ol style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.7">
    <li>Your tracker is private. A person sees a task only when you tick "can see this task", and a checklist item only when you turn on its eye.</li>
    <li>Team members can be just names. Add their @dynolt.com email when you want to email them or let them sign in.</li>
    <li>You choose what each person can change on a task they can see: status, checklist, updates, due date and more. Only you see the change history.</li>
    <li>When you mark a task Completed, it closes straight away. When the person you gave it to marks it Completed from their own login, it stays open, marked "Awaiting validation", until you check the work and press <b>Validate &amp; close</b>.</li>
    <li>Only you can drop a task, and dropping needs a reason. Others can ask you to drop it. Closed work stays under the Closed tab.</li>
    <li>Repeating tasks create the next one when completed.</li>
    <li>"Blocked by" links a task to another that must finish first.</li>
    <li class="kbhint">Press <b>/</b> to search and <b>N</b> for a new task.</li></ol></div></div></div>`;
}
function viewMore() {
  const items = [["profile", "My profile", "Photo, account, password"], ["initiatives", "Initiatives", "Goals you are driving and the tasks behind them"], ["calendar", "Calendar", "Due dates by day"], ["reports", "Reports", "How the team is delivering"], ["production", "Production", "Production and dispatch plan, entries and reports"], ["team", "Team", "People you give tasks to"], ["templates", "Templates", "Reusable tasks"], ["settings", "Settings", "Categories, backup, how it works"]].filter(([k]) => !PAGE_PERM[k] || allow(k));
  if (isAdmin()) items.push(["admin.html", "Admin console", "Accounts, permissions, sign-up, email requests"]);
  return `<div class="tlist">${items.map(([k, l, s]) => `<a href="${k.endsWith(".html") ? k : "#" + k}" class="trow" style="grid-template-columns:28px 1fr;text-decoration:none;color:var(--ink)">${ic(k.endsWith(".html") ? "invite" : VIEWS[k][1])}<span><b>${l}</b><br><span class="sub">${s}</span></span></a>`).join("")}
    ${allow("install") ? `<button class="trow" data-act="install" style="grid-template-columns:28px 1fr;width:100%;text-align:left;background:none;border:0;color:var(--ink);font:inherit;cursor:pointer"${isStandalone() ? " hidden" : ""}>${ic("dl")}<span><b>Download app</b><br><span class="sub">Put the tracker on your home screen</span></span></button>` : ""}
    <button class="trow out" data-act="signout" style="grid-template-columns:28px 1fr;width:100%;text-align:left;background:none;border:0;color:var(--ink);font:inherit;cursor:pointer">${ic("out")}<span><b>Sign out</b><br><span class="sub">${esc(me.email)}</span></span></button></div>`;
}

/* =========================================================== task panel */
let draft = null;
function openPanel() { document.body.classList.add("p-open"); }
/* Back button: each history entry remembers the page, its filters and scroll position, and an open task.
   Opening a task adds an entry, so Back closes the task first and then returns to exactly where you were. */
let popIgnore = 0;
const panelOpen = () => document.body.classList.contains("p-open");
function snapState(extra) { return { tt: 1, v: view(), F: JSON.parse(JSON.stringify(F)), scope, teamSel, ini: iniSel, y: Math.round(window.scrollY || 0), layer: null, id: null, ...(extra || {}) }; }
/* each history entry gets a rising number, so a Back can be told apart from opening a new page */
const nextIx = () => { let n = 0; try { n = +sessionStorage.getItem("tt-ix") || 0; sessionStorage.setItem("tt-ix", ++n); } catch (e) { n = Date.now(); } return n; };
let curIx = 0;
function saveState() { if (!me) return; const st = history.state && history.state.tt ? history.state : {}; const ix = st.ix || nextIx(); curIx = ix; try { history.replaceState(snapState({ layer: st.layer || null, id: st.id || null, ix, ...(st.pd ? { pd: st.pd } : {}) }), ""); } catch (e) {} }
/* a new history entry inside the current page (used by Production's tabs, so Back steps through them) */
function pushHist(extra) { if (!me) return; try { saveState(); const ix = nextIx(); curIx = ix; history.pushState(snapState({ ix, ...(extra || {}) }), ""); } catch (e) {} }
let scrollT = 0; window.addEventListener("scroll", () => { clearTimeout(scrollT); scrollT = setTimeout(saveState, 150); }, { passive: true });
function closePanel(fromHistory) {
  const wasLayer = panelOpen() && history.state && history.state.layer === "panel";
  document.body.classList.remove("p-open"); editing = null; draft = null;
  if (fromHistory !== true && wasLayer) { popIgnore++; history.back(); }
}
async function openTask(id, preset) {
  histAll = false;
  const t0 = id ? tById(+id) : { id: null, no: "", title: "", category: "", priority: null, status: "Not Started", due_date: "", waiting_on: "", latest_update: "", person_id: null, owner_id: me.id, assignee_can_see: false, assignee_can: DEF_CAN.slice(), parent_id: null, validated: false, checklist: [], recurrence: null, blocked_by: null };
  if (!t0) return;
  editing = t0; draft = { ...t0, checklist: cl(t0).map(x => ({ ...x })), co_people: coP(t0), ...(preset || {}) };
  if (preset && preset.checklist) draft.checklist = preset.checklist.map(x => ({ text: x.text, done: false }));
  if (!id && !canAssign()) { draft.person_id = null; draft.co_people = []; draft.checklist.forEach(x => { delete x.person_id; delete x.share; }); }
  const replacing = panelOpen() && history.state && history.state.layer === "panel";
  drawPanel(preset); openPanel();
  if (!arguments[2]) { try { if (replacing) history.replaceState(snapState({ layer: "panel", id: id ? +id : null, ix: (history.state && history.state.ix) || curIx }), ""); else { saveState(); const ix = nextIx(); curIx = ix; history.pushState(snapState({ layer: "panel", id: id ? +id : null, ix }), ""); } } catch (e) {} }
  /* open at the top; on a keyboard device put the cursor in the update box without scrolling, on a phone don't pop the keyboard for an existing task */
  $("#pb").scrollTop = 0;
  const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
  setTimeout(() => { const f = id ? (fine ? $("#e-new") : null) : $("#e-title"); if (f) f.focus({ preventScroll: true }); }, 60);
  if (id) loadFiles(t0);
  if (id) loadHistory(t0);
}
function drawPanel(preset) {
  const t = draft, t0 = editing, own = mine(t0), isNew = !t0.id;
  const cn = k => isNew || can(t0, k), d_ = k => cn(k) ? "" : " disabled", upd = isNew || canAny(t0);
  $("#pt").textContent = isNew ? (t.parent_id ? "New subtask" : "New task") : `Task #${t0.no}${own ? "" : " · shared with you"}`;
  const others = tasks.filter(x => mine(x) && x.id !== t0.id && needsAction(x)).sort((a, b) => a.no - b.no);
  const c = t.checklist, cd = c.filter(x => x.done).length, P = parentOf(t);
  let h = "";
  if (P) h += `<a href="#tasks" class="plink" data-open="${P.id}">&#8627; Part of #${P.no} ${esc(P.title)}${P.owner_id !== me.id ? " (shared with you)" : ""}</a>`;
  else if (t.parent_id && parentInfo.has(t.parent_id)) { const q = parentInfo.get(t.parent_id); h += `<div class="plink sub">&#8627; Part of: <b>${esc(q.title)}</b>${q.person_name ? ` (${esc(q.person_name)}'s task)` : ""}${q.due_date ? `, due ${esc(fmt(q.due_date))}` : ""}</div>`; }
  else if (t.parent_id) h += `<div class="plink sub">&#8627; Part of a task you can no longer see</div>`;
  if (isNew && templates.length && !t.parent_id) h += `<label class="f" style="margin-bottom:14px">Start from a template<select id="e-tpl">${opt(templates.map(x => [x.id, x.name]), "", "Blank task")}</select></label>`;
  if (!isNew && dropReq(t0)) h += own ? `<div class="note err"><b>Drop requested</b>${t0.person_id ? ` by ${esc(pName(t0.person_id))}` : ""}. The reason is in the change history below. <div class="row" style="margin-top:8px"><button type="button" class="btn danger sm" data-act="dropok">Approve drop</button><button type="button" class="btn sm" data-act="dropno">Keep task</button></div></div>` : `<div class="note">You asked to drop this task. Waiting for the owner to confirm. <button type="button" class="linkb" data-act="dropcancel">Withdraw request</button></div>`;
  if (!isNew) h += frBanner(t0, own);
  if (!own && isMember(t0)) h += `<div class="note">A checklist item on this task is shared with you. You can tick <b>your</b> items and add updates; everything else is read only.</div>`;
  else if (!own) h += `<div class="note">${canArr(t0).length ? `Shared with you. You may: <b>${esc(rightsText(canArr(t0)))}</b>. Only the owner can change the assignee or validate it.` : "Shared with you as <b>view only</b>. You can read it but not change it."}${!allow("forward") ? "" : askFwd() ? ` To pass it on, use Ask to forward. ${esc(frOwnerName(t0))} approves first.` : " You can forward it to your own team."}</div>`;
  if (preset && preset.status === "Dropped") h += `<div class="note err">You are dropping this task. Write the reason in the update box, then Save. It stays under the Closed tab.</div>`;
  h += `<textarea class="ttl" id="e-title" rows="2" placeholder="What needs to be done?"${d_("title")}>${esc(t.title)}</textarea>
  ${isNew ? "" : `<div class="pills" role="radiogroup" aria-label="Status">${statOpts(t0).map(s => `<button type="button" data-st="${s}" class="${t.status === s ? "on" : ""}"${d_("status")}><i class="dot" style="background:${SCOL[s]}"></i>${s}</button>`).join("")}</div>`}
  <div class="fgrid">
    ${own && !canAssign() ? (t.person_id && !selfTask(t) ? `<label class="f">Assigned to<input value="${esc(pName(t.person_id))}" disabled></label>` : "") : `<label class="f">Assigned to${own ? `<select id="e-person_id">${opt(team().map(p => [p.id, p.name]), t.person_id || "", "Unassigned")}${newColleagues().length ? `<optgroup label="Colleagues with an account (joins your team)">${newColleagues().map(a => `<option value="acc:${esc(a.id)}">${esc(a.full_name || a.email)}</option>`).join("")}</optgroup>` : ""}</select>` : `<input value="You" disabled>`}</label>`}
    <label class="f${own && !canAssign() && !(t.person_id && !selfTask(t)) ? " w" : ""}">Category${own ? `<select id="e-category">${opt([...new Set([...allCats(), t.category].filter(Boolean))].map(x => [x, x]), t.category || "", "None")}</select>` : `<input id="e-category" value="${esc(t.category || "")}"${d_("category")}>`}</label>
    ${iniField(t, own)}
    ${own && coReady() && canAssign() ? coField(t) : !own && coNames(t).length ? `<div class="f w"><span>Also working on it</span><div class="cochips">${coNames(t).map(n => `<span class="cochip">${esc(n)}</span>`).join("")}</div></div>` : ""}
    <label class="f w">Due<span class="dt"><input type="date" id="e-due_date" value="${esc(t.due_date || "")}"${d_("due")}><input type="time" id="e-due_time" value="${esc((t.due_time || "").slice(0, 5))}" aria-label="Due time (optional)"${d_("due")}></span>${cn("due") ? `<span class="quick"><button type="button" data-due="0">Today</button><button type="button" data-due="1">Tomorrow</button><button type="button" data-due="7">+1 week</button><button type="button" data-due="30">+1 month</button></span>` : ""}</label>
    <label class="chk w"${cn("priority") ? "" : ' style="opacity:.6"'}><input type="checkbox" id="e-urgent"${urgentT(t) ? " checked" : ""}${d_("priority")}> ${ic("flag")} Urgent</label></div>`;
  /* one "Waiting on" covers both another task (#12) and anything else (a supplier, a PO, a person) */
  const bT = t.blocked_by && tById(t.blocked_by), waitVal = bT ? `#${bT.no} ${bT.title}` : (t.waiting_on || "");
  const links = own && allow("blocked_by"), rep = allow("recurring") || t.recurrence;
  const moreSet = [waitVal ? "waiting on" : "", t.recurrence ? "repeats" : ""].filter(Boolean);
  h += `<details class="more"${moreSet.length ? " open" : ""}><summary>More options <span class="sub">${moreSet.length ? esc(moreSet.join(", ")) : rep ? "waiting on, repeats" : "waiting on"}</span></summary><div class="fgrid">
    <label class="f w">Waiting on<input id="e-wait" value="${esc(waitVal)}"${links ? ' list="dl-wait"' : ""} placeholder="${links ? "A supplier, a PO, a person, or another task (type # to pick one)" : "Supplier, PO, a person..."}"${d_("waiting_on")}></label>
    ${links ? `<datalist id="dl-wait">${others.map(x => `<option value="${esc(`#${x.no} ${x.title.slice(0, 60)}`)}"></option>`).join("")}</datalist>` : ""}
    ${rep ? `<label class="f">Repeats<select id="e-recurrence"${own && allow("recurring") ? "" : " disabled"}>${opt(REPEAT, t.recurrence || "", null)}</select></label>` : ""}</div></details>`;
  /* everyone involved: main person, also working on it, checklist, subtasks, forwarded copies */
  if (!isNew) { const inv = involvement([t0]); if (inv.some(e => { const v = e.per.get(t0.id); return v.items.length || v.subs.length || v.fwd.length || v.fwdby.length; })) h += `<div class="sec"><h3>${ic("team")} People on this task <span class="sub">${inv.length}</span></h3><div class="invl">${inv.map(e => { const v = e.per.get(t0.id); const r = [];
      if (v.roles.has("main")) r.push("Main person"); if (v.roles.has("co")) r.push("Also working on it"); if (v.roles.has("owner")) r.push("Owner");
      if (v.items.length) r.push(pl(v.items.length, "checklist item")); if (v.subs.length) r.push(`Subtask${v.subs.length > 1 ? "s" : ""}: ${v.subs.map(k => esc(k.title)).join(", ")}`);
      if (v.fwd.length) r.push(`Got it from ${esc([...new Set(v.fwd.map(x => x.by_name))].join(", "))}: ${v.fwd.map(x => `${esc(x.title)} (${esc(x.status)}${x.due_date ? ", due " + esc(fmt(x.due_date)) : ""})`).join(", ")}`);
      if (v.fwdby.length) r.push(`Forwarded it to ${esc([...new Set(v.fwdby.map(x => x.person_name || "their team"))].join(", "))}`);
      return `<div class="invr">${av(e.name, 1)}<span class="grow"><b>${esc(e.name)}</b><span class="sub">${r.join(" · ")}</span></span>${e.email ? "" : `<span class="sub" title="No email saved">no email</span>`}</div>`; }).join("")}</div></div>`; }
  /* who can see it and what they can do */
  if (own) {
    const p = people.find(x => x.id === t.person_id);
    const who = [p, ...coP(draft || t).map(id => people.find(x => x.id === id))].filter(Boolean), wn = who.map(x => x.name).join(", ");
    if (p) h += `<div class="sec acc"><h3>${ic("lock")} ${esc(p.name)}'s access</h3>
      <label class="chk"><input type="checkbox" id="e-can_see"${t.assignee_can_see === false ? "" : " checked"}> ${esc(wn)} can see this task</label>
      ${who.some(x => !x.shared) ? `<p class="sub" style="margin:2px 0 8px">${t.assignee_can_see === false ? `Ticking this lets ${esc(who.filter(x => !x.shared).map(x => x.name).join(", "))} sign in with their email and see it.` : `${esc(who.filter(x => !x.shared).map(x => x.name).join(", "))} can sign in from the moment you save.`}</p>` : ""}
      <div class="rights"${t.assignee_can_see === false ? ' style="opacity:.5"' : ""}><div class="rh"><span class="sub">${esc(p.name)} may:</span><span class="grow"></span><button type="button" class="linkb" data-rset="none">None</button><button type="button" class="linkb" data-rset="def">Default</button><button type="button" class="linkb" data-rset="all">All</button></div>
      <div class="rgrid">${RIGHTS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-right="${k}"${canArr0(t).includes(k) ? " checked" : ""}${t.assignee_can_see === false ? " disabled" : ""}> ${esc(l)}</label>`).join("")}</div>
      <p class="tiny" style="margin:6px 0 0">Nothing ticked means view only. Only you can change the assignee, validate, drop or delete.</p></div></div>`;
  }
  /* checklist, each item optionally for a person */
  const tm = own ? team() : [];
  h += `<div class="sec"><h3>${ic("check")} Checklist <span class="sub">${c.length ? `${cd} of ${c.length} done` : isNew ? "quick steps you tick off" : ""}</span>${cn("checklist") && c.length && cd < c.length ? ` <button type="button" class="linkb" data-act="tickall">Tick all</button>` : ""}</h3>${c.length ? `<div class="prog"><i style="width:${cd / c.length * 100}%"></i></div>` : ""}<div class="cl">${c.map((x, i) => `<div class="cli${x.done ? " done" : ""}"><input type="checkbox" data-cli="${i}"${x.done ? " checked" : ""}${cn("checklist") || myItem(t0, x) ? "" : " disabled"} aria-label="Done"><span class="clt">${esc(x.text)}${myItem(t0, x) ? ` <span class="chip c-blue">yours</span>` : ""}${x.due ? ` <span class="chip ${!x.done && x.due < TODAY() ? "c-red" : ""}" title="Due">${esc(fmt(x.due))}</span>` : ""}${x.note ? ` <span class="sub" title="${esc(x.note)}">&#9998;</span>` : ""}</span>${t0.id && (own || cn("checklist") || myItem(t0, x)) ? `<button type="button" class="btn icon ghost sm cldet" data-cldet="${i}" title="Open this item: due date, remarks, person" aria-label="Open item">${ic("cal")}</button>` : ""}${own && tm.length ? `<select class="clp" data-clp="${i}" aria-label="Person for this item">${opt(tm.map(p => [p.id, p.name]), x.person_id || (mine(t) && guessItemPid(t, x)) || "", "Anyone")}</select>${(() => { const p = people.find(q => q.id === (x.person_id || guessItemPid(t, x))); if (!p || p.id === t.person_id) return "";
        if (p.see_parts && p.shared) return `<span class="cleye on locked" title="${esc(p.name)} sees every item you give them (Team page setting)">${ic("eye")}</span>`;
        return `<button type="button" class="cleye${x.share ? " on" : ""}" data-cleye="${i}" title="${x.share ? `${esc(p.name)} can see this task and tick this item. Tap to hide it from them` : `Let ${esc(p.name)} see this task and tick this item`}" aria-label="${x.share ? "Hide from" : "Show to"} ${esc(p.name)}" aria-pressed="${!!x.share}">${ic("eye")}</button>`; })()}` : itemWho(x) ? (x.person_email && !myPids().includes(x.person_id) ? `<a class="tag" href="mailto:${esc(x.person_email)}?subject=${encodeURIComponent("#" + t0.no + " " + t0.title + ": " + x.text)}" title="Email ${esc(itemWho(x))} (${esc(x.person_email)})">${ic("mail")} ${esc(itemWho(x))}</a>` : `<span class="tag">${esc(itemWho(x))}${myPids().includes(x.person_id) ? " (you)" : ""}</span>`) : ""}${cn("checklist") ? `<button type="button" data-clx="${i}" aria-label="Remove item">${ic("x")}</button>` : ""}</div>`).join("")}</div>
    ${cn("checklist") ? `<div class="row" style="margin-top:6px;flex-wrap:nowrap"><input id="e-clnew" placeholder="Add a checklist item and press Enter"><button type="button" class="btn" data-act="cladd">Add</button></div>` : ""}</div>`;
  /* new task: list subtasks now; they are created together with the task */
  if (isNew && !t.parent_id && allow("subtasks")) {
    const S = t._subs || [];
    h += `<div class="sec"><h3>${ic("tasks")} Subtasks <span class="sub">${S.length ? `${pl(S.length, "subtask")}, created with the task` : canAssign() ? "separate tasks with their own person, date and status" : "separate tasks with their own date and status"}</span></h3>
      ${S.length ? `<div class="nsubs">${S.map((x, i) => `<div class="nsub"><span class="no">${i + 1}</span><span class="grow"><b>${esc(x.title)}</b><span class="sub">${esc([x.person_id ? pName(x.person_id) : "", x.due_date ? "Due " + fmt(x.due_date) : "Same due date as the task"].filter(Boolean).join(" · "))}</span></span><button type="button" class="btn icon ghost sm" data-nsubdel="${i}" aria-label="Remove ${esc(x.title)}">${ic("x")}</button></div>`).join("")}</div>` : ""}
      <div class="nsubadd${canAssign() ? "" : " np"}"><input id="e-subnew" placeholder="Add a subtask and press Enter">${canAssign() ? `<select id="e-subwho" aria-label="Who does this subtask">${opt(team().map(p => [p.id, p.name]), "", "Anyone")}</select>` : ""}<input type="date" id="e-subdue" aria-label="Subtask due date"><button type="button" class="btn" data-act="nsubadd">Add</button></div></div>`;
  }
  /* subtasks */
  if (!isNew && (own || canBreak(t0))) {
    const K = own ? kids(t0) : myKids(t0), f = own ? fwd.get(t0.id) : null;
    h += `<div class="sec"><h3>${ic("tasks")} Subtasks <span class="sub">${K.length ? `${K.filter(k => k.status === "Completed").length} of ${K.length} done` : ""}</span></h3>
      ${K.length ? `<div class="subs">${K.sort((x, y) => x.no - y.no).map(k => `<a href="#tasks" data-open="${k.id}" class="subt"><span class="no">#${k.no}</span><span class="grow">${esc(k.title)}</span>${k.person_id ? av(pName(k.person_id), 1) : ""}${countdown(k)}</a>`).join("")}</div>` : ""}
      ${f ? `<div class="note" style="margin-top:8px">Forwarded into other people's trackers: <b>${f.done} of ${f.total} done</b>${f.overdue ? `, ${f.overdue} overdue` : ""}. You see progress only, not their tasks.</div>` : ""}
      ${own ? "" : `<p class="sub" style="margin:8px 0 0">Subtasks you add here go into your own tracker, linked to this task. The owner sees how many are done.</p>`}
      <div class="row" style="gap:8px;margin-top:8px"><button type="button" class="btn" data-act="addsub">${ic("plus")} Add subtask</button><button type="button" class="btn" data-act="splitsub">Split into several</button></div></div>`;
  }
  if (own && !isNew && allow("attachments")) h += `<div class="sec"><h3>${ic("clip")} Attachments <span class="sub">optional · up to ${MAX_MB} MB each</span></h3><div class="files" id="files"><span class="sub">Loading...</span></div><label class="btn" style="margin-top:4px">${ic("up")} Add files<input type="file" id="e-files" multiple hidden></label></div>`;
  /* people the task is shared with can open its files; the section shows only when there are some */
  else if (!own && !isNew) h += `<div class="sec" id="filesec" hidden><h3>${ic("clip")} Attachments</h3><div class="files" id="files"></div></div>`;
  if (own && t0.status === "Completed") h += `<label class="valbox"><input type="checkbox" id="e-validated"${t0.validated ? " checked" : ""}> <span><b>Validated</b>: I have checked this is really done${t0.validated_on ? ` (${esc(fmt(t0.validated_on))})` : ""}</span></label>`;
  if (!isNew) { const N = notesBy.get(t0.id) || []; h += `<div class="sec"><h3>Updates <span class="sub">${N.length ? pl(N.length, "update") + ", newest first" : ""}</span></h3>${N.length ? `<div class="hist updall">${N.map((n, i) => `<div${i === 0 ? ' class="latest"' : ""}><span>${esc(fmtTime(n.created_at))}${n.author_name ? " · " + esc(n.author_name) : ""}${i === 0 ? " · latest" : ""}</span>${esc(n.body)}</div>`).join("")}</div>` : t0.latest_update ? `<div style="font-size:13.5px">${esc(t0.latest_update)}</div>` : `<span class="sub">No updates yet.</span>`}</div>`; }
  if (cn("notes")) h += `<div class="sec"><label class="f">${preset && preset.status === "Dropped" ? "Reason for dropping" : "New update"}<textarea id="e-new" placeholder="What did they report? What did you check? Next step?"></textarea></label></div>`;
  /* change history is for the owner only; people the task is shared with still see updates */
  if (!isNew && own) h += `<div class="sec"><h3>${ic("list")} Change history <span class="sub">who changed what</span></h3><div class="hist hchg" id="hist"><span class="sub">Loading...</span></div></div>`;
  $("#pb").innerHTML = h;
  $("#pfoot").innerHTML = `${upd ? `<button class="btn pri" data-act="save">${isNew ? (t.parent_id ? "Create subtask" : "Create task") : "Save"}</button>` : `<button class="btn" data-act="close">Close</button>`}${!isNew && own && awaiting(t0) ? `<button class="btn brand" data-act="validate">${ic("check")} Validate &amp; close</button>` : ""}${!isNew && cn("status") && isOpen(t0) && t.status !== "Completed" ? `<button class="btn" data-act="done">Mark completed</button>` : ""}${!isNew && !own && isOpen(t0) && allow("forward") ? askFwd() ? (frMine(t0.id).some(r => r.status === "pending") ? "" : `<button class="btn" data-act="fwdask">${ic("up")} Ask to forward</button>`) : `<button class="btn" data-act="forward">${ic("up")} Forward</button>` : ""}${!isNew && isAssignee(t0) && can(t0, "status") && isOpen(t0) && !t0.drop_requested ? `<button class="btn ghost" data-act="dropask">Request to drop</button>` : ""}<span class="grow"></span>${!isNew ? `<div class="menu" id="pmenu"><button class="btn icon" data-act="pmenu" aria-label="More actions">${ic("more")}</button><div class="dd"><button data-act="mailone">${ic("mail")} Email this task</button>${own ? `<button data-act="savetplfrom">${ic("tpl")} Save as template</button><button data-act="dup">${ic("plus")} Duplicate</button><button data-act="del" class="danger">${ic("x")} Delete for good</button>` : allow("forward") && !askFwd() ? `<button data-act="forward">${ic("up")} Forward or split</button>` : ""}</div></div>` : ""}
  <div class="confirm" id="cf">Delete task #${t0.no} for good? Use Dropped to keep the record. <button class="btn danger sm" data-act="delyes">Delete</button><button class="btn sm" data-act="delno">Keep</button></div>`;
}
function syncDraft() {
  if (!draft) return;
  const g = k => $("#e-" + k);
  if (g("title")) draft.title = g("title").value;
  ["due_date", "due_time", "category", "recurrence"].forEach(k => { if (g(k)) draft[k] = g(k).value; });
  if (g("initiative_id")) draft.initiative_id = +g("initiative_id").value || null;
  if (g("wait")) { /* "#12 ..." picks task 12 (owner only); anything else is free text */
    const v = g("wait").value.trim(), m = v.match(/^#(\d+)\b/), cur = editing && editing.blocked_by && tById(editing.blocked_by);
    const pick = m && allow("blocked_by") && (!editing || mine(editing)) ? tasks.find(x => mine(x) && String(x.no) === m[1] && x.id !== draft.id) : null;
    if (pick) { draft.blocked_by = pick.id; draft.waiting_on = ""; }
    else if (cur && v === `#${cur.no} ${cur.title}`) { draft.blocked_by = cur.id; draft.waiting_on = editing.waiting_on || ""; }
    else { draft.blocked_by = null; draft.waiting_on = v; } }
  if (g("person_id")) draft.person_id = g("person_id").value ? +g("person_id").value : null;
  if (g("urgent")) { const was = !!(editing && urgentT(editing)); draft.priority = g("urgent").checked === was ? (editing ? editing.priority : null) : (g("urgent").checked ? "HIGH" : null); }
  if (g("can_see")) draft.assignee_can_see = g("can_see").checked;
  if ($("[data-right]")) draft.assignee_can = $$("[data-right]").filter(x => x.checked).map(x => x.dataset.right);
}
async function loadFiles(t) {
  const el = $("#files"); if (!el) return;
  const own = mine(t);
  try {
    const F2 = await api.files(t.owner_id, t.id); if (editing !== t || !$("#files")) return;
    $("#files").innerHTML = F2.map(f => `<div class="fi">${ic("clip")}<span>${esc(f.name.replace(/^\d+_/, ""))}</span><span class="tiny">${f.metadata && f.metadata.size ? Math.max(1, Math.round(f.metadata.size / 1024)) + " KB" : ""}</span><button class="btn sm" data-fopen="${esc(f.name)}">Open</button>${own ? `<button class="btn sm ghost" data-fdel="${esc(f.name)}" aria-label="Delete file">${ic("x")}</button>` : ""}</div>`).join("") || (own ? `<span class="sub">No files attached. Optional: add photos or reports if useful.</span>` : "");
    if (!own && $("#filesec")) $("#filesec").hidden = !F2.length;
  } catch (e) { if (own) el.innerHTML = `<span class="sub">Attachments could not load: ${esc(errMsg(e))}</span>`; }
}
let histAll = false;
async function loadHistory(t) {
  if (!mine(t)) return;
  try {
    const H = (await api.history(t.id)).filter(u => u.kind !== "note"); if (editing !== t || !$("#hist")) return;
    const show = histAll ? H : H.slice(0, 8);
    const fmtB = b => esc(b).replace(/(Reason: )(.*)$/, '<span class="rsn">$1$2</span>');
    $("#hist").innerHTML = show.map(u => `<div><span>${esc(fmtTime(u.created_at))} · <b>${esc(u.author_name || "System")}</b></span>${fmtB(u.body)}</div>`).join("") + (H.length > show.length ? `<button type="button" class="linkb" data-act="histall">Show all ${H.length} changes</button>` : "") || `<span class="sub">No changes yet.</span>`;
  } catch (e) { $("#hist").innerHTML = `<span class="sub">History could not load: ${esc(errMsg(e))}</span>`; }
}
/* Unsaved changes in the open task? Closing the task saves them instead of dropping them. */
function isDirty() {
  if (!editing || !draft) return false;
  syncDraft();
  if (($("#e-new")?.value || "").trim()) return true;
  const t = editing, d = draft;
  if (!t.id) return !!(d.title || "").trim();
  const n = v => v === undefined || v === "" ? null : v;
  const ck = a => JSON.stringify((a || []).map(x => [x.text, !!x.done, x.person_id || null]));
  if (ck(d.checklist) !== ck(cl(t))) return true;
  if ((d.title || "").trim() !== (t.title || "")) return true;
  if (mine(t) && JSON.stringify([...(d.co_people || [])].filter(id => id !== d.person_id).sort()) !== JSON.stringify(coP(t).sort())) return true;
  for (const k of ["due_date", "category", "recurrence", "waiting_on", "person_id", "blocked_by", "priority", "status"]) if (n(d[k]) !== n(t[k])) return true;
  if (tm5(n(d.due_time)) !== tm5(n(t.due_time)) && d.due_date) return true;
  if (mine(t) && (d.assignee_can_see !== false) !== (t.assignee_can_see !== false)) return true;
  return false;
}
function coField(t) {
  const cur = (draft.co_people || []).filter(id => people.some(p => p.id === id) && id !== draft.person_id);
  const left = team().filter(p => p.id !== draft.person_id && !cur.includes(p.id));
  return `<div class="f w"><span>Also working on it <span class="sub" style="font-weight:400">optional, more people on this task</span></span><div class="cochips">${cur.map(id => `<span class="cochip">${esc(pName(id))}<button type="button" data-corm="${id}" aria-label="Remove ${esc(pName(id))}">&times;</button></span>`).join("")}
    ${left.length || newColleagues().length ? `<select data-coadd aria-label="Add a person"><option value="">+ Add person</option>${left.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}${newColleagues().length ? `<optgroup label="Colleagues with an account (joins your team)">${newColleagues().map(a => `<option value="acc:${esc(a.id)}">${esc(a.full_name || a.email)}</option>`).join("")}</optgroup>` : ""}</select>` : cur.length ? "" : `<span class="sub">Add more people to your team first</span>`}</div></div>`;
}
/* Checklist items as small tasks: each can carry a due date and remarks, opens in its own editor, and can
   become a full subtask. They also show in each person's task area. */
function itemsFor(pred) {
  const out = [];
  tasks.filter(t => isOpen(t)).forEach(t => cl(t).forEach((x, i) => { if (!x.done && pred(t, x)) out.push({ t, x, i }); }));
  return out.sort((a, b) => (a.x.due || "9999") < (b.x.due || "9999") ? -1 : (a.x.due || "9999") > (b.x.due || "9999") ? 1 : urgency(a.t) - urgency(b.t));
}
function personItemsBlock() {
  if (F.view === "closed") return "";
  const fps = fv("person").map(Number).filter(Boolean);
  if (scope === "mine" && fps.length) return itemSection(`Checklist items for ${fps.map(pName).join(", ")}`, itemsFor((t, x) => mine(t) && fps.includes(itemPid(t, x))));
  if (scope === "shared") return itemSection("Your checklist items", itemsFor((t, x) => mine(t) ? selfPids().includes(itemPid(t, x)) : myItem(t, x)));
  return "";
}
function itemSection(title, list) {
  if (!list.length) return "";
  return `<div class="card itemsec"><h3>${ic("check")} ${esc(title)} <span class="sub">${list.length}</span></h3>${list.map(({ t, x, i }) => {
    const od = x.due && x.due < TODAY();
    return `<div class="irow" data-item="${t.id}:${i}"><input type="checkbox" data-itick="${t.id}:${i}" aria-label="Done"${mine(t) || can(t, "checklist") || myItem(t, x) ? "" : " disabled"}><span class="grow"><b>${esc(x.text)}</b><span class="sub">in ${esc(t.title)}${t.person_id ? ` · ${esc(pName(t.person_id))}'s task` : ""}${x.note ? ` · ${esc(x.note)}` : ""}</span></span>${x.due ? `<span class="chip ${od ? "c-red" : ""}">${od ? "Overdue " : "Due "}${esc(fmt(x.due))}</span>` : `<span class="sub nodue">No due date</span>`}</div>`;
  }).join("")}</div>`;
}
function openItem(tid, i) {
  const inPanel = editing && editing.id === tid && draft && panelOpen();
  const t = tById(tid); if (!t) return;
  const x = (inPanel ? draft.checklist : cl(t))[i]; if (!x) return;
  const own = mine(t), full = own || can(t, "checklist"), tick = full || myItem(t, x);
  const pid = itemPid(t, x);
  openModal("Checklist item", `<p class="sub" style="margin:-4px 0 12px">In <b>${esc(t.title)}</b>${t.person_id ? `, ${esc(pName(t.person_id))}'s task` : ""}</p>
    <div class="fgrid">
      <label class="f w">Item<input id="it-text" value="${esc(x.text)}"${full ? "" : " disabled"}></label>
      ${own && canAssign() ? `<label class="f">Person<select id="it-person">${opt(team().map(p => [p.id, p.name]), pid || "", "Anyone")}</select></label>` : `<label class="f">Person<input value="${esc(pid ? pName(pid) || x.person_name || "" : "Anyone")}" disabled></label>`}
      <label class="f">Due date<input id="it-due" type="date" value="${esc(x.due || "")}"${full ? "" : " disabled"}></label>
      <label class="f w">Remarks<textarea id="it-note" rows="3"${full ? "" : " disabled"} placeholder="Latest status, what is pending">${esc(x.note || "")}</textarea></label>
      <label class="chk w"><input type="checkbox" id="it-done"${x.done ? " checked" : ""}${tick ? "" : " disabled"}> Done</label>
    </div>`,
    `${full || tick ? `<button class="btn pri" data-act="itsave" data-it="${tid}:${i}">Save item</button>` : ""}${inPanel ? "" : `<button class="btn" data-act="itopen" data-it="${tid}:${i}">Open the task</button>`}${own ? `<button class="btn ghost" data-act="itsub" data-it="${tid}:${i}" title="Turn it into a full task under this one, with status, updates and attachments">Make it a subtask</button>` : ""}`);
}
async function itemSave(tid, i) {
  const t = tById(tid); if (!t) return;
  const inPanel = editing && editing.id === tid && draft && panelOpen();
  const base = inPanel ? draft.checklist : cl(t).map(y => ({ ...y }));
  const x = { ...base[i] }; if (!x) return;
  const own = mine(t), full = own || can(t, "checklist");
  if (full) { const tx = $("#it-text").value.trim(); if (!tx) return toast("The item cannot be empty"); x.text = tx; const d = $("#it-due").value; if (d) x.due = d; else delete x.due; const n = $("#it-note").value.trim(); if (n) x.note = n; else delete x.note; }
  if (own && $("#it-person")) { const v = +$("#it-person").value || null; if (v) x.person_id = v; else { delete x.person_id; delete x.share; } }
  x.done = $("#it-done").checked;
  const next = base.map((y, k) => k === i ? x : y);
  if (inPanel) { draft.checklist = next; closeModal(); redrawKeep(); toast("Item updated. It is saved with the task"); return; }
  try { await api.updateTask(t.id, { checklist: next }); closeModal(); await reload(); toast("Item saved"); } catch (e) { toast(friendly(e)); }
}
async function itemToSub(tid, i) {
  const t = tById(tid); if (!t || !mine(t)) return;
  const inPanel = editing && editing.id === tid && draft && panelOpen();
  if (inPanel && isDirty()) { closeModal(); await save(); }
  const t2 = tById(tid) || t, list = cl(t2).map(y => ({ ...y })), x = list[i]; if (!x) return;
  try {
    const nt = await api.insertTask({ title: x.text, person_id: itemPid(t2, x) || null, owner_id: me.id, parent_id: t2.id, category: t2.category || null, status: x.done ? "Completed" : "Not Started", due_date: x.due || null });
    if (x.note) await api.addNote(nt.id, x.note);
    list.splice(i, 1); await api.updateTask(t2.id, { checklist: list });
    closeModal(); if (panelOpen()) closePanel(); await reload(); toast(`"${x.text}" is now a subtask of ${t2.title}`); openTask(nt.id);
  } catch (e) { toast(friendly(e)); }
}
/* Ticking "can see this task" is enough: people on it get sign-in, and anyone without an email is asked for it. */
/* Colleagues who already have an account: matched by name, or picked straight from the person list. */
const accFor = p => { if (!p || !sugg.length) return null; const k = nmKey(p.name); if (!k) return null; const ex = sugg.filter(a => nmKey(a.full_name) === k); if (ex.length === 1) return ex[0];
  const nr = sugg.filter(a => k.length >= 5 && nmKey(a.full_name).length >= 5 && near1(nmKey(a.full_name), k)); return nr.length === 1 ? nr[0] : null; };
const newColleagues = () => sugg.filter(a => a.email && !people.some(p => p.owner_id === me.id && (p.email || "").toLowerCase() === a.email.toLowerCase()));
async function addColleague(id) {
  const a = sugg.find(x => x.id === id); if (!a) return null;
  const ex = people.find(p => p.owner_id === me.id && (p.email || "").toLowerCase() === a.email.toLowerCase()); if (ex) return ex.id;
  const r = await api.addPerson({ name: a.full_name || a.email.split("@")[0], email: a.email.toLowerCase(), shared: false });
  await reload(); const np = people.find(p => p.owner_id === me.id && (p.email || "").toLowerCase() === a.email.toLowerCase());
  return np ? np.id : (r && r.id) || null;
}
const sightPeople = d => [d.person_id, ...((d.co_people || []).filter(id => id !== d.person_id))].map(id => people.find(p => p.id === id)).filter(Boolean);
let SIGHT_CB = null;
function askSightEmails(list, cb) {
  SIGHT_CB = cb || null;
  const dom = (site && site.allowed_domain) || (rules && rules.domain) || "dynolt.com";
  openModal("Email to sign in with", `<p style="margin-top:0">${list.length === 1 ? `${esc(list[0].name)} needs` : "These people need"} a company email to sign in and see this task. This is asked only once.</p>
    <div class="fgrid">${list.map(p => `<label class="f w">${esc(p.name)}<input type="email" data-sight="${p.id}" placeholder="name@${esc(dom)}"></label>`).join("")}</div>
    <p class="sub" style="margin:10px 0 0">You can change it later from Edit on the Team page.</p>`,
    `<button class="btn pri" data-act="sightok">Save and let them see it</button><button class="btn" data-act="sightno">Cancel</button>`);
}
async function sightOk() {
  const dom = (site && site.allowed_domain) || (rules && rules.domain) || "dynolt.com", ins = $$("[data-sight]");
  for (const i of ins) { const v = i.value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { i.focus(); return toast("Enter a valid email for each person"); } if (!v.endsWith("@" + dom)) { i.focus(); return toast(`Use an @${dom} email: only those can sign in`); }
    if (people.some(p => p.owner_id === me.id && p.id !== +i.dataset.sight && (p.email || "").toLowerCase() === v)) { i.focus(); return toast("Another team member already has that email"); } }
  try { for (const i of ins) { const id = +i.dataset.sight, v = i.value.trim().toLowerCase(); await api.updatePerson(id, { email: v, shared: true }); const p = people.find(x => x.id === id); if (p) { p.email = v; p.shared = true; } }
    closeModal(); if (SIGHT_CB) { const cb = SIGHT_CB; SIGHT_CB = null; cb(); return; } if (draft) { draft.assignee_can_see = true; redrawKeep(); } toast("Saved. They can sign in with that email and see this task once you save it"); } catch (e) { toast(friendly(e)); }
}
function sightNo() { closeModal(); if (SIGHT_CB) { SIGHT_CB = null; return; } if (draft) { draft.assignee_can_see = false; redrawKeep(); } }
/* For split, forward and other bulk paths: turn on sign-in for those with an email; name those without one. */
async function grantSight(pids) {
  const ps = [...new Set(pids)].map(id => people.find(p => p.id === id)).filter(Boolean), on = ps.filter(p => p.email && !p.shared), none = ps.filter(p => !p.email);
  for (const p of on) { try { await api.updatePerson(p.id, { shared: true }); p.shared = true; } catch (e) {} }
  return (on.length ? ` ${on.map(p => p.name).join(", ")} can now sign in and see it.` : "") + (none.length ? ` ${none.map(p => p.name).join(", ")} ${none.length === 1 ? "has" : "have"} no email yet: add it from Edit on the Team page so they can sign in.` : "");
}
const seeTick = id => `<label class="chk" style="margin-top:12px"><input type="checkbox" id="${id}"> Let them see ${id === "sp-see" ? "these tasks" : "it"} when they sign in</label>`;
async function ensureSight(d) {
  if (d.assignee_can_see === false) return "";
  const on = sightPeople(d).filter(p => p.email && !p.shared);
  for (const p of on) { try { await api.updatePerson(p.id, { shared: true }); p.shared = true; } catch (e) {} }
  return on.length ? ` ${on.map(p => p.name).join(", ")} can now sign in and see it.` : "";
}
function closeOrSave(fromHistory) { if (panelOpen() && isDirty()) { save(); return; } closePanel(fromHistory); }
async function save(extra) {
  syncDraft();
  const t = editing, d = draft, own = mine(t), note = ($("#e-new")?.value || "").trim();
  const btn = $('[data-act="save"]'); if (btn) btn.disabled = true;
  try {
    if (!t.id) {
      if (!d.title.trim()) { toast("Write what needs to be done first. A task cannot be saved without it"); $("#e-title").focus(); return; }
      if (!d._force && !d.parent_id) { const m = findMatch(d.title, tasks.filter(mine)); if (m) { dupModal(m, { person_id: d.person_id, category: d.category, due_date: d.due_date, due_time: d.due_date ? d.due_time : "", waiting_on: d.waiting_on, priority: d.priority, recurrence: d.recurrence, status: d.status, checklist: d.checklist, _subs: d._subs, notes: note ? [note] : [] }); return; } }
      const row = { title: d.title.trim(), category: d.category || null, priority: d.priority || null, status: d.status || "Not Started", due_date: d.due_date || null, due_time: d.due_date && d.due_time ? d.due_time : null, waiting_on: d.waiting_on || null, person_id: d.person_id || null, owner_id: me.id, recurrence: d.recurrence || null, blocked_by: d.blocked_by || null, checklist: d.checklist, assignee_can_see: d.assignee_can_see !== false, assignee_can: d.assignee_can || DEF_CAN };
      if (d.parent_id) row.parent_id = d.parent_id;
      if (d.initiative_id) row.initiative_id = d.initiative_id;
      const co = (d.co_people || []).filter(id => id !== d.person_id); if (co.length) row.co_people = co;
      const sightMsg = await ensureSight(d);
      const n = await api.insertTask(row);
      if (note) await api.addNote(n.id, note);
      const pend = ($("#e-subnew")?.value || "").trim(); /* typed but not added yet */
      const subs = [...(d._subs || []), ...(pend ? [{ title: pend, person_id: ($("#e-subwho") ? +$("#e-subwho").value || null : null), due_date: $("#e-subdue").value || null }] : [])].filter(x => x.title.trim()); let subFail = 0;
      for (const x of subs) {
        try { await api.insertTask({ title: x.title.trim(), parent_id: n.id, owner_id: me.id, person_id: x.person_id || null, status: "Not Started", category: row.category, due_date: x.due_date || row.due_date, due_time: x.due_date ? null : row.due_time, assignee_can_see: false, assignee_can: DEF_CAN }); }
        catch (e) { subFail++; }
      }
      closePanel(); await reload();
      toast(`Task #${n.no} created${subs.length ? ` with ${pl(subs.length - subFail, "subtask")}` : ""}.${subFail ? ` ${pl(subFail, "subtask")} could not be added; add ${subFail > 1 ? "them" : "it"} from the task.` : ""}${sightMsg}`);
      return;
    }
    if (!canAny(t) && !isMember(t)) { closePanel(); return; }
    const dueT = d.due_date && d.due_time ? (d.due_time.length === 5 ? d.due_time + ":00" : d.due_time) : null;
    let patch = {};
    if (can(t, "status")) patch.status = d.status;
    if (can(t, "waiting_on")) patch.waiting_on = d.waiting_on || null;
    if (can(t, "checklist") || (isMember(t) && cl(t).some(x => myItem(t, x)))) patch.checklist = own ? d.checklist.map(x => x.person_id && pName(x.person_id) ? { ...x, person_name: pName(x.person_id) } : x) : d.checklist;
    if (can(t, "title")) patch.title = d.title.trim() || t.title;
    if (can(t, "category")) patch.category = d.category || null;
    if (can(t, "priority")) patch.priority = d.priority || null;
    if (can(t, "due")) { patch.due_date = d.due_date || null; patch.due_time = dueT; }
    if (own) {
      Object.assign(patch, { title: d.title.trim(), person_id: d.person_id || null, recurrence: d.recurrence || null, blocked_by: d.blocked_by || null, ...(iniOk ? { initiative_id: d.initiative_id || null } : {}), assignee_can_see: d.assignee_can_see !== false, assignee_can: d.assignee_can || canArr0(t) });
      if ($("#e-validated")) patch.validated = $("#e-validated").checked;
      if (Array.isArray(t.co_people)) { const co = [...new Set((d.co_people || []).filter(id => id !== patch.person_id))].sort((a, b) => a - b); if (JSON.stringify(co) !== JSON.stringify(coP(t).sort((a, b) => a - b))) patch.co_people = co; }
      if (!patch.title) { toast("The task cannot be empty"); return; }
    }
    Object.assign(patch, extra || {});
    if (patch.status === "Dropped" && t.status !== "Dropped" && !note) { toast("Write the reason for dropping in the update box, then Save"); $("#e-new")?.focus(); return; }
    if (patch.status === "Completed" && t.status !== "Completed") {
      const ck = patch.checklist || cl(t), op = ck.filter(x => !x.done);
      if (op.length) {
        if (!(can(t, "checklist"))) { toast(`Tick every checklist item first (${op.length} open). You may not tick them on this task`); return; }
        const go = await askConfirm(`Complete #${t.no}?`, `<p style="margin-top:0">A task can be completed only when its whole checklist is ticked. Still open: <b>${op.map(x => esc(x.text) + (itemWho(x) ? ` (${esc(itemWho(x))})` : "")).join(", ")}</b>.</p>`, op.length === 1 ? "Tick it and complete" : `Tick all ${op.length} and complete`);
        if (!go) return;
        patch.checklist = ck.map(x => ({ ...x, done: true }));
      }
      if (blockedT(t)) toast(`Note: #${blockedT(t).no} it depends on is still open`);
    }
    const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    for (const k of Object.keys(patch)) if (same(patch[k], t[k]) || (k === "due_time" && tm5(patch[k]) === tm5(t[k])) || (k === "validated" && !patch[k] && !t[k]) || (k === "assignee_can" && sameSet(patch[k] || [], canArr0(t)))) delete patch[k];
    const changed = Object.keys(patch).length > 0;
    const imp = importantChanges(t, patch);
    if (imp.length) { const r = await askReason(imp, `#${t.no}`); if (!r) return; patch = withReason(patch, r); }
    const sightMsg2 = own ? await ensureSight(d) : "";
    if (changed) await api.updateTask(t.id, patch);
    if (note) await api.addNote(t.id, note);
    const big = patch.status !== t.status || (!!patch.validated) !== (!!t.validated);
    closePanel(); await reload();
    toast(patch.validated && !t.validated ? `#${t.no} validated and closed` : patch.status === "Dropped" && t.status !== "Dropped" ? `#${t.no} dropped. It is under the Closed tab` : patch.status === "Completed" && t.status !== "Completed" ? `#${t.no} ${own ? "completed and closed" : "marked completed. It stays open until the owner validates it"}${t.recurrence ? ". Next one created" : ""}` : changed || note ? "Saved" + (sightMsg2 ? "." + sightMsg2 : "") : "No changes", changed && big ? undoTo(t) : null);
  } catch (e) { toast(errMsg(e)); }
  finally { if (btn) btn.disabled = false; }
}
/* A task is completed only when its checklist is done. Offer to tick the open items in the same step. */
const openItems = t => cl(t).filter(x => !x.done).length;
const allTicked = t => cl(t).map(x => ({ ...x, done: true }));
async function completeTasks(list, silent) {
  list = list.filter(t => isOpen(t) && t.status !== "Completed");
  if (!list.length) return toast("Nothing to complete");
  const blocked = list.filter(t => !can(t, "status") || (openItems(t) && !can(t, "checklist")));
  const ok = list.filter(t => !blocked.includes(t)), open = ok.reduce((n, t) => n + openItems(t), 0);
  if (!ok.length) return toast(blocked.length === 1 ? `You cannot complete #${blocked[0].no}: ${!can(blocked[0], "status") ? "you may not change its status" : "its checklist has open items you may not tick"}` : "You may not complete these tasks");
  if (open) {
    const go = await askConfirm(ok.length === 1 ? `Complete #${ok[0].no}?` : `Complete ${ok.length} tasks?`, `<p style="margin-top:0">A task can be completed only when its whole checklist is ticked. <b>${pl(open, "checklist item")}</b> ${open === 1 ? "is" : "are"} still open:</p><div class="tlist" style="max-height:220px;overflow:auto;padding:6px 12px">${ok.filter(openItems).map(t => `<div style="padding:5px 0"><b>#${t.no} ${esc(t.title)}</b><div class="sub">${cl(t).filter(x => !x.done).map(x => esc(x.text) + (itemWho(x) ? ` (${esc(itemWho(x))})` : "")).join(" · ")}</div></div>`).join("")}</div><p class="sub" style="margin:10px 0 0">Make sure the work is really done, then tick them all and complete.</p>${blocked.length ? `<p class="sub">${pl(blocked.length, "task")} will be skipped because you may not complete ${blocked.length === 1 ? "it" : "them"}.</p>` : ""}`, open === 1 ? "Tick it and complete" : `Tick all ${open} and complete`);
    if (!go) return false;
  }
  const done = [];
  try {
    for (const t of ok) { await api.updateTask(t.id, openItems(t) ? { checklist: allTicked(t), status: "Completed" } : { status: "Completed" }); done.push(t); }
  } catch (e) { toast(errMsg(e)); }
  await reload();
  if (done.length && !silent) toast(done.length === 1 ? `#${done[0].no} completed${mine(done[0]) ? " and closed" : ". The owner will validate it"}` : `${done.length} tasks completed${done.every(mine) ? " and closed" : ". Tasks from other trackers wait for their owner to validate"}`, done.length === 1 && !openItems(done[0]) ? undoTo(done[0]) : null);
  return true;
}
async function quickStatus(t, s) {
  if (s === "Completed") { const r = await completeTasks([t]); if (r === false) render(); return; }
  try { await api.updateTask(t.id, { status: s }); await reload(); toast(`#${t.no} ${s === "Completed" ? (mine(t) ? "completed and closed" : "moved to Completed. It stays open until the owner validates it") : "moved to " + s}`, undoTo(t)); } catch (e) { toast(errMsg(e)); render(); }
}
async function quickValidate(id) {
  const t = tById(+id); if (!t) return;
  try { await api.updateTask(t.id, { validated: true }); await reload(); toast(`#${t.no} validated and closed`, undoTo(t)); } catch (e) { toast(errMsg(e)); }
}


/* =========================================================== duplicates: match and merge */
const normT = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function bigr(s) { s = s.replace(/ /g, ""); const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const b = s.slice(i, i + 2); m.set(b, (m.get(b) || 0) + 1); } return m; }
function simil(a, b) {
  if (a === b) return 1; if (a.length < 3 || b.length < 3) return 0;
  const A = bigr(a), B = bigr(b); let i = 0, na = 0, nb = 0;
  for (const v of A.values()) na += v; for (const v of B.values()) nb += v; for (const [k, v] of A) i += Math.min(v, B.get(k) || 0);
  return 2 * i / (na + nb);
}
const SIM = 0.88; /* catches small spelling differences such as clearence / clearance */
function findMatch(title, pool, exceptId) {
  const k = normT(title); if (!k) return null; let best = null, bs = 0;
  for (const t of pool) { if (t.id === exceptId) continue; const s = simil(k, normT(t.title)) + (needsAction(t) ? 0.001 : 0); if (s > bs) { bs = s; best = t; } }
  return bs >= SIM ? best : null;
}
const normNote = s => normT(String(s || "").replace(/^\[[^\]]*\]\s*/, ""));
/* What an incoming task (typed or imported) would add to or change in an existing one. */
function diffInto(e, inc) {
  const items = [], has = v => v !== undefined && v !== null && v !== "";
  const push = (key, label, from, to, val, kind) => items.push({ key, label, from, to, val, kind, on: kind === "add" });
  if (inc.person_id || inc.personName) {
    const toName = inc.person_id ? pName(inc.person_id) : inc.personName;
    if (!e.person_id) push("person_id", "Assigned to", "", toName, inc.person_id || "__new:" + inc.personName, "add");
    else if (normT(pName(e.person_id)) !== normT(toName)) push("person_id", "Assigned to", pName(e.person_id), toName, inc.person_id || "__new:" + inc.personName, "change");
  }
  if (has(inc.category)) { if (!e.category) push("category", "Category", "", inc.category, inc.category, "add"); else if (normT(e.category) !== normT(inc.category)) push("category", "Category", e.category, inc.category, inc.category, "change"); }
  if (has(inc.due_date)) { if (!e.due_date) push("due_date", "Due date", "", fmt(inc.due_date), inc.due_date, "add"); else if (e.due_date !== inc.due_date) push("due_date", "Due date", fmt(e.due_date), fmt(inc.due_date), inc.due_date, "change"); }
  if (has(inc.due_time)) { const it = inc.due_time.slice(0, 5); if (!e.due_time) push("due_time", "Due time", "", hm(it), it + ":00", "add"); else if (e.due_time.slice(0, 5) !== it) push("due_time", "Due time", hm(e.due_time), hm(it), it + ":00", "change"); }
  if (has(inc.waiting_on)) { if (!e.waiting_on) push("waiting_on", "Waiting on", "", inc.waiting_on, inc.waiting_on, "add"); else if (normT(e.waiting_on) !== normT(inc.waiting_on)) push("waiting_on", "Waiting on", e.waiting_on, inc.waiting_on, inc.waiting_on, "change"); }
  if (inc.priority === "HIGH" && e.priority !== "HIGH") push("priority", "Urgent", "", "Yes", "HIGH", "add");
  if (has(inc.recurrence) && inc.recurrence !== e.recurrence) push("recurrence", "Repeats", e.recurrence ? REPEAT.find(r => r[0] === e.recurrence)[1] : "", REPEAT.find(r => r[0] === inc.recurrence)[1], inc.recurrence, e.recurrence ? "change" : "add");
  if (has(inc.status) && inc.status !== "Not Started" && inc.status !== e.status) push("status", "Status", e.status, inc.status, inc.status, "change");
  const haveCl = new Set(cl(e).map(x => normT(x.text))), newCl = (inc.checklist || []).filter(x => !haveCl.has(normT(x.text)));
  if (newCl.length) push("checklist", "Checklist", "", `+${pl(newCl.length, "item")}: ${newCl.map(x => x.text).join("; ")}`, newCl, "add");
  const haveN = new Set([...(notesBy.get(e.id) || []).map(n => normNote(n.body)), normNote(e.latest_update)]), seen = new Set();
  const newN = (inc.notes || []).filter(b => { const k = normNote(b); if (!k || haveN.has(k) || seen.has(k)) return false; seen.add(k); return true; });
  if (newN.length) push("notes", "Updates", "", newN.length === 1 ? newN[0] : `+${pl(newN.length, "update")} (latest: ${newN[newN.length - 1]})`, newN, "add");
  return items;
}
async function applyMerge(e, items, peopleCache, reason) {
  const patch = {}; let notes = [];
  for (const it of items.filter(x => x.on)) {
    if (it.key === "notes") { notes = it.val; continue; }
    if (it.key === "checklist") { patch.checklist = [...cl(e), ...it.val.map(x => ({ text: x.text, done: false }))]; continue; }
    if (it.key === "person_id" && String(it.val).startsWith("__new:")) {
      const nm = it.val.slice(6), key = nm.toLowerCase();
      let pid = peopleCache && peopleCache.get(key); if (!pid) { const p = await api.addPerson({ name: nm }); pid = p.id; if (peopleCache) peopleCache.set(key, pid); }
      patch.person_id = pid; continue;
    }
    patch[it.key] = it.val;
  }
  if (patch.due_time && !patch.due_date && !e.due_date) delete patch.due_time;
  if (Object.keys(patch).length) await api.updateTask(e.id, importantChanges(e, patch).length ? withReason(patch, reason || "Updated from a duplicate entry") : patch);
  if (notes.length) await api.addNotes(e.id, notes);
  return Object.keys(patch).length + notes.length;
}
const diffRow = it => `<label class="chk dif"><input type="checkbox" data-dif="${it.i}"${it.on ? " checked" : ""}> <span><b>${esc(it.label)}</b>: ${it.from ? `<s>${esc(it.from)}</s> to ` : ""}${esc(it.to)}${it.kind === "change" ? ` <span class="chip c-soon">replaces existing</span>` : ""}</span></label>`;

/* Manual entry: warn before creating a second copy of a task. */
let DUP = null;
function dupModal(e, inc) {
  const items = diffInto(e, inc).map((x, i) => ({ ...x, i }));
  DUP = { e, inc, items };
  const who = e.person_id ? pName(e.person_id) : "Unassigned";
  openModal(`Already in your tracker: #${e.no}`, `<p style="margin-top:0">This looks like task <b>#${e.no} ${esc(e.title)}</b> (${esc(who)}, ${esc(e.status)}${e.due_date ? ", due " + esc(dueText(e)) : ""}${needsAction(e) ? "" : ", closed"}).</p>
    ${items.length ? `<p class="sub" style="margin:0 0 6px">Tick what to add to #${e.no}. New information is ticked; anything that would replace an existing value is not.</p><div class="difs">${items.map(diffRow).join("")}</div>` : `<div class="note">Nothing new to add. Everything you entered is already on #${e.no}.</div>`}`,
    `${items.length ? `<button class="btn pri" data-act="dupmerge">Update #${e.no}</button>` : `<button class="btn pri" data-act="dupopen">Open #${e.no}</button>`}<button class="btn" data-act="dupnew">Create a new task anyway</button><button class="btn ghost" data-act="dupcancel">Back</button>`);
}

/* =========================================================== subtasks and forwarding */
let SPL = null;
/* Forwarding extras: an optional note and files that go onto every forwarded task */
let FX = { note: "", files: [] };
const fxReset = () => { FX = { note: "", files: [] }; };
function fxHtml() {
  return `<div class="fx"><label class="f">Note for the person <span class="sub" style="font-weight:400">(optional, added as the first update)</span><textarea id="fx-note" rows="3" placeholder="Context, instructions or what you need back">${esc(FX.note)}</textarea></label>
    <div class="f"><span>Attachments <span class="sub" style="font-weight:400">(optional, up to ${MAX_MB} MB each)</span></span>
    <div class="row" style="gap:8px;flex-wrap:wrap"><label class="btn sm">${ic("clip")} Add files<input type="file" id="fx-files" multiple hidden></label>
    ${FX.files.map((f, i) => `<span class="chip fxf">${esc(f.name)} <button type="button" class="btn ghost icon sm" data-fxrm="${i}" aria-label="Remove ${esc(f.name)}">${ic("x")}</button></span>`).join("")}</div></div></div>`;
}
const fxSync = () => { const n = $("#fx-note"); if (n) FX.note = n.value; };
async function fxApply(taskIds) {
  fxSync(); const note = FX.note.trim(), files = FX.files; let failed = 0;
  for (const id of taskIds) {
    if (note) { try { await api.addNote(id, note); } catch (e) { failed++; } }
    for (const f of files) { try { await api.upload(me.id, id, f); } catch (e) { failed++; } }
  }
  return failed;
}
/* ---------- forward requests ----------
   Without "forward without approval" (or without "give tasks to other people"), someone given a task
   asks its owner to pass it on. The owner approves (a linked task for the colleague is made in the
   owner's tracker) or declines with a reason. */
const askFwd = () => fwdOk && allow("forward") && !(allow("forward_free") && canAssign());
const frOwnerName = t => { const o = sugg.find(x => x.id === t.owner_id); return o ? o.full_name || o.email : "the person who gave it to you"; };
const frToDecide = () => fwdReqs.filter(r => r.status === "pending" && r.requested_by !== me.id && (tById(r.task_id) || {}).owner_id === me.id);
const frMine = id => fwdReqs.filter(r => r.task_id === id && r.requested_by === me.id);
function fwdAskModal(t) {
  const list = sugg.filter(a => a.id !== me.id && a.id !== t.owner_id).sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
  if (!list.length) { toast("No colleague has an account yet to pass it to"); return; }
  FRT = t;
  openModal(`Ask to forward #${t.no}`, `<p style="margin-top:0"><b>#${t.no} ${esc(t.title)}</b></p>
    <p class="sub" style="margin:0 0 12px">${esc(frOwnerName(t))} gave you this task, so they approve before it goes to someone else.</p>
    <label class="f">Forward to<select id="fr-to">${opt(list.map(a => [a.id, a.full_name || a.email]), "", "Choose a colleague")}</select></label>
    <label class="f" style="margin-top:10px">Why (optional)<textarea id="fr-note" rows="3" placeholder="For example: Kesav handles this site"></textarea></label>`,
    `<button class="btn pri" data-act="frsend">Send request</button><button class="btn" data-act="mclose">Cancel</button>`);
}
let FRT = null;
/* after a request changes, show the open task again with its new state (unless it has unsaved edits) */
const frRefresh = async id => { if (editing && editing.id === id && !isDirty()) await openTask(id); };
async function fwdAskGo() {
  const to = $("#fr-to").value; if (!to) { toast("Choose who it should go to"); return; }
  const btn = $('[data-act="frsend"]'); btn.disabled = true;
  try { await api.requestForward(FRT.id, to, $("#fr-note").value); closeModal(); await reload(); await frRefresh(FRT.id); toast(`Request sent to ${frOwnerName(FRT)}`); }
  catch (e) { btn.disabled = false; toast(errMsg(e)); }
}
async function fwdDecide(id, ok) {
  const r = fwdReqs.find(x => x.id === id), t = r && tById(r.task_id); if (!r || !t) return;
  if (!ok) {
    openModal("Decline the forward", `<p style="margin-top:0">${esc(r.by_name || "They")} asked to pass <b>#${t.no} ${esc(t.title)}</b> to ${esc(r.to_name)}. Tell them why not.</p><label class="f">Reason<textarea id="fr-why" rows="3"></textarea></label>`,
      `<button class="btn danger" data-act="frno" data-id="${id}">Decline</button><button class="btn" data-act="mclose">Cancel</button>`);
    return;
  }
  try {
    const a = { id: r.to_user, full_name: r.to_name, email: r.to_email || "" };
    if (r.to_user && !sugg.some(x => x.id === r.to_user)) sugg.push(a);
    const pid = r.to_user ? await addColleague(r.to_user) : null; if (!pid) throw new Error(`${r.to_name} no longer has an account`);
    const nt = await api.insertTask({ title: t.title, person_id: pid, owner_id: me.id, parent_id: t.id, status: "Not Started", due_date: t.due_date || null, due_time: t.due_time || null, category: t.category || null, assignee_can_see: true });
    await api.decideForward(id, true, `Now task #${nt.no} for ${r.to_name}`);
    await reload(); await frRefresh(t.id); toast(`Forwarded: #${nt.no} is now with ${r.to_name}`);
  } catch (e) { toast(errMsg(e)); }
}
async function fwdDeclineGo(id) {
  const why = $("#fr-why").value.trim(); if (!why) { toast("Write a reason"); return; }
  try { await api.decideForward(id, false, why); closeModal(); const r = fwdReqs.find(x => x.id === id); await reload(); if (r) await frRefresh(r.task_id); toast("Declined"); } catch (e) { toast(errMsg(e)); }
}
function frBanner(t0, own) {
  if (!fwdOk) return "";
  if (own) return fwdReqs.filter(r => r.task_id === t0.id && r.status === "pending" && r.requested_by !== me.id).map(r => `<div class="note"><b>${esc(r.by_name || "Someone")}</b> asks to forward this to <b>${esc(r.to_name)}</b>${r.note ? `: ${esc(r.note)}` : "."}
    <div class="row" style="margin-top:8px"><button type="button" class="btn pri sm" data-fra="${r.id}">Approve</button><button type="button" class="btn sm" data-frd="${r.id}">Decline</button></div></div>`).join("");
  const r = frMine(t0.id)[0]; if (!r || r.status === "cancelled") return "";
  if (r.status === "pending") return `<div class="note">Waiting for ${esc(frOwnerName(t0))} to approve forwarding this to <b>${esc(r.to_name)}</b>. <button type="button" class="btn ghost sm" data-frc="${r.id}">Withdraw</button></div>`;
  if (r.status === "approved") return `<div class="note">${esc(frOwnerName(t0))} approved forwarding this to <b>${esc(r.to_name)}</b>.${r.reason ? " " + esc(r.reason) + "." : ""}</div>`;
  return `<div class="note err">${esc(frOwnerName(t0))} declined forwarding this to <b>${esc(r.to_name)}</b>${r.reason ? `: ${esc(r.reason)}` : "."}</div>`;
}
function splitModal(parent, mode) {
  fxReset();
  const fwdMode = mode === "fwd", T = team();
  if (!T.length && fwdMode) { toast("Add your own team on the Team page first, then forward to them"); return; }
  SPL = { parent, mode, rows: fwdMode ? [{ title: parent.title, person_id: "", due: parent.due_date || "" }] : [{ title: "", person_id: "", due: parent.due_date || "" }, { title: "", person_id: "", due: parent.due_date || "" }] };
  drawSplit();
}
function drawSplit() {
  const { parent, mode, rows } = SPL, fwdMode = mode === "fwd", T = team();
  openModal(fwdMode ? `Forward #${parent.no}` : `Subtasks for #${parent.no}`, `<p style="margin-top:0"><b>#${parent.no} ${esc(parent.title)}</b>${parent.due_date ? ` · due ${esc(dueText(parent))}` : ""}</p>
    ${fwdMode ? `<p class="sub" style="margin:0 0 10px">Forward the whole task to one person, or add rows to split it into parts for different people. The new tasks go into <b>your</b> tracker, linked to this one. The owner sees how many are done, not your tracker.</p>` : `<p class="sub" style="margin:0 0 10px">Each row becomes a subtask in your tracker, linked to #${parent.no}.</p>`}
    <div class="splits">${rows.map((r, i) => `<div class="splitrow${fwdMode || canAssign() ? "" : " np"}"><input data-sp="title" data-i="${i}" value="${esc(r.title)}" placeholder="${fwdMode && rows.length === 1 ? "Task" : "Part " + (i + 1)}" aria-label="Title">${fwdMode || canAssign() ? `<select data-sp="person_id" data-i="${i}" aria-label="Person">${opt(T.map(p => [p.id, p.name]), r.person_id, fwdMode ? "Choose person" : (mine(parent) ? "Unassigned" : "Me"))}</select>` : ""}<input type="date" data-sp="due" data-i="${i}" value="${esc(r.due)}" aria-label="Due date">${rows.length > 1 ? `<button type="button" class="btn icon ghost" data-sprm="${i}" aria-label="Remove row">${ic("x")}</button>` : ""}</div>`).join("")}</div>
    <button type="button" class="btn" style="margin-top:8px" data-act="spadd">${ic("plus")} ${fwdMode && rows.length === 1 ? "Split into parts" : "Add another part"}</button>
    ${fxHtml()}
    ${seeTick("sp-see")}
    ${fwdMode && can(parent, "notes") ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="sp-note" checked> Add an update on the original task saying who it was forwarded to</label>` : ""}`,
    `<button class="btn pri" data-act="spgo">${fwdMode ? (rows.length === 1 ? "Forward" : `Forward as ${rows.length} parts`) : `Create ${pl(rows.length, "subtask")}`}</button>`);
}
async function splitGo() {
  const { parent, mode, rows } = SPL, fwdMode = mode === "fwd";
  const R = rows.map(r => ({ ...r, title: r.title.trim() })).filter(r => r.title);
  if (!R.length) return toast("Give each part a title");
  if (fwdMode && R.some(r => !r.person_id)) return toast("Choose a person for each part");
  const btn = $('[data-act="spgo"]'); btn.disabled = true;
  const see = !!($("#sp-see") && $("#sp-see").checked);
  try {
    const made = [], newIds = []; fxSync();
    for (const r of R) {
      const whole = fwdMode && R.length === 1;
      const n = await api.insertTask({ title: r.title, person_id: r.person_id ? +r.person_id : (mine(parent) ? null : (selfPids()[0] || null)), owner_id: me.id, parent_id: parent.id, status: "Not Started", due_date: r.due || null, due_time: r.due && r.due === parent.due_date ? parent.due_time || null : null, category: parent.category || null, priority: parent.priority || null, checklist: whole ? cl(parent).map(x => ({ text: x.text, done: false })) : [], assignee_can_see: see, assignee_can: DEF_CAN });
      made.push(`${r.person_id ? pName(+r.person_id) : "you"}${R.length > 1 ? " (" + r.title + ")" : ""}`); if (n && n.id) newIds.push(n.id);
    }
    const fxN = (FX.note.trim() || FX.files.length) ? await fxApply(newIds) : 0;
    if (fxN) toast("Forwarded, but some notes or files could not be added. Add them from the task.");
    if (fwdMode && $("#sp-note") && $("#sp-note").checked) { try { await api.addNote(parent.id, `Forwarded by ${me.full_name || me.email} to ${made.join(", ")}`); } catch (e) {} }
    const sm = see ? await grantSight(R.filter(r => r.person_id).map(r => +r.person_id)) : "";
    closeModal(); closePanel(); SPL = null; fxReset(); await reload();
    toast((fwdMode ? `Forwarded to ${made.join(", ")}. The new ${R.length === 1 ? "task is" : "tasks are"} in your tracker` : `${pl(R.length, "subtask")} created`) + sm);
  } catch (e) { toast(errMsg(e)); } finally { if (btn) btn.disabled = false; }
}

/* =========================================================== bulk delete and forward */
async function bulkDelete() {
  const S = tasks.filter(t => selected.has(t.id)), own = S.filter(mine), skip = S.length - own.length;
  if (!own.length) return toast("You can delete only tasks in your own tracker");
  const kidsN = own.reduce((n, t) => n + kids(t).filter(k => !selected.has(k.id)).length, 0);
  const go = await askConfirm(`Delete ${pl(own.length, "task")} for good?`, `<div class="tlist" style="max-height:220px;overflow:auto;padding:6px 12px">${own.map(t => `<div style="padding:4px 0"><b>#${t.no}</b> ${esc(t.title)}${t.person_id ? ` <span class="sub">· ${esc(pName(t.person_id))}</span>` : ""}</div>`).join("")}</div>
    <p style="margin:10px 0 0">This cannot be undone. Their updates and change history are deleted with them.${kidsN ? ` ${pl(kidsN, "subtask")} of these will stay, no longer linked.` : ""}</p>
    <p class="sub" style="margin:6px 0 0">To keep a record instead, close this and set them to Dropped.${skip ? ` ${pl(skip, "task")} shared with you will be skipped: only their owner can delete them.` : ""}</p>`, `Delete ${pl(own.length, "task")}`, true);
  if (!go) return;
  let n = 0;
  try { for (const t of own) { await api.deleteTask(t.id); selected.delete(t.id); n++; } } catch (e) { toast(errMsg(e)); }
  await reload(); toast(`${pl(n, "task")} deleted`);
}
let BFW = null;
function bulkForward() {
  const S = tasks.filter(t => selected.has(t.id) && isOpen(t)), T = team();
  if (!S.length) return toast("Select open tasks to forward");
  if (!T.length) return toast("Add your team on the Team page first, then forward to them");
  const shared = S.filter(t => !mine(t)), own = S.filter(mine);
  BFW = { S, shared, own }; fxReset();
  openModal(`Forward ${pl(S.length, "task")}`, `<div class="fgrid">
    <label class="f">Forward to<select id="bf-person">${opt(T.map(p => [p.id, p.name]), "", "Choose person")}</select></label>
    <label class="f">New due date <span class="sub" style="font-weight:400">(optional)</span><input type="date" id="bf-due"></label></div>
    <div class="note" style="margin-top:12px">${shared.length ? `<div><b>${pl(shared.length, "task")} shared with you</b> will be copied into your tracker for this person, linked to the original. The owner sees progress, not your tracker.</div>` : ""}${own.length ? `<div${shared.length ? ' style="margin-top:6px"' : ""}><b>${pl(own.length, "task")} in your tracker</b> will be reassigned to this person${own.some(t => t.person_id) ? "; you will be asked for a reason" : ""}.</div>` : ""}</div>
    ${shared.some(t => can(t, "notes")) ? `<label class="chk" style="margin-top:10px"><input type="checkbox" id="bf-note" checked> Add an update on each original saying who it was forwarded to</label>` : ""}
    ${seeTick("bf-see")}
    <p class="sub" style="margin:10px 0 0">Leave the due date empty to keep each task's own due date.</p>${fxHtml()}`, `<button class="btn pri" data-act="bfgo">Forward ${pl(S.length, "task")}</button>`);
}
async function bulkForwardGo() {
  const pid = +$("#bf-person").value, due = $("#bf-due").value, note = $("#bf-note") && $("#bf-note").checked, see = !!($("#bf-see") && $("#bf-see").checked);
  if (!pid) return toast("Choose who to forward to");
  const { shared, own } = BFW, who = pName(pid);
  const needR = own.filter(t => importantChanges(t, { person_id: pid, ...(due ? { due_date: due } : {}) }).length);
  let reason = null;
  if (needR.length) { reason = await askReason(due ? ["assignee", "due date"] : ["assignee"], pl(needR.length, "task")); if (!reason) return; }
  const btn = $('[data-act="bfgo"]'); if (btn) btn.disabled = true;
  let a = 0, b = 0; const touched = []; fxSync();
  try {
    for (const t of shared) {
      const nt = await api.insertTask({ title: t.title, person_id: pid, owner_id: me.id, parent_id: t.id, status: "Not Started", due_date: due || t.due_date || null, due_time: due ? null : t.due_time || null, category: t.category || null, priority: t.priority || null, checklist: cl(t).map(x => ({ text: x.text, done: false })), assignee_can_see: see, assignee_can: DEF_CAN });
      if (nt && nt.id) touched.push(nt.id);
      if (note && can(t, "notes")) { try { await api.addNote(t.id, `Forwarded by ${me.full_name || me.email} to ${who}`); } catch (e) {} }
      a++;
    }
    for (const t of own) {
      let p = { person_id: pid, assignee_can_see: see }; if (due) p.due_date = due;
      if (importantChanges(t, p).length) p = withReason(p, reason);
      await api.updateTask(t.id, p); b++; touched.push(t.id);
    }
    if (FX.note.trim() || FX.files.length) { const f = await fxApply(touched); if (f) toast("Forwarded, but some notes or files could not be added. Add them from the task."); }
  } catch (e) { toast(errMsg(e)); }
  const sm = see ? await grantSight([pid]) : "";
  closeModal(); BFW = null; fxReset(); selected.clear(); await reload();
  toast([a ? `${pl(a, "shared task")} forwarded` : "", b ? `${pl(b, "task")} reassigned` : ""].filter(Boolean).join(", ") + ` to ${who}.` + sm);
}

/* =========================================================== modal helpers */
function openModal(title, body, foot) { $("#mt").textContent = title; $("#mb").innerHTML = body; $("#mf").innerHTML = foot; $("#modal").classList.add("open"); }
function closeModal() { $("#modal").classList.remove("open"); $("#mb").innerHTML = ""; }

/* ---------- email ---------- */
function mailText(list) {
  /* A subtask mailed together with its parent appears under the parent, not twice. */
  const ids = new Set(list.map(t => t.id));
  list = list.filter(t => !(t.parent_id && ids.has(t.parent_id)));
  const ps = [...new Set(list.map(t => t.person_id).filter(Boolean))];
  const single = ps.length === 1 && list.every(t => t.person_id === ps[0]) ? people.find(p => p.id === ps[0]) : null;
  const ccIds = [...new Set(list.flatMap(coP))].filter(id => id !== (single && single.id));
  const cc = ccIds.map(id => (people.find(p => p.id === id) || {}).email).filter(Boolean).join("; ");
  const first = single ? single.name.split(" ")[0] : "";
  const line = (t, i) => {
    const bits = [`Due: ${t.due_date ? dueText(t) + (cdText(t) ? " (" + cdText(t) + ")" : "") : "not set"}`, `Status: ${t.status}`];
    if (urgentT(t)) bits.push("URGENT");
    let out = `${i + 1}. ${t.title}\n   ${bits.join(" | ")}`;
    if (coNames(t).length) out += `\n   With: ${[t.person_id ? pName(t.person_id) : "", ...coNames(t)].filter(Boolean).join(", ")}`;
    const c = cl(t);
    if (c.length) out += `\n   Checklist (${c.filter(x => x.done).length} of ${c.length} done):` + c.map(x => `\n     [${x.done ? "x" : " "}] ${x.text}${itemWho(x) ? " (" + itemWho(x) + ")" : ""}${x.due && !x.done ? ` | Due: ${fmt(x.due)}` : ""}${x.note ? ` | ${x.note}` : ""}`).join("");
    const k = kids(t).filter(x => x.status !== "Dropped");
    if (k.length) out += `\n   Subtasks (${k.filter(x => x.status === "Completed").length} of ${k.length} done):` + k.sort((a, b) => a.no - b.no).map((x, j) => {
      const who = x.person_id && x.person_id !== t.person_id ? pName(x.person_id) : "";
      const xc = cl(x), xo = xc.filter(y => !y.done);
      return `\n     ${i + 1}.${j + 1} ${x.title} | Due: ${x.due_date ? dueText(x) : "not set"} | ${x.status}${who ? " | " + who : ""}${xo.length ? xo.map(y => `\n         [ ] ${y.text}`).join("") : ""}`;
    }).join("");
    if (t.waiting_on) out += `\n   Waiting on: ${t.waiting_on}`;
    if (t.latest_update) out += `\n   Latest update: ${t.latest_update}`;
    return out;
  };
  const sorted = list.slice().sort((a, b) => urgency(a) - urgency(b));
  const body = `Hi${first ? " " + first : ""},\n\n${list.length === 1 ? "Please find the task below." : `Please find the ${list.length} tasks below, most urgent first.`} ${list.length === 1 ? "Kindly share an update." : "Kindly share an update on each."}\n\n${sorted.map(line).join("\n\n")}\n\nRegards,\n${me.full_name || ""}`;
  const subject = list.length === 1 ? `Task: ${list[0].title}` : `${list.length} open tasks${single ? " for " + single.name : ""}${sorted[0] && flag(sorted[0]) === "Overdue" ? " (includes overdue)" : ""}`;
  return { to: single && single.email ? single.email : "", cc, subject, body, lines: sorted.map(line).join("\n\n") };
}
let MAILS = null, MCUR = "main";
/* Everyone involved in these tasks, each with their role: main person, also working on it, checklist items,
   subtasks, a forwarded or split copy (and who forwarded it), or the owner when a member is writing. */
const isOpenS = s => !["Completed", "Dropped"].includes(s);
function involvement(list) {
  const ids = new Set(list.map(t => t.id)); list = list.filter(t => !(t.parent_id && ids.has(t.parent_id)));
  const mine_ = new Set([...selfPids(), ...myPids()]), myMail = (me.email || "").toLowerCase();
  const E = new Map();
  const ent = (pid, name, email) => {
    email = (email || "").toLowerCase() || null;
    if ((pid && mine_.has(pid)) || (email && email === myMail)) return null;
    const key = email || (pid ? "p" + pid : "n" + nmKey(name));
    if (!name && !email) return null;
    if (!E.has(key)) E.set(key, { key, name: name || email, email, pids: new Set(), per: new Map() });
    const e = E.get(key); if (pid) e.pids.add(pid); if (!e.email && email) e.email = email; return e;
  };
  const slot = (e, t) => { if (!e.per.has(t.id)) e.per.set(t.id, { t, roles: new Set(), items: [], subs: [], fwd: [], fwdby: [] }); return e.per.get(t.id); };
  const pRow = pid => people.find(p => p.id === pid) || {};
  list.forEach(t => {
    if (t.person_id) { const e = ent(t.person_id, pName(t.person_id), pRow(t.person_id).email); if (e) slot(e, t).roles.add("main"); }
    coP(t).forEach(id => { const e = ent(id, pName(id), pRow(id).email); if (e) slot(e, t).roles.add("co"); });
    cl(t).forEach(x => { if (x.done) return; const pid = itemPid(t, x); const e = pid ? ent(pid, pName(pid) || x.person_name, pRow(pid).email || x.person_email) : x.person_name ? ent(null, x.person_name, x.person_email) : null; if (e) { const s0 = slot(e, t); s0.roles.add("item"); s0.items.push(x); } });
    [...kids(t), ...(mine(t) ? [] : myKids(t))].filter(isOpen).forEach(k => { if (!k.person_id) return; const e = ent(k.person_id, pName(k.person_id), pRow(k.person_id).email); if (e) { const s0 = slot(e, t); s0.roles.add("sub"); s0.subs.push(k); } });
    (mine(t) ? fwdTree.get(t.id) || [] : []).filter(r => isOpenS(r.status)).forEach(r => {
      const to = r.person_name || r.person_email ? ent(null, r.person_name, r.person_email) : null; if (to) { const s0 = slot(to, t); s0.roles.add("fwd"); s0.fwd.push(r); }
      const by = ent(null, r.by_name, r.by_email); if (by) { const s0 = slot(by, t); s0.roles.add("fwdby"); s0.fwdby.push(r); }
    });
    if (!mine(t)) { const o = sugg.find(x => x.id === t.owner_id); if (o) { const e = ent(null, o.full_name || o.email, o.email); if (e) slot(e, t).roles.add("owner"); } }
  });
  const rank = e => Math.min(...[...e.per.values()].map(v => v.roles.has("main") ? 0 : v.roles.has("co") ? 1 : v.roles.has("owner") ? 2 : 3));
  return [...E.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
const FULL = ["main", "co", "owner", "fwdby"];
function taskBlock(t, n, v) {
  const full = FULL.some(r => v.roles.has(r));
  const bits = [`Due: ${t.due_date ? dueText(t) + (cdText(t) ? " (" + cdText(t) + ")" : "") : "not set"}`, `Status: ${t.status}`]; if (urgentT(t)) bits.push("URGENT");
  const main = t.person_id ? pName(t.person_id) : "", others = coNames(t);
  let o = `${n}. ${t.title}\n   ${bits.join(" | ")}`;
  if (main || others.length) o += `\n   Assigned to: ${[main, ...others].filter(Boolean).join(", ")}`;
  if (t.waiting_on) o += `\n   Waiting on: ${t.waiting_on}`;
  if (t.latest_update) o += `\n   Latest update: ${t.latest_update}`;
  const itemLine = x => `\n     [${x.done ? "x" : " "}] ${x.text}${itemPid(t, x) && !guessItemPid(t, x) ? " (" + (pName(itemPid(t, x)) || x.person_name || "") + ")" : ""}${x.due && !x.done ? ` | Due: ${fmt(x.due)}` : ""}${x.note ? ` | ${x.note}` : ""}`;
  const subLine = (x, j) => `\n     ${n}.${j + 1} ${x.title} | Due: ${x.due_date ? dueText(x) : "not set"} | ${x.status}${x.person_id ? " | " + pName(x.person_id) : ""}`;
  const c = cl(t), K = [...kids(t), ...(mine(t) ? [] : myKids(t))].filter(x => x.status !== "Dropped").sort((a, b) => a.no - b.no), F = mine(t) ? (fwdTree.get(t.id) || []).filter(r => r.status !== "Dropped") : [];
  if (full) {
    if (c.length) o += `\n   Checklist (${c.filter(x => x.done).length} of ${c.length} done):` + c.map(itemLine).join("");
    if (K.length) o += `\n   Subtasks (${K.filter(x => x.status === "Completed").length} of ${K.length} done):` + K.map(subLine).join("");
    if (F.length) o += `\n   Forwarded or split to others:` + F.map(r => `\n     ${"  ".repeat(r.depth - 1)}- ${r.by_name || "Someone"} to ${r.person_name || "their team"}: ${r.title} | ${r.status}${r.due_date ? " | Due: " + fmt(r.due_date) : ""}`).join("");
  } else {
    if (v.items.length) o += `\n   Checklist item${v.items.length > 1 ? "s" : ""}:` + v.items.map(itemLine).join("");
    if (v.subs.length) o += `\n   Subtask${v.subs.length > 1 ? "s" : ""}:` + v.subs.map(subLine).join("");
    if (v.fwd.length) o += `\n   Forwarded:` + v.fwd.map(r => `\n     - ${r.title} | ${r.status}${r.due_date ? " | Due: " + fmt(r.due_date) : ""}`).join("");
  }
  return o;
}
function composeFor(e) {
  const P = [...e.per.values()].sort((a, b) => urgency(a.t) - urgency(b.t)), first = (e.name || "").split(" ")[0];
  const owner = P.length && P.every(v => v.roles.has("owner") && v.roles.size === 1);
  const intro = P.length === 1 ? (owner ? "Here is where your task stands." : "Please find the task below.") : `Please find the ${P.length} tasks below, most urgent first.`;
  const body = `Hi${first ? " " + first : ""},\n\n${intro}${owner ? "" : " Kindly share an update."}\n\n${P.map((v, i) => taskBlock(v.t, i + 1, v)).join("\n\n")}\n\nRegards,\n${me.full_name || ""}`;
  const subject = P.length === 1 ? `Task: ${P[0].t.title}` : `Tasks (${P.length})${P.some(v => flag(v.t) === "Overdue") ? ", includes overdue" : ""}`;
  const roleTag = [...new Set(P.flatMap(v => [...v.roles]))].map(r => ({ main: "main", co: "with", item: "items", sub: "subtasks", fwd: "forwarded", fwdby: "forwarded it", owner: "owner" })[r]).join(", ");
  return { key: e.key, name: e.name, n: 0, tag: roleTag, to: e.email || "", subject, body, pids: e.pids };
}
/* Team page: everything one person has with you (their tasks, plus their checklist items and subtasks
   inside other people's tasks), all ticked; untick what to leave out, then write one email. */
function personItems(pid) {
  const open = tasks.filter(t => mine(t) && isOpen(t));
  const own = open.filter(t => hasPerson(t, pid) && !(t.parent_id && open.some(x => x.id === t.parent_id))); // a subtask goes with its parent
  const parts = open.filter(t => !hasPerson(t, pid) && !(t.parent_id && open.some(x => x.id === t.parent_id)) && (cl(t).some(x => !x.done && itemPid(t, x) === pid) || kids(t).some(k => k.person_id === pid && isOpen(k))));
  const bySort = (a, b) => urgency(a) - urgency(b);
  return { own: own.sort(bySort), parts: parts.sort(bySort) };
}
let PM = null;
function openPersonMail(pid, keep) {
  const p = people.find(x => x.id === pid); if (!p) return;
  const { own, parts } = personItems(pid);
  if (!own.length && !parts.length) return toast(`${p.name} has no open tasks, checklist items or subtasks`);
  const was = keep && PM && PM.pid === pid ? PM.sel : null;
  PM = { pid };
  const extra = t => { const c = cl(t).filter(x => !x.done), k = kids(t).filter(isOpen); const b = []; if (c.length) b.push(`${c.length} checklist item${c.length > 1 ? "s" : ""}`); if (k.length) b.push(`${k.length} subtask${k.length > 1 ? "s" : ""}`); return b.join(", "); };
  const mineIn = t => { const c = cl(t).filter(x => !x.done && itemPid(t, x) === pid).length, k = kids(t).filter(x => x.person_id === pid && isOpen(x)).length; const b = []; if (k) b.push(`${k} subtask${k > 1 ? "s" : ""}`); if (c) b.push(`${c} checklist item${c > 1 ? "s" : ""}`); return b.join(", "); };
  const row = (t, kind, sub) => `<label class="pmrow"><input type="checkbox" data-pm="${kind}:${t.id}"${!was || was.has(`${kind}:${t.id}`) ? " checked" : ""}><span class="grow"><b>#${t.no} ${esc(t.title)}</b><span class="sub">${t.due_date ? `Due ${esc(dueText(t))}` : "No due date"}${sub ? " · " + esc(sub) : ""}</span></span>${flag(t) === "Overdue" ? `<span class="chip c-red">Overdue</span>` : ""}</label>`;
  openModal(`Email ${p.name}`, `<p class="sub" style="margin:-4px 0 12px">Everything open for ${esc(p.name.split(" ")[0])} is ticked. Untick anything to leave out of the email.</p>
    <div class="row" style="gap:6px;margin-bottom:8px"><button type="button" class="btn sm" data-pmall="1">Tick all</button><button type="button" class="btn sm" data-pmall="0">Untick all</button></div>
    ${own.length ? `<div class="pmgrp"><h3>Their tasks <span class="sub">${own.length}</span></h3>${own.map(t => row(t, "own", extra(t))).join("")}</div>` : ""}
    ${parts.length ? `<div class="pmgrp"><h3>Their part in other tasks <span class="sub">${parts.length}</span></h3>${parts.map(t => row(t, "part", `${mineIn(t)}${t.person_id ? " in " + pName(t.person_id) + "'s task" : ""}`)).join("")}</div>` : ""}`,
    `<button class="btn pri" data-act="pmwrite">${ic("mail")} Write email</button><span class="sub" id="pmcount"></span>`);
  pmCount();
}
function pmCount() { const n = $$("[data-pm]:checked").length; const c = $("#pmcount"); if (c) c.textContent = `${n} selected`; const b = $('[data-act="pmwrite"]'); if (b) b.disabled = !n; }
function pmWrite() {
  const pid = PM.pid, p = people.find(x => x.id === pid), first = (p.name || "").split(" ")[0];
  const pick = kind => $$(`[data-pm^="${kind}:"]:checked`).map(c => tById(+c.dataset.pm.split(":")[1])).filter(Boolean);
  const own = pick("own"), parts = pick("part");
  PM.sel = new Set($$("[data-pm]:checked").map(c => c.dataset.pm));
  if (!own.length && !parts.length) return toast("Tick at least one task");
  const e = involvement([...own, ...parts]).find(x => x.pids.has(pid));
  if (!e) return toast(`${p.name} has no part in the ticked tasks`);
  MAILS = [{ ...composeFor(e), key: "main", name: p.name, to: p.email || e.email || "" }]; MCUR = "main";
  openModal(`Email ${p.name}`, mailFields() + (p.email ? "" : `<p class="sub" style="margin:8px 0 0">No email saved for ${esc(p.name)}. Type it in To, or add it from Edit on the Team page.</p>`),
    `<button class="btn pri" data-act="mailgo">${ic("mail")} Open in email app</button><button class="btn" data-act="mailcopy">Copy text</button><button class="btn ghost" data-act="pmback">Back to the list</button>`);
}
function mailRecips() {
  return MAILS.length < 2 ? "" : `<div class="mrecips"><span class="sub">${MAILS.length} people are involved. Each gets their own email about the task and their part in it. Open each in turn:</span><div class="row" style="gap:6px">${MAILS.map(m => `<button type="button" class="chipb${m.key === MCUR ? " on" : ""}${m.sent ? " sent" : ""}" data-mrec="${m.key}">${m.sent ? ic("check") + " " : ""}${esc(m.name)}${m.tag ? ` <span class="sub">${esc(m.tag)}</span>` : m.key === "main" || !m.n ? "" : ` <span class="sub">${m.n} item${m.n > 1 ? "s" : ""}</span>`}</button>`).join("")}</div></div>`;
}
function mailFields() {
  const m = MAILS.find(x => x.key === MCUR);
  return `${mailRecips()}<div class="fgrid">
    <label class="f w">To<input id="m-to" type="text" value="${esc(m.to)}" placeholder="name@dynolt.com"></label>
    ${MAILS.length === 1 ? `<label class="f w">Cc <span class="sub" style="font-weight:400">others working on it; separate emails with ;</span><input id="m-cc" type="text" value="${esc(m.cc || "")}" placeholder="optional"></label>` : ""}${!m.to ? `<p class="sub w" style="margin:-4px 0 0">No email saved for ${esc(m.name)}. Type it here, or add it on the Team page.</p>` : ""}
    <label class="f w">Subject<input id="m-sub" value="${esc(m.subject)}"></label>
    <label class="f w">Message (edit freely)<textarea id="m-body" class="mono" rows="15">${esc(m.body)}</textarea></label></div>
    <p class="sub" style="margin:10px 0 0">"Open in email app" starts a new email in Outlook or your mail app. Nothing is sent until you press Send there. For long lists, use Copy text.</p>`;
}
function mailKeep() { const m = MAILS && MAILS.find(x => x.key === MCUR); if (m && $("#m-to")) { m.to = $("#m-to").value; if ($("#m-cc")) m.cc = $("#m-cc").value; m.subject = $("#m-sub").value; m.body = $("#m-body").value; } }
function mailSwitch(k) { mailKeep(); MCUR = k; $("#mb").innerHTML = mailFields(); }
function openMail(list) {
  if (!list.length) return toast("Select at least one task");
  closePanel();
  MAILS = involvement(list).map(composeFor);
  if (!MAILS.length) { const m = mailText(list); MAILS = [{ key: "main", name: "Email", n: 0, ...m }]; }
  MCUR = MAILS[0].key;
  openModal(list.length === 1 ? "Email task" : `Email ${list.length} tasks`, mailFields(),
    `<button class="btn pri" data-act="mailgo">${ic("mail")} Open in email app</button><button class="btn" data-act="mailcopy">Copy text</button>`);
}
function mailGo() {
  const enc = v => v.split(/[;,]/).map(x => x.trim()).filter(Boolean).map(encodeURIComponent).join(";");
  const cc = $("#m-cc") ? enc($("#m-cc").value) : "";
  const url = `mailto:${enc($("#m-to").value)}?${cc ? `cc=${cc}&` : ""}subject=${encodeURIComponent($("#m-sub").value)}&body=${encodeURIComponent($("#m-body").value)}`;
  if (url.length > 1900) toast("Long message: if the email opens cut short, use Copy text instead");
  location.href = url;
  if (MAILS && MAILS.length > 1) { mailKeep(); const cur = MAILS.find(x => x.key === MCUR); cur.sent = true; const next = MAILS.find(x => !x.sent);
    setTimeout(() => { if ($("#modal").classList.contains("open")) { if (next) { MCUR = next.key; $("#mb").innerHTML = mailFields(); toast(`Next: ${next.name}'s email is ready`); } else { $("#mb").innerHTML = mailFields(); toast("All emails opened"); } } }, 600); }
}
async function mailCopy() {
  const txt = `Subject: ${$("#m-sub").value}\n\n${$("#m-body").value}`;
  try { await navigator.clipboard.writeText(txt); toast("Copied. Paste it into a new email"); } catch (e) { const ta = $("#m-body"); ta.focus(); ta.select(); toast("Press Ctrl+C to copy"); }
}

/* ---------- Excel ---------- */
let XL = null;
function loadExcel() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (XL) return XL;
  XL = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/exceljs.min.js"; s.onload = () => res(window.ExcelJS); s.onerror = () => { XL = null; rej(new Error("Could not load the Excel tool. Check your connection.")); }; document.head.appendChild(s); });
  return XL;
}
/* Excel has no time zones: give it the wall-clock value. */
const xd = s => s ? new Date(s.slice(0, 10) + "T00:00:00Z") : null;
const xdt = s => { const d = new Date(s); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4); };
const COLS = [
  ["no", "No.", 7, t => t.no], ["title", "Task", 46, t => t.title], ["person", "Assigned to", 16, t => pName(t.person_id) || "Unassigned"], ["co", "Also working on it", 22, t => coNames(t).join(", ")],
  ["category", "Category", 13, t => t.category || ""], ["urgent", "Urgent", 8, t => urgentT(t) ? "Yes" : ""], ["status", "Status", 13, t => t.status],
  ["flag", "Flag", 18, t => flag(t)], ["due", "Due date", 12, t => xd(t.due_date)], ["duetime", "Due time", 10, t => t.due_time ? hm(t.due_time) : ""], ["countdown", "Days left", 10, t => { const d = left(t); return isOpen(t) && d !== null ? d : null; }],
  ["completed", "Completed on", 13, t => xd(t.completed_on)], ["validated", "Validated on", 13, t => xd(t.validated_on)],
  ["waiting", "Waiting on", 22, t => t.waiting_on || ""], ["blocked", "Blocked by", 11, t => t.blocked_by && tById(t.blocked_by) ? "#" + tById(t.blocked_by).no : ""],
  ["repeat", "Repeats", 13, t => t.recurrence ? REPEAT.find(r => r[0] === t.recurrence)[1] : ""], ["checklist", "Checklist done", 12, t => cl(t).length ? `${cl(t).filter(x => x.done).length}/${cl(t).length}` : ""],
  ["checkitems", "Checklist items", 36, t => cl(t).map(x => (x.done ? "[x] " : "[ ] ") + x.text + (itemWho(x) ? " (" + itemWho(x) + ")" : "")).join("\n")],
  ["parent", "Part of", 10, t => parentOf(t) ? "#" + parentOf(t).no : ""], ["subs", "Subtasks done", 12, t => { const s = subInfo(t); return s ? `${s.done}/${s.total}` : ""; }],
  ["seen", "Visible to assignee", 12, t => t.person_id ? (t.assignee_can_see === false ? "No" : "Yes") : ""], ["access", "Assignee may change", 30, t => t.person_id ? rightsText(canArr(t)) : ""], ["update", "Latest update", 44, t => t.latest_update || ""],
  ["updated", "Last updated", 12, t => xd(t.updated_on)], ["added", "Date added", 12, t => xd(iso(new Date(t.created_at)))]
];
const DEF_COLS = ["no", "title", "person", "category", "urgent", "status", "due", "duetime", "countdown", "waiting", "update", "updated"];
function exportModal(onlySelected) {
  const P = [...team().map(p => [String(p.id), p.name]), ["0", "Unassigned"]];
  const saved = JSON.parse(ls.get("tt-xl") || "null") || {};
  const cols = saved.cols || DEF_COLS;
  const ck = (name, v, l, on) => `<label class="chk"><input type="checkbox" name="${name}" value="${esc(v)}"${on ? " checked" : ""}> ${esc(l)}</label>`;
  openModal(onlySelected ? `Export ${selected.size} selected tasks` : "Export to Excel", `
  ${onlySelected ? `<input type="hidden" id="x-sel" value="1">` : `
  <fieldset class="fs"><legend>Which tasks</legend><div class="opts">${[["open", "Open"], ["closed", "Closed"], ["all", "All"]].map(([v, l]) => `<label class="chk"><input type="radio" name="x-view" value="${v}"${v === (F.view || "open") ? " checked" : ""}> ${l}</label>`).join("")}</div></fieldset>
  <fieldset class="fs"><legend>People</legend><div class="opts">${P.map(([v, l]) => ck("x-person", v, l, !fv("person").length || fv("person").includes(String(v)))).join("")}</div></fieldset>
  <fieldset class="fs"><legend>Status</legend><div class="opts">${STAT.map(s => ck("x-status", s, s, !fv("status").length || fv("status").includes(s))).join("")}</div></fieldset>
  <fieldset class="fs"><legend>Category</legend><div class="opts">${[...allCats(), "(none)"].map(c => ck("x-cat", c, c, !fv("cat").length || fv("cat").includes(c))).join("")}</div></fieldset>
  <fieldset class="fs"><legend>Narrow down (optional)</legend><div class="fgrid">
    <label class="f">Flag<select id="x-flag">${opt([["Overdue", "Overdue"], ["Due soon", "Due in 10 days"], ["Awaiting validation", "Awaiting validation"], ["No due date", "No due date"], ["stale", `No update ${STALE_DAYS}+ days`], ["blocked", "Blocked"]], F.flag, "Any")}</select></label>
    <label class="chk" style="align-self:end"><input type="checkbox" id="x-urgent"${F.urgent ? " checked" : ""}> Urgent only</label>
    <label class="f">Due from<input type="date" id="x-df"></label><label class="f">Due to<input type="date" id="x-dt"></label>
    <label class="f">Added from<input type="date" id="x-af"></label><label class="f">Added to<input type="date" id="x-at"></label></div></fieldset>`}
  <fieldset class="fs"><legend>Columns</legend><div class="opts">${COLS.map(c => ck("x-col", c[0], c[1], cols.includes(c[0]))).join("")}</div></fieldset>
  <fieldset class="fs"><legend>Extra sheets</legend><div class="opts">${ck("x-sheet", "summary", "Summary by person", saved.summary !== false)}${ck("x-sheet", "history", "History of these tasks", !!saved.history)}</div></fieldset>
  <label class="f">File name<input id="x-name" value="Dynolt_Tasks_${TODAY()}"></label>
  <p class="sub" id="x-count" style="margin:10px 0 0"></p>`,
    `<button class="btn pri" data-act="xlgo">${ic("xls")} Download Excel</button><button class="btn ghost" data-act="xlreset">Reset choices</button>`);
  updateXCount();
}
function xPick() {
  const vals = n => $$(`#mb [name="${n}"]:checked`).map(i => i.value);
  if ($("#x-sel")) return tasks.filter(t => selected.has(t.id)).sort((a, b) => urgency(a) - urgency(b));
  const view = ($("#mb [name=x-view]:checked") || {}).value || "open", ps = vals("x-person"), st = vals("x-status"), cs = vals("x-cat");
  const fl = $("#x-flag").value, ur = $("#x-urgent").checked, df = $("#x-df").value, dt = $("#x-dt").value, af = $("#x-af").value, at = $("#x-at").value;
  return tasks.filter(mine).filter(t => {
    if (view === "open" && !needsAction(t)) return false; if (view === "closed" && needsAction(t)) return false;
    if (!ps.includes(String(t.person_id || 0))) return false; if (!st.includes(t.status)) return false; if (!cs.includes(t.category || "(none)")) return false;
    if (ur && !urgentT(t)) return false;
    if (fl === "stale" ? !isStale(t) : fl === "blocked" ? !blockedT(t) : fl && flag(t) !== fl) return false;
    if (df && (!t.due_date || t.due_date < df)) return false; if (dt && (!t.due_date || t.due_date > dt)) return false;
    const a = t.created_at.slice(0, 10); if (af && a < af) return false; if (at && a > at) return false;
    return true;
  }).sort((a, b) => urgency(a) - urgency(b));
}
function updateXCount() { const n = xPick().length, el = $("#x-count"); if (el) el.textContent = `${n} task${n === 1 ? "" : "s"} will be exported.`; }
function styleHeader(ws, n) {
  const r = ws.getRow(1); r.height = 22;
  for (let i = 1; i <= n; i++) { const c = r.getCell(i); c.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" }, size: 10 }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A1A1A" } }; c.alignment = { vertical: "middle", wrapText: true }; }
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: n } };
}
function bodyFont(ws) { ws.eachRow((row, i) => { if (i > 1) row.eachCell({ includeEmpty: true }, c => { c.font = Object.assign({ name: "Arial", size: 10 }, c.font && c.font.bold ? { bold: true } : {}); c.alignment = Object.assign({ vertical: "top", wrapText: true }, c.alignment || {}); }); }); }
async function download(wb, name) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name.replace(/[^\w\- ]+/g, "_") + ".xlsx"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function tasksSheet(wb, list, colKeys, title) {
  const cols = COLS.filter(c => colKeys.includes(c[0]));
  const ws = wb.addWorksheet(title || "Tasks");
  ws.columns = cols.map(c => ({ header: c[1], key: c[0], width: c[2] }));
  list.forEach(t => {
    const r = ws.addRow(Object.fromEntries(cols.map(c => [c[0], c[3](t)])));
    cols.forEach((c, i) => { if (["due", "completed", "validated", "updated", "added"].includes(c[0])) r.getCell(i + 1).numFmt = "dd-mmm-yy"; });
    const f = flag(t);
    if (f === "Overdue") r.eachCell({ includeEmpty: true }, c => c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDECEC" } });
    else if (!needsAction(t)) r.eachCell({ includeEmpty: true }, c => c.font = { name: "Arial", size: 10, color: { argb: "FF808080" } });
    const fi = cols.findIndex(c => c[0] === "flag"); if (fi >= 0) r.getCell(fi + 1).font = { name: "Arial", size: 10, bold: true, color: { argb: f === "Overdue" ? "FFB42318" : f === "Due soon" ? "FF8A5300" : f === "Awaiting validation" ? "FFA33F00" : "FF333333" } };
  });
  styleHeader(ws, cols.length); bodyFont(ws);
  return ws;
}
function summarySheet(wb, list) {
  const ws = wb.addWorksheet("Summary by person");
  ws.columns = [["Person", 22], ["Tasks", 9], ["Open", 9], ["Overdue", 10], ["Due in 10 days", 15], ["Awaiting validation", 19], ["Completed", 11], ["Dropped", 10]].map(([h, w]) => ({ header: h, width: w }));
  const G = {}; list.forEach(t => { const k = pName(t.person_id) || "Unassigned"; (G[k] = G[k] || []).push(t); });
  Object.keys(G).sort().forEach(k => { const L = G[k]; ws.addRow([k, L.length, L.filter(isOpen).length, L.filter(t => flag(t) === "Overdue").length, L.filter(t => flag(t) === "Due soon").length, L.filter(awaiting).length, L.filter(t => t.status === "Completed").length, L.filter(t => t.status === "Dropped").length]); });
  const tr = ws.addRow(["Total", list.length, list.filter(isOpen).length, list.filter(t => flag(t) === "Overdue").length, list.filter(t => flag(t) === "Due soon").length, list.filter(awaiting).length, list.filter(t => t.status === "Completed").length, list.filter(t => t.status === "Dropped").length]);
  styleHeader(ws, 8); bodyFont(ws); tr.eachCell(c => c.font = { name: "Arial", size: 10, bold: true });
}
async function historySheet(wb, list) {
  const H = await api.historyFor(list.map(t => t.id)), ws = wb.addWorksheet("Task history");
  ws.columns = [["Task no.", 9], ["Task", 40], ["Date and time", 18], ["By", 18], ["Update", 70]].map(([h, w]) => ({ header: h, width: w }));
  const map = new Map(list.map(t => [t.id, t]));
  H.forEach(u => { const t = map.get(u.task_id); if (t) { const r = ws.addRow([t.no, t.title, xdt(u.created_at), u.author_name || "", u.body]); r.getCell(3).numFmt = "dd-mmm-yy hh:mm"; } });
  styleHeader(ws, 5); bodyFont(ws);
}
function aboutSheet(wb, lines) {
  const ws = wb.addWorksheet("About this file"); ws.columns = [{ width: 24 }, { width: 70 }];
  [["Generated by", me.full_name || me.email], ["Generated on", fmtTime(new Date().toISOString())], ...lines].forEach(l => ws.addRow(l));
  ws.getColumn(1).font = { name: "Arial", bold: true, size: 10 }; ws.getColumn(2).font = { name: "Arial", size: 10 };
}
async function exportGo() {
  const list = xPick(); if (!list.length) return toast("No tasks match these choices");
  const cols = $$('#mb [name="x-col"]:checked').map(i => i.value); if (!cols.length) return toast("Pick at least one column");
  const sheets = $$('#mb [name="x-sheet"]:checked').map(i => i.value);
  ls.set("tt-xl", JSON.stringify({ cols, summary: sheets.includes("summary"), history: sheets.includes("history") }));
  const btn = $('[data-act="xlgo"]'); btn.disabled = true; btn.textContent = "Preparing...";
  try {
    const X = await loadExcel(), wb = new X.Workbook(); wb.creator = me.full_name || "Dynolt Tracker";
    tasksSheet(wb, list, cols);
    if (sheets.includes("summary")) summarySheet(wb, list);
    if (sheets.includes("history")) await historySheet(wb, list);
    const desc = $("#x-sel") ? [["Tasks", `${list.length} selected tasks`]] : [["Tasks", ($("#mb [name=x-view]:checked") || {}).value || "open"], ["People", $$('#mb [name="x-person"]:checked').map(i => i.parentElement.textContent.trim()).join(", ")], ["Status", $$('#mb [name="x-status"]:checked').map(i => i.value).join(", ")], ["Categories", $$('#mb [name="x-cat"]:checked').map(i => i.value).join(", ")], ["Flag", $("#x-flag").selectedOptions[0].textContent + ($("#x-urgent").checked ? ", urgent only" : "")]];
    aboutSheet(wb, [...desc, ["Rows", String(list.length)]]);
    await download(wb, $("#x-name").value || "Dynolt_Tasks");
    closeModal(); toast(`Excel downloaded with ${list.length} tasks`);
  } catch (e) { toast(errMsg(e)); } finally { if (btn) { btn.disabled = false; btn.innerHTML = `${ic("xls")} Download Excel`; } }
}
async function exportReport() {
  try {
    const X = await loadExcel(), wb = new X.Workbook(), T = tasks.filter(mine), since = addDays(TODAY(), -repDays);
    const ws = wb.addWorksheet("By person");
    ws.columns = [["Person", 22], ["Open", 9], ["Overdue", 10], [`Completed (${repDays} days)`, 18], ["On time %", 11], ["Avg days to close", 17], ["Awaiting validation", 19], ["Created", 10]].map(([h, w]) => ({ header: h, width: w }));
    [...team().map(p => [p.name, T.filter(t => t.person_id === p.id)]), ["Unassigned", T.filter(t => !t.person_id)]].filter(r => r[1].length).forEach(([n, G]) => { const s = stats(G, since); ws.addRow([n, s.open, s.od, s.closed, s.onTime, s.avg, s.av, s.created]); });
    const a = stats(T, since), tr = ws.addRow(["All", a.open, a.od, a.closed, a.onTime, a.avg, a.av, a.created]);
    styleHeader(ws, 8); bodyFont(ws); tr.eachCell(c => c.font = { name: "Arial", size: 10, bold: true });
    tasksSheet(wb, T.filter(t => t.completed_on && t.completed_on >= since).sort((x, y) => x.completed_on < y.completed_on ? 1 : -1), ["no", "title", "person", "category", "due", "completed", "validated", "added"], "Completed in period");
    tasksSheet(wb, T.filter(isOpen).sort((x, y) => urgency(x) - urgency(y)), ["no", "title", "person", "category", "status", "flag", "due", "countdown", "update"], "Open now");
    aboutSheet(wb, [["Period", `Last ${repDays} days (from ${fmt(since)})`], ["On time", "Completed on or before the due date"], ["Avg days to close", "From creation to completion"]]);
    await download(wb, `Dynolt_Task_Report_${TODAY()}`); toast("Report downloaded");
  } catch (e) { toast(errMsg(e)); }
}
async function backup() {
  toast("Preparing backup...");
  try {
    const X = await loadExcel(), wb = new X.Workbook(), T = tasks.filter(mine).sort((a, b) => a.no - b.no);
    tasksSheet(wb, T, COLS.map(c => c[0]), "All tasks");
    const wp = wb.addWorksheet("Team"); wp.columns = [["Name", 22], ["Email", 30], ["Can see own tasks", 18]].map(([h, w]) => ({ header: h, width: w })); team().forEach(p => wp.addRow([p.name, p.email || "", p.shared ? "Yes" : "No"])); styleHeader(wp, 3); bodyFont(wp);
    const wc = wb.addWorksheet("Categories"); wc.columns = [{ header: "Category", width: 24 }]; cats.forEach(c => wc.addRow([c.name])); styleHeader(wc, 1);
    const wt = wb.addWorksheet("Templates"); wt.columns = [["Name", 24], ["Title", 40], ["Category", 14], ["Repeats", 14], ["Checklist", 50]].map(([h, w]) => ({ header: h, width: w })); templates.forEach(t => wt.addRow([t.name, t.title, t.category || "", t.recurrence || "", (t.checklist || []).map(x => x.text).join("\n")])); styleHeader(wt, 5); bodyFont(wt);
    await historySheet(wb, T);
    aboutSheet(wb, [["Contents", "Complete backup of your tracker"], ["Tasks", String(T.length)], ["To restore", 'Settings, then "Restore from backup", then pick this file. Only what is missing is added back.']]);
    restoreSheet(wb, T);
    await download(wb, `Dynolt_Tracker_Backup_${TODAY()}`); toast("Backup downloaded. Keep it somewhere safe");
  } catch (e) { toast(errMsg(e)); }
}

/* ---------- Delete my account ---------- */
function deleteAccountModal() {
  const T = tasks.filter(mine), sharedOut = T.filter(t => t.person_id && personOf(t) && personOf(t).shared).length;
  openModal("Delete my account", `<div class="note err" style="margin-top:0"><b>This cannot be undone.</b> Your login and your whole tracker are deleted: ${pl(T.length, "task")}, ${pl(team().length, "team member")}, your categories and templates, and their history.</div>
    <ul style="margin:10px 0;padding-left:18px;font-size:13.5px;line-height:1.6">
      ${sharedOut ? `<li>${pl(sharedOut, "task")} you shared with people will disappear for them too.</li>` : ""}
      <li>Tasks other people shared with you stay in their trackers. Updates you wrote there keep your name.</li>
      ${isAdmin() ? "<li>You are the admin. The longest-standing remaining account becomes admin.</li>" : ""}
      <li>You can sign up again later with the same email, starting from an empty tracker.</li></ul>
    <div class="row" style="margin-bottom:12px"><button class="btn" data-act="backup">${ic("xls")} Download a backup first</button></div>
    <label class="f"><span>Type <b>DELETE</b> to confirm</span><input id="del-confirm" autocomplete="off" placeholder="DELETE"></label>`,
    `<button class="btn danger" data-act="delacctgo" disabled>Delete my account for good</button><button class="btn ghost" data-act="mclose">Cancel</button>`);
}
async function deleteAccountGo() {
  const btn = $('[data-act="delacctgo"]'); btn.disabled = true; btn.textContent = "Deleting...";
  try {
    for (const t of tasks.filter(mine)) { try { const F = await api.files(me.id, t.id); for (const f of F) await api.removeFile(me.id, t.id, f.name); } catch (e) {} }
    await api.deleteAccount();
    closeModal(); closePanel(true); me = null; tasks = []; people = []; selected.clear(); reload.scoped = false; scope = "mine";
    history.replaceState(null, "", location.pathname); render();
    $("#lerr").textContent = "Your account and tracker have been deleted.";
  } catch (e) { toast(errMsg(e)); btn.disabled = false; btn.textContent = "Delete my account for good"; }
}

/* ---------- Restore from a backup file (weekly email or "Download full backup") ---------- */
function restorePayloadSite(T) {
  const byId = new Map(T.map(t => [t.id, t]));
  return { v: 1, exported_on: TODAY(), owner: { email: me.email, name: me.full_name },
    people: team().map(p => ({ id: p.id, name: p.name, email: p.email, shared: !!p.shared })), categories: cats.map(c => c.name),
    templates: templates.map(t => ({ name: t.name, title: t.title, category: t.category, priority: t.priority, recurrence: t.recurrence, checklist: t.checklist || [] })),
    tasks: T.map(t => ({ no: t.no, title: t.title, category: t.category, priority: t.priority, status: t.status, due_date: t.due_date, due_time: t.due_time, start_date: t.start_date, completed_on: t.completed_on, validated: !!t.validated, waiting_on: t.waiting_on, person_id: t.person_id, checklist: cl(t), recurrence: t.recurrence, assignee_can_see: t.assignee_can_see !== false, assignee_can: t.assignee_can, created_at: t.created_at, blocked_by_no: t.blocked_by && byId.get(t.blocked_by) ? byId.get(t.blocked_by).no : null, parent_no: t.parent_id && byId.get(t.parent_id) ? byId.get(t.parent_id).no : null })),
    notes: T.flatMap(t => (notesBy.get(t.id) || []).slice().reverse().map(n => ({ task_no: t.no, author_name: n.author_name, body: n.body, created_at: n.created_at }))) };
}
function restoreSheet(wb, T) {
  const json = JSON.stringify(restorePayloadSite(T)), ws = wb.addWorksheet("Restore data"); ws.state = "hidden";
  ws.addRow(["DYNOLT_TRACKER_RESTORE_V1", String(Math.ceil(json.length / 30000))]);
  for (let i = 0; i < json.length; i += 30000) ws.addRow([json.slice(i, i + 30000)]);
}
let RST = null;
function restoreModal() {
  openModal("Restore from backup", `<p class="sub" style="margin-top:0">Pick a file made with "Download full backup". Nothing already in your tracker is changed or duplicated; only what is missing is added back.</p>
    <label class="f">Backup file<input type="file" id="rst-file" accept=".xlsx"></label><div id="rst-area" style="margin-top:12px"></div>`, `<button class="btn pri" data-act="rstgo" disabled>Restore</button>`);
}
async function rstFile(file) {
  const area = $("#rst-area"); area.innerHTML = `<span class="sub">Reading file...</span>`;
  try {
    const sheets = /\.xlsx$/i.test(file.name) ? await readXlsxValues(await file.arrayBuffer()) : [];
    const sh = sheets.find(s => s.rows[0] && s.rows[0][0] === "DYNOLT_TRACKER_RESTORE_V1");
    if (!sh) { area.innerHTML = `<div class="note err">This is not a tracker backup file. Use a file made with "Download full backup". To bring in tasks from another Excel, use Import instead.</div>`; return; }
    const P = JSON.parse(sh.rows.slice(1).map(r => String(r[0] ?? "")).join(""));
    const mineT = tasks.filter(mine), have = new Set(mineT.map(t => normT(t.title)));
    const missT = P.tasks.filter(t => !have.has(normT(t.title))), keptT = P.tasks.length - missT.length;
    const missP = P.people.filter(p => !team().some(q => q.name.toLowerCase() === String(p.name).toLowerCase()));
    const missC = P.categories.filter(c => !cats.some(x => x.name.toLowerCase() === String(c).toLowerCase()));
    const missTp = P.templates.filter(t => !templates.some(x => x.name.toLowerCase() === String(t.name).toLowerCase()));
    RST = { P, missT, missP, missC, missTp };
    const other = P.owner && P.owner.email && P.owner.email.toLowerCase() !== String(me.email).toLowerCase();
    area.innerHTML = `${other ? `<div class="note err">This backup belongs to ${esc(P.owner.email)}. Restoring it copies their tasks into your tracker.</div>` : ""}
      <div class="note">Backup of <b>${esc(fmt(P.exported_on))}</b>${P.owner && P.owner.name ? ` from ${esc(P.owner.name)}` : ""}: ${pl(P.tasks.length, "task")}, ${pl(P.people.length, "team member")}.</div>
      <table class="t" style="margin-top:10px"><tbody>
        <tr><td>Tasks missing from your tracker</td><td class="n"><b>${missT.length}</b></td></tr>
        <tr><td>Tasks already there (left as they are)</td><td class="n">${keptT}</td></tr>
        <tr><td>Team members to add back</td><td class="n">${missP.length}</td></tr>
        <tr><td>Categories to add back</td><td class="n">${missC.length}</td></tr>
        <tr><td>Templates to add back</td><td class="n">${missTp.length}</td></tr></tbody></table>
      ${missT.length ? `<div class="tlist" style="max-height:180px;overflow:auto;padding:6px 12px;margin-top:10px">${missT.slice(0, 50).map(t => `<div style="padding:3px 0">#${t.no} ${esc(t.title)} <span class="sub">· ${esc(t.status)}</span></div>`).join("")}${missT.length > 50 ? `<div class="sub">and ${missT.length - 50} more</div>` : ""}</div>
      ${missT.some(t => t.status === "Completed" || t.status === "Dropped") ? `<label class="chk" style="margin-top:8px"><input type="checkbox" id="rst-closed" checked> Also restore the ${missT.filter(t => t.status === "Completed" || t.status === "Dropped").length} closed ones</label>` : ""}` : ""}
      <p class="sub" style="margin:10px 0 0">Restored tasks get new numbers. Their updates come back with the original date and author written at the start.</p>`;
    $('[data-act="rstgo"]').disabled = !(missT.length || missP.length || missC.length || missTp.length);
  } catch (e) { area.innerHTML = `<div class="note err">Could not read the file: ${esc(errMsg(e))}</div>`; }
}
async function rstGo() {
  const { P, missP, missC, missTp } = RST; let { missT } = RST;
  if ($("#rst-closed") && !$("#rst-closed").checked) missT = missT.filter(t => t.status !== "Completed" && t.status !== "Dropped");
  const btn = $('[data-act="rstgo"]'); btn.disabled = true; btn.textContent = "Restoring...";
  const pmap = new Map(); let n = 0, failed = [];
  try {
    for (const c of missC) { try { await api.addCategory(c); } catch (e) {} }
    for (const p of missP) { const np = await api.addPerson({ name: p.name, email: p.email || null, shared: !!p.shared && !!p.email }); pmap.set(p.id, np.id); }
    for (const p of P.people) if (!pmap.has(p.id)) { const q = team().find(x => x.name.toLowerCase() === String(p.name).toLowerCase()); if (q) pmap.set(p.id, q.id); }
    for (const t of missTp) { try { await api.addTemplate({ name: t.name, title: t.title || t.name, category: t.category || null, priority: t.priority || null, recurrence: t.recurrence || null, checklist: (t.checklist || []).map(x => ({ text: x.text, done: false })) }); } catch (e) {} }
    const noMap = new Map(tasks.filter(mine).map(t => [normT(t.title), t.id])), made = [];
    const byNo = new Map(P.tasks.map(t => [t.no, t]));
    for (const t of missT.slice().sort((a, b) => a.no - b.no)) {
      const ck = (t.checklist || []).map(x => { const y = { text: x.text, done: !!x.done }; const pid = x.person_id ? pmap.get(x.person_id) : null; if (pid) { y.person_id = pid; if (x.share) y.share = true; } return y; });
      const row = { title: t.title, category: t.category || null, priority: t.priority || null, status: t.status, due_date: t.due_date || null, due_time: t.due_date ? t.due_time || null : null, waiting_on: t.waiting_on || null, person_id: t.person_id ? pmap.get(t.person_id) || null : null, owner_id: me.id, checklist: ck, recurrence: t.recurrence || null, assignee_can_see: t.assignee_can_see !== false, assignee_can: Array.isArray(t.assignee_can) ? t.assignee_can : DEF_CAN, validated: t.status === "Completed" && !!t.validated };
      try {
        const nt = await api.insertTask(row); noMap.set(normT(t.title), nt.id); made.push([t, nt]); n++;
        const N = P.notes.filter(x => x.task_no === t.no).sort((a, b) => a.created_at < b.created_at ? -1 : 1).map(x => `[${fmtTime(x.created_at)}${x.author_name ? " · " + x.author_name : ""}] ${x.body}`);
        await api.addNotes(nt.id, [...N, `Restored from the backup of ${fmt(P.exported_on)}`]);
        btn.textContent = `Restoring ${n} of ${missT.length}`;
      } catch (e) { failed.push(`#${t.no} ${t.title}: ${errMsg(e)}`); }
    }
    for (const [t, nt] of made) {
      const patch = {};
      if (t.parent_no && byNo.get(t.parent_no)) { const pid = noMap.get(normT(byNo.get(t.parent_no).title)); if (pid) patch.parent_id = pid; }
      if (t.blocked_by_no && byNo.get(t.blocked_by_no)) { const bid = noMap.get(normT(byNo.get(t.blocked_by_no).title)); if (bid) patch.blocked_by = bid; }
      if (Object.keys(patch).length) { try { await api.updateTask(nt.id, patch); } catch (e) {} }
    }
    closeModal(); await reload();
    toast(`Restored ${pl(n, "task")}${missP.length ? `, ${pl(missP.length, "team member")}` : ""}${failed.length ? `. ${failed.length} could not be restored` : ""}`);
    if (failed.length) console.warn("Not restored:", failed);
  } catch (e) { toast(errMsg(e)); await reload(); } finally { btn.disabled = false; btn.textContent = "Restore"; }
}

/* ---------- Import ---------- */
let IMP = null, ZP = null;
function loadZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  if (ZP) return ZP;
  ZP = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/jszip.min.js"; s.onload = () => res(window.JSZip); s.onerror = () => { ZP = null; rej(new Error("Could not load the file reader. Check your connection.")); }; document.head.appendChild(s); });
  return ZP;
}
/* Reads cell values only, so large formatting or validation ranges in real-world files do not matter. */
async function readXlsxValues(buf) {
  const Z = await loadZip(), zip = await Z.loadAsync(buf), P = new DOMParser();
  const xml = async p => { const f = zip.file(p); return f ? P.parseFromString(await f.async("string"), "application/xml") : null; };
  const byTag = (n, t) => [...n.getElementsByTagName(t)];
  const ss = await xml("xl/sharedStrings.xml");
  const strings = ss ? byTag(ss, "si").map(si => byTag(si, "t").map(t => t.textContent).join("")) : [];
  const wb = await xml("xl/workbook.xml"), rels = await xml("xl/_rels/workbook.xml.rels");
  const relMap = {}; if (rels) byTag(rels, "Relationship").forEach(r => relMap[r.getAttribute("Id")] = r.getAttribute("Target"));
  const out = [];
  for (const sh of byTag(wb, "sheet")) {
    const rid = sh.getAttribute("r:id") || sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    let target = relMap[rid] || ""; target = target.replace(/^\//, ""); if (!target.startsWith("xl/")) target = "xl/" + target;
    const doc = await xml(target); if (!doc) continue;
    const rows = [];
    for (const r of byTag(doc, "row")) {
      const a = []; let has = false;
      for (const c of byTag(r, "c")) {
        const ref = c.getAttribute("r") || "", col = ref.replace(/\d+/g, "").split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute("t"), vEl = byTag(c, "v")[0], v = vEl ? vEl.textContent : null;
        let val = null;
        if (t === "s" && v !== null) val = strings[+v] ?? ""; else if (t === "inlineStr") val = byTag(c, "t").map(x => x.textContent).join(""); else if (t === "b") val = v === "1"; else if (t === "str" || t === "e") val = v; else if (v !== null) val = Number(v);
        if (col >= 0 && val !== null && val !== "") { a[col] = val; has = true; }
      }
      if (has) rows.push(a);
    }
    if (rows.length) out.push({ name: sh.getAttribute("name"), rows });
  }
  return out;
}
const SYN = { title: ["task", "title", "task name", "description", "activity", "action point"], person: ["assigned to", "assigned", "assignee", "person"], person2: ["in charge", "incharge", "responsible", "owner"], category: ["category", "categories", "dept", "department", "type"], priority: ["priority", "urgent"], status: ["status", "state"], due: ["due date", "due", "target date", "deadline", "target"], time: ["due time", "time", "deadline time", "target time"], waiting: ["waiting on", "dependency", "blocker", "waiting"], update: ["latest update", "remarks", "remark", "update", "comments", "comment", "notes"] };
function importModal() {
  openModal("Import tasks from Excel", `<p class="sub" style="margin-top:0">Upload an .xlsx or .csv file with a header row. Every sheet in the workbook is read. Columns are matched by name: Task, Assigned To (or In Charge), Category, Priority, Status, Due Date, Due Time, Waiting On (or Dependency), Remarks.</p>
    <label class="f">File<input type="file" id="imp-file" accept=".xlsx,.csv"></label><div id="imp-area" style="margin-top:12px"></div>`, `<button class="btn pri" data-act="impgo" disabled>Import</button>`);
}
const normStatus = s => { s = String(s || "").toLowerCase().replace(/\s+/g, ""); if (!s) return "Not Started"; if (/complet|done|closed/.test(s)) return "Completed"; if (/hold/.test(s)) return "On Hold"; if (/drop|cancel/.test(s)) return "Dropped"; if (/notst|notsar|open|new|pending/.test(s)) return "Not Started"; return "In Progress"; };
const toISO = v => { if (!v) return null; if (typeof v === "number") return v > 20000 && v < 80000 ? iso(new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5)) : null; if (v instanceof Date && !isNaN(v)) return iso(v); if (typeof v === "object" && v.result) return toISO(v.result); const s = String(v).trim(); let m; if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`; if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/))) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; } if (/^\d{5}$/.test(s)) return iso(new Date(Date.UTC(1899, 11, 30) + (+s) * 864e5)); return null; };
const toTime = v => { if (v == null || v === "") return null; if (typeof v === "number") { const m = Math.round((v % 1) * 1440); return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00`; } const s = String(v).trim().toLowerCase(), m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/); if (!m) return null; let h = +m[1]; if (m[3] === "pm" && h < 12) h += 12; if (m[3] === "am" && h === 12) h = 0; if (h > 23) return null; return `${String(h).padStart(2, "0")}:${m[2] || "00"}:00`; };
const tidy = s => String(s || "").replace(/[ \t\u00a0]{2,}/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
const cellText = v => v == null ? "" : typeof v === "object" ? (v.text || v.result || (v.richText ? v.richText.map(r => r.text).join("") : v instanceof Date ? iso(v) : "")) : String(v);
async function readImport(file) {
  let sheets = [];
  if (/\.csv$/i.test(file.name)) {
    const txt = await file.text(), rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < txt.length; i++) { const ch = txt[i]; if (q) { if (ch === '"' && txt[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { row.push(cur); cur = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; } else cur += ch; }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    sheets = [{ name: file.name, rows }];
  } else {
    sheets = await readXlsxValues(await file.arrayBuffer());
  }
  return sheets;
}
function mapSheet(sh) {
  const hi = sh.rows.findIndex(r => r.some(c => SYN.title.includes(cellText(c).trim().toLowerCase())));
  if (hi < 0) return null;
  const head = sh.rows[hi].map(c => cellText(c).trim().toLowerCase()), idx = {};
  for (const [k, names] of Object.entries(SYN)) { for (const n of names) { const i = head.indexOf(n); if (i >= 0) { idx[k] = i; break; } } }
  if (idx.person === undefined && idx.person2 === undefined) { const i = head.findIndex(h => /assign|charge|owner/.test(h)); if (i >= 0) idx.person = i; }
  /* Day-by-day columns whose header is a date hold dated updates. */
  const dayCols = sh.rows[hi].map((c, i) => { const s = cellText(c).trim(); const d = typeof c === "number" ? toISO(c) : /^\d{1,4}[-\/.]\d{1,2}[-\/.]\d{1,4}$/.test(s) ? toISO(s) : null; return d && !Object.values(idx).includes(i) ? { i, d } : null; }).filter(Boolean).sort((x, y) => x.d < y.d ? -1 : 1);
  const who = r => (idx.person !== undefined ? cellText(r[idx.person]).trim() : "") || (idx.person2 !== undefined ? cellText(r[idx.person2]).trim() : "");
  const rows = sh.rows.slice(hi + 1).map(r => ({ title: cellText(r[idx.title]).trim(), person: who(r), days: dayCols.map(c => ({ d: c.d, text: tidy(cellText(r[c.i])) })).filter(x => x.text), category: idx.category !== undefined ? cellText(r[idx.category]).trim().replace(/^CQC$/i, "CQA") : "", urgent: idx.priority !== undefined && /high|urgent|yes|^1$/i.test(cellText(r[idx.priority])), status: normStatus(idx.status !== undefined ? cellText(r[idx.status]) : ""), due: idx.due !== undefined ? toISO(r[idx.due]) : null, time: idx.time !== undefined ? toTime(r[idx.time]) : null, waiting: idx.waiting !== undefined ? cellText(r[idx.waiting]).trim() : "", update: idx.update !== undefined ? tidy(cellText(r[idx.update])) : "" })).filter(r => r.title);
  return { idx, rows, start: dayCols.length ? dayCols[0].d : null };
}
async function impFile(file) {
  const area = $("#imp-area"); area.innerHTML = `<span class="sub">Reading file...</span>`;
  try {
    const sheets = await readImport(file);
    const mapped = sheets.map(sh => { const m = mapSheet(sh); return m && m.rows.length ? { name: sh.name, ...m } : null; }).filter(Boolean);
    if (!mapped.length) { area.innerHTML = `<div class="note err">No sheet in this file has a header row with a "Task" column.</div>`; return; }
    const nums = mapped.map(s => { const m = s.name.match(/(\d+)(?!.*\d)/); return m ? +m[1] : null; });
    const numbered = mapped.length > 1 && nums.every(n => n !== null) && new Set(nums).size === nums.length;
    const dated = mapped.length > 1 && mapped.every(s => s.start), future = dated ? mapped.filter(s => s.start > TODAY()) : [];
    IMP = { file: file.name, mapped, numbered, nums, dated, skipped: sheets.length - mapped.length };
    area.innerHTML = `${mapped.length > 1 ? `<label class="f" style="margin-bottom:10px">Sheets<select id="imp-sheet"><option value="all">All ${mapped.length} sheets, combined</option>${mapped.map((s, i) => `<option value="${i}">${esc(s.name)} only</option>`).join("")}</select></label>
      ${future.length ? `<label class="chk" style="margin-bottom:10px"><input type="checkbox" id="imp-future"> Include ${pl(future.length, "future week")} (${esc(future.map(s => s.name).join(", "))}). Left out by default: they start after today, so they are usually copies made in advance.</label>` : ""}
      ${numbered || dated ? "" : `<label class="chk" style="margin-bottom:10px"><input type="checkbox" id="imp-firstnew"> The newest sheet is the first one in the workbook</label>`}` : ""}<div id="imp-prev"></div>`;
    impPreview();
  } catch (e) { area.innerHTML = `<div class="note err">Could not read the file: ${esc(errMsg(e))}</div>`; }
}
/* Combine the chosen sheets, oldest first, into one entry per task. Newer values win; every distinct remark becomes an update. */
function impCombine() {
  const sel = $("#imp-sheet") ? $("#imp-sheet").value : "all";
  let list = IMP.mapped.map((s, i) => ({ ...s, n: IMP.nums[i], i }));
  if (sel !== "all") list = [list[+sel]];
  else if (IMP.dated) { list.sort((x, y) => x.start < y.start ? -1 : x.start > y.start ? 1 : 0); if (!($("#imp-future") && $("#imp-future").checked)) list = list.filter(s => s.start <= TODAY()); if (!list.length) list = IMP.mapped.map((s, i) => ({ ...s, i })); }
  else if (IMP.numbered) list.sort((x, y) => x.n - y.n);
  else if ($("#imp-firstnew") && $("#imp-firstnew").checked) list.reverse();
  const multi = list.length > 1, groups = [], exact = new Map(); let rowsN = 0;
  for (const sh of list) for (const r of sh.rows) {
    rowsN++;
    const k = normT(r.title); let g = exact.get(k);
    if (!g) { g = groups.find(x => simil(k, x.key) >= SIM); if (g) exact.set(k, g); }
    if (!g) { g = { key: k, title: r.title, person: "", category: "", urgent: false, status: "Not Started", due: null, time: null, waiting: "", notes: [], sheets: 0, last: "" }; groups.push(g); exact.set(k, g); }
    g.title = r.title; g.sheets++; g.last = sh.name; g.status = r.status;
    if (r.person) g.person = r.person; if (r.category) g.category = r.category; if (r.due) { g.due = r.due; g.time = r.time; } if (r.waiting) g.waiting = r.waiting; g.urgent = r.urgent;
    g.seen = g.seen || new Set();
    for (const x of r.days || []) { const k = normT(x.text); if (k && !g.seen.has(k)) { g.seen.add(k); g.notes.push(`[${fmt(x.d)}] ${x.text}`); } }
    if (r.update) { const k = normT(r.update); if (!g.seen.has(k)) { g.seen.add(k); g.notes.push(multi ? `[${sh.name}] ${r.update}` : r.update); } }
  }
  return { list, groups, rowsN, multi };
}
function impPreview() {
  const el = $("#imp-prev"), go = $('[data-act="impgo"]'), C = impCombine(), mineT = tasks.filter(mine);
  const byName = new Map(team().map(p => [p.name.toLowerCase(), p.id]));
  const incOf = g => ({ person_id: g.person ? byName.get(g.person.toLowerCase()) || null : null, personName: g.person, category: g.category, due_date: g.due, due_time: g.due ? g.time : null, waiting_on: g.waiting, priority: g.urgent ? "HIGH" : null, status: g.status, notes: g.notes });
  const fresh = [], dups = [];
  for (const g of C.groups) { const m = findMatch(g.title, mineT); if (!m) { fresh.push(g); continue; } const items = diffInto(m, incOf(g)); dups.push({ g, e: m, items, act: items.length ? "merge" : "skip" }); }
  /* two rows in the file that match the same existing task: merge into the first, create none */
  IMP.C = C; IMP.fresh = fresh; IMP.dups = dups; IMP.incOf = incOf;
  const done = fresh.filter(g => g.status === "Completed" || g.status === "Dropped").length;
  const names = [...new Set(C.groups.map(g => g.person).filter(Boolean))], newNames = names.filter(n => !byName.has(n.toLowerCase()));
  const span = C.multi ? `${C.list.length} sheets (${esc(C.list[0].name)} to ${esc(C.list[C.list.length - 1].name)}), newest values taken from ${esc(C.list[C.list.length - 1].name)}. ` : "";
  const summary = it => it.length ? it.map(x => x.label + (x.kind === "change" ? " (differs)" : "")).join(", ") : "Nothing new";
  el.innerHTML = `<div class="note">${span}${C.rowsN} rows combined into <b>${pl(C.groups.length, "task")}</b>: <b>${fresh.length} new</b>, <b>${dups.length} already in your tracker</b>.${IMP.skipped ? ` ${pl(IMP.skipped, "sheet")} without a Task column ignored.` : ""}</div>
    <h4 style="margin:14px 0 6px">New tasks <span class="sub">${fresh.length}</span></h4>
    ${fresh.length ? `<div class="tlist" style="max-height:220px;overflow:auto"><div class="tw"><table class="t"><thead><tr><th>Task</th><th>Person</th><th>Status</th><th>Due</th><th class="n">Updates</th></tr></thead><tbody>${fresh.slice(0, 40).map(g => `<tr><td>${esc(g.title)}</td><td>${esc(g.person)}</td><td>${esc(g.status)}</td><td>${esc(fmt(g.due || ""))}</td><td class="n">${g.notes.length}</td></tr>`).join("")}</tbody></table></div></div>${fresh.length > 40 ? `<p class="tiny">and ${fresh.length - 40} more</p>` : ""}
    ${done ? `<label class="chk" style="margin-top:8px"><input type="checkbox" id="imp-skipdone" checked> Skip the ${done} new ones that are already Completed or Dropped</label>` : ""}` : `<p class="sub" style="margin:0">None.</p>`}
    <h4 style="margin:16px 0 6px">Already in your tracker <span class="sub">${dups.length}</span></h4>
    ${dups.length ? `<p class="sub" style="margin:0 0 6px">For each one, choose what to do. "Add new info" only fills empty fields and adds remarks that are not there yet.</p>
    <div class="tlist" style="max-height:300px;overflow:auto"><div class="tw"><table class="t"><thead><tr><th>In the file</th><th>In your tracker</th><th>New information</th><th>Action</th></tr></thead><tbody>${dups.map((d, i) => `<tr><td>${esc(d.g.title)}</td><td>#${d.e.no} ${esc(d.e.title.slice(0, 40))}</td><td class="sub">${esc(summary(d.items))}</td><td><select data-dupact="${i}" style="min-height:32px;font-size:13px">${d.items.some(x => x.kind === "add") ? `<option value="merge"${d.act === "merge" ? " selected" : ""}>Add new info to #${d.e.no}</option>` : d.items.length ? `<option value="merge"${d.act === "merge" ? " selected" : ""}>Update #${d.e.no}</option>` : ""}<option value="new">Create as a new task</option><option value="skip"${d.act === "skip" ? " selected" : ""}>Skip</option></select></td></tr>`).join("")}</tbody></table></div></div>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="imp-replace"> Also replace values that differ (status, due date, assignee and so on) with the ones from the file</label>` : `<p class="sub" style="margin:0">None.</p>`}
    ${newNames.length ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="imp-newp" checked> Add ${pl(newNames.length, "new team member")}: ${esc(newNames.join(", "))}</label>` : ""}`;
  go.disabled = !fresh.length && !dups.length;
}
/* The last Excel import is remembered on this device so it can be undone: the tasks it created are
   deleted, the tasks it changed get their earlier values back, and team members and categories it
   added are removed if nothing uses them any more. */
const impKey = () => `tt_lastimport_${me.id}`;
function getImpLog() { try { return JSON.parse(localStorage.getItem(impKey()) || "null"); } catch (e) { return null; } }
function saveImpLog(l) { try { localStorage.setItem(impKey(), JSON.stringify(l)); } catch (e) {} }
function impUndoCard() {
  const L = getImpLog(); if (!L) return "";
  const live = L.created.filter(id => tById(id)).length, ch = L.merged.filter(m => tById(m.id)).length;
  if (!live && !ch) return "";
  return `<div class="impundo"><div class="grow"><b>Last import:</b> ${esc(L.file)}, ${esc(fmtTime(L.at))}<br><span class="sub">${[live ? pl(live, "task") + " it created" : "", ch ? pl(ch, "task") + " it changed" : ""].filter(Boolean).join(", ")}</span></div><button class="btn danger" data-act="impundo">${ic("x")} Undo this import</button></div>`;
}
function impUndoAsk() {
  const L = getImpLog(); if (!L) return toast("There is no import to undo");
  const made = L.created.map(tById).filter(Boolean), ch = L.merged.filter(m => tById(m.id));
  const at = new Date(L.at).getTime(), touched = made.filter(t => t.changed_at && new Date(t.changed_at).getTime() > at + 60000);
  openModal("Undo this import?", `<p style="margin-top:0">From <b>${esc(L.file)}</b>, imported ${esc(fmtTime(L.at))}.</p><ul style="margin:0 0 10px;padding-left:18px;line-height:1.7">
    ${made.length ? `<li><b>${pl(made.length, "task")}</b> it created will be deleted, with their updates and attachments.</li>` : ""}
    ${ch.length ? `<li><b>${pl(ch.length, "task")}</b> it changed get their earlier details back (title, person, category, urgency, status, due date, waiting on, checklist). Updates it added stay in their history.</li>` : ""}
    ${L.people.length || L.cats.length ? `<li>Team members and categories it added are removed if nothing else uses them.</li>` : ""}</ul>
    ${touched.length ? `<p class="warnp">${pl(touched.length, "imported task")} ${touched.length === 1 ? "was" : "were"} changed after the import (${touched.slice(0, 4).map(t => esc(t.title)).join(", ")}${touched.length > 4 ? ", ..." : ""}). ${touched.length === 1 ? "It" : "They"} will be deleted too.</p>` : ""}
    <p class="sub" style="margin:0">This cannot be undone.</p>`,
    `<button class="btn danger" data-act="impundogo">${ic("x")} Undo import</button><button class="btn" data-act="mclose">Keep everything</button>`);
}
async function impUndoGo() {
  const L = getImpLog(); if (!L) return;
  const b = $('[data-act="impundogo"]'); if (b) b.disabled = true;
  let del = 0, back = 0, fail = 0;
  try {
    for (const id of L.created) { if (!tById(id) || !mine(tById(id))) continue; try { await api.deleteTask(id); del++; } catch (e) { fail++; } }
    for (const m of L.merged) {
      const t = tById(m.id); if (!t || !mine(t)) continue;
      const patch = {}; for (const [k, v] of Object.entries(m.before)) if (JSON.stringify(k === "checklist" ? cl(t).map(x => ({ text: x.text, done: !!x.done, person_id: x.person_id || null })) : (t[k] ?? null)) !== JSON.stringify(k === "checklist" ? v.map(x => ({ text: x.text, done: !!x.done, person_id: x.person_id || null })) : v)) patch[k] = v;
      if (!Object.keys(patch).length) continue;
      try { await api.updateTask(t.id, importantChanges(t, patch).length ? withReason(patch, `Undo of Excel import (${L.file})`) : patch); back++; } catch (e) { fail++; }
    }
    await reload();
    for (const pid of L.people) if (people.some(p => p.id === pid) && !tasks.some(t => t.person_id === pid || cl(t).some(x => x.person_id === pid))) { try { await api.deletePerson(pid); } catch (e) {} }
    for (const c of L.cats) { const k = cats.find(x => x.name.toLowerCase() === c.toLowerCase()); if (k && k.id && !tasks.some(t => mine(t) && (t.category || "").toLowerCase() === c.toLowerCase())) { try { await api.deleteCategory(k.id); } catch (e) {} } }
    try { localStorage.removeItem(impKey()); } catch (e) {}
    closeModal(); await reload();
    toast(`Import undone: ${pl(del, "task")} deleted${back ? `, ${pl(back, "task")} put back` : ""}${fail ? `. ${fail} could not be changed` : ""}`);
  } catch (e) { toast(errMsg(e)); if (b) b.disabled = false; }
}
async function impGo() {
  if (!IMP || !IMP.C) return;
  const btn = $('[data-act="impgo"]'); btn.disabled = true;
  const addNewP = $("#imp-newp") ? $("#imp-newp").checked : false, replace = $("#imp-replace") ? $("#imp-replace").checked : false;
  const cache = new Map(team().map(p => [p.name.toLowerCase(), p.id]));
  let fresh = IMP.fresh; if ($("#imp-skipdone") && $("#imp-skipdone").checked) fresh = fresh.filter(g => g.status !== "Completed" && g.status !== "Dropped");
  const dups = IMP.dups.map((d, i) => ({ ...d, act: ($(`[data-dupact="${i}"]`) || {}).value || d.act }));
  const toNew = [...fresh, ...dups.filter(d => d.act === "new").map(d => d.g)], toMerge = dups.filter(d => d.act === "merge");
  const total = toNew.length + toMerge.length; if (!total) { btn.disabled = false; return toast("Nothing to import with these choices"); }
  const log = { file: IMP.file || "Excel file", at: new Date().toISOString(), created: [], merged: [], people: [], cats: [] };
  const peopleBefore = new Set(team().map(p => p.id));
  const ensureCat = async c => { if (c && !cats.some(x => x.name.toLowerCase() === c.toLowerCase())) { try { await api.addCategory(c); log.cats.push(c); } catch (e) {} cats.push({ name: c }); } };
  const pid = async name => { if (!name) return null; const k = name.toLowerCase(); if (cache.has(k)) return cache.get(k); if (!addNewP) return null; const p = await api.addPerson({ name }); cache.set(k, p.id); return p.id; };
  let n = 0, created = 0, updated = 0;
  try {
    for (const g of toNew) {
      await ensureCat(g.category);
      const t = await api.insertTask({ title: g.title, person_id: await pid(g.person), category: g.category || null, priority: g.urgent ? "HIGH" : null, status: g.status, due_date: g.due, due_time: g.due ? g.time : null, waiting_on: g.waiting || null, owner_id: me.id, checklist: [] });
      log.created.push(t.id); await api.addNotes(t.id, g.notes); created++; n++; btn.textContent = `Working ${n} of ${total}`;
    }
    for (const d of toMerge) {
      const items = d.items.map(x => ({ ...x, on: x.kind === "add" || replace }));
      if (items.some(x => x.on && x.key === "person_id" && String(x.val).startsWith("__new:") && !addNewP)) items.forEach(x => { if (x.key === "person_id" && String(x.val).startsWith("__new:")) x.on = false; });
      const cItem = items.find(x => x.on && x.key === "category"); if (cItem) await ensureCat(cItem.val);
      const before = {}; ["title", "person_id", "category", "priority", "status", "due_date", "due_time", "waiting_on", "checklist"].forEach(k => before[k] = k === "checklist" ? cl(d.e).map(x => ({ ...x })) : (d.e[k] ?? null));
      if (await applyMerge(d.e, items, cache, `Updated from Excel import (${IMP.file})`)) { updated++; log.merged.push({ id: d.e.id, before }); } n++; btn.textContent = `Working ${n} of ${total}`;
    }
    closeModal(); await reload(); log.people = team().filter(p => !peopleBefore.has(p.id)).map(p => p.id); saveImpLog(log); render();
    toast(`${pl(created, "task")} created, ${updated} existing ${updated === 1 ? "task" : "tasks"} updated. Undo it anytime from Settings, Your data`);
  } catch (e) { await reload(); log.people = team().filter(p => !peopleBefore.has(p.id)).map(p => p.id); if (log.created.length || log.merged.length) saveImpLog(log); render(); toast(`Stopped after ${n}: ${errMsg(e)}${log.created.length || log.merged.length ? ". You can undo what was imported from Settings, Your data" : ""}`); } finally { btn.disabled = false; btn.textContent = "Import"; }
}

function paintPreview() {
  let id = null; try { id = sessionStorage.getItem("tt_preview"); } catch (e) {}
  const t = id && me && me.is_admin ? profiles.find(x => x.id === id) : null;
  if (id && !t && me && profiles.length) { try { sessionStorage.removeItem("tt_preview"); } catch (e) {} }
  preview = t ? { id: t.id, name: t.full_name || t.email, perms: effPerms(t) } : null;
  const b = $("#pvbar"); if (!b) return;
  const on = !!(preview || (ADMIN_ONLY && me && me.is_admin));
  b.hidden = !on; document.body.classList.toggle("pv", on);
  if (on && !preview) b.innerHTML = `<span><b>Admin account</b><span class="pvlong">: the whole app with sample tasks. Nothing is saved; your own tasks are in your personal account.</span></span><span class="grow"></span><a class="btn" href="admin.html">Admin console</a>`;
  if (preview) { const off = Object.entries(preview.perms).filter(([, v]) => v === false).length;
    b.innerHTML = `<span>Previewing as <b>${esc(preview.name)}</b><span class="pvlong">: their pages and buttons${off ? `, ${off} switched off` : ", nothing switched off"}. Sample tasks; nothing is saved.</span></span><span class="grow"></span><button class="btn" data-act="pvexit">Exit preview</button>`; }
}
/* Server-side refusals carry a code before the colon; show the readable part. */
function friendly(err) { const m = (err && err.message) || String(err); const k = m.match(/^TT_[A-Z_]+:\s*(.*)$/s); return k ? k[1][0].toUpperCase() + k[1].slice(1) : errMsg(err); }
/* =========================================================== load */
async function reload() {
  if (!me || loading) return; loading = true;
  try {
    const [d, A, N, FW, SG, JT, FR, IN] = await Promise.all([api.loadAll(), api.activity().catch(() => []), api.notes().catch(() => []), (api.forwarded ? api.forwarded() : Promise.resolve([])).catch(() => []), (api.suggestions ? api.suggestions() : Promise.resolve([])).catch(() => []), (api.jobTitles ? api.jobTitles() : Promise.resolve(null)).catch(() => null), (api.fwdReqs ? api.fwdReqs() : Promise.resolve(null)).catch(() => null), (api.initiatives ? api.initiatives() : Promise.resolve(null)).catch(() => null)]);
    jobTitles = JT; fwdReqs = FR || []; iniOk = IN !== null; inits = IN || []; fwdOk = FR !== null; fwd = new Map((FW || []).map(r => [r.parent_id, r])); sugg = SG || [];
    fwdTree = new Map(); if (api.forwardTree && (FW || []).length) { try { for (const r of await api.forwardTree()) { if (!fwdTree.has(r.root_id)) fwdTree.set(r.root_id, []); fwdTree.get(r.root_id).push(r); } } catch (e) {} }
    notesBy = new Map(); for (const n of N || []) { if (!notesBy.has(n.task_id)) notesBy.set(n.task_id, []); notesBy.get(n.task_id).push(n); }
    tasks = d.tasks; people = d.people; cats = d.categories; profiles = d.profiles; templates = d.templates || []; activity = A || [];
    const p = profiles.find(x => x.id === me.id); if (p) me = { ...me, full_name: p.full_name, email: p.email || me.email, is_admin: !!p.is_admin, weekly_email: p.weekly_email !== false, avatar: p.avatar || null, perms: p.perms || {}, username: p.username || "", has_user: "username" in p, has_weekly: "weekly_email" in p, job_title_id: p.job_title_id || null, has_title: "job_title_id" in p };
    paintPreview();
    parentInfo = new Map(); if (api.subtaskParents && tasks.some(t => t.parent_id && !tById(t.parent_id))) { try { (await api.subtaskParents()).forEach(r => parentInfo.set(r.id, r)); } catch (e) {} }
    if (preview || (ADMIN_ONLY && me.is_admin)) { const S = sampleData(me.id); tasks = S.tasks; people = S.people; cats = S.categories; templates = S.templates; inits = []; activity = []; notesBy = new Map(); fwd = new Map(); sugg = []; if (preview) me.full_name = preview.name; }
    if (api.siteSettings) [site, emailReq] = await Promise.all([api.siteSettings().catch(() => null), api.emailRequest ? api.emailRequest().catch(() => null) : null]);
    const ids = new Set(tasks.map(t => t.id)); [...selected].forEach(id => { if (!ids.has(id)) selected.delete(id); });
    if (!tasks.some(forMe)) scope = "mine";
    else if (!reload.scoped && !tasks.some(mine)) scope = "shared";
    reload.scoped = true;
  } catch (e) { toast(errMsg(e)); }
  finally { loading = false; }
  const ae = document.activeElement, typing = ae && ae.matches && ae.matches("#page input:not(#q2):not([type=checkbox]), #page textarea");
  if (!typing) render(); else renderShell();
  refreshOpenTask();
  checkAlerts();
}
/* Live: an open task that changed elsewhere is redrawn, unless you have unsaved edits in it. */
const taskSig = t => t ? JSON.stringify([t.status, t.title, t.due_date, t.due_time, t.person_id, t.validated, t.checklist, t.waiting_on, t.priority, t.category, t.drop_requested, (notesBy.get(t.id) || []).length]) : "";
function refreshOpenTask() {
  if (!editing || !editing.id || !panelOpen()) return;
  const now = tById(editing.id); if (!now) return;
  if (taskSig(now) === taskSig(editing)) return;
  if (isDirty()) { const pb = $("#pb"); if (pb && !$("#livenote")) pb.insertAdjacentHTML("afterbegin", `<div class="note" id="livenote">Someone else just changed this task. Save or close to see their change.</div>`); return; }
  const y = $("#pb") ? $("#pb").scrollTop : 0; openTask(editing.id).then(() => { if ($("#pb")) $("#pb").scrollTop = y; });
}
function setLive(on) { document.querySelectorAll("[data-live]").forEach(b => { b.classList.toggle("live", on); b.title = on ? "Live: changes from others appear on their own. Click to refresh now." : "Reconnecting. Click to refresh now."; }); }
async function refreshNow(btn) { if (btn) btn.classList.add("spin"); await reload(); if (window.PD && PD.reload) await PD.reload(); if (btn) setTimeout(() => btn.classList.remove("spin"), 300); toast("Up to date"); }
async function start() {
  if (!api) { render(); return; }
  if (lmode === "recover") { me = null; render(); return; }
  const u = await api.user().catch(() => null);
  if (u) { me = { id: u.id, email: u.email, full_name: "", is_admin: false }; await reload(); api.subscribe(() => { clearTimeout(start.t); start.t = setTimeout(reload, 400); }, st => setLive(st === "SUBSCRIBED"));
    /* a tap on a phone or desktop notification opens its task */
    const oq = +new URLSearchParams(location.search).get("open"); if (oq) { try { history.replaceState(history.state, "", location.pathname + location.hash); } catch (e) {} if (tById(oq)) openTask(oq); } }
  else render();
}

/* =========================================================== job title gate */
/* Everyone needs a job title. Accounts that do not have one see this before anything else.
   They pick one (or type a new one, when the admin allows it). Only an admin changes it afterwards. */
const needsTitle = () => !!(me && !preview && me.has_title && jobTitles !== null && !me.job_title_id);
function titleField(id, listId, names, allowNew, value) {
  return allowNew
    ? `<input id="${id}" list="${listId}" value="${esc(value || "")}" autocomplete="organization-title" placeholder="e.g. Quality Engineer" maxlength="60"><datalist id="${listId}">${names.map(n => `<option value="${esc(n)}"></option>`).join("")}</datalist>`
    : `<select id="${id}">${opt(names.map(n => [n, n]), value || "", "Choose your job title")}</select>`;
}
function paintTitleGate() {
  let g = $("#titlegate");
  if (!needsTitle()) { if (g) g.remove(); return; }
  if (g) return;
  const names = jobTitles.map(t => t.name).sort((a, b) => a.localeCompare(b)), allowNew = !site || site.allow_new_titles !== false;
  document.body.insertAdjacentHTML("beforeend", `<div id="titlegate" role="dialog" aria-modal="true" aria-labelledby="tg-h"><form class="tgcard" id="tgform">
    <h2 id="tg-h">Add your job title</h2>
    <p class="sub">Everyone in the tracker has a job title. It decides which features you see, and only your admin can change it later.</p>
    <label class="f">Job title${titleField("tg-in", "tg-list", names, allowNew, "")}</label>
    <p class="tiny" style="margin:0">${allowNew ? (names.length ? "Pick yours from the list, or type it if it is not there." : "Type your job title.") : "Pick yours from the list. Ask your admin if it is missing."}</p>
    <p class="err" id="tg-err" role="alert"></p>
    <div class="row" style="justify-content:space-between"><button type="button" class="linkb" data-act="signout">Sign out</button><button class="btn pri" id="tg-go">Continue</button></div></form></div>`);
  setTimeout(() => $("#tg-in") && $("#tg-in").focus(), 50);
  $("#tgform").addEventListener("submit", async e => {
    e.preventDefault(); const v = ($("#tg-in").value || "").trim().replace(/\s+/g, " "), b = $("#tg-go");
    if (v.length < 2) { $("#tg-err").textContent = "Enter your job title."; return; }
    if (!allowNew && !names.some(n => n.toLowerCase() === v.toLowerCase())) { $("#tg-err").textContent = "Pick your job title from the list."; return; }
    b.disabled = true; b.textContent = "Saving...";
    try { const saved = await api.setMyTitle(v); $("#titlegate").remove(); await reload(); toast(`Job title saved: ${saved || v}`); }
    catch (err) { $("#tg-err").textContent = errMsg(err); b.disabled = false; b.textContent = "Continue"; }
  });
}

/* =========================================================== events */
$("#lform").addEventListener("submit", async e => {
  e.preventDefault(); $("#lerr").textContent = ""; $("#lok").textContent = ""; const b = $("#lbtn"), label = b.textContent; b.disabled = true; b.textContent = "Please wait...";
  let email = $("#lemail").value.trim().toLowerCase(); const pw = $("#lpass").value;
  try {
    if (!signup && lmode !== "recover" && email && !email.includes("@")) {
      const em = api.loginEmail ? await api.loginEmail(email).catch(() => null) : null;
      if (!em) throw new Error(showLogin.unames === false ? "Enter your full email address." : lmode === "forgot" ? "No account has that username. Enter your email instead." : "Wrong username or password.");
      email = em;
    }
    if (lmode === "forgot") {
      await api.resetPassword(email);
      $("#lok").textContent = `If an account exists for ${email}, a reset link is on its way. Open it on any device. Check Junk if it is not in your inbox within a few minutes.`;
      return;
    }
    if (lmode === "recover") {
      if (pw.length < 8) throw new Error("Use a password of at least 8 characters.");
      if (pw !== $("#lpass2").value) throw new Error("The two passwords differ.");
      await api.changePassword(pw);
      lmode = ""; $("#lpass").value = $("#lpass2").value = ""; await start(); toast("Password changed. You are signed in.");
      return;
    }
    if (signup) { const dom = (rules && rules.domain) || "dynolt.com"; if (rules && rules.allow_signup === false) throw new Error("New accounts are created by the admin. Ask your admin for an account."); if (!email.endsWith("@" + dom)) throw new Error(`Use your @${dom} email address to create an account.`); if (pw.length < 8) throw new Error("Use a password of at least 8 characters."); let jt = null;
      if (signupTitles && $("#ljtitle")) { jt = $("#ljtitle").value.trim().replace(/\s+/g, " "); if (jt.length < 2) throw new Error("Enter your job title."); if (signupTitles.allow_new === false && !(signupTitles.titles || []).some(n => n.toLowerCase() === jt.toLowerCase())) throw new Error("Pick your job title from the list."); }
      const live = await api.signUp($("#lname").value.trim(), email, pw, jt); if (!live) { $("#lerr").textContent = "Account created, but it needs confirming before you can sign in. Ask the person who runs this site."; return; } }
    else await api.signIn(email, pw);
    signup = false; await start();
  } catch (err) {
    const m = err.message || "";
    $("#lerr").textContent = /invalid login/i.test(m) ? "Wrong email or password." : /not authori[sz]ed/i.test(m) ? "This site cannot send reset emails to this address yet. Ask the person who runs it." : /rate limit|too many|security purposes/i.test(m) ? "Too many attempts. Wait a minute and try again." : /different from the old|same password/i.test(m) ? "Choose a password different from your current one." : /session|jwt|expired/i.test(m) && lmode === "recover" ? "This reset link has expired. Go back to sign in and request a new one." : /TT_DOMAIN/.test(m) ? `Use your @${(rules && rules.domain) || "dynolt.com"} email address to create an account.` : /TT_CLOSED|signups? not allowed|disabled/i.test(m) ? "New accounts are created by the admin. Ask your admin for an account." : /database error saving new user/i.test(m) ? `Only @${(rules && rules.domain) || "dynolt.com"} email addresses can create an account, and only while sign-up is open.` : /banned|user is banned/i.test(m) ? "This account is disabled. Ask your admin." : /already registered/i.test(m) ? "An account with this email already exists. Sign in instead." : errMsg(err);
  } finally { b.disabled = false; b.textContent = label; }
});
$("#lswitch").addEventListener("click", async () => {
  $("#lerr").textContent = ""; $("#lok").textContent = "";
  if (lmode === "recover") { try { await api.signOut(); } catch (e) {} }
  if (lmode) { lmode = ""; signup = false; } else signup = !signup;
  showLogin();
});
if (LINK_ERROR) setTimeout(() => { if ($("#lerr")) $("#lerr").textContent = LINK_ERROR; }, 0);
$("#lforgot").addEventListener("click", () => { lmode = "forgot"; signup = false; $("#lerr").textContent = ""; $("#lok").textContent = ""; showLogin(); $("#lemail").focus(); });
if (api && api.onRecovery) api.onRecovery(() => { if (lmode !== "recover") { lmode = "recover"; me = null; render(); } });

document.addEventListener("click", async e => {
  const T = e.target, cl0 = s => T.closest(s);
  if (!cl0("#pop") && !cl0('[data-act="bell"]') && $("#pop").innerHTML) $("#pop").innerHTML = "";
  if (!cl0("#pmenu") && $("#pmenu")) $("#pmenu").classList.remove("open");
  const pf = cl0("[data-pf]"); if (pf) { e.preventDefault(); $("#pop").innerHTML = ""; const v = pf.dataset.pf; F = { ...blankF(), flag: v, view: "open" }; location.hash = "tasks"; render(); return; }
  const pp = cl0("[data-pf-person]"); if (pp) { const p = +pp.dataset.pfPerson; scope = p === -1 ? "shared" : "mine"; F = { ...blankF(), person: p === -1 || !canAssign() ? "" : String(p) }; location.hash = "tasks"; render(); return; }
  const o = cl0("[data-open]"); if (o) { e.preventDefault(); $("#pop").innerHTML = ""; openTask(o.dataset.open); return; }
  const sc = cl0("[data-scope]"); if (sc) { reload.scoped = true; scope = sc.dataset.scope; render(); return; }
  const vw = cl0("[data-view]"); if (vw) { F.view = vw.dataset.view; if (F.view === "open") F.flag = fv("flag").filter(x => !["closed7", "Done", "Dropped"].includes(x)).join("|"); render(); return; }
  const vb = cl0("[data-val]"); if (vb) { quickValidate(vb.dataset.val); return; }
  const rs = cl0("[data-rset]"); if (rs) { const v = rs.dataset.rset, set = v === "none" ? [] : v === "all" ? RIGHTS.map(r => r[0]) : DEF_CAN; $$("[data-right]").forEach(x => x.checked = set.includes(x.dataset.right)); return; }
  const fr = cl0("[data-fxrm]"); if (fr) { fxSync(); FX.files.splice(+fr.dataset.fxrm, 1); if (SPL) { syncSplit(); drawSplit(); } else redrawFx(); return; }
  const sr = cl0("[data-sprm]"); if (sr && SPL) { syncSplit(); SPL.rows.splice(+sr.dataset.sprm, 1); drawSplit(); return; }
  const ly = cl0("[data-lay]"); if (ly) { const [k, v] = ly.dataset.lay.split(":"); if (k === "tasks" && v === "board" && !allow("board")) return toast(OFF_MSG); LAY[k] = v; ls.set("tt-lay-" + k, v); render(); return; }
  const crow = cl0("[data-clrow]"); if (crow) { const id = +crow.dataset.clrow; openCl.has(id) ? openCl.delete(id) : openCl.add(id); render(); return; }
  const rca = cl0("[data-rclall]"); if (rca) { const t = tById(+rca.dataset.rclall); try { await api.updateTask(t.id, { checklist: allTicked(t) }); await reload(); toast(`All checklist items on #${t.no} ticked`); } catch (err) { toast(errMsg(err)); } return; }
  const ub = cl0("[data-upd]"); if (ub) { const id = +ub.dataset.upd; openUpd.has(id) ? openUpd.delete(id) : openUpd.add(id); render(); return; }
  const go = cl0("[data-goto]"); if (go) { e.preventDefault(); const [v, anchor] = go.dataset.goto.split("#"); $("#pop").innerHTML = "";
    if (go.dataset.gof) F = { ...blankF(), flag: go.dataset.gof };
    if (location.hash.slice(1) !== v) location.hash = v; else render();
    if (anchor) setTimeout(() => { const el = document.getElementById(anchor); if (!el) return; el.scrollIntoView({ behavior: "smooth", block: "start" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1600); }, 80);
    return; }
  const fcx = cl0("[data-fchip]"); if (fcx) { const k = fcx.dataset.fchip;
    if (k === "urgent") F.urgent = false; else F[k] = fv(k).filter(v => v !== fcx.dataset.fv).join("|");
    if (k === "flag" && F.view === "closed" && !fv("flag").some(x => ["closed7", "Done", "Dropped"].includes(x))) F.view = "open";
    openMS = ""; render(); return; }
  const mcl = cl0("[data-mclear]"); if (mcl) { F[mcl.dataset.mclear] = ""; openMS = ""; render(); return; }
  if (!cl0(".msel")) { $$("details.msel[open]").forEach(d => d.open = false); openMS = ""; }
  const mr = cl0("[data-mrec]"); if (mr) { mailSwitch(mr.dataset.mrec); return; }
  const eye = cl0("[data-cleye]"); if (eye && draft && editing) { syncDraft(); const it = draft.checklist[+eye.dataset.cleye]; if (!it) return;
    const pid = it.person_id || guessItemPid(editing, it), p = people.find(q => q.id === pid); if (!p) return;
    if (it.share) { delete it.share; redrawKeep(); toast(`Hidden from ${p.name}`); return; }
    it.person_id = p.id; it.person_name = p.name;
    const on = () => { it.share = true; redrawKeep(); toast(`${p.name} can see this task and tick this item once you save`); };
    try {
      if (!p.email) { const a = accFor(p); if (a && !people.some(q => q.owner_id === me.id && q.id !== p.id && (q.email || "").toLowerCase() === a.email.toLowerCase())) { await api.updatePerson(p.id, { email: a.email.toLowerCase(), shared: true }); p.email = a.email.toLowerCase(); p.shared = true; } }
      if (p.email && !p.shared) { await api.updatePerson(p.id, { shared: true }); p.shared = true; }
    } catch (err) { return toast(friendly(err)); }
    if (p.email) return on();
    askSightEmails([p], on); return; }
  const idt = cl0("[data-cldet]"); if (idt && editing) { openItem(editing.id, +idt.dataset.cldet); return; }
  const itk = e.target.closest("[data-itick]"); if (itk) return;
  const alx = cl0("[data-alx]"); if (alx) { $("#" + alx.dataset.alx)?.remove(); return; }
  const alo = cl0("[data-alid]"); if (alo) { $("#" + alo.dataset.alid)?.remove();
    if (alo.dataset.alpd) { if (window.PD && PD.go) PD.go(alo.dataset.alpd); return; }
    if (alo.dataset.alopen) { openTask(+alo.dataset.alopen); return; }
    if (alo.dataset.alscope) { scope = alo.dataset.alscope; F = { ...blankF() }; location.hash = "tasks"; render(); return; }
    if (alo.dataset.alflag) { scope = "mine"; F = { ...blankF(), flag: alo.dataset.alflag }; location.hash = "tasks"; render(); return; } }
  const nsd = cl0("[data-nsubdel]"); if (nsd && draft) { syncDraft(); draft._subs = (draft._subs || []).filter((_, i) => i !== +nsd.dataset.nsubdel); redrawKeep(); return; }
  const irow = cl0("[data-item]"); if (irow) { const [a, b] = irow.dataset.item.split(":"); openItem(+a, +b); return; }
  const crm = cl0("[data-corm]"); if (crm && draft) { syncDraft(); draft.co_people = (draft.co_people || []).filter(id => id !== +crm.dataset.corm); redrawKeep(); return; }
  const pmb = cl0("[data-pmail]"); if (pmb) { if (!allow("email")) return toast(OFF_MSG); openPersonMail(+pmb.dataset.pmail); return; }
  const pma = cl0("[data-pmall]"); if (pma) { $$("[data-pm]").forEach(c => c.checked = pma.dataset.pmall === "1"); pmCount(); return; }
  const am = cl0("[data-avmode]"); if (am) { avMode = am.dataset.avmode; render(); return; }
  if (cl0("[data-avpick],[data-avmode]") && !allow("change_picture")) return toast(OFF_MSG);
  const ap = cl0("[data-avpick]"); if (ap) { setAvatar("preset:" + ap.dataset.avpick, "Avatar saved"); return; }
  const ep = cl0("[data-editp]"); if (ep) { fillPersonForm(people.find(p => String(p.id) === ep.dataset.editp)); return; }
  const ts = cl0("[data-teamsel]"); if (ts) { teamSel = ts.dataset.teamsel; render(); return; }
  const sa = cl0("[data-sgadd]"); if (sa) { const a = sugg.find(x => x.id === sa.dataset.sgadd); if (!a) return; sa.disabled = true; const row = { name: (a.full_name || a.email.split("@")[0]).trim(), email: a.email.toLowerCase(), shared: false }; if (teamSel) row.teams = [teamSel];
    api.addPerson(row).then(async () => { toast(`${row.name} added`); await reload(); if ($("#pop").innerHTML) $("#pop").innerHTML = bellPop(); }).catch(err => { sa.disabled = false; toast(/duplicate/i.test(err.message || "") ? "That name is already on your team" : errMsg(err)); }); return; }
  const sh2 = cl0("[data-sghide]"); if (sh2) { const h = dismissed(); h.add(sh2.dataset.sghide); try { localStorage.setItem(dismissKey(), JSON.stringify([...h])); } catch (e) {} renderShell(); if ($("#pop").innerHTML) $("#pop").innerHTML = bellPop(); toast("Moved to Colleagues on the Team page"); return; }
  const gc = cl0("[data-gocol]"); if (gc) { e.preventDefault(); $("#pop").innerHTML = ""; location.hash = "team"; render(); setTimeout(() => { const c = $("#colleagues"); if (c) c.scrollIntoView({ behavior: "smooth" }); }, 50); return; }
  const mp = cl0("[data-mailp]"); if (mp) { const pid = +mp.dataset.mailp; openMail(tasks.filter(t => mine(t) && t.person_id === pid && needsAction(t))); return; }
  const dc = cl0("[data-delcat]"); if (dc && !allow("categories")) return toast(OFF_MSG); if (dc) { try { await api.deleteCategory(+dc.dataset.delcat); await reload(); } catch (err) { toast(errMsg(err)); } return; }
  const ut = cl0("[data-usetpl]"); if (ut) { const t = templates.find(x => String(x.id) === ut.dataset.usetpl); openTask(null, { title: t.title, category: t.category, priority: t.priority, recurrence: t.recurrence, checklist: t.checklist || [] }); return; }
  const dt = cl0("[data-deltpl]"); if (dt) { try { await api.deleteTemplate(+dt.dataset.deltpl); await reload(); toast("Template deleted"); } catch (err) { toast(errMsg(err)); } return; }
  const cm = cl0("[data-cal]"); if (cm) { const k = +cm.dataset.cal, b = calMonth || TODAY().slice(0, 7); calDay = null; if (!k) calMonth = null; else { const d = new Date(b + "-15T12:00:00"); d.setMonth(d.getMonth() + k); calMonth = iso(d).slice(0, 7); } render(); return; }
  const cdy = cl0("[data-cday]"); if (cdy) { const k = cdy.dataset.cday; calDay = k; calMonth = k.slice(0, 7) === TODAY().slice(0, 7) ? null : k.slice(0, 7); render(); return; }
  const rp = cl0("[data-rep]"); if (rp) { repDays = +rp.dataset.rep; render(); return; }
  const srt = cl0(".thead [data-sort]"); if (srt) { const k = srt.dataset.sort; sort = sort.k === k ? { k, d: -sort.d } : { k, d: 1 }; render(); return; }
  const st = cl0(".pills [data-st]"); if (st && draft) { syncDraft(); const s = st.dataset.st; if (s === "Dropped" && editing.status !== "Dropped") { draft.status = s; drawPanel({ status: "Dropped" }); if (editing.id) { loadHistory(editing); if (mine(editing)) loadFiles(editing); } $("#e-new").focus(); return; } draft.status = s; $$(".pills [data-st]").forEach(b => b.classList.toggle("on", b.dataset.st === s)); return; }
  const dq = cl0("[data-due]"); if (dq) { const el = $("#e-due_date"); el.value = addDays(TODAY(), +dq.dataset.due); return; }
  const clx = cl0("[data-clx]"); if (clx) { e.preventDefault(); syncDraft(); draft.checklist.splice(+clx.dataset.clx, 1); redrawKeep(); return; }
  const fo = cl0("[data-fopen]"); if (fo) { const w = window.open("", "_blank"); try { const url = await api.fileUrl(editing.owner_id, editing.id, fo.dataset.fopen); if (w) w.location = url; else location.href = url; } catch (err) { if (w) w.close(); toast(errMsg(err)); } return; }
  const fd = cl0("[data-fdel]"); if (fd) { try { await api.removeFile(editing.owner_id, editing.id, fd.dataset.fdel); loadFiles(editing); toast("File deleted"); } catch (err) { toast(errMsg(err)); } return; }
  const frq = cl0("[data-fra],[data-frd],[data-frc]");
  if (frq) {
    if (frq.dataset.frc) { try { const r = fwdReqs.find(x => x.id === +frq.dataset.frc); await api.cancelForward(+frq.dataset.frc); await reload(); if (r) await frRefresh(r.task_id); toast("Request withdrawn"); } catch (err) { toast(errMsg(err)); } return; }
    frq.disabled = true; await fwdDecide(+(frq.dataset.fra || frq.dataset.frd), !!frq.dataset.fra); frq.disabled = false; return;
  }
  const a = cl0("[data-act]");
  if (a) {
    const act = a.dataset.act;
    if (act === "pvexit") { try { sessionStorage.removeItem("tt_preview"); } catch (e) {} preview = null; paintPreview(); await reload(); toast("Preview closed. Back to your own tracker."); return; }
    if (act === "bulkdel" && !allow("bulk")) { toast(OFF_MSG); return; }
    if (ACT_PERM[act] && !allow(ACT_PERM[act])) { toast(preview ? `${preview.name} cannot use this: switched off for them` : OFF_MSG); return; }
    const acts = {
      refresh: () => refreshNow(a), qafile: () => $("#qa-file").click(), qamore: () => { const q = parseQuick(($("#qa-in") || {}).value || ""); if (qaFiles.length) toast("Attach the files after you save, from the task"); openTask(null, { title: q.title, person_id: q.person_id, due_date: q.due_date || "", due_time: q.due_time || "", category: q.category || "", priority: q.urgent ? "HIGH" : null }); }, bell: () => toggleBell(a), sidemini: () => setMini(!$(".shell").classList.contains("mini")), new: () => openTask(null), newon: () => openTask(null, { due_date: a.dataset.day }), kpi: () => { F = { ...blankF(), ...viewToday.k[+a.dataset.i][3] }; location.hash = "tasks"; render(); },
      ftog: () => { showF = !showF; render(); }, clear: () => { F = { ...blankF(), view: F.view }; sort = { k: "urgency", d: 1 }; showF = false; render(); },
      save: () => save(), validate: () => save({ validated: true }), done: () => { syncDraft(); draft.status = "Completed"; save(); },
      tickall: () => { syncDraft(); draft.checklist = draft.checklist.map(x => ({ ...x, done: true })); redrawKeep(); },
      cnfok: () => endReason(true),
      restore: () => restoreModal(), rstgo: () => rstGo(),
      mclose: () => closeModal(), delacct: () => deleteAccountModal(), delacctgo: () => { if (($("#del-confirm").value || "").trim() !== "DELETE") return toast("Type DELETE to confirm"); deleteAccountGo(); },
      bulkdel: () => bulkDelete(), bulkfwd: () => bulkForward(), bfgo: () => bulkForwardGo(),
      bulkdone: () => completeTasks(tasks.filter(t => selected.has(t.id))).then(r => { if (r) selected.clear(); render(); }),
      del: () => { $("#pmenu").classList.remove("open"); $("#cf").style.display = "flex"; }, delno: () => { $("#cf").style.display = "none"; },
      delyes: async () => { try { await api.deleteTask(editing.id); closePanel(); await reload(); toast("Deleted"); } catch (err) { toast(errMsg(err)); } },
      pmenu: () => $("#pmenu").classList.toggle("open"),
      pmwrite: pmWrite, pmback: () => openPersonMail(PM.pid, true),
      sightok: sightOk, sightno: sightNo,
      itsave: () => { const [ti, ii] = a.dataset.it.split(":"); itemSave(+ti, +ii); },
      itopen: () => { const [ti] = a.dataset.it.split(":"); closeModal(); openTask(+ti); },
      itsub: () => { const [ti, ii] = a.dataset.it.split(":"); itemToSub(+ti, +ii); },
      mailone: async () => { const id = editing && editing.id; if (!id) return; if (isDirty()) { await save(); if (panelOpen()) return; } const t = tById(id); if (t) openMail([t]); }, mailsel: () => openMail(tasks.filter(t => selected.has(t.id))), mailgo: mailGo, mailcopy: mailCopy,
      selnone: () => { selected.clear(); render(); },
      bulkurgent: async () => { const L = tasks.filter(t => selected.has(t.id) && can(t, "priority")), on = !L.every(urgentT); if (!L.length) return toast("You may not change urgency on the selected tasks"); try { await api.updateMany(L.map(t => t.id), { priority: on ? "HIGH" : null }); await reload(); toast(`${L.length} tasks ${on ? "marked urgent" : "no longer urgent"}`); } catch (err) { toast(errMsg(err)); } },
      export: () => exportModal(false), exportsel: () => exportModal(true), xlgo: exportGo, xlreset: () => { ls.set("tt-xl", "null"); exportModal(!!$("#x-sel")); },
      exportrep: exportReport, backup, import: importModal, impgo: impGo, impundo: impUndoAsk, impundogo: impUndoGo,
      cladd: () => addChecklist(),
      dropask: async () => { const t = editing, r = await askReason(["status"], `#${t.no}`, "Why should this task be dropped? The owner sees this and decides."); if (!r) return; try { await api.updateTask(t.id, withReason({ drop_requested: true }, r)); closePanel(); await reload(); toast(`Drop requested for #${t.no}. The owner will confirm`); } catch (e) { toast(errMsg(e)); } },
      dropcancel: async () => { const t = editing; try { await api.updateTask(t.id, { drop_requested: false }); closePanel(); await reload(); toast("Drop request withdrawn"); } catch (e) { toast(errMsg(e)); } },
      dropok: async () => { const t = editing; try { await api.updateTask(t.id, { status: "Dropped", drop_requested: false }); closePanel(); await reload(); toast(`#${t.no} dropped. It is under the Closed tab`, () => api.updateTask(t.id, { status: t.status })); } catch (e) { toast(errMsg(e)); } },
      dropno: async () => { const t = editing, note = ($("#e-new")?.value || "").trim(); try { await api.updateTask(t.id, { drop_requested: false }); if (note) await api.addNote(t.id, note); closePanel(); await reload(); toast(`#${t.no} kept. The request is closed`); } catch (e) { toast(errMsg(e)); } },
      rsnok: () => { const v = ($("#rsn").value || "").trim(); if (!v) { toast("Write a reason first"); $("#rsn").focus(); return; } endReason(v); },
      rsnno: () => endReason(null),
      histall: () => { histAll = true; loadHistory(editing); },
      close: () => closeOrSave(),
      nsubadd: () => addNewSub(),
      sysask: async () => { try { const r = await Notification.requestPermission(); toast(r === "granted" ? "Alerts on for this device" : "Alerts not allowed. You can change this in your browser settings"); } catch (e) { toast("This browser cannot show alerts"); } render(); },
      addsub: () => { const p = editing; syncDraft(); openTask(null, { parent_id: p.id, category: p.category, due_date: p.due_date, due_time: p.due_time, priority: p.priority }); },
      splitsub: () => splitModal(editing, "sub"),
      forward: () => { $("#pmenu") && $("#pmenu").classList.remove("open"); if (askFwd()) fwdAskModal(editing); else splitModal(editing, "fwd"); },
      fwdask: () => fwdAskModal(editing), frsend: () => fwdAskGo(), frno: () => fwdDeclineGo(+a.dataset.id),
      spadd: () => { syncSplit(); const p = SPL.parent; SPL.rows.push({ title: "", person_id: "", due: p.due_date || "" }); if (SPL.mode === "fwd" && SPL.rows.length === 2 && SPL.rows[0].title === p.title) SPL.rows[0].title = ""; drawSplit(); },
      spgo: () => { syncSplit(); splitGo(); },
      dupcancel: () => { closeModal(); DUP = null; },
      dupnew: () => { closeModal(); DUP = null; draft._force = true; save(); },
      dupopen: () => { const e = DUP.e; closeModal(); DUP = null; openTask(e.id); },
      dupmerge: async () => { const { e, items } = DUP; try { const n = await applyMerge(e, items); closeModal(); DUP = null; closePanel(); await reload(); toast(n ? `#${e.no} updated with the new details` : `Nothing changed on #${e.no}`); } catch (err) { toast(errMsg(err)); } },
      savetplfrom: async () => { syncDraft(); const name = (draft.title || "Template").slice(0, 60); try { await api.addTemplate({ name: name + (templates.some(t => t.name === name) ? " " + Date.now() % 1000 : ""), title: draft.title, category: draft.category || null, priority: draft.priority || null, recurrence: draft.recurrence || null, checklist: draft.checklist.map(x => ({ text: x.text, done: false })) }); await reload(); toast("Saved as template"); } catch (err) { toast(errMsg(err)); } },
      dup: () => { syncDraft(); const d = { ...draft }; openTask(null, { title: d.title + " (copy)", category: d.category, priority: d.priority, person_id: d.person_id, due_date: d.due_date, due_time: d.due_time, recurrence: d.recurrence, checklist: d.checklist }); },
      savep: savePerson, avclear: () => { avMode = ""; setAvatar(null, "Picture removed. Showing your initials"); },
      emreq: async () => { const v = ($("#a-newemail").value || "").trim().toLowerCase(), d = (site && site.allowed_domain) || "dynolt.com";
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return toast("Enter a valid email address"); if (!v.endsWith("@" + d)) return toast(`Use an @${d} email address`); if (v === me.email.toLowerCase()) return toast("That is already your email");
        try { await api.requestEmailChange(v); emailReq = await api.emailRequest(); render(); toast("Request sent. You will sign in with the new email once an admin approves it."); } catch (err) { toast(friendly(err)); } },
      saveuser: async () => { const v = ($("#a-user").value || "").trim().toLowerCase(); if (v === (me.username || "")) return toast("That is already your username");
        if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(v)) return toast("Use 3 to 30 letters, numbers, dots, dashes or underscores, starting and ending with a letter or number");
        try { const u = await api.setUsername(v); me.username = u || v; render(); toast(`Username saved. You can sign in as ${me.username}`); } catch (err) { toast(friendly(err)); } },
      emcancel: async () => { try { await api.cancelEmailChange(); emailReq = await api.emailRequest(); render(); toast("Request cancelled"); } catch (err) { toast(errMsg(err)); } }, install: () => installApp(),
      ntopen: () => { newTeamOpen = true; render(); setTimeout(() => $("#nt-name") && $("#nt-name").focus(), 0); }, ntcancel: () => { newTeamOpen = false; render(); },
      ntsave: () => { const n = ($("#nt-name").value || "").trim().replace(/\s+/g, " "); if (!n) return toast("Type a team name"); if (allTeams().some(x => x.toLowerCase() === n.toLowerCase())) return toast("That team already exists"); setExtraTeams([...extraTeams(), n]); newTeamOpen = false; teamSel = n; render(); toast(`Team ${n} created. Add people to it.`); },
      ntdel: () => { $("#ntcf").style.display = "flex"; }, ntdelno: () => { $("#ntcf").style.display = "none"; },
      ntdelyes: async () => { const n = teamSel; try { for (const p of team().filter(p => pTeams(p).includes(n))) await api.updatePerson(p.id, { teams: pTeams(p).filter(x => x !== n) }); setExtraTeams(extraTeams().filter(x => x !== n)); teamSel = ""; await reload(); toast(`Team ${n} deleted`); } catch (err) { toast(errMsg(err)); } }, cancelp: () => fillPersonForm(null), delp: () => { $("#pcf").style.display = "flex"; }, delpno: () => { $("#pcf").style.display = "none"; },
      delpyes: async () => { try { await api.deletePerson(editP.id); editP = null; await reload(); toast("Removed"); } catch (err) { toast(errMsg(err)); } },
      savetpl: async () => { const name = $("#tp-name").value.trim(); if (!name) return toast("Give the template a name"); try { await api.addTemplate({ name, title: $("#tp-title").value.trim() || name, category: $("#tp-cat").value || null, priority: $("#tp-urg").checked ? "HIGH" : null, recurrence: $("#tp-rep").value || null, checklist: $("#tp-cl").value.split("\n").map(s => s.trim()).filter(Boolean).map(text => ({ text, done: false })) }); await reload(); toast("Template saved"); } catch (err) { toast(/duplicate/i.test(err.message || "") ? "A template with that name exists" : errMsg(err)); } },
      signout: async () => { try { if (window.PD && PD.flush) await PD.flush(); } catch (e) {} try { sessionStorage.removeItem("tt_preview"); } catch (e) {} preview = null; $("#pvbar").hidden = true; document.body.classList.remove("pv"); await api.signOut(); closePanel(true); reload.scoped = false; scope = "mine"; me = null; tasks = []; people = []; selected.clear(); history.replaceState(null, "", location.pathname); closePanel(); render(); },
      savename: async () => { const n = $("#a-name").value.trim(); if (!n) return toast("Name cannot be empty"); try { await api.updateName(me.id, n); await reload(); toast("Name saved"); } catch (err) { toast(errMsg(err)); } },
      savepw: async () => {
        const p0 = $("#a-p0").value, p1 = $("#a-p1").value, p2 = $("#a-p2").value, b = $('[data-act="savepw"]');
        if (!p0) { $("#a-p0").focus(); return toast("Enter your current password"); }
        if (p1.length < 8) return toast("Use at least 8 characters for the new password");
        if (p1 !== p2) return toast("The two new passwords differ");
        if (p1 === p0) return toast("The new password is the same as the current one");
        b.disabled = true;
        try {
          try { await api.verifyPassword(me.email, p0); }
          catch (err) { if (/invalid login|credentials/i.test(err.message || "")) { $("#a-p0").value = ""; $("#a-p0").focus(); return toast("Current password is wrong. Password not changed"); } throw err; }
          await api.changePassword(p1); $("#a-p0").value = $("#a-p1").value = $("#a-p2").value = ""; toast("Password changed");
        } catch (err) { toast(/rate limit|too many|security purposes/i.test(err.message || "") ? "Too many attempts. Wait a minute and try again" : errMsg(err)); }
        finally { b.disabled = false; }
      },
      addcat: async () => { const n = $("#a-cat").value.trim(); if (!n) return; try { await api.addCategory(n); await reload(); } catch (err) { toast(/duplicate/i.test(err.message || "") ? "Already in your list" : errMsg(err)); } }
    };
    if (acts[act]) { e.preventDefault(); return acts[act](); }
  }
  if (cl0("select,input,label,button,a,textarea")) return;
  const r = cl0(".trow[data-id]"); if (r) openTask(r.dataset.id);
});
function redrawFx() { const box = $("#mb .fx"); if (box) box.outerHTML = fxHtml(); }
function syncSplit() { fxSync(); if (!SPL) return; $$("#mb [data-sp]").forEach(el => { SPL.rows[+el.dataset.i][el.dataset.sp] = el.value; }); }
function redrawKeep() { const note = $("#e-new")?.value || ""; drawPanel(); $("#e-new").value = note; if (editing.id) { loadHistory(editing); loadFiles(editing); } }
function addNewSub() {
  const i = $("#e-subnew"), v = i.value.trim(); if (!v) return; syncDraft();
  draft._subs = [...(draft._subs || []), { title: v, person_id: ($("#e-subwho") ? +$("#e-subwho").value || null : null), due_date: $("#e-subdue").value || null }];
  redrawKeep(); $("#e-subnew").focus();
}
function addChecklist() { const i = $("#e-clnew"), v = i.value.trim(); if (!v) return; syncDraft(); draft.checklist.push({ text: v, done: false }); redrawKeep(); $("#e-clnew").focus(); }
document.addEventListener("input", e => {
  if (e.target.id !== "colq") return;
  const q = e.target.value.trim().toLowerCase(); let n = 0;
  $$("#collist .colr").forEach(r => { const hit = q ? r.dataset.q.includes(q) : !r.classList.contains("onteam"); r.hidden = !hit; if (hit) n++; });
  const none = $("#colnone"); if (none) none.hidden = n > 0 || !q;
});
document.addEventListener("toggle", e => { const d = e.target; if (!(d instanceof HTMLElement) || !d.matches("details.msel")) return;
  if (d.open) { openMS = d.dataset.ms; $$("details.msel[open]").forEach(x => { if (x !== d) x.open = false; }); } else if (openMS === d.dataset.ms) openMS = ""; }, true);
document.addEventListener("change", async e => {
  if (e.target.id === "p-shared") paintParts();
  if (e.target.matches && e.target.matches("[data-pm]")) { pmCount(); return; }
  const t = e.target;
  if (t.dataset.sel) { const id = +t.dataset.sel; t.checked ? selected.add(id) : selected.delete(id); render(); return; }
  if (t.dataset.selall) { const ids = filtered().map(x => x.id); ids.forEach(id => t.checked ? selected.add(id) : selected.delete(id)); render(); return; }
  if (t.dataset.qs) { const x = tById(+t.dataset.qs); if (!x) return; if (t.value === "Dropped" && x.status !== "Dropped") { t.value = x.status; openTask(x.id, { status: "Dropped" }); return; } quickStatus(x, t.value); return; }
  if (t.dataset.mf !== undefined) { const k = t.dataset.mf; F[k] = $$(`[data-mf="${k}"]:checked`).map(c => c.value).join("|"); openMS = k;
    if (k === "flag") { const f = fv("flag"); if (f.length && f.every(x => ["closed7", "Done", "Dropped"].includes(x))) F.view = "closed"; else if (f.length && f.every(x => !["closed7", "Done", "Dropped"].includes(x)) && F.view === "closed") F.view = "open"; }
    render(); return; }
  if (t.id === "a-pops") { ls.set("tt-pops", t.checked ? "on" : "off"); toast(t.checked ? "Popups on" : "Popups off"); return; }
  if (t.id === "a-sys") { ls.set("tt-sys", t.checked ? "on" : "off"); toast(t.checked ? "Device alerts on" : "Device alerts off"); return; }
  if (t.matches("[data-tsort]")) { teamSort = t.value; ls.set("tt-team-sort", teamSort); render(); return; }
  if (t.dataset.f !== undefined) { F[t.dataset.f] = t.value; if (["closed7", "Done", "Dropped"].includes(F.flag)) F.view = "closed"; else if (F.flag) F.view = "open"; render(); return; }
  if (t.dataset.t) { F[t.dataset.t] = t.checked; render(); return; }
  if (t.dataset.boardby !== undefined) { LAY.board = t.value; ls.set("tt-board", t.value); render(); return; }
  if (t.dataset.group !== undefined) { F.group = t.value; ls.set("tt-group", t.value); render(); return; }
  if (t.dataset.bulk) {
    const k = t.dataset.bulk, L = [...selected]; if (!L.length || t.value === "") return;
    if (k === "access" && !tasks.some(x => selected.has(x.id) && mine(x))) { t.value = ""; return toast("Access can be set only on tasks in your own tracker"); }
    if (k === "access") { L.splice(0, L.length, ...L.filter(id => mine(tById(id)))); const v = t.value, patch = v === "hide" ? { assignee_can_see: false } : v === "show" ? { assignee_can_see: true } : { assignee_can: v === "view" ? [] : v === "edit" ? RIGHTS.map(r => r[0]) : DEF_CAN }; const before = tasks.filter(x => selected.has(x.id)).map(x => ({ id: x.id, assignee_can_see: x.assignee_can_see, assignee_can: canArr(x) })); try { await api.updateMany(L, patch); await reload(); toast(`${L.length} tasks: ${t.selectedOptions[0].textContent.toLowerCase()}`, async () => { for (const b of before) await api.updateTask(b.id, { assignee_can_see: b.assignee_can_see, assignee_can: b.assignee_can }); }); } catch (err) { toast(errMsg(err)); render(); } return; }
    const v = k === "person_id" ? (+t.value || null) : t.value;
    if (k === "status" && v === "Completed") { t.value = ""; const r = await completeTasks(tasks.filter(x => selected.has(x.id))); if (r) selected.clear(); render(); return; }
    const right = { status: "status", due_date: "due", category: "category" }[k];
    const SELT = tasks.filter(x => selected.has(x.id)), T2 = SELT.filter(x => right ? can(x, right) : mine(x)), skip = SELT.length - T2.length;
    if (!T2.length) { t.value = ""; return toast(right ? "You may not make this change on the selected tasks" : "Only tasks in your own tracker can be changed this way"); }
    const before = T2.map(x => ({ id: x.id, [k]: x[k] }));
    let patch = { [k]: v }; const imp = T2.some(x => importantChanges(x, patch).length);
    if (imp) { const r = await askReason([k === "person_id" ? "assignee" : k === "due_date" ? "due date" : k], pl(T2.length, "task")); if (!r) { t.value = ""; return; } patch = withReason(patch, r); }
    try { await api.updateMany(T2.map(x => x.id), patch); await reload(); toast(`${pl(T2.length, "task")} updated${skip ? `, ${skip} skipped (not allowed)` : ""}`, async () => { for (const b of before) await api.updateTask(b.id, k === "status" ? { status: b.status } : withReason({ [k]: b[k] }, "Undo of a bulk change")); }); } catch (err) { toast(errMsg(err)); render(); }
    return;
  }
  if (t.dataset.rcl) { const [id, i] = t.dataset.rcl.split(":").map(Number), x = tById(id); if (!x) return; const ck = cl(x).map((y, j) => j === i ? { ...y, done: t.checked } : y); try { await api.updateTask(id, { checklist: ck }); await reload(); } catch (err) { toast(errMsg(err)); render(); } return; }
  if (t.dataset.clp !== undefined && draft) { syncDraft(); const it = draft.checklist[+t.dataset.clp]; it.person_id = t.value ? +t.value : null; if (it.person_id) it.person_name = pName(it.person_id); else { delete it.share; delete it.person_name; } redrawKeep(); return; }
  if (t.dataset.clsh !== undefined && draft) { const it = draft.checklist[+t.dataset.clsh]; if (t.checked) it.share = true; else delete it.share; return; }
  if (t.id === "e-person_id" && draft && String(t.value).startsWith("acc:")) { const v = t.value.slice(4); try { const pid = await addColleague(v); syncDraft(); draft.person_id = pid; redrawKeep(); toast(`${pName(pid)} added to your team`); } catch (err) { toast(friendly(err)); } return; }
  if (t.id === "e-person_id" && draft) { syncDraft(); redrawKeep(); return; }
  if (t.id === "e-can_see" && draft) { syncDraft(); let need = t.checked ? sightPeople(draft).filter(p => !p.email) : [];
    for (const p of need.filter(accFor)) { const a = accFor(p); if (people.some(q => q.owner_id === me.id && q.id !== p.id && (q.email || "").toLowerCase() === a.email.toLowerCase())) continue; try { await api.updatePerson(p.id, { email: a.email.toLowerCase(), shared: true }); p.email = a.email.toLowerCase(); p.shared = true; toast(`${p.name} has an account (${a.email}), so no email needed`); } catch (err) {} }
    need = need.filter(p => !p.email); if (need.length) { askSightEmails(need); return; } redrawKeep(); return; }
  if (t.matches && t.matches("[data-itick]")) { const [a, b] = t.dataset.itick.split(":"); const tk = tById(+a); if (!tk) return; const list = cl(tk).map(y => ({ ...y })); if (!list[+b]) return; list[+b].done = t.checked;
    try { await api.updateTask(tk.id, { checklist: list }); await reload(); toast(t.checked ? "Item ticked" : "Item reopened"); } catch (err) { t.checked = !t.checked; toast(friendly(err)); } return; }
  if (t.matches && t.matches("[data-coadd]") && draft && String(t.value).startsWith("acc:")) { try { const pid = await addColleague(t.value.slice(4)); syncDraft(); draft.co_people = [...new Set([...(draft.co_people || []), pid])]; redrawKeep(); toast(`${pName(pid)} added to your team`); } catch (err) { toast(friendly(err)); } return; }
  if (t.matches && t.matches("[data-coadd]") && draft) { const v = +t.value; if (v) { syncDraft(); draft.co_people = [...new Set([...(draft.co_people || []), v])]; redrawKeep(); } return; }
  if (t.id === "e-can_see") { $$("[data-right]").forEach(x => x.disabled = !t.checked); const r = $(".rights"); if (r) r.style.opacity = t.checked ? "" : ".5"; return; }
  if (t.dataset.cli !== undefined && draft) { syncDraft(); draft.checklist[+t.dataset.cli].done = t.checked; t.closest(".cli").classList.toggle("done", t.checked); const c = draft.checklist, d = c.filter(x => x.done).length; const pr = $(".prog i"); if (pr) pr.style.width = d / c.length * 100 + "%"; const s = t.closest(".sec").querySelector("h3 .sub"); if (s) s.textContent = `${d} of ${c.length} done`; return; }
  if (t.id === "e-tpl") { const tp = templates.find(x => String(x.id) === t.value); if (tp) { syncDraft(); Object.assign(draft, { title: draft.title || tp.title, category: tp.category, priority: tp.priority, recurrence: tp.recurrence, checklist: (tp.checklist || []).map(x => ({ text: x.text, done: false })) }); drawPanel(); $("#e-tpl").value = t.value; } return; }
  if (t.id === "a-photo" && !allow("change_picture")) { t.value = ""; return toast(OFF_MSG); }
  if (t.id === "a-photo") { const f = t.files[0]; t.value = ""; if (!f) return; if (!/^image\//.test(f.type)) return toast("Choose a picture file (JPG or PNG)"); if (f.size > 15 * 1048576) return toast("That picture is over 15 MB. Choose a smaller one.");
    try { toast("Saving your photo..."); await setAvatar(await photoToDataUrl(f), "Profile picture saved"); } catch (err) { toast(err.message || "Could not read that picture"); } return; }
  if (t.id === "fx-files") { const add = [...t.files]; const big = add.find(f => f.size > MAX_MB * 1048576); if (big) { t.value = ""; return toast(`${big.name} is over ${MAX_MB} MB`); } fxSync(); FX.files.push(...add); t.value = ""; if (SPL) { syncSplit(); drawSplit(); } else redrawFx(); return; }
  if ((t.id === "e-files" || t.id === "fx-files") && !allow("attachments")) { t.value = ""; return toast(OFF_MSG); }
  if (t.id === "e-files") { const files = [...t.files]; if (!files.length) return; const big = files.find(f => f.size > MAX_MB * 1048576); if (big) return toast(`${big.name} is over ${MAX_MB} MB`); toast(`Uploading ${pl(files.length, "file")}...`); try { for (const f of files) await api.upload(editing.owner_id, editing.id, f); await loadFiles(editing); toast("Uploaded"); } catch (err) { toast(errMsg(err)); } return; }
  if (t.id === "imp-file" && t.files[0]) return impFile(t.files[0]);
  if (t.id === "rst-file" && t.files[0]) return rstFile(t.files[0]);
  if (t.id === "imp-sheet" || t.id === "imp-firstnew" || t.id === "imp-future") return impPreview();
  if (t.dataset.dif !== undefined && DUP) { DUP.items[+t.dataset.dif].on = t.checked; return; }
  if (t.closest && t.closest("#mb") && $("#x-count")) updateXCount();
});
document.addEventListener("input", e => {
  if (e.target.id === "del-confirm") { const b = $('[data-act="delacctgo"]'); if (b) b.disabled = e.target.value.trim() !== "DELETE"; return; }
  if (e.target.id === "q" || e.target.id === "q2") { F.q = e.target.value; if (e.target.id === "q") { if (view() !== "tasks") location.hash = "tasks"; } clearTimeout(document.qt); document.qt = setTimeout(render, 200); }
  if (e.target.closest && e.target.closest("#mb") && $("#x-count")) updateXCount();
});
document.addEventListener("keydown", e => {
  if (needsTitle()) return; /* nothing else works until the job title is set */
  if (e.key === "Escape") { if (RSN) endReason(null); else if ($("#modal").classList.contains("open")) closeModal(); else closeOrSave(); $("#pop").innerHTML = ""; return; }
  if (e.target.id === "e-clnew" && e.key === "Enter") { e.preventDefault(); addChecklist(); return; }
  if (e.target.id === "e-subnew" && e.key === "Enter") { e.preventDefault(); addNewSub(); return; }
  if (e.target.closest("input,textarea,select") || !me) return;
  if (e.key === "/") { e.preventDefault(); const q = window.innerWidth > 860 ? $("#q") : $("#q2"); if (q) q.focus(); }
  if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); newTask(); }
});
/* Board drag and drop (computer). On phones, open the card and change it there. */
let dragId = null;
document.addEventListener("dragstart", e => { const c = e.target.closest && e.target.closest(".bcard"); if (!c) return; dragId = +c.dataset.bid; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(dragId)); c.classList.add("dragging"); });
document.addEventListener("dragend", e => { $$(".bcard.dragging").forEach(x => x.classList.remove("dragging")); $$(".bcol.over").forEach(x => x.classList.remove("over")); });
document.addEventListener("dragover", e => { const col = e.target.closest && e.target.closest(".bcol"); if (!col || dragId === null) return; e.preventDefault(); $$(".bcol.over").forEach(x => x !== col && x.classList.remove("over")); col.classList.add("over"); });
document.addEventListener("drop", e => { const col = e.target.closest && e.target.closest(".bcol"); if (!col || dragId === null) return; e.preventDefault(); const id = dragId; dragId = null; col.classList.remove("over"); boardDrop(id, col.dataset.col); });
/* Show or hide any password field. */
function addEyes() { $$('input[type="password"]:not([data-eye]), input[data-pw]:not([data-eye])').forEach(i => { i.dataset.eye = "1"; i.dataset.pw = "1"; const w = document.createElement("span"); w.className = "pw"; i.parentNode.insertBefore(w, i); w.appendChild(i); const b = document.createElement("button"); b.type = "button"; b.className = "pweye"; b.setAttribute("aria-label", "Show password"); b.title = "Show password"; b.innerHTML = ic("eye"); w.appendChild(b); b.onclick = () => { const show = i.type === "password"; i.type = show ? "text" : "password"; b.innerHTML = ic(show ? "eyeoff" : "eye"); b.title = show ? "Hide password" : "Show password"; b.setAttribute("aria-label", b.title); i.focus(); }; }); }
new MutationObserver(() => addEyes()).observe(document.body, { childList: true, subtree: true }); addEyes();
$("#px").onclick = () => closeOrSave();
$("#mx").addEventListener("click", e => { if (RSN) { e.stopImmediatePropagation(); endReason(null); } }, true); $("#shade").onclick = closePanel; $("#mx").onclick = closeModal;
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") { if (RSN) endReason(null); else closeModal(); } });
const newTask = () => allow("create_tasks") ? openTask(null) : toast(OFF_MSG);
$("#add").onclick = newTask; $("#fab").onclick = newTask;
document.addEventListener("visibilitychange", () => { if (!document.hidden) reload(); });
setInterval(() => { if (!document.hidden && !document.body.classList.contains("p-open") && !$("#modal").classList.contains("open")) reload(); }, 60000);
function paintMode() { const d = document.documentElement.dataset.mode === "dark"; $$(".mode").forEach(b => { b.innerHTML = ic(d ? "sun" : "moon"); b.setAttribute("aria-label", d ? "Switch to light mode" : "Switch to dark mode"); b.title = d ? "Light mode" : "Dark mode"; }); }
document.addEventListener("click", e => { const b = e.target.closest(".mode"); if (!b) return; if (!allow("dark_mode")) return; const r = document.documentElement; if (r.dataset.mode === "dark") delete r.dataset.mode; else r.dataset.mode = "dark"; ls.set("tt-mode", r.dataset.mode || "light"); paintMode(); });
/* Sidebar width: drag the right edge (180 to 380 px), double-click it to reset, or collapse to icons. Remembered on this computer. */
const SW_MIN = 180, SW_MAX = 380, SW_DEF = 236;
function setSw(w) { w = Math.round(Math.min(SW_MAX, Math.max(SW_MIN, w))); document.documentElement.style.setProperty("--sw", w + "px"); return w; }
function setMini(on) { $(".shell").classList.toggle("mini", on); document.documentElement.style.setProperty("--sw", on ? "68px" : (+ls.get("tt-sw") || SW_DEF) + "px"); ls.set("tt-mini", on ? "1" : "0"); if (me) renderShell(); }
setSw(+ls.get("tt-sw") || SW_DEF); if (ls.get("tt-mini") === "1") setMini(true);
(() => {
  const g = $(".sgrip"); if (!g) return;
  g.addEventListener("pointerdown", e => {
    if ($(".shell").classList.contains("mini")) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add("drag"); document.body.classList.add("sdrag");
    const move = ev => setSw(ev.clientX), up = ev => { g.releasePointerCapture(e.pointerId); g.classList.remove("drag"); document.body.classList.remove("sdrag"); ls.set("tt-sw", String(setSw(ev.clientX))); g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", up); };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", up);
  });
  g.addEventListener("dblclick", () => { ls.set("tt-sw", String(setSw(SW_DEF))); });
})();
/* If the host puts a badge over the bottom-right corner, make room so it never covers buttons. */
function badgeCheck() {
  const root = document.documentElement, x = window.innerWidth - 36, y = window.innerHeight - 30;
  const el = document.elementFromPoint(x, y);
  const foreign = !!el && el !== document.body && el !== root && !el.closest("#app,#login,#shade,#panel,#modal,#toast,#pop");
  if (foreign !== root.classList.contains("has-badge")) root.classList.toggle("has-badge", foreign);
}
[300, 1200, 2500, 5000, 9000, 15000].forEach(t => setTimeout(badgeCheck, t));
setInterval(badgeCheck, 8000); window.addEventListener("resize", () => setTimeout(badgeCheck, 200));
document.addEventListener("click", () => setTimeout(badgeCheck, 400));
let navAt = "";
window.addEventListener("popstate", e => {
  if (popIgnore > 0) { popIgnore--; return; }
  /* Back and Forward stay inside the part you are in (task tracker or production). The first entry of the page is a
     guard, so Back never leaves to the admin console or another site either. Change part with the switcher at the top. */
  if (me && e.state && e.state.ttguard) { popIgnore++; history.go(1); partHint(); return; }
  if (me && e.state && e.state.ix && curIx && e.state.ix !== curIx && lastHref) {
    const to = partOf(view());
    if (to && curPart && to !== curPart) {
      if ($("#modal").classList.contains("open") && !RSN) closeModal();
      skipHash.add(location.href); skipHash.add(lastHref); popIgnore++; history.go(e.state.ix < curIx ? 1 : -1); partHint(); return;
    }
  }
  navAt = location.href; $("#pop").innerHTML = ""; if (e.state && e.state.ix) curIx = e.state.ix;
  if ($("#modal").classList.contains("open") && !RSN) closeModal();
  if (!me) return;
  const st = e.state;
  if (st && st.tt) {
    if (st.pd && window.PD && PD.restore) PD.restore(st.pd);
    F = { ...blankF(), ...(st.F || {}) }; if (st.scope) scope = st.scope; teamSel = st.teamSel || ""; iniSel = st.ini || null;
    const keepPanel = st.layer === "panel" && st.id && panelOpen() && editing && editing.id === st.id;
    if (!keepPanel) closeOrSave(true);
    render();
    requestAnimationFrame(() => window.scrollTo(0, st.y || 0)); setTimeout(() => window.scrollTo(0, st.y || 0), 60);
    if (st.layer === "panel" && st.id && !keepPanel && tById(st.id)) openTask(st.id, undefined, true);
  } else { closeOrSave(true); render(); window.scrollTo(0, 0); saveState(); }
});
window.addEventListener("hashchange", () => { if (skipHash.has(location.href)) { skipHash.delete(location.href); return; } if (navAt === location.href) { navAt = ""; return; } closeOrSave(true); $("#pop").innerHTML = ""; if (me) render(); window.scrollTo(0, 0); });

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
/* My profile belongs to no part. Switching part from it closes it and drops it from history, so going back to a
   part never shows the profile again. */
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest(".apps a.app"); if (!a || !me || view() !== "profile") return;
  e.preventDefault(); e.stopPropagation();
  const href = a.getAttribute("href"); if (/^admin\.html/.test(href)) { location.replace(href); return; }
  avFrom = ""; location.replace(location.pathname + location.search + href);
}, true);
/* The Dynolt logo goes to the dashboard of the part you are in: the tracker's Dashboard, or Production's Dashboard. */
document.addEventListener("click", e => {
  const l = e.target.closest && e.target.closest(".side .shead :is(img, .pname), .mtop .brand"); if (!l || !me) return;
  e.preventDefault();
  if ((partOf(view()) || curPart) === "production" && window.PD && PD.go) { if (view() !== "production") location.hash = "production"; PD.go("today"); }
  else if (view() !== "today") location.hash = "today";
  window.scrollTo(0, 0);
});
/* The profile picture is a switch: press it to open My profile, press it again to go back to the page you were on. */
let avFrom = "", avPrev = "", avCur = view();
window.addEventListener("hashchange", () => { const v = view(); if (v !== avCur) { avPrev = avCur; avCur = v; } if (v !== "profile") avFrom = ""; });
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest("a.melink, a#mav"); if (!a || !me) return;
  e.preventDefault(); e.stopPropagation();
  if (view() === "profile") { if (avFrom) { avFrom = ""; history.back(); } else location.hash = avPrev && avPrev !== "profile" ? avPrev : "today"; return; }
  avFrom = view(); location.hash = "profile";
}, true);
window.TT = { api, me: () => me, allow, toast, ic, esc, openModal, closeModal, render: () => render(), view: () => view(), people: () => profiles, showAlert: (k, t, b, g) => showAlert(k, t, b, g), pushHist };
start();
}
