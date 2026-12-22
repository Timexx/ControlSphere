import { describe, expect, it } from 'vitest'
import { createRun, hasEnded, isActive, OutputLog, receive } from '../update-run'

const target = { id: 'm1', hostname: 'deb13' }
const own = { machineId: 'm1', commandId: 'c1' }
const text = (log: OutputLog) => {
  let all = ''
  log.attach((part) => { all += part })()
  return all
}

describe('OutputLog', () => {
  it('repeats the output for a tab opened later, then goes on', () => {
    const log = new OutputLog()
    log.append('a\n')
    const seen: string[] = []
    const detach = log.attach((part) => seen.push(part))
    log.append('b\r\n')
    detach()
    log.append('c')
    expect(seen).toEqual(['a\r\n', 'b\r\n'])
    expect(text(log)).toBe('a\r\nb\r\nc')
  })

  it('keeps only the tail', () => {
    const log = new OutputLog(5)
    for (const part of ['one', 'two', 'six']) log.append(part)
    expect(text(log)).toBe('six')
  })
})

describe('update run', () => {
  const run = () => createRun('c1', target, 'curl')

  it('takes control characters out of the label', () => {
    expect(text(createRun('c1', target, 'a\x1b]0;x\x07b\x9b2J').log)).toBe('\x1b[1ma]0;xb2J\x1b[0m\r\n\r\n')
  })

  it('collects output without a new state and ends with the exit code', () => {
    const start = run()
    expect(receive(start, { type: 'command_output', ...own, output: 'hello\n' })).toBe(start)
    expect(text(start.log)).toContain('hello\r\n')
    const end = receive(start, { type: 'command_completed', ...own, exitCode: 100 })
    expect(end).toMatchObject({ state: 'finished', exitCode: 100, reason: null })
    expect(hasEnded(end)).toBe(true)
    expect(receive(end, { type: 'command_completed', ...own, exitCode: 0 })).toBe(end)
  })

  it('ignores other commands and machines', () => {
    const start = run()
    expect(receive(start, { type: 'command_completed', ...own, commandId: 'c2', exitCode: 0 })).toBe(start)
    expect(receive(start, { type: 'command_completed', ...own, machineId: 'm2', exitCode: 0 })).toBe(start)
  })

  it('goes on if only the request to cancel was refused', () => {
    const cancelling = { ...run(), state: 'cancelling' as const }
    expect(isActive(cancelling)).toBe(true)
    expect(receive(cancelling, { type: 'error', commandId: 'c1', requestType: 'cancel_command', code: 'forbidden' }))
      .toMatchObject({ state: 'running', errorCode: 'forbidden' })
    expect(receive(run(), { type: 'error', commandId: 'c1', requestType: 'update_packages', code: 'no_packages' }))
      .toMatchObject({ state: 'refused', errorCode: 'no_packages' })
  })

  it('comes back after a lost connection', () => {
    const unknown = { ...run(), state: 'unknown' as const }
    expect(isActive(unknown)).toBe(false)
    expect(receive(unknown, { type: 'command_output', ...own, output: 'x' }).state).toBe('running')
    expect(receive(unknown, { type: 'command_completed', ...own, exitCode: 0 }).state).toBe('finished')
  })
})
