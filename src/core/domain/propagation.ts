import type { BandActivity } from './band-activity'
import type { BandConditions } from './band-conditions'

/* the forecast and what's actually being heard, side by side */
export type Propagation = {
  conditions: BandConditions
  activity: BandActivity
}
