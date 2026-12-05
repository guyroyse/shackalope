import { McpServer } from '@modelcontextprotocol/server'

import { registerDeleteQSL_ImageAction } from '@inbound/mcp/actions/delete-qsl-image'
import { registerSaveQSL_ImageAction } from '@inbound/mcp/actions/save-qsl-image'
import { registerSetStationAction } from '@inbound/mcp/actions/set-station'
import { registerQSL_ImageQuery } from '@inbound/mcp/queries/qsl-image'
import { registerStationQuery } from '@inbound/mcp/queries/station'
import { registerQSL_CardView } from '@inbound/mcp/views/qsl-card/show-qsl-card'
import type { Services } from '@services/services'

import { registerBandActivityQuery } from './queries/band-activity'
import { registerBandConditionsQuery } from './queries/band-conditions'
import { registerSolarImageQuery } from './queries/solar-image'
import { registerBandActivityView } from './views/band-activity/show-band-activity'
import { registerBandConditionsView } from './views/band-conditions/show-band-conditions'
import { registerPropagationView } from './views/propagation/show-propagation'

export function buildMcpServer(services: Services): McpServer {
  const server = new McpServer({ name: 'shackalope', version: '1.0.0' })

  /* queries: read-only, each a resource with an optional tool for the model */
  registerBandConditionsQuery(server, services)
  registerBandActivityQuery(server, services)
  registerStationQuery(server, services.station)
  registerSolarImageQuery(server, services)
  registerQSL_ImageQuery(server, services.cardImages)

  /* actions: tools with side effects */
  registerSetStationAction(server, services.station)
  registerSaveQSL_ImageAction(server, services.cardImages)
  registerDeleteQSL_ImageAction(server, services.cardImages)

  /* views: a show tool plus the UI resource it opens */
  registerBandConditionsView(server, services)
  registerBandActivityView(server, services)
  registerPropagationView(server, services)
  registerQSL_CardView(server, services.cardImages, services.station)

  return server
}
