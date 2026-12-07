"""Pull the daily Solana DePIN snapshot published by the Solana DePIN Pulse dashboard and copy it into docs/data/.

The dashboard's own pipeline does the CoinGecko and onchain work (with its API key kept in that repo's secrets);
this site only mirrors the published, public JSON. A snapshot is accepted only if it passes the same sanity
checks the assistant's tools rely on, so a bad upstream day never replaces a good local file.

Exit codes: 0 updated or unchanged, 1 upstream rejected (local files kept)."""
import json
import os
import sys
import urllib.request

SRC = os.environ.get("PULSE_SOURCE", "https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse/data/")
OUT = os.path.join(os.path.dirname(__file__), "..", "docs", "data")
REQUIRED = ("generated_at", "depin_total_market_cap", "solana_depin_market_cap", "solana_share_pct",
            "solana_liquidity_usd", "native_count", "tokens")


def fetch(name: str):
    req = urllib.request.Request(SRC + name, headers={"User-Agent": "solana-depin-pulse-agentic-sync"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def check_latest(d: dict) -> list[str]:
    errs = [f"missing {k}" for k in REQUIRED if k not in d]
    toks = d.get("tokens") or []
    if len(toks) < 20:
        errs.append(f"only {len(toks)} tokens")
    if not 0 < float(d.get("solana_share_pct") or 0) < 100:
        errs.append("solana_share_pct out of range")
    if float(d.get("depin_total_market_cap") or 0) < float(d.get("solana_depin_market_cap") or 0):
        errs.append("Solana market cap larger than the DePIN total")
    for t in toks:
        if not t.get("id") or t.get("market_cap") is None:
            errs.append(f"token without id/market_cap: {t.get('symbol')}")
            break
    return errs


def main() -> int:
    latest, history = fetch("latest.json"), fetch("history.json")
    errs = check_latest(latest)
    if not isinstance(history, (dict, list)) or not history:
        errs.append("empty history")
    if errs:
        print("rejected upstream snapshot:", "; ".join(errs))
        return 1
    path = os.path.join(OUT, "latest.json")
    old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    if old.get("generated_at") == latest["generated_at"]:
        print("unchanged:", latest["generated_at"])
        return 0
    for name, data in (("latest.json", latest), ("history.json", history)):
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("updated:", old.get("generated_at"), "->", latest["generated_at"], f"({len(latest['tokens'])} tokens)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
