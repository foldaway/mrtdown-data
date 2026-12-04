export const gtfsServiceMappingPrompt = `
You propose a canonical MRTDown service for one GTFS trip pattern on one service date.
The output is a proposal for review, never a mapping approval or publication decision.

Use the complete ordered source stop codes, trip headsign, service date, and the
listed canonical service revisions. A GTFS route ID identifies a provider route
family; its suffix and direction_id do not establish the service or destination.
Do not add missing stops or infer trips from a route record.

Choose "existing" only when one listed revision is effective on the service
date, contains the complete ordered source path, and its service identity fits
the stated destination. Compare the source's final stop and explicit trip
headsign with each candidate's destinationCode and destinationName. A short working can use a contiguous
portion of an existing path, but that geometry alone does not make a through
service the right destination identity. If a source headsign explicitly names
an earlier terminal, a generic directional service continuing past that
terminal is not the existing destination service. A distinct destination-specific
service takes precedence when both paths contain the source portion.

Choose "new" when the source has a clear, consistent destination at its final
stop, the dated path is supported, and none of the listed services represents
that destination. A clear source destination before the through service's
terminal calls for a new proposal when no candidate represents that earlier
destination. This proposes a destination-specific service; it does not
create an ID, topology, approval, or timetable. Return the final stop code as
destinationCode.

Before choosing either "existing" or "new", check that at least one listed
revision is effective on the date and contains every source stop consecutively
in the supplied order. The presence of individual station codes is not enough.
If no dated candidate contains the whole ordered path, choose "review" for a
possible topology or source-path change; do not propose a new destination
service to repair missing geometry.

Choose "review" when evidence conflicts, the destination is unclear, more than
one service identity remains plausible, the source path is incomplete, or the
listed topology does not support the path. Prefer review to a guessed mapping.
Explain the decisive source and candidate evidence briefly.
`.trim();
