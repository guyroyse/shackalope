import { z } from 'zod'

import { BAND_SCHEMA } from '@inbound/mcp/band-schema'

const CONTINENT_SCHEMA = z.enum(['NA', 'SA', 'EU', 'AF', 'AS', 'OC'])

const FEED_STATE_SCHEMA = z.enum(['connecting', 'connected', 'reconnecting'])

const STRONGEST_SIGNAL_SCHEMA = z.object({
  callsign: z.string(),
  grid: z.string(),
  snr: z.number()
})

const ACTIVITY_CELL_SCHEMA = z.object({
  band: BAND_SCHEMA,
  continent: CONTINENT_SCHEMA,
  reports: z.number(),
  stations: z.number(),
  strongest: STRONGEST_SIGNAL_SCHEMA,
  lastHeard: z.string()
})

const RECEIVER_AREA_SCHEMA = z.object({
  grid: z.string(),
  radiusMiles: z.number()
})

export const BAND_ACTIVITY_SCHEMA = z.object({
  source: z.string(),
  updated: z.string(),
  windowMinutes: z.number(),
  area: RECEIVER_AREA_SCHEMA.nullable(),
  feed: FEED_STATE_SCHEMA.nullable(),
  listeningSince: z.string().nullable(),
  receivers: z.number(),
  bands: z.array(BAND_SCHEMA),
  continents: z.array(CONTINENT_SCHEMA),
  cells: z.array(ACTIVITY_CELL_SCHEMA)
})
