import type { IncomingMessage } from 'http'

/**
 * Address of the TCP peer, set by the custom server on every request.
 *
 * X-Forwarded-For comes from the client and can be invented, so it must not
 * decide about rate limits. Behind a reverse proxy this is the proxy address.
 */
export const CLIENT_IP_HEADER = 'x-cs-client-ip'

/** Overwrites whatever the client sent under this name. */
export function stampClientIp(req: IncomingMessage): void {
  req.headers[CLIENT_IP_HEADER] = (req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '')
}

export function clientIp(request: Request): string {
  return request.headers.get(CLIENT_IP_HEADER) || 'unknown'
}
