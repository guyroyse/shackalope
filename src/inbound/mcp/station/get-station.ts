import type { McpServer } from '@modelcontextprotocol/server'

import { nodent } from '@inbound/mcp/nodent'
import { VoidInputSchema } from '@inbound/mcp/void-input-schema'
import { STATION_URI } from '@views/uris'
import { describeStation } from './station-description'
import { StationOutputSchema } from './station-schema'
import type { StationManagementPort } from '@services/station/station-service'

const MIME_TYPE = 'application/json'

const DESCRIPTION = nodent`
  Gets this station's details: the operator's callsign, name, QTH, and
  Maidenhead grid. These appear on QSL cards.
`

export function registerGetStationTool(
  server: McpServer,
  station: StationManagementPort
) {
  server.registerTool(
    'get_station',
    {
      title: 'Get Station',
      description: DESCRIPTION,
      inputSchema: VoidInputSchema,
      outputSchema: StationOutputSchema,
      annotations: { readOnlyHint: true }
    },
    async () => {
      const current = await station.get()
      return {
        content: [
          { type: 'text', text: describeStation(current) },
          {
            type: 'resource_link',
            uri: STATION_URI,
            name: 'station',
            mimeType: MIME_TYPE
          }
        ],
        structuredContent: current.toJSON()
      }
    }
  )
}
