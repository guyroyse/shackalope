import { McpServer } from '@modelcontextprotocol/server'

import { registerDeleteQSL_ImageAction } from '@inbound/mcp/actions/delete-qsl-image'
import { registerSaveQSL_ImageAction } from '@inbound/mcp/actions/save-qsl-image'
import { registerSetStationAction } from '@inbound/mcp/actions/set-station'
import { registerBandActivityQuery } from '@inbound/mcp/queries/band-activity'
import { registerBandConditionsQuery } from '@inbound/mcp/queries/band-conditions'
import { registerQSL_ImageQuery } from '@inbound/mcp/queries/qsl-image'
import { registerSolarImageQuery } from '@inbound/mcp/queries/solar-image'
import { registerStationQuery } from '@inbound/mcp/queries/station'
import { registerBandActivityView } from '@inbound/mcp/views/band-activity/show-band-activity'
import { registerBandConditionsView } from '@inbound/mcp/views/band-conditions/show-band-conditions'
import { registerPropagationView } from '@inbound/mcp/views/propagation/show-propagation'
import { registerQSL_CardView } from '@inbound/mcp/views/qsl-card/show-qsl-card'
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
