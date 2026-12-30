// Mounts the browser-native assistant and zero-key live tool inspector inside Solana DePIN Pulse.
// The dashboard remains fully usable if the assistant fails to load or has no API key.
import { ChatFollow } from "./chat-follow.js";
import { buildActionDefinitions } from "./site-actions.js";

const PROBES = {
  overview: {
    tool: "get_market_overview",
    agent: "depin_pulse_analyst -> market_trend_analyst",
    args: {},
    summarize: (r) => `DePIN total $${(r.depin_total_market_cap_usd / 1e9).toFixed(2)}B · Solana-native ${r.solana_share_pct}% ($${(r.solana_depin_market_cap_usd / 1e9).toFixed(2)}B across ${r.native_count} native tokens) · Solana DEX TVL $${(r.solana_liquidity_usd / 1e6).toFixed(2)}M · snapshot ${r.generated_at}`,
  },
  history: {
    tool: "get_market_history",
    agent: "depin_pulse_analyst -> market_trend_analyst",
    args: { days: 14 },
    summarize: (r) => `${r.days_returned}-day window (${r.start_date} to ${r.end_date}): DePIN mcap ${r.depin_mcap_change_pct >= 0 ? "+" : ""}${r.depin_mcap_change_pct}% · Solana DePIN ${r.solana_depin_mcap_change_pct >= 0 ? "+" : ""}${r.solana_depin_mcap_change_pct}% · Solana share delta ${r.solana_share_change_pp >= 0 ? "+" : ""}${r.solana_share_change_pp} pp (range ${r.min_solana_share_pct}%–${r.max_solana_share_pct}%)`,
  },
  slippage: {
    tool: "estimate_exit_slippage",
    agent: "depin_pulse_analyst -> exit_liquidity_auditor",
    args: { query: "GRASS", trade_size_usd: 50000 },
    summarize: (r) => `${r.token.name} (${r.token.symbol}) $50k exit: est. impact ${r.est_impact_all_dex_pct}% all Solana DEX ($${(r.total_solana_dex_liquidity_usd / 1e6).toFixed(2)}M TVL), ${r.est_impact_top_dex_pct}% on ${r.top_dex || "top DEX"} · Top-10 risk: ${r.concentration_risk} · Exit grade: ${r.exit_risk_grade} · snapshot ${r.generated_at}`,
  },
  thin: {
    tool: "find_tokens",
    agent: "depin_pulse_analyst -> exit_liquidity_auditor",
    args: { native_only: true, min_market_cap: 10000000, sort_by: "liq_to_mcap", order: "asc", limit: 5 },
    summarize: (r) => `Top ${r.tokens.length} thinnest Solana-native DePIN tokens (>$10M mcap): ${r.tokens.map((t) => `${t.symbol} (${t.liq_to_mcap_pct}% liq/mcap)`).join(" · ")} · snapshot ${r.generated_at}`,
  },
};

function mountToolInspector() {
  const box = document.querySelector("#tool-sandbox");
  if (!box) return;
  const defs = new Map(buildActionDefinitions().map((d) => [d.name, d]));
  const summaryEl = box.querySelector("#tool-sandbox-summary");
  const metaEl = box.querySelector("#tool-sandbox-meta");
  const detailsEl = box.querySelector("#tool-sandbox-details");
  const jsonEl = box.querySelector("#tool-sandbox-json");
  const buttons = Array.from(box.querySelectorAll("[data-probe]"));

  for (const btn of buttons) {
    btn.addEventListener("click", async () => {
      const key = btn.getAttribute("data-probe");
      const probe = PROBES[key];
      const action = probe ? defs.get(probe.tool) : null;
      if (!probe || !action) return;
      for (const b of buttons) b.classList.toggle("is-active", b === btn);
      if (summaryEl) summaryEl.textContent = `Running website_${probe.tool}(${JSON.stringify(probe.args)})…`;
      const t0 = performance.now();
      try {
        const res = await action.execute(probe.args);
        const ms = Math.max(1, Math.round(performance.now() - t0));
        if (metaEl) metaEl.textContent = `website_${probe.tool} · ${probe.agent} · ${ms} ms`;
        if (summaryEl) {
          summaryEl.textContent = res.ok ? probe.summarize(res) : `Tool returned ok:false — ${res.reason}`;
        }
        if (jsonEl) jsonEl.textContent = JSON.stringify({ tool: `website_${probe.tool}`, args: probe.args, bridge: "bridge/action-bridge.html (callerOrigins: ['*'])", result: res }, null, 2);
        if (detailsEl) detailsEl.hidden = false;
      } catch (err) {
        if (summaryEl) summaryEl.textContent = `Tool error: ${err?.message || err}`;
      }
    });
  }
}

export class AssistantMount {
  static GREETING = "Ask me about Solana DePIN market share, multi-day trends, DEX exit slippage, thin liquidity, holder concentration, individual token profiles, or side-by-side comparisons. All numbers come directly from the daily snapshot.";

  static DIALOGS = {};

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = !booted.engine.mockLLM
        && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (status) {
        status.textContent = needsKey
          ? "Assistant ready. Enter your own LLM provider key in AI model settings below to start chatting."
          : "Assistant connected to this page's daily dataset.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The assistant could not load. You can still browse all tables and charts directly.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      mountToolInspector();
      AssistantMount.start();
    }, { once: true });
  } else {
    mountToolInspector();
    AssistantMount.start();
  }
}
