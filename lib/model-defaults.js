import { invalid } from './errors.js'

export const MODEL_DEFAULT_TASK_TYPES = Object.freeze(['text', 'code', 'image', 'audio', 'video'])

export function emptyModelDefaults() {
  return { text: null, code: null, image: null, audio: null, video: null }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function isWellFormedUnicode(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      index += 1
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false
    }
  }
  return true
}

function modelIdentifier(value, name) {
  if (typeof value !== 'string') throw invalid(`${name} must be a string`)
  if (!isWellFormedUnicode(value)) throw invalid(`${name} must contain well-formed Unicode`)
  const text = value.trim()
  const length = Array.from(text).length
  if (length === 0) throw invalid(`${name} must not be empty`)
  if (length > 200) throw invalid(`${name} must be at most 200 characters`)
  return text
}

export function normalizeModelDefaults(value) {
  if (value === undefined) return emptyModelDefaults()
  if (!isPlainObject(value)) throw invalid('modelDefaults must be an object')
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !MODEL_DEFAULT_TASK_TYPES.includes(key)) {
      throw invalid(`unknown modelDefaults key "${String(key)}"`)
    }
  }

  const normalized = emptyModelDefaults()
  for (const taskType of MODEL_DEFAULT_TASK_TYPES) {
    const selection = value[taskType]
    if (selection === undefined || selection === null) continue
    if (!isPlainObject(selection)) throw invalid(`modelDefaults.${taskType} must be null or an object`)
    for (const key of Reflect.ownKeys(selection)) {
      if (key !== 'provider' && key !== 'model') {
        throw invalid(`unknown modelDefaults.${taskType} key "${String(key)}"`)
      }
    }
    normalized[taskType] = {
      provider: modelIdentifier(selection.provider, `modelDefaults.${taskType}.provider`),
      model: modelIdentifier(selection.model, `modelDefaults.${taskType}.model`),
    }
  }
  return normalized
}

export function cloneModelDefaults(value) {
  const normalized = normalizeModelDefaults(value)
  for (const taskType of MODEL_DEFAULT_TASK_TYPES) {
    if (normalized[taskType] !== null) normalized[taskType] = { ...normalized[taskType] }
  }
  return normalized
}
