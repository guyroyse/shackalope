import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BANDS } from '@domain/band'
import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import { registerQSL_CardView } from '@inbound/mcp/views/qsl-card/show-qsl-card'
import { toImageName } from '@services/qsl-card/card-image-service'

import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes } from '@domain/card-image'
import type { StationManagementPort } from '@services/station/station-service'

const SERVER_INFO = { name: 'qsl-card-view-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'qsl-card-view-spec-host', version: '1.0.0' }

const THE_CURRENT_TIME = new Date('2026-12-05T18:42:37.512Z')
const JUST_BEFORE_MIDNIGHT = new Date('2026-12-31T23:59:59.999Z')

const A_FULL_STATION = Station.of({
  callsign: Callsign.parse('W1AW'),
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: GridSquare.parse('FN31pr')
})

const A_SPARSE_STATION = Station.of({
  callsign: Callsign.parse('K1ABC'),
  operatorName: null,
  qth: null,
  grid: null
})

const A_PNG_IMAGE = { name: 'antenna', mimeType: 'image/png' }
const A_JPEG_IMAGE = { name: 'beam', mimeType: 'image/jpeg' }
const A_WEBP_IMAGE = { name: 'big-tower', mimeType: 'image/webp' }

const NO_IMAGES: CardImage[] = []
const ONE_IMAGE = [A_PNG_IMAGE]
const THREE_IMAGES = [A_PNG_IMAGE, A_JPEG_IMAGE, A_WEBP_IMAGE]

const A_MINIMAL_CONTACT = { callsign: 'N0XYZ', mode: 'SSB' }

const A_FULL_CONTACT = {
  callsign: 'n0xyz',
  operatorName: 'Pat',
  date: '2026-11-30',
  time: '23:59',
  frequency: 14.074,
  band: '20m',
  mode: 'FT8',
  rst: '-10',
  remarks: 'Tnx for the POTA QSO!',
  image: 'Big Tower'
}

const THE_FULL_STATION_JSON = {
  callsign: 'W1AW',
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: 'FN31pr'
}

const THE_MINIMAL_CONTACT_JSON = {
  callsign: 'N0XYZ',
  operatorName: null,
  date: '2026-12-05',
  time: '18:42',
  frequency: null,
  band: null,
  mode: 'SSB',
  rst: null
}

const A_MINIMAL_CARD = {
  station: THE_FULL_STATION_JSON,
  contact: THE_MINIMAL_CONTACT_JSON,
  remarks: null,
  image: { name: 'antenna', uri: 'qsl-image://antenna' }
}

const A_MISSING_QSL_CARD_VIEW_ERROR =
  /^the qsl-card view isn't built; run npm run build$/

/* what the vault's file store throws when it can't read the station file */
const A_STATION_READ_ERROR = new Error('EACCES: permission denied, open')

const THE_QSL_CARD_VIEW_RESOURCE = {
  name: 'qsl-card',
  title: 'QSL Card View',
  uri: 'ui://qsl-card/qsl-card.html',
  description: 'A QSL card confirming a contact',
  mimeType: 'text/html;profile=mcp-app'
}

const A_CONTACT_AND_AN_UNNAMED_FIELD = { ...A_MINIMAL_CONTACT, power: '100' }

const A_CONTACT_AND_THREE_UNNAMED_FIELDS = {
  ...A_MINIMAL_CONTACT,
  power: '100',
  antenna: 'dipole',
  county: 'Hartford'
}

const NULLABLE_STRING = { type: ['string', 'null'] }
const A_BAND = { type: 'string', enum: [...BANDS] }

const THE_CARD_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    station: {
      type: 'object',
      properties: {
        callsign: { type: 'string' },
        operatorName: NULLABLE_STRING,
        qth: {
          type: ['string', 'null'],
          description: "The station's location, e.g. a town"
        },
        grid: {
          type: ['string', 'null'],
          description: 'Maidenhead grid locator, e.g. FN31pr'
        }
      },
      required: ['callsign', 'operatorName', 'qth', 'grid'],
      additionalProperties: false
    },
    contact: {
      type: 'object',
      properties: {
        callsign: { type: 'string' },
        operatorName: NULLABLE_STRING,
        date: { type: 'string' },
        time: { type: 'string' },
        frequency: { type: ['number', 'null'] },
        band: { anyOf: [A_BAND, { type: 'null' }] },
        mode: { type: 'string' },
        rst: NULLABLE_STRING
      },
      required: [
        'callsign',
        'operatorName',
        'date',
        'time',
        'frequency',
        'band',
        'mode',
        'rst'
      ],
      additionalProperties: false
    },
    remarks: NULLABLE_STRING,
    image: {
      anyOf: [
        {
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
        },
        { type: 'null' }
      ]
    }
  },
  required: ['station', 'contact', 'remarks', 'image'],
  additionalProperties: false
}

const THE_SHOW_QSL_CARD_TOOL = {
  name: 'show_qsl_card',
  title: 'Show QSL Card',
  description:
    "Shows the user a QSL card from this station to another station, confirming a contact (QSO). The sending station's details come from get_station / set_station. Uses a saved background image: the one named, or the only one saved, or a random one if several are saved.",
  inputSchema: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      callsign: {
        type: 'string',
        description: 'Callsign of the station worked'
      },
      operatorName: {
        type: 'string',
        description: "The other operator's name, if known"
      },
      date: {
        type: 'string',
        pattern: String.raw`^\d{4}-\d{2}-\d{2}$`,
        description: 'UTC date of the contact, YYYY-MM-DD. Defaults to today.'
      },
      time: {
        type: 'string',
        pattern: String.raw`^([01]\d|2[0-3]):[0-5]\d$`,
        description: 'UTC time of the contact, HH:MM. Defaults to now.'
      },
      frequency: {
        type: 'number',
        exclusiveMinimum: 0,
        description: 'Frequency in MHz, e.g. 14.074'
      },
      band: {
        ...A_BAND,
        description: 'Band, e.g. 20m'
      },
      mode: { type: 'string', description: 'Mode, e.g. SSB, CW, FT8, FM' },
      rst: {
        type: 'string',
        description: 'Signal report sent, e.g. 59 for phone or 599 for CW'
      },
      remarks: {
        type: 'string',
        description: 'A short note for the card, e.g. "Tnx for the POTA QSO!"'
      },
      image: {
        type: 'string',
        description:
          'Name of a saved background image. Omit to pick automatically.'
      }
    },
    required: ['callsign', 'mode'],
    additionalProperties: false
  },
  outputSchema: THE_CARD_JSON_SCHEMA,
  _meta: {
    ui: { resourceUri: 'ui://qsl-card/qsl-card.html' },
    'ui/resourceUri': 'ui://qsl-card/qsl-card.html'
  }
}

class FakeCardImageManagement implements CardImageManagementPort {
  readonly requested: (string | null)[] = []
  #images: CardImage[]

  constructor(images: CardImage[]) {
    this.#images = images
  }

  async list(): Promise<CardImage[]> {
    throw new Error('the QSL card view never lists images')
  }

  /* like CardImageService, except that with several images saved and none
     named, it takes the first rather than one at random */
  async choose(requested: string | null): Promise<CardImage | null> {
    this.requested.push(requested)
    if (requested === null) return this.#images[0] ?? null

    const name = toImageName(requested)
    const image = this.#images.find(image => image.name === name)
    if (image) return image

    const available = this.#images.map(image => image.name).join(', ')
    throw new Error(
      `no QSL card image named "${name}" (saved: ${available || 'none'})`
    )
  }

  async read(): Promise<CardImageBytes> {
    throw new Error('the QSL card view never reads an image')
  }

  async save(): Promise<CardImage> {
    throw new Error('the QSL card view never saves an image')
  }

  async delete(): Promise<boolean> {
    throw new Error('the QSL card view never deletes an image')
  }
}

class FakeStationManagement implements StationManagementPort {
  gets = 0
  #outcome: Station | Error

  constructor(outcome: Station | Error) {
    this.#outcome = outcome
  }

  async get(): Promise<Station> {
    this.gets++
    if (this.#outcome instanceof Error) throw this.#outcome
    return this.#outcome
  }

  async update(): Promise<Station> {
    throw new Error('the QSL card view never updates the station')
  }
}

let server: McpServer
let client: Client

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(
  station: FakeStationManagement,
  cardImages: FakeCardImageManagement
): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerQSL_CardView(server, cardImages, station)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function connectWithImages(images: CardImage[]): Promise<Client> {
  return connectWith(
    new FakeStationManagement(A_FULL_STATION),
    new FakeCardImageManagement(images)
  )
}

function showCard(host: Client, details: Record<string, unknown>) {
  return host.callTool({ name: 'show_qsl_card', arguments: details })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(THE_CURRENT_TIME)
})

afterEach(async () => {
  vi.useRealTimers()
  await client.close()
  await server.close()
})

describe('registerQSL_CardView', () => {
  describe('the qsl-card view resource', () => {
    it('is listed with its name, title, URI, description, and MCP App MIME type', async () => {
      const host = await connectWithImages(ONE_IMAGE)

      const { resources } = await host.listResources()

      expect(resources).toEqual([THE_QSL_CARD_VIEW_RESOURCE])
    })

    /* from source, the views folder resolves beside view-resource.ts,
       where no built view ever is, so reading always finds it missing */
    it("rejects reading, saying the view isn't built and how to build it", async () => {
      const host = await connectWithImages(ONE_IMAGE)

      const reading = host.readResource({ uri: 'ui://qsl-card/qsl-card.html' })

      await expect(reading).rejects.toThrow(A_MISSING_QSL_CARD_VIEW_ERROR)
    })
  })

  describe('the show_qsl_card tool', () => {
    it('is listed with its title, one-line description, strict input schema, output schema, and view URI, but no annotations', async () => {
      const host = await connectWithImages(ONE_IMAGE)

      const { tools } = await host.listTools()

      expect(tools).toEqual([THE_SHOW_QSL_CARD_TOOL])
    })

    describe('with only a callsign and a phone mode', () => {
      it('describes a card dated now, with no report and the only image', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, A_MINIMAL_CONTACT)

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 18:42 UTC, SSB. Card image: antenna.'
          }
        ])
      })

      it('returns the card, dated now, as structured content', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, A_MINIMAL_CONTACT)

        expect(structuredContent).toEqual(A_MINIMAL_CARD)
      })

      it('asks choose for any image', async () => {
        const cardImages = new FakeCardImageManagement(ONE_IMAGE)
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION),
          cardImages
        )

        await showCard(host, A_MINIMAL_CONTACT)

        expect(cardImages.requested).toEqual([null])
      })
    })

    describe('with every field given', () => {
      it('describes the card with the given details', async () => {
        const host = await connectWithImages(THREE_IMAGES)

        const { content } = await showCard(host, A_FULL_CONTACT)

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-11-30 23:59 UTC, 14.074 MHz (20m), FT8, RST -10. Card image: big-tower.'
          }
        ])
      })

      it('returns the card with the given details as structured content', async () => {
        const host = await connectWithImages(THREE_IMAGES)

        const { structuredContent } = await showCard(host, A_FULL_CONTACT)

        expect(structuredContent).toEqual({
          station: THE_FULL_STATION_JSON,
          contact: {
            callsign: 'N0XYZ',
            operatorName: 'Pat',
            date: '2026-11-30',
            time: '23:59',
            frequency: 14.074,
            band: '20m',
            mode: 'FT8',
            rst: '-10'
          },
          remarks: 'Tnx for the POTA QSO!',
          image: { name: 'big-tower', uri: 'qsl-image://big-tower' }
        })
      })

      it('asks choose for the named image as given', async () => {
        const cardImages = new FakeCardImageManagement(THREE_IMAGES)
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION),
          cardImages
        )

        await showCard(host, A_FULL_CONTACT)

        expect(cardImages.requested).toEqual(['Big Tower'])
      })
    })

    describe('with a station that has only a callsign', () => {
      it('returns the station JSON with null fields in the card', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_SPARSE_STATION),
          new FakeCardImageManagement(ONE_IMAGE)
        )

        const { structuredContent } = await showCard(host, A_MINIMAL_CONTACT)

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          station: {
            callsign: 'K1ABC',
            operatorName: null,
            qth: null,
            grid: null
          }
        })
      })
    })

    describe('with no images saved', () => {
      it('describes the card and suggests saving an image', async () => {
        const host = await connectWithImages(NO_IMAGES)

        const { content } = await showCard(host, A_MINIMAL_CONTACT)

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 18:42 UTC, SSB. No card image saved yet; save one with save_qsl_image.'
          }
        ])
      })

      it('returns the card with a null image as structured content', async () => {
        const host = await connectWithImages(NO_IMAGES)

        const { structuredContent } = await showCard(host, A_MINIMAL_CONTACT)

        expect(structuredContent).toEqual({ ...A_MINIMAL_CARD, image: null })
      })
    })

    describe('with three images saved and none named', () => {
      it('uses the image choose returns', async () => {
        const host = await connectWithImages(THREE_IMAGES)

        const { structuredContent } = await showCard(host, A_MINIMAL_CONTACT)

        expect(structuredContent).toEqual(A_MINIMAL_CARD)
      })
    })

    describe('with an image name no image has', () => {
      it('returns an error result naming the saved images', async () => {
        const host = await connectWithImages(THREE_IMAGES)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          image: 'dipole'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'no QSL card image named "dipole" (saved: antenna, beam, big-tower)'
            }
          ],
          isError: true
        })
      })

      it('never gets the station', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(
          station,
          new FakeCardImageManagement(THREE_IMAGES)
        )

        await showCard(host, { ...A_MINIMAL_CONTACT, image: 'dipole' })

        expect(station.gets).toEqual(0)
      })
    })

    describe('when getting the station rejects', () => {
      it('returns an error result holding the error message', async () => {
        const host = await connectWith(
          new FakeStationManagement(A_STATION_READ_ERROR),
          new FakeCardImageManagement(ONE_IMAGE)
        )

        const result = await showCard(host, A_MINIMAL_CONTACT)

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'EACCES: permission denied, open'
            }
          ],
          isError: true
        })
      })
    })

    describe('with a callsign that does not parse', () => {
      it('returns an error result holding the parse error', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, { callsign: 'N0@XYZ', mode: 'SSB' })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: `"N0@XYZ" doesn't look like a callsign`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a CW contact and no report', () => {
      it('describes it without a report', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          callsign: 'N0XYZ',
          mode: 'CW'
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 18:42 UTC, CW. Card image: antenna.'
          }
        ])
      })
    })

    describe('with a mode that is padded and lowercase', () => {
      it('returns the card with the mode as given', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          mode: ' ft8 '
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, mode: ' ft8 ' }
        })
      })
    })

    describe('with an empty mode', () => {
      it('returns the card with the mode empty', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          mode: ''
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, mode: '' }
        })
      })
    })

    describe('with a report that is padded and lowercase', () => {
      it('returns the card with the report as given', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          rst: ' 5nn '
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, rst: ' 5nn ' }
        })
      })
    })

    describe('with an empty report', () => {
      it('returns the card with the report empty', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          rst: ''
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, rst: '' }
        })
      })
    })

    describe('with an empty operator name', () => {
      it('returns the card with the operator name empty', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          operatorName: ''
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, operatorName: '' }
        })
      })
    })

    describe('with a digital mode and no report', () => {
      it('describes it without a report', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          callsign: 'N0XYZ',
          mode: 'FT8'
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 18:42 UTC, FT8. Card image: antenna.'
          }
        ])
      })
    })

    describe('with a frequency in a band and no band', () => {
      it('describes it with the frequency alone', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          frequency: 7.2
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 18:42 UTC, 7.2 MHz, SSB. Card image: antenna.'
          }
        ])
      })

      it('returns the card with a null band', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          frequency: 7.2
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, frequency: 7.2 }
        })
      })
    })

    describe('with a band and a frequency in another band', () => {
      it('returns the card with both as given', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          frequency: 7.074,
          band: '20m'
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: {
            ...THE_MINIMAL_CONTACT_JSON,
            frequency: 7.074,
            band: '20m'
          }
        })
      })
    })

    describe('with a band and no frequency', () => {
      /* suspected bug: the band keeps the parentheses meant to follow a
         frequency */
      it('describes it with the band in parentheses', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          band: '40m'
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 18:42 UTC, (40m), SSB. Card image: antenna.'
          }
        ])
      })
    })

    describe('with a band that is not an amateur band', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          band: '20M'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_qsl_card: band: Invalid option: expected one of "2200m"|"630m"|"160m"|"80m"|"60m"|"40m"|"30m"|"20m"|"17m"|"15m"|"12m"|"10m"|"6m"|"4m"|"2m"|"1.25m"|"70cm"|"33cm"|"23cm"'
            }
          ],
          isError: true
        })
      })
    })

    describe('with a date that is not YYYY-MM-DD', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          date: '12/05/2026'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: date: Invalid string: must match pattern /^\d{4}-\d{2}-\d{2}$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a date with text around it', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          date: 'on 2026-12-05 UTC'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: date: Invalid string: must match pattern /^\d{4}-\d{2}-\d{2}$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with an impossible date in the right shape', () => {
      /* suspected gap: the pattern checks the shape, not the calendar */
      it('accepts it as given', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          date: '2026-13-45'
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, date: '2026-13-45' }
        })
      })
    })

    describe('with a date and no time', () => {
      it('returns the card with the given date and the current UTC time', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          date: '2026-11-30'
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, date: '2026-11-30' }
        })
      })
    })

    describe('with a time and no date', () => {
      it('returns the card with the current UTC date and the given time', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '07:15'
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, time: '07:15' }
        })
      })
    })

    describe('with the clock just before midnight UTC', () => {
      it('dates the card from the clock in UTC, cut to the minute, not rounded', async () => {
        vi.setSystemTime(JUST_BEFORE_MIDNIGHT)
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, A_MINIMAL_CONTACT)

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: {
            ...THE_MINIMAL_CONTACT_JSON,
            date: '2026-12-31',
            time: '23:59'
          }
        })
      })
    })

    describe('with a callsign that is padded and lowercase', () => {
      it('returns the card with the callsign normalized', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { structuredContent } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          callsign: ' ve3/n0xyz/p '
        })

        expect(structuredContent).toEqual({
          ...A_MINIMAL_CARD,
          contact: { ...THE_MINIMAL_CONTACT_JSON, callsign: 'VE3/N0XYZ/P' }
        })
      })
    })

    describe('with the last minute of the day', () => {
      it('accepts it', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '23:59'
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 23:59 UTC, SSB. Card image: antenna.'
          }
        ])
      })
    })

    describe('with the first minute of the day', () => {
      it('accepts it', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '00:00'
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 00:00 UTC, SSB. Card image: antenna.'
          }
        ])
      })
    })

    describe('with a time in the teens', () => {
      it('accepts it', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const { content } = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '19:30'
        })

        expect(content).toEqual([
          {
            type: 'text',
            text: 'QSL card from W1AW to N0XYZ: 2026-12-05 19:30 UTC, SSB. Card image: antenna.'
          }
        ])
      })
    })

    describe('with an hour of 24', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '24:00'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: time: Invalid string: must match pattern /^([01]\d|2[0-3]):[0-5]\d$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a minute of 60', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '12:60'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: time: Invalid string: must match pattern /^([01]\d|2[0-3]):[0-5]\d$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a time with seconds', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '12:30:15'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: time: Invalid string: must match pattern /^([01]\d|2[0-3]):[0-5]\d$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a time with text before it', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: 'at 12:30'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: time: Invalid string: must match pattern /^([01]\d|2[0-3]):[0-5]\d$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a single-digit hour', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          time: '9:30'
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: String.raw`Input validation error: Invalid arguments for tool show_qsl_card: time: Invalid string: must match pattern /^([01]\d|2[0-3]):[0-5]\d$/`
            }
          ],
          isError: true
        })
      })
    })

    describe('with a frequency of zero', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          frequency: 0
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_qsl_card: frequency: Too small: expected number to be >0'
            }
          ],
          isError: true
        })
      })
    })

    describe('with a negative frequency', () => {
      it('returns an input validation error result', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {
          ...A_MINIMAL_CONTACT,
          frequency: -14.074
        })

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_qsl_card: frequency: Too small: expected number to be >0'
            }
          ],
          isError: true
        })
      })
    })

    describe('without a callsign or mode', () => {
      it('returns an input validation error result naming both', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, {})

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_qsl_card: callsign: Invalid input: expected string, received undefined, mode: Invalid input: expected string, received undefined'
            }
          ],
          isError: true
        })
      })
    })

    describe('with a field the schema does not name', () => {
      it('returns an input validation error result naming the field', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, A_CONTACT_AND_AN_UNNAMED_FIELD)

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_qsl_card: Unrecognized key: "power"'
            }
          ],
          isError: true
        })
      })

      it('never asks choose for an image', async () => {
        const cardImages = new FakeCardImageManagement(ONE_IMAGE)
        const host = await connectWith(
          new FakeStationManagement(A_FULL_STATION),
          cardImages
        )

        await showCard(host, A_CONTACT_AND_AN_UNNAMED_FIELD)

        expect(cardImages.requested).toEqual([])
      })

      it('never gets the station', async () => {
        const station = new FakeStationManagement(A_FULL_STATION)
        const host = await connectWith(
          station,
          new FakeCardImageManagement(ONE_IMAGE)
        )

        await showCard(host, A_CONTACT_AND_AN_UNNAMED_FIELD)

        expect(station.gets).toEqual(0)
      })
    })

    describe('with three fields the schema does not name', () => {
      it('returns an input validation error result naming all three', async () => {
        const host = await connectWithImages(ONE_IMAGE)

        const result = await showCard(host, A_CONTACT_AND_THREE_UNNAMED_FIELDS)

        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Input validation error: Invalid arguments for tool show_qsl_card: Unrecognized keys: "power", "antenna", "county"'
            }
          ],
          isError: true
        })
      })
    })
  })
})
