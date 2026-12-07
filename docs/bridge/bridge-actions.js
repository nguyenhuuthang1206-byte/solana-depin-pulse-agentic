// Shares Solana DePIN Pulse's four read-only market analytics actions with other
// agent websites through the action bridge. All returned figures are public market
// metrics already displayed on the site, so callerOrigins is set to ["*"].
import { buildActionDefinitions } from "../site-actions.js";

const CALLERS = ["*"];

export function registerActions(actions) {
  for (const def of buildActionDefinitions({ availability: "bridge", callerOrigins: CALLERS })) {
    actions.register(def);
  }
}
