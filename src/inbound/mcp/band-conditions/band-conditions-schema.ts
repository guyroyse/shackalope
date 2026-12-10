import { z } from 'zod'

const ISO_TIME = 'as an ISO 8601 time'

const BandRatingSchema = z.enum(['Good', 'Fair', 'Poor', 'Unknown'])

const HF_BandConditionSchema = z.object({
  bands: z.string().describe('A pair of HF bands rated together, e.g. 80m-40m'),
  day: BandRatingSchema,
  night: BandRatingSchema
})

const VHF_ConditionSchema = z.object({
  phenomenon: z.string().describe('A VHF propagation mode, e.g. E-skip'),
  location: z.string().describe('Where it applies, e.g. Europe'),
  status: z.string().describe('What it is doing now, e.g. Band Closed')
})

const SolarIndicesSchema = z.object({
  solarFlux: z
    .number()
    .nullable()
    .describe('Solar flux index (SFI); higher favors the upper HF bands'),
  sunspots: z.number().nullable().describe('Sunspot number'),
  aIndex: z
    .number()
    .nullable()
    .describe("Planetary A index, the day's geomagnetic activity"),
  kIndex: z
    .number()
    .nullable()
    .describe('Planetary K index, 0 to 9; 5 or more is a geomagnetic storm'),
  xray: z
    .string()
    .nullable()
    .describe('X-ray flux class, e.g. C1.4; M and X mean flares'),
  solarWind: z.number().nullable().describe('Solar wind speed in km/s'),
  magneticField: z
    .number()
    .nullable()
    .describe('Bz in nT; negative (southward) favors geomagnetic storms'),
  protonFlux: z.number().nullable(),
  electronFlux: z.number().nullable(),
  aurora: z.number().nullable()
})

export const BandConditionsOutputSchema = z.object({
  source: z.string(),
  updated: z
    .string()
    .nullable()
    .describe(`When HamQSL last updated the data, ${ISO_TIME}`),
  solar: SolarIndicesSchema,
  geomagneticField: z
    .string()
    .nullable()
    .describe('From Very quiet through Unsettled and Active to Severe storm'),
  signalNoise: z
    .string()
    .nullable()
    .describe('Expected band noise as S-meter units, e.g. S1-S2'),
  hf: z.array(HF_BandConditionSchema),
  vhf: z.array(VHF_ConditionSchema)
})
