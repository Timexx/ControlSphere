import { beforeEach, describe, expect, test } from 'vitest'
import { MessageValidator } from './MessageValidator'
import { ConsoleLogger } from '../../types/logger'

describe('MessageValidator', () => {
  let validator: MessageValidator
  let logger: ConsoleLogger

  beforeEach(() => {
    logger = new ConsoleLogger()
    validator = new MessageValidator(logger)
  })

  describe('validate - register schema', () => {
    test('should validate valid register message', () => {
      const data = {
        secretKey: 'a'.repeat(64),
        hostname: 'server-1',
        ip: '192.168.1.1'
      }
      const result = validator.validate(data, 'register')
      
      expect(result.valid).toBe(true)
      expect(result.data).toBeDefined()
    })

    test('should reject invalid secretKey', () => {
      const data = {
        secretKey: 'too-short',
        hostname: 'server-1',
        ip: '192.168.1.1'
      }
      const result = validator.validate(data, 'register')
      
      expect(result.valid).toBe(false)
      expect(result.errors?.[0]).toContain('64-character')
    })

    test('should reject invalid IP', () => {
      const data = {
        secretKey: 'a'.repeat(64),
        hostname: 'server-1',
        ip: ''
      }
      for (const ip of ['999.1.1.1', '10.0.0', 'a b', '$(id)', '-x', 5]) {
        const result = validator.validate({ ...data, ip }, 'register')
        expect(result.valid).toBe(false)
        expect(result.errors?.[0]).toContain('IP')
      }
    })

    test('should accept IPv6 and the hostname agents fall back to', () => {
      for (const ip of ['10.0.0.1', 'fd00::1', '::ffff:10.0.0.1', 'server-1', 'db.example.org']) {
        expect(validator.validate({ secretKey: 'a'.repeat(64), hostname: 'server-1', ip }, 'register').valid).toBe(true)
      }
    })

    test('should reject missing required fields', () => {
      const data = {
        secretKey: 'a'.repeat(64)
        // missing hostname and ip
      }
      const result = validator.validate(data, 'register')
      
      expect(result.valid).toBe(false)
      expect(result.errors?.[0]).toContain('Missing required fields')
    })
  })

  describe('validate - register agentVersion/arch', () => {
    const base = { secretKey: 'a'.repeat(64), hostname: 'server-1', ip: '192.168.1.1' }

    test('accepts agentVersion, arch and platform and passes them through', () => {
      const result = validator.validate(
        { ...base, agentVersion: 'pre-sanierung-2026-11-9-gabc1234', arch: 'arm64', platform: 'linux' },
        'register'
      )
      expect(result.valid).toBe(true)
      expect(result.data.agentVersion).toBe('pre-sanierung-2026-11-9-gabc1234')
      expect(result.data.arch).toBe('arm64')
    })

    test('accepts register without the new fields (old agents)', () => {
      expect(validator.validate(base, 'register').valid).toBe(true)
    })

    test.each([
      ['too long', 'a'.repeat(200)],
      ['with space', 'v 1'],
      ['with semicolon', 'v1;rm'],
      ['not a string', 123],
      ['empty', ''],
    ])('rejects invalid agentVersion (%s)', (_n, value) => {
      const result = validator.validate({ ...base, agentVersion: value }, 'register')
      expect(result.valid).toBe(false)
    })

    test('rejects invalid arch', () => {
      expect(validator.validate({ ...base, arch: 'amd 64' }, 'register').valid).toBe(false)
    })
  })

  describe('validate - command_response schema', () => {
    test('should validate valid command response', () => {
      const data = {
        commandId: 'cmd-123',
        output: 'Command executed successfully',
        exitCode: 0
      }
      const result = validator.validate(data, 'command_response')
      
      expect(result.valid).toBe(true)
    })

    test('should reject non-numeric exitCode', () => {
      const data = {
        commandId: 'cmd-123',
        output: 'output',
        exitCode: 'zero'
      }
      const result = validator.validate(data, 'command_response')
      
      expect(result.valid).toBe(false)
    })
  })

  describe('validate - unknown schema', () => {
    test('should reject unknown schema', () => {
      const result = validator.validate({}, 'unknown_type')
      
      expect(result.valid).toBe(false)
      expect(result.errors?.[0]).toContain('Unknown message type')
    })
  })

  describe('validate - non-object input', () => {
    test('should reject non-object input', () => {
      const result = validator.validate('not an object', 'register')
      
      expect(result.valid).toBe(false)
      expect(result.errors).toContain('Message must be an object')
    })

    test('should reject null input', () => {
      const result = validator.validate(null, 'register')
      
      expect(result.valid).toBe(false)
    })
  })

  describe('sanitize', () => {
    test('should remove secretKey', () => {
      const data = {
        type: 'test',
        secretKey: 'a'.repeat(64),
        hostname: 'test',
        ip: '192.168.1.1'
      }
      const result = validator.validate(data, 'register')
      
      expect(result.data.secretKey).toBe('a'.repeat(64))
      expect(result.sanitized?.secretKey).toBeUndefined()
      expect(result.data.hostname).toBe('test')
    })

    test('should remove password', () => {
      const data = {
        username: 'admin',
        password: 'secret123',
        hostname: 'test',
        ip: '192.168.1.1',
        secretKey: 'a'.repeat(64)
      }
      const result = validator.validate(data, 'register')
      
      expect(result.data.password).toBe('secret123')
      expect(result.sanitized?.password).toBeUndefined()
    })

    test('should remove token', () => {
      const data = {
        token: 'jwt-token-123',
        hostname: 'test',
        ip: '192.168.1.1',
        secretKey: 'a'.repeat(64)
      }
      const result = validator.validate(data, 'register')
      
      expect(result.data.token).toBe('jwt-token-123')
      expect(result.sanitized?.token).toBeUndefined()
    })

    test('should refuse very long strings instead of cutting them', () => {
      const command = (length: number) => validator.validate({ machineId: 'm1', command: 'x'.repeat(length) }, 'execute_command')
      expect(command(1_500_000).data.command).toHaveLength(1_500_000)
      expect(command(2_000_001).valid).toBe(false)
    })

    test('should convert buffers to base64', () => {
      const buffer = Buffer.from('test-data')
      const data = {
        secretKey: 'a'.repeat(64),
        hostname: 'test',
        ip: '192.168.1.1',
        binaryData: buffer
      }
      const result = validator.validate(data, 'register')
      
      expect(typeof result.data.binaryData).toBe('string')
      expect(Buffer.from(result.data.binaryData, 'base64').toString()).toBe('test-data')
    })
  })

  describe('terminal messages', () => {
    test('should validate terminal_output', () => {
      const data = {
        sessionId: 'session-123',
        output: 'command output'
      }
      const result = validator.validate(data, 'terminal_output')
      
      expect(result.valid).toBe(true)
    })

    test('should validate terminal_input', () => {
      const data = {
        machineId: 'machine-1',
        sessionId: 'session-123',
        data: 'ls\n'
      }
      const result = validator.validate(data, 'terminal_input')
      
      expect(result.valid).toBe(true)
    })

    test('should validate spawn_terminal', () => {
      const data = {
        machineId: 'machine-1',
        sessionId: 'session-123'
      }
      const result = validator.validate(data, 'spawn_terminal')
      
      expect(result.valid).toBe(true)
    })

    test('should validate spawn_terminal without sessionId', () => {
      const data = {
        machineId: 'machine-1'
      }
      const result = validator.validate(data, 'spawn_terminal')
      
      expect(result.valid).toBe(true)
    })
  })
})
