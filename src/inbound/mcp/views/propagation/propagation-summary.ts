import { summarizeBandActivity } from '@inbound/mcp/band-activity/band-activity-summary'
import { summarizeBandConditions } from '@inbound/mcp/band-conditions/band-conditions-summary'
import type { BandActivity } from '@domain/band-activity'
import type { BandConditions } from '@domain/band-conditions'

export function summarizePropagation(
  conditions: BandConditions,
  activity: BandActivity
): string {
  return [
    summarizeBandConditions(conditions),
    '',
    summarizeBandActivity(activity)
  ].join('\n')
}
