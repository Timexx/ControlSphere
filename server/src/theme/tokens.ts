/**
 * The colours of the interface, the only place they are defined. tailwind.config.ts
 * turns them into CSS variables and into colour names (bg-up, text-mut, ...).
 * No imports: Tailwind loads this file outside of the app.
 */
const light = {
  /** Page, raised surface (cards), surface on a card (inputs, secondary buttons) */
  bg: '#f1f2f4', up: '#ffffff', up2: '#e9ebee',
  /** Text and secondary text */
  ink: '#121317', mut: '#5d626c',
  /** Curves: calm and high load */
  lo: '#30343d', hi: '#d9641a',
  /** Text and icons with a meaning */
  crit: '#bf2f1d', warn: '#8a5600', ok: '#1b7044',
  /** The same as an area (bars, dots); mf: medium severity */
  cf: '#d63c27', wf: '#cb8200', mf: '#8c929d',
  /** Tinted background of a badge */
  critbg: '#fae5e2', warnbg: '#f5e8cf', okbg: '#d7eadf',
  /** Focus ring, hairline, main button, area behind a dialog */
  foc: '#1f58d6', edge: 'rgba(18, 19, 23, 0.1)', btn: '#121317', onbtn: '#ffffff', scrim: 'rgba(18, 19, 23, 0.45)',
}

export type Tokens = Record<keyof typeof light, string>

const dark: Tokens = {
  bg: '#111215', up: '#1b1d21', up2: '#272a30',
  ink: '#f4f5f7', mut: '#9ca1ab',
  lo: '#c3c9d4', hi: '#ffb56b',
  crit: '#ff9182', warn: '#efb765', ok: '#83d3a4',
  cf: '#ff8574', wf: '#efb765', mf: '#6d7380',
  critbg: '#492f2e', warnbg: '#413829', okbg: '#2a3a33',
  foc: '#9dbcff', edge: 'rgba(255, 255, 255, 0.08)', btn: '#f4f5f7', onbtn: '#111215', scrim: 'rgba(0, 0, 0, 0.66)',
}

export const tokens = { light, dark }

export const cssVariables = (theme: Tokens): Record<string, string> =>
  Object.fromEntries(Object.entries(theme).map(([name, value]) => [`--${name}`, value]))

export const colorNames = Object.fromEntries(Object.keys(light).map((name) => [name, `var(--${name})`]))
