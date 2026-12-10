import { z } from 'zod'

export const StationOutputSchema = z.object({
  callsign: z.string(),
  operatorName: z.string().nullable(),
  qth: z.string().nullable().describe("The station's location, e.g. a town"),
  grid: z.string().nullable().describe('Maidenhead grid locator, e.g. FN31pr')
})
