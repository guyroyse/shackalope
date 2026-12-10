import type { McpServer } from '@modelcontextprotocol/server'

import { BAND_ACTIVITY_URI } from '@views/uris'
import { toBandActivityOutput } from './band-activity-output'
import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'

const MIME_TYPE = 'application/json'

export function registerBandActivityResource(
  server: McpServer,
  bandActivity: BandActivityMonitoringPort
) {
  server.registerResource(
    'band-activity',
    BAND_ACTIVITY_URI,
    {
      title: 'Band Activity',
      description: 'Live band activity by continent near this station',
      mimeType: MIME_TYPE
    },
    async uri => {
      const activity = toBandActivityOutput(await bandActivity.snapshot())
      return {
        contents: [
          { uri: uri.href, mimeType: MIME_TYPE, text: JSON.stringify(activity) }
        ]
      }
    }
  )
}
