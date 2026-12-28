/* PJT chart reader. Turns a supplier's Gantt chart (Excel, PDF or Word) into steps with planned and actual dates.
   Every format is reduced to the same thing: day columns, step rows, and the colour of each cell.
   Loaded only when somebody uploads a chart. The file is read in the browser and is not sent anywhere. */
{
const MONS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = n => String(n).padStart(2, "0");
const mk = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const plus = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gap = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
const valid = (y, m, d) => d >= 1 && d <= new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const load = (() => { const M = {}; return src => M[src] || (M[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => { delete M[src]; rej(new Error("Could not load the file reader. Check your connection.")); }; document.head.append(s); })); })();

/* ---------- colours ---------- */
const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = (r, g, b) => [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const far = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
function hsl(h) { const [r, g, b] = rgb(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l];
  return [60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4), d / (1 - Math.abs(2 * l - 1)), l]; }
/* white, near white and light grey are paper, not a mark */
const mark = h => { if (!h) return null; const [, , l] = hsl(h), [r, g, b] = rgb(h), ch = Math.max(r, g, b) - Math.min(r, g, b); return l > .97 || (ch < 22 && l > .55) ? null : h; };
function classify(h, legend, actual) {
  const near = legend.map(x => [far(h, x.c), x.k]).sort((a, b) => a[0] - b[0])[0];
  if (near && near[0] < 70) return near[1];
  const [a, s] = hsl(h);
  if (s < .15) return actual ? "done" : "plan";
  if (a < 18 || a >= 335) return "Delay";
  if (a < 70) return "plan";
  if (a < 170) return "done";
  return legend.some(x => x.k === "Hold") || !actual ? "plan" : "done";
}
const legendKind = t => /plan/i.test(t) ? "plan" : /delay|late|slip|overdue/i.test(t) ? "Delay" : /hold/i.test(t) ? "Hold" : /complet|actual|done|finish/i.test(t) ? "done" : null;

/* ---------- dates ---------- */
function monthOf(v) {
  if (v instanceof Date) return { y: v.getUTCFullYear(), m: v.getUTCMonth() };
  const t = clean(v).toLowerCase(), r = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b[\s\-–'’.,/]*(\d{4}|\d{2})?(?!\d)/.exec(t);
  if (!r || t.length > 24) return null;
  const y = r[2] ? (+r[2] < 100 ? 2000 + +r[2] : +r[2]) : null;
  return { y: y && y > 1999 && y < 2100 ? y : null, m: MONS.indexOf(r[1]) };
}
function dateOf(v) {
  if (v instanceof Date) return isNaN(v) ? null : mk(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate());
  const t = clean(v).toLowerCase(); let r;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t)) && valid(+r[1], r[2] - 1, +r[3])) return mk(+r[1], r[2] - 1, +r[3]);
  if ((r = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/.exec(t))) { const y = +r[3] < 100 ? 2000 + +r[3] : +r[3]; return r[2] <= 12 && valid(y, r[2] - 1, +r[1]) ? mk(y, r[2] - 1, +r[1]) : null; }
  if ((r = /^(?:[a-z]{3,9},?\s+)?(\d{1,2})[\s.-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,'-]*(\d{4}|\d{2})?$/.exec(t))) {
    const m = MONS.indexOf(r[2]), y = r[3] ? (+r[3] < 100 ? 2000 + +r[3] : +r[3]) : nearYear(m); return valid(y, m, +r[1]) ? mk(y, m, +r[1]) : null; }
  return null;
}
const nearYear = m => { const n = new Date(), k = n.getFullYear() * 12 + n.getMonth(); return [-1, 0, 1].map(o => n.getFullYear() + o).sort((a, b) => Math.abs(a * 12 + m - k) - Math.abs(b * 12 + m - k))[0]; };
/* cols: [{ d: day number or null, iso: full date or null }] left to right. labels: [{ i: column it sits over, y, m }] */
function dateCols(cols, labels) {
  if (cols.filter(c => c.iso).length >= cols.length / 2) {
    const K = cols.filter(c => c.iso); K.forEach((c, i) => { const n = K[i + 1]; c.end = n && gap(c.iso, n.iso) > 1 && gap(c.iso, n.iso) <= 31 ? plus(n.iso, -1) : c.iso; });
    if (K.length > 1 && K[K.length - 2].end !== K[K.length - 2].iso) { const l = K[K.length - 1]; l.end = plus(l.iso, gap(K[K.length - 2].iso, K[K.length - 2].end)); }
    return { guess: false };
  }
  /* a new month starts where the day number goes back */
  let seg = 0, last = 0; cols.forEach(c => { if (c.d) { if (c.d <= last) seg++; last = c.d; } c.seg = seg; });
  const n = seg + 1, at = Array(n).fill(null), L = labels.slice().sort((a, b) => a.i - b.i);
  if (L.length === n) L.forEach((l, i) => at[i] = l); else L.forEach(l => { const s = (cols[Math.max(0, Math.min(cols.length - 1, l.i))] || {}).seg; if (s != null && !at[s]) at[s] = l; });
  const f = at.findIndex(Boolean), now = new Date(), guess = f < 0;
  const base = guess ? { y: now.getFullYear(), m: now.getMonth() } : { y: at[f].y || nearYear(at[f].m), m: at[f].m };
  let k0 = base.y * 12 + base.m - (guess ? 0 : f);
  cols.forEach(c => { if (!c.d) return; const k = k0 + c.seg, y = Math.floor(k / 12), m = k % 12; if (valid(y, m, c.d)) c.iso = c.end = mk(y, m, c.d); });
  const K = cols.filter(c => c.iso), st = K.length > 2 ? gap(K[0].iso, K[1].iso) : 1;
  if (st > 1 && st <= 31) K.forEach((c, i) => c.end = K[i + 1] ? plus(K[i + 1].iso, -1) : plus(c.iso, st - 1));
  return { guess };
}

/* ---------- what the chart is about ---------- */
const META = [["name", /^(part|tool|tooling|mould|mold|die|fixture|component|item|product)\s*(name|description|desc\.?)\b\s*[:\-–]*\s*/i], ["part_no", /^(part|tool|drawing|drg\.?|item)\s*(no|number|num|#)\b\.?\s*[:\-–]*\s*/i], ["supplier", /^(supplier|vendor)(\s*name)?\b\s*[:\-–]*\s*/i]];
function meta(rows) {
  const out = {};
  rows.forEach(r => { const C = r.map(clean).filter(Boolean); C.forEach((t, i) => META.forEach(([k, re]) => {
    if (out[k] || !re.test(t)) return; const rest = t.replace(re, "").replace(/^[:\-–\s]+/, ""), nx = C[i + 1] || "";
    const v = rest || (nx && !META.some(([, x]) => x.test(nx)) && !/[:\-–]\s*$/.test(nx) ? nx : ""); if (v) out[k] = v.slice(0, 80); })); });
  return out;
}
const HEAD = { name: /activit|\btasks?\b|operation|process|\bsteps?\b|description|\bstage|particular|milestone/i, status: /^(status|p\s*\/\s*a|plan\s*\/\s*actual|type)$/i };
const KIND = t => /^(p|pl|plan|planned|planning|target)$/i.test(t) ? "P" : /^(a|act|actual|achieved)$/i.test(t) ? "A" : null;

/* steps: [{ name, P: [colour per column], A: [...] or null }] */
function chart(cols, labels, steps, legend, info, offCols) {
  const { guess } = dateCols(cols, labels);
  /* weekly off and holidays: a column painted the same colour from top to bottom */
  const R = steps.flatMap(s => s.A ? [s.P, s.A] : [s.P]);
  cols.forEach((c, i) => { const n = new Map(); R.forEach(r => { if (r[i]) n.set(r[i], (n.get(r[i]) || 0) + 1); }); const top = [...n].sort((a, b) => b[1] - a[1])[0];
    c.off = top && ((R.length >= 4 && top[1] >= R.length * .7) || (offCols && offCols.has(i) && top[1] >= R.length * .5)) ? top[0] : null; });
  const out = steps.map(s => {
    const plan = [], act = []; const see = (row, actual) => row && row.forEach((h, i) => { const c = cols[i]; if (!c || !c.iso || !h || (c.off && far(h, c.off) < 12)) return; const k = classify(h, legend, actual); (actual ? act : k === "plan" ? plan : act).push({ a: c.iso, b: c.end || c.iso, k: actual && k === "plan" ? "done" : k }); });
    if (s.A) { s.P.forEach((h, i) => { const c = cols[i]; if (c && c.iso && h && !(c.off && far(h, c.off) < 12)) plan.push({ a: c.iso, b: c.end || c.iso, k: "plan" }); }); see(s.A, true); } else see(s.P, false);
    return { name: clean(s.name).slice(0, 120), plan, act };
  });
  const D = cols.filter(c => c.iso).map(c => c.iso);
  return { ...info, monthGuess: guess, from: D[0] || null, steps: out };
}
/* the same tooling continued on another page or sheet becomes one chart */
function join(L) {
  const out = [];
  L.forEach(c => { const same = x => x.name === c.name && x.steps.length === c.steps.length && x.steps.every((s, i) => s.name === c.steps[i].name);
    const p = c.steps.length && c.named !== false && out.find(x => same(x) && x.from !== c.from && !x.monthGuess && !c.monthGuess);
    if (p) { p.steps.forEach((s, i) => { s.plan.push(...c.steps[i].plan); s.act.push(...c.steps[i].act); }); if (c.from < p.from) p.from = c.from; } else out.push(c); });
  return out;
}
/* days to dates and progress */
function finish(c) {
  const ord = L => L.slice().sort((a, b) => a.a.localeCompare(b.a));
  const S = c.steps.map(s => { if (s.ready) return s.ready; const P = ord(s.plan), A = ord(s.act), done = A.filter(x => x.k === "done"), last = A[A.length - 1], days = L => L.reduce((n, x) => n + gap(x.a, x.b) + 1, 0);
    const first = done[0] || A[0]; return { name: s.name, start_date: P.length ? P[0].a : null, end_date: P.length ? P[P.length - 1].b : null, act_start: first ? first.a : null, act_end: done.length ? done[done.length - 1].b : null, flag: last && last.k !== "done" ? last.k : null, pd: days(P), ad: days(done) }; });
  S.forEach((s, i) => { if (s.progress != null) return;
    const later = S.slice(i + 1).some(x => x.act_end);
    s.progress = !s.act_end ? 0 : !s.flag && (later || !s.end_date || s.act_end >= s.end_date) ? 100 : Math.min(95, Math.max(5, Math.round(s.ad * 20 / Math.max(1, s.pd)) * 5)); });
  const { steps, named, ...rest } = c; return { ...rest, steps: S.map(({ pd, ad, ...s }) => s) };
}

/* ---------- a grid of cells (Excel, Word) ---------- */
/* G[r][c] = { t: text or Date, c: colour, m: first cell of a merge, w: columns it covers } */
function fromGrid(G, fallback) {
  const W = Math.max(0, ...G.map(r => r.length)), at = (r, c) => (G[r] && G[r][c]) || {}, txt = (r, c) => { const v = at(r, c).t; return v instanceof Date ? "" : clean(v); };
  /* a day row: at least five neighbours that count up */
  const day = v => v instanceof Date ? { d: v.getUTCDate(), iso: dateOf(v) } : /^\d{1,2}$/.test(clean(v)) && +v >= 1 && +v <= 31 ? { d: +v } : (() => { const i = dateOf(v); return i ? { d: +i.slice(8), iso: i } : null; })();
  const heads = [];
  G.forEach((row, r) => { let best = [], cur = [], miss = 0;
    for (let c = 0; c < W; c++) { const x = at(r, c), v = x.m === false ? null : day(x.t), p = cur.length ? cur[cur.length - 1] : null;
      if (!v) { if (cur.length && x.m !== false && ++miss > 2) { if (cur.length > best.length) best = cur; cur = []; } continue; }
      const step = p ? (v.iso && p.iso ? gap(p.iso, v.iso) : v.d - p.d) : 1, ok = !p || (step > 0 && step <= 31) || (!v.iso && v.d <= 7 && p.d >= 21);
      if (!ok) { if (cur.length > best.length) best = cur; cur = []; } cur.push({ ...v, c }); miss = 0; }
    if (cur.length > best.length) best = cur;
    if (best.length >= 5) heads.push({ r, cols: best }); });
  /* two date rows on top of each other are one header: keep the one with real dates, else the longer */
  const H = heads.filter((h, i) => { const n = heads[i + 1], p = heads[i - 1], sc = x => x.cols.length + (x.cols[0].iso ? .5 : 0); return !(n && n.r - h.r <= 1 && sc(n) >= sc(h)) && !(p && h.r - p.r <= 1 && sc(p) > sc(h)); });
  const out = [];
  H.forEach((h, hi) => {
    const top = hi ? H[hi - 1].end || H[hi - 1].r + 1 : 0, stop = hi + 1 < H.length ? H[hi + 1].r : G.length, c0 = h.cols[0].c;
    const cols = h.cols.map(x => ({ d: x.d, iso: x.iso || null, c: x.c })), labels = [];
    for (let r = Math.max(top, h.r - 4); r < h.r; r++) for (let c = c0 - 1; c <= cols[cols.length - 1].c; c++) { const x = at(r, c); if (x.m === false || x.t == null) continue; const m = monthOf(x.t); if (!m) continue; const i = cols.findIndex(k => k.c >= c); if (i >= 0 && !labels.some(l => l.i === i)) labels.push({ i, ...m }); }
    /* which columns hold the step name and the P / A letter */
    let nameC = -1, statC = -1;
    for (let r = Math.max(top, h.r - 2); r <= h.r; r++) for (let c = 0; c < c0; c++) { const t = txt(r, c); if (!t) continue; if (statC < 0 && HEAD.status.test(t)) statC = c; else if (nameC < 0 && HEAD.name.test(t) && t.length < 40) nameC = c; }
    let kc = -1, kn = 1; for (let c = 0; c < c0; c++) { let n = 0; for (let r = h.r + 1; r < stop; r++) if (KIND(txt(r, c))) n++; if (n > kn) { kn = n; kc = c; } } if (kc >= 0) statC = kc; else statC = -1;
    if (nameC < 0) { let b = 0; for (let c = 0; c < c0; c++) if (c !== statC) { let n = 0; for (let r = h.r + 1; r < stop; r++) { const x = at(r, c); if (x.m !== false && /[a-z]{3}/i.test(txt(r, c))) n++; } if (n > b) { b = n; nameC = c; } } }
    if (nameC < 0) return;
    const legend = [], rows = []; for (let r = top; r < h.r; r++) { const line = []; for (let c = 0; c < W; c++) { const x = at(r, c); if (x.m === false) continue; const t = x.t instanceof Date ? "" : clean(x.t); if (t) line.push(t);
      const k = t && t.length < 40 && legendKind(t); if (k) { const h2 = mark(x.c) || mark(at(r, c - 1).c) || mark(at(r, c + (x.w || 1)).c); if (h2 && !legend.some(l => l.k === k)) legend.push({ k, c: h2 }); } } rows.push(line); }
    const steps = [], off = new Set(); let cur = null, blank = 0, r = h.r + 1;
    for (; r < stop; r++) {
      const nm = at(r, nameC).m === false ? "" : txt(r, nameC), k = statC >= 0 ? KIND(txt(r, statC)) : null, cells = cols.map(c => mark(at(r, c.c).c));
      cols.forEach((c, i) => { if (/\boff\b|holiday|sunday/i.test(txt(r, c.c))) off.add(i); });
      if (statC >= 0) { if (!k) { if (!nm && ++blank > 3) break; continue; } blank = 0;
        if (k === "P" || (nm && (!cur || cur.A))) { cur = { name: nm, P: k === "P" ? cells : cols.map(() => null), A: k === "A" ? cells : null }; steps.push(cur); } else if (cur) { cur.A = cells; if (!cur.name) cur.name = nm; }
      } else { if (!nm) { if (++blank > 3) break; continue; } blank = 0; if (cells.some(Boolean) || /[a-z]/i.test(nm)) steps.push({ name: nm, P: cells, A: null }); } }
    if (statC >= 0) steps.forEach(s => { if (!s.A) s.A = cols.map(() => null); });
    h.end = r;
    let S = steps.filter(s => s.name && !legendKindOnly(s.name)); if (statC < 0) { const li = S.map(s => s.P.some(Boolean)).lastIndexOf(true); S = S.slice(0, li + 1); }
    if (!S.length || !S.some(s => s.P.some(Boolean) || (s.A && s.A.some(Boolean)))) return;
    const i = meta(rows); out.push(chart(cols, labels, S, legend, { name: i.name || fallback, named: !!i.name, part_no: i.part_no || "", supplier: i.supplier || "" }, off));
  });
  return out.length ? out : fromTable(G, fallback);
}
const legendKindOnly = t => /^(planning dates?|process completed|delay(ed)?|hold|completed|planned|actual)$/i.test(t);
/* no coloured calendar: a plain list with start and end date columns */
function fromTable(G, fallback) {
  for (let r = 0; r < Math.min(G.length, 40); r++) {
    const two = c => [r - 1, r].map(k => { const x = (G[k] || [])[c]; if (!x) return ""; if (x.m === false) { for (let j = c; j >= 0; j--) if (G[k][j] && G[k][j].m !== false) return clean(G[k][j].t instanceof Date ? "" : G[k][j].t); } return clean(x.t instanceof Date ? "" : x.t); }).join(" ").toLowerCase(), one = c => { const x = (G[r] || [])[c]; return x && !(x.t instanceof Date) ? clean(x.t).toLowerCase() : ""; };
    const C = {}, set = (k, c) => { if (C[k] == null) C[k] = c; };
    (G[r] || []).forEach((x, c) => { const o = one(c) || (r && G[r - 1][c] && G[r - 1][c].m !== false && !(G[r - 1][c].t instanceof Date) ? clean(G[r - 1][c].t).toLowerCase() : ""), t = two(c); if (!o) return; const act = /actual/.test(t), st = /start|begin|from/.test(o), en = /end|finish|complet|target|due|\bto\b/.test(o);
      if (/%|progress/.test(o)) set("pct", c); else if (st) set(act ? "as" : "ps", c); else if (en) set(act ? "ae" : "pe", c); else if (HEAD.name.test(o)) set("name", c); });
    if (C.name == null || C.ps == null || C.pe == null) continue;
    const steps = [], v = (row, c) => c == null ? null : (row[c] || {}).t;
    for (let k = r + 1; k < G.length; k++) { const row = G[k], nm = clean(v(row, C.name)); if (!nm || v(row, C.name) instanceof Date) continue; const a = dateOf(v(row, C.ps)), b = dateOf(v(row, C.pe)), x = dateOf(v(row, C.as)), y = dateOf(v(row, C.ae)); if (!a && !b && !x) continue;
      let pc = C.pct != null ? parseFloat(clean(v(row, C.pct))) : NaN; if (!isNaN(pc) && pc <= 1 && !/%/.test(clean(v(row, C.pct)))) pc *= 100;
      steps.push({ name: nm, ready: { name: nm.slice(0, 120), start_date: a, end_date: b && a && b < a ? a : b, act_start: x, act_end: x && y && y < x ? x : y, flag: null, progress: !isNaN(pc) ? Math.max(0, Math.min(100, Math.round(pc))) : y ? 100 : 0 } }); }
    if (steps.length) { const i = meta(G.slice(0, r).map(q => q.filter(x => x && x.m !== false && !(x.t instanceof Date)).map(x => x.t))); return [{ name: i.name || fallback, named: !!i.name, part_no: i.part_no || "", supplier: i.supplier || "", monthGuess: false, from: null, steps }]; }
  }
  return [];
}

/* ---------- Excel ---------- */
const IDX = ["000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF", "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF", "800000", "008000", "000080", "808000", "800080", "008080", "C0C0C0", "808080", "9999FF", "993366", "FFFFCC", "CCFFFF", "660066", "FF8080", "0066CC", "CCCCFF", "000080", "FF00FF", "FFFF00", "00FFFF", "800080", "800000", "008080", "0000FF", "00CCFF", "CCFFFF", "CCFFCC", "FFFF99", "99CCFF", "FF99CC", "CC99FF", "FFCC99", "3366FF", "33CCCC", "99CC00", "FFCC00", "FF9900", "FF6600", "666699", "969696", "003366", "339966", "003300", "333300", "993300", "993366", "333399", "333333"];
function themeOf(wb) {
  const def = ["FFFFFF", "000000", "EEECE1", "1F497D", "4F81BD", "C0504D", "9BBB59", "8064A2", "4BACC6", "F79646"], x = wb._themes && Object.values(wb._themes)[0]; if (!x) return def;
  const g = k => { const m = new RegExp(`<a:${k}>[\\s\\S]*?(?:lastClr|srgbClr val)="([0-9A-Fa-f]{6})"`).exec(x); return m && m[1].toUpperCase(); };
  return ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"].map((k, i) => g(k) || def[i]);
}
function colour(c, th) {
  if (!c) return null; let h = c.argb ? c.argb.slice(-6).toUpperCase() : c.theme != null ? th[c.theme] : c.indexed != null ? IDX[c.indexed] : null; if (!h || !/^[0-9A-F]{6}$/.test(h)) return null;
  if (c.tint) { const t = c.tint; h = hex(...rgb(h).map(v => t < 0 ? v * (1 + t) : v + (255 - v) * t)); } return h;
}
async function readExcel(buf, base) {
  await load("vendor/exceljs.min.js"); const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch (e) { throw new Error("This Excel file could not be opened. If it has a password, remove it. If it is an old .xls, save it as .xlsx"); }
  const th = themeOf(wb), out = [], many = wb.worksheets.filter(w => w.state === "visible" && w.actualRowCount).length > 1;
  for (const ws of wb.worksheets) {
    if (ws.state !== "visible") continue; const nr = Math.min(ws.rowCount, 1500), nc = Math.min(ws.columnCount, 800), G = [];
    for (let r = 1; r <= nr; r++) { const row = ws.getRow(r), L = [];
      for (let c = 1; c <= nc; c++) { const x = row.getCell(c), kid = x.isMerged && x.master.address !== x.address, m = kid ? x.master : x, f = m.fill;
        let v = m.value; if (v && typeof v === "object" && !(v instanceof Date)) v = v.richText ? v.richText.map(t => t.text).join("") : v.result !== undefined ? v.result : v.text !== undefined ? (v.text && v.text.richText ? v.text.richText.map(t => t.text).join("") : v.text) : null; if (v && typeof v === "object" && !(v instanceof Date)) v = null;
        const col = f && f.type === "pattern" && f.pattern && f.pattern !== "none" ? colour(f.fgColor, th) || (f.pattern === "solid" ? null : colour(f.bgColor, th)) : f && f.type === "gradient" && f.stops && f.stops[0] ? colour(f.stops[0].color, th) : null;
        L.push({ t: kid ? null : v, c: col, m: x.isMerged ? !kid : undefined }); }
      for (let c = 0; c < L.length; c++) if (L[c].m === true) { let w = 1; while (L[c + w] && L[c + w].m === false && ws.getRow(r).getCell(c + w + 1).master === ws.getRow(r).getCell(c + 1)) w++; L[c].w = w; }
      G.push(L); }
    out.push(...fromGrid(G, many ? ws.name : base));
  }
  return out;
}

/* ---------- Word ---------- */
async function readWord(buf, base) {
  await load("vendor/jszip.min.js"); let xml;
  try { const z = await JSZip.loadAsync(buf); xml = await z.file("word/document.xml").async("string"); } catch (e) { throw new Error("This Word file could not be opened. Old .doc files need saving as .docx"); }
  const doc = new DOMParser().parseFromString(xml, "application/xml"), W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", kids = (n, t) => [...n.childNodes].filter(x => x.namespaceURI === W && x.localName === t), kid = (n, t) => n && kids(n, t)[0], val = n => n && n.getAttributeNS(W, "val"), out = [];
  const T = [...doc.getElementsByTagNameNS(W, "tbl")].map(tb => { const G = [];
    kids(tb, "tr").forEach((tr, r) => { const L = []; const gb = kid(kid(tr, "trPr"), "gridBefore"); for (let i = 0; i < +(val(gb) || 0); i++) L.push({});
      kids(tr, "tc").forEach(tc => { const pr = kid(tc, "tcPr"), w = +(val(kid(pr, "gridSpan")) || 1), vm = kid(pr, "vMerge"), cont = vm && val(vm) !== "restart", sh = kid(pr, "shd"), f = sh && sh.getAttributeNS(W, "fill");
        const t = kids(tc, "p").map(p => [...p.getElementsByTagNameNS(W, "t")].map(x => x.textContent).join("")).join(" "), up = cont && G[r - 1] && G[r - 1][L.length], c = f && /^[0-9A-Fa-f]{6}$/.test(f) ? f.toUpperCase() : up ? up.c : null;
        for (let i = 0; i < w; i++) L.push({ t: i || cont ? null : t, c, m: i || cont ? false : w > 1 || vm ? true : undefined, w }); });
      G.push(L); });
    return G; });
  /* a legend or title table above the chart belongs to the chart under it */
  let head = []; T.forEach(G => { const c = fromGrid([...head, ...G], base); if (c.length) { out.push(...c); head = []; } else head = [...head, ...G]; });
  return out;
}

/* ---------- PDF ---------- */
async function readPdf(buf, base) {
  let lib; try { lib = await import(new URL("vendor/pdf.min.mjs", document.baseURI).href); } catch (e) { throw new Error("Could not load the PDF reader. Check your connection, or update this browser."); }
  lib.GlobalWorkerOptions.workerSrc = new URL("vendor/pdf.worker.min.mjs", document.baseURI).href;
  let pdf; try { pdf = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; } catch (e) { throw new Error(e && e.name === "PasswordException" ? "This PDF has a password. Upload a copy without one." : "This PDF could not be opened."); }
  const pages = []; let letters = 0;
  for (let n = 1; n <= Math.min(pdf.numPages, 40); n++) { const pg = await pdf.getPage(n), v1 = pg.getViewport({ scale: 1 }), scale = Math.min(4, 3600 / Math.max(v1.width, v1.height)), vp = pg.getViewport({ scale });
    const tc = await pg.getTextContent(), I = [];
    tc.items.forEach(it => { if (!it.str || !it.str.trim()) return; const m = lib.Util.transform(vp.transform, it.transform), up = Math.abs(m[1]) > Math.abs(m[0]), h = Math.hypot(m[2], m[3]), w = it.width * scale; letters += it.str.length;
      if (up) { I.push({ t: clean(it.str), x: m[4], y: m[5], w: h, h, up }); return; }
      const parts = /^\s*\d{1,2}(\s+\d{1,2})+\s*$/.test(it.str) ? [...it.str.matchAll(/\d+/g)].map(q => [q[0], q.index]) : [[it.str, 0]];
      parts.forEach(([s, o]) => { const u = w / it.str.length; I.push({ t: clean(s), x: m[4] + (parts.length > 1 ? (o + s.length / 2) * u : w / 2), y: m[5] - h * .35, w: parts.length > 1 ? s.length * u : w, h }); }); });
    const cv = document.createElement("canvas"); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); const cx = cv.getContext("2d", { willReadFrequently: true }); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
    await pg.render({ canvasContext: cx, viewport: vp }).promise; const px = cx.getImageData(0, 0, cv.width, cv.height); pages.push({ I, px }); cv.width = cv.height = 0; pg.cleanup(); }
  await pdf.destroy();
  if (letters < 20) throw new Error("This PDF is a scan or a picture, so its dates cannot be read. Ask for the Excel, or a PDF saved from Excel.");
  const out = []; let prev = null;
  pages.forEach(({ I, px }) => { const r = pdfPage(I, px, prev, base); if (!r) return; prev = r.lay; out.push(...r.charts); });
  return out;
}
const median = L => { const s = L.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
function lines(I) { const L = []; I.filter(i => !i.up).sort((a, b) => a.y - b.y).forEach(i => { const l = L.find(l => Math.abs(l.y - i.y) < Math.max(3, i.h * .5)); if (l) { l.I.push(i); l.y = (l.y * (l.I.length - 1) + i.y) / l.I.length; } else L.push({ y: i.y, I: [i] }); }); L.forEach(l => l.I.sort((a, b) => a.x - b.x)); return L.sort((a, b) => a.y - b.y); }
function pdfPage(I, px, prev, base) {
  const at = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= px.width || y >= px.height) return "FFFFFF"; const o = (y * px.width + x) * 4; return hex(px.data[o], px.data[o + 1], px.data[o + 2]); };
  /* most common colour around the middle of a cell, so text and grid lines do not matter */
  const cell = (x, y, w, h) => { const n = new Map(); for (const a of [-.32, -.2, 0, .2, .32]) for (const b of [-.3, -.18, 0, .18, .3]) { const k = at(x + a * w, y + b * h); n.set(k, (n.get(k) || 0) + 1); } return mark([...n].sort((a, b) => b[1] - a[1])[0][0]); };
  const L = lines(I), heads = [];
  L.forEach(l => { let best = [], cur = []; l.I.forEach(i => { const iso = /^\d{1,2}$/.test(i.t) ? null : dateOf(i.t), d = iso ? +iso.slice(8) : /^\d{1,2}$/.test(i.t) && +i.t >= 1 && +i.t <= 31 ? +i.t : 0; if (!d) { if (cur.length > best.length) best = cur; cur = []; return; }
      const p = cur[cur.length - 1], st = p ? (iso && p.iso ? gap(p.iso, iso) : d - p.d) : 1; if (p && !(st > 0 && st <= 7) && !(d <= 7 && p.d >= 21)) { if (cur.length > best.length) best = cur; cur = []; } cur.push({ d, iso, x: i.x }); }); if (cur.length > best.length) best = cur;
    if (best.length >= 5) heads.push({ y: l.y, cols: best }); });
  const kinds = I.filter(i => !i.up && KIND(i.t)); let KX = []; kinds.forEach(k => { const g = kinds.filter(o => Math.abs(o.x - k.x) < Math.max(6, k.h)); if (g.length > KX.length) KX = g; }); KX = KX.length > 1 ? KX.sort((a, b) => a.y - b.y) : [];
  if (!heads.length && !(prev && KX.length)) return null;
  const blocks = heads.length ? heads.map((h, i) => ({ h, y0: h.y, y1: heads[i + 1] ? heads[i + 1].y : Infinity, top: i ? heads[i - 1].y : -Infinity })) : [{ h: prev, y0: -Infinity, y1: Infinity, top: -Infinity, cont: true }];
  const charts = []; let lay = prev;
  blocks.forEach(b => {
    const cols = b.h.cols.map(c => ({ ...c })), cw = median(cols.slice(1).map((c, i) => c.x - cols[i].x)), x0 = cols[0].x - cw / 2;
    let S = [], ys, rh, info = {}, legend = [];
    const left = I.filter(i => !i.up && i.x < x0 && i.y > b.y0 + 2 && i.y < b.y1), K = KX.filter(k => k.x < x0 && k.y > b.y0 && k.y < b.y1);
    const above = lines(I.filter(i => i.y < b.y0 - 3 && i.y > b.top)); info = meta(above.map(l => l.I.map(i => i.t)));
    above.forEach(l => l.I.forEach(i => { const k = i.t.length < 40 && legendKind(i.t); if (!k || legend.some(z => z.k === k)) return; const c = cell(i.x, i.y - i.h * .1, i.w + i.h * 2, i.h * 1.3) || mark(at(i.x - i.w / 2 - i.h, i.y)); if (c) legend.push({ k, c }); }));
    if (!legend.length && prev) legend = prev.legend;
    /* the step name column: under the Activity heading, or the widest text */
    const hd = I.filter(i => !i.up && i.x < x0 && i.y < b.y0 + 4 && i.y > b.y0 - Math.max(cw * 2.2, 40)), nh = hd.filter(i => HEAD.name.test(i.t) && !legendKind(i.t)).sort((a, z) => z.y - a.y)[0] || null, oth = nh ? hd.filter(i => i !== nh && Math.abs(i.y - nh.y) < nh.h) : [];
    const nx = nh ? nh.x : b.cont ? prev.nx : (() => { const w = left.filter(i => /[a-z]{3}/i.test(i.t)); return w.length ? median(w.map(i => i.x)) : null; })();
    const isName = i => /[a-z]/i.test(i.t) && !KX.includes(i) && (nh || !b.cont ? !oth.some(o => Math.abs(o.x - i.x) < Math.abs(nx - i.x)) : true), names = nx == null ? [] : left.filter(isName);
    if (K.length > 1) {
      const pairs = []; K.forEach(k => { const t = KIND(k.t), p = pairs[pairs.length - 1]; if (t === "A" && p && !p.A) p.A = k; else pairs.push(t === "P" ? { P: k } : { A: k }); });
      rh = median(K.slice(1).map((k, i) => k.y - K[i].y).filter(v => v > 2)); ys = pairs.map(p => { const P = p.P ? p.P.y : p.A.y - rh, A = p.A ? p.A.y : p.P.y + rh; return { P, A, c: (P + A) / 2, name: [] }; });
      names.forEach(i => { const p = ys.slice().sort((a, z) => Math.abs(a.c - i.y) - Math.abs(z.c - i.y))[0]; if (p && Math.abs(p.c - i.y) < rh * 1.25) p.name.push(i); });
    } else if (names.length) {
      const NL = lines(names); rh = NL.length > 1 ? median(NL.slice(1).map((l, i) => l.y - NL[i].y)) : NL[0].I[0].h * 1.6; ys = NL.map(l => ({ P: l.y, A: null, c: l.y, name: l.I }));
    } else if (prev && prev.ys && !b.cont) { ys = prev.ys; rh = prev.rh; const dy = b.h.y - prev.y; ys = ys.map(p => ({ ...p, P: p.P + dy, A: p.A == null ? null : p.A + dy })); info = { ...prev.info, ...info }; }
    if (!ys) return;
    const nameOf = p => typeof p.nm === "string" ? p.nm : lines(p.name).map(l => l.I.map(i => i.t).join(" ")).join(" ");
    ys = ys.map((p, i) => ({ ...p, nm: nameOf(p) || `Step ${i + 1}` })).filter(p => !legendKindOnly(p.nm));
    S = ys.map(p => ({ name: p.nm, P: cols.map(c => cell(c.x, p.P, cw, rh)), A: p.A == null ? null : cols.map(c => cell(c.x, p.A, cw, rh)) }));
    if (S.length && !S[0].A) { const li = S.map(s => s.P.some(Boolean)).lastIndexOf(true); S = S.slice(0, li + 1); }
    if (!S.length || !S.some(s => s.P.some(Boolean) || (s.A && s.A.some(Boolean)))) return;
    const labels = b.cont ? prev.labels : I.filter(i => !i.up && i.y < b.y0 - 3 && i.y > b.y0 - Math.max(cw * 4, 120) && i.y > b.top && i.x > x0).map(i => ({ ...monthOf(i.t), x: i.x })).filter(l => l.m != null).map(l => ({ y: l.y, m: l.m, i: cols.reduce((a, c, j) => Math.abs(c.x - l.x) < Math.abs(cols[a].x - l.x) ? j : a, 0) }));
    /* a page with no month on it carries on from the page before */
    if (!labels.length && prev && prev.last && cols[0].d) { const n = plus(prev.last, 1); if (+n.slice(8) === cols[0].d) labels.push({ i: 0, y: +n.slice(0, 4), m: +n.slice(5, 7) - 1 }); }
    if (b.cont && prev.info) info = { ...prev.info, ...info };
    const C = chart(cols, labels, S, legend, { name: info.name || base, named: !!info.name, part_no: info.part_no || "", supplier: info.supplier || "" });
    if (b.cont) C.cont = true;
    charts.push(C); lay = { cols: b.h.cols, y: b.h.y, ys, rh, nx, labels, legend, info, last: cols.reduce((a, c) => c.iso || a, null) };
  });
  return charts.length ? { charts, lay } : null;
}
/* rows that ran on to the next page belong to the chart before them */
function stitch(L) { const out = []; L.forEach(c => { const p = out[out.length - 1]; if (c.cont && p) p.steps.push(...c.steps); else out.push(c); }); return out; }

async function read(file) {
  const n = file.name || "", ext = (/\.([a-z0-9]+)$/i.exec(n) || [, ""])[1].toLowerCase(), base = clean(n.replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ")).slice(0, 80) || "Tooling";
  if (file.size > 25 * 1048576) throw new Error("The file is larger than 25 MB");
  if (ext === "xls" || ext === "xlsb") throw new Error(`.${ext} files cannot be read. Open it in Excel and save it as .xlsx`);
  if (ext === "doc") throw new Error("Old .doc files cannot be read. Open it in Word and save it as .docx");
  if (/^(png|jpe?g|webp|heic|gif|bmp|tiff?)$/.test(ext)) throw new Error("Pictures cannot be read reliably. Ask for the Excel or PDF of this chart");
  const f = { xlsx: readExcel, xlsm: readExcel, docx: readWord, pdf: readPdf }[ext]; if (!f) throw new Error("Upload an Excel (.xlsx), PDF or Word (.docx) file");
  const L = join(stitch(await f(await file.arrayBuffer(), base))).map(finish);
  if (!L.length) throw new Error("No Gantt chart found. It needs a row of dates, step names on the left and coloured cells, or start and end date columns");
  return L.map(({ cont, ...c }) => ({ ...c, file: n }));
}
/* moves every date by whole months, for charts that do not say which month they start in */
function shift(c, ym) { if (!c.from) return; const [y, m] = ym.split("-").map(Number), o = c.from.slice(0, 7).split("-").map(Number), n = (y - o[0]) * 12 + m - o[1]; if (!n) return;
  const mv = s => { if (!s) return s; let [a, b, d] = s.split("-").map(Number); const k = a * 12 + b - 1 + n, yy = Math.floor(k / 12), mm = k % 12; return mk(yy, mm, Math.min(d, new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate())); };
  c.steps.forEach(s => ["start_date", "end_date", "act_start", "act_end"].forEach(k => s[k] = mv(s[k]))); c.from = mv(c.from); }

/* ---------- plain tables (BOM, parts lists, registers) ----------
   Every format comes back as sheets of rows of text, so one mapping screen serves Excel, CSV and PDF. */
const txt = v => { if (v == null) return ""; if (v instanceof Date) return v.toISOString().slice(0, 10); if (typeof v === "object") return clean(v.richText ? v.richText.map(t => t.text).join("") : v.result !== undefined ? v.result : v.text !== undefined ? v.text : v.hyperlink || ""); return clean(v); };
async function tableExcel(buf) {
  await load("vendor/exceljs.min.js"); const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch (e) { throw new Error("This Excel file could not be opened. If it has a password, remove it. If it is an old .xls, save it as .xlsx"); }
  const out = [];
  for (const ws of wb.worksheets) { if (ws.state !== "visible") continue; const R = [], nr = Math.min(ws.rowCount, 5000), nc = Math.min(ws.columnCount, 120);
    for (let r = 1; r <= nr; r++) { const row = ws.getRow(r), L = []; for (let c = 1; c <= nc; c++) { const x = row.getCell(c); L.push(txt(x.isMerged && x.master.address !== x.address ? null : x.value)); } while (L.length && !L[L.length - 1]) L.pop(); if (L.some(Boolean)) R.push(L); }
    if (R.length) out.push({ name: ws.name, rows: R }); }
  return out;
}
function tableCsv(t) { const sep = (t.split("\n")[0].match(/;/g) || []).length > (t.split("\n")[0].match(/,/g) || []).length ? ";" : t.includes("\t") ? "\t" : ",", R = []; let r = [], c = "", q = false;
  t = t.replace(/\r\n?/g, "\n"); for (let i = 0; i < t.length; i++) { const h = t[i]; if (q) { if (h === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += h; } else if (h === '"' && !c) q = true; else if (h === sep) { r.push(clean(c)); c = ""; } else if (h === "\n") { r.push(clean(c)); R.push(r); r = []; c = ""; } else c += h; }
  r.push(clean(c)); R.push(r); return [{ name: "Sheet", rows: R.filter(x => x.some(Boolean)) }]; }
/* a PDF has no cells: words are grouped into lines by height, and lines into columns by where the header words sit */
async function tablePdf(buf, hint) {
  let lib; try { lib = await import(new URL("vendor/pdf.min.mjs", document.baseURI).href); } catch (e) { throw new Error("Could not load the PDF reader. Check your connection, or update this browser."); }
  lib.GlobalWorkerOptions.workerSrc = new URL("vendor/pdf.worker.min.mjs", document.baseURI).href;
  let pdf; try { pdf = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; } catch (e) { throw new Error(e && e.name === "PasswordException" ? "This PDF has a password. Upload a copy without one." : "This PDF could not be opened."); }
  const lines = []; let letters = 0;
  for (let n = 1; n <= Math.min(pdf.numPages, 60); n++) { const pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(), I = [];
    tc.items.forEach(it => { if (!it.str || !it.str.trim()) return; const m = lib.Util.transform(vp.transform, it.transform), h = Math.hypot(m[2], m[3]) || 8; letters += it.str.length; I.push({ t: clean(it.str), x: m[4], x2: m[4] + it.width, y: m[5], h }); });
    I.sort((a, b) => a.y - b.y || a.x - b.x); const hm = I.length ? I.map(i => i.h).sort((a, b) => a - b)[I.length >> 1] : 8;
    let cur = null; I.forEach(i => { if (!cur || Math.abs(i.y - cur.y) > hm * .45) { cur = { y: i.y, page: n, W: [] }; lines.push(cur); } cur.W.push(i); });
    pg.cleanup(); }
  await pdf.destroy();
  if (letters < 20) throw new Error("This PDF has no readable text (it is probably a scan). Upload the Excel file, or a PDF saved from Excel or the ERP.");
  lines.forEach(l => { l.W.sort((a, b) => a.x - b.x); const M = []; l.W.forEach(w => { const p = M[M.length - 1]; if (p && w.x - p.x2 < Math.max(2.5, w.h * .35)) { p.t += (w.x - p.x2 > w.h * .15 ? " " : "") + w.t; p.x2 = w.x2; } else M.push({ ...w }); }); l.W = M; });
  /* header line: the one whose words match the most column names */
  const score = l => l.W.reduce((s, w) => s + (hint(w.t) ? 1 : 0), 0); let hi = -1, best = 1;
  lines.slice(0, 200).forEach((l, i) => { const s = score(l); if (s > best) { best = s; hi = i; } });
  if (hi < 0) { const cut = l => l.W.map(w => w.t); return [{ name: "PDF", rows: lines.map(cut) }]; }
  const H = lines[hi].W.map(w => ({ t: w.t, c: (w.x + w.x2) / 2, a: w.x, b: w.x2 })), col = w => { const c = (w.x + w.x2) / 2; let k = 0, d = 1e9; H.forEach((h, i) => { const e = c >= h.a - 4 && c <= h.b + 4 ? 0 : Math.min(Math.abs(c - h.a), Math.abs(c - h.b)); if (e < d) { d = e; k = i; } }); return k; };
  const rows = [H.map(h => h.t)], hk = H.map(h => h.t.toLowerCase()), page1 = lines[hi].page;
  for (let i = hi + 1; i < lines.length; i++) { const l = lines[i];
    if (l.page !== page1 && l.W.map(w => w.t.toLowerCase()).join("|") === hk.join("|")) continue;   /* the header repeated on later pages */
    const r = H.map(() => ""); l.W.forEach(w => { const k = col(w); r[k] = r[k] ? r[k] + " " + w.t : w.t; });
    const filled = r.filter(Boolean).length, prev = rows.length > 1 ? rows[rows.length - 1] : null;
    /* a wrapped description: a line with one short piece under a text column continues the row above */
    if (prev && filled === 1 && !/^\d/.test(r.find(Boolean)) && l.y - (lines[i - 1].y) < (l.W[0].h || 8) * 2.2 && lines[i - 1].page === l.page) { const k = r.findIndex(Boolean); prev[k] = prev[k] ? prev[k] + " " + r[k] : r[k]; continue; }
    rows.push(r); }
  return [{ name: "PDF", rows }];
}
async function table(file, hint) {
  const n = file.name.toLowerCase(), buf = await file.arrayBuffer();
  if (/\.(xlsx|xlsm)$/.test(n)) return tableExcel(buf);
  if (/\.(csv|txt|tsv)$/.test(n)) return tableCsv(new TextDecoder().decode(buf));
  if (/\.pdf$/.test(n)) return tablePdf(buf, hint || (() => false));
  if (/\.xls$/.test(n)) throw new Error("Old .xls files cannot be read here. Open it in Excel and save it as .xlsx");
  throw new Error("Upload an Excel (.xlsx), CSV or PDF file");
}
window.PJX = { read, shift, table };
}
