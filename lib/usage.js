import { invalid, notFound } from './errors.js'
import { projectIsPublic } from './project.js'
import { mergeTask, taskMetaKey } from './task-view.js'

export const USAGE_BASES = Object.freeze(['api', 'plan', 'total'])
export const USAGE_RANGES = Object.freeze(['today', '7d', '30d', 'all', 'custom'])
export const DEFAULT_USAGE_RANGE = 'all'
export const DEFAULT_USAGE_BASIS = 'total'

const COUNT_FIELDS = Object.freeze(['input', 'output', 'cacheRead', 'cacheWrite', 'reasoning', 'calls'])
const MONEY_FIELDS = Object.freeze(['cost', 'apiCost', 'planCost'])
const DAY_MS = 86_400_000
const MAX_RANGE_DAYS = 3660

function finiteNonnegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

function money(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000
}

function sumMoney(values) {
  if (values.length === 0) return 0
  if (values.some(value => value === null)) return null
  return roundMoney(values.reduce((sum, value) => sum + value, 0))
}

export function localUsageDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function usageTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local'
  } catch {
    return 'local'
  }
}

function dateValue(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T00:00:00.000Z`)
    : Number.NaN
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = dateValue(value)
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
}

function dateKey(value) {
  return new Date(value).toISOString().slice(0, 10)
}

export function addUsageDays(value, amount) {
  return dateKey(dateValue(value) + amount * DAY_MS)
}

export function usageDateKeys(from, to) {
  const start = dateValue(from)
  const end = dateValue(to)
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) throw invalid('invalid usage date range')
  const dates = []
  for (let at = start; at <= end; at += DAY_MS) dates.push(dateKey(at))
  return dates
}

export function resolveUsageRange(query = {}, { now = new Date(), retainedFrom, retainedTo } = {}) {
  const source = query !== null && typeof query === 'object' && !Array.isArray(query) ? query : {}
  const hasExplicitRange = source.range !== undefined && source.range !== ''
  const range = hasExplicitRange
    ? source.range
    : source.from !== undefined || source.to !== undefined
      ? 'custom'
      : DEFAULT_USAGE_RANGE
  if (!USAGE_RANGES.includes(range)) throw invalid(`range must be one of: ${USAGE_RANGES.join(', ')}`)
  const basis = source.basis === undefined || source.basis === '' ? DEFAULT_USAGE_BASIS : source.basis
  if (!USAGE_BASES.includes(basis)) throw invalid(`basis must be one of: ${USAGE_BASES.join(', ')}`)

  const today = localUsageDate(now)
  let from
  let to
  if (range === 'today') {
    from = today
    to = today
  } else if (range === '7d') {
    from = addUsageDays(today, -6)
    to = today
  } else if (range === '30d') {
    from = addUsageDays(today, -29)
    to = today
  } else if (range === 'all') {
    from = validDate(retainedFrom) ? retainedFrom : today
    to = validDate(retainedTo) ? retainedTo : today
  } else {
    from = source.from
    to = source.to
    if (!validDate(from) || !validDate(to)) throw invalid('custom usage range requires valid from and to dates (YYYY-MM-DD)')
  }
  if (!validDate(from) || !validDate(to)) throw invalid('usage range contains an invalid date')
  if (from > to) throw invalid('usage range from must be on or before to')
  if ((dateValue(to) - dateValue(from)) / DAY_MS + 1 > MAX_RANGE_DAYS) {
    throw invalid(`usage range must contain at most ${MAX_RANGE_DAYS} days`)
  }
  return { range, from, to, basis }
}

export function emptyUsageTotals() {
  const totals = Object.fromEntries(COUNT_FIELDS.map(field => [field, 0]))
  for (const field of MONEY_FIELDS) totals[field] = 0
  totals.totalTokens = 0
  return totals
}

function hasUsage(totals) {
  return COUNT_FIELDS.some(field => totals[field] > 0)
}

function normalizeBuckets(row) {
  const source = row !== null && typeof row === 'object' ? row : {}
  const totals = emptyUsageTotals()
  for (const field of COUNT_FIELDS) totals[field] = finiteNonnegative(source[field])

  const models = Object.entries(source.byProviderModel ?? {})
    .filter(([, bucket]) => bucket !== null && typeof bucket === 'object' && !Array.isArray(bucket))
    .map(([key, bucket]) => ({ key, bucket }))
  const activeModels = models.filter(({ bucket }) => COUNT_FIELDS.some(field => finiteNonnegative(bucket[field]) > 0)
    || money(bucket.costCny) !== null
    || money(bucket.apiCostCny) !== null)

  let cost = money(source.costCny)
  let apiCost = money(source.apiCostCny)
  if (cost === null && activeModels.length > 0) cost = sumMoney(activeModels.map(({ bucket }) => money(bucket.costCny)))
  if (apiCost === null && activeModels.length > 0) apiCost = sumMoney(activeModels.map(({ bucket }) => money(bucket.apiCostCny)))
  if (!hasUsage(totals) && cost === null && apiCost === null) {
    cost = 0
    apiCost = 0
  }
  totals.cost = cost === null ? null : roundMoney(cost)
  totals.apiCost = apiCost === null ? null : roundMoney(apiCost)
  totals.planCost = totals.cost === null || totals.apiCost === null
    ? null
    : roundMoney(Math.max(0, totals.cost - totals.apiCost))
  totals.totalTokens = totals.input + totals.output + totals.cacheRead + totals.cacheWrite
  return { totals, models: activeModels }
}

function addTotals(target, source) {
  for (const field of COUNT_FIELDS) target[field] += finiteNonnegative(source[field])
  for (const field of MONEY_FIELDS) {
    target[field] = target[field] === null || source[field] === null
      ? null
      : roundMoney(target[field] + source[field])
  }
  target.totalTokens = target.input + target.output + target.cacheRead + target.cacheWrite
  return target
}

function sumTotals(rows) {
  const totals = emptyUsageTotals()
  for (const row of rows) addTotals(totals, row)
  return totals
}

function modelIdentity(key) {
  const separator = key.indexOf(':')
  return separator < 0
    ? { provider: '', model: key }
    : { provider: key.slice(0, separator), model: key.slice(separator + 1) }
}

function modelIsPriced(key, bucket, priceStates) {
  if (priceStates.has(key)) return priceStates.get(key) === true
  return money(bucket?.costCny) !== null
    || money(bucket?.apiCostCny) !== null
    || finiteNonnegative(bucket?.cost) > 0
    || finiteNonnegative(bucket?.apiCost) > 0
}

function addModel(target, key, provider, model, priced, totals) {
  let row = target.get(key)
  if (row === undefined) {
    row = { key, provider, model, priced, totals: emptyUsageTotals() }
    target.set(key, row)
  } else {
    row.priced = row.priced === true && priced === true
  }
  addTotals(row.totals, totals)
  return row
}

function modelsFromBucket(row, priceStates) {
  const normalized = normalizeBuckets(row)
  const models = new Map()
  const modeledTotals = emptyUsageTotals()
  for (const { key, bucket } of normalized.models) {
    const identity = modelIdentity(key)
    const totals = normalizeBuckets(bucket).totals
    const priced = modelIsPriced(key, bucket, priceStates)
    addModel(models, key, identity.provider, identity.model, priced, totals)
    addTotals(modeledTotals, totals)
  }

  const residual = emptyUsageTotals()
  for (const field of COUNT_FIELDS) residual[field] = Math.max(0, normalized.totals[field] - modeledTotals[field])
  for (const field of MONEY_FIELDS) {
    residual[field] = normalized.totals[field] === null || modeledTotals[field] === null
      ? null
      : roundMoney(Math.max(0, normalized.totals[field] - modeledTotals[field]))
  }
  residual.totalTokens = residual.input + residual.output + residual.cacheRead + residual.cacheWrite
  const residualExists = hasUsage(residual)
    || MONEY_FIELDS.some(field => residual[field] !== null && residual[field] > 0)
    || normalized.models.length === 0 && hasUsage(normalized.totals)
  if (residualExists) {
    const priced = normalized.models.length === 0
      && (normalized.totals.cost !== null || normalized.totals.apiCost !== null)
    addModel(models, 'unmodeled', '', 'unmodeled', priced, residual)
  }
  return { totals: normalized.totals, models, modeledTotals, hasModels: normalized.models.length > 0 }
}

function selectedAmount(totals, basis) {
  if (totals === null || totals === undefined) return -1
  const field = basis === 'api' ? 'apiCost' : basis === 'plan' ? 'planCost' : 'cost'
  return typeof totals[field] === 'number' ? totals[field] : -1
}

function sortByUsage(rows, basis) {
  return rows.sort((left, right) => selectedAmount(right.totals, basis) - selectedAmount(left.totals, basis)
    || finiteNonnegative(right.totals?.calls) - finiteNonnegative(left.totals?.calls)
    || String(left.key ?? left.projectId ?? left.memberId ?? left.taskId ?? left.sessionId).localeCompare(
      String(right.key ?? right.projectId ?? right.memberId ?? right.taskId ?? right.sessionId),
    ))
}

function modelRows(models) {
  return [...models.values()].map(row => ({ ...row, totals: { ...row.totals } }))
}

function isLeadAggregateRow(row) {
  return row?.isAggregate === true
    || row?.aggregate === true
    || row?.includesSubagents === true
    || finiteNonnegative(row?.subagentCount) > 0
    || row?.subagents !== null && typeof row?.subagents === 'object'
    || Array.isArray(row?.includedSessionIds) && row.includedSessionIds.length > 0
    || Array.isArray(row?.aggregatedSessionIds) && row.aggregatedSessionIds.length > 0
    || Array.isArray(row?.childSessionIds) && row.childSessionIds.length > 0
}

function sessionTimestamp(row, date) {
  const raw = row?.at ?? row?.createdAt
  const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Date.parse(raw) : Number.NaN
  if (Number.isFinite(parsed) && parsed > 0) return new Date(parsed).toISOString()
  return `${date}T00:00:00.000Z`
}

function latestTimestamp(values) {
  const timestamps = values.filter(value => typeof value === 'string' && Number.isFinite(Date.parse(value)))
  if (timestamps.length === 0) return null
  return new Date(Math.max(...timestamps.map(value => Date.parse(value)))).toISOString()
}

function isMigrationTarget(project) {
  return typeof project?.directoryMigration?.sourceProjectId === 'string'
    || typeof project?.migrationSourceProjectId === 'string'
}

function migrationCreatedAt(project) {
  return Date.parse(project?.directoryMigration?.createdAt ?? '')
}

function executionBelongsToProject(project, execution) {
  if (execution?.originProjectId !== undefined && execution.originProjectId !== null && execution.originProjectId !== project.id) return false
  if (!isMigrationTarget(project)) return true
  const startedAt = Date.parse(execution?.startedAt ?? '')
  const createdAt = migrationCreatedAt(project)
  return Number.isFinite(startedAt) && Number.isFinite(createdAt) && startedAt >= createdAt
}

function activityBelongsToProject(project, activity) {
  if (!isMigrationTarget(project)) return true
  const at = Date.parse(activity?.at ?? '')
  const createdAt = migrationCreatedAt(project)
  return Number.isFinite(at) && Number.isFinite(createdAt) && at >= createdAt
}

function addCandidate(target, sessionId, candidate) {
  if (typeof sessionId !== 'string') return
  const id = sessionId.trim()
  if (id === '') return
  const rows = target.get(id) ?? []
  rows.push(candidate)
  target.set(id, rows)
}

function dispatchedActivity(message) {
  if (typeof message !== 'string') return null
  const match = /Dispatched to\s+(.+?)\s+\(work\s+([^;)]+?)\s*;\s*owner\s+([^)]+?)\)/i.exec(message)
  return match === null ? null : { memberName: match[1].trim(), workSessionId: match[2].trim(), ownerSessionId: match[3].trim() }
}

function taskContext(project, task, meta) {
  const safeTask = { blockedBy: [], writeScopes: [], ...task }
  const merged = mergeTask(project, safeTask, meta)
  return { task: safeTask, merged, meta: meta ?? {} }
}

function addTaskCandidates(project, context, candidates) {
  const { task, merged, meta } = context
  const memberId = merged.assigneeMemberId ?? meta.assigneeMemberId ?? null
  const executions = Array.isArray(meta.executions) ? meta.executions : []
  for (const execution of executions) {
    if (!executionBelongsToProject(project, execution)) continue
    const executionMemberId = execution.memberId ?? memberId
    addCandidate(candidates, execution.sessionId, {
      projectId: project.id, memberId: executionMemberId, taskId: task.id, priority: 1, kind: 'task',
    })
    addCandidate(candidates, execution.teamOwnerSessionId, {
      projectId: project.id, memberId: executionMemberId, taskId: task.id, priority: 4, kind: 'owner',
    })
  }

  if (typeof meta.workSessionId === 'string' && meta.workSessionId !== '') {
    const recovered = executions.some(execution => execution.sessionId === meta.workSessionId && executionBelongsToProject(project, execution))
    const activity = (Array.isArray(meta.activity) ? meta.activity : [])
      .map(item => ({ item, parsed: dispatchedActivity(item?.message) }))
      .find(entry => entry.parsed?.workSessionId === meta.workSessionId && activityBelongsToProject(project, entry.item))
    if (!isMigrationTarget(project) || recovered || activity !== undefined) {
      addCandidate(candidates, meta.workSessionId, {
        projectId: project.id, memberId, taskId: task.id, priority: 1, kind: 'task',
      })
    }
  }

  for (const activity of Array.isArray(meta.activity) ? meta.activity : []) {
    const parsed = dispatchedActivity(activity?.message)
    if (parsed === null || !activityBelongsToProject(project, activity)) continue
    const namedMember = project.members.find(member => member.name === parsed.memberName)
    const activityMemberId = memberId ?? namedMember?.id ?? null
    addCandidate(candidates, parsed.workSessionId, {
      projectId: project.id, memberId: activityMemberId, taskId: task.id, priority: 1, kind: 'task',
    })
    addCandidate(candidates, parsed.ownerSessionId, {
      projectId: project.id, memberId: activityMemberId, taskId: task.id, priority: 4, kind: 'owner',
    })
  }

  for (const ownerSessionId of [task.ownerId, meta.teamOwnerSessionId, meta.ownerSessionId]) {
    addCandidate(candidates, ownerSessionId, {
      projectId: project.id, memberId, taskId: task.id, priority: 4, kind: 'owner',
    })
  }
}

function buildAttribution(state, nativeTasksByProject, scope) {
  const contexts = new Map()
  const candidates = new Map()
  const expectedSessionIds = new Set()
  for (const project of state.projects ?? []) {
    if (!projectIsPublic(project) && scope.projectId !== project.id) continue
    const tasks = (nativeTasksByProject.get(project.id) ?? []).map(task => {
      const meta = state.taskMeta?.[taskMetaKey(project.id, task.id)]
      return taskContext(project, task, meta)
    })
    const context = { project, tasks, members: Array.isArray(project.members) ? project.members : [] }
    contexts.set(project.id, context)

    for (const task of tasks) addTaskCandidates(project, task, candidates)
    for (const member of context.members) {
      const isLead = member.id === project.lead?.memberId || member.role === 'lead'
      if (isLead) {
        addCandidate(candidates, project.lead?.sessionId, {
          projectId: project.id, memberId: member.id, taskId: null, priority: 2, kind: 'lead',
        })
        addCandidate(candidates, member.sessionId, {
          projectId: project.id, memberId: member.id, taskId: null, priority: 2, kind: 'lead',
        })
      } else {
        addCandidate(candidates, member.sessionId, {
          projectId: project.id, memberId: member.id, taskId: null, priority: 3, kind: 'member',
        })
      }
      addCandidate(candidates, member.teamOwnerSessionId, {
        projectId: project.id, memberId: member.id, taskId: null, priority: 4, kind: 'owner',
      })
    }
  }
  for (const sessionId of candidates.keys()) expectedSessionIds.add(sessionId)

  if (scope.kind === 'project' && !contexts.has(scope.projectId)) throw notFound(`project "${scope.projectId}" was not found`)
  if (scope.kind === 'member' || scope.kind === 'task') {
    const context = contexts.get(scope.projectId)
    if (context === undefined) throw notFound(`project "${scope.projectId}" was not found`)
    if (scope.kind === 'member' && !context.members.some(member => member.id === scope.memberId)) {
      throw notFound(`member "${scope.memberId}" was not found in project "${scope.projectId}"`)
    }
    if (scope.kind === 'task' && !context.tasks.some(task => task.task.id === scope.taskId)) {
      throw notFound(`task "${scope.taskId}" was not found in project "${scope.projectId}"`)
    }
  }
  return { contexts, candidates, expectedSessionIds }
}

function resolveAttribution(rows) {
  const unique = []
  const seen = new Set()
  for (const row of rows) {
    const key = JSON.stringify([row.projectId, row.memberId, row.taskId, row.priority, row.kind])
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(row)
  }
  if (unique.length === 0) return null
  const priority = Math.min(...unique.map(row => row.priority))
  const best = unique.filter(row => row.priority === priority)
  const projectIds = [...new Set(best.map(row => row.projectId).filter(Boolean))]
  if (projectIds.length !== 1) {
    return { projectId: null, memberId: null, taskId: null, ambiguous: true, activityKind: 'ambiguous' }
  }
  const memberIds = [...new Set(best.map(row => row.memberId).filter(Boolean))]
  const taskIds = [...new Set(best.map(row => row.taskId).filter(Boolean))]
  const sameTask = taskIds.length <= 1 && best.every(row => row.taskId === null || row.taskId === undefined || row.taskId === taskIds[0])
  const ambiguous = memberIds.length > 1 || !sameTask || taskIds.length === 0 && best.length > 1
  const memberId = memberIds.length === 1 ? memberIds[0] : null
  const taskId = memberIds.length <= 1 && sameTask ? taskIds[0] ?? null : null
  let activityKind = 'project'
  if (taskId !== null) activityKind = 'task'
  else if (ambiguous) activityKind = 'ambiguous-task'
  else if (memberId !== null) activityKind = best[0]?.kind ?? 'member'
  return { projectId: projectIds[0], memberId, taskId, ambiguous, activityKind }
}

function emptyCoverage(nativeStateErrors = []) {
  return {
    totalSessions: 0,
    mappedSessions: 0,
    unmappedSessions: 0,
    ambiguousSessions: 0,
    unpricedCalls: 0,
    missingLogSessions: 0,
    missingLogCalls: 0,
    missingCnySessions: 0,
    missingCnyCalls: 0,
    missingModelSessions: 0,
    modelMismatchSessions: 0,
    knownSessionsWithoutUsage: 0,
    historicalSessions: 0,
    leadAggregateSessions: 0,
    failedDates: [],
    nativeStateErrors,
  }
}

function emptyCollection() {
  return { totals: emptyUsageTotals(), models: new Map(), sessions: [], timestamps: [] }
}

function addSessionToCollection(collection, session) {
  addTotals(collection.totals, session.totals)
  for (const model of session.models) addModel(collection.models, model.key, model.provider, model.model, model.priced, model.totals)
  collection.sessions.push(session)
  if (session.lastActivityAt !== null) collection.timestamps.push(session.lastActivityAt)
}

function collectionOutput(collection, basis) {
  return {
    totals: { ...collection.totals },
    models: sortByUsage(modelRows(collection.models), basis),
    sessionCount: collection.sessions.length,
    lastActivityAt: latestTimestamp(collection.timestamps),
  }
}

function sessionOutput(group, resolution) {
  return {
    sessionId: group.sessionId,
    title: group.title || group.sessionId,
    memberId: resolution?.memberId ?? null,
    taskId: resolution?.taskId ?? null,
    activityKind: resolution?.activityKind ?? 'unassigned',
    totals: { ...group.totals },
    models: sortByUsage(modelRows(group.models), 'total'),
    lastActivityAt: group.lastActivityAt,
  }
}

function projectHistorical(project) {
  return project?.status === 'archived' || project?.archived === true
    || project?.status === 'completed'
    || project?.directoryMigration?.state === 'superseded'
}

function dayHasUsage(row) {
  return COUNT_FIELDS.some(field => finiteNonnegative(row?.[field]) > 0)
    || finiteNonnegative(row?.cost) > 0
    || finiteNonnegative(row?.apiCost) > 0
    || money(row?.costCny) !== null && finiteNonnegative(row.costCny) > 0
    || money(row?.apiCostCny) !== null && finiteNonnegative(row.apiCostCny) > 0
}

function buildUnavailableData({ scope, state, range, basis, timezone, generatedAt, nativeStateErrors = [] }) {
  const data = {
    range: { from: range.from, to: range.to, timezone },
    basis,
    currency: 'CNY',
    availability: 'unavailable',
    unavailableReason: 'cost-meter-unavailable',
    generatedAt,
    totals: null,
    coverage: emptyCoverage(nativeStateErrors),
    unassigned: { sessionCount: 0, totals: null, models: [], sessions: [] },
    projects: [],
    trend: [],
    members: [],
    tasks: [],
    sessions: [],
    models: [],
  }
  if (scope.projectId !== undefined) {
    const project = (state.projects ?? []).find(candidate => candidate.id === scope.projectId)
    if (project !== undefined) data.project = { id: project.id, name: project.name, status: project.status }
    if (scope.kind === 'member') {
      const member = project?.members?.find(candidate => candidate.id === scope.memberId)
      if (member !== undefined) data.member = { memberId: member.id, name: member.name, role: member.role }
    }
    if (scope.kind === 'task') data.task = { taskId: scope.taskId, title: null, status: null, assigneeMemberId: null }
  }
  return data
}

export function buildUnavailableUsage(options) {
  return buildUnavailableData(options)
}

export function aggregateUsage({
  state,
  nativeTasksByProject = new Map(),
  days = [],
  statistics = {},
  scope = { kind: 'summary' },
  range,
  basis,
  timezone = usageTimezone(),
  generatedAt = new Date().toISOString(),
  dayErrors = [],
  nativeStateErrors = [],
}) {
  const attribution = buildAttribution(state, nativeTasksByProject, scope)
  const priceStates = new Map((Array.isArray(statistics?.models) ? statistics.models : [])
    .filter(model => typeof model?.key === 'string')
    .map(model => [model.key, model.priced === true]))
  const groups = new Map()
  const coverage = emptyCoverage(nativeStateErrors)
  coverage.failedDates = dayErrors

  for (const day of days) {
    const date = day?.date
    if (!validDate(date)) continue
    for (const row of Array.isArray(day?.sessions) ? day.sessions : []) {
      if (row === null || typeof row !== 'object' || Array.isArray(row) || typeof row.id !== 'string' || row.id === '') continue
      const sessionId = row.id
      let group = groups.get(sessionId)
      if (group === undefined) {
        group = {
          sessionId,
          title: typeof row.title === 'string' ? row.title : '',
          dates: [],
          timestamps: [],
          contributions: [],
          totals: emptyUsageTotals(),
          models: new Map(),
          lastActivityAt: null,
        }
        groups.set(sessionId, group)
      }
      if (typeof row.title === 'string' && row.title !== '') group.title = row.title
      const timestamp = sessionTimestamp(row, date)
      group.dates.push(date)
      group.timestamps.push(timestamp)
      const bucket = modelsFromBucket(row, priceStates)
      const contribution = {
        date,
        totals: bucket.totals,
        models: bucket.models,
        hasModels: bucket.hasModels,
        modeledTotals: bucket.modeledTotals,
        aggregate: isLeadAggregateRow(row),
      }
      group.contributions.push(contribution)
      addTotals(group.totals, bucket.totals)
      for (const model of bucket.models.values()) {
        addModel(group.models, model.key, model.provider, model.model, model.priced, model.totals)
      }
    }
  }

  const projectCollections = new Map()
  const memberCollections = new Map()
  const taskCollections = new Map()
  const unassigned = emptyCollection()
  const scopedTrend = new Map()
  const sessionOutputs = []
  const resolutionBySession = new Map()
  let earliestProjectDate = null
  for (const context of attribution.contexts.values()) {
    const createdAt = Date.parse(context.project.createdAt ?? '')
    if (Number.isFinite(createdAt) && (earliestProjectDate === null || createdAt < earliestProjectDate)) earliestProjectDate = createdAt
  }
  const earliestProjectDay = earliestProjectDate === null ? null : localUsageDate(new Date(earliestProjectDate))

  for (const group of groups.values()) {
    group.dates = [...new Set(group.dates)]
    group.lastActivityAt = latestTimestamp(group.timestamps)
    const resolution = resolveAttribution(attribution.candidates.get(group.sessionId) ?? [])
    resolutionBySession.set(group.sessionId, resolution)
    coverage.totalSessions += 1
    if (resolution === null || resolution.projectId === null) {
      coverage.unmappedSessions += 1
      if (resolution?.ambiguous === true) coverage.ambiguousSessions += 1
      if (earliestProjectDay !== null && group.dates.some(date => date < earliestProjectDay)) {
        coverage.historicalSessions += 1
      }
    } else {
      coverage.mappedSessions += 1
      if (resolution.ambiguous) coverage.ambiguousSessions += 1
      const context = attribution.contexts.get(resolution.projectId)
      if (projectHistorical(context?.project)) coverage.historicalSessions += 1
    }

    let missingCny = false
    let missingModel = false
    let modelMismatch = false
    let skippedAggregate = false
    const visibleContributions = []
    for (const contribution of group.contributions) {
      if (contribution.aggregate && resolution?.activityKind === 'lead') {
        skippedAggregate = true
        continue
      }
      visibleContributions.push(contribution)
      if (contribution.totals.calls > 0 && MONEY_FIELDS.some(field => contribution.totals[field] === null)) missingCny = true
      if (contribution.totals.calls > 0 && !contribution.hasModels) missingModel = true
      if (COUNT_FIELDS.some(field => Math.abs(contribution.totals[field] - contribution.modeledTotals[field]) > 1e-9)) modelMismatch = true
      for (const model of contribution.models.values()) {
        if (model.priced !== true) coverage.unpricedCalls += model.totals.calls
      }
    }
    if (skippedAggregate) coverage.leadAggregateSessions += 1
    if (missingCny) {
      coverage.missingCnySessions += 1
      coverage.missingCnyCalls += group.totals.calls
    }
    if (missingModel) coverage.missingModelSessions += 1
    if (modelMismatch) coverage.modelMismatchSessions += 1

    if (visibleContributions.length === 0) continue
    const visibleSession = {
      ...group,
      totals: sumTotals(visibleContributions.map(contribution => contribution.totals)),
      models: new Map(),
    }
    for (const contribution of visibleContributions) {
      for (const model of contribution.models.values()) {
        addModel(visibleSession.models, model.key, model.provider, model.model, model.priced, model.totals)
      }
    }
    const output = sessionOutput(visibleSession, resolution)
    sessionOutputs.push(output)

    if (resolution === null || resolution.projectId === null) {
      addSessionToCollection(unassigned, output)
      continue
    }
    let projectCollection = projectCollections.get(resolution.projectId)
    if (projectCollection === undefined) {
      projectCollection = emptyCollection()
      projectCollections.set(resolution.projectId, projectCollection)
    }
    addSessionToCollection(projectCollection, output)
    if (resolution.memberId !== null) {
      const key = `${resolution.projectId}\u0000${resolution.memberId}`
      let memberCollection = memberCollections.get(key)
      if (memberCollection === undefined) {
        memberCollection = emptyCollection()
        memberCollections.set(key, memberCollection)
      }
      addSessionToCollection(memberCollection, output)
    }
    if (resolution.taskId !== null) {
      const key = `${resolution.projectId}\u0000${resolution.taskId}`
      let taskCollection = taskCollections.get(key)
      if (taskCollection === undefined) {
        taskCollection = emptyCollection()
        taskCollections.set(key, taskCollection)
      }
      addSessionToCollection(taskCollection, output)
    }

    const inScope = scope.kind === 'summary'
      || scope.kind === 'project' && resolution.projectId === scope.projectId
      || scope.kind === 'member' && resolution.projectId === scope.projectId && resolution.memberId === scope.memberId
      || scope.kind === 'task' && resolution.projectId === scope.projectId && resolution.taskId === scope.taskId
    if (inScope) {
      for (const contribution of visibleContributions) {
        const trend = scopedTrend.get(contribution.date) ?? emptyUsageTotals()
        addTotals(trend, contribution.totals)
        scopedTrend.set(contribution.date, trend)
      }
    }
  }

  for (const sessionId of attribution.expectedSessionIds) {
    if (!groups.has(sessionId)) coverage.knownSessionsWithoutUsage += 1
  }

  for (const day of days) {
    if (!validDate(day?.date)) continue
    const dayTotals = normalizeBuckets(day).totals
    const sessionTotals = emptyUsageTotals()
    for (const row of Array.isArray(day?.sessions) ? day.sessions : []) {
      if (row === null || typeof row !== 'object' || typeof row.id !== 'string' || row.id === '') continue
      addTotals(sessionTotals, normalizeBuckets(row).totals)
    }
    const callDelta = dayTotals.calls - sessionTotals.calls
    const tokenDelta = dayTotals.totalTokens - sessionTotals.totalTokens
    const moneyDelta = MONEY_FIELDS.some(field => dayTotals[field] !== null && sessionTotals[field] !== null
      && Math.abs(dayTotals[field] - sessionTotals[field]) > 1e-6)
    if (callDelta > 0 || tokenDelta > 0 || moneyDelta) {
      coverage.missingLogSessions += 1
      coverage.missingLogCalls += Math.max(0, callDelta)
    }
  }

  const scopedSessions = sessionOutputs.filter(session => {
    const resolution = resolutionBySession.get(session.sessionId)
    if (scope.kind === 'summary') return resolution?.projectId !== null && resolution !== null
    if (scope.kind === 'project') return resolution?.projectId === scope.projectId
    if (scope.kind === 'member') return resolution?.projectId === scope.projectId && resolution.memberId === scope.memberId
    return resolution?.projectId === scope.projectId && resolution.taskId === scope.taskId
  })
  sortByUsage(scopedSessions, basis)
  scopedSessions.sort((left, right) => Date.parse(right.lastActivityAt ?? 0) - Date.parse(left.lastActivityAt ?? 0)
    || selectedAmount(right.totals, basis) - selectedAmount(left.totals, basis))

  const scopedCollection = emptyCollection()
  for (const session of scopedSessions) addSessionToCollection(scopedCollection, session)
  const scopedOutput = collectionOutput(scopedCollection, basis)
  const trend = usageDateKeys(range.from, range.to).map(date => ({ date, totals: scopedTrend.get(date) ?? emptyUsageTotals() }))

  const projects = []
  for (const [projectId, context] of attribution.contexts) {
    const collection = projectCollections.get(projectId) ?? emptyCollection()
    const output = collectionOutput(collection, basis)
    projects.push({
      projectId,
      name: context.project.name,
      status: context.project.status,
      ...output,
      memberCount: context.members.length,
      taskCount: context.tasks.length,
    })
  }
  sortByUsage(projects, basis)

  const members = []
  for (const [projectId, context] of attribution.contexts) {
    if (scope.kind === 'project' && projectId !== scope.projectId) continue
    if ((scope.kind === 'member' || scope.kind === 'task') && projectId !== scope.projectId) continue
    for (const member of context.members) {
      if (scope.kind === 'member' && member.id !== scope.memberId) continue
      if (scope.kind === 'task') {
        const task = context.tasks.find(candidate => candidate.task.id === scope.taskId)
        if (task?.merged.assigneeMemberId !== member.id) continue
      }
      const collection = memberCollections.get(`${projectId}\u0000${member.id}`) ?? emptyCollection()
      const output = collectionOutput(collection, basis)
      const taskCount = context.tasks.filter(task => task.merged.assigneeMemberId === member.id
        || taskCollections.get(`${projectId}\u0000${task.task.id}`)?.sessions.some(session => session.memberId === member.id)).length
      members.push({ memberId: member.id, name: member.name, role: member.role, ...output, taskCount })
    }
  }
  sortByUsage(members, basis)

  const tasks = []
  for (const [projectId, context] of attribution.contexts) {
    if (scope.kind === 'project' && projectId !== scope.projectId) continue
    if ((scope.kind === 'member' || scope.kind === 'task') && projectId !== scope.projectId) continue
    for (const task of context.tasks) {
      if (scope.kind === 'member' && task.merged.assigneeMemberId !== scope.memberId
        && !taskCollections.get(`${projectId}\u0000${task.task.id}`)?.sessions.some(session => session.memberId === scope.memberId)) continue
      if (scope.kind === 'task' && task.task.id !== scope.taskId) continue
      const collection = taskCollections.get(`${projectId}\u0000${task.task.id}`) ?? emptyCollection()
      const output = collectionOutput(collection, basis)
      tasks.push({
        taskId: task.task.id,
        title: task.merged.title,
        status: task.merged.status,
        assigneeMemberId: task.merged.assigneeMemberId,
        ...output,
      })
    }
  }
  sortByUsage(tasks, basis)

  const partial = coverage.unmappedSessions > 0
    || coverage.ambiguousSessions > 0
    || coverage.unpricedCalls > 0
    || coverage.missingLogSessions > 0
    || coverage.missingCnySessions > 0
    || coverage.missingModelSessions > 0
    || coverage.modelMismatchSessions > 0
    || coverage.leadAggregateSessions > 0
    || coverage.failedDates.length > 0
    || coverage.nativeStateErrors.length > 0

  const data = {
    range: { from: range.from, to: range.to, timezone },
    basis,
    currency: 'CNY',
    availability: partial ? 'partial' : 'ready',
    generatedAt,
    totals: scopedOutput.totals,
    coverage,
    unassigned: {
      sessionCount: unassigned.sessions.length,
      ...collectionOutput(unassigned, basis),
    },
    projects,
    trend,
    members,
    tasks,
    sessions: scopedSessions,
    models: scopedOutput.models,
  }

  if (scope.kind === 'project' || scope.kind === 'member' || scope.kind === 'task') {
    const context = attribution.contexts.get(scope.projectId)
    data.project = { id: context.project.id, name: context.project.name, status: context.project.status }
    if (scope.kind === 'member') {
      const member = context.members.find(candidate => candidate.id === scope.memberId)
      data.member = { memberId: member.id, name: member.name, role: member.role }
    }
    if (scope.kind === 'task') {
      const task = context.tasks.find(candidate => candidate.task.id === scope.taskId)
      data.task = {
        taskId: task.task.id,
        title: task.merged.title,
        status: task.merged.status,
        assigneeMemberId: task.merged.assigneeMemberId,
      }
    }
  }
  return data
}
