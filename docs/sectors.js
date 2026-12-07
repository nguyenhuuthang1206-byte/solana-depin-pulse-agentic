// Sectors page: one full-width scene per sector (ROG-style product separation).
"use strict";
(() => {
  const { $, $$, esc, usd, pct, cls, logo, t, sector } = DP;
  let D;
  DP.load().then(d => { D = d; render(); DP.on(render); }).catch(DP.fail);

  function render() {
    const nat = D.data.tokens.filter(x => x.native), total = D.data.solana_depin_market_cap || 1, by = {};
    nat.forEach(x => (by[x.sector] = by[x.sector] || []).push(x));
    const groups = Object.entries(by).map(([name, ts]) => {
      const mc = ts.reduce((s, x) => s + x.market_cap, 0), liq = ts.reduce((s, x) => s + (x.liquidity_usd || 0), 0);
      const w = ts.filter(x => x.change_7d != null && x.market_cap > 0), wm = w.reduce((s, x) => s + x.market_cap, 0);
      return { name, mc, liq, ch: wm ? w.reduce((s, x) => s + x.change_7d * x.market_cap, 0) / wm : null, ts: ts.sort((a, b) => b.market_cap - a.market_cap) };
    }).sort((a, b) => (a.name === "Other") - (b.name === "Other") || b.mc - a.mc);
    const info = DP.SECTOR_INFO[DP.lang()] || DP.SECTOR_INFO.en;
    $("#scenes").innerHTML = groups.map((g, i) => `
      <section class="sec-scene" id="s-${i}" data-label="${esc(g.name)}">
        <span class="sec-ghost" aria-hidden="true">${esc(sector(g.name).toUpperCase())}</span>
        <div class="wrap sec-in">
          <div class="reveal">
            <p class="eyebrow mono">${String(i + 1).padStart(2, "0")} / ${esc(t("nav.sectors"))}</p>
            <h2>${esc(sector(g.name))}</h2>
            <p class="lede">${esc(info[g.name] || "")}</p>
            <div class="sec-num">${(g.mc / total * 100).toFixed(1)}%</div><p class="mono sec-of">${esc(t("sec.share"))}</p>
            <div class="sec-meta">
              <div><b>${usd(g.mc)}</b><span>${esc(t("col.mcap"))}</span></div>
              <div><b class="${cls(g.ch)}">${pct(g.ch)}</b><span>${esc(t("sec.week"))}</span></div>
              <div><b>${usd(g.liq)}</b><span>${esc(t("sec.liq"))}</span></div>
              <div><b>${g.ts.length}</b><span>${esc(t("sec.tokens"))}</span></div>
            </div>
          </div>
          <div class="members stagger">${g.ts.slice(0, 8).map(x => `
            <div class="member" data-coin="${esc(x.id)}" tabindex="0" role="button" aria-label="${esc(x.name)}">${logo(x, 32)}
              <span><b>${esc(x.name)}</b> <span class="sym">${esc(x.symbol)}</span></span>
              <span class="mono">${usd(x.market_cap)}</span><span class="mono ${cls(x.change_7d)}">${pct(x.change_7d)}</span>
              <i class="w" data-w="${(x.market_cap / (g.ts[0].market_cap || 1) * 100).toFixed(1)}"></i></div>`).join("")}</div>
        </div>
      </section>`).join("");
    $$("#scenes .w").forEach(el => el.style.width = el.dataset.w + "%");
    // sector scenes are generated, so rebuild the right-hand HUD for them
    const right = $("#hud-right"), secs = [$("#top"), ...$$("#scenes section")];
    right.innerHTML = secs.map(s => `<a href="#${esc(s.id)}" data-id="${esc(s.id)}"><span>${esc(s.id === "top" ? t("nav.sectors") : sector(s.dataset.label))}</span><i></i></a>`).join("");
    const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$("#hud-right a").forEach(a => a.classList.toggle("on", a.dataset.id === e.target.id)); }), { rootMargin: "-45% 0px -50% 0px" });
    secs.forEach(s => spy.observe(s));
    DP.reveal($("#scenes"));
  }
})();
