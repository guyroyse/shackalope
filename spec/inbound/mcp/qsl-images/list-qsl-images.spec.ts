import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerListQSL_ImagesTool } from '@inbound/mcp/qsl-images/list-qsl-images'

import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes } from '@domain/card-image'

const SERVER_INFO = { name: 'list-qsl-images-tool-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'list-qsl-images-tool-spec-host', version: '1.0.0' }

const A_PNG_IMAGE: CardImage = {
  name: 'antenna',
  mimeType: 'image/png'
}

const A_JPEG_IMAGE: CardImage = {
  name: 'beam',
  mimeType: 'image/jpeg'
}

const A_WEBP_IMAGE: CardImage = {
  name: 'big-tower',
  mimeType: 'image/webp'
}

const NO_IMAGES: CardImage[] = []
const ONE_IMAGE = [A_PNG_IMAGE]
const THREE_IMAGES = [A_PNG_IMAGE, A_JPEG_IMAGE, A_WEBP_IMAGE]

/* what the vault's file store throws when it can't read the folder */
const A_LIST_ERROR = new Error('EACCES: permission denied, scandir')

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
          properties: {
            name: {
              type: 'string',
              description: "What to pass as show_qsl_card's image argument"
            },
            uri: {
              type: 'string',
              description: 'The qsl-image resource holding the image'
            }
          },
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

const THREE_UNNAMED_ARGUMENTS = { filter: 'antenna', limit: 10, sort: 'name' }

class FakeCardImageManagement implements CardImageManagementPort {
  lists = 0
  #images: CardImage[] | Error

  constructor(images: CardImage[] | Error) {
    this.#images = images
  }

  async list(): Promise<CardImage[]> {
    this.lists++
    if (this.#images instanceof Error) throw this.#images
    return this.#images
  }

  async choose(): Promise<CardImage | null> {
    throw new Error('the list_qsl_images tool never chooses an image')
  }

  async read(): Promise<CardImageBytes> {
    throw new Error('the list_qsl_images tool never reads an image')
  }

  async save(): Promise<CardImage> {
    throw new Error('the list_qsl_images tool never saves an image')
  }

  async delete(): Promise<boolean> {
    throw new Error('the list_qsl_images tool never deletes an image')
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
  registerListQSL_ImagesTool(server, cardImages)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerListQSL_ImagesTool', () => {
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
