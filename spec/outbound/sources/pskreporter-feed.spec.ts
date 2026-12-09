import { connect } from 'mqtt'
import type { MqttClient } from 'mqtt'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Callsign } from '@domain/callsign'
import { DXCC_EntityCode } from '@domain/dxcc-entity-code'
import { GridSquare } from '@domain/grid-square'
import { PSKReporterFeed } from '@sources/pskreporter-feed'

import type { Reception } from '@domain/band-activity'

vi.mock('mqtt')

type Handler = (...args: unknown[]) => void

/* a reception as plain data, its value objects given as their JSON */
type ReceptionRecord = Omit<
  Reception,
  'sender' | 'senderGrid' | 'senderEntity' | 'receiver' | 'receiverGrid'
> & {
  sender: string
  senderGrid: string | null
  senderEntity: number
  receiver: string
  receiverGrid: string
}

const BROKER_URL = 'mqtts://mqtt.pskreporter.info:1884'
const BROKER_OPTIONS = { reconnectPeriod: 5_000, connectTimeout: 15_000 }

const A_TOPIC = 'pskr/filter/v2/20m/FT8/K1ABC/W2XYZ/FN42/FN31/291/291'

const USA = 291
const GERMANY = 230
const AUSTRALIA = 150
const NO_SUCH_ENTITY = 999
const THE_LARGEST_SAFE_ENTITY = Number.MAX_SAFE_INTEGER
const A_TOO_LARGE_ENTITY = Number.MAX_SAFE_INTEGER + 1

const A_SQUARE = 'FN31'
const ANOTHER_SQUARE = 'FN42'
const A_THIRD_SQUARE = 'EN91'

const A_TOPIC_FOR_A_SQUARE = 'pskr/filter/v2/+/+/+/+/+/FN31/+/+'
const A_TOPIC_FOR_ANOTHER_SQUARE = 'pskr/filter/v2/+/+/+/+/+/FN42/+/+'
const A_TOPIC_FOR_A_THIRD_SQUARE = 'pskr/filter/v2/+/+/+/+/+/EN91/+/+'

const AN_ERROR = new Error('connect ECONNREFUSED')

const A_REPORT = {
  sq: 30142870791,
  f: 14074441,
  md: 'FT8',
  rp: -12,
  t: 1796385600,
  t_tx: 1796385600,
  b: '20m',
  sc: 'DL1ABC',
  sl: 'JO62QM',
  rc: 'W2XYZ',
  rl: 'FN31pr',
  sa: GERMANY,
  ra: USA
}

const A_RECEPTION: ReceptionRecord = {
  band: '20m',
  mode: 'FT8',
  snr: -12,
  heardAt: 1796385600000,
  sender: 'DL1ABC',
  senderGrid: 'JO62qm',
  senderEntity: GERMANY,
  receiver: 'W2XYZ',
  receiverGrid: 'FN31pr'
}

/* the parts of an mqtt client the feed uses; emit fires what the broker
   connection would, to the handlers the feed registered */
class FakeMqttClient {
  on = vi.fn((event: string, handler: Handler) => {
    this.#handlers.set(event, handler)
    return this
  })
  subscribe = vi.fn()
  end = vi.fn()
  #handlers = new Map<string, Handler>()

  emit(event: string, ...args: unknown[]) {
    this.#handlers.get(event)?.(...args)
  }
}

describe('PSKReporterFeed', () => {
  let feed: PSKReporterFeed
  let client: FakeMqttClient
  let receptions: Reception[]
  let errorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    client = new FakeMqttClient()
    vi.mocked(connect).mockReturnValue(client as unknown as MqttClient)
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    receptions = []
    feed = new PSKReporterFeed()
  })

  afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
  })

  function listen(squares: string[] = [A_SQUARE]) {
    feed.connect(squares, reception => receptions.push(reception))
  }

  function report(fields: Record<string, unknown>): Buffer {
    return Buffer.from(JSON.stringify({ ...A_REPORT, ...fields }))
  }

  function hear(payload: Buffer) {
    client.emit('message', A_TOPIC, payload)
  }

  function heard(): ReceptionRecord[] {
    return JSON.parse(JSON.stringify(receptions))
  }

  describe('when it has never connected', () => {
    it('is not open', () => {
      expect(feed.open).toBe(false)
    })

    it('has no state', () => {
      expect(feed.state).toBeNull()
    })

    it('does not open a connection to the broker', () => {
      expect(connect).not.toHaveBeenCalled()
    })

    it('does nothing when closed', () => {
      expect(() => feed.close()).not.toThrow()
    })
  })

  describe('when it connects', () => {
    beforeEach(() => listen())

    it('opens a connection to the broker', () => {
      expect(connect).toHaveBeenCalledWith(BROKER_URL, BROKER_OPTIONS)
    })

    it('opens just one connection', () => {
      expect(connect).toHaveBeenCalledTimes(1)
    })

    it('is open', () => {
      expect(feed.open).toBe(true)
    })

    it('is connecting', () => {
      expect(feed.state).toBe('connecting')
    })

    it('listens for connect, reconnect, error, and message events', () => {
      expect(client.on.mock.calls.map(([event]) => event)).toEqual([
        'connect',
        'reconnect',
        'error',
        'message'
      ])
    })

    it('does not subscribe yet', () => {
      expect(client.subscribe).not.toHaveBeenCalled()
    })
  })

  describe('when the broker connection is made', () => {
    it('is connected', () => {
      listen()

      client.emit('connect')

      expect(feed.state).toBe('connected')
    })

    it('subscribes to nothing with no squares', () => {
      listen([])

      client.emit('connect')

      expect(client.subscribe).toHaveBeenCalledWith([])
    })

    it('subscribes to receivers in one square', () => {
      listen([A_SQUARE])

      client.emit('connect')

      expect(client.subscribe).toHaveBeenCalledWith([A_TOPIC_FOR_A_SQUARE])
    })

    it('subscribes to receivers in each of three squares', () => {
      listen([A_SQUARE, ANOTHER_SQUARE, A_THIRD_SQUARE])

      client.emit('connect')

      expect(client.subscribe).toHaveBeenCalledWith([
        A_TOPIC_FOR_A_SQUARE,
        A_TOPIC_FOR_ANOTHER_SQUARE,
        A_TOPIC_FOR_A_THIRD_SQUARE
      ])
    })
  })

  describe('when the broker connection is lost', () => {
    beforeEach(() => {
      listen()
      client.emit('connect')
    })

    it('is reconnecting', () => {
      client.emit('reconnect')

      expect(feed.state).toBe('reconnecting')
    })

    it('is connected again once the connection is made', () => {
      client.emit('reconnect')

      client.emit('connect')

      expect(feed.state).toBe('connected')
    })

    it('subscribes again once the connection is made', () => {
      client.emit('reconnect')

      client.emit('connect')

      expect(client.subscribe).toHaveBeenCalledTimes(2)
    })
  })

  describe('when the broker connection has an error', () => {
    beforeEach(() => {
      listen()
      client.emit('connect')
    })

    it('logs the error', () => {
      client.emit('error', AN_ERROR)

      expect(errorSpy).toHaveBeenCalledWith('PSKReporter feed:', AN_ERROR)
    })

    it('keeps its state', () => {
      client.emit('error', AN_ERROR)

      expect(feed.state).toBe('connected')
    })
  })

  describe('when a report arrives', () => {
    beforeEach(() => listen())

    it('passes on the reception', () => {
      hear(report({}))

      expect(heard()).toEqual([A_RECEPTION])
    })

    it('passes on each of three receptions in order', () => {
      hear(report({ sc: 'DL1ABC' }))
      hear(report({ sc: 'K1ABC', sa: USA }))
      hear(report({ sc: 'VK2XYZ', sa: AUSTRALIA }))

      expect(heard()).toEqual([
        A_RECEPTION,
        { ...A_RECEPTION, sender: 'K1ABC', senderEntity: USA },
        { ...A_RECEPTION, sender: 'VK2XYZ', senderEntity: AUSTRALIA }
      ])
    })

    it('passes on a reception before the broker connection is made', () => {
      hear(report({}))

      expect(heard()).toEqual([A_RECEPTION])
    })

    it('converts the time heard from seconds to milliseconds', () => {
      hear(report({ t: 1 }))

      expect(receptions[0].heardAt).toBe(1000)
    })

    it('reads the time heard when it is zero', () => {
      hear(report({ t: 0 }))

      expect(receptions[0].heardAt).toBe(0)
    })

    it('keeps a fractional time heard', () => {
      hear(report({ t: 1.5 }))

      expect(receptions[0].heardAt).toBe(1500)
    })

    it('reads a signal report of zero', () => {
      hear(report({ rp: 0 }))

      expect(receptions[0].snr).toBe(0)
    })

    it('gives the mode as unknown when the report has none', () => {
      hear(report({ md: undefined }))

      expect(receptions[0].mode).toBe('unknown')
    })

    it('gives the mode as unknown when it is not a string', () => {
      hear(report({ md: 8 }))

      expect(receptions[0].mode).toBe('unknown')
    })

    it('passes on an empty mode', () => {
      hear(report({ md: '' }))

      expect(receptions[0].mode).toBe('')
    })

    it('passes on the callsigns and grids as value objects', () => {
      hear(report({}))

      const { sender, receiver, senderGrid, receiverGrid } = receptions[0]

      expect([sender, receiver, senderGrid, receiverGrid]).toEqual([
        expect.any(Callsign),
        expect.any(Callsign),
        expect.any(GridSquare),
        expect.any(GridSquare)
      ])
    })

    it('passes on the sender entity as a value object', () => {
      hear(report({}))

      expect(receptions[0].senderEntity).toEqual(expect.any(DXCC_EntityCode))
    })

    it('normalizes the callsigns and grids', () => {
      hear(report({ sc: 'dl1abc', sl: 'jo62QM', rc: 'w2xyz', rl: 'fn31PR' }))

      expect(heard()).toEqual([A_RECEPTION])
    })

    it.each([
      ['a 4-character', 'fn31', 'FN31'],
      ['an 8-character', 'fn31PR45', 'FN31pr45'],
      ['a 10-character', 'fn31PR45AB', 'FN31pr45ab']
    ])('keeps %s receiver grid whole', (_length, grid, expected) => {
      hear(report({ rl: grid }))

      expect(heard()[0].receiverGrid).toBe(expected)
    })

    it.each([
      ['a 4-character', 'jo62', 'JO62'],
      ['an 8-character', 'jo62QM12', 'JO62qm12'],
      ['a 10-character', 'jo62QM12AB', 'JO62qm12ab']
    ])('keeps %s sender grid whole', (_length, grid, expected) => {
      hear(report({ sl: grid }))

      expect(heard()[0].senderGrid).toBe(expected)
    })

    it.each([
      ['the report has none', undefined],
      ['it is not a string', 42],
      ['it is empty', ''],
      ['it is not a grid square', 'JO6'],
      ['it is out of range', 'ZZ99']
    ])('gives no sender grid when %s', (_case, grid) => {
      hear(report({ sl: grid }))

      expect(receptions[0].senderGrid).toBeNull()
    })

    it.each([
      ['it is one the feed does not know', NO_SUCH_ENTITY],
      ['it is zero', 0],
      ['it is the largest safe integer', THE_LARGEST_SAFE_ENTITY]
    ])('passes on the sender entity when %s', (_case, entity) => {
      hear(report({ sa: entity }))

      expect(heard()).toEqual([{ ...A_RECEPTION, senderEntity: entity }])
    })

    it('ignores the topic', () => {
      client.emit('message', 'not/a/topic', report({}))

      expect(heard()).toEqual([A_RECEPTION])
    })
  })

  describe('when a report cannot be used', () => {
    beforeEach(() => listen())

    it.each([
      ['it is not JSON', Buffer.from('not json')],
      ['it is empty', Buffer.from('')],
      ['it is a JSON number', Buffer.from('42')],
      ['it is a JSON string', Buffer.from('"report"')],
      ['it is a JSON array', Buffer.from('[]')],
      ['it is JSON null', Buffer.from('null')],
      ['it has no band', report({ b: undefined })],
      ['its band is not a string', report({ b: 20 })],
      ['its band is empty', report({ b: '' })],
      ['its band is not an amateur band we know', report({ b: '11m' })],
      ['it has no sender', report({ sc: undefined })],
      ['its sender is not a string', report({ sc: 1 })],
      ['its sender is empty', report({ sc: '' })],
      ['its sender is not a callsign', report({ sc: 'DL1' })],
      ['it has no receiver', report({ rc: undefined })],
      ['its receiver is not a string', report({ rc: 1 })],
      ['its receiver is empty', report({ rc: '' })],
      ['its receiver is not a callsign', report({ rc: 'W2' })],
      ['it has no receiver grid', report({ rl: undefined })],
      ['its receiver grid is not a string', report({ rl: 1 })],
      ['its receiver grid is empty', report({ rl: '' })],
      ['its receiver grid is not a grid square', report({ rl: 'FN3' })],
      ['its receiver grid is out of range', report({ rl: 'ZZ99' })],
      ['it has no sender entity', report({ sa: undefined })],
      ['its sender entity is a string', report({ sa: '230' })],
      ['its sender entity is negative', report({ sa: -1 })],
      ['its sender entity is fractional', report({ sa: 1.5 })],
      ['its sender entity is too large', report({ sa: A_TOO_LARGE_ENTITY })],
      ['it has no signal report', report({ rp: undefined })],
      ['its signal report is a string', report({ rp: '-12' })],
      ['it has no time heard', report({ t: undefined })],
      ['its time heard is a string', report({ t: '1796385600' })]
    ])('drops it when %s', (_case, payload) => {
      hear(payload)

      expect(receptions).toEqual([])
    })
  })

  describe('when it closes', () => {
    beforeEach(() => {
      listen()
      client.emit('connect')
      feed.close()
    })

    it('ends the connection forcibly', () => {
      expect(client.end).toHaveBeenCalledWith(true)
    })

    it('is not open', () => {
      expect(feed.open).toBe(false)
    })

    it('has no state', () => {
      expect(feed.state).toBeNull()
    })

    it('does not end the connection again when closed again', () => {
      feed.close()

      expect(client.end).toHaveBeenCalledTimes(1)
    })

    it('drops reports from the ended connection', () => {
      hear(report({}))

      expect(receptions).toEqual([])
    })

    it('has no state when the ended connection reconnects', () => {
      client.emit('reconnect')

      expect(feed.state).toBeNull()
    })

    it('has no state when the ended connection connects again', () => {
      client.emit('connect')

      expect(feed.state).toBeNull()
    })

    it('does not subscribe the ended connection when it connects again', () => {
      client.emit('connect')

      expect(client.subscribe).toHaveBeenCalledTimes(1)
    })

    it('does not log errors from the ended connection', () => {
      client.emit('error', AN_ERROR)

      expect(errorSpy).not.toHaveBeenCalled()
    })

    it('does not throw on errors from the ended connection', () => {
      expect(() => client.emit('error', AN_ERROR)).not.toThrow()
    })

    it('is connecting when it connects again', () => {
      listen()

      expect(feed.state).toBe('connecting')
    })

    it('is still connecting when the ended connection reconnects after it connects again', () => {
      const endedClient = client
      client = new FakeMqttClient()
      vi.mocked(connect).mockReturnValue(client as unknown as MqttClient)
      listen()

      endedClient.emit('reconnect')

      expect(feed.state).toBe('connecting')
    })
  })

  describe('when it connects while already connected', () => {
    let firstClient: FakeMqttClient

    beforeEach(() => {
      listen()
      client.emit('connect')
      firstClient = client
      client = new FakeMqttClient()
      vi.mocked(connect).mockReturnValue(client as unknown as MqttClient)
      listen([ANOTHER_SQUARE])
    })

    it('ends the first connection forcibly', () => {
      expect(firstClient.end).toHaveBeenCalledWith(true)
    })

    it('opens a second connection', () => {
      expect(connect).toHaveBeenCalledTimes(2)
    })

    it('is connecting', () => {
      expect(feed.state).toBe('connecting')
    })

    it('subscribes the second connection to its own squares', () => {
      client.emit('connect')

      expect(client.subscribe).toHaveBeenCalledWith([
        A_TOPIC_FOR_ANOTHER_SQUARE
      ])
    })

    it('is connected when the second connection connects', () => {
      client.emit('connect')

      expect(feed.state).toBe('connected')
    })

    it('is reconnecting when the second connection reconnects', () => {
      client.emit('connect')

      client.emit('reconnect')

      expect(feed.state).toBe('reconnecting')
    })

    it('passes on reports from the second connection', () => {
      hear(report({}))

      expect(heard()).toEqual([A_RECEPTION])
    })

    it('logs errors from the second connection', () => {
      client.emit('error', AN_ERROR)

      expect(errorSpy).toHaveBeenCalledWith('PSKReporter feed:', AN_ERROR)
    })

    it('is still connecting when the first connection reconnects', () => {
      firstClient.emit('reconnect')

      expect(feed.state).toBe('connecting')
    })

    it('is still connecting when the first connection connects again', () => {
      firstClient.emit('connect')

      expect(feed.state).toBe('connecting')
    })

    it('does not subscribe the first connection when it connects again', () => {
      firstClient.emit('connect')

      expect(firstClient.subscribe.mock.calls).toEqual([
        [[A_TOPIC_FOR_A_SQUARE]]
      ])
    })

    it('drops reports from the first connection', () => {
      firstClient.emit('message', A_TOPIC, report({}))

      expect(receptions).toEqual([])
    })

    it('does not log errors from the first connection', () => {
      firstClient.emit('error', AN_ERROR)

      expect(errorSpy).not.toHaveBeenCalled()
    })

    it('does not throw on errors from the first connection', () => {
      expect(() => firstClient.emit('error', AN_ERROR)).not.toThrow()
    })

    it('does not end the first connection again when closed', () => {
      feed.close()

      expect(firstClient.end).toHaveBeenCalledTimes(1)
    })

    it('ends the second connection forcibly when closed', () => {
      feed.close()

      expect(client.end).toHaveBeenCalledWith(true)
    })
  })
})
