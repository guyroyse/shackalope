import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'
import { buildHttpApp, MCP_PATH } from '@inbound/http/http-app'

import type { MockInstance } from 'vitest'
import type { BandActivityMonitoringPort } from '@services/band-activity/band-activity-service'
import type { BandActivity } from '@domain/band-activity'
import type { BandConditionsReportingPort } from '@services/band-conditions/band-conditions-service'
import type { BandConditions } from '@domain/band-conditions'
import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'
import type { CardImage } from '@domain/card-image'
import type { Services } from '@services/services'
import type { SolarImage } from '@domain/solar-image'
import type { SolarImageLibraryPort } from '@services/solar-images/solar-image-service'
import type { StationManagementPort } from '@services/station/station-service'

type Outcome = { status: number; body: string }

const A_LOCAL_HOST = 'localhost:3000'
const A_FOREIGN_HOST = 'evil.com'
const A_LOCAL_ORIGIN = 'http://localhost:5173'
const A_FOREIGN_ORIGIN = 'http://evil.com'

const AN_UNKNOWN_PATH = '/unknown'
const A_PATH_BELOW_MCP = '/mcp/below'

const A_STATION = Station.of({
  callsign: Callsign.parse('W1AW'),
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: GridSquare.parse('FN31pr')
})

/* what a 2025-era MCP client sends to open a session */
const AN_INITIALIZE_REQUEST = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'http-app-spec-host', version: '1.0.0' }
  }
}

const A_GET_STATION_REQUEST = {
  jsonrpc: '2.0',
  id: 2,
  method: 'tools/call',
  params: { name: 'get_station', arguments: {} }
}

/* claims the 2026 protocol revision, but leaves out the client
   capabilities that revision's envelope requires */
const A_MODERN_REQUEST_WITHOUT_CAPABILITIES = {
  jsonrpc: '2.0',
  id: 3,
  method: 'tools/list',
  params: {
    _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' }
  }
}

const MCP_HEADERS = {
  host: A_LOCAL_HOST,
  accept: 'application/json, text/event-stream',
  'content-type': 'application/json'
}

const FORBIDDEN: Outcome = { status: 403, body: 'Forbidden' }
const NOT_FOUND: Outcome = { status: 404, body: '404 Not Found' }

const THE_INITIALIZE_ANSWER: Outcome = {
  status: 200,
  body: 'event: message\ndata: {"result":{"protocolVersion":"2025-06-18","capabilities":{"resources":{"listChanged":true},"tools":{"listChanged":true},"completions":{}},"serverInfo":{"name":"shackalope","version":"1.0.0"}},"jsonrpc":"2.0","id":1}\n\n'
}

const THE_GET_STATION_ANSWER: Outcome = {
  status: 200,
  body: 'event: message\ndata: {"result":{"content":[{"type":"text","text":"Station W1AW: Hiram Percy Maxim, Newington, CT, grid FN31pr"},{"name":"station","uri":"station://current","mimeType":"application/json","type":"resource_link"}],"structuredContent":{"callsign":"W1AW","operatorName":"Hiram Percy Maxim","qth":"Newington, CT","grid":"FN31pr"}},"jsonrpc":"2.0","id":2}\n\n'
}

const A_METHOD_NOT_ALLOWED_ANSWER: Outcome = {
  status: 405,
  body: '{"jsonrpc":"2.0","error":{"code":-32000,"message":"Method not allowed."},"id":null}'
}

const AN_INVALID_ENVELOPE_ANSWER: Outcome = {
  status: 400,
  body: '{"jsonrpc":"2.0","error":{"code":-32602,"message":"Invalid _meta envelope for protocol revision 2026-07-28: io.modelcontextprotocol/clientCapabilities: missing","data":{"envelope":{"key":"io.modelcontextprotocol/clientCapabilities","problem":"missing"}}},"id":3}'
}

const THE_ENVELOPE_REJECTION =
  'Rejected inbound request (envelope-invalid): Invalid _meta envelope for protocol revision 2026-07-28: io.modelcontextprotocol/clientCapabilities: missing'

class FakeStationManagement implements StationManagementPort {
  async get(): Promise<Station> {
    return A_STATION
  }

  async update(): Promise<Station> {
    throw new Error('the spec never updates the station')
  }
}

class FakeCardImageManagement implements CardImageManagementPort {
  async list(): Promise<CardImage[]> {
    throw new Error('the spec never lists images')
  }

  async choose(): Promise<CardImage | null> {
    throw new Error('the spec never chooses an image')
  }

  async read(): Promise<{ data: string; mimeType: string }> {
    throw new Error('the spec never reads an image')
  }

  async save(): Promise<CardImage> {
    throw new Error('the spec never saves an image')
  }

  async delete(): Promise<boolean> {
    throw new Error('the spec never deletes an image')
  }
}

class FakeBandConditionsReporting implements BandConditionsReportingPort {
  async get(): Promise<BandConditions> {
    throw new Error('the spec never gets band conditions')
  }
}

class FakeBandActivityMonitoring implements BandActivityMonitoringPort {
  async snapshot(): Promise<BandActivity> {
    throw new Error('the spec never gets band activity')
  }
}

class FakeSolarImageLibrary implements SolarImageLibraryPort {
  find(): SolarImage | null {
    throw new Error('the spec never finds a solar image')
  }

  async fetch(): Promise<Buffer> {
    throw new Error('the spec never fetches a solar image')
  }
}

function fakeServices(): Services {
  return {
    station: new FakeStationManagement(),
    cardImages: new FakeCardImageManagement(),
    bandActivity: new FakeBandActivityMonitoring(),
    bandConditions: new FakeBandConditionsReporting(),
    solarImages: new FakeSolarImageLibrary()
  }
}

let consoleError: MockInstance<typeof console.error>

/* Hono's in-process request: no network, no ports */
async function request(path: string, init: RequestInit): Promise<Outcome> {
  const app = buildHttpApp(fakeServices())
  const response = await app.request(path, init)
  return { status: response.status, body: await response.text() }
}

function postToMcp(headers: Record<string, string>, message: object) {
  return request(MCP_PATH, {
    method: 'POST',
    headers,
    body: JSON.stringify(message)
  })
}

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  consoleError.mockRestore()
})

describe('MCP_PATH', () => {
  it('is /mcp', () => {
    expect(MCP_PATH).toBe('/mcp')
  })
})

describe('buildHttpApp', () => {
  describe('on an unknown route', () => {
    it('answers not found to a local Host', async () => {
      const outcome = await request(AN_UNKNOWN_PATH, {
        headers: { host: A_LOCAL_HOST }
      })

      expect(outcome).toEqual(NOT_FOUND)
    })

    it('forbids a foreign Host', async () => {
      const outcome = await request(AN_UNKNOWN_PATH, {
        headers: { host: A_FOREIGN_HOST }
      })

      expect(outcome).toEqual(FORBIDDEN)
    })

    it('forbids a request with no Host', async () => {
      const outcome = await request(AN_UNKNOWN_PATH, {})

      expect(outcome).toEqual(FORBIDDEN)
    })

    it('answers not found despite a foreign Origin', async () => {
      const outcome = await request(AN_UNKNOWN_PATH, {
        headers: { host: A_LOCAL_HOST, origin: A_FOREIGN_ORIGIN }
      })

      expect(outcome).toEqual(NOT_FOUND)
    })
  })

  describe('on a path below /mcp', () => {
    it('answers not found despite a foreign Origin', async () => {
      const outcome = await request(A_PATH_BELOW_MCP, {
        headers: { host: A_LOCAL_HOST, origin: A_FOREIGN_ORIGIN }
      })

      expect(outcome).toEqual(NOT_FOUND)
    })
  })

  describe('on /mcp', () => {
    describe('with an initialize request', () => {
      it('answers with the server info when there is no Origin', async () => {
        const outcome = await postToMcp(MCP_HEADERS, AN_INITIALIZE_REQUEST)

        expect(outcome).toEqual(THE_INITIALIZE_ANSWER)
      })

      it('answers with the server info to a local Origin', async () => {
        const outcome = await postToMcp(
          { ...MCP_HEADERS, origin: A_LOCAL_ORIGIN },
          AN_INITIALIZE_REQUEST
        )

        expect(outcome).toEqual(THE_INITIALIZE_ANSWER)
      })

      it('forbids a foreign Origin', async () => {
        const outcome = await postToMcp(
          { ...MCP_HEADERS, origin: A_FOREIGN_ORIGIN },
          AN_INITIALIZE_REQUEST
        )

        expect(outcome).toEqual(FORBIDDEN)
      })

      it('forbids a foreign Host', async () => {
        const outcome = await postToMcp(
          { ...MCP_HEADERS, host: A_FOREIGN_HOST },
          AN_INITIALIZE_REQUEST
        )

        expect(outcome).toEqual(FORBIDDEN)
      })
    })

    describe('with a get_station call', () => {
      it('answers with the station from the station service', async () => {
        const outcome = await postToMcp(MCP_HEADERS, A_GET_STATION_REQUEST)

        expect(outcome).toEqual(THE_GET_STATION_ANSWER)
      })
    })

    describe('with a GET', () => {
      it('answers method not allowed', async () => {
        const outcome = await request(MCP_PATH, { headers: MCP_HEADERS })

        expect(outcome).toEqual(A_METHOD_NOT_ALLOWED_ANSWER)
      })
    })

    describe('with a modern request missing its client capabilities', () => {
      it('answers with an invalid envelope error', async () => {
        const outcome = await postToMcp(
          MCP_HEADERS,
          A_MODERN_REQUEST_WITHOUT_CAPABILITIES
        )

        expect(outcome).toEqual(AN_INVALID_ENVELOPE_ANSWER)
      })

      it('logs the rejection to the console', async () => {
        await postToMcp(MCP_HEADERS, A_MODERN_REQUEST_WITHOUT_CAPABILITIES)

        expect(consoleError.mock.calls).toEqual([
          [new Error(THE_ENVELOPE_REJECTION)]
        ])
      })
    })
  })
})
