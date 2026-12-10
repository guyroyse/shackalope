import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { BANDS } from '@domain/band'
import type { Band } from '@domain/band'
import { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'
import { GridSquare } from '@domain/grid-square'
import { registerPropagationView } from '@inbound/mcp/views/propagation/show-propagation'

import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'
import type {
  ActivityCell,
  BandActivity,
  ReceiverArea
} from '@domain/band-activity'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'
import type { BandConditions } from '@domain/band-conditions'

const SERVER_INFO = { name: 'propagation-view-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'propagation-view-spec-host', version: '1.0.0' }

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

const A_MISSING_PROPAGATION_VIEW_ERROR =
  /^the propagation view isn't built; run npm run build$/

const THE_PROPAGATION_VIEW_RESOURCE = {
  name: 'propagation',
  title: 'Propagation View',
  uri: 'ui://propagation/propagation.html',
  description: 'Solar readouts, HF ratings, and live activity by band',
  mimeType: 'text/html;profile=mcp-app'
}

const NULLABLE_NUMBER = { type: ['number', 'null'] }
const A_STRING = { type: 'string' }
const A_BAND = { type: 'string', enum: [...BANDS] }

const A_BAND_RATING = {
  type: 'string',
  enum: ['Good', 'Fair', 'Poor', 'Unknown']
}

const THE_BAND_CONDITIONS_OBJECT_SCHEMA = {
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

const A_NUMBER = { type: 'number' }

const A_CONTINENT = {
  type: 'string',
  enum: ['NA', 'SA', 'EU', 'AF', 'AS', 'OC']
}

const THE_BAND_ACTIVITY_OBJECT_SCHEMA = {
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

const THE_PROPAGATION_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    conditions: THE_BAND_CONDITIONS_OBJECT_SCHEMA,
    activity: THE_BAND_ACTIVITY_OBJECT_SCHEMA
  },
  required: ['conditions', 'activity'],
  additionalProperties: false
}

const THREE_UNNAMED_ARGUMENTS = { band: '20m', hours: 24, mode: 'FT8' }

const THE_SHOW_PROPAGATION_TOOL = {
  name: 'show_propagation',
  title: 'Show Propagation',
  description:
    "Shows the user a compact propagation panel: the key solar-terrestrial readouts, highlighted when they're disruptive, the HF band ratings from N0NBH's HamQSL, and a live strip of how many stations PSKReporter receivers near this station are hearing on each band. The activity strip keeps itself up to date and needs the station's grid. Also returns the data, so you can discuss it. For the full detail, use show_band_conditions or show_band_activity instead.",
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {},
    additionalProperties: false
  },
  outputSchema: THE_PROPAGATION_JSON_SCHEMA,
  annotations: { readOnlyHint: true, openWorldHint: true },
  _meta: {
    ui: { resourceUri: 'ui://propagation/propagation.html' },
    'ui/resourceUri': 'ui://propagation/propagation.html'
  }
}

const THE_SUMMARY_OF_FULL_CONDITIONS_AND_THREE_CELLS = `Band conditions from N0NBH via HamQSL (hamqsl.com), updated 2026-12-05T17:23:00.000Z
SFI 152, SN 118, A 7, K 2, X-ray C1.4, solar wind 412.5 km/s, Bz -3.2 nT
Geomagnetic field: Quiet; noise: S1-S2

HF:
80m-40m: day Fair, night Good
30m-20m: day Good, night Good
17m-15m: day Good, night Fair

VHF:
Aurora (Northern hemisphere): Band Closed
E-skip (Europe): Band Closed
E-skip (North America): 50MHz ES

Signals heard by 7 PSKReporter receivers within 250 miles of grid FN31pr, over the last 15 minutes, by band and the sender's continent.
Listening since 18:20 UTC.
40m: SA 1 station (strongest PY2XYZ 0 dB)
20m: NA 9 stations (strongest K1ABC +4 dB); EU 5 stations (strongest DL1ABC -7 dB)
Nothing heard on 160m, 80m, 60m, 30m, 17m, 15m, 12m, 10m, 6m.`

const THE_SUMMARY_OF_EMPTY_CONDITIONS_AND_NO_GRID = `Band conditions from N0NBH via HamQSL (hamqsl.com), updated n/a
SFI n/a, SN n/a, A n/a, K n/a, X-ray n/a, solar wind n/a km/s, Bz n/a nT
Geomagnetic field: n/a; noise: n/a

HF:

VHF:

No band activity: the station has no Maidenhead grid, so there's nowhere to listen from. Set one with set_station.`

const THE_SUMMARY_OF_FULL_CONDITIONS_AND_A_CONNECTING_FEED = `Band conditions from N0NBH via HamQSL (hamqsl.com), updated 2026-12-05T17:23:00.000Z
SFI 152, SN 118, A 7, K 2, X-ray C1.4, solar wind 412.5 km/s, Bz -3.2 nT
Geomagnetic field: Quiet; noise: S1-S2

HF:
80m-40m: day Fair, night Good
30m-20m: day Good, night Good
17m-15m: day Good, night Fair

VHF:
Aurora (Northern hemisphere): Band Closed
E-skip (Europe): Band Closed
E-skip (North America): 50MHz ES

Signals heard by 0 PSKReporter receivers within 250 miles of grid FN31pr, over the last 15 minutes, by band and the sender's continent.
Connecting to the PSKReporter feed now.
Nothing heard on 160m, 80m, 60m, 40m, 30m, 20m, 17m, 15m, 12m, 10m, 6m.`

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

const THE_PROPAGATION_HEARD_JSON = {
  conditions: THE_BAND_CONDITIONS_JSON,
  activity: THE_ACTIVITY_HEARD_JSON
}

const THE_EMPTY_PROPAGATION_JSON = {
  conditions: THE_EMPTY_BAND_CONDITIONS_JSON,
  activity: THE_ACTIVITY_WITHOUT_A_GRID_JSON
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
  bandConditions: FakeBandConditionsReporting,
  bandActivity: FakeBandActivityMonitoring
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerPropagationView(server, bandConditions, bandActivity)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectReporting(
  conditions: BandConditions | Error,
  activity: BandActivity | Error
): Promise<Client> {
  return connectWith(
    new FakeBandConditionsReporting(conditions),
    new FakeBandActivityMonitoring(activity)
  )
}

function showPropagation(host: Client) {
  return host.callTool({ name: 'show_propagation' })
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerPropagationView', () => {
  describe('the propagation view resource', () => {
    it('is listed with its name, title, URI, description, and MCP App MIME type', async () => {
      const host = await connectReporting(
        SOME_BAND_CONDITIONS,
        SOME_ACTIVITY_HEARD
      )

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_PROPAGATION_VIEW_RESOURCE])
    })

    it('has no resource templates', async () => {
      const host = await connectReporting(
        SOME_BAND_CONDITIONS,
        SOME_ACTIVITY_HEARD
      )

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([])
    })

    /* from source, the views folder resolves beside view-resource.ts,
       where no built view ever is, so reading always finds it missing */
    it("rejects reading, saying the view isn't built and how to build it", async () => {
      const host = await connectReporting(
        SOME_BAND_CONDITIONS,
        SOME_ACTIVITY_HEARD
      )

      const reading = host.readResource({
        uri: 'ui://propagation/propagation.html'
      })

      await expect(reading).rejects.toThrow(A_MISSING_PROPAGATION_VIEW_ERROR)
    })

    it('never gets the conditions when read', async () => {
      const bandConditions = new FakeBandConditionsReporting(
        SOME_BAND_CONDITIONS
      )
      const host = await connectWith(
        bandConditions,
        new FakeBandActivityMonitoring(SOME_ACTIVITY_HEARD)
      )

      await host
        .readResource({ uri: 'ui://propagation/propagation.html' })
        .catch(() => null)

      expect(bandConditions.gets).toEqual(0)
    })

    it('never takes an activity snapshot when read', async () => {
      const bandActivity = new FakeBandActivityMonitoring(SOME_ACTIVITY_HEARD)
      const host = await connectWith(
        new FakeBandConditionsReporting(SOME_BAND_CONDITIONS),
        bandActivity
      )

      await host
        .readResource({ uri: 'ui://propagation/propagation.html' })
        .catch(() => null)

      expect(bandActivity.snapshots).toEqual(0)
    })
  })

  describe('the show_propagation tool', () => {
    it('is listed with its title, one-line description, strict input schema, output schema, hints, and view URI', async () => {
      const host = await connectReporting(
        SOME_BAND_CONDITIONS,
        SOME_ACTIVITY_HEARD
      )

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_SHOW_PROPAGATION_TOOL])
    })

    describe('with full conditions and three cells heard', () => {
      it('returns the conditions summary, a blank line, then the activity summary', async () => {
        const host = await connectReporting(
          SOME_BAND_CONDITIONS,
          SOME_ACTIVITY_HEARD
        )

        const { content } = await showPropagation(host)

        expect(content).toEqual([
          { type: 'text', text: THE_SUMMARY_OF_FULL_CONDITIONS_AND_THREE_CELLS }
        ])
      })

      it('returns the conditions and activity side by side as structured content', async () => {
        const host = await connectReporting(
          SOME_BAND_CONDITIONS,
          SOME_ACTIVITY_HEARD
        )

        const { structuredContent } = await showPropagation(host)

        expect(structuredContent).toEqual(THE_PROPAGATION_HEARD_JSON)
      })
    })

    describe('with empty conditions and no grid', () => {
      it('returns the n/a conditions summary, a blank line, then the no-grid notice', async () => {
        const host = await connectReporting(
          SOME_EMPTY_BAND_CONDITIONS,
          SOME_ACTIVITY_WITHOUT_A_GRID
        )

        const { content } = await showPropagation(host)

        expect(content).toEqual([
          { type: 'text', text: THE_SUMMARY_OF_EMPTY_CONDITIONS_AND_NO_GRID }
        ])
      })

      it('returns the empty conditions and the activity with no area as structured content', async () => {
        const host = await connectReporting(
          SOME_EMPTY_BAND_CONDITIONS,
          SOME_ACTIVITY_WITHOUT_A_GRID
        )

        const { structuredContent } = await showPropagation(host)

        expect(structuredContent).toEqual(THE_EMPTY_PROPAGATION_JSON)
      })
    })

    describe('with full conditions and the feed just connecting', () => {
      it('returns the conditions summary, a blank line, then the connecting notice', async () => {
        const host = await connectReporting(
          SOME_BAND_CONDITIONS,
          SOME_ACTIVITY_JUST_CONNECTING
        )

        const { content } = await showPropagation(host)

        expect(content).toEqual([
          {
            type: 'text',
            text: THE_SUMMARY_OF_FULL_CONDITIONS_AND_A_CONNECTING_FEED
          }
        ])
      })
    })

    describe('with an argument it does not name', () => {
      it('returns an input validation error result naming the argument', async () => {
        const host = await connectReporting(
          SOME_EMPTY_BAND_CONDITIONS,
          SOME_ACTIVITY_WITHOUT_A_GRID
        )

        const result = await host.callTool({
          name: 'show_propagation',
          arguments: { band: '20m' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_propagation: Unrecognized key: "band"'
            }
          ],
          isError: true
        })
      })

      it('never gets the conditions', async () => {
        const bandConditions = new FakeBandConditionsReporting(
          SOME_EMPTY_BAND_CONDITIONS
        )
        const host = await connectWith(
          bandConditions,
          new FakeBandActivityMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)
        )

        await host.callTool({
          name: 'show_propagation',
          arguments: { band: '20m' }
        })

        expect(bandConditions.gets).toEqual(0)
      })

      it('never takes an activity snapshot', async () => {
        const bandActivity = new FakeBandActivityMonitoring(
          SOME_ACTIVITY_WITHOUT_A_GRID
        )
        const host = await connectWith(
          new FakeBandConditionsReporting(SOME_EMPTY_BAND_CONDITIONS),
          bandActivity
        )

        await host.callTool({
          name: 'show_propagation',
          arguments: { band: '20m' }
        })

        expect(bandActivity.snapshots).toEqual(0)
      })
    })

    describe('with three arguments it does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectReporting(
          SOME_EMPTY_BAND_CONDITIONS,
          SOME_ACTIVITY_WITHOUT_A_GRID
        )

        const result = await host.callTool({
          name: 'show_propagation',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_propagation: Unrecognized keys: "band", "hours", "mode"'
            }
          ],
          isError: true
        })
      })

      it('never gets the conditions', async () => {
        const bandConditions = new FakeBandConditionsReporting(
          SOME_EMPTY_BAND_CONDITIONS
        )
        const host = await connectWith(
          bandConditions,
          new FakeBandActivityMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)
        )

        await host.callTool({
          name: 'show_propagation',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(bandConditions.gets).toEqual(0)
      })

      it('never takes an activity snapshot', async () => {
        const bandActivity = new FakeBandActivityMonitoring(
          SOME_ACTIVITY_WITHOUT_A_GRID
        )
        const host = await connectWith(
          new FakeBandConditionsReporting(SOME_EMPTY_BAND_CONDITIONS),
          bandActivity
        )

        await host.callTool({
          name: 'show_propagation',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(bandActivity.snapshots).toEqual(0)
      })
    })

    describe('when get rejects', () => {
      it('returns an error result holding the conditions error', async () => {
        const host = await connectReporting(A_FETCH_ERROR, SOME_ACTIVITY_HEARD)

        const result = await showPropagation(host)

        expect(result).toEqual({
          content: [
            { type: 'text', text: 'HamQSL responded 503 Service Unavailable' }
          ],
          isError: true
        })
      })

      it('still takes an activity snapshot', async () => {
        const bandActivity = new FakeBandActivityMonitoring(SOME_ACTIVITY_HEARD)
        const host = await connectWith(
          new FakeBandConditionsReporting(A_FETCH_ERROR),
          bandActivity
        )

        await showPropagation(host)

        expect(bandActivity.snapshots).toEqual(1)
      })
    })

    describe('when snapshot rejects', () => {
      it('returns an error result holding the activity error', async () => {
        const host = await connectReporting(
          SOME_BAND_CONDITIONS,
          A_STATION_READ_ERROR
        )

        const result = await showPropagation(host)

        expect(result).toEqual({
          content: [{ type: 'text', text: 'EACCES: permission denied, open' }],
          isError: true
        })
      })

      it('still gets the conditions', async () => {
        const bandConditions = new FakeBandConditionsReporting(
          SOME_BAND_CONDITIONS
        )
        const host = await connectWith(
          bandConditions,
          new FakeBandActivityMonitoring(A_STATION_READ_ERROR)
        )

        await showPropagation(host)

        expect(bandConditions.gets).toEqual(1)
      })
    })

    describe('when both get and snapshot reject', () => {
      it('returns an error result holding the conditions error', async () => {
        const host = await connectReporting(A_FETCH_ERROR, A_STATION_READ_ERROR)

        const result = await showPropagation(host)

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
