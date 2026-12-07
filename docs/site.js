// Mounts the browser-native assistant inside Solana DePIN Pulse.
// The dashboard remains fully usable if the assistant fails to load or has no API key.
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING = "Ask me about Solana DePIN market share, sector performance, thin DEX liquidity, holder concentration, individual token profiles, or side-by-side comparisons. All numbers come directly from the daily snapshot.";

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
      AssistantMount.start();
    }, { once: true });
  } else {
    AssistantMount.start();
  }
}
