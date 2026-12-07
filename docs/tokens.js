// Tokens page: searchable, filterable explorer (cards or table), sparklines, watchlist, CSV export.
"use strict";
(() => {
  const { $, $$, esc, usd, price, pct, cls, logo, t, sector } = DP;
  let D, view = matchMedia("(min-width: 900px)").matches ? "table" : "cards", filter = "all", q = "", sortKey = "market_cap", sortDir = -1;

  DP.load().then(d => {
    D = d; chips(); render(); DP.reveal();
    DP.on(() => { chips(); render(); });
  }).catch(DP.fail);

  function chips() {
    const secs = [...new Set(D.data.tokens.filter(x => x.native).map(x => x.sector))].sort((a, b) => (a === "Other") - (b === "Other") || a.localeCompare(b));
    const all = [["all", t("tok.all")], ["watch", "★ " + t("tok.watch")], ...secs.map(s => [s, sector(s)])];
    $("#chips").innerHTML = all.map(([k, label]) => `<button type="button" class="chip ${filter === k ? "on" : ""}" data-f="${esc(k)}">${esc(label)}</button>`).join("");
    $$("#chips .chip").forEach(b => b.onclick = () => { filter = b.dataset.f; chips(); render(); });
  }
  function rows() {
    const bridged = $("#cb-bridged").checked, s = q.toLowerCase();
    return D.data.tokens.filter(x => (bridged || x.native) && x.market_cap >= 100000
      && (filter === "all" || (filter === "watch" ? DP.watched(x.id) : x.sector === filter))
      && (!s || x.name.toLowerCase().includes(s) || x.symbol.toLowerCase().includes(s)))
      .sort((a, b) => { const A = a[sortKey], B = b[sortKey]; if (A == null) return 1; if (B == null) return -1;
        return (typeof A === "string" ? A.localeCompare(B) : A - B) * sortDir; });
  }
  function render() {
    const list = rows();
    $("#count").textContent = t("tok.count").replace("{n}", list.length).replace("{all}", D.data.tokens.length);
    $("#grid").hidden = view !== "cards"; $("#tablewrap").hidden = view !== "table";
    $$(".seg button").forEach(b => b.classList.toggle("on", b.dataset.view === view));
    if (view === "cards") cards(list); else table(list);
  }
  function covCell(x) {
    const w = x.liq_to_mcap == null ? 0 : Math.min(100, x.liq_to_mcap / 0.05 * 100), thin = x.liq_to_mcap != null && x.liq_to_mcap < 0.005;
    return `<span class="cov ${thin ? "flag" : ""}"><i><b data-w="${w.toFixed(1)}"></b></i>${x.liq_to_mcap == null ? "–" : (x.liq_to_mcap * 100).toFixed(2) + "%"}</span>`;
  }
  function cards(list) {
    $("#grid").innerHTML = list.map(x => `<article class="tok ${x.risk ? "risk" : ""}" data-coin="${esc(x.id)}" tabindex="0" role="button" aria-label="${esc(x.name)}">
      <div class="tok-h">${logo(x, 32)}<div><b>${esc(x.name)}</b><small>${esc(x.symbol)} · ${esc(sector(x.sector))}${x.native ? "" : " · bridged"}</small></div>
        <button type="button" class="star ${DP.watched(x.id) ? "on" : ""}" data-star="${esc(x.id)}" aria-label="Watch">${DP.watched(x.id) ? "★" : "☆"}</button></div>
      <div class="tok-p"><b>${price(x.price)}</b><span class="mono ${cls(x.change_7d)}">${pct(x.change_7d)} 7d</span></div>
      <canvas data-spark="${esc(x.id)}" aria-hidden="true"></canvas>
      <div class="tok-m">
        <span>${esc(t("col.mcap"))}</span><b>${usd(x.market_cap)}</b>
        <span>${esc(t("col.liq"))}</span><b>${usd(x.liquidity_usd)}</b>
        <span>${esc(t("col.cov"))}</span><b>${covCell(x)}</b>
        <span>${esc(t("col.holders"))}</span><b>${x.holders == null ? "–" : x.holders.toLocaleString("en-US")}</b>
        <span>${esc(t("col.top10"))}</span><b class="${x.risk ? "risk-t" : ""}">${x.top10_pct == null ? "–" : x.top10_pct.toFixed(1) + "%"}</b>
      </div></article>`).join("") || `<p class="muted mono">–</p>`;
    finish("#grid");
  }
  function table(list) {
    $("#tbl tbody").innerHTML = list.map(x => `<tr data-coin="${esc(x.id)}" tabindex="0">
      <td>${logo(x)}${esc(x.name)}<span class="sym">${esc(x.symbol)}</span></td><td>${esc(sector(x.sector))}</td>
      <td class="r">${price(x.price)}</td><td class="r">${usd(x.market_cap)}</td>
      <td class="r ${cls(x.change_7d)}">${pct(x.change_7d)}</td><td class="r ${cls(x.change_30d)}">${pct(x.change_30d)}</td>
      <td><canvas data-spark="${esc(x.id)}" aria-hidden="true"></canvas></td><td class="r">${usd(x.liquidity_usd)}</td><td>${covCell(x)}</td>
      <td class="r">${x.turnover == null ? "–" : x.turnover.toFixed(2) + "×"}</td>
      <td class="r">${x.holders == null ? "–" : x.holders.toLocaleString("en-US")}</td>
      <td class="r ${x.risk ? "risk-t" : ""}">${x.top10_pct == null ? "–" : x.top10_pct.toFixed(1) + "%"}</td></tr>`).join("");
    $$("#tbl th").forEach(th => { th.classList.toggle("sorted", th.dataset.k === sortKey); th.classList.toggle("asc", th.dataset.k === sortKey && sortDir === 1); });
    finish("#tbl");
  }
  function finish(root) {
    $$(root + " b[data-w]").forEach(b => b.style.width = b.dataset.w + "%");
    $$(root + " canvas[data-spark]").forEach(c => DP.spark(c, D.price(c.dataset.spark) || D.mcap(c.dataset.spark)));
  }
  $$(".seg button").forEach(b => b.onclick = () => { view = b.dataset.view; render(); });
  $("#cb-bridged").onchange = () => D && render();
  let deb; $("#q").addEventListener("input", e => { clearTimeout(deb); deb = setTimeout(() => { q = e.target.value.trim().slice(0, 40); render(); }, 120); });
  $$("#tbl th").forEach(th => th.addEventListener("click", () => {
    if (th.dataset.k === "spark") return;
    sortDir = th.dataset.k === sortKey ? -sortDir : (["name", "sector"].includes(th.dataset.k) ? 1 : -1); sortKey = th.dataset.k; render();
  }));
  $("#b-csv").onclick = () => {
    const cols = ["id", "name", "symbol", "sector", "native", "price", "market_cap", "fdv", "change_24h", "change_7d", "change_30d", "volume_total_24h",
      "liquidity_usd", "volume_24h_usd", "liq_to_mcap", "turnover", "holders", "top10_pct", "mint"];
    // numbers as-is; text cells guarded against spreadsheet formula injection and quoted when needed
    const q = v => { if (v == null) return ""; if (typeof v === "number" || typeof v === "boolean") return String(v);
      let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const csv = [cols.join(","), ...rows().map(x => cols.map(c => q(x[c])).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `solana-depin-${(D.data.generated_at || "").slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
})();
