import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { paragraph } from '@inbound/mcp/paragraph'
import { describeStation } from '@inbound/mcp/station-description'
import { STATION_SCHEMA } from '@inbound/mcp/station-schema'
import { STATION_URI } from '@views/uris'
import type { StationManagementPort } from '@services/station/station-service'

const MIME_TYPE = 'application/json'

const DESCRIPTION = paragraph`Updates this station's details. Only the
fields given are changed; pass an empty string to clear one.`

export function registerSetStationAction(
  server: McpServer,
  station: StationManagementPort
) {
  server.registerTool(
    'set_station',
    {
      title: 'Set Station',
      description: DESCRIPTION,
      inputSchema: z.strictObject({
        callsign: z.string().optional().describe("The operator's callsign"),
        operatorName: z.string().optional().describe("The operator's name"),
        qth: z
          .string()
          .optional()
          .describe('Station location, e.g. "Columbus, OH"'),
        grid: z
          .string()
          .optional()
          .describe('Maidenhead grid locator, e.g. EN80 or EN80ab')
      }),
      outputSchema: STATION_SCHEMA,
      annotations: { idempotentHint: true }
    },
    async update => {
      const updated = await station.update(update)
      return {
        content: [
          { type: 'text', text: describeStation(updated) },
          {
            type: 'resource_link',
            uri: STATION_URI,
            name: 'station',
            mimeType: MIME_TYPE
          }
        ],
        structuredContent: updated.toJSON()
      }
    }
  )
}
