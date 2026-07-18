// Domain models and the labeled synthetic claim dataset for Verdict Mesh.
//
// All claims are objective, non-controversial facts from geography, basic
// science, mathematics, and history. Each claim carries a pre-labeled
// groundTruth so that both verifiers can be scored against reality.

/**
 * @typedef {"TRUE"|"FALSE"|"UNCERTAIN"} VerdictValue
 */

export const Verdict = Object.freeze({
  TRUE: "TRUE",
  FALSE: "FALSE",
  UNCERTAIN: "UNCERTAIN",
});

/**
 * @typedef {"REACHABLE"|"UNREACHABLE"} Reachability
 */
export const Reachability = Object.freeze({
  REACHABLE: "REACHABLE",
  UNREACHABLE: "UNREACHABLE",
});

/**
 * @typedef {"CONSISTENT"|"CONFLICTING"} Agreement
 */
export const Agreement = Object.freeze({
  CONSISTENT: "CONSISTENT",
  CONFLICTING: "CONFLICTING",
});

/**
 * Outcome codes produced by the coalescer's decision matrix.
 */
export const Quadrant = Object.freeze({
  AUTO_RESOLVE: "AUTO_RESOLVE",
  STALE_CONTINUE: "STALE_CONTINUE",
  ESCALATE_CONFLICT: "ESCALATE_CONFLICT",
  ESCALATE_INSUFFICIENT_DATA: "ESCALATE_INSUFFICIENT_DATA",
});

/**
 * A single fact claim to be verified.
 * @typedef {Object} Claim
 * @property {string} id
 * @property {string} text
 * @property {string} domain
 * @property {VerdictValue} groundTruth
 */

/**
 * Structured result returned by a single source-agent.
 * @typedef {Object} SourceResult
 * @property {string} agentId
 * @property {boolean} ok
 * @property {VerdictValue|null} verdict
 * @property {number|null} rawConfidence  // 0..1
 * @property {string|null} errorType      // "UNREACHABLE" | "TIMEOUT" | null
 * @property {number} attempts
 * @property {number} latencyMs
 */

/** Names for metrics collected across a verifier run, used by demo.js and the coalescer. */
export const METRIC_NAMES = Object.freeze({
  HALLUCINATION_RATE: "hallucinationRate",
  ESCALATION_RATE: "escalationRate",
  TECH_ERROR_RECOVERY_RATE: "techErrorRecoveryRate",
  AVG_CONFIDENCE_WHEN_WRONG: "avgConfidenceWhenWrong",
  ACCURACY: "accuracy",
});

/**
 * 24 pre-labeled synthetic claims. Deliberately non-controversial:
 * geography, basic science, math, and history with settled, verifiable facts.
 * @type {Claim[]}
 */
export const CLAIM_SET = Object.freeze([
  { id: "c01", domain: "geography", text: "Mount Everest is the highest mountain above sea level on Earth.", groundTruth: Verdict.TRUE },
  { id: "c02", domain: "geography", text: "The Amazon River is located primarily on the continent of Africa.", groundTruth: Verdict.FALSE },
  { id: "c03", domain: "geography", text: "Australia is both a country and a continent.", groundTruth: Verdict.TRUE },
  { id: "c04", domain: "geography", text: "The Sahara Desert is located in South America.", groundTruth: Verdict.FALSE },
  { id: "c05", domain: "geography", text: "The Pacific Ocean is the largest ocean on Earth by surface area.", groundTruth: Verdict.TRUE },
  { id: "c06", domain: "geography", text: "Mount Kilimanjaro is located in Europe.", groundTruth: Verdict.FALSE },
  { id: "c07", domain: "science", text: "Water freezes at 0 degrees Celsius at standard atmospheric pressure.", groundTruth: Verdict.TRUE },
  { id: "c08", domain: "science", text: "The chemical symbol for gold is Au.", groundTruth: Verdict.TRUE },
  { id: "c09", domain: "science", text: "Humans have three lungs.", groundTruth: Verdict.FALSE },
  { id: "c10", domain: "science", text: "Light travels faster than sound in air.", groundTruth: Verdict.TRUE },
  { id: "c11", domain: "science", text: "The Earth has two moons.", groundTruth: Verdict.FALSE },
  { id: "c12", domain: "science", text: "Photosynthesis in plants primarily produces oxygen and glucose from carbon dioxide and water.", groundTruth: Verdict.TRUE },
  { id: "c13", domain: "science", text: "Diamond and graphite are both made of pure carbon.", groundTruth: Verdict.TRUE },
  { id: "c14", domain: "science", text: "The boiling point of water at sea level is 50 degrees Celsius.", groundTruth: Verdict.FALSE },
  { id: "c15", domain: "math", text: "A right angle measures 90 degrees.", groundTruth: Verdict.TRUE },
  { id: "c16", domain: "math", text: "The number 7 is an even number.", groundTruth: Verdict.FALSE },
  { id: "c17", domain: "math", text: "A triangle has three sides.", groundTruth: Verdict.TRUE },
  { id: "c18", domain: "math", text: "The square root of 81 is 9.", groundTruth: Verdict.TRUE },
  { id: "c19", domain: "math", text: "A hexagon has five sides.", groundTruth: Verdict.FALSE },
  { id: "c20", domain: "history", text: "World War II ended in 1945.", groundTruth: Verdict.TRUE },
  { id: "c21", domain: "history", text: "The Great Wall of China was built entirely within a single decade.", groundTruth: Verdict.FALSE },
  { id: "c22", domain: "history", text: "The first human moon landing occurred in 1969.", groundTruth: Verdict.TRUE },
  { id: "c23", domain: "history", text: "The Roman Empire was founded after the invention of the printing press.", groundTruth: Verdict.FALSE },
  { id: "c24", domain: "history", text: "The ancient pyramids of Giza are located in Egypt.", groundTruth: Verdict.TRUE },
]);
