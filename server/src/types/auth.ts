/** Login session behind a browser WebSocket. */
export interface WebSessionContext {
  userId: string
  sid: string
  /** Expiry of the cookie used for the upgrade (Unix seconds) */
  exp: number
}
