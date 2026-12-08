import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerBandConditionsView } from '@inbound/mcp/views/band-conditions/show-band-conditions'

import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'
import type { BandConditions } from '@domain/band-conditions'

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

const A_MISSING_BAND_CONDITIONS_VIEW_ERROR =
  /^the band-conditions view isn't built; run npm run build$/

const THE_BAND_CONDITIONS_VIEW_RESOURCE = {
  name: 'band-conditions',
  title: 'Band Conditions View',
  uri: 'ui://band-conditions/band-conditions.html',
  description: 'HF band ratings, solar indices, and a live image of the sun',
  mimeType: 'text/html;profile=mcp-app'
}

const NULLABLE_NUMBER = { type: ['number', 'null'] }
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
    updated: {
      type: ['string', 'null'],
      description: 'When HamQSL last updated the data, as an ISO 8601 time'
    },
    solar: {
      type: 'object',
      properties: {
        solarFlux: {
          type: ['number', 'null'],
          description:
            'Solar flux index (SFI); higher favors the upper HF bands'
        },
        sunspots: { type: ['number', 'null'], description: 'Sunspot number' },
        aIndex: {
          type: ['number', 'null'],
          description: "Planetary A index, the day's geomagnetic activity"
        },
        kIndex: {
          type: ['number', 'null'],
          description:
            'Planetary K index, 0 to 9; 5 or more is a geomagnetic storm'
        },
        xray: {
          type: ['string', 'null'],
          description: 'X-ray flux class, e.g. C1.4; M and X mean flares'
        },
        solarWind: {
          type: ['number', 'null'],
          description: 'Solar wind speed in km/s'
        },
        magneticField: {
          type: ['number', 'null'],
          description:
            'Bz in nT; negative (southward) favors geomagnetic storms'
        },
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
    geomagneticField: {
      type: ['string', 'null'],
      description:
        'From Very quiet through Unsettled and Active to Severe storm'
    },
    signalNoise: {
      type: ['string', 'null'],
      description: 'Expected band noise as S-meter units, e.g. S1-S2'
    },
    hf: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          bands: {
            type: 'string',
            description: 'A pair of HF bands rated together, e.g. 80m-40m'
          },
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
          phenomenon: {
            type: 'string',
            description: 'A VHF propagation mode, e.g. E-skip'
          },
          location: {
            type: 'string',
            description: 'Where it applies, e.g. Europe'
          },
          status: {
            type: 'string',
            description: 'What it is doing now, e.g. Band Closed'
          }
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

class FakeBandConditionsReporting implements BandConditionsReportingPort {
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
    it('is listed with its name, title, URI, description, and MCP App MIME type', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_BAND_CONDITIONS_VIEW_RESOURCE])
    })

    it('has no resource templates', async () => {
      const host = await connectReporting(SOME_BAND_CONDITIONS)

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([])
    })

    /* from source, the views folder resolves beside view-resource.ts,
       where no built view ever is, so reading always finds it missing */
    it("rejects reading, saying the view isn't built and how to build it", async () => {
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
