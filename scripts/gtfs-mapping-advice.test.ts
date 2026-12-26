import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { afterEach, expect, test } from 'vitest';
import {
  buildGtfsMappingAdvice,
  renderGtfsMappingAdvice,
} from './gtfs-mapping-advice.mjs';

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

function archive(routes: string[], trips: string[], lineName = 'Island Line') {
  const files = {
    'agency.txt':
      'agency_id,agency_name,agency_url,agency_timezone\nMTR,MTR,https://example.com,Asia/Hong_Kong\n',
    'routes.txt': `route_id,agency_id,route_type,route_long_name\n${routes.map((id) => `${id},MTR,1,${lineName}`).join('\n')}\n`,
    'stops.txt': `stop_id,stop_code,stop_name\n${['ISL5', 'ISL6', 'ISL7'].flatMap((code) => ['A', 'B'].map((platform) => `${code}_${platform},${code},${code}`)).join('\n')}\n`,
    'trips.txt': `route_id,service_id,trip_id,trip_headsign,direction_id\n${trips.map((id) => `NEW,CAL,${id},Shau Kei Wan,1`).join('\n')}\n`,
    'stop_times.txt': `trip_id,arrival_time,departure_time,stop_id,stop_sequence\n${trips.flatMap((id) => ['ISL5', 'ISL6', 'ISL7'].map((code, index) => `${id},06:${String(index).padStart(2, '0')}:00,06:${String(index).padStart(2, '0')}:00,${code}_${id.slice(-1)},${index + 1}`)).join('\n')}\n`,
    'calendar.txt':
      'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nCAL,1,1,1,1,1,1,1,20261203,20261203\n',
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, content]) => [name, strToU8(content)]),
    ),
    { mtime: new Date('2000-01-01T00:00:00Z') },
  );
}

test.each([
  ['Island-Line', false],
  ['Island Line', false],
  ['Island–Line', false],
  ['Island-Line', true],
  ['', true],
  ['- –', true],
])('handles %s route geometry (collision: %s)', async (sourceName, collision) => {
  const root = await mkdtemp(join(tmpdir(), 'gtfs-mapping-advice-'));
  directories.push(root);
  for (const kind of ['line', 'station', 'service'])
    await mkdir(join(root, kind));
  await writeFile(
    join(root, 'line', 'ISL.json'),
    JSON.stringify({ id: 'ISL', name: { 'en-SG': 'Island Line' } }),
  );
  if (collision)
    await writeFile(
      join(root, 'line', 'OTHER.json'),
      JSON.stringify({
        id: 'OTHER',
        name: { 'en-SG': sourceName === 'Island-Line' ? 'Island–Line' : '-' },
      }),
    );
  for (const code of ['ISL5', 'ISL6', 'ISL7', 'ISL8'])
    await writeFile(
      join(root, 'station', `${code}.json`),
      JSON.stringify({
        name: { 'en-SG': code },
        stationCodes: [{ code }],
      }),
    );
  await writeFile(
    join(root, 'service', 'ISL_MAIN_E.json'),
    JSON.stringify({
      id: 'ISL_MAIN_E',
      lineId: 'ISL',
      name: { 'en-SG': 'Eastbound' },
      revisions: [
        {
          id: 'former_terminal',
          startAt: '2010-01-01',
          endAt: '2020-01-01',
          path: {
            stations: ['ISL5', 'ISL6', 'ISL7'].map((displayCode) => ({
              displayCode,
            })),
          },
        },
        {
          id: 'current',
          startAt: '2020-01-01',
          endAt: null,
          path: {
            stations: ['ISL5', 'ISL6', 'ISL7', 'ISL8'].map((displayCode) => ({
              displayCode,
            })),
          },
        },
      ],
    }),
  );
  const inputs: unknown[] = [];
  const result = await buildGtfsMappingAdvice({
    baseline: {
      bytes: archive(['OLD'], []),
      capture: { sha256: 'before' },
    },
    candidate: {
      bytes: archive(['OLD', 'NEW'], ['TRIP_A', 'TRIP_B'], sourceName),
      capture: { sha256: 'after' },
    },
    dataDir: root,
    canonicalCommit: 'canonical',
    proposer: async (input: unknown) => {
      inputs.push(input);
      return {
        model: 'test',
        proposal: {
          kind: 'new',
          destinationCode: 'ISL7',
          proposedName: 'Shau Kei Wan',
          reason: 'Test',
        },
      };
    },
  });
  expect(result.addedRouteIds).toEqual(['NEW']);
  expect(result.proposals).toHaveLength(1);
  if (collision) {
    expect(inputs).toEqual([]);
    expect(result.proposals[0].proposal.kind).toBe('review');
    return;
  }
  expect(inputs).toMatchObject([
    {
      lineId: 'ISL',
      serviceDate: '2026-12-03',
      sourceStopCodes: ['ISL5', 'ISL6', 'ISL7'],
      candidates: [
        {
          serviceId: 'ISL_MAIN_E',
          destinationCode: 'ISL7',
          endDateExclusive: '2020-01-01',
        },
        { serviceId: 'ISL_MAIN_E', destinationCode: 'ISL8' },
      ],
    },
  ]);
  expect(result.mappingApproved).toBe(false);
  expect(result.publicationApproved).toBe(false);
});

test('keeps multilingual advice within the capture summary byte budget', () => {
  const report = {
    captureSha256: 'a'.repeat(64),
    baselineSha256: 'b'.repeat(64),
    canonicalCommit: 'c'.repeat(40),
    runUrl: 'https://github.com/foldaway/mrtdown-data/actions/runs/123',
    addedRouteIds: Array.from({ length: 16 }, (_, index) => `ROUTE_${index}`),
    omittedPatternCount: 0,
    proposals: Array.from({ length: 16 }, (_, index) => ({
      providerRouteId: `ROUTE_${index}`,
      serviceDates: ['2026-12-03'],
      sourceStopCodes: Array.from({ length: 40 }, (_, stop) => `ISL${stop}`),
      lineId: 'ISL',
      proposal: {
        kind: 'new',
        destinationCode: 'ISL40',
        proposedName: '香港'.repeat(150),
        reason: '香港'.repeat(150),
      },
    })),
  };
  const markdown = renderGtfsMappingAdvice(report);
  expect(Buffer.byteLength(markdown)).toBeLessThanOrEqual(4 * 1024);
  expect(markdown).toContain('Additional advice omitted');
  expect(markdown).toContain('[gtfs-automatic preparation artifact]');
  expect(report.proposals).toHaveLength(16);
});
