// Entrypoint for `node server.js`: production runs the esbuild bundle written by
// scripts/build-server.mjs, development compiles src/server.ts with ts-node.
const fs = require('fs')
const path = require('path')

const bundle = path.join(__dirname, '.next', 'custom-server.js')
const production = process.env.NODE_ENV === 'production'

if (production && fs.existsSync(bundle)) {
  process.setSourceMapsEnabled(true)
  require(bundle)
} else {
  // A rollback may restore a build that predates the bundle; it must still start.
  if (production) console.warn(`${bundle} not found, compiling src/server.ts with ts-node`)

  process.env.TS_NODE_TRANSPILE_ONLY = '1'
  process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
    module: 'CommonJS',
    moduleResolution: 'node',
    esModuleInterop: true,
    resolveJsonModule: true,
    target: 'ES2020'
  })

  require('ts-node/register')
  require('./src/server.ts')
}
