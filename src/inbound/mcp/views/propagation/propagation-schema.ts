import { z } from 'zod'

import { BandActivitySchema } from '@inbound/mcp/band-activity/band-activity-schema'
import { BandConditionsSchema } from '@inbound/mcp/band-conditions/band-conditions-schema'

/* the forecast and what's actually being heard, side by side */
export const PropagationSchema = z.object({
  conditions: BandConditionsSchema,
  activity: BandActivitySchema
})

export type Propagation = z.infer<typeof PropagationSchema>
