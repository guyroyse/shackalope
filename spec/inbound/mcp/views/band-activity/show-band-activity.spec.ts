import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { BANDS } from '@domain/band'
import type { Band } from '@domain/band'
import { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'
import { GridSquare } from '@domain/grid-square'
import { registerBandActivityView } from '@inbound/mcp/views/band-activity/show-band-activity'

import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'
import type {
  ActivityCell,
  BandActivity,
  ReceiverArea
} from '@domain/band-activity'

const SERVER_INFO = { name: 'band-activity-view-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'band-activity-view-spec-host', version: '1.0.0' }

const THE_SOURCE = 'PSKReporter (pskreporter.info), via its MQTT feed'

const ALL_BANDS: Band[] = [
  '160m',
  '80m',
  '60m',
  '40m',
  '30m',
  '20m',
  '17m',
  '15m',
  '12m',
  '10m',
  '6m'
]

const ALL_CONTINENTS: BandActivity['continents'] = [
  'NA',
  'SA',
  'EU',
  'AF',
  'AS',
  'OC'
]

const A_20M_EUROPE_CELL: ActivityCell = {
  band: '20m',
  continent: 'EU',
  reports: 12,
  stations: 5,
  strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -7 },
  lastHeard: '2026-12-05T18:41:00.000Z'
}

const A_20M_NORTH_AMERICA_CELL: ActivityCell = {
  band: '20m',
  continent: 'NA',
  reports: 30,
  stations: 9,
  strongest: { callsign: 'K1ABC', grid: 'FN42', snr: 4 },
  lastHeard: '2026-12-05T18:42:30.000Z'
}

const A_40M_SOUTH_AMERICA_CELL: ActivityCell = {
  band: '40m',
  continent: 'SA',
  reports: 1,
  stations: 1,
  strongest: { callsign: 'PY2XYZ', grid: 'GG66', snr: 0 },
  lastHeard: '2026-12-05T18:39:00.000Z'
}

/* the center of FN31pr, near enough; it never reaches the wire */
const AN_AREA_AROUND_FN31PR: ReceiverArea = {
  grid: GridSquare.parse('FN31pr'),
  center: Coordinates.of(41.729167, -72.708333),
  radius: Distance.miles(250)
}

/* what BandActivityService returns when the station has no grid */
const SOME_ACTIVITY_WITHOUT_A_GRID: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: null,
  feed: null,
  listeningSince: null,
  receivers: 0,
  bands: ALL_BANDS,
  continents: ALL_CONTINENTS,
  cells: []
}

/* what BandActivityService returns on the first snapshot */
const SOME_ACTIVITY_JUST_CONNECTING: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: AN_AREA_AROUND_FN31PR,
  feed: 'connecting',
  listeningSince: '2026-12-05T18:42:37.512Z',
  receivers: 0,
  bands: ALL_BANDS,
  continents: ALL_CONTINENTS,
  cells: []
}

/* what BandActivityService returns after listening a full window */
const SOME_ACTIVITY_HEARD: BandActivity = {
  source: THE_SOURCE,
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: AN_AREA_AROUND_FN31PR,
  feed: 'connected',
  listeningSince: '2026-12-05T18:20:04.118Z',
  receivers: 7,
  bands: ALL_BANDS,
  continents: ALL_CONTINENTS,
  cells: [A_20M_EUROPE_CELL, A_20M_NORTH_AMERICA_CELL, A_40M_SOUTH_AMERICA_CELL]
}

/* what the vault's file store throws when it can't read the station file */
const A_STATION_READ_ERROR = new Error('EACCES: permission denied, open')

const A_MISSING_BAND_ACTIVITY_VIEW_ERROR =
  /^the band-activity view isn't built; run npm run build$/

const THE_BAND_ACTIVITY_VIEW_RESOURCE = {
  name: 'band-activity',
  title: 'Band Activity View',
  uri: 'ui://band-activity/band-activity.html',
  description: 'A live band-by-continent grid of signals heard nearby',
  mimeType: 'text/html;profile=mcp-app'
}

const A_NUMBER = { type: 'number' }
const A_STRING = { type: 'string' }
const A_BAND = { type: 'string', enum: [...BANDS] }

const A_CONTINENT = {
  type: 'string',
  enum: ['NA', 'SA', 'EU', 'AF', 'AS', 'OC']
}

const THE_BAND_ACTIVITY_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    source: A_STRING,
    updated: {
      type: 'string',
      description: 'When this was taken, as an ISO 8601 time'
    },
    windowMinutes: {
      type: 'number',
      description: 'Minutes of reports the counts cover'
    },
    area: {
      anyOf: [
        {
          type: 'object',
          properties: {
            grid: {
              type: 'string',
              description: "The station's grid, the center of the area"
            },
            radiusMiles: A_NUMBER
          },
          required: ['grid', 'radiusMiles'],
          additionalProperties: false
        },
        { type: 'null' }
      ],
      description:
        'Where receivers count as near; null until the station has a grid'
    },
    feed: {
      anyOf: [
        { type: 'string', enum: ['connecting', 'connected', 'reconnecting'] },
        { type: 'null' }
      ],
      description: 'The PSKReporter connection; null when not listening'
    },
    listeningSince: {
      type: ['string', 'null'],
      description:
        'When listening began, as an ISO 8601 time; null when not listening'
    },
    receivers: {
      type: 'number',
      description: 'Receivers in the area that reported in the window'
    },
    bands: {
      type: 'array',
      items: A_BAND,
      description: 'Every band watched, quiet ones too'
    },
    continents: { type: 'array', items: A_CONTINENT },
    cells: {
      type: 'array',
      description: 'One per band and continent heard; a missing pair was quiet',
      items: {
        type: 'object',
        properties: {
          band: A_BAND,
          continent: { ...A_CONTINENT, description: "The sender's continent" },
          reports: {
            type: 'number',
            description: 'Reception reports in the window'
          },
          stations: { type: 'number', description: 'Distinct senders heard' },
          strongest: {
            type: 'object',
            properties: {
              callsign: A_STRING,
              grid: {
                type: 'string',
                description: "The sender's Maidenhead grid"
              },
              snr: {
                type: 'number',
                description: 'Signal-to-noise ratio in dB'
              }
            },
            required: ['callsign', 'grid', 'snr'],
            additionalProperties: false,
            description: 'The best-heard sender'
          },
          lastHeard: {
            type: 'string',
            description: 'When the last report came in, as an ISO 8601 time'
          }
        },
        required: [
          'band',
          'continent',
          'reports',
          'stations',
          'strongest',
          'lastHeard'
        ],
        additionalProperties: false
      }
    }
  },
  required: [
    'source',
    'updated',
    'windowMinutes',
    'area',
    'feed',
    'listeningSince',
    'receivers',
    'bands',
    'continents',
    'cells'
  ],
  additionalProperties: false
}

const THREE_UNNAMED_ARGUMENTS = {
  band: '20m',
  continent: 'EU',
  radiusMiles: 100
}

const THE_SHOW_BAND_ACTIVITY_TOOL = {
  name: 'show_band_activity',
  title: 'Show Band Activity',
  description:
    "Shows the user a live grid of band activity near this station: bands down the side, continents across the top, each cell shaded by how many stations on that continent PSKReporter receivers within 250 miles of the station's grid have heard on that band in the last 15 minutes. The view keeps itself up to date. Also returns the data, so you can discuss it. Use get_band_activity if you only need the data.",
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {},
    additionalProperties: false
  },
  outputSchema: THE_BAND_ACTIVITY_JSON_SCHEMA,
  annotations: { readOnlyHint: true, openWorldHint: true },
  _meta: {
    ui: { resourceUri: 'ui://band-activity/band-activity.html' },
    'ui/resourceUri': 'ui://band-activity/band-activity.html'
  }
}

const THE_NO_GRID_SUMMARY =
  "No band activity: the station has no Maidenhead grid, so there's nowhere to listen from. Set one with set_station."

const THE_JUST_CONNECTING_SUMMARY = `Signals heard by 0 PSKReporter receivers within 250 miles of grid FN31pr, over the last 15 minutes, by band and the sender's continent.
Connecting to the PSKReporter feed now.
Nothing heard on 160m, 80m, 60m, 40m, 30m, 20m, 17m, 15m, 12m, 10m, 6m.`

const THE_HEARD_SUMMARY = `Signals heard by 7 PSKReporter receivers within 250 miles of grid FN31pr, over the last 15 minutes, by band and the sender's continent.
Listening since 18:20 UTC.
40m: SA 1 station (strongest PY2XYZ 0 dB)
20m: NA 9 stations (strongest K1ABC +4 dB); EU 5 stations (strongest DL1ABC -7 dB)
Nothing heard on 160m, 80m, 60m, 30m, 17m, 15m, 12m, 10m, 6m.`

const THE_ACTIVITY_WITHOUT_A_GRID_JSON = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: null,
  feed: null,
  listeningSince: null,
  receivers: 0,
  bands: [
    '160m',
    '80m',
    '60m',
    '40m',
    '30m',
    '20m',
    '17m',
    '15m',
    '12m',
    '10m',
    '6m'
  ],
  continents: ['NA', 'SA', 'EU', 'AF', 'AS', 'OC'],
  cells: []
}

const THE_ACTIVITY_JUST_CONNECTING_JSON = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: { grid: 'FN31pr', radiusMiles: 250 },
  feed: 'connecting',
  listeningSince: '2026-12-05T18:42:37.512Z',
  receivers: 0,
  bands: [
    '160m',
    '80m',
    '60m',
    '40m',
    '30m',
    '20m',
    '17m',
    '15m',
    '12m',
    '10m',
    '6m'
  ],
  continents: ['NA', 'SA', 'EU', 'AF', 'AS', 'OC'],
  cells: []
}

const THE_ACTIVITY_HEARD_JSON = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: { grid: 'FN31pr', radiusMiles: 250 },
  feed: 'connected',
  listeningSince: '2026-12-05T18:20:04.118Z',
  receivers: 7,
  bands: [
    '160m',
    '80m',
    '60m',
    '40m',
    '30m',
    '20m',
    '17m',
    '15m',
    '12m',
    '10m',
    '6m'
  ],
  continents: ['NA', 'SA', 'EU', 'AF', 'AS', 'OC'],
  cells: [
    {
      band: '20m',
      continent: 'EU',
      reports: 12,
      stations: 5,
      strongest: { callsign: 'DL1ABC', grid: 'JO62', snr: -7 },
      lastHeard: '2026-12-05T18:41:00.000Z'
    },
    {
      band: '20m',
      continent: 'NA',
      reports: 30,
      stations: 9,
      strongest: { callsign: 'K1ABC', grid: 'FN42', snr: 4 },
      lastHeard: '2026-12-05T18:42:30.000Z'
    },
    {
      band: '40m',
      continent: 'SA',
      reports: 1,
      stations: 1,
      strongest: { callsign: 'PY2XYZ', grid: 'GG66', snr: 0 },
      lastHeard: '2026-12-05T18:39:00.000Z'
    }
  ]
}

class FakeBandActivityMonitoring implements BandActivityMonitoringPort {
  snapshots = 0
  #outcome: BandActivity | Error

  constructor(outcome: BandActivity | Error) {
    this.#outcome = outcome
  }

  async snapshot(): Promise<BandActivity> {
    this.snapshots++
    if (this.#outcome instanceof Error) throw this.#outcome
    return this.#outcome
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(
  bandActivity: FakeBandActivityMonitoring
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerBandActivityView(server, bandActivity)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectMonitoring(outcome: BandActivity | Error): Promise<Client> {
  return connectWith(new FakeBandActivityMonitoring(outcome))
}

function showActivity(host: Client) {
  return host.callTool({ name: 'show_band_activity' })
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerBandActivityView', () => {
  describe('the band-activity view resource', () => {
    it('is listed with its name, title, URI, description, and MCP App MIME type', async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_BAND_ACTIVITY_VIEW_RESOURCE])
    })

    it('has no resource templates', async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([])
    })

    /* from source, the views folder resolves beside view-resource.ts,
       where no built view ever is, so reading always finds it missing */
    it("rejects reading, saying the view isn't built and how to build it", async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const reading = host.readResource({
        uri: 'ui://band-activity/band-activity.html'
      })

      await expect(reading).rejects.toThrow(A_MISSING_BAND_ACTIVITY_VIEW_ERROR)
    })

    it('never takes a snapshot when read', async () => {
      const bandActivity = new FakeBandActivityMonitoring(SOME_ACTIVITY_HEARD)
      const host = await connectWith(bandActivity)

      await host
        .readResource({ uri: 'ui://band-activity/band-activity.html' })
        .catch(() => null)

      expect(bandActivity.snapshots).toEqual(0)
    })
  })

  describe('the show_band_activity tool', () => {
    it('is listed with its title, one-line description, strict input schema, output schema, hints, and view URI', async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_SHOW_BAND_ACTIVITY_TOOL])
    })

    describe('without a grid', () => {
      it('says there is no grid, with no link', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)

        const { content } = await showActivity(host)

        expect(content).toEqual([{ type: 'text', text: THE_NO_GRID_SUMMARY }])
      })

      it('returns the activity with no area as structured content', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)

        const { structuredContent } = await showActivity(host)

        expect(structuredContent).toEqual(THE_ACTIVITY_WITHOUT_A_GRID_JSON)
      })
    })

    describe('with the feed just connecting', () => {
      it('says it is connecting and that nothing is heard, with no link', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const { content } = await showActivity(host)

        expect(content).toEqual([
          { type: 'text', text: THE_JUST_CONNECTING_SUMMARY }
        ])
      })

      it('returns the activity with no cells as structured content', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const { structuredContent } = await showActivity(host)

        expect(structuredContent).toEqual(THE_ACTIVITY_JUST_CONNECTING_JSON)
      })
    })

    describe('with three cells heard', () => {
      it('summarizes them by band, with no link', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

        const { content } = await showActivity(host)

        expect(content).toEqual([{ type: 'text', text: THE_HEARD_SUMMARY }])
      })

      it('returns the activity with all three cells as structured content', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

        const { structuredContent } = await showActivity(host)

        expect(structuredContent).toEqual(THE_ACTIVITY_HEARD_JSON)
      })
    })

    describe('with an argument it does not name', () => {
      it('returns an input validation error result naming the argument', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const result = await host.callTool({
          name: 'show_band_activity',
          arguments: { radiusMiles: 100 }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_band_activity: Unrecognized key: "radiusMiles"'
            }
          ],
          isError: true
        })
      })

      it('never takes a snapshot', async () => {
        const bandActivity = new FakeBandActivityMonitoring(
          SOME_ACTIVITY_JUST_CONNECTING
        )
        const host = await connectWith(bandActivity)

        await host.callTool({
          name: 'show_band_activity',
          arguments: { radiusMiles: 100 }
        })

        expect(bandActivity.snapshots).toEqual(0)
      })
    })

    describe('with three arguments it does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const result = await host.callTool({
          name: 'show_band_activity',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_band_activity: Unrecognized keys: "band", "continent", "radiusMiles"'
            }
          ],
          isError: true
        })
      })

      it('never takes a snapshot', async () => {
        const bandActivity = new FakeBandActivityMonitoring(
          SOME_ACTIVITY_JUST_CONNECTING
        )
        const host = await connectWith(bandActivity)

        await host.callTool({
          name: 'show_band_activity',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(bandActivity.snapshots).toEqual(0)
      })
    })

    describe('when snapshot rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectMonitoring(A_STATION_READ_ERROR)

        const result = await showActivity(host)

        expect(result).toEqual({
          content: [{ type: 'text', text: 'EACCES: permission denied, open' }],
          isError: true
        })
      })
    })
  })
})
