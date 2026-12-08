import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerSaveQSL_ImageTool } from '@inbound/mcp/qsl-images/save-qsl-image'
import { toImageName } from '@services/qsl-card/card-image-service'

import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes, ImageSource } from '@domain/card-image'

type SaveRequest = { name: string; source: ImageSource }

const SERVER_INFO = { name: 'save-qsl-image-tool-spec', version: '1.0.0' }
const CLIENT_INFO = {
  name: 'save-qsl-image-tool-spec-host',
  version: '1.0.0'
}

const PNG_MIME_TYPE = 'image/png'
const JPEG_MIME_TYPE = 'image/jpeg'

const AN_IMAGE_URL = 'https://example.com/shack.png'
const SOME_IMAGE_DATA = '/9j/4AAQSkZJRgABAQ=='

const A_URL_TO_SAVE = { name: 'shack', url: AN_IMAGE_URL }
const SOME_DATA_TO_SAVE = { name: 'beam', data: SOME_IMAGE_DATA }

const A_URL_AND_A_MIME_TYPE = { ...A_URL_TO_SAVE, mimeType: 'image/gif' }

const A_URL_AND_THREE_UNNAMED_FIELDS = {
  ...A_URL_TO_SAVE,
  mimeType: 'image/gif',
  width: 1200,
  height: 800
}

const A_URL_DATA_AND_A_MIME_TYPE = {
  name: 'shack',
  url: AN_IMAGE_URL,
  data: SOME_IMAGE_DATA,
  mimeType: 'image/gif'
}

const A_NAME_AND_A_MIME_TYPE = { name: 'shack', mimeType: 'image/gif' }

const A_URL_AND_A_MIME_TYPE_WITHOUT_A_NAME = {
  url: AN_IMAGE_URL,
  mimeType: 'image/gif'
}

/* the message CardImageService throws for bytes that aren't an image */
const A_NOT_AN_IMAGE_ERROR = new Error('not a PNG, JPEG, GIF, or WebP image')

const EXACTLY_ONE_ERROR_RESULT = {
  content: [
    {
      type: 'text',
      text: 'Input validation error: Invalid arguments for tool save_qsl_image: provide exactly one of url or data'
    }
  ],
  isError: true
}

const A_MISSING_NAME_ERROR_RESULT = {
  content: [
    {
      type: 'text',
      text: 'Input validation error: Invalid arguments for tool save_qsl_image: name: Invalid input: expected string, received undefined'
    }
  ],
  isError: true
}

const AN_UNRECOGNIZED_KEY_AND_EXACTLY_ONE_ERROR_RESULT = {
  content: [
    {
      type: 'text',
      text: 'Input validation error: Invalid arguments for tool save_qsl_image: Unrecognized key: "mimeType", provide exactly one of url or data'
    }
  ],
  isError: true
}

/* the refinement never reaches the JSON schema */
const THE_SAVE_QSL_IMAGE_TOOL = {
  name: 'save_qsl_image',
  title: 'Save QSL Card Image',
  description:
    'Saves a background image for QSL cards (PNG, JPEG, GIF, or WebP, up to 5 MB), downloaded from a URL or given as base64 data. Saving under an existing name replaces that image.',
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Name to save it under, e.g. "shack"'
      },
      url: { type: 'string', description: 'http(s) URL of the image' },
      data: { type: 'string', description: 'Base64-encoded image data' }
    },
    required: ['name'],
    additionalProperties: false
  },
  outputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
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

class FakeCardImageManagement implements CardImageManagementPort {
  readonly received: SaveRequest[] = []
  #outcome: string | Error

  /* the MIME type the store reports for the saved file, or what save throws */
  constructor(outcome: string | Error) {
    this.#outcome = outcome
  }

  async list(): Promise<CardImage[]> {
    throw new Error('the save_qsl_image tool never lists images')
  }

  async choose(): Promise<CardImage | null> {
    throw new Error('the save_qsl_image tool never chooses an image')
  }

  async read(): Promise<CardImageBytes> {
    throw new Error('the save_qsl_image tool never reads an image')
  }

  /* like CardImageService, it saves under the normalized name */
  async save(requestedName: string, source: ImageSource): Promise<CardImage> {
    this.received.push({ name: requestedName, source })
    if (this.#outcome instanceof Error) throw this.#outcome
    return { name: toImageName(requestedName), mimeType: this.#outcome }
  }

  async delete(): Promise<boolean> {
    throw new Error('the save_qsl_image tool never deletes an image')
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
  registerSaveQSL_ImageTool(server, cardImages)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerSaveQSL_ImageTool', () => {
  describe('the save_qsl_image tool', () => {
    it('is listed with its title, one-line description, strict input schema, and output schema, but no annotations', async () => {
      const host = await connectWith(new FakeCardImageManagement(PNG_MIME_TYPE))

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_SAVE_QSL_IMAGE_TOOL])
    })

    describe('with a name and a URL', () => {
      it('passes save the name and the URL', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_TO_SAVE
        })

        expect(cardImages.received).toEqual([
          { name: 'shack', source: { url: AN_IMAGE_URL } }
        ])
      })

      it('returns a confirmation and a link to the saved image', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const { content } = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_TO_SAVE
        })

        expect(content).toEqual([
          { type: 'text', text: 'Saved QSL card image "shack"' },
          {
            type: 'resource_link',
            uri: 'qsl-image://shack',
            name: 'shack',
            mimeType: 'image/png'
          }
        ])
      })

      it('returns the name and URI as structured content', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const { structuredContent } = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_TO_SAVE
        })

        expect(structuredContent).toEqual({
          name: 'shack',
          uri: 'qsl-image://shack'
        })
      })
    })

    describe('with a name and base64 data', () => {
      it('passes save the name and the data', async () => {
        const cardImages = new FakeCardImageManagement(JPEG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: SOME_DATA_TO_SAVE
        })

        expect(cardImages.received).toEqual([
          { name: 'beam', source: { data: SOME_IMAGE_DATA } }
        ])
      })

      it('returns a confirmation and a link to the saved image', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(JPEG_MIME_TYPE)
        )

        const { content } = await host.callTool({
          name: 'save_qsl_image',
          arguments: SOME_DATA_TO_SAVE
        })

        expect(content).toEqual([
          { type: 'text', text: 'Saved QSL card image "beam"' },
          {
            type: 'resource_link',
            uri: 'qsl-image://beam',
            name: 'beam',
            mimeType: 'image/jpeg'
          }
        ])
      })

      it('returns the name and URI as structured content', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(JPEG_MIME_TYPE)
        )

        const { structuredContent } = await host.callTool({
          name: 'save_qsl_image',
          arguments: SOME_DATA_TO_SAVE
        })

        expect(structuredContent).toEqual({
          name: 'beam',
          uri: 'qsl-image://beam'
        })
      })
    })

    describe('with a name that save normalizes', () => {
      it('passes save the name as given', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'My Shack!', url: AN_IMAGE_URL }
        })

        expect(cardImages.received).toEqual([
          { name: 'My Shack!', source: { url: AN_IMAGE_URL } }
        ])
      })

      it('returns the name save returns, in the text, the link, and the structured content', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'My Shack!', url: AN_IMAGE_URL }
        })

        expect(result).toEqual({
          content: [
            { type: 'text', text: 'Saved QSL card image "my-shack"' },
            {
              type: 'resource_link',
              uri: 'qsl-image://my-shack',
              name: 'my-shack',
              mimeType: 'image/png'
            }
          ],
          structuredContent: { name: 'my-shack', uri: 'qsl-image://my-shack' }
        })
      })
    })

    describe('with an empty URL', () => {
      it('passes save the empty URL', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack', url: '' }
        })

        expect(cardImages.received).toEqual([
          { name: 'shack', source: { url: '' } }
        ])
      })
    })

    describe('with empty data', () => {
      it('passes save the empty data', async () => {
        const cardImages = new FakeCardImageManagement(
          new Error('image data is empty or not base64')
        )
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack', data: '' }
        })

        expect(cardImages.received).toEqual([
          { name: 'shack', source: { data: '' } }
        ])
      })
    })

    describe('with both a URL and data', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack', url: AN_IMAGE_URL, data: SOME_IMAGE_DATA }
        })

        expect(result).toEqual(EXACTLY_ONE_ERROR_RESULT)
      })

      it('never calls save', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack', url: AN_IMAGE_URL, data: SOME_IMAGE_DATA }
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('with neither a URL nor data', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack' }
        })

        expect(result).toEqual(EXACTLY_ONE_ERROR_RESULT)
      })

      it('never calls save', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack' }
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('without a name', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: { url: AN_IMAGE_URL }
        })

        expect(result).toEqual(A_MISSING_NAME_ERROR_RESULT)
      })
    })

    describe('with no arguments', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({ name: 'save_qsl_image' })

        expect(result).toEqual(A_MISSING_NAME_ERROR_RESULT)
      })
    })

    describe('with a number for the URL', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: { name: 'shack', url: 42 }
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool save_qsl_image: url: Invalid input: expected string, received number'
            }
          ],
          isError: true
        })
      })
    })

    describe('with a URL and a field the schema does not name', () => {
      it('returns an input validation error result naming the field', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_AND_A_MIME_TYPE
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool save_qsl_image: Unrecognized key: "mimeType"'
            }
          ],
          isError: true
        })
      })

      it('never calls save', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_AND_A_MIME_TYPE
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('with a URL and three fields the schema does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_AND_THREE_UNNAMED_FIELDS
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool save_qsl_image: Unrecognized keys: "mimeType", "width", "height"'
            }
          ],
          isError: true
        })
      })

      it('never calls save', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_AND_THREE_UNNAMED_FIELDS
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('with both a URL and data and a field the schema does not name', () => {
      it('returns an input validation error result naming the field and the exactly-one rule', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_DATA_AND_A_MIME_TYPE
        })

        expect(result).toEqual(AN_UNRECOGNIZED_KEY_AND_EXACTLY_ONE_ERROR_RESULT)
      })

      it('never calls save', async () => {
        const cardImages = new FakeCardImageManagement(PNG_MIME_TYPE)
        const host = await connectWith(cardImages)

        await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_DATA_AND_A_MIME_TYPE
        })

        expect(cardImages.received).toEqual([])
      })
    })

    describe('with neither a URL nor data and a field the schema does not name', () => {
      it('returns an input validation error result naming the field and the exactly-one rule', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_NAME_AND_A_MIME_TYPE
        })

        expect(result).toEqual(AN_UNRECOGNIZED_KEY_AND_EXACTLY_ONE_ERROR_RESULT)
      })
    })

    describe('without a name and with a field the schema does not name', () => {
      /* a missing name stops the refinement from running at all */
      it('returns an input validation error result naming the missing name and the field, but not the exactly-one rule', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(PNG_MIME_TYPE)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: A_URL_AND_A_MIME_TYPE_WITHOUT_A_NAME
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool save_qsl_image: name: Invalid input: expected string, received undefined, Unrecognized key: "mimeType"'
            }
          ],
          isError: true
        })
      })
    })

    describe('when save rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectWith(
          new FakeCardImageManagement(A_NOT_AN_IMAGE_ERROR)
        )

        const result = await host.callTool({
          name: 'save_qsl_image',
          arguments: SOME_DATA_TO_SAVE
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'not a PNG, JPEG, GIF, or WebP image'
            }
          ],
          isError: true
        })
      })
    })
  })
})
