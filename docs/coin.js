// Token profile page: coin.html?id=<coingecko id>. Everything the drawer shows, plus sector comparison, ranks and peers.
"use strict";
(() => {
  const { $, $$, esc, usd, price, pct, big, cls, logo, t, sector, dexGroup } = DP;
  const DEX_C = { Meteora: "#9945FF", Orca: "#FFD900", Raydium: "#14F195", Pump: "#F87171", PancakeSwap: "#D1884F", "Other DEXs": "#64748B" };
  let D, x, mode = "mc", chart = null;

  DP.load().then(d => { D = d; pick(); render(); DP.on(render); }).catch(DP.fail);

  function pick() {
    const id = new URLSearchParams(location.search).get("id") || "";
    const nat = natives();
    x = /^[a-z0-9-]{1,80}$/.test(id) && D.byId[id] ? D.byId[id] : null;
    if (!x) { $("#c-missing").hidden = false; x = nat[0]; }
  }
  const natives = () => D.data.tokens.filter(t => t.native).sort((a, b) => b.market_cap - a.market_cap);
  const go = id => { location.href = "coin.html?id=" + encodeURIComponent(id); };

  function render() {
    if (!x) return;
    document.title = `${x.name} (${x.symbol}) · Solana DePIN Pulse`;
    head(); kpis(); draw(); profile(); ranks(); peers();
    $$("[data-w]").forEach(el => el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + "%");
    $$("[data-l]").forEach(el => el.style.left = Math.max(0, Math.min(100, +el.dataset.l)) + "%");
    $$("[data-c]").forEach(el => el.style.background = el.dataset.c);
    DP.reveal();
  }

  // ---------- header ----------
  function head() {
    const nat = natives(), i = nat.findIndex(n => n.id === x.id);
    const prev = i > 0 ? nat[i - 1] : null, next = i >= 0 && i < nat.length - 1 ? nat[i + 1] : null;
    $("#c-crumb").textContent = x.name;
    $("#c-head").innerHTML = `
      <div class="c-id">
        <span class="ring big">${logo(x, 72)}</span>
        <div><h1>${esc(x.name)}</h1>
          <p class="c-tags mono"><span>${esc(x.symbol)}</span><span>${esc(sector(x.sector))}</span><span class="${x.native ? "tag-sol" : ""}">${esc(t(x.native ? "d.native" : "d.bridged"))}</span>${x.rank ? `<span>CoinGecko #${x.rank}</span>` : ""}</p></div>
      </div>
      <div class="c-price"><b class="mono">${price(x.price)}</b><span class="mono ${cls(x.change_24h)}">${pct(x.change_24h)} ${esc(t("d.24h"))}</span></div>`;
    $("#c-nav").innerHTML = `
      ${prev ? `<a class="pill" href="coin.html?id=${encodeURIComponent(prev.id)}">← ${esc(t("c.prev"))}: ${esc(prev.symbol)}</a>` : ""}
      <label class="c-switch"><select id="c-sel" aria-label="${esc(t("c.switch"))}">${D.data.tokens.slice().sort((a, b) => b.market_cap - a.market_cap)
        .map(n => `<option value="${esc(n.id)}"${n.id === x.id ? " selected" : ""}>${esc(n.name)} (${esc(n.symbol)})</option>`).join("")}</select></label>
      ${next ? `<a class="pill" href="coin.html?id=${encodeURIComponent(next.id)}">${esc(t("c.next"))}: ${esc(next.symbol)} →</a>` : ""}
      <button class="pill" id="c-watch" type="button">${DP.watched(x.id) ? "★ " + esc(t("d.unwatch")) : "☆ " + esc(t("d.watch"))}</button>
      <button class="pill" id="c-share" type="button">${esc(t("d.share"))}</button>`;
    $("#c-sel").onchange = e => go(e.target.value);
    $("#c-watch").onclick = () => DP.toggleWatch(x.id);
    $("#c-share").onclick = () => DP.copy(location.origin + location.pathname + "?id=" + encodeURIComponent(x.id), $("#c-share"));
  }

  function kpis() {
    const cov = x.liq_to_mcap, k = (label, v, c = "") => `<div class="kpi"><span class="mono">${esc(t(label))}</span><b class="mono ${c}">${v}</b></div>`;
    $("#c-kpis").innerHTML = k("d.mcap", usd(x.market_cap)) + k("d.7d", pct(x.change_7d), cls(x.change_7d)) + k("d.30d", pct(x.change_30d), cls(x.change_30d))
      + k("d.cov", cov == null ? "–" : (cov * 100).toFixed(2) + "%", cov != null && cov < 0.005 ? "down" : "")
      + k("d.top10", x.top10_pct == null ? "–" : x.top10_pct.toFixed(1) + "%", x.top10_pct >= 50 ? "down" : "");
  }

  // ---------- chart ----------
  // sector total: sum of every native member's market cap per UTC day, only on days all members have data
  function sectorSeries() {
    const mem = D.data.tokens.filter(n => n.native && n.sector === x.sector).map(n => D.mcap(n.id)).filter(s => s && s.length > 2);
    if (mem.length < 2) return null;
    const days = mem.map(s => { const m = new Map(); s.forEach(([ts, v]) => m.set(new Date(ts).toISOString().slice(0, 10), [ts, v])); return m; });
    return [...days[0].keys()].filter(d => days.every(m => m.has(d))).sort().map(d => [days[0].get(d)[0], days.reduce((s, m) => s + m.get(d)[1], 0)]);
  }
  const daily = s => { const m = new Map(); s.forEach(p => m.set(new Date(p[0]).toISOString().slice(0, 10), p)); return m; };
  function draw() {
    $$("#c-tabs button").forEach(b => { b.classList.toggle("on", b.dataset.m === mode); b.onclick = () => { mode = b.dataset.m; draw(); }; });
    $("#c-vsnote").hidden = mode !== "vs";
    if (chart) { chart.destroy(); chart = null; }
    const box = $("#c-chart"), own = mode === "px" ? D.price(x.id) : D.mcap(x.id);
    if (!window.Chart || !own || own.length < 2) { box.innerHTML = `<p class="muted mono small">30-day history is kept for native tokens over $250K.</p>`; return; }
    if (!box.querySelector("canvas")) box.innerHTML = `<canvas id="c-canvas" role="img" aria-label="30 days"></canvas>`;
    const ctx = $("#c-canvas").getContext("2d"), muted = DP.css("--muted"), line = DP.css("--line");
    let datasets, fmt;
    if (mode === "vs") {
      const sec = sectorSeries(), om = daily(own);
      const pts = sec ? sec.filter(([ts]) => om.has(new Date(ts).toISOString().slice(0, 10))) : [];
      if (pts.length < 2) { mode = "mc"; return draw(); }
      const o = pts.map(([ts]) => om.get(new Date(ts).toISOString().slice(0, 10)));
      datasets = [
        { label: x.symbol, data: o.map(([a, b]) => ({ x: a, y: +(b / o[0][1] * 100).toFixed(2) })), borderColor: "#14F195", borderWidth: 2.6, pointRadius: 0, tension: .25 },
        { label: sector(x.sector), data: pts.map(([a, b]) => ({ x: a, y: +(b / pts[0][1] * 100).toFixed(2) })), borderColor: "#9945FF", borderWidth: 2, borderDash: [6, 4], pointRadius: 0, tension: .25 }];
      fmt = v => v.toFixed(0);
    } else {
      const up = own[own.length - 1][1] >= own[0][1], col = up ? "#14F195" : "#F87171";
      const g = ctx.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, up ? "rgba(20,241,149,.30)" : "rgba(248,113,113,.26)"); g.addColorStop(1, "rgba(0,0,0,0)");
      fmt = mode === "px" ? price : usd;
      datasets = [{ label: x.symbol, data: own.map(([a, b]) => ({ x: a, y: b })), borderColor: col, backgroundColor: g, fill: true, borderWidth: 2.4, pointRadius: 0, tension: .25 }];
    }
    chart = new Chart(ctx, { type: "line", data: { datasets }, options: { responsive: true, maintainAspectRatio: false, animation: DP.REDUCED ? false : { duration: 600 },
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { display: mode === "vs", labels: { color: DP.css("--ink"), usePointStyle: true, boxWidth: 8 } },
        tooltip: { callbacks: { title: i => new Date(i[0].parsed.x).toISOString().slice(0, 10), label: c => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } } },
      scales: { x: { type: "linear", min: datasets[0].data[0].x, max: datasets[0].data[datasets[0].data.length - 1].x, grid: { display: false }, ticks: { color: muted, maxTicksLimit: 7, callback: v => new Date(v).toISOString().slice(5, 10) } },
                y: { grid: { color: line }, ticks: { color: muted, maxTicksLimit: 6, callback: fmt } } } } });
  }

  // ---------- profile panels ----------
  const row = (k, v, c = "") => `<div class="prow"><span>${esc(t(k))}</span><b class="mono ${c}">${v}</b></div>`;
  // meter: value position 0–100 with an optional threshold mark
  const meter = (w, mark, markLabel, bad) => `<div class="meter${bad ? " bad" : ""}"><i data-w="${w.toFixed(1)}"></i>${mark != null ? `<em data-l="${mark}"></em>` : ""}</div>${markLabel ? `<p class="mono small muted mlabel">${esc(markLabel)}</p>` : ""}`;
  function profile() {
    const circ = x.circulating_supply && x.max_supply ? x.circulating_supply / x.max_supply * 100 : null;
    const cov = x.liq_to_mcap, thin = cov != null && cov < 0.005, conc = x.top10_pct != null && x.top10_pct >= 50;
    const dex = Object.entries(x.dex_liquidity || {}).reduce((m, [k, v]) => (m[dexGroup(k)] = (m[dexGroup(k)] || 0) + v, m), {});
    const dexTot = Object.values(dex).reduce((s, v) => s + v, 0) || 1, dexS = Object.entries(dex).sort((a, b) => b[1] - a[1]);
    const verdict = x.risk ? ["bad", "c.v.risk"] : thin ? ["warn", "c.v.thin"] : conc ? ["warn", "c.v.conc"] : ["ok", "c.v.ok"];
    $("#c-verdict").className = "verdict mono " + verdict[0];
    $("#c-verdict").textContent = t(verdict[1]);
    $("#c-profile").innerHTML = `
      <div class="ppanel"><h3>${esc(t("c.market"))}</h3>
        ${row("d.mcap", usd(x.market_cap))}${row("d.fdv", usd(x.fdv))}
        ${row("c.mfdv", x.fdv ? (x.market_cap / x.fdv * 100).toFixed(0) + "%" : "–")}${row("d.vol", usd(x.volume_total_24h))}
        ${row("d.circ", big(x.circulating_supply))}${row("d.max", big(x.max_supply))}
        ${circ != null ? `<p class="mono small muted ptitle">${esc(t("c.circp"))} · ${circ.toFixed(0)}%</p>${meter(circ)}` : ""}</div>
      <div class="ppanel"><h3>${esc(t("c.liq"))}</h3>
        ${row("d.liq", usd(x.liquidity_usd))}${row("d.dexvol", usd(x.volume_24h_usd))}
        ${row("d.cov", cov == null ? "–" : (cov * 100).toFixed(2) + "%", thin ? "down" : "")}${row("d.turn", x.turnover == null ? "–" : x.turnover.toFixed(2) + "×")}${row("d.pools", x.pools ?? "–")}
        ${cov != null ? meter(Math.min(100, cov / 0.02 * 100), 25, t("c.thr") + " · 0–2%", thin) : ""}
        <p class="mono small muted ptitle">${esc(t("d.dex"))}</p>
        <div class="dexbar">${dexS.map(([k, v]) => `<i data-w="${(v / dexTot * 100).toFixed(1)}" data-c="${esc(DEX_C[k] || "#64748B")}" title="${esc(k)}"></i>`).join("")}</div>
        <ul class="dexleg mono">${dexS.map(([k, v]) => `<li><i data-c="${esc(DEX_C[k] || "#64748B")}"></i>${esc(k)} <b>${usd(v)}</b> <span>${(v / dexTot * 100).toFixed(0)}%</span></li>`).join("") || "<li>–</li>"}</ul></div>
      <div class="ppanel"><h3>${esc(t("c.hold"))}</h3>
        ${row("d.holders", x.holders == null ? "–" : x.holders.toLocaleString("en-US"))}${row("d.top10", x.top10_pct == null ? "–" : x.top10_pct.toFixed(1) + "%", conc ? "down" : "")}
        ${x.top10_pct != null ? meter(x.top10_pct, 50, t("c.half"), conc) : ""}
        <h3 class="ph2">${esc(t("c.ath"))}</h3>
        ${row("d.ath", price(x.ath))}${row("d.athd", pct(x.ath_change_pct), cls(x.ath_change_pct))}
        ${x.ath_date ? `<p class="mono small muted">${esc(x.ath_date)}</p>` : ""}
        ${x.ath_change_pct != null ? meter(100 + Math.max(-100, x.ath_change_pct)) : ""}</div>`;
    $("#c-mint").innerHTML = `<code class="mono">${esc(x.mint)}</code><button class="chip" id="c-copy" type="button">${esc(t("d.copy"))}</button>`;
    $("#c-copy").onclick = () => DP.copy(x.mint, $("#c-copy"));
    $("#c-links").innerHTML = `${esc(t("d.links"))}:
      <a href="https://www.coingecko.com/en/coins/${encodeURIComponent(x.id)}" target="_blank" rel="noopener noreferrer">CoinGecko</a> ·
      <a href="https://solscan.io/token/${encodeURIComponent(x.mint)}" target="_blank" rel="noopener noreferrer">Solscan</a> ·
      <a href="https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(x.mint)}" target="_blank" rel="noopener noreferrer">GeckoTerminal</a>`;
  }

  // ---------- ranks among Solana-native tokens ----------
  function ranks() {
    const nat = D.data.tokens.filter(n => n.native);
    const R = [["c.r.mcap", "market_cap"], ["c.r.7d", "change_7d"], ["c.r.cov", "liq_to_mcap"], ["c.r.hold", "holders"]].map(([k, f]) => {
      const vals = nat.filter(n => n[f] != null).sort((a, b) => b[f] - a[f]), i = vals.findIndex(n => n.id === x.id);
      return { k, pos: i < 0 ? null : i + 1, n: vals.length };
    });
    $("#c-ranks").innerHTML = R.map(r => `<div class="rank"><span class="mono">${esc(t(r.k))}</span>
      <b class="mono">${r.pos ? "#" + r.pos : "–"}<small> ${esc(t("c.of"))} ${r.n}</small></b>
      <div class="meter thin"><i data-w="${r.pos ? ((r.n - r.pos + 1) / r.n * 100).toFixed(1) : 0}"></i></div></div>`).join("");
  }

  function peers() {
    const ps = D.data.tokens.filter(n => n.native && n.sector === x.sector && n.id !== x.id).sort((a, b) => b.market_cap - a.market_cap).slice(0, 8);
    $("#c-peers-wrap").hidden = !ps.length; $("#c-peers-h").textContent = sector(x.sector);
    $("#c-peers").innerHTML = ps.map(n => `<a class="peer" href="coin.html?id=${encodeURIComponent(n.id)}"><span class="ring">${logo(n, 32)}</span>
      <span><b>${esc(n.name)}</b><small class="mono">${esc(n.symbol)} · ${usd(n.market_cap)}</small></span><span class="mono ${cls(n.change_7d)}">${pct(n.change_7d)}</span></a>`).join("");
  }
})();
