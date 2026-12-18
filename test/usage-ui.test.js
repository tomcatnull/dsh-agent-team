import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'
import { defaultTaskMeta, mapTaskStatus, mergeTask } from '../lib/task-view.js'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const stylesheet = clientSource.match(/const stylesheet = `([\s\S]*?)`;/)?.[1]
assert.ok(stylesheet, 'client.js must define the workbench stylesheet')

function extractTopLevelFunction(name) {
  const match = clientSource.match(new RegExp(`^    (?:async )?function ${name}\\([\\s\\S]*?^    \\}`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function extractTopLevelConst(name) {
  const match = clientSource.match(new RegExp(`^    const ${name} = ([\\s\\S]*?);`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function loadLocales() {
  const declarations = ['zhCN', 'en'].map(name => {
    const match = clientSource.match(new RegExp(`^    const ${name} = \\{[\\s\\S]*?^    \\};`, 'm'))
    assert.ok(match, `client.js must define the ${name} locale`)
    return match[0]
  })
  const context = {}
  vm.runInNewContext(`${declarations.join('\n')}\nthis.zhCN = zhCN; this.en = en;`, context)
  return { zhCN: context.zhCN, en: context.en }
}

function loadUsageHelpers() {
  const names = [
    'usageRecord',
    'usageNumber',
    'usageNullableNumber',
    'usageDateKey',
    'usageRangeParams',
    'usageUrl',
    'usageTotals',
    'usageCost',
    'usageCacheHitRate',
    'formatUsageNumber',
    'formatUsageCost',
    'formatUsagePercent',
    'usageModelRows',
    'usageModelSummary',
    'usageMemberRows',
    'usageTaskRows',
    'usageSessionRows',
    'usageTrendRows',
    'usageActivityRows',
    'usageCoverage',
    'usageUnassigned',
    'usageAvailability',
    'usageHasData',
    'usageCostUnknown',
  ]
  const context = {
    API_URL: '/api/dsh-agent-team',
    USAGE_BASES: [{ id: 'api' }, { id: 'plan' }, { id: 'total' }],
    URLSearchParams,
    Intl,
    translate: (_t, key, params) => params
      ? Object.keys(params).reduce((text, name) => text.split(`{${name}}`).join(String(params[name])), key)
      : key,
  }
  const declarations = [
    extractTopLevelConst('USAGE_BASES'),
    ...names.map(extractTopLevelFunction),
  ]
  vm.runInNewContext(`${declarations.join('\n')}\nthis.helpers = { ${names.join(', ')} };`, context)
  return context.helpers
}

function loadUsageFetch() {
  const context = {
    API_URL: '/api/dsh-agent-team',
    URLSearchParams,
    translate: (_t, key) => key,
    parseResponse: async response => response.data,
  }
  const declarations = [extractTopLevelFunction('usageUrl'), extractTopLevelFunction('fetchUsage')]
  vm.runInNewContext(`${declarations.join('\n')}\nthis.fetchUsage = fetchUsage;`, context)
  return context
}

const helpers = loadUsageHelpers()

test('both locales expose the complete usage UI copy and exact unavailable message', () => {
  const { zhCN, en } = loadLocales()
  const keys = [
    'projectTabUsage',
    'usageSectionTitle',
    'usageRangeLabel',
    'usageBasisLabel',
    'usageRangeToday',
    'usageRange7d',
    'usageRange30d',
    'usageRangeAll',
    'usageBasisApi',
    'usageBasisPlan',
    'usageBasisTotal',
    'usageTotalTokens',
    'usageCost',
    'usageRequests',
    'usageCacheHitRate',
    'usageProjectRanking',
    'usageModelCount',
    'usageLoading',
    'usageLoadFailed',
    'usageEmptyTitle',
    'usageEmptyBody',
    'usageUnavailableTitle',
    'usageUnavailable',
    'usagePartialTitle',
    'usagePartial',
    'usageCoverage',
    'usageCoverageDetail',
    'usageUnassigned',
    'usageCostUnknown',
    'usageCostUnknownHint',
    'usageTrendTitle',
    'usageModelsTitle',
    'usageMembersTitle',
    'usageMemberFilter',
    'usageMember',
    'usageRole',
    'usageModel',
    'usageInput',
    'usageOutput',
    'usageCacheRead',
    'usageCacheWrite',
    'usageTotalTokens',
    'usageRelatedTasks',
    'usageLastActivity',
    'usageTasksTitle',
    'usageTask',
    'usageStatus',
    'usageOwner',
    'usageSessionCount',
    'usageSessionsTitle',
    'usageSession',
    'usageActivitiesTitle',
  ]
  for (const [name, locale] of Object.entries({ zhCN, en })) {
    for (const key of keys) {
      assert.equal(typeof locale[key], 'string', `${name} must define ${key}`)
      assert.ok(locale[key].trim(), `${name}.${key} must not be empty`)
    }
  }
  assert.equal(zhCN.usageUnavailable, '未安装或未启用 dsh-cost-meter')
  assert.match(zhCN.usageCost, /CNY/)
  assert.match(en.usageUnavailable, /dsh-cost-meter/)
})

test('usage routes use the four contracted endpoints and encode identifiers', async () => {
  const calls = []
  const context = loadUsageFetch()
  context.fetch = async (url, options) => {
    calls.push({ url, options })
    return { data: { ok: true } }
  }
  const params = { from: '2026-12-01', to: '2026-12-18', basis: 'total' }
  const cases = [
    ['/usage/summary', { ...params }, '/api/dsh-agent-team/usage/summary?from=2026-12-01&to=2026-12-18&basis=total'],
    ['/usage/project', { projectId: 'project / 1', ...params }, '/api/dsh-agent-team/usage/project?projectId=project+%2F+1&from=2026-12-01&to=2026-12-18&basis=total'],
    ['/usage/member', { projectId: 'project-1', memberId: 'member&2', ...params }, '/api/dsh-agent-team/usage/member?projectId=project-1&memberId=member%262&from=2026-12-01&to=2026-12-18&basis=total'],
    ['/usage/task', { projectId: 'project-1', taskId: 'task-2', ...params }, '/api/dsh-agent-team/usage/task?projectId=project-1&taskId=task-2&from=2026-12-01&to=2026-12-18&basis=total'],
  ]
  for (const [path, input, expected] of cases) {
    const result = await context.fetchUsage(path, input, key => key, undefined)
    assert.deepEqual(result, { ok: true })
    assert.equal(calls.at(-1).url, expected)
    assert.equal(calls.at(-1).options.method, 'GET')
    assert.equal(calls.at(-1).options.cache, 'no-store')
  }
  assert.equal(helpers.usageUrl('/usage/summary', { basis: 'total' }), '/api/dsh-agent-team/usage/summary?basis=total')
})

test('range params produce inclusive local dates and all omits from/to', () => {
  const now = new Date(2026, 11, 18, 12, 0, 0)
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.usageRangeParams('all', 'total', now))), { basis: 'total' })
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.usageRangeParams('today', 'api', now))), {
    from: '2026-12-18',
    to: '2026-12-18',
    basis: 'api',
  })
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.usageRangeParams('7d', 'plan', now))), {
    from: '2026-12-12',
    to: '2026-12-18',
    basis: 'plan',
  })
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.usageRangeParams('30d', 'total', now))), {
    from: '2026-11-19',
    to: '2026-12-18',
    basis: 'total',
  })
})

test('usage normalizers preserve token, cost, model, member, task, and session fields', () => {
  const totals = {
    input: 100,
    output: 50,
    cacheRead: 300,
    cacheWrite: 20,
    reasoning: 10,
    calls: 4,
    cost: 1.25,
    apiCost: 0.75,
    planCost: 0.5,
    totalTokens: 470,
  }
  assert.deepEqual(JSON.parse(JSON.stringify(helpers.usageTotals({ totals }))), totals)
  assert.equal(helpers.usageCost(totals, 'api'), 0.75)
  assert.equal(helpers.usageCost(totals, 'plan'), 0.5)
  assert.equal(helpers.usageCost(totals, 'total'), 1.25)
  assert.ok(Math.abs(helpers.usageCacheHitRate(totals) - (300 / 420) * 100) < 0.000001)

  const member = helpers.usageMemberRows([{
    memberId: 'member-1',
    name: 'Developer',
    role: '工程',
    totals,
    models: [{ model: 'model-a', totals }],
    taskCount: 2,
    lastActivityAt: '2026-12-18T10:00:00.000Z',
  }])[0]
  assert.equal(member.id, 'member-1')
  assert.equal(member.name, 'Developer')
  assert.equal(member.role, '工程')
  assert.equal(member.models[0].name, 'model-a')
  assert.equal(member.taskCount, 2)
  assert.equal(member.totals.totalTokens, 470)

  const task = helpers.usageTaskRows([{
    taskId: 'task-1',
    title: 'Build usage UI',
    status: 'done',
    assigneeMemberId: 'member-1',
    ownerName: 'Developer',
    totals,
    models: ['model-a'],
    sessionCount: 3,
    lastActivityAt: '2026-12-18T11:00:00.000Z',
  }])[0]
  assert.equal(task.id, 'task-1')
  assert.equal(task.title, 'Build usage UI')
  assert.equal(task.status, 'done')
  assert.equal(task.owner, 'Developer')
  assert.equal(task.models[0].name, 'model-a')
  assert.equal(task.sessionCount, 3)

  const session = helpers.usageSessionRows([{
    sessionId: 'session-1',
    title: 'Implementation session',
    memberId: 'member-1',
    taskId: 'task-1',
    activityKind: 'task',
    totals,
    models: [{ model: 'model-a', totals }],
  }])[0]
  assert.equal(session.id, 'session-1')
  assert.equal(session.memberId, 'member-1')
  assert.equal(session.taskId, 'task-1')
  assert.equal(session.activityKind, 'task')
  assert.equal(session.totals.totalTokens, 470)
})

test('partial coverage, unassigned usage, and unknown CNY remain explicit', () => {
  const data = {
    availability: 'partial',
    totals: { calls: 10, totalTokens: 1000, cost: null, apiCost: null, planCost: null },
    coverage: {
      mappedSessions: 7,
      unmappedSessions: 2,
      totalSessions: 10,
      missingLogSessions: 1,
      unpricedCalls: 3,
      missingCnySessions: 2,
      ambiguousSessions: 1,
    },
    unassigned: {
      sessionCount: 2,
      totals: { calls: 2, totalTokens: 200, cost: null, apiCost: null, planCost: null },
    },
  }
  assert.equal(helpers.usageAvailability(data), 'partial')
  assert.equal(helpers.usageCoverage(data).percent, 70)
  assert.equal(helpers.usageCoverage(data).missingCny, 2)
  assert.equal(helpers.usageUnassigned(data).sessionCount, 2)
  assert.equal(helpers.usageUnassigned(data).totals.totalTokens, 200)
  assert.equal(helpers.usageCostUnknown(data, 'total'), true)
  assert.equal(helpers.formatUsageCost(null), '—')
  assert.equal(helpers.usageAvailability({ availability: 'unavailable' }), 'unavailable')
  assert.equal(helpers.usageCostUnknown({ availability: 'unavailable', totals: { calls: 1, cost: null } }, 'total'), false)
})

test('project tabs add usage without removing overview, timeline, board, or members', () => {
  const context = {}
  vm.runInNewContext(`${extractTopLevelConst('PROJECT_DETAIL_TABS')}\nthis.tabs = PROJECT_DETAIL_TABS;`, context)
  assert.deepEqual(JSON.parse(JSON.stringify(context.tabs)).map(tab => tab.id), [
    'overview',
    'usage',
    'pipeline',
    'board',
    'members',
  ])
  assert.match(extractTopLevelFunction('isProjectDetailTab'), /PROJECT_DETAIL_TABS\.some\(tab => tab\.id === tabId\)/)
})

test('overview and project detail mount independent usage surfaces with all/total defaults', () => {
  const overview = extractTopLevelFunction('Overview')
  const detail = extractTopLevelFunction('ProjectDetail')
  const summary = extractTopLevelFunction('UsageOverviewSection')
  const project = extractTopLevelFunction('ProjectUsagePanel')
  assert.match(overview, /h\(UsageOverviewSection, \{ t, locale, onOpenProject \}\)/)
  assert.match(detail, /tab\.id === 'usage' \? h\(ProjectUsagePanel/)
  assert.match(summary, /path: '\/usage\/summary'/)
  assert.match(project, /path: '\/usage\/project'/)
  for (const source of [summary, project]) {
    assert.match(source, /useState\('all'\)/)
    assert.match(source, /useState\('total'\)/)
    assert.match(source, /resource\.loading \? h\(UsageState, \{ kind: 'loading'/)
    assert.match(source, /resource\.error \? h\(UsageState, \{ kind: 'error'/)
    assert.match(source, /usageAvailability\(data\) === 'unavailable'/)
    assert.match(source, /usageHasData\(data\)/)
  }
  assert.match(extractTopLevelFunction('useUsageResource'), /\.catch\(error => \{/)
  assert.match(extractTopLevelFunction('useUsageResource'), /setState\(\{ data: null, loading: false, error: localizeError\(error, t\) \}\)/)
})

test('member and task tables expose every required usage field and member drill-down', () => {
  const members = extractTopLevelFunction('UsageMembersTable')
  const tasks = extractTopLevelFunction('UsageTasksTable')
  for (const key of [
    'usageMember',
    'usageRole',
    'usageModel',
    'usageInput',
    'usageOutput',
    'usageCacheRead',
    'usageCacheWrite',
    'usageTotalTokens',
    'usageCost',
    'usageRelatedTasks',
    'usageLastActivity',
  ]) {
    assert.ok(members.includes(`'${key}'`), `member table must display ${key}`)
  }
  assert.match(members, /type: 'search'/)
  assert.match(members, /'aria-expanded': isExpanded/)
  assert.match(members, /h\(UsageMemberDetails/)
  assert.match(extractTopLevelFunction('UsageMemberDetails'), /path: '\/usage\/member'/)
  for (const key of [
    'usageTask',
    'usageStatus',
    'usageOwner',
    'usageTotalTokens',
    'usageCost',
    'usageModel',
    'usageSessionCount',
    'usageLastActivity',
  ]) {
    assert.ok(tasks.includes(`'${key}'`), `task table must display ${key}`)
  }
})

test('availability, partial coverage, loading, error, and empty states are rendered', () => {
  const state = extractTopLevelFunction('UsageState')
  const notice = extractTopLevelFunction('UsageNotice')
  assert.match(state, /kind === 'loading'/)
  assert.match(state, /kind === 'error'/)
  assert.match(state, /kind === 'unavailable'/)
  assert.match(state, /translate\(t, 'usageUnavailable'\)/)
  assert.match(state, /translate\(t, 'usageEmptyTitle'\)/)
  assert.match(state, /role: 'alert'/)
  assert.match(notice, /usageAvailability\(data\) === 'partial'/)
  assert.match(notice, /usageCoverage\(data\)/)
  assert.match(notice, /usageUnassigned\(data\)/)
  assert.match(notice, /usageCostUnknown\(data, basis\)/)
})

test('usage styles use DSH theme tokens and retain mobile and focus treatment', () => {
  const usageRules = [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(match => match[1].includes('.at-usage'))
  assert.ok(usageRules.length >= 20, 'usage UI must have dedicated styles')
  const usageCss = usageRules.map(match => match[0]).join('\n')
  assert.match(usageCss, /--dsw-alias-brand-primary/)
  assert.match(usageCss, /--dsw-alias-bg-layer-1/)
  assert.match(usageCss, /--dsw-alias-label-secondary/)
  assert.doesNotMatch(usageCss, /#[0-9a-f]{3,8}\b/i)
  assert.doesNotMatch(usageCss, /rgba?\(/i)
  assert.match(stylesheet, /@media\(max-width:680px\)\{[^}]*\.at-usage/)
  assert.match(usageCss, /:focus-visible/)
  assert.match(usageCss, /overflow-x:auto/)
  assert.doesNotMatch(clientSource, /@deepseek-ai\/dsh-client-ui-primitives/)
})

test('done task mapping and Kanban status vocabulary remain unchanged', () => {
  const context = {}
  const statuses = clientSource.match(/^    const TASK_STATUSES = (\[[^\n]+\]);/m)
  assert.ok(statuses, 'client.js must keep TASK_STATUSES')
  vm.runInNewContext(`this.statuses = ${statuses[1]};`, context)
  assert.deepEqual(Array.from(context.statuses), ['backlog', 'ready', 'in_progress', 'review', 'done', 'blocked'])

  const project = { id: 'project-1', members: [] }
  const nativeTask = {
    id: 'task-1',
    subject: 'Verified task',
    description: 'Verified task',
    status: 'completed',
    blockedBy: [],
    writeScopes: [],
    revision: 1,
    ready: false,
  }
  const meta = {
    ...defaultTaskMeta(project.id, 'task-1', '2026-12-18T00:00:00.000Z'),
    acceptance: [{ id: 'criterion-1', text: 'Verified', done: true }],
    reviewStatus: 'approved',
    modelRoute: { status: 'available' },
  }
  assert.equal(mapTaskStatus(nativeTask, meta), 'done')
  assert.equal(mergeTask(project, nativeTask, meta).status, 'done')
  assert.equal(mapTaskStatus(nativeTask, { ...meta, reviewStatus: 'pending' }), 'review')
  assert.equal(mapTaskStatus(nativeTask, { ...meta, acceptance: [{ id: 'criterion-1', text: 'Verified', done: false }] }), 'blocked')
})
