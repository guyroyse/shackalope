import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerBandConditionsView } from '@inbound/mcp/views/band-conditions/show-band-conditions'

import type { BandConditionsReporting } from '@services/band-conditions/band-conditions-service'
import type { BandConditions } from '@services/band-conditions/model'

const SERVER_INFO = { name: 'band-conditions-view-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'band-conditions-view-spec-host', version: '1.0.0' }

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

/* the absolute path differs from machine to machine; the rest doesn't */
const A_MISSING_BAND_CONDITIONS_VIEW_ERROR =
  /^ENOENT: no such file or directory, open '.*\/src\/inbound\/mcp\/views\/views\/band-conditions\/app\/index\.html'$/

/* suspected oddity: registerAppResource takes the title as the resource's
   name, so the listing has no title and never says band-conditions */
const THE_BAND_CONDITIONS_VIEW_RESOURCE = {
  name: 'Band Conditions View',
  uri: 'ui://band-conditions/band-conditions.html',
  description: 'HF band ratings, solar indices, and a live image of the sun',
  mimeType: 'text/html;profile=mcp-app'
}

const NULLABLE_NUMBER = { type: ['number', 'null'] }
const NULLABLE_STRING = { type: ['string', 'null'] }
const A_STRING = { type: 'string' }

const A_BAND_RATING = {
  type: 'string',
  enum: ['Good', 'Fair', 'Poor', 'Unknown']
}

const THE_BAND_CONDITIONS_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    source: A_STRING,
    updated: NULLABLE_STRING,
    solar: {
      type: 'object',
      properties: {
        solarFlux: NULLABLE_NUMBER,
        sunspots: NULLABLE_NUMBER,
        aIndex: NULLABLE_NUMBER,
        kIndex: NULLABLE_NUMBER,
        xray: NULLABLE_STRING,
        solarWind: NULLABLE_NUMBER,
        magneticField: NULLABLE_NUMBER,
        protonFlux: NULLABLE_NUMBER,
        electronFlux: NULLABLE_NUMBER,
        aurora: NULLABLE_NUMBER
      },
      required: [
        'solarFlux',
        'sunspots',
        'aIndex',
        'kIndex',
        'xray',
        'solarWind',
        'magneticField',
        'protonFlux',
        'electronFlux',
        'aurora'
      ],
      additionalProperties: false
    },
    geomagneticField: NULLABLE_STRING,
    signalNoise: NULLABLE_STRING,
    hf: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          bands: A_STRING,
          day: A_BAND_RATING,
          night: A_BAND_RATING
        },
        required: ['bands', 'day', 'night'],
        additionalProperties: false
      }
    },
    vhf: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          phenomenon: A_STRING,
          location: A_STRING,
          status: A_STRING
        },
        required: ['phenomenon', 'location', 'status'],
        additionalProperties: false
      }
    }
  },
  required: [
    'source',
    'updated',
    'solar',
    'geomagneticField',
    'signalNoise',
    'hf',
    'vhf'
  ],
  additionalProperties: false
}

const THE_SHOW_BAND_CONDITIONS_TOOL = {
  name: 'show_band_conditions',
  title: 'Show Band Conditions',
  description:
    "Shows the user current HF and VHF band conditions, solar-terrestrial data, and a live image of the sun, from N0NBH's HamQSL feed and NASA's Solar Dynamics Observatory. Also returns the data, so you can discuss it. Use get_band_conditions if you only need the data.",
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {},
    additionalProperties: false
  },
  outputSchema: THE_BAND_CONDITIONS_JSON_SCHEMA,
  annotations: { readOnlyHint: true, openWorldHint: true },
  _meta: {
    ui: { resourceUri: 'ui://band-conditions/band-conditions.html' },
    'ui/resourceUri': 'ui://band-conditions/band-conditions.html'
  }
}

const THREE_UNNAMED_ARGUMENTS = { band: '20m', hours: 24, mode: 'FT8' }

const THE_SUMMARY_OF_SOME_BAND_CONDITIONS = `Band conditions from N0NBH via HamQSL (hamqsl.com), updated 2026-12-05T17:23:00.000Z
SFI 152, SN 118, A 7, K 2, X-ray C1.4, solar wind 412.5 km/s, Bz -3.2 nT
Geomagnetic field: Quiet; noise: S1-S2

HF:
80m-40m: day Fair, night Good
30m-20m: day Good, night Good
17m-15m: day Good, night Fair

VHF:
Aurora (Northern hemisphere): Band Closed
E-skip (Europe): Band Closed
E-skip (North America): 50MHz ES`

const THE_SUMMARY_OF_SOME_EMPTY_BAND_CONDITIONS = `Band conditions from N0NBH via HamQSL (hamqsl.com), updated n/a
SFI n/a, SN n/a, A n/a, K n/a, X-ray n/a, solar wind n/a km/s, Bz n/a nT
Geomagnetic field: n/a; noise: n/a

HF:

VHF:`

const THE_BAND_CONDITIONS_JSON = {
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

const THE_EMPTY_BAND_CONDITIONS_JSON = {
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

class FakeBandConditionsReporting implements BandConditionsReporting {
  gets = 0
  #outcome: BandConditions | Error

  constructor(outcome: BandConditions | Error) {
    this.#outcome = outcome
  }

  async get(): Promise<BandConditions> {
    this.gets++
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
  registerBandConditionsView(server, bandConditions)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectReporting(outcome: BandConditions | Error): Promise<Client> {
  return connectWith(new FakeBandConditionsReporting(outcome))
}

function showConditions(host: Client) {
  return host.callTool({ name: 'show_band_conditions' })
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerBandConditionsView', () => {
  describe('the band-conditions view resource', () => {
    it('is listed with its name, URI, description, and MCP App MIME type', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_BAND_CONDITIONS_VIEW_RESOURCE])
    })

    it('has no resource templates', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([])
    })

    /* from source, the view folder resolves beside view-resource.ts, where
       no built view ever is, so reading always fails; the message shows
       which view's folder it looked in */
    it('rejects reading, naming the band-conditions view folder it looked in', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const reading = host.readResource({
        uri: 'ui://band-conditions/band-conditions.html'
      })

      await expect(reading).rejects.toThrow(
        A_MISSING_BAND_CONDITIONS_VIEW_ERROR
      )
    })

    it('never gets the conditions when read', async () => {
      const bandConditions = new FakeBandConditionsReporting(
        SOME_BAND_CONDITIONS
      )
      const host = await connectWith(bandConditions)

      await host
        .readResource({ uri: 'ui://band-conditions/band-conditions.html' })
        .catch(() => null)

      expect(bandConditions.gets).toEqual(0)
    })
  })

  describe('the show_band_conditions tool', () => {
    it('is listed with its title, one-line description, strict input schema, output schema, hints, and view URI', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_SHOW_BAND_CONDITIONS_TOOL])
    })

    describe('with full conditions', () => {
      it('returns a summary of the conditions and no link', async () => {
        const host = await connectReporting(SOME_BAND_CONDITIONS)

        const { content } = await showConditions(host)

        expect(content).toEqual([
          { type: 'text', text: THE_SUMMARY_OF_SOME_BAND_CONDITIONS }
        ])
      })

      it('returns the conditions as structured content', async () => {
        const host = await connectReporting(SOME_BAND_CONDITIONS)

        const { structuredContent } = await showConditions(host)

        expect(structuredContent).toEqual(THE_BAND_CONDITIONS_JSON)
      })
    })

    describe('with empty conditions', () => {
      it('returns a summary with n/a for each missing value and no link', async () => {
        const host = await connectReporting(SOME_EMPTY_BAND_CONDITIONS)

        const { content } = await showConditions(host)

        expect(content).toEqual([
          { type: 'text', text: THE_SUMMARY_OF_SOME_EMPTY_BAND_CONDITIONS }
        ])
      })

      it('returns the conditions with null fields as structured content', async () => {
        const host = await connectReporting(SOME_EMPTY_BAND_CONDITIONS)

        const { structuredContent } = await showConditions(host)

        expect(structuredContent).toEqual(THE_EMPTY_BAND_CONDITIONS_JSON)
      })
    })

    describe('with an argument it does not name', () => {
      it('returns an input validation error result naming the argument', async () => {
        const host = await connectReporting(SOME_BAND_CONDITIONS)

        const result = await host.callTool({
          name: 'show_band_conditions',
          arguments: { band: '20m' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_band_conditions: Unrecognized key: "band"'
            }
          ],
          isError: true
        })
      })

      it('never gets the conditions', async () => {
        const bandConditions = new FakeBandConditionsReporting(
          SOME_BAND_CONDITIONS
        )
        const host = await connectWith(bandConditions)

        await host.callTool({
          name: 'show_band_conditions',
          arguments: { band: '20m' }
        })

        expect(bandConditions.gets).toEqual(0)
      })
    })

    describe('with three arguments it does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectReporting(SOME_BAND_CONDITIONS)

        const result = await host.callTool({
          name: 'show_band_conditions',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_band_conditions: Unrecognized keys: "band", "hours", "mode"'
            }
          ],
          isError: true
        })
      })

      it('never gets the conditions', async () => {
        const bandConditions = new FakeBandConditionsReporting(
          SOME_BAND_CONDITIONS
        )
        const host = await connectWith(bandConditions)

        await host.callTool({
          name: 'show_band_conditions',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(bandConditions.gets).toEqual(0)
      })
    })

    describe('when get rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectReporting(A_FETCH_ERROR)

        const result = await showConditions(host)

        expect(result).toEqual({
          content: [
            { type: 'text', text: 'HamQSL responded 503 Service Unavailable' }
          ],
          isError: true
        })
      })
    })
  })
})
