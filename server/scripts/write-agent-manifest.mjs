// Describes the agent binaries in a directory. The server only offers binaries
// that match this manifest, see src/lib/agent-manifest.ts.
// Usage: node write-agent-manifest.mjs DIR VERSION SOURCE_TREE GO_VERSION
import { createHash } from 'crypto'
import { readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

const [dir, version, sourceTree, goVersion] = process.argv.slice(2)
const binaries = {}
for (const file of readdirSync(dir).sort()) {
  const [, os, arch] = file.match(/^maintainer-agent-(linux|windows)-(amd64|arm64)(?:\.exe)?$/) ?? []
  if (!os) continue
  const content = readFileSync(join(dir, file))
  binaries[`${os}-${arch}`] = { file, sha256: createHash('sha256').update(content).digest('hex'), size: content.length }
}
if (!version || Object.keys(binaries).length === 0) throw new Error(`No version or no agent binaries in ${dir}`)

const manifest = { version, sourceTree, builtAt: new Date().toISOString(), goVersion, binaries }
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
