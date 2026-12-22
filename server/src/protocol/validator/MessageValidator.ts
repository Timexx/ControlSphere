/**
 * Message Validator
 * Validates message structure against JSON schemas
 * Sanitizes and normalizes message data
 */

import { isIP } from 'net'
import { ILogger } from '../../types/logger'

const HOSTNAME = /^(?=.{1,253}$)[A-Za-z0-9_]([A-Za-z0-9_-]{0,62}[A-Za-z0-9_])?(\.[A-Za-z0-9_]([A-Za-z0-9_-]{0,62}[A-Za-z0-9_])?)*$/
const MAX_FIELD_LENGTH = 2_000_000
const ID = /^[A-Za-z0-9_-]{1,64}$/

function invalidId(data: any, field: string): string | null {
  const value = data[field]
  return value === undefined || (typeof value === 'string' && ID.test(value)) ? null : `Invalid ${field}`
}

/** Ids reported by an agent; bad entries make the whole list invalid. */
function invalidIdList(data: any, field: string): string | null {
  const value = data[field]
  if (value === undefined || value === null) return null
  return Array.isArray(value) && value.length <= 1000 && value.every((v) => typeof v === 'string' && ID.test(v))
    ? null
    : `Invalid ${field}`
}

export interface ValidationResult {
  valid: boolean
  data?: any
  sanitized?: any
  errors?: string[]
  reason?: string
}

export interface IMessageValidator {
  validate(data: any, schema: string): ValidationResult
  sanitize(data: any, options?: { preserveSecrets?: boolean }): any
}

/**
 * Schema definitions for different message types
 */
const MESSAGE_SCHEMAS: Record<string, any> = {
  register: {
    required: ['secretKey', 'hostname', 'ip'],
    optional: ['type', 'osInfo', 'machineInfo', 'agentVersion', 'arch', 'platform', 'features', 'terminals', 'runningCommands'],
    validate: (data: any) => {
      if (typeof data.secretKey !== 'string' || data.secretKey.length !== 64) {
        return 'secretKey must be 64-character hex string'
      }
      if (!data.hostname || data.hostname.length > 255) {
        return 'Invalid hostname'
      }
      // Agents fall back to the hostname when they cannot find their address
      if (typeof data.ip !== 'string' || (!isIP(data.ip) && (/^[\d.]+$/.test(data.ip) || !HOSTNAME.test(data.ip)))) {
        return 'Invalid IP address'
      }
      // Optional agent metadata: short, restricted charset (stored and rendered in the UI)
      for (const field of ['agentVersion', 'arch', 'platform']) {
        const value = data[field]
        if (value === undefined || value === null) continue
        if (typeof value !== 'string' || value.length > 64 || !/^[A-Za-z0-9._+-]+$/.test(value)) {
          return `Invalid ${field}`
        }
      }
      return invalidIdList(data, 'features') ?? invalidIdList(data, 'terminals') ?? invalidIdList(data, 'runningCommands')
    }
  },
  heartbeat: {
    required: ['machineId', 'metrics'],
    optional: ['type', 'status', 'ports'],
    validate: (data: any) => {
      if (!data.metrics || typeof data.metrics !== 'object') {
        return 'metrics must be an object'
      }
      return null
    }
  },
  command_response: {
    required: ['commandId', 'output', 'exitCode'],
    optional: ['type', 'machineId', 'completed', 'reason'],
    validate: (data: any) => {
      if (typeof data.exitCode !== 'number') {
        return 'exitCode must be a number'
      }
      return invalidId(data, 'reason')
    }
  },
  terminal_exit: {
    required: ['sessionId'],
    optional: ['type', 'machineId', 'exitCode', 'reason', 'error'],
    validate: (data: any) => {
      if (data.exitCode !== undefined && typeof data.exitCode !== 'number') return 'exitCode must be a number'
      if (data.error !== undefined && typeof data.error !== 'string') return 'error must be a string'
      return invalidId(data, 'sessionId') ?? invalidId(data, 'reason')
    }
  },
  terminal_output: {
    required: ['sessionId', 'output'],
    optional: ['type', 'machineId'],
    validate: (data: any) => {
      if (typeof data.output !== 'string' && !Buffer.isBuffer(data.output)) {
        return 'output must be a string or buffer'
      }
      return null
    }
  },
  spawn_terminal: {
    required: ['machineId'],
    optional: ['type', 'requestId'],
    validate: (data: any) => invalidId(data, 'requestId')
  },
  terminal_close: {
    required: ['machineId', 'sessionId'],
    optional: ['type'],
    validate: null
  },
  terminal_input: {
    required: ['machineId', 'sessionId'],
    optional: ['type', 'data', 'input'],
    validate: (data: any) => {
      const payload = data.data ?? data.input
      if (payload === undefined) {
        return 'data is required for terminal_input'
      }
      if (typeof payload !== 'string' && !Buffer.isBuffer(payload)) {
        return 'data must be a string or buffer'
      }
      return null
    }
  },

  // Terminal resize event from web client
  terminal_resize: {
    required: ['machineId', 'sessionId', 'cols', 'rows'],
    optional: ['type'],
    validate: (data: any) => {
      if (typeof data.cols !== 'number' || data.cols < 1 || data.cols > 1000) {
        return 'cols must be a number between 1 and 1000'
      }
      if (typeof data.rows !== 'number' || data.rows < 1 || data.rows > 1000) {
        return 'rows must be a number between 1 and 1000'
      }
      return null
    }
  },

  // Web client commands
  execute_command: {
    required: ['machineId', 'command'],
    optional: ['type', 'commandId', 'timeoutSeconds'],
    validate: (data: any) => {
      if (typeof data.command !== 'string' || data.command.trim().length === 0) {
        return 'command must be a non-empty string'
      }
      const limit = data.timeoutSeconds
      if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 6 * 3600)) {
        return 'timeoutSeconds must be between 1 and 21600'
      }
      return invalidId(data, 'commandId')
    }
  },

  cancel_command: {
    required: ['machineId', 'commandId'],
    optional: ['type'],
    validate: (data: any) => invalidId(data, 'commandId')
  },

  update_packages: {
    required: ['machineId', 'commandId', 'packages'],
    optional: ['type'],
    validate: (data: any) => invalidId(data, 'commandId')
      ?? (data.packages === 'all' ? null : (Array.isArray(data.packages) && data.packages.length ? invalidIdList(data, 'packages') : 'Invalid packages'))
  },

  update_agent: {
    required: ['machineId'],
    optional: ['type', 'commandId'],
    validate: (data: any) => invalidId(data, 'commandId')
  },

  trigger_scan: {
    required: ['machineId'],
    optional: ['type'],
    validate: null
  }
}

export class MessageValidator implements IMessageValidator {
  constructor(private readonly logger: ILogger) {}

  /**
   * Validate message against schema
   */
  validate(data: any, schemaName: string): ValidationResult {
    if (!data || typeof data !== 'object') {
      return {
        valid: false,
        errors: ['Message must be an object'],
        reason: 'NotAnObject'
      }
    }

    const schema = MESSAGE_SCHEMAS[schemaName]
    if (!schema) {
      return {
        valid: false,
        errors: [`Unknown message type: ${schemaName}`],
        reason: 'UnknownSchema'
      }
    }

    // Check required fields
    const missingFields = schema.required.filter((field: string) => !(field in data))
    if (missingFields.length > 0) {
      return {
        valid: false,
        errors: [`Missing required fields: ${missingFields.join(', ')}`],
        reason: 'MissingFields'
      }
    }

    // Refused, not cut: half a command must never run
    const tooLong = Object.keys(data).filter((key) => typeof data[key] === 'string' && data[key].length > MAX_FIELD_LENGTH)
    if (tooLong.length > 0) {
      this.logger.warn('MessageFieldTooLong', { schemaName, fields: tooLong })
      return { valid: false, errors: [`Fields too long: ${tooLong.join(', ')}`], reason: 'TooLong' }
    }

    // Check for unknown fields
    const allowedFields = [...schema.required, ...(schema.optional || [])]
    const unknownFields = Object.keys(data).filter((key) => !allowedFields.includes(key))
    if (unknownFields.length > 0) {
      this.logger.debug('UnknownMessageFields', { schemaName, unknownFields })
    }

    // Run custom validation
    if (schema.validate) {
      const error = schema.validate(data)
      if (error) {
        return {
          valid: false,
          errors: [error],
          reason: 'ValidationFailed'
        }
      }
    }

    const sanitizedForProcessing = this.sanitize(data, { preserveSecrets: true })
    const sanitizedForLogging = this.sanitize(data)

    return {
      valid: true,
      data: sanitizedForProcessing,
      sanitized: sanitizedForLogging
    }
  }

  /**
   * Sanitize and normalize message data
   * - Remove sensitive fields from logging
   * - Normalize data types
   */
  sanitize(data: any, options: { preserveSecrets?: boolean } = {}): any {
    const { preserveSecrets = false } = options

    if (!data || typeof data !== 'object') {
      return data
    }

    const sanitized = { ...data }

    // Remove sensitive fields unless explicitly preserved for processing (e.g., registration)
    if (!preserveSecrets) {
      delete sanitized.secretKey
      delete sanitized.secretKeyHash
      delete sanitized.password
      delete sanitized.token
    }

    // Normalize buffer to base64
    for (const key in sanitized) {
      if (Buffer.isBuffer(sanitized[key])) {
        sanitized[key] = sanitized[key].toString('base64')
      }
    }

    return sanitized
  }
}
