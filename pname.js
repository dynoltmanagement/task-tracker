/* The part's name under the logo is set to the logo's exact width.
   One line when it reads well at that width; a long name goes on two lines, each line spread to the logo's width. */
(function () {
  const cv = document.createElement("canvas").getContext("2d");
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  function logoOf(el) { const box = el.parentElement; return box && [...box.querySelectorAll("img.logo")].find(i => i.offsetWidth > 0 && i.complete && i.naturalWidth); }
  function fit(el) {
    const name = el.dataset.full; if (!name) return;
    const logo = logoOf(el); if (!logo || !el.offsetParent) return;
    const r = logo.getBoundingClientRect(), W = r.width, H = r.height; if (!W) return;
    const cs = getComputedStyle(el), tw = (s, f) => { cv.font = `${cs.fontWeight} ${f}px ${cs.fontFamily}`; return cv.measureText(s).width; };
    const T = .08, per = s => tw(s, 100) / 100 + T * (s.length - 1); /* width for each pixel of font size, with light tracking */
    const U = name.toUpperCase(), mx = Math.max(6, H * .42), mn = Math.max(6, H * .36);
    let lines = [U], f = W / per(U);
    if (f < mn) {
      const w = U.split(" "); let best = null;
      for (let i = 1; i < w.length; i++) { const L = [w.slice(0, i).join(" "), w.slice(i).join(" ")], m = Math.max(...L.map(per)); if (!best || m < best[0]) best = [m, L]; }
      if (best) { lines = best[1]; f = W / best[0]; }
    }
    f = Math.min(f, mx);
    el.style.fontSize = f + "px";
    el.innerHTML = lines.map(l => `<span class="pl">${esc(l)}</span>`).join("");
    [...el.children].forEach(sp => {
      const n = sp.textContent.length; if (n < 2) return;
      const set = ls => { sp.style.letterSpacing = ls + "px"; sp.style.marginRight = -ls + "px"; };
      let ls = (W - tw(sp.textContent, f)) / (n - 1); set(ls);
      for (let k = 0; k < 2; k++) { const got = sp.getBoundingClientRect().width - ls; if (Math.abs(got - W) < .3) break; ls += (W - got) / (n - 1); set(ls); }
    });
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
