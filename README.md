# Solana DePIN Pulse — open agentic website

**Live:** https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse-agentic/ ·
**Agent manifest:** [`agent-manifest.json`](https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse-agentic/agent-manifest.json) ·
**Bridge:** [`bridge/action-bridge.html`](https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse-agentic/bridge/action-bridge.html)

Solana DePIN Pulse is a daily dashboard that answers a question market-cap tables hide: how much of the DePIN
market really lives on Solana, how much of it could actually be sold onchain, and who holds it. This repository
turns that dashboard into an **open agentic website** following the
[Worldwide Agentic Web MVP specification](https://github.com/cognizant-ai-labs/agentic-web):

- people can still read every page as before, with no key and no assistant;
- or ask the built-in analyst in plain language ("which native tokens have the thinnest DEX liquidity above $10M?"),
  using **their own** LLM provider and key, which never leaves their browser except to that provider;
- and **other agent websites** can call all **six** read-only market & exit-risk tools across origins through the action bridge;
- plus a **Zero-Key Live Tool Inspector** right in the assistant section lets visitors and judges run the real browser tools directly against today's snapshot without configuring an API key.

![Assistant section](docs/img/assistant.png)

## Why it is useful
DePIN token lists usually stop at price and market cap. Pulse adds the numbers that decide whether a position can
be exited: Solana DEX liquidity by venue, liquidity as a share of market cap (coverage), and how much of the supply
sits in ten wallets. An agent that can query those numbers is useful to analysts, to treasury and research agents on
other sites, and to anyone screening tokens before they buy — without the site paying for a single LLM call.

## Agent network
| Item | Value |
|---|---|
| Network | `solana_depin_pulse` (`docs/solana_depin_pulse.hocon` → `docs/solana_depin_pulse.network.json`) |
| Front agent | `depin_pulse_analyst` — coordinates queries, delegates exit-risk audits to `exit_liquidity_auditor` and multi-day trend/comparison analysis to `market_trend_analyst`, quotes numbers with snapshot timestamps, and declines trading or price prediction |
| Specialist sub-agents | `exit_liquidity_auditor` (AMM exit slippage, thin DEX liquidity, top-10 whale concentration) · `market_trend_analyst` (daily share, 14–90d history trends, sector rotation, token comparisons) |
| Runtime | the specification's browser runtime in `docs/runtime/`, unmodified |
| LLM | bring your own key: Otari, OpenRouter, any OpenAI-compatible endpoint, or a local model |

### Website tools (all read-only)
| Tool | Returns |
|---|---|
| `website_get_market_overview` | DePIN total, Solana-native share, bridged market cap, Solana DEX liquidity, weekly note, sector breakdown |
| `website_find_tokens` | tokens filtered and ranked by sector, native status, minimum market cap, maximum liquidity-to-market-cap, top-10 concentration |
| `website_get_token_profile` | one token: price, market cap, FDV, 24h/7d/30d, ATH, DEX liquidity by venue, holders, top-10 share, mint |
| `website_compare_tokens` | 2–5 tokens side by side |
| `website_estimate_exit_slippage` | constant-product AMM price impact for a USD exit size (all Solana DEXes & top venue), liquidity-to-trade ratio, top-10 concentration risk tier, and exit risk grade |
| `website_get_market_history` | 2–90 days of daily DePIN market cap, Solana-native share %, period delta, and min/max range |

All six tools are shared with any origin through `docs/bridge/bridge-actions.js` (`callerOrigins: ["*"]`),
because every figure they return is already public on the dashboard. Nothing on the site can sign, trade or write.

### Call it from another agentic site
`check_partner.mjs` confirms the network can be called from any origin. To use it from your own site:

In `agent-manifest.json`:

```json
"allowed_peers": ["https://nguyenhuuthang1206-byte.github.io"]
```

In your network's `.hocon`, as a tool of the calling agent, with a readable label:

```hocon
tools: ["https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse-agentic/solana_depin_pulse"]
link_labels: {
  "https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse-agentic/solana_depin_pulse": "Solana DePIN Pulse Assistant"
}
```

Your model then sees the tool `solana_depin_pulse_agentic_solana_depin_pulse`. It runs in your visitor's browser, on
your visitor's key, and only the four read-only tools above are exposed.

## Try these questions
- What share of total DePIN market cap is Solana-native today, and which sector held up best over 7 days?
- Find the 5 Solana-native DePIN tokens with the thinnest DEX liquidity relative to market cap (above $10M market cap).
- Show me the full liquidity and holder concentration profile for Grass.
- Compare Render, Helium, and io.net on market cap, Solana DEX liquidity, and top-10 holder concentration.
- Can you swap 10 SOL into RENDER or predict next week's price? *(it declines: the tools are read-only)*

## Data
`docs/data/latest.json` and `history.json` are the dashboard's daily snapshot (CoinGecko market data plus onchain
DEX liquidity and holder data, assembled by the dashboard's own pipeline). A GitHub Action
(`.github/workflows/daily-data.yml`) mirrors the published snapshot every day at 01:40 UTC, rejects it if it fails
sanity checks (`scripts/sync_snapshot.py`), re-runs the tool tests against the new data, and only then commits.
No API key is stored in this repository.

## Run and verify locally
Requires Node.js 22+ and a checkout of the specification repository (`<agentic-web>` below).

```bash
# integration tests: real runtime + real daily snapshot + scripted model
node --test "docs/tests/*.test.mjs"

# conformance: generated network and discovery files are valid and up to date
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs docs/solana_depin_pulse.hocon --manifest docs/agent-manifest.json --check

# serve with CORS headers to test the cross-origin bridge
node <agentic-web>/skills/agentify-website/scripts/serve_site.mjs docs --port 8080
```

To try the assistant without a hosted key, run a local model (for example Ollama) and in **AI model settings →
Advanced** set the router to `http://localhost:11434/v1` and the model name; the page allows `localhost` connections
in its content security policy.

## Published discovery files
`agent-manifest.json` · `solana_depin_pulse.network.json` · `agent-mcp.json` · `.well-known/nsdeploy.json` ·
`.well-known/nsdeploy-agent.json` · `bridge/action-bridge.html` · `bridge/agent-manifest.json`
(GitHub Pages serves them with `Access-Control-Allow-Origin: *`).

## What changed from the original dashboard
The dashboard ([solana-depin-pulse](https://github.com/nguyenhuuthang1206-byte/solana-depin-pulse)) was a static
site. This version adds the agent network, the four website tools, the cross-origin bridge, the assistant section
with its consent and settings UI themed to the site, integration tests, and the no-key daily data mirror.

## License
Site code: MIT (see `LICENSE`). `docs/runtime/` is the specification's runtime, Apache-2.0 (`docs/runtime/LICENSE.txt`).
Market data from CoinGecko.
