import type { BandActivity, ReceiverArea } from '@domain/band-activity'

import type { BandActivityOutput } from './band-activity-schema'

export function toBandActivityOutput(
  activity: BandActivity
): BandActivityOutput {
  return { ...activity, area: toAreaOutput(activity.area) }
}

function toAreaOutput(area: ReceiverArea | null): BandActivityOutput['area'] {
  return area === null
    ? null
    : { grid: area.grid.toString(), radiusMiles: area.radius.miles }
}
