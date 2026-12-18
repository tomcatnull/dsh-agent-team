import { randomUUID } from 'node:crypto'
import { access, constants, realpath, stat } from 'node:fs/promises'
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
import { isGenericExecutor, leadSessionTitle, memberDocPath, selectExecutorReplacement, taskSessionTitle } from './members.js'
import { MEDIA_TASK_TYPES, ModelRouter, TASK_TYPES, normalizeTaskType } from './model-router.js'
import { normalizeModelDefaults } from './model-defaults.js'
import { NativeTeams } from './native.js'
import {
  assertMigrationIdMatches,
  cloneMigrationTaskMeta,
  createMigrationProject,
  createSourceMigrationMarker,
  migrationFingerprint,
  planMigrationTasks,
  projectIsArchived,
  projectIsPublic,
  sourceReportCarriesForward,
} from './project.js'
import {
  dispatchInstruction,
  initialLeadInstruction,
  leadSystemPrompt,
  memberReturnInstruction,
  memberSystemPrompt,
  migrationLeadInstruction,
} from './prompt.js'
import { applySettingsPatch, normalizeSettingsPatch } from './settings.js'
import { PRESET_TEAMS, clonePresetTeams } from './team-presets.js'
import {
  NATIVE_TASK_ACTIONS,
  PROJECT_STATUSES,
  PROJECT_REPORT_OUTCOMES,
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
  acceptanceComplete,
  computeOverview,
  defaultTaskMeta,
  isTaskComplete,
  mergeTask,
  taskMetaKey,
} from './task-view.js'
import {
  aggregateUsage,
  buildUnavailableUsage,
  resolveUsageRange,
  usageDateKeys,
  usageTimezone,
} from './usage.js'

function timestamp() {
  return new Date().toISOString()
}

const AUTO_ADVANCE_PLANNING_INTERVAL_MS = 30_000
const AUTO_ADVANCE_PLANNING_MAX_REMINDERS = 3
const AUTO_ADVANCE_REVIEW_LIMIT = 3
const MIGRATION_ERROR_STATUS = Object.freeze({
  TARGET_DIRECTORY_UNCHANGED: 409,
  TARGET_PROJECT_EXISTS: 409,
  TARGET_DIRECTORY_NOT_WRITABLE: 400,
  PROJECT_RUNNING: 409,
  SOURCE_ARCHIVED: 409,
  MIGRATION_IN_PROGRESS: 409,
  PROJECT_MIGRATION_LOCKED: 409,
  PROJECT_ALREADY_MIGRATED: 409,
  PROJECT_DIRECTORY_IMMUTABLE: 409,
  SESSION_CLONE_FAILED: 500,
  WORKSPACE_ATTACH_FAILED: 500,
  MIGRATION_ALREADY_ACTIVATED: 409,
  MIGRATION_ID_CONFLICT: 409,
  MIGRATION_NOT_FOUND: 404,
  WORKSPACE_REGISTRY_UNAVAILABLE: 503,
})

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
  const sessionId = member.teamOwnerSessionId ?? member.sessionId
  return typeof sessionId === 'string'
    && sessionId !== ''
    && busySessionIds.has(sessionId)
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

function recordMemberExecution(meta, execution, at = timestamp()) {
  if (!Array.isArray(meta.executions)) meta.executions = []
  const index = meta.executions.findIndex(candidate => candidate?.sessionId === execution.sessionId
    && candidate?.originProjectId === execution.originProjectId)
  if (index >= 0) {
    meta.executions[index] = { ...meta.executions[index], ...execution }
  } else {
    meta.executions.push(execution)
  }
  if (meta.executions.length > 200) meta.executions.splice(0, meta.executions.length - 200)
  meta.updatedAt = at
}

function closeMemberExecution(meta, sessionId, at = timestamp()) {
  if (!Array.isArray(meta.executions) || typeof sessionId !== 'string' || sessionId === '') return false
  let changed = false
  for (const execution of meta.executions) {
    if (execution?.sessionId !== sessionId || typeof execution.endedAt === 'string') continue
    execution.endedAt = at
    changed = true
  }
  return changed
}

function outputProject(project, nativeTasks, live, agentLookup = () => undefined, nativeStateError = null) {
  const output = structuredClone(project)
  output.modelDefaults = normalizeModelDefaults(project.modelDefaults)
  output.autoAdvance = project.autoAdvance === true
  output.lead = { ...output.lead, live: Boolean(live && nativeStateError === null) }
  output.nativeStateError = nativeStateError
  output.nativeStateRecoverable = nativeStateError?.code === 'NATIVE_STATE_UNAVAILABLE'
  output.taskIds = nativeTasks.map(task => task.id)
  output.members = (output.members ?? []).map(member => {
    const isLead = member.id === output.lead.memberId || member.role === 'lead'
    const sessionId = isLead ? member.sessionId || output.lead.sessionId : member.sessionId
    const ownerSessionId = isLead ? sessionId : member.teamOwnerSessionId ?? member.sessionId
    const agent = sessionId === null || sessionId === undefined || sessionId === ''
      ? undefined
      : agentLookup(sessionId)
    const running = Boolean(agent && agent.status === 'running')
    const currentTask = ownerSessionId === null || ownerSessionId === undefined || ownerSessionId === ''
      ? undefined
      : nativeTasks.find(task => task.ownerId === ownerSessionId && task.status === 'in_progress')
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

function standaloneHeader(header) {
  return header !== null
    && typeof header === 'object'
    && (header.parentSession === undefined || header.parentSession === null || header.parentSession === '')
    && header.origin !== 'subagent'
}

function jsonCandidates(text) {
  const candidates = [text]
  for (const match of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) candidates.push(match[1].trim())
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1))
  return candidates
}

function memberSubmissionFromEvents(events) {
  const endings = events.filter(event => event?.type === 'turn/end')
  const ending = endings.at(-1)
  if (ending !== undefined && ending.data?.reason?.kind !== 'completed') {
    const reason = ending.data?.reason
    const detail = typeof reason?.error?.message === 'string'
      ? reason.error.message
      : typeof reason?.reason === 'string'
        ? reason.reason
        : reason?.kind ?? 'unknown'
    return { error: `Member session ended with ${detail}` }
  }
  const finalMessage = events.filter(event => event?.type === 'assistant/message').at(-1)
  const content = finalMessage?.data?.message?.content
  const text = Array.isArray(content)
    ? content.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text.trim()).join('\n').trim()
    : ''
  for (const candidate of jsonCandidates(text)) {
    try {
      const value = JSON.parse(candidate)
      if (value === null || typeof value !== 'object' || Array.isArray(value)) continue
      const criteriaIds = value.criteriaIds ?? value.criteria_ids
      if (!Array.isArray(criteriaIds) || value.evidence === undefined || value.evidence === null) continue
      return { criteriaIds, evidence: value.evidence }
    } catch {
      // Try the next fenced or embedded JSON object in the final message only.
    }
  }
  return { error: 'Member final assistant message did not contain valid delivery JSON with criteriaIds and non-empty evidence; intermediate messages are not accepted' }
}

function failedImportResult(index, error) {
  return {
    index,
    status: 'failed',
    error: error instanceof Error ? error.message : String(error),
    errorCode: asTeamPluginError(error).code,
  }
}

function migrationBlockerError(blocker) {
  return new TeamPluginError(
    blocker.code,
    blocker.message,
    MIGRATION_ERROR_STATUS[blocker.code] ?? 409,
  )
}

function projectDeleteBlocked(reason, message) {
  return new TeamPluginError('PROJECT_DELETE_BLOCKED', message, 409, { reason, message })
}

function modelRequestOf(input) {
  return {
    provider: optionalString(input.modelProvider, 'modelProvider', { max: 200 }) || null,
    model: optionalString(input.model, 'model', { max: 200 }) || null,
  }
}

function hasModelDefaults(defaults) {
  if (defaults === undefined || defaults === null) return false
  try {
    const normalized = normalizeModelDefaults(defaults)
    return TASK_TYPES.some(taskType => normalized[taskType] !== null)
  } catch {
    return false
  }
}

function validateModelDefaults(defaults, availableModels, name = 'modelDefaults') {
  const normalized = normalizeModelDefaults(defaults)
  for (const taskType of TASK_TYPES) {
    const selection = normalized[taskType]
    if (selection === null) continue
    const route = availableModels.find(candidate => candidate.provider === selection.provider && candidate.model === selection.model)
    if (route === undefined) {
      throw invalid(`${name}.${taskType} model ${selection.provider}/${selection.model} is not an allowed subagent route`)
    }
    if (route.authorized === false) {
      throw invalid(`${name}.${taskType} model ${selection.provider}/${selection.model} is not an allowed subagent route`)
    }
    if (route.unavailable === true) {
      throw invalid(`${name}.${taskType} model ${selection.provider}/${selection.model} is not currently available in the DSH model catalog (${route.authorizationReason ?? 'unavailable'})`)
    }
    if ((taskType === 'text' || taskType === 'code') && route.taskTypes.some(type => MEDIA_TASK_TYPES.includes(type))) {
      throw invalid(`${name}.${taskType} model ${selection.provider}/${selection.model} must be a non-media chat model`)
    }
    if (!route.taskTypes.includes(taskType)) {
      throw invalid(`${name}.${taskType} model ${selection.provider}/${selection.model} is not configured for ${taskType} tasks`)
    }
  }
  return normalized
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
    this.memberHandles = new Map()
    this.memberWorkHandles = new Map()
    this.memberStarts = new Map()
    this.memberRuns = new Map()
    this.memberOwnerActivations = new Map()
    this.leadStarts = new Map()
    this.promptDisposers = new Map()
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
    this.projectMigrations = new Map()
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

  async assertProjectWritable(project) {
    const migration = project.directoryMigration
    if (project.status === 'staging' || migration?.state === 'preparing' || migration?.state === 'staging') {
      throw conflict(`project "${project.id}" is being prepared for directory migration`, 'PROJECT_MIGRATION_LOCKED')
    }
    if (migration?.state === 'superseded') {
      throw conflict(
        `project "${project.id}" was superseded by "${migration.targetProjectId}" and is read-only`,
        'PROJECT_MIGRATION_LOCKED',
      )
    }
  }

  async markProjectMigrationActivated(projectId, { activate = false, leadBootstrapSentAt } = {}) {
    const { project } = await this.storedProject(projectId)
    if (project.directoryMigration?.state !== 'ready'
      && !(activate && project.directoryMigration?.state === 'activated' && project.status === 'ready')) {
      return null
    }
    const now = timestamp()
    return this.store.mutate(draft => {
      const project = draft.projects.find(candidate => candidate.id === projectId)
      if (project === undefined) throw notFound(`project "${projectId}" was not found`)
      const migration = project.directoryMigration
      if (migration?.state === 'ready') {
        migration.state = 'activated'
        migration.rollbackAvailable = false
        migration.activatedAt = now
        if (activate) project.status = 'active'
        project.updatedAt = now
      } else if (activate && migration?.state === 'activated' && project.status === 'ready') {
        project.status = 'active'
        migration.rollbackAvailable = false
        project.updatedAt = now
      }
      if (typeof leadBootstrapSentAt === 'string' && leadBootstrapSentAt !== '' && migration !== undefined) {
        migration.leadBootstrapSentAt = leadBootstrapSentAt
        project.updatedAt = now
      }
      return project
    })
  }

  async restoreProjectMigrationBootstrap(projectId, snapshot) {
    const now = timestamp()
    return this.store.mutate(draft => {
      const project = draft.projects.find(candidate => candidate.id === projectId)
      if (project === undefined) throw notFound(`project "${projectId}" was not found`)
      const migration = project.directoryMigration
      if (migration === undefined || migration === null) {
        throw notFound(`project "${projectId}" has no directory migration to restore`)
      }
      project.status = snapshot.status
      for (const key of ['state', 'rollbackAvailable', 'activatedAt', 'leadBootstrapSentAt']) {
        if (Object.hasOwn(snapshot.migration, key)) migration[key] = snapshot.migration[key]
        else delete migration[key]
      }
      project.updatedAt = now
      return project
    })
  }

  projectHasSessionsOrWorkspace(project) {
    if (typeof project.importSource?.workspaceId === 'string' && project.importSource.workspaceId !== '') return true
    if (typeof project.lead?.sessionId === 'string' && project.lead.sessionId !== '') return true
    return (Array.isArray(project.members) ? project.members : []).some(member =>
      typeof member.sessionId === 'string' && member.sessionId !== ''
      || typeof member.teamOwnerSessionId === 'string' && member.teamOwnerSessionId !== '')
  }

  projectRunning(project, { includeAutoAdvance = true } = {}) {
    if (includeAutoAdvance && (this.autoAdvanceTicking || this.autoAdvanceInFlight !== null)) {
      return { running: true, sessionId: null, reason: 'auto-advance-in-flight' }
    }
    const sessionIds = new Set()
    if (typeof project.lead?.sessionId === 'string' && project.lead.sessionId !== '') sessionIds.add(project.lead.sessionId)
    for (const member of Array.isArray(project.members) ? project.members : []) {
      for (const sessionId of [member.sessionId, member.teamOwnerSessionId]) {
        if (typeof sessionId === 'string' && sessionId !== '') sessionIds.add(sessionId)
      }
    }
    for (const sessionId of sessionIds) {
      const agent = this.ctx.agents.get(sessionId)
      if (agent?.status === 'running') return { running: true, sessionId, reason: 'session-running' }
    }
    const run = [...this.memberRuns.values()].find(candidate => candidate.projectId === project.id)
    if (run !== undefined) return { running: true, sessionId: run.agentId, reason: 'member-run-active' }
    if (this.leadStarts.has(project.id)) return { running: true, sessionId: project.lead?.sessionId ?? null, reason: 'lead-starting' }
    if ([...this.memberStarts.keys()].some(key => key.startsWith(`${project.id}:`))) {
      return { running: true, sessionId: null, reason: 'member-starting' }
    }
    return { running: false, sessionId: null, reason: null }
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
      if (!projectIsPublic(project)) continue
      let nativeTasks = []
      let nativeStateError = null
      try {
        nativeTasks = await this.native.listTasks(project)
      } catch (error) {
        if (error?.code !== 'NATIVE_STATE_UNAVAILABLE' && error?.code !== 'NATIVE_STATE_CORRUPT') {
          throw error
        }
        nativeStateError = {
          code: error.code,
          message: error instanceof Error ? error.message : String(error),
        }
      }
      projects.push(outputProject(
        project,
        nativeTasks,
        nativeStateError === null && this.native.liveAgent(project) !== undefined,
        sessionId => this.ctx.agents.get(sessionId),
        nativeStateError,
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

  async usageNativeTasks(state, scope) {
    const nativeTasksByProject = new Map()
    const nativeStateErrors = []
    for (const project of state.projects ?? []) {
      if (project.status === 'staging' && scope.projectId !== project.id) continue
      try {
        nativeTasksByProject.set(project.id, await this.native.listTasks(project))
      } catch (error) {
        if (error?.code !== 'NATIVE_STATE_UNAVAILABLE' && error?.code !== 'NATIVE_STATE_CORRUPT') throw error
        if (scope.kind === 'task' && scope.projectId === project.id) throw error
        nativeTasksByProject.set(project.id, [])
        nativeStateErrors.push({
          projectId: project.id,
          code: error.code,
          message: error instanceof Error ? error.message : String(error),
        })
      }
    }
    return { nativeTasksByProject, nativeStateErrors }
  }

  usageService() {
    const service = this.ctx.get?.('costMeter')
    if (service === null || service === undefined
      || typeof service.getDaySessions !== 'function'
      || typeof service.getBillingStatistics !== 'function') return null
    return service
  }

  async usageStatistics(service, query) {
    try {
      return await service.getBillingStatistics(query)
    } catch (error) {
      throw new TeamPluginError(
        'COST_METER_UNAVAILABLE',
        `cannot read cost-meter statistics: ${error instanceof Error ? error.message : String(error)}`,
        503,
        { cause: error },
      )
    }
  }

  async usageDays(service, range, statistics) {
    const dates = usageDateKeys(range.from, range.to)
    const statisticDays = new Map((Array.isArray(statistics?.days) ? statistics.days : [])
      .filter(day => typeof day?.date === 'string')
      .map(day => [day.date, day]))
    const activeDates = statisticDays.size === 0
      ? dates
      : dates.filter(date => {
        const day = statisticDays.get(date)
        return day === undefined || ['input', 'output', 'cacheRead', 'cacheWrite', 'reasoning', 'calls', 'cost', 'apiCost']
          .some(field => Number(day[field]) > 0)
      })
    const days = []
    const dayErrors = []
    let cursor = 0
    const worker = async () => {
      while (cursor < activeDates.length) {
        const date = activeDates[cursor++]
        try {
          days.push(await service.getDaySessions(date))
        } catch (error) {
          dayErrors.push({
            date,
            code: typeof error?.code === 'string' ? error.code : 'COST_METER_DAY_UNAVAILABLE',
            message: error instanceof Error ? error.message : String(error),
          })
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(8, activeDates.length) }, () => worker()))
    days.sort((left, right) => String(left?.date ?? '').localeCompare(String(right?.date ?? '')))
    dayErrors.sort((left, right) => left.date.localeCompare(right.date))
    if (activeDates.length > 0 && days.length === 0) {
      const first = dayErrors[0]
      throw new TeamPluginError(
        'COST_METER_UNAVAILABLE',
        `cannot read cost-meter day sessions: ${first?.message ?? 'unknown error'}`,
        503,
        { cause: first },
      )
    }
    return { days, dayErrors }
  }

  async getUsage(kind, query = {}) {
    this.assertActive()
    if (!['summary', 'project', 'member', 'task'].includes(kind)) throw invalid('unknown usage scope')
    const input = requireObject(query, 'query')
    const scope = { kind }
    if (kind === 'project' || kind === 'member' || kind === 'task') scope.projectId = requireId(input.projectId, 'projectId')
    if (kind === 'member') scope.memberId = requireId(input.memberId, 'memberId')
    if (kind === 'task') scope.taskId = requireId(input.taskId, 'taskId')

    const state = await this.store.read()
    if (scope.projectId !== undefined) {
      const project = (state.projects ?? []).find(candidate => candidate.id === scope.projectId)
      if (project === undefined) throw notFound(`project "${scope.projectId}" was not found`)
      if (kind === 'member' && !(Array.isArray(project.members) ? project.members : []).some(member => member.id === scope.memberId)) {
        throw notFound(`member "${scope.memberId}" was not found in project "${scope.projectId}"`)
      }
    }
    const { nativeTasksByProject, nativeStateErrors } = await this.usageNativeTasks(state, scope)
    if (kind === 'task') {
      const project = (state.projects ?? []).find(candidate => candidate.id === scope.projectId)
      const tasks = nativeTasksByProject.get(scope.projectId) ?? []
      if (!tasks.some(task => task.id === scope.taskId)) throw notFound(`task "${scope.taskId}" was not found in project "${scope.projectId}"`)
      void project
    }

    const generatedAt = timestamp()
    const timezone = usageTimezone()
    const service = this.usageService()
    if (service === null) {
      const range = resolveUsageRange(input)
      return buildUnavailableUsage({ scope, state, range, basis: range.basis, timezone, generatedAt, nativeStateErrors })
    }

    const now = new Date()
    let range
    let statistics
    if (input.range === 'all' || input.range === undefined && input.from === undefined && input.to === undefined) {
      const retained = await this.usageStatistics(service, {})
      range = resolveUsageRange(input, { now, retainedFrom: retained?.retainedFrom, retainedTo: retained?.retainedTo })
      statistics = await this.usageStatistics(service, { from: range.from, to: range.to, basis: range.basis })
    } else {
      range = resolveUsageRange(input, { now })
      statistics = await this.usageStatistics(service, { from: range.from, to: range.to, basis: range.basis })
    }
    const { days, dayErrors } = await this.usageDays(service, range, statistics)
    return aggregateUsage({
      state,
      nativeTasksByProject,
      days,
      statistics,
      scope,
      range,
      basis: range.basis,
      timezone,
      generatedAt,
      dayErrors,
      nativeStateErrors,
    })
  }

  usageSummary(query) {
    return this.getUsage('summary', query)
  }

  usageProject(query) {
    return this.getUsage('project', query)
  }

  usageMember(query) {
    return this.getUsage('member', query)
  }

  usageTask(query) {
    return this.getUsage('task', query)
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
    const catalogBody = hasModelDefaults(input.modelDefaults) ? await this.modelRouter.catalogBody() : null
    const team = await this.store.mutate(draft => {
      if (draft.customTeams.length >= MAX_CUSTOM_TEAMS) {
        throw conflict(`at most ${MAX_CUSTOM_TEAMS} custom teams may be created`, 'CUSTOM_TEAM_LIMIT')
      }
      const created = normalizeCustomTeamInput(input, { customExperts: draft.customExperts, at })
      this.validateModelDefaultsWithCatalog(created.modelDefaults, catalogBody)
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
    const current = await this.store.read()
    const existing = current.customTeams.find(candidate => candidate.id === teamId)
    if (existing === undefined) throw new TeamPluginError('TEAM_NOT_FOUND', `custom team "${teamId}" was not found`, 404)
    if (existing.revision !== expected) {
      throw conflict(
        `stale team "${teamId}" revision ${expected}; current revision is ${existing.revision}`,
        'CUSTOM_TEAM_REVISION_CONFLICT',
      )
    }
    const defaults = input.modelDefaults === undefined ? existing.modelDefaults : input.modelDefaults
    const catalogBody = hasModelDefaults(defaults) ? await this.modelRouter.catalogBody() : null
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
      this.validateModelDefaultsWithCatalog(updated.modelDefaults, catalogBody)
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

  applyTeamToDraft(draft, project, teamId, at = timestamp(), catalogBody) {
    const team = resolveTeamDefinition(draft, teamId)
    if (hasModelDefaults(team.modelDefaults) && (catalogBody === null || catalogBody === undefined)) {
      throw conflict(`team "${team.name}" model defaults changed while applying; retry`, 'TEAM_MODEL_DEFAULTS_CHANGED')
    }
    this.validateModelDefaultsWithCatalog(team.modelDefaults, catalogBody)
    const plan = planTeamApplication(draft, project, team, at)
    applyTeamPlan(project, team, plan, at)
    return { team, plan }
  }

  async applyTeam(payload, caller) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    const teamId = requireId(input.teamId, 'teamId')
    const result = await this.withProjectLock(projectId, async () => {
      const { project } = await this.storedProject(projectId)
      await this.assertProjectWritable(project)
      if (caller !== undefined) this.requireLeadCaller(project, caller)
      const preparedTeam = await this.prepareTeamDefinition(teamId)
      const catalogBody = hasModelDefaults(preparedTeam.modelDefaults) ? await this.modelRouter.catalogBody() : null
      const result = await this.store.mutate(draft => {
        const project = draft.projects.find(candidate => candidate.id === projectId)
        if (project === undefined) throw notFound(`project "${projectId}" was not found`)
        return this.applyTeamToDraft(draft, project, teamId, timestamp(), catalogBody)
      })
      await this.markProjectMigrationActivated(projectId)
      return result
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
    await this.assertProjectWritable(project)
    const members = Array.isArray(project.members) ? project.members : []
    const executors = members.filter(isGenericExecutor)
    if (executors.length === 0) {
      return { projectId, status: 'not-needed', migrated: false, removed: false, reason: 'not-found', assignments: [] }
    }
    const executorIds = new Set(executors.map(member => member.id))
    const executorSessions = new Set(executors.flatMap(member => [member.sessionId, member.teamOwnerSessionId]).filter(sessionId =>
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
    await this.markProjectMigrationActivated(projectId)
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
      if (['preparing', 'staging', 'ready', 'superseded'].includes(project.directoryMigration?.state)) continue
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
    await this.assertProjectWritable(project)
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
    const staleSessionIds = new Set(staleMembers.flatMap(member => [member.sessionId, member.teamOwnerSessionId]).filter(sessionId =>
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
    await this.markProjectMigrationActivated(projectId)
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
    if (!projectIsPublic(project)) throw notFound(`project "${projectId}" was not found`)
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
      if (['preparing', 'staging', 'superseded'].includes(project.directoryMigration?.state)) continue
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

  async withWritableAutoAdvanceProject(projectId, lead, operation) {
    return this.withProjectLock(projectId, async () => {
      const { project } = await this.storedProject(projectId)
      try {
        await this.assertProjectWritable(project)
      } catch (error) {
        if (error?.code === 'PROJECT_MIGRATION_LOCKED') return false
        throw error
      }
      const currentLead = this.native.liveAgent(project)
      if (currentLead === undefined || currentLead.id !== lead.id || currentLead.status !== 'idle') return false
      return operation(project, currentLead)
    })
  }

  async autoAdvanceProject(project, lead, nativeTasks, state) {
    if (this.disposed || lead.status !== 'idle') return
    if (!await this.withWritableAutoAdvanceProject(project.id, lead, () => true)) return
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
        const sent = await this.withWritableAutoAdvanceProject(project.id, lead, () => {
          autoAdvanceFollowup(lead, `自动推进：检测到任务缺少验收标准，项目自动动作已暂停。请使用 team_update_task 为以下任务补齐 acceptance（至少 1 条可验证的验收标准）后再继续；历史原生已完成任务必须 reopen 后重新提交并审核，不能仅补录验收：\n${lines.join('\n')}`)
          this.autoAdvanceAcceptanceReminders.set(project.id, signature)
          return true
        })
        if (!sent) return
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
        const sent = await this.withWritableAutoAdvanceProject(project.id, lead, () => {
          autoAdvanceFollowup(lead, `自动推进：检测到阻塞任务，项目自动推进已暂停。请排查依赖、模型路由或验收门禁。不要自动改状态或绕过门禁：\n${lines.join('\n')}`)
          this.autoAdvanceBlockedReminders.set(project.id, signature)
          return true
        })
        if (!sent) return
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

      if (!await this.withWritableAutoAdvanceProject(project.id, lead, () => true)) return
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
        const dispatchedSessionId = dispatched?.sessionId ?? dispatched?.childId
        if (typeof dispatchedSessionId === 'string' && dispatchedSessionId !== '') {
          busySessionIds.add(dispatched?.teamOwnerSessionId ?? dispatchedSessionId)
          if (member !== undefined) member.sessionId = dispatchedSessionId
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
        const member = project.members.find(candidate => candidate.teamOwnerSessionId === task.ownerId)
          ?? project.members.find(candidate => candidate.sessionId === task.ownerId)
        const workSessionId = meta.workSessionId ?? member?.sessionId
        const owner = workSessionId === undefined ? undefined : this.ctx.agents.get(workSessionId)
        if (owner !== undefined && owner.status === 'idle'
          && standaloneHeader(owner.session?.header)
          && sameWorkspaceCwd(owner.session?.header?.cwd, project.directory)
          && ![...this.memberRuns.values()].some(run => run.teamOwnerSessionId === task.ownerId)) {
          const key = JSON.stringify([project.id, task.id, meta.updatedAt ?? ''])
          if (!this.autoAdvanceReturnReminders.has(key)) returns.push({ task, meta, owner, key })
        }
      }
    }

    if (reviews.length > 0 && !this.disposed && lead.status === 'idle') {
      const updated = await this.withWritableAutoAdvanceProject(project.id, lead, async () => {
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
        autoAdvanceFollowup(lead, `自动推进：以下交付已提交，但任务尚未完成。审核通过前不要提交 outcome=completed 的项目报告，也不要将这些任务称为 completed/done；请调用 team_review_task 逐项核对证据和验收标准后审核（pending/changes_requested/none 均不算审核通过）：\n${lines.join('\n')}`)
        return true
      })
      if (!updated) return
    }

    if (returns.length > 0 && !this.disposed && lead.status === 'idle') {
      for (const { task, meta, key } of returns) {
        const scheduled = await this.withWritableAutoAdvanceProject(project.id, lead, () =>
          this.scheduleMemberRework(project, task, meta))
        if (!scheduled) return
        this.autoAdvanceReturnReminders.add(key)
      }
    }

    if (this.disposed || lead.status !== 'idle') return
    const collection = autoAdvanceTaskCollection(nativeTasks)
    const reportPending = project.report === undefined || project.report === null
    let completion = this.autoAdvanceCompletions.get(project.id)
    if (completion === undefined || completion.collection !== collection || completion.reportPending !== reportPending) {
      completion = { collection, reportPending, sent: false }
      this.autoAdvanceCompletions.set(project.id, completion)
    }
    const allCompleted = nativeTasks.length > 0 && nativeTasks.every(task =>
      isTaskComplete(task, state.taskMeta[taskMetaKey(project.id, task.id)]))
    if (!allCompleted) {
      completion.sent = false
    } else if (!completion.sent && reportPending) {
      const summary = nativeTasks.map(task => `- ${task.id}：${task.subject}`).join('\n')
      const sent = await this.withWritableAutoAdvanceProject(project.id, lead, () => {
        autoAdvanceFollowup(lead, `自动推进：项目「${project.name}」（${project.id}）的 ${nativeTasks.length} 个原生任务已全部完成。请调用 team_submit_project_report 提交中文交付报告后再结束：说明完成了什么、是否满足项目目标与验收要求、具体交付物，以及风险或阻塞。outcome 使用 completed、needs_changes 或 blocked；只有确实满足项目目标时才使用 completed。\n${summary}`)
        completion.sent = true
        return true
      })
      if (!sent) return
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
        const sent = await this.withWritableAutoAdvanceProject(project.id, lead, () => {
          autoAdvanceFollowup(lead, `自动推进：项目「${project.name}」（${project.id}）当前没有任务。请先调用 team_list_model_routes，再调用 team_plan_tasks 创建带负责人、依赖、验收标准和写入范围的任务计划。`)
          planning.count += 1
          planning.lastReminderAt = now
          return true
        })
        if (!sent) return
      }
    }
  }

  async disableAutoAdvanceForReviewLimit(project, lead, exhaustedReviews) {
    await this.withWritableAutoAdvanceProject(project.id, lead, async () => {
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
      return true
    })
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

  async listModelRoutes(lead) {
    this.assertActive()
    return this.modelRouter.listModelRoutes(lead)
  }

  async validateModelDefaults(defaults, name = 'modelDefaults') {
    const normalized = normalizeModelDefaults(defaults)
    if (TASK_TYPES.every(taskType => normalized[taskType] === null)) return normalized
    return this.validateModelDefaultsWithCatalog(normalized, await this.modelRouter.catalogBody(), name)
  }

  validateModelDefaultsWithCatalog(defaults, catalogBody, name = 'modelDefaults') {
    const normalized = normalizeModelDefaults(defaults)
    if (TASK_TYPES.every(taskType => normalized[taskType] === null)) return normalized
    return validateModelDefaults(normalized, this.modelRouter.catalogStateFrom(catalogBody).catalogModels, name)
  }

  async assertModelRouteAvailable(modelRoute, catalogBody) {
    if (!this.modelRouteNeedsCatalog(modelRoute)) return
    const catalogModels = catalogBody === undefined
      ? (await this.modelRouter.catalogState()).catalogModels
      : this.modelRouter.catalogStateFrom(catalogBody).catalogModels
    const catalogModel = catalogModels.find(candidate => candidate.provider === modelRoute.provider && candidate.model === modelRoute.model)
    if (catalogModel === undefined || catalogModel.authorized !== true || catalogModel.unavailable === true) {
      throw conflict(
        `model ${modelRoute.provider}/${modelRoute.model} is not currently available in the DSH model catalog`,
        'MODEL_ROUTE_UNAVAILABLE',
      )
    }
  }

  modelRouteNeedsCatalog(modelRoute) {
    const provider = typeof modelRoute.provider === 'string' ? modelRoute.provider : ''
    const model = typeof modelRoute.model === 'string' ? modelRoute.model : ''
    if (provider === '' || model === '') return false
    const authorized = this.modelRouter.allowedRoutes().some(route => route.provider === provider && route.model === model)
    const requiresAuthorization = modelRoute.executor === 'tool'
      || modelRoute.modelDefaultSource === 'team'
      || modelRoute.modelDefaultSource === 'task'
    if (!requiresAuthorization && !authorized) return false
    return true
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
    const catalogBody = preparedTeam !== null && hasModelDefaults(preparedTeam.modelDefaults)
      ? await this.modelRouter.catalogBody()
      : null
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
      if (teamId !== undefined) application = this.applyTeamToDraft(state, project, teamId, now, catalogBody)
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
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, async () => {
      const { project } = await this.storedProject(projectId)
      await this.assertProjectWritable(project)
      if (caller !== undefined) this.requireLeadCaller(project, caller)
      const changes = {}
      if (input.name !== undefined) changes.name = requireString(input.name, 'name', { max: 200 })
      if (input.goal !== undefined) changes.goal = requireString(input.goal, 'goal', { max: 16_384 })
      if (input.directory !== undefined) {
        if (this.projectHasSessionsOrWorkspace(project)) {
          throw conflict(
            `project "${project.id}" already has a Workspace or Session; use migrateProjectDirectory to create a directory copy`,
            'PROJECT_DIRECTORY_IMMUTABLE',
          )
        }
        changes.directory = normalizeDirectory(input.directory)
        changes.directoryKey = canonicalPathKey(await canonicalizeDirectory(changes.directory))
      }
      if (input.status !== undefined) changes.status = enumValue(input.status, 'status', PROJECT_STATUSES)
      if (input.modelDefaults !== undefined) {
        changes.modelDefaults = await this.validateModelDefaults(input.modelDefaults)
      }
      if (input.autoAdvance !== undefined) {
        if (typeof input.autoAdvance !== 'boolean') throw invalid('autoAdvance must be a boolean')
        changes.autoAdvance = input.autoAdvance
      }
      if (input.leadName !== undefined) {
        changes.leadName = requireString(input.leadName, 'leadName', { max: 100 })
      }
      const updated = await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        if (target === undefined) throw notFound(`project "${project.id}" was not found`)
        Object.assign(target, {
          ...(changes.name === undefined ? {} : { name: changes.name }),
          ...(changes.goal === undefined ? {} : { goal: changes.goal }),
          ...(changes.directory === undefined ? {} : { directory: changes.directory }),
          ...(changes.directoryKey === undefined ? {} : { directoryKey: changes.directoryKey }),
          ...(changes.status === undefined ? {} : { status: changes.status }),
          ...(changes.modelDefaults === undefined ? {} : { modelDefaults: changes.modelDefaults }),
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
      await this.markProjectMigrationActivated(projectId)
      if (changes.name !== undefined && changes.name !== project.name
        && typeof updated.lead.sessionId === 'string' && updated.lead.sessionId !== '') {
        await this.renameLeadSession(updated.lead.sessionId, updated)
      }
      return { project: await this.getProject(project.id) }
    })
  }

  async deleteProject(payload, caller) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    if (input.confirm !== true) {
      const message = 'deleting a project requires confirm=true'
      throw new TeamPluginError(
        'PROJECT_DELETE_CONFIRM_REQUIRED',
        message,
        400,
        { reason: 'confirmation_required', message },
      )
    }
    return this.withProjectLock(projectId, async () => {
      const state = await this.store.read()
      const project = state.projects.find(candidate => candidate.id === projectId)
      if (project === undefined) {
        throw new TeamPluginError('PROJECT_NOT_FOUND', `project "${projectId}" was not found`, 404)
      }
      if (caller !== undefined) this.requireLeadCaller(project, caller)
      const migration = project.directoryMigration
      const migrationSourceProjectId = migration?.sourceProjectId
      if (typeof project.migrationSourceProjectId === 'string' && project.migrationSourceProjectId !== ''
        || typeof migrationSourceProjectId === 'string' && migrationSourceProjectId !== ''
          && migrationSourceProjectId !== project.id) {
        throw projectDeleteBlocked(
          'not_migrated',
          `project "${projectId}" is a directory-migration copy; only the migrated source project can be deleted`,
        )
      }
      const migrationInProgress = project.status === 'staging'
        || migration?.state === 'preparing'
        || migration?.state === 'staging'
        || [...this.projectMigrations.values()].some(record =>
          record?.sourceProjectId === projectId || record?.targetProjectId === projectId)
      if (migrationInProgress || this.executorMigrations.has(projectId)) {
        throw projectDeleteBlocked('running', `project "${projectId}" has a migration or synchronization in progress`)
      }

      const running = this.projectRunning(project, { includeAutoAdvance: false })
      if (running.running || this.projectDeleteSessionIds(project, state).some(sessionId =>
        this.ctx.agents.get(sessionId)?.status === 'running')) {
        throw projectDeleteBlocked('running', `project "${projectId}" has a running lead, member, or task session`)
      }

      let nativeTasks = []
      if (typeof project.lead?.sessionId === 'string' && project.lead.sessionId !== '') {
        try {
          nativeTasks = await this.native.listTasks(project)
        } catch (error) {
          throw projectDeleteBlocked(
            'native_state_unknown',
            `cannot read native task state for project "${projectId}"; delete was not attempted: ${error instanceof Error ? error.message : String(error)}`,
          )
        }
      }
      if (nativeTasks.some(task => task.status === 'in_progress')) {
        throw projectDeleteBlocked('running', `project "${projectId}" has an in-progress native task`)
      }

      const taskMetaKeys = Object.keys(state.taskMeta ?? {})
        .filter(key => key.startsWith(`${projectId}:`))
      const taskIds = Array.isArray(project.taskIds) ? project.taskIds : []
      const hasTasks = taskIds.length > 0 || nativeTasks.length > 0 || taskMetaKeys.length > 0
      const sessionIds = this.projectDeleteSessionIds(project, state, nativeTasks)
      if (sessionIds.some(sessionId => this.ctx.agents.get(sessionId)?.status === 'running')) {
        throw projectDeleteBlocked('running', `project "${projectId}" has a running lead, member, or task session`)
      }

      const migratedSource = typeof project.migratedToProjectId === 'string'
        && project.migratedToProjectId !== ''
        || migration?.state === 'superseded'
      if (!migratedSource) {
        if (hasTasks || project.report !== undefined && project.report !== null) {
          throw projectDeleteBlocked(
            'has_tasks',
            `project "${projectId}" has task or report metadata and is not a migrated source`,
          )
        }
        const hasLiveFlag = project.lead?.live === true
          || (Array.isArray(project.members) ? project.members : []).some(member => member.live === true)
        if (sessionIds.length > 0 || hasLiveFlag || project.status !== 'active') {
          throw projectDeleteBlocked(
            'not_migrated',
            `project "${projectId}" is not a migrated source and is not completely unstarted and empty`,
          )
        }
      } else if ((taskIds.length > 0 || taskMetaKeys.length > 0)
        && (typeof project.lead?.sessionId !== 'string' || project.lead.sessionId === '')) {
        throw projectDeleteBlocked(
          'native_state_unknown',
          `cannot verify native task state for migrated source project "${projectId}" because its lead session is missing`,
        )
      }

      const archivedSessionIds = []
      const warnings = await this.disposeMigrationResources(projectId, sessionIds, {
        sessionPlural: 'Project Sessions',
        logLabel: 'Project Session logs',
        loggerLabel: 'project session',
        onArchived: sessionId => archivedSessionIds.push(sessionId),
      })
      await this.store.mutate(draft => {
        const index = draft.projects.findIndex(candidate => candidate.id === projectId)
        if (index < 0) {
          throw new TeamPluginError('PROJECT_NOT_FOUND', `project "${projectId}" was not found`, 404)
        }
        draft.projects.splice(index, 1)
        for (const key of Object.keys(draft.taskMeta)) {
          if (key.startsWith(`${projectId}:`)) delete draft.taskMeta[key]
        }
        return { projectId }
      })
      this.clearProjectRuntimeState(projectId)
      return {
        projectId,
        deleted: true,
        archivedSessionIds,
        warnings: [...new Set(warnings)],
      }
    })
  }

  async inspectProjectMigration(payload = {}) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    const directory = normalizeDirectory(input.directory)
    if (input.allowArchivedSource !== undefined && typeof input.allowArchivedSource !== 'boolean') {
      throw invalid('allowArchivedSource must be a boolean')
    }
    const allowArchivedSource = input.allowArchivedSource === true
    const { state, project } = await this.storedProject(projectId)
    const blockers = []
    if (projectIsArchived(project) && !allowArchivedSource) {
      blockers.push({
        code: 'SOURCE_ARCHIVED',
        message: `project "${projectId}" is archived; set allowArchivedSource to migrate it`,
      })
    }
    const running = this.projectRunning(project)
    if (running.running) {
      blockers.push({
        code: 'PROJECT_RUNNING',
        message: `project "${projectId}" has a running lead or member session; wait until it is idle`,
      })
    }
    if (project.directoryMigration?.state === 'preparing' || project.directoryMigration?.state === 'staging') {
      blockers.push({
        code: 'MIGRATION_IN_PROGRESS',
        message: `project "${projectId}" already has a directory migration in progress`,
      })
    } else if (project.directoryMigration?.state === 'superseded') {
      blockers.push({
        code: 'PROJECT_ALREADY_MIGRATED',
        message: `project "${projectId}" was already migrated to "${project.directoryMigration.targetProjectId}"`,
      })
    }

    let canonicalPath = null
    let writable = false
    let sameDirectory = false
    canonicalPath = await canonicalizeDirectory(directory)
    let sourceCanonicalPath = project.directory
    try {
      sourceCanonicalPath = await realpath(project.directory)
    } catch {
      // Archived projects may retain a directory that no longer exists.
    }
    sameDirectory = canonicalPathKey(canonicalPath) === canonicalPathKey(sourceCanonicalPath)
    if (sameDirectory) {
      blockers.push({
        code: 'TARGET_DIRECTORY_UNCHANGED',
        message: 'target directory must be different from the source project directory',
      })
    }
    try {
      const info = await stat(canonicalPath)
      if ((info.mode & 0o222) === 0) throw new Error('directory mode has no write bits')
      await access(canonicalPath, constants.W_OK)
      writable = true
    } catch {
      blockers.push({
        code: 'TARGET_DIRECTORY_NOT_WRITABLE',
        message: `target directory is not writable: ${canonicalPath}`,
      })
    }

    const registry = this.workspaceRegistry()
    let workspace = null
    if (registry === null || typeof registry.resolveByPath !== 'function' || typeof registry.create !== 'function') {
      blockers.push({
        code: 'WORKSPACE_REGISTRY_UNAVAILABLE',
        message: 'the workspace registry is unavailable',
      })
    } else if (canonicalPath !== null) {
      try {
        workspace = await registry.resolveByPath(canonicalPath)
      } catch (error) {
        blockers.push({
          code: 'WORKSPACE_REGISTRY_UNAVAILABLE',
          message: `cannot resolve target workspace: ${error instanceof Error ? error.message : String(error)}`,
        })
      }
    }

    const projectIndex = await buildProjectIndex(state.projects, { canonicalizeLegacy: true })
    const existing = canonicalPath === null
      ? undefined
      : findExistingProject(projectIndex, {
        workspaceId: workspace?.id,
        directory,
        directoryKey: canonicalPathKey(canonicalPath),
      })
    if (existing !== undefined && existing.id !== project.id) {
      blockers.push({
        code: 'TARGET_PROJECT_EXISTS',
        message: `target directory or workspace already belongs to project "${existing.id}"`,
      })
    }
    if (workspace?.id !== undefined
      && workspace.id === project.importSource?.workspaceId
      && !sameDirectory) {
      blockers.push({
        code: 'TARGET_PROJECT_EXISTS',
        message: `target workspace "${workspace.id}" is still registered to source project "${project.id}"`,
      })
    }

    const nativeTasks = await this.native.listTasks(project)
    const taskPlan = planMigrationTasks(nativeTasks, state, project.id)
    const nativeTaskIds = new Set(nativeTasks.map(task => task.id))
    taskPlan.counts.deletedSkipped = (Array.isArray(project.taskIds) ? project.taskIds : [])
      .filter(taskId => !nativeTaskIds.has(taskId)).length
    const carryReport = sourceReportCarriesForward(project.report, nativeTasks, state, project.id)
    const reportAvailable = project.report !== undefined && project.report !== null

    return {
      projectId,
      directory,
      canonicalPath,
      basename: basename(canonicalPath ?? directory),
      sameDirectory,
      writable,
      existingProjectId: existing?.id ?? null,
      workspace: {
        workspaceId: workspace?.id ?? null,
        reusable: workspace !== null && workspace !== undefined,
        registrationRequired: workspace === null || workspace === undefined,
      },
      source: {
        projectId: project.id,
        name: project.name,
        directory: project.directory,
        status: project.status,
        archived: projectIsArchived(project),
        workspaceId: project.importSource?.workspaceId ?? null,
        leadSessionId: project.lead?.sessionId ?? null,
        running: running.running,
      },
      tasks: taskPlan.counts,
      report: {
        available: reportAvailable,
        carryAsCurrent: carryReport,
        sourceReportOnly: reportAvailable && !carryReport,
      },
      blockers,
      canMigrate: blockers.length === 0,
    }
  }

  async migrateProjectDirectory(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    const directory = normalizeDirectory(input.directory)
    const migrationId = requireId(input.migrationId, 'migrationId')
    if (input.allowArchivedSource !== undefined && typeof input.allowArchivedSource !== 'boolean') {
      throw invalid('allowArchivedSource must be a boolean')
    }
    const allowArchivedSource = input.allowArchivedSource === true
    const fingerprint = migrationFingerprint(projectId, directory, allowArchivedSource)
    const snapshot = await this.store.read()
    const sourceSnapshot = snapshot.projects.find(candidate => candidate.id === projectId)
    if (sourceSnapshot !== undefined) {
      if (sourceSnapshot.migrationSourceProjectId !== undefined) {
        throw conflict(`project "${projectId}" is already a directory-migration copy`, 'PROJECT_ALREADY_MIGRATED')
      }
      if (sourceSnapshot.directoryMigration?.migrationId !== migrationId
        && (sourceSnapshot.directoryMigration?.state === 'preparing' || sourceSnapshot.directoryMigration?.state === 'staging')) {
        throw conflict(`project "${projectId}" already has a directory migration in progress`, 'MIGRATION_IN_PROGRESS')
      }
    }
    const pending = this.projectMigrations.get(migrationId)
    if (pending !== undefined) {
      if (pending.fingerprint !== fingerprint) {
        throw conflict(`migration id "${migrationId}" is already used for different parameters`, 'MIGRATION_ID_CONFLICT')
      }
      return pending.promise
    }
    const run = this.withProjectLock(projectId, () => this.migrateProjectDirectoryInternal({
      projectId,
      directory,
      migrationId,
      allowArchivedSource,
      fingerprint,
    })).finally(() => {
      if (this.projectMigrations.get(migrationId)?.promise === run) this.projectMigrations.delete(migrationId)
    })
    this.projectMigrations.set(migrationId, { fingerprint, promise: run })
    return run
  }

  async migrateProjectDirectoryInternal({ projectId, directory, migrationId, allowArchivedSource, fingerprint }) {
    const { state, project } = await this.storedProject(projectId)
    const sourceMigration = project.directoryMigration
    if (sourceMigration?.migrationId === migrationId) {
      if (sourceMigration.state === 'superseded') {
        if (sourceMigration.requestFingerprint !== undefined && sourceMigration.requestFingerprint !== fingerprint) {
          throw conflict(`migration id "${migrationId}" is already used for different parameters`, 'MIGRATION_ID_CONFLICT')
        }
        const target = state.projects.find(candidate => candidate.id === sourceMigration.targetProjectId)
        if (target === undefined) {
          throw conflict(`migrated project "${sourceMigration.targetProjectId}" was not found`, 'MIGRATION_NOT_FOUND')
        }
        return this.migrationResult(project, target)
      }
      if (sourceMigration.state === 'preparing' || sourceMigration.state === 'staging') {
        throw conflict(`project "${projectId}" has an unfinished directory migration`, 'MIGRATION_IN_PROGRESS')
      }
      throw conflict(`migration id "${migrationId}" cannot be reused after rollback`, 'MIGRATION_ID_CONFLICT')
    }
    const existingTarget = state.projects.find(candidate => candidate.directoryMigration?.migrationId === migrationId)
    if (existingTarget !== undefined) {
      if (existingTarget.migrationSourceProjectId !== projectId) {
        throw conflict(`migration id "${migrationId}" already belongs to another project`, 'MIGRATION_ID_CONFLICT')
      }
      if (existingTarget.directoryMigration.requestFingerprint !== undefined
        && existingTarget.directoryMigration.requestFingerprint !== fingerprint) {
        throw conflict(`migration id "${migrationId}" is already used for different parameters`, 'MIGRATION_ID_CONFLICT')
      }
      if (existingTarget.status === 'staging') {
        throw conflict(`migration id "${migrationId}" is still staging`, 'MIGRATION_IN_PROGRESS')
      }
      return this.migrationResult(project, existingTarget)
    }
    if (sourceMigration?.state === 'preparing' || sourceMigration?.state === 'staging') {
      throw conflict(`project "${projectId}" already has a directory migration in progress`, 'MIGRATION_IN_PROGRESS')
    }
    if (sourceMigration?.state === 'superseded') {
      throw conflict(
        `project "${projectId}" was already migrated to "${sourceMigration.targetProjectId}"`,
        'PROJECT_MIGRATION_LOCKED',
      )
    }
    if (project.migrationSourceProjectId !== undefined) {
      throw conflict(`project "${projectId}" is already a directory-migration copy`, 'PROJECT_ALREADY_MIGRATED')
    }

    const inspection = await this.inspectProjectMigration({ projectId, directory, allowArchivedSource })
    if (!inspection.canMigrate) throw migrationBlockerError(inspection.blockers[0])
    const nativeTasks = await this.native.listTasks(project)
    const taskPlan = planMigrationTasks(nativeTasks, state, project.id)
    taskPlan.counts.deletedSkipped = inspection.tasks.deletedSkipped
    const carryReport = inspection.report.carryAsCurrent
    const registry = this.workspaceRegistry()
    let workspace = inspection.workspace.workspaceId === null
      ? undefined
      : registry.get(inspection.workspace.workspaceId)
    let workspaceRegistrationCreated = false
    if (workspace === undefined || workspace === null) {
      const before = new Set(registry.list().map(candidate => candidate.id))
      workspace = await registry.create(inspection.canonicalPath, project.name)
      workspaceRegistrationCreated = typeof workspace?.id === 'string' && workspace.id !== ''
        ? !before.has(workspace.id)
        : false
    }
    let target
    try {
      if (workspace === undefined || workspace === null
        || typeof workspace.id !== 'string' || workspace.id === ''
        || typeof workspace.attachSession !== 'function') {
        throw new TeamPluginError(
          'WORKSPACE_ATTACH_FAILED',
          'target workspace does not resolve to the requested canonical directory',
          500,
        )
      }
      let workspaceCanonicalPath = workspace.path
      try {
        workspaceCanonicalPath = await realpath(workspace.path)
      } catch {
        // The validation below reports the stable workspace attachment error.
      }
      if (canonicalPathKey(workspaceCanonicalPath) !== canonicalPathKey(inspection.canonicalPath)) {
        throw new TeamPluginError(
          'WORKSPACE_ATTACH_FAILED',
          'target workspace does not resolve to the requested canonical directory',
          500,
        )
      }

      const now = timestamp()
      target = createMigrationProject(project, {
        directory: inspection.directory,
        directoryKey: canonicalPathKey(inspection.canonicalPath),
        workspaceId: workspace.id,
        migrationId,
        carryReport,
        now,
      })
      target.directoryMigration.state = 'staging'
      target.directoryMigration.requestFingerprint = fingerprint
      target.directoryMigration.createdWorkspaceId = workspaceRegistrationCreated ? workspace.id : null
      target.directoryMigration.workspaceRegistrationCreated = workspaceRegistrationCreated
      target.directoryMigration.taskCounts = taskPlan.counts
      target.directoryMigration.deletedSkipped = taskPlan.counts.deletedSkipped
      const sourceMarker = createSourceMigrationMarker(project, target.id, migrationId, now)
      sourceMarker.state = 'staging'
      sourceMarker.requestFingerprint = fingerprint
      await this.store.mutate(draft => {
        const source = draft.projects.find(candidate => candidate.id === projectId)
        if (source === undefined) throw notFound(`project "${projectId}" was not found`)
        source.directoryMigration = sourceMarker
        source.updatedAt = now
        draft.projects.push(target)
        return target
      })
    } catch (error) {
      if (workspaceRegistrationCreated && typeof workspace?.id === 'string' && workspace.id !== '') {
        await registry.delete(workspace.id).catch(deleteError => {
          const normalized = asTeamPluginError(error)
          normalized.details = {
            ...(normalized.details ?? {}),
            warnings: [`Workspace registration "${workspace.id}" created by this migration could not be removed: ${deleteError instanceof Error ? deleteError.message : String(deleteError)}.`],
          }
          throw normalized
        })
      }
      throw error
    }

    const record = {
      migrationId,
      fingerprint,
      sourceProjectId: projectId,
      targetProjectId: target.id,
      sourceSnapshot: structuredClone(project),
      workspace,
      workspaceRegistrationCreated,
      sessionIds: [],
      nativeTaskIds: [],
      warnings: [],
      committed: false,
    }
    try {
      const lead = await this.createMigrationLeadSession(target, workspace, record)
      // Member owner Sessions are created lazily by ensureMemberOwner on first
      // dispatch. Replay only needs the lead, and eagerly creating every owner
      // would exhaust the subagent tree's shared activation capacity.
      await this.replayMigrationTasks(target, taskPlan, record, lead)
      await this.store.mutate(draft => {
        const source = draft.projects.find(candidate => candidate.id === projectId)
        const copy = draft.projects.find(candidate => candidate.id === target.id)
        if (source === undefined || copy === undefined) {
          throw new TeamPluginError('MIGRATION_STATE_LOST', 'directory migration staging state was lost', 500)
        }
        source.status = 'paused'
        source.autoAdvance = false
        source.migratedToProjectId = copy.id
        source.directoryMigration.state = 'superseded'
        source.directoryMigration.rollbackAvailable = false
        source.directoryMigration.supersededAt = timestamp()
        source.directoryMigration.warnings = record.warnings
        source.updatedAt = timestamp()
        copy.status = 'ready'
        copy.directoryMigration.state = 'ready'
        copy.directoryMigration.rollbackAvailable = true
        copy.directoryMigration.readyAt = timestamp()
        copy.directoryMigration.warnings = record.warnings
        copy.updatedAt = timestamp()
        return copy
      })
      record.committed = true
    } catch (error) {
      if (!record.committed) {
        const warnings = await this.rollbackFailedMigration(record)
        const normalized = asTeamPluginError(error)
        normalized.details = { ...(normalized.details ?? {}), warnings }
        throw normalized
      }
      throw error
    }

    const source = (await this.store.read()).projects.find(candidate => candidate.id === projectId)
    const copy = (await this.store.read()).projects.find(candidate => candidate.id === target.id)
    return this.migrationResult(source, copy)
  }

  async persistMigrationLeadSession(projectId, workspaceId, sessionId, live) {
    const now = timestamp()
    return this.store.mutate(draft => {
      const project = draft.projects.find(candidate => candidate.id === projectId)
      if (project === undefined) throw notFound(`project "${projectId}" was not found`)
      project.lead.sessionId = sessionId
      project.lead.live = live
      const leadMember = project.members.find(member => member.id === project.lead.memberId)
      if (leadMember !== undefined) leadMember.sessionId = sessionId
      project.directoryMigration.createdLeadSessionId = sessionId
      project.importSource.workspaceId = workspaceId
      project.updatedAt = now
      return project
    })
  }

  async createMigrationLeadSession(project, workspace, record) {
    const controller = this.ctx.get?.('sessionController')
    let sessionId
    let agent
    let ownedHandle
    const rememberOwnedHandle = () => {
      if (ownedHandle === undefined) return
      this.leadHandles.set(project.id, { sessionId, handle: ownedHandle })
      record.ownedLeadHandle = ownedHandle
    }
    try {
      if (typeof controller?.create === 'function') {
        const created = await controller.create({ workspaceId: workspace.id })
        sessionId = created?.sessionId
        if (typeof sessionId !== 'string' || sessionId === '') {
          throw new TeamPluginError('SESSION_CLONE_FAILED', 'sessionController.create returned no session id', 500)
        }
        record.sessionIds.push(sessionId)
        await this.persistMigrationLeadSession(project.id, workspace.id, sessionId, false)
        try {
          await workspace.attachSession(sessionId)
        } catch (error) {
          throw new TeamPluginError(
            'WORKSPACE_ATTACH_FAILED',
            `cannot attach migrated lead session "${sessionId}" to workspace "${workspace.id}": ${error instanceof Error ? error.message : String(error)}`,
            500,
            { cause: error },
          )
        }
        if (typeof controller.resolveAgent === 'function') {
          const resolved = await controller.resolveAgent(sessionId)
          if (resolved?.agent === undefined || resolved?.agent === null) {
            const reason = typeof resolved?.error?.message === 'string' ? `: ${resolved.error.message}` : ''
            throw new TeamPluginError(
              'SESSION_CLONE_FAILED',
              `cannot resolve migrated lead session "${sessionId}"${reason}`,
              500,
              { cause: resolved?.error },
            )
          }
          agent = resolved.agent
        } else {
          agent = this.ctx.agents.get(sessionId)
          if (agent === undefined) {
            const selection = this.ctx.agentDefaultModel.currentSelection()
            const resumed = await this.ctx.agents.resume({
              resumeSessionId: sessionId,
              agentOptions: selection,
              setup: (_agentCtx, createdAgent) => this.registerLeadPrompt(createdAgent, project),
            })
            agent = resumed.agent
            ownedHandle = resumed
            rememberOwnedHandle()
          }
        }
      } else {
        const selection = this.ctx.agentDefaultModel.currentSelection()
        if (selection === undefined || selection === null) throw conflict('no default model is selected', 'MODEL_NOT_SELECTED')
        const created = await this.ctx.agents.create({
          sessionId: randomUUID(),
          meta: { cwd: project.directory },
          agentOptions: selection,
          setup: (_agentCtx, createdAgent) => this.registerLeadPrompt(createdAgent, project),
        })
        agent = created.agent
        ownedHandle = created
        sessionId = agent.id
        rememberOwnedHandle()
        record.sessionIds.push(sessionId)
        await this.persistMigrationLeadSession(project.id, workspace.id, sessionId, true)
        try {
          await workspace.attachSession(sessionId)
        } catch (error) {
          throw new TeamPluginError(
            'WORKSPACE_ATTACH_FAILED',
            `cannot attach migrated lead session "${sessionId}" to workspace "${workspace.id}": ${error instanceof Error ? error.message : String(error)}`,
            500,
            { cause: error },
          )
        }
      }
      if (agent.id !== sessionId) {
        throw new TeamPluginError('SESSION_CLONE_FAILED', 'migrated lead agent id does not match its Session id', 500)
      }
      if (!sameWorkspaceCwd(agent.session?.header?.cwd, workspace.path)) {
        throw new TeamPluginError('SESSION_CLONE_FAILED', 'migrated lead Session has the wrong working directory', 500)
      }
      this.registerLeadPrompt(agent, project)
      await this.ctx.agentTeams.setEnabled(agent, true)
      await this.persistMigrationLeadSession(project.id, workspace.id, sessionId, true)
      return agent
    } catch (error) {
      const normalized = asTeamPluginError(error)
      if (normalized.code === 'ATTACH_FAILED') {
        throw new TeamPluginError(
          'WORKSPACE_ATTACH_FAILED',
          `cannot attach migrated lead session to workspace "${workspace.id}": ${normalized.message}`,
          500,
          { cause: error },
        )
      }
      if (normalized.code === 'WORKSPACE_ATTACH_FAILED' || normalized.code === 'SESSION_CLONE_FAILED') throw normalized
      throw new TeamPluginError(
        'SESSION_CLONE_FAILED',
        `cannot create a fresh lead Session for directory migration: ${normalized.message}`,
        500,
        { cause: error },
      )
    }
  }

  async replayMigrationTasks(project, taskPlan, record, lead) {
    const keyToTaskId = new Map()
    const created = new Map()
    for (const item of taskPlan.items) {
      const task = await this.ctx.agentTeams.createTask(lead, {
        subject: item.sourceTask.subject,
        description: item.sourceTask.description,
        blockedBy: item.dependsOn.map(dependencyId => keyToTaskId.get(dependencyId)).filter(Boolean),
        writeScopes: [...item.sourceTask.writeScopes],
      })
      const now = timestamp()
      const meta = cloneMigrationTaskMeta(item.sourceMeta, {
        projectId: project.id,
        taskId: task.id,
        preserveCompleted: item.preserveCompleted,
        now,
      })
      // Copied activity and execution references belong to the source project.
      // Only executions created after this migration may be attributed to the copy.
      meta.executions = []
      keyToTaskId.set(item.sourceTask.id, task.id)
      created.set(task.id, task)
      record.nativeTaskIds.push(task.id)
      await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        if (target === undefined) throw notFound(`project "${project.id}" was not found`)
        target.taskIds.push(task.id)
        target.directoryMigration.taskMap[item.sourceTask.id] = task.id
        target.directoryMigration.nativeTaskIds.push(task.id)
        target.updatedAt = now
        draft.taskMeta[taskMetaKey(project.id, task.id)] = meta
        return target
      })
    }

    const preserved = taskPlan.items.filter(item => item.preserveCompleted)
    const completed = new Set()
    let remaining = [...preserved]
    while (remaining.length > 0) {
      let progressed = false
      for (const item of [...remaining]) {
        if (!item.dependsOn.every(dependencyId => completed.has(keyToTaskId.get(dependencyId)))) continue
        const taskId = keyToTaskId.get(item.sourceTask.id)
        let task = created.get(taskId)
        task = await this.ctx.agentTeams.updateTask(lead, {
          taskId,
          expectedRevision: task.revision,
          action: 'claim',
        })
        task = await this.ctx.agentTeams.updateTask(lead, {
          taskId,
          expectedRevision: task.revision,
          action: 'complete',
        })
        created.set(taskId, task)
        completed.add(taskId)
        remaining = remaining.filter(candidate => candidate !== item)
        progressed = true
      }
      if (!progressed) {
        throw new TeamPluginError(
          'MIGRATION_DEPENDENCY_CYCLE',
          'completed source tasks contain a dependency cycle that cannot be replayed',
          500,
        )
      }
    }
  }

  async migrationResult(source, target) {
    if (source === undefined || target === undefined) {
      throw conflict('directory migration source or target project was not found', 'MIGRATION_NOT_FOUND')
    }
    const sourceOutput = await this.getProject(source.id)
    const targetOutput = await this.getProject(target.id)
    const migration = target.directoryMigration
    const sourceReport = migration?.sourceReport
    const taskMap = structuredClone(migration.taskMap ?? {})
    const sessionMap = {}
    if (typeof source.lead?.sessionId === 'string' && source.lead.sessionId !== ''
      && typeof target.lead?.sessionId === 'string' && target.lead.sessionId !== '') {
      sessionMap[source.lead.sessionId] = target.lead.sessionId
    }
    for (const sourceMember of Array.isArray(source.members) ? source.members : []) {
      const targetMember = target.members.find(candidate => candidate.id === sourceMember.id)
      if (targetMember === undefined) continue
      // Non-lead owners are intentionally absent until first dispatch. Only
      // publish mappings for Sessions that actually exist in the copy.
      const newSessionId = targetMember.teamOwnerSessionId ?? targetMember.sessionId
      if (typeof newSessionId !== 'string' || newSessionId === '') continue
      for (const oldSessionId of [sourceMember.sessionId, sourceMember.teamOwnerSessionId]) {
        if (typeof oldSessionId === 'string' && oldSessionId !== '') sessionMap[oldSessionId] = newSessionId
      }
    }
    return {
      migrationId: migration.migrationId,
      sourceProjectId: source.id,
      targetProjectId: target.id,
      status: migration.state,
      source: sourceOutput,
      project: targetOutput,
      taskMap,
      normalizedTaskIds: Object.values(taskMap),
      sessionMap,
      workspaceId: target.importSource?.workspaceId ?? null,
      taskCounts: structuredClone(migration.taskCounts ?? {}),
      report: {
        available: sourceReport !== undefined && sourceReport !== null,
        carryAsCurrent: target.report !== undefined && target.report !== null,
        sourceReportOnly: sourceReport !== undefined && sourceReport !== null && target.report === undefined,
      },
      rollbackAvailable: migration.rollbackAvailable === true,
      warnings: [...new Set([...(migration.warnings ?? []), ...(source.directoryMigration?.warnings ?? [])])],
    }
  }

  projectDeleteSessionIds(project, state, nativeTasks = []) {
    const sessionIds = new Set()
    const add = sessionId => {
      if (typeof sessionId === 'string' && sessionId !== '') sessionIds.add(sessionId)
    }
    add(project.lead?.sessionId)
    for (const member of Array.isArray(project.members) ? project.members : []) {
      add(member.sessionId)
      add(member.teamOwnerSessionId)
    }
    for (const task of nativeTasks) {
      add(task.ownerId)
      add(task.ownerSessionId)
      add(task.sessionId)
      add(task.workSessionId)
    }
    for (const [key, meta] of Object.entries(state.taskMeta ?? {})) {
      if (!key.startsWith(`${project.id}:`)) continue
      add(meta?.workSessionId)
      add(meta?.teamOwnerSessionId)
      add(meta?.ownerSessionId)
      add(meta?.sessionId)
      for (const execution of Array.isArray(meta?.executions) ? meta.executions : []) {
        add(execution?.sessionId)
        add(execution?.teamOwnerSessionId)
      }
    }
    add(project.directoryMigration?.createdLeadSessionId)
    for (const sessionId of Array.isArray(project.directoryMigration?.createdMemberSessionIds)
      ? project.directoryMigration.createdMemberSessionIds
      : []) add(sessionId)
    add(this.leadHandles.get(project.id)?.sessionId)
    for (const [key, entry] of this.memberHandles) {
      if (key.startsWith(`${project.id}:`)) add(entry.sessionId)
    }
    for (const [key, entry] of this.memberOwnerActivations) {
      if (key.startsWith(`${project.id}:`)) add(entry.sessionId)
    }
    for (const run of this.memberRuns.values()) {
      if (run.projectId !== project.id) continue
      add(run.agentId)
      add(run.workSessionId)
      add(run.teamOwnerSessionId)
    }
    return [...sessionIds]
  }

  clearProjectRuntimeState(projectId) {
    for (const key of [...this.memberStarts.keys()]) {
      if (key.startsWith(`${projectId}:`)) this.memberStarts.delete(key)
    }
    for (const [key, run] of this.memberRuns) {
      if (run.projectId === projectId) this.memberRuns.delete(key)
    }
    this.leadStarts.delete(projectId)
    for (const key of [...this.autoAdvanceDispatchFailures.keys()]) {
      if (this.projectRuntimeKeyBelongsTo(key, projectId)) this.autoAdvanceDispatchFailures.delete(key)
    }
    for (const reminders of [this.autoAdvanceReviewReminders, this.autoAdvanceReturnReminders]) {
      for (const key of [...reminders]) {
        if (this.projectRuntimeKeyBelongsTo(key, projectId)) reminders.delete(key)
      }
    }
    for (const reminders of [
      this.autoAdvanceBlockedReminders,
      this.autoAdvanceAcceptanceReminders,
      this.autoAdvanceCompletions,
      this.autoAdvancePlanning,
    ]) reminders.delete(projectId)
    this.executorMigrations.delete(projectId)
    for (const [migrationId, record] of this.projectMigrations) {
      if (record?.sourceProjectId === projectId || record?.targetProjectId === projectId) {
        this.projectMigrations.delete(migrationId)
      }
    }
  }

  projectRuntimeKeyBelongsTo(key, projectId) {
    if (typeof key !== 'string') return false
    if (key.startsWith(`${projectId}:`)) return true
    try {
      const value = JSON.parse(key)
      return Array.isArray(value) && value[0] === projectId
    } catch {
      return false
    }
  }

  async disposeMigrationResources(projectId, sessionIds, options = {}) {
    const sessionPlural = options.sessionPlural ?? 'Migration-created Sessions'
    const logLabel = options.logLabel ?? 'Migration created Session logs'
    const loggerLabel = options.loggerLabel ?? 'migration-created session'
    const warnings = []
    const failedSessionIds = []
    const retainedSessionIds = [...new Set(sessionIds.filter(sessionId =>
      typeof sessionId === 'string' && sessionId !== ''))]
    const disposedHandles = new Set()
    const disposeHandle = async (handle, sessionId = 'unknown') => {
      if (handle !== undefined && handle !== null) {
        if (disposedHandles.has(handle)) return
        disposedHandles.add(handle)
      }
      try {
        await handle?.dispose()
      } catch {
        failedSessionIds.push(sessionId)
      }
    }
    const lead = this.leadHandles.get(projectId)
    if (lead !== undefined) {
      await disposeHandle(lead.handle, lead.sessionId)
      this.leadHandles.delete(projectId)
    }
    const memberSessionIds = new Set()
    for (const [key, entry] of [...this.memberHandles]) {
      if (!key.startsWith(`${projectId}:`)) continue
      this.memberHandles.delete(key)
      memberSessionIds.add(entry.sessionId)
      await disposeHandle(entry.handle, entry.sessionId)
    }
    for (const key of [...this.memberWorkHandles.keys()]) {
      if (!memberSessionIds.has(key) && !retainedSessionIds.includes(key)) continue
      const entry = this.memberWorkHandles.get(key)
      this.memberWorkHandles.delete(key)
      await disposeHandle(entry?.handle, entry?.sessionId ?? key)
    }
    for (const [key, entry] of [...this.memberOwnerActivations]) {
      if (!key.startsWith(`${projectId}:`)) continue
      this.memberOwnerActivations.delete(key)
      try {
        await entry.activation.dispose()
      } catch {
        failedSessionIds.push(entry.sessionId)
      }
    }
    for (const [key, dispose] of [...this.promptDisposers]) {
      if (!key.includes(`:${projectId}`)) continue
      this.promptDisposers.delete(key)
      try { dispose() } catch { /* Session scope may already be disposed. */ }
    }
    if (failedSessionIds.length > 0) {
      warnings.push(`Session handles that could not be disposed were retained: ${[...new Set(failedSessionIds)].join(', ')}.`)
    }
    if (retainedSessionIds.length > 0) {
      warnings.push(`${logLabel} that were retained: ${retainedSessionIds.join(', ')}.`)
      const registry = this.workspaceRegistry()
      if (typeof registry?.archiveSession !== 'function') {
        warnings.push(`${sessionPlural} could not be archived or stopped because workspaceRegistry.archiveSession is unavailable: ${retainedSessionIds.join(', ')}.`)
        warnings.push(...await this.detachMigrationSessionsFromWorkspaces(registry, retainedSessionIds, {
          sessionPlural,
          loggerLabel,
        }))
        warnings.push(`${sessionPlural} may still be active because archival and stopActivity were unavailable: ${retainedSessionIds.join(', ')}.`)
      } else {
        const failedArchiveSessionIds = []
        for (const sessionId of retainedSessionIds) {
          try {
            await registry.archiveSession(sessionId, { stopActivity: true })
            options.onArchived?.(sessionId)
          } catch (error) {
            failedArchiveSessionIds.push(sessionId)
            this.ctx.logger?.warn?.(
              `dsh-agent-team: failed to archive or stop ${loggerLabel} "${sessionId}": ${String(error)}`,
            )
          }
        }
        if (failedArchiveSessionIds.length > 0) {
          warnings.push(`${sessionPlural} could not be archived or stopped and may still be active: ${failedArchiveSessionIds.join(', ')}.`)
          warnings.push(...await this.detachMigrationSessionsFromWorkspaces(registry, failedArchiveSessionIds, {
            sessionPlural,
            loggerLabel,
          }))
        }
      }
    }
    return warnings
  }

  async detachMigrationSessionsFromWorkspaces(registry, sessionIds, options = {}) {
    const sessionPlural = options.sessionPlural ?? 'Migration-created Sessions'
    const loggerLabel = options.loggerLabel ?? 'migration-created session'
    const retainedSessionIds = [...new Set(sessionIds.filter(sessionId =>
      typeof sessionId === 'string' && sessionId !== ''))]
    if (retainedSessionIds.length === 0) return []
    const warnings = []
    const detachedSessionIds = []
    const failedDetachSessionIds = []
    let workspaces = []
    try {
      const listed = typeof registry?.list === 'function' ? registry.list() : []
      workspaces = Array.isArray(listed) ? listed : []
    } catch (error) {
      warnings.push(`Could not list workspaces while detaching ${sessionPlural}: ${error instanceof Error ? error.message : String(error)}.`)
      this.ctx.logger?.warn?.(
        `dsh-agent-team: failed to list workspaces while detaching ${sessionPlural.toLowerCase()}: ${String(error)}`,
      )
    }
    for (const workspace of workspaces) {
      if (typeof workspace?.detachSession !== 'function') continue
      const workspaceSessionIds = Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []
      for (const sessionId of retainedSessionIds) {
        if (!workspaceSessionIds.includes(sessionId)) continue
        try {
          await workspace.detachSession(sessionId)
          detachedSessionIds.push(sessionId)
        } catch (error) {
          failedDetachSessionIds.push(sessionId)
          this.ctx.logger?.warn?.(
            `dsh-agent-team: failed to detach ${loggerLabel} "${sessionId}" from workspace "${workspace.id}": ${String(error)}`,
          )
        }
      }
    }
    if (detachedSessionIds.length > 0) {
      warnings.push(`${sessionPlural} were detached from workspaces: ${[...new Set(detachedSessionIds)].join(', ')}.`)
    }
    if (failedDetachSessionIds.length > 0) {
      warnings.push(`${sessionPlural} could not be detached from workspaces: ${[...new Set(failedDetachSessionIds)].join(', ')}.`)
    }
    return warnings
  }

  async removeMigrationWorkspace(record) {
    if (!record.workspaceRegistrationCreated) return []
    try {
      await this.workspaceRegistry()?.delete(record.workspace.id)
      return []
    } catch (error) {
      return [`Workspace registration "${record.workspace.id}" created by this migration could not be removed: ${error instanceof Error ? error.message : String(error)}.`]
    }
  }

  async rollbackFailedMigration(record) {
    const warnings = []
    try {
      await this.store.mutate(draft => {
        const targetIndex = draft.projects.findIndex(candidate => candidate.id === record.targetProjectId)
        const target = targetIndex < 0 ? undefined : draft.projects[targetIndex]
        if (targetIndex >= 0) draft.projects.splice(targetIndex, 1)
        const taskIds = new Set([
          ...record.nativeTaskIds,
          ...(target?.directoryMigration?.nativeTaskIds ?? []),
        ])
        for (const taskId of taskIds) delete draft.taskMeta[taskMetaKey(record.targetProjectId, taskId)]
        const source = draft.projects.find(candidate => candidate.id === record.sourceProjectId)
        if (source !== undefined && source.directoryMigration?.migrationId === record.migrationId) {
          const marker = source.directoryMigration
          source.status = marker.sourceStatusBefore
          if (marker.sourceAutoAdvanceBefore === undefined) delete source.autoAdvance
          else source.autoAdvance = marker.sourceAutoAdvanceBefore
          if (marker.sourceDirectoryMigrationBefore === null || marker.sourceDirectoryMigrationBefore === undefined) {
            delete source.directoryMigration
          } else {
            source.directoryMigration = marker.sourceDirectoryMigrationBefore
          }
          if (source.migratedToProjectId === record.targetProjectId) delete source.migratedToProjectId
          source.updatedAt = timestamp()
        }
        return target
      })
    } catch (error) {
      warnings.push(`Could not roll back staging metadata: ${error instanceof Error ? error.message : String(error)}.`)
    }
    warnings.push(...await this.disposeMigrationResources(record.targetProjectId, record.sessionIds))
    warnings.push(...await this.removeMigrationWorkspace(record))
    return warnings
  }

  async rollbackProjectMigration(payload) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    const migrationId = requireId(input.migrationId, 'migrationId')
    return this.withProjectLock(projectId, async () => {
      const { state, project: target } = await this.storedProject(projectId)
      assertMigrationIdMatches(target.directoryMigration, migrationId, projectId)
      if (this.projectMigrations.has(migrationId)) {
        throw conflict(`migration "${migrationId}" is still running`, 'MIGRATION_IN_PROGRESS')
      }
      const source = state.projects.find(candidate => candidate.id === target.directoryMigration.sourceProjectId)
      if (source === undefined) throw notFound(`source project "${target.directoryMigration.sourceProjectId}" was not found`)
      const staging = ['preparing', 'staging'].includes(target.directoryMigration.state)
      if (target.directoryMigration.state === 'activated'
        || !staging && target.directoryMigration.rollbackAvailable !== true
        || this.projectRunning(target).running) {
        throw conflict(
          `migrated project "${projectId}" has already been activated or written and cannot be rolled back`,
          'MIGRATION_ALREADY_ACTIVATED',
        )
      }
      if (!['preparing', 'staging', 'ready'].includes(target.directoryMigration.state)) {
        throw conflict(`migrated project "${projectId}" cannot be rolled back from state "${target.directoryMigration.state}"`, 'MIGRATION_ALREADY_ACTIVATED')
      }
      return this.withProjectLock(source.id, async () => {
        const latest = await this.store.read()
        const sourceLatest = latest.projects.find(candidate => candidate.id === source.id)
        const targetLatest = latest.projects.find(candidate => candidate.id === projectId)
        if (sourceLatest === undefined || targetLatest === undefined) {
          throw conflict('directory migration state changed before rollback', 'MIGRATION_ID_CONFLICT')
        }
        assertMigrationIdMatches(sourceLatest.directoryMigration, migrationId, sourceLatest.id)
        const marker = targetLatest.directoryMigration
        if (!['preparing', 'staging', 'ready'].includes(marker.state)) {
          throw conflict(`migrated project "${projectId}" cannot be rolled back from state "${marker.state}"`, 'MIGRATION_ALREADY_ACTIVATED')
        }
        const sessionIds = [
          ...(typeof targetLatest.lead?.sessionId === 'string' && targetLatest.lead.sessionId !== ''
            ? [targetLatest.lead.sessionId]
            : []),
          ...(typeof marker.createdLeadSessionId === 'string' && marker.createdLeadSessionId !== ''
            ? [marker.createdLeadSessionId]
            : []),
          ...(marker.createdMemberSessionIds ?? []),
          ...(Array.isArray(targetLatest.members) ? targetLatest.members : []).flatMap(member =>
            [member.sessionId, member.teamOwnerSessionId].filter(sessionId =>
              typeof sessionId === 'string' && sessionId !== '')),
        ]
        const record = {
          migrationId,
          workspace: {
            id: marker.createdWorkspaceId
              ?? (marker.workspaceRegistrationCreated === true ? targetLatest.importSource?.workspaceId : null),
          },
          workspaceRegistrationCreated: marker.workspaceRegistrationCreated === true,
          targetProjectId: projectId,
          sourceProjectId: sourceLatest.id,
          sessionIds,
        }
        const now = timestamp()
        await this.store.mutate(draft => {
          const sourceDraft = draft.projects.find(candidate => candidate.id === sourceLatest.id)
          const targetIndex = draft.projects.findIndex(candidate => candidate.id === projectId)
          if (sourceDraft === undefined || targetIndex < 0) {
            throw conflict('directory migration state changed before rollback', 'MIGRATION_ID_CONFLICT')
          }
          draft.projects.splice(targetIndex, 1)
          for (const key of Object.keys(draft.taskMeta)) {
            if (key.startsWith(`${projectId}:`)) delete draft.taskMeta[key]
          }
          sourceDraft.status = marker.sourceStatusBefore
          if (marker.sourceAutoAdvanceBefore === undefined) delete sourceDraft.autoAdvance
          else sourceDraft.autoAdvance = marker.sourceAutoAdvanceBefore
          delete sourceDraft.migratedToProjectId
          sourceDraft.directoryMigration = {
            migrationId,
            state: 'rolled-back',
            sourceProjectId: sourceDraft.id,
            targetProjectId: projectId,
            rollbackAvailable: false,
            rolledBackAt: now,
          }
          sourceDraft.updatedAt = now
          return sourceDraft
        })
        const warnings = [
          ...await this.disposeMigrationResources(projectId, sessionIds),
          ...await this.removeMigrationWorkspace(record),
        ]
        await this.store.mutate(draft => {
          const sourceDraft = draft.projects.find(candidate => candidate.id === sourceLatest.id)
          if (sourceDraft?.directoryMigration?.migrationId === migrationId) {
            sourceDraft.directoryMigration.warnings = warnings
          }
          return sourceDraft
        }).catch(() => {})
        return {
          migrationId,
          sourceProjectId: sourceLatest.id,
          targetProjectId: projectId,
          status: 'rolled-back',
          rolledBack: true,
          source: await this.getProject(sourceLatest.id),
          warnings,
        }
      })
    })
  }

  async submitProjectReport(payload, caller) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, async () => {
      const { project } = await this.storedProject(projectId)
      await this.assertProjectWritable(project)
      this.requireLeadCaller(project, caller)
      const outcome = enumValue(input.outcome, 'outcome', PROJECT_REPORT_OUTCOMES)
      const summary = requireString(input.summary, 'summary', { max: 16_384 })
      const deliverables = stringArray(input.deliverables, 'deliverables')
      const risks = stringArray(input.risks, 'risks')
      const nativeTasks = outcome === 'completed' ? await this.native.listTasks(project) : []
      const now = timestamp()
      await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === projectId)
        if (target === undefined) throw notFound(`project "${projectId}" was not found`)
        if (outcome === 'completed') {
          const allCompleted = nativeTasks.length > 0 && nativeTasks.every(task =>
            isTaskComplete(task, draft.taskMeta[taskMetaKey(project.id, task.id)]))
          if (!allCompleted) {
            throw conflict(
              'a completed project report requires at least one native task and every native task to be completed with all acceptance criteria done and review approved',
              'PROJECT_TASKS_NOT_COMPLETED',
            )
          }
        }
        target.report = { outcome, summary, deliverables, risks, updatedAt: now }
        target.status = outcome === 'completed' ? 'completed' : 'active'
        target.updatedAt = now
        return target
      })
      await this.markProjectMigrationActivated(projectId)
      return { project: await this.getProject(projectId) }
    })
  }

  async addMember(payload, caller) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, async () => {
      const { project } = await this.storedProject(projectId)
      await this.assertProjectWritable(project)
      return this.addMemberInternal(input, caller)
    })
  }

  async addMemberInternal(input, caller) {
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
      await this.markProjectMigrationActivated(project.id)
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
      if (saved.id === member.id) await this.markProjectMigrationActivated(project.id)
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
      if (saved.id === member.id) await this.markProjectMigrationActivated(project.id)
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
    await this.markProjectMigrationActivated(project.id)
    return { project: await this.getProject(project.id), member }
  }

  resolveMember(project, value, { allowLead = true } = {}) {
    if (value === undefined || value === null || value === '') return null
    const reference = requireString(value, 'assignee', { max: 200 })
    const member = project.members.find(candidate =>
      candidate.id === reference
      || candidate.name === reference
      || candidate.sessionId === reference
      || candidate.teamOwnerSessionId === reference)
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
    await this.assertProjectWritable(project)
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
      modelDefaults: project.modelDefaults,
    })
    await this.assertModelRouteAvailable(modelRoute)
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
    await this.markProjectMigrationActivated(project.id)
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
    await this.assertProjectWritable(project)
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
        modelDefaults: project.modelDefaults,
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
    let catalogBody
    for (const item of items) {
      if (catalogBody === undefined && this.modelRouteNeedsCatalog(item.modelRoute)) {
        catalogBody = await this.modelRouter.catalogBody()
      }
      await this.assertModelRouteAvailable(item.modelRoute, catalogBody)
    }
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
    await this.markProjectMigrationActivated(project.id)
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
    await this.assertProjectWritable(project)
    const lead = this.native.requireLiveLead(project)
    const actor = this.requireTeamCaller(project, caller)
    let task = await this.native.getTask(project, input.taskId)
    if (actor.id !== lead.id && task.ownerId !== actor.id) {
      throw forbidden('only the project lead or current task owner may update this task')
    }
    if (input.action === 'complete') {
      throw conflict(
        'direct task completion is not allowed; call team_submit_task to submit delivery and team_review_task with decision="approve" after review',
        'TASK_COMPLETION_REQUIRES_REVIEW',
      )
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
          const member = this.resolveMember(project, input.assigneeMemberId)
          owner = member?.teamOwnerSessionId ?? member?.sessionId ?? undefined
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
      const modelFieldsProvided = input.modelProvider !== undefined || input.model !== undefined
      const modelRequest = modelFieldsProvided ? modelRequestOf(input) : currentMeta.modelRequest
      const modelRoute = this.modelRouter.resolveTaskRoute({
        lead,
        title: nextTitle,
        description: nextDescription,
        taskType,
        modelProvider: modelRequest?.provider ?? undefined,
        model: modelRequest?.model ?? undefined,
        modelDefaults: project.modelDefaults,
      })
      routeInfo = {
        taskType,
        modelRoute,
        ...(routingFieldsProvided ? { modelRequest } : {}),
      }
      await this.assertModelRouteAvailable(modelRoute)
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
      await this.markProjectMigrationActivated(project.id)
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
      if (input.action === 'reopen') {
        target.reviewStatus = 'none'
        target.feedback = ''
        delete target.nativeCompletionPending
      }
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
    await this.markProjectMigrationActivated(project.id)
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

  memberHandleKey(projectId, memberId) {
    return `${projectId}:${memberId}`
  }

  archivedSessionIds() {
    const archived = this.ctx.get?.('workspaceRegistry')?.archivedSessionIds
    return Array.isArray(archived) ? archived : []
  }

  selectMemberModel(agent, selection) {
    if (selection === undefined || selection === null) return
    const current = agent.model?.current?.()
    if (current !== undefined
      && current.provider === selection.provider
      && current.model === selection.model
      && current.reasoningEffort === selection.reasoningEffort) {
      return
    }
    if (typeof agent.model?.select !== 'function') {
      throw new TeamPluginError('MEMBER_MODEL_UNAVAILABLE', 'member agent model selection is unavailable', 503)
    }
    agent.model.select({ ...selection })
  }

  modelSelectionForRoute(modelRoute, lead) {
    const selection = modelRoute.executor === 'chat'
      ? modelRoute
      : modelRoute.orchestrationModel ?? lead?.model?.current?.() ?? this.ctx.agentDefaultModel.currentSelection()
    return {
      provider: selection.provider,
      model: selection.model,
      ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
    }
  }

  async blockModelRoute(projectId, task, routeInfo, actorId, message) {
    const now = timestamp()
    await this.store.mutate(draft => {
      const key = taskMetaKey(projectId, task.id)
      const target = draft.taskMeta[key] ?? defaultTaskMeta(projectId, task.id, now)
      applyModelRoute(target, routeInfo, now)
      appendActivity(target, actorId, 'blocked', message, now)
      draft.taskMeta[key] = target
      const project = draft.projects.find(candidate => candidate.id === projectId)
      if (project !== undefined) project.updatedAt = now
    })
    await this.markProjectMigrationActivated(projectId)
  }

  registerMemberPrompt(agent, project, member, persona, docPath = memberDocPath(member, project)) {
    const key = `${agent.id}:member:${project.id}:${member.id}`
    if (this.promptDisposers.has(key)) return
    const dispose = agent.ctx.systemPrompt.section({
      name: `dsh-agent-team:member:${project.id}:${member.id}`,
      order: agent.ctx.systemPrompt.getSectionOrder('TEAM_POLICY'),
      text: memberSystemPrompt(project, member, persona, docPath),
    })
    this.promptDisposers.set(key, dispose)
  }

  async persistMemberTeamOwner(project, member, sessionId) {
    const now = timestamp()
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      if (target === undefined) throw notFound(`project "${project.id}" was not found`)
      const targetMember = target.members.find(candidate => candidate.id === member.id)
      if (targetMember === undefined) throw notFound(`member "${member.id}" was not found in project "${project.id}"`)
      targetMember.teamOwnerSessionId = sessionId
      target.updatedAt = now
      return targetMember
    })
    member.teamOwnerSessionId = sessionId
  }

  async persistMemberWorkspaceSession(project, member, sessionId, teamOwnerSessionId = member.teamOwnerSessionId) {
    const now = timestamp()
    await this.store.mutate(draft => {
      const target = draft.projects.find(candidate => candidate.id === project.id)
      if (target === undefined) throw notFound(`project "${project.id}" was not found`)
      const targetMember = target.members.find(candidate => candidate.id === member.id)
      if (targetMember === undefined) throw notFound(`member "${member.id}" was not found in project "${project.id}"`)
      targetMember.sessionId = sessionId
      if (teamOwnerSessionId !== undefined) targetMember.teamOwnerSessionId = teamOwnerSessionId
      target.updatedAt = now
      return targetMember
    })
    member.sessionId = sessionId
    if (teamOwnerSessionId !== undefined) member.teamOwnerSessionId = teamOwnerSessionId
  }

  async disposeOwnedMemberHandle(projectId, memberId, sessionId) {
    const key = this.memberHandleKey(projectId, memberId)
    const latest = this.memberHandles.get(key)
    const owned = sessionId === undefined
      ? latest
      : this.memberWorkHandles.get(sessionId)
        ?? (latest?.sessionId === sessionId ? latest : undefined)
    if (owned === undefined) return
    if (sessionId === undefined || latest?.sessionId === sessionId) this.memberHandles.delete(key)
    if (sessionId !== undefined) this.memberWorkHandles.delete(sessionId)
    try { await owned.handle.dispose() } catch { /* replacement must still proceed */ }
  }

  continuableMemberOwner(agent, lead) {
    if (agent === undefined || agent === null || agent.id === lead.id) return false
    try {
      return this.ctx.subagents.rootOf(agent) === lead
    } catch {
      return false
    }
  }

  async disposeOwnedMemberActivation(projectId, memberId) {
    const key = this.memberHandleKey(projectId, memberId)
    const owned = this.memberOwnerActivations.get(key)
    if (owned === undefined) return
    this.memberOwnerActivations.delete(key)
    try { await owned.activation.dispose() } catch { /* replacement must still proceed */ }
  }

  async ensureMemberOwner(project, member, lead, signal) {
    const archived = this.archivedSessionIds()
    const storedOwnerId = typeof member.teamOwnerSessionId === 'string' ? member.teamOwnerSessionId : ''
    let owner = storedOwnerId === '' ? undefined : this.ctx.agents.get(storedOwnerId)
    if (owner !== undefined && (archived.includes(owner.id) || !this.continuableMemberOwner(owner, lead))) {
      owner = undefined
    }
    if (owner === undefined && typeof member.sessionId === 'string' && member.sessionId !== storedOwnerId) {
      const legacy = this.ctx.agents.get(member.sessionId)
      if (legacy !== undefined && !archived.includes(legacy.id) && this.continuableMemberOwner(legacy, lead)) {
        owner = legacy
      }
    }
    if (owner !== undefined) {
      if (member.teamOwnerSessionId !== owner.id) await this.persistMemberTeamOwner(project, member, owner.id)
      return { sessionId: owner.id, activation: this.memberOwnerActivations.get(this.memberHandleKey(project.id, member.id))?.activation }
    }

    await this.disposeOwnedMemberActivation(project.id, member.id)
    let activation
    try {
      activation = await this.ctx.subagents.startActivation({
        provider: this.config.subagentProvider,
        label: `${member.name}: native team owner`.slice(0, 120),
        prompt: [{
          type: 'text',
          text: `You are the native Agent Teams ownership proxy for member "${member.name}". Do not execute tasks, inspect or modify files, or produce delivery. The member works in a separate standalone Session; the Host manages ownership and submission. Remain idle.`,
        }],
        parent: lead,
        signal,
      })
    } catch (error) {
      const normalized = asTeamPluginError(error)
      let capacity
      try {
        capacity = typeof this.ctx.subagents.capacityOf === 'function'
          ? this.ctx.subagents.capacityOf(lead)
          : undefined
      } catch {
        // The original activation failure remains the actionable diagnosis.
      }
      if (normalized.code === 'ACTIVATION_LIMIT_REACHED') {
        const occupied = capacity === undefined ? '' : ` (occupied ${capacity.running}/${capacity.limit})`
        throw new TeamPluginError(
          'MEMBER_OWNER_CAPACITY_EXCEEDED',
          `cannot create native team owner for member "${member.name}" in project "${project.id}": subagent activation capacity is exhausted${occupied}; free a subagent activation slot before dispatching again`,
          409,
          { cause: error, capacity },
        )
      }
      throw new TeamPluginError(
        'MEMBER_OWNER_CREATE_FAILED',
        `cannot create native team owner for member "${member.name}" in project "${project.id}": ${normalized.message}`,
        normalized.status,
        { cause: error, causeCode: normalized.code },
      )
    }
    this.memberOwnerActivations.set(this.memberHandleKey(project.id, member.id), { sessionId: activation.childId, activation })
    void activation.result.catch(() => {})
    await this.persistMemberTeamOwner(project, member, activation.childId)
    return { sessionId: activation.childId, activation }
  }

  ensureMemberAgent(project, member, workspace, selection, options = {}) {
    const memberKey = this.memberHandleKey(project.id, member.id)
    const key = options.forceNew === true
      ? `${memberKey}:new:${randomUUID()}`
      : `${memberKey}:work:${options.workSessionId ?? member.sessionId ?? ''}`
    const pending = this.memberStarts.get(key)
    if (pending !== undefined) return pending
    const run = this.ensureMemberAgentInternal(project, member, workspace, selection, options).finally(() => {
      if (this.memberStarts.get(key) === run) this.memberStarts.delete(key)
    })
    this.memberStarts.set(key, run)
    return run
  }

  async ensureMemberAgentInternal(project, member, workspace, selection, options) {
    this.assertActive()
    const key = this.memberHandleKey(project.id, member.id)
    if (selection === undefined || selection === null) throw conflict('no lead chat model is selected', 'MODEL_NOT_SELECTED')
    const persona = options.persona === undefined
      ? await this.expertPersonaFor(member, await this.store.read())
      : options.persona
    const docPath = options.docPath ?? memberDocPath(member, project)
    const workSessionTitle = options.workSessionTitle
      ?? (options.task === undefined ? undefined : taskSessionTitle(member, options.task))
    const lead = this.native.liveAgent(project)
    if (lead === undefined) throw conflict(`project "${project.id}" has no live lead; call startLead first`, 'LEAD_NOT_LIVE')
    const owner = await this.ensureMemberOwner(project, member, lead, options.signal ?? new AbortController().signal)
    const prepare = agent => {
      this.registerMemberPrompt(agent, project, member, persona, docPath)
      this.selectMemberModel(agent, selection)
    }
    const requestedSessionId = options.forceNew === true
      ? null
      : typeof options.workSessionId === 'string' && options.workSessionId !== ''
        ? options.workSessionId
        : typeof member.sessionId === 'string'
          && member.sessionId !== ''
          ? member.sessionId
          : null
    const previousSessionId = requestedSessionId !== null && requestedSessionId !== owner.sessionId
      ? requestedSessionId
      : null
    const archived = this.archivedSessionIds()
    let agent
    let ownedHandle
    let resumeSessionId

    if (previousSessionId !== null && !archived.includes(previousSessionId)) {
      agent = this.ctx.agents.get(previousSessionId)
      if (agent !== undefined) {
        if (standaloneHeader(agent.session?.header)
          && sameWorkspaceCwd(agent.session?.header?.cwd, workspace.path)) {
          prepare(agent)
        } else {
          agent = undefined
        }
      } else {
        let header
        try {
          const data = await this.ctx.sessionData.open(previousSessionId, { mode: 'read' })
          header = data?.header
        } catch {
          header = undefined
        }
        if (standaloneHeader(header) && sameWorkspaceCwd(header.cwd, workspace.path)) {
          resumeSessionId = previousSessionId
          await workspace.attachSession(resumeSessionId)
        }
      }
    }

    if (agent === undefined && resumeSessionId === undefined && options.forceNew !== true) {
      await this.disposeOwnedMemberHandle(project.id, member.id, previousSessionId)
    }

    if (agent === undefined) {
      if (resumeSessionId !== undefined) {
        ownedHandle = await this.ctx.agents.resume({
          resumeSessionId,
          agentOptions: { ...selection },
          setup: (_agentCtx, createdAgent) => prepare(createdAgent),
        })
      } else {
        ownedHandle = await this.ctx.agents.create({
          sessionId: randomUUID(),
          meta: { cwd: project.directory },
          agentOptions: { ...selection },
          setup: (_agentCtx, createdAgent) => prepare(createdAgent),
        })
        try {
          await workspace.attachSession(ownedHandle.agent.id)
        } catch (error) {
          await ownedHandle.dispose().catch(() => {})
          throw error
        }
      }
      agent = ownedHandle.agent
      const owned = { sessionId: agent.id, handle: ownedHandle }
      this.memberHandles.set(key, owned)
      this.memberWorkHandles.set(agent.id, owned)
    } else {
      const attached = Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(agent.id)
      if (!attached) await workspace.attachSession(agent.id)
    }

    await this.persistMemberWorkspaceSession(project, member, agent.id, owner.sessionId)
    if (workSessionTitle !== undefined) {
      await this.renameMemberWorkSession(agent.id, workSessionTitle, member, options.task)
    }
    return { agent, ownedHandle, sessionId: agent.id, teamOwnerSessionId: owner.sessionId }
  }

  async renameMemberWorkSession(sessionId, title, member, task) {
    const controller = this.ctx.get?.('sessionController')
    if (typeof controller?.rename !== 'function') {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: sessionController.rename is unavailable; keeping task session "${sessionId}" for task "${task?.id ?? 'unknown'}" unnamed`,
      )
      return
    }
    try {
      await controller.rename({ sessionId, title })
    } catch (error) {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: failed to rename task session "${sessionId}" for task "${task?.id ?? 'unknown'}" and member "${member?.name ?? 'member'}": ${String(error)}`,
      )
    }
  }

  async renameLeadSession(sessionId, project) {
    const controller = this.ctx.get?.('sessionController')
    if (typeof controller?.rename !== 'function') {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: sessionController.rename is unavailable; keeping lead session "${sessionId}" for project "${project?.id ?? 'unknown'}" unnamed`,
      )
      return
    }
    try {
      await controller.rename({ sessionId, title: leadSessionTitle(project) })
    } catch (error) {
      this.ctx.logger?.warn?.(
        `dsh-agent-team: failed to rename lead session "${sessionId}" for project "${project?.id ?? 'unknown'}": ${String(error)}`,
      )
    }
  }

  async renameExistingLeadSessions() {
    this.assertActive()
    const state = await this.store.read()
    const archivedSessionIds = new Set(this.archivedSessionIds())
    for (const project of state.projects) {
      if (this.disposed) return
      if (['preparing', 'staging', 'superseded'].includes(project.directoryMigration?.state)) continue
      try {
        const sessionId = project.lead?.sessionId
        if (typeof sessionId !== 'string' || sessionId === '' || archivedSessionIds.has(sessionId)) continue
        if (this.ctx.agents.get(sessionId) === undefined) continue
        await this.renameLeadSession(sessionId, project)
      } catch (error) {
        this.ctx.logger?.warn?.(
          `dsh-agent-team: failed to rename existing lead session for project "${project?.id ?? 'unknown'}": ${String(error)}`,
        )
      }
    }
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
    const run = this.withProjectLock(projectId, () => this.startLeadInternal(projectId)).finally(() => {
      if (this.leadStarts.get(projectId) === run) this.leadStarts.delete(projectId)
    })
    this.leadStarts.set(projectId, run)
    return run
  }

  async startLeadInternal(projectId) {
    const { project } = await this.storedProject(projectId)
    const migration = project.directoryMigration
    const migrationStart = typeof project.migrationSourceProjectId === 'string'
      && project.migrationSourceProjectId !== ''
      && project.status === 'ready'
      && (migration?.state === 'ready' || migration?.state === 'activated')
    const migrationBootstrapPending = migrationStart
      && (typeof migration?.leadBootstrapSentAt !== 'string' || migration.leadBootstrapSentAt === '')
    const migrationSnapshot = migrationStart
      ? { status: project.status, migration: structuredClone(migration) }
      : null
    await this.assertProjectWritable(project)
    let agent = this.native.liveAgent(project)
    let ownedHandle
    let agentStarted = false
    let shouldFollowup = migrationBootstrapPending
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
      agentStarted = true
      shouldFollowup = migrationStart ? migrationBootstrapPending : true
    }

    let wasEnabled = false
    let followupRequested = false
    let migrationActivated = false
    try {
      wasEnabled = this.ctx.agentTeams.isEnabled(agent)
      await this.ctx.agentTeams.setEnabled(agent, true)
      const savedProject = await this.store.mutate(draft => {
        const target = draft.projects.find(candidate => candidate.id === project.id)
        target.lead.sessionId = agent.id
        target.lead.live = true
        const leadMember = target.members.find(member => member.id === target.lead.memberId)
        if (leadMember !== undefined) leadMember.sessionId = agent.id
        target.updatedAt = timestamp()
        return target
      })
      await this.renameLeadSession(agent.id, savedProject)
      if (ownedHandle !== undefined) this.leadHandles.set(project.id, { sessionId: agent.id, handle: ownedHandle })
      if (migrationStart) {
        const activated = await this.markProjectMigrationActivated(projectId, {
          activate: true,
          ...(migrationBootstrapPending ? { leadBootstrapSentAt: timestamp() } : {}),
        })
        if (activated === null) {
          throw conflict(
            `project "${project.id}" changed while its migration lead was starting`,
            'MIGRATION_BOOTSTRAP_STATE_CHANGED',
          )
        }
        migrationActivated = true
      }
      followupRequested = shouldFollowup || (!wasEnabled && !migrationStart)
      if (followupRequested) {
        const text = migrationStart ? migrationLeadInstruction(project) : initialLeadInstruction(project)
        try {
          agent.followup({
            id: randomUUID(),
            role: 'user',
            source: { kind: 'user' },
            content: [{ type: 'text', text }],
          })
        } catch (error) {
          if (migrationActivated) {
            try {
              await this.restoreProjectMigrationBootstrap(projectId, migrationSnapshot)
            } catch (rollbackError) {
              const detail = rollbackError instanceof Error ? rollbackError.message : String(rollbackError)
              this.ctx.logger?.error?.(
                `dsh-agent-team: failed to restore migration bootstrap state for project "${project.id}" after followup failed: ${detail}`,
              )
              throw new TeamPluginError(
                'MIGRATION_BOOTSTRAP_ROLLBACK_FAILED',
                `lead bootstrap followup failed for project "${project.id}" and restoring its pre-start migration snapshot also failed (${detail}); the project remains active with rollback disabled`,
                500,
                { cause: error, rollbackError },
              )
            }
          }
          throw error
        }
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
    return { project: output, lead: output.lead, started: agentStarted || followupRequested || !wasEnabled }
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
    await this.assertProjectWritable(project)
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
    const modelFieldsProvided = input.modelProvider !== undefined || input.model !== undefined
    const modelRequest = modelFieldsProvided ? modelRequestOf(input) : storedMeta.modelRequest
    let modelRoute = this.modelRouter.resolveTaskRoute({
      lead,
      title: task.subject,
      description: task.description,
      taskType,
      modelProvider: modelRequest?.provider ?? undefined,
      model: modelRequest?.model ?? undefined,
      modelDefaults: project.modelDefaults,
    })
    let routeInfo = { taskType, modelRoute, ...(routingFieldsProvided ? { modelRequest } : {}) }
    try {
      await this.assertModelRouteAvailable(modelRoute)
    } catch (error) {
      if (asTeamPluginError(error).code !== 'MODEL_ROUTE_UNAVAILABLE') throw error
      await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Dispatch blocked: ${error.message}`)
      throw error
    }
    if (modelRoute.status === 'unavailable') {
      await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Dispatch blocked: ${modelRoute.reason}`)
      throw conflict(modelRoute.reason, 'MODEL_ROUTE_UNAVAILABLE')
    }

    const workspace = await this.ensureProjectWorkspace(project)
    const selection = this.modelSelectionForRoute(modelRoute, lead)
    const currentMemberAgent = typeof member.sessionId === 'string' ? this.ctx.agents.get(member.sessionId) : undefined
    if (currentMemberAgent?.status === 'running'
      || [...this.memberRuns.values()].some(run => run.teamOwnerSessionId === member.teamOwnerSessionId)) {
      throw conflict(`member "${member.name}" already has an active standalone session task`, 'MEMBER_BUSY')
    }
    const workSessionTitle = taskSessionTitle(member, task)
    const ensured = await this.ensureMemberAgent(project, member, workspace, selection, {
      persona: expertPersona,
      docPath: memberDocPath(member, project),
      task,
      workSessionTitle,
      forceNew: true,
    })
    const { agent: memberAgent, teamOwnerSessionId } = ensured
    if (memberAgent.status === 'running'
      || [...this.memberRuns.values()].some(run => run.teamOwnerSessionId === teamOwnerSessionId)) {
      await ensured.ownedHandle?.dispose().catch(() => {})
      throw conflict(`member "${member.name}" already has an active standalone session task`, 'MEMBER_BUSY')
    }
    if (MEDIA_TASK_TYPES.includes(taskType)) {
      let memberRoute
      try {
        memberRoute = this.modelRouter.resolveTaskRoute({
          lead,
          title: task.subject,
          description: task.description,
          taskType,
          modelProvider: modelRequest?.provider ?? undefined,
          model: modelRequest?.model ?? undefined,
          modelDefaults: project.modelDefaults,
          toolsAgent: memberAgent,
        })
      } catch (error) {
        memberRoute = {
          ...modelRoute,
          status: 'unavailable',
          reason: error instanceof Error ? error.message : String(error),
        }
      }
      if (memberRoute.status === 'unavailable') {
        await ensured.ownedHandle?.dispose().catch(() => {})
        modelRoute = memberRoute
        routeInfo = { ...routeInfo, modelRoute }
        await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Dispatch blocked: ${memberRoute.reason}`)
        throw conflict(memberRoute.reason, 'MODEL_ROUTE_UNAVAILABLE')
      }
      try {
        await this.assertModelRouteAvailable(memberRoute)
      } catch (error) {
        await ensured.ownedHandle?.dispose().catch(() => {})
        if (asTeamPluginError(error).code !== 'MODEL_ROUTE_UNAVAILABLE') throw error
        modelRoute = { ...memberRoute, status: 'unavailable', reason: error.message }
        routeInfo = { ...routeInfo, modelRoute }
        await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Dispatch blocked: ${error.message}`)
        throw error
      }
      modelRoute = memberRoute
      routeInfo = { ...routeInfo, modelRoute }
      this.selectMemberModel(memberAgent, this.modelSelectionForRoute(modelRoute, lead))
    }
    const activationSignal = signal ?? new AbortController().signal
    let assigned
    try {
      assigned = await this.ctx.agentTeams.updateTask(lead, {
        taskId: task.id,
        expectedRevision: task.revision,
        action: 'reassign',
        owner: teamOwnerSessionId,
      }, activationSignal)
    } catch (error) {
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
        target.workSessionId = memberAgent.id
        target.workSessionTitle = workSessionTitle
        recordMemberExecution(target, {
          sessionId: memberAgent.id,
          teamOwnerSessionId,
          memberId: member.id,
          startedAt: now,
          endedAt: null,
          originProjectId: project.id,
        }, now)
        target.reviewStatus = 'none'
        target.feedback = ''
        appendActivity(target, lead.id, 'dispatched', `Dispatched to ${member.name} (work ${memberAgent.id}; owner ${teamOwnerSessionId})`, now)
        target.updatedAt = now
        draft.taskMeta[key] = target
        const targetProject = draft.projects.find(candidate => candidate.id === project.id)
        const targetMember = targetProject.members.find(candidate => candidate.id === member.id)
        if (targetMember !== undefined) {
          targetMember.sessionId = memberAgent.id
          targetMember.teamOwnerSessionId = teamOwnerSessionId
        }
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
      throw error
    }
    try {
      this.startMemberRun(project, assigned, memberAgent, dispatchInstruction(
        project,
        assigned,
        member,
        meta.acceptance,
        modelRoute,
        memberDocPath(member, project),
      ), teamOwnerSessionId, memberAgent.id)
    } catch (error) {
      await this.ctx.agentTeams.updateTask(lead, {
        taskId: assigned.id,
        expectedRevision: assigned.revision,
        action: 'release',
      }, activationSignal).catch(() => {})
      throw error
    }
    await this.markProjectMigrationActivated(project.id)
    return {
      task: mergeTask(project, assigned, meta),
      projectId: project.id,
      childId: memberAgent.id,
      sessionId: memberAgent.id,
      workSessionId: memberAgent.id,
      workSessionTitle,
      teamOwnerSessionId,
    }
  }

  startMemberRun(project, task, agent, text, teamOwnerSessionId = task.ownerId, workSessionId = agent.id) {
    const message = {
      id: randomUUID(),
      role: 'user',
      source: { kind: 'user' },
      content: [{ type: 'text', text }],
    }
    const fromSeq = Number.isSafeInteger(agent.session?.seq) ? agent.session.seq + 1 : 0
    agent.followup(message)
    const key = `${project.id}:${task.id}:${agent.id}:${message.id}`
    const run = { key, projectId: project.id, taskId: task.id, agentId: agent.id, workSessionId, teamOwnerSessionId, messageId: message.id, fromSeq, agent }
    this.memberRuns.set(key, run)
    void this.collectMemberRun(run).catch(error => {
      this.ctx.logger?.warn?.(`dsh-agent-team: member result handling failed: ${String(error)}`)
    })
    return message.id
  }

  async collectMemberRun(run) {
    try {
      await run.agent.whenIdle()
      if (this.disposed) return
      const events = await run.agent.session.readEvents(run.fromSeq)
      if (this.disposed) return
      const submission = memberSubmissionFromEvents(events)
      if (submission.error !== undefined) {
        await this.failMemberTask(run.projectId, run.taskId, run.teamOwnerSessionId, submission.error, run.workSessionId)
        return
      }
      try {
        await this.submitMemberTask(run.projectId, run.teamOwnerSessionId, run.taskId, submission, run.workSessionId)
      } catch (error) {
        if (error?.code !== 'TASK_ALREADY_SUBMITTED') throw error
      }
    } catch (error) {
      if (!this.disposed) {
        await this.failMemberTask(
          run.projectId,
          run.taskId,
          run.teamOwnerSessionId,
          error instanceof Error ? error.message : String(error),
          run.workSessionId,
        )
      }
    } finally {
      this.memberRuns.delete(run.key)
    }
  }

  async failMemberTask(projectId, taskId, teamOwnerSessionId, reason, actorId = teamOwnerSessionId) {
    if (this.disposed) return
    let project
    try {
      ({ project } = await this.storedProject(projectId))
    } catch {
      return
    }
    await this.assertProjectWritable(project)
    let task
    try {
      task = await this.native.getTask(project, taskId)
    } catch {
      return
    }
    if (task.status !== 'in_progress' || task.ownerId !== teamOwnerSessionId) return
    const lead = this.native.liveAgent(project)
    if (lead !== undefined) {
      try {
        await this.ctx.agentTeams.updateTask(lead, {
          taskId,
          expectedRevision: task.revision,
          action: 'release',
        })
      } catch {
        // Metadata still records the blocked outcome if native state changed concurrently.
      }
    }
    const now = timestamp()
    await this.store.mutate(draft => {
      const key = taskMetaKey(projectId, taskId)
      const meta = draft.taskMeta[key] ?? defaultTaskMeta(projectId, taskId, now)
      meta.evidence.push({ id: randomUUID(), type: 'member-error', value: reason, createdAt: now })
      meta.reviewStatus = 'blocked'
      meta.feedback = reason
      closeMemberExecution(meta, actorId, now)
      appendActivity(meta, actorId, 'blocked', `Member session failed: ${reason}`, now)
      meta.updatedAt = now
      draft.taskMeta[key] = meta
      const target = draft.projects.find(candidate => candidate.id === projectId)
      if (target !== undefined) target.updatedAt = now
    })
    await this.markProjectMigrationActivated(projectId)
  }

  async submitTaskDelivery(project, task, actorId, submission, { automatic = false } = {}) {
    if (task.status !== 'in_progress') throw conflict(`task "${task.id}" is not in progress`, 'TASK_NOT_IN_PROGRESS')
    const key = taskMetaKey(project.id, task.id)
    const currentState = await this.store.read()
    const current = currentState.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
    if (current.reviewStatus === 'pending' || current.reviewStatus === 'approved') {
      throw conflict(`task "${task.id}" has already been submitted`, 'TASK_ALREADY_SUBMITTED')
    }
    const evidence = normalizeEvidence(submission.evidence, { required: true })
    const acceptance = applyCriteria(current.acceptance, submission.criteriaIds)
    const now = timestamp()
    const meta = await this.store.mutate(draft => {
      const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
      if (target.reviewStatus === 'pending' || target.reviewStatus === 'approved') {
        throw conflict(`task "${task.id}" has already been submitted`, 'TASK_ALREADY_SUBMITTED')
      }
      target.acceptance = acceptance
      target.evidence.push(...evidence)
      target.reviewStatus = 'pending'
      closeMemberExecution(target, actorId, now)
      appendActivity(
        target,
        actorId,
        'submitted',
        automatic ? 'Member JSON delivery auto-submitted for lead review' : 'Delivery submitted for lead review',
        now,
      )
      target.updatedAt = now
      draft.taskMeta[key] = target
      const targetProject = draft.projects.find(candidate => candidate.id === project.id)
      targetProject.updatedAt = now
      return target
    })
    await this.markProjectMigrationActivated(project.id)
    return { task: mergeTask(project, task, meta), projectId: project.id }
  }

  async submitMemberTask(projectId, teamOwnerSessionId, taskId, submission, workSessionId = teamOwnerSessionId) {
    const { project } = await this.storedProject(projectId)
    await this.assertProjectWritable(project)
    const task = await this.native.getTask(project, taskId)
    if (task.status !== 'in_progress') throw conflict(`task "${task.id}" is not in progress`, 'TASK_NOT_IN_PROGRESS')
    if (task.ownerId !== teamOwnerSessionId) {
      throw forbidden(`session "${teamOwnerSessionId}" is not the current owner of task "${task.id}"`)
    }
    return this.submitTaskDelivery(project, task, workSessionId, submission, { automatic: true })
  }

  async submitTask(payload, caller, signal) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, async () => {
      const { project } = await this.storedProject(projectId)
      await this.assertProjectWritable(project)
      const actor = caller ?? this.native.requireLiveLead(project)
      const task = await this.native.getTask(project, input.taskId)
      assertRevision(task, expectedRevisionOf(input))
      if (actor.id !== project.lead.sessionId && task.ownerId !== actor.id) {
        throw forbidden('only the assigned team member or project lead may submit this task')
      }
      return this.submitTaskDelivery(project, task, actor.id, {
        evidence: input.evidence,
        criteriaIds: input.criteriaIds,
      })
    })
  }

  async scheduleMemberRework(project, task, meta) {
    const member = project.members.find(candidate => candidate.teamOwnerSessionId === task.ownerId)
      ?? project.members.find(candidate => candidate.sessionId === task.ownerId)
    if (member === undefined) return false
    const teamOwnerSessionId = member.teamOwnerSessionId ?? task.ownerId
    if (task.ownerId !== teamOwnerSessionId) return false
    const lead = this.native.liveAgent(project)
    if (lead === undefined) return false
    const taskType = meta.modelRoute?.taskType ?? meta.taskType ?? normalizeTaskType(undefined, task.subject, task.description)
    const modelRequest = meta.modelRequest
    let modelRoute
    try {
      modelRoute = this.modelRouter.resolveTaskRoute({
        lead,
        title: task.subject,
        description: task.description,
        taskType,
        modelProvider: modelRequest?.provider ?? undefined,
        model: modelRequest?.model ?? undefined,
        modelDefaults: project.modelDefaults,
      })
    } catch (error) {
      modelRoute = {
        status: 'unavailable',
        taskType,
        executor: MEDIA_TASK_TYPES.includes(taskType) ? 'tool' : 'chat',
        reason: error instanceof Error ? error.message : String(error),
      }
    }
    try {
      await this.assertModelRouteAvailable(modelRoute)
    } catch (error) {
      if (asTeamPluginError(error).code !== 'MODEL_ROUTE_UNAVAILABLE') throw error
      modelRoute = { ...modelRoute, status: 'unavailable', reason: error.message }
    }
    let routeInfo = { taskType, modelRoute, ...(modelRequest === undefined ? {} : { modelRequest }) }
    if (modelRoute.status === 'unavailable') {
      await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Rework blocked: ${modelRoute.reason}`)
      return false
    }
    let workSessionId = meta.workSessionId ?? member.sessionId
    let agent = typeof workSessionId === 'string' ? this.ctx.agents.get(workSessionId) : undefined
    let ensured
    if (agent === undefined
      || !standaloneHeader(agent.session?.header)
      || !sameWorkspaceCwd(agent.session?.header?.cwd, project.directory)) {
      const workspace = await this.ensureProjectWorkspace(project)
      const selection = this.modelSelectionForRoute(modelRoute, lead)
      const persona = await this.expertPersonaFor(member, await this.store.read())
      ensured = await this.ensureMemberAgent(project, member, workspace, selection, {
        persona,
        docPath: memberDocPath(member, project),
        task,
        workSessionId,
        workSessionTitle: meta.workSessionTitle,
        forceNew: false,
      })
      agent = ensured.agent
      if (agent.id !== workSessionId) {
        workSessionId = agent.id
        const workSessionTitle = meta.workSessionTitle ?? taskSessionTitle(member, task)
        await this.store.mutate(draft => {
          const key = taskMetaKey(project.id, task.id)
          const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
          target.workSessionId = workSessionId
          target.workSessionTitle = workSessionTitle
          target.updatedAt = timestamp()
          draft.taskMeta[key] = target
          return target
        })
        meta.workSessionId = workSessionId
        meta.workSessionTitle = workSessionTitle
      }
    }
    if (MEDIA_TASK_TYPES.includes(taskType)) {
      let memberRoute
      try {
        memberRoute = this.modelRouter.resolveTaskRoute({
          lead,
          title: task.subject,
          description: task.description,
          taskType,
          modelProvider: modelRequest?.provider ?? undefined,
          model: modelRequest?.model ?? undefined,
          modelDefaults: project.modelDefaults,
          toolsAgent: agent,
        })
      } catch (error) {
        memberRoute = {
          ...modelRoute,
          status: 'unavailable',
          reason: error instanceof Error ? error.message : String(error),
        }
      }
      if (memberRoute.status === 'unavailable') {
        await ensured?.ownedHandle?.dispose().catch(() => {})
        routeInfo = { ...routeInfo, modelRoute: memberRoute }
        await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Rework blocked: ${memberRoute.reason}`)
        return false
      }
      try {
        await this.assertModelRouteAvailable(memberRoute)
      } catch (error) {
        await ensured?.ownedHandle?.dispose().catch(() => {})
        if (asTeamPluginError(error).code !== 'MODEL_ROUTE_UNAVAILABLE') throw error
        modelRoute = { ...memberRoute, status: 'unavailable', reason: error.message }
        routeInfo = { ...routeInfo, modelRoute }
        await this.blockModelRoute(project.id, task, routeInfo, lead.id, `Rework blocked: ${error.message}`)
        return false
      }
      modelRoute = memberRoute
      routeInfo = { ...routeInfo, modelRoute }
    }
    this.selectMemberModel(agent, this.modelSelectionForRoute(modelRoute, lead))
    await this.store.mutate(draft => {
      const key = taskMetaKey(project.id, task.id)
      const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
      applyModelRoute(target, routeInfo, timestamp())
      recordMemberExecution(target, {
        sessionId: agent.id,
        teamOwnerSessionId,
        memberId: member.id,
        startedAt: timestamp(),
        endedAt: null,
        originProjectId: project.id,
      })
      target.updatedAt = timestamp()
      draft.taskMeta[key] = target
      const targetProject = draft.projects.find(candidate => candidate.id === project.id)
      if (targetProject !== undefined) targetProject.updatedAt = target.updatedAt
      return target
    })
    this.startMemberRun(project, task, agent, memberReturnInstruction(
      project,
      task,
      member,
      meta.acceptance ?? [],
      meta.feedback,
      modelRoute,
      memberDocPath(member, project),
    ), teamOwnerSessionId, agent.id)
    return true
  }

  async reviewTask(payload, caller, signal) {
    this.assertActive()
    const input = requireObject(payload)
    const projectId = requireId(input.projectId, 'projectId')
    return this.withProjectLock(projectId, () => this.reviewTaskLocked(input, caller, signal))
  }

  async reviewTaskLocked(input, caller, signal) {
    const { state, project } = await this.storedProject(input.projectId)
    await this.assertProjectWritable(project)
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
      if (!acceptanceComplete(current)) {
        throw conflict(
          `task "${task.id}" cannot be approved until every acceptance criterion is done`,
          'ACCEPTANCE_INCOMPLETE',
        )
      }
      if (task.status === 'in_progress') {
        const requestedAt = timestamp()
        await this.store.mutate(draft => {
          const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, requestedAt)
          if (target.reviewStatus !== 'pending') {
            throw conflict(`task "${task.id}" is not waiting for review`, 'TASK_NOT_PENDING_REVIEW')
          }
          if (!acceptanceComplete(target)) {
            throw conflict(
              `task "${task.id}" cannot be approved until every acceptance criterion is done`,
              'ACCEPTANCE_INCOMPLETE',
            )
          }
          target.nativeCompletionPending = true
          appendActivity(target, lead.id, 'completion_requested', 'Native completion started; approval metadata is pending', requestedAt)
          target.updatedAt = requestedAt
          draft.taskMeta[key] = target
          const targetProject = draft.projects.find(candidate => candidate.id === project.id)
          targetProject.updatedAt = requestedAt
          return target
        })
        try {
          task = await this.ctx.agentTeams.updateTask(lead, {
            taskId: task.id,
            expectedRevision: task.revision,
            action: 'complete',
          }, signal)
        } catch (error) {
          try {
            await this.store.mutate(draft => {
              const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id)
              if (target.nativeCompletionPending === true) {
                delete target.nativeCompletionPending
                appendActivity(target, lead.id, 'completion_failed', `Native completion failed: ${error instanceof Error ? error.message : String(error)}`)
                target.updatedAt = timestamp()
                draft.taskMeta[key] = target
              }
              return target
            })
          } catch (metadataError) {
            this.ctx.logger?.error?.(`dsh-agent-team: failed to clear completion marker for task "${task.id}": ${String(metadataError)}`)
          }
          throw error
        }
      } else if (task.status !== 'completed') {
        throw conflict(`task "${task.id}" cannot be approved from status "${task.status}"`)
      }
    }
    const now = timestamp()
    let meta
    try {
      meta = await this.store.mutate(draft => {
        const target = draft.taskMeta[key] ?? defaultTaskMeta(project.id, task.id, now)
        if (target.reviewStatus !== 'pending') {
          throw conflict(`task "${task.id}" is not waiting for review`, 'TASK_NOT_PENDING_REVIEW')
        }
        if (decision === 'approve') {
          if (!acceptanceComplete(target)) {
            throw conflict(
              `task "${task.id}" cannot be approved until every acceptance criterion is done`,
              'ACCEPTANCE_INCOMPLETE',
            )
          }
          target.reviewStatus = 'approved'
        } else {
          target.reviewStatus = 'changes_requested'
        }
        delete target.nativeCompletionPending
        target.feedback = feedback
        appendActivity(target, lead.id, decision === 'approve' ? 'approved' : 'returned', feedback || (decision === 'approve' ? 'Delivery approved' : 'Changes requested'), now)
        target.updatedAt = now
        draft.taskMeta[key] = target
        const targetProject = draft.projects.find(candidate => candidate.id === project.id)
        targetProject.updatedAt = now
        return target
      })
    } catch (error) {
      if (decision === 'approve' && task.status === 'completed') {
        throw new TeamPluginError(
          'TASK_COMPLETION_METADATA_WRITE_FAILED',
          `task "${task.id}" completed natively but its approval metadata could not be persisted: ${error instanceof Error ? error.message : String(error)}`,
          500,
          { cause: error },
        )
      }
      throw error
    }
    await this.markProjectMigrationActivated(project.id)
    if (decision === 'return') {
      try {
        await this.scheduleMemberRework(project, task, meta)
      } catch (error) {
        this.ctx.logger?.warn?.(`dsh-agent-team: immediate member rework scheduling failed for task "${task.id}": ${String(error)}`)
      }
    }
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
    for (const [key, entry] of this.memberHandles) {
      if (entry.sessionId === agent.id) this.memberHandles.delete(key)
    }
    for (const [sessionId] of this.memberWorkHandles) {
      if (sessionId === agent.id) this.memberWorkHandles.delete(sessionId)
    }
    for (const [key, entry] of this.memberOwnerActivations) {
      if (entry.sessionId === agent.id) this.memberOwnerActivations.delete(key)
    }
    await this.store.mutate(draft => {
      for (const project of draft.projects) {
        if (['preparing', 'staging', 'superseded'].includes(project.directoryMigration?.state)) continue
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
    for (const dispose of this.promptDisposers.values()) {
      try { dispose() } catch (error) { failures.push(error) }
    }
    this.promptDisposers.clear()
    for (const { handle } of this.leadHandles.values()) {
      try { await handle.dispose() } catch (error) { failures.push(error) }
    }
    this.leadHandles.clear()
    const memberHandles = new Set([...this.memberHandles.values(), ...this.memberWorkHandles.values()])
    for (const { handle } of memberHandles) {
      try { await handle.dispose() } catch (error) { failures.push(error) }
    }
    this.memberHandles.clear()
    this.memberWorkHandles.clear()
    this.memberRuns.clear()
    for (const { activation } of this.memberOwnerActivations.values()) {
      try { await activation.dispose() } catch (error) { failures.push(error) }
    }
    this.memberOwnerActivations.clear()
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
