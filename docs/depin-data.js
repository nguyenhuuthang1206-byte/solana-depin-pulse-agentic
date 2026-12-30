// Shared read-only query helpers for Solana DePIN Pulse's daily dataset.
// Works both in the browser (page and action bridge) and in Node tests.

const DATA_URL = new URL("./data/latest.json", import.meta.url);
const HISTORY_URL = new URL("./data/history.json", import.meta.url);
let cachedData = null;
let cachedHistory = null;

/**
 * Load the daily snapshot JSON once and cache it for this tab/process.
 *
 * :return: Parsed snapshot object from docs/data/latest.json.
 */
export async function loadSnapshot() {
  if (cachedData) {
    return cachedData;
  }
  if (DATA_URL.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    cachedData = JSON.parse(await readFile(DATA_URL, "utf8"));
    return cachedData;
  }
  const res = await fetch(DATA_URL.href);
  if (!res.ok) {
    throw new Error(`Could not load market snapshot (${res.status}).`);
  }
  cachedData = await res.json();
  return cachedData;
}

/**
 * Load the daily history JSON once and cache it for this tab/process.
 *
 * :return: Parsed history object from docs/data/history.json.
 */
export async function loadHistory() {
  if (cachedHistory) {
    return cachedHistory;
  }
  if (HISTORY_URL.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    cachedHistory = JSON.parse(await readFile(HISTORY_URL, "utf8"));
    return cachedHistory;
  }
  const res = await fetch(HISTORY_URL.href);
  if (!res.ok) {
    throw new Error(`Could not load market history (${res.status}).`);
  }
  cachedHistory = await res.json();
  return cachedHistory;
}

/**
 * Allow tests to clear the cached snapshot and history.
 */
export function resetSnapshotCache() {
  cachedData = null;
  cachedHistory = null;
}

function round(num, digits = 4) {
  if (typeof num !== "number" || !Number.isFinite(num)) {
    return null;
  }
  const factor = 10 ** digits;
  return Math.round(num * factor) / factor;
}

function compactToken(t) {
  return {
    id: t.id,
    symbol: t.symbol,
    name: t.name,
    sector: t.sector,
    native: Boolean(t.native),
    price_usd: round(t.price, 6),
    market_cap_usd: round(t.market_cap, 2),
    change_24h_pct: round(t.change_24h, 2),
    change_7d_pct: round(t.change_7d, 2),
    change_30d_pct: round(t.change_30d, 2),
    solana_liquidity_usd: round(t.liquidity_usd, 2),
    solana_volume_24h_usd: round(t.volume_24h_usd, 2),
    liq_to_mcap_ratio: round(t.liq_to_mcap, 5),
    liq_to_mcap_pct: typeof t.liq_to_mcap === "number" ? round(t.liq_to_mcap * 100, 3) : null,
    top_dex: t.top_dex || null,
    top_dex_share_pct: typeof t.top_dex_share === "number" ? round(t.top_dex_share * 100, 2) : null,
    holders: typeof t.holders === "number" ? t.holders : null,
    top10_pct: round(t.top10_pct, 2),
    page_url: `coin.html?id=${encodeURIComponent(t.id)}`,
  };
}

function findTokenMatch(tokens, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return null;
  }
  return (
    tokens.find((t) => t.id.toLowerCase() === q)
    || tokens.find((t) => (t.symbol || "").toLowerCase() === q)
    || tokens.find((t) => (t.name || "").toLowerCase() === q)
    || tokens.find((t) => (t.mint || "").toLowerCase() === q)
    || tokens.find((t) => (t.name || "").toLowerCase().includes(q) || (t.symbol || "").toLowerCase().includes(q))
    || null
  );
}

/**
 * Return headline DePIN market totals, Solana share, weekly notes and sector breakdown.
 */
export async function getMarketOverview() {
  const d = await loadSnapshot();
  const tokens = Array.isArray(d.tokens) ? d.tokens : [];
  const sectorMap = new Map();

  for (const t of tokens) {
    const key = t.sector || "Other";
    if (!sectorMap.has(key)) {
      sectorMap.set(key, {
        sector: key,
        token_count: 0,
        native_count: 0,
        market_cap_usd: 0,
        solana_liquidity_usd: 0,
        weighted_7d_num: 0,
        weighted_7d_den: 0,
      });
    }
    const s = sectorMap.get(key);
    s.token_count += 1;
    if (t.native) {
      s.native_count += 1;
    }
    const mcap = typeof t.market_cap === "number" ? t.market_cap : 0;
    const liq = typeof t.liquidity_usd === "number" ? t.liquidity_usd : 0;
    s.market_cap_usd += mcap;
    s.solana_liquidity_usd += liq;
    if (typeof t.change_7d === "number" && mcap > 0) {
      s.weighted_7d_num += t.change_7d * mcap;
      s.weighted_7d_den += mcap;
    }
  }

  const sectors = [...sectorMap.values()]
    .map((s) => ({
      sector: s.sector,
      token_count: s.token_count,
      native_count: s.native_count,
      market_cap_usd: round(s.market_cap_usd, 2),
      solana_liquidity_usd: round(s.solana_liquidity_usd, 2),
      weighted_change_7d_pct: s.weighted_7d_den > 0 ? round(s.weighted_7d_num / s.weighted_7d_den, 2) : null,
    }))
    .sort((a, b) => (b.market_cap_usd || 0) - (a.market_cap_usd || 0));

  return {
    ok: true,
    generated_at: d.generated_at,
    source: d.source,
    depin_total_market_cap_usd: d.depin_total_market_cap,
    depin_coin_count: d.depin_coin_count,
    solana_depin_market_cap_usd: d.solana_depin_market_cap,
    solana_share_pct: round(d.solana_share_pct, 2),
    bridged_on_solana_market_cap_usd: d.bridged_on_solana_market_cap,
    native_count: d.native_count,
    bridged_count: d.bridged_count,
    solana_liquidity_usd: round(d.solana_liquidity_usd, 2),
    weekly_notes: Array.isArray(d.note) ? d.note : [],
    sectors,
  };
}

const SORT_FIELDS = {
  market_cap: "market_cap",
  liquidity_usd: "liquidity_usd",
  liq_to_mcap: "liq_to_mcap",
  top10_pct: "top10_pct",
  change_7d: "change_7d",
  change_30d: "change_30d",
  volume_24h_usd: "volume_24h_usd",
};

/**
 * Filter and rank Solana DePIN tokens from the daily snapshot.
 */
export async function findTokens(args = {}) {
  const d = await loadSnapshot();
  let list = Array.isArray(d.tokens) ? d.tokens.slice() : [];

  const nativeOnly = args.native_only !== undefined ? Boolean(args.native_only) : true;
  if (nativeOnly) {
    list = list.filter((t) => Boolean(t.native));
  }

  if (typeof args.sector === "string" && args.sector.trim()) {
    const sec = args.sector.trim().toLowerCase();
    list = list.filter((t) => (t.sector || "").toLowerCase().includes(sec));
  }

  if (typeof args.min_market_cap === "number") {
    list = list.filter((t) => typeof t.market_cap === "number" && t.market_cap >= args.min_market_cap);
  }

  if (typeof args.max_liq_to_mcap === "number") {
    list = list.filter((t) => typeof t.liq_to_mcap === "number" && t.liq_to_mcap <= args.max_liq_to_mcap);
  }

  if (typeof args.min_top10_pct === "number") {
    list = list.filter((t) => typeof t.top10_pct === "number" && t.top10_pct >= args.min_top10_pct);
  }

  const sortKey = SORT_FIELDS[args.sort_by || "market_cap"];
  if (!sortKey) {
    return {
      ok: false,
      reason: `Unsupported sort_by "${args.sort_by}". Use one of: ${Object.keys(SORT_FIELDS).join(", ")}.`,
    };
  }

  const order = args.order === "asc" ? "asc" : "desc";
  list = list.filter((t) => typeof t[sortKey] === "number" && Number.isFinite(t[sortKey]));
  list.sort((a, b) => (order === "asc" ? a[sortKey] - b[sortKey] : b[sortKey] - a[sortKey]));

  const limit = Number.isInteger(args.limit) ? Math.min(Math.max(args.limit, 1), 25) : 10;
  const totalMatched = list.length;

  return {
    ok: true,
    generated_at: d.generated_at,
    filters: {
      native_only: nativeOnly,
      sector: args.sector || null,
      min_market_cap: args.min_market_cap ?? null,
      max_liq_to_mcap: args.max_liq_to_mcap ?? null,
      min_top10_pct: args.min_top10_pct ?? null,
      sort_by: args.sort_by || "market_cap",
      order,
      limit,
    },
    total_matched: totalMatched,
    tokens: list.slice(0, limit).map(compactToken),
  };
}

/**
 * Return full profile for one token by id, symbol, name or Solana mint address.
 */
export async function getTokenProfile(args = {}) {
  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (!query) {
    return { ok: false, reason: "Provide a token name, symbol, CoinGecko id or Solana mint address." };
  }
  const d = await loadSnapshot();
  const tokens = Array.isArray(d.tokens) ? d.tokens : [];
  const match = findTokenMatch(tokens, query);
  if (!match) {
    return {
      ok: false,
      reason: `No token matching "${query}" was found in the Solana DePIN Pulse dataset.`,
    };
  }
  return {
    ok: true,
    generated_at: d.generated_at,
    token: {
      ...compactToken(match),
      mint: match.mint || null,
      fdv_usd: round(match.fdv, 2),
      volume_total_24h_usd: round(match.volume_total_24h, 2),
      circulating_supply: round(match.circulating_supply, 2),
      total_supply: round(match.total_supply, 2),
      max_supply: round(match.max_supply, 2),
      ath_usd: round(match.ath, 6),
      ath_change_pct: round(match.ath_change_pct, 2),
      ath_date: match.ath_date || null,
      coingecko_rank: match.rank ?? null,
      pools: match.pools ?? null,
      dex_liquidity: match.dex_liquidity || {},
    },
  };
}

/**
 * Compare 2 to 5 tokens side by side on market cap, liquidity, concentration and 7d/30d moves.
 */
export async function compareTokens(args = {}) {
  const queries = Array.isArray(args.tokens) ? args.tokens : [];
  if (queries.length < 2 || queries.length > 5) {
    return { ok: false, reason: "Provide between 2 and 5 token names, symbols or ids to compare." };
  }
  const d = await loadSnapshot();
  const tokens = Array.isArray(d.tokens) ? d.tokens : [];
  const found = [];
  const seen = new Set();
  const notFound = [];

  for (const q of queries) {
    const match = findTokenMatch(tokens, q);
    if (!match) {
      notFound.push(String(q));
      continue;
    }
    if (!seen.has(match.id)) {
      seen.add(match.id);
      found.push(compactToken(match));
    }
  }

  if (found.length < 2) {
    return {
      ok: false,
      reason: `Need at least 2 distinct tokens from the dataset to compare. Not found: ${notFound.join(", ") || "none"}.`,
    };
  }

  return {
    ok: true,
    generated_at: d.generated_at,
    compared: found,
    not_found: notFound,
  };
}

/**
 * Estimate constant-product AMM exit price impact and concentration risk for a USD trade size.
 */
export async function estimateExitSlippage(args = {}) {
  const query = typeof args.query === "string" ? args.query.trim() : "";
  const tradeSize = Number(args.trade_size_usd);
  if (!query) {
    return { ok: false, reason: "Provide a token name, symbol, CoinGecko id or Solana mint address." };
  }
  if (!Number.isFinite(tradeSize) || tradeSize <= 0 || tradeSize > 100_000_000) {
    return { ok: false, reason: "Provide a positive trade_size_usd between 1 and 100,000,000." };
  }
  const d = await loadSnapshot();
  const tokens = Array.isArray(d.tokens) ? d.tokens : [];
  const match = findTokenMatch(tokens, query);
  if (!match) {
    return { ok: false, reason: `No token matching "${query}" was found in the Solana DePIN Pulse dataset.` };
  }
  const totalLiq = typeof match.liquidity_usd === "number" && match.liquidity_usd > 0 ? match.liquidity_usd : 0;
  if (totalLiq <= 0) {
    return {
      ok: false,
      reason: `${match.name} (${match.symbol}) has no tracked Solana DEX liquidity in the current daily snapshot.`,
    };
  }

  const dexMap = match.dex_liquidity && typeof match.dex_liquidity === "object" ? match.dex_liquidity : {};
  const topDexName = match.top_dex || Object.keys(dexMap)[0] || null;
  const topDexLiq = topDexName && typeof dexMap[topDexName] === "number" && dexMap[topDexName] > 0
    ? dexMap[topDexName]
    : (typeof match.top_dex_share === "number" ? totalLiq * match.top_dex_share : totalLiq);

  // Constant-product AMM approximation: half of TVL is quote-side depth, so impact ~ dx / (TVL + dx)
  const impactAllDexPct = (tradeSize / (totalLiq + tradeSize)) * 100;
  const impactTopDexPct = (tradeSize / (topDexLiq + tradeSize)) * 100;
  const liqToTradeRatio = totalLiq / tradeSize;

  const top10 = typeof match.top10_pct === "number" ? match.top10_pct : null;
  let concentrationRisk = "UNKNOWN";
  if (top10 !== null) {
    concentrationRisk = top10 >= 75 ? "EXTREME" : top10 >= 55 ? "HIGH" : top10 >= 35 ? "MODERATE" : "LOW";
  }

  let exitRiskGrade = "LOW";
  if (impactAllDexPct >= 10 || liqToTradeRatio < 5) {
    exitRiskGrade = "CRITICAL";
  } else if (impactAllDexPct >= 3 || (top10 !== null && top10 >= 70)) {
    exitRiskGrade = "HIGH";
  } else if (impactAllDexPct >= 1 || (top10 !== null && top10 >= 50)) {
    exitRiskGrade = "MODERATE";
  }

  return {
    ok: true,
    generated_at: d.generated_at,
    token: compactToken(match),
    trade_size_usd: round(tradeSize, 2),
    total_solana_dex_liquidity_usd: round(totalLiq, 2),
    top_dex: topDexName,
    top_dex_liquidity_usd: round(topDexLiq, 2),
    est_impact_all_dex_pct: round(impactAllDexPct, 3),
    est_impact_top_dex_pct: round(impactTopDexPct, 3),
    liquidity_to_trade_ratio: round(liqToTradeRatio, 2),
    concentration_risk: concentrationRisk,
    exit_risk_grade: exitRiskGrade,
    methodology: "Constant-product AMM approximation from daily snapshot Solana DEX TVL (dx / (TVL + dx)); informational only, not a live execution quote.",
  };
}

/**
 * Return multi-day Solana DePIN market history and period deltas from docs/data/history.json.
 */
export async function getMarketHistory(args = {}) {
  const rawDays = args.days !== undefined ? Number(args.days) : 14;
  if (!Number.isFinite(rawDays) || rawDays < 2 || rawDays > 90) {
    return { ok: false, reason: "Provide days between 2 and 90." };
  }
  const days = Math.floor(rawDays);
  const h = await loadHistory();
  const all = Array.isArray(h.snapshots) ? h.snapshots : [];
  if (all.length === 0) {
    return { ok: false, reason: "Market history is currently empty." };
  }
  const slice = all.slice(-days);
  const first = slice[0];
  const last = slice[slice.length - 1];
  const depinChgPct = first.depin_mcap > 0 ? ((last.depin_mcap - first.depin_mcap) / first.depin_mcap) * 100 : null;
  const solChgPct = first.solana_depin_mcap > 0 ? ((last.solana_depin_mcap - first.solana_depin_mcap) / first.solana_depin_mcap) * 100 : null;
  const shareDeltaPp = (typeof last.solana_share === "number" && typeof first.solana_share === "number")
    ? last.solana_share - first.solana_share
    : null;
  const shares = slice.map((s) => s.solana_share).filter((v) => typeof v === "number" && Number.isFinite(v));

  return {
    ok: true,
    start_date: first.date,
    end_date: last.date,
    days_returned: slice.length,
    total_available_days: all.length,
    depin_mcap_change_pct: round(depinChgPct, 2),
    solana_depin_mcap_change_pct: round(solChgPct, 2),
    solana_share_change_pp: round(shareDeltaPp, 3),
    min_solana_share_pct: shares.length ? round(Math.min(...shares), 3) : null,
    max_solana_share_pct: shares.length ? round(Math.max(...shares), 3) : null,
    snapshots: slice.map((s) => ({
      date: s.date,
      depin_mcap_usd: round(s.depin_mcap, 2),
      solana_depin_mcap_usd: round(s.solana_depin_mcap, 2),
      solana_share_pct: round(s.solana_share, 3),
    })),
  };
}
