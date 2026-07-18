// The Resilient Verifier: queries all four independent source-agents in
// parallel. Each agent-query handles its own technical failures locally
// (retry with exponential backoff) before giving up, and always returns a
// structured SourceResult — success or a typed, explicit failure — rather
// than throwing. The Coalescer (see coalescer.js) is responsible for
// turning these four structured results into a single verdict.

import { AGENT_PROFILES, queryAgent } from "./infrastructure.js";
import { backoffDelayMs, sleep } from "./utils.js";

const MAX_ATTEMPTS_PER_AGENT = 3;

/**
 * Query a single source-agent with local retry/backoff on technical errors.
 * Never throws: always resolves to a structured SourceResult.
 *
 * @param {import("./infrastructure.js").AgentProfile} profile
 * @param {import("./domain.js").Claim} claim
 * @param {{ seedSalt?: string }} [opts]
 * @returns {Promise<import("./domain.js").SourceResult>}
 */
async function queryAgentWithRetry(profile, claim, opts = {}) {
  let attempts = 0;
  let lastErrorType = null;
  let totalLatencyMs = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_AGENT; attempt++) {
    attempts = attempt;
    try {
      const result = await queryAgent(profile, claim, { attempt, seedSalt: opts.seedSalt });
      totalLatencyMs += result.latencyMs;
      return {
        agentId: profile.id,
        ok: true,
        verdict: result.verdict,
        rawConfidence: result.rawConfidence,
        errorType: null,
        attempts,
        latencyMs: totalLatencyMs,
        recoveredFromError: attempt > 1,
      };
    } catch (err) {
      lastErrorType = err.errorType ?? "UNKNOWN";
      if (attempt < MAX_ATTEMPTS_PER_AGENT) {
        await sleep(backoffDelayMs(attempt - 1));
      }
    }
  }

  return {
    agentId: profile.id,
    ok: false,
    verdict: null,
    rawConfidence: null,
    errorType: lastErrorType,
    attempts,
    latencyMs: totalLatencyMs,
    recoveredFromError: false,
  };
}

/**
 * Query all four source-agents in parallel.
 * @param {import("./domain.js").Claim} claim
 * @param {{ seedSalt?: string }} [opts]
 * @returns {Promise<import("./domain.js").SourceResult[]>}
 */
export async function gatherSourceResults(claim, opts = {}) {
  return Promise.all(AGENT_PROFILES.map((profile) => queryAgentWithRetry(profile, claim, opts)));
}
