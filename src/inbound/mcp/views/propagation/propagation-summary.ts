import { summarizeBandActivity } from '@inbound/mcp/band-activity/band-activity-summary'
import { summarizeBandConditions } from '@inbound/mcp/band-conditions/band-conditions-summary'
import type { Propagation } from '@domain/propagation'

export function summarizePropagation({
  conditions,
  activity
}: Propagation): string {
  return [
    summarizeBandConditions(conditions),
    '',
    summarizeBandActivity(activity)
  ].join('\n')
}
