import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import type { StationChanges } from '@domain/station'
import { registerSetStationTool } from '@inbound/mcp/station/set-station'
import type { StationManagementPort } from '@services/station/station-service'

const SERVER_INFO = { name: 'set-station-tool-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'set-station-tool-spec-host', version: '1.0.0' }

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

const ALL_FOUR_FIELDS = {
  callsign: 'W1AW',
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: 'FN31pr'
}

const EVERY_FIELD_EMPTY = { callsign: '', operatorName: '', qth: '', grid: '' }

const A_CALLSIGN_AND_A_BAND = { callsign: 'W1AW', band: '20m' }

const THREE_UNNAMED_FIELDS = { band: '20m', mode: 'FT8', power: '100' }

/* the message Callsign.parse throws, which the real service passes on */
const A_CALLSIGN_ERROR = new Error(`"W1@W" doesn't look like a callsign`)

const THE_SET_STATION_TOOL = {
  name: 'set_station',
  title: 'Set Station',
  description:
    "Updates this station's details. Only the fields given are changed; pass an empty string to clear one.",
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      callsign: { type: 'string', description: "The operator's callsign" },
      operatorName: { type: 'string', description: "The operator's name" },
      qth: {
        type: 'string',
        description: 'Station location, e.g. "Columbus, OH"'
      },
      grid: {
        type: 'string',
        description: 'Maidenhead grid locator, e.g. EN80 or EN80ab'
      }
    },
    additionalProperties: false
  },
  outputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      callsign: { type: 'string' },
      operatorName: { type: ['string', 'null'] },
      qth: {
        type: ['string', 'null'],
        description: "The station's location, e.g. a town"
      },
      grid: {
        type: ['string', 'null'],
        description: 'Maidenhead grid locator, e.g. FN31pr'
      }
    },
    required: ['callsign', 'operatorName', 'qth', 'grid'],
    additionalProperties: false
  },
  annotations: { idempotentHint: true }
}

const A_LINK_TO_THE_STATION_RESOURCE = {
  type: 'resource_link',
  uri: 'station://current',
  name: 'station',
  mimeType: 'application/json'
}

class FakeStationManagement implements StationManagementPort {
  readonly received: StationChanges[] = []
  #outcome: Station | Error

  constructor(outcome: Station | Error) {
    this.#outcome = outcome
  }

  async get(): Promise<Station> {
    throw new Error('the set_station tool never gets the station')
  }

  async update(changes: StationChanges): Promise<Station> {
    this.received.push(changes)
    if (this.#outcome instanceof Error) throw this.#outcome
    return this.#outcome
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(station: FakeStationManagement): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerSetStationTool(server, station)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerSetStationTool', () => {
  describe('the set_station tool', () => {
    it('is listed with its title, one-line description, strict input schema, output schema, and idempotent hint', async () => {
      const host = await connectWith(new FakeStationManagement(A_FULL_STATION))

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_SET_STATION_TOOL])
    })

    describe('with no fields', () => {
      it('passes update no changes', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({ name: 'set_station' })

        expect(station.received).toEqual([{}])
      })
    })

    describe('with only a callsign', () => {
      it('passes update the callsign alone', async () => {
        const station = new FakeStationManagement(A_SPARSE_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: { callsign: 'K1ABC' }
        })

        expect(station.received).toEqual([{ callsign: 'K1ABC' }])
      })
    })

    describe('with all four fields', () => {
      it('passes update all four', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({ name: 'set_station', arguments: ALL_FOUR_FIELDS })

        expect(station.received).toEqual([
          {
            callsign: 'W1AW',
            operatorName: 'Hiram Percy Maxim',
            qth: 'Newington, CT',
            grid: 'FN31pr'
          }
        ])
      })
    })

    describe('with every field an empty string', () => {
      it('passes update the empty strings', async () => {
        const station = new FakeStationManagement(A_SPARSE_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: EVERY_FIELD_EMPTY
        })

        expect(station.received).toEqual([
          { callsign: '', operatorName: '', qth: '', grid: '' }
        ])
      })
    })

    describe('with a field the schema does not name', () => {
      it('returns an input validation error result naming the field', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const result = await host.callTool({
          name: 'set_station',
          arguments: { band: '20m' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool set_station: Unrecognized key: "band"'
            }
          ],
          isError: true
        })
      })

      it('never calls update', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: { band: '20m' }
        })

        expect(station.received).toEqual([])
      })
    })

    describe('with a misspelled field', () => {
      it('returns an input validation error result naming the misspelling', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const result = await host.callTool({
          name: 'set_station',
          arguments: { call_sign: 'W1AW' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool set_station: Unrecognized key: "call_sign"'
            }
          ],
          isError: true
        })
      })

      it('never calls update', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: { call_sign: 'W1AW' }
        })

        expect(station.received).toEqual([])
      })
    })

    describe('with a named field and a field the schema does not name', () => {
      it('returns an input validation error result naming the unnamed field', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const result = await host.callTool({
          name: 'set_station',
          arguments: A_CALLSIGN_AND_A_BAND
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool set_station: Unrecognized key: "band"'
            }
          ],
          isError: true
        })
      })

      it('never calls update', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: A_CALLSIGN_AND_A_BAND
        })

        expect(station.received).toEqual([])
      })
    })

    describe('with three fields the schema does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const result = await host.callTool({
          name: 'set_station',
          arguments: THREE_UNNAMED_FIELDS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool set_station: Unrecognized keys: "band", "mode", "power"'
            }
          ],
          isError: true
        })
      })

      it('never calls update', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: THREE_UNNAMED_FIELDS
        })

        expect(station.received).toEqual([])
      })
    })

    describe('when update returns a station with every field set', () => {
      it('returns a description of the station and a link to the resource', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const { content } = await host.callTool({
          name: 'set_station',
          arguments: ALL_FOUR_FIELDS
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'Station W1AW: Hiram Percy Maxim, Newington, CT, grid FN31pr'
          },
          A_LINK_TO_THE_STATION_RESOURCE
        ])
      })

      it('returns the station JSON as structured content', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const { structuredContent } = await host.callTool({
          name: 'set_station',
          arguments: ALL_FOUR_FIELDS
        })

        expect(structuredContent).toEqual({
          callsign: 'W1AW',
          operatorName: 'Hiram Percy Maxim',
          qth: 'Newington, CT',
          grid: 'FN31pr'
        })
      })
    })

    describe('when update returns a station with only a callsign set', () => {
      it('returns the callsign alone and a link to the resource', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_SPARSE_STATION)
        )

        const { content } = await host.callTool({
          name: 'set_station',
          arguments: EVERY_FIELD_EMPTY
        })

        expect(content).toEqual([
          { type: 'text', text: 'Station K1ABC' },
          A_LINK_TO_THE_STATION_RESOURCE
        ])
      })

      it('returns the station JSON with null fields as structured content', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_SPARSE_STATION)
        )

        const { structuredContent } = await host.callTool({
          name: 'set_station',
          arguments: EVERY_FIELD_EMPTY
        })

        expect(structuredContent).toEqual({
          callsign: 'K1ABC',
          operatorName: null,
          qth: null,
          grid: null
        })
      })
    })

    describe('when update rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_CALLSIGN_ERROR)
        )

        const result = await host.callTool({
          name: 'set_station',
          arguments: { callsign: 'W1@W' }
        })

        expect(result).toEqual({
          content: [
            { type: 'text', text: `"W1@W" doesn't look like a callsign` }
          ],
          isError: true
        })
      })
    })

    describe('with a number for the callsign', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION)
        )

        const result = await host.callTool({
          name: 'set_station',
          arguments: { callsign: 42 }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool set_station: callsign: Invalid input: expected string, received number'
            }
          ],
          isError: true
        })
      })

      it('never calls update', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(station)

        await host.callTool({
          name: 'set_station',
          arguments: { callsign: 42 }
        })

        expect(station.received).toEqual([])
      })
    })
  })
})
