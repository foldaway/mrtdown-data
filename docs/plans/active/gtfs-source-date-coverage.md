# Source-based GTFS service dates

Maintain this living plan according to `docs/plans/README.md`.

## Purpose

Publish verified current and future LTA train service without a fixed,
maintainer-chosen month cutoff. A release still states the exact service dates it
contains, and every trip/date must pass the existing mapping and release checks.
The first December release must preserve the completed November timetable.

## Progress

- [x] 2026-11-30: Confirmed the November 25 LTA capture has service through
  December 31 and [review #508](https://github.com/foldaway/mrtdown-data/pull/508)
  retained the November release because December was outside its approval range.
- [x] 2026-11-30: Corrected future dated revision matching and rehearsed both
  exact source ZIPs over December 1–31. All 211,205 predecessor and 211,373
  successor trip/date pairs had checked mappings with zero unresolved or
  excluded pairs. This is local mapping evidence, not a published release.
- [x] 2026-11-30: Replaced the fixed date gate with source-derived coverage. A
  local full preparation rehearsal against the November 25 ZIP selected December
  1–31 with 211,373 assigned trip/date pairs, zero gaps, and a verified candidate
  bundle. The rehearsal substituted a crawler log timestamp into an isolated
  copy of the receipt solely to exercise the code path; it is not release evidence.
- [x] 2026-11-30: Merged the reviewed rolling policy in
  [PR #522](https://github.com/foldaway/mrtdown-data/pull/522).
- [x] 2026-12-01 (Singapore): Prepared an exact December candidate from the
  original November 25 public receipt. Source, current terms, dated mappings,
  complete bundle, desired definition and local Pages build verify. The
  [release evidence](../../gtfs/reviews/december-2026-source-date-release.md)
  and [PR #523](https://github.com/foldaway/mrtdown-data/pull/523) contain the
  exact proposed release.
- [ ] Make a fresh observation of unchanged source bytes usable without changing
  an immutable capture receipt or generating daily duplicate review PRs.
- [ ] Publish and verify December service, then observe the next routine capture.

## Surprises & Discoveries

- The currently published definition covers November 9–30 although its LTA
  source declares service through December 31. The November 25 successor ZIP
  changes December Downtown Line journeys; its exact hash is
  `b7b98314655137f0c499897d17a734abe42b76d15a47f5104db32778583fac4c`.
- On December 1 at 05:50 UTC, the crawler fetched that same hash again, so its
  immutable public receipt remains dated November 25. The 72-hour automatic
  freshness check and hash-keyed notification outbox prevent an automatic replay
  of that source now.
- The prior automatic mapper held the baseline's explicit Joo Koon
  single-service selections. The new mapper carries complete matching selections
  and five unusual source-journey rules over the expanded service population,
  with dated target and access checks.
- A December-only rehearsal of the completed November source carried its five
  unusual journey rules and eight Joo Koon selections to matching source
  patterns. It still left 6,557 of 211,205 supported trip/date pairs unresolved;
  all sampled gaps reported `service-revision-inactive-at-capture`. The source
  was downloaded before future dated canonical revisions began, although the
  review checks each target on its actual service date. Applying that dated
  check to future service eliminated all 6,557 gaps in the local rehearsal;
  the November 25 source then reconstructed with zero gaps too.

## Decision Log

- 2026-11-30, maintainer: remove the arbitrary approved window after verifying
  that the LTA feed already contains December service. Keep source-declared bounds
  and evidence checks; a declaration is not itself proof of a canonical mapping.

## Outcomes & Retrospective

The future dated revision correction merged in
[PR #521](https://github.com/foldaway/mrtdown-data/pull/521), followed by the
rolling policy in PR #522. The exact December candidate is in PR #523; no
December publication has occurred yet. Pages publication and site import still
need verification.

## Context and Orientation

`releases/gtfs.json` is the desired publication definition. The completed
November definition on `main` ends at December 1; PR #523 proposes December 1
through January 1 (exclusive). The preparer
(`scripts/prepare-gtfs-automatic-release.mjs`), merge gate
(`scripts/merge-gtfs-noop-review.mjs`) and Pages definition materializer
(`scripts/gtfs-release-definition.mjs`) recheck the range in each exact
definition. The v3 no-op proof ignored changes outside the predecessor's
range; v4 checks source-declared served dates.
Source verification, mapping and
admission remain separate from Pages publication and site import; see
`docs/gtfs/operations/automatic-publication.md`.

The public capture is immutable and hash-addressed. `mrtdown-data-crawler`
fetches LTA daily, stores original bytes in Tigris and dispatches only a hash
not previously sent. It must retain each acquisition's true timestamp. A
new capture of identical bytes cannot silently rewrite the old public receipt.

## Plan of Work

1. Derive each candidate's served interval from its verified source dates and
   current Singapore service date, while retaining a precise bound in the
   artifact. Verify November's exact completed release before considering a
   successor. Carry only evidence-equivalent reviewed mapping choices; hold
   changed paths, access, operator or service revisions.
2. Compare corresponding effective days on the old and new source over newly
   served dates. Keep trip-count, timing, access, complete assignment, terms and
   source-lineage checks. A future-only change must not be discarded as a no-op.
3. Add a fresh, durable observation for unchanged bytes in the crawler/receiver
   handoff for future routine rollovers. The December release uses the immutable
   November 25 receipt and exact source, terms and mapping checks without
   inventing a retrieval time or duplicate daily PRs.
4. Merge reviewed code and the exact December definition through the strict
   `validate` rule. Verify Pages, site import, public receipt and retained
   current/previous identities before leaving routine auto-merge enabled.

## Concrete Steps

Work in isolated checkouts of `mrtdown-data` and, for the observation handoff,
`mrtdown-data-crawler`. Build affected packages, run `npm run check` and
deterministic tests before each commit. Use `npm run data:validate` for any
canonical data change. Rehearse against the verified November 21 predecessor
and November 25 successor captures. The exact handoff command is to be written
with its implementation; do not mutate the public hash receipt.

## Validation and Acceptance

- The November 25 source proposes December service instead of a no-op solely
  because December is beyond November's range. November's completed bytes and
  dates remain available.
- December 1, 2, 25 and 31 are either completely mapped with source-derived
  service semantics or held with a specific unresolved reason. Joo Koon and
  unusual journey decisions are reused only when their complete evidence and
  dated canonical targets still match.
- A missing or stale observation holds routine automatic preparation. The
  December definition instead binds the original receipt and separately checks
  the exact source, terms, mapping, validation and site import. A source ZIP
  mismatch, changed terms, ambiguous mapping, unsupported date, failed
  `Validate` or incomplete site import still holds publication. Repeated daily
  observations of identical bytes must not create duplicate review PRs.
- Public Pages and site receipts identify the exact December release and
  retained November predecessor after a successful rollout.

## Idempotence and Recovery

Keep `releases/gtfs.json` on the completed definition until the new bundle is
verified. A failed proposal stays open for review; a failed publication retries
the exact desired definition. Disable `MRTDOWN_GTFS_READY_AUTOMERGE_ENABLED`
if a production check fails, then repair the exact release before preparing a
different capture. Do not replace or delete public capture receipts.

## Artifacts and Notes

- [November 25 capture review](https://github.com/foldaway/mrtdown-data/pull/508)
  and its [original ZIP](https://sources.mrtdown.org/blobs/schedule/b7b98314655137f0c499897d17a734abe42b76d15a47f5104db32778583fac4c.zip).
- Completed predecessor manifest SHA-256:
  `8de88834536757d97f8b2f484e4497cc3fd9af83120e40f3bde7bc0450c4bebc`.
- [December release evidence](../../gtfs/reviews/december-2026-source-date-release.md)
  and [PR #523](https://github.com/foldaway/mrtdown-data/pull/523). Verify the
  Pages and site receipts before recording the rollout identities.

## Interfaces and Dependencies

The release definition and combined timetable schemas keep an explicit
`serviceDateRange`; only its authority changes from a fixed November approval
to verified source/current-date coverage. The crawler's immutable capture and
hash-keyed dispatch need a separately bound fresh observation. The consumer
continues to require source admission and exact `combinedReleaseIndex`. The
observation format and transition behavior are unresolved until exercised
against the November/December sources.
