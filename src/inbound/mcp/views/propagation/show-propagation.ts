import type { McpServer } from '@modelcontextprotocol/server'
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server'
import { z } from 'zod'

import { BAND_ACTIVITY_SCHEMA } from '@inbound/mcp/band-activity/band-activity-schema'
import { BAND_CONDITIONS_SCHEMA } from '@inbound/mcp/band-conditions/band-conditions-schema'
import { nodent } from '@inbound/mcp/nodent'
import { registerViewResource } from '@inbound/mcp/views/view-resource'
import { PROPAGATION_VIEW_URI } from '@views/uris'
import { summarizePropagation } from './propagation-summary'
import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'
import type { Propagation } from '@domain/propagation'

const DESCRIPTION = nodent`
  Shows the user a compact propagation panel: the key solar-terrestrial
  readouts, highlighted when they're disruptive, the HF band ratings from
  N0NBH's HamQSL, and a live strip of how many stations PSKReporter receivers
  near this station are hearing on each band. The activity strip keeps itself up
  to date and needs the station's grid. Also returns the data, so you can
  discuss it. For the full detail, use show_band_conditions or
  show_band_activity instead.
`

const PROPAGATION_SCHEMA = z.object({
  conditions: BAND_CONDITIONS_SCHEMA,
  activity: BAND_ACTIVITY_SCHEMA
})

export function registerPropagationView(
  server: McpServer,
  bandConditions: BandConditionsReportingPort,
  bandActivity: BandActivityMonitoringPort
) {
  registerAppTool(
    server,
    'show_propagation',
    {
      title: 'Show Propagation',
      description: DESCRIPTION,
      inputSchema: z.strictObject({}),
      outputSchema: PROPAGATION_SCHEMA,
      annotations: { readOnlyHint: true, openWorldHint: true },
      _meta: { ui: { resourceUri: PROPAGATION_VIEW_URI } }
    },
    async () => {
      const [conditions, activity] = await Promise.all([
        bandConditions.get(),
        bandActivity.snapshot()
      ])
      const propagation: Propagation = { conditions, activity }

      return {
        content: [{ type: 'text', text: summarizePropagation(propagation) }],
        structuredContent: propagation
      }
    }
  )

  registerViewResource(server, {
    name: 'propagation',
    uri: PROPAGATION_VIEW_URI,
    title: 'Propagation View',
    description: 'Solar readouts, HF ratings, and live activity by band'
  })
}
