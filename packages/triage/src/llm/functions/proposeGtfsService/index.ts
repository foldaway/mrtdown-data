import type { ParsedResponse } from 'openai/resources/responses/responses.mjs';
import z from 'zod';
import { getOpenAiClient, runOpenAIRequestWithRetry } from '../../client.js';
import { toOpenAiJsonSchema } from '../../common/jsonSchema.js';
import { gtfsServiceMappingPrompt } from './prompt.js';

const candidateSchema = z
  .object({
    serviceId: z.string().min(1),
    lineId: z.string().min(1),
    revisionId: z.string().min(1),
    name: z.string().min(1),
    destinationCode: z.string().min(1),
    destinationName: z.string().min(1),
    startDate: z.string().min(1),
    endDateExclusive: z.string().nullable(),
    stopCodes: z.array(z.string().min(1)).min(2),
  })
  .refine(
    (candidate) => candidate.stopCodes.at(-1) === candidate.destinationCode,
    {
      message: 'Candidate destination disagrees with its path',
    },
  );

export const gtfsServiceMappingInputSchema = z.object({
  lineId: z.string().min(1),
  serviceDate: z.string().min(1),
  providerRouteId: z.string().min(1),
  tripHeadsign: z.string(),
  destinationName: z.string(),
  sourceStopCodes: z.array(z.string().min(1)).min(2),
  candidates: z.array(candidateSchema),
});

export const gtfsServiceProposalSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('existing'),
    serviceId: z.string().min(1),
    revisionId: z.string().min(1),
    reason: z.string().min(1),
  }),
  z.object({
    kind: z.literal('new'),
    destinationCode: z.string().min(1),
    proposedName: z.string().min(1),
    reason: z.string().min(1),
  }),
  z.object({
    kind: z.literal('review'),
    reason: z.string().min(1),
  }),
]);
const responseSchema = z.object({ proposal: gtfsServiceProposalSchema });

export type GtfsServiceMappingInput = z.infer<
  typeof gtfsServiceMappingInputSchema
>;
export type GtfsServiceProposal = z.infer<typeof gtfsServiceProposalSchema>;

function containsOrderedSegment(path: string[], segment: string[]) {
  return path.some((_, index) =>
    segment.every((stop, offset) => path[index + offset] === stop),
  );
}

/** Reject fabricated targets; this is not a release or mapping approval. */
export function validateGtfsServiceProposal(
  input: GtfsServiceMappingInput,
  proposal: GtfsServiceProposal,
) {
  if (proposal.kind === 'review') return proposal;
  if (proposal.kind === 'new') {
    if (proposal.destinationCode !== input.sourceStopCodes.at(-1))
      throw new Error('Proposed destination is not the final source stop');
    const datedCandidates = input.candidates.filter(
      (candidate) =>
        candidate.lineId === input.lineId &&
        input.serviceDate >= candidate.startDate &&
        (candidate.endDateExclusive === null ||
          input.serviceDate < candidate.endDateExclusive),
    );
    const matchingPaths = datedCandidates.filter((candidate) =>
      containsOrderedSegment(candidate.stopCodes, input.sourceStopCodes),
    );
    if (!matchingPaths.length)
      throw new Error('New destination lacks a dated canonical path');
    const destinationCandidates = input.candidates.filter(
      (candidate) =>
        candidate.lineId === input.lineId &&
        candidate.destinationCode === proposal.destinationCode,
    );
    if (destinationCandidates.length) {
      if (
        destinationCandidates.some((candidate) =>
          matchingPaths.includes(candidate),
        )
      )
        throw new Error(
          'An existing service already represents this destination',
        );
      throw new Error(
        'An existing destination service does not support this dated path; review required',
      );
    }
    return proposal;
  }
  const candidate = input.candidates.find(
    (item) =>
      item.serviceId === proposal.serviceId &&
      item.revisionId === proposal.revisionId,
  );
  if (!candidate)
    throw new Error('Proposed service revision is not a candidate');
  if (candidate.lineId !== input.lineId)
    throw new Error('Proposed service is on a different line');
  if (
    input.serviceDate < candidate.startDate ||
    (candidate.endDateExclusive !== null &&
      input.serviceDate >= candidate.endDateExclusive)
  )
    throw new Error('Proposed service revision is inactive on the source date');
  if (!containsOrderedSegment(candidate.stopCodes, input.sourceStopCodes))
    throw new Error('Source stops are not an ordered segment of the service');
  if (
    input.destinationName.trim() &&
    input.tripHeadsign.trim().toLocaleLowerCase() ===
      input.destinationName.trim().toLocaleLowerCase() &&
    candidate.destinationCode !== input.sourceStopCodes.at(-1)
  )
    throw new Error(
      'Existing service destination conflicts with the explicit source headsign',
    );
  return proposal;
}

export async function proposeGtfsService(input: GtfsServiceMappingInput) {
  const checkedInput = gtfsServiceMappingInputSchema.parse(input);
  const model = 'gpt-6-luna';
  const response: ParsedResponse<z.infer<typeof responseSchema>> =
    await runOpenAIRequestWithRetry(
      () =>
        getOpenAiClient().responses.parse({
          model,
          instructions: gtfsServiceMappingPrompt,
          input: JSON.stringify(checkedInput),
          reasoning: { effort: 'medium' },
          text: {
            format: {
              type: 'json_schema',
              name: 'GtfsServiceProposal',
              strict: true,
              schema: toOpenAiJsonSchema(responseSchema),
            },
          },
          store: false,
        }),
      { label: 'proposeGtfsService' },
    );
  if (!response.output_parsed)
    throw new Error('No GTFS service proposal returned');
  const proposal = gtfsServiceProposalSchema.parse(
    response.output_parsed.proposal,
  );
  return {
    proposal: validateGtfsServiceProposal(checkedInput, proposal),
    model,
    usage: response.usage,
  };
}
