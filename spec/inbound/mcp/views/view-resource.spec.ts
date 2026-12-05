import { readFile } from 'node:fs/promises'

import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { registerViewResource } from '@inbound/mcp/views/view-resource'

vi.mock('node:fs/promises')

const SERVER_INFO = { name: 'view-resource-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'view-resource-spec-host', version: '1.0.0' }

const A_VIEW = {
  name: 'sample',
  uri: 'ui://sample/sample.html',
  title: 'Sample View',
  description: 'A view for the spec'
}

const THE_VIEW_RESOURCE = {
  name: 'sample',
  title: 'Sample View',
  uri: 'ui://sample/sample.html',
  description: 'A view for the spec',
  mimeType: 'text/html;profile=mcp-app'
}

const A_PAGE = '<!doctype html><title>Sample View</title>'

/* the module's absolute path differs from machine to machine, and in
   Stryker's sandbox; the rest doesn't. From source, the module's folder is
   src/inbound/mcp/views, so its views folder makes the doubled views/views */
const THE_SAMPLE_PAGE_PATH =
  /\/src\/inbound\/mcp\/views\/views\/sample\/app\/index\.html$/

/* what readFile rejects with when the page doesn't exist */
const A_MISSING_FILE_ERROR = Object.assign(
  new Error(
    "ENOENT: no such file or directory, open '/app/dist/views/sample/app/index.html'"
  ),
  {
    errno: -2,
    code: 'ENOENT',
    syscall: 'open',
    path: '/app/dist/views/sample/app/index.html'
  }
)

/* what readFile rejects with when the page can't be read */
const A_PERMISSION_ERROR = Object.assign(
  new Error(
    "EACCES: permission denied, open '/app/dist/views/sample/app/index.html'"
  ),
  {
    errno: -13,
    code: 'EACCES',
    syscall: 'open',
    path: '/app/dist/views/sample/app/index.html'
  }
)

const THE_PERMISSION_ERROR_MESSAGE =
  /^EACCES: permission denied, open '\/app\/dist\/views\/sample\/app\/index\.html'$/

const A_MISSING_SAMPLE_VIEW_ERROR =
  /^the sample view isn't built; run npm run build$/

let server: McpServer | undefined
let client: Client | undefined

/* a real server and client, linked in memory, so the spec sees exactly
   what a host sees */
async function connectWith(view: typeof A_VIEW): Promise<Client> {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  server = new McpServer(SERVER_INFO)
  registerViewResource(server, view)
  client = new Client(CLIENT_INFO)

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  return client
}

function registerNamed(name: string) {
  return () =>
    registerViewResource(new McpServer(SERVER_INFO), {
      ...A_VIEW,
      name
    })
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(async () => {
  await client?.close()
  await server?.close()
  client = undefined
  server = undefined
})

describe('registerViewResource', () => {
  it('lists the view with its name, title, URI, description, and MCP App MIME type', async () => {
    const host = await connectWith(A_VIEW)

    const { resources } = await host.listResources()

    expect(resources).toEqual([THE_VIEW_RESOURCE])
  })

  describe("when the view's page exists", () => {
    beforeEach(() => {
      vi.mocked(readFile).mockResolvedValue(A_PAGE)
    })

    it('reads the page as text, under its URI and MCP App MIME type', async () => {
      const host = await connectWith(A_VIEW)

      const { contents } = await host.readResource({ uri: A_VIEW.uri })

      expect(contents).toEqual([
        {
          uri: 'ui://sample/sample.html',
          mimeType: 'text/html;profile=mcp-app',
          text: A_PAGE
        }
      ])
    })

    it("reads the page from the view's folder in the views folder, as UTF-8", async () => {
      const host = await connectWith(A_VIEW)

      await host.readResource({ uri: A_VIEW.uri })

      expect(vi.mocked(readFile).mock.calls).toEqual([
        [expect.stringMatching(THE_SAMPLE_PAGE_PATH), 'utf8']
      ])
    })
  })

  describe("when the view's page doesn't exist", () => {
    beforeEach(() => {
      vi.mocked(readFile).mockRejectedValue(A_MISSING_FILE_ERROR)
    })

    it("rejects reading, saying the view isn't built and how to build it", async () => {
      const host = await connectWith(A_VIEW)

      const reading = host.readResource({ uri: A_VIEW.uri })

      await expect(reading).rejects.toThrow(A_MISSING_SAMPLE_VIEW_ERROR)
    })
  })

  describe("when the view's page can't be read", () => {
    beforeEach(() => {
      vi.mocked(readFile).mockRejectedValue(A_PERMISSION_ERROR)
    })

    it('rejects reading with the error readFile rejects with', async () => {
      const host = await connectWith(A_VIEW)

      const reading = host.readResource({ uri: A_VIEW.uri })

      await expect(reading).rejects.toThrow(THE_PERMISSION_ERROR_MESSAGE)
    })
  })

  describe('with a name of lowercase letters, digits, and hyphens', () => {
    it.each(['a', '7', '-', 'band-2-view'])(
      'lists the view under the name %j',
      async name => {
        const host = await connectWith({ ...A_VIEW, name })

        const { resources } = await host.listResources()

        expect(resources).toEqual([{ ...THE_VIEW_RESOURCE, name }])
      }
    )
  })

  describe('with a name that is not a plain folder name', () => {
    it.each([
      ['../qsl-card', '"../qsl-card" isn\'t a view name'],
      ['a/b', '"a/b" isn\'t a view name'],
      ['..', '".." isn\'t a view name'],
      ['QSL-Card', '"QSL-Card" isn\'t a view name'],
      ['qsl_card', '"qsl_card" isn\'t a view name'],
      ['qsl card', '"qsl card" isn\'t a view name'],
      ['', '"" isn\'t a view name']
    ])('throws when registering %j', (name, message) => {
      const registering = registerNamed(name)

      expect(registering).toThrow(new Error(message))
    })
  })
})
