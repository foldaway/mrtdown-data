# December 2026 train timetable

This release selects December 1–31 service from LTA's November 25 train GTFS
capture. The completed November release remains the predecessor. The source ZIP
is unchanged in the crawler's December 1 fetch; its public receipt keeps the
original November 25 retrieval time.

## Evidence

- [Capture receipt](https://sources.mrtdown.org/captures/schedule/b7b98314655137f0c499897d17a734abe42b76d15a47f5104db32778583fac4c.json)
  and [ZIP](https://sources.mrtdown.org/blobs/schedule/b7b98314655137f0c499897d17a734abe42b76d15a47f5104db32778583fac4c.zip):
  SHA-256 `b7b98314655137f0c499897d17a734abe42b76d15a47f5104db32778583fac4c`.
  The receipt records redistribution permission and contains no embargo or
  Effective Date field. The crawler log corroborates the unchanged ZIP hash;
  it is not a replacement receipt.
- Actual scheduled trips cover every December date. The predecessor and
  successor were reconstructed over that range. All 211,373 supported successor
  trip/date pairs are assigned; none are unresolved or excluded. Dated paths,
  platforms, access, daily counts and timing checks pass.
- Current LTA licence and API terms hashes match the completed release:
  `837c008a702a6e11c2cea5884bc39d07e9758cf10efe0c0e4389956e5f20f7d2`
  and `6769fd5f94090b3c20ae2ee5754c2408a645c97d699e329189dbed4be672bfc8`.
  The original receipt exceeds the 72-hour limit for routine automatic
  preparation; this exact release uses the source and bundle checks above.
- The source-admission record resolves LTA's unchanged `feed_version` against
  the completed predecessor. The manifest and release evidence digests are
  recorded in `releases/gtfs.json` and verified by the Pages build.

Merging the definition selects this timetable for the normal Pages deployment
and site import. Verify the public release index and completed site import
before treating the rollout as finished.
