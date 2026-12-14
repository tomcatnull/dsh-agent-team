import { invalid } from './errors.js'
import { enumValue, requireObject } from './validation.js'

export const DRAWER_PROJECT_SCOPES = Object.freeze(['active', 'all'])
export const DRAWER_SORTS = Object.freeze(['attention', 'recent', 'name'])
export const DRAWER_DENSITIES = Object.freeze(['compact', 'comfortable'])
export const MIN_REFRESH_INTERVAL_MS = 5_000
export const MAX_REFRESH_INTERVAL_MS = 300_000

const DRAWER_KEYS = Object.freeze([
  'projectScope',
  'sort',
  'density',
  'showMetrics',
  'autoExpandFirst',
])
const SETTINGS_KEYS = Object.freeze(['drawer', 'refreshIntervalMs'])

function rejectUnknownKeys(source, allowed, name) {
  for (const key of Object.keys(source)) {
    if (!allowed.includes(key)) throw invalid(`unknown ${name} field "${key}"`)
  }
}

function booleanValue(value, name) {
  if (typeof value !== 'boolean') throw invalid(`${name} must be a boolean`)
  return value
}

function refreshIntervalValue(value) {
  if (!Number.isSafeInteger(value)
    || (value !== 0 && (value < MIN_REFRESH_INTERVAL_MS || value > MAX_REFRESH_INTERVAL_MS))) {
    throw invalid(`settings.refreshIntervalMs must be 0 or an integer between ${MIN_REFRESH_INTERVAL_MS} and ${MAX_REFRESH_INTERVAL_MS}`)
  }
  return value
}

function revisionValue(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw invalid('settings.revision must be a positive safe integer')
  }
  return value
}

function updatedAtValue(value) {
  if (typeof value !== 'string' || value.trim() === '' || Number.isNaN(Date.parse(value))) {
    throw invalid('settings.updatedAt must be an ISO timestamp')
  }
  return value
}

export function createDefaultSettings(now = new Date().toISOString()) {
  return {
    revision: 1,
    updatedAt: now,
    drawer: {
      projectScope: 'active',
      sort: 'attention',
      density: 'compact',
      showMetrics: true,
      autoExpandFirst: false,
    },
    refreshIntervalMs: 5_000,
  }
}

export function normalizeSettingsPatch(value, name = 'settings') {
  const source = requireObject(value, name)
  rejectUnknownKeys(source, SETTINGS_KEYS, name)
  const patch = {}
  if (source.drawer !== undefined) {
    const drawer = requireObject(source.drawer, `${name}.drawer`)
    rejectUnknownKeys(drawer, DRAWER_KEYS, `${name}.drawer`)
    const drawerPatch = {}
    if (drawer.projectScope !== undefined) {
      drawerPatch.projectScope = enumValue(drawer.projectScope, `${name}.drawer.projectScope`, DRAWER_PROJECT_SCOPES)
    }
    if (drawer.sort !== undefined) {
      drawerPatch.sort = enumValue(drawer.sort, `${name}.drawer.sort`, DRAWER_SORTS)
    }
    if (drawer.density !== undefined) {
      drawerPatch.density = enumValue(drawer.density, `${name}.drawer.density`, DRAWER_DENSITIES)
    }
    if (drawer.showMetrics !== undefined) {
      drawerPatch.showMetrics = booleanValue(drawer.showMetrics, `${name}.drawer.showMetrics`)
    }
    if (drawer.autoExpandFirst !== undefined) {
      drawerPatch.autoExpandFirst = booleanValue(drawer.autoExpandFirst, `${name}.drawer.autoExpandFirst`)
    }
    patch.drawer = drawerPatch
  }
  if (source.refreshIntervalMs !== undefined) {
    patch.refreshIntervalMs = refreshIntervalValue(source.refreshIntervalMs)
  }
  return patch
}

export function validateStoredSettings(value) {
  if (value === undefined) return createDefaultSettings()
  const source = requireObject(value, 'settings')
  rejectUnknownKeys(source, ['revision', 'updatedAt', ...SETTINGS_KEYS], 'settings')
  const defaults = createDefaultSettings()
  const patch = normalizeSettingsPatch({
    ...(source.drawer === undefined ? {} : { drawer: source.drawer }),
    ...(source.refreshIntervalMs === undefined ? {} : { refreshIntervalMs: source.refreshIntervalMs }),
  })
  return {
    revision: source.revision === undefined ? defaults.revision : revisionValue(source.revision),
    updatedAt: source.updatedAt === undefined ? defaults.updatedAt : updatedAtValue(source.updatedAt),
    drawer: { ...defaults.drawer, ...(patch.drawer ?? {}) },
    refreshIntervalMs: patch.refreshIntervalMs ?? defaults.refreshIntervalMs,
  }
}

export function applySettingsPatch(current, patch, now) {
  return {
    revision: current.revision + 1,
    updatedAt: now,
    drawer: { ...current.drawer, ...(patch.drawer ?? {}) },
    refreshIntervalMs: patch.refreshIntervalMs ?? current.refreshIntervalMs,
  }
}
