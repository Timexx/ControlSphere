import type { Config } from 'tailwindcss'
import plugin from 'tailwindcss/plugin'
import { colorNames, cssVariables, tokens } from './src/theme/tokens'

const light = { ...cssVariables(tokens.light), 'color-scheme': 'light' }
const dark = { ...cssVariables(tokens.dark), 'color-scheme': 'dark' }

const config: Config = {
  content: [
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: colorNames,
      fontFamily: {
        sans: ['var(--font-geist-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'Menlo', 'monospace'],
      },
      // [size, line height]; statement: the sentence at the top of a page
      fontSize: {
        statement: ['42px', { lineHeight: '1.12', letterSpacing: '-0.035em', fontWeight: '500' }],
        'statement-sm': ['31px', { lineHeight: '1.14', letterSpacing: '-0.03em', fontWeight: '500' }],
        title: ['24px', { lineHeight: '1.2', letterSpacing: '-0.02em', fontWeight: '500' }],
        section: ['18px', { lineHeight: '1.3', letterSpacing: '-0.01em', fontWeight: '500' }],
        body: ['15px', '1.45'],
        side: ['13.5px', '1.4'],
        code: ['13px', '1.6'],
      },
      borderRadius: { control: '13px', card: '20px' },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [
    // data-theme on any element switches everything inside, e.g. the terminal is always dark
    plugin(({ addBase }) => addBase({
      ':root, [data-theme="light"]': light,
      '@media (prefers-color-scheme: dark)': { ':root:not([data-theme])': dark },
      '[data-theme="dark"]': dark,
    })),
    plugin(({ addVariant }) => {
      // Room for the page itself, whatever navigation, side column and terminal take
      addVariant('page-md', '@container page (min-width: 470px)')
      addVariant('page-lg', '@container page (min-width: 736px)')
      // Room for the side column; a terminal on the right may take it away
      addVariant('wide', '@media (min-width: 1080px) { :root:not([data-cramped]) & }')
    }),
  ],
}
export default config
