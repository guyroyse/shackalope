import { McpServer } from '@modelcontextprotocol/server'

import { registerBandActivityResource } from './band-activity/band-activity'
import { registerGetBandActivityTool } from './band-activity/get-band-activity'
import { registerBandConditionsResource } from './band-conditions/band-conditions'
import { registerGetBandConditionsTool } from './band-conditions/get-band-conditions'
import { registerDeleteQSL_ImageTool } from './qsl-images/delete-qsl-image'
import { registerListQSL_ImagesTool } from './qsl-images/list-qsl-images'
import { registerQSL_ImageResource } from './qsl-images/qsl-image'
import { registerSaveQSL_ImageTool } from './qsl-images/save-qsl-image'
import { registerSolarImageResource } from './solar-images/solar-image'
import { registerGetStationTool } from './station/get-station'
import { registerSetStationTool } from './station/set-station'
import { registerStationResource } from './station/station'
import { registerBandActivityView } from './views/band-activity/show-band-activity'
import { registerBandConditionsView } from './views/band-conditions/show-band-conditions'
import { registerPropagationView } from './views/propagation/show-propagation'
import { registerQSL_CardView } from './views/qsl-card/show-qsl-card'
import type { Services } from '@services/services'

export function buildMcpServer(services: Services): McpServer {
  const server = new McpServer({ name: 'shackalope', version: '1.0.0' })

  /* resources, with a tool where the model needs one */
  registerBandConditionsResource(server, services.bandConditions)
  registerGetBandConditionsTool(server, services.bandConditions)
  registerBandActivityResource(server, services.bandActivity)
  registerGetBandActivityTool(server, services.bandActivity)
  registerStationResource(server, services.station)
  registerGetStationTool(server, services.station)
  registerSolarImageResource(server, services.solarImages)
  registerQSL_ImageResource(server, services.cardImages)
  registerListQSL_ImagesTool(server, services.cardImages)

  /* tools with side effects */
  registerSetStationTool(server, services.station)
  registerSaveQSL_ImageTool(server, services.cardImages)
  registerDeleteQSL_ImageTool(server, services.cardImages)

  /* views: a show tool plus the UI resource it opens */
  registerBandConditionsView(server, services.bandConditions)
  registerBandActivityView(server, services.bandActivity)
  registerPropagationView(
    server,
    services.bandConditions,
    services.bandActivity
  )
  registerQSL_CardView(server, services.cardImages, services.station)

  return server
}
