import { beforeEach, describe, expect, test } from 'vitest'
import { MessageParser } from './MessageParser'
import { ConsoleLogger } from '../../types/logger'

describe('MessageParser', () => {
  let parser: MessageParser
  let logger: ConsoleLogger

  beforeEach(() => {
    logger = new ConsoleLogger()
    parser = new MessageParser(logger)
  })

  describe('parse', () => {
    test('should parse complete JSON message', () => {
      const data = '{"type":"register","secretKey":"abc123"}'
      const result = parser.parse(data)
      
      expect(result).not.toBeNull()
      expect(result?.data.type).toBe('register')
      expect(result?.data.secretKey).toBe('abc123')
      expect(result?.timestamp).toBeGreaterThan(0)
    })

    test('should handle buffer input', () => {
      const data = Buffer.from('{"type":"test"}')
      const result = parser.parse(data)
      
      expect(result).not.toBeNull()
      expect(result?.data.type).toBe('test')
    })

    test('should drop a broken message without affecting the next one', () => {
      expect(parser.parse('{"type":"a","x":"open')).toBeNull()
      expect(parser.parse('{"type":"b"}')?.data.type).toBe('b')
    })

    test('should not accept several objects in one message', () => {
      expect(parser.parse('{"a":1}{"b":2}')).toBeNull()
    })

    test('should only accept objects', () => {
      for (const raw of ['[1]', '"text"', '5', 'null', '']) expect(parser.parse(raw)).toBeNull()
    })

    test('should preserve JSON with nested objects', () => {
      const data = '{"type":"test","nested":{"value":123}}'
      const result = parser.parse(data)
      
      expect(result?.data.nested.value).toBe(123)
    })

    test('should handle empty JSON object', () => {
      const result = parser.parse('{}')
      
      expect(result).not.toBeNull()
      expect(result?.data).toEqual({})
    })

    test('should return null for invalid data', () => {
      const result = parser.parse('not json at all')
      expect(result).toBeNull()
    })
  })
})
