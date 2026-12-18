import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import { apply } from '../index.js'
import { API_PATH, MAX_BODY_BYTES, USAGE_PATHS } from '../lib/http.js'
import { FakeContext, installAgency, installWorkspaces, settle } from './helpers/fake-runtime.js'

function mockResponse() {
  let resolve
  const done = new Promise(r => { resolve = r })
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

function request(method, { body, headers = {} } = {}) {
  const payload = body === undefined ? undefined : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
  const req = Readable.from(payload === undefined ? [] : [payload])
  req.method = method
  req.headers = { host: '127.0.0.1:9411', ...headers }
  if (payload !== undefined && req.headers['content-length'] === undefined) req.headers['content-length'] = String(payload.length)
  return req
}

function agencyCatalog() {
  return {
    experts: [{
      slug: 'expert-architect',
      name: '架构师',
      nameEn: 'Architect',
      description: '负责系统架构与验证',
      descriptionEn: 'Owns architecture and verification',
      emoji: '🏗️',
      division: 'engineering',
      divisionZh: '工程',
      custom: false,
      avatar: 1,
      conflict: false,
    }],
    enabled: ['expert-architect'],
    revision: 3,
  }
}

test('registers the authenticated exact route and all nineteen JSON tools', async t => {
  const ctx = new FakeContext()
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  assert.deepEqual(ctx.routes.map(route => route.path), [API_PATH, ...Object.values(USAGE_PATHS)])
  for (const route of ctx.routes) {
    assert.equal(route.kind, 'exact')
    assert.equal(route.auth, 'required')
  }
  assert.deepEqual(ctx.toolDefinitions.map(tool => tool.name).sort(), [
    'team_add_member',
    'team_apply_team',
    'team_create_project',
    'team_delete_custom_expert',
    'team_delete_project',
    'team_delete_team',
    'team_dispatch_task',
    'team_get_project',
    'team_list_experts',
    'team_list_model_routes',
    'team_list_projects',
    'team_list_teams',
    'team_plan_tasks',
    'team_review_task',
    'team_save_custom_expert',
    'team_save_team',
    'team_submit_project_report',
    'team_submit_task',
    'team_update_task',
  ])
  for (const tool of ctx.toolDefinitions) {
    assert.equal(tool.output.schema.type, 'object')
    assert.equal(JSON.parse(tool.output.render({}, { ok: true })[0].text).ok, true)
  }
  const byName = new Map(ctx.toolDefinitions.map(tool => [tool.name, tool]))
  assert.equal(byName.get('team_save_team').parameters.team.properties.modelDefaults.type, 'object')
  assert.deepEqual(byName.get('team_list_model_routes').parameters, {})
  assert.deepEqual(byName.get('team_list_experts').parameters, {
    division: { type: 'string', description: 'Optional division key or Chinese division label.' },
    query: { type: 'string', description: 'Optional case-insensitive name, slug, or description search.' },
  })
  assert.equal(byName.get('team_add_member').parameters.name.required, undefined)
  assert.equal(byName.get('team_add_member').parameters.expert_slug.type, 'string')
  const planProperties = byName.get('team_plan_tasks').parameters.tasks.items.properties
  assert.deepEqual(planProperties.taskType.enum, ['text', 'code', 'image', 'audio', 'video'])
  assert.equal(planProperties.modelProvider.type, 'string')
  assert.equal(planProperties.model.type, 'string')
  assert.equal(planProperties.acceptance.required, true)
  assert.equal(planProperties.acceptance.minItems, 1)
  assert.equal(planProperties.acceptance.items.type, 'string')
  for (const name of ['team_update_task', 'team_dispatch_task']) {
    const properties = byName.get(name).parameters
    assert.deepEqual(properties.taskType.enum, ['text', 'code', 'image', 'audio', 'video'])
    assert.equal(properties.modelProvider.type, 'string')
    assert.equal(properties.model.type, 'string')
  }
  assert.equal(byName.get('team_update_task').parameters.acceptance.type, 'array')
  assert.equal(byName.get('team_update_task').parameters.acceptance.items.type, 'string')
  assert.deepEqual(byName.get('team_update_task').parameters.action.enum, [
    'claim',
    'release',
    'edit',
    'set_dependencies',
    'reopen',
    'reassign',
    'delete',
  ])
  const report = byName.get('team_submit_project_report').parameters
  assert.deepEqual(report.outcome.enum, ['completed', 'needs_changes', 'blocked'])
  assert.equal(report.summary.required, true)
  assert.deepEqual(report.deliverables.items, { type: 'string' })
  assert.deepEqual(report.risks.items, { type: 'string' })
})

test('serves the full model catalog and authorization through the listModelRoutes HTTP action', async t => {
  const ctx = new FakeContext({
    allowedRoutes: [{ provider: 'chat', model: 'chat-model' }],
    catalogModels: [
      { provider: 'chat', model: 'chat-model', name: 'Chat model' },
      { provider: 'chat', model: 'catalog-only', name: 'Catalog only' },
    ],
  })
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const response = mockResponse()
  await ctx.routes[0].handler(request('POST', {
    body: { action: 'listModelRoutes', payload: {} },
    headers: { origin: 'http://127.0.0.1:9411' },
  }), response.res, {})
  assert.equal(response.state.status, 200)
  const body = JSON.parse(response.state.body)
  assert.equal(body.ok, true)
  assert.deepEqual(body.data.allowedModels, [
    { provider: 'chat', model: 'chat-model', taskTypes: ['text', 'code'] },
  ])
  assert.deepEqual(body.data.catalogModels, [
    {
      provider: 'chat', model: 'chat-model', name: 'Chat model', taskTypes: ['text', 'code'],
      authorized: true, unavailable: false, authorizationReason: 'allowed',
    },
    {
      provider: 'chat', model: 'catalog-only', name: 'Catalog only', taskTypes: ['text', 'code'],
      authorized: false, unavailable: true, authorizationReason: 'not_allowed',
    },
  ])
  assert.deepEqual(body.data.catalogFailures, [])

  const listTool = ctx.toolDefinitions.find(tool => tool.name === 'team_list_model_routes')
  const toolResult = await listTool.execute({}, { agent: ctx.createRoot() })
  assert.deepEqual(toolResult.catalogModels, body.data.catalogModels)
})

test('returns visible errors when model catalog or authorization settings cannot be read', async t => {
  const catalogError = Object.assign(new Error('catalog offline'), { code: 'CATALOG_OFFLINE' })
  const unavailable = new FakeContext({ modelCatalogError: catalogError })
  await apply(unavailable, {})
  t.after(() => unavailable.dispose())
  const failedCatalog = mockResponse()
  await unavailable.routes[0].handler(request('POST', {
    body: { action: 'listModelRoutes', payload: {} },
    headers: { origin: 'http://127.0.0.1:9411' },
  }), failedCatalog.res, {})
  assert.equal(failedCatalog.state.status, 503)
  assert.equal(JSON.parse(failedCatalog.state.body).error.code, 'MODEL_CATALOG_UNAVAILABLE')

  const settingsError = Object.assign(new Error('allowedModels must contain at least one route'), {
    code: 'INVALID_MODEL_SELECTION_SETTINGS',
  })
  const invalid = new FakeContext({ modelSelectionError: settingsError })
  await apply(invalid, {})
  t.after(() => invalid.dispose())
  const failedSettings = mockResponse()
  await invalid.routes[0].handler(request('POST', {
    body: { action: 'listModelRoutes', payload: {} },
    headers: { origin: 'http://127.0.0.1:9411' },
  }), failedSettings.res, {})
  assert.equal(failedSettings.state.status, 409)
  assert.equal(JSON.parse(failedSettings.state.body).error.code, 'INVALID_MODEL_SELECTION_SETTINGS')
})

test('serves GET state and returns the created project object from POST', async t => {
  const ctx = new FakeContext()
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const handler = ctx.routes[0].handler
  const initial = mockResponse()
  await handler(request('GET'), initial.res, {})
  assert.equal(initial.state.status, 200)
  const initialBody = JSON.parse(initial.state.body)
  assert.equal(initialBody.ok, true)
  assert.deepEqual(Object.keys(initialBody.data).sort(), ['customExperts', 'customTeams', 'expertImport', 'experts', 'overview', 'presetTeams', 'projects', 'settings', 'tasks'])
  assert.deepEqual(initialBody.data.projects, [])
  assert.deepEqual(initialBody.data.tasks, [])
  assert.equal(initialBody.data.experts.length, 331)
  assert.equal(initialBody.data.expertImport.source, 'bundled-agency-agents')
  assert.equal(initialBody.data.expertImport.count, 331)
  assert.equal(initialBody.data.settings.revision, 1)
  assert.deepEqual(initialBody.data.settings.drawer, {
    projectScope: 'active',
    sort: 'attention',
    density: 'compact',
    showMetrics: true,
    autoExpandFirst: false,
  })
  assert.equal(initialBody.data.settings.refreshIntervalMs, 5_000)

  const created = mockResponse()
  await handler(request('POST', {
    body: {
      action: 'createProject',
      payload: { name: 'HTTP project', goal: 'Exercise the API', directory: process.cwd() },
    },
    headers: { origin: 'http://127.0.0.1:9411' },
  }), created.res, {})
  assert.equal(created.state.status, 200)
  const createdBody = JSON.parse(created.state.body)
  assert.equal(createdBody.ok, true)
  assert.equal(typeof createdBody.data.id, 'string')
  assert.ok(createdBody.data.id.length > 0)
  assert.equal(createdBody.data.name, 'HTTP project')
  assert.equal(createdBody.data.project, undefined)

  const started = mockResponse()
  await handler(request('POST', {
    body: { action: 'startLead', payload: { projectId: createdBody.data.id } },
  }), started.res, {})
  assert.equal(started.state.status, 200)
  const startedBody = JSON.parse(started.state.body)
  assert.equal(startedBody.ok, true)
  assert.equal(startedBody.data.lead.sessionId, startedBody.data.project.lead.sessionId)
  assert.equal(startedBody.data.started, true)
})

test('submits project reports through HTTP and preserves manual task updates', async t => {
  const ctx = new FakeContext()
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const handler = ctx.routes[0].handler
  const post = async (action, payload = {}) => {
    const response = mockResponse()
    await handler(request('POST', { body: { action, payload } }), response.res, {})
    return { status: response.state.status, body: JSON.parse(response.state.body) }
  }

  const created = await post('createProject', {
    name: 'HTTP report project',
    goal: 'Deliver a verified report',
    directory: process.cwd(),
  })
  assert.equal(created.status, 200)
  const projectId = created.body.data.id
  const started = await post('startLead', { projectId })
  assert.equal(started.status, 200)

  const task = await post('createTask', {
    projectId,
    title: 'Manual task remains editable',
    acceptance: ['Manual edit is preserved'],
  })
  assert.equal(task.status, 200)
  const edited = await post('updateTask', {
    projectId,
    taskId: task.body.data.task.id,
    expectedRevision: task.body.data.task.revision,
    action: 'edit',
    title: 'Manually edited task',
  })
  assert.equal(edited.status, 200)
  assert.equal(edited.body.data.task.title, 'Manually edited task')

  const rejected = await post('submitProjectReport', {
    projectId,
    outcome: 'completed',
    summary: '任务尚未完成，不能提交完成报告。',
    deliverables: [],
    risks: [],
  })
  assert.equal(rejected.status, 409)
  assert.equal(rejected.body.error.code, 'PROJECT_TASKS_NOT_COMPLETED')

  const claimed = await post('updateTask', {
    projectId,
    taskId: edited.body.data.task.id,
    expectedRevision: edited.body.data.task.revision,
    action: 'claim',
  })
  assert.equal(claimed.status, 200)
  const lead = ctx.agents.get(started.body.data.lead.sessionId)
  const updateTool = ctx.toolDefinitions.find(tool => tool.name === 'team_update_task')
  await assert.rejects(
    updateTool.execute({
      project_id: projectId,
      task_id: edited.body.data.task.id,
      expected_revision: claimed.body.data.task.revision,
      action: 'complete',
    }, { agent: lead }),
    error => error.status === 409 && error.code === 'TASK_COMPLETION_REQUIRES_REVIEW',
  )
  const rejectedCompletion = await post('updateTask', {
    projectId,
    taskId: edited.body.data.task.id,
    expectedRevision: claimed.body.data.task.revision,
    action: 'complete',
  })
  assert.equal(rejectedCompletion.status, 409)
  assert.equal(rejectedCompletion.body.error.code, 'TASK_COMPLETION_REQUIRES_REVIEW')
  assert.equal(ctx.agentTeams.getTask(lead, edited.body.data.task.id).status, 'in_progress')

  const taskSubmission = await post('submitTask', {
    projectId,
    taskId: edited.body.data.task.id,
    expectedRevision: claimed.body.data.task.revision,
    evidence: 'Manual edit was preserved and verified',
    criteriaIds: claimed.body.data.task.acceptance.map(item => item.id),
  })
  assert.equal(taskSubmission.status, 200)
  assert.equal(taskSubmission.body.data.task.status, 'review')
  const completed = await post('reviewTask', {
    projectId,
    taskId: edited.body.data.task.id,
    expectedRevision: taskSubmission.body.data.task.revision,
    decision: 'approve',
  })
  assert.equal(completed.status, 200)
  assert.equal(completed.body.data.task.status, 'done')

  const submitted = await post('submitProjectReport', {
    projectId,
    outcome: 'completed',
    summary: '已完成手动任务编辑并验证报告接口。',
    deliverables: ['可编辑任务', '中文交付报告'],
    risks: [],
  })
  assert.equal(submitted.status, 200)
  assert.equal(submitted.body.data.project.status, 'completed')
  assert.equal(submitted.body.data.project.report.outcome, 'completed')
  assert.deepEqual(submitted.body.data.project.report.deliverables, ['可编辑任务', '中文交付报告'])

  const state = mockResponse()
  await handler(request('GET'), state.res, {})
  const stored = JSON.parse(state.state.body).data.projects.find(project => project.id === projectId)
  assert.deepEqual(stored.report, submitted.body.data.project.report)
})

test('exposes workspace import candidates, inspection, and partial import through HTTP', async t => {
  const ctx = new FakeContext()
  const registry = installWorkspaces(ctx, [{
    id: 'ws-http',
    path: process.cwd(),
    title: 'HTTP Workspace',
    sessionIds: ['session-1'],
  }])
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const handler = ctx.routes[0].handler

  const listed = mockResponse()
  await handler(request('POST', { body: { action: 'listImportCandidates', payload: {} } }), listed.res, {})
  assert.equal(listed.state.status, 200)
  const listedBody = JSON.parse(listed.state.body)
  assert.equal(listedBody.ok, true)
  assert.equal(listedBody.data.available, true)
  assert.equal(listedBody.data.workspaces[0].workspaceId, 'ws-http')
  assert.equal(listedBody.data.workspaces[0].importState, 'available')

  const inspected = mockResponse()
  await handler(request('POST', {
    body: { action: 'inspectDirectory', payload: { directory: process.cwd() } },
  }), inspected.res, {})
  assert.equal(inspected.state.status, 200)
  const inspectedBody = JSON.parse(inspected.state.body)
  assert.equal(inspectedBody.data.workspaceId, 'ws-http')
  assert.equal(inspectedBody.data.state, 'available')

  const imported = mockResponse()
  await handler(request('POST', {
    body: { action: 'importProjects', payload: { items: [{ source: 'workspace', workspaceId: 'ws-http' }] } },
  }), imported.res, {})
  assert.equal(imported.state.status, 200)
  const importedBody = JSON.parse(imported.state.body)
  assert.equal(importedBody.data.createdCount, 1)
  assert.equal(importedBody.data.results[0].status, 'created')
  assert.equal(importedBody.data.results[0].project.importSource.workspaceId, 'ws-http')
  assert.equal(registry.calls.create, 0)

  const state = mockResponse()
  await handler(request('GET'), state.res, {})
  assert.equal(state.state.status, 200)
  const stateBody = JSON.parse(state.state.body)
  assert.deepEqual(Object.keys(stateBody.data).sort(), ['customExperts', 'customTeams', 'expertImport', 'experts', 'overview', 'presetTeams', 'projects', 'settings', 'tasks'])
  assert.equal(stateBody.data.projects.length, 1)
  assert.equal(stateBody.data.projects[0].name, 'HTTP Workspace')
})

test('imports experts through HTTP and exposes them to GET and team_list_experts', async t => {
  const ctx = new FakeContext()
  installAgency(ctx, { catalog: agencyCatalog(), version: '1.4.7' })
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  await settle()
  const handler = ctx.routes[0].handler

  const imported = mockResponse()
  await handler(request('POST', { body: { action: 'importExperts', payload: {} } }), imported.res, {})
  assert.equal(imported.state.status, 200)
  const importedBody = JSON.parse(imported.state.body)
  assert.equal(importedBody.ok, true)
  assert.deepEqual(Object.keys(importedBody.data).sort(), ['expertImport', 'experts'])
  assert.equal(importedBody.data.experts.length, 332)
  const importedExpert = importedBody.data.experts.find(expert => expert.slug === 'expert-architect')
  assert.equal(importedExpert.name, '架构师')
  assert.equal(importedExpert.enabled, true)
  assert.equal(importedBody.data.expertImport.source, 'agency-agents')
  assert.equal(importedBody.data.expertImport.version, '1.4.7')
  assert.equal(importedBody.data.expertImport.revision, 3)
  assert.equal(importedBody.data.expertImport.count, 332)

  const state = mockResponse()
  await handler(request('GET'), state.res, {})
  const stateBody = JSON.parse(state.state.body)
  assert.ok(stateBody.data.experts.some(expert => expert.slug === 'expert-architect'))
  assert.deepEqual(stateBody.data.expertImport, importedBody.data.expertImport)

  const listTool = ctx.toolDefinitions.find(tool => tool.name === 'team_list_experts')
  const listed = await listTool.execute({ division: '工程', query: 'expert-architect' })
  assert.equal(listed.total, 1)
  assert.equal(listed.experts[0].slug, 'expert-architect')
})

test('keeps bundled experts when Agency is unavailable and preserves explicit import errors', async t => {
  const ctx = new FakeContext()
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  await settle()
  assert.equal(ctx.routes.length, 5)
  assert.equal(ctx.toolDefinitions.length, 19)
  assert.deepEqual(warnings, [])

  const state = mockResponse()
  await ctx.routes[0].handler(request('GET'), state.res, {})
  const body = JSON.parse(state.state.body)
  assert.equal(body.ok, true)
  assert.equal(body.data.experts.length, 331)
  assert.equal(body.data.expertImport.source, 'bundled-agency-agents')
  assert.equal(body.data.expertImport.errorCode, undefined)
  assert.equal(body.data.expertImport.error, undefined)

  const failedImport = mockResponse()
  await ctx.routes[0].handler(request('POST', { body: { action: 'importExperts', payload: {} } }), failedImport.res, {})
  assert.equal(failedImport.state.status, 503)
  assert.equal(JSON.parse(failedImport.state.body).error.code, 'AGENCY_UNAVAILABLE')
})

test('updates settings through HTTP with CAS and returns them in subsequent GET state', async t => {
  const ctx = new FakeContext()
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const handler = ctx.routes[0].handler
  const updated = mockResponse()
  await handler(request('POST', {
    body: {
      action: 'updateSettings',
      payload: {
        expectedSettingsRevision: 1,
        settings: { drawer: { projectScope: 'all', sort: 'recent' }, refreshIntervalMs: 10_000 },
      },
    },
    headers: { origin: 'http://127.0.0.1:9411' },
  }), updated.res, {})
  assert.equal(updated.state.status, 200)
  const updatedBody = JSON.parse(updated.state.body)
  assert.equal(updatedBody.ok, true)
  assert.equal(updatedBody.data.settings.revision, 2)
  assert.equal(updatedBody.data.settings.drawer.projectScope, 'all')
  assert.equal(updatedBody.data.settings.drawer.sort, 'recent')
  assert.equal(updatedBody.data.settings.refreshIntervalMs, 10_000)

  const conflict = mockResponse()
  await handler(request('POST', {
    body: {
      action: 'updateSettings',
      payload: { expectedSettingsRevision: 1, settings: { refreshIntervalMs: 0 } },
    },
    headers: { origin: 'http://127.0.0.1:9411' },
  }), conflict.res, {})
  assert.equal(conflict.state.status, 409)
  assert.equal(JSON.parse(conflict.state.body).error.code, 'SETTINGS_REVISION_CONFLICT')

  const after = mockResponse()
  await handler(request('GET'), after.res, {})
  assert.equal(after.state.status, 200)
  assert.deepEqual(JSON.parse(after.state.body).data.settings, updatedBody.data.settings)
})

test('rejects missing authentication, cross-origin requests, and oversized bodies', async t => {
  const ctx = new FakeContext()
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const handler = ctx.routes[0].handler

  const unauthenticated = mockResponse()
  await handler(request('GET'), unauthenticated.res, undefined)
  assert.equal(unauthenticated.state.status, 401)

  const crossOrigin = mockResponse()
  await handler(request('GET', { headers: { origin: 'http://evil.example' } }), crossOrigin.res, {})
  assert.equal(crossOrigin.state.status, 403)
  assert.equal(JSON.parse(crossOrigin.state.body).error.code, 'ORIGIN_FORBIDDEN')

  const oversized = mockResponse()
  await handler(request('POST', {
    body: 'x'.repeat(MAX_BODY_BYTES + 1),
    headers: { 'content-type': 'application/json' },
  }), oversized.res, {})
  assert.equal(oversized.state.status, 413)
  assert.equal(JSON.parse(oversized.state.body).error.code, 'BODY_TOO_LARGE')
})

test('exposes custom team/expert CRUD, merged views, and team tools through HTTP', async t => {
  const ctx = new FakeContext()
  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const handler = ctx.routes[0].handler
  const post = async (action, payload = {}) => {
    const response = mockResponse()
    await handler(request('POST', { body: { action, payload } }), response.res, {})
    return { status: response.state.status, body: JSON.parse(response.state.body) }
  }

  const createdExpert = await post('createCustomExpert', {
    name: 'HTTP 自定义专家',
    division: 'engineering',
    divisionZh: '工程',
    skills: ['API'],
    persona: 'HTTP 自定义人格。',
  })
  assert.equal(createdExpert.status, 200)
  const expert = createdExpert.body.data.expert
  const createdTeam = await post('createCustomTeam', {
    name: 'HTTP 自定义团队',
    goal: '验证 HTTP 与工具契约',
    tags: ['HTTP'],
    members: [{ source: 'custom', customExpertId: expert.id }],
  })
  assert.equal(createdTeam.status, 200)
  const team = createdTeam.body.data.team

  const state = mockResponse()
  await handler(request('GET'), state.res, {})
  const stateBody = JSON.parse(state.state.body)
  assert.equal(stateBody.data.customExperts[0].id, expert.id)
  assert.equal(stateBody.data.customTeams[0].id, team.id)
  const customView = stateBody.data.experts.find(candidate => candidate.slug === expert.slug)
  assert.equal(customView.source, 'custom')
  assert.equal(customView.custom, true)
  assert.equal(stateBody.data.presetTeams.length, 6)

  const tools = new Map(ctx.toolDefinitions.map(tool => [tool.name, tool]))
  const listedTeams = await tools.get('team_list_teams').execute({})
  assert.equal(listedTeams.presetTeams.length, 6)
  assert.equal(listedTeams.customTeams[0].id, team.id)
  const listedExperts = await tools.get('team_list_experts').execute({ query: 'HTTP 自定义专家' })
  assert.equal(listedExperts.total, 1)
  assert.equal(listedExperts.experts[0].source, 'custom')

  const savedExpert = await tools.get('team_save_custom_expert').execute({
    action: 'update',
    custom_expert_id: expert.id,
    expected_revision: 1,
    expert: { persona: '更新后的 HTTP 人格。' },
  })
  assert.equal(savedExpert.expert.revision, 2)
  const savedTeam = await tools.get('team_save_team').execute({
    action: 'update',
    team_id: team.id,
    expected_revision: 1,
    team: { name: 'HTTP 自定义团队 v2' },
  })
  assert.equal(savedTeam.team.revision, 2)

  const createdProject = await post('createProject', {
    name: 'HTTP team project',
    goal: 'Apply the saved team',
    directory: process.cwd(),
    teamId: team.id,
  })
  assert.equal(createdProject.status, 200)
  const project = createdProject.body.data
  assert.equal(project.teamId, team.id)
  assert.equal(project.members.length, 2)
  assert.equal(project.members.some(member => member.name === '通用执行者'), false)

  const started = await post('startLead', { projectId: project.id })
  assert.equal(started.status, 200)
  const lead = ctx.agents.get(started.body.data.lead.sessionId)
  const applied = await tools.get('team_apply_team').execute(
    { project_id: project.id, team_id: team.id },
    { agent: lead },
  )
  assert.equal(applied.added, 0)
  assert.equal(applied.unchanged, 1)

  const protectedDelete = await post('deleteCustomExpert', {
    customExpertId: expert.id,
    expectedRevision: 2,
  })
  assert.equal(protectedDelete.status, 409)
  assert.equal(protectedDelete.body.error.code, 'CUSTOM_EXPERT_IN_USE')
  const deletedTeam = await tools.get('team_delete_team').execute({
    team_id: team.id,
    expected_revision: 2,
  })
  assert.equal(deletedTeam.deleted, true)
  const deletedExpert = await post('deleteCustomExpert', {
    customExpertId: expert.id,
    expectedRevision: 2,
  })
  assert.equal(deletedExpert.status, 200)
  assert.equal(deletedExpert.body.data.deleted, true)
})
