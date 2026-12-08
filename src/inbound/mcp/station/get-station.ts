import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { paragraph } from '@inbound/mcp/paragraph'
import { STATION_URI } from '@views/uris'
import { describeStation } from './station-description'
import { STATION_SCHEMA } from './station-schema'
import type { StationManagementPort } from '@services/station/station-service'

const MIME_TYPE = 'application/json'

const DESCRIPTION = paragraph`Gets this station's details: the operator's
callsign, name, QTH, and Maidenhead grid. These appear on QSL cards.`

export function registerGetStationTool(
  server: McpServer,
  station: StationManagementPort
) {
  server.registerTool(
    'get_station',
    {
      title: 'Get Station',
      description: DESCRIPTION,
      inputSchema: z.strictObject({}),
      outputSchema: STATION_SCHEMA,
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
