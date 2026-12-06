import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerDeleteQSL_ImageAction } from '@inbound/mcp/actions/delete-qsl-image'
import { toImageName } from '@services/qsl-card/card-image-service'

import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage } from '@domain/card-image'

const SERVER_INFO = { name: 'delete-qsl-image-action-spec', version: '1.0.0' }
const CLIENT_INFO = {
  name: 'delete-qsl-image-action-spec-host',
  version: '1.0.0'
}

const THREE_SAVED_NAMES = ['antenna', 'beam', 'my-shack']

const A_NAME_AND_AN_UNNAMED_FIELD = { name: 'beam', confirm: false }

const A_NAME_AND_THREE_UNNAMED_FIELDS = {
  name: 'beam',
  confirm: false,
  force: true,
  reason: 'faded'
}

/* what the vault's file store throws when it can't remove the file */
const A_REMOVE_ERROR = new Error('EACCES: permission denied, unlink')

const THE_DELETE_QSL_IMAGE_TOOL = {
  name: 'delete_qsl_image',
  title: 'Delete QSL Card Image',
  description: 'Deletes a saved QSL card background image',
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Name of the image to delete' }
    },
    required: ['name'],
    additionalProperties: false
  },
  outputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: { deleted: { type: 'boolean' } },
    required: ['deleted'],
    additionalProperties: false
  },
  annotations: { destructiveHint: true, idempotentHint: true }
}

class FakeCardImageManagement implements CardImageManagementPort {
  readonly received: string[] = []
  #saved: string[] | Error

  /* the names saved in the vault, or what delete throws */
  constructor(saved: string[] | Error) {
    this.#saved = saved
  }

  async list(): Promise<CardImage[]> {
    throw new Error('the delete QSL image action never lists images')
  }

  async choose(): Promise<CardImage | null> {
    throw new Error('the delete QSL image action never chooses an image')
  }

  async read(): Promise<{ data: string; mimeType: string }> {
    throw new Error('the delete QSL image action never reads an image')
  }

  async save(): Promise<CardImage> {
    throw new Error('the delete QSL image action never saves an image')
  }

  /* like CardImageService, it normalizes the name before deleting */
  async delete(requestedName: string): Promise<boolean> {
    this.received.push(requestedName)
    if (this.#saved instanceof Error) throw this.#saved
    return this.#saved.includes(toImageName(requestedName))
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
  registerDeleteQSL_ImageAction(server, cardImages)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerDeleteQSL_ImageAction', () => {
  describe('the delete_qsl_image tool', () => {
    it('is listed with its title, description, strict input schema, output schema, and destructive and idempotent hints', async () => {
      const host = await connectWith(
        new FakeCardImageManagement(THREE_SAVED_NAMES)
      )

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_DELETE_QSL_IMAGE_TOOL])
    })

    describe('with the name of a saved image', () => {
      it('passes delete the name', async () => {
        const cardImages = new FakeCardImageManagement(THREE_SAVED_NAMES)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'beam' }
        })

        expect(cardImages.received).toEqual(['beam'])
      })

      it('says it deleted the image', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const { content } = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'beam' }
        })

        expect(content).toEqual([
          { type: 'text', text: 'Deleted QSL card image "beam"' }
        ])
      })

      it('returns deleted as true in the structured content', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const { structuredContent } = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'beam' }
        })

        expect(structuredContent).toEqual({ deleted: true })
      })
    })

    describe('with a name that normalizes to a saved image', () => {
      it('passes delete the name as given', async () => {
        const cardImages = new FakeCardImageManagement(THREE_SAVED_NAMES)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: ' My Shack! ' }
        })

        expect(cardImages.received).toEqual([' My Shack! '])
      })

      it('says it deleted the image, by its normalized name', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: ' My Shack! ' }
        })

        expect(result).toEqual({
          content: [
            { type: 'text', text: 'Deleted QSL card image "my-shack"' }
          ],
          structuredContent: { deleted: true }
        })
      })
    })

    describe('with a name no image has', () => {
      it('says no image has that name', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const { content } = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'Big Tower' }
        })

        expect(content).toEqual([
          { type: 'text', text: 'No QSL card image named "big-tower"' }
        ])
      })

      it('returns deleted as false in the structured content, without an error flag', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'Big Tower' }
        })

        expect(result).toEqual({
          content: [
            { type: 'text', text: 'No QSL card image named "big-tower"' }
          ],
          structuredContent: { deleted: false }
        })
      })
    })

    describe('with no images saved', () => {
      it('says no image has that name', async () => {
        const host = await connectWith(new FakeCardImageManagement([]))

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'beam' }
        })

        expect(result).toEqual({
          content: [{ type: 'text', text: 'No QSL card image named "beam"' }],
          structuredContent: { deleted: false }
        })
      })
    })

    describe('with a name that has no letters or digits', () => {
      it('returns an error result naming the unusable name', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: '!!!' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: `"!!!" can't be used as an image name`
            }
          ],
          isError: true
        })
      })
    })

    describe('with an empty name', () => {
      it('returns an error result naming the unusable name', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: '' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: `"" can't be used as an image name`
            }
          ],
          isError: true
        })
      })
    })

    describe('without a name', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({ name: 'delete_qsl_image' })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool delete_qsl_image: name: Invalid input: expected string, received undefined'
            }
          ],
          isError: true
        })
      })

      it('never calls delete', async () => {
        const cardImages = new FakeCardImageManagement(THREE_SAVED_NAMES)
        const host = await connectWith(cardImages)

        await host.callTool({ name: 'delete_qsl_image' })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('with a number for the name', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 42 }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool delete_qsl_image: name: Invalid input: expected string, received number'
            }
          ],
          isError: true
        })
      })
    })

    describe('with a name and a field the schema does not name', () => {
      it('returns an input validation error result naming the field', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: A_NAME_AND_AN_UNNAMED_FIELD
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool delete_qsl_image: Unrecognized key: "confirm"'
            }
          ],
          isError: true
        })
      })

      it('never calls delete', async () => {
        const cardImages = new FakeCardImageManagement(THREE_SAVED_NAMES)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'delete_qsl_image',
          arguments: A_NAME_AND_AN_UNNAMED_FIELD
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('with a name and three fields the schema does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(THREE_SAVED_NAMES)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: A_NAME_AND_THREE_UNNAMED_FIELDS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool delete_qsl_image: Unrecognized keys: "confirm", "force", "reason"'
            }
          ],
          isError: true
        })
      })

      it('never calls delete', async () => {
        const cardImages = new FakeCardImageManagement(THREE_SAVED_NAMES)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'delete_qsl_image',
          arguments: A_NAME_AND_THREE_UNNAMED_FIELDS
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('when delete rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(A_REMOVE_ERROR)
        )

        const result = await host.callTool({
          name: 'delete_qsl_image',
          arguments: { name: 'beam' }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'EACCES: permission denied, unlink'
            }
          ],
          isError: true
        })
      })
    })
  })
})
