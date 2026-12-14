import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { taskMetaKey } from '../lib/task-view.js'
import { registerTools } from '../lib/tools.js'
import { FakeContext, settle } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  registerTools(ctx, host)
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function startProject(host, name = 'Migration') {
  const created = await host.createProject({ name, goal: 'Migrate safely', directory: process.cwd() })
  const started = await host.startLead(created.project.id)
  return { project: started.project, lead: host.ctx.agents.get(started.lead.sessionId) }
}

async function injectGenericExecutor(host, projectId, sessionId = null) {
  const member = { id: 'legacy-executor', name: '通用执行者', role: 'member', skills: [], sessionId }
  await host.store.mutate(draft => {
    draft.projects.find(project => project.id === projectId).members.push(member)
    return member
  })
  return member
}

async function addCandidate(host, projectId, name, skills) {
  const added = await host.addMember({ projectId, name, role: name, skills })
  return added.member
}

async function makeRunning(host, ctx, project, task, ownerId) {
  return ctx.agentTeams.updateTask(ctx.agents.get(project.lead.sessionId), {
    taskId: task.id,
    expectedRevision: task.revision,
    action: 'reassign',
    owner: ownerId,
  })
}

test('migrates categorized tasks, releases the generic owner, and preserves project state', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, lead } = await startProject(host)
  const tester = await addCandidate(host, project.id, '测试工程师', ['测试', '回归', '验收'])
  const product = await addCandidate(host, project.id, '产品经理', ['需求', '文档', '产品'])
  const frontend = await addCandidate(host, project.id, '前端开发', ['前端', 'React'])
  const backend = await addCandidate(host, project.id, '后端开发', ['后端', 'API'])
  const mobile = await addCandidate(host, project.id, '移动开发', ['Android', 'iOS'])
  const senior = await addCandidate(host, project.id, '高级开发', ['架构', '工程规范'])
  await store.mutate(draft => {
    draft.projects.find(candidate => candidate.id === project.id).members.find(member => member.id === senior.id).sessionId = 'existing-senior-session'
  })
  const genericSession = ctx.subagents.createChild(lead)
  const generic = await injectGenericExecutor(host, project.id, genericSession.id)
  const definitions = [
    ['执行回归测试', '覆盖核心流程', tester],
    ['编写需求文档', '补充产品说明', product],
    ['实现前端页面', '完成交互', frontend],
    ['实现后端接口', '完成服务', backend],
    ['实现移动端页面', '适配手机', mobile],
    ['整理未知工作', '没有领域关键词', senior],
  ]
  const created = []
  for (const [title, description] of definitions) {
    created.push(await host.createTask({
      projectId: project.id,
      title,
      description,
      acceptance: ['Work verified'],
      assigneeMemberId: generic.id,
    }))
  }
  await makeRunning(host, ctx, project, created[0].task, genericSession.id)
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(project.id, created[0].task.id)]
    meta.feedback = 'preserve feedback'
    meta.evidence.push({ id: 'evidence-1', type: 'text', value: 'preserve evidence', createdAt: '2026-01-01T00:00:00.000Z' })
    meta.activity.push({ id: 'activity-1', at: '2026-01-01T00:00:00.000Z', actor: 'lead', kind: 'note', message: 'preserve activity' })
    meta.reviewStatus = 'changes_requested'
  })
  const before = await store.read()
  const beforeLead = structuredClone(before.projects[0].lead)
  const beforeTaskIds = [...before.projects[0].taskIds]
  const beforeMeta = structuredClone(before.taskMeta[taskMetaKey(project.id, created[0].task.id)])

  const result = await host.migrateGenericExecutor(project.id)
  assert.equal(result.status, 'migrated')
  assert.equal(result.removed, true)
  assert.equal(result.assignments.length, definitions.length)
  assert.equal(result.assignments[0].released, true)
  assert.deepEqual(result.assignments.map(item => item.toMemberId), definitions.map(([, , member]) => member.id))

  const after = await store.read()
  assert.equal(after.projects[0].members.some(member => member.id === generic.id), false)
  assert.deepEqual(after.projects[0].lead, beforeLead)
  assert.deepEqual(after.projects[0].taskIds, beforeTaskIds)
  assert.equal(after.projects[0].members.find(member => member.id === senior.id).sessionId, 'existing-senior-session')
  for (const [index, [, , member]] of definitions.entries()) {
    const meta = after.taskMeta[taskMetaKey(project.id, created[index].task.id)]
    assert.equal(meta.assigneeMemberId, member.id)
    assert.equal(meta.reviewStatus, 'none')
  }
  const migratedMeta = after.taskMeta[taskMetaKey(project.id, created[0].task.id)]
  assert.equal(migratedMeta.feedback, beforeMeta.feedback)
  assert.deepEqual(migratedMeta.evidence, beforeMeta.evidence)
  assert.deepEqual(migratedMeta.activity, beforeMeta.activity)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created[0].task.id)
  assert.equal(native.status, 'pending')
  assert.equal(native.ownerId, undefined)
})

test('migrates a task found only by native generic-executor ownership', async t => {
  const { ctx, host } = await setup(t)
  const { project, lead } = await startProject(host)
  const tester = await addCandidate(host, project.id, '测试工程师', ['测试'])
  const genericSession = ctx.subagents.createChild(lead)
  const generic = await injectGenericExecutor(host, project.id, genericSession.id)
  const created = await host.createTask({ projectId: project.id, title: '回归测试', acceptance: ['Passes'] })
  await makeRunning(host, ctx, project, created.task, genericSession.id)

  const result = await host.migrateGenericExecutor(project.id)
  assert.equal(result.status, 'migrated')
  assert.equal(result.assignments[0].fromMemberId, generic.id)
  assert.equal(result.assignments[0].toMemberId, tester.id)
  const state = await host.listState()
  assert.equal(state.tasks[0].assigneeMemberId, tester.id)
  assert.equal(state.tasks[0].assigneeSessionId, null)
})

test('keeps the generic executor and all task state when no candidate exists', async t => {
  const { ctx, store, host } = await setup(t)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const { project, lead } = await startProject(host)
  const genericSession = ctx.subagents.createChild(lead)
  const generic = await injectGenericExecutor(host, project.id, genericSession.id)
  const created = await host.createTask({
    projectId: project.id,
    title: '保留任务',
    acceptance: ['保留'],
    assigneeMemberId: generic.id,
  })
  await makeRunning(host, ctx, project, created.task, genericSession.id)
  const before = await store.read()
  const nativeBefore = ctx.agentTeams.listTasks(lead)

  const result = await host.migrateGenericExecutor(project.id)
  assert.equal(result.status, 'kept')
  assert.equal(result.removed, false)
  assert.equal(result.reason, 'no-candidates')
  assert.ok(warnings.some(message => message.includes('no non-lead candidate')))
  assert.deepEqual(await store.read(), before)
  assert.deepEqual(ctx.agentTeams.listTasks(lead), nativeBefore)
})

test('applyTeam migrates the generic executor after adding the team', async t => {
  const { host } = await setup(t)
  const { project } = await startProject(host)
  const generic = await injectGenericExecutor(host, project.id)
  const created = await host.createTask({
    projectId: project.id,
    title: '回归测试',
    acceptance: ['Passes'],
    assigneeMemberId: generic.id,
  })
  const team = await host.createCustomTeam({
    name: 'Migration team',
    goal: 'Take over legacy work',
    members: [{ source: 'manual', name: '测试工程师', skills: ['测试', '回归'] }],
  })

  const applied = await host.applyTeam({ projectId: project.id, teamId: team.team.id })
  assert.equal(applied.executorMigration.status, 'migrated')
  assert.equal(applied.project.members.some(member => member.id === generic.id), false)
  const state = await host.listState()
  assert.equal(state.tasks.find(task => task.id === created.task.id).assigneeMemberId, applied.project.members.find(member => member.name === '测试工程师').id)
})

test('applyTeam remains successful when executor migration fails', async t => {
  const { ctx, host } = await setup(t)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const { project } = await startProject(host)
  const generic = await injectGenericExecutor(host, project.id)
  const team = await host.createCustomTeam({
    name: 'Nonblocking team',
    goal: 'Apply despite migration failure',
    members: [{ source: 'manual', name: 'Reviewer', skills: ['review'] }],
  })
  host.migrateGenericExecutor = async () => { throw new Error('injected migration failure') }

  const applied = await host.applyTeam({ projectId: project.id, teamId: team.team.id })
  assert.equal(applied.project.teamId, team.team.id)
  assert.equal(applied.project.members.some(member => member.id === generic.id), true)
  assert.ok(warnings.some(message => message.includes('injected migration failure')))
})

test('auto advance migrates legacy team projects before dispatching their tasks', async t => {
  const { ctx, host } = await setup(t)
  const { project } = await startProject(host)
  const tester = await addCandidate(host, project.id, '测试工程师', ['测试', '回归'])
  const generic = await injectGenericExecutor(host, project.id)
  await host.store.mutate(draft => {
    draft.projects.find(candidate => candidate.id === project.id).teamId = 'legacy-team'
  })
  const created = await host.createTask({
    projectId: project.id,
    title: '回归测试',
    acceptance: ['Passes'],
    assigneeMemberId: generic.id,
  })

  await host.autoAdvanceTick()
  await settle()
  assert.equal((await host.getProject(project.id)).members.some(member => member.id === generic.id), false)
  assert.equal(ctx.subagents.activations.length, 1)
  assert.ok(ctx.subagents.activations[0].spec.label.startsWith('测试工程师:'))
  assert.ok(ctx.subagents.activations[0].spec.prompt[0].text.includes(`docs/agents/member-${tester.id}.md`))
  const state = await host.listState()
  assert.equal(state.tasks.find(task => task.id === created.task.id).assigneeMemberId, tester.id)
})

test('auto advance continues other projects after one migration failure', async t => {
  const { ctx, host } = await setup(t)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const first = await startProject(host, 'First')
  const second = await startProject(host, 'Second')
  for (const { project } of [first, second]) {
    await addCandidate(host, project.id, 'Worker', ['development'])
    await host.store.mutate(draft => {
      draft.projects.find(candidate => candidate.id === project.id).teamId = 'legacy-team'
    })
    await host.createTask({ projectId: project.id, title: 'Ready work', acceptance: ['Done'] })
  }
  host.migrateGenericExecutor = async projectId => {
    if (projectId === first.project.id) throw new Error('first migration failed')
    return { status: 'not-needed' }
  }

  await host.autoAdvanceTick()
  assert.equal(ctx.subagents.activations.length, 2)
  assert.ok(warnings.some(message => message.includes('first migration failed')))
})

test('aborts executor removal when a released task is still owned by the generic executor', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, lead } = await startProject(host)
  await addCandidate(host, project.id, '测试工程师', ['测试'])
  const genericSession = ctx.subagents.createChild(lead)
  const generic = await injectGenericExecutor(host, project.id, genericSession.id)
  const created = await host.createTask({
    projectId: project.id,
    title: '回归测试',
    acceptance: ['Passes'],
    assigneeMemberId: generic.id,
  })
  await makeRunning(host, ctx, project, created.task, genericSession.id)
  const originalUpdate = ctx.agentTeams.updateTask.bind(ctx.agentTeams)
  ctx.agentTeams.updateTask = async (caller, request) => request.action === 'release'
    ? ctx.agentTeams.getTask(caller, request.taskId)
    : originalUpdate(caller, request)

  await assert.rejects(
    host.migrateGenericExecutor(project.id),
    error => error.code === 'EXECUTOR_MIGRATION_CONFLICT',
  )
  const stored = await store.read()
  assert.equal(stored.projects[0].members.some(member => member.id === generic.id), true)
  assert.equal(stored.taskMeta[taskMetaKey(project.id, created.task.id)].assigneeMemberId, generic.id)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(native.status, 'in_progress')
  assert.equal(native.ownerId, genericSession.id)
})

test('dispatch waits for an in-progress project migration before reading task ownership', async t => {
  const { ctx, host } = await setup(t)
  const { project, lead } = await startProject(host)
  const tester = await addCandidate(host, project.id, '测试工程师', ['测试', '回归'])
  const generic = await injectGenericExecutor(host, project.id)
  const created = await host.createTask({
    projectId: project.id,
    title: '回归测试',
    acceptance: ['Passes'],
    assigneeMemberId: generic.id,
  })
  let releaseGate = () => {}
  t.after(() => releaseGate())
  let markEntered
  const entered = new Promise(resolve => { markEntered = resolve })
  const gate = new Promise(resolve => { releaseGate = resolve })
  const originalListTasks = host.native.listTasks.bind(host.native)
  let listCalls = 0
  host.native.listTasks = async target => {
    listCalls += 1
    if (listCalls === 1) {
      markEntered()
      await gate
    }
    return originalListTasks(target)
  }

  const migration = host.migrateGenericExecutor(project.id)
  await entered
  const dispatch = host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    assigneeMemberId: tester.id,
  })
  await settle()
  assert.equal(ctx.subagents.activations.length, 0)
  releaseGate()
  const [migrated, dispatched] = await Promise.all([migration, dispatch])
  assert.equal(migrated.status, 'migrated')
  assert.equal(ctx.subagents.activations.length, 1)
  assert.equal(dispatched.task.assigneeMemberId, tester.id)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(native.ownerId, dispatched.childId)
})

test('migration waits for an in-progress dispatch and does not orphan the new owner', async t => {
  const { ctx, host } = await setup(t)
  const { project, lead } = await startProject(host)
  const tester = await addCandidate(host, project.id, '测试工程师', ['测试', '回归'])
  const generic = await injectGenericExecutor(host, project.id)
  const created = await host.createTask({
    projectId: project.id,
    title: '回归测试',
    acceptance: ['Passes'],
    assigneeMemberId: generic.id,
  })
  let releaseGate = () => {}
  t.after(() => releaseGate())
  let markEntered
  const entered = new Promise(resolve => { markEntered = resolve })
  const gate = new Promise(resolve => { releaseGate = resolve })
  const originalStart = ctx.subagents.startActivation.bind(ctx.subagents)
  ctx.subagents.startActivation = async spec => {
    markEntered()
    await gate
    return originalStart(spec)
  }

  const dispatch = host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    assigneeMemberId: tester.id,
  })
  await entered
  let migrationSettled = false
  const migration = host.migrateGenericExecutor(project.id).then(result => {
    migrationSettled = true
    return result
  })
  await settle()
  assert.equal(migrationSettled, false)
  releaseGate()
  const [dispatched, migrated] = await Promise.all([dispatch, migration])
  assert.equal(migrated.status, 'migrated')
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(native.status, 'in_progress')
  assert.equal(native.ownerId, dispatched.childId)
  assert.equal((await host.getProject(project.id)).members.some(member => member.id === generic.id), false)
})
