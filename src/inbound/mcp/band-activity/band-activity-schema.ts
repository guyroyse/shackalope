import { z } from 'zod'

import { BandSchema } from '@inbound/mcp/band-schema'

const ISO_TIME = 'as an ISO 8601 time'

const ContinentSchema = z.enum(['NA', 'SA', 'EU', 'AF', 'AS', 'OC'])

const FeedStateSchema = z.enum(['connecting', 'connected', 'reconnecting'])

const StrongestSignalSchema = z.object({
  callsign: z.string(),
  grid: z.string().describe("The sender's Maidenhead grid"),
  snr: z.number().describe('Signal-to-noise ratio in dB')
})

const ActivityCellSchema = z.object({
  band: BandSchema,
  continent: ContinentSchema.describe("The sender's continent"),
  reports: z.number().describe('Reception reports in the window'),
  stations: z.number().describe('Distinct senders heard'),
  strongest: StrongestSignalSchema.describe('The best-heard sender'),
  lastHeard: z.string().describe(`When the last report came in, ${ISO_TIME}`)
})

const ReceiverAreaSchema = z.object({
  grid: z.string().describe("The station's grid, the center of the area"),
  radiusMiles: z.number()
})

export const BandActivityOutputSchema = z.object({
  source: z.string(),
  updated: z.string().describe(`When this was taken, ${ISO_TIME}`),
  windowMinutes: z.number().describe('Minutes of reports the counts cover'),
  area: ReceiverAreaSchema.nullable().describe(
    'Where receivers count as near; null until the station has a grid'
  ),
  feed: FeedStateSchema.nullable().describe(
    'The PSKReporter connection; null when not listening'
  ),
  listeningSince: z
    .string()
    .nullable()
    .describe(`When listening began, ${ISO_TIME}; null when not listening`),
  receivers: z
    .number()
    .describe('Receivers in the area that reported in the window'),
  bands: z.array(BandSchema).describe('Every band watched, quiet ones too'),
  continents: z.array(ContinentSchema),
  cells: z
    .array(ActivityCellSchema)
    .describe('One per band and continent heard; a missing pair was quiet')
})

export type BandActivityOutput = z.infer<typeof BandActivityOutputSchema>
