import { describe, it, expect } from 'vitest'
import { build } from 'esbuild'
import { buildOptions } from '../../scripts/build-server.mjs'

describe('custom server bundle', () => {
  it('inlines all local modules and keeps packages external', async () => {
    const { outputFiles } = await build({ ...buildOptions('custom-server.js'), write: false, logLevel: 'silent' })
    const code = outputFiles!.find((file) => file.path.endsWith('.js'))!.text

    expect(code).not.toMatch(/(require|import)\(["'](@\/|\.\.?\/)/)
    for (const name of ['next', 'ws', '@prisma/client']) {
      expect(code).toContain(`require("${name}")`)
    }
  })
})
