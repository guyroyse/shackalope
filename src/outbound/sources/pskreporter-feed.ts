import { connect } from 'mqtt'
import type { MqttClient } from 'mqtt'

import type { ReceptionFeedPort } from '@services/band-activity/band-activity-service'
import { BANDS } from '@domain/band'
import type { Band } from '@domain/band'
import type { FeedState, Reception } from '@domain/band-activity'
import { Callsign } from '@domain/callsign'
import { DXCC_EntityCode } from '@domain/dxcc-entity-code'
import { GridSquare } from '@domain/grid-square'

type ReceptionListener = (reception: Reception) => void

type Connection = { client: MqttClient; state: FeedState }

/* the fields of a PSKReporter MQTT report that we use; sa is the sender's
   DXCC entity, and t is when the signal was heard, in Unix seconds */
type RawReport = {
  b?: unknown
  md?: unknown
  rp?: unknown
  t?: unknown
  sc?: unknown
  sl?: unknown
  sa?: unknown
  rc?: unknown
  rl?: unknown
}

const BROKER_URL = 'mqtts://mqtt.pskreporter.info:1884'
const RECONNECT_PERIOD_MS = 5_000
const CONNECT_TIMEOUT_MS = 15_000

/* PSKReporter's MQTT feed, filtered by the broker to receivers in the
   given grid squares; one connection, opened and closed as needed */
export class PSKReporterFeed implements ReceptionFeedPort {
  #connection: Connection | null = null

  get open(): boolean {
    return this.#connection !== null
  }

  get state(): FeedState | null {
    return this.#connection?.state ?? null
  }

  connect(squares: string[], onReception: ReceptionListener) {
    this.close()

    const client = connect(BROKER_URL, {
      reconnectPeriod: RECONNECT_PERIOD_MS,
      connectTimeout: CONNECT_TIMEOUT_MS
    })

    this.#connection = { client, state: 'connecting' }
    this.#listenTo(this.#connection, squares, onReception)
  }

  close() {
    this.#connection?.client.end(true)
    this.#connection = null
  }

  /* an ended client's events have no effect, but it keeps its listeners,
     since an EventEmitter throws an 'error' that has no listener */
  #listenTo(
    connection: Connection,
    squares: string[],
    onReception: ReceptionListener
  ) {
    const { client } = connection

    client.on('connect', () => {
      if (!this.#isCurrent(connection)) return
      connection.state = 'connected'
      client.subscribe(squares.map(receiverTopic))
    })

    client.on('reconnect', () => (connection.state = 'reconnecting'))

    client.on('error', error => {
      if (this.#isCurrent(connection)) console.error('PSKReporter feed:', error)
    })

    client.on('message', (_topic, payload) => {
      if (!this.#isCurrent(connection)) return
      const reception = parseReport(payload)
      if (reception) onReception(reception)
    })
  }

  #isCurrent(connection: Connection): boolean {
    return this.#connection === connection
  }
}

/* pskr/filter/v2/{band}/{mode}/{sender}/{receiver}/{sender square}
   /{receiver square}/{sender DXCC}/{receiver DXCC} */
function receiverTopic(square: string): string {
  return `pskr/filter/v2/+/+/+/+/+/${square}/+/+`
}

function parseReport(payload: Buffer): Reception | null {
  const report = parseJSON(payload)
  return report === null ? null : toReception(report)
}

function toReception(report: RawReport): Reception | null {
  const { b, md, rp, t, sc, sl, sa, rc, rl } = report

  const band = toBand(b)
  const sender = parsedOrNull(sc, Callsign.parse)
  const receiver = parsedOrNull(rc, Callsign.parse)
  const receiverGrid = parsedOrNull(rl, GridSquare.parse)
  const senderEntity = parsedOrNull(sa, DXCC_EntityCode.parse)

  if (band === undefined || sender === null || receiver === null) return null
  if (receiverGrid === null || senderEntity === null) return null
  if (typeof rp !== 'number' || typeof t !== 'number') return null

  return {
    band,
    mode: typeof md === 'string' ? md : 'unknown',
    snr: rp,
    heardAt: t * 1000,
    sender,
    senderGrid: parsedOrNull(sl, GridSquare.parse),
    senderEntity,
    receiver,
    receiverGrid
  }
}

function toBand(text: unknown): Band | undefined {
  return BANDS.find(band => band === text)
}

/* null for anything the parse rejects, text or not */
function parsedOrNull<T>(
  value: unknown,
  parse: (text: unknown) => T
): T | null {
  try {
    return parse(value)
  } catch {
    return null
  }
}

/* null both for a payload that isn't JSON and for one that's JSON null */
function parseJSON(payload: Buffer): RawReport | null {
  try {
    return JSON.parse(payload.toString()) as RawReport | null
  } catch {
    return null
  }
}
