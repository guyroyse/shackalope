import { summarizeBandActivity } from '@inbound/mcp/band-activity/band-activity-summary'
import { summarizeBandConditions } from '@inbound/mcp/band-conditions/band-conditions-summary'
import type { BandActivityOutput } from '@inbound/mcp/band-activity/band-activity-schema'
import type { BandConditions } from '@domain/band-conditions'

export function summarizePropagation(
  conditions: BandConditions,
  activity: BandActivityOutput
): string {
  return [
    summarizeBandConditions(conditions),
    '',
    summarizeBandActivity(activity)
  ].join('\n')
}
