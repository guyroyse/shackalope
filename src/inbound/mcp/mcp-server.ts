import { McpServer } from '@modelcontextprotocol/server'

import { registerDeleteQSL_ImageAction } from './actions/delete-qsl-image'
import { registerSaveQSL_ImageAction } from './actions/save-qsl-image'
import { registerSetStationAction } from './actions/set-station'
import { registerBandActivityQuery } from './queries/band-activity'
import { registerBandConditionsQuery } from './queries/band-conditions'
import { registerQSL_ImageQuery } from './queries/qsl-image'
import { registerSolarImageQuery } from './queries/solar-image'
import { registerStationQuery } from './queries/station'
import { registerBandActivityView } from './views/band-activity/show-band-activity'
import { registerBandConditionsView } from './views/band-conditions/show-band-conditions'
import { registerPropagationView } from './views/propagation/show-propagation'
import { registerQSL_CardView } from './views/qsl-card/show-qsl-card'
import type { Services } from '@services/services'

export function buildMcpServer(services: Services): McpServer {
  const server = new McpServer({ name: 'shackalope', version: '1.0.0' })

  /* queries: read-only, each a resource with an optional tool for the model */
  registerBandConditionsQuery(server, services.bandConditions)
  registerBandActivityQuery(server, services.bandActivity)
  registerStationQuery(server, services.station)
  registerSolarImageQuery(server, services.solarImages)
  registerQSL_ImageQuery(server, services.cardImages)

  /* actions: tools with side effects */
  registerSetStationAction(server, services.station)
  registerSaveQSL_ImageAction(server, services.cardImages)
  registerDeleteQSL_ImageAction(server, services.cardImages)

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
