import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import type { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { Callsign } from '@domain/callsign'
import { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import { buildMcpServer } from '@inbound/mcp/mcp-server'

import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'
import type { BandActivity } from '@domain/band-activity'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'
import type { BandConditions } from '@domain/band-conditions'
import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes } from '@domain/card-image'
import type { Services } from '@services/services'
import type { SolarImage } from '@domain/solar-image'
import type { SolarImageLibraryPort } from '@services/solar-images/solar-image-service'
import type { StationManagementPort } from '@services/station/station-service'

const CLIENT_INFO = { name: 'mcp-server-spec-host', version: '1.0.0' }

const A_STATION = Station.of({
  callsign: Callsign.parse('W1AW'),
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: GridSquare.parse('FN31pr')
})

const A_PNG_IMAGE: CardImage = { name: 'antenna', mimeType: 'image/png' }

const SOME_BAND_CONDITIONS: BandConditions = {
  source: 'N0NBH via HamQSL (hamqsl.com)',
  updated: '2026-12-05T17:23:00.000Z',
  solar: {
    solarFlux: 142,
    sunspots: 87,
    aIndex: 6,
    kIndex: 2,
    xray: 'B5.1',
    solarWind: 412.3,
    magneticField: -1.2,
    protonFlux: 15,
    electronFlux: 1250,
    aurora: 3
  },
  geomagneticField: 'QUIET',
  signalNoise: 'S1-S2',
  hf: [{ bands: '20m-17m', day: 'Good', night: 'Fair' }],
  vhf: []
}

const SOME_BAND_ACTIVITY: BandActivity = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: {
    grid: GridSquare.parse('FN31'),
    center: Coordinates.of(41.5, -73),
    radius: Distance.miles(250)
  },
  feed: 'connected',
  listeningSince: '2026-12-05T18:30:00.000Z',
  receivers: 0,
  bands: [],
  continents: [],
  cells: []
}

const THE_BAND_ACTIVITY_JSON = {
  source: 'PSKReporter (pskreporter.info), via its MQTT feed',
  updated: '2026-12-05T18:42:37.512Z',
  windowMinutes: 15,
  area: { grid: 'FN31', radiusMiles: 250 },
  feed: 'connected',
  listeningSince: '2026-12-05T18:30:00.000Z',
  receivers: 0,
  bands: [],
  continents: [],
  cells: []
}

/* the start of a JPEG, as SDO serves them */
const SOME_CORONA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])

const THE_SERVER_INFO = { name: 'shackalope', version: '1.0.0' }

const SOME_SOLAR_IMAGES: SolarImage[] = [
  { id: '211193171', title: 'Composite', description: 'Blended' },
  { id: '0193', title: 'Corona', description: 'AIA 193' },
  { id: '0304', title: 'Chromosphere', description: 'AIA 304' },
  { id: 'HMIIC', title: 'Sunspots', description: 'Intensitygram' },
  { id: 'HMIB', title: 'Magnetogram', description: 'Magnetogram' }
]

const THE_TOOL_NAMES = [
  'get_band_conditions',
  'get_band_activity',
  'get_station',
  'list_qsl_images',
  'set_station',
  'save_qsl_image',
  'delete_qsl_image',
  'show_band_conditions',
  'show_band_activity',
  'show_propagation',
  'show_qsl_card'
]

const THE_RESOURCE_URIS = [
  'band-conditions://current',
  'band-activity://current',
  'station://current',
  'ui://band-conditions/band-conditions.html',
  'ui://band-activity/band-activity.html',
  'ui://propagation/propagation.html',
  'ui://qsl-card/qsl-card.html',
  'solar-image://sdo/211193171',
  'solar-image://sdo/0193',
  'solar-image://sdo/0304',
  'solar-image://sdo/HMIIC',
  'solar-image://sdo/HMIB',
  'qsl-image://antenna'
]

const THE_RESOURCE_TEMPLATES = ['solar-image://sdo/{id}', 'qsl-image://{name}']

const THE_STATION_JSON = {
  callsign: 'W1AW',
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: 'FN31pr'
}

const THE_LISTED_IMAGES = {
  images: [{ name: 'antenna', uri: 'qsl-image://antenna' }]
}

const THE_CORONA_CONTENTS = {
  uri: 'solar-image://sdo/0193',
  mimeType: 'image/jpeg',
  blob: '/9j/4AAQ'
}

class FakeStationManagement implements StationManagementPort {
  async get(): Promise<Station> {
    return A_STATION
  }

  async update(): Promise<Station> {
    throw new Error('the spec never updates the station')
  }
}

class FakeCardImageManagement implements CardImageManagementPort {
  async list(): Promise<CardImage[]> {
    return [A_PNG_IMAGE]
  }

  async choose(): Promise<CardImage | null> {
    throw new Error('the spec never chooses an image')
  }

  async read(): Promise<CardImageBytes> {
    throw new Error('the spec never reads an image')
  }

  async save(): Promise<CardImage> {
    throw new Error('the spec never saves an image')
  }

  async delete(): Promise<boolean> {
    throw new Error('the spec never deletes an image')
  }
}

class FakeBandConditionsReporting implements BandConditionsReportingPort {
  async get(): Promise<BandConditions> {
    return SOME_BAND_CONDITIONS
  }
}

class FakeBandActivityMonitoring implements BandActivityMonitoringPort {
  async snapshot(): Promise<BandActivity> {
    return SOME_BAND_ACTIVITY
  }
}

class FakeSolarImageLibrary implements SolarImageLibraryPort {
  list(): SolarImage[] {
    return SOME_SOLAR_IMAGES
  }

  async fetch(): Promise<Buffer> {
    return SOME_CORONA_BYTES
  }
}

function fakeServices(): Services {
  return {
    station: new FakeStationManagement(),
    cardImages: new FakeCardImageManagement(),
    bandActivity: new FakeBandActivityMonitoring(),
    bandConditions: new FakeBandConditionsReporting(),
    solarImages: new FakeSolarImageLibrary()
  }
}

let server: McpServer
let client: Client

/* a real client, linked in memory to the server built from the services,
   so the spec sees exactly what a host sees */
async function connectWith(services: Services): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = buildMcpServer(services)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('buildMcpServer', () => {
  it('names itself shackalope, version 1.0.0', async () => {
    const host = await connectWith(fakeServices())

    const serverInfo = host.getServerVersion()

    expect(serverInfo).toEqual(THE_SERVER_INFO)
  })

  it('lists every query, action, and view tool', async () => {
    const host = await connectWith(fakeServices())

    const { tools } = await host.listTools()

    expect(tools.map(tool => tool.name)).toEqual(THE_TOOL_NAMES)
  })

  it('lists every fixed resource, view, solar image, and saved card image', async () => {
    const host = await connectWith(fakeServices())

    const { resources } = await host.listResources()

    expect(resources.map(resource => resource.uri)).toEqual(THE_RESOURCE_URIS)
  })

  it('lists the solar image and QSL card image templates', async () => {
    const host = await connectWith(fakeServices())

    const { resourceTemplates } = await host.listResourceTemplates()

    expect(resourceTemplates.map(template => template.uriTemplate)).toEqual(
      THE_RESOURCE_TEMPLATES
    )
  })

  describe('wired to the services', () => {
    it('gets the station from the station service', async () => {
      const host = await connectWith(fakeServices())

      const { structuredContent } = await host.callTool({
        name: 'get_station'
      })

      expect(structuredContent).toEqual(THE_STATION_JSON)
    })

    it('lists QSL card images from the card image service', async () => {
      const host = await connectWith(fakeServices())

      const { structuredContent } = await host.callTool({
        name: 'list_qsl_images'
      })

      expect(structuredContent).toEqual(THE_LISTED_IMAGES)
    })

    it('gets band conditions from the band conditions service', async () => {
      const host = await connectWith(fakeServices())

      const { structuredContent } = await host.callTool({
        name: 'get_band_conditions'
      })

      expect(structuredContent).toEqual(SOME_BAND_CONDITIONS)
    })

    it('gets band activity from the band activity service', async () => {
      const host = await connectWith(fakeServices())

      const { structuredContent } = await host.callTool({
        name: 'get_band_activity'
      })

      expect(structuredContent).toEqual(THE_BAND_ACTIVITY_JSON)
    })

    it('reads a solar image from the solar image library', async () => {
      const host = await connectWith(fakeServices())

      const { contents } = await host.readResource({
        uri: 'solar-image://sdo/0193'
      })

      expect(contents).toEqual([THE_CORONA_CONTENTS])
    })
  })
})
