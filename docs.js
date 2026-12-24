/* Charts for the pages and the documents, and the parts every Dynolt document is built from (logo, headings, tables, footers).
   DV: charts as SVG, drawn to the size of their box and redrawn when it changes. DOC: Excel and PDF building blocks and the content chooser. */
{
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = n => Math.round(+n || 0).toLocaleString("en-IN");
const short = n => { const a = Math.abs(n); return a >= 1e7 ? +(n / 1e7).toFixed(1) + " Cr" : a >= 1e5 ? +(n / 1e5).toFixed(1) + " L" : a >= 1e4 ? +(n / 1e3).toFixed(1) + "K" : nf(n); };
/* the same colour always means the same thing: plan, produced, dispatched; then the states */
const LIGHT = { c1: "#257de0", c2: "#f47230", c3: "#00b894", c4: "#f2a600", c5: "#ee7fac", c6: "#008a17", c7: "#6a4ce2", c8: "#ec4647", good: "#0f9d6a", warn: "#e08a00", bad: "#d64545", rest: "#c9d1da", ink: "#1b2422", mute: "#5f6b67", grid: "#e4e8ea", bg: "#ffffff" };
const col = (k, doc) => doc ? LIGHT[k] || k : /^#/.test(k) ? k : `var(--dv-${k})`;
let cv = null;
const tw = (s, size, bold) => { cv = cv || document.createElement("canvas").getContext("2d"); cv.font = `${bold ? 600 : 400} ${size}px "IBM Plex Sans",Arial,sans-serif`; return cv.measureText(String(s)).width; };
const cut = (s, size, w) => { s = String(s); if (tw(s, size) <= w) return s; while (s.length > 1 && tw(s + "…", size) > w) s = s.slice(0, -1); return s.trimEnd() + "…"; };
function ticks(mx) { if (mx <= 0) return [0, 1]; const raw = mx / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), st = Math.max(1, [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw)); const out = []; for (let v = 0; v < mx + st * .999; v += st) out.push(Math.round(v * 100) / 100); return out; }
const txt = (x, y, s, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${o.size || 11.5}" fill="${o.fill}" text-anchor="${o.a || "start"}"${o.b ? ' font-weight="600"' : ""}>${esc(s)}</text>`;
const topBar = (x, y, w, h, f, t) => { const r = Math.min(4, w / 2, h); return h <= 0 ? "" : `<path d="M${x} ${y + h}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="${f}"${t}/>`; };
const endBar = (x, y, w, h, f, t, round) => { const r = round ? Math.min(4, h / 2, w) : 0; return w <= 0 ? "" : `<path d="M${x} ${y}h${w - r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${-(w - r)}z" fill="${f}"${t}/>`; };
function legend(items, W, y, doc, C) { let x = 0, h = ""; items.forEach(s => { const w = 16 + tw(s.name, 11.5) + 16; if (x && x + w > W) { x = 0; y += 18; } h += `<rect x="${x}" y="${y - 9}" width="10" height="10" rx="3" fill="${C(s.color)}"/>${txt(x + 15, y, s.name, { fill: C("mute") })}`; x += w; }); return [h, y]; }

/* sp: { type, h, labels, series: [{ name, color, values }], rows, parts, center, fmt } */
function draw(sp, W, doc) {
  const C = k => col(k, doc), F = sp.fmt || nf, M = C("mute"), K = C("ink"), tip = (a, b) => doc ? "" : ` data-tip="${esc(a)}|${esc(b)}"`;
  let g = "", H = sp.h || 240;
  if (sp.type === "donut") {
    const P = sp.parts.filter(p => p.value > 0); if (!P.length) return [txt(0, 20, "Nothing to show", { fill: M }), 40]; const T = P.reduce((a, p) => a + p.value, 0), need = Math.max(...P.map(p => tw(p.name, 12) + tw(F(p.value), 12, 1))) + 72, side = W >= 300 && (W - 24 - need) / 2 >= 52, R = Math.min(side ? H / 2 - 6 : 84, side ? (W - 24 - need) / 2 : 92, 92), cx = side ? R + 4 : W / 2, cy = side ? H / 2 : R + 6, r = R * .64; let a0 = -Math.PI / 2;
    P.forEach(p => { const da = p.value / T * 2 * Math.PI, a1 = a0 + da, gap = P.length > 1 ? 1.2 / R : 0, b0 = a0 + gap, b1 = Math.max(b0 + .002, a1 - gap), big = b1 - b0 > Math.PI ? 1 : 0, pt = (q, a) => `${(cx + q * Math.cos(a)).toFixed(2)} ${(cy + q * Math.sin(a)).toFixed(2)}`;
      g += P.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="${C(p.color)}" stroke-width="${R - r}"${tip(p.name, F(p.value))}/>` : `<path d="M${pt(R, b0)}A${R} ${R} 0 ${big} 1 ${pt(R, b1)}L${pt(r, b1)}A${r} ${r} 0 ${big} 0 ${pt(r, b0)}z" fill="${C(p.color)}"${tip(p.name, `${F(p.value)} · ${Math.round(p.value * 100 / T)}%`)}/>`; a0 = a1; });
    const c = sp.center || [F(T), "Total"]; g += txt(cx, cy + 4, c[0], { size: R < 66 ? 16 : 21, b: 1, a: "middle", fill: K }) + txt(cx, cy + 21, c[1], { size: 11, a: "middle", fill: M });
    const lx = side ? cx + R + 22 : 0, lw = W - lx, n = P.length, lh = 24; let y = side ? cy - (n * lh) / 2 + 15 : cy + R + 28;
    P.forEach(p => { const v = `${F(p.value)}`, pc = `${Math.round(p.value * 100 / T)}%`, vw = 44; g += `<rect x="${lx}" y="${y - 9}" width="10" height="10" rx="3" fill="${C(p.color)}"/>${txt(lx + 16, y, cut(p.name, 12, Math.max(30, Math.min(lw, 300) - 16 - vw - tw(v, 12, 1) - 10)), { size: 12, fill: K })}${txt(lx + Math.min(lw, 300) - vw, y, v, { size: 12, b: 1, a: "end", fill: K })}${txt(lx + Math.min(lw, 300), y, pc, { size: 12, a: "end", fill: M })}`; y += lh; });
    return [g, side ? Math.max(H, n * lh + 10) : y - 6];
  }
  if (sp.type === "hbar") {
    const R = sp.rows, S = sp.series, st = sp.stacked, mx = sp.max || Math.max(1, ...R.map(r => st ? r.values.reduce((a, b) => a + (+b || 0), 0) : Math.max(...r.values.map(v => +v || 0)))), bh = st || S.length === 1 ? 14 : 9, rh = st || S.length === 1 ? (doc ? 25 : 32) : S.length * (bh + 2) + 14;
    const lw = Math.min(W * .4, Math.max(60, ...R.map(r => tw(r.name, 12) + 12))), vw = Math.max(30, ...R.map(r => tw(F(r.total ?? Math.max(...r.values)), 11.5, 1) + 12)), x0 = lw, w = Math.max(20, W - lw - vw); let y = 0;
    if (S.length > 1) { const [h, y1] = legend(S, W, 11, doc, C); g += h; y = y1 + 12; }
    R.forEach(r => { g += txt(0, y + rh / 2 + 4, cut(r.name, 12, lw - 10), { size: 12, fill: K }); let x = x0;
      if (st) { const nz = r.values.map((v, i) => [+v || 0, i]).filter(q => q[0] > 0); if (!nz.length) x = x0; nz.forEach(([v, i], k) => { const q = v / mx * w, last = k === nz.length - 1; g += endBar(x, y + (rh - bh) / 2, Math.max(1.5, q - (last ? 0 : 2)), bh, C(S[i].color), tip(r.name, `${S[i].name}: ${F(v)}`), last); x += q; }); g += txt(x + 7, y + rh / 2 + 4, F(r.total ?? r.values.reduce((a, b) => a + (+b || 0), 0)), { b: 1, fill: K }); }
      else r.values.forEach((v, i) => { const q = Math.min(1, (+v || 0) / mx) * w, yy = y + (rh - S.length * (bh + 2) + 2) / 2 + i * (bh + 2), cl = r.colors ? r.colors[i] : S[i].color; if (sp.track) g += `<rect x="${x0}" y="${yy}" width="${w}" height="${bh}" rx="4" fill="${C("grid")}"/>`; g += endBar(x0, yy, Math.max(v ? 1.5 : 0, q), bh, C(cl), tip(r.name, `${S[i].name}: ${F(v)}`), true) + txt((sp.track ? x0 + w : x0 + q) + 7, yy + bh / 2 + 4, F(v), { size: S.length > 1 ? 10.5 : 11.5, b: S.length === 1, fill: S.length > 1 ? M : K }); });
      y += rh; });
    return [g, y + 2];
  }
  /* columns and lines share the frame */
  const S = sp.series, L = sp.labels, n = L.length, all = S.flatMap(s => s.values.map(v => +v || 0)), T = ticks(Math.max(...all, sp.ref ? sp.ref.v : 0, 0)), mx = T[T.length - 1];
  const [lh, ly] = S.length > 1 ? legend(S, W, 11, doc, C) : ["", -4]; g += lh;
  const top = ly + 22, bot = H - 22, x0 = Math.max(...T.map(t => tw(short(t), 11))) + 10, w = W - x0 - 4, Y = v => bot - (bot - top) * v / mx;
  T.forEach(t => { g += `<line x1="${x0}" x2="${W}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="${C("grid")}"/>${txt(x0 - 8, Y(t) + 4, short(t), { size: 11, a: "end", fill: M })}`; });
  const slot = w / Math.max(1, n), every = Math.max(1, Math.ceil((Math.max(...L.map(l => tw(l, 11))) + 8) / slot));
  L.forEach((l, i) => { if (i % every === 0) g += txt(x0 + slot * (i + .5), H - 5, l, { size: 11, a: "middle", fill: M }); });
  const all3 = i => S.map(s => `${s.name}: ${s.values[i] == null ? "-" : F(s.values[i])}`).join("; ");
  if (sp.type === "cols") {
    const bw = Math.max(1.5, Math.min(22, (slot * .72) / S.length - 2)), gw = S.length * (bw + 2) - 2, lab = slot / S.length > 24 && n * S.length <= 24;
    L.forEach((l, i) => S.forEach((s, k) => { const v = +s.values[i] || 0, x = x0 + slot * (i + .5) - gw / 2 + k * (bw + 2); g += topBar(+x.toFixed(2), +Y(v).toFixed(2), +bw.toFixed(2), +(bot - Y(v)).toFixed(2), C(s.color), ""); if (lab && v) g += txt(x + bw / 2, Y(v) - 5, short(v), { size: 10.5, a: "middle", fill: M }); }));
  } else {
    const X = i => x0 + slot * (i + .5);
    S.forEach(s => { const P = s.values.map((v, i) => v == null ? null : [X(i), Y(+v || 0)]).filter(Boolean); if (!P.length) return; const d = P.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
      if (s.area) g += `<path d="${d}L${P[P.length - 1][0].toFixed(1)} ${bot}L${P[0][0].toFixed(1)} ${bot}z" fill="${C(s.color)}" opacity=".1"/>`;
      g += `<path d="${d}" fill="none" stroke="${C(s.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; const e = P[P.length - 1]; g += `<circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="4.5" fill="${C(s.color)}" stroke="${C("bg")}" stroke-width="2"/>`; });
  }
  if (sp.ref) g += `<line x1="${x0}" x2="${W}" y1="${Y(sp.ref.v)}" y2="${Y(sp.ref.v)}" stroke="${M}" stroke-width="1.5" stroke-dasharray="6 4"/>${txt(W, Y(sp.ref.v) - 6, `${sp.ref.name} ${short(sp.ref.v)}`, { size: 11, a: "end", fill: M })}`;
  g += `<line x1="${x0}" x2="${W}" y1="${bot}" y2="${bot}" stroke="${C("mute")}" stroke-opacity=".45"/>`;
  if (!doc) L.forEach((l, i) => { g += `<rect class="dv-hit" x="${(x0 + slot * i).toFixed(1)}" y="${top - 6}" width="${slot.toFixed(1)}" height="${bot - top + 6}"${tip((sp.full || L)[i], all3(i))}/>`; });
  return [g, H];
}
const svg = (sp, W, doc) => { const [g, H] = draw(sp, W, doc); return { w: W, h: Math.ceil(H), s: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.ceil(H)}" viewBox="0 0 ${W} ${Math.ceil(H)}" font-family="${doc ? "Arial,Helvetica,sans-serif" : "inherit"}" role="img" aria-label="${esc(sp.title || "Chart")}">${g}</svg>` }; };
async function png(sp, W) {
  const o = svg(sp, W, true), k = 2.5, im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(o.s); await im.decode();
  const c = document.createElement("canvas"); c.width = W * k; c.height = o.h * k; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return { w: W, h: o.h, url: c.toDataURL("image/png") };
}
/* on the page: DV.box(spec) leaves a box; it is drawn at its real width and again when that changes */
const SP = new Map(); let nid = 0;
const paint = el => { const sp = SP.get(el.dataset.dv), W = Math.floor(el.clientWidth); if (!sp || W < 40 || el._w === W) return; el._w = W; el.innerHTML = svg(sp, W).s; };
const RO = new ResizeObserver(E => E.forEach(e => requestAnimationFrame(() => paint(e.target))));
const box = sp => { const id = "d" + (++nid); SP.set(id, sp); if (SP.size > 150) SP.delete(SP.keys().next().value); return `<div class="dv" data-dv="${id}" style="min-height:${sp.type === "hbar" ? 40 : sp.h || 240}px"></div>`; };
const card = (t, sp, x) => `<div class="card dv-card"><div class="dv-h"><h2>${esc(t)}</h2>${x || ""}</div>${box({ title: t, ...sp })}</div>`;
new MutationObserver(M => { if (!M.some(m => m.addedNodes.length)) return; document.querySelectorAll(".dv:not([data-on])").forEach(e => { e.dataset.on = 1; paint(e); RO.observe(e); }); }).observe(document.body, { childList: true, subtree: true });
let tb = null; const hide = () => { if (tb) tb.classList.remove("on"); };
document.addEventListener("pointermove", e => { const t = e.target.closest && e.target.closest("[data-tip]"); if (!t) return hide(); if (!tb) { tb = document.createElement("div"); tb.className = "dv-tip"; document.body.append(tb); }
  if (tb._t !== t) { tb._t = t; const [a, b] = t.dataset.tip.split("|"); tb.innerHTML = `<b>${esc(a)}</b>${b.split("; ").map(x => `<span>${esc(x)}</span>`).join("")}`; } tb.classList.add("on");
  const r = tb.getBoundingClientRect(); tb.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + "px"; tb.style.top = Math.max(8, e.clientY - r.height - 12) + "px"; });
document.addEventListener("scroll", hide, true); document.addEventListener("pointerdown", e => { if (!(e.target.closest && e.target.closest("[data-tip]"))) hide(); });
window.DV = { box, card, png, svg, nf, short };

/* ================= documents ================= */
let LG = null; const logo = () => LG || (LG = fetch("logo.png").then(r => r.blob()).then(b => new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); })).catch(() => { LG = null; return null; }));
const LR = 77 / 520; const loadS = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load the document tool. Check your connection.")); document.head.append(s); });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], stamp = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${p(d.getDate())}-${MON[d.getMonth()]}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const who = () => { const m = window.TT && TT.me(); return (m && (m.full_name || m.email)) || ""; };
const NAVY = "1F3864";
/* ---- Excel ---- */
async function wbLogo(wb) { if (wb._lg !== undefined) return wb._lg; const u = await logo(); wb._lg = u ? wb.addImage({ base64: u, extension: "png" }) : null; return wb._lg; }
/* rows 1 to 3 of every sheet: logo, title, details. The content starts at row 5. */
function head(wb, ws, title, sub, n) {
  const id = wb._lg ?? null, fnt = { name: "Arial" }; if (id !== null) ws.addImage(id, { tl: { col: .15, row: .3 }, ext: { width: 135, height: Math.round(135 * LR) }, editAs: "absolute" });
  ws.getRow(1).height = 30; ws.getRow(2).height = 22; ws.getRow(3).height = 16; ws.getRow(4).height = 8;
  const t = ws.getCell(2, 1); t.value = title; t.font = { ...fnt, size: 14, bold: true, color: { argb: "FF" + NAVY } }; t.alignment = { vertical: "middle" };
  const s = ws.getCell(3, 1); s.value = [sub, `Made ${stamp()}${who() ? " by " + who() : ""}`].filter(Boolean).join("   |   "); s.font = { ...fnt, size: 9, color: { argb: "FF5F6B77" } };
  for (let c = 1; c <= Math.max(1, n); c++) ws.getCell(4, c).border = { top: { style: "medium", color: { argb: "FF" + NAVY } } };
}
function page(ws, o = {}) {
  ws.pageSetup = { paperSize: 9, orientation: o.portrait ? "portrait" : "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: o.one ? 1 : 0, horizontalCentered: true, margins: { left: .4, right: .4, top: .5, bottom: .55, header: .2, footer: .25 }, ...(o.repeat ? { printTitlesRow: `${o.repeat}:${o.repeat}` } : {}) };
  ws.headerFooter = { oddFooter: "&L&8Dynolt Technologies&C&8&A&R&8Page &P of &N" };
}
/* a sheet of charts, two to a row. items: [[title, spec, wide]] */
async function chartSheet(wb, title, sub, items) {
  const ws = wb.addWorksheet("CHARTS", { views: [{ showGridLines: false }] }); for (let c = 1; c <= 20; c++) ws.getColumn(c).width = 9; await wbLogo(wb); head(wb, ws, title, sub, 20);
  let row = 5, x = 0, tall = 0; const PX = 20;
  for (const [t, sp, wide] of items) { const W = wide ? 1240 : 600, p = await png({ ...sp, h: sp.h || 270 }, W); if (x && (wide || x > 0 && x + W > 1290)) { row += Math.ceil(tall / PX) + 3; x = 0; tall = 0; }
    const c0 = x ? 10 : 0, h = ws.getCell(row, c0 + 1); h.value = t; h.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF" + NAVY } };
    ws.addImage(wb.addImage({ base64: p.url, extension: "png" }), { tl: { col: c0 + .1, row }, ext: { width: W, height: p.h }, editAs: "absolute" }); tall = Math.max(tall, p.h); x += wide ? 1290 : 640; if (x >= 1240) { row += Math.ceil(tall / PX) + 3; x = 0; tall = 0; } }
  for (let r = 5; r < row + 30; r++) ws.getRow(r).height = 15; page(ws, { one: 1 }); return ws;
}
async function saveXl(wb, name) { const b = await wb.xlsx.writeBuffer(); give(new Blob([b], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name + ".xlsx"); }
function give(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name.replace(/[^\p{L}\p{N}._ -]+/gu, " ").replace(/\s+/g, " ").trim(); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
/* ---- PDF ---- */
const tx = v => String(v ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/₹(?=\))/g, "Rs").replace(/₹/g, "Rs ").replace(/…/g, "...").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
async function pdf(o) {
  if (!window.jspdf) await loadS("vendor/jspdf.umd.min.js"); if (!window.jspdf.jsPDF.API.autoTable) await loadS("vendor/jspdf.plugin.autotable.min.js");
  const d = new window.jspdf.jsPDF({ orientation: o.landscape ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true }), PW = o.landscape ? 297 : 210, PH = o.landscape ? 210 : 297, X = 12, W = PW - 24, AC = o.accent || [31, 56, 100], lg = await logo();
  const top = first => { if (lg) d.addImage(lg, "PNG", X, 9, 36, 36 * LR, "lg", "FAST"); d.setFont("helvetica", "normal"); d.setFontSize(8.5); d.setTextColor(95); d.text(tx(first ? `Made ${stamp()}${who() ? " by " + who() : ""}` : o.title), X + W, 13, { align: "right" }); d.setDrawColor(...AC); d.setLineWidth(.6); d.line(X, 17, X + W, 17); };
  const P = { d, X, W, y: 25, AC, tx };
  top(true); d.setFont("helvetica", "bold"); d.setFontSize(16); d.setTextColor(...AC); const T = d.splitTextToSize(tx(o.title), W - (o.status ? 45 : 0)); d.text(T, X, P.y); if (o.status) { d.setFontSize(11.5); d.setTextColor(...(o.statusColor || [90, 90, 90])); d.text(tx(o.status), X + W, P.y, { align: "right" }); } P.y += T.length * 6.4;
  if (o.sub) { d.setFont("helvetica", "normal"); d.setFontSize(9.5); d.setTextColor(95); const s = d.splitTextToSize(tx(o.sub), W); d.text(s, X, P.y); P.y += s.length * 4.4 + 2.5; }
  P.next = () => { d.addPage(); P.y = 25; }; P.room = h => { if (P.y + h > PH - 15) P.next(); };
  P.h = (t, need) => { P.room(need || 26); d.setFont("helvetica", "bold"); d.setFontSize(11); d.setTextColor(30); d.text(tx(t), X, P.y + 1); P.y += 4; };
  P.tiles = L => { const n = L.length, g = 3, per = Math.min(n, o.landscape ? 6 : 4), w = (W - g * (per - 1)) / per; L.forEach(([l, v, s, tone], i) => { if (i % per === 0 && i) P.y += 21; if (i % per === 0) P.room(22); const x = X + (i % per) * (w + g); d.setFillColor(243, 246, 250); d.roundedRect(x, P.y, w, 18, 1.6, 1.6, "F"); d.setFont("helvetica", "normal"); d.setFontSize(8); d.setTextColor(95); d.text(tx(l), x + 3, P.y + 5); d.setFont("helvetica", "bold"); d.setFontSize(13); d.setTextColor(...(tone === "bad" ? [194, 52, 52] : tone === "warn" ? [165, 103, 0] : AC)); d.text(tx(v), x + 3, P.y + 11.2); if (s) { d.setFont("helvetica", "normal"); d.setFontSize(7.5); d.setTextColor(95); d.text(d.splitTextToSize(tx(s), w - 5)[0], x + 3, P.y + 15.4); } }); P.y += 24; };
  P.bar = pc => { d.setFillColor(228, 233, 243); d.roundedRect(X, P.y, W, 3, 1.5, 1.5, "F"); d.setFillColor(...AC); if (pc) d.roundedRect(X, P.y, Math.max(3, W * pc / 100), 3, 1.5, 1.5, "F"); P.y += 8; };
  /* charts side by side: [[title, spec], ...] fill one row */
  P.charts = async L => { L = L.filter(Boolean); if (!L.length) return; const g = 8, w = (W - g * (L.length - 1)) / L.length, k = 3.2, I = await Promise.all(L.map(([, sp]) => png({ ...sp, h: sp.type === "hbar" ? undefined : o.landscape ? (sp.type === "donut" ? 160 : 162) : 200 }, Math.round(w * k)))), h = Math.max(...I.map(i => i.h / k)); P.room(h + 11); L.forEach(([t], i) => { const x = X + i * (w + g); d.setFont("helvetica", "bold"); d.setFontSize(10.5); d.setTextColor(30); d.text(tx(t), x, P.y + 1); d.addImage(I[i].url, "PNG", x, P.y + 4, w, I[i].h / k, undefined, "FAST"); }); P.y += h + 12; };
  P.table = (t, hd, body, x = {}) => { if (!body.length && !x.empty) return; if (t) P.h(t); if (!body.length) { d.setFont("helvetica", "normal"); d.setFontSize(9); d.setTextColor(110); d.text(x.empty, X, P.y + 2); P.y += 9; return; }
    const cs = {}; (x.right || []).forEach(i => cs[i] = { halign: "right" }); Object.entries(x.w || {}).forEach(([i, v]) => cs[i] = { ...cs[i], cellWidth: v });
    d.autoTable({ startY: P.y, head: [hd.map(tx)], body: body.map(r => r.map(tx)), ...(x.foot ? { foot: [x.foot.map(tx)], showFoot: "lastPage" } : {}), margin: { left: X, right: X, top: 23, bottom: 15 }, theme: "plain", rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: x.size || 8.5, cellPadding: x.tight ? { top: 1.6, bottom: 1.6, left: .5, right: .7 } : { top: 1.7, bottom: 1.7, left: 1.8, right: 1.8 }, textColor: 35, lineColor: [222, 228, 238], lineWidth: { bottom: .15 }, valign: "middle" }, headStyles: { fillColor: AC, textColor: 255, fontStyle: "bold", lineWidth: 0 }, footStyles: { fillColor: [235, 240, 248], textColor: 25, fontStyle: "bold" }, columnStyles: cs,
      didParseCell: c => { if (c.section !== "body" && cs[c.column.index] && cs[c.column.index].halign) c.cell.styles.halign = "right"; if (x.cell) x.cell(c); } }); P.y = d.lastAutoTable.finalY + 9; };
  P.end = () => { const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); if (i > 1) top(false); d.setFont("helvetica", "normal"); d.setFontSize(8); d.setTextColor(120); d.text("Dynolt Technologies", X, PH - 7); d.text(`Page ${i} of ${n}`, X + W, PH - 7, { align: "right" }); } return d; };
  P.save = name => give(P.end().output("blob"), name + ".pdf"); return P;
}
/* ---- a report from one description, as PDF or Excel ----
   R: { title, sub, file, landscape, status, statusColor, progress, tiles: [[label, value, detail, tone]], charts: [[title, spec, wide]], tables: [{ title, name, head, rows, right, w, foot, widths, empty }] } */
async function workbook() { if (!window.ExcelJS) await loadS("vendor/exceljs.min.js"); const wb = new ExcelJS.Workbook(); wb.creator = who() || "Dynolt Tracker"; await wbLogo(wb); return wb; }
const LINE = { style: "thin", color: { argb: "FFD5DCE6" } };
function tableSheet(wb, sub, t) {
  const nm = t.name.replace(/[\\/*?:[\]]/g, " ").slice(0, 31), ws = wb.addWorksheet(nm, { views: [{ state: "frozen", ySplit: 5, showGridLines: false }] }), R = new Set(t.right || []), n = t.head.length;
  t.head.forEach((h, i) => ws.getColumn(i + 1).width = (t.widths || [])[i] || Math.min(48, Math.max(11, String(h).length + 3, ...t.rows.slice(0, 200).map(r => Math.min(46, ...[Math.max(...String(r[i] ?? "").split("\n").map(x => x.length)) + 2])))));
  head(wb, ws, t.title, sub, n);
  t.head.forEach((h, i) => { const c = ws.getCell(5, i + 1); c.value = h; c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + NAVY } }; c.alignment = { vertical: "middle", horizontal: R.has(i) ? "right" : "left", wrapText: true }; }); ws.getRow(5).height = 26;
  const put = (row, r, bold) => r.forEach((v, i) => { const c = ws.getCell(row, i + 1); c.value = v === undefined ? null : v; c.font = { name: "Arial", size: 10, bold }; c.border = { bottom: LINE }; c.alignment = { vertical: "top", wrapText: true, horizontal: R.has(i) ? "right" : "left" }; if (typeof v === "number") c.numFmt = "#,##0"; if (v instanceof Date) c.numFmt = "dd-mmm-yy"; if (bold) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEBF0F8" } }; else if (row % 2) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7F9FC" } }; });
  t.rows.forEach((r, i) => put(6 + i, r)); if (!t.rows.length) { const c = ws.getCell(6, 1); c.value = t.empty || "Nothing to show"; c.font = { name: "Arial", size: 10, color: { argb: "FF6B7280" } }; } if (t.foot && t.rows.length) put(6 + t.rows.length, t.foot, true);
  if (t.rows.length) ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: n } }; page(ws, { repeat: 5 }); return ws;
}
async function build(R, f) {
  if (f === "xlsx") { const wb = await workbook();
    if (R.tiles && R.tiles.length) tableSheet(wb, R.sub, { title: R.title, name: "SUMMARY", head: ["Measure", "Value", "Detail"], rows: R.tiles.map(t => [t[0], t[1], t[2] || ""]), widths: [30, 22, 44] });
    if (R.charts && R.charts.length) await chartSheet(wb, R.title, R.sub, R.charts); (R.tables || []).forEach(t => tableSheet(wb, R.sub, { ...t, title: `${t.title}, ${R.short || R.title}` })); return saveXl(wb, R.file); }
  const P = await pdf(R); if (R.progress != null) P.bar(R.progress); if (R.tiles && R.tiles.length) P.tiles(R.tiles);
  const C = (R.charts || []).slice(); while (C.length) { const a = C.shift(); if (a[2] || !C.length || C[0][2]) await P.charts([a]); else await P.charts([a, C.shift()]); }
  const fv = v => v instanceof Date ? `${String(v.getUTCDate()).padStart(2, "0")}-${MON[v.getUTCMonth()]}-${String(v.getUTCFullYear()).slice(2)}` : typeof v === "number" ? nf(v) : v ?? "";
  (R.tables || []).forEach(t => P.table(t.title, t.head, t.rows.map(r => r.map(fv)), { ...t, foot: t.foot && t.foot.map(fv) })); if (R.asFile) return new File([P.end().output("blob")], R.file + ".pdf", { type: "application/pdf" }); P.save(R.file);
}
/* ---- choosing what goes in ---- */
/* o: { key, title, groups: [{ k, title, items: [[key, label]], def }], formats, extra, go(choice) } */
let CH = null;
function choose(o) {
  let s = {}; try { s = JSON.parse(localStorage.getItem("doc-" + o.key) || "{}"); } catch (e) {} CH = o; const f = (o.formats || []).length > 1 ? o.formats.includes(s.f) ? s.f : o.formats[0] : o.formats && o.formats[0];
  const FL = { pdf: "PDF", xlsx: "Excel" };
  TT.openModal(o.title, `<div class="dc">${o.before || ""}${(o.formats || []).length > 1 ? `<div class="dc-g"><b>Format</b><div class="seg" data-dcf="${f}">${o.formats.map(k => `<button type="button" class="${k === f ? "on" : ""}" data-dc="f" data-v="${k}">${FL[k]}</button>`).join("")}</div></div>` : ""}
    ${o.groups.map(g => { const on = new Set((s[g.k] || g.def || g.items.map(x => x[0]))); return `<div class="dc-s"${g.only ? ` data-only="${g.only}"${g.only !== f ? " hidden" : ""}` : ""}><div class="dc-g"><b>${esc(g.title)}</b><span><button type="button" class="linkb" data-dc="all" data-v="${g.k}">All</button><button type="button" class="linkb" data-dc="none" data-v="${g.k}">None</button></span></div><div class="dc-l">${g.items.map(([k, l]) => `<label class="chk"><input type="checkbox" data-dcg="${g.k}" value="${esc(k)}"${on.has(k) ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div></div>`; }).join("")}${o.after || ""}</div>`,
    `<button class="btn pri" data-dc="go">${o.goLabel || "Download"}</button><button class="btn ghost" data-act="mclose">Cancel</button>`);
}
document.addEventListener("click", async e => { const b = e.target.closest && e.target.closest("[data-dc]"); if (!b || !CH) return; const v = b.dataset.v, k = b.dataset.dc, Q = s => [...document.querySelectorAll(s)];
  if (k === "all" || k === "none") { Q(`[data-dcg="${v}"]`).forEach(c => c.checked = k === "all"); return; }
  if (k === "f") { const g = b.closest(".seg"); g.dataset.dcf = v; [...g.querySelectorAll(":scope > button")].forEach(x => x.classList.toggle("on", x.dataset.v === v)); Q("[data-only]").forEach(x => x.hidden = x.dataset.only !== v); return; }
  if (k === "go") { const o = CH, sg = document.querySelector("[data-dcf]"), c = { f: sg ? sg.dataset.dcf : (o.formats || ["xlsx"])[0] }; o.groups.forEach(g => c[g.k] = Q(`[data-dcg="${g.k}"]:checked`).map(x => x.value)); if (!c[o.groups[0].k].length) return TT.toast("Pick at least one");
    try { localStorage.setItem("doc-" + o.key, JSON.stringify(c)); } catch (err) {} const was = b.innerHTML; b.disabled = true; b.textContent = "Preparing...";
    try { await o.go(c); TT.closeModal(); TT.toast("Downloaded"); } catch (err) { TT.toast((err && err.message) || "Could not make the document"); b.disabled = false; b.innerHTML = was; } } });
window.DOC = { build, workbook, tableSheet, wbLogo, logo, head, page, chartSheet, saveXl, give, pdf, choose, stamp, who, NAVY, rgb, loadS };
}
