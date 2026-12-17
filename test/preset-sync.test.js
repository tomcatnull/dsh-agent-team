import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../index.js'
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

async function legacyFullstackProject(host, { start = false } = {}) {
  const created = await host.createProject({
    name: 'Legacy fullstack',
    goal: 'Synchronize the preset safely',
    directory: process.cwd(),
    teamId: 'fullstack-product',
  })
  const started = start ? await host.startLead(created.project.id) : null
  const project = await host.getProject(created.project.id)
  const architect = (await host.addMember({
    projectId: project.id,
    expertSlug: 'engineering-software-architect',
    expertDivision: 'engineering',
  })).member
  await host.store.mutate(draft => {
    const target = draft.projects.find(candidate => candidate.id === project.id)
    const testerId = target.members.find(member => member.teamMemberId === 'fullstack-product-test-automation-engineer')?.id
    target.members = target.members.filter(member => member.id !== testerId)
    const snapshotMembers = target.teamSnapshot.members.filter(member => member.memberId !== testerId)
    snapshotMembers.push({
      teamMemberId: 'fullstack-product-software-architect',
      identityKey: 'agency:engineering:engineering-software-architect',
      memberId: architect.id,
      source: 'agency',
      name: architect.name,
      role: architect.role,
      skills: [...architect.skills],
      duty: architect.duty,
    })
    target.teamSnapshot = { ...target.teamSnapshot, members: snapshotMembers }
    delete target.teamSnapshot.version
    return target
  })
  return {
    project: await host.getProject(project.id),
    architect,
    lead: started === null ? null : host.ctx.agents.get(started.lead.sessionId),
  }
}

async function runningArchitectTask(host, project, architect) {
  const created = await host.createTask({
    projectId: project.id,
    title: '执行回归测试',
    description: '覆盖核心流程并记录测试证据',
    acceptance: ['核心流程回归测试通过'],
    assigneeMemberId: architect.id,
  })
  const dispatched = await host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    assigneeMemberId: architect.id,
  })
  return { created, dispatched }
}

test('synchronizes a legacy fullstack snapshot by adding testing and removing the retired architect', async t => {
  const { store, host } = await setup(t)
  const { project, architect } = await legacyFullstackProject(host)

  const result = await host.syncPresetTeam(project.id)

  assert.equal(result.status, 'synced')
  assert.equal(result.version, 2)
  assert.deepEqual(result.removedMemberIds, [architect.id])
  const stored = await store.read()
  const synchronized = stored.projects.find(candidate => candidate.id === project.id)
  assert.equal(synchronized.teamSnapshot.version, 2)
  assert.equal(synchronized.members.some(member => member.id === architect.id), false)
  const tester = synchronized.members.find(member => member.teamMemberId === 'fullstack-product-test-automation-engineer')
  assert.ok(tester)
  assert.equal(tester.expertDivision, 'testing')
  assert.equal(synchronized.members.filter(member => member.expertSlug?.includes('architect')).length, 1)
  assert.equal(synchronized.teamSnapshot.members.find(member => member.memberId === tester.id).identityKey,
    'agency:testing:testing-test-automation-engineer')
})

test('removes a retired preset member even when the snapshot already has the current version', async t => {
  const { store, host } = await setup(t)
  const created = await host.createProject({
    name: 'Current snapshot with retired member',
    goal: 'Clean up a partially applied preset',
    directory: process.cwd(),
    teamId: 'fullstack-product',
  })
  const architect = (await host.addMember({
    projectId: created.project.id,
    expertSlug: 'engineering-software-architect',
    expertDivision: 'engineering',
  })).member
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === created.project.id)
    target.members.find(member => member.id === architect.id).teamMemberId = 'fullstack-product-software-architect'
    return target
  })
  const before = await store.read()
  assert.equal(before.projects[0].teamSnapshot.version, 2)
  assert.equal(before.projects[0].teamSnapshot.members.some(member => member.memberId === architect.id), false)

  const result = await host.syncPresetTeam(created.project.id)

  assert.equal(result.status, 'synced')
  assert.deepEqual(result.removedMemberIds, [architect.id])
  const after = await store.read()
  assert.equal(after.projects[0].teamSnapshot.version, 2)
  assert.equal(after.projects[0].members.some(member => member.id === architect.id), false)
  assert.ok(after.projects[0].members.some(member => member.teamMemberId === 'fullstack-product-test-automation-engineer'))
})

test('preserves approved review status and history when migrating a completed task assignee', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  const created = await host.createTask({
    projectId: project.id,
    title: '执行回归测试',
    description: '覆盖核心流程',
    acceptance: ['回归测试通过'],
    assigneeMemberId: architect.id,
  })
  const claimed = await ctx.agentTeams.updateTask(lead, {
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    action: 'claim',
  })
  await ctx.agentTeams.updateTask(lead, {
    taskId: created.task.id,
    expectedRevision: claimed.revision,
    action: 'complete',
  })
  const key = taskMetaKey(project.id, created.task.id)
  await store.mutate(draft => {
    const meta = draft.taskMeta[key]
    meta.reviewStatus = 'approved'
    meta.acceptance = meta.acceptance.map(item => ({ ...item, done: true }))
    meta.feedback = '已通过最终验收'
    meta.evidence.push({ id: 'evidence-approved', type: 'text', value: '回归测试通过', createdAt: '2026-01-01T00:00:00.000Z' })
    meta.activity.push({ id: 'activity-approved', at: '2026-01-01T00:00:00.000Z', actor: 'lead', kind: 'approved', message: '验收通过' })
    return meta
  })
  const beforeMeta = structuredClone((await store.read()).taskMeta[key])
  assert.equal((await host.listState()).tasks.find(task => task.id === created.task.id).status, 'done')

  const result = await host.syncPresetTeam(project.id)

  assert.equal(result.status, 'synced')
  assert.equal(result.assignments[0].released, false)
  const after = await store.read()
  const meta = after.taskMeta[key]
  assert.notEqual(meta.assigneeMemberId, architect.id)
  assert.equal(meta.reviewStatus, 'approved')
  assert.equal(meta.feedback, beforeMeta.feedback)
  assert.deepEqual(meta.evidence, beforeMeta.evidence)
  assert.deepEqual(meta.activity, beforeMeta.activity)
  assert.equal(ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id).status, 'completed')
})

test('ignores a completed task historical owner when removing the retired preset member', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  const { created, dispatched } = await runningArchitectTask(host, project, architect)
  const completed = await ctx.agentTeams.updateTask(lead, {
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    action: 'complete',
  })
  assert.equal(completed.status, 'completed')
  assert.equal(completed.ownerId, dispatched.teamOwnerSessionId)
  const key = taskMetaKey(project.id, created.task.id)
  await store.mutate(draft => {
    const meta = draft.taskMeta[key]
    meta.reviewStatus = 'approved'
    meta.acceptance = meta.acceptance.map(item => ({ ...item, done: true }))
    meta.feedback = '负责人已最终验收'
    meta.evidence.push({ id: 'evidence-complete', type: 'text', value: '测试通过', createdAt: '2026-01-01T00:00:00.000Z' })
    return meta
  })
  const beforeMeta = structuredClone((await store.read()).taskMeta[key])

  const result = await host.syncPresetTeam(project.id)

  assert.equal(result.status, 'synced')
  assert.deepEqual(result.removedMemberIds, [architect.id])
  assert.equal(result.assignments[0].released, false)
  const after = await store.read()
  assert.equal(after.projects[0].members.some(member => member.id === architect.id), false)
  const meta = after.taskMeta[key]
  assert.notEqual(meta.assigneeMemberId, architect.id)
  assert.equal(meta.reviewStatus, 'approved')
  assert.equal(meta.feedback, beforeMeta.feedback)
  assert.deepEqual(meta.evidence, beforeMeta.evidence)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(native.status, 'completed')
  assert.equal(native.ownerId, dispatched.teamOwnerSessionId)
})

test('safely migrates an in-progress retired architect task and preserves its evidence and history', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  const { created } = await runningArchitectTask(host, project, architect)
  const key = taskMetaKey(project.id, created.task.id)
  await store.mutate(draft => {
    const meta = draft.taskMeta[key]
    meta.reviewStatus = 'changes_requested'
    meta.feedback = '保留原有反馈'
    meta.evidence.push({ id: 'evidence-1', type: 'text', value: '原有测试证据', createdAt: '2026-01-01T00:00:00.000Z' })
    meta.activity.push({ id: 'activity-1', at: '2026-01-01T00:00:00.000Z', actor: 'lead', kind: 'note', message: '原有活动记录' })
    return meta
  })
  const before = await store.read()
  const beforeMeta = structuredClone(before.taskMeta[key])

  const result = await host.syncPresetTeam(project.id)

  assert.equal(result.status, 'synced')
  assert.equal(result.assignments.length, 1)
  assert.equal(result.assignments[0].released, true)
  const after = await store.read()
  const synchronized = after.projects.find(candidate => candidate.id === project.id)
  const tester = synchronized.members.find(member => member.teamMemberId === 'fullstack-product-test-automation-engineer')
  const meta = after.taskMeta[key]
  assert.equal(meta.assigneeMemberId, tester.id)
  assert.equal(meta.reviewStatus, 'none')
  assert.equal(meta.feedback, beforeMeta.feedback)
  assert.deepEqual(meta.evidence, beforeMeta.evidence)
  assert.deepEqual(meta.activity, beforeMeta.activity)
  assert.equal(synchronized.members.some(member => member.id === architect.id), false)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(native.status, 'pending')
  assert.equal(native.ownerId, undefined)
})

test('does nothing when the stored preset version already matches', async t => {
  const { store, host } = await setup(t)
  const created = await host.createProject({
    name: 'Current fullstack',
    goal: 'Keep the current snapshot',
    directory: process.cwd(),
    teamId: 'fullstack-product',
  })
  const before = await store.read()
  host.native.listTasks = async () => { throw new Error('no-op sync must not read native tasks') }

  const result = await host.syncPresetTeam(created.project.id)

  assert.equal(result.status, 'unchanged')
  assert.deepEqual(await store.read(), before)
})

test('keeps retired members and warns when no replacement candidate exists', async t => {
  const { ctx, store, host } = await setup(t)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const { project, architect } = await legacyFullstackProject(host, { start: true })
  const created = await host.createTask({
    projectId: project.id,
    title: '待迁移任务',
    acceptance: ['完成'],
    assigneeMemberId: architect.id,
  })
  const before = await store.read()
  host.presetSyncCandidates = () => []

  const result = await host.syncPresetTeam(project.id)

  assert.equal(result.status, 'kept')
  assert.equal(result.reason, 'no-candidates')
  assert.deepEqual(result.retainedMemberIds, [architect.id])
  assert.ok(warnings.some(message => message.includes('no replacement candidate')))
  assert.deepEqual(await store.read(), before)
  assert.equal((await store.read()).taskMeta[taskMetaKey(project.id, created.task.id)].assigneeMemberId, architect.id)
})

test('aborts retired-member removal when release leaves the old native owner in place', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  const { created } = await runningArchitectTask(host, project, architect)
  const before = await store.read()
  const ownerBefore = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id).ownerId
  const originalUpdate = ctx.agentTeams.updateTask.bind(ctx.agentTeams)
  ctx.agentTeams.updateTask = async (caller, request) => request.action === 'release'
    ? ctx.agentTeams.getTask(caller, request.taskId)
    : originalUpdate(caller, request)

  await assert.rejects(
    host.syncPresetTeam(project.id),
    error => error.code === 'PRESET_SYNC_CONFLICT',
  )

  const after = await store.read()
  assert.deepEqual(after, before)
  assert.equal(after.projects[0].members.some(member => member.id === architect.id), true)
  assert.equal(after.taskMeta[taskMetaKey(project.id, created.task.id)].assigneeMemberId, architect.id)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === created.task.id)
  assert.equal(native.status, 'in_progress')
  assert.equal(native.ownerId, ownerBefore)
})

test('startup synchronizes legacy preset projects', async t => {
  const seed = await setup(t)
  const { project } = await legacyFullstackProject(seed.host)
  const initialState = await seed.store.read()
  const ctx = new FakeContext({ initialGlobal: initialState })
  const original = TeamHost.prototype.syncPresetTeams
  let finish
  const done = new Promise(resolve => { finish = resolve })
  TeamHost.prototype.syncPresetTeams = async function () {
    const result = await original.call(this)
    finish(result)
    return result
  }
  t.after(() => { TeamHost.prototype.syncPresetTeams = original })

  await apply(ctx, {})
  t.after(() => ctx.dispose())
  const results = await done

  assert.equal(results.find(result => result.projectId === project.id)?.status, 'synced')
  const synchronized = ctx.backend.global.projects.find(candidate => candidate.id === project.id)
  assert.equal(synchronized.teamSnapshot.version, 2)
  assert.ok(synchronized.members.some(member => member.expertDivision === 'testing'))
})

test('startup only warns when preset synchronization fails', async t => {
  const ctx = new FakeContext()
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const original = TeamHost.prototype.syncPresetTeams
  TeamHost.prototype.syncPresetTeams = async () => { throw new Error('injected startup sync failure') }
  t.after(() => { TeamHost.prototype.syncPresetTeams = original })

  await apply(ctx, {})
  t.after(() => ctx.dispose())
  await settle()

  assert.ok(warnings.some(message => message.includes('injected startup sync failure')))
})

test('auto advance synchronizes a legacy team before dispatching its migrated task', async t => {
  const { ctx, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  await host.createTask({
    projectId: project.id,
    title: '执行回归测试',
    description: '覆盖核心流程',
    acceptance: ['回归测试通过'],
    assigneeMemberId: architect.id,
  })

  await host.autoAdvanceTick()

  const synchronized = await host.getProject(project.id)
  const tester = synchronized.members.find(member => member.teamMemberId === 'fullstack-product-test-automation-engineer')
  assert.equal(synchronized.teamSnapshot.version, 2)
  assert.equal(synchronized.members.some(member => member.id === architect.id), false)
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.ok(ctx.agents.get(ctx.agentCalls.create[0].sessionId).followups[0].content[0].text.includes(tester.name))
  const native = ctx.agentTeams.listTasks(lead)[0]
  assert.equal(native.status, 'in_progress')
  assert.equal(native.ownerId, ctx.subagents.activations.at(-1).activation.childId)
})

test('preset synchronization shares the project lock with dispatch', async t => {
  const { ctx, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  await runningArchitectTask(host, project, architect)
  const frontend = project.members.find(member => member.teamMemberId === 'fullstack-product-frontend-developer')
  const pending = await host.createTask({
    projectId: project.id,
    title: '实现前端页面',
    acceptance: ['页面可用'],
    assigneeMemberId: frontend.id,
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

  const synchronization = host.syncPresetTeam(project.id)
  await entered
  const dispatch = host.dispatchTask({
    projectId: project.id,
    taskId: pending.task.id,
    expectedRevision: pending.task.revision,
    assigneeMemberId: frontend.id,
  })
  await settle()
  assert.equal(ctx.agentCalls.create.length, 1)
  releaseGate()
  const [synced, dispatched] = await Promise.all([synchronization, dispatch])
  assert.equal(synced.status, 'synced')
  assert.equal(ctx.agentCalls.create.length, 2)
  assert.equal(dispatched.task.assigneeMemberId, frontend.id)
  const native = ctx.agentTeams.listTasks(lead).find(task => task.id === pending.task.id)
  assert.equal(native.ownerId, dispatched.teamOwnerSessionId)
})

test('createTask, updateTask, and planTasks wait for an in-progress preset synchronization', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, lead } = await legacyFullstackProject(host, { start: true })
  const frontend = project.members.find(member => member.teamMemberId === 'fullstack-product-frontend-developer')
  const existing = await host.createTask({
    projectId: project.id,
    title: 'Existing task',
    acceptance: ['Existing task is delivered'],
    assigneeMemberId: frontend.id,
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

  const synchronization = host.syncPresetTeam(project.id)
  await entered
  const created = host.createTask({
    projectId: project.id,
    title: 'Created after synchronization',
    acceptance: ['Created task is delivered'],
    assigneeMemberId: frontend.id,
  })
  const updated = host.updateTask({
    projectId: project.id,
    taskId: existing.task.id,
    expectedRevision: existing.task.revision,
    action: 'edit',
    title: 'Updated after synchronization',
  })
  const planned = host.planTasks({
    projectId: project.id,
    tasks: [{
      key: 'planned-after-sync',
      title: 'Planned after synchronization',
      acceptance: ['Planned task is delivered'],
      assignee: frontend.id,
    }],
  })
  await settle()
  assert.equal(ctx.agentTeams.listTasks(lead).length, 1)
  assert.equal(ctx.agentTeams.listTasks(lead)[0].subject, 'Existing task')
  assert.equal(Object.keys((await store.read()).taskMeta).length, 1)

  releaseGate()
  const [synced, createResult, updateResult, planResult] = await Promise.all([
    synchronization,
    created,
    updated,
    planned,
  ])
  assert.equal(synced.status, 'synced')
  assert.equal(createResult.task.title, 'Created after synchronization')
  assert.equal(updateResult.task.title, 'Updated after synchronization')
  assert.equal(planResult.tasks.length, 1)
  assert.equal(ctx.agentTeams.listTasks(lead).length, 3)
})

test('createTask finishes before synchronization and its new assignee reference is migrated safely', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect } = await legacyFullstackProject(host, { start: true })
  let releaseGate = () => {}
  t.after(() => releaseGate())
  let markEntered
  const entered = new Promise(resolve => { markEntered = resolve })
  const gate = new Promise(resolve => { releaseGate = resolve })
  const originalCreate = ctx.agentTeams.createTask.bind(ctx.agentTeams)
  ctx.agentTeams.createTask = async (...args) => {
    markEntered()
    await gate
    return originalCreate(...args)
  }

  const creation = host.createTask({
    projectId: project.id,
    title: 'Created for the retired member',
    acceptance: ['Task is delivered'],
    assigneeMemberId: architect.id,
  })
  await entered
  let syncSettled = false
  const synchronization = host.syncPresetTeam(project.id).then(result => {
    syncSettled = true
    return result
  })
  await settle()
  assert.equal(syncSettled, false)
  assert.equal((await store.read()).projects[0].members.some(member => member.id === architect.id), true)

  releaseGate()
  const [created, synced] = await Promise.all([creation, synchronization])
  assert.equal(synced.status, 'synced')
  const meta = (await store.read()).taskMeta[taskMetaKey(project.id, created.task.id)]
  assert.notEqual(meta.assigneeMemberId, architect.id)
  assert.equal(meta.assigneeMemberId, synced.assignments.find(item => item.taskId === created.task.id).toMemberId)
})

test('updateTask finishes before synchronization and its retired-member reference is migrated safely', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect, lead } = await legacyFullstackProject(host, { start: true })
  const frontend = project.members.find(member => member.teamMemberId === 'fullstack-product-frontend-developer')
  const existing = await host.createTask({
    projectId: project.id,
    title: 'Task to reassign',
    acceptance: ['Task is delivered'],
    assigneeMemberId: frontend.id,
  })
  let releaseGate = () => {}
  t.after(() => releaseGate())
  let markEntered
  const entered = new Promise(resolve => { markEntered = resolve })
  const gate = new Promise(resolve => { releaseGate = resolve })
  const originalUpdate = ctx.agentTeams.updateTask.bind(ctx.agentTeams)
  ctx.agentTeams.updateTask = async (caller, request, signal) => {
    if (request.action === 'edit') {
      markEntered()
      await gate
    }
    return originalUpdate(caller, request, signal)
  }

  const update = host.updateTask({
    projectId: project.id,
    taskId: existing.task.id,
    expectedRevision: existing.task.revision,
    action: 'edit',
    title: 'Reassigned to the retired member',
    assigneeMemberId: architect.id,
  })
  await entered
  let syncSettled = false
  const synchronization = host.syncPresetTeam(project.id).then(result => {
    syncSettled = true
    return result
  })
  await settle()
  assert.equal(syncSettled, false)
  assert.equal((await store.read()).projects[0].members.some(member => member.id === architect.id), true)

  releaseGate()
  const [, synced] = await Promise.all([update, synchronization])
  assert.equal(synced.status, 'synced')
  const meta = (await store.read()).taskMeta[taskMetaKey(project.id, existing.task.id)]
  assert.notEqual(meta.assigneeMemberId, architect.id)
  assert.equal(meta.assigneeMemberId, synced.assignments.find(item => item.taskId === existing.task.id).toMemberId)
  assert.equal(ctx.agentTeams.listTasks(lead)[0].subject, 'Reassigned to the retired member')
})

test('planTasks finishes before synchronization and its retired-member references are migrated safely', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, architect } = await legacyFullstackProject(host, { start: true })
  let releaseGate = () => {}
  t.after(() => releaseGate())
  let markEntered
  const entered = new Promise(resolve => { markEntered = resolve })
  const gate = new Promise(resolve => { releaseGate = resolve })
  const originalCreate = ctx.agentTeams.createTask.bind(ctx.agentTeams)
  ctx.agentTeams.createTask = async (...args) => {
    markEntered()
    await gate
    return originalCreate(...args)
  }

  const planning = host.planTasks({
    projectId: project.id,
    tasks: [{
      key: 'retired-member-task',
      title: 'Planned for the retired member',
      acceptance: ['Task is delivered'],
      assignee: architect.id,
    }],
  })
  await entered
  let syncSettled = false
  const synchronization = host.syncPresetTeam(project.id).then(result => {
    syncSettled = true
    return result
  })
  await settle()
  assert.equal(syncSettled, false)
  assert.equal((await store.read()).projects[0].members.some(member => member.id === architect.id), true)

  releaseGate()
  const [planned, synced] = await Promise.all([planning, synchronization])
  assert.equal(synced.status, 'synced')
  const taskId = planned.tasks[0].taskId
  const meta = (await store.read()).taskMeta[taskMetaKey(project.id, taskId)]
  assert.notEqual(meta.assigneeMemberId, architect.id)
  assert.equal(meta.assigneeMemberId, synced.assignments.find(item => item.taskId === taskId).toMemberId)
})
