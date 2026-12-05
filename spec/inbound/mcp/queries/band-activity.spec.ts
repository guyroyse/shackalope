import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerBandActivityQuery } from '@inbound/mcp/queries/band-activity'

import type { BandActivityMonitoring } from '@services/band-activity/band-activity-service'
import type { ActivityCell, BandActivity } from '@services/band-activity/model'
import type { Services } from '@services/services'

const SERVER_INFO = { name: 'band-activity-query-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'band-activity-query-spec-host', version: '1.0.0' }

const THE_SOURCE = 'PSKReporter (pskreporter.info), via its MQTT feed'

const ALL_BANDS = [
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
  area: { grid: 'FN31pr', radiusMiles: 250 },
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
  area: { grid: 'FN31pr', radiusMiles: 250 },
  feed: 'connected',
  listeningSince: '2026-12-05T18:20:04.118Z',
  receivers: 7,
  bands: ALL_BANDS,
  continents: ALL_CONTINENTS,
  cells: [A_20M_EUROPE_CELL, A_20M_NORTH_AMERICA_CELL, A_40M_SOUTH_AMERICA_CELL]
}

/* what the vault's file store throws when it can't read the station file */
const A_STATION_READ_ERROR = new Error('EACCES: permission denied, open')

const THE_BAND_ACTIVITY_RESOURCE = {
  name: 'band-activity',
  uri: 'band-activity://current',
  title: 'Band Activity',
  description: 'Live band activity by continent near this station',
  mimeType: 'application/json'
}

/* suspected oddities: the description keeps the source's hard line breaks,
   there's no input schema beyond an empty object, and the tool returns
   structured content with no output schema */
const THE_GET_BAND_ACTIVITY_TOOL = {
  name: 'get_band_activity',
  title: 'Get Band Activity',
  description: `Gets live band activity near this station, without
showing anything to the user: which bands are carrying signals from which
continents right now, as heard by PSKReporter receivers within 250 miles of
the station's grid over the last 15 minutes. Counts stations per band and
continent, with the strongest signal in each. This is observed propagation,
mostly FT8 and other digital modes, so a quiet band may be closed or just
unused. The first call starts listening, and the picture fills in over the
next 15 minutes. Needs the station's grid (see set_station). To show the
activity to the user, use show_band_activity instead.`,
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true, openWorldHint: true }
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

const A_LINK_TO_THE_BAND_ACTIVITY_RESOURCE = {
  type: 'resource_link',
  uri: 'band-activity://current',
  name: 'band-activity',
  mimeType: 'application/json'
}

class FakeBandActivityMonitoring implements BandActivityMonitoring {
  #outcome: BandActivity | Error

  constructor(outcome: BandActivity | Error) {
    this.#outcome = outcome
  }

  async snapshot(): Promise<BandActivity> {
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
  registerBandActivityQuery(server, { bandActivity } as unknown as Services)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectMonitoring(outcome: BandActivity | Error): Promise<Client> {
  return connectWith(new FakeBandActivityMonitoring(outcome))
}

function readActivity(host: Client) {
  return host.readResource({ uri: 'band-activity://current' })
}

function getActivity(host: Client) {
  return host.callTool({ name: 'get_band_activity' })
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerBandActivityQuery', () => {
  describe('the band-activity resource', () => {
    it('is listed with its name, URI, title, description, and MIME type', async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_BAND_ACTIVITY_RESOURCE])
    })

    it('has no resource templates', async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([])
    })

    describe('without a grid', () => {
      it('reads as the activity JSON with no area', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)

        const { contents } = await readActivity(host)

        expect(contents).toEqual([
          {
            uri: 'band-activity://current',
            mimeType: 'application/json',
            text: '{"source":"PSKReporter (pskreporter.info), via its MQTT feed","updated":"2026-12-05T18:42:37.512Z","windowMinutes":15,"area":null,"feed":null,"listeningSince":null,"receivers":0,"bands":["160m","80m","60m","40m","30m","20m","17m","15m","12m","10m","6m"],"continents":["NA","SA","EU","AF","AS","OC"],"cells":[]}'
          }
        ])
      })
    })

    describe('with the feed just connecting', () => {
      it('reads as the activity JSON with no cells', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const { contents } = await readActivity(host)

        expect(contents).toEqual([
          {
            uri: 'band-activity://current',
            mimeType: 'application/json',
            text: '{"source":"PSKReporter (pskreporter.info), via its MQTT feed","updated":"2026-12-05T18:42:37.512Z","windowMinutes":15,"area":{"grid":"FN31pr","radiusMiles":250},"feed":"connecting","listeningSince":"2026-12-05T18:42:37.512Z","receivers":0,"bands":["160m","80m","60m","40m","30m","20m","17m","15m","12m","10m","6m"],"continents":["NA","SA","EU","AF","AS","OC"],"cells":[]}'
          }
        ])
      })
    })

    describe('with three cells heard', () => {
      it('reads as the activity JSON with all three cells', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

        const { contents } = await readActivity(host)

        expect(contents).toEqual([
          {
            uri: 'band-activity://current',
            mimeType: 'application/json',
            text: '{"source":"PSKReporter (pskreporter.info), via its MQTT feed","updated":"2026-12-05T18:42:37.512Z","windowMinutes":15,"area":{"grid":"FN31pr","radiusMiles":250},"feed":"connected","listeningSince":"2026-12-05T18:20:04.118Z","receivers":7,"bands":["160m","80m","60m","40m","30m","20m","17m","15m","12m","10m","6m"],"continents":["NA","SA","EU","AF","AS","OC"],"cells":[{"band":"20m","continent":"EU","reports":12,"stations":5,"strongest":{"callsign":"DL1ABC","grid":"JO62","snr":-7},"lastHeard":"2026-12-05T18:41:00.000Z"},{"band":"20m","continent":"NA","reports":30,"stations":9,"strongest":{"callsign":"K1ABC","grid":"FN42","snr":4},"lastHeard":"2026-12-05T18:42:30.000Z"},{"band":"40m","continent":"SA","reports":1,"stations":1,"strongest":{"callsign":"PY2XYZ","grid":"GG66","snr":0},"lastHeard":"2026-12-05T18:39:00.000Z"}]}'
          }
        ])
      })
    })

    describe('when snapshot rejects', () => {
      it('rejects reading with the error snapshot throws', async () => {
        const host = await connectMonitoring(A_STATION_READ_ERROR)

        const reading = readActivity(host)

        await expect(reading).rejects.toThrow('EACCES: permission denied, open')
      })
    })
  })

  describe('the get_band_activity tool', () => {
    it('is listed with its title, description as written, empty input schema, and hints', async () => {
      const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_GET_BAND_ACTIVITY_TOOL])
    })

    describe('without a grid', () => {
      it('says there is no grid and links to the resource', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)

        const { content } = await getActivity(host)

        expect(content).toEqual([
          { type: 'text', text: THE_NO_GRID_SUMMARY },
          A_LINK_TO_THE_BAND_ACTIVITY_RESOURCE
        ])
      })

      it('returns the activity with no area as structured content', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_WITHOUT_A_GRID)

        const { structuredContent } = await getActivity(host)

        expect(structuredContent).toEqual(THE_ACTIVITY_WITHOUT_A_GRID_JSON)
      })
    })

    describe('with the feed just connecting', () => {
      it('says it is connecting, that nothing is heard, and links to the resource', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const { content } = await getActivity(host)

        expect(content).toEqual([
          { type: 'text', text: THE_JUST_CONNECTING_SUMMARY },
          A_LINK_TO_THE_BAND_ACTIVITY_RESOURCE
        ])
      })

      it('returns the activity with no cells as structured content', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const { structuredContent } = await getActivity(host)

        expect(structuredContent).toEqual(THE_ACTIVITY_JUST_CONNECTING_JSON)
      })
    })

    describe('with three cells heard', () => {
      it('summarizes them by band and links to the resource', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

        const { content } = await getActivity(host)

        expect(content).toEqual([
          { type: 'text', text: THE_HEARD_SUMMARY },
          A_LINK_TO_THE_BAND_ACTIVITY_RESOURCE
        ])
      })

      it('returns the activity with all three cells as structured content', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_HEARD)

        const { structuredContent } = await getActivity(host)

        expect(structuredContent).toEqual(THE_ACTIVITY_HEARD_JSON)
      })
    })

    describe('with an argument it does not name', () => {
      /* suspected oddity: with no input schema, unknown arguments are
         ignored rather than refused */
      it('ignores it and returns the activity', async () => {
        const host = await connectMonitoring(SOME_ACTIVITY_JUST_CONNECTING)

        const result = await host.callTool({
          name: 'get_band_activity',
          arguments: { radiusMiles: 100 }
        })

        expect(result).toEqual({
          content: [
            { type: 'text', text: THE_JUST_CONNECTING_SUMMARY },
            A_LINK_TO_THE_BAND_ACTIVITY_RESOURCE
          ],
          structuredContent: THE_ACTIVITY_JUST_CONNECTING_JSON
        })
      })
    })

    describe('when snapshot rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectMonitoring(A_STATION_READ_ERROR)

        const result = await getActivity(host)

        expect(result).toEqual({
          content: [{ type: 'text', text: 'EACCES: permission denied, open' }],
          isError: true
        })
      })
    })
  })
})
