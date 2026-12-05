import type { Context, Next } from 'hono'

const LOCALHOST_NAMES = ['localhost', '127.0.0.1', '[::1]']

/* blocks DNS rebinding: a hostile domain that resolves to 127.0.0.1
   still sends its own name as the Host */
export async function requireLocalHost(context: Context, next: Next) {
  const host = context.req.header('host')
  const hostname = host ? hostnameOf(`http://${host}`) : undefined

  if (!isLocalhost(hostname)) return context.text('Forbidden', 403)
  await next()
}

/* blocks other websites from reaching us through the user's browser;
   non-browser MCP clients send no Origin at all */
export async function requireLocalOrigin(context: Context, next: Next) {
  const origin = context.req.header('origin')

  if (origin !== undefined && !isLocalhost(hostnameOf(origin)))
    return context.text('Forbidden', 403)

  await next()
}

function isLocalhost(hostname: string | undefined): boolean {
  return LOCALHOST_NAMES.some(name => name === hostname)
}

function hostnameOf(url: string): string | undefined {
  return URL.parse(url)?.hostname
}
