/**
 * Edge Runtime compatible session check, used by middleware.ts.
 * Signature and expiry only; role changes, deactivated users and logout are
 * enforced by getSession() in the API routes.
 */
export { verifySessionToken as decrypt } from './session-token'
