/* The part's name under the logo is set to the logo's exact width.
   One line when it reads well at that width; a long name goes on two lines, each line spread to the logo's width. */
(function () {
  const cv = document.createElement("canvas").getContext("2d");
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  function logoOf(el) { const box = el.parentElement; return box && [...box.querySelectorAll("img.logo")].find(i => i.offsetWidth > 0 && i.complete && i.naturalWidth); }
  /* Same letter spacing on every name; the text size is set so the longest line is exactly as wide as the logo.
     A name too long to read on one line goes on two lines; the shorter line is left as it is, never stretched. */
  const TR = .14;
  function fit(el) {
    const name = el.dataset.full; if (!name) return;
    const logo = logoOf(el); if (!logo || !el.offsetParent) return;
    const r = logo.getBoundingClientRect(), W = r.width, H = r.height; if (!W) return;
    const cs = getComputedStyle(el), per = s => { cv.font = `${cs.fontWeight} 100px ${cs.fontFamily}`; return cv.measureText(s).width / 100 + TR * (s.length - 1); };
    const U = name.toUpperCase();
    let lines = [U], f = W / per(U);
    if (f < H * .36) {
      const w = U.split(" "); let best = null;
      for (let i = 1; i < w.length; i++) { const L = [w.slice(0, i).join(" "), w.slice(i).join(" ")], m = Math.max(...L.map(per)); if (!best || m < best[0]) best = [m, L]; }
      if (best) { lines = best[1]; f = W / best[0]; }
    }
    el.style.letterSpacing = TR + "em";
    el.innerHTML = lines.map(l => `<span class="pl">${esc(l)}</span>`).join("");
    const apply = fs => { el.style.fontSize = fs + "px"; [...el.children].forEach(sp => { sp.style.marginRight = -(TR * fs) + "px"; }); };
    apply(f);
    /* correct against what the browser actually drew */
    for (let k = 0; k < 3; k++) { const got = Math.max(...[...el.children].map(sp => sp.getBoundingClientRect().width - TR * f)); if (!got || Math.abs(got - W) < .3) break; f *= W / got; apply(f); }
  }
  function all() { document.querySelectorAll(".pname[data-full]").forEach(fit); }
  function set(el, name) { if (el.dataset.full === name && el.children.length) { if (!el.style.fontSize) fit(el); return; } el.dataset.full = name; el.setAttribute("aria-label", name); el.textContent = name; fit(el); setTimeout(all, 400); setTimeout(all, 1500); }
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(all, 60); };
  addEventListener("resize", later);
  addEventListener("load", later);
  document.addEventListener("load", e => { if (e.target && e.target.matches && e.target.matches("img.logo")) later(); }, true);
  if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(later); document.fonts.addEventListener && document.fonts.addEventListener("loadingdone", later); }
  new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  window.PNFIT = { set, fit: all };
})();
