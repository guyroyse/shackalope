import type { McpServer } from '@modelcontextprotocol/server'

import { nodent } from '@inbound/mcp/nodent'
import { VoidInputSchema } from '@inbound/mcp/void-input-schema'
import { BAND_CONDITIONS_URI } from '@views/uris'
import { BandConditionsOutputSchema } from './band-conditions-schema'
import { summarizeBandConditions } from './band-conditions-summary'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'

const MIME_TYPE = 'application/json'

const DESCRIPTION = nodent`
  Gets current HF and VHF propagation conditions and solar-terrestrial data
  (solar flux, sunspots, A and K indices, solar wind, noise) from N0NBH's HamQSL
  feed, without showing anything to the user. HF ratings are Good, Fair, or Poor
  for day and night across band pairs. Data updates about hourly. To show the
  conditions to the user, use show_band_conditions instead.
`

export function registerGetBandConditionsTool(
  server: McpServer,
  bandConditions: BandConditionsReportingPort
) {
  server.registerTool(
    'get_band_conditions',
    {
      title: 'Get Band Conditions',
      description: DESCRIPTION,
      inputSchema: VoidInputSchema,
      outputSchema: BandConditionsOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true }
    },
    async () => {
      const conditions = await bandConditions.get()
      return {
        content: [
          { type: 'text', text: summarizeBandConditions(conditions) },
          {
            type: 'resource_link',
            uri: BAND_CONDITIONS_URI,
            name: 'band-conditions',
            mimeType: MIME_TYPE
          }
        ],
        structuredContent: conditions
      }
    }
  )
}
