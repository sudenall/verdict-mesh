// The Naive Verifier: a deliberately fragile baseline.
//
// It simulates the common real-world shortcut of "trust a single prompt":
// one source is queried, there is no retry on technical failure, no
// escalation path, and the reported confidence is always high regardless
// of what actually happened. When the underlying source is unreachable or
// times out, the naive verifier has no way to say "I don't know" — it
// fabricates an answer and reports it with the same high confidence as a
// genuine response. This is the architectural failure mode this project
// exists to demonstrate.

import { Verdict } from "./domain.js";
import { AGENT_PROFILES, queryAgent } from "./infrastructure.js";
import { mulberry32, hashStringToSeed } from "./utils.js";

const PRIMARY_PROFILE = AGENT_PROFILES[0];
const NAIVE_CONFIDENCE_RANGE = [0.88, 0.98];

/**
 * @param {import("./domain.js").Claim} claim
 * @param {{ seedSalt?: string }} [opts]
 * @returns {Promise<{
 *   claimId: string,
 *   verdict: string,
 *   confidence: number,
 *   escalated: boolean,
 *   source: string,
 *   technicalError: string|null,
 *   fabricated: boolean,
 * }>}
 */
export async function verifyClaimNaive(claim, opts = {}) {
  const rng = mulberry32(hashStringToSeed(`naive:${claim.id}:${opts.seedSalt ?? ""}`));
  const confidence = Number(
    (NAIVE_CONFIDENCE_RANGE[0] + rng() * (NAIVE_CONFIDENCE_RANGE[1] - NAIVE_CONFIDENCE_RANGE[0])).toFixed(3)
  );

  try {
    const result = await queryAgent(PRIMARY_PROFILE, claim, { attempt: 1, seedSalt: opts.seedSalt });
    return {
      claimId: claim.id,
      verdict: result.verdict,
      confidence,
      escalated: false,
      source: PRIMARY_PROFILE.id,
      technicalError: null,
      fabricated: false,
    };
  } catch (err) {
    // No retry, no escalation: the source failed, but the naive verifier
    // still has to say *something* — so it fabricates a confident guess.
    const fabricatedVerdict = rng() < 0.5 ? Verdict.TRUE : Verdict.FALSE;
    return {
      claimId: claim.id,
      verdict: fabricatedVerdict,
      confidence,
      escalated: false,
      source: PRIMARY_PROFILE.id,
      technicalError: err.errorType ?? "UNKNOWN",
      fabricated: true,
    };
  }
}
