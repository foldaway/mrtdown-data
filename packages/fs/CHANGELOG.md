# @mrtdown/fs

## 2.0.0-alpha.50

### Minor Changes

- 4e5306d: Add optional line-scoped service groups for consumers that display related
  services together, with validation that group references belong to the service's
  line.

### Patch Changes

- Updated dependencies [4e5306d]
  - @mrtdown/core@2.0.0-alpha.43

## 2.0.0-alpha.49

### Minor Changes

- 7463591: Support holiday policy v3 with contiguous primary calendar segments, preserving
  Sunday substitution and the existing approval window when source calendars split.

## 2.0.0-alpha.48

### Patch Changes

- Updated dependencies [c9797e7]
  - @mrtdown/core@2.0.0-alpha.42

## 2.0.0-alpha.47

### Minor Changes

- 1fb1a40: Allow combined GTFS reviews to require service revisions active on the Singapore
  capture date while preserving recurring trip calendars and dated coverage gaps.

### Patch Changes

- 719cd21: Verify reviewed boarding allocations in combined timetable releases. Allow
  explicitly mapped services beyond canonical platform defaults while preserving
  physical platform identity and boarding restrictions.

## 2.0.0-alpha.46

### Minor Changes

- 8dcc3d4: Add approval records and trip assignment proposals for combined GTFS mappings,
  preserving service-date applicability and platform passenger restrictions.
- 6d634f8: Compose capture-bound service-date applicability, platform associations, unusual
  source journeys and explicit shared-service memberships in one verified review.
  Retain complete outside-date accounting and passenger restrictions without
  making assignment, serving or publication consumers eligible.
- d8e0adb: Prepare compact timetable artifacts from combined GTFS assignments with explicit
  service dates, shared journeys and platform passenger access.
- 313fad9: Project departures from combined GTFS timetable artifacts by effective service date,
  with per-service boarding platforms on each source occurrence.
- fd2ff9b: Package and verify combined GTFS timetable releases with exact mapping approval,
  canonical topology, service dates and separate release review.
- 6ea9596: Add capture-bound service-date reviews that associate complete source groups with
  distinct physical platforms while keeping passenger access restrictions separate.
- ac28ebf: Represent one scheduled journey as belonging to multiple dated services. Validate every membership against the complete path, station codes, platforms and boarding rules, and retain one trip/date occurrence through assignments, artifacts and queries for either or both services. Existing single-service records remain supported; consumers must handle the new serviceMemberships form.
- 1755d90: Add capture-bound source-journey reviews that preserve unusual stop orders and
  represent timed station occurrences as passenger calls without changing source
  rows or canonical paths. Bind explicit service associations and exact dates to a
  separate review and approval contract while retaining platform diagnostics and
  explicit shared-service claims across the complete effective date population.

### Patch Changes

- Updated dependencies [ac28ebf]
  - @mrtdown/core@2.0.0-alpha.41

## 2.0.0-alpha.45

### Minor Changes

- 1a6859a: Add an explicit family-scoped Sunday-on-public-holidays date resolver and a separate
  holiday date-review draft. Preserve literal provider calendars, validate newly
  effective dates against canonical evidence, and bind drafts to the pinned policy
  and holiday date identity. Assignment and publication consumers remain separate.
- 4b11717: Add policy-bound holiday mapping drafts and approval evaluation using the shared
  strict grouped review checks on effective service dates. Bind source, canonical,
  holiday policy, calendar and date-review identities, retain unresolved coverage,
  and keep timetable generation gated. Validate day-type trip presence across a
  complete explicit route family so absent Sunday short workings stay absent.
- 1a6859a: Restore shared Singapore public-holiday year calendars as canonical data, with
  schema validation, repository APIs, manifest hashes and public export links.
  Import complete consolidated MOM captures and use the canonical calendar in
  GTFS holiday-date reviews.
- e9fb643: Review capture-specific GTFS platform allocations against canonical direction
  defaults. Preserve literal source labels and canonical data, bind review approval
  to the source-precedence policy, and retain boarding and temporal checks.

### Patch Changes

- Updated dependencies [1a6859a]
  - @mrtdown/core@2.0.0-alpha.40

## 2.0.0-alpha.44

### Minor Changes

- 90d9fa5: Allow trusted, reviewed timetable rollback for specific service dates and an
  exact canonical request scope, preserving retained lineage and per-date audit
  results while rechecking the older version's eligibility.

## 2.0.0-alpha.43

### Minor Changes

- 912e734: Preview departures from verified trip assignments with canonical identities,
  preserving source timing and rejecting missing active-date bindings.
- cbb1480: Preview a compact timetable with shared canonical patterns, date-range assignments
  and explicit coverage gaps while preserving all source timing and calendars.
- 0c1229d: Select retained timetables by service date and canonical request scope, falling back to older eligible versions when newer versions have gaps, damaged files or incompatible topology.
- c3c2822: Retain verified timetable versions and source reviews in an append-only local store, committing complete imports atomically while preserving earlier versions when replacements fail.
- 2a95864: Query retained scheduled departures across service days, selecting each day's eligible snapshot before merging results and preserving timing precision, platform alternatives and source provenance.
- ecd7aac: Verify downloaded timetable artifacts against installed canonical topology, service paths, effective dates and platform boarding rules before import.
- 9352dac: Export a reviewed timetable bundle only after release checks pass, preserving
  attribution, mapping decisions and coverage alongside the exact artifact files.
- e2281e6: Prepare and verify scheduled timetable files with a shared provenance manifest,
  source attribution notice and exact file hashes.
- a073567: Describe reviewed timetable files in the Pages manifest and show source
  attribution, licence and coverage beside the download links.
- 74fc1e7: Check timetable release readiness against complete mapping approval, exact
  artifact review, redistribution status, current terms and release timing.
- 2805937: Read optional Pages timetable bundles with verified artifact, release and review
  identities before handing their bytes to the retained importer.
- 92a907f: Prepare timetable artifacts directly from a verified GTFS capture, canonical data
  and mapping draft, deriving source metadata and retaining review and coverage gaps.

### Patch Changes

- Updated dependencies [cbb1480]
- Updated dependencies [46a4992]
- Updated dependencies [e2281e6]
- Updated dependencies [a073567]
  - @mrtdown/core@2.0.0-alpha.39

## 2.0.0-alpha.42

### Minor Changes

- f4ea68c: Add optional boarding-only departure queries that require pickup permission and a
  later permitted alighting stop, while preserving raw source inspection by default.
- 01a0639: Validate supplied trip assignments together against one source timetable and
  canonical topology, including calendar activity, disjoint dates, source stops,
  platform boarding rules and route/operator coverage.
- 7b1a02c: Prepare validated trip assignment proposals from matched scoped mapping decisions,
  preserving source occurrences, platform alternatives and unresolved coverage.
- 8592931: Optionally report exact unassigned active source trip dates after assignment
  validation, preserving calendar exceptions and keeping publication eligibility off.
- c58e23b: Check supplied trip assignments against a verified local capture and canonical
  topology, producing reproducible provenance and count reports while keeping
  publication gated.

### Patch Changes

- e632cfd: Validate interchange parent station identity independently of the child's service
  date, while retaining dated child-code and canonical service checks.
- Updated dependencies [f4ea68c]
  - @mrtdown/core@2.0.0-alpha.38

## 2.0.0-alpha.41

### Minor Changes

- bdd5f75: Validate date-scoped source stops against canonical station codes, parent identity
  and complete platform alternatives without inferring mapping approval.
- fe22a1b: Check source pickup rules against every proposed canonical platform's current
  boarding status while preserving timing, access rules and platform alternatives.
- ce4cc7b: Validate supplied source route and agency aliases against canonical trip patterns
  and line operator periods on every scoped service date.

## 2.0.0-alpha.40

### Minor Changes

- 9be8340: Export a complete source timetable from a verified local GTFS capture, retaining
  capture provenance, table hashes and a reproducible timetable hash.
- 666afa7: Add canonical scheduled-trip pattern references and a topology checker that
  validates station, line, service, revision and every platform alternative.
- 76e42fb: Validate canonical trip-pattern paths and every binding service date against
  service-revision and station-code periods, preserving short workings and bounded
  loop rotations without mixing evidence from different alignments.

### Patch Changes

- Updated dependencies [6f9f2d8]
- Updated dependencies [76e42fb]
- Updated dependencies [666afa7]
- Updated dependencies [9ca6d16]
- Updated dependencies [2cdf063]
  - @mrtdown/core@2.0.0-alpha.37

## 2.0.0-alpha.39

### Minor Changes

- c40d02c: Choose relevant source service dates automatically for departure queries, including earlier dates for trips running beyond midnight or 48 hours. Keep explicit date selection available and record derived dates in inspection reports without changing snapshot or publication review gates.
- f701e40: Inspect source departures from a verified local schedule capture with the gtfs departures command. Query selected provider trips and service dates in a time window, retaining capture provenance and source timing/access rules without assigning canonical mappings or enabling publication.
- b091eb5: Look up source departures by provider stop ID without supplying trip IDs. Preserve repeated visits and source access rules, reject unknown or non-platform locations and keep publication review gates unchanged.
- 4d2e44c: Add a compact source timetable contract and GTFS assembler that validate trips
  and calendars together, preserving all definitions and rejecting duplicate or
  missing identities.
- 4f6cbb3: Add compact scheduled-service calendars, a civil-date availability lookup and a GTFS calendar parser preserving inclusive weekly bounds and explicit date additions/removals. Reject duplicate or invalid source rules without changing reconciliation behavior or generation gates.
- 364d0fc: Add ordered source-trip timing validation and batch GTFS assembly. Preserve exact occurrence identities, repeated stops and missing approximate times while rejecting duplicate sequences, missing boundary times and chronology regressions. Keep mapping approval and generation gates unchanged.

### Patch Changes

- 620eb5d: Preserve exact decimal GTFS hours when comparing source snapshots so distinct large values cannot collapse into an unchanged drift report.
- Updated dependencies [c40d02c]
- Updated dependencies [4d2e44c]
- Updated dependencies [bbc0927]
- Updated dependencies [4f6cbb3]
- Updated dependencies [b5c1c1a]
- Updated dependencies [7b725db]
- Updated dependencies [364d0fc]
  - @mrtdown/core@2.0.0-alpha.36

## 2.0.0-alpha.38

### Minor Changes

- 89d00f8: Add an opt-in version-3 GTFS mapping review contract that preserves complete physical platform alternatives and checks every member's service and boarding compatibility. Keep version-2 review behavior and digests available unchanged.
- 1fa24c7: Add a shared scheduled-stop-time contract and fixed-stop GTFS parser that preserve service-day offsets beyond midnight, textual occurrence identity, pickup/drop-off restrictions and timepoint precision without generating arrivals.
- c3cea87: Explain unresolved GTFS mapping cells with a deterministic blocker report containing exact date scopes, unmatched dependencies, literal platform-member evidence and ordered stop occurrences. Preserve existing mapping and approval behavior.

### Patch Changes

- Updated dependencies [1fa24c7]
  - @mrtdown/core@2.0.0-alpha.35

## 2.0.0-alpha.37

### Minor Changes

- c4bfeb0: Add deterministic service-date candidate partitions and version-2 reconciliation
  evidence that preserves uncovered and ambiguous dates across revision boundaries.
  Keep current platform diagnostics separate from temporal coverage and review approval.
- 4e48047: Add a separate version-2 scoped mapping draft, deterministic proposal creator and
  review evaluator with exact shared date sets, complete coverage checks and explicit
  unresolved/excluded scope. Drafts cannot approve mappings or enable generation.

## 2.0.0-alpha.36

### Minor Changes

- d034d6b: Add GTFS reconciliation evidence for calendar, revision and platform scope, bounded
  cyclic path proposals, and normalized snapshot drift comparisons. Proposals remain
  unreviewed and cannot enable arrivals generation.

## 2.0.0-alpha.35

### Minor Changes

- 9d75a31: Add offline GTFS capture verification and inspection, plus a versioned canonical schedule-topology fingerprint for future reviewed reconciliation.

### Patch Changes

- 9d75a31: Accept explicitly attributed public GTFS capture records alongside original private records.

## 2.0.0-alpha.34

### Patch Changes

- Updated dependencies [1830b9a]
  - @mrtdown/core@2.0.0-alpha.34

## 2.0.0-alpha.33

### Patch Changes

- Updated dependencies [5cfae07]
  - @mrtdown/core@2.0.0-alpha.33

## 2.0.0-alpha.32

### Patch Changes

- 18a6dca: Add required line-level platform door counts and train-car formations, with
  explicit `null` door counts for LRT lines that have no platform doors or gates.
- Updated dependencies [18a6dca]
  - @mrtdown/core@2.0.0-alpha.32

## 2.0.0-alpha.31

### Patch Changes

- e9f6d69: Add a narrow platform schema for independently observed facts with a canonical
  review date and validation against station lines and active service revisions.
- 31f80c7: Allow station platform records to identify directly observed same-line
  platforms as inference bases, and validate those references and service
  assignments across canonical station data.
- Updated dependencies [6906afc]
- Updated dependencies [e9f6d69]
- Updated dependencies [31f80c7]
  - @mrtdown/core@2.0.0-alpha.31

## 2.0.0-alpha.30

### Patch Changes

- d497288: Require provenance dates on durable station layout records, add temporary exit
  closure and non-boardable platform statuses, disambiguate repeated service
  stops, validate platform mappings against service revisions active on each
  platform's provenance date, and keep transfer endpoints as lightweight
  references.
- Updated dependencies [d497288]
  - @mrtdown/core@2.0.0-alpha.30

## 2.0.0-alpha.29

### Patch Changes

- Updated dependencies [949f110]
  - @mrtdown/core@2.0.0-alpha.29

## 2.0.0-alpha.28

### Patch Changes

- 556bd8a: Require station code period boundaries to use date-only values and interpret
  them in the Singapore time zone during validation.

  Make station service-reference validation deterministic by checking all service
  revisions instead of selecting revisions based on the current time.

- Updated dependencies [556bd8a]
  - @mrtdown/core@2.0.0-alpha.28

## 2.0.0-alpha.27

### Patch Changes

- c7ffe21: Add rights source registry schemas, validation, attribution export support, and
  public export evidence redaction.

  Restrict crowd-report ingest source URLs to the `reports.mrtdown.sg` host.

- Updated dependencies [c7ffe21]
  - @mrtdown/core@2.0.0-alpha.27

## 2.0.0-alpha.26

### Patch Changes

- 42acc62: Add station discovery metadata schemas and validate duplicate aliases.
- Updated dependencies [42acc62]
  - @mrtdown/core@2.0.0-alpha.26

## 2.0.0-alpha.25

### Patch Changes

- a4475de: Add station first/last train schemas and validate timing service references.
- Updated dependencies [a4475de]
  - @mrtdown/core@2.0.0-alpha.25

## 2.0.0-alpha.24

### Patch Changes

- 5b24d47: Add generated fixture support across package tests, support Hong Kong period time
  zones, update Pages index generation, and tighten triage claim normalization.
- Updated dependencies [5b24d47]
  - @mrtdown/core@2.0.0-alpha.24

## 2.0.0-alpha.23

### Patch Changes

- ebdf12e: Add npm package publishing metadata and release tooling.
- Updated dependencies [ebdf12e]
  - @mrtdown/core@2.0.0-alpha.23
