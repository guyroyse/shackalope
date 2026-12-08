import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerSolarImageResource } from '@inbound/mcp/solar-images/solar-image'
import { SOLAR_IMAGE_TEMPLATE } from '@views/uris'

import type { SolarImage } from '@domain/solar-image'
import type { SolarImageLibraryPort } from '@services/solar-images/solar-image-service'

type Downloads = Record<string, Buffer | Error>

const SERVER_INFO = { name: 'solar-image-resource-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'solar-image-resource-spec-host', version: '1.0.0' }

/* the start of a JPEG, as SDO serves them */
const SOME_CORONA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const SOME_MAGNETOGRAM_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43])

/* what SDO_ImageSource throws when SDO is missing an image */
const A_DOWNLOAD_ERROR = new Error('SDO responded 404 Not Found')

const SOME_DOWNLOADS: Downloads = {
  '0193': SOME_CORONA_BYTES,
  HMIB: SOME_MAGNETOGRAM_BYTES,
  '0304': A_DOWNLOAD_ERROR
}

const THE_SOLAR_IMAGE_TEMPLATE = {
  name: 'solar-image',
  uriTemplate: 'solar-image://sdo/{id}',
  title: 'Solar Image',
  description:
    "The latest image of the sun from NASA's Solar Dynamics Observatory",
  mimeType: 'image/jpeg'
}

const THE_SOLAR_IMAGES: SolarImage[] = [
  {
    id: '211193171',
    title: 'Composite',
    description:
      'AIA 211, 193, and 171 Å blended: the corona at several temperatures'
  },
  {
    id: '0193',
    title: 'Corona',
    description:
      'AIA 193 Å: the corona and hot flare plasma; coronal holes look dark'
  },
  {
    id: '0304',
    title: 'Chromosphere',
    description: 'AIA 304 Å: the chromosphere, with prominences and filaments'
  },
  {
    id: 'HMIIC',
    title: 'Sunspots',
    description: 'HMI intensitygram: the visible surface, where sunspots show'
  },
  {
    id: 'HMIB',
    title: 'Magnetogram',
    description: 'HMI magnetogram: magnetic polarity across the surface'
  }
]

const THE_SOLAR_IMAGE_RESOURCES = [
  {
    uri: 'solar-image://sdo/211193171',
    name: 'solar-image-211193171',
    title: 'Composite',
    description:
      'AIA 211, 193, and 171 Å blended: the corona at several temperatures',
    mimeType: 'image/jpeg'
  },
  {
    uri: 'solar-image://sdo/0193',
    name: 'solar-image-0193',
    title: 'Corona',
    description:
      'AIA 193 Å: the corona and hot flare plasma; coronal holes look dark',
    mimeType: 'image/jpeg'
  },
  {
    uri: 'solar-image://sdo/0304',
    name: 'solar-image-0304',
    title: 'Chromosphere',
    description: 'AIA 304 Å: the chromosphere, with prominences and filaments',
    mimeType: 'image/jpeg'
  },
  {
    uri: 'solar-image://sdo/HMIIC',
    name: 'solar-image-HMIIC',
    title: 'Sunspots',
    description: 'HMI intensitygram: the visible surface, where sunspots show',
    mimeType: 'image/jpeg'
  },
  {
    uri: 'solar-image://sdo/HMIB',
    name: 'solar-image-HMIB',
    title: 'Magnetogram',
    description: 'HMI magnetogram: magnetic polarity across the surface',
    mimeType: 'image/jpeg'
  }
]

const NO_COMPLETIONS = { values: [], total: 0, hasMore: false }

class FakeSolarImageLibrary implements SolarImageLibraryPort {
  readonly requestedFetches: string[] = []
  #downloads: Downloads

  constructor(downloads: Downloads) {
    this.#downloads = downloads
  }

  list(): SolarImage[] {
    return THE_SOLAR_IMAGES
  }

  /* like SolarImageService, it throws rather than rejects on an unknown id */
  fetch(id: string): Promise<Buffer> {
    this.requestedFetches.push(id)
    if (!THE_SOLAR_IMAGES.some(image => image.id === id))
      throw new Error(`unknown solar image: ${id}`)

    const download = this.#downloads[id]
    if (download instanceof Error) return Promise.reject(download)
    return Promise.resolve(download)
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(
  solarImages: FakeSolarImageLibrary
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerSolarImageResource(server, solarImages)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectWithDownloads(): Promise<Client> {
  return connectWith(new FakeSolarImageLibrary(SOME_DOWNLOADS))
}

function completeID(host: Client, value: string) {
  return host.complete({
    ref: { type: 'ref/resource', uri: SOLAR_IMAGE_TEMPLATE },
    argument: { name: 'id', value }
  })
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerSolarImageResource', () => {
  describe('the solar-image resource template', () => {
    it('is listed with its name, URI template, title, description, and MIME type', async () => {
      const host = await connectWithDownloads()

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([THE_SOLAR_IMAGE_TEMPLATE])
    })

    it('lists every solar image as a resource, in catalog order', async () => {
      const host = await connectWithDownloads()

      const { resources } = await host.listResources()

      expect(resources).toEqual(THE_SOLAR_IMAGE_RESOURCES)
    })

    describe('when completing an id', () => {
      it('completes an empty value to all five ids', async () => {
        const host = await connectWithDownloads()

        const { completion } = await completeID(host, '')

        expect(completion).toEqual({
          values: ['211193171', '0193', '0304', 'HMIIC', 'HMIB'],
          total: 5,
          hasMore: false
        })
      })

      it('completes a prefix to the one id it starts', async () => {
        const host = await connectWithDownloads()

        const { completion } = await completeID(host, '01')

        expect(completion).toEqual({
          values: ['0193'],
          total: 1,
          hasMore: false
        })
      })

      it('completes a prefix to every id it starts', async () => {
        const host = await connectWithDownloads()

        const { completion } = await completeID(host, 'HMI')

        expect(completion).toEqual({
          values: ['HMIIC', 'HMIB'],
          total: 2,
          hasMore: false
        })
      })

      it('completes a prefix no id starts to nothing', async () => {
        const host = await connectWithDownloads()

        const { completion } = await completeID(host, 'x')

        expect(completion).toEqual(NO_COMPLETIONS)
      })

      it('completes case-sensitively', async () => {
        const host = await connectWithDownloads()

        const { completion } = await completeID(host, 'hmi')

        expect(completion).toEqual(NO_COMPLETIONS)
      })

      it('completes only from the start of an id', async () => {
        const host = await connectWithDownloads()

        const { completion } = await completeID(host, '193')

        expect(completion).toEqual(NO_COMPLETIONS)
      })
    })

    describe('when reading an image', () => {
      it('reads it as a base64 JPEG blob', async () => {
        const host = await connectWithDownloads()

        const { contents } = await host.readResource({
          uri: 'solar-image://sdo/0193'
        })

        expect(contents).toEqual([
          {
            uri: 'solar-image://sdo/0193',
            mimeType: 'image/jpeg',
            blob: '/9j/4AAQ'
          }
        ])
      })

      it('passes fetch the id from the URI', async () => {
        const solarImages = new FakeSolarImageLibrary(SOME_DOWNLOADS)
        const host = await connectWith(solarImages)

        await host.readResource({ uri: 'solar-image://sdo/HMIB' })

        expect(solarImages.requestedFetches).toEqual(['HMIB'])
      })

      it('reads the one the URI names', async () => {
        const host = await connectWithDownloads()

        const { contents } = await host.readResource({
          uri: 'solar-image://sdo/HMIB'
        })

        expect(contents).toEqual([
          {
            uri: 'solar-image://sdo/HMIB',
            mimeType: 'image/jpeg',
            blob: '/9j/2wBD'
          }
        ])
      })
    })

    describe('when reading an id not in the catalog', () => {
      it('rejects with the error fetch throws', async () => {
        const host = await connectWithDownloads()

        const reading = host.readResource({ uri: 'solar-image://sdo/HMIIF' })

        await expect(reading).rejects.toThrow('unknown solar image: HMIIF')
      })
    })

    describe('when reading an id in other case', () => {
      it('passes fetch the id as the URI gives it', async () => {
        const solarImages = new FakeSolarImageLibrary(SOME_DOWNLOADS)
        const host = await connectWith(solarImages)

        await host
          .readResource({ uri: 'solar-image://sdo/hmib' })
          .catch(() => null)

        expect(solarImages.requestedFetches).toEqual(['hmib'])
      })
    })

    describe('when the download fails', () => {
      it('rejects with the error fetch rejects with', async () => {
        const host = await connectWithDownloads()

        const reading = host.readResource({ uri: 'solar-image://sdo/0304' })

        await expect(reading).rejects.toThrow('SDO responded 404 Not Found')
      })
    })

    describe('when reading ids with a comma', () => {
      it('rejects as an unknown resource', async () => {
        const host = await connectWithDownloads()

        const reading = host.readResource({
          uri: 'solar-image://sdo/0193,HMIB'
        })

        await expect(reading).rejects.toThrow(
          'Resource not found: solar-image://sdo/0193,HMIB'
        )
      })
    })

    describe('when reading a URI with a slash in the id', () => {
      it('rejects as an unknown resource', async () => {
        const host = await connectWithDownloads()

        const reading = host.readResource({
          uri: 'solar-image://sdo/latest/0193'
        })

        await expect(reading).rejects.toThrow(
          'Resource not found: solar-image://sdo/latest/0193'
        )
      })
    })

    describe('when reading a URI outside the template', () => {
      it('rejects as an unknown resource', async () => {
        const host = await connectWithDownloads()

        const reading = host.readResource({ uri: 'solar-image://0193' })

        await expect(reading).rejects.toThrow(
          'Resource not found: solar-image://0193'
        )
      })
    })
  })

  it('registers no tools', async () => {
    const host = await connectWithDownloads()

    const { tools } = await host.listTools()

    expect(tools).toEqual([])
  })
})
