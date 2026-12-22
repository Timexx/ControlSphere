// Bundles src/server.ts into the Next.js output directory. scripts/deploy.sh swaps
// that directory on deploy and rollback, so server and UI always match.
import { build } from 'esbuild'
import { existsSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(import.meta.url)
const root = path.resolve(path.dirname(script), '..')
const src = path.join(root, 'src')

// `packages: 'external'` must never treat the tsconfig alias `@/*` as a package.
const srcAlias = {
  name: 'src-alias',
  setup({ onResolve, resolve }) {
    onResolve({ filter: /^@\// }, (args) =>
      resolve(`./${args.path.slice(2)}`, { kind: args.kind, resolveDir: src }))
  }
}

/** @returns {import('esbuild').BuildOptions} */
export function buildOptions(outfile) {
  return {
    absWorkingDir: root,
    entryPoints: [path.join(src, 'server.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    packages: 'external',
    plugins: [srcAlias],
    sourcemap: 'linked',
    logLevel: 'info'
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === script) {
  const distDir = path.resolve(root, process.env.NEXT_DIST_DIR || '.next')
  if (!existsSync(path.join(distDir, 'BUILD_ID'))) {
    console.error(`No BUILD_ID in ${distDir}: run \`next build\` first`)
    process.exit(1)
  }
  // esbuild has already logged the errors.
  await build(buildOptions(path.join(distDir, 'custom-server.js'))).catch(() => process.exit(1))
}
