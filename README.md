# Verdict Mesh

**Hallucination is not a prompt problem. It is an architecture problem.**

Asking a single model to verify its own claim — one source, no retry, no escalation, always confident — is the default pattern in most production systems today. Verdict Mesh is an architectural proof-of-concept that replaces that pattern with four independent, simulated source-agents queried in parallel, coalesced through an explicit two-axis decision matrix. It measures the difference on a labeled, objective claim set.

Two verifiers are compared head-to-head:

- **Naive Verifier** — one source, no retry on technical failure, no escalation path, and a reported confidence that stays high whether or not the underlying source actually responded.
- **Verdict Mesh (Resilient Coalescer)** — four independent source-agents queried in parallel, each resolving its own transient errors locally (retry with exponential backoff), reduced to a single verdict by a central coalescer.

## Quickstart

No dependencies, no build step.

```bash
node demo.js              # side-by-side comparison across all 24 claims
node demo.js --naive      # naive verifier only
node demo.js --resilient  # Verdict Mesh only
```

Runs in well under 2 seconds.

For the interactive version, open `index.html` in a browser, or visit the live deployment: **[sudenall.github.io/verdict-mesh](https://sudenall.github.io/verdict-mesh/)**.

## The claim set

`src/domain.js` defines 24 pre-labeled, objective claims across geography, basic science, mathematics, and history — each tagged with a `groundTruth` of `TRUE` or `FALSE`. No controversial or contested claims are used; this keeps accuracy and hallucination measurable against an unambiguous ground truth rather than opinion.

## The two-axis decision matrix

The coalescer's core is a lookup table, not a chain of conditionals. Every claim is classified along two independent axes — whether enough sources responded, and whether their verdicts agree — and the intersection determines what happens next:

|                       | Sources Reachable | Sources Unreachable |
| --------------------- | ------------------ | -------------------- |
| **Verdicts Consistent**  | Auto-resolve — weighted majority verdict | Local retry, then continue on last known data, flagged `stale: true` |
| **Verdicts Conflicting** | Escalate to a human — real disagreement (`ESCALATE_CONFLICT`) | Escalate to a human — not enough data to decide (`ESCALATE_INSUFFICIENT_DATA`) |

See `resolveQuadrant()` in [`src/coalescer.js`](src/coalescer.js).

Confidence is never self-reported. It is computed:

```
agreement_score    = (agents backing the majority verdict) / (agents that responded)
final_confidence    = average(raw_confidence of majority-backing agents) × agreement_score

final_confidence < 0.65  → downgrade to UNCERTAIN, escalate
final_confidence >= 0.65 → majority verdict accepted
```

## Results

Numbers vary run to run (the source-agents are stochastic simulations), but the shape of the result is consistent:

| Metric | Naive ❌ | Verdict Mesh ✅ |
| --- | --- | --- |
| **Hallucination Rate** | confidently wrong on some fraction of claims | reliably at or near 0% — wrong answers are escalated instead of asserted |
| Accuracy (all claims) | often looks high | often looks *lower* — see note below |
| Resolution Accuracy (non-escalated claims) | equal to accuracy (never escalates) | typically at or near 100% — when it commits, it's right |
| Escalation Rate | 0% (no escalation path exists) | non-zero by design — low-confidence or conflicting cases are handed to a human |
| Technical Error Recovery Rate | 0% (no retry mechanism) | high — most transient failures are resolved locally before they ever reach the coalescer |
| Avg. Confidence When Wrong | high (always reports high confidence) | n/a in most runs — the mesh rarely commits to a wrong answer with confidence |

The headline metric is **hallucination rate**: the naive verifier cannot distinguish "I successfully verified this" from "my one source failed and I'm guessing" — both come out sounding equally confident. The mesh can, because confidence is derived from cross-agent agreement rather than asserted by a single source.

**A note on accuracy:** plain accuracy (correct verdicts / all claims) penalizes escalation as if it were a wrong guess — an `UNCERTAIN` verdict can never match a `TRUE`/`FALSE` ground truth, even when escalating was the right call. That can make the naive verifier's raw accuracy look better purely because it never abstains. `resolutionAccuracy` (correct verdicts / claims it actually committed to) isolates the more meaningful question: *when the verifier does give an answer, how often is it right?* This is where the mesh's advantage shows clearly.

## Architecture

```
verdict-mesh/
├── src/
│   ├── domain.js              # Claim / Verdict / SourceResult models + labeled claim set
│   ├── infrastructure.js      # 4 simulated source-agents, distinct latency/error profiles
│   ├── verifier-naive.js      # single source, no retry, no escalation
│   ├── verifier-resilient.js  # parallel 4-agent query + local retry/backoff
│   ├── coalescer.js           # decision matrix + weighted voting + escalation + metrics
│   └── utils.js                # PRNG, timing, table formatting
├── demo.js                    # CLI comparison across the full claim set
├── index.html                 # interactive web simulator
├── docs/
│   └── architecture.svg       # architecture diagram
└── .github/workflows/static.yml   # GitHub Pages deploy
```

See [`docs/architecture.svg`](docs/architecture.svg) for the full data-flow diagram.

## Design notes

- **Both verifiers score against the same labeled ground truth**, so accuracy, hallucination rate, and escalation rate are directly comparable.
- **The naive verifier is deliberately fragile** — it models the common real-world shortcut of trusting a single call with no fallback, not a strawman. It reports high confidence unconditionally, including when its one source has failed and it has fabricated an answer.
- **The four source-agents are independent and heterogeneous** — different latency ranges, different failure rates, different accuracy — so agreement between them is a meaningful signal rather than four copies of the same oracle.
- **Escalation is treated as a success state, not a failure state.** A system that says "I don't know, ask a human" when the evidence is weak is strictly safer than one that guesses with confidence.

## License

MIT
