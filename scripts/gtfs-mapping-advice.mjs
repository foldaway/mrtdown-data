import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  auditSchedule,
  readSchedule,
} from '../packages/fs/dist/gtfs/schedule.js';
import {
  activeServiceDates,
  readVerifiedCapture,
} from '../packages/fs/dist/index.js';
import { proposeGtfsService } from '../packages/triage/dist/llm/functions/proposeGtfsService/index.js';

const maxPatterns = 16;
const markdownByteBudget = 4 * 1024;
const text = (value) =>
  String(value ?? '')
    .slice(0, 300)
    .replace(/[&<>|`[\]\\*_]/g, (character) => `&#${character.charCodeAt(0)};`)
    .replace(/[\r\n\t]/g, ' ');
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const lineNameKey = (name) =>
  String(name ?? '')
    .replace(/[-\u2010-\u2015\s]/g, '')
    .toLowerCase();

async function canonicalEntities(dataDir, kind) {
  const directory = join(dataDir, kind);
  return Promise.all(
    (await readdir(directory))
      .filter((file) => file.endsWith('.json'))
      .sort()
      .map((file) => json(join(directory, file))),
  );
}

function serviceCandidates(services, stationNames, lineId, date) {
  return services
    .filter((service) => service.lineId === lineId)
    .flatMap((service) => {
      // Active paths plus one revision per historical/future destination.
      // This prevents another service being suggested for a known destination.
      const selected = new Map();
      for (const revision of service.revisions) {
        const destinationCode = revision.path.stations.at(-1)?.displayCode;
        if (!destinationCode) continue;
        const key = `${service.id}/${destinationCode}`;
        if (!selected.has(key) || selected.get(key).startAt < revision.startAt)
          selected.set(key, revision);
        if (
          date >= revision.startAt &&
          (revision.endAt === null || date < revision.endAt)
        )
          selected.set(`${service.id}/${revision.id}`, revision);
      }
      return [...new Set(selected.values())].map((revision) => {
        const stopCodes = revision.path.stations.map(
          (station) => station.displayCode,
        );
        const destinationCode = stopCodes.at(-1);
        if (!destinationCode) return null;
        return {
          serviceId: service.id,
          lineId,
          revisionId: revision.id,
          name: service.name['en-SG'],
          destinationCode,
          destinationName: stationNames.get(destinationCode) ?? destinationCode,
          startDate: revision.startAt,
          endDateExclusive: revision.endAt,
          stopCodes,
        };
      });
    })
    .filter(Boolean);
}

/** Advisory proposals only. Neither this result nor its model output approves a mapping. */
export async function buildGtfsMappingAdvice({
  baseline,
  candidate,
  dataDir,
  canonicalCommit,
  runUrl = '',
  proposer = proposeGtfsService,
}) {
  const before = readSchedule(baseline.bytes).tables;
  const after = readSchedule(candidate.bytes).tables;
  const structuralErrors = auditSchedule(after).structuralErrors;
  if (structuralErrors.length)
    throw new Error('Cannot propose mappings for a structurally invalid feed');
  const oldRouteIds = new Set(
    before['routes.txt'].map((route) => route.route_id),
  );
  const addedRoutes = after['routes.txt']
    .filter((route) => !oldRouteIds.has(route.route_id))
    .sort((a, b) => a.route_id.localeCompare(b.route_id));
  const [lines, stations, services] = await Promise.all([
    canonicalEntities(dataDir, 'line'),
    canonicalEntities(dataDir, 'station'),
    canonicalEntities(dataDir, 'service'),
  ]);
  const stationNames = new Map(
    stations.flatMap((station) =>
      station.stationCodes.map(({ code }) => [code, station.name['en-SG']]),
    ),
  );
  const stopById = new Map(
    after['stops.txt'].map((stop) => [stop.stop_id, stop]),
  );
  const tripById = new Map(
    after['trips.txt'].map((trip) => [trip.trip_id, trip]),
  );
  const patterns = auditSchedule(after).patterns;
  const routeIds = new Set(addedRoutes.map((route) => route.route_id));
  const grouped = new Map();
  for (const pattern of patterns.filter((item) => routeIds.has(item.routeId))) {
    const headsigns = [
      ...new Set(
        pattern.tripIds.map((id) => tripById.get(id)?.trip_headsign ?? ''),
      ),
    ];
    const stopCodes = pattern.stopIds.map(
      (id) => stopById.get(id)?.stop_code ?? '',
    );
    const dates = activeServiceDates(after, pattern.calendarId);
    for (const tripHeadsign of headsigns) {
      const key = JSON.stringify([pattern.routeId, stopCodes, tripHeadsign]);
      const entry = grouped.get(key) ?? {
        routeId: pattern.routeId,
        stopCodes,
        tripHeadsign,
        dates: new Set(),
        patternIds: [],
      };
      for (const date of dates) entry.dates.add(date);
      entry.patternIds.push(pattern.id);
      grouped.set(key, entry);
    }
  }
  const entries = [...grouped.values()].sort(
    (a, b) =>
      a.routeId.localeCompare(b.routeId) ||
      JSON.stringify(a.stopCodes).localeCompare(JSON.stringify(b.stopCodes)),
  );
  const rows = [];
  for (const entry of entries.slice(0, maxPatterns)) {
    const route = addedRoutes.find((item) => item.route_id === entry.routeId);
    const routeName = lineNameKey(route?.route_long_name);
    const lineMatches = lines.filter(
      (line) => routeName && lineNameKey(line.name['en-SG']) === routeName,
    );
    const dates = [...entry.dates].sort();
    const base = {
      providerRouteId: entry.routeId,
      patternIds: entry.patternIds.sort(),
      serviceDates: dates,
      sourceStopCodes: entry.stopCodes,
      tripHeadsign: entry.tripHeadsign,
    };
    if (
      lineMatches.length !== 1 ||
      !dates.length ||
      entry.stopCodes.some((code) => !code)
    ) {
      rows.push({
        ...base,
        proposal: {
          kind: 'review',
          reason: 'Route line, active date, or source stop code is unresolved',
        },
      });
      continue;
    }
    const lineId = lineMatches[0].id;
    const serviceDate = dates[0];
    const input = {
      lineId,
      serviceDate,
      providerRouteId: entry.routeId,
      tripHeadsign: entry.tripHeadsign,
      destinationName:
        stopById.get(
          patterns
            .find((pattern) => pattern.id === entry.patternIds[0])
            ?.stopIds.at(-1),
        )?.stop_name ?? '',
      sourceStopCodes: entry.stopCodes,
      candidates: serviceCandidates(
        services,
        stationNames,
        lineId,
        serviceDate,
      ),
    };
    try {
      const result = await proposer(input);
      rows.push({
        ...base,
        lineId,
        serviceDate,
        input,
        proposal: result.proposal,
        model: result.model,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const knownDestination = input.candidates
        .filter(
          (candidate) => candidate.destinationCode === entry.stopCodes.at(-1),
        )
        .map((candidate) => `${candidate.serviceId}/${candidate.revisionId}`);
      rows.push({
        ...base,
        lineId,
        serviceDate,
        input,
        proposal: {
          kind: 'review',
          reason: knownDestination.length
            ? `Known destination identity ${knownDestination.join(', ')}; ${message}`
            : `Proposal unavailable: ${message}`,
        },
      });
    }
  }
  return {
    schemaVersion: 1,
    documentKind: 'gtfs-mapping-advice',
    captureSha256: candidate.capture.sha256,
    baselineSha256: baseline.capture.sha256,
    canonicalCommit,
    runUrl,
    addedRouteIds: addedRoutes.map((route) => route.route_id),
    omittedPatternCount: Math.max(0, entries.length - maxPatterns),
    proposals: rows,
    mappingApproved: false,
    publicationApproved: false,
  };
}

export function renderGtfsMappingAdvice(report) {
  const artifact =
    /^https:\/\/github\.com\/foldaway\/mrtdown-data\/actions\/runs\/\d+$/.test(
      report.runUrl ?? '',
    )
      ? `[gtfs-automatic preparation artifact](${report.runUrl})`
      : 'gtfs-automatic preparation artifact';
  const lines = [
    '## Model-assisted service mapping review',
    '',
    `Advisory proposals for added source routes in capture \`${report.captureSha256}\`, compared with \`${report.baselineSha256}\` and canonical commit \`${report.canonicalCommit}\`. Full inputs and outputs are in the ${artifact}. These proposals do not approve a mapping or publication.`,
    'Each proposal uses the first active source date shown; other dates still need review against their dated canonical revisions.',
    '',
  ];
  if (!report.addedRouteIds.length) lines.push('No added routes were found.');
  else {
    lines.push(
      '| Source route | Dates | Source path | Proposal | Reason |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const row of report.proposals) {
      const p = row.proposal;
      const target =
        p.kind === 'existing'
          ? `Existing ${p.serviceId} / ${p.revisionId}`
          : p.kind === 'new'
            ? `New service to ${p.destinationCode}: ${p.proposedName}`
            : 'Review required';
      lines.push(
        `| ${text(row.providerRouteId)} | ${text(row.serviceDates[0] ?? 'none')}${row.serviceDates.length > 1 ? ` (+${row.serviceDates.length - 1})` : ''} | ${text(row.sourceStopCodes.join(' → '))} | ${text(target)} | ${text(p.reason)} |`,
      );
    }
    if (report.omittedPatternCount)
      lines.push(
        '',
        `${report.omittedPatternCount} pattern(s) exceeded the ${maxPatterns}-pattern model budget and require review.`,
      );
    const destinations = new Map();
    for (const row of report.proposals) {
      if (row.proposal.kind !== 'new') continue;
      const key = `${row.lineId}/${row.proposal.destinationCode}`;
      const routes = destinations.get(key) ?? [];
      routes.push(row.providerRouteId);
      destinations.set(key, routes);
    }
    for (const [destination, routes] of destinations) {
      if (routes.length > 1)
        lines.push(
          '',
          `${text(destination)} appears in ${routes.length} source routes (${routes.map(text).join(', ')}); assess one destination service covering both patterns.`,
        );
    }
  }
  const complete = `${lines.join('\n')}\n`;
  if (Buffer.byteLength(complete) <= markdownByteBudget) return complete;
  const suffix = `\nAdditional advice omitted from this summary to fit the capture report. See the ${artifact} for every input and proposal.\n`;
  const kept = [];
  for (const line of lines) {
    if (
      Buffer.byteLength(`${[...kept, line].join('\n')}${suffix}`) >
      markdownByteBudget
    )
      break;
    kept.push(line);
  }
  return `${kept.join('\n')}${suffix}`;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [baselineDir, candidateDir, dataDir, reportDir] = process.argv.slice(2);
  const env = process.env;
  if (!reportDir)
    throw new Error(
      'Usage: gtfs-mapping-advice.mjs <baseline-dir> <candidate-dir> <data-dir> <report-dir>',
    );
  const [baseline, candidate] = await Promise.all(
    [baselineDir, candidateDir].map((directory) =>
      readVerifiedCapture(
        join(directory, 'schedule.zip'),
        join(directory, 'capture.json'),
      ),
    ),
  );
  const report = await buildGtfsMappingAdvice({
    baseline,
    candidate,
    dataDir,
    canonicalCommit: execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim(),
    runUrl: env.REVIEW_RUN_URL,
  });
  await writeFile(
    join(reportDir, 'mapping-advice.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  await writeFile(
    join(reportDir, 'mapping-advice.md'),
    renderGtfsMappingAdvice(report),
  );
}
