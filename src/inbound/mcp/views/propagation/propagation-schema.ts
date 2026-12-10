import { z } from 'zod'

import { BandActivityOutputSchema } from '@inbound/mcp/band-activity/band-activity-schema'
import { BandConditionsOutputSchema } from '@inbound/mcp/band-conditions/band-conditions-schema'

/* the forecast and what's actually being heard, side by side */
export const PropagationOutputSchema = z.object({
  conditions: BandConditionsOutputSchema,
  activity: BandActivityOutputSchema
})

export type PropagationOutput = z.infer<typeof PropagationOutputSchema>
