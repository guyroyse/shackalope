import type { McpServer } from '@modelcontextprotocol/server'
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server'

import { BandConditionsOutputSchema } from '@inbound/mcp/band-conditions/band-conditions-schema'
import { summarizeBandConditions } from '@inbound/mcp/band-conditions/band-conditions-summary'
import { nodent } from '@inbound/mcp/nodent'
import { registerViewResource } from '@inbound/mcp/views/view-resource'
import { VoidInputSchema } from '@inbound/mcp/void-input-schema'
import { BAND_CONDITIONS_VIEW_URI } from '@views/uris'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'

const DESCRIPTION = nodent`
  Shows the user current HF and VHF band conditions, solar-terrestrial data, and
  a live image of the sun, from N0NBH's HamQSL feed and NASA's Solar Dynamics
  Observatory. Also returns the data, so you can discuss it. Use
  get_band_conditions if you only need the data.
`

export function registerBandConditionsView(
  server: McpServer,
  bandConditions: BandConditionsReportingPort
) {
  registerAppTool(
    server,
    'show_band_conditions',
    {
      title: 'Show Band Conditions',
      description: DESCRIPTION,
      inputSchema: VoidInputSchema,
      outputSchema: BandConditionsOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
      _meta: { ui: { resourceUri: BAND_CONDITIONS_VIEW_URI } }
    },
    async () => {
      const conditions = await bandConditions.get()
      return {
        content: [{ type: 'text', text: summarizeBandConditions(conditions) }],
        structuredContent: conditions
      }
    }
  )

  registerViewResource(server, {
    name: 'band-conditions',
    uri: BAND_CONDITIONS_VIEW_URI,
    title: 'Band Conditions View',
    description: 'HF band ratings, solar indices, and a live image of the sun'
  })
}
