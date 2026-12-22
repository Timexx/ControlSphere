import http from 'http'
import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { WebSocket } from 'ws'
import { WebSocketUpgradeHandler } from '../WebSocketUpgradeHandler'
import { ConsoleLogger } from '../../../types/logger'
import type { WebSocketAuthResult } from '../../auth/WebSocketSessionAuth'

const logger = new ConsoleLogger()

// Stands in for the cookie check: only the header `cookie: session=good` passes
const auth = async (request: http.IncomingMessage): Promise<WebSocketAuthResult> =>
  request.headers.cookie === 'session=good'
    ? { ok: true, context: { userId: 'user-42', sid: 'sid', exp: 0 } }
    : { ok: false, status: 401, reason: 'no valid session' }
const goodCookie = { headers: { cookie: 'session=good' } }

function startServer(): Promise<http.Server> {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(404)
      res.end()
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

describe('WebSocketUpgradeHandler', () => {
  let server: http.Server

  beforeEach(async () => {
    server = await startServer()
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  it('accepts allowed path without auth', async () => {
    const handler = new WebSocketUpgradeHandler(
      server,
      { allowedPaths: ['/ws/test'], requireAuth: false },
      auth,
      logger,
      {
        '/ws/test': (socket) => {
          socket.send('ok')
        }
      }
    )
    handler.attach()

    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/test`)

    const result = await new Promise<string>((resolve, reject) => {
      ws.on('message', (data) => {
        resolve(data.toString())
        ws.close()
      })
      ws.on('error', reject)
    })

    expect(result).toBe('ok')
  })

  it('requires auth when configured', async () => {
    const handler = new WebSocketUpgradeHandler(
      server,
      { allowedPaths: ['/ws/secure'], requireAuth: true },
      auth,
      logger,
      {
        '/ws/secure': (socket) => {
          socket.send('secured')
        }
      }
    )
    handler.attach()

    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/secure`, goodCookie)

    const result = await new Promise<string>((resolve, reject) => {
      ws.on('message', (data) => {
        resolve(data.toString())
        ws.close()
      })
      ws.on('error', reject)
    })

    expect(result).toBe('secured')
  })

  it('requires auth only on configured paths', async () => {
    const handler = new WebSocketUpgradeHandler(
      server,
      { allowedPaths: ['/ws/open', '/ws/secure'], requireAuthPaths: ['/ws/secure'] },
      auth,
      logger,
      {
        '/ws/open': (socket) => socket.send('open'),
        '/ws/secure': (socket) => socket.send('secure')
      }
    )
    handler.attach()

    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    // Open path should work without a session
    const openWs = new WebSocket(`ws://127.0.0.1:${port}/ws/open`)
    const openResult = await new Promise<string>((resolve, reject) => {
      openWs.on('message', (data) => {
        resolve(data.toString())
        openWs.close()
      })
      openWs.on('error', reject)
    })
    expect(openResult).toBe('open')

    // Secure path should fail without a session
    await expect(
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/secure`)
        ws.on('open', () => reject(new Error('should not open without a session')))
        ws.on('close', () => resolve(true))
        ws.on('error', () => resolve(true))
      })
    ).resolves.toBeTruthy()

    // Secure path works with a session
    const secureWs = new WebSocket(`ws://127.0.0.1:${port}/ws/secure`, goodCookie)
    const secureResult = await new Promise<string>((resolve, reject) => {
      secureWs.on('message', (data) => {
        resolve(data.toString())
        secureWs.close()
      })
      secureWs.on('error', reject)
    })
    expect(secureResult).toBe('secure')
  })

  it('rejects upgrade when the session is missing and auth required', async () => {
    const handler = new WebSocketUpgradeHandler(
      server,
      { allowedPaths: ['/ws/secure'], requireAuth: true },
      auth,
      logger,
      { '/ws/secure': () => {} }
    )
    handler.attach()

    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    await expect(
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/secure`)
        ws.on('open', () => reject(new Error('should not open without a session')))
        ws.on('close', () => resolve(true))
        ws.on('error', () => resolve(true))
      })
    ).resolves.toBeTruthy()
  })

  it('rejects unknown path', async () => {
    const handler = new WebSocketUpgradeHandler(
      server,
      { allowedPaths: ['/ws/test'], requireAuth: false },
      auth,
      logger,
      {}
    )
    handler.attach()

    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    await expect(
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/forbidden`)
        ws.on('open', () => reject(new Error('should not open')))
        ws.on('close', () => resolve(true))
        ws.on('error', () => resolve(true))
      })
    ).resolves.toBeTruthy()
  })
})
