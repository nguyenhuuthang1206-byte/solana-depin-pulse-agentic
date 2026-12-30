// Integration tests for Solana DePIN Pulse's Open Agentic Web bundle.
// Run: node --test "docs/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { ScriptedModel } from "./scripted_model.mjs";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

const NETWORK_NAME = "solana_depin_pulse";
const BASE = "http://localhost:8080";
const CALL_BUDGET = 16000;

async function loadBundle() {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, NETWORK_NAME);
  return { config, manifest, network };
}

function makeScope() {
  return { base: BASE, network: NETWORK_NAME };
}

async function makeRegistry(registerFn) {
  const registry = new ActionRegistry();
  await registerFn({
    register: registry.register.bind(registry, makeScope()),
  });
  return registry;
}

function makeContext(loaded, registry, model) {
  return {
    network: loaded.network,
    manifest: loaded.manifest,
    actions: registry,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: loaded.network.findFrontMan(),
    history: [],
    llm: model,
    confirmWebsiteActions: async () => true,
  };
}

async function runAction(registry, name, args = {}) {
  const entry = registry.catalog(makeScope()).find((e) => e.name === name);
  assert.ok(entry, `Action ${name} must be registered`);
  const plan = registry.prepare({ kind: "action", action: entry.ref, arguments: args });
  const receipts = await registry.execute(plan, async () => true, `test-${name}`);
  return receipts[0].result;
}

test("network config passes runtime validator and stays under prompt budget", async () => {
  const loaded = await loadBundle();
  const validation = validateNetwork(loaded.network);
  const errors = Array.isArray(validation) ? validation : (validation?.errors || []);
  assert.equal(errors.length, 0, `Validation errors: ${JSON.stringify(errors)}`);
  assert.equal(loaded.network.findFrontMan(), "depin_pulse_analyst");

  const registry = await makeRegistry(registerSiteActions);
  const ctx = makeContext(loaded, registry, new ScriptedModel([]));
  const spec = loaded.network.getAgentSpec("depin_pulse_analyst");
  const table = await buildToolTable(ctx, spec, [], null);

  for (const name of [
    "get_market_overview",
    "find_tokens",
    "get_token_profile",
    "compare_tokens",
    "estimate_exit_slippage",
    "get_market_history",
  ]) {
    assert.ok(table.toolByName.has(`website_${name}`), `Missing tool website_${name}`);
  }
  assert.ok(loaded.network.getAgentSpec("exit_liquidity_auditor"), "Missing exit_liquidity_auditor sub-agent");
  assert.ok(loaded.network.getAgentSpec("market_trend_analyst"), "Missing market_trend_analyst sub-agent");

  const promptSize = (spec.instructions || "").length + JSON.stringify([...table.toolByName.values()]).length;
  assert.ok(promptSize <= CALL_BUDGET, `Prompt + tools (${promptSize} chars) exceeds ${CALL_BUDGET}`);
});

test("website_get_market_overview returns real snapshot totals and sectors", async () => {
  const registry = await makeRegistry(registerSiteActions);
  const res = await runAction(registry, "get_market_overview", {});
  assert.equal(res.ok, true);
  assert.ok(typeof res.generated_at === "string" && res.generated_at.length > 0);
  assert.ok(res.solana_depin_market_cap_usd > 0);
  assert.ok(res.solana_share_pct > 0 && res.solana_share_pct < 100);
  assert.ok(Array.isArray(res.sectors) && res.sectors.length >= 3);
});

test("website_find_tokens filters thin liquidity and rejects invalid sort", async () => {
  const registry = await makeRegistry(registerSiteActions);
  const res = await runAction(registry, "find_tokens", {
    native_only: true,
    min_market_cap: 10000000,
    max_liq_to_mcap: 0.005,
    sort_by: "liq_to_mcap",
    order: "asc",
    limit: 5,
  });
  assert.equal(res.ok, true);
  assert.ok(res.tokens.length >= 1 && res.tokens.length <= 5);
  for (const t of res.tokens) {
    assert.equal(t.native, true);
    assert.ok(t.market_cap_usd >= 10000000);
    assert.ok(t.liq_to_mcap_ratio <= 0.005);
  }
  for (let i = 1; i < res.tokens.length; i += 1) {
    assert.ok(res.tokens[i - 1].liq_to_mcap_ratio <= res.tokens[i].liq_to_mcap_ratio);
  }
});

test("website_get_token_profile finds Grass and refuses unknown token", async () => {
  const registry = await makeRegistry(registerSiteActions);
  const found = await runAction(registry, "get_token_profile", { query: "Grass" });
  assert.equal(found.ok, true);
  assert.equal(found.token.symbol, "GRASS");
  assert.ok(found.token.solana_liquidity_usd > 0);
  assert.ok(found.token.dex_liquidity && Object.keys(found.token.dex_liquidity).length > 0);

  const missing = await runAction(registry, "get_token_profile", { query: "NOT_A_REAL_TOKEN_XYZ" });
  assert.equal(missing.ok, false);
  assert.ok(typeof missing.reason === "string" && missing.reason.length > 0);
});

test("website_compare_tokens compares multiple tokens and refuses fewer than 2", async () => {
  const registry = await makeRegistry(registerSiteActions);
  const res = await runAction(registry, "compare_tokens", { tokens: ["Render", "Grass", "Helium"] });
  assert.equal(res.ok, true);
  assert.ok(res.compared.length >= 2);

  const bad = await runAction(registry, "compare_tokens", { tokens: ["Grass", "NON_EXISTENT_999"] });
  assert.equal(bad.ok, false);
});

test("website_estimate_exit_slippage computes AMM impact and rejects invalid trade size", async () => {
  const registry = await makeRegistry(registerSiteActions);
  const res = await runAction(registry, "estimate_exit_slippage", { query: "Grass", trade_size_usd: 50000 });
  assert.equal(res.ok, true);
  assert.equal(res.token.symbol, "GRASS");
  assert.ok(res.est_impact_all_dex_pct > 0 && res.est_impact_all_dex_pct < 100);
  assert.ok(res.est_impact_top_dex_pct >= res.est_impact_all_dex_pct);
  assert.ok(["LOW", "MODERATE", "HIGH", "CRITICAL"].includes(res.exit_risk_grade));

  await assert.rejects(
    () => runAction(registry, "estimate_exit_slippage", { query: "Grass", trade_size_usd: -10 }),
    /Invalid arguments\.trade_size_usd/,
  );
  const missing = await runAction(registry, "estimate_exit_slippage", { query: "NOT_A_REAL_TOKEN", trade_size_usd: 10000 });
  assert.equal(missing.ok, false);
});

test("website_get_market_history returns multi-day Solana share trend", async () => {
  const registry = await makeRegistry(registerSiteActions);
  const res = await runAction(registry, "get_market_history", { days: 14 });
  assert.equal(res.ok, true);
  assert.ok(res.days_returned >= 2 && res.days_returned <= 14);
  assert.ok(Array.isArray(res.snapshots) && res.snapshots.length === res.days_returned);
  assert.ok(typeof res.solana_share_change_pp === "number");

  await assert.rejects(
    () => runAction(registry, "get_market_history", { days: 1 }),
    /Invalid arguments\.days/,
  );
});

test("bridge shares all six read-only actions publicly with callerOrigins ['*']", async () => {
  const captured = [];
  registerBridgeActions({ register: (def) => captured.push(def) });
  assert.equal(captured.length, 6);
  for (const def of captured) {
    assert.equal(def.effect, "read");
    assert.equal(def.availability, "bridge");
    assert.deepEqual(def.callerOrigins, ["*"]);
  }
  const registry = await makeRegistry(registerBridgeActions);
  const overview = await runAction(registry, "get_market_overview", {});
  assert.equal(overview.ok, true);
  const slip = await runAction(registry, "estimate_exit_slippage", { query: "Grass", trade_size_usd: 25000 });
  assert.equal(slip.ok, true);
});

test("front agent runs end-to-end with scripted model calling website_get_market_overview", async () => {
  const loaded = await loadBundle();
  const registry = await makeRegistry(registerSiteActions);
  const model = new ScriptedModel([
    { tool: "website_get_market_overview", arguments: {} },
    { text: "Solana-native DePIN tokens account for 19.67% of total DePIN market cap in the latest snapshot." },
  ]);
  const ctx = makeContext(loaded, registry, model);
  const out = await runAgent(ctx, "depin_pulse_analyst", "What is Solana's share of DePIN market cap?", 0);
  const replyText = typeof out === "string" ? out : (out?.text || out?.content || JSON.stringify(out));
  assert.ok(replyText.includes("19.67%"), `Unexpected agent reply: ${replyText}`);
  const toolResults = model.toolResults(1);
  assert.equal(toolResults.length, 1);
  assert.equal(toolResults[0].status, "succeeded");
  assert.equal(toolResults[0].result.ok, true);
});

test("front agent delegates exit-slippage audit to exit_liquidity_auditor sub-agent", async () => {
  const loaded = await loadBundle();
  const registry = await makeRegistry(registerSiteActions);
  const model = new ScriptedModel([
    { tool: "exit_liquidity_auditor", arguments: { request: "Estimate $50,000 exit slippage for Grass." } },
    { tool: "website_estimate_exit_slippage", arguments: { query: "Grass", trade_size_usd: 50000 } },
    { text: "GRASS $50k exit impact audited from daily Solana DEX TVL." },
    { text: "Delegated audit complete: GRASS $50k exit impact and concentration risk reported." },
  ]);
  const ctx = makeContext(loaded, registry, model);
  const out = await runAgent(ctx, "depin_pulse_analyst", "Audit $50k exit slippage for Grass", 0);
  const replyText = typeof out === "string" ? out : (out?.text || out?.content || JSON.stringify(out));
  assert.ok(replyText.includes("GRASS"), `Unexpected multi-agent reply: ${replyText}`);
});
