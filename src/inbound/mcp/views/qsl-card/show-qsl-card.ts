import type { McpServer } from '@modelcontextprotocol/server'
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server'
import { z } from 'zod'

import { BandSchema } from '@inbound/mcp/band-schema'
import { CardImageOutputSchema } from '@inbound/mcp/qsl-images/card-image-schema'
import { nodent } from '@inbound/mcp/nodent'
import { StationOutputSchema } from '@inbound/mcp/station/station-schema'
import { registerViewResource } from '@inbound/mcp/views/view-resource'
import { QSL_CARD_VIEW_URI, qslImageURI } from '@views/uris'
import { Callsign } from '@domain/callsign'
import { describeCard } from './card-description'
import type { Contact, QSL_Card } from '@domain/qsl-card'
import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { StationManagementPort } from '@services/station/station-service'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const UTC_TIME = /^([01]\d|2[0-3]):[0-5]\d$/

const DESCRIPTION = nodent`
  Shows the user a QSL card from this station to another station, confirming a
  contact (QSO). The sending station's details come from get_station /
  set_station. Uses a saved background image: the one named, or the only one
  saved, or a random one if several are saved.
`

const ContactSchema = z.object({
  callsign: z.string(),
  operatorName: z.string().nullable(),
  date: z.string(),
  time: z.string(),
  frequency: z.number().nullable(),
  band: BandSchema.nullable(),
  mode: z.string(),
  rst: z.string().nullable()
})

const QSL_CardOutputSchema = z.object({
  station: StationOutputSchema,
  contact: ContactSchema,
  remarks: z.string().nullable(),
  image: CardImageOutputSchema.nullable()
})

const ShowQSL_CardInputSchema = z.strictObject({
  callsign: z.string().describe('Callsign of the station worked'),
  operatorName: z
    .string()
    .optional()
    .describe("The other operator's name, if known"),
  date: z
    .string()
    .regex(ISO_DATE)
    .optional()
    .describe('UTC date of the contact, YYYY-MM-DD. Defaults to today.'),
  time: z
    .string()
    .regex(UTC_TIME)
    .optional()
    .describe('UTC time of the contact, HH:MM. Defaults to now.'),
  frequency: z
    .number()
    .positive()
    .optional()
    .describe('Frequency in MHz, e.g. 14.074'),
  band: BandSchema.optional().describe('Band, e.g. 20m'),
  mode: z.string().describe('Mode, e.g. SSB, CW, FT8, FM'),
  rst: z
    .string()
    .optional()
    .describe('Signal report sent, e.g. 59 for phone or 599 for CW'),
  remarks: z
    .string()
    .optional()
    .describe('A short note for the card, e.g. "Tnx for the POTA QSO!"'),
  image: z
    .string()
    .optional()
    .describe('Name of a saved background image. Omit to pick automatically.')
})

type ContactArguments = Omit<
  z.infer<typeof ShowQSL_CardInputSchema>,
  'remarks' | 'image'
>

export function registerQSL_CardView(
  server: McpServer,
  cardImages: CardImageManagementPort,
  station: StationManagementPort
) {
  registerAppTool(
    server,
    'show_qsl_card',
    {
      title: 'Show QSL Card',
      description: DESCRIPTION,
      inputSchema: ShowQSL_CardInputSchema,
      outputSchema: QSL_CardOutputSchema,
      _meta: { ui: { resourceUri: QSL_CARD_VIEW_URI } }
    },
    async ({ remarks, image, ...given }) => {
      const cardImage = await cardImages.choose(image ?? null)

      const card: QSL_Card = {
        station: (await station.get()).toJSON(),
        contact: toContact(given, new Date()),
        remarks: remarks ?? null,
        image: cardImage && {
          name: cardImage.name,
          uri: qslImageURI(cardImage.name)
        }
      }

      return {
        content: [{ type: 'text', text: describeCard(card) }],
        structuredContent: card
      }
    }
  )

  registerViewResource(server, {
    name: 'qsl-card',
    uri: QSL_CARD_VIEW_URI,
    title: 'QSL Card View',
    description: 'A QSL card confirming a contact'
  })
}

function toContact(given: ContactArguments, now: Date): Contact {
  const timestamp = now.toISOString()

  return {
    callsign: Callsign.parse(given.callsign).toString(),
    operatorName: given.operatorName ?? null,
    date: given.date ?? timestamp.slice(0, 10),
    time: given.time ?? timestamp.slice(11, 16),
    frequency: given.frequency ?? null,
    band: given.band ?? null,
    mode: given.mode,
    rst: given.rst ?? null
  }
}
