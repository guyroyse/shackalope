import type { McpServer } from '@modelcontextprotocol/server'

import { STATION_URI } from '@views/uris'
import type { StationManagementPort } from '@services/station/station-service'

const MIME_TYPE = 'application/json'

export function registerStationResource(
  server: McpServer,
  station: StationManagementPort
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
}
