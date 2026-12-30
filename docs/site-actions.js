// Registers Solana DePIN Pulse's read-only analytics operations with the browser runtime.
// agent-manifest.json loads this module through "actions.module". Only names listed in
// "actions.agentTools" are exposed to the agent as website_<name>.
import {
  getMarketOverview,
  findTokens,
  getTokenProfile,
  compareTokens,
  estimateExitSlippage,
  getMarketHistory,
} from "./depin-data.js";

/**
 * Shared action definitions used by both the page (site-actions.js) and the
 * cross-origin action bridge (bridge/bridge-actions.js).
 */
export function buildActionDefinitions(extra = {}) {
  return [
    {
      name: "get_market_overview",
      description: "Read the daily Solana DePIN market summary: total DePIN market cap, Solana-native share, bridged market cap, total Solana DEX liquidity, weekly editorial notes and per-sector breakdown. Call before answering market-wide or sector questions.",
      effect: "read",
      ...extra,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => getMarketOverview(),
    },
    {
      name: "find_tokens",
      description: "Filter and rank Solana DePIN tokens by sector, Solana-native status, minimum market cap, maximum DEX liquidity-to-market-cap ratio (e.g. 0.005 for under 0.5%), or minimum top-10 holder concentration, sorted ascending or descending.",
      effect: "read",
      ...extra,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sector: {
            type: "string",
            description: "Optional sector name substring, e.g. Compute, Wireless, Bandwidth & Data, Mapping, Storage, Sensors, AI.",
          },
          native_only: {
            type: "boolean",
            description: "When true (default), return only Solana-native DePIN tokens. Set false to include bridged tokens.",
          },
          min_market_cap: {
            type: "number",
            minimum: 0,
            description: "Minimum market capitalization in USD.",
          },
          max_liq_to_mcap: {
            type: "number",
            minimum: 0,
            maximum: 1,
            description: "Maximum Solana DEX liquidity to market cap ratio as a decimal (0.005 = 0.5%).",
          },
          min_top10_pct: {
            type: "number",
            minimum: 0,
            maximum: 100,
            description: "Minimum percentage of supply held by the top 10 Solana wallets (0 to 100).",
          },
          sort_by: {
            type: "string",
            enum: ["market_cap", "liquidity_usd", "liq_to_mcap", "top10_pct", "change_7d", "change_30d", "volume_24h_usd"],
            description: "Metric to sort by. Defaults to market_cap.",
          },
          order: {
            type: "string",
            enum: ["asc", "desc"],
            description: "Sort order. Defaults to desc.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 25,
            description: "Maximum number of tokens to return (1 to 25). Defaults to 10.",
          },
        },
      },
      execute: (args) => findTokens(args),
    },
    {
      name: "get_token_profile",
      description: "Read the detailed profile for one Solana DePIN token by name, symbol, CoinGecko id or Solana mint address: price, market cap, FDV, 24h/7d/30d change, ATH, Solana DEX liquidity by venue, holder count and top-10 concentration.",
      effect: "read",
      ...extra,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            description: "Token name, symbol, CoinGecko id or Solana mint address (e.g. RENDER, Grass, helium, rndriz...).",
          },
        },
      },
      execute: (args) => getTokenProfile(args),
    },
    {
      name: "compare_tokens",
      description: "Compare 2 to 5 Solana DePIN tokens side by side on price, market cap, 7d/30d return, Solana DEX liquidity, liquidity-to-market-cap ratio, top DEX venue, holder count and top-10 wallet concentration.",
      effect: "read",
      ...extra,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["tokens"],
        properties: {
          tokens: {
            type: "array",
            minItems: 2,
            maxItems: 5,
            items: { type: "string", minLength: 1 },
            description: "List of 2 to 5 token names, symbols or ids to compare.",
          },
        },
      },
      execute: (args) => compareTokens(args),
    },
    {
      name: "estimate_exit_slippage",
      description: "Estimate constant-product AMM price impact and top-10 wallet concentration risk for exiting a given USD trade size in a Solana DePIN token using its daily DEX liquidity.",
      effect: "read",
      ...extra,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query", "trade_size_usd"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            description: "Token name, symbol, CoinGecko id or Solana mint address (e.g. GRASS, RENDER, HNT).",
          },
          trade_size_usd: {
            type: "number",
            minimum: 1,
            maximum: 100000000,
            description: "Hypothetical exit trade size in USD (e.g. 50000 for $50k).",
          },
        },
      },
      execute: (args) => estimateExitSlippage(args),
    },
    {
      name: "get_market_history",
      description: "Read multi-day Solana DePIN market history (2 to 90 days): daily total DePIN market cap, Solana-native DePIN market cap, Solana share %, and period deltas.",
      effect: "read",
      ...extra,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          days: {
            type: "integer",
            minimum: 2,
            maximum: 90,
            description: "Number of recent daily snapshots to return (2 to 90). Defaults to 14.",
          },
        },
      },
      execute: (args) => getMarketHistory(args),
    },
  ];
}

export function registerActions(actions) {
  for (const def of buildActionDefinitions()) {
    actions.register(def);
  }
}
