import { serve } from '@hono/node-server'

import { buildHttpApp, MCP_PATH } from '@inbound/http/http-app'
import { FolderVault, resolveVaultDirectory } from '@stores/folder-vault'

import { createServices } from './create-services'

const PORT = Number(process.env.PORT ?? 3000)

const vault = new FolderVault(resolveVaultDirectory())
const services = createServices(vault)

serve({ fetch: buildHttpApp(services).fetch, port: PORT }, () => {
  console.log(`vault: ${vault.root}`)
  console.log(`MCP server listening on http://localhost:${PORT}${MCP_PATH}`)
})
