/** Choice of the user; without a cookie the operating system decides. */
export type Theme = 'light' | 'dark'

export const THEME_COOKIE = 'cs-theme'

export const parseTheme = (value: string | undefined): Theme | undefined =>
  value === 'light' || value === 'dark' ? value : undefined

/** Takes effect at once and on every later visit. undefined follows the system again. */
export function applyTheme(theme: Theme | undefined): void {
  if (theme) document.documentElement.dataset.theme = theme
  else delete document.documentElement.dataset.theme
  document.cookie = `${THEME_COOKIE}=${theme ?? ''}; path=/; max-age=${theme ? 31_536_000 : 0}; samesite=lax`
}
