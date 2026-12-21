// Shared by every page: data loading + validation, i18n, theme, token detail drawer, search, watchlist, HUD, reveal.
// No API key ever reaches the browser; every string from data is escaped before it touches the DOM.
"use strict";
const DP = (() => {
  const IMG_HOSTS = ["coin-images.coingecko.com", "assets.coingecko.com"];
  const ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => (typeof v === "number" && isFinite(v) ? v : null);
  const usd = v => v == null ? "–" : v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B" : v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M"
    : v >= 1e3 ? "$" + (v / 1e3).toFixed(1) + "K" : "$" + v.toFixed(2);
  const price = v => v == null ? "–" : v >= 1 ? "$" + v.toFixed(2) : "$" + v.toPrecision(3);
  const pct = (v, d = 1) => v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(d) + "%";
  const big = v => v == null ? "–" : v >= 1e9 ? (v / 1e9).toFixed(2) + "B" : v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : Math.round(v).toLocaleString("en-US");
  const cls = v => v == null ? "" : v >= 0 ? "up" : "down";
  const imgOk = u => { try { const x = new URL(u); return x.protocol === "https:" && IMG_HOSTS.includes(x.hostname); } catch { return false; } };
  const logo = (t, size = 20) => imgOk(t.image) ? `<img src="${esc(t.image)}" alt="" width="${size}" height="${size}" loading="lazy">` : `<span class="nologo" aria-hidden="true">${esc(t.symbol.slice(0, 1))}</span>`;
  const dexGroup = id => /^meteora/.test(id) ? "Meteora" : /^raydium/.test(id) ? "Raydium" : /^orca/.test(id) ? "Orca"
    : /^pump/.test(id) ? "Pump" : /pancake/.test(id) ? "PancakeSwap" : "Other DEXs";
  const SECTORS = {
    en: { "Compute": "Compute", "Wireless": "Wireless", "Bandwidth & Data": "Bandwidth & Data", "Sensors & GNSS": "Sensors & GNSS", "Mapping": "Mapping", "Storage": "Storage", "Other": "Other" },
    vi: { "Compute": "Tính toán", "Wireless": "Không dây", "Bandwidth & Data": "Băng thông & dữ liệu", "Sensors & GNSS": "Cảm biến & GNSS", "Mapping": "Bản đồ", "Storage": "Lưu trữ", "Other": "Khác" },
    zh: { "Compute": "算力", "Wireless": "无线网络", "Bandwidth & Data": "带宽与数据", "Sensors & GNSS": "传感器与 GNSS", "Mapping": "地图", "Storage": "存储", "Other": "其他" },
    es: { "Compute": "Cómputo", "Wireless": "Inalámbrico", "Bandwidth & Data": "Ancho de banda y datos", "Sensors & GNSS": "Sensores y GNSS", "Mapping": "Mapas", "Storage": "Almacenamiento", "Other": "Otros" },
    ja: { "Compute": "コンピュート", "Wireless": "ワイヤレス", "Bandwidth & Data": "帯域とデータ", "Sensors & GNSS": "センサーと GNSS", "Mapping": "マッピング", "Storage": "ストレージ", "Other": "その他" },
    ko: { "Compute": "컴퓨팅", "Wireless": "무선", "Bandwidth & Data": "대역폭·데이터", "Sensors & GNSS": "센서·GNSS", "Mapping": "지도", "Storage": "스토리지", "Other": "기타" },
  };
  const SECTOR_INFO = {
    en: { "Compute": "GPU and CPU capacity rented out for rendering, AI training and inference.", "Wireless": "Hotspots and small cells carrying IoT, Wi-Fi and mobile traffic.",
      "Bandwidth & Data": "Spare home internet and edge nodes resold as bandwidth, scraping or CDN capacity.", "Sensors & GNSS": "Sensors in the field: GNSS reference stations, weather, flight tracking, noise.",
      "Mapping": "Dashcams and phones collecting street-level imagery for fresh maps.", "Storage": "Distributed disks offering file and object storage.", "Other": "DePIN projects not tagged with confidence, shown together rather than guessed." },
    vi: { "Compute": "Cho thuê năng lực GPU, CPU để render, huấn luyện và chạy AI.", "Wireless": "Hotspot và trạm nhỏ truyền dữ liệu IoT, Wi-Fi và di động.",
      "Bandwidth & Data": "Băng thông Internet dư và nút biên bán lại làm băng thông, thu thập dữ liệu hoặc CDN.", "Sensors & GNSS": "Cảm biến ngoài thực địa: trạm tham chiếu GNSS, thời tiết, theo dõi chuyến bay, tiếng ồn.",
      "Mapping": "Camera hành trình và điện thoại thu ảnh đường phố để cập nhật bản đồ.", "Storage": "Ổ đĩa phân tán cung cấp lưu trữ tệp và đối tượng.", "Other": "Dự án DePIN chưa xếp ngành được chắc chắn, gom chung thay vì đoán." },
    zh: { "Compute": "出租 GPU、CPU 算力，用于渲染、AI 训练与推理。", "Wireless": "热点与小基站承载物联网、Wi-Fi 和移动流量。",
      "Bandwidth & Data": "家庭闲置带宽与边缘节点，转售为带宽、数据采集或 CDN。", "Sensors & GNSS": "部署在现场的传感器：GNSS 基准站、气象、航班追踪、噪声。",
      "Mapping": "行车记录仪与手机采集街景影像，更新地图。", "Storage": "分布式硬盘提供文件与对象存储。", "Other": "无法确定归类的 DePIN 项目，统一展示而不猜测。" },
    es: { "Compute": "Capacidad de GPU y CPU alquilada para render, entrenamiento e inferencia de IA.", "Wireless": "Hotspots y celdas pequeñas para tráfico IoT, Wi-Fi y móvil.",
      "Bandwidth & Data": "Internet doméstico sobrante y nodos de borde revendidos como ancho de banda, scraping o CDN.", "Sensors & GNSS": "Sensores en campo: estaciones GNSS, clima, seguimiento de vuelos, ruido.",
      "Mapping": "Cámaras y teléfonos que capturan imágenes de calle para mapas actualizados.", "Storage": "Discos distribuidos para almacenamiento de archivos y objetos.", "Other": "Proyectos DePIN sin clasificación segura, agrupados en lugar de adivinados." },
    ja: { "Compute": "レンダリングや AI の学習・推論向けに GPU・CPU を貸し出す。", "Wireless": "IoT・Wi-Fi・モバイル通信を運ぶホットスポットと小型基地局。",
      "Bandwidth & Data": "家庭の余剰回線やエッジノードを帯域・データ収集・CDN として再販。", "Sensors & GNSS": "現場のセンサー：GNSS 基準局、気象、航空機追跡、騒音。",
      "Mapping": "ドラレコやスマホで街路画像を集め、地図を更新。", "Storage": "分散ディスクによるファイル・オブジェクトストレージ。", "Other": "確実に分類できない DePIN プロジェクト。推測せずまとめて表示。" },
    ko: { "Compute": "렌더링, AI 학습·추론용 GPU·CPU 자원 임대.", "Wireless": "IoT, Wi-Fi, 모바일 트래픽을 나르는 핫스팟과 소형 기지국.",
      "Bandwidth & Data": "가정의 남는 인터넷과 엣지 노드를 대역폭·데이터 수집·CDN으로 재판매.", "Sensors & GNSS": "현장 센서: GNSS 기준국, 기상, 항공기 추적, 소음.",
      "Mapping": "블랙박스와 휴대폰으로 거리 이미지를 모아 지도를 갱신.", "Storage": "분산 디스크 기반 파일·오브젝트 스토리지.", "Other": "확실히 분류할 수 없는 DePIN 프로젝트, 추측하지 않고 함께 표시." },
  };

  // ---------- language & theme ----------
  const LANGS = { en: "English", zh: "中文", es: "Español", ja: "日本語", ko: "한국어", vi: "Tiếng Việt" };
  let LANG = Object.hasOwn(LANGS, store.get("dp-lang") || "") ? store.get("dp-lang") : "en";   // English by default
  const t = k => (I18N[LANG] && I18N[LANG][k]) || I18N.en[k] || k;
  const sector = s => (SECTORS[LANG] || SECTORS.en)[s] || s;
  const listeners = [];
  function applyLang() {
    document.documentElement.lang = LANG === "zh" ? "zh-CN" : LANG;
    $$("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
    $$("[data-i18n-html]").forEach(el => el.innerHTML = t(el.dataset.i18nHtml));       // static dictionary only, never data
    $$("[data-i18n-ph]").forEach(el => el.placeholder = t(el.dataset.i18nPh));
    { const sb = $("#b-search"); if (sb) sb.setAttribute("aria-label", t("ui.search") + " Ctrl K"); }
    const sel = $("#lang-sel"); if (sel) sel.value = LANG;
    listeners.forEach(f => f());
  }
  let THEME = ["light", "dark"].includes(store.get("dp-theme")) ? store.get("dp-theme") : "dark";
  function applyTheme() {
    document.documentElement.dataset.theme = THEME;
    const b = $("#b-theme"); if (b) b.setAttribute("aria-label", THEME === "dark" ? "Light theme" : "Dark theme");
    listeners.forEach(f => f());
  }
  applyTheme();
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  // ---------- data ----------
  let D = null;
  function clean(d) {
    if (!d || !Array.isArray(d.tokens)) throw new Error("bad data file");
    d.tokens = d.tokens.filter(x => x && typeof x.id === "string" && /^[a-z0-9-]{1,80}$/.test(x.id) && typeof x.mint === "string" && ADDR_RE.test(x.mint)).map(x => ({
      id: x.id, name: String(x.name || x.id), symbol: String(x.symbol || "").toUpperCase(), image: x.image, mint: x.mint, native: !!x.native,
      sector: String(x.sector || "Other"), price: num(x.price), market_cap: num(x.market_cap) || 0, fdv: num(x.fdv), rank: num(x.rank),
      change_24h: num(x.change_24h), change_7d: num(x.change_7d), change_30d: num(x.change_30d), volume_total_24h: num(x.volume_total_24h),
      circulating_supply: num(x.circulating_supply), max_supply: num(x.max_supply), ath: num(x.ath), ath_change_pct: num(x.ath_change_pct),
      ath_date: typeof x.ath_date === "string" ? x.ath_date.slice(0, 10) : null,
      liquidity_usd: num(x.liquidity_usd), volume_24h_usd: num(x.volume_24h_usd), pools: num(x.pools), liq_to_mcap: num(x.liq_to_mcap),
      holders: num(x.holders), top10_pct: num(x.top10_pct), top_dex: x.top_dex ? String(x.top_dex) : null,
      dex_liquidity: x.dex_liquidity && typeof x.dex_liquidity === "object" ? Object.fromEntries(Object.entries(x.dex_liquidity).filter(([k, v]) => typeof k === "string" && num(v) != null).slice(0, 30)) : {} }));
    d.tokens.forEach(x => { x.turnover = x.volume_24h_usd != null && x.liquidity_usd ? x.volume_24h_usd / x.liquidity_usd : null;
      x.risk = x.market_cap >= 5e6 && (x.top10_pct || 0) >= 50 && x.liq_to_mcap != null && x.liq_to_mcap < 0.005; });
    const ni = d.note_i18n && typeof d.note_i18n === "object" ? d.note_i18n : {};
    d.notes = {}; Object.keys(LANGS).forEach(l => d.notes[l] = Array.isArray(ni[l]) ? ni[l].map(String) : (Array.isArray(d.note) ? d.note.map(String) : []));
    return d;
  }
  async function load() {
    const [a, b] = await Promise.all([fetch("data/latest.json", { cache: "no-cache" }), fetch("data/history.json", { cache: "no-cache" })]);
    if (!a.ok || !b.ok) throw new Error("data not available");
    const data = clean(await a.json()), hist = await b.json();
    // CoinGecko occasionally lists a token with a placeholder supply (e.g. 1 unit at a seven-figure price); hide those rows
    data.tokens = data.tokens.filter(x => !(x.circulating_supply != null && x.circulating_supply < 100));
    const ser = key => id => { const s = hist[key]?.[id]; return Array.isArray(s) ? s.filter(p => Array.isArray(p) && num(p[0]) != null && num(p[1]) != null) : null; };
    D = { data, hist, mcap: ser("market_cap_30d"), price: ser("price_30d"), byId: Object.fromEntries(data.tokens.map(x => [x.id, x])) };
    const ts = new Date(data.generated_at), stamp = isNaN(ts) ? "–" : ts.toISOString().slice(0, 16).replace("T", " ");
    $$("[data-stamp]").forEach(el => el.textContent = stamp);
    const hs = $("#hud-share"), ht = $("#hud-time");
    if (hs) hs.textContent = (num(data.solana_share_pct) ?? 0).toFixed(1) + "% SOL"; if (ht) ht.textContent = stamp.slice(5);
    const m = location.hash.match(/^#coin=([a-z0-9-]{1,80})$/); if (m && D.byId[m[1]]) open(m[1]);
    return D;
  }

  // ---------- watchlist ----------
  const W = new Set((store.get("dp-watch") || "").split(",").filter(x => /^[a-z0-9-]{1,80}$/.test(x)));
  const watched = id => W.has(id);
  function toggleWatch(id) { W.has(id) ? W.delete(id) : W.add(id); store.set("dp-watch", [...W].join(",")); listeners.forEach(f => f()); }

  // ---------- token detail drawer ----------
  let dChart = null, dMode = "mc", current = null;
  function open(id) {
    const x = D?.byId[id]; if (!x) return; current = id;
    const box = $("#drawer"); box.hidden = false; void box.offsetWidth; box.classList.add("show");   // force reflow so the slide-in transition runs
    document.body.classList.add("lock");
    history.replaceState(null, "", "#coin=" + id);
    renderDrawer(); $("#d-close").focus();
  }
  function close() {
    const box = $("#drawer"); if (!box || box.hidden) return;
    box.classList.remove("show"); document.body.classList.remove("lock"); current = null;
    setTimeout(() => { box.hidden = true; }, REDUCED ? 0 : 280);
    history.replaceState(null, "", location.pathname + location.search);
  }
  function stat(k, v, c = "") { return `<div class="dstat"><span class="mono">${esc(t(k))}</span><b class="${c}">${v}</b></div>`; }
  function renderDrawer() {
    const x = D.byId[current]; if (!x) return;
    const dex = Object.entries(x.dex_liquidity).reduce((m, [k, v]) => (m[dexGroup(k)] = (m[dexGroup(k)] || 0) + v, m), {});
    const dexTot = Object.values(dex).reduce((s, v) => s + v, 0) || 1;
    const colors = { Meteora: "#9945FF", Orca: "#FFD900", Raydium: "#14F195", Pump: "#F87171", PancakeSwap: "#D1884F", "Other DEXs": "#64748B" };
    $("#d-body").innerHTML = `
      <div class="dhead">
        <div class="dwho">${logo(x, 48)}<div><h3>${esc(x.name)}</h3><span class="mono">${esc(x.symbol)} · ${esc(sector(x.sector))} · ${esc(t(x.native ? "d.native" : "d.bridged"))}${x.rank ? " · #" + x.rank : ""}</span></div></div>
        <div class="dprice"><b class="mono">${price(x.price)}</b><span class="mono ${cls(x.change_24h)}">${pct(x.change_24h)} ${esc(t("d.24h"))}</span></div>
      </div>
      ${x.risk ? `<p class="dwarn">${esc(t("d.risk"))}</p>` : ""}
      <div class="dtabs"><button data-m="mc" class="${dMode === "mc" ? "on" : ""}">${esc(t("d.mc"))}</button><button data-m="px" class="${dMode === "px" ? "on" : ""}">${esc(t("d.px"))}</button></div>
      <div class="dchart"><canvas id="d-canvas" role="img" aria-label="30 days"></canvas></div>
      <div class="dgrid">
        ${stat("d.7d", pct(x.change_7d), cls(x.change_7d))}${stat("d.30d", pct(x.change_30d), cls(x.change_30d))}
        ${stat("d.mcap", usd(x.market_cap))}${stat("d.fdv", usd(x.fdv))}
        ${stat("d.vol", usd(x.volume_total_24h))}${stat("d.dexvol", usd(x.volume_24h_usd))}
        ${stat("d.liq", usd(x.liquidity_usd))}${stat("d.cov", x.liq_to_mcap == null ? "–" : (x.liq_to_mcap * 100).toFixed(2) + "%", x.liq_to_mcap != null && x.liq_to_mcap < 0.005 ? "down" : "")}
        ${stat("d.turn", x.turnover == null ? "–" : x.turnover.toFixed(2) + "×")}${stat("d.pools", x.pools ?? "–")}
        ${stat("d.holders", x.holders == null ? "–" : x.holders.toLocaleString("en-US"))}${stat("d.top10", x.top10_pct == null ? "–" : x.top10_pct.toFixed(1) + "%", x.top10_pct >= 50 ? "down" : "")}
        ${stat("d.circ", big(x.circulating_supply))}${stat("d.max", big(x.max_supply))}
        ${stat("d.ath", price(x.ath) + (x.ath_date ? ` <small>${esc(x.ath_date)}</small>` : ""))}${stat("d.athd", pct(x.ath_change_pct), cls(x.ath_change_pct))}
      </div>
      <h4 class="mono">${esc(t("d.dex"))}</h4>
      <div class="dexbar">${Object.entries(dex).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<i data-w="${(v / dexTot * 100).toFixed(1)}" data-c="${esc(colors[k] || "#64748B")}" title="${esc(k)}"></i>`).join("")}</div>
      <ul class="dexleg mono">${Object.entries(dex).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><i data-c="${esc(colors[k] || "#64748B")}"></i>${esc(k)} <b>${usd(v)}</b> <span>${(v / dexTot * 100).toFixed(0)}%</span></li>`).join("") || "<li>–</li>"}</ul>
      <h4 class="mono">${esc(t("d.mint"))}</h4>
      <div class="mint"><code class="mono">${esc(x.mint)}</code><button class="chip" id="d-copy">${esc(t("d.copy"))}</button></div>
      <div class="dactions">
        <button class="btn" id="d-watch">${watched(x.id) ? "★ " + esc(t("d.unwatch")) : "☆ " + esc(t("d.watch"))}</button>
        <button class="btn ghost-btn" id="d-share">${esc(t("d.share"))}</button>
        <a class="btn ghost-btn" href="coin.html?id=${encodeURIComponent(x.id)}">${esc(t("c.full"))} →</a>
      </div>
      <p class="dlinks mono">${esc(t("d.links"))}:
        <a href="https://www.coingecko.com/en/coins/${encodeURIComponent(x.id)}" target="_blank" rel="noopener noreferrer">CoinGecko</a> ·
        <a href="https://solscan.io/token/${encodeURIComponent(x.mint)}" target="_blank" rel="noopener noreferrer">Solscan</a> ·
        <a href="https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(x.mint)}" target="_blank" rel="noopener noreferrer">GeckoTerminal</a></p>`;
    $$("#d-body [data-w]").forEach(el => el.style.width = el.dataset.w + "%");
    $$("#d-body [data-c]").forEach(el => el.style.background = el.dataset.c);
    $$("#d-body .dtabs button").forEach(b => b.onclick = () => { dMode = b.dataset.m; renderDrawer(); });
    $("#d-copy").onclick = () => copy(x.mint, $("#d-copy"));
    $("#d-watch").onclick = () => { toggleWatch(x.id); renderDrawer(); };
    $("#d-share").onclick = () => copy(location.origin + location.pathname + "#coin=" + x.id, $("#d-share"));
    drawDrawerChart(x);
  }
  function drawDrawerChart(x) {
    if (dChart) { dChart.destroy(); dChart = null; }
    const s = dMode === "mc" ? D.mcap(x.id) : D.price(x.id), cv = $("#d-canvas");
    if (!window.Chart || !s || s.length < 2) { cv.parentElement.innerHTML = `<p class="muted mono small">30-day history is kept for native tokens over $250K.</p>`; return; }
    const up = s[s.length - 1][1] >= s[0][1], col = up ? "#14F195" : "#F87171", ctx = cv.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 220); g.addColorStop(0, up ? "rgba(20,241,149,.28)" : "rgba(248,113,113,.25)"); g.addColorStop(1, "rgba(0,0,0,0)");
    const f = dMode === "mc" ? usd : price;
    dChart = new Chart(ctx, { type: "line", data: { datasets: [{ data: s.map(([a, b]) => ({ x: a, y: b })), borderColor: col, backgroundColor: g, fill: true, borderWidth: 2, pointRadius: 0, tension: .25 }] },
      options: { responsive: true, maintainAspectRatio: false, animation: REDUCED ? false : { duration: 500 }, interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => new Date(i[0].parsed.x).toISOString().slice(0, 10), label: c => " " + f(c.parsed.y) } } },
        scales: { x: { type: "linear", grid: { display: false }, ticks: { color: css("--muted"), maxTicksLimit: 6, callback: v => new Date(v).toISOString().slice(5, 10) } },
                  y: { grid: { color: css("--line") }, ticks: { color: css("--muted"), maxTicksLimit: 5, callback: f } } } } });
  }
  function copy(text, btn) {
    const done = () => { const o = btn.textContent; btn.textContent = t("d.copied"); setTimeout(() => btn.textContent = o, 1400); };
    (navigator.clipboard?.writeText(text) || Promise.reject()).then(done).catch(() => { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch {} ta.remove(); });
  }

  // ---------- search palette (Ctrl/Cmd + K) ----------
  function openSearch() {
    const p = $("#palette"); if (!p || !D) return; p.hidden = false; document.body.classList.add("lock");
    const inp = $("#pal-input"); inp.value = ""; renderSearch(""); inp.focus();
  }
  function closeSearch() { const p = $("#palette"); if (p && !p.hidden) { p.hidden = true; document.body.classList.remove("lock"); } }
  let palIdx = 0;
  function renderSearch(q) {
    q = q.trim().toLowerCase().slice(0, 40);
    const res = D.data.tokens.filter(x => !q || x.name.toLowerCase().includes(q) || x.symbol.toLowerCase().includes(q) || x.id.includes(q)).slice(0, 8);
    palIdx = Math.min(palIdx, Math.max(0, res.length - 1));
    $("#pal-list").innerHTML = res.map((x, i) => `<li><button data-id="${esc(x.id)}" class="${i === palIdx ? "on" : ""}">${logo(x, 22)}<span>${esc(x.name)} <em class="mono">${esc(x.symbol)}</em></span><span class="mono">${usd(x.market_cap)}</span><span class="mono ${cls(x.change_7d)}">${pct(x.change_7d)}</span></button></li>`).join("") || `<li class="muted mono small">–</li>`;
    $$("#pal-list button").forEach(b => b.onclick = () => { closeSearch(); open(b.dataset.id); });
  }

  // ---------- chrome: nav, controls, HUD, reveal ----------
  const onScroll = [];
  function chrome() {
    const page = document.body.dataset.page;
    $$(".tabs a").forEach(a => a.classList.toggle("on", a.dataset.page === (page === "coin" ? "tokens" : page)));
    const sel = $("#lang-sel");
    if (sel) { sel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
      sel.onchange = () => { if (!Object.hasOwn(LANGS, sel.value)) return; LANG = sel.value; store.set("dp-lang", LANG); applyLang(); if (current) renderDrawer(); }; }
    const bt = $("#b-theme"); if (bt) bt.onclick = () => { THEME = THEME === "dark" ? "light" : "dark"; store.set("dp-theme", THEME); applyTheme(); if (current) renderDrawer(); };
    const bs = $("#b-search"); if (bs) bs.onclick = openSearch;
    $("#d-close")?.addEventListener("click", close);
    $("#drawer")?.addEventListener("click", e => { if (e.target.id === "drawer") close(); });
    $("#palette")?.addEventListener("click", e => { if (e.target.id === "palette") closeSearch(); });
    $("#pal-input")?.addEventListener("input", e => { palIdx = 0; renderSearch(e.target.value); });
    addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
      else if (e.key === "Escape") { closeSearch(); close(); }
      else if (!$("#palette")?.hidden && ["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {
        const items = $$("#pal-list button"); if (!items.length) return;
        if (e.key === "Enter") { items[palIdx]?.click(); return; }
        e.preventDefault(); palIdx = (palIdx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items.forEach((b, i) => b.classList.toggle("on", i === palIdx));
      }
    });
    document.addEventListener("click", e => { const el = e.target.closest("[data-coin]"); if (el && !e.target.closest("[data-star]")) { e.preventDefault(); open(el.dataset.coin); } });
    document.addEventListener("click", e => { const s = e.target.closest("[data-star]"); if (s) { e.preventDefault(); e.stopPropagation(); toggleWatch(s.dataset.star); } });
    document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-coin]:not(a):not(button)")) { e.preventDefault(); open(e.target.dataset.coin); } });
    const top = $("#b-top"); if (top) top.onclick = () => scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
    const secs = $$("[data-label]"), right = $("#hud-right");
    if (right) right.innerHTML = secs.map(s => `<a href="#${esc(s.id)}" data-id="${esc(s.id)}"><span data-i18n="${esc(s.dataset.label)}">${esc(t(s.dataset.label))}</span><i></i></a>`).join("");
    const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$("#hud-right a").forEach(a => a.classList.toggle("on", a.dataset.id === e.target.id)); }), { rootMargin: "-45% 0px -50% 0px" });
    secs.forEach(s => spy.observe(s));
    // rAF for smoothness, with a timer fallback so a throttled frame can never freeze scroll effects
    let ticking = false;
    const run = () => {
      if (!ticking) return; ticking = false;
      const h = document.documentElement, p = h.scrollTop / Math.max(1, h.scrollHeight - innerHeight);
      const bar = $("#hud-prog"); if (bar) bar.style.height = (p * 100).toFixed(1) + "%";
      if (top) top.classList.toggle("show", h.scrollTop > innerHeight);
      onScroll.forEach(f => { try { f(); } catch (err) { console.warn(err); } });
    };
    addEventListener("scroll", () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(run); setTimeout(run, 50);
    }, { passive: true });    applyLang();
  }
  function reveal(root = document) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      e.target.querySelectorAll?.("[data-count]").forEach(countUp);
      if (e.target.matches(".stagger")) [...e.target.children].forEach((c, i) => { c.style.transitionDelay = (REDUCED ? 0 : Math.min(i, 12) * 80) + "ms"; });
      io.unobserve(e.target);
    }), { threshold: .08 });
    root.querySelectorAll(".reveal:not(.in), .stagger:not(.in)").forEach(el => io.observe(el));
  }
  function countUp(el) {
    const v = +el.dataset.v || 0, f = el.dataset.fmt === "pct" ? x => x.toFixed(1) + "%" : el.dataset.fmt === "int" ? x => Math.round(x).toLocaleString("en-US") : usd;
    if (REDUCED) { el.textContent = f(v); return; }
    const t0 = performance.now(), dur = 1300;
    const step = now => { const p = Math.min(1, (now - t0) / dur); el.textContent = f(v * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function spark(canvas, pts) {
    if (!canvas || !pts || pts.length < 2) return;
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth || 120, h = canvas.clientHeight || 36;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const c = canvas.getContext("2d"); c.scale(dpr, dpr);
    const ys = pts.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1, up = ys[ys.length - 1] >= ys[0];
    const X = i => i / (pts.length - 1) * (w - 2) + 1, Y = v => h - 3 - (v - lo) / span * (h - 6);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, up ? "rgba(20,241,149,.25)" : "rgba(248,113,113,.22)"); g.addColorStop(1, "rgba(0,0,0,0)");
    c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(i), Y(p[1])) : c.moveTo(X(i), Y(p[1])));
    c.lineWidth = 1.6; c.strokeStyle = up ? "#14F195" : "#F87171"; c.stroke();
    c.lineTo(X(pts.length - 1), h); c.lineTo(X(0), h); c.closePath(); c.fillStyle = g; c.fill();
  }
  function fail(e) { const box = $("#fail"); if (box) { box.hidden = false; box.textContent = "Data failed to load: " + e.message; } }
  document.addEventListener("DOMContentLoaded", () => { chrome(); reveal(); });
  return { $, $$, esc, num, usd, price, pct, big, cls, imgOk, logo, dexGroup, sector, SECTOR_INFO, ADDR_RE, REDUCED, css,
    t, lang: () => LANG, theme: () => THEME, on: f => listeners.push(f), load, reveal, countUp, spark, onScroll, fail, open, watched, toggleWatch, copy, get D() { return D; } };
})();
