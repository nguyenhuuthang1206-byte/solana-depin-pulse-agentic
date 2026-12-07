// Overview page: hero, weekly note, exploded layers, DEX venues, 30-day chart, links to sub-pages.
"use strict";
(() => {
  const { $, $$, esc, usd, pct, cls, logo, imgOk, dexGroup, t } = DP;
  let D, chart = null;
  const VENUE_COLORS = { Meteora: "#9945FF", Orca: "#FFD900", Raydium: "#14F195", Pump: "#F87171", PancakeSwap: "#D1884F", "Other DEXs": "#64748B" };

  DP.load().then(d => {
    D = d; const nat = D.data.tokens.filter(x => x.native);
    hero(nat); spotlight(nat); note(); layers(nat); venues(nat); chartDraw(nat); explore(nat);
    DP.reveal(); DP.onScroll.push(layerScroll); layerScroll();
    DP.on(() => { note(); layerScroll(true); chartDraw(nat); });
  }).catch(DP.fail);

  function hero(nat) {
    const liq = nat.reduce((s, x) => s + (x.liquidity_usd || 0), 0), dd = D.data;
    const vals = { share: dd.solana_share_pct, native: dd.solana_depin_market_cap, liq };
    $$("[data-count]").forEach(el => { el.dataset.v = vals[el.dataset.count] ?? 0; DP.countUp(el); });
    $("#share-note").textContent = `${usd(dd.depin_total_market_cap)} · ${dd.depin_coin_count} DePIN`;
    $("#native-note").textContent = `${dd.native_count} native · +${usd(dd.bridged_on_solana_market_cap)} bridged`;
    $("#meta-n").textContent = `${dd.native_count} NATIVE / ${dd.depin_coin_count} DEPIN`;
    $("#liq-note").textContent = `${(liq / (dd.solana_depin_market_cap || 1) * 100).toFixed(2)}% of native mcap`;
  }
  // Hero spotlight: largest Solana-native tokens, each a link to its full profile page.
  function spotlight(nat) {
    const ts = nat.slice().sort((a, b) => b.market_cap - a.market_cap).slice(0, 5);
    $("#spot").innerHTML = ts.map((x, i) => `<a class="spot-c${i ? "" : " lead"}" href="coin.html?id=${encodeURIComponent(x.id)}" aria-label="${esc(x.name)}">
      <span class="ring${i ? "" : " lead"}">${logo(x, i ? 34 : 44)}</span>
      <span class="spot-n"><b>${esc(x.name)}</b><small class="mono">${esc(x.symbol)} · ${esc(DP.sector(x.sector))}</small></span>
      <span class="spot-v mono"><b>${usd(x.market_cap)}</b><small class="${cls(x.change_7d)}">${pct(x.change_7d)} 7d</small></span>
      ${i ? "" : `<canvas class="spot-spark" data-spark="${esc(x.id)}" aria-hidden="true"></canvas>`}<span class="spot-go" aria-hidden="true">→</span></a>`).join("");
    $$("#spot canvas[data-spark]").forEach(c => DP.spark(c, D.mcap(c.dataset.spark)));
  }
  function note() {
    const lines = D.data.notes[DP.lang()] || D.data.notes.en;
    const box = $("#note"), wasIn = box.classList.contains("in");
    box.innerHTML = lines.map(l => `<li><span class="nt">${esc(l).replace(/([+-]?\d+(?:[.,]\d+)?%)/g, "<b>$1</b>")}</span></li>`).join("");
  }
  function layers(nat) {
    const liq = nat.reduce((s, x) => s + (x.liquidity_usd || 0), 0), dd = D.data;
    const tops = nat.filter(x => x.market_cap >= 5e6 && x.top10_pct != null).map(x => x.top10_pct).sort((a, b) => a - b);
    $("#ly1").textContent = usd(dd.depin_total_market_cap);
    $("#ly2").textContent = usd(dd.solana_depin_market_cap);
    $("#ly2s").textContent = `${(dd.solana_share_pct ?? 0).toFixed(1)}% of layer 1`;
    $("#ly3").textContent = usd(liq);
    $("#ly3s").textContent = `${(liq / (dd.solana_depin_market_cap || 1) * 100).toFixed(2)}% of layer 2`;
    $("#ly4").textContent = tops.length ? tops[Math.floor(tops.length / 2)].toFixed(0) + "%" : "–";
  }
  // Every bit of scroll inside the pinned scene changes something: gap grows and layers light up one by one.
  let lastStep = -1;
  function layerScroll(force) {
    const sec = $("#stack"), box = $("#layers"); if (!sec || !box) return;
    const mobile = innerWidth <= 980;
    const r = sec.getBoundingClientRect(), total = Math.max(1, sec.offsetHeight - innerHeight);
    const p = mobile ? 1 : Math.min(1, Math.max(0, -r.top / total));
    box.style.setProperty("--gap", (DP.REDUCED || mobile ? 100 : 14 + p * 92).toFixed(1) + "px");
    const step = mobile ? 4 : Math.min(4, Math.floor(p * 4.999));
    if (step === lastStep && !force) return; lastStep = step;
    $$("#layers .layer").forEach((l, i) => l.classList.toggle("on", mobile || i < Math.max(1, step)));
    $$("#steps i").forEach((s, i) => s.classList.toggle("on", i < Math.max(1, step)));
    $("#stack-cap").textContent = t("stack.c" + step);
  }
  function venues(nat) {
    const by = {};
    nat.forEach(x => Object.entries(x.dex_liquidity).forEach(([k, v]) => by[dexGroup(k)] = (by[dexGroup(k)] || 0) + v));
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1]), tot = rows.reduce((s, [, v]) => s + v, 0) || 1, max = rows[0]?.[1] || 1;
    $("#venue-stats").innerHTML = rows.slice(0, 3).map(([k, v]) => `<div data-c="${VENUE_COLORS[k] || "#64748B"}"><b>${(v / tot * 100).toFixed(0)}%</b><span>${esc(k)} · ${usd(v)}</span></div>`).join("");
    $$("#venue-stats [data-c]").forEach(el => el.style.setProperty("--c", el.dataset.c));
    $("#venue-bars").innerHTML = rows.map(([k, v]) => `<div class="vrow"><span>${esc(k)}</span><div class="track"><div class="fill" data-w="${(v / max * 100).toFixed(1)}" data-c="${VENUE_COLORS[k] || "#64748B"}"></div></div><span class="v">${usd(v)}</span></div>`).join("");
    const fills = $$("#venue-bars .fill"); fills.forEach(f => f.style.background = f.dataset.c);
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { fills.forEach(f => f.style.width = f.dataset.w + "%"); io.disconnect(); } }, { threshold: .3 });
    io.observe($("#venue-bars"));
  }
  function chartDraw(nat) {
    if (!window.Chart) return;
    const top = nat.filter(x => (D.mcap(x.id) || []).length > 2 && D.mcap(x.id)[0][1] > 0).slice(0, 6);
    const colors = ["#9945FF", "#14F195", "#FFD900", "#F87171", "#38BDF8", "#94A3B8"];
    if (chart) chart.destroy();
    chart = new Chart($("#c-mcap"), {
      type: "line",
      data: { datasets: top.map((x, i) => { const s = D.mcap(x.id); return { label: x.symbol, id: x.id, data: s.map(([a, b]) => ({ x: a, y: +(b / s[0][1] * 100).toFixed(2) })),
        borderColor: colors[i], backgroundColor: colors[i], borderWidth: i < 2 ? 2.6 : 1.8, pointRadius: 0, pointHoverRadius: 5, tension: .25 }; }) },
      options: { responsive: true, maintainAspectRatio: false, animation: DP.REDUCED ? false : { duration: 800 }, interaction: { mode: "nearest", axis: "x", intersect: false },
        onClick: (e, els) => { if (els.length) DP.open(chart.data.datasets[els[0].datasetIndex].id); },
        onHover: (e, els) => { e.native.target.style.cursor = els.length ? "pointer" : "default"; },
        scales: { x: { type: "linear", grid: { display: false }, ticks: { color: DP.css("--muted"), callback: v => new Date(v).toISOString().slice(5, 10), maxTicksLimit: 7 } },
                  y: { grid: { color: DP.css("--line") }, ticks: { color: DP.css("--muted"), callback: v => v.toFixed(0) } } },
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => new Date(i[0].parsed.x).toISOString().slice(0, 10), label: c => ` ${c.dataset.label}: ${c.parsed.y.toFixed(1)} (${pct(c.parsed.y - 100)})` } } } }
    });
    $("#legend").innerHTML = top.map((x, i) => { const s = D.mcap(x.id), ch = (s[s.length - 1][1] / s[0][1] - 1) * 100;
      return `<button type="button" class="leg" data-coin="${esc(x.id)}">${logo(x, 22)}<i data-c="${colors[i]}"></i>${esc(x.symbol)} <em class="${ch >= 0 ? "up" : "down"}">${pct(ch)}</em></button>`; }).join("");
    $$("#legend [data-c]").forEach(el => el.style.background = el.dataset.c);
  }
  function explore(nat) {
    $("#cta-tokens").textContent = `${D.data.tokens.length} tokens`;
    $("#cta-sectors").textContent = `${new Set(nat.map(x => x.sector)).size} sectors`;
    const logos = nat.filter(x => imgOk(x.image));
    $("#logos-1").innerHTML = logos.slice(0, 8).map(x => logo(x, 28)).join("");
    $("#logos-2").innerHTML = logos.slice(8, 16).map(x => logo(x, 28)).join("");
  }
})();
