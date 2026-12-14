import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { basename } from 'node:path'
import { BUNDLED_EXPERT_CATALOG, BUNDLED_PERSONAS } from './bundled-experts.js'
import {
  MAX_CUSTOM_EXPERTS,
  MAX_CUSTOM_TEAMS,
  applyTeamPlan,
  customExpertMember,
  normalizeCustomExpertInput,
  normalizeCustomTeamInput,
  planTeamApplication,
  projectMemberIdentity,
  resolveTeamDefinition,
  teamMemberIdentity,
} from './custom-teams.js'
import { TeamPluginError, asTeamPluginError, conflict, forbidden, invalid, notFound } from './errors.js'
import {
  BUNDLED_EXPERT_SOURCE,
  EXPERT_SOURCE,
  filterExperts,
  mergeExpertViews,
  mergeImportedExperts,
  normalizeExpertCatalog,
} from './experts.js'
import {
  buildProjectIndex,
  canonicalizeDirectory,
  canonicalPathKey,
  createProjectShell,
  findExistingProject,
} from './import.js'
import { isGenericExecutor, memberDocPath, selectExecutorReplacement } from './members.js'
import { ModelRouter, normalizeTaskType } from './model-router.js'
import { NativeTeams } from './native.js'
import { dispatchInstruction, initialLeadInstruction, leadSystemPrompt } from './prompt.js'
import { applySettingsPatch, normalizeSettingsPatch } from './settings.js'
import { PRESET_TEAMS, clonePresetTeams } from './team-presets.js'
import {
  NATIVE_TASK_ACTIONS,
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  applyCriteria,
  enumValue,
  normalizeAcceptance,
  normalizeDirectory,
  normalizeEvidence,
  normalizeSkills,
  normalizeWriteScopes,
  optionalString,
  requireId,
  requireObject,
  requireString,
  stringArray,
} from './validation.js'
import {
  computeOverview,
  defaultTaskMeta,
  mergeTask,
  taskMetaKey,
} from './task-view.js'

function timestamp() {
  return new Date().toISOString()
}

const AUTO_ADVANCE_PLANNING_INTERVAL_MS = 30_000
const AUTO_ADVANCE_PLANNING_MAX_REMINDERS = 3
const AUTO_ADVANCE_REVIEW_LIMIT = 3

function autoAdvanceFollowup(agent, text) {
  agent.followup({
    id: randomUUID(),
    role: 'user',
    source: { kind: 'user' },
    content: [{ type: 'text', text }],
  })
}

function autoAdvanceLeadMember(project, member) {
  return member.id === project.lead.memberId || member.role === 'lead'
}

function autoAdvanceMemberBusy(member, busySessionIds) {
  return typeof member.sessionId === 'string'
    && member.sessionId !== ''
    && busySessionIds.has(member.sessionId)
}

function autoAdvanceTaskCollection(tasks) {
  return JSON.stringify(tasks.map(task => task.id).sort())
}

function autoAdvanceReviewCycles(meta) {
  return Number.isSafeInteger(meta?.autoAdvanceReviewCycles) && meta.autoAdvanceReviewCycles >= 0
    ? meta.autoAdvanceReviewCycles
    : 0
}

function workspaceSessionUnavailable(service) {
  return new TeamPluginError(
    'WORKSPACE_SESSION_UNAVAILABLE',
    `${service} is unavailable; the lead session cannot be attached to the project workspace`,
    503,
  )
}

function sameWorkspaceCwd(cwd, workspacePath) {
  return typeof cwd === 'string' && cwd !== ''
    && typeof workspacePath === 'string' && workspacePath !== ''
    && canonicalPathKey(cwd) === canonicalPathKey(workspacePath)
}

function appendActivity(meta, actor, kind, message, at = timestamp()) {
  meta.activity.push({ id: randomUUID(), at, actor, kind, message })
  meta.updatedAt = at
}

function outputProject(project, nativeTasks, live, agentLookup = () => undefined) {
  const output = structuredClone(project)
  output.autoAdvance = project.autoAdvance === true
  output.lead = { ...output.lead, live }
  output.taskIds = nativeTasks.map(task => task.id)
  output.members = (output.members ?? []).map(member => {
    const isLead = member.id === output.lead.memberId || member.role === 'lead'
    const sessionId = isLead ? member.sessionId || output.lead.sessionId : member.sessionId
    const agent = sessionId === null || sessionId === undefined || sessionId === ''
      ? undefined
      : agentLookup(sessionId)
    const running = Boolean(agent && agent.status === 'running')
    const currentTask = sessionId === null || sessionId === undefined || sessionId === ''
      ? undefined
      : nativeTasks.find(task => task.ownerId === sessionId && task.status === 'in_progress')
    return {
      ...member,
      docPath: memberDocPath(member, output),
      runtime: {
        live: Boolean(agent),
        running,
        status: running ? 'running' : agent ? 'idle' : 'offline',
        currentTaskId: currentTask?.id ?? null,
        currentTaskTitle: currentTask?.subject ?? null,
      },
    }
  })
  return output
}

function expectedRevisionOf(payload) {
  const value = payload.expectedRevision ?? payload.expected_revision
  if (value === undefined) return undefined
  if (!Number.isSafeInteger(value) || value < 1) throw invalid('expectedRevision must be a positive safe integer')
  return value
}

function assertRevision(task, expected) {
  if (expected !== undefined && task.revision !== expected) {
    throw conflict(
      `stale task "${task.id}" revision ${expected}; current revision is ${task.revision}`,
      'TASK_REVISION_CONFLICT',
    )
  }
}

function outputEvidence(result) {
  if (Array.isArray(result?.output)) {
    const parts = []
    for (const block of result.output) {
      if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
        parts.push(block.text.trim())
      } else if ((block?.type === 'image' || block?.type === 'file')
        && block.attachment !== null && typeof block.attachment === 'object') {
        parts.push(JSON.stringify({ type: block.type, attachment: block.attachment }))
      }
    }
    if (parts.length > 0) return parts.join('\n')
  }
  if (typeof result?.diagnostic === 'string' && result.diagnostic.trim().length > 0) {
    return result.diagnostic.trim()
  }
  return ''
}

function failedImportResult(index, error) {
  return {
    index,
    status: 'failed',
    error: error instanceof Error ? error.message : String(error),
    errorCode: asTeamPluginError(error).code,
  }
}

function modelRequestOf(input) {
  return {
    provider: optionalString(input.modelProvider, 'modelProvider', { max: 200 }) || null,
    model: optionalString(input.model, 'model', { max: 200 }) || null,
  }
}

function suggestedLeadName(team, state) {
  const member = team.members.find(candidate => candidate.suggestedLead === true)
  if (member === undefined) return 'lead'
  if (member.source === 'manual') return member.name || 'lead'
  if (member.source === 'custom') {
    return member.name || state.customExperts.find(expert => expert.id === member.customExpertId)?.name || 'lead'
  }
  return member.name || state.experts.find(expert => expert.slug === member.expertSlug
    && (member.expertDivision === '' || expert.division === member.expertDivision))?.name || 'lead'
}

function nameKey(value) {
  return value.trim().toLocaleLowerCase()
}

function assertUniqueCustomTeamName(teams, name, excludeId) {
  const duplicate = teams.find(team => team.id !== excludeId && nameKey(team.name) === nameKey(name))
  if (duplicate !== undefined) {
    throw conflict(`custom team name "${name}" is already used by "${duplicate.name}"`, 'CUSTOM_TEAM_NAME_CONFLICT')
  }
}

function assertUniqueCustomExpertName(experts, name, excludeId) {
  const duplicate = experts.find(expert => expert.id !== excludeId && nameKey(expert.name) === nameKey(name))
  if (duplicate !== undefined) {
    throw conflict(`custom expert name "${name}" is already used by "${duplicate.name}"`, 'CUSTOM_EXPERT_NAME_CONFLICT')
  }
}

function assertUniqueTeamMembers(team) {
  const seen = new Map()
  for (const member of team.members) {
    const identity = member.source === 'custom'
      ? `custom:${member.customExpertId}`
      : member.source === 'agency'
        ? `agency:${member.expertDivision}:${member.expertSlug}`
        : `manual:${member.id}`
    if (seen.has(identity)) throw invalid(`team contains duplicate member identity "${identity}"`)
    seen.set(identity, member.id)
  }
}

function expertReferenceOf(input) {
  const nested = input.expert === undefined || input.expert === null
    ? undefined
    : requireObject(input.expert, 'expert')
  const slugValue = input.expertSlug ?? nested?.slug
  if (slugValue === undefined || slugValue === null) return null
  const divisionValue = input.expertDivision ?? input.division ?? nested?.division
  return {
    slug: requireString(slugValue, 'expertSlug', { max: 200 }),
    division: optionalString(divisionValue, 'expertDivision', { max: 200 }),
  }
}

function applyModelRoute(meta, routeInfo, now, { clearBlocked = true } = {}) {
  const wasUnavailable = meta.modelRoute?.status === 'unavailable'
  meta.taskType = routeInfo.taskType
  meta.modelRoute = routeInfo.modelRoute
  if (routeInfo.modelRequest !== undefined) meta.modelRequest = routeInfo.modelRequest
  if (routeInfo.modelRoute.status === 'unavailable') {
    meta.reviewStatus = 'blocked'
    meta.feedback = routeInfo.modelRoute.reason
  } else if (wasUnavailable && clearBlocked) {
    meta.reviewStatus = 'none'
    meta.feedback = ''
  }
  meta.updatedAt = now
}

function topologicalPlan(items) {
  const byKey = new Map()
  items.forEach((item, index) => {
    if (byKey.has(item.key)) throw invalid(`duplicate task key "${item.key}"`)
    byKey.set(item.key, { ...item, index })
  })
  for (const item of byKey.values()) {
    const seen = new Set()
    for (const dependency of item.dependsOnKeys) {
      if (seen.has(dependency)) throw invalid(`task "${item.key}" repeats dependency "${dependency}"`)
      seen.add(dependency)
      if (!byKey.has(dependency)) throw invalid(`task "${item.key}" references unknown dependency key "${dependency}"`)
    }
  }

  const indegree = new Map()
  const dependents = new Map()
  for (const item of byKey.values()) {
    indegree.set(item.key, item.dependsOnKeys.length)
    for (const dependency of item.dependsOnKeys) {
      const rows = dependents.get(dependency) ?? []
      rows.push(item.key)
      dependents.set(dependency, rows)
    }
  }
  const queue = [...byKey.values()]
    .filter(item => indegree.get(item.key) === 0)
    .sort((left, right) => left.index - right.index)
    .map(item => item.key)
  const ordered = []
  while (queue.length > 0) {
    const key = queue.shift()
    ordered.push(byKey.get(key))
    for (const dependent of dependents.get(key) ?? []) {
      const next = indegree.get(dependent) - 1
      indegree.set(dependent, next)
      if (next === 0) {
        queue.push(dependent)
        queue.sort((left, right) => byKey.get(left).index - byKey.get(right).index)
      }
    }
  }
  if (ordered.length !== byKey.size) {
    const cyclic = [...byKey.values()].filter(item => indegree.get(item.key) > 0).map(item => item.key)
    throw invalid(`task plan contains a dependency cycle: ${cyclic.join(', ')}`)
  }
  return ordered
}

export class TeamHost {
  constructor(ctx, store, config) {
    this.ctx = ctx
    this.store = store
    this.config = config
    this.native = new NativeTeams(ctx)
    this.modelRouter = new ModelRouter(ctx, config.modelRouting)
    this.leadHandles = new Map()
    this.leadStarts = new Map()
    this.promptDisposers = new Map()
    this.activations = new Map()
    this.expertPrompts = new Map()
    this.autoAdvanceTimer = null
    this.autoAdvanceTicking = false
    this.autoAdvanceInFlight = null
    this.autoAdvanceDispatchFailures = new Map()
    this.autoAdvanceReviewReminders = new Set()
    this.autoAdvanceReturnReminders = new Set()
    this.autoAdvanceBlockedReminders = new Map()
    this.autoAdvanceAcceptanceReminders = new Map()
    this.autoAdvanceCompletions = new Map()
    this.autoAdvancePlanning = new Map()
    this.executorMigrations = new Map()
    this.projectOperationLocks = new Map()
    this.autoAdvanceClock = Date.now
    this.disposed = false
  }

  assertActive() {
    if (this.disposed) throw conflict('the Agent Team plugin is unloading', 'PLUGIN_UNLOADING')
  }

  async withProjectLock(projectId, operation) {
    const previous = this.projectOperationLocks.get(projectId) ?? Promise.resolve()
    let release
    const gate = new Promise(resolve => { release = resolve })
    this.projectOperationLocks.set(projectId, gate)
    await previous
    try {
      return await operation()
    } finally {
      release()
      if (this.projectOperationLocks.get(projectId) === gate) this.projectOperationLocks.delete(projectId)
    }
  }

  async storedProject(projectId) {
    const id = requireId(projectId, 'projectId')
    const state = await this.store.read()
    const project = state.projects.find(candidate => candidate.id === id)
    if (project === undefined) throw notFound(`project "${id}" was not found`)
    return { state, project }
  }

  async listState() {
    this.assertActive()
    await this.ensureExpertsImported()
    let state = await this.store.read()
    const projects = []
    const tasks = []
    for (const project of state.projects) {
      const nativeTasks = await this.native.listTasks(project)
      projects.push(outputProject(
        project,
        nativeTasks,
        this.native.liveAgent(project) !== undefined,
        sessionId => this.ctx.agents.get(sessionId),
      ))
      for (const task of nativeTasks) {
        tasks.push(mergeTask(project, task, state.taskMeta[taskMetaKey(project.id, task.id)]))
      }
    }
    return {
      overview: computeOverview(projects, tasks),
      projects,
      tasks,
      settings: state.settings,
      experts: mergeExpertViews(state.experts, state.customExperts),
      presetTeams: clonePresetTeams(),
      customTeams: state.customTeams,
      customExperts: state.customExperts,
      expertImport: state.expertImport,
    }
  }

  agencyCatalogService() {
    const library = this.ctx.get?.('agencyAgentsLibrary')
    if (typeof library?.catalog === 'function') return library
    const remote = this.ctx.get?.('agencyAgents')
    if (typeof remote?.getCatalog === 'function') return remote
    return null
  }

  async ensureExpertsImported() {
    this.assertActive()
    const state = await this.store.read()
    if (state.experts.length === 0) {
      await this.importBundledExperts()
    }
    const ensured = await this.store.read()
    if (ensured.expertImport.source !== BUNDLED_EXPERT_SOURCE || this.agencyCatalogService() === null) {
      return { experts: ensured.experts, expertImport: ensured.expertImport }
    }
    try {
      return await this.importExperts({ recordFailure: false, preserveEnabled: true })
    } catch (error) {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: optional Agency expert import failed; keeping bundled experts: ${String(error)}`,
      )
      const retained = await this.store.read()
      return { experts: retained.experts, expertImport: retained.expertImport }
    }
  }

  async importBundledExperts() {
    this.assertActive()
    const current = await this.store.read()
    if (current.experts.length > 0) {
      return { experts: current.experts, expertImport: current.expertImport }
    }
    const normalized = normalizeExpertCatalog({
      ...BUNDLED_EXPERT_CATALOG,
      enabled: BUNDLED_EXPERT_CATALOG.experts.map(expert => expert.slug),
    })
    const now = timestamp()
    return this.store.mutate(draft => {
      if (draft.experts.length > 0) {
        return { experts: structuredClone(draft.experts), expertImport: structuredClone(draft.expertImport) }
      }
      draft.experts = mergeImportedExperts(draft.experts, normalized.experts)
      draft.expertImport = {
        source: BUNDLED_EXPERT_SOURCE,
        version: normalized.version,
        revision: 0,
        importedAt: now,
        count: draft.experts.length,
      }
      return { experts: structuredClone(draft.experts), expertImport: structuredClone(draft.expertImport) }
    })
  }

  async recordExpertImportFailure(error, service, { persist = true } = {}) {
    const normalized = error instanceof TeamPluginError
      ? error
      : new TeamPluginError(
        'AGENCY_UNAVAILABLE',
        `Agency expert service is unavailable: ${error instanceof Error ? error.message : String(error)}`,
        503,
        { cause: error },
      )
    if (persist) {
      try {
        await this.store.mutate(draft => {
          draft.expertImport = {
            source: EXPERT_SOURCE,
            version: typeof service?.version === 'string' ? service.version : draft.expertImport.version,
            revision: draft.expertImport.revision,
            importedAt: timestamp(),
            count: draft.experts.length,
            error: normalized.message,
            errorCode: normalized.code,
          }
          return draft.expertImport
        })
      } catch (storeError) {
        this.ctx.logger?.error?.(`dsh-agent-team: failed to record expert import failure: ${String(storeError)}`)
      }
    }
    throw normalized
  }

  async importExperts({ recordFailure = true, preserveEnabled = false } = {}) {
    this.assertActive()
    const service = this.agencyCatalogService()
    if (service === null) {
      return this.recordExpertImportFailure(
        new Error('agencyAgentsLibrary is unavailable'),
        undefined,
        { persist: recordFailure },
      )
    }
    let catalog
    try {
      catalog = typeof service.catalog === 'function'
        ? await service.catalog()
        : await service.getCatalog()
    } catch (error) {
      return this.recordExpertImportFailure(error, service, { persist: recordFailure })
    }
    let normalized
    try {
      normalized = normalizeExpertCatalog(catalog)
    } catch (error) {
      return this.recordExpertImportFailure(error, service, { persist: recordFailure })
    }
    const now = timestamp()
    return this.store.mutate(draft => {
      draft.experts = mergeImportedExperts(draft.experts, normalized.experts, { preserveEnabled })
      draft.expertImport = {
        source: EXPERT_SOURCE,
        version: normalized.version || (typeof service.version === 'string' ? service.version : ''),
        revision: normalized.revision,
        importedAt: now,
        count: draft.experts.length,
      }
      return { experts: structuredClone(draft.experts), expertImport: structuredClone(draft.expertImport) }
    })
  }

  async listExperts(payload = {}) {
    this.assertActive()
    const input = requireObject(payload, 'payload')
    const division = optionalString(input.division, 'division', { max: 200 })
    const query = optionalString(input.query, 'query', { max: 200 })
    await this.ensureExpertsImported()
    const state = await this.store.read()
    const experts = filterExperts(mergeExpertViews(state.experts, state.customExperts), { division, query })
    return { experts, total: experts.length, expertImport: state.expertImport }
  }

  async createCustomTeam(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const at = timestamp()
    const team = await this.store.mutate(draft => {
      if (draft.customTeams.length >= MAX_CUSTOM_TEAMS) {
        throw conflict(`at most ${MAX_CUSTOM_TEAMS} custom teams may be created`, 'CUSTOM_TEAM_LIMIT')
      }
      const created = normalizeCustomTeamInput(input, { customExperts: draft.customExperts, at })
      if (new Set(created.members.map(member => member.id)).size !== created.members.length) {
        throw invalid('members must use unique member ids')
      }
      assertUniqueCustomTeamName(draft.customTeams, created.name)
      assertUniqueTeamMembers(created)
      draft.customTeams.push(created)
      return structuredClone(created)
    })
    return { team }
  }

  async updateCustomTeam(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const teamId = requireId(input.teamId, 'teamId')
    const expected = expectedRevisionOf(input)
    if (expected === undefined) throw invalid('expectedRevision is required')
    const at = timestamp()
    const team = await this.store.mutate(draft => {
      const existing = draft.customTeams.find(candidate => candidate.id === teamId)
      if (existing === undefined) throw new TeamPluginError('TEAM_NOT_FOUND', `custom team "${teamId}" was not found`, 404)
      if (existing.revision !== expected) {
        throw conflict(
          `stale team "${teamId}" revision ${expected}; current revision is ${existing.revision}`,
          'CUSTOM_TEAM_REVISION_CONFLICT',
        )
      }
      const updated = normalizeCustomTeamInput(input, {
        existing,
        customExperts: draft.customExperts,
        at,
      })
      if (new Set(updated.members.map(member => member.id)).size !== updated.members.length) {
        throw invalid('members must use unique member ids')
      }
      assertUniqueCustomTeamName(draft.customTeams, updated.name, teamId)
      assertUniqueTeamMembers(updated)
      updated.revision = existing.revision + 1
      updated.createdAt = existing.createdAt
      const index = draft.customTeams.indexOf(existing)
      draft.customTeams[index] = updated
      return structuredClone(updated)
    })
    return { team }
  }

  async deleteCustomTeam(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const teamId = requireId(input.teamId, 'teamId')
    const expected = expectedRevisionOf(input)
    if (expected === undefined) throw invalid('expectedRevision is required')
    const result = await this.store.mutate(draft => {
      const index = draft.customTeams.findIndex(candidate => candidate.id === teamId)
      if (index < 0) throw new TeamPluginError('TEAM_NOT_FOUND', `custom team "${teamId}" was not found`, 404)
      const existing = draft.customTeams[index]
      if (existing.revision !== expected) {
        throw conflict(
          `stale team "${teamId}" revision ${expected}; current revision is ${existing.revision}`,
          'CUSTOM_TEAM_REVISION_CONFLICT',
        )
      }
      draft.customTeams.splice(index, 1)
      return { deleted: true, teamId }
    })
    return result
  }

  async createCustomExpert(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const at = timestamp()
    const expert = await this.store.mutate(draft => {
      if (draft.customExperts.length >= MAX_CUSTOM_EXPERTS) {
        throw conflict(`at most ${MAX_CUSTOM_EXPERTS} custom experts may be created`, 'CUSTOM_EXPERT_LIMIT')
      }
      const created = normalizeCustomExpertInput(input, { at })
      assertUniqueCustomExpertName(draft.customExperts, created.name)
      draft.customExperts.push(created)
      return structuredClone(created)
    })
    return { expert }
  }

  async updateCustomExpert(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const customExpertId = requireId(input.customExpertId, 'customExpertId')
    const expected = expectedRevisionOf(input)
    if (expected === undefined) throw invalid('expectedRevision is required')
    const at = timestamp()
    const expert = await this.store.mutate(draft => {
      const index = draft.customExperts.findIndex(candidate => candidate.id === customExpertId)
      if (index < 0) throw new TeamPluginError('CUSTOM_EXPERT_NOT_FOUND', `custom expert "${customExpertId}" was not found`, 404)
      const existing = draft.customExperts[index]
      if (existing.revision !== expected) {
        throw conflict(
          `stale custom expert "${customExpertId}" revision ${expected}; current revision is ${existing.revision}`,
          'CUSTOM_EXPERT_REVISION_CONFLICT',
        )
      }
      const updated = normalizeCustomExpertInput(input, { existing, at })
      assertUniqueCustomExpertName(draft.customExperts, updated.name, customExpertId)
      updated.revision = existing.revision + 1
      updated.createdAt = existing.createdAt
      draft.customExperts[index] = updated
      return structuredClone(updated)
    })
    return { expert }
  }

  async deleteCustomExpert(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const customExpertId = requireId(input.customExpertId, 'customExpertId')
    const expected = expectedRevisionOf(input)
    if (expected === undefined) throw invalid('expectedRevision is required')
    return this.store.mutate(draft => {
      const index = draft.customExperts.findIndex(candidate => candidate.id === customExpertId)
      if (index < 0) throw new TeamPluginError('CUSTOM_EXPERT_NOT_FOUND', `custom expert "${customExpertId}" was not found`, 404)
      const existing = draft.customExperts[index]
      if (existing.revision !== expected) {
        throw conflict(
          `stale custom expert "${customExpertId}" revision ${expected}; current revision is ${existing.revision}`,
          'CUSTOM_EXPERT_REVISION_CONFLICT',
        )
      }
      const references = draft.customTeams.filter(team => team.members.some(member =>
        member.source === 'custom' && member.customExpertId === customExpertId))
      if (references.length > 0) {
        throw conflict(
          `custom expert "${customExpertId}" is still referenced by team(s): ${references.map(team => team.name).join(', ')}`,
          'CUSTOM_EXPERT_IN_USE',
        )
      }
      draft.customExperts.splice(index, 1)
      return { deleted: true, customExpertId }
    })
  }

  async prepareTeamDefinition(teamId) {
    this.assertActive()
    let state = await this.store.read()
    let team = resolveTeamDefinition(state, teamId)
    if (team.members.some(member => member.source === 'agency')) {
      await this.ensureExpertsImported()
      state = await this.store.read()
      team = resolveTeamDefinition(state, teamId)
    }
    return team
  }

  applyTeamToDraft(draft, project, teamId, at = timestamp()) {
    const team = resolveTeamDefinition(draft, teamId)
    const plan = planTeamApplication(draft, project, team, at)
    applyTeamPlan(project, team, plan, at)
    return { team, plan }
  }

  async applyTeam(payload, caller) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    const teamId = requireId(input.teamId, 'teamId')
    if (caller !== undefined) {
      const { project } = await this.storedProject(projectId)
      this.requireLeadCaller(project, caller)
    }
    await this.prepareTeamDefinition(teamId)
    const result = await this.store.mutate(draft => {
      const project = draft.projects.find(candidate => candidate.id === projectId)
      if (project === undefined) throw notFound(`project "${projectId}" was not found`)
      return this.applyTeamToDraft(draft, project, teamId)
    })
    let executorMigration
    try {
      executorMigration = await this.migrateGenericExecutor(projectId)
    } catch (error) {
      this.ctx.logger?.warn?.(`dsh-agent-team: failed to migrate generic executor for project "${projectId}": ${String(error)}`)
    }
    return {
      project: await this.getProject(projectId),
      ...result.plan.counts,
      items: result.plan.items,
      ...(executorMigration === undefined ? {} : { executorMigration }),
    }
  }

  migrateGenericExecutor(projectId) {
    const id = requireId(projectId, 'projectId')
    const pending = this.executorMigrations.get(id)
    if (pending !== undefined) return pending
    const run = this.withProjectLock(id, () => this.migrateGenericExecutorInternal(id)).finally(() => {
      if (this.executorMigrations.get(id) === run) this.executorMigrations.delete(id)
    })
    this.executorMigrations.set(id, run)
    return run
  }

  async migrateGenericExecutorInternal(projectId) {
    this.assertActive()
    const { state, project } = await this.storedProject(projectId)
    const members = Array.isArray(project.members) ? project.members : []
    const executors = members.filter(isGenericExecutor)
    if (executors.length === 0) {
      return { projectId, status: 'not-needed', migrated: false, removed: false, reason: 'not-found', assignments: [] }
    }
    const executorIds = new Set(executors.map(member => member.id))
    const executorSessions = new Set(executors.map(member => member.sessionId).filter(sessionId =>
      typeof sessionId === 'string' && sessionId !== ''))
    const candidates = members.filter(member => member.id !== project.lead.memberId
      && member.role !== 'lead'
      && !isGenericExecutor(member))
    if (candidates.length === 0) {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: project "${projectId}" still has 通用执行者 but no non-lead candidate; keeping it to avoid losing task ownership`,
      )
      return {
        projectId,
        status: 'kept',
        migrated: false,
        removed: false,
        reason: 'no-candidates',
        executorMemberIds: [...executorIds],
        assignments: [],
      }
    }

    const nativeTasks = await this.native.listTasks(project)
    const assignments = []
    const running = []
    for (const task of nativeTasks) {
      const key = taskMetaKey(project.id, task.id)
      const meta = state.taskMeta[key]
      const assignedToExecutor = executorIds.has(meta?.assigneeMemberId)
      const ownedByExecutor = executorSessions.has(task.ownerId)
      if (!assignedToExecutor && !ownedByExecutor) continue
      const replacement = selectExecutorReplacement(task, meta, candidates)
      const assignment = {
        taskId: task.id,
        fromMemberId: assignedToExecutor
          ? meta.assigneeMemberId
          : executors.find(member => member.sessionId === task.ownerId)?.id ?? null,
        toMemberId: replacement.id,
        originalAssigneeMemberId: meta?.assigneeMemberId ?? null,
        released: false,
      }
      assignments.push(assignment)
      if (task.status === 'in_progress' && ownedByExecutor) running.push({ task, assignment })
    }

    if (running.length > 0) {
      const lead = this.native.requireLiveLead(project)
      for (const { task, assignment } of running) {
        await this.ctx.agentTeams.updateTask(lead, {
          taskId: task.id,
          expectedRevision: task.revision,
          action: 'release',
        })
        assignment.released = true
      }
    }

    const latestNativeTasks = assignments.length === 0 ? nativeTasks : await this.native.listTasks(project)
    const latestNativeById = new Map(latestNativeTasks.map(task => [task.id, task]))
    for (const assignment of assignments) {
      const currentNative = latestNativeById.get(assignment.taskId)
      if (currentNative?.status === 'in_progress' && executorSessions.has(currentNative.ownerId)) {
        throw conflict(
          `generic executor still owns in-progress task "${assignment.taskId}" after release; keeping it to avoid orphaning the task`,
          'EXECUTOR_MIGRATION_CONFLICT',
        )
      }
    }
    const now = timestamp()
    const migrated = await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === projectId)
      if (target === undefined) throw notFound(`project "${projectId}" was not found`)
      for (const assignment of assignments) {
        const key = taskMetaKey(projectId, assignment.taskId)
        const meta = draft.taskMeta[key] ?? defaultTaskMeta(projectId, assignment.taskId, now)
        const currentAssignee = meta.assigneeMemberId ?? null
        const metadataUnchanged = currentAssignee === assignment.originalAssigneeMemberId
        const currentNative = latestNativeById.get(assignment.taskId)
        const stillAssigned = executorIds.has(currentAssignee)
          || executorSessions.has(currentNative?.ownerId)
          || assignment.released
        if (!metadataUnchanged || !stillAssigned) {
          assignment.skipped = true
          assignment.skipReason = 'assignment changed during migration'
          continue
        }
        meta.assigneeMemberId = assignment.toMemberId
        meta.reviewStatus = 'none'
        meta.updatedAt = now
        draft.taskMeta[key] = meta
      }
      target.members = target.members.filter(member => !isGenericExecutor(member))
      target.updatedAt = now
      return {
        executorMemberIds: [...executorIds],
        assignments: assignments.map(assignment => ({ ...assignment })),
      }
    })
    return { projectId, status: 'migrated', migrated: true, removed: true, ...migrated }
  }

  async syncPresetTeam(projectId) {
    this.assertActive()
    const id = requireId(projectId, 'projectId')
    return this.withProjectLock(id, () => this.syncPresetTeamInternal(id))
  }

  async syncPresetTeams() {
    this.assertActive()
    const state = await this.store.read()
    const results = []
    for (const project of state.projects) {
      if (this.disposed) break
      try {
        results.push(await this.syncPresetTeam(project.id))
      } catch (error) {
        this.ctx.logger?.warn?.(
          `dsh-agent-team: preset synchronization failed for project "${project.id}": ${String(error)}`,
        )
        results.push({
          projectId: project.id,
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
    return results
  }

  presetSyncCandidates(project, staleMembers, plan) {
    const staleMemberIds = new Set(staleMembers.map(member => member.id))
    return [
      ...project.members.filter(member => member.id !== project.lead.memberId
        && member.role !== 'lead'
        && !staleMemberIds.has(member.id)),
      ...plan.operations.filter(operation => operation.status === 'added').map(operation => operation.member),
    ]
  }

  retiredPresetMembers(project, preset) {
    const currentIdentities = new Set(preset.members.map(member => teamMemberIdentity(member)))
    const currentTeamMemberIds = new Set(preset.members.map(member => member.id))
    const prefix = `${preset.id}-`
    return project.members.filter(member => {
      if (member.id === project.lead.memberId || member.role === 'lead') return false
      if (typeof member.teamMemberId !== 'string' || !member.teamMemberId.startsWith(prefix)) return false
      return !currentTeamMemberIds.has(member.teamMemberId)
        && !currentIdentities.has(projectMemberIdentity(member))
    })
  }

  async syncPresetTeamInternal(projectId) {
    let { state, project } = await this.storedProject(projectId)
    const initialPreset = PRESET_TEAMS.find(team => team.id === project.teamId)
    if (initialPreset === undefined) return { projectId, status: 'not-preset' }
    let version = initialPreset.version ?? 1
    if ((project.teamSnapshot?.version ?? 1) === version
      && this.retiredPresetMembers(project, initialPreset).length === 0) {
      return { projectId, teamId: project.teamId, version, status: 'unchanged' }
    }

    await this.prepareTeamDefinition(project.teamId)
    const refreshed = await this.storedProject(projectId)
    state = refreshed.state
    project = refreshed.project
    const currentPreset = PRESET_TEAMS.find(team => team.id === project.teamId)
    if (currentPreset === undefined) return { projectId, status: 'not-preset' }
    version = currentPreset.version ?? 1
    if ((project.teamSnapshot?.version ?? 1) === version
      && this.retiredPresetMembers(project, currentPreset).length === 0) {
      return { projectId, teamId: project.teamId, version, status: 'unchanged' }
    }
    const team = resolveTeamDefinition(state, project.teamId)
    if (team.kind !== 'preset') return { projectId, status: 'not-preset' }
    const plan = planTeamApplication(state, project, team)
    const currentIdentities = new Set(plan.snapshot.members.map(member => member.identityKey))
    const currentTeamMemberIds = new Set(plan.snapshot.members.map(member => member.teamMemberId))
    const staleSnapshotMembers = (project.teamSnapshot?.members ?? []).filter(member =>
      member.source === 'agency'
      && !currentIdentities.has(member.identityKey)
      && !currentTeamMemberIds.has(member.teamMemberId))
    const staleMembers = []
    const seenStaleIds = new Set()
    for (const snapshotMember of staleSnapshotMembers) {
      const member = project.members.find(candidate => candidate.id === snapshotMember.memberId)
        ?? project.members.find(candidate => candidate.identityKey !== undefined
          && candidate.identityKey === snapshotMember.identityKey)
      if (member === undefined || member.id === project.lead.memberId || member.role === 'lead') continue
      if (seenStaleIds.has(member.id)) continue
      seenStaleIds.add(member.id)
      staleMembers.push(member)
    }
    for (const member of this.retiredPresetMembers(project, currentPreset)) {
      if (seenStaleIds.has(member.id)) continue
      seenStaleIds.add(member.id)
      staleMembers.push(member)
    }

    const staleMemberIds = new Set(staleMembers.map(member => member.id))
    const staleSessionIds = new Set(staleMembers.map(member => member.sessionId).filter(sessionId =>
      typeof sessionId === 'string' && sessionId !== ''))
    const candidates = this.presetSyncCandidates(project, staleMembers, plan)
    if (staleMembers.length > 0 && candidates.length === 0) {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: project "${projectId}" has retired preset members but no replacement candidate; keeping them to avoid losing task ownership`,
      )
      return {
        projectId,
        teamId: team.id,
        version,
        status: 'kept',
        reason: 'no-candidates',
        removedMemberIds: [],
        retainedMemberIds: [...staleMemberIds],
        assignments: [],
      }
    }

    const nativeTasks = staleMembers.length === 0 ? [] : await this.native.listTasks(project)
    const assignments = []
    for (const task of nativeTasks) {
      const meta = state.taskMeta[taskMetaKey(projectId, task.id)]
      const assignedToStale = staleMemberIds.has(meta?.assigneeMemberId)
      const ownedByStale = staleSessionIds.has(task.ownerId)
      if (!assignedToStale && !ownedByStale) continue
      const fromMemberId = assignedToStale
        ? meta.assigneeMemberId
        : staleMembers.find(member => member.sessionId === task.ownerId)?.id ?? null
      const replacement = selectExecutorReplacement(
        task,
        meta ?? defaultTaskMeta(projectId, task.id),
        candidates,
      )
      const assignment = {
        taskId: task.id,
        fromMemberId,
        toMemberId: replacement.id,
        originalAssigneeMemberId: meta?.assigneeMemberId ?? null,
        originalOwnerId: task.ownerId ?? null,
        released: false,
      }
      if (task.status === 'in_progress' && ownedByStale) {
        const lead = this.native.requireLiveLead(project)
        await this.ctx.agentTeams.updateTask(lead, {
          taskId: task.id,
          expectedRevision: task.revision,
          action: 'release',
        })
        assignment.released = true
        const releasedTask = await this.native.getTask(project, task.id)
        if (releasedTask.status === 'in_progress' && staleSessionIds.has(releasedTask.ownerId)) {
          throw conflict(
            `retired preset member still owns in-progress task "${task.id}" after release; keeping it to avoid orphaning the task`,
            'PRESET_SYNC_CONFLICT',
          )
        }
      }
      assignments.push(assignment)
    }

    const latestNativeTasks = assignments.length === 0 ? nativeTasks : await this.native.listTasks(project)
    const latestNativeById = new Map(latestNativeTasks.map(task => [task.id, task]))
    const now = timestamp()
    const migrated = await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === projectId)
      if (target === undefined) throw notFound(`project "${projectId}" was not found`)
      if (target.teamId !== team.id) {
        throw conflict(`project "${projectId}" changed teams during preset synchronization`, 'PRESET_SYNC_CONFLICT')
      }
      if ((target.teamSnapshot?.version ?? 1) === version && staleMemberIds.size === 0) {
        return { skipped: true, removedMemberIds: [], assignments: [] }
      }
      for (const assignment of assignments) {
        const key = taskMetaKey(projectId, assignment.taskId)
        const meta = draft.taskMeta[key]
        const currentNative = latestNativeById.get(assignment.taskId)
        if (currentNative?.status === 'in_progress' && staleSessionIds.has(currentNative.ownerId)) {
          throw conflict(
            `retired preset member still owns in-progress task "${assignment.taskId}"; keeping it to avoid orphaning the task`,
            'PRESET_SYNC_CONFLICT',
          )
        }
        const metadataUnchanged = (meta?.assigneeMemberId ?? null) === assignment.originalAssigneeMemberId
        const ownershipChanged = (currentNative?.ownerId ?? null) !== assignment.originalOwnerId
        if (!metadataUnchanged || currentNative?.status === 'in_progress' && ownershipChanged) {
          assignment.skipped = true
          assignment.skipReason = 'assignment changed during preset synchronization'
          continue
        }
        const updated = meta ?? defaultTaskMeta(projectId, assignment.taskId, now)
        updated.assigneeMemberId = assignment.toMemberId
        if (assignment.released) updated.reviewStatus = 'none'
        updated.updatedAt = now
        draft.taskMeta[key] = updated
      }
      for (const task of latestNativeTasks) {
        const meta = draft.taskMeta[taskMetaKey(projectId, task.id)]
        const terminal = task.status === 'completed' || task.status === 'deleted'
        if (staleMemberIds.has(meta?.assigneeMemberId) || !terminal && staleSessionIds.has(task.ownerId)) {
          throw conflict(
            `retired preset member is still referenced by task "${task.id}"; keeping it to avoid losing task ownership`,
            'PRESET_SYNC_CONFLICT',
          )
        }
      }
      applyTeamPlan(target, team, plan, now)
      target.members = target.members.filter(member => !staleMemberIds.has(member.id))
      target.updatedAt = now
      return { skipped: false, removedMemberIds: [...staleMemberIds], assignments }
    })
    if (migrated.skipped) {
      return { projectId, teamId: team.id, version, status: 'unchanged' }
    }
    return {
      projectId,
      teamId: team.id,
      version,
      status: 'synced',
      ...plan.counts,
      removedMemberIds: migrated.removedMemberIds,
      assignments: migrated.assignments,
    }
  }

  async updateSettings(payload) {
    this.assertActive()
    const input = requireObject(payload, 'payload')
    for (const key of Object.keys(input)) {
      if (key !== 'expectedSettingsRevision' && key !== 'settings') {
        throw invalid(`unknown payload field "${key}"`)
      }
    }
    const expected = input.expectedSettingsRevision
    if (!Number.isSafeInteger(expected) || expected < 1) {
      throw invalid('expectedSettingsRevision must be a positive safe integer')
    }
    const patch = normalizeSettingsPatch(input.settings, 'settings')
    const settings = await this.store.mutate(draft => {
      if (draft.settings.revision !== expected) {
        throw conflict(
          `stale settings revision ${expected}; current revision is ${draft.settings.revision}`,
          'SETTINGS_REVISION_CONFLICT',
        )
      }
      draft.settings = applySettingsPatch(draft.settings, patch, timestamp())
      return structuredClone(draft.settings)
    })
    return { settings }
  }

  async getProject(projectId) {
    const { state, project } = await this.storedProject(projectId)
    if (project.members.some(member => member.teamSource === 'agency' || member.expertSource === EXPERT_SOURCE)) {
      await this.ensureExpertsImported()
    }
    const nativeTasks = await this.native.listTasks(project)
    return outputProject(
      project,
      nativeTasks,
      this.native.liveAgent(project) !== undefined,
      sessionId => this.ctx.agents.get(sessionId),
    )
  }

  async listProjects() {
    return (await this.listState()).projects
  }

  startAutoAdvance(intervalMs = 3000) {
    this.assertActive()
    if (!Number.isSafeInteger(intervalMs) || intervalMs < 1) {
      throw invalid('auto-advance intervalMs must be a positive safe integer')
    }
    if (this.autoAdvanceTimer !== null) return
    this.autoAdvanceTimer = setInterval(() => {
      void this.autoAdvanceTick().catch(error => {
        this.ctx.logger?.warn?.(`dsh-agent-team: auto-advance tick failed: ${String(error)}`)
      })
    }, intervalMs)
    this.autoAdvanceTimer.unref?.()
  }

  autoAdvanceTick() {
    if (this.disposed || this.autoAdvanceTicking) return Promise.resolve()
    this.autoAdvanceTicking = true
    const run = this.runAutoAdvanceTick().finally(() => {
      this.autoAdvanceTicking = false
      if (this.autoAdvanceInFlight === run) this.autoAdvanceInFlight = null
    })
    this.autoAdvanceInFlight = run
    return run
  }

  async runAutoAdvanceTick() {
    let state
    try {
      state = await this.store.read()
    } catch (error) {
      this.ctx.logger?.warn?.(`dsh-agent-team: auto-advance state read failed: ${String(error)}`)
      return
    }
    for (let project of state.projects) {
      if (this.disposed) return
      if (project.status !== 'active' || project.autoAdvance !== true) continue
      if (typeof project.teamId === 'string' && project.teamId !== '') {
        try {
          const synchronization = await this.syncPresetTeam(project.id)
          if (synchronization.status !== 'unchanged' && synchronization.status !== 'not-preset') {
            state = await this.store.read()
            project = state.projects.find(candidate => candidate.id === project.id)
            if (project === undefined) continue
          }
          const migration = await this.migrateGenericExecutor(project.id)
          if (migration.status === 'migrated') {
            state = await this.store.read()
            project = state.projects.find(candidate => candidate.id === project.id)
            if (project === undefined) continue
          }
        } catch (error) {
          this.ctx.logger?.warn?.(`dsh-agent-team: auto-advance generic executor migration failed for project "${project.id}": ${String(error)}`)
        }
      }
      if (this.disposed) return
      const lead = this.native.liveAgent(project)
      if (lead === undefined || lead.status !== 'idle') continue
      try {
        const nativeTasks = await this.native.listTasks(project)
        if (this.disposed) return
        await this.autoAdvanceProject(project, lead, nativeTasks, state)
      } catch (error) {
        this.ctx.logger?.warn?.(`dsh-agent-team: auto-advance project "${project.id}" failed: ${String(error)}`)
      }
    }
  }

  async autoAdvanceProject(project, lead, nativeTasks, state) {
    const blocked = []
    const exhaustedReviews = []
    const missingAcceptance = []
    for (const task of nativeTasks) {
      const meta = state.taskMeta[taskMetaKey(project.id, task.id)]
        ?? defaultTaskMeta(project.id, task.id)
      if (!Array.isArray(meta.acceptance) || meta.acceptance.length === 0) {
        missingAcceptance.push({ task, meta })
      }
      if (mergeTask(project, task, meta).status === 'blocked') blocked.push({ task, meta })
      if (meta.reviewStatus === 'pending' && autoAdvanceReviewCycles(meta) >= AUTO_ADVANCE_REVIEW_LIMIT) {
        exhaustedReviews.push({ task, meta })
      }
    }
    if (missingAcceptance.length > 0) {
      if (this.disposed || lead.status !== 'idle') return
      const signature = JSON.stringify(missingAcceptance
        .map(({ task }) => [task.id, task.subject])
        .sort((left, right) => left[0].localeCompare(right[0])))
      if (this.autoAdvanceAcceptanceReminders.get(project.id) !== signature) {
        const lines = missingAcceptance.map(({ task }) => `- ${task.id}：${task.subject}`)
        autoAdvanceFollowup(lead, `自动推进：检测到任务缺少验收标准，项目自动动作已暂停。请使用 team_update_task 为以下任务补齐 acceptance（至少 1 条可验证的验收标准）后再继续；已完成任务也应补录：\n${lines.join('\n')}`)
        this.autoAdvanceAcceptanceReminders.set(project.id, signature)
      }
      return
    }
    this.autoAdvanceAcceptanceReminders.delete(project.id)
    if (blocked.length > 0) {
      const signature = JSON.stringify(blocked.map(({ task }) => task.id).sort())
      if (this.autoAdvanceBlockedReminders.get(project.id) !== signature) {
        const lines = blocked.map(({ task, meta }) => {
          const reason = meta.feedback || meta.modelRoute?.reason || '依赖尚未完成或任务被标记为阻塞'
          return `- ${task.id}：${task.subject}。原因：${reason}`
        })
        autoAdvanceFollowup(lead, `自动推进：检测到阻塞任务，项目自动推进已暂停。请排查依赖、模型路由或验收门禁。不要自动改状态或绕过门禁：\n${lines.join('\n')}`)
        this.autoAdvanceBlockedReminders.set(project.id, signature)
      }
      return
    }
    this.autoAdvanceBlockedReminders.delete(project.id)
    if (exhaustedReviews.length > 0) {
      await this.disableAutoAdvanceForReviewLimit(project, lead, exhaustedReviews)
      return
    }

    const busySessionIds = new Set(
      nativeTasks
        .filter(task => task.status === 'in_progress'
          && typeof task.ownerId === 'string'
          && task.ownerId !== '')
        .map(task => task.ownerId),
    )

    for (const task of nativeTasks) {
      if (this.disposed || lead.status !== 'idle') return
      if (task.status !== 'pending' || !task.ready) continue
      const meta = state.taskMeta[taskMetaKey(project.id, task.id)]
        ?? defaultTaskMeta(project.id, task.id)
      if (meta.reviewStatus === 'blocked' || meta.modelRoute?.status === 'unavailable') continue
      const failureKey = JSON.stringify([project.id, task.id, task.revision])
      if (this.autoAdvanceDispatchFailures.has(failureKey)) continue

      const storedAssigneeId = typeof meta.assigneeMemberId === 'string' && meta.assigneeMemberId !== ''
        ? meta.assigneeMemberId
        : null
      let member = storedAssigneeId === null
        ? undefined
        : project.members.find(candidate => candidate.id === storedAssigneeId)
      if (storedAssigneeId === null) {
        member = project.members.find(candidate => !autoAdvanceLeadMember(project, candidate)
          && !autoAdvanceMemberBusy(candidate, busySessionIds))
        if (member === undefined) continue
      } else if (member !== undefined && autoAdvanceMemberBusy(member, busySessionIds)) {
        continue
      }

      try {
        const execution = await this.ctx.tools.execute({
          calls: [{
            type: 'tool-call',
            id: randomUUID(),
            name: 'team_dispatch_task',
            arguments: JSON.stringify({
              project_id: project.id,
              task_id: task.id,
              expected_revision: task.revision,
              assignee_member_id: storedAssigneeId ?? member.id,
            }),
          }],
          signal: new AbortController().signal,
          agent: lead,
        })
        const result = execution?.results?.[0]
        if (result === undefined) throw new Error('team_dispatch_task returned no result')
        if (result.isError) {
          const error = new Error(result.error?.message || 'team_dispatch_task failed')
          if (result.error?.info?.code !== undefined) error.code = result.error.info.code
          throw error
        }
        const dispatched = result.value
        this.autoAdvanceDispatchFailures.delete(failureKey)
        if (typeof dispatched?.childId === 'string' && dispatched.childId !== '') {
          busySessionIds.add(dispatched.childId)
          if (member !== undefined) member.sessionId = dispatched.childId
        }
      } catch (error) {
        this.autoAdvanceDispatchFailures.set(failureKey, error)
        this.ctx.logger?.warn?.(
          `dsh-agent-team: auto-advance dispatch failed for project "${project.id}" task "${task.id}" revision ${task.revision}: ${String(error)}`,
        )
        return
      }
    }

    if (this.disposed || lead.status !== 'idle') return
    const reviews = []
    const returns = []
    for (const task of nativeTasks) {
      const meta = state.taskMeta[taskMetaKey(project.id, task.id)]
        ?? defaultTaskMeta(project.id, task.id)
      if (meta.reviewStatus === 'pending') {
        const key = JSON.stringify([project.id, task.id, task.revision, meta.updatedAt ?? ''])
        if (!this.autoAdvanceReviewReminders.has(key)) reviews.push({ task, meta, key })
      }
      if (meta.reviewStatus === 'changes_requested') {
        const owner = typeof task.ownerId === 'string' && task.ownerId !== ''
          ? this.ctx.agents.get(task.ownerId)
          : undefined
        if (owner !== undefined && owner.id !== lead.id && owner.status === 'idle') {
          const key = JSON.stringify([project.id, task.id, meta.updatedAt ?? ''])
          if (!this.autoAdvanceReturnReminders.has(key)) returns.push({ task, meta, owner, key })
        }
      }
    }

    if (reviews.length > 0 && !this.disposed && lead.status === 'idle') {
      await this.store.mutate(draft => {
        for (const { task } of reviews) {
          const key = taskMetaKey(project.id, task.id)
          const meta = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
          meta.autoAdvanceReviewCycles = autoAdvanceReviewCycles(meta) + 1
          draft.taskMeta[key] = meta
        }
      })
      for (const { key } of reviews) this.autoAdvanceReviewReminders.add(key)
      const lines = reviews.map(({ task }) => {
        const args = `project_id="${project.id}", task_id="${task.id}", expected_revision=${task.revision}, decision="approve" 或 "return"`
        return `- ${task.id}：${task.subject}。调用 team_review_task（${args}）；退回时提供可执行的 feedback。`
      })
      autoAdvanceFollowup(lead, `自动推进：以下交付已提交，请逐项核对证据和验收标准后审核：\n${lines.join('\n')}`)
    }

    if (returns.length > 0 && !this.disposed && lead.status === 'idle') {
      const byOwner = new Map()
      for (const row of returns) {
        const rows = byOwner.get(row.owner) ?? []
        rows.push(row)
        byOwner.set(row.owner, rows)
      }
      for (const [owner, rows] of byOwner) {
        if (this.disposed || owner.status !== 'idle') continue
        const lines = rows.map(({ task, meta }) => {
          const criteriaIds = JSON.stringify((meta.acceptance ?? []).map(item => item.id))
          return `- ${task.id}：${task.subject}。请按以下 feedback 修改，然后调用 team_submit_task（project_id="${project.id}", task_id="${task.id}", expected_revision=${task.revision}, evidence="修改说明与验证结果", criteria_ids=${criteriaIds}）重新提交。\nFeedback: ${meta.feedback || '（负责人未填写文字反馈，请核对原验收标准。）'}`
        })
        autoAdvanceFollowup(owner, `自动推进：你的任务被负责人退回重做，请继续修改并重新提交：\n${lines.join('\n')}`)
        for (const { key } of rows) this.autoAdvanceReturnReminders.add(key)
      }
    }

    if (this.disposed || lead.status !== 'idle') return
    const collection = autoAdvanceTaskCollection(nativeTasks)
    let completion = this.autoAdvanceCompletions.get(project.id)
    if (completion === undefined || completion.collection !== collection) {
      completion = { collection, sent: false }
      this.autoAdvanceCompletions.set(project.id, completion)
    }
    const allCompleted = nativeTasks.length > 0 && nativeTasks.every(task => task.status === 'completed')
    if (!allCompleted) {
      completion.sent = false
    } else if (!completion.sent) {
      const summary = nativeTasks.map(task => `- ${task.id}：${task.subject}`).join('\n')
      autoAdvanceFollowup(lead, `自动推进：项目「${project.name}」（${project.id}）的 ${nativeTasks.length} 个原生任务已全部完成。请向用户给出最终完成总结，无需继续派发。\n${summary}`)
      completion.sent = true
    }

    if (nativeTasks.length === 0 && !this.disposed && lead.status === 'idle') {
      const now = this.autoAdvanceClock()
      let planning = this.autoAdvancePlanning.get(project.id)
      if (planning === undefined) {
        planning = { lastReminderAt: now, count: 0 }
        this.autoAdvancePlanning.set(project.id, planning)
      }
      if (planning.count < AUTO_ADVANCE_PLANNING_MAX_REMINDERS
        && now - planning.lastReminderAt >= AUTO_ADVANCE_PLANNING_INTERVAL_MS) {
        autoAdvanceFollowup(lead, `自动推进：项目「${project.name}」（${project.id}）当前没有任务。请先调用 team_list_model_routes，再调用 team_plan_tasks 创建带负责人、依赖、验收标准和写入范围的任务计划。`)
        planning.count += 1
        planning.lastReminderAt = now
      }
    }
  }

  async disableAutoAdvanceForReviewLimit(project, lead, exhaustedReviews) {
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      if (target === undefined) throw notFound(`project "${project.id}" was not found`)
      target.autoAdvance = false
      target.updatedAt = timestamp()
      return target
    })
    const lines = exhaustedReviews.map(({ task, meta }) => {
      const cycles = autoAdvanceReviewCycles(meta)
      return `- ${task.id}：${task.subject}（已自动提醒审核 ${cycles} 次）`
    })
    autoAdvanceFollowup(lead, `自动推进：以下任务已达到自动审核循环上限 ${AUTO_ADVANCE_REVIEW_LIMIT} 次，项目 autoAdvance 已持久化关闭。请人工处理后续审核：\n${lines.join('\n')}`)
  }

  workspaceRegistry() {
    const registry = this.ctx.get?.('workspaceRegistry')
    return registry !== null && typeof registry === 'object' ? registry : null
  }

  async listImportCandidates() {
    this.assertActive()
    const registry = this.workspaceRegistry()
    if (registry === null || typeof registry.list !== 'function') {
      return { workspaces: [], available: false }
    }
    let listed
    try {
      listed = await registry.list()
    } catch (error) {
      this.ctx.logger?.warn?.(`dsh-agent-team: failed to list workspaces: ${String(error)}`)
      return { workspaces: [], available: false }
    }
    if (!Array.isArray(listed)) return { workspaces: [], available: false }
    const state = await this.store.read()
    const projectIndex = await buildProjectIndex(state.projects, { canonicalizeLegacy: true })
    const workspaces = []
    for (const workspace of listed) {
      if (workspace === null || typeof workspace !== 'object' || typeof workspace.id !== 'string') continue
      const directory = typeof workspace.path === 'string' ? workspace.path : ''
      let status = 'ok'
      if (typeof workspace.status === 'function') {
        try {
          status = await workspace.status() === 'missing-dir' ? 'missing-dir' : 'ok'
        } catch {
          status = 'missing-dir'
        }
      }
      let directoryKey = canonicalPathKey(directory)
      if (status === 'ok' && directoryKey !== '') {
        try {
          directoryKey = canonicalPathKey(await realpath(directory))
        } catch {
          status = 'missing-dir'
        }
      }
      const existing = findExistingProject(projectIndex, {
        workspaceId: workspace.id,
        directory,
        directoryKey,
      })
      const row = {
        workspaceId: workspace.id,
        path: directory,
        title: workspace.title,
        sessionCount: Array.isArray(workspace.sessionIds) ? workspace.sessionIds.length : 0,
        updatedAt: workspace.updatedAt,
        status,
        importState: status === 'missing-dir' ? 'unavailable' : existing === undefined ? 'available' : 'imported',
      }
      if (existing !== undefined) row.existingProjectId = existing.id
      workspaces.push(row)
    }
    return { workspaces, available: true }
  }

  async inspectDirectory(payload = {}) {
    this.assertActive()
    const input = requireObject(payload)
    const directory = normalizeDirectory(input.directory)
    const canonicalPath = await canonicalizeDirectory(directory)
    let workspaceId
    const registry = this.workspaceRegistry()
    if (typeof registry?.resolveByPath === 'function') {
      try {
        const workspace = await registry.resolveByPath(canonicalPath)
        if (typeof workspace?.id === 'string' && workspace.id !== '') workspaceId = workspace.id
      } catch (error) {
        this.ctx.logger?.warn?.(`dsh-agent-team: failed to resolve workspace for ${canonicalPath}: ${String(error)}`)
      }
    }
    const state = await this.store.read()
    const projectIndex = await buildProjectIndex(state.projects, { canonicalizeLegacy: true })
    const existing = findExistingProject(projectIndex, {
      workspaceId,
      directory,
      directoryKey: canonicalPathKey(canonicalPath),
    })
    return {
      directory,
      canonicalPath,
      basename: basename(canonicalPath),
      ...(workspaceId === undefined ? {} : { workspaceId }),
      ...(existing === undefined ? {} : { existingProjectId: existing.id }),
      state: existing === undefined ? 'available' : 'imported',
    }
  }

  async prepareImportItem(value, index) {
    const item = requireObject(value, `items[${index}]`)
    const source = enumValue(item.source, `items[${index}].source`, ['workspace', 'local'])
    const name = optionalString(item.name, `items[${index}].name`, { max: 200 })
    const goal = optionalString(item.goal, `items[${index}].goal`, { max: 16_384 })
    const registry = this.workspaceRegistry()
    if (source === 'workspace') {
      const workspaceId = requireId(item.workspaceId, `items[${index}].workspaceId`)
      if (registry === null || typeof registry.get !== 'function') {
        throw new TeamPluginError('WORKSPACE_REGISTRY_UNAVAILABLE', 'the workspace registry is unavailable', 503)
      }
      const workspace = await registry.get(workspaceId)
      if (workspace === undefined || workspace === null) {
        throw notFound(`workspace "${workspaceId}" was not found`)
      }
      const inspected = await this.inspectDirectory({ directory: workspace.path })
      return { ...inspected, source, workspaceId, workspaceTitle: workspace.title, name, goal }
    }
    const inspected = await this.inspectDirectory({ directory: item.directory })
    let workspaceTitle
    if (inspected.workspaceId !== undefined && typeof registry?.get === 'function') {
      const workspace = await registry.get(inspected.workspaceId)
      workspaceTitle = workspace?.title
    }
    return {
      ...inspected,
      source: inspected.workspaceId === undefined ? 'local' : 'workspace',
      workspaceTitle,
      name,
      goal,
    }
  }

  async importProjects(payload) {
    this.assertActive()
    const input = requireObject(payload)
    if (!Array.isArray(input.items)) throw invalid('items must be an array')
    if (input.items.length > 50) throw invalid('items must contain at most 50 item(s)')
    const results = new Array(input.items.length)
    let createdCount = 0
    let existingCount = 0
    let failedCount = 0
    for (let index = 0; index < input.items.length; index += 1) {
      let prepared
      try {
        prepared = await this.prepareImportItem(input.items[index], index)
      } catch (error) {
        results[index] = failedImportResult(index, error)
        failedCount += 1
        continue
      }
      try {
        const result = await this.store.mutate(async draft => {
          const projectIndex = await buildProjectIndex(draft.projects, { canonicalizeLegacy: true })
          const existing = findExistingProject(projectIndex, prepared)
          if (existing !== undefined) return { index, status: 'existing', existingProjectId: existing.id }
          const name = prepared.name || prepared.workspaceTitle || prepared.basename
          const goal = prepared.goal || `推进「${name}」的现有项目`
          const now = timestamp()
          const project = createProjectShell({
            name,
            goal,
            directory: prepared.directory,
            directoryKey: canonicalPathKey(prepared.canonicalPath),
            importSource: prepared.source === 'workspace'
              ? { kind: 'workspace', workspaceId: prepared.workspaceId, importedAt: now }
              : { kind: 'local', importedAt: now },
            now,
          })
          draft.projects.push(project)
          return {
            index,
            status: 'created',
            project: outputProject(project, [], false, sessionId => this.ctx.agents.get(sessionId)),
          }
        })
        results[index] = result
        if (result.status === 'created') createdCount += 1
        else existingCount += 1
      } catch (error) {
        results[index] = failedImportResult(index, error)
        failedCount += 1
      }
    }
    return { results, createdCount, existingCount, failedCount }
  }

  listModelRoutes(lead) {
    this.assertActive()
    return this.modelRouter.listModelRoutes(lead)
  }

  async createProject(payload, caller) {
    const input = requireObject(payload)
    const name = requireString(input.name, 'name', { max: 200 })
    const goal = requireString(input.goal, 'goal', { max: 16_384 })
    const directory = normalizeDirectory(input.directory)
    const canonicalPath = await canonicalizeDirectory(directory)
    const teamId = input.teamId === undefined || input.teamId === null || input.teamId === ''
      ? undefined
      : requireId(input.teamId, 'teamId')
    const preparedTeam = teamId === undefined ? null : await this.prepareTeamDefinition(teamId)
    const preparedState = preparedTeam === null ? null : await this.store.read()
    const leadName = input.leadName === undefined || input.leadName === null || input.leadName === ''
      ? preparedTeam === null ? 'lead' : suggestedLeadName(preparedTeam, preparedState)
      : requireString(input.leadName, 'leadName', { max: 100 })
    const leadSessionId = caller === undefined ? null : this.ctx.subagents.rootOf(caller).id
    const now = timestamp()
    const project = createProjectShell({
      name,
      goal,
      directory,
      directoryKey: canonicalPathKey(canonicalPath),
      importSource: { kind: 'manual', importedAt: now },
      leadName,
      leadSessionId,
      now,
    })
    const result = await this.store.mutate(state => {
      if (leadSessionId !== null
        && state.projects.some(candidate => candidate.lead.sessionId === leadSessionId)) {
        throw conflict(`lead session "${leadSessionId}" already owns a project; create an unbound project and start a separate lead session`, 'LEAD_ALREADY_ASSIGNED')
      }
      let application
      if (teamId !== undefined) application = this.applyTeamToDraft(state, project, teamId, now)
      state.projects.push(project)
      return { project: structuredClone(project), application }
    })
    return {
      project: await this.getProject(result.project.id),
      ...(result.application === undefined ? {} : {
        ...result.application.plan.counts,
        items: result.application.plan.items,
      }),
    }
  }

  async updateProject(payload, caller) {
    const input = requireObject(payload)
    const { state, project } = await this.storedProject(input.projectId)
    if (caller !== undefined) this.requireLeadCaller(project, caller)
    const changes = {}
    if (input.name !== undefined) changes.name = requireString(input.name, 'name', { max: 200 })
    if (input.goal !== undefined) changes.goal = requireString(input.goal, 'goal', { max: 16_384 })
    if (input.directory !== undefined) {
      changes.directory = normalizeDirectory(input.directory)
      changes.directoryKey = canonicalPathKey(await canonicalizeDirectory(changes.directory))
    }
    if (input.status !== undefined) changes.status = enumValue(input.status, 'status', PROJECT_STATUSES)
    if (input.autoAdvance !== undefined) {
      if (typeof input.autoAdvance !== 'boolean') throw invalid('autoAdvance must be a boolean')
      changes.autoAdvance = input.autoAdvance
    }
    if (input.leadName !== undefined) {
      changes.leadName = requireString(input.leadName, 'leadName', { max: 100 })
    }
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      Object.assign(target, {
        ...(changes.name === undefined ? {} : { name: changes.name }),
        ...(changes.goal === undefined ? {} : { goal: changes.goal }),
        ...(changes.directory === undefined ? {} : { directory: changes.directory }),
        ...(changes.directoryKey === undefined ? {} : { directoryKey: changes.directoryKey }),
        ...(changes.status === undefined ? {} : { status: changes.status }),
        ...(changes.autoAdvance === undefined ? {} : { autoAdvance: changes.autoAdvance }),
      })
      if (changes.leadName !== undefined) {
        target.lead.name = changes.leadName
        const leadMember = target.members.find(member => member.id === target.lead.memberId)
        if (leadMember !== undefined) leadMember.name = changes.leadName
      }
      target.updatedAt = timestamp()
      return target
    })
    void state
    return { project: await this.getProject(project.id) }
  }

  async addMember(payload, caller) {
    const input = requireObject(payload)
    let { state, project } = await this.storedProject(input.projectId)
    if (caller !== undefined) this.requireLeadCaller(project, caller)
    const reference = expertReferenceOf(input)
    const customExpertId = optionalString(input.customExpertId, 'customExpertId', { max: 200 })
    if (reference === null && customExpertId === '') {
      const name = requireString(input.name, 'name', { max: 100 })
      const role = optionalString(input.role, 'role', { max: 200 })
      const skills = normalizeSkills(input.skills)
      const persona = input.persona === undefined || input.persona === null
        ? ''
        : requireString(input.persona, 'persona', { max: 32_768 })
      const member = {
        id: randomUUID(),
        name,
        role,
        skills,
        sessionId: null,
        ...(persona === '' ? {} : { personaSnapshot: persona }),
      }
      await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        target.members.push(member)
        target.updatedAt = timestamp()
        return member
      })
      return { project: await this.getProject(project.id), member }
    }

    if (customExpertId !== '') {
      if (reference !== null) throw invalid('customExpertId cannot be combined with expertSlug')
      const expert = state.customExperts.find(candidate => candidate.id === customExpertId)
      if (expert === undefined) {
        throw new TeamPluginError('CUSTOM_EXPERT_NOT_FOUND', `custom expert "${customExpertId}" was not found`, 404)
      }
      if (expert.enabled === false) throw conflict(`custom expert "${expert.name}" is disabled`, 'CUSTOM_EXPERT_DISABLED')
      const existing = project.members.find(member => projectMemberIdentity(member) === `custom:${customExpertId}`)
      if (existing !== undefined) return { project: await this.getProject(project.id), member: existing }
      const member = customExpertMember(expert)
      const saved = await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        const duplicate = target.members.find(candidate => projectMemberIdentity(candidate) === `custom:${customExpertId}`)
        if (duplicate !== undefined) return duplicate
        target.members.push(member)
        target.updatedAt = timestamp()
        return member
      })
      return { project: await this.getProject(project.id), member: saved }
    }

    const customBySlug = state.customExperts.find(expert => expert.slug === reference.slug
      && (reference.division === '' || expert.division === reference.division))
    if (customBySlug !== undefined) {
      if (customBySlug.enabled === false) throw conflict(`custom expert "${customBySlug.name}" is disabled`, 'CUSTOM_EXPERT_DISABLED')
      const existing = project.members.find(member => projectMemberIdentity(member) === `custom:${customBySlug.id}`)
      if (existing !== undefined) return { project: await this.getProject(project.id), member: existing }
      const member = customExpertMember(customBySlug)
      const saved = await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        const duplicate = target.members.find(candidate => projectMemberIdentity(candidate) === `custom:${customBySlug.id}`)
        if (duplicate !== undefined) return duplicate
        target.members.push(member)
        target.updatedAt = timestamp()
        return member
      })
      return { project: await this.getProject(project.id), member: saved }
    }

    const existing = project.members.find(member => member.expertSlug === reference.slug
      && (reference.division === '' || member.expertDivision === reference.division))
    if (existing !== undefined) return { project: await this.getProject(project.id), member: existing }
    await this.ensureExpertsImported()
    state = await this.store.read()
    const expert = state.experts.find(candidate => candidate.slug === reference.slug
      && (reference.division === '' || candidate.division === reference.division))
    if (expert === undefined) {
      throw new TeamPluginError('EXPERT_NOT_FOUND', `expert "${reference.slug}" was not found in the imported library`, 404)
    }
    if (expert.conflict) {
      throw conflict(`expert "${expert.slug}" has an Agency name conflict and cannot be added`, 'EXPERT_CONFLICT')
    }
    const member = {
      id: randomUUID(),
      name: expert.name,
      role: expert.divisionZh || '专家',
      skills: [expert.divisionZh || expert.division].filter(Boolean),
      sessionId: null,
      expertSlug: expert.slug,
      expertSource: EXPERT_SOURCE,
      expertEmoji: expert.emoji,
      expertDivision: expert.division,
      expertDivisionZh: expert.divisionZh,
      expertDescription: expert.description,
      identityKey: `agency:${expert.division}:${expert.slug}`,
      teamSource: 'agency',
    }
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      target.members.push(member)
      target.updatedAt = timestamp()
      return member
    })
    return { project: await this.getProject(project.id), member }
  }

  resolveMember(project, value, { allowLead = true } = {}) {
    if (value === undefined || value === null || value === '') return null
    const reference = requireString(value, 'assignee', { max: 200 })
    const member = project.members.find(candidate =>
      candidate.id === reference || candidate.name === reference || candidate.sessionId === reference)
    if (member === undefined) throw notFound(`member "${reference}" was not found in project "${project.id}"`)
    if (!allowLead && member.id === project.lead.memberId) throw invalid('the lead cannot be assigned as a task executor')
    return member
  }

  requireLeadCaller(project, caller) {
    if (caller === undefined) return this.native.requireLiveLead(project)
    let root
    try {
      root = this.ctx.subagents.rootOf(caller)
    } catch (error) {
      throw forbidden('the caller has no live subagent tree root')
    }
    if (root !== caller || root.id !== project.lead.sessionId) {
      throw forbidden('only this project lead may perform this action')
    }
    return root
  }

  requireTeamCaller(project, caller) {
    if (caller === undefined) return this.native.requireLiveLead(project)
    let root
    try {
      root = this.ctx.subagents.rootOf(caller)
    } catch (error) {
      throw forbidden('the caller has no live subagent tree root')
    }
    if (root.id !== project.lead.sessionId) throw forbidden('the caller does not belong to this project team')
    return caller
  }

  async createTask(payload, caller, signal) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, () => this.createTaskLocked(input, caller, signal))
  }

  async createTaskLocked(input, caller, signal) {
    const { project } = await this.storedProject(input.projectId)
    const lead = this.requireLeadCaller(project, caller)
    const actor = lead
    const title = requireString(input.title, 'title', { max: 200 })
    const description = optionalString(input.description, 'description') || title
    const taskType = normalizeTaskType(optionalString(input.taskType, 'taskType', { max: 20 }), title, description)
    const modelRequest = modelRequestOf(input)
    const modelRoute = this.modelRouter.resolveTaskRoute({
      lead,
      title,
      description,
      taskType,
      modelProvider: modelRequest.provider ?? undefined,
      model: modelRequest.model ?? undefined,
    })
    const priority = enumValue(input.priority, 'priority', TASK_PRIORITIES, 'medium')
    const dependsOn = stringArray(input.dependsOn, 'dependsOn', { maxItems: 200, maxItem: 200 })
    const acceptance = normalizeAcceptance(input.acceptance)
    const writeScopes = normalizeWriteScopes(input.writeScopes)
    const member = this.resolveMember(project, input.assigneeMemberId)
    for (const dependency of dependsOn) await this.native.getTask(project, dependency)
    const task = await this.ctx.agentTeams.createTask(actor, {
      subject: title,
      description,
      blockedBy: dependsOn,
      writeScopes,
    }, signal)
    const now = timestamp()
    const meta = {
      ...defaultTaskMeta(project.id, task.id, now),
      priority,
      assigneeMemberId: member?.id ?? null,
      acceptance,
    }
    applyModelRoute(meta, { taskType, modelRoute, modelRequest }, now)
    await this.store.mutate(draft => {
      draft.taskMeta[taskMetaKey(project.id, task.id)] = meta
      const target = draft.projects.find(candidate => candidate.id === project.id)
      if (!target.taskIds.includes(task.id)) target.taskIds.push(task.id)
      target.updatedAt = now
    })
    return { task: mergeTask(project, task, meta), projectId: project.id }
  }

  async planTasks(payload, caller, signal) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, () => this.planTasksLocked(input, caller, signal))
  }

  async planTasksLocked(input, caller, signal) {
    const { project } = await this.storedProject(input.projectId)
    const lead = this.requireLeadCaller(project, caller)
    if (!Array.isArray(input.tasks) || input.tasks.length === 0) throw invalid('tasks must be a non-empty array')
    if (input.tasks.length > 100) throw invalid('tasks must contain at most 100 item(s)')
    const items = input.tasks.map((value, index) => {
      const item = requireObject(value, `tasks[${index}]`)
      const key = requireString(item.key, `tasks[${index}].key`, { max: 64 })
      if (!/^[A-Za-z0-9_-]+$/.test(key)) throw invalid(`tasks[${index}].key may contain only letters, digits, "_" and "-"`)
      const title = requireString(item.title, `tasks[${index}].title`, { max: 200 })
      const description = optionalString(item.description, `tasks[${index}].description`) || title
      const taskType = normalizeTaskType(optionalString(item.taskType, `tasks[${index}].taskType`, { max: 20 }), title, description)
      const modelRequest = modelRequestOf(item)
      const modelRoute = this.modelRouter.resolveTaskRoute({
        lead,
        title,
        description,
        taskType,
        modelProvider: modelRequest.provider ?? undefined,
        model: modelRequest.model ?? undefined,
      })
      const dependsOnKeys = stringArray(item.dependsOnKeys, `tasks[${index}].dependsOnKeys`, { maxItems: 100, maxItem: 64 })
      const acceptance = normalizeAcceptance(item.acceptance)
      if (acceptance.length === 0) {
        throw invalid(`tasks[${index}].acceptance must contain at least one criterion`)
      }
      return {
        key,
        title,
        description,
        priority: enumValue(item.priority, `tasks[${index}].priority`, TASK_PRIORITIES, 'medium'),
        member: this.resolveMember(project, item.assignee),
        dependsOnKeys,
        acceptance,
        writeScopes: normalizeWriteScopes(item.writeScopes),
        taskType,
        modelRequest,
        modelRoute,
      }
    })
    const ordered = topologicalPlan(items)
    const keyToTaskId = {}
    const created = []
    const createdNative = []
    try {
      for (const item of ordered) {
        const task = await this.ctx.agentTeams.createTask(lead, {
          subject: item.title,
          description: item.description,
          blockedBy: item.dependsOnKeys.map(key => keyToTaskId[key]),
          writeScopes: item.writeScopes,
        }, signal)
        keyToTaskId[item.key] = task.id
        createdNative.push(task)
        const now = timestamp()
        const meta = {
          ...defaultTaskMeta(project.id, task.id, now),
          priority: item.priority,
          assigneeMemberId: item.member?.id ?? null,
          acceptance: item.acceptance,
        }
        applyModelRoute(meta, { taskType: item.taskType, modelRoute: item.modelRoute, modelRequest: item.modelRequest }, now)
        await this.store.mutate(draft => {
          draft.taskMeta[taskMetaKey(project.id, task.id)] = meta
          const target = draft.projects.find(candidate => candidate.id === project.id)
          if (!target.taskIds.includes(task.id)) target.taskIds.push(task.id)
          target.updatedAt = now
        })
        created.push({
          key: item.key,
          taskId: task.id,
          title: item.title,
          revision: task.revision,
          ready: task.ready,
          taskType: item.taskType,
          modelRoute: item.modelRoute,
        })
      }
    } catch (error) {
      const rolledBack = createdNative.splice(0).reverse()
      for (const task of rolledBack) {
        try {
          await this.ctx.agentTeams.updateTask(lead, {
            taskId: task.id,
            expectedRevision: task.revision,
            action: 'delete',
          }, signal)
        } catch {
          // Best-effort rollback; the original planning error remains authoritative.
        }
      }
      await this.store.mutate(draft => {
        for (const task of rolledBack) {
          delete draft.taskMeta[taskMetaKey(project.id, task.id)]
          const target = draft.projects.find(candidate => candidate.id === project.id)
          target.taskIds = target.taskIds.filter(id => id !== task.id)
        }
      }).catch(() => {})
      throw error
    }
    return { projectId: project.id, tasks: created, keyToTaskId }
  }

  async updateTask(payload, caller, signal) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, () => this.updateTaskLocked(input, caller, signal))
  }

  async updateTaskLocked(input, caller, signal) {
    const { state, project } = await this.storedProject(input.projectId)
    const lead = this.native.requireLiveLead(project)
    const actor = this.requireTeamCaller(project, caller)
    let task = await this.native.getTask(project, input.taskId)
    if (actor.id !== lead.id && task.ownerId !== actor.id) {
      throw forbidden('only the project lead or current task owner may update this task')
    }
    const expected = expectedRevisionOf(input)
    assertRevision(task, expected)
    const key = taskMetaKey(project.id, task.id)
    const currentMeta = state.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
    const routingFieldsProvided = input.taskType !== undefined
      || input.modelProvider !== undefined
      || input.model !== undefined

    const actions = []
    if (input.action !== undefined) {
      const action = enumValue(input.action, 'action', NATIVE_TASK_ACTIONS)
      if (action === 'edit') {
        if (input.title === undefined && input.description === undefined && input.writeScopes === undefined
          && input.acceptance === undefined && !routingFieldsProvided) {
          throw invalid('edit requires title, description, writeScopes, acceptance, taskType, modelProvider, or model')
        }
        const fields = {
          ...(input.title === undefined ? {} : { subject: requireString(input.title, 'title', { max: 200 }) }),
          ...(input.description === undefined ? {} : { description: optionalString(input.description, 'description') || task.subject }),
          ...(input.writeScopes === undefined ? {} : { writeScopes: normalizeWriteScopes(input.writeScopes) }),
        }
        if (Object.keys(fields).length > 0) actions.push({ action, fields })
      } else if (action === 'set_dependencies') {
        actions.push({ action, fields: { blockedBy: stringArray(input.dependsOn, 'dependsOn', { maxItems: 200, maxItem: 200 }) } })
      } else if (action === 'reassign') {
        let owner = input.assigneeSessionId ?? input.owner
        if (owner === undefined && input.assigneeMemberId !== undefined) {
          owner = this.resolveMember(project, input.assigneeMemberId)?.sessionId ?? undefined
        }
        actions.push({ action, fields: owner === null || owner === '' ? {} : { owner: requireId(owner, 'owner') } })
      } else {
        actions.push({ action, fields: {} })
      }
    } else {
      if (input.title !== undefined || input.description !== undefined || input.writeScopes !== undefined) {
        actions.push({ action: 'edit', fields: {
          ...(input.title === undefined ? {} : { subject: requireString(input.title, 'title', { max: 200 }) }),
          ...(input.description === undefined ? {} : { description: optionalString(input.description, 'description') || input.title || task.subject }),
          ...(input.writeScopes === undefined ? {} : { writeScopes: normalizeWriteScopes(input.writeScopes) }),
        } })
      }
      if (input.dependsOn !== undefined) {
        actions.push({ action: 'set_dependencies', fields: { blockedBy: stringArray(input.dependsOn, 'dependsOn', { maxItems: 200, maxItem: 200 }) } })
      }
      if (input.assigneeSessionId !== undefined) {
        actions.push({ action: 'reassign', fields: input.assigneeSessionId === null || input.assigneeSessionId === ''
          ? {}
          : { owner: requireId(input.assigneeSessionId, 'assigneeSessionId') } })
      }
      if (input.status !== undefined) {
        const status = enumValue(input.status, 'status', ['backlog', 'ready', 'in_progress', 'blocked'])
        if (status === 'in_progress' && task.status === 'pending') {
          const member = this.resolveMember(project, input.assigneeMemberId)
          if (member?.sessionId !== null && member?.sessionId !== undefined) {
            actions.push({ action: 'reassign', fields: { owner: member.sessionId } })
          } else {
            actions.push({ action: 'claim', fields: {} })
          }
        } else if ((status === 'ready' || status === 'backlog') && task.status === 'in_progress') {
          actions.push({ action: 'release', fields: {} })
        } else if (status === 'blocked') {
          // Blocked is plugin-owned review metadata; the native task stays pending.
        } else if (status !== 'in_progress' && task.status === 'pending') {
          // Already pending/ready; no native transition is required.
        } else if (status !== 'in_progress') {
          throw conflict(`cannot change native task status "${task.status}" to "${status}"`)
        }
      }
    }

    const edit = actions.find(operation => operation.action === 'edit')
    const nextTitle = edit?.fields.subject ?? task.subject
    const nextDescription = edit?.fields.description ?? task.description
    const routeAffected = input.action !== 'delete' && (routingFieldsProvided
      || input.title !== undefined
      || input.description !== undefined)
    let routeInfo
    if (routeAffected) {
      const taskType = routingFieldsProvided
        ? normalizeTaskType(optionalString(input.taskType, 'taskType', { max: 20 }), nextTitle, nextDescription)
        : currentMeta.taskType ?? normalizeTaskType(undefined, nextTitle, nextDescription)
      const modelRequest = routingFieldsProvided ? modelRequestOf(input) : currentMeta.modelRequest
      const modelRoute = this.modelRouter.resolveTaskRoute({
        lead,
        title: nextTitle,
        description: nextDescription,
        taskType,
        modelProvider: modelRequest?.provider ?? undefined,
        model: modelRequest?.model ?? undefined,
      })
      routeInfo = {
        taskType,
        modelRoute,
        ...(routingFieldsProvided ? { modelRequest } : {}),
      }
    }

    const metaPatch = {}
    if (input.priority !== undefined) {
      metaPatch.priority = enumValue(input.priority, 'priority', TASK_PRIORITIES)
    }
    if (input.acceptance !== undefined) {
      metaPatch.acceptance = normalizeAcceptance(input.acceptance)
    }
    if (input.assigneeMemberId !== undefined) {
      metaPatch.assigneeMemberId = input.assigneeMemberId === null || input.assigneeMemberId === ''
        ? null
        : this.resolveMember(project, input.assigneeMemberId)?.id ?? null
    }
    if (input.feedback !== undefined) {
      metaPatch.feedback = optionalString(input.feedback, 'feedback')
    }

    for (const operation of actions) {
      task = await this.ctx.agentTeams.updateTask(actor, {
        taskId: task.id,
        expectedRevision: task.revision,
        action: operation.action,
        ...operation.fields,
      }, signal)
    }

    if (task.status === 'deleted') {
      await this.store.mutate(draft => {
        delete draft.taskMeta[taskMetaKey(project.id, task.id)]
        const target = draft.projects.find(candidate => candidate.id === project.id)
        target.taskIds = target.taskIds.filter(id => id !== task.id)
        target.updatedAt = timestamp()
      })
      return { projectId: project.id, taskId: task.id, deleted: true }
    }

    const hasMetaChanges = Object.keys(metaPatch).length > 0
      || routeAffected
      || input.status === 'blocked'
      || (input.status === 'ready' || input.status === 'backlog')
    if (!hasMetaChanges && actions.length === 0) {
      const meta = state.taskMeta[taskMetaKey(project.id, task.id)] ?? defaultTaskMeta(project.id, task.id)
      return { task: mergeTask(project, task, meta), projectId: project.id }
    }

    const now = timestamp()
    const meta = await this.store.mutate(draft => {
      const key = taskMetaKey(project.id, task.id)
      const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
      Object.assign(target, metaPatch)
      if (input.status === 'blocked') target.reviewStatus = 'blocked'
      if ((input.status === 'ready' || input.status === 'backlog') && target.reviewStatus === 'blocked'
        && target.modelRoute?.status !== 'unavailable') {
        target.reviewStatus = 'none'
      }
      if (routeInfo !== undefined) {
        applyModelRoute(target, routeInfo, now, { clearBlocked: input.status !== 'blocked' })
      }
      appendActivity(target, actor.id, 'updated', 'Task details updated', now)
      target.updatedAt = now
      draft.taskMeta[key] = target
      const targetProject = draft.projects.find(candidate => candidate.id === project.id)
      targetProject.updatedAt = now
      return target
    })
    return { task: mergeTask(project, task, meta), projectId: project.id }
  }

  async ensureProjectWorkspace(project) {
    const registry = this.ctx.get?.('workspaceRegistry')
    if (registry === undefined || registry === null
      || typeof registry.resolveByPath !== 'function'
      || typeof registry.create !== 'function') {
      throw workspaceSessionUnavailable('workspaceRegistry')
    }

    const workspaceId = project.importSource?.workspaceId
    let workspace
    if (typeof workspaceId === 'string' && workspaceId !== '') {
      if (typeof registry.get !== 'function') throw workspaceSessionUnavailable('workspaceRegistry.get')
      workspace = registry.get(workspaceId)
    }
    if (workspace === undefined || workspace === null) {
      try {
        workspace = await registry.resolveByPath(project.directory)
      } catch {
        workspace = undefined
      }
    }
    if (workspace === undefined || workspace === null) {
      workspace = await registry.create(project.directory, project.name)
    }
    if (workspace === undefined || workspace === null
      || typeof workspace.id !== 'string' || workspace.id === ''
      || typeof workspace.attachSession !== 'function') {
      throw workspaceSessionUnavailable('workspaceRegistry workspace')
    }

    const now = timestamp()
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      if (target === undefined) throw notFound(`project "${project.id}" was not found`)
      const current = target.importSource ?? {}
      target.importSource = {
        ...current,
        kind: 'workspace',
        workspaceId: workspace.id,
        importedAt: current.importedAt ?? project.importSource?.importedAt ?? now,
      }
      target.updatedAt = now
      return target.importSource
    })
    return workspace
  }

  async persistLeadWorkspaceSession(project, workspace, sessionId) {
    const now = timestamp()
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      if (target === undefined) throw notFound(`project "${project.id}" was not found`)
      const current = target.importSource ?? {}
      target.importSource = {
        ...current,
        kind: 'workspace',
        workspaceId: workspace.id,
        importedAt: current.importedAt ?? project.importSource?.importedAt ?? now,
      }
      target.lead.sessionId = sessionId
      target.lead.live = this.ctx.agents.get(sessionId) !== undefined
      const leadMember = target.members.find(member => member.id === target.lead.memberId)
      if (leadMember !== undefined) leadMember.sessionId = sessionId
      target.updatedAt = now
      return target
    })
  }

  async createLeadSession(project, workspace, selection, setup) {
    const sessionController = this.ctx.get?.('sessionController')
    if (typeof sessionController?.create === 'function') {
      const created = await sessionController.create({ workspaceId: workspace.id })
      const sessionId = created?.sessionId
      if (typeof sessionId !== 'string' || sessionId === '') {
        throw workspaceSessionUnavailable('sessionController.create session id')
      }
      await this.persistLeadWorkspaceSession(project, workspace, sessionId)

      if (typeof sessionController.resolveAgent === 'function') {
        const resolved = await sessionController.resolveAgent(sessionId)
        if (resolved?.agent !== undefined && resolved.agent !== null) {
          if (resolved.agent.id !== sessionId) throw workspaceSessionUnavailable('sessionController.resolveAgent agent')
          return { agent: resolved.agent }
        }
        const reason = typeof resolved?.error?.message === 'string' ? `: ${resolved.error.message}` : ''
        throw new TeamPluginError(
          'WORKSPACE_SESSION_UNAVAILABLE',
          `cannot resolve lead session "${sessionId}"${reason}`,
          503,
          { cause: resolved?.error },
        )
      }

      const live = this.ctx.agents.get(sessionId)
      if (live !== undefined) return { agent: live }
      const ownedHandle = await this.ctx.agents.resume({
        resumeSessionId: sessionId,
        agentOptions: selection,
        setup,
      })
      return { agent: ownedHandle.agent, ownedHandle }
    }

    if (typeof this.ctx.agents?.create !== 'function') throw workspaceSessionUnavailable('agents.create')
    const ownedHandle = await this.ctx.agents.create({
      sessionId: randomUUID(),
      meta: { cwd: workspace.path },
      agentOptions: selection,
      setup,
    })
    try {
      await workspace.attachSession(ownedHandle.agent.id)
    } catch (error) {
      await ownedHandle.dispose().catch(() => {})
      throw error
    }
    return { agent: ownedHandle.agent, ownedHandle }
  }

  registerLeadPrompt(agent, project) {
    const key = `${agent.id}:${project.id}`
    if (this.promptDisposers.has(key)) return
    const dispose = agent.ctx.systemPrompt.section({
      name: `dsh-agent-team:lead:${project.id}`,
      order: agent.ctx.systemPrompt.getSectionOrder('TEAM_POLICY'),
      text: leadSystemPrompt(project),
    })
    this.promptDisposers.set(key, dispose)
  }

  startLead(projectId) {
    this.assertActive()
    const pending = this.leadStarts.get(projectId)
    if (pending !== undefined) return pending
    const run = this.startLeadInternal(projectId).finally(() => {
      if (this.leadStarts.get(projectId) === run) this.leadStarts.delete(projectId)
    })
    this.leadStarts.set(projectId, run)
    return run
  }

  async startLeadInternal(projectId) {
    const { project } = await this.storedProject(projectId)
    let agent = this.native.liveAgent(project)
    let ownedHandle
    let shouldFollowup = false
    const workspace = await this.ensureProjectWorkspace(project)
    const archivedSessionIds = this.ctx.get?.('workspaceRegistry')?.archivedSessionIds
    const isArchivedSession = sessionId => Array.isArray(archivedSessionIds)
      && typeof sessionId === 'string'
      && archivedSessionIds.includes(sessionId)
    const archivedLeadSession = isArchivedSession(project.lead.sessionId)
    const archivedLiveAgent = agent !== undefined && isArchivedSession(agent.id)
    let resumeSessionId

    if (archivedLeadSession || archivedLiveAgent) {
      const owned = this.leadHandles.get(project.id)
      if (owned !== undefined && isArchivedSession(owned.sessionId)) {
        try {
          await owned.handle.dispose()
        } catch {
          // Archived handles are best-effort; a fresh lead must still be created.
        }
        this.leadHandles.delete(project.id)
      }
      agent = undefined
      resumeSessionId = undefined
    }

    if (agent !== undefined) {
      if (sameWorkspaceCwd(agent.session?.header?.cwd, workspace.path)) {
        const attached = Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(agent.id)
        if (!attached) await workspace.attachSession(agent.id)
        this.registerLeadPrompt(agent, project)
      } else {
        agent = undefined
      }
    } else if (!archivedLeadSession && !archivedLiveAgent
      && typeof project.lead.sessionId === 'string' && project.lead.sessionId !== '') {
      let cwd
      try {
        const data = await this.ctx.sessionData.open(project.lead.sessionId, { mode: 'read' })
        cwd = data?.header?.cwd
      } catch {
        cwd = undefined
      }
      if (sameWorkspaceCwd(cwd, workspace.path)) {
        resumeSessionId = project.lead.sessionId
        await workspace.attachSession(resumeSessionId)
      }
    }

    if (agent === undefined) {
      const selection = this.ctx.agentDefaultModel.currentSelection()
      if (selection === undefined || selection === null) throw conflict('no default model is selected', 'MODEL_NOT_SELECTED')
      const setup = (agentCtx, createdAgent) => {
        this.registerLeadPrompt(createdAgent, project)
      }
      if (resumeSessionId !== undefined) {
        ownedHandle = await this.ctx.agents.resume({
          resumeSessionId,
          agentOptions: selection,
          setup,
        })
        agent = ownedHandle.agent
      } else {
        const created = await this.createLeadSession(project, workspace, selection, setup)
        agent = created.agent
        ownedHandle = created.ownedHandle
        if (ownedHandle === undefined) this.registerLeadPrompt(agent, project)
      }
      shouldFollowup = true
    }

    let wasEnabled = false
    try {
      wasEnabled = this.ctx.agentTeams.isEnabled(agent)
      await this.ctx.agentTeams.setEnabled(agent, true)
      await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        target.lead.sessionId = agent.id
        target.lead.live = true
        const leadMember = target.members.find(member => member.id === target.lead.memberId)
        if (leadMember !== undefined) leadMember.sessionId = agent.id
        target.updatedAt = timestamp()
      })
      if (ownedHandle !== undefined) this.leadHandles.set(project.id, { sessionId: agent.id, handle: ownedHandle })
      if (shouldFollowup || !wasEnabled) {
        agent.followup({
          id: randomUUID(),
          role: 'user',
          source: { kind: 'user' },
          content: [{ type: 'text', text: initialLeadInstruction(project) }],
        })
      }
      await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        if (target.autoAdvance === undefined) {
          target.autoAdvance = true
          target.updatedAt = timestamp()
        }
        return target
      })
    } catch (error) {
      if (ownedHandle !== undefined) {
        await ownedHandle.dispose().catch(() => {})
        this.leadHandles.delete(project.id)
      }
      throw error
    }
    const output = await this.getProject(project.id)
    return { project: output, lead: output.lead, started: shouldFollowup || !wasEnabled }
  }

  async expertPersonaFor(member, state) {
    const customExpert = member.customExpertId === undefined
      ? state.customExperts.find(candidate => candidate.slug === member.expertSlug)
      : state.customExperts.find(candidate => candidate.id === member.customExpertId)
    if (member.customExpertId !== undefined || member.expertSource === 'custom'
      || member.teamSource === 'custom' || customExpert !== undefined) {
      const prompt = typeof member.personaSnapshot === 'string' && member.personaSnapshot.trim() !== ''
        ? member.personaSnapshot.trim()
        : customExpert?.persona?.trim() || ''
      if (prompt !== '') return { prompt, source: 'custom' }
      return {
        prompt: member.expertDescription || customExpert?.description || '',
        source: 'description',
        reason: customExpert === undefined ? 'custom expert metadata is unavailable' : 'custom expert persona is empty',
      }
    }
    if (member.teamSource === 'manual' || !member.expertSlug) {
      const prompt = typeof member.personaSnapshot === 'string' ? member.personaSnapshot.trim() : ''
      return prompt === '' ? null : { prompt, source: 'manual' }
    }
    if (typeof member.expertSlug !== 'string' || member.expertSlug === '') return null
    const slug = member.expertSlug
    const memberDivision = member.expertDivision || ''
    const expert = state.experts.find(candidate => candidate.slug === slug
      && (memberDivision === '' || candidate.division === memberDivision))
    const division = memberDivision || expert?.division || ''
    const description = member.expertDescription || expert?.description || ''
    const bundledPrompt = BUNDLED_PERSONAS.get(`${division}:${slug}`)
    if (typeof bundledPrompt === 'string' && bundledPrompt.trim() !== '') {
      return { prompt: bundledPrompt, source: 'bundled', conflict: expert?.conflict === true }
    }
    const cacheKey = `agency:${division}:${slug}`
    let prompt = this.expertPrompts.get(cacheKey)
    if (prompt === undefined) {
      const failures = []
      try {
        const personaService = this.ctx.get?.('agencyAgentsPersona')
        if (typeof personaService?.getPrompt !== 'function') throw new Error('agencyAgentsPersona is unavailable')
        const result = await personaService.getPrompt(slug, division, 'zh')
        prompt = typeof result === 'string' ? result.trim() : result?.prompt?.trim()
        if (!prompt) throw new Error('agencyAgentsPersona returned an empty prompt')
      } catch (error) {
        failures.push(`agencyAgentsPersona: ${error instanceof Error ? error.message : String(error)}`)
      }
      if (prompt === undefined) {
        try {
          const remote = this.ctx.get?.('agencyAgents')
          if (typeof remote?.getPrompt !== 'function') throw new Error('agencyAgents is unavailable')
          const result = await remote.getPrompt(slug, division)
          prompt = typeof result === 'string' ? result.trim() : result?.prompt?.trim()
          if (!prompt) throw new Error('agencyAgents returned an empty prompt')
        } catch (error) {
          failures.push(`agencyAgents: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      if (prompt === undefined) {
        const reason = failures.join('; ')
        this.ctx.logger?.warn?.(`dsh-agent-team: Chinese persona unavailable for expert "${slug}": ${reason}; using description fallback`)
        return { prompt: description, source: 'description', reason, conflict: expert?.conflict === true }
      }
      this.expertPrompts.set(cacheKey, prompt)
    }
    return { prompt, source: 'agency', conflict: expert?.conflict === true }
  }

  async dispatchTask(payload, caller, signal) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, () => this.dispatchTaskLocked(input, caller, signal))
  }

  async dispatchTaskLocked(input, caller, signal) {
    const { state, project } = await this.storedProject(input.projectId)
    const lead = this.requireLeadCaller(project, caller)
    const task = await this.native.getTask(project, input.taskId)
    assertRevision(task, expectedRevisionOf(input))
    if (task.status !== 'pending' || !task.ready) {
      throw conflict(`task "${task.id}" is not ready for dispatch`, 'TASK_NOT_READY')
    }
    const storedMeta = state.taskMeta[taskMetaKey(project.id, task.id)] ?? defaultTaskMeta(project.id, task.id)
    let member = this.resolveMember(project, input.assigneeMemberId ?? storedMeta.assigneeMemberId, { allowLead: false })
    if (member === null) {
      const candidates = project.members.filter(candidate => candidate.id !== project.lead.memberId)
      if (candidates.length === 1) member = candidates[0]
    }
    if (member === null) throw invalid('assign a member before dispatching this task')
    if (member.customExpertId !== undefined || member.expertSource === 'custom' || member.teamSource === 'custom') {
      const customExpert = member.customExpertId === undefined
        ? state.customExperts.find(candidate => candidate.slug === member.expertSlug)
        : state.customExperts.find(candidate => candidate.id === member.customExpertId)
      if (customExpert?.enabled === false) {
        throw conflict(`custom expert "${customExpert.name}" is disabled and cannot be dispatched`, 'EXPERT_DISABLED')
      }
    }
    let expertPersona = null
    try {
      expertPersona = await this.expertPersonaFor(member, state)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      this.ctx.logger?.warn?.(`dsh-agent-team: failed to prepare persona for "${member.name}": ${reason}; using description fallback`)
      expertPersona = {
        prompt: member.expertDescription || '',
        source: 'description',
        reason,
        conflict: member.customExpertId === undefined && member.teamSource !== 'custom'
          && state.experts.some(candidate => candidate.slug === member.expertSlug
            && (member.expertDivision === undefined || candidate.division === member.expertDivision)
            && candidate.conflict === true),
      }
    }
    if (expertPersona?.conflict === true) {
      throw conflict(`expert "${member.expertSlug}" has an Agency name conflict and cannot be dispatched`, 'EXPERT_CONFLICT')
    }

    const routingFieldsProvided = input.taskType !== undefined
      || input.modelProvider !== undefined
      || input.model !== undefined
    const taskType = routingFieldsProvided
      ? normalizeTaskType(optionalString(input.taskType, 'taskType', { max: 20 }), task.subject, task.description)
      : storedMeta.taskType ?? normalizeTaskType(undefined, task.subject, task.description)
    const storedRequest = taskType === 'text' || taskType === 'code' ? undefined : storedMeta.modelRequest
    const modelRequest = routingFieldsProvided ? modelRequestOf(input) : storedRequest
    const modelRoute = this.modelRouter.resolveTaskRoute({
      lead,
      title: task.subject,
      description: task.description,
      taskType,
      modelProvider: modelRequest?.provider ?? undefined,
      model: modelRequest?.model ?? undefined,
    })
    const routeInfo = { taskType, modelRoute, ...(routingFieldsProvided ? { modelRequest } : {}) }
    if (modelRoute.status === 'unavailable') {
      const now = timestamp()
      await this.store.mutate(draft => {
        const key = taskMetaKey(project.id, task.id)
        const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
        applyModelRoute(target, routeInfo, now)
        appendActivity(target, lead.id, 'blocked', `Dispatch blocked: ${modelRoute.reason}`, now)
        draft.taskMeta[key] = target
        const targetProject = draft.projects.find(candidate => candidate.id === project.id)
        targetProject.updatedAt = now
      })
      throw conflict(modelRoute.reason, 'MODEL_ROUTE_UNAVAILABLE')
    }

    const activationSignal = signal ?? new AbortController().signal
    const activation = await this.ctx.subagents.startActivation({
      provider: this.config.subagentProvider,
      label: `${member.name}: ${task.subject}`.slice(0, 120),
      prompt: [{ type: 'text', text: dispatchInstruction(
        project,
        task,
        member,
        storedMeta.acceptance,
        modelRoute,
        expertPersona,
        memberDocPath(member, project),
      ) }],
      parent: lead,
      signal: activationSignal,
      delivery: 'parent',
      cwd: project.directory,
    })
    let assigned
    try {
      assigned = await this.ctx.agentTeams.updateTask(lead, {
        taskId: task.id,
        expectedRevision: task.revision,
        action: 'reassign',
        owner: activation.childId,
      }, activationSignal)
    } catch (error) {
      await activation.dispose().catch(() => {})
      throw error
    }

    const now = timestamp()
    let meta
    try {
      meta = await this.store.mutate(draft => {
        const key = taskMetaKey(project.id, task.id)
        const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
        applyModelRoute(target, routeInfo, now)
        target.assigneeMemberId = member.id
        target.reviewStatus = 'none'
        target.feedback = ''
        appendActivity(target, lead.id, 'dispatched', `Dispatched to ${member.name} (${activation.childId})`, now)
        target.updatedAt = now
        draft.taskMeta[key] = target
        const targetProject = draft.projects.find(candidate => candidate.id === project.id)
        const targetMember = targetProject.members.find(candidate => candidate.id === member.id)
        if (targetMember !== undefined) targetMember.sessionId = activation.childId
        targetProject.updatedAt = now
        return target
      })
    } catch (error) {
      try {
        await this.ctx.agentTeams.updateTask(lead, {
          taskId: assigned.id,
          expectedRevision: assigned.revision,
          action: 'release',
        }, activationSignal)
      } catch {
        // Preserve the metadata failure as the primary error.
      }
      await activation.dispose().catch(() => {})
      throw error
    }
    const activationKey = `${project.id}:${task.id}:${activation.childId}`
    this.activations.set(activationKey, { activation, projectId: project.id, taskId: task.id, childId: activation.childId })
    void activation.result.then(
      result => this.handleActivationResult(project.id, task.id, activation.childId, result),
      error => this.handleActivationResult(project.id, task.id, activation.childId, {
        stopReason: 'error',
        output: [],
        diagnostic: error instanceof Error ? error.message : String(error),
      }),
    ).catch(error => {
      this.ctx.logger?.warn?.(`dsh-agent-team: activation result handling failed: ${String(error)}`)
    })
    return { task: mergeTask(project, assigned, meta), projectId: project.id, childId: activation.childId }
  }

  async handleActivationResult(projectId, taskId, childId, result) {
    if (this.disposed) return
    const activationKey = `${projectId}:${taskId}:${childId}`
    this.activations.delete(activationKey)
    let project
    try {
      ({ project } = await this.storedProject(projectId))
    } catch {
      return
    }
    const lead = this.native.liveAgent(project)
    if (lead === undefined) return
    let task
    try {
      task = await this.native.getTask(project, taskId)
    } catch {
      return
    }
    if (task.status !== 'in_progress' || task.ownerId !== childId) return
    const before = await this.store.read()
    const beforeMeta = before.taskMeta[taskMetaKey(projectId, taskId)]
    if (beforeMeta?.reviewStatus === 'pending') {
      const now = timestamp()
      await this.store.mutate(draft => {
        const key = taskMetaKey(projectId, taskId)
        const meta = draft.taskMeta[key] ?? defaultTaskMeta(projectId, taskId, now)
        meta.evidence.push({ id: randomUUID(), type: 'subagent-result', value: outputEvidence(result) || `Subagent stopped: ${result.stopReason}`, createdAt: now })
        meta.updatedAt = now
        draft.taskMeta[key] = meta
      })
      return
    }
    const success = result.stopReason === 'completed'
    const text = outputEvidence(result) || (success ? 'Subagent completed without textual output' : `Subagent stopped: ${result.stopReason}`)
    const now = timestamp()
    if (!success) {
      try {
        await this.ctx.agentTeams.updateTask(lead, {
          taskId,
          expectedRevision: task.revision,
          action: 'release',
        })
      } catch {
        // The metadata still records the blocked outcome if the native task changed concurrently.
      }
    }
    await this.store.mutate(draft => {
      const key = taskMetaKey(projectId, taskId)
      const meta = draft.taskMeta[key] ?? defaultTaskMeta(projectId, taskId, now)
      meta.evidence.push({ id: randomUUID(), type: success ? 'subagent-result' : 'subagent-error', value: text, createdAt: now })
      meta.reviewStatus = success ? 'pending' : 'blocked'
      if (!success) meta.feedback = text
      appendActivity(meta, childId, success ? 'submitted' : 'blocked', success ? 'Subagent delivery submitted for review' : `Subagent failed: ${text}`, now)
      meta.updatedAt = now
      draft.taskMeta[key] = meta
      const target = draft.projects.find(candidate => candidate.id === projectId)
      if (target !== undefined) target.updatedAt = now
    })
  }

  async submitTask(payload, caller, signal) {
    const input = requireObject(payload)
    const { state, project } = await this.storedProject(input.projectId)
    const lead = this.native.requireLiveLead(project)
    const actor = this.requireTeamCaller(project, caller)
    const task = await this.native.getTask(project, input.taskId)
    assertRevision(task, expectedRevisionOf(input))
    if (task.status !== 'in_progress') throw conflict(`task "${task.id}" is not in progress`, 'TASK_NOT_IN_PROGRESS')
    if (actor.id !== lead.id && task.ownerId !== actor.id) {
      throw forbidden('only the assigned team member or project lead may submit this task')
    }
    const key = taskMetaKey(project.id, task.id)
    const current = state.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
    if (current.reviewStatus === 'pending' || current.reviewStatus === 'approved') {
      throw conflict(`task "${task.id}" has already been submitted`, 'TASK_ALREADY_SUBMITTED')
    }
    const evidence = normalizeEvidence(input.evidence, { required: true })
    const acceptance = applyCriteria(current.acceptance, input.criteriaIds)
    const now = timestamp()
    const meta = await this.store.mutate(draft => {
      const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
      target.acceptance = acceptance
      target.evidence.push(...evidence)
      target.reviewStatus = 'pending'
      appendActivity(target, actor.id, 'submitted', 'Delivery submitted for lead review', now)
      target.updatedAt = now
      draft.taskMeta[key] = target
      const targetProject = draft.projects.find(candidate => candidate.id === project.id)
      targetProject.updatedAt = now
      return target
    })
    void lead
    return { task: mergeTask(project, task, meta), projectId: project.id }
  }

  async reviewTask(payload, caller, signal) {
    const input = requireObject(payload)
    const { state, project } = await this.storedProject(input.projectId)
    const lead = this.requireLeadCaller(project, caller)
    const decision = enumValue(input.decision, 'decision', ['approve', 'return'])
    const feedback = optionalString(input.feedback, 'feedback')
    let task = await this.native.getTask(project, input.taskId)
    assertRevision(task, expectedRevisionOf(input))
    const key = taskMetaKey(project.id, task.id)
    const current = state.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
    if (current.reviewStatus !== 'pending') {
      throw conflict(`task "${task.id}" is not waiting for review`, 'TASK_NOT_PENDING_REVIEW')
    }
    if (decision === 'approve') {
      if (task.status !== 'in_progress') throw conflict(`task "${task.id}" cannot be approved from status "${task.status}"`)
      task = await this.ctx.agentTeams.updateTask(lead, {
        taskId: task.id,
        expectedRevision: task.revision,
        action: 'complete',
      }, signal)
    }
    const now = timestamp()
    const meta = await this.store.mutate(draft => {
      const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
      target.reviewStatus = decision === 'approve' ? 'approved' : 'changes_requested'
      target.feedback = feedback
      appendActivity(target, lead.id, decision === 'approve' ? 'approved' : 'returned', feedback || (decision === 'approve' ? 'Delivery approved' : 'Changes requested'), now)
      target.updatedAt = now
      draft.taskMeta[key] = target
      const targetProject = draft.projects.find(candidate => candidate.id === project.id)
      targetProject.updatedAt = now
      return target
    })
    return { task: mergeTask(project, task, meta), projectId: project.id }
  }

  async onAgentDisposed(agent) {
    for (const [key, disposePrompt] of this.promptDisposers) {
      if (!key.startsWith(`${agent.id}:`)) continue
      this.promptDisposers.delete(key)
      try { disposePrompt() } catch { /* already disposed with the agent scope */ }
    }
    for (const [projectId, entry] of this.leadHandles) {
      if (entry.sessionId === agent.id) this.leadHandles.delete(projectId)
    }
    await this.store.mutate(draft => {
      for (const project of draft.projects) {
        if (project.lead.sessionId === agent.id) {
          project.lead.live = false
          project.updatedAt = timestamp()
        }
      }
    })
  }

  async dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.autoAdvanceTimer !== null) {
      clearInterval(this.autoAdvanceTimer)
      this.autoAdvanceTimer = null
    }
    if (this.autoAdvanceInFlight !== null) {
      await this.autoAdvanceInFlight.catch(() => {})
    }
    for (const migration of this.executorMigrations.values()) {
      await migration.catch(() => {})
    }
    this.executorMigrations.clear()
    for (const lock of this.projectOperationLocks.values()) {
      await lock
    }
    this.projectOperationLocks.clear()
    const failures = []
    for (const { activation } of this.activations.values()) {
      try { await activation.dispose() } catch (error) { failures.push(error) }
    }
    this.activations.clear()
    for (const dispose of this.promptDisposers.values()) {
      try { dispose() } catch (error) { failures.push(error) }
    }
    this.promptDisposers.clear()
    for (const { handle } of this.leadHandles.values()) {
      try { await handle.dispose() } catch (error) { failures.push(error) }
    }
    this.leadHandles.clear()
    this.autoAdvanceDispatchFailures.clear()
    this.autoAdvanceReviewReminders.clear()
    this.autoAdvanceReturnReminders.clear()
    this.autoAdvanceBlockedReminders.clear()
    this.autoAdvanceCompletions.clear()
    this.autoAdvancePlanning.clear()
    try { await this.store.close() } catch (error) { failures.push(error) }
    if (failures.length === 1) throw failures[0]
    if (failures.length > 1) throw new AggregateError(failures, 'Agent Team plugin disposal failed')
  }
}
