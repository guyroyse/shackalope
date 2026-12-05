import { summarizeBandActivity } from '@inbound/mcp/band-activity-summary'
import { summarizeBandConditions } from '@inbound/mcp/band-conditions-summary'
import type { Propagation } from '@services/propagation/model'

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
