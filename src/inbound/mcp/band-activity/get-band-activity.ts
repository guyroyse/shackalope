import type { McpServer } from '@modelcontextprotocol/server'

import { nodent } from '@inbound/mcp/nodent'
import { VoidInputSchema } from '@inbound/mcp/void-input-schema'
import { BAND_ACTIVITY_URI } from '@views/uris'
import { toBandActivityOutput } from './band-activity-output'
import { BandActivityOutputSchema } from './band-activity-schema'
import { summarizeBandActivity } from './band-activity-summary'
import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'

const MIME_TYPE = 'application/json'

const DESCRIPTION = nodent`
  Gets live band activity near this station, without showing anything to the
  user: which bands are carrying signals from which continents right now, as
  heard by PSKReporter receivers within 250 miles of the station's grid over the
  last 15 minutes. Counts stations per band and continent, with the strongest
  signal in each. This is observed propagation, mostly FT8 and other digital
  modes, so a quiet band may be closed or just unused. The first call starts
  listening, and the picture fills in over the next 15 minutes. Needs the
  station's grid (see set_station). To show the activity to the user, use
  show_band_activity instead.
`

export function registerGetBandActivityTool(
  server: McpServer,
  bandActivity: BandActivityMonitoringPort
) {
  server.registerTool(
    'get_band_activity',
    {
      title: 'Get Band Activity',
      description: DESCRIPTION,
      inputSchema: VoidInputSchema,
      outputSchema: BandActivityOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true }
    },
    async () => {
      const activity = toBandActivityOutput(await bandActivity.snapshot())
      return {
        content: [
          {
            type: 'text',
            text: summarizeBandActivity(activity)
          },
          {
            type: 'resource_link',
            uri: BAND_ACTIVITY_URI,
            name: 'band-activity',
            mimeType: MIME_TYPE
          }
        ],
        structuredContent: activity
      }
    }
  )
}
