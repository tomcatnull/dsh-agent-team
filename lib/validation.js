import { isAbsolute } from 'node:path'
import { randomUUID } from 'node:crypto'
import { invalid } from './errors.js'
import { TASK_TYPES } from './model-router.js'

export const PROJECT_STATUSES = Object.freeze(['active', 'paused', 'completed'])
export const PROJECT_REPORT_OUTCOMES = Object.freeze(['completed', 'needs_changes', 'blocked'])
export const TASK_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent'])
export const NATIVE_TASK_ACTIONS = Object.freeze([
  'claim',
  'release',
  'edit',
  'set_dependencies',
  'complete',
  'reopen',
  'reassign',
  'delete',
])

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

export function requireObject(value, name = 'payload') {
  if (!isPlainObject(value)) throw invalid(`${name} must be an object`)
  return value
}

export function requireString(value, name, { min = 1, max = 16_384 } = {}) {
  if (typeof value !== 'string') throw invalid(`${name} must be a string`)
  const text = value.trim()
  if (text.length < min) throw invalid(`${name} must contain at least ${min} character(s)`)
  if (text.length > max) throw invalid(`${name} must be at most ${max} characters`)
  return text
}

export function optionalString(value, name, { max = 16_384 } = {}) {
  if (value === undefined || value === null) return ''
  return requireString(value, name, { min: 0, max })
}

export function requireId(value, name) {
  return requireString(value, name, { max: 200 })
}

export function enumValue(value, name, values, fallback) {
  if (value === undefined && fallback !== undefined) return fallback
  if (!values.includes(value)) throw invalid(`${name} must be one of: ${values.join(', ')}`)
  return value
}

export function stringArray(value, name, { maxItems = 200, maxItem = 1000, allowEmpty = true } = {}) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw invalid(`${name} must be an array of strings`)
  if (!allowEmpty && value.length === 0) throw invalid(`${name} must not be empty`)
  if (value.length > maxItems) throw invalid(`${name} must contain at most ${maxItems} item(s)`)
  return value.map((item, index) => requireString(item, `${name}[${index}]`, { max: maxItem }))
}

export function normalizeSkills(value) {
  return [...new Set(stringArray(value, 'skills', { maxItems: 100, maxItem: 200 }))]
}

export function normalizeWriteScopes(value) {
  const scopes = stringArray(value, 'writeScopes', { maxItems: 200, maxItem: 1000 })
  for (const scope of scopes) {
    const normalized = scope.replaceAll('\\', '/')
    if (isAbsolute(scope) || normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)) {
      throw invalid('writeScopes entries must be relative paths')
    }
    if (normalized.split('/').some(segment => segment === '..')) {
      throw invalid('writeScopes entries must not contain ".." segments')
    }
  }
  return [...new Set(scopes)]
}

export function normalizeDirectory(value) {
  const directory = requireString(value, 'directory', { max: 4000 })
  if (!isAbsolute(directory)) throw invalid('directory must be an absolute path')
  return directory
}

export function normalizeAcceptance(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw invalid('acceptance must be an array')
  if (value.length > 100) throw invalid('acceptance must contain at most 100 item(s)')
  const seen = new Set()
  return value.map((item, index) => {
    const source = typeof item === 'string' ? { text: item } : requireObject(item, `acceptance[${index}]`)
    const id = source.id === undefined ? randomUUID() : requireId(source.id, `acceptance[${index}].id`)
    if (seen.has(id)) throw invalid(`duplicate acceptance id "${id}"`)
    seen.add(id)
    return {
      id,
      text: requireString(source.text, `acceptance[${index}].text`, { max: 4000 }),
      done: source.done === true,
    }
  })
}

export function normalizeEvidence(value, { required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw invalid('evidence must contain at least one non-empty text entry')
    return []
  }
  const items = typeof value === 'string' ? [value] : value
  if (!Array.isArray(items)) throw invalid('evidence must be a string or an array')
  if (items.length > 200) throw invalid('evidence must contain at most 200 entry/entries')
  const evidence = items.map((item, index) => {
    const source = typeof item === 'string' ? { value: item } : requireObject(item, `evidence[${index}]`)
    return {
      id: source.id === undefined ? randomUUID() : requireId(source.id, `evidence[${index}].id`),
      type: optionalString(source.type, `evidence[${index}].type`, { max: 80 }) || 'text',
      value: requireString(source.value, `evidence[${index}].value`, { max: 32_768 }),
      createdAt: source.createdAt === undefined
        ? new Date().toISOString()
        : requireString(source.createdAt, `evidence[${index}].createdAt`, { max: 100 }),
    }
  })
  if (required && evidence.length === 0) {
    throw invalid('evidence must contain at least one non-empty text entry')
  }
  return evidence
}

export function applyCriteria(acceptance, criteriaIds) {
  if (acceptance.length === 0) {
    if (criteriaIds !== undefined && (!Array.isArray(criteriaIds) || criteriaIds.length > 0)) {
      throw invalid('criteriaIds must be empty when acceptance is empty')
    }
    return acceptance
  }
  if (!Array.isArray(criteriaIds)) {
    throw invalid('criteriaIds must cover every acceptance item')
  }
  const requested = new Set(criteriaIds.map((id, index) => requireId(id, `criteriaIds[${index}]`)))
  const known = new Set(acceptance.map(item => item.id))
  for (const id of requested) {
    if (!known.has(id)) throw invalid(`unknown acceptance id "${id}"`)
  }
  const missing = acceptance.filter(item => !requested.has(item.id))
  if (missing.length > 0) {
    throw invalid(`criteriaIds must cover every acceptance item; missing: ${missing.map(item => item.id).join(', ')}`)
  }
  return acceptance.map(item => ({ ...item, done: true }))
}

export function validateConfig(config) {
  const source = config === undefined ? {} : requireObject(config, 'config')
  const allowed = new Set(['storageBackend', 'subagentProvider', 'modelRouting'])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw invalid(`unknown config key "${key}"`)
  }
  return {
    storageBackend: source.storageBackend === undefined
      ? undefined
      : requireString(source.storageBackend, 'config.storageBackend', { max: 100 }),
    subagentProvider: source.subagentProvider === undefined
      ? 'spawn'
      : requireString(source.subagentProvider, 'config.subagentProvider', { max: 100 }),
    modelRouting: normalizeModelRouting(source.modelRouting),
  }
}

function normalizeModelRouting(value) {
  if (value === undefined) return { models: [] }
  const source = requireObject(value, 'config.modelRouting')
  for (const key of Object.keys(source)) {
    if (key !== 'models') throw invalid(`unknown config.modelRouting key "${key}"`)
  }
  if (source.models === undefined) return { models: [] }
  if (!Array.isArray(source.models)) throw invalid('config.modelRouting.models must be an array')
  if (source.models.length > 200) throw invalid('config.modelRouting.models must contain at most 200 item(s)')
  const seen = new Set()
  const models = source.models.map((item, index) => {
    const route = requireObject(item, `config.modelRouting.models[${index}]`)
    for (const key of Object.keys(route)) {
      if (!['provider', 'model', 'capabilities'].includes(key)) {
        throw invalid(`unknown config.modelRouting.models[${index}] key "${key}"`)
      }
    }
    const provider = requireString(route.provider, `config.modelRouting.models[${index}].provider`, { max: 200 })
    const model = requireString(route.model, `config.modelRouting.models[${index}].model`, { max: 200 })
    if (!Array.isArray(route.capabilities) || route.capabilities.length === 0) {
      throw invalid(`config.modelRouting.models[${index}].capabilities must be a non-empty array`)
    }
    if (route.capabilities.length > TASK_TYPES.length) {
      throw invalid(`config.modelRouting.models[${index}].capabilities must contain at most ${TASK_TYPES.length} item(s)`)
    }
    const capabilities = route.capabilities.map((capability, capabilityIndex) =>
      enumValue(capability, `config.modelRouting.models[${index}].capabilities[${capabilityIndex}]`, TASK_TYPES))
    if (new Set(capabilities).size !== capabilities.length) {
      throw invalid(`config.modelRouting.models[${index}].capabilities must not repeat values`)
    }
    const key = `${provider}\u0000${model}`
    if (seen.has(key)) throw invalid(`duplicate modelRouting route ${provider}/${model}`)
    seen.add(key)
    return { provider, model, capabilities }
  })
  return { models }
}
