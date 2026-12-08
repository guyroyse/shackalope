import type { McpServer } from '@modelcontextprotocol/server'

import { BAND_CONDITIONS_URI } from '@views/uris'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'

const MIME_TYPE = 'application/json'

export function registerBandConditionsResource(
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
}
