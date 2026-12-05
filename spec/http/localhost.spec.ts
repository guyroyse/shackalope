import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'

import { requireLocalHost, requireLocalOrigin } from '../../src/http/localhost'

import type { MiddlewareHandler } from 'hono'

const A_URL = 'http://localhost:3000/mcp'

type Outcome = { status: number; body: string }

const PASSED_ON: Outcome = { status: 200, body: 'OK' }
const FORBIDDEN: Outcome = { status: 403, body: 'Forbidden' }

const LOCAL_HOSTS = [
  'localhost',
  'localhost:3000',
  'LOCALHOST',
  '127.0.0.1',
  '127.0.0.1:3000',
  '[::1]',
  '[::1]:3000',
  '[0:0:0:0:0:0:0:1]',
  '127.1',
  '0x7f.0.0.1',
  '2130706433',
  ' localhost',
  /* suspected bug: Host values that aren't valid Host syntax pass, since
     only the hostname the URL parser finds is checked */
  'evil.com@localhost',
  'localhost/evil',
  'localhost?evil',
  'localhost#evil'
]

const FOREIGN_HOSTS = [
  'evil.com',
  'localhost.evil.com',
  'localhost.',
  'localhost@evil.com',
  '127.0.0.2',
  '0.0.0.0',
  '::1',
  'localhost:99999',
  'localhost:port'
]

const LOCAL_ORIGINS = [
  'http://localhost',
  'http://localhost:5173',
  'https://localhost',
  'http://127.0.0.1:3000',
  'http://[::1]:3000',
  'ws://localhost',
  'http://LOCALHOST'
]

const FOREIGN_ORIGINS = [
  'http://evil.com',
  'http://localhost.evil.com',
  'null',
  '',
  'localhost',
  'localhost:3000',
  'file://localhost',
  'chrome-extension://abcdef'
]

describe('requireLocalHost (characterization)', () => {
  describe('with a local Host header', () => {
    it.each(LOCAL_HOSTS)('passes %j on', async host => {
      const outcome = await requestThrough(requireLocalHost, { host })

      expect(outcome).toStrictEqual(PASSED_ON)
    })
  })

  describe('with a foreign Host header', () => {
    it.each(FOREIGN_HOSTS)('forbids %j', async host => {
      const outcome = await requestThrough(requireLocalHost, { host })

      expect(outcome).toStrictEqual(FORBIDDEN)
    })

    it('does not call the next handler', async () => {
      const next = vi.fn(() => new Response('OK'))

      await requestThrough(requireLocalHost, { host: 'evil.com' }, next)

      expect(next).not.toHaveBeenCalled()
    })
  })

  describe('with an empty Host header', () => {
    it('forbids it', async () => {
      const outcome = await requestThrough(requireLocalHost, { host: '' })

      expect(outcome).toStrictEqual(FORBIDDEN)
    })
  })

  describe('without a Host header', () => {
    it('forbids it', async () => {
      const outcome = await requestThrough(requireLocalHost, {})

      expect(outcome).toStrictEqual(FORBIDDEN)
    })
  })
})

describe('requireLocalOrigin (characterization)', () => {
  describe('without an Origin header', () => {
    it('passes it on', async () => {
      const outcome = await requestThrough(requireLocalOrigin, {})

      expect(outcome).toStrictEqual(PASSED_ON)
    })
  })

  describe('with a local Origin header', () => {
    it.each(LOCAL_ORIGINS)('passes %j on', async origin => {
      const outcome = await requestThrough(requireLocalOrigin, { origin })

      expect(outcome).toStrictEqual(PASSED_ON)
    })
  })

  describe('with a foreign or malformed Origin header', () => {
    it.each(FOREIGN_ORIGINS)('forbids %j', async origin => {
      const outcome = await requestThrough(requireLocalOrigin, { origin })

      expect(outcome).toStrictEqual(FORBIDDEN)
    })

    it('does not call the next handler', async () => {
      const next = vi.fn(() => new Response('OK'))

      await requestThrough(
        requireLocalOrigin,
        { origin: 'http://evil.com' },
        next
      )

      expect(next).not.toHaveBeenCalled()
    })
  })

  describe('with a local Origin header and a foreign Host', () => {
    it('passes it on', async () => {
      const outcome = await requestThrough(requireLocalOrigin, {
        host: 'evil.com',
        origin: 'http://localhost'
      })

      expect(outcome).toStrictEqual(PASSED_ON)
    })
  })
})

async function requestThrough(
  middleware: MiddlewareHandler,
  headers: Record<string, string>,
  next = () => new Response('OK')
): Promise<Outcome> {
  const app = new Hono()
  app.use(middleware)
  app.get('*', next)

  const response = await app.request(A_URL, { headers })
  return { status: response.status, body: await response.text() }
}
