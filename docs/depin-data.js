// Shared read-only query helpers for Solana DePIN Pulse's daily dataset.
// Works both in the browser (page and action bridge) and in Node tests.

const DATA_URL = new URL("./data/latest.json", import.meta.url);
let cachedData = null;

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
 * Allow tests to clear the cached snapshot.
 */
export function resetSnapshotCache() {
  cachedData = null;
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
