// Simulated infrastructure layer: four independent source-agents.
//
// Each agent models an independent evidence source (e.g. a distinct corpus,
// index, or knowledge service). They are intentionally heterogeneous: each
// has its own latency distribution, technical failure rate, and answer
// accuracy/noise profile, so that agreement across agents is a meaningful
// signal rather than four copies of the same oracle.

import { Verdict } from "./domain.js";
import { sleep, randomInRange, mulberry32, hashStringToSeed } from "./utils.js";

/** Thrown when a source-agent cannot be reached at all (network/service down). */
export class UnreachableError extends Error {
  constructor(agentId) {
    super(`Source agent "${agentId}" is unreachable`);
    this.name = "UnreachableError";
    this.errorType = "UNREACHABLE";
    this.agentId = agentId;
  }
}

/** Thrown when a source-agent takes too long to respond. */
export class TimeoutError extends Error {
  constructor(agentId) {
    super(`Source agent "${agentId}" timed out`);
    this.name = "TimeoutError";
    this.errorType = "TIMEOUT";
    this.agentId = agentId;
  }
}

/**
 * Static profile describing one simulated source-agent.
 * @typedef {Object} AgentProfile
 * @property {string} id
 * @property {string} label
 * @property {[number, number]} latencyRangeMs
 * @property {number} unreachableRate   // probability [0,1] of a hard failure
 * @property {number} timeoutRate       // probability [0,1] of a timeout
 * @property {number} accuracyRate      // probability [0,1] the agent reports groundTruth
 * @property {[number, number]} confidenceRangeCorrect
 * @property {[number, number]} confidenceRangeWrong
 */

/** @type {AgentProfile[]} */
export const AGENT_PROFILES = Object.freeze([
  {
    id: "agent-alpha",
    label: "Alpha Archive",
    latencyRangeMs: [5, 18],
    unreachableRate: 0.04,
    timeoutRate: 0.03,
    accuracyRate: 0.96,
    confidenceRangeCorrect: [0.82, 0.98],
    confidenceRangeWrong: [0.55, 0.8],
  },
  {
    id: "agent-beta",
    label: "Beta Index",
    latencyRangeMs: [8, 28],
    unreachableRate: 0.06,
    timeoutRate: 0.1,
    accuracyRate: 0.92,
    confidenceRangeCorrect: [0.76, 0.96],
    confidenceRangeWrong: [0.5, 0.78],
  },
  {
    id: "agent-gamma",
    label: "Gamma Ledger",
    latencyRangeMs: [14, 40],
    unreachableRate: 0.13,
    timeoutRate: 0.07,
    accuracyRate: 0.89,
    confidenceRangeCorrect: [0.72, 0.93],
    confidenceRangeWrong: [0.45, 0.75],
  },
  {
    id: "agent-delta",
    label: "Delta Signal",
    latencyRangeMs: [6, 20],
    unreachableRate: 0.05,
    timeoutRate: 0.04,
    accuracyRate: 0.87,
    confidenceRangeCorrect: [0.68, 0.91],
    confidenceRangeWrong: [0.4, 0.7],
  },
]);

/**
 * Query one simulated source-agent about a claim. This is a pure
 * simulation: outcomes are derived from a deterministic-per-call PRNG
 * seeded from (agentId, claimId, attempt) so runs are reproducible when
 * a fixed seed is supplied, but vary attempt-to-attempt for retry demos.
 *
 * @param {AgentProfile} profile
 * @param {import("./domain.js").Claim} claim
 * @param {{ attempt?: number, seedSalt?: string }} [opts]
 * @returns {Promise<{ verdict: string, rawConfidence: number, latencyMs: number }>}
 */
export async function queryAgent(profile, claim, opts = {}) {
  const attempt = opts.attempt ?? 1;
  const seed = hashStringToSeed(`${profile.id}:${claim.id}:${attempt}:${opts.seedSalt ?? ""}`);
  const rng = mulberry32(seed);

  const latencyMs = Math.round(randomInRange(profile.latencyRangeMs[0], profile.latencyRangeMs[1], rng));
  await sleep(latencyMs);

  const roll = rng();
  if (roll < profile.unreachableRate) {
    throw new UnreachableError(profile.id);
  }
  if (roll < profile.unreachableRate + profile.timeoutRate) {
    throw new TimeoutError(profile.id);
  }

  const isCorrect = rng() < profile.accuracyRate;
  const verdict = isCorrect
    ? claim.groundTruth
    : claim.groundTruth === Verdict.TRUE
      ? Verdict.FALSE
      : Verdict.TRUE;

  const confRange = isCorrect ? profile.confidenceRangeCorrect : profile.confidenceRangeWrong;
  const rawConfidence = Number(randomInRange(confRange[0], confRange[1], rng).toFixed(3));

  return { verdict, rawConfidence, latencyMs };
}
