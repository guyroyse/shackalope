import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import type { Band } from '@domain/band'
import { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'
import { GridSquare } from '@domain/grid-square'
import { registerBandActivityResource } from '@inbound/mcp/band-activity/band-activity'

import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'
import type {
  ActivityCell,
  BandActivity,
  ReceiverArea
} from '@domain/band-activity'

const SERVER_INFO = { name: 'band-activity-resource-spec', version: '1.0.0' }
const CLIENT_INFO = {
  name: 'band-activity-resource-spec-host',
  version: '1.0.0'
}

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

const THE_BAND_ACTIVITY_RESOURCE = {
  name: 'band-activity',
  uri: 'band-activity://current',
  title: 'Band Activity',
  description: 'Live band activity by continent near this station',
  mimeType: 'application/json'
}

class FakeBandActivityMonitoring implements BandActivityMonitoringPort {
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
  registerBandActivityResource(server, bandActivity)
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

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerBandActivityResource', () => {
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
})
