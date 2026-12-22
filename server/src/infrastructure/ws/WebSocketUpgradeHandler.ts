import { IncomingMessage, Server as HttpServer } from 'http'
import { URL } from 'url'
import { WebSocket, WebSocketServer } from 'ws'
import type { WebSessionContext } from '../../types/auth'
import { WebSocketUpgradeConfig } from '../../types/config'
import { ILogger } from '../../types/logger'
import type { WebSocketAuthResult } from '../auth/WebSocketSessionAuth'

type UpgradeFallback = (request: IncomingMessage, socket: import('net').Socket, head: Buffer) => void

export type WebSocketRouteHandler = (
  socket: WebSocket,
  request: IncomingMessage,
  context?: WebSessionContext
) => void | Promise<void>

export class WebSocketUpgradeHandler {
  private readonly wss: WebSocketServer

  constructor(
    private readonly server: HttpServer,
    private readonly config: WebSocketUpgradeConfig,
    private readonly authenticate: (request: IncomingMessage) => Promise<WebSocketAuthResult>,
    private readonly logger: ILogger,
    private readonly routes: Record<string, WebSocketRouteHandler>,
    private readonly fallback?: UpgradeFallback
  ) {
    this.wss = new WebSocketServer({ noServer: true })
  }

  attach(): void {
    this.server.on('upgrade', (request, socket: any, head) => {
      this.handleUpgrade(request, socket as import('net').Socket, head).catch((error) => {
        this.logger.error('WebSocketUpgradeFailed', {
          error: error instanceof Error ? error.message : String(error)
        })
        socket.destroy()
      })
    })
  }

  private async handleUpgrade(
    request: IncomingMessage,
    socket: import('net').Socket,
    head: Buffer
  ): Promise<void> {
    const url = request.url ? new URL(request.url, 'http://localhost') : null
    const pathname = url?.pathname ?? ''

    if (!this.config.allowedPaths.includes(pathname)) {
      if (this.fallback) {
        this.logger.debug('WebSocketUpgradeForwarded', { pathname })
        this.fallback(request, socket, head)
      } else {
        this.logger.warn('WebSocketUpgradeRejectedPath', { pathname })
        socket.destroy()
      }
      return
    }

    const authRequired =
      this.config.requireAuth === true || (this.config.requireAuthPaths ?? []).includes(pathname)
    let context: WebSessionContext | undefined
    if (authRequired) {
      const result = await this.authenticate(request)
      if (!result.ok) {
        this.logger.warn('WebSocketUpgradeUnauthorized', { pathname, status: result.status, reason: result.reason })
        const text = result.status === 403 ? 'Forbidden' : 'Unauthorized'
        socket.end(`HTTP/1.1 ${result.status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
        return
      }
      context = result.context
    }
    const handler = this.routes[pathname]

    if (!handler) {
      this.logger.warn('WebSocketUpgradeNoHandler', { pathname })
      socket.destroy()
      return
    }

    this.wss.handleUpgrade(request, socket, head, (ws) => {
      this.wss.emit('connection', ws, request)
      Promise.resolve(handler(ws, request, context)).catch((error) => {
        this.logger.error('WebSocketRouteHandlerError', {
          pathname,
          error: error instanceof Error ? error.message : String(error)
        })
        ws.close(1011, 'Unexpected error')
      })
    })

    this.logger.info('WebSocketUpgradeAccepted', { pathname })
  }
}
