import { z } from 'zod'

export const STATION_SCHEMA = z.object({
  callsign: z.string(),
  operatorName: z.string().nullable(),
  qth: z.string().nullable(),
  grid: z.string().nullable()
})
