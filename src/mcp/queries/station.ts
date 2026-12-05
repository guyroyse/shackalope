import type { McpServer } from '@modelcontextprotocol/server'

import { STATION_URI } from '@mcp/uris'
import type { StationManagement } from '@services/station/station-service'
import { describeStation } from '@services/station/station-service'

const MIME_TYPE = 'application/json'

const TOOL_DESCRIPTION = `Gets this station's details: the operator's
callsign, name, QTH, and Maidenhead grid. These appear on QSL cards.`

export function registerStationQuery(
  server: McpServer,
  station: StationManagement
) {
  server.registerResource(
    'station',
    STATION_URI,
    {
      title: 'Station',
      description: "This station's callsign, operator name, QTH, and grid",
      mimeType: MIME_TYPE
    },
    async uri => {
      const current = await station.get()
      return {
        contents: [
          { uri: uri.href, mimeType: MIME_TYPE, text: JSON.stringify(current) }
        ]
      }
    }
  )

  server.registerTool(
    'get_station',
    {
      title: 'Get Station',
      description: TOOL_DESCRIPTION,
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
