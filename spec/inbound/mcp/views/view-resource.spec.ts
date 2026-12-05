import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'

import { registerViewResource } from '@inbound/mcp/views/view-resource'

const SERVER_INFO = { name: 'view-resource-spec', version: '1.0.0' }
const CLIENT_INFO = { name: 'view-resource-spec-host', version: '1.0.0' }

const A_VIEW = {
  name: 'sample',
  uri: 'ui://sample/sample.html',
  title: 'Sample View',
  description: 'A view for the spec'
}

/* climbs out of the views folder that view-resource.ts looks in, and into
   the source folder beside it, where a view's unbuilt page is */
const A_VIEW_NAMED_WITH_A_PATH = {
  ...A_VIEW,
  name: '../../../../mcp/views/qsl-card'
}

const THE_QSL_CARD_SOURCE_PAGE = join(
  import.meta.dirname,
  '../../../../src/mcp/views/qsl-card/app/index.html'
)

/* suspected oddity: registerAppResource takes the title as the resource's
   name, so the listing has no title and never says sample */
const THE_VIEW_RESOURCE = {
  name: 'Sample View',
  uri: 'ui://sample/sample.html',
  description: 'A view for the spec',
  mimeType: 'text/html;profile=mcp-app'
}

/* the absolute path differs from machine to machine, and in Stryker's
   sandbox; the rest doesn't */
const A_MISSING_SAMPLE_VIEW_ERROR =
  /^ENOENT: no such file or directory, open '.*\/src\/inbound\/mcp\/views\/views\/sample\/app\/index\.html'$/

let server: McpServer
let client: Client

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

afterEach(async () => {
  await client.close()
  await server.close()
})

describe('registerViewResource', () => {
  it('lists the view with its title as its name, its URI, description, and MCP App MIME type', async () => {
    const host = await connectWith(A_VIEW)

    const { resources } = await host.listResources()

    expect(resources).toEqual([THE_VIEW_RESOURCE])
  })

  /* from source, the view folder resolves beside view-resource.ts, where
     no built view ever is, so reading always fails; the message shows
     which view's folder it looked in */
  it('rejects reading, naming the view folder it looked in', async () => {
    const host = await connectWith(A_VIEW)

    const reading = host.readResource({ uri: A_VIEW.uri })

    await expect(reading).rejects.toThrow(A_MISSING_SAMPLE_VIEW_ERROR)
  })

  describe('with a name that is a relative path', () => {
    /* suspected oddity: the name is joined into the path unchecked, so it
       can reach a page outside the views folder */
    it('reads the page the path leads to as the view, under its URI and MCP App MIME type', async () => {
      const host = await connectWith(A_VIEW_NAMED_WITH_A_PATH)

      const { contents } = await host.readResource({ uri: A_VIEW.uri })

      expect(contents).toEqual([
        {
          uri: 'ui://sample/sample.html',
          mimeType: 'text/html;profile=mcp-app',
          text: await readFile(THE_QSL_CARD_SOURCE_PAGE, 'utf8')
        }
      ])
    })
  })
})
