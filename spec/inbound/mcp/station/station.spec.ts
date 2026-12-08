import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import { registerStationResource } from '@inbound/mcp/station/station'
import { STATION_URI } from '@views/uris'

import type { StationManagementPort } from '@services/station/station-service'

const SERVER_INFO = { name: 'station-resource-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'station-resource-spec-host', version: '1.0.0' }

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

class FakeStationManagement implements StationManagementPort {
  #station: Station

  constructor(station: Station) {
    this.#station = station
  }

  async get(): Promise<Station> {
    return this.#station
  }

  async update(): Promise<Station> {
    throw new Error('the station resource never updates the station')
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(station: Station): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerStationResource(server, new FakeStationManagement(station))
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerStationResource', () => {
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
})
