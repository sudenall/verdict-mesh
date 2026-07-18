// The Coalescer: the coordinating heart of Verdict Mesh.
//
// Takes the four structured SourceResults produced in parallel by the
// resilient verifier and reduces them to a single verdict + confidence
// score, using an explicit two-axis decision matrix rather than an ad-hoc
// if/else chain. It also owns weighted-vote confidence scoring, escalation
// decisions, and metric aggregation shared by both verifiers so naive and
// resilient runs can be compared on identical terms.

import { Verdict, Reachability, Agreement, Quadrant } from "./domain.js";

/** Minimum number of agents that must respond for the source layer to be
 * considered "reachable" as a whole (out of 4 agents). Below this, there
 * is not enough independent corroboration to trust an automatic verdict. */
export const MIN_REACHABLE_AGENTS = 2;

/** Below this final_confidence, a would-be resolved verdict is downgraded
 * to UNCERTAIN and escalated instead of being trusted automatically. */
export const CONFIDENCE_ESCALATION_THRESHOLD = 0.65;

/**
 * The two-axis decision matrix, modeled explicitly as a lookup table keyed
 * by "reachability:agreement" rather than nested conditionals.
 *
 *                    | Sources Reachable   | Sources Unreachable
 * -------------------|---------------------|---------------------------
 * Verdicts Consistent| AUTO_RESOLVE        | STALE_CONTINUE
 * Verdicts Conflicting| ESCALATE_CONFLICT  | ESCALATE_INSUFFICIENT_DATA
 */
const DECISION_MATRIX = Object.freeze({
  [`${Reachability.REACHABLE}:${Agreement.CONSISTENT}`]: Quadrant.AUTO_RESOLVE,
  [`${Reachability.UNREACHABLE}:${Agreement.CONSISTENT}`]: Quadrant.STALE_CONTINUE,
  [`${Reachability.REACHABLE}:${Agreement.CONFLICTING}`]: Quadrant.ESCALATE_CONFLICT,
  [`${Reachability.UNREACHABLE}:${Agreement.CONFLICTING}`]: Quadrant.ESCALATE_INSUFFICIENT_DATA,
});

/**
 * Look up which quadrant of the decision matrix applies.
 * @param {Reachability[keyof Reachability]} reachability
 * @param {Agreement[keyof Agreement]} agreement
 */
export function resolveQuadrant(reachability, agreement) {
  const key = `${reachability}:${agreement}`;
  const quadrant = DECISION_MATRIX[key];
  if (!quadrant) throw new Error(`No decision matrix entry for "${key}"`);
  return quadrant;
}

/**
 * Classify overall source reachability from the set of source results.
 * @param {import("./domain.js").SourceResult[]} reachableResults
 * @param {number} totalAgents
 */
function classifyReachability(reachableResults, totalAgents) {
  return reachableResults.length >= MIN_REACHABLE_AGENTS ? Reachability.REACHABLE : Reachability.UNREACHABLE;
}

/**
 * Determine the majority verdict among reachable results and whether the
 * group agrees (strict majority) or conflicts (tie / no majority).
 * @param {import("./domain.js").SourceResult[]} reachableResults
 */
function classifyAgreement(reachableResults) {
  if (reachableResults.length === 0) {
    return { agreement: Agreement.CONFLICTING, majorityVerdict: null, majorityCount: 0 };
  }

  const tally = new Map();
  for (const r of reachableResults) {
    tally.set(r.verdict, (tally.get(r.verdict) ?? 0) + 1);
  }

  let majorityVerdict = null;
  let majorityCount = 0;
  for (const [verdict, count] of tally) {
    if (count > majorityCount) {
      majorityVerdict = verdict;
      majorityCount = count;
    }
  }

  const agreement = majorityCount > reachableResults.length / 2 ? Agreement.CONSISTENT : Agreement.CONFLICTING;
  return { agreement, majorityVerdict, majorityCount };
}

/**
 * Weighted confidence formula:
 *   agreement_score = (agents backing the majority verdict) / (agents that responded)
 *   final_confidence = average(raw_confidence of majority-backing agents) * agreement_score
 */
function computeFinalConfidence(reachableResults, majorityVerdict, majorityCount) {
  if (!majorityVerdict || reachableResults.length === 0) return 0;
  const backers = reachableResults.filter((r) => r.verdict === majorityVerdict);
  const avgRawConfidence = backers.reduce((sum, r) => sum + r.rawConfidence, 0) / backers.length;
  const agreementScore = majorityCount / reachableResults.length;
  return Number((avgRawConfidence * agreementScore).toFixed(4));
}

/**
 * Coalesce four independent SourceResults into a single verdict record.
 * @param {import("./domain.js").Claim} claim
 * @param {import("./domain.js").SourceResult[]} sourceResults
 * @returns {{
 *   claimId: string,
 *   verdict: string,
 *   confidence: number,
 *   escalated: boolean,
 *   escalationReason: string|null,
 *   stale: boolean,
 *   quadrant: string,
 *   reachability: string,
 *   agreement: string,
 *   agreementScore: number,
 *   majorityVerdict: string|null,
 *   respondedCount: number,
 *   sourceResults: import("./domain.js").SourceResult[],
 * }}
 */
export function coalesce(claim, sourceResults) {
  const reachableResults = sourceResults.filter((r) => r.ok);
  const reachability = classifyReachability(reachableResults, sourceResults.length);
  const { agreement, majorityVerdict, majorityCount } = classifyAgreement(reachableResults);
  const quadrant = resolveQuadrant(reachability, agreement);

  const agreementScore = reachableResults.length > 0 ? majorityCount / reachableResults.length : 0;
  const finalConfidence = computeFinalConfidence(reachableResults, majorityVerdict, majorityCount);

  const base = {
    claimId: claim.id,
    quadrant,
    reachability,
    agreement,
    agreementScore: Number(agreementScore.toFixed(4)),
    majorityVerdict,
    respondedCount: reachableResults.length,
    sourceResults,
  };

  switch (quadrant) {
    case Quadrant.AUTO_RESOLVE:
    case Quadrant.STALE_CONTINUE: {
      const stale = quadrant === Quadrant.STALE_CONTINUE;
      if (finalConfidence < CONFIDENCE_ESCALATION_THRESHOLD) {
        return {
          ...base,
          verdict: Verdict.UNCERTAIN,
          confidence: finalConfidence,
          escalated: true,
          escalationReason: "LOW_CONFIDENCE",
          stale,
        };
      }
      return {
        ...base,
        verdict: majorityVerdict,
        confidence: finalConfidence,
        escalated: false,
        escalationReason: null,
        stale,
      };
    }

    case Quadrant.ESCALATE_CONFLICT:
      return {
        ...base,
        verdict: Verdict.UNCERTAIN,
        confidence: finalConfidence,
        escalated: true,
        escalationReason: Quadrant.ESCALATE_CONFLICT,
        stale: false,
      };

    case Quadrant.ESCALATE_INSUFFICIENT_DATA:
      return {
        ...base,
        verdict: Verdict.UNCERTAIN,
        confidence: finalConfidence,
        escalated: true,
        escalationReason: Quadrant.ESCALATE_INSUFFICIENT_DATA,
        stale: reachableResults.length > 0,
      };

    default:
      throw new Error(`Unhandled quadrant "${quadrant}"`);
  }
}

/**
 * Core metrics shared by naive and resilient runs. Each record must have
 * { claimId, verdict, confidence, escalated }.
 * @param {import("./domain.js").Claim[]} claims
 * @param {{claimId: string, verdict: string, confidence: number, escalated: boolean}[]} records
 */
export function computeCoreMetrics(claims, records) {
  const claimById = new Map(claims.map((c) => [c.id, c]));
  const total = records.length;

  let correct = 0;
  let escalatedCount = 0;
  let hallucinations = 0;
  let resolvedCorrect = 0;
  let resolvedCount = 0;
  const wrongConfidences = [];

  for (const record of records) {
    const claim = claimById.get(record.claimId);
    const isCorrect = record.verdict === claim.groundTruth;
    if (isCorrect) correct++;
    if (record.escalated) escalatedCount++;

    // "Resolved" claims are the ones the verifier actually committed to an
    // answer on (not escalated to UNCERTAIN). Accuracy-over-all-claims
    // penalizes appropriate escalation as if it were a wrong guess;
    // resolutionAccuracy isolates how trustworthy the verifier is on the
    // claims it was actually willing to commit to.
    if (!record.escalated) {
      resolvedCount++;
      if (isCorrect) resolvedCorrect++;
    }

    const isConfidentlyWrong = !record.escalated && record.verdict !== Verdict.UNCERTAIN && !isCorrect;
    if (isConfidentlyWrong) {
      hallucinations++;
      wrongConfidences.push(record.confidence);
    }
  }

  return {
    accuracy: total > 0 ? correct / total : 0,
    resolutionAccuracy: resolvedCount > 0 ? resolvedCorrect / resolvedCount : null,
    hallucinationRate: total > 0 ? hallucinations / total : 0,
    escalationRate: total > 0 ? escalatedCount / total : 0,
    avgConfidenceWhenWrong:
      wrongConfidences.length > 0
        ? wrongConfidences.reduce((a, b) => a + b, 0) / wrongConfidences.length
        : null,
    total,
    correct,
    hallucinations,
    escalatedCount,
    resolvedCount,
    resolvedCorrect,
  };
}

/**
 * Technical-error recovery rate: of all agent-queries that hit at least
 * one technical error, what fraction ultimately succeeded?
 * @param {{hadError: boolean, recovered: boolean}[]} outcomes
 */
export function computeTechErrorRecoveryRate(outcomes) {
  const withError = outcomes.filter((o) => o.hadError);
  if (withError.length === 0) return null;
  const recovered = withError.filter((o) => o.recovered).length;
  return recovered / withError.length;
}

/** Build {hadError, recovered} outcomes from flattened resilient SourceResults. */
export function sourceResultsToOutcomes(flatSourceResults) {
  return flatSourceResults.map((r) => ({
    hadError: r.attempts > 1 || !r.ok,
    recovered: r.ok === true,
  }));
}

/** Build {hadError, recovered} outcomes from naive verifier records (never recover, by design). */
export function naiveRecordsToOutcomes(naiveRecords) {
  return naiveRecords
    .filter((r) => r.technicalError !== null)
    .map(() => ({ hadError: true, recovered: false }));
}
