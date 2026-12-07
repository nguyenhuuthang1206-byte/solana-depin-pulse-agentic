// Embeddable 30-day market-cap card. Reads the same JSON as the main page; no inline scripts (CSP-safe).
"use strict";
(async () => {
  const $ = s => document.querySelector(s);
  const id = new URLSearchParams(location.search).get("id") || "";
  if (!/^[a-z0-9-]{1,80}$/.test(id)) { $("#t").textContent = "Unknown token"; return; }
  const usd = v => v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B" : v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : "$" + (v / 1e3).toFixed(1) + "K";
  try {
    const [l, h] = await Promise.all([fetch("data/latest.json").then(r => r.json()), fetch("data/history.json").then(r => r.json())]);
    const t = (l.tokens || []).find(x => x.id === id), s = h.market_cap_30d?.[id];
    if (!t || !Array.isArray(s)) { $("#t").textContent = "Unknown token"; return; }
    $("#t").textContent = String(t.name);
    $("#sym").textContent = String(t.symbol || "").toUpperCase() + (t.native ? " · Solana-native" : " · bridged");
    try { const u = new URL(t.image); if (u.protocol === "https:" && /(^|\.)coingecko\.com$/.test(u.hostname)) { $("#logo").src = u.href; $("#logo").hidden = false; } } catch {}
    $("#v").textContent = usd(t.market_cap || 0);
    const c7 = typeof t.change_7d === "number" ? t.change_7d : null;
    $("#c").textContent = c7 == null ? "" : `7d ${c7 > 0 ? "+" : ""}${c7.toFixed(1)}%`;
    $("#c").className = "mono " + (c7 == null ? "" : c7 >= 0 ? "up" : "down");
    const ctx = $("#c-e").getContext("2d"), g = ctx.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, "rgba(20,241,149,.28)"); g.addColorStop(1, "rgba(20,241,149,0)");
    new Chart(ctx, { type: "line",
      data: { datasets: [{ data: s.map(([x, y]) => ({ x, y })), borderColor: "#14F195", backgroundColor: g, fill: true, borderWidth: 2, pointRadius: 0, tension: .25 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false },
          tooltip: { callbacks: { title: i => new Date(i[0].parsed.x).toISOString().slice(0, 10), label: c => " " + usd(c.parsed.y) } } },
        scales: { x: { type: "linear", grid: { display: false }, ticks: { color: "#94A3B8", maxTicksLimit: 5, callback: v => new Date(v).toISOString().slice(5, 10) } },
                  y: { grid: { color: "#1E2633" }, ticks: { color: "#94A3B8", maxTicksLimit: 4, callback: usd } } } } });
  } catch { $("#t").textContent = "Data unavailable"; }
})();
