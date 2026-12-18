import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { registerHttpRoute, USAGE_PATHS } from '../lib/http.js'
import { emptyState, MetadataStore } from '../lib/store.js'
import { defaultTaskMeta, taskMetaKey } from '../lib/task-view.js'
import {
  aggregateUsage,
  localUsageDate,
  resolveUsageRange,
  usageDateKeys,
} from '../lib/usage.js'
import { completeMemberAgent, FakeContext, settle } from './helpers/fake-runtime.js'

function bucket(costCny, apiCostCny, extra = {}) {
  return {
    input: 10,
    output: 5,
    cacheRead: 3,
    cacheWrite: 2,
    reasoning: 7,
    calls: 1,
    cost: 30,
    apiCost: 10,
    ...(costCny === null ? {} : { costCny }),
    ...(apiCostCny === null ? {} : { apiCostCny }),
    ...extra,
  }
}

function session(id, costCny, apiCostCny, extra = {}) {
  const values = bucket(costCny, apiCostCny)
  return {
    id,
    title: `Session ${id}`,
    ...values,
    byProviderModel: { 'provider:model': values },
    ...extra,
  }
}

function day(date, sessions) {
  return { date, sessions }
}

function project(id, overrides = {}) {
  return {
    id,
    name: id,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    lead: { memberId: `${id}-lead`, sessionId: `${id}-lead-session` },
    members: [
      { id: `${id}-lead`, name: `${id} lead`, role: 'lead', sessionId: `${id}-lead-session` },
      { id: `${id}-member`, name: `${id} member`, role: 'member', sessionId: `${id}-work` },
    ],
    ...overrides,
  }
}

function nativeTask(id, ownerId, overrides = {}) {
  return {
    id,
    subject: `Task ${id}`,
    description: '',
    status: 'in_progress',
    blockedBy: [],
    writeScopes: [],
    ownerId,
    revision: 1,
    ready: false,
    ...overrides,
  }
}

function report({ state = emptyState(), nativeTasksByProject = new Map(), days = [], statistics = {}, scope = { kind: 'summary' }, range } = {}) {
  return aggregateUsage({
    state,
    nativeTasksByProject,
    days,
    statistics,
    scope,
    range: range ?? { from: '2026-01-01', to: '2026-01-03' },
    basis: 'total',
    timezone: 'Asia/Hong_Kong',
    generatedAt: '2026-01-04T00:00:00.000Z',
  })
}

function pricedStatistics(models = [{ key: 'provider:model', priced: true }]) {
  return { models }
}

async function setupHost(t, initialGlobal = emptyState()) {
  const ctx = new FakeContext({ initialGlobal })
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

function mockResponse() {
  let resolve
  const done = new Promise(res => { resolve = res })
  const state = { status: undefined, headers: {}, body: '' }
  return {
    state,
    done,
    res: {
      setHeader(name, value) { state.headers[name.toLowerCase()] = value },
      writeHead(status, headers) {
        state.status = status
        Object.assign(state.headers, Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])))
      },
      end(text) {
        state.body += text ?? ''
        resolve(state)
      },
    },
  }
}

test('resolves inclusive host-local usage ranges and defaults to retained all/total', () => {
  const now = new Date(2026, 0, 15, 12, 0, 0)
  assert.deepEqual(resolveUsageRange({}, { now, retainedFrom: '2026-01-01', retainedTo: '2026-01-10' }), {
    range: 'all', from: '2026-01-01', to: '2026-01-10', basis: 'total',
  })
  assert.deepEqual(resolveUsageRange({ range: 'today', basis: 'api' }, { now }), {
    range: 'today', from: '2026-01-15', to: '2026-01-15', basis: 'api',
  })
  assert.deepEqual(resolveUsageRange({ range: '7d' }, { now }), {
    range: '7d', from: '2026-01-09', to: '2026-01-15', basis: 'total',
  })
  assert.deepEqual(resolveUsageRange({ range: '30d' }, { now }), {
    range: '30d', from: '2025-12-17', to: '2026-01-15', basis: 'total',
  })
  assert.deepEqual(resolveUsageRange({ from: '2026-01-02', to: '2026-01-04' }, { now }), {
    range: 'custom', from: '2026-01-02', to: '2026-01-04', basis: 'total',
  })
  assert.deepEqual(usageDateKeys('2026-01-02', '2026-01-04'), ['2026-01-02', '2026-01-03', '2026-01-04'])
  assert.throws(() => resolveUsageRange({ range: 'custom', from: '2026-02-30', to: '2026-03-01' }, { now }), /valid from and to dates/)
  assert.throws(() => resolveUsageRange({ range: 'custom', from: '2026-01-03', to: '2026-01-02' }, { now }), /on or before/)
  assert.throws(() => resolveUsageRange({ basis: 'usd' }, { now }), /basis must be one of/)
})

test('sums tokens without double-counting reasoning and keeps CNY plan/API amounts separate', () => {
  const state = emptyState()
  state.projects = [project('p')]
  const row = session('p-work', 8, 3)
  const data = report({
    state,
    days: [day('2026-01-02', [row])],
    statistics: pricedStatistics(),
  })
  assert.equal(data.currency, 'CNY')
  assert.equal(data.totals.input, 10)
  assert.equal(data.totals.output, 5)
  assert.equal(data.totals.cacheRead, 3)
  assert.equal(data.totals.cacheWrite, 2)
  assert.equal(data.totals.reasoning, 7)
  assert.equal(data.totals.totalTokens, 20)
  assert.equal(data.totals.cost, 8)
  assert.equal(data.totals.apiCost, 3)
  assert.equal(data.totals.planCost, 5)
  assert.equal(data.projects[0].totals.cost, 8)
  assert.equal(data.models[0].key, 'provider:model')
  assert.equal(data.models[0].priced, true)
  assert.equal(data.models[0].totals.totalTokens, 20)
})

test('never labels canonical USD as CNY when frozen CNY fields are missing', () => {
  const state = emptyState()
  state.projects = [project('p')]
  const row = session('p-work', null, null, { cost: 99, apiCost: 88 })
  const data = report({
    state,
    days: [day('2026-01-02', [row])],
    statistics: pricedStatistics([{ key: 'provider:model', priced: true }]),
  })
  assert.equal(data.totals.cost, null)
  assert.equal(data.totals.apiCost, null)
  assert.equal(data.totals.planCost, null)
  assert.equal(data.totals.totalTokens, 20)
  assert.equal(data.coverage.missingCnySessions, 1)
  assert.equal(data.coverage.missingCnyCalls, 1)
  assert.equal(data.availability, 'partial')
  assert.equal(data.models[0].totals.cost, null)
})

test('attributes raw Lead, member, and owner sessions once instead of adding Lead aggregates', () => {
  const state = emptyState()
  state.projects = [project('p')]
  state.taskMeta[taskMetaKey('p', 'task-1')] = {
    ...defaultTaskMeta('p', 'task-1'),
    assigneeMemberId: 'p-member',
    workSessionId: 'p-work',
  }
  const nativeTasksByProject = new Map([['p', [nativeTask('task-1', 'p-owner')]]])
  const data = report({
    state,
    nativeTasksByProject,
    days: [day('2026-01-02', [
      session('p-lead-session', 1, 1),
      session('p-work', 2, 1),
      session('p-owner', 0.5, 0.5),
    ])],
    statistics: {
      ...pricedStatistics(),
      sessions: [{ id: 'p-lead-session', cost: 3.5, apiCost: 2.5 }],
    },
  })
  assert.equal(data.totals.cost, 3.5)
  assert.equal(data.coverage.mappedSessions, 3)
  assert.equal(data.coverage.unmappedSessions, 0)
  assert.equal(data.sessions.find(row => row.sessionId === 'p-work').taskId, 'task-1')
  assert.equal(data.sessions.find(row => row.sessionId === 'p-work').memberId, 'p-member')
  assert.equal(data.sessions.find(row => row.sessionId === 'p-owner').taskId, 'task-1')
  assert.equal(data.members.find(row => row.memberId === 'p-member').totals.cost, 2.5)
  assert.equal(data.tasks[0].totals.cost, 2.5)
  assert.equal(data.projects[0].totals.cost, 3.5)
})

test('skips explicitly aggregate Lead rows and reports leadAggregateSessions', () => {
  const state = emptyState()
  state.projects = [project('p')]
  const data = report({
    state,
    days: [day('2026-01-02', [
      session('p-lead-session', 99, 99, { subagentCount: 1 }),
      session('p-work', 2, 1),
    ])],
    statistics: pricedStatistics(),
  })
  assert.equal(data.totals.cost, 2)
  assert.equal(data.coverage.leadAggregateSessions, 1)
  assert.equal(data.coverage.totalSessions, 2)
  assert.equal(data.coverage.mappedSessions, 2)
})

test('uses workSessionId before member mappings and recovers source dispatched activity', () => {
  const state = emptyState()
  state.projects = [project('p', {
    members: [
      { id: 'p-lead', name: 'lead', role: 'lead', sessionId: 'p-lead-session' },
      { id: 'p-member', name: 'member', role: 'member', sessionId: 'shared-session' },
      { id: 'other-member', name: 'other', role: 'member', sessionId: 'shared-session' },
    ],
  })]
  state.taskMeta[taskMetaKey('p', 'task-1')] = {
    ...defaultTaskMeta('p', 'task-1'),
    assigneeMemberId: 'p-member',
    workSessionId: 'shared-session',
  }
  state.taskMeta[taskMetaKey('p', 'task-2')] = {
    ...defaultTaskMeta('p', 'task-2'),
    assigneeMemberId: 'p-member',
    workSessionId: null,
    activity: [{
      id: 'activity-1', at: '2026-01-02T00:00:00.000Z', actor: 'p-lead-session', kind: 'dispatched',
      message: 'Dispatched to member (work historical-session; owner historical-owner)',
    }],
  }
  const data = report({
    state,
    nativeTasksByProject: new Map([['p', [nativeTask('task-1', 'owner-1'), nativeTask('task-2', 'owner-2')]]]),
    days: [day('2026-01-02', [session('shared-session', 2, 1), session('historical-session', 3, 1)])],
    statistics: pricedStatistics(),
  })
  assert.equal(data.sessions.find(row => row.sessionId === 'shared-session').taskId, 'task-1')
  assert.equal(data.sessions.find(row => row.sessionId === 'shared-session').memberId, 'p-member')
  assert.equal(data.sessions.find(row => row.sessionId === 'historical-session').taskId, 'task-2')
})

test('keeps shared-task sessions at project/member precision and puts unknown sessions in unassigned', () => {
  const state = emptyState()
  state.projects = [project('p')]
  for (const taskId of ['task-1', 'task-2']) {
    state.taskMeta[taskMetaKey('p', taskId)] = {
      ...defaultTaskMeta('p', taskId),
      assigneeMemberId: 'p-member',
      workSessionId: 'shared-work',
    }
  }
  const data = report({
    state,
    nativeTasksByProject: new Map([['p', [nativeTask('task-1', 'owner-1'), nativeTask('task-2', 'owner-2')]]]),
    days: [day('2026-01-02', [session('shared-work', 4, 2), session('unknown', 1, 1)])],
    statistics: pricedStatistics(),
  })
  assert.equal(data.totals.cost, 4)
  assert.equal(data.members.find(row => row.memberId === 'p-member').totals.cost, 4)
  assert.deepEqual(data.tasks.map(row => row.totals.cost), [0, 0])
  assert.equal(data.coverage.ambiguousSessions, 1)
  assert.equal(data.coverage.unmappedSessions, 1)
  assert.equal(data.unassigned.sessionCount, 1)
  assert.equal(data.unassigned.totals.cost, 1)
  const shared = data.sessions.find(row => row.sessionId === 'shared-work')
  assert.equal(shared.taskId, null)
  assert.equal(shared.activityKind, 'ambiguous-task')
})

test('migration copies never inherit source work sessions while source usage stays on the source project', () => {
  const state = emptyState()
  state.projects = [
    project('source', {
      directoryMigration: { state: 'superseded', targetProjectId: 'target', createdAt: '2026-01-02T00:00:00.000Z' },
    }),
    project('target', {
      migrationSourceProjectId: 'source',
      directoryMigration: { sourceProjectId: 'source', createdAt: '2026-01-02T00:00:00.000Z' },
      lead: { memberId: 'target-lead', sessionId: 'target-lead-session' },
      members: [
        { id: 'target-lead', name: 'target lead', role: 'lead', sessionId: 'target-lead-session' },
        { id: 'target-member', name: 'target member', role: 'member', sessionId: null },
      ],
    }),
  ]
  state.taskMeta[taskMetaKey('source', 'source-task')] = {
    ...defaultTaskMeta('source', 'source-task'),
    assigneeMemberId: 'source-member',
    workSessionId: 'source-work',
  }
  state.taskMeta[taskMetaKey('target', 'target-task')] = {
    ...defaultTaskMeta('target', 'target-task'),
    assigneeMemberId: 'target-member',
    workSessionId: null,
    executions: [{
      sessionId: 'target-work', teamOwnerSessionId: 'target-owner', memberId: 'target-member',
      startedAt: '2026-01-03T00:00:00.000Z', endedAt: null, originProjectId: 'target',
    }],
    activity: [{
      id: 'copied-activity', at: '2026-01-01T00:00:00.000Z', actor: 'source-lead-session', kind: 'dispatched',
      message: 'Dispatched to source member (work source-work; owner source-owner)',
    }],
  }
  const data = report({
    state,
    nativeTasksByProject: new Map([
      ['source', [nativeTask('source-task', 'source-owner')]],
      ['target', [nativeTask('target-task', 'target-owner')]],
    ]),
    days: [day('2026-01-03', [
      session('source-lead-session', 1, 1),
      session('source-work', 5, 2),
      session('target-lead-session', 1, 1),
      session('target-work', 2, 1),
    ])],
    statistics: pricedStatistics(),
  })
  assert.equal(data.projects.find(row => row.projectId === 'source').totals.cost, 6)
  assert.equal(data.projects.find(row => row.projectId === 'target').totals.cost, 3)
  assert.equal(data.sessions.some(row => row.sessionId === 'source-work' && row.taskId === 'target-task'), false)
  assert.equal(data.sessions.find(row => row.sessionId === 'target-work').taskId, 'target-task')
  assert.equal(data.coverage.historicalSessions, 2)
})

test('counts unmapped sessions before the first local project day as historical', () => {
  const state = emptyState()
  state.projects = [project('p', { createdAt: new Date(2026, 0, 2, 12).toISOString() })]
  const oldDate = localUsageDate(new Date(2026, 0, 1, 12))
  const recentDate = localUsageDate(new Date(2026, 0, 2, 12))
  const data = report({
    state,
    days: [
      day(oldDate, [session('old-unmapped', 1, 1)]),
      day(recentDate, [session('recent-unmapped', 1, 1)]),
    ],
    statistics: pricedStatistics(),
  })
  assert.equal(data.coverage.unmappedSessions, 2)
  assert.equal(data.coverage.historicalSessions, 1)
})

test('returns unavailable with null totals when costMeter is absent', async t => {
  const { host } = await setupHost(t)
  const data = await host.usageSummary({ range: 'today', basis: 'api' })
  assert.equal(data.availability, 'unavailable')
  assert.equal(data.totals, null)
  assert.equal(data.unassigned.totals, null)
  assert.equal(data.currency, 'CNY')
  assert.equal(data.coverage.totalSessions, 0)
})

test('loads raw cost-meter sessions for summary, project, member, and task scopes', async t => {
  const state = emptyState()
  state.projects = [project('p')]
  state.taskMeta[taskMetaKey('p', 'task-1')] = {
    ...defaultTaskMeta('p', 'task-1'),
    assigneeMemberId: 'p-member',
    workSessionId: 'p-work',
  }
  const { ctx, host } = await setupHost(t, state)
  const lead = ctx.createRoot('p-lead-session')
  await ctx.agentTeams.setEnabled(lead, true)
  ctx.agentTeams.board(lead.id).tasks.push(nativeTask('task-1', 'p-owner'))
  const statisticsCalls = []
  ctx.services.set('costMeter', {
    async getBillingStatistics(query) {
      statisticsCalls.push(query)
      return {
        retainedFrom: '2026-01-01',
        retainedTo: '2026-01-02',
        models: [{ key: 'provider:model', priced: true }],
        days: [
          { date: '2026-01-01', calls: 1, cost: 30, apiCost: 10 },
          { date: '2026-01-02', calls: 0, cost: 0, apiCost: 0 },
        ],
      }
    },
    async getDaySessions(date) {
      return day(date, date === '2026-01-01' ? [session('p-work', 8, 3)] : [])
    },
  })

  const summary = await host.usageSummary({})
  assert.deepEqual(statisticsCalls[0], {})
  assert.deepEqual(statisticsCalls[1], { from: '2026-01-01', to: '2026-01-02', basis: 'total' })
  assert.equal(summary.range.from, '2026-01-01')
  assert.equal(summary.range.to, '2026-01-02')
  assert.equal(summary.basis, 'total')
  assert.equal(summary.totals.cost, 8)
  assert.equal((await host.usageProject({ projectId: 'p' })).totals.cost, 8)
  assert.equal((await host.usageMember({ projectId: 'p', memberId: 'p-member' })).totals.cost, 8)
  const task = await host.usageTask({ projectId: 'p', taskId: 'task-1' })
  assert.equal(task.totals.cost, 8)
  assert.equal(task.sessions[0].taskId, 'task-1')
})

test('serves the usage summary route with the unified unavailable response', async t => {
  const { ctx, host } = await setupHost(t)
  const disposeRoutes = registerHttpRoute(ctx, host)
  t.after(disposeRoutes)
  const route = ctx.routes.find(candidate => candidate.path === USAGE_PATHS.summary)
  const req = Readable.from([])
  req.method = 'GET'
  req.url = `${USAGE_PATHS.summary}?range=today&basis=api`
  req.headers = { host: '127.0.0.1:9411' }
  const response = mockResponse()
  await route.handler(req, response.res, {})
  assert.equal(response.state.status, 200)
  const body = JSON.parse(response.state.body)
  assert.equal(body.ok, true)
  assert.equal(body.data.availability, 'unavailable')
  assert.equal(body.data.totals, null)
  assert.equal(body.data.basis, 'api')
})

test('dispatch records structured executions and submission closes them', async t => {
  const { ctx, store, host } = await setupHost(t)
  const created = await host.createProject({ name: 'Usage execution', goal: 'Verify execution metadata', directory: process.cwd() })
  const started = await host.startLead(created.project.id)
  const added = await host.addMember({ projectId: created.project.id, name: 'Worker', role: 'member', persona: 'Worker persona' })
  const task = await host.createTask({
    projectId: created.project.id,
    title: 'Record execution',
    acceptance: ['Execution metadata is recorded'],
    assigneeMemberId: added.member.id,
  })
  const dispatched = await host.dispatchTask({
    projectId: created.project.id,
    taskId: task.task.id,
    expectedRevision: task.task.revision,
  })
  let state = await store.read()
  let meta = state.taskMeta[taskMetaKey(created.project.id, task.task.id)]
  assert.equal(meta.executions.length, 1)
  assert.deepEqual(meta.executions[0], {
    sessionId: dispatched.sessionId,
    teamOwnerSessionId: dispatched.teamOwnerSessionId,
    memberId: added.member.id,
    startedAt: meta.executions[0].startedAt,
    endedAt: null,
    originProjectId: created.project.id,
  })
  assert.equal(started.lead.sessionId, started.project.lead.sessionId)
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({
    criteriaIds: task.task.acceptance.map(item => item.id),
    evidence: 'Execution metadata verified',
  }))
  await settle()
  await store.idle()
  state = await store.read()
  meta = state.taskMeta[taskMetaKey(created.project.id, task.task.id)]
  assert.equal(typeof meta.executions[0].endedAt, 'string')
})

test('migration replay clears copied execution references from the target task metadata', async t => {
  const { ctx, store, host } = await setupHost(t)
  const created = await host.createProject({ name: 'Usage migration', goal: 'Verify execution isolation', directory: process.cwd() })
  const started = await host.startLead(created.project.id)
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === created.project.id)
    target.directoryMigration = { taskMap: {}, nativeTaskIds: [] }
    return target
  })
  const sourceMeta = {
    ...defaultTaskMeta('source', 'source-task'),
    assigneeMemberId: 'source-member',
    workSessionId: 'source-work',
    executions: [{
      sessionId: 'source-work', teamOwnerSessionId: 'source-owner', memberId: 'source-member',
      startedAt: '2026-01-01T00:00:00.000Z', endedAt: '2026-01-01T01:00:00.000Z', originProjectId: 'source',
    }],
  }
  const record = { nativeTaskIds: [] }
  await host.replayMigrationTasks(started.project, {
    items: [{
      sourceTask: nativeTask('source-task', 'source-owner', { status: 'pending' }),
      sourceMeta,
      dependsOn: [],
      preserveCompleted: false,
    }],
  }, record, ctx.agents.get(started.lead.sessionId))
  const state = await store.read()
  const targetTaskId = record.nativeTaskIds[0]
  const meta = state.taskMeta[taskMetaKey(created.project.id, targetTaskId)]
  assert.deepEqual(meta.executions, [])
  assert.equal(meta.workSessionId, null)
})
