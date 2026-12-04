# @mrtdown/triage

LLM-assisted evidence triage and replay utilities for MRTDown data.

Normal package builds and tests are deterministic. They must not call a model
provider.

## Commands

```bash
npm run build:triage
npm run test:triage
npm run triage:regressions -- --list
```

## Webhook ingestion

The triage tools use AI models to turn source evidence into issue records.
Webhook ingestion requires `OPENAI_API_KEY` and makes paid model calls. Set
`MESSAGE` to a JSON payload matching the
[shared webhook schemas](../ingest-contracts/README.md), then run:

```bash
npm run ingest:webhook
```

`fixtures/ingest/crowd-report.json` is a sample payload.

## Automated ingestion

The [ingest workflow](../../.github/workflows/ingest.yml) processes one event at a
time and queues up to 100 pending runs. It runs ingestion and
[deterministic validation](../../scripts/validate-ingest.sh) on trusted `main`
code, then passes a checked issue-data commit to a separate job. Set the repository variable
`INGEST_REVIEW_APP_SLUG` to that App's slug (without `[bot]`), alongside the
existing App client ID variable and private-key secret. Before paid ingestion,
the workflow verifies and replays only an open App PR's issue data onto trusted
`main`, so follow-up evidence can match pending issues. It validates the combined
candidate before the separate job updates the same PR with the scoped App token.
A later run with no new data can resume an open App PR. It
waits for that exact PR's `Validate` job, rechecks the head and base, and merges
successful reviews. If `main` advances before publication or validation, it
replays issue-data changes onto the new base and reruns deterministic checks
without repeating paid ingestion. A retry of the publishing job can reuse the
same App PR only when its issue bytes match the checked candidate.
Concurrent branch edits or repeated conflicts leave
the PR open for manual resolution. The App merge starts the usual Pages push
workflow. GitHub must enforce an up-to-date required `Validate` check on
`main` to close the race between the last base check and merge. A rule requiring
PRs, with no App bypass, is also needed if a requested-changes review must block
the merge atomically; the workflow checks for one before it calls GitHub.

## Historical Regression Corpus

`fixtures/triage-regressions` contains checked-in cases derived from corrected,
rejected, and successful ingestion pull requests. Each case records its source
revision, normalized input, observed outcome, accepted semantic outcome, and
failure-taxonomy labels.

The corpus command is deterministic and read-only. It does not call a model or
write to canonical `data/`.

```bash
npm run triage:regressions -- --list
npm run triage:regressions -- --case pr-346-sklrt-reingest-effect
npm run triage:regressions -- --label relevance --json
OPENAI_API_KEY=... npm run triage:regressions -- \
  --case pr-346-sklrt-reingest-effect --replay
```

`--replay` is explicit because it makes paid model calls. It materializes the
recorded base revision into a temporary data root, runs current issue triage,
claim extraction, normalization, and impact computation, compares the result
with the semantic expectation, and deletes the temporary data afterward.
Cases whose historical base predates the current reader schemas may specify a
later `replayRevision` that preserves the observed bad state while keeping the
original source revisions as provenance.
Title generation, translation, persistence, and workflow replay remain separate
future work.

## Targeted canonical repair

Use explicit mode to re-extract named evidence and replay its issue impact
stream. Both `--issue` and `--evidence` are required so a repair cannot expand
silently to unrelated canonical records. Add `--dry-run` to inspect target
selection without model calls or writes:

```sh
npm run triage:reextract -- \
  --mode explicit \
  --issue 2012-11-02-east-west-line-obstruction \
  --evidence ev_017B0NPK48TF94BFD4XXRTVE47 \
  --dry-run
```

For a paid candidate replay, copy `data/` to a temporary directory, pass its
path with `--data-dir`, and omit `--dry-run`. The replay rewrites only selected
issue impact streams and preserves IDs for semantically unchanged events.
Omitting `--data-dir` writes to canonical `data/`, so validate and inspect the
candidate diff first.

## Crowd Reports

Crowd reports enter triage through the shared
`@mrtdown/ingest-contracts` `crowd-report` content type. The site or another
producer must moderate reports before dispatching them here; this package does
not store submitter identity, abuse signals, queue state, or moderation notes.

Triage formats accepted reports into structured evidence text, maps them to
canonical `report.public` evidence, and stores the payload `url` as
`sourceUrl`. Single reports and accepted clusters use the same path. Producers
must set `reportCount` to `1` for a single accepted report, or to the accepted
cluster size for clustered reports. Confidence stays in the evidence text
through `reportCount`, `effect`, `delayMinutes`, and the producer-supplied
natural-language `text`; there is no separate canonical confidence field for
crowd reports.

Use `fixtures/ingest/crowd-report.json` as the lightweight manual fixture for
`workflow_dispatch` or local `MESSAGE` testing.

## Paid Eval

`test:eval` is reserved for model-dependent evaluation. It must not run
implicitly through `npm test`, `npm run test:packages`, or CI harness commands.

The GTFS service-mapping eval is an explicit, scoped run:

```sh
npm --workspace @mrtdown/triage run test:eval -- \
  src/llm/functions/proposeGtfsService/eval.test.ts
```

It loads the repository `.env` and uses the generated Hong Kong MTR fixtures.
Synthetic GTFS cases compare a through Island Line service with a hypothetical
Shau Kei Wan destination service, test a misleading provider route suffix, and
require abstention on an unsupported Tseung Kwan O branch and a conflicting
Tsuen Wan Line headsign. The held LTA capture informs the failure modes but is
not scored as ground truth. These proposals do not create services, mapping
approvals or releases.

Required environment variables:

- `OPENAI_API_KEY`: OpenAI API key used by eval cases.

Model dependency:

- `extractClaimsFromNewEvidence` uses `gpt-6-luna`.
- `proposeGtfsService` uses `gpt-6-luna`.
- `triageNewEvidence` uses `gpt-6-luna`.
- title/slug generation uses `gpt-6-luna`.
- translation uses `gpt-6-luna`.

These evals make paid API calls. The local cost estimator includes GPT-6 Luna's
Standard base token rates: $0.10 input, $0.01 cached input, and $0.50 output per
million tokens, verified against [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
on 2026-10-28. The existing GPT-5.4 rates were also rechecked.

Estimates exclude cache-write charges, premiums for prompts above 272K input
tokens, regional processing, other processing tiers, and tool charges. Actual
billed costs can differ. Check current API pricing before running or expanding
the eval set, and recheck the pricing table when changing models.
