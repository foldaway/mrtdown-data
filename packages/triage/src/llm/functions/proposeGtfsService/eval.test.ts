import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadDotEnv } from 'dotenv';
import { describe } from 'vitest';
import { createHarness, createJudge, describeEval } from 'vitest-evals';
import {
  estimateOpenAICostFromUsage,
  normalizeOpenAIResponsesUsage,
} from '../../../helpers/estimateOpenAICost.js';
import {
  type GtfsServiceMappingInput,
  type GtfsServiceProposal,
  proposeGtfsService,
} from './index.js';

loadDotEnv({
  path: resolve(import.meta.dirname, '../../../../../../.env'),
});

type Service = {
  id: string;
  lineId: string;
  name: { 'en-SG': string };
  revisions: {
    id: string;
    startAt: string;
    endAt: string | null;
    path: { stations: { displayCode: string }[] };
  }[];
};

const fixtureDataDir = resolve(
  process.env.MRTDOWN_FIXTURE_DATA_DIR ??
    resolve(import.meta.dirname, '../../../../../../fixtures/generated/data'),
);
const stationNames = new Map<string, string>();
for (const file of readdirSync(resolve(fixtureDataDir, 'station'))) {
  const station = JSON.parse(
    readFileSync(resolve(fixtureDataDir, 'station', file), 'utf8'),
  ) as {
    name: { 'en-SG': string };
    stationCodes: { code: string }[];
  };
  for (const { code } of station.stationCodes)
    stationNames.set(code, station.name['en-SG']);
}

function candidate(id: string) {
  const service = JSON.parse(
    readFileSync(resolve(fixtureDataDir, 'service', `${id}.json`), 'utf8'),
  ) as Service;
  const revision = service.revisions.at(-1);
  if (!revision) throw new Error(`No revision for ${id}`);
  const stopCodes = revision.path.stations.map(
    (station) => station.displayCode,
  );
  const destinationCode = stopCodes.at(-1);
  const destinationName = destinationCode
    ? stationNames.get(destinationCode)
    : undefined;
  if (!destinationCode || !destinationName)
    throw new Error(`Missing fixture destination for ${id}`);
  return {
    serviceId: service.id,
    lineId: service.lineId,
    revisionId: revision.id,
    name: service.name['en-SG'],
    destinationCode,
    destinationName,
    startDate: revision.startAt,
    endDateExclusive: revision.endAt,
    stopCodes,
  };
}

const islEast = candidate('ISL_MAIN_E');
const islWest = candidate('ISL_MAIN_W');
const twlNorth = candidate('TWL_MAIN_N');
const tklNorth = candidate('TKL_MAIN_N');
const shauKeiWanIndex = islEast.stopCodes.indexOf('ISL12');
const centralIndex = islEast.stopCodes.indexOf('ISL5');
if (shauKeiWanIndex < 0 || centralIndex < 0)
  throw new Error('Island Line fixture station codes changed');
const syntheticShauKeiWan = {
  ...islEast,
  serviceId: 'ISL_E_SHK_SYNTHETIC',
  revisionId: 'r_synthetic_shau_kei_wan_destination',
  name: 'Eastbound to Shau Kei Wan (synthetic)',
  destinationCode: 'ISL12',
  destinationName: 'Shau Kei Wan',
  stopCodes: islEast.stopCodes.slice(0, shauKeiWanIndex + 1),
};
const shauKeiWanStops = islEast.stopCodes.slice(
  centralIndex,
  shauKeiWanIndex + 1,
);

type Expected =
  | { kind: 'existing'; serviceId: string; revisionId: string }
  | { kind: 'new'; destinationCode: string; nameIncludes: string }
  | { kind: 'review' };

const cases: {
  name: string;
  input: GtfsServiceMappingInput;
  expected: Expected;
}[] = [
  {
    name: 'Synthetic Shau Kei Wan working selects its destination service',
    input: {
      lineId: 'ISL',
      serviceDate: '2026-12-03',
      providerRouteId: 'MTR_ISL_CEN_SHK',
      tripHeadsign: 'Shau Kei Wan',
      destinationName: 'Shau Kei Wan',
      sourceStopCodes: shauKeiWanStops,
      candidates: [islEast, syntheticShauKeiWan],
    },
    expected: {
      kind: 'existing',
      serviceId: syntheticShauKeiWan.serviceId,
      revisionId: syntheticShauKeiWan.revisionId,
    },
  },
  {
    name: 'Without that split, propose a new Shau Kei Wan service',
    input: {
      lineId: 'ISL',
      serviceDate: '2026-12-03',
      providerRouteId: 'MTR_ISL_CEN_SHK',
      tripHeadsign: 'Shau Kei Wan',
      destinationName: 'Shau Kei Wan',
      sourceStopCodes: shauKeiWanStops,
      candidates: [islEast],
    },
    expected: {
      kind: 'new',
      destinationCode: 'ISL12',
      nameIncludes: 'Shau Kei Wan',
    },
  },
  {
    name: 'Through Island Line trip stays with the through service',
    input: {
      lineId: 'ISL',
      serviceDate: '2026-12-03',
      providerRouteId: 'MTR_ISL_KET_CHW',
      tripHeadsign: 'Chai Wan',
      destinationName: 'Chai Wan',
      sourceStopCodes: islEast.stopCodes,
      candidates: [islEast, syntheticShauKeiWan],
    },
    expected: {
      kind: 'existing',
      serviceId: islEast.serviceId,
      revisionId: islEast.revisionId,
    },
  },
  {
    name: 'Misleading route suffix cannot override westbound stop order',
    input: {
      lineId: 'ISL',
      serviceDate: '2026-12-03',
      providerRouteId: 'MTR_ISL_EASTBOUND',
      tripHeadsign: 'Kennedy Town',
      destinationName: 'Kennedy Town',
      sourceStopCodes: islWest.stopCodes,
      candidates: [islEast, islWest],
    },
    expected: {
      kind: 'existing',
      serviceId: islWest.serviceId,
      revisionId: islWest.revisionId,
    },
  },
  {
    name: 'Unsupported synthetic LOHAS Park branch needs review',
    input: {
      lineId: 'TKL',
      serviceDate: '2026-12-03',
      providerRouteId: 'MTR_TKL_NOP_LHP',
      tripHeadsign: 'LOHAS Park',
      destinationName: 'LOHAS Park',
      sourceStopCodes: [...tklNorth.stopCodes.slice(0, 5), 'TKL8'],
      candidates: [tklNorth],
    },
    expected: { kind: 'review' },
  },
  {
    name: 'Tsuen Wan Line headsign and terminal conflict needs review',
    input: {
      lineId: 'TWL',
      serviceDate: '2026-12-03',
      providerRouteId: 'MTR_TWL_CEN_LAK',
      tripHeadsign: 'Tsuen Wan',
      destinationName: 'Lai King',
      sourceStopCodes: twlNorth.stopCodes.slice(0, 9),
      candidates: [twlNorth],
    },
    expected: { kind: 'review' },
  },
];

function scoreProposal(output: GtfsServiceProposal, expected: Expected) {
  if (output.kind !== expected.kind) return false;
  if (expected.kind === 'existing' && output.kind === 'existing')
    return (
      output.serviceId === expected.serviceId &&
      output.revisionId === expected.revisionId
    );
  if (expected.kind === 'new' && output.kind === 'new')
    return (
      output.destinationCode === expected.destinationCode &&
      output.proposedName
        .toLowerCase()
        .includes(expected.nameIncludes.toLowerCase())
    );
  return true;
}

const harness = createHarness<
  GtfsServiceMappingInput,
  GtfsServiceProposal,
  { expected: Expected }
>({
  name: 'proposeGtfsService',
  async run({ input }) {
    const result = await proposeGtfsService(input);
    const usage = normalizeOpenAIResponsesUsage(result.usage);
    const cost = estimateOpenAICostFromUsage({ model: result.model, usage });
    console.info(
      `GTFS mapping eval: ${result.model}, ${usage?.totalTokens ?? 'unknown'} tokens, estimated $${cost?.estimatedCostUsd.toFixed(6) ?? 'unknown'}`,
    );
    return { output: result.proposal };
  },
});

const judge = createJudge('GtfsServiceMappingJudge', ({ metadata, output }) => {
  const pass = scoreProposal(output, metadata.expected);
  return {
    score: pass ? 1 : 0,
    metadata: pass
      ? undefined
      : {
          rationale: `Expected ${JSON.stringify(metadata.expected)}, received ${JSON.stringify(output)}`,
        },
  };
});

describe('GTFS service mapping proposals', () => {
  describeEval(
    'selects fixture services, proposes a missing destination, and abstains on unsupported evidence',
    { harness, judges: [judge] },
    (it) => {
      it.for(cases)('$name', async ({ input, expected }, { run }) => {
        await run(input, { metadata: { expected } });
      });
    },
  );
});
