import { describe, expect, it } from 'vitest';
import {
  type GtfsServiceMappingInput,
  gtfsServiceMappingInputSchema,
  validateGtfsServiceProposal,
} from './index.js';

const input: GtfsServiceMappingInput = {
  lineId: 'TWL',
  serviceDate: '2026-12-03',
  providerRouteId: 'MTR_TWL_CEN_SSP',
  tripHeadsign: 'Sham Shui Po',
  destinationName: 'Sham Shui Po',
  sourceStopCodes: ['TWL16', 'TWL15', 'TWL9'],
  candidates: [
    {
      serviceId: 'TWL_MAIN_N',
      lineId: 'TWL',
      revisionId: 'current',
      name: 'Northbound',
      destinationCode: 'TWL9',
      destinationName: 'Sham Shui Po',
      startDate: '2020-01-01',
      endDateExclusive: null,
      stopCodes: ['TWL16', 'TWL15', 'TWL14', 'TWL9'],
    },
  ],
};

describe('GTFS service proposal guard', () => {
  it('rejects fabricated existing targets, skipped calls, and invented destinations', () => {
    expect(() =>
      validateGtfsServiceProposal(input, {
        kind: 'existing',
        serviceId: 'TWL_UNKNOWN',
        revisionId: 'current',
        reason: 'Guess',
      }),
    ).toThrow(/not a candidate/);
    expect(() =>
      validateGtfsServiceProposal(input, {
        kind: 'existing',
        serviceId: 'TWL_MAIN_N',
        revisionId: 'current',
        reason: 'Skipped one station',
      }),
    ).toThrow(/ordered segment/);
    expect(() =>
      validateGtfsServiceProposal(input, {
        kind: 'new',
        destinationCode: 'TWL1',
        proposedName: 'Northbound to Tsuen Wan',
        reason: 'Wrong terminal',
      }),
    ).toThrow(/final source stop/);
  });

  it('requires a new destination to have canonical geometry without duplicating an existing service', () => {
    expect(() =>
      validateGtfsServiceProposal(input, {
        kind: 'new',
        destinationCode: 'TWL9',
        proposedName: 'Northbound to Sham Shui Po',
        reason: 'Short working',
      }),
    ).toThrow(/dated canonical path/);
    const contiguous = {
      ...input,
      sourceStopCodes: ['TWL16', 'TWL15', 'TWL14', 'TWL9'],
    };
    expect(() =>
      validateGtfsServiceProposal(contiguous, {
        kind: 'new',
        destinationCode: 'TWL9',
        proposedName: 'Northbound to Sham Shui Po',
        reason: 'Short working',
      }),
    ).toThrow(/already represents/);
  });

  it('keeps destination identity separate from path support', () => {
    const source = {
      ...input,
      sourceStopCodes: ['TWL16', 'TWL15', 'TWL14', 'TWL9'],
      candidates: [
        {
          ...input.candidates[0],
          destinationCode: 'TWL1',
          destinationName: 'Tsuen Wan',
          stopCodes: [
            'TWL16',
            'TWL15',
            'TWL14',
            'TWL9',
            'TWL7',
            'TWL5',
            'TWL3',
            'TWL1',
          ],
        },
      ],
    };
    expect(() =>
      validateGtfsServiceProposal(source, {
        kind: 'existing',
        serviceId: 'TWL_MAIN_N',
        revisionId: 'current',
        reason: 'Path contains the short working',
      }),
    ).toThrow(/destination conflicts/);
    expect(
      validateGtfsServiceProposal(
        { ...source, tripHeadsign: 'Northbound' },
        {
          kind: 'existing',
          serviceId: 'TWL_MAIN_N',
          revisionId: 'current',
          reason: 'Generic direction headsign',
        },
      ).kind,
    ).toBe('existing');
    const withOtherDestinationPath = {
      ...source,
      candidates: [
        ...source.candidates,
        {
          ...input.candidates[0],
          serviceId: 'TWL_SSP_N_SYNTHETIC',
          stopCodes: ['TWL14', 'TWL9'],
        },
      ],
    };
    expect(() =>
      validateGtfsServiceProposal(withOtherDestinationPath, {
        kind: 'new',
        destinationCode: 'TWL9',
        proposedName: 'Northbound to Sham Shui Po',
        reason: 'Through path exists',
      }),
    ).toThrow(/does not support this dated path/);
    expect(() =>
      gtfsServiceMappingInputSchema.parse({
        ...source,
        candidates: [{ ...source.candidates[0], destinationCode: 'TWL9' }],
      }),
    ).toThrow(/Candidate destination disagrees/);
  });
});
