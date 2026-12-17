import { TeamPluginError } from './errors.js'
import {
  normalizeStoredCustomExpert,
  normalizeStoredCustomTeam,
} from './custom-teams.js'
import { defaultExpertImport, normalizeExpert, normalizeExpertImport } from './experts.js'
import { normalizeModelDefaults } from './model-defaults.js'
import { createDefaultSettings, validateStoredSettings } from './settings.js'
import { isPlainObject } from './validation.js'

export const UNIT_DESCRIPTOR = Object.freeze({
  name: 'dsh_agent_team',
  version: 1,
  tables: Object.freeze([]),
  hasGlobal: true,
  layout: 'single',
})

export function emptyState() {
  return {
    version: 1,
    projects: [],
    taskMeta: {},
    settings: createDefaultSettings(),
    experts: [],
    expertImport: defaultExpertImport(),
    customTeams: [],
    customExperts: [],
  }
}

function clone(value) {
  return structuredClone(value)
}

function validateState(value) {
  if (!isPlainObject(value) || value.version !== 1 || !Array.isArray(value.projects)) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team storage state is malformed', 500)
  }
  if (value.taskMeta !== undefined && !isPlainObject(value.taskMeta)) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team taskMeta is malformed', 500)
  }
  if (value.experts !== undefined && !Array.isArray(value.experts)) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team experts are malformed', 500)
  }
  if (value.customTeams !== undefined && !Array.isArray(value.customTeams)) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team customTeams are malformed', 500)
  }
  if (value.customExperts !== undefined && !Array.isArray(value.customExperts)) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team customExperts are malformed', 500)
  }
  const state = clone(value)
  state.taskMeta ??= {}
  state.customTeams ??= []
  state.customExperts ??= []
  try {
    state.experts = (state.experts ?? []).map(expert => normalizeExpert(expert, {
      enabled: expert?.enabled === true,
      importedAt: expert?.importedAt ?? '',
    }))
  } catch (error) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team experts are malformed', 500, { cause: error })
  }
  try {
    state.customExperts = state.customExperts.map(expert => normalizeStoredCustomExpert(expert))
  } catch (error) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team customExperts are malformed', 500, { cause: error })
  }
  try {
    state.customTeams = state.customTeams.map(team => normalizeStoredCustomTeam(team))
  } catch (error) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team customTeams are malformed', 500, { cause: error })
  }
  try {
    state.projects = state.projects.map(project => {
      const modelDefaults = normalizeModelDefaults(project.modelDefaults === undefined
        ? project.teamSnapshot?.modelDefaults
        : project.modelDefaults)
      return {
        ...project,
        modelDefaults,
        ...(project.teamSnapshot !== null && typeof project.teamSnapshot === 'object'
          ? { teamSnapshot: { ...project.teamSnapshot, modelDefaults: normalizeModelDefaults(project.teamSnapshot.modelDefaults) } }
          : {}),
      }
    })
  } catch (error) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team projects are malformed', 500, { cause: error })
  }
  state.expertImport = normalizeExpertImport(state.expertImport)
  try {
    state.settings = validateStoredSettings(state.settings)
  } catch (error) {
    throw new TeamPluginError('STORAGE_STATE_INVALID', 'dsh_agent_team settings are malformed', 500, { cause: error })
  }
  return state
}

export function selectBackend(ctx, configuredName) {
  const registry = ctx.storage?.backend
  if (registry === undefined) {
    throw new TeamPluginError('STORAGE_UNAVAILABLE', 'the DSH storage service is unavailable', 500)
  }
  const names = registry.names()
  const available = names.filter(candidate => registry.get(candidate)?.kv !== undefined)
  const name = configuredName ?? (available.includes('json') ? 'json' : available[0])
  if (name === undefined) {
    throw new TeamPluginError('STORAGE_UNAVAILABLE', 'no storage backend with a KV facet is registered', 500)
  }
  let backend
  try {
    backend = registry.get(name)
  } catch (error) {
    throw new TeamPluginError('STORAGE_BACKEND_NOT_FOUND', `storage backend "${name}" is not registered`, 500, { cause: error })
  }
  if (backend?.kv === undefined) {
    throw new TeamPluginError('STORAGE_KV_UNAVAILABLE', `storage backend "${name}" does not expose a KV facet`, 500)
  }
  return { name, backend }
}

export class MetadataStore {
  constructor(unit, initialState) {
    this.unit = unit
    this.state = validateState(initialState)
    this.tail = Promise.resolve()
    this.closed = false
    this.closing = false
    this.closePromise = undefined
  }

  static async open(ctx, configuredName) {
    const { name, backend } = selectBackend(ctx, configuredName)
    const unit = await backend.kv.open(UNIT_DESCRIPTOR)
    let loaded
    try {
      loaded = await unit.loadAll()
    } catch (error) {
      await unit.close().catch(() => {})
      throw error
    }
    try {
      return new MetadataStore(unit, loaded.global ?? emptyState())
    } catch (error) {
      await unit.close().catch(() => {})
      throw error
    }
  }

  async read() {
    await this.idle()
    return clone(this.state)
  }

  mutate(mutator) {
    if (this.closed || this.closing) {
      return Promise.reject(new TeamPluginError('STORE_CLOSED', 'the team metadata store is closing or closed', 500))
    }
    const run = this.tail.then(async () => {
      if (this.closed) throw new TeamPluginError('STORE_CLOSED', 'the team metadata store is closed', 500)
      const draft = clone(this.state)
      const result = await mutator(draft)
      await this.unit.setGlobal(draft)
      this.state = draft
      return result
    })
    this.tail = run.then(() => undefined, () => undefined)
    return run
  }

  idle() {
    return this.tail
  }

  async close() {
    if (this.closePromise !== undefined) return this.closePromise
    this.closing = true
    this.closePromise = (async () => {
      await this.tail
      await this.unit.close()
      this.closed = true
    })()
    return this.closePromise
  }
}
