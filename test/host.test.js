import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { completeMemberAgent, FakeContext, installWorkspaces, settle } from './helpers/fake-runtime.js'

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn', ...(options.hostConfig ?? {}) })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function createStartedProject(host, name = 'Demo') {
  const created = await host.createProject({
    name,
    goal: 'Deliver a verified result',
    directory: process.cwd(),
  })
  const started = await host.startLead(created.project.id)
  await host.addMember({ projectId: created.project.id, name: 'Default member', role: 'member', skills: ['development'] })
  return { project: await host.getProject(created.project.id), leadId: started.lead.sessionId }
}

function taskFrom(state, projectId, taskId) {
  return state.tasks.find(task => task.projectId === projectId && task.id === taskId)
}

test('creates a project, starts an independent lead, and registers the lead prompt', async t => {
  const { ctx, host } = await setup(t)
  const registry = ctx.get('workspaceRegistry')
  const created = await host.createProject({
    name: 'Prompt project',
    goal: 'Verify lead startup',
    directory: process.cwd(),
    leadName: 'Coordinator',
  })
  assert.equal(created.project.lead.sessionId, null)
  assert.equal(created.project.members.length, 1)
  assert.equal(created.project.members[0].role, 'lead')
  assert.equal(created.project.members[0].docPath, 'docs/agents/lead.md')
  const importedAt = created.project.importSource.importedAt

  const started = await host.startLead(created.project.id)
  assert.equal(started.started, true)
  assert.equal(started.lead.live, true)
  assert.equal(started.project.lead.sessionId, started.lead.sessionId)
  const lead = ctx.agents.get(started.lead.sessionId)
  assert.ok(lead)
  assert.equal(ctx.agentTeams.isEnabled(lead), true)
  assert.equal(lead.followups.length, 1)
  assert.match(lead.followups[0].content[0].text, /team_plan_tasks/)
  assert.match(lead.sections[0].text, /First call team_list_model_routes/)
  assert.match(lead.sections[0].text, /at least one verifiable acceptance criterion/)
  assert.match(lead.sections[0].text, /team_update_task/)
  assert.match(lead.sections[0].text, /team_dispatch_task/)
  assert.match(lead.sections[0].text, /team_submit_project_report/)
  assert.match(lead.sections[0].text, /Chinese delivery report/)
  assert.match(lead.followups[0].content[0].text, /team_submit_project_report/)
  assert.match(lead.followups[0].content[0].text, /Chinese delivery report/)
  assert.equal(started.project.importSource.kind, 'workspace')
  assert.equal(started.project.importSource.importedAt, importedAt)
  const workspace = registry.get(started.project.importSource.workspaceId)
  assert.ok(workspace.sessionIds.includes(started.lead.sessionId))
  assert.equal(registry.calls.create, 1)
  assert.deepEqual(ctx.sessionControllerCalls.create, [{ workspaceId: workspace.id }])
  assert.deepEqual(ctx.sessionControllerCalls.resolveAgent, [started.lead.sessionId])
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(ctx.agentCalls.resume.length, 0)
  ctx.agentDefaultModel.currentSelection = () => { throw new Error('model should not be read') }
  const reused = await host.startLead(created.project.id)
  assert.equal(reused.started, false)
  assert.equal(lead.followups.length, 1)
  assert.equal(ctx.sessionControllerCalls.create.length, 1)
  assert.deepEqual(ctx.sessionControllerCalls.resolveAgent, [started.lead.sessionId])
  assert.equal(ctx.agentCalls.resume.length, 0)
})

test('exposes live idle and running member runtime with current native tasks', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Runtime status')
  const leadMemberId = project.members.find(member => member.role === 'lead').id
  const idleLead = await host.getProject(project.id)
  assert.equal(idleLead.lead.live, true)
  assert.deepEqual(idleLead.members.find(member => member.id === leadMemberId).runtime, {
    live: true,
    running: false,
    status: 'idle',
    currentTaskId: null,
    currentTaskTitle: null,
  })

  const member = project.members.find(candidate => candidate.role === 'member')
  const created = await host.createTask({
    projectId: project.id,
    title: 'Implement runtime status',
    assigneeMemberId: member.id,
  })
  const dispatched = await host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
  })
  ctx.agents.get(dispatched.childId).status = 'running'

  const expectedRuntime = {
    live: true,
    running: true,
    status: 'running',
    currentTaskId: created.task.id,
    currentTaskTitle: 'Implement runtime status',
  }
  const output = await host.getProject(project.id)
  assert.deepEqual(output.members.find(candidate => candidate.id === member.id).runtime, expectedRuntime)
  assert.ok(output.taskIds.includes(created.task.id))
  const state = await host.listState()
  assert.deepEqual(
    state.projects[0].members.find(candidate => candidate.id === member.id).runtime,
    expectedRuntime,
  )

  const stored = await store.read()
  const storedMember = stored.projects[0].members.find(candidate => candidate.id === member.id)
  assert.equal(Object.hasOwn(storedMember, 'runtime'), false)
})

test('marks members offline before their agents are live', async t => {
  const { host } = await setup(t)
  const created = await host.createProject({
    name: 'Offline runtime',
    goal: 'Show offline members',
    directory: process.cwd(),
  })

  assert.equal(created.project.lead.live, false)
  assert.ok(created.project.members.length > 0)
  for (const member of created.project.members) {
    assert.deepEqual(member.runtime, {
      live: false,
      running: false,
      status: 'offline',
      currentTaskId: null,
      currentTaskTitle: null,
    })
  }
})

test('falls back to the lead session for runtime and current task lookup', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Lead fallback')
  const lead = ctx.agents.get(project.lead.sessionId)
  const nativeTask = await ctx.agentTeams.createTask(lead, {
    subject: 'Lead runtime task',
    description: 'Verify lead session fallback',
    blockedBy: [],
    writeScopes: [],
  })
  await ctx.agentTeams.updateTask(lead, {
    taskId: nativeTask.id,
    expectedRevision: nativeTask.revision,
    action: 'claim',
  })
  await store.mutate(draft => {
    const target = draft.projects.find(candidate => candidate.id === project.id)
    target.members.find(member => member.id === target.lead.memberId).sessionId = null
    return target
  })

  const output = await host.getProject(project.id)
  assert.deepEqual(output.members.find(member => member.id === project.lead.memberId).runtime, {
    live: true,
    running: false,
    status: 'idle',
    currentTaskId: nativeTask.id,
    currentTaskTitle: 'Lead runtime task',
  })
  const stored = await store.read()
  const storedLeadMember = stored.projects[0].members.find(member => member.id === project.lead.memberId)
  assert.equal(storedLeadMember.sessionId, null)
  assert.equal(Object.hasOwn(storedLeadMember, 'runtime'), false)
})

test('returns offline runtime for imported projects without persisting it', async t => {
  const { store, host } = await setup(t)
  const imported = await host.importProjects({
    items: [{ source: 'local', directory: process.cwd(), name: 'Imported runtime' }],
  })

  assert.equal(imported.createdCount, 1)
  const output = imported.results[0].project
  assert.equal(output.lead.live, false)
  for (const member of output.members) {
    assert.deepEqual(member.runtime, {
      live: false,
      running: false,
      status: 'offline',
      currentTaskId: null,
      currentTaskTitle: null,
    })
  }
  const stored = await store.read()
  assert.ok(stored.projects[0].members.every(member => !Object.hasOwn(member, 'runtime')))
})

test('persists controller-created lead identity before resolving its published agent', async t => {
  const { ctx, store, host } = await setup(t)
  const controller = ctx.get('sessionController')
  const resolveAgent = controller.resolveAgent.bind(controller)
  controller.resolveAgent = async sessionId => {
    const state = await store.read()
    const project = state.projects[0]
    assert.equal(project.lead.sessionId, sessionId)
    assert.equal(project.importSource.workspaceId, ctx.sessionControllerCalls.create.at(-1).workspaceId)
    return resolveAgent(sessionId)
  }
  const created = await host.createProject({ name: 'Persist first', goal: 'Resolve after commit', directory: process.cwd() })

  const started = await host.startLead(created.project.id)
  assert.equal(started.lead.sessionId, ctx.sessionControllerCalls.resolveAgent[0])
  assert.equal(ctx.agentCalls.resume.length, 0)
})

test('attaches an existing cold lead session before resuming it', async t => {
  const { ctx, store, host } = await setup(t)
  const registry = installWorkspaces(ctx, [{ id: 'ws-existing', path: process.cwd(), title: 'Existing' }])
  registry.archivedSessionIds.push('unrelated-archived-session')
  const created = await host.createProject({ name: 'Cold lead', goal: 'Resume in workspace', directory: process.cwd() })
  const sessionId = 'legacy-lead-session'
  ctx.sessions.set(sessionId, {
    id: sessionId,
    header: { id: sessionId, cwd: process.cwd() },
    projection: { enabled: false, tasks: [] },
  })
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === created.project.id)
    target.lead.sessionId = sessionId
    target.members.find(member => member.id === target.lead.memberId).sessionId = sessionId
    return target
  })
  const workspace = registry.get('ws-existing')
  const events = []
  const attach = workspace.attachSession.bind(workspace)
  workspace.attachSession = async id => {
    events.push('attach')
    return attach(id)
  }
  const resume = ctx.agents.resume.bind(ctx.agents)
  ctx.agents.resume = async options => {
    events.push('resume')
    return resume(options)
  }

  const started = await host.startLead(created.project.id)
  assert.equal(started.lead.sessionId, sessionId)
  assert.deepEqual(events, ['attach', 'resume'])
  assert.deepEqual(workspace.attachCalls, [sessionId])
  assert.equal(ctx.sessionControllerCalls.create.length, 0)
  assert.equal(ctx.agentCalls.resume[0].resumeSessionId, sessionId)
  assert.equal(ctx.agentTeams.isEnabled(ctx.agents.get(sessionId)), true)
})

test('creates a new lead without reading, attaching, or resuming an archived cold session', async t => {
  const { ctx, store, host } = await setup(t)
  const sessionId = 'archived-cold-lead-session'
  const registry = installWorkspaces(ctx, [{
    id: 'ws-archived-cold',
    path: process.cwd(),
    title: 'Archived cold',
    sessionIds: [sessionId],
  }])
  const created = await host.createProject({ name: 'Archived cold lead', goal: 'Replace archived session', directory: process.cwd() })
  ctx.sessions.set(sessionId, {
    id: sessionId,
    header: { id: sessionId, cwd: process.cwd() },
    projection: { enabled: false, tasks: [] },
  })
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === created.project.id)
    target.lead.sessionId = sessionId
    target.members.find(member => member.id === target.lead.memberId).sessionId = sessionId
    return target
  })
  registry.archivedSessionIds.push(sessionId)
  const openedSessionIds = []
  const open = ctx.sessionData.open.bind(ctx.sessionData)
  ctx.sessionData.open = async (...args) => {
    openedSessionIds.push(args[0])
    return open(...args)
  }

  const started = await host.startLead(created.project.id)
  const workspace = registry.get(started.project.importSource.workspaceId)
  assert.notEqual(started.lead.sessionId, sessionId)
  assert.deepEqual(openedSessionIds, [])
  assert.deepEqual(workspace.attachCalls, [started.lead.sessionId])
  assert.deepEqual(ctx.sessionControllerCalls.create, [{ workspaceId: workspace.id }])
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.equal(ctx.agents.get(sessionId), undefined)
  assert.equal(ctx.sessions.has(sessionId), true)
  assert.equal(registry.archivedSessionIds.includes(sessionId), true)
  assert.equal(workspace.sessionIds.includes(sessionId), true)
  assert.equal(ctx.agents.get(started.lead.sessionId).session.header.cwd, workspace.path)
  const state = await store.read()
  const project = state.projects.find(candidate => candidate.id === created.project.id)
  assert.equal(project.lead.sessionId, started.lead.sessionId)
  assert.equal(project.lead.live, true)
  assert.equal(project.members.find(member => member.id === project.lead.memberId).sessionId, started.lead.sessionId)
})

test('attaches an already live lead only when it is missing from the workspace', async t => {
  const { ctx, host } = await setup(t)
  const root = ctx.createRoot()
  const created = await host.createProject({ name: 'Live lead', goal: 'Attach existing agent', directory: process.cwd() }, root)
  const registry = ctx.get('workspaceRegistry')
  registry.archivedSessionIds.push('unrelated-archived-session')

  const started = await host.startLead(created.project.id)
  const workspace = registry.get(started.project.importSource.workspaceId)
  assert.equal(started.lead.sessionId, root.id)
  assert.deepEqual(workspace.attachCalls, [root.id])
  assert.equal(ctx.sessionControllerCalls.create.length, 0)
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.equal(root.followups.length, 1)

  await host.startLead(created.project.id)
  assert.deepEqual(workspace.attachCalls, [root.id])
  assert.equal(root.followups.length, 1)
})

test('replaces an archived live lead and disposes its owned handle', async t => {
  const { ctx, host } = await setup(t)
  const controller = ctx.get('sessionController')
  ctx.services.delete('sessionController')
  const created = await host.createProject({ name: 'Archived live lead', goal: 'Replace archived agent', directory: process.cwd() })
  const first = await host.startLead(created.project.id)
  const sessionId = first.lead.sessionId
  const oldAgent = ctx.agents.get(sessionId)
  const registry = ctx.get('workspaceRegistry')
  const workspace = registry.get(first.project.importSource.workspaceId)
  const owned = host.leadHandles.get(created.project.id)
  assert.ok(owned)
  let disposeCalls = 0
  const dispose = owned.handle.dispose.bind(owned.handle)
  owned.handle.dispose = async () => {
    disposeCalls += 1
    await dispose()
  }
  registry.archivedSessionIds.push(sessionId)
  ctx.services.set('sessionController', controller)

  const started = await host.startLead(created.project.id)
  assert.notEqual(started.lead.sessionId, sessionId)
  assert.equal(disposeCalls, 1)
  assert.equal(ctx.agents.get(sessionId), undefined)
  assert.equal(host.leadHandles.has(created.project.id), false)
  assert.deepEqual(ctx.sessionControllerCalls.create, [{ workspaceId: workspace.id }])
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.deepEqual(workspace.attachCalls, [sessionId, started.lead.sessionId])
  assert.equal(workspace.sessionIds.includes(sessionId), true)
  assert.equal(oldAgent.followups.length, 1)
  assert.equal(ctx.agents.get(started.lead.sessionId).session.header.cwd, workspace.path)
})

test('creates a new lead when disposing an archived owned handle fails', async t => {
  const { ctx, host } = await setup(t)
  const controller = ctx.get('sessionController')
  ctx.services.delete('sessionController')
  const created = await host.createProject({ name: 'Archived dispose failure', goal: 'Create despite cleanup failure', directory: process.cwd() })
  const first = await host.startLead(created.project.id)
  const sessionId = first.lead.sessionId
  const oldAgent = ctx.agents.get(sessionId)
  const registry = ctx.get('workspaceRegistry')
  const workspace = registry.get(first.project.importSource.workspaceId)
  const owned = host.leadHandles.get(created.project.id)
  assert.ok(owned)
  let disposeCalls = 0
  owned.handle.dispose = async () => {
    disposeCalls += 1
    throw new Error('injected archived handle disposal failure')
  }
  registry.archivedSessionIds.push(sessionId)
  ctx.services.set('sessionController', controller)

  const started = await host.startLead(created.project.id)
  assert.notEqual(started.lead.sessionId, sessionId)
  assert.equal(disposeCalls, 1)
  assert.equal(ctx.agents.get(sessionId), oldAgent)
  assert.equal(host.leadHandles.has(created.project.id), false)
  assert.deepEqual(ctx.sessionControllerCalls.create, [{ workspaceId: workspace.id }])
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.equal(ctx.agents.get(started.lead.sessionId).session.header.cwd, workspace.path)
})

test('creates a new lead instead of attaching a cold session from another cwd', async t => {
  const { ctx, store, host } = await setup(t)
  const created = await host.createProject({ name: 'Wrong cwd', goal: 'Replace cold session', directory: process.cwd() })
  const oldSessionId = 'wrong-cwd-cold-session'
  ctx.sessions.set(oldSessionId, {
    id: oldSessionId,
    header: { id: oldSessionId, cwd: `${process.cwd()}-other` },
    projection: { enabled: false, tasks: [] },
  })
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === created.project.id)
    target.lead.sessionId = oldSessionId
    target.members.find(member => member.id === target.lead.memberId).sessionId = oldSessionId
    return target
  })

  const started = await host.startLead(created.project.id)
  const workspace = ctx.get('workspaceRegistry').get(started.project.importSource.workspaceId)
  assert.notEqual(started.lead.sessionId, oldSessionId)
  assert.equal(ctx.sessionControllerCalls.create.length, 1)
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.deepEqual(workspace.attachCalls, [started.lead.sessionId])
  assert.equal(workspace.sessionIds.includes(oldSessionId), false)
  assert.equal(ctx.agents.get(oldSessionId), undefined)
})

test('creates a new lead instead of reusing a live agent from another cwd', async t => {
  const { ctx, host } = await setup(t)
  const root = ctx.createRoot()
  root.session.header.cwd = `${process.cwd()}-other`
  const created = await host.createProject({ name: 'Live wrong cwd', goal: 'Replace live session', directory: process.cwd() }, root)

  const started = await host.startLead(created.project.id)
  const workspace = ctx.get('workspaceRegistry').get(started.project.importSource.workspaceId)
  assert.notEqual(started.lead.sessionId, root.id)
  assert.equal(ctx.sessionControllerCalls.create.length, 1)
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.deepEqual(workspace.attachCalls, [started.lead.sessionId])
  assert.equal(workspace.sessionIds.includes(root.id), false)
  assert.equal(ctx.agents.get(root.id), root)
  assert.equal(ctx.agentTeams.isEnabled(ctx.agents.get(started.lead.sessionId)), true)
})

test('uses the already published agent when sessionController.resolveAgent is unavailable', async t => {
  const { ctx, host } = await setup(t)
  const controller = ctx.get('sessionController')
  delete controller.resolveAgent
  const created = await host.createProject({ name: 'No resolver', goal: 'Reuse published agent', directory: process.cwd() })

  const started = await host.startLead(created.project.id)
  assert.equal(ctx.sessionControllerCalls.create.length, 1)
  assert.equal(ctx.sessionControllerCalls.resolveAgent.length, 0)
  assert.equal(ctx.agentCalls.resume.length, 0)
  const workspace = ctx.get('workspaceRegistry').get(started.project.importSource.workspaceId)
  assert.equal(ctx.agents.get(started.lead.sessionId).session.header.cwd, workspace.path)
  assert.equal(ctx.agentTeams.isEnabled(ctx.agents.get(started.lead.sessionId)), true)
})

test('resumes a controller-created session only when resolveAgent is absent and the session is cold', async t => {
  const { ctx, host } = await setup(t)
  const controller = ctx.get('sessionController')
  const sessionId = 'cold-controller-session'
  controller.create = async request => {
    ctx.sessionControllerCalls.create.push(request)
    const cwd = ctx.get('workspaceRegistry').get(request.workspaceId).path
    ctx.sessions.set(sessionId, { id: sessionId, header: { id: sessionId, cwd }, projection: { enabled: false, tasks: [] } })
    return { sessionId }
  }
  delete controller.resolveAgent
  const created = await host.createProject({ name: 'Cold controller', goal: 'Resume cold session', directory: process.cwd() })

  const started = await host.startLead(created.project.id)
  assert.equal(started.lead.sessionId, sessionId)
  assert.equal(ctx.agentCalls.resume.length, 1)
  assert.equal(ctx.agentCalls.resume[0].resumeSessionId, sessionId)
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(ctx.agentTeams.isEnabled(ctx.agents.get(sessionId)), true)
})

test('creates a missing workspace and repairs stale workspace provenance', async t => {
  const { ctx, store, host } = await setup(t)
  const registry = ctx.get('workspaceRegistry')
  const created = await host.createProject({ name: 'Repaired workspace', goal: 'Replace stale id', directory: process.cwd() })
  const importedAt = '2026-01-02T03:04:05.000Z'
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === created.project.id)
    target.importSource = { kind: 'workspace', workspaceId: 'ws-stale', importedAt }
    return target
  })

  const started = await host.startLead(created.project.id)
  const workspace = registry.get(started.project.importSource.workspaceId)
  assert.notEqual(workspace.id, 'ws-stale')
  assert.equal(workspace.title, 'Repaired workspace')
  assert.ok(registry.calls.get >= 1)
  assert.equal(registry.calls.resolveByPath, 1)
  assert.equal(registry.calls.create, 1)
  assert.equal(started.project.importSource.kind, 'workspace')
  assert.equal(started.project.importSource.importedAt, importedAt)
  assert.ok(workspace.sessionIds.includes(started.lead.sessionId))
})

test('falls back to agents.create when sessionController is unavailable', async t => {
  const { ctx, host } = await setup(t)
  ctx.services.delete('sessionController')
  const created = await host.createProject({ name: 'Fallback', goal: 'Create without controller', directory: process.cwd() })

  const started = await host.startLead(created.project.id)
  const workspace = ctx.get('workspaceRegistry').get(started.project.importSource.workspaceId)
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.equal(ctx.agentCalls.create[0].meta.cwd, workspace.path)
  assert.deepEqual(workspace.attachCalls, [started.lead.sessionId])
  assert.equal(ctx.agentTeams.isEnabled(ctx.agents.get(started.lead.sessionId)), true)
  assert.equal(ctx.agents.get(started.lead.sessionId).followups.length, 1)
})

test('fails explicitly instead of leaving a lead ungrouped when workspace services are unavailable', async t => {
  const { ctx, host } = await setup(t)
  ctx.services.delete('workspaceRegistry')
  ctx.services.delete('sessionController')
  const created = await host.createProject({ name: 'Unavailable', goal: 'Fail clearly', directory: process.cwd() })

  await assert.rejects(
    host.startLead(created.project.id),
    error => error.code === 'WORKSPACE_SESSION_UNAVAILABLE' && error.status === 503,
  )
  assert.equal(ctx.agents.list().length, 0)
  assert.equal((await host.getProject(created.project.id)).lead.sessionId, null)
})

test('persists and dispatches a manual member persona snapshot', async t => {
  const { ctx, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Manual persona')
  const added = await host.addMember({
    projectId: project.id,
    name: 'Manual reviewer',
    role: 'reviewer',
    persona: '手动成员人格：先验证证据。',
  })
  assert.equal(added.member.personaSnapshot, '手动成员人格：先验证证据。')
  const task = await host.createTask({
    projectId: project.id,
    title: 'Review with manual persona',
    assigneeMemberId: added.member.id,
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: task.task.id, expectedRevision: task.task.revision })
  const memberAgent = ctx.agents.get(dispatched.sessionId)
  assert.match(memberAgent.sections[0].text, /手动成员人格：先验证证据。/)
  assert.doesNotMatch(ctx.agents.get(project.lead.sessionId).sections[0].text, /手动成员人格：先验证证据。/)
})

test('moves a task from ready through dispatch, review, and done', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Lifecycle')
  const member = project.members.find(candidate => candidate.role === 'member')
  const created = await host.createTask({
    projectId: project.id,
    title: 'Implement feature',
    description: 'Implement and verify the feature',
    priority: 'high',
    assigneeMemberId: member.id,
    acceptance: ['Feature works'],
  })
  assert.equal(created.task.status, 'ready')
  assert.equal(created.task.priority, 'high')
  assert.equal(created.task.taskType, 'code')
  assert.equal(created.task.modelRoute.executor, 'chat')
  assert.equal(created.task.modelRoute.provider, 'fake')

  const dispatched = await host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
  })
  assert.equal(dispatched.task.status, 'in_progress')
  assert.equal(dispatched.task.reviewStatus, 'none')
  assert.equal(dispatched.task.assigneeSessionId, dispatched.teamOwnerSessionId)
  assert.equal(ctx.subagents.activations.length, 1)
  assert.equal(ctx.subagents.activations[0].activation.childId, dispatched.teamOwnerSessionId)
  assert.deepEqual(ctx.agentCalls.create.at(-1).meta, { cwd: project.directory })
  assert.equal(Object.hasOwn(ctx.agentCalls.create.at(-1).meta, 'parentSession'), false)
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({
    criteriaIds: created.task.acceptance.map(item => item.id),
    evidence: 'Implemented and tested',
  }))
  await settle()
  await store.idle()

  let state = await host.listState()
  let task = taskFrom(state, project.id, created.task.id)
  assert.equal(task.status, 'review')
  assert.equal(task.reviewStatus, 'pending')
  assert.equal(task.evidence.at(-1).value, 'Implemented and tested')

  const reviewed = await host.reviewTask({
    projectId: project.id,
    taskId: task.id,
    expectedRevision: task.revision,
    decision: 'approve',
    feedback: 'Looks good',
  })
  assert.equal(reviewed.task.status, 'done')
  assert.equal(reviewed.task.reviewStatus, 'approved')
  state = await host.listState()
  task = taskFrom(state, project.id, created.task.id)
  assert.equal(task.status, 'done')
  assert.equal(state.overview.doneTasks, 1)
  assert.equal(state.overview.completionRate, 100)
})

test('topologically sorts forward dependencies and enforces the dependency gate', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Plan')
  const planned = await host.planTasks({
    projectId: project.id,
    tasks: [
      { key: 'integration', title: 'Integrate', dependsOnKeys: ['foundation'], acceptance: ['Integrated'] },
      { key: 'foundation', title: 'Foundation', acceptance: ['Foundation ready'] },
    ],
  })
  assert.deepEqual(planned.tasks.map(item => item.key), ['foundation', 'integration'])
  assert.equal(planned.keyToTaskId.integration, planned.tasks[1].taskId)
  let state = await host.listState()
  const integration = taskFrom(state, project.id, planned.keyToTaskId.integration)
  const foundation = taskFrom(state, project.id, planned.keyToTaskId.foundation)
  assert.equal(integration.status, 'blocked')
  assert.equal(integration.ready, false)
  assert.equal(foundation.status, 'ready')
  await assert.rejects(
    host.dispatchTask({ projectId: project.id, taskId: integration.id, expectedRevision: integration.revision }),
    error => error.code === 'TASK_NOT_READY',
  )

  await assert.rejects(
    host.planTasks({ projectId: project.id, tasks: [{ key: 'bad', title: 'Bad', dependsOnKeys: ['missing'], acceptance: ['Dependency resolved'] }] }),
    error => error.code === 'INVALID_ARGUMENT',
  )
  await assert.rejects(
    host.planTasks({ projectId: project.id, tasks: [
      { key: 'a', title: 'A', dependsOnKeys: ['b'], acceptance: ['A complete'] },
      { key: 'b', title: 'B', dependsOnKeys: ['a'], acceptance: ['B complete'] },
    ] }),
    error => error.code === 'INVALID_ARGUMENT',
  )

  await host.dispatchTask({ projectId: project.id, taskId: foundation.id, expectedRevision: foundation.revision })
  completeMemberAgent(ctx.agents.get((await host.getProject(project.id)).members.find(member => member.role === 'member').sessionId), JSON.stringify({
    criteriaIds: foundation.acceptance.map(item => item.id),
    evidence: 'Foundation done',
  }))
  await settle()
  await settle()
  await store.idle()
  let foundationReview
  for (let attempt = 0; attempt < 20; attempt += 1) {
    state = await host.listState()
    foundationReview = taskFrom(state, project.id, foundation.id)
    if (foundationReview.reviewStatus === 'pending') break
    await settle()
  }
  assert.equal(foundationReview.reviewStatus, 'pending')
  await host.reviewTask({ projectId: project.id, taskId: foundation.id, expectedRevision: foundationReview.revision, decision: 'approve' })
  state = await host.listState()
  assert.equal(taskFrom(state, project.id, integration.id).status, 'ready')
})

test('restores project and acceptance metadata from the KV global snapshot', async t => {
  const { ctx, store, host } = await setup(t, { writeDelayMs: 1 })
  const { project } = await createStartedProject(host, 'Persisted')
  const created = await host.createTask({
    projectId: project.id,
    title: 'Persist metadata',
    acceptance: ['Metadata survives reload'],
    priority: 'urgent',
  })
  const lead = ctx.agents.get(project.lead.sessionId)
  const nativeTasks = ctx.agentTeams.listTasks(lead)
  await store.close()
  const reopened = await MetadataStore.open(ctx)
  const restoredHost = new TeamHost(ctx, reopened, { subagentProvider: 'spawn' })
  t.after(() => restoredHost.dispose())
  ctx.agentMap.delete(project.lead.sessionId)
  ctx.agentOrder = ctx.agentOrder.filter(id => id !== project.lead.sessionId)
  ctx.sessions.set(project.lead.sessionId, { id: project.lead.sessionId, projection: { enabled: false, tasks: nativeTasks } })
  const state = await restoredHost.listState()
  const task = taskFrom(state, project.id, created.task.id)
  assert.equal(state.projects[0].name, 'Persisted')
  assert.equal(task.priority, 'urgent')
  assert.equal(task.acceptance[0].text, 'Metadata survives reload')
  assert.equal(task.reviewStatus, 'none')
  assert.equal(state.projects[0].lead.live, false)
})

test('close drains already accepted metadata writes before closing the unit', async t => {
  const ctx = new FakeContext({ writeDelayMs: 2 })
  const store = await MetadataStore.open(ctx)
  const pending = store.mutate(state => {
    state.projects.push({ id: 'queued-project' })
  })
  await store.close()
  await pending
  assert.equal(ctx.backend.units[0].closed, true)
  assert.equal(ctx.backend.global.projects[0].id, 'queued-project')
})

test('plan failure rolls back native tasks and their metadata', async t => {
  const { ctx, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Rollback')
  ctx.agentTeams.failCreateAt = 2
  await assert.rejects(host.planTasks({
    projectId: project.id,
    tasks: [
      { key: 'first', title: 'First', acceptance: ['First verified'] },
      { key: 'second', title: 'Second', acceptance: ['Second verified'] },
    ],
  }), error => error.code === 'TEAM_INVALID_ARGUMENT')
  const lead = ctx.agents.get(project.lead.sessionId)
  assert.deepEqual(ctx.agentTeams.listTasks(lead), [])
  const stored = await host.store.read()
  assert.deepEqual(stored.taskMeta, {})
  assert.deepEqual(stored.projects[0].taskIds, [])
})

test('rejects empty plan acceptance before creating any native task', async t => {
  const { ctx, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Acceptance required')
  const lead = ctx.agents.get(project.lead.sessionId)

  for (const acceptance of [[], undefined]) {
    await assert.rejects(host.planTasks({
      projectId: project.id,
      tasks: [
        { key: 'valid', title: 'Valid', acceptance: ['Valid result'] },
        { key: 'invalid', title: 'Invalid', acceptance },
      ],
    }), error => error.code === 'INVALID_ARGUMENT'
      && error.message === 'tasks[1].acceptance must contain at least one criterion')
    assert.deepEqual(ctx.agentTeams.listTasks(lead), [])
    const stored = await host.store.read()
    assert.deepEqual(stored.taskMeta, {})
    assert.deepEqual(stored.projects[0].taskIds, [])
  }
})

test('validates acceptance before applying native task edits', async t => {
  const { ctx, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Atomic metadata validation')
  const created = await host.createTask({
    projectId: project.id,
    title: 'Original title',
    acceptance: ['Original criterion'],
  })
  const lead = ctx.agents.get(project.lead.sessionId)
  const before = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)

  await assert.rejects(host.updateTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: before.revision,
    action: 'edit',
    title: 'Changed title',
    acceptance: [''],
  }), error => error.code === 'INVALID_ARGUMENT')

  const after = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(after.subject, before.subject)
  assert.equal(after.revision, before.revision)
  const state = await host.listState()
  assert.equal(taskFrom(state, project.id, created.task.id).acceptance[0].text, 'Original criterion')
})

test('enforces lead-only planning/review and assigned-member submission', async t => {
  const { ctx, host } = await setup(t)
  const root = ctx.createRoot()
  const created = await host.createProject({ name: 'Permissions', goal: 'Check authority', directory: process.cwd() }, root)
  await host.startLead(created.project.id)
  const project = (await host.getProject(created.project.id))
  const member = await host.addMember({ projectId: project.id, name: 'Owner', role: 'member' })
  const first = ctx.subagents.createChild(root)
  const second = ctx.subagents.createChild(root)
  await assert.rejects(
    host.planTasks({ projectId: project.id, tasks: [{ key: 'x', title: 'X' }] }, first),
    error => error.code === 'FORBIDDEN',
  )
  await assert.rejects(
    host.createTask({ projectId: project.id, title: 'Not allowed' }, first),
    error => error.code === 'FORBIDDEN',
  )
  const task = await host.createTask({
    projectId: project.id,
    title: 'Owned submission',
    acceptance: ['Done'],
    assigneeMemberId: member.member.id,
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: task.task.id, expectedRevision: task.task.revision }, root)
  const owner = ctx.agents.get(dispatched.teamOwnerSessionId)
  assert.ok(owner)
  await assert.rejects(
    host.submitTask({
      projectId: project.id,
      taskId: task.task.id,
      expectedRevision: dispatched.task.revision,
      evidence: 'Wrong member',
      criteriaIds: task.task.acceptance.map(item => item.id),
    }, second),
    error => error.code === 'FORBIDDEN',
  )
  const submitted = await host.submitTask({
    projectId: project.id,
    taskId: task.task.id,
    expectedRevision: dispatched.task.revision,
    evidence: 'Owner delivery',
    criteriaIds: task.task.acceptance.map(item => item.id),
  }, owner)
  assert.equal(submitted.task.status, 'review')
  await assert.rejects(
    host.reviewTask({ projectId: project.id, taskId: task.task.id, expectedRevision: submitted.task.revision, decision: 'approve' }, owner),
    error => error.code === 'FORBIDDEN',
  )
  assert.notEqual(first.id, second.id)
})

test('marks failed dispatches blocked and allows a clean retry', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await createStartedProject(host, 'Retry')
  const created = await host.createTask({ projectId: project.id, title: 'Retry me' })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), '', { reason: { kind: 'error', error: { message: 'provider unavailable' } } })
  await settle()
  await store.idle()
  let state = await host.listState()
  let task = taskFrom(state, project.id, created.task.id)
  assert.equal(task.status, 'blocked')
  assert.equal(task.reviewStatus, 'blocked')
  assert.equal(task.feedback, 'Member session ended with provider unavailable')
  assert.equal(task.assigneeSessionId, null)

  const reset = await host.updateTask({
    projectId: project.id,
    taskId: task.id,
    expectedRevision: task.revision,
    status: 'ready',
  })
  assert.equal(reset.task.status, 'ready')
  assert.equal(reset.task.reviewStatus, 'none')
  const retried = await host.dispatchTask({ projectId: project.id, taskId: task.id, expectedRevision: reset.task.revision })
  assert.equal(retried.task.status, 'in_progress')
  state = await host.listState()
  task = taskFrom(state, project.id, created.task.id)
  assert.equal(task.status, 'in_progress')
})

test('requires complete criteria and evidence before review and prevents duplicate approval', async t => {
  const { host } = await setup(t)
  const { project } = await createStartedProject(host, 'Acceptance')
  const created = await host.createTask({
    projectId: project.id,
    title: 'Acceptance gate',
    acceptance: ['First criterion', 'Second criterion'],
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  const criteriaIds = created.task.acceptance.map(item => item.id)
  await assert.rejects(host.submitTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    evidence: 'Only one',
    criteriaIds: [criteriaIds[0]],
  }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.submitTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    evidence: '',
    criteriaIds,
  }), error => error.code === 'INVALID_ARGUMENT')
  const submitted = await host.submitTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    evidence: 'Both verified',
    criteriaIds,
  })
  assert.ok(submitted.task.acceptance.every(item => item.done))
  const approved = await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    decision: 'approve',
  })
  assert.equal(approved.task.status, 'done')
  await assert.rejects(host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: approved.task.revision,
    decision: 'approve',
  }), error => error.code === 'TASK_NOT_PENDING_REVIEW')
})

test('rejects invalid directories and a second project for the same lead root', async t => {
  const { ctx, host } = await setup(t)
  await assert.rejects(host.createProject({
    name: 'Missing directory',
    goal: 'Should fail',
    directory: 'relative/path',
  }), error => error.code === 'INVALID_ARGUMENT')
  const root = ctx.createRoot()
  const first = await host.createProject({ name: 'First', goal: 'One', directory: process.cwd() }, root)
  assert.ok(first.project.id)
  await assert.rejects(
    host.createProject({ name: 'Second', goal: 'Two', directory: process.cwd() }, root),
    error => error.code === 'LEAD_ALREADY_ASSIGNED',
  )
})
