import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { registerHttpRoute } from '../lib/http.js'
import { MetadataStore } from '../lib/store.js'
import { taskMetaKey } from '../lib/task-view.js'
import { registerTools } from '../lib/tools.js'
import { FakeContext, fakeError } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function directories(t) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-agent-team-delete-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, 'source')
  const target = join(root, 'target')
  await Promise.all([mkdir(source), mkdir(target)])
  await Promise.all([
    writeFile(join(source, 'keep.txt'), 'source directory must remain'),
    writeFile(join(target, 'keep.txt'), 'migration copy must remain'),
  ])
  return { source, target }
}

async function createEmptyProject(host, directory, name = 'Delete fixture') {
  return host.createProject({ name, goal: 'Verify safe project deletion', directory })
}

async function migratedFixture(t) {
  const { ctx, store, host } = await setup(t)
  const { source, target } = await directories(t)
  const createdSource = await createEmptyProject(host, source, 'Migrated source')
  const startedSource = await host.startLead(createdSource.project.id)
  const sourceLead = ctx.agents.get(startedSource.lead.sessionId)
  const added = await host.addMember({
    projectId: createdSource.project.id,
    name: 'Implementer',
    role: 'developer',
    skills: ['javascript'],
  })
  const createdTask = await host.createTask({
    projectId: createdSource.project.id,
    title: 'Historical task',
    acceptance: ['History is retained'],
    assigneeMemberId: added.member.id,
  })
  const createdTarget = await createEmptyProject(host, target, 'Migration copy')
  const startedTarget = await host.startLead(createdTarget.project.id)
  const targetLeadId = startedTarget.lead.sessionId

  await store.mutate(draft => {
    const sourceProject = draft.projects.find(project => project.id === createdSource.project.id)
    sourceProject.status = 'paused'
    sourceProject.autoAdvance = false
    sourceProject.migratedToProjectId = createdTarget.project.id
    sourceProject.directoryMigration = {
      migrationId: 'delete-fixture-migration',
      state: 'superseded',
      sourceProjectId: sourceProject.id,
      targetProjectId: createdTarget.project.id,
      rollbackAvailable: false,
    }
    sourceProject.report = {
      outcome: 'completed',
      summary: 'Historical source report',
      deliverables: ['Retained native history'],
      risks: [],
      updatedAt: '2026-12-18T00:00:00.000Z',
    }
    draft.taskMeta[taskMetaKey(createdTarget.project.id, 'keep-copy-metadata')] = {
      id: 'keep-copy-metadata',
      projectId: createdTarget.project.id,
    }
    return sourceProject
  })

  const owner = ctx.subagents.createChild(sourceLead)
  const work = ctx.createRoot(`delete-work-${createdTask.task.id}`)
  const registry = ctx.get('workspaceRegistry')
  const sourceWorkspace = registry.get(startedSource.project.importSource.workspaceId)
  await Promise.all([
    sourceWorkspace.attachSession(owner.id),
    sourceWorkspace.attachSession(work.id),
  ])
  await store.mutate(draft => {
    const sourceProject = draft.projects.find(project => project.id === createdSource.project.id)
    const member = sourceProject.members.find(candidate => candidate.id === added.member.id)
    member.sessionId = work.id
    member.teamOwnerSessionId = owner.id
    draft.taskMeta[taskMetaKey(sourceProject.id, createdTask.task.id)].workSessionId = work.id
    return sourceProject
  })
  const assigned = await ctx.agentTeams.updateTask(sourceLead, {
    taskId: createdTask.task.id,
    expectedRevision: createdTask.task.revision,
    action: 'reassign',
    owner: owner.id,
  })
  await ctx.agentTeams.updateTask(sourceLead, {
    taskId: createdTask.task.id,
    expectedRevision: assigned.revision,
    action: 'complete',
  })

  return {
    ctx,
    store,
    host,
    source,
    target,
    sourceId: createdSource.project.id,
    targetId: createdTarget.project.id,
    sourceLead,
    targetLeadId,
    sourceWorkspace,
    targetWorkspace: registry.get(startedTarget.project.importSource.workspaceId),
    memberId: added.member.id,
    taskId: createdTask.task.id,
    ownerId: owner.id,
    workId: work.id,
    registry,
  }
}

function mockResponse() {
  const state = { status: undefined, body: '' }
  return {
    state,
    res: {
      setHeader() {},
      writeHead(status) { state.status = status },
      end(text) { state.body += text ?? '' },
    },
  }
}

function postRequest(body) {
  const payload = Buffer.from(JSON.stringify(body))
  const req = Readable.from([payload])
  req.method = 'POST'
  req.headers = {
    host: '127.0.0.1:9411',
    origin: 'http://127.0.0.1:9411',
    'content-length': String(payload.length),
  }
  return req
}

test('requires confirmation, reports missing projects, and deletes an unstarted empty project without touching its directory', async t => {
  const { host, store } = await setup(t)
  const { source } = await directories(t)
  const created = await createEmptyProject(host, source)
  const projectId = created.project.id

  await assert.rejects(
    host.deleteProject({ projectId }),
    error => error.code === 'PROJECT_DELETE_CONFIRM_REQUIRED'
      && error.status === 400
      && error.details?.reason === 'confirmation_required',
  )
  await assert.rejects(
    host.deleteProject({ projectId: 'missing-project', confirm: true }),
    error => error.code === 'PROJECT_NOT_FOUND' && error.status === 404,
  )

  const result = await host.deleteProject({ projectId, confirm: true })
  assert.deepEqual(result, {
    projectId,
    deleted: true,
    archivedSessionIds: [],
    warnings: [],
  })
  assert.equal((await store.read()).projects.length, 0)
  assert.equal(await readFile(join(source, 'keep.txt'), 'utf8'), 'source directory must remain')
})

test('blocks unmigrated projects with tasks, reports, or an existing lead session', async t => {
  const { host, store } = await setup(t)
  const { source, target } = await directories(t)
  const withTasks = await createEmptyProject(host, source, 'Task history')
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === withTasks.project.id)
    project.taskIds = ['historical-task']
    return project
  })
  await assert.rejects(
    host.deleteProject({ projectId: withTasks.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'has_tasks',
  )

  const withReport = await createEmptyProject(host, target, 'Report only')
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === withReport.project.id)
    project.report = { outcome: 'blocked', summary: 'No tasks', deliverables: [], risks: [] }
    return project
  })
  await assert.rejects(
    host.deleteProject({ projectId: withReport.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'has_tasks',
  )

  const started = await createEmptyProject(host, source, 'Started but not migrated')
  await host.startLead(started.project.id)
  await assert.rejects(
    host.deleteProject({ projectId: started.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'not_migrated',
  )
  assert.equal((await store.read()).projects.length, 3)
})

test('rejects directory-migration copies even when they otherwise look empty', async t => {
  const { host, store } = await setup(t)
  const { source, target } = await directories(t)
  const linkedCopy = await createEmptyProject(host, source, 'Linked migration copy')
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === linkedCopy.project.id)
    project.migrationSourceProjectId = 'source-project'
    return project
  })
  await assert.rejects(
    host.deleteProject({ projectId: linkedCopy.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'not_migrated',
  )

  const markerCopy = await createEmptyProject(host, target, 'Marker migration copy')
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === markerCopy.project.id)
    project.directoryMigration = {
      migrationId: 'copy-migration',
      state: 'ready',
      sourceProjectId: 'source-project',
      targetProjectId: project.id,
      rollbackAvailable: true,
    }
    return project
  })
  await assert.rejects(
    host.deleteProject({ projectId: markerCopy.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'not_migrated',
  )
  assert.equal((await store.read()).projects.length, 2)
})

test('rejects running sessions, active member runs, and in-progress native tasks', async t => {
  const runningLead = await setup(t)
  const leadProject = await createEmptyProject(runningLead.host, process.cwd(), 'Running lead')
  const started = await runningLead.host.startLead(leadProject.project.id)
  runningLead.ctx.agents.get(started.lead.sessionId).status = 'running'
  await assert.rejects(
    runningLead.host.deleteProject({ projectId: leadProject.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'running',
  )

  const fixture = await migratedFixture(t)
  fixture.ctx.agents.get(fixture.workId).status = 'running'
  await assert.rejects(
    fixture.host.deleteProject({ projectId: fixture.sourceId, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'running',
  )
  fixture.ctx.agents.get(fixture.workId).status = 'idle'

  fixture.host.memberRuns.set('active-run', {
    projectId: fixture.sourceId,
    agentId: fixture.workId,
    workSessionId: fixture.workId,
    teamOwnerSessionId: fixture.ownerId,
  })
  await assert.rejects(
    fixture.host.deleteProject({ projectId: fixture.sourceId, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'running',
  )
  fixture.host.memberRuns.delete('active-run')

  const reopened = await fixture.ctx.agentTeams.updateTask(fixture.sourceLead, {
    taskId: fixture.taskId,
    expectedRevision: 3,
    action: 'reopen',
  })
  await fixture.ctx.agentTeams.updateTask(fixture.sourceLead, {
    taskId: fixture.taskId,
    expectedRevision: reopened.revision,
    action: 'claim',
  })
  await assert.rejects(
    fixture.host.deleteProject({ projectId: fixture.sourceId, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED' && error.details?.reason === 'running',
  )
  assert.equal((await fixture.store.read()).projects.length, 2)
})

test('rejects deletion when native task state cannot be read', async t => {
  const { ctx, host, store } = await setup(t)
  const created = await createEmptyProject(host, process.cwd(), 'Unknown native state')
  await host.startLead(created.project.id)
  ctx.agentTeams.listTasks = () => { throw new Error('injected projection failure') }

  await assert.rejects(
    host.deleteProject({ projectId: created.project.id, confirm: true }),
    error => error.code === 'PROJECT_DELETE_BLOCKED'
      && error.details?.reason === 'native_state_unknown'
      && error.details?.message.includes('injected projection failure'),
  )
  assert.equal((await store.read()).projects.length, 1)
})

test('requires the project lead caller for Host and tool deletion', async t => {
  const fixture = await migratedFixture(t)
  const otherCaller = fixture.ctx.createRoot('not-the-project-lead')
  await assert.rejects(
    fixture.host.deleteProject({ projectId: fixture.sourceId, confirm: true }, otherCaller),
    error => error.code === 'FORBIDDEN' && error.status === 403,
  )
  assert.equal((await fixture.store.read()).projects.length, 2)
  assert.deepEqual(fixture.registry.archiveSessionCalls, [])

  const result = await fixture.host.deleteProject(
    { projectId: fixture.sourceId, confirm: true },
    fixture.sourceLead,
  )
  assert.equal(result.deleted, true)
  assert.equal(result.projectId, fixture.sourceId)
})

test('archives all associated sessions, removes only source metadata and runtime state, and preserves directories, logs, native tasks, and the migration copy', async t => {
  const fixture = await migratedFixture(t)
  const {
    host,
    ctx,
    store,
    registry,
    sourceId,
    targetId,
    sourceLead,
    targetLeadId,
    sourceWorkspace,
    targetWorkspace,
    memberId,
    taskId,
    ownerId,
    workId,
  } = fixture
  const nativeTasksBefore = structuredClone(ctx.agentTeams.listTasks(sourceLead))
  const disposed = []
  const promptDisposed = []
  const leadHandle = { dispose: async () => disposed.push('lead') }
  const workHandle = { dispose: async () => disposed.push('work') }
  const workEntry = { sessionId: workId, handle: workHandle }
  host.leadHandles.set(sourceId, { sessionId: sourceLead.id, handle: leadHandle })
  host.memberHandles.set(`${sourceId}:${memberId}`, workEntry)
  host.memberWorkHandles.set(workId, workEntry)
  host.memberOwnerActivations.set(`${sourceId}:${memberId}`, {
    sessionId: ownerId,
    activation: { dispose: async () => disposed.push('owner') },
  })
  host.promptDisposers.set(`${sourceLead.id}:${sourceId}`, () => promptDisposed.push('lead'))
  host.promptDisposers.set(`${workId}:member:${sourceId}:${memberId}`, () => promptDisposed.push('member'))
  host.autoAdvanceDispatchFailures.set(JSON.stringify([sourceId, taskId, 1]), new Error('source'))
  host.autoAdvanceDispatchFailures.set(JSON.stringify(['other-project', taskId, 1]), new Error('other'))
  host.autoAdvanceReviewReminders.add(JSON.stringify([sourceId, taskId, 1]))
  host.autoAdvanceReviewReminders.add(JSON.stringify(['other-project', taskId, 1]))
  host.autoAdvanceReturnReminders.add(JSON.stringify([sourceId, taskId, 1]))
  host.autoAdvanceBlockedReminders.set(sourceId, 'source')
  host.autoAdvanceBlockedReminders.set('other-project', 'other')
  host.autoAdvanceAcceptanceReminders.set(sourceId, 'source')
  host.autoAdvanceCompletions.set(sourceId, { sent: false })
  host.autoAdvancePlanning.set(sourceId, { count: 1 })
  host.memberStarts.set('other-project:member', Promise.resolve())
  host.leadStarts.set('other-project', Promise.resolve())
  host.memberRuns.set('other-run', { projectId: 'other-project' })
  host.projectMigrations.set('other-migration', { sourceProjectId: 'other-project', targetProjectId: 'other-target' })
  host.executorMigrations.set('other-project', Promise.resolve())

  const result = await host.deleteProject({ projectId: sourceId, confirm: true })

  assert.equal(result.deleted, true)
  assert.deepEqual(result.archivedSessionIds, [sourceLead.id, workId, ownerId])
  assert.ok(result.warnings.some(warning => warning.startsWith('Project Session logs that were retained: ')))
  assert.deepEqual(registry.archiveSessionCalls, [sourceLead.id, workId, ownerId].map(sessionId => ({
    sessionId,
    options: { stopActivity: true },
  })))
  assert.equal(registry.archivedSessionIds.includes(targetLeadId), false)
  assert.equal(registry.calls.delete, 0)
  assert.deepEqual(disposed.sort(), ['lead', 'owner', 'work'])
  assert.deepEqual(promptDisposed.sort(), ['lead', 'member'])
  assert.equal(host.leadHandles.has(sourceId), false)
  assert.equal(host.memberHandles.has(`${sourceId}:${memberId}`), false)
  assert.equal(host.memberWorkHandles.has(workId), false)
  assert.equal(host.memberOwnerActivations.has(`${sourceId}:${memberId}`), false)
  assert.equal(host.projectOperationLocks.has(sourceId), false)
  assert.equal(host.autoAdvanceDispatchFailures.has(JSON.stringify([sourceId, taskId, 1])), false)
  assert.equal(host.autoAdvanceDispatchFailures.has(JSON.stringify(['other-project', taskId, 1])), true)
  assert.equal(host.autoAdvanceReviewReminders.has(JSON.stringify([sourceId, taskId, 1])), false)
  assert.equal(host.autoAdvanceReviewReminders.has(JSON.stringify(['other-project', taskId, 1])), true)
  assert.equal(host.autoAdvanceReturnReminders.has(JSON.stringify([sourceId, taskId, 1])), false)
  assert.equal(host.autoAdvanceBlockedReminders.has(sourceId), false)
  assert.equal(host.autoAdvanceBlockedReminders.has('other-project'), true)
  assert.equal(host.autoAdvanceAcceptanceReminders.has(sourceId), false)
  assert.equal(host.autoAdvanceCompletions.has(sourceId), false)
  assert.equal(host.autoAdvancePlanning.has(sourceId), false)
  assert.equal(host.memberStarts.has('other-project:member'), true)
  assert.equal(host.leadStarts.has('other-project'), true)
  assert.equal(host.memberRuns.has('other-run'), true)
  assert.equal(host.projectMigrations.has('other-migration'), true)
  assert.equal(host.executorMigrations.has('other-project'), true)

  const state = await store.read()
  assert.deepEqual(state.projects.map(project => project.id), [targetId])
  assert.deepEqual(Object.keys(state.taskMeta).filter(key => key.startsWith(`${sourceId}:`)), [])
  assert.ok(state.taskMeta[taskMetaKey(targetId, 'keep-copy-metadata')])
  assert.deepEqual(ctx.agentTeams.listTasks(sourceLead), nativeTasksBefore)
  for (const sessionId of [sourceLead.id, workId, ownerId, targetLeadId]) assert.ok(ctx.sessions.has(sessionId))
  assert.equal(await readFile(join(fixture.source, 'keep.txt'), 'utf8'), 'source directory must remain')
  assert.equal(await readFile(join(fixture.target, 'keep.txt'), 'utf8'), 'migration copy must remain')
  assert.ok(sourceWorkspace)
  assert.ok(targetWorkspace)
})

test('archive failures warn and detach sessions without blocking deletion or deleting logs', async t => {
  const fixture = await migratedFixture(t)
  const { host, ctx, store, registry, sourceId, targetId, sourceLead, targetLeadId, sourceWorkspace, targetWorkspace, workId, ownerId } = fixture
  registry.options.archiveError = fakeError('ARCHIVE_FAILED', 'injected archive failure')
  const loggerWarnings = []
  ctx.logger.warn = message => loggerWarnings.push(message)

  const result = await host.deleteProject({ projectId: sourceId, confirm: true })

  assert.equal(result.deleted, true)
  assert.deepEqual(result.archivedSessionIds, [])
  assert.ok(result.warnings.some(warning => warning.includes('could not be archived or stopped and may still be active')))
  assert.ok(result.warnings.some(warning => warning.includes('were detached from workspaces')))
  assert.deepEqual(registry.archiveSessionCalls, [sourceLead.id, workId, ownerId].map(sessionId => ({
    sessionId,
    options: { stopActivity: true },
  })))
  assert.deepEqual(sourceWorkspace.detachCalls, [sourceLead.id, workId, ownerId])
  assert.deepEqual(sourceWorkspace.sessionIds, [])
  assert.deepEqual(targetWorkspace.detachCalls, [])
  assert.ok(targetWorkspace.sessionIds.includes(targetLeadId))
  assert.ok(loggerWarnings.some(warning => warning.includes('failed to archive or stop project session')))
  assert.equal(registry.calls.delete, 0)
  assert.deepEqual((await store.read()).projects.map(project => project.id), [targetId])
  for (const sessionId of [sourceLead.id, workId, ownerId, targetLeadId]) assert.ok(ctx.sessions.has(sessionId))
})

test('exposes matching HTTP and tool entry points while enforcing tool caller authority', async t => {
  const { ctx, host } = await setup(t)
  registerTools(ctx, host)
  registerHttpRoute(ctx, host)
  const tool = ctx.toolDefinitions.find(definition => definition.name === 'team_delete_project')
  assert.ok(tool)
  assert.equal(tool.parameters.project_id.required, true)
  assert.equal(tool.parameters.confirm.type, 'boolean')

  const toolProject = await createEmptyProject(host, process.cwd(), 'Tool delete')
  await assert.rejects(
    tool.execute(
      { project_id: toolProject.project.id, confirm: true },
      { agent: ctx.createRoot('unrelated-tool-caller') },
    ),
    error => error.code === 'FORBIDDEN' && error.status === 403,
  )

  const response = mockResponse()
  await ctx.routes[0].handler(postRequest({
    action: 'deleteProject',
    payload: { projectId: toolProject.project.id, confirm: true },
  }), response.res, {})
  assert.equal(response.state.status, 200)
  assert.deepEqual(JSON.parse(response.state.body), {
    ok: true,
    data: {
      projectId: toolProject.project.id,
      deleted: true,
      archivedSessionIds: [],
      warnings: [],
    },
  })

  const rejected = mockResponse()
  await ctx.routes[0].handler(postRequest({
    action: 'deleteProject',
    payload: { projectId: toolProject.project.id, confirm: false },
  }), rejected.res, {})
  assert.equal(rejected.state.status, 400)
  assert.equal(JSON.parse(rejected.state.body).error.code, 'PROJECT_DELETE_CONFIRM_REQUIRED')
})
