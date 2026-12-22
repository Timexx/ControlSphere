/** Leaves for the login page; rejects if the server did not end the session. */
export async function logout(): Promise<void> {
  const res = await fetch('/api/auth/logout', { method: 'POST' })
  if (!res.ok) throw new Error(`Logout failed with ${res.status}`)
  window.location.href = '/login'
}
