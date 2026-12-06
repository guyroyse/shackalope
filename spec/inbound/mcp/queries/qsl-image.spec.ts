import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerQSL_ImageQuery } from '@inbound/mcp/queries/qsl-image'
import { QSL_IMAGE_TEMPLATE } from '@views/uris'
import { toImageName } from '@services/qsl-card/card-image-service'

import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes } from '@domain/card-image'

type StoredImage = CardImage & { bytes: Buffer }

const SERVER_INFO = { name: 'qsl-image-query-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'qsl-image-query-spec-host', version: '1.0.0' }

const A_PNG_IMAGE: StoredImage = {
  name: 'antenna',
  mimeType: 'image/png',
  bytes: Buffer.from('89504e470d0a1a0a', 'hex')
}

const A_JPEG_IMAGE: StoredImage = {
  name: 'beam',
  mimeType: 'image/jpeg',
  bytes: Buffer.from('ffd8ffe00010', 'hex')
}

const A_WEBP_IMAGE: StoredImage = {
  name: 'big-tower',
  mimeType: 'image/webp',
  bytes: Buffer.from('524946460000000057454250', 'hex')
}

const NO_IMAGES: StoredImage[] = []
const ONE_IMAGE = [A_PNG_IMAGE]
const THREE_IMAGES = [A_PNG_IMAGE, A_JPEG_IMAGE, A_WEBP_IMAGE]

/* what the vault's file store throws when it can't read the folder */
const A_LIST_ERROR = new Error('EACCES: permission denied, scandir')

const THE_QSL_IMAGE_TEMPLATE = {
  name: 'qsl-image',
  uriTemplate: 'qsl-image://{name}',
  title: 'QSL Card Background',
  description: 'A saved background image for QSL cards'
}

const THE_ANTENNA_RESOURCE = {
  uri: 'qsl-image://antenna',
  name: 'qsl-image-antenna',
  title: 'antenna',
  description: 'QSL card background "antenna"',
  mimeType: 'image/png'
}

const THE_BEAM_RESOURCE = {
  uri: 'qsl-image://beam',
  name: 'qsl-image-beam',
  title: 'beam',
  description: 'QSL card background "beam"',
  mimeType: 'image/jpeg'
}

const THE_BIG_TOWER_RESOURCE = {
  uri: 'qsl-image://big-tower',
  name: 'qsl-image-big-tower',
  title: 'big-tower',
  description: 'QSL card background "big-tower"',
  mimeType: 'image/webp'
}

const THE_LIST_QSL_IMAGES_TOOL = {
  name: 'list_qsl_images',
  title: 'List QSL Card Images',
  description: 'Lists the saved QSL card background images',
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {},
    additionalProperties: false
  },
  outputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      images: {
        type: 'array',
        items: {
          type: 'object',
          properties: { name: { type: 'string' }, uri: { type: 'string' } },
          required: ['name', 'uri'],
          additionalProperties: false
        }
      }
    },
    required: ['images'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true }
}

const AN_ANTENNA_LISTING = { name: 'antenna', uri: 'qsl-image://antenna' }
const A_BEAM_LISTING = { name: 'beam', uri: 'qsl-image://beam' }
const A_BIG_TOWER_LISTING = { name: 'big-tower', uri: 'qsl-image://big-tower' }

const NO_COMPLETIONS = { values: [], total: 0, hasMore: false }

const THREE_UNNAMED_ARGUMENTS = { filter: 'antenna', limit: 10, sort: 'name' }

class FakeCardImageManagement implements CardImageManagementPort {
  readonly requestedReads: string[] = []
  lists = 0
  #images: StoredImage[] | Error

  constructor(images: StoredImage[] | Error) {
    this.#images = images
  }

  async list(): Promise<CardImage[]> {
    this.lists++
    if (this.#images instanceof Error) throw this.#images
    return this.#images.map(({ name, mimeType }) => ({ name, mimeType }))
  }

  async choose(): Promise<CardImage | null> {
    throw new Error('the QSL image query never chooses an image')
  }

  /* like CardImageService, it normalizes the name before looking it up */
  async read(requestedName: string): Promise<CardImageBytes> {
    this.requestedReads.push(requestedName)
    const name = toImageName(requestedName)
    const images = this.#images instanceof Error ? [] : this.#images
    const image = images.find(image => image.name === name)
    if (!image) throw new Error(`no QSL card image named "${name}"`)

    return { bytes: image.bytes, mimeType: image.mimeType }
  }

  async save(): Promise<CardImage> {
    throw new Error('the QSL image query never saves an image')
  }

  async delete(): Promise<boolean> {
    throw new Error('the QSL image query never deletes an image')
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(
  cardImages: FakeCardImageManagement
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerQSL_ImageQuery(server, cardImages)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function completeName(host: Client, value: string) {
  return host.complete({
    ref: { type: 'ref/resource', uri: QSL_IMAGE_TEMPLATE },
    argument: { name: 'name', value }
  })
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerQSL_ImageQuery', () => {
  describe('the qsl-image resource template', () => {
    it('is listed with its name, URI template, title, and description', async () => {
      const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

      const { resourceTemplates } = await host.listResourceTemplates()

      expect(resourceTemplates).toEqual([THE_QSL_IMAGE_TEMPLATE])
    })

    describe('with no images saved', () => {
      it('lists no resources', async () => {
        const host = await connectWith(new FakeCardImageManagement(NO_IMAGES))

        const { resources } = await host.listResources()

        expect(resources).toEqual([])
      })

      it('completes a name to nothing', async () => {
        const host = await connectWith(new FakeCardImageManagement(NO_IMAGES))

        const { completion } = await completeName(host, '')

        expect(completion).toEqual(NO_COMPLETIONS)
      })
    })

    describe('with one image saved', () => {
      it('lists it as a resource', async () => {
        const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

        const { resources } = await host.listResources()

        expect(resources).toEqual([THE_ANTENNA_RESOURCE])
      })

      it('reads it as a base64 blob with its MIME type', async () => {
        const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

        const { contents } = await host.readResource({
          uri: 'qsl-image://antenna'
        })

        expect(contents).toEqual([
          {
            uri: 'qsl-image://antenna',
            mimeType: 'image/png',
            blob: 'iVBORw0KGgo='
          }
        ])
      })
    })

    describe('with three images saved', () => {
      it('lists all three as resources, in the order list returns them', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { resources } = await host.listResources()

        expect(resources).toEqual([
          THE_ANTENNA_RESOURCE,
          THE_BEAM_RESOURCE,
          THE_BIG_TOWER_RESOURCE
        ])
      })

      it('reads the one the URI names', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { contents } = await host.readResource({
          uri: 'qsl-image://big-tower'
        })

        expect(contents).toEqual([
          {
            uri: 'qsl-image://big-tower',
            mimeType: 'image/webp',
            blob: 'UklGRgAAAABXRUJQ'
          }
        ])
      })

      it('completes an empty value to all three names', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { completion } = await completeName(host, '')

        expect(completion).toEqual({
          values: ['antenna', 'beam', 'big-tower'],
          total: 3,
          hasMore: false
        })
      })

      it('completes a prefix to the one name it starts', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { completion } = await completeName(host, 'be')

        expect(completion).toEqual({
          values: ['beam'],
          total: 1,
          hasMore: false
        })
      })

      it('completes a prefix to every name it starts', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { completion } = await completeName(host, 'b')

        expect(completion).toEqual({
          values: ['beam', 'big-tower'],
          total: 2,
          hasMore: false
        })
      })

      it('completes a prefix no name starts to nothing', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { completion } = await completeName(host, 'x')

        expect(completion).toEqual(NO_COMPLETIONS)
      })

      it('completes case-sensitively', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { completion } = await completeName(host, 'B')

        expect(completion).toEqual(NO_COMPLETIONS)
      })

      it('completes only from the start of a name', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { completion } = await completeName(host, 'tower')

        expect(completion).toEqual(NO_COMPLETIONS)
      })
    })

    describe('when reading a name no image has', () => {
      it('rejects with the error read throws', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const reading = host.readResource({ uri: 'qsl-image://dipole' })

        await expect(reading).rejects.toThrow(
          'no QSL card image named "dipole"'
        )
      })
    })

    describe('when reading a name in other case', () => {
      it('passes read the name as the URI gives it', async () => {
        const cardImages = new FakeCardImageManagement(THREE_IMAGES)
        const host = await connectWith(cardImages)

        await host.readResource({ uri: 'qsl-image://Big-Tower' })

        expect(cardImages.requestedReads).toEqual(['Big-Tower'])
      })

      it('echoes the URI as requested', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { contents } = await host.readResource({
          uri: 'qsl-image://Big-Tower'
        })

        expect(contents).toEqual([
          {
            uri: 'qsl-image://Big-Tower',
            mimeType: 'image/webp',
            blob: 'UklGRgAAAABXRUJQ'
          }
        ])
      })
    })

    describe('when reading a percent-encoded name', () => {
      it('passes read the name still encoded', async () => {
        const cardImages = new FakeCardImageManagement(THREE_IMAGES)
        const host = await connectWith(cardImages)

        await host
          .readResource({ uri: 'qsl-image://big%20tower' })
          .catch(() => null)

        expect(cardImages.requestedReads).toEqual(['big%20tower'])
      })
    })

    describe('when reading a name with a comma', () => {
      it('rejects as an unknown resource', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const reading = host.readResource({ uri: 'qsl-image://antenna,beam' })

        await expect(reading).rejects.toThrow(
          'Resource not found: qsl-image://antenna,beam'
        )
      })
    })

    describe('when reading a URI with a slash in the name', () => {
      it('rejects as an unknown resource', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const reading = host.readResource({ uri: 'qsl-image://big/tower' })

        await expect(reading).rejects.toThrow(
          'Resource not found: qsl-image://big/tower'
        )
      })
    })

    describe('when list rejects', () => {
      it('rejects listing resources', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(A_LIST_ERROR)
        )

        const listing = host.listResources()

        await expect(listing).rejects.toThrow(
          'EACCES: permission denied, scandir'
        )
      })

      it('rejects completing a name', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(A_LIST_ERROR)
        )

        const completing = completeName(host, '')

        await expect(completing).rejects.toThrow(
          'EACCES: permission denied, scandir'
        )
      })
    })
  })

  describe('the list_qsl_images tool', () => {
    it('is listed with its title, description, strict input schema, output schema, and read-only hint', async () => {
      const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_LIST_QSL_IMAGES_TOOL])
    })

    describe('with no images saved', () => {
      it('says none are saved yet', async () => {
        const host = await connectWith(new FakeCardImageManagement(NO_IMAGES))

        const { content } = await host.callTool({ name: 'list_qsl_images' })

        expect(content).toEqual([
          { type: 'text', text: 'No QSL card images saved yet' }
        ])
      })

      it('returns no images as structured content', async () => {
        const host = await connectWith(new FakeCardImageManagement(NO_IMAGES))

        const { structuredContent } = await host.callTool({
          name: 'list_qsl_images'
        })

        expect(structuredContent).toEqual({ images: [] })
      })
    })

    describe('with one image saved', () => {
      it('names it', async () => {
        const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

        const { content } = await host.callTool({ name: 'list_qsl_images' })

        expect(content).toEqual([
          { type: 'text', text: 'Saved QSL card images: antenna' }
        ])
      })

      it('returns its name and URI as structured content', async () => {
        const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

        const { structuredContent } = await host.callTool({
          name: 'list_qsl_images'
        })

        expect(structuredContent).toEqual({ images: [AN_ANTENNA_LISTING] })
      })
    })

    describe('with three images saved', () => {
      it('names all three, separated by commas', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { content } = await host.callTool({ name: 'list_qsl_images' })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'Saved QSL card images: antenna, beam, big-tower'
          }
        ])
      })

      it('returns their names and URIs as structured content', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_IMAGES)
        )

        const { structuredContent } = await host.callTool({
          name: 'list_qsl_images'
        })

        expect(structuredContent).toEqual({
          images: [AN_ANTENNA_LISTING, A_BEAM_LISTING, A_BIG_TOWER_LISTING]
        })
      })
    })

    describe('with an argument it does not name', () => {
      it('returns an input validation error result naming the argument', async () => {
        const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

        const result = await host.callTool({
          name: 'list_qsl_images',
          arguments: { filter: 'antenna' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool list_qsl_images: Unrecognized key: "filter"'
            }
          ],
          isError: true
        })
      })

      it('never calls list', async () => {
        const cardImages = new FakeCardImageManagement(ONE_IMAGE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'list_qsl_images',
          arguments: { filter: 'antenna' }
        })

        expect(cardImages.lists).toEqual(0)
      })
    })

    describe('with three arguments it does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectWith(new FakeCardImageManagement(ONE_IMAGE))

        const result = await host.callTool({
          name: 'list_qsl_images',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool list_qsl_images: Unrecognized keys: "filter", "limit", "sort"'
            }
          ],
          isError: true
        })
      })

      it('never calls list', async () => {
        const cardImages = new FakeCardImageManagement(ONE_IMAGE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'list_qsl_images',
          arguments: THREE_UNNAMED_ARGUMENTS
        })

        expect(cardImages.lists).toEqual(0)
      })
    })

    describe('when list rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(A_LIST_ERROR)
        )

        const result = await host.callTool({ name: 'list_qsl_images' })

        expect(result).toEqual({
          content: [
            { type: 'text', text: 'EACCES: permission denied, scandir' }
          ],
          isError: true
        })
      })
    })
  })
})
