// Tools page: wallet exposure (read-only), compare two tokens, embed code.
"use strict";
(() => {
  const { $, $$, esc, usd, price, pct, cls, logo, t } = DP;
  const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PE6a4mNmY3X9hS"];
  const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
  const RPCS = ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
  let D, cmp = null;

  DP.load().then(d => { D = d; selects(); compare(); embed(); DP.on(() => { compare(); }); }).catch(DP.fail);

  // ---------- compare ----------
  function selects() {
    const opts = D.data.tokens.filter(x => (D.mcap(x.id) || []).length > 2).map(x => `<option value="${esc(x.id)}">${esc(x.name)} (${esc(x.symbol)})</option>`).join("");
    $("#cmp-a").innerHTML = opts; $("#cmp-b").innerHTML = opts; $("#s-embed").innerHTML = opts;
    const ids = D.data.tokens.filter(x => (D.mcap(x.id) || []).length > 2).map(x => x.id);
    $("#cmp-a").value = ids[0]; $("#cmp-b").value = ids[1] || ids[0];
    $("#cmp-a").onchange = $("#cmp-b").onchange = compare;
  }
  function compare() {
    if (!window.Chart) return;
    const A = D.byId[$("#cmp-a").value], B = D.byId[$("#cmp-b").value]; if (!A || !B) return;
    const ds = [[A, "#9945FF"], [B, "#14F195"]].map(([x, c]) => { const s = D.mcap(x.id); return { label: x.symbol, data: s.map(([a, b]) => ({ x: a, y: +(b / s[0][1] * 100).toFixed(2) })), borderColor: c, backgroundColor: c, borderWidth: 2.4, pointRadius: 0, tension: .25 }; });
    if (cmp) cmp.destroy();
    cmp = new Chart($("#c-cmp"), { type: "line", data: { datasets: ds }, options: { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: DP.css("--ink"), usePointStyle: true, boxWidth: 8 } }, tooltip: { callbacks: { title: i => new Date(i[0].parsed.x).toISOString().slice(0, 10), label: c => ` ${c.dataset.label}: ${c.parsed.y.toFixed(1)}` } } },
      scales: { x: { type: "linear", grid: { display: false }, ticks: { color: DP.css("--muted"), maxTicksLimit: 6, callback: v => new Date(v).toISOString().slice(5, 10) } },
                y: { grid: { color: DP.css("--line") }, ticks: { color: DP.css("--muted") } } } } });
    const rows = [["col.price", x => price(x.price)], ["col.mcap", x => usd(x.market_cap)], ["col.7d", x => pct(x.change_7d)], ["col.30d", x => pct(x.change_30d)],
      ["col.liq", x => usd(x.liquidity_usd)], ["col.cov", x => x.liq_to_mcap == null ? "–" : (x.liq_to_mcap * 100).toFixed(2) + "%"],
      ["col.holders", x => x.holders == null ? "–" : x.holders.toLocaleString("en-US")], ["col.top10", x => x.top10_pct == null ? "–" : x.top10_pct.toFixed(1) + "%"]];
    $("#cmp-grid").innerHTML = rows.map(([k, f]) => `<div class="dstat"><span class="mono">${esc(t(k))} · ${esc(A.symbol)}</span><b>${f(A)}</b></div><div class="dstat"><span class="mono">${esc(t(k))} · ${esc(B.symbol)}</span><b>${f(B)}</b></div>`).join("");
  }
  // ---------- embed ----------
  function embed() {
    const show = () => { const base = location.origin + location.pathname.replace(/[^/]*$/, "");
      $("#embed-code").textContent = `<iframe src="${base}embed.html?id=${encodeURIComponent($("#s-embed").value)}" width="480" height="280" style="border:0" loading="lazy" title="DePIN chart"></iframe>`; };
    $("#s-embed").onchange = show; show();
    $("#b-copy-embed").onclick = () => navigator.clipboard?.writeText($("#embed-code").textContent).then(() => { const b = $("#b-copy-embed"), o = b.textContent; b.textContent = t("d.copied"); setTimeout(() => b.textContent = o, 1400); });
  }
  // ---------- wallet exposure (read-only) ----------
  // Free public RPCs block "list every token of a wallet", so we derive the wallet's associated token
  // account for each tracked mint and read them 10 at a time with getMultipleAccounts.
  async function rpc(method, params) {
    let last;
    for (const url of RPCS) {
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000);
        const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
        clearTimeout(to); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
      } catch (e) { last = e; }
    }
    throw last;
  }
  const ata = (owner, mint, program) => { const { PublicKey } = solanaWeb3;
    return PublicKey.findProgramAddressSync([new PublicKey(owner).toBuffer(), new PublicKey(program).toBuffer(), new PublicKey(mint).toBuffer()], new PublicKey(ATA_PROGRAM))[0].toBase58(); };
  let busy = false;
  async function exposure(addr) {
    const out = $("#wallet-out"); if (busy || !D) return; busy = true;
    try {
      if (!window.solanaWeb3) throw new Error("wallet library did not load");
      const pairs = []; for (const x of D.data.tokens) for (const p of TOKEN_PROGRAMS) pairs.push({ x, key: ata(addr, x.mint, p) });
      const held = {};
      for (let i = 0; i < pairs.length; i += 10) {
        out.textContent = `… ${Math.round(i / pairs.length * 100)}%`;
        const chunk = pairs.slice(i, i + 10), res = await rpc("getMultipleAccounts", [chunk.map(c => c.key), { encoding: "jsonParsed" }]);
        (res?.value || []).forEach((acc, k) => { const info = acc?.data?.parsed?.info, amt = DP.num(info?.tokenAmount?.uiAmount) || 0;
          if (amt > 0 && info.owner === addr) held[chunk[k].x.id] = (held[chunk[k].x.id] || 0) + amt; });
      }
      const rows = Object.entries(held).map(([id, amt]) => { const x = D.byId[id]; return { x, amt, val: amt * (x.price || 0) }; }).sort((a, b) => b.val - a.val);
      if (!rows.length) { out.textContent = "No tracked DePIN tokens found in this wallet."; return; }
      const total = rows.reduce((s, r) => s + r.val, 0);
      out.innerHTML = `<p><span class="total">${usd(total)}</span> · ${rows.length} DePIN</p><div class="tablewrap"><table><tbody>` + rows.map(r => `<tr data-coin="${esc(r.x.id)}" tabindex="0">
        <td>${logo(r.x, 20)}${esc(r.x.name)}<span class="sym">${esc(r.x.symbol)}</span></td><td class="r">${r.amt.toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
        <td class="r">${usd(r.val)}</td><td class="r ${cls(r.x.change_7d)}">${pct(r.x.change_7d)}</td>
        <td class="r ${r.x.liq_to_mcap != null && r.x.liq_to_mcap < 0.005 ? "risk-t" : ""}">${r.x.liq_to_mcap == null ? "–" : (r.x.liq_to_mcap * 100).toFixed(2) + "%"}</td></tr>`).join("") + "</tbody></table></div>";
    } catch (e) { out.textContent = "Could not read this address right now (" + (e.name === "AbortError" ? "timeout" : e.message) + "). Try again in a minute."; }
    finally { busy = false; }
  }
  $("#b-check").onclick = () => { const a = $("#i-addr").value.trim(); if (DP.ADDR_RE.test(a)) exposure(a); else $("#wallet-out").textContent = "That does not look like a Solana address."; };
  $("#i-addr").addEventListener("keydown", e => { if (e.key === "Enter") $("#b-check").click(); });
  $("#b-connect").onclick = async () => {
    const p = window.phantom?.solana || window.solana;
    if (!p?.isPhantom) { $("#wallet-out").textContent = "Phantom not found. Paste an address instead."; return; }
    try { const { publicKey } = await p.connect(); const a = publicKey.toString(); $("#i-addr").value = a; exposure(a); } catch { $("#wallet-out").textContent = "Connection was cancelled."; }
  };
})();
