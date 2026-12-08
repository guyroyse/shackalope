import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerBandConditionsResource } from '@inbound/mcp/band-conditions/band-conditions'

import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'
import type { BandConditions } from '@domain/band-conditions'

const SERVER_INFO = { name: 'band-conditions-resource-spec', version: '1.0.0' }
const CLIENT_INFO = {
  name: 'band-conditions-resource-spec-host',
  version: '1.0.0'
}

/* what HamQSL_Source makes of a full feed */
const SOME_BAND_CONDITIONS: BandConditions = {
  source: 'N0NBH via HamQSL (hamqsl.com)',
  updated: '2026-12-05T17:23:00.000Z',
  solar: {
    solarFlux: 152,
    sunspots: 118,
    aIndex: 7,
    kIndex: 2,
    xray: 'C1.4',
    solarWind: 412.5,
    magneticField: -3.2,
    protonFlux: 1200,
    electronFlux: 3400,
    aurora: 5
  },
  geomagneticField: 'Quiet',
  signalNoise: 'S1-S2',
  hf: [
    { bands: '80m-40m', day: 'Fair', night: 'Good' },
    { bands: '30m-20m', day: 'Good', night: 'Good' },
    { bands: '17m-15m', day: 'Good', night: 'Fair' }
  ],
  vhf: [
    {
      phenomenon: 'Aurora',
      location: 'Northern hemisphere',
      status: 'Band Closed'
    },
    { phenomenon: 'E-skip', location: 'Europe', status: 'Band Closed' },
    { phenomenon: 'E-skip', location: 'North America', status: '50MHz ES' }
  ]
}

/* what HamQSL_Source makes of a feed with nothing in it but <solardata> */
const SOME_EMPTY_BAND_CONDITIONS: BandConditions = {
  source: 'N0NBH via HamQSL (hamqsl.com)',
  updated: null,
  solar: {
    solarFlux: null,
    sunspots: null,
    aIndex: null,
    kIndex: null,
    xray: null,
    solarWind: null,
    magneticField: null,
    protonFlux: null,
    electronFlux: null,
    aurora: null
  },
  geomagneticField: null,
  signalNoise: null,
  hf: [],
  vhf: []
}

/* what HamQSL_Source throws when the site is down */
const A_FETCH_ERROR = new Error('HamQSL responded 503 Service Unavailable')

const THE_BAND_CONDITIONS_RESOURCE = {
  name: 'band-conditions',
  uri: 'band-conditions://current',
  title: 'Band Conditions',
  description: "Current HF and VHF band conditions from N0NBH's HamQSL feed",
  mimeType: 'application/json'
}

class FakeBandConditionsReporting implements BandConditionsReportingPort {
  #outcome: BandConditions | Error

  constructor(outcome: BandConditions | Error) {
    this.#outcome = outcome
  }

  async get(): Promise<BandConditions> {
    if (this.#outcome instanceof Error) throw this.#outcome
    return this.#outcome
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(
  bandConditions: FakeBandConditionsReporting
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerBandConditionsResource(server, bandConditions)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectReporting(outcome: BandConditions | Error): Promise<Client> {
  return connectWith(new FakeBandConditionsReporting(outcome))
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerBandConditionsResource', () => {
  describe('the band-conditions resource', () => {
    it('is listed with its name, URI, title, description, and MIME type', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_BAND_CONDITIONS_RESOURCE])
    })

    it('has no resource templates', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([])
    })

    describe('with full conditions', () => {
      it('reads as the conditions JSON', async () => {
        const host = await connectReporting(SOME_BAND_CONDITIONS)

        const { contents } = await host.readResource({
          uri: 'band-conditions://current'
        })

        expect(contents).toEqual([
          {
            uri: 'band-conditions://current',
            mimeType: 'application/json',
            text: '{"source":"N0NBH via HamQSL (hamqsl.com)","updated":"2026-12-05T17:23:00.000Z","solar":{"solarFlux":152,"sunspots":118,"aIndex":7,"kIndex":2,"xray":"C1.4","solarWind":412.5,"magneticField":-3.2,"protonFlux":1200,"electronFlux":3400,"aurora":5},"geomagneticField":"Quiet","signalNoise":"S1-S2","hf":[{"bands":"80m-40m","day":"Fair","night":"Good"},{"bands":"30m-20m","day":"Good","night":"Good"},{"bands":"17m-15m","day":"Good","night":"Fair"}],"vhf":[{"phenomenon":"Aurora","location":"Northern hemisphere","status":"Band Closed"},{"phenomenon":"E-skip","location":"Europe","status":"Band Closed"},{"phenomenon":"E-skip","location":"North America","status":"50MHz ES"}]}'
          }
        ])
      })
    })

    describe('with empty conditions', () => {
      it('reads as the conditions JSON with null fields', async () => {
        const host = await connectReporting(SOME_EMPTY_BAND_CONDITIONS)

        const { contents } = await host.readResource({
          uri: 'band-conditions://current'
        })

        expect(contents).toEqual([
          {
            uri: 'band-conditions://current',
            mimeType: 'application/json',
            text: '{"source":"N0NBH via HamQSL (hamqsl.com)","updated":null,"solar":{"solarFlux":null,"sunspots":null,"aIndex":null,"kIndex":null,"xray":null,"solarWind":null,"magneticField":null,"protonFlux":null,"electronFlux":null,"aurora":null},"geomagneticField":null,"signalNoise":null,"hf":[],"vhf":[]}'
          }
        ])
      })
    })

    describe('when get rejects', () => {
      it('rejects reading with the error get throws', async () => {
        const host = await connectReporting(A_FETCH_ERROR)

        const reading = host.readResource({ uri: 'band-conditions://current' })

        await expect(reading).rejects.toThrow(
          'HamQSL responded 503 Service Unavailable'
        )
      })
    })
  })
})
