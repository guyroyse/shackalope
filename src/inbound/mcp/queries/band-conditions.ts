import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { BAND_CONDITIONS_SCHEMA } from '@inbound/mcp/band-conditions-schema'
import { summarizeBandConditions } from '@inbound/mcp/band-conditions-summary'
import { paragraph } from '@inbound/mcp/paragraph'
import { BAND_CONDITIONS_URI } from '@views/uris'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'

const MIME_TYPE = 'application/json'

const TOOL_DESCRIPTION = paragraph`Gets current HF and VHF propagation
conditions and solar-terrestrial data (solar flux, sunspots, A and K indices,
solar wind, noise) from N0NBH's HamQSL feed, without showing anything to the
user. HF ratings are Good, Fair, or Poor for day and night across band pairs.
Data updates about hourly. To show the conditions to the user, use
show_band_conditions instead.`

export function registerBandConditionsQuery(
  server: McpServer,
  bandConditions: BandConditionsReportingPort
) {
  server.registerResource(
    'band-conditions',
    BAND_CONDITIONS_URI,
    {
      title: 'Band Conditions',
      description:
        "Current HF and VHF band conditions from N0NBH's HamQSL feed",
      mimeType: MIME_TYPE
    },
    async uri => {
      const conditions = await bandConditions.get()
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: MIME_TYPE,
            text: JSON.stringify(conditions)
          }
        ]
      }
    }
  )

  server.registerTool(
    'get_band_conditions',
    {
      title: 'Get Band Conditions',
      description: TOOL_DESCRIPTION,
      inputSchema: z.strictObject({}),
      outputSchema: BAND_CONDITIONS_SCHEMA,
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
