import { z } from 'zod'

const BAND_RATING_SCHEMA = z.enum(['Good', 'Fair', 'Poor', 'Unknown'])

const HF_BAND_CONDITION_SCHEMA = z.object({
  bands: z.string(),
  day: BAND_RATING_SCHEMA,
  night: BAND_RATING_SCHEMA
})

const VHF_CONDITION_SCHEMA = z.object({
  phenomenon: z.string(),
  location: z.string(),
  status: z.string()
})

const SOLAR_INDICES_SCHEMA = z.object({
  solarFlux: z.number().nullable(),
  sunspots: z.number().nullable(),
  aIndex: z.number().nullable(),
  kIndex: z.number().nullable(),
  xray: z.string().nullable(),
  solarWind: z.number().nullable(),
  magneticField: z.number().nullable(),
  protonFlux: z.number().nullable(),
  electronFlux: z.number().nullable(),
  aurora: z.number().nullable()
})

export const BAND_CONDITIONS_SCHEMA = z.object({
  source: z.string(),
  updated: z.string().nullable(),
  solar: SOLAR_INDICES_SCHEMA,
  geomagneticField: z.string().nullable(),
  signalNoise: z.string().nullable(),
  hf: z.array(HF_BAND_CONDITION_SCHEMA),
  vhf: z.array(VHF_CONDITION_SCHEMA)
})
