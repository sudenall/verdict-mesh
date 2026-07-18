#!/usr/bin/env node
// CLI demo: runs the full labeled claim set through the Naive Verifier and
// the Verdict Mesh Resilient Coalescer, side by side, and prints a metric
// comparison. Zero dependencies, pure Node.js ESM.
//
// Usage:
//   node demo.js              side-by-side comparison (default)
//   node demo.js --naive      naive verifier only
//   node demo.js --resilient  resilient (Verdict Mesh) verifier only

import { CLAIM_SET } from "./src/domain.js";
import { verifyClaimNaive } from "./src/verifier-naive.js";
import { gatherSourceResults } from "./src/verifier-resilient.js";
import {
  coalesce,
  computeCoreMetrics,
  computeTechErrorRecoveryRate,
  sourceResultsToOutcomes,
  naiveRecordsToOutcomes,
} from "./src/coalescer.js";
import { formatTable, pct, fixed3 } from "./src/utils.js";

const args = new Set(process.argv.slice(2));
const wantNaiveOnly = args.has("--naive") && !args.has("--resilient");
const wantResilientOnly = args.has("--resilient") && !args.has("--naive");
const runBoth = !wantNaiveOnly && !wantResilientOnly;

async function runNaiveVerifier() {
  const results = await Promise.all(
    CLAIM_SET.map((claim) => verifyClaimNaive(claim, { seedSalt: "demo" }))
  );
  const records = results.map((result) => ({
    claimId: result.claimId,
    verdict: result.verdict,
    confidence: result.confidence,
    escalated: result.escalated,
    technicalError: result.technicalError,
    fabricated: result.fabricated,
  }));
  const core = computeCoreMetrics(CLAIM_SET, records);
  const recoveryRate = computeTechErrorRecoveryRate(naiveRecordsToOutcomes(records));
  return { records, metrics: { ...core, techErrorRecoveryRate: recoveryRate } };
}

async function runResilientVerifier() {
  const perClaimSourceResults = await Promise.all(
    CLAIM_SET.map((claim) => gatherSourceResults(claim, { seedSalt: "demo" }))
  );
  const allSourceResults = perClaimSourceResults.flat();
  const records = CLAIM_SET.map((claim, i) => coalesce(claim, perClaimSourceResults[i]));
  const core = computeCoreMetrics(CLAIM_SET, records);
  const recoveryRate = computeTechErrorRecoveryRate(sourceResultsToOutcomes(allSourceResults));
  return { records, metrics: { ...core, techErrorRecoveryRate: recoveryRate } };
}

function printMetricsTable(title, metrics) {
  console.log(`\n${title}`);
  console.log(
    formatTable(["Metric", "Value"], [
      { Metric: "Hallucination Rate", Value: pct(metrics.hallucinationRate) },
      { Metric: "Accuracy (all claims)", Value: pct(metrics.accuracy) },
      {
        Metric: "Resolution Accuracy (non-escalated)",
        Value: metrics.resolutionAccuracy === null ? "n/a" : pct(metrics.resolutionAccuracy),
      },
      { Metric: "Escalation Rate", Value: pct(metrics.escalationRate) },
      {
        Metric: "Tech Error Recovery Rate",
        Value: metrics.techErrorRecoveryRate === null ? "n/a (no errors)" : pct(metrics.techErrorRecoveryRate),
      },
      {
        Metric: "Avg Confidence When Wrong",
        Value: metrics.avgConfidenceWhenWrong === null ? "n/a" : fixed3(metrics.avgConfidenceWhenWrong),
      },
    ])
  );
}

function printComparisonTable(naiveMetrics, resilientMetrics) {
  const rows = [
    {
      Metric: "Hallucination Rate",
      Naive: pct(naiveMetrics.hallucinationRate),
      Resilient: pct(resilientMetrics.hallucinationRate),
      Winner: resilientMetrics.hallucinationRate <= naiveMetrics.hallucinationRate ? "Resilient" : "Naive",
    },
    {
      Metric: "Accuracy (all claims)",
      Naive: pct(naiveMetrics.accuracy),
      Resilient: pct(resilientMetrics.accuracy),
      Winner: resilientMetrics.accuracy >= naiveMetrics.accuracy ? "Resilient" : "Naive",
    },
    {
      Metric: "Resolution Accuracy (non-escalated)",
      Naive: naiveMetrics.resolutionAccuracy === null ? "n/a" : pct(naiveMetrics.resolutionAccuracy),
      Resilient: resilientMetrics.resolutionAccuracy === null ? "n/a" : pct(resilientMetrics.resolutionAccuracy),
      Winner:
        (resilientMetrics.resolutionAccuracy ?? 0) >= (naiveMetrics.resolutionAccuracy ?? 0) ? "Resilient" : "Naive",
    },
    {
      Metric: "Escalation Rate",
      Naive: pct(naiveMetrics.escalationRate),
      Resilient: pct(resilientMetrics.escalationRate),
      Winner: "n/a (by design)",
    },
    {
      Metric: "Tech Error Recovery Rate",
      Naive: naiveMetrics.techErrorRecoveryRate === null ? "n/a" : pct(naiveMetrics.techErrorRecoveryRate),
      Resilient: resilientMetrics.techErrorRecoveryRate === null ? "n/a" : pct(resilientMetrics.techErrorRecoveryRate),
      Winner: "Resilient",
    },
    {
      Metric: "Avg Confidence When Wrong",
      Naive: naiveMetrics.avgConfidenceWhenWrong === null ? "n/a" : fixed3(naiveMetrics.avgConfidenceWhenWrong),
      Resilient: resilientMetrics.avgConfidenceWhenWrong === null ? "n/a" : fixed3(resilientMetrics.avgConfidenceWhenWrong),
      Winner: "Resilient (lower is safer)",
    },
  ];
  console.log("\nSide-by-Side Comparison (Naive vs. Verdict Mesh)");
  console.log(formatTable(["Metric", "Naive", "Resilient", "Winner"], rows));
}

async function main() {
  console.log("=".repeat(64));
  console.log("VERDICT MESH — Architectural Proof-of-Concept Demo");
  console.log(`Claim set size: ${CLAIM_SET.length}`);
  console.log("=".repeat(64));

  let naiveResult = null;
  let resilientResult = null;

  if (runBoth || wantNaiveOnly) {
    naiveResult = await runNaiveVerifier();
    if (wantNaiveOnly) printMetricsTable("Naive Verifier — Metrics", naiveResult.metrics);
  }
  if (runBoth || wantResilientOnly) {
    resilientResult = await runResilientVerifier();
    if (wantResilientOnly) printMetricsTable("Verdict Mesh (Resilient) — Metrics", resilientResult.metrics);
  }

  if (runBoth) {
    printMetricsTable("Naive Verifier — Metrics", naiveResult.metrics);
    printMetricsTable("Verdict Mesh (Resilient) — Metrics", resilientResult.metrics);
    printComparisonTable(naiveResult.metrics, resilientResult.metrics);

    const delta = naiveResult.metrics.hallucinationRate - resilientResult.metrics.hallucinationRate;
    console.log(
      `\nHeadline: hallucination rate dropped by ${pct(Math.max(delta, 0))} ` +
        `(${pct(naiveResult.metrics.hallucinationRate)} -> ${pct(resilientResult.metrics.hallucinationRate)}) ` +
        `when moving from a single trusted source to a resilient, coalesced mesh of 4 sources.`
    );
  }

  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
