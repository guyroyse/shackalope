import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import { registerStationQuery } from '@inbound/mcp/queries/station'
import { STATION_URI } from '@views/uris'

import type { StationManagementPort } from '@services/station/station-service'

const SERVER_INFO = { name: 'station-query-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'station-query-spec-host', version: '1.0.0' }

const A_FULL_STATION = Station.of({
  callsign: Callsign.parse('W1AW'),
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: GridSquare.parse('FN31pr')
})

const A_SPARSE_STATION = Station.of({
  callsign: Callsign.parse('K1ABC'),
  operatorName: null,
  qth: null,
  grid: null
})

const THE_STATION_RESOURCE = {
  name: 'station',
  uri: 'station://current',
  title: 'Station',
  description: "This station's callsign, operator name, QTH, and grid",
  mimeType: 'application/json'
}

const THE_STATION_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    callsign: { type: 'string' },
    operatorName: { type: ['string', 'null'] },
    qth: { type: ['string', 'null'] },
    grid: { type: ['string', 'null'] }
  },
  required: ['callsign', 'operatorName', 'qth', 'grid'],
  additionalProperties: false
}

const THE_GET_STATION_TOOL = {
  name: 'get_station',
  title: 'Get Station',
  description:
    "Gets this station's details: the operator's callsign, name, QTH, and Maidenhead grid. These appear on QSL cards.",
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {},
    additionalProperties: false
  },
  outputSchema: THE_STATION_JSON_SCHEMA,
  annotations: { readOnlyHint: true }
}

const AN_UNNAMED_ARGUMENT = { callsign: 'K1ABC' }

const THREE_UNNAMED_ARGUMENTS = {
  callsign: 'K1ABC',
  qth: 'Boston, MA',
  grid: 'FN42'
}

const A_LINK_TO_THE_STATION_RESOURCE = {
  type: 'resource_link',
  uri: 'station://current',
  name: 'station',
  mimeType: 'application/json'
}

class FakeStationManagement implements StationManagementPort {
  gets = 0
  #station: Station

  constructor(station: Station) {
    this.#station = station
  }

  async get(): Promise<Station> {
    this.gets++
    return this.#station
  }

  async update(): Promise<Station> {
    throw new Error('the station query never updates the station')
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(station: Station): Promise<Client> {
  return connectManaging(new FakeStationManagement(station))
}

async function connectManaging(
  station: FakeStationManagement
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerStationQuery(server, station)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerStationQuery', () => {
  describe('the station resource', () => {
    it('is listed with its name, URI, title, description, and MIME type', async () => {
      const host = await connectWith(A_FULL_STATION)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_STATION_RESOURCE])
    })

    describe('with every station field set', () => {
      it('reads as the station JSON', async () => {
        const host = await connectWith(A_FULL_STATION)

        const { contents } = await host.readResource({ uri: STATION_URI })

        expect(contents).toEqual([
          {
            uri: 'station://current',
            mimeType: 'application/json',
            text: '{"callsign":"W1AW","operatorName":"Hiram Percy Maxim","qth":"Newington, CT","grid":"FN31pr"}'
          }
        ])
      })
    })

    describe('with only a callsign set', () => {
      it('reads as the station JSON with null fields', async () => {
        const host = await connectWith(A_SPARSE_STATION)

        const { contents } = await host.readResource({ uri: STATION_URI })

        expect(contents).toEqual([
          {
            uri: 'station://current',
            mimeType: 'application/json',
            text: '{"callsign":"K1ABC","operatorName":null,"qth":null,"grid":null}'
          }
        ])
      })
    })
  })

  describe('the get_station tool', () => {
    it('is listed with its title, one-line description, strict input schema, output schema, and read-only hint', async () => {
      const host = await connectWith(A_FULL_STATION)

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_GET_STATION_TOOL])
    })

    describe('with every station field set', () => {
      it('returns a description of the station and a link to the resource', async () => {
        const host = await connectWith(A_FULL_STATION)

        const { content } = await host.callTool({ name: 'get_station' })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'Station W1AW: Hiram Percy Maxim, Newington, CT, grid FN31pr'
          },
          A_LINK_TO_THE_STATION_RESOURCE
        ])
      })

      it('returns the station JSON as structured content', async () => {
        const host = await connectWith(A_FULL_STATION)

        const { structuredContent } = await host.callTool({
          name: 'get_station'
        })

        expect(structuredContent).toEqual({
          callsign: 'W1AW',
          operatorName: 'Hiram Percy Maxim',
          qth: 'Newington, CT',
          grid: 'FN31pr'
        })
      })
    })

    describe('with only a callsign set', () => {
      it('returns the callsign alone and a link to the resource', async () => {
        const host = await connectWith(A_SPARSE_STATION)

        const { content } = await host.callTool({ name: 'get_station' })

        expect(content).toEqual([
          { type: 'text', text: 'Station K1ABC' },
          A_LINK_TO_THE_STATION_RESOURCE
        ])
      })

      it('returns the station JSON with null fields as structured content', async () => {
        const host = await connectWith(A_SPARSE_STATION)

        const { structuredContent } = await host.callTool({
          name: 'get_station'
        })

        expect(structuredContent).toEqual({
          callsign: 'K1ABC',
          operatorName: null,
          qth: null,
          grid: null
        })
      })
    })

    describe('with an argument it does not name', () => {
      it('returns an input validation error result naming the argument', async () => {
        const host = await connectWith(A_FULL_STATION)

        const result = await host.callTool({
          name: 'get_station',
          arguments: AN_UNNAMED_ARGUMENT
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool get_station: Unrecognized key: "callsign"'
            }
          ],
          isError: true
        })
      })

      it('never gets the station', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectManaging(station)

        await host.callTool({
          name: 'get_station',
          arguments: AN_UNNAMED_ARGUMENT
        })

        expect(station.gets).toEqual(0)
      })
    })

    describe('with three arguments it does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectWith(A_FULL_STATION)

        const result = await host.callTool({
          name: 'get_station',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool get_station: Unrecognized keys: "callsign", "qth", "grid"'
            }
          ],
          isError: true
        })
      })

      it('never gets the station', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectManaging(station)

        await host.callTool({
          name: 'get_station',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(station.gets).toEqual(0)
      })
    })
  })
})
