import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { canonicalPathKey } from '../lib/import.js'
import { registerHttpRoute } from '../lib/http.js'
import { MetadataStore } from '../lib/store.js'
import { taskMetaKey } from '../lib/task-view.js'
import { registerTools } from '../lib/tools.js'
import { FakeContext, fakeError, installWorkspaces, settle } from './helpers/fake-runtime.js'

const MIGRATION_ID = 'migration-fixture'

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn', ...(options.hostConfig ?? {}) })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function temporaryRoot(t) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-agent-team-directory-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

async function directories(t) {
  const root = await temporaryRoot(t)
  const source = join(root, 'source')
  const target = join(root, 'target')
  await Promise.all([mkdir(source), mkdir(target)])
  return { root, source, target, canonicalTarget: await realpath(target) }
}

async function startSource(host, source, name = 'Directory migration') {
  const created = await host.createProject({
    name,
    goal: 'Move collaboration metadata to another existing directory',
    directory: source,
  })
  const started = await host.startLead(created.project.id)
  return { project: started.project, leadId: started.lead.sessionId }
}

async function addMembers(host, projectId) {
  const implementer = await host.addMember({
    projectId,
    name: 'Implementer',
    role: 'developer',
    skills: ['javascript', 'testing'],
  })
  const reviewer = await host.addMember({
    projectId,
    name: 'Reviewer',
    role: 'reviewer',
    skills: ['review'],
    persona: 'Reviewer persona: verify every claim.',
  })
  return { implementer: implementer.member, reviewer: reviewer.member }
}

async function seedTeamAndReport(ctx, store, projectId, members) {
  const report = {
    outcome: 'completed',
    summary: 'Historical delivery report retained during directory migration.',
    deliverables: ['Verified implementation'],
    risks: ['Pending work must be reviewed before activation.'],
    updatedAt: '2026-12-01T00:00:00.000Z',
  }
  const teamSnapshot = {
    teamId: 'team-fixture',
    name: 'Fixture team',
    version: 7,
    goal: 'Preserve team metadata',
    members: [{ id: 'template-implementer', name: 'Implementer', source: 'manual' }],
    modelDefaults: { text: null, code: null, image: null, audio: null, video: null },
  }
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === projectId)
    project.teamId = teamSnapshot.teamId
    project.teamSnapshot = teamSnapshot
    project.report = report
    for (const member of members) {
      const target = project.members.find(candidate => candidate.id === member.id)
      target.teamMemberId = `template-${member.id}`
      target.sessionId = `old-work-${member.id}`
      target.teamOwnerSessionId = `old-owner-${member.id}`
    }
    return project
  })
  for (const member of members) {
    const sessionId = `old-work-${member.id}`
    ctx.sessions.set(sessionId, {
      id: sessionId,
      header: { id: sessionId, cwd: process.cwd() },
      events: [{
        type: 'user/message',
        seq: 1,
        time: 1,
        data: { role: 'user', content: [{ type: 'text', text: 'old member history must not be copied' }] },
      }],
      seq: 1,
      projection: { enabled: false, tasks: [] },
    })
  }
  return { report, teamSnapshot }
}

async function approveTask(host, projectId, created) {
  const claimed = await host.updateTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    action: 'claim',
  })
  const submitted = await host.submitTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Verified by the assigned member.',
    criteriaIds: created.task.acceptance.map(item => item.id),
  })
  return host.reviewTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    decision: 'approve',
  })
}

async function createTaskFixture(host, ctx, projectId, implementerId) {
  const first = await host.createTask({
    projectId,
    title: 'Preserved foundation',
    description: 'A completed task with approved acceptance.',
    acceptance: ['Foundation is verified'],
    priority: 'urgent',
    assigneeMemberId: implementerId,
    writeScopes: ['src/foundation.js'],
  })
  await approveTask(host, projectId, first)

  const second = await host.createTask({
    projectId,
    title: 'Preserved dependent',
    description: 'A completed task whose dependency must also be preserved.',
    acceptance: ['Dependent work is verified'],
    priority: 'high',
    assigneeMemberId: implementerId,
    dependsOn: [first.task.id],
  })
  await approveTask(host, projectId, second)

  const pending = await host.createTask({
    projectId,
    title: 'Pending dependent',
    description: 'A pending task that depends on preserved completed work.',
    acceptance: ['Pending work is implemented'],
    assigneeMemberId: implementerId,
    dependsOn: [second.task.id],
  })

  const inProgress = await host.createTask({
    projectId,
    title: 'In progress reset',
    description: 'In-progress work must return to pending.',
    acceptance: ['Reset work can be claimed again'],
    assigneeMemberId: implementerId,
  })
  await host.updateTask({
    projectId,
    taskId: inProgress.task.id,
    expectedRevision: inProgress.task.revision,
    action: 'claim',
  })

  const invalidCompleted = await host.createTask({
    projectId,
    title: 'Historical completion reopened',
    description: 'Native completion without acceptance cannot pass the migration gate.',
    acceptance: [],
    assigneeMemberId: implementerId,
  })
  const lead = ctx.agents.get((await host.getProject(projectId)).lead.sessionId)
  const claimedInvalid = await ctx.agentTeams.updateTask(lead, {
    taskId: invalidCompleted.task.id,
    expectedRevision: invalidCompleted.task.revision,
    action: 'claim',
  })
  const completedInvalid = await ctx.agentTeams.updateTask(lead, {
    taskId: invalidCompleted.task.id,
    expectedRevision: claimedInvalid.revision,
    action: 'complete',
  })
  await ctx.agentTeams.updateTask(lead, {
    taskId: invalidCompleted.task.id,
    expectedRevision: completedInvalid.revision,
    action: 'set_dependencies',
    blockedBy: [pending.task.id],
  })

  const deleted = await host.createTask({
    projectId,
    title: 'Deleted tombstone',
    description: 'Deleted tasks must not be copied.',
    acceptance: ['Never copied'],
  })
  await host.updateTask({
    projectId,
    taskId: deleted.task.id,
    expectedRevision: deleted.task.revision,
    action: 'delete',
  })
  await host.store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === projectId)
    if (!project.taskIds.includes(deleted.task.id)) project.taskIds.push(deleted.task.id)
    return project
  })

  return {
    first,
    second,
    pending,
    inProgress,
    invalidCompleted,
    deleted,
    counts: {
      total: 5,
      pending: 1,
      inProgress: 1,
      completed: 3,
      completionPreserved: 2,
      completionReopened: 1,
      deletedSkipped: 1,
    },
  }
}

async function migrationFixture(t, { withTasks = false, withMembers = false, targetWorkspace = false } = {}) {
  const paths = await directories(t)
  const runtime = await setup(t)
  const { ctx, store, host } = runtime
  const source = await startSource(host, paths.source)
  const members = withMembers ? await addMembers(host, source.project.id) : { implementer: null, reviewer: null }
  const metadata = withMembers ? await seedTeamAndReport(ctx, store, source.project.id, [members.implementer, members.reviewer]) : null
  const tasks = withTasks ? await createTaskFixture(host, ctx, source.project.id, members.implementer?.id) : null
  if (targetWorkspace) {
    const sourceWorkspace = ctx.get('workspaceRegistry').get(source.project.importSource.workspaceId)
    const registry = installWorkspaces(ctx, [{ id: 'ws-target-existing', path: paths.target, title: 'Existing target workspace' }])
    if (sourceWorkspace !== undefined) registry.workspaces.push(sourceWorkspace)
  }
  const sourceLead = ctx.agents.get(source.leadId)
  const sourceEvents = structuredClone(sourceLead.session.events)
  const sourceNativeTasks = structuredClone(ctx.agentTeams.listTasks(sourceLead))
  const sourceState = await store.read()
  return {
    ...runtime,
    ...paths,
    source,
    sourceLead,
    sourceEvents,
    sourceNativeTasks,
    sourceState,
    members,
    metadata,
    tasks,
    request: { projectId: source.project.id, directory: paths.canonicalTarget, migrationId: MIGRATION_ID },
  }
}

async function createFirstMemberOwner(host, ctx, result) {
  const lead = ctx.agents.get(result.project.lead.sessionId)
  const member = result.project.members.find(candidate => candidate.role !== 'lead')
  assert.ok(lead)
  assert.ok(member)
  return host.ensureMemberOwner(result.project, member, lead, new AbortController().signal)
}

async function crashAfterStaging(t, fixture) {
  const { host, ctx, store, source, request } = fixture
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const targetLead = ctx.agents.get(result.project.lead.sessionId)
  const targetNativeTasks = ctx.agentTeams.listTasks(targetLead)
  let omittedNativeTaskId
  await store.mutate(draft => {
    const sourceDraft = draft.projects.find(project => project.id === source.project.id)
    const targetDraft = draft.projects.find(project => project.id === targetId)
    sourceDraft.status = 'active'
    sourceDraft.autoAdvance = true
    sourceDraft.directoryMigration.state = 'staging'
    sourceDraft.directoryMigration.rollbackAvailable = false
    delete sourceDraft.migratedToProjectId
    delete sourceDraft.directoryMigration.supersededAt
    targetDraft.status = 'staging'
    targetDraft.directoryMigration.state = 'staging'
    targetDraft.directoryMigration.rollbackAvailable = false
    delete targetDraft.directoryMigration.readyAt
    const nativeTaskIds = targetDraft.directoryMigration.nativeTaskIds ?? []
    omittedNativeTaskId = nativeTaskIds.at(-1)
    if (omittedNativeTaskId !== undefined) {
      targetDraft.directoryMigration.nativeTaskIds = nativeTaskIds.filter(taskId => taskId !== omittedNativeTaskId)
    }
    return targetDraft
  })
  const targetMetaKeys = Object.keys((await store.read()).taskMeta).filter(key => key.startsWith(`${targetId}:`))
  host.projectMigrations.clear()
  await host.dispose()
  const reopened = await MetadataStore.open(ctx)
  const recovered = new TeamHost(ctx, reopened, { subagentProvider: 'spawn' })
  t.after(() => recovered.dispose())
  return { result, targetId, targetLead, targetNativeTasks, targetMetaKeys, omittedNativeTaskId, host: recovered, store: reopened }
}

test('inspection reports same-path and missing-directory failures without creating a workspace', async t => {
  const { host, ctx, source, request } = await migrationFixture(t)
  const registry = ctx.get('workspaceRegistry')
  const createsBefore = registry.calls.create

  const same = await host.inspectProjectMigration({ ...request, directory: `${source.project.directory}${sep}.` })
  assert.equal(same.sameDirectory, true)
  assert.equal(same.canMigrate, false)
  assert.ok(same.blockers.some(blocker => blocker.code === 'TARGET_DIRECTORY_UNCHANGED'))
  await assert.rejects(
    host.migrateProjectDirectory({ ...request, directory: source.project.directory }),
    error => error.code === 'TARGET_DIRECTORY_UNCHANGED',
  )

  await assert.rejects(
    host.inspectProjectMigration({ ...request, directory: join(source.project.directory, 'missing') }),
    error => error.code === 'INVALID_ARGUMENT',
  )
  await assert.rejects(
    host.migrateProjectDirectory({ ...request, directory: join(source.project.directory, 'missing') }),
    error => error.code === 'INVALID_ARGUMENT',
  )
  assert.equal(registry.calls.create, createsBefore)
})

test('inspection rejects an unwritable target directory', async t => {
  const { host, target, request } = await migrationFixture(t)
  await chmod(target, 0o444)
  try {
    const inspected = await host.inspectProjectMigration(request)
    if (inspected.writable) return t.skip('this platform/filesystem does not expose directory write denial to the Host check')
    assert.equal(inspected.canMigrate, false)
    assert.ok(inspected.blockers.some(blocker => blocker.code === 'TARGET_DIRECTORY_NOT_WRITABLE'))
    await assert.rejects(
      host.migrateProjectDirectory(request),
      error => error.code === 'TARGET_DIRECTORY_NOT_WRITABLE',
    )
  } finally {
    await chmod(target, 0o700)
  }
})

test('inspection distinguishes a reusable target workspace from one owned by another project', async t => {
  const { host, ctx, source, target, request } = await migrationFixture(t)
  const registry = installWorkspaces(ctx, [{ id: 'ws-reusable', path: target, title: 'Reusable target' }])

  const reusable = await host.inspectProjectMigration(request)
  assert.equal(reusable.canMigrate, true)
  assert.deepEqual(reusable.workspace, { workspaceId: 'ws-reusable', reusable: true, registrationRequired: false })
  assert.deepEqual(reusable.blockers, [])

  const other = await host.createProject({ name: 'Other project', goal: 'Own the target', directory: target })
  await host.startLead(other.project.id)
  const occupied = await host.inspectProjectMigration(request)
  assert.equal(occupied.canMigrate, false)
  assert.equal(occupied.existingProjectId, other.project.id)
  assert.ok(occupied.blockers.some(blocker => blocker.code === 'TARGET_PROJECT_EXISTS'))
  await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'TARGET_PROJECT_EXISTS')
  assert.ok(registry.get('ws-reusable'))
})

test('inspection rejects running and archived sources unless archival is explicitly allowed', async t => {
  const { host, ctx, store, source, sourceLead, request } = await migrationFixture(t)
  sourceLead.status = 'running'
  const running = await host.inspectProjectMigration(request)
  assert.equal(running.source.running, true)
  assert.equal(running.canMigrate, false)
  assert.ok(running.blockers.some(blocker => blocker.code === 'PROJECT_RUNNING'))
  await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'PROJECT_RUNNING')
  sourceLead.status = 'idle'

  await store.mutate(draft => {
    draft.projects.find(project => project.id === source.project.id).status = 'archived'
    return draft
  })
  const archived = await host.inspectProjectMigration(request)
  assert.equal(archived.canMigrate, false)
  assert.equal(archived.source.archived, true)
  assert.ok(archived.blockers.some(blocker => blocker.code === 'SOURCE_ARCHIVED'))
  await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'SOURCE_ARCHIVED')

  const allowed = await host.inspectProjectMigration({ ...request, allowArchivedSource: true })
  assert.equal(allowed.canMigrate, true)
  assert.equal(allowed.source.archived, true)
  assert.equal(allowed.blockers.some(blocker => blocker.code === 'SOURCE_ARCHIVED'), false)
  assert.equal(ctx.agents.get(source.leadId), sourceLead)
})

test('inspection exposes the nested workspace, source, task, and report contract consumed by the UI', async t => {
  const { host, ctx, source, target, canonicalTarget, tasks, request } = await migrationFixture(t, {
    withTasks: true,
    withMembers: true,
  })

  const unregistered = await host.inspectProjectMigration(request)
  assert.deepEqual(Object.keys(unregistered).sort(), [
    'basename', 'blockers', 'canMigrate', 'canonicalPath', 'directory', 'existingProjectId',
    'projectId', 'report', 'sameDirectory', 'source', 'tasks', 'writable', 'workspace',
  ].sort())
  assert.equal(unregistered.projectId, source.project.id)
  assert.equal(unregistered.directory, canonicalTarget)
  assert.equal(unregistered.canonicalPath, canonicalTarget)
  assert.equal(unregistered.basename, 'target')
  assert.equal(unregistered.sameDirectory, false)
  assert.equal(unregistered.writable, true)
  assert.equal(unregistered.existingProjectId, null)
  assert.deepEqual(unregistered.workspace, { workspaceId: null, reusable: false, registrationRequired: true })
  assert.deepEqual(unregistered.source, {
    projectId: source.project.id,
    name: source.project.name,
    directory: source.project.directory,
    status: 'active',
    workspaceId: source.project.importSource.workspaceId,
    leadSessionId: source.leadId,
    running: false,
    archived: false,
  })
  assert.deepEqual(unregistered.tasks, tasks.counts)
  assert.deepEqual(unregistered.report, { available: true, carryAsCurrent: false, sourceReportOnly: true })
  assert.deepEqual(unregistered.blockers, [])
  assert.equal(unregistered.canMigrate, true)

  const workspace = await ctx.get('workspaceRegistry').create(target, 'Existing target workspace')
  const registered = await host.inspectProjectMigration(request)
  assert.deepEqual(registered.workspace, {
    workspaceId: workspace.id,
    reusable: true,
    registrationRequired: false,
  })
  assert.deepEqual(registered.source, unregistered.source)
  assert.deepEqual(registered.tasks, unregistered.tasks)
  assert.deepEqual(registered.report, unregistered.report)
  assert.equal(registered.canMigrate, true)
})

test('successfully migrates project, workspace, sessions, native tasks, acceptance, team, and report metadata', async t => {
  const fixture = await migrationFixture(t, { withTasks: true, withMembers: true })
  const {
    host, ctx, store, source, sourceLead, sourceEvents, sourceNativeTasks, sourceState,
    canonicalTarget, members, metadata, tasks, request,
  } = fixture

  const result = await host.migrateProjectDirectory(request)
  assert.equal(result.status, 'ready')
  assert.equal(result.sourceProjectId, source.project.id)
  assert.equal(result.targetProjectId, result.project.id)
  assert.notEqual(result.targetProjectId, source.project.id)
  assert.equal(result.rollbackAvailable, true)
  assert.deepEqual(result.taskCounts, tasks.counts)
  assert.deepEqual(result.report, { available: true, carryAsCurrent: false, sourceReportOnly: true })
  assert.deepEqual(Object.keys(result.taskMap).sort(), [tasks.first.task.id, tasks.second.task.id, tasks.pending.task.id, tasks.inProgress.task.id, tasks.invalidCompleted.task.id].sort())
  assert.equal(Object.hasOwn(result.taskMap, tasks.deleted.task.id), false)
  assert.deepEqual(result.normalizedTaskIds, Object.values(result.taskMap))

  const state = await store.read()
  assert.equal(state.projects.length, 2)
  const sourceAfter = state.projects.find(project => project.id === source.project.id)
  const targetAfter = state.projects.find(project => project.id === result.targetProjectId)
  assert.equal(sourceAfter.status, 'paused')
  assert.equal(sourceAfter.autoAdvance, false)
  assert.equal(sourceAfter.directory, source.project.directory)
  assert.equal(sourceAfter.migratedToProjectId, targetAfter.id)
  assert.equal(sourceAfter.directoryMigration.state, 'superseded')
  assert.equal(sourceAfter.directoryMigration.migrationId, MIGRATION_ID)
  assert.equal(sourceAfter.directoryMigration.rollbackAvailable, false)
  assert.deepEqual(sourceAfter.report, metadata.report)

  assert.equal(targetAfter.status, 'ready')
  assert.equal(targetAfter.autoAdvance, false)
  assert.equal(targetAfter.directory, canonicalTarget)
  assert.equal(targetAfter.directoryKey, canonicalPathKey(canonicalTarget))
  assert.equal(targetAfter.migrationSourceProjectId, sourceAfter.id)
  assert.equal(targetAfter.directoryMigration.state, 'ready')
  assert.equal(targetAfter.directoryMigration.rollbackAvailable, true)
  assert.deepEqual(targetAfter.directoryMigration.taskMap, result.taskMap)
  assert.deepEqual(targetAfter.directoryMigration.sourceReport, metadata.report)
  assert.equal(Object.hasOwn(targetAfter, 'report'), false)
  assert.equal(targetAfter.teamId, metadata.teamSnapshot.teamId)
  assert.deepEqual(targetAfter.teamSnapshot, metadata.teamSnapshot)
  assert.deepEqual(targetAfter.modelDefaults, sourceAfter.modelDefaults)

  assert.equal(targetAfter.members.length, sourceAfter.members.length)
  for (const sourceMember of sourceAfter.members) {
    const targetMember = targetAfter.members.find(member => member.id === sourceMember.id)
    assert.ok(targetMember)
    assert.equal(targetMember.name, sourceMember.name)
    assert.equal(targetMember.role, sourceMember.role)
    assert.deepEqual(targetMember.skills, sourceMember.skills)
    assert.equal(targetMember.personaSnapshot, sourceMember.personaSnapshot)
    assert.equal(targetMember.teamMemberId, sourceMember.teamMemberId)
    if (sourceMember.role === 'lead') {
      assert.equal(targetMember.sessionId, targetAfter.lead.sessionId)
      assert.notEqual(targetMember.sessionId, sourceMember.sessionId)
    } else {
      assert.equal(targetMember.sessionId, null)
      assert.equal(Object.hasOwn(targetMember, 'teamOwnerSessionId'), false)
      assert.equal(Object.hasOwn(targetMember, 'live'), false)
      assert.equal(Object.hasOwn(targetMember, 'runtime'), false)
      assert.ok(ctx.sessions.has(sourceMember.sessionId))
      assert.equal(Object.hasOwn(result.sessionMap, sourceMember.sessionId), false)
      assert.equal(Object.hasOwn(result.sessionMap, sourceMember.teamOwnerSessionId), false)
    }
  }
  assert.notEqual(targetAfter.lead.sessionId, sourceAfter.lead.sessionId)
  assert.equal(result.workspaceId, targetAfter.importSource.workspaceId)
  assert.deepEqual(result.sessionMap, { [sourceAfter.lead.sessionId]: targetAfter.lead.sessionId })
  assert.equal(ctx.subagents.activations.length, 0)
  assert.equal(ctx.agents.get(targetAfter.lead.sessionId).session.header.cwd, canonicalTarget)
  assert.equal(ctx.agents.get(targetAfter.lead.sessionId).session.events.some(event => event.type === 'user/message'), false)
  assert.deepEqual(sourceLead.session.events, sourceEvents)

  const targetLead = ctx.agents.get(targetAfter.lead.sessionId)
  const targetNative = ctx.agentTeams.listTasks(targetLead)
  const bySourceId = new Map(Object.entries(result.taskMap).map(([oldId, newId]) => [oldId, targetNative.find(task => task.id === newId)]))
  assert.equal(targetNative.length, 5)
  assert.equal(bySourceId.get(tasks.first.task.id).status, 'completed')
  assert.equal(bySourceId.get(tasks.second.task.id).status, 'completed')
  assert.equal(bySourceId.get(tasks.pending.task.id).status, 'pending')
  assert.equal(bySourceId.get(tasks.inProgress.task.id).status, 'pending')
  assert.equal(bySourceId.get(tasks.invalidCompleted.task.id).status, 'pending')
  assert.deepEqual(bySourceId.get(tasks.second.task.id).blockedBy, [result.taskMap[tasks.first.task.id]])
  assert.deepEqual(bySourceId.get(tasks.pending.task.id).blockedBy, [result.taskMap[tasks.second.task.id]])
  assert.deepEqual(bySourceId.get(tasks.invalidCompleted.task.id).blockedBy, [result.taskMap[tasks.pending.task.id]])
  assert.equal(bySourceId.get(tasks.pending.task.id).ready, true)
  assert.equal(bySourceId.get(tasks.invalidCompleted.task.id).ready, false)
  assert.deepEqual(ctx.agentTeams.listTasks(sourceLead), sourceNativeTasks)

  for (const [oldId, newId] of Object.entries(result.taskMap)) {
    const sourceMeta = sourceState.taskMeta[taskMetaKey(source.project.id, oldId)]
    const targetMeta = state.taskMeta[taskMetaKey(targetAfter.id, newId)]
    assert.ok(targetMeta)
    assert.equal(targetMeta.id, newId)
    assert.equal(targetMeta.projectId, targetAfter.id)
    assert.equal(targetMeta.priority, sourceMeta.priority)
    assert.equal(targetMeta.taskType, sourceMeta.taskType)
    assert.deepEqual(targetMeta.modelRoute, sourceMeta.modelRoute)
    assert.equal(targetMeta.assigneeMemberId, sourceMeta.assigneeMemberId)
    assert.deepEqual(targetMeta.acceptance, sourceMeta.acceptance)
    assert.deepEqual(targetMeta.evidence, sourceMeta.evidence)
    assert.equal(targetMeta.workSessionId, null)
    assert.equal(targetMeta.workSessionTitle, null)
    assert.ok(targetMeta.activity.some(entry => entry.kind === 'migrated'))
    assert.deepEqual(state.taskMeta[taskMetaKey(source.project.id, oldId)], sourceMeta)
  }
  assert.equal(state.taskMeta[taskMetaKey(targetAfter.id, result.taskMap[tasks.first.task.id])].reviewStatus, 'approved')
  assert.equal(state.taskMeta[taskMetaKey(targetAfter.id, result.taskMap[tasks.invalidCompleted.task.id])].reviewStatus, 'none')

  const sourceWorkspace = ctx.get('workspaceRegistry').get(sourceAfter.importSource.workspaceId)
  const targetWorkspace = ctx.get('workspaceRegistry').get(targetAfter.importSource.workspaceId)
  assert.ok(sourceWorkspace)
  assert.ok(targetWorkspace)
  assert.notEqual(targetWorkspace.id, sourceWorkspace.id)
  assert.equal(targetWorkspace.path, canonicalTarget)
  assert.ok(targetWorkspace.sessionIds.includes(targetAfter.lead.sessionId))
  assert.ok(sourceWorkspace.sessionIds.includes(sourceAfter.lead.sessionId))
  assert.equal(ctx.get('workspaceRegistry').deletedWorkspaceIds.length, 0)
  assert.equal((await host.getProject(targetAfter.id)).status, 'ready')
  assert.equal((await host.getProject(sourceAfter.id)).status, 'paused')
  assert.equal((await host.listState()).projects.length, 2)
})

test('migrates more non-lead members than the subagent capacity and creates an owner only on first dispatch', async t => {
  const { host, ctx, store, source, request } = await migrationFixture(t)
  const members = []
  for (let index = 0; index < 14; index += 1) {
    const added = await host.addMember({
      projectId: source.project.id,
      name: `Migrated member ${index + 1}`,
      role: 'member',
    })
    members.push(added.member)
  }
  assert.equal(ctx.subagents.capacityOf(ctx.agents.get(source.leadId)).limit, 9)
  const originalStartActivation = ctx.subagents.startActivation.bind(ctx.subagents)
  let startActivationCalls = 0
  ctx.subagents.startActivation = (...args) => {
    startActivationCalls += 1
    return originalStartActivation(...args)
  }

  const result = await host.migrateProjectDirectory(request)
  assert.equal(result.status, 'ready')
  assert.equal(startActivationCalls, 0)
  assert.equal(ctx.subagents.activations.length, 0)
  assert.deepEqual(result.sessionMap, { [source.leadId]: result.project.lead.sessionId })
  const migratedState = await store.read()
  const storedTarget = migratedState.projects.find(project => project.id === result.targetProjectId)
  const targetMembers = storedTarget.members.filter(member => member.role !== 'lead')
  assert.equal(targetMembers.length, 14)
  for (const member of targetMembers) {
    assert.equal(member.sessionId, null)
    assert.equal(Object.hasOwn(member, 'teamOwnerSessionId'), false)
    assert.equal(Object.hasOwn(member, 'live'), false)
    assert.equal(Object.hasOwn(member, 'runtime'), false)
  }

  const started = await host.startLead(result.targetProjectId)
  assert.equal(ctx.subagents.activations.length, 0)
  const created = await host.createTask({
    projectId: result.targetProjectId,
    title: 'First dispatch after migration',
    acceptance: ['The assigned member is preserved'],
    assigneeMemberId: members[0].id,
  })
  const dispatched = await host.dispatchTask({
    projectId: result.targetProjectId,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
  }, ctx.agents.get(started.lead.sessionId))

  assert.equal(ctx.subagents.activations.length, 1)
  assert.equal(startActivationCalls, 1)
  assert.deepEqual(ctx.subagents.capacityOf(ctx.agents.get(started.lead.sessionId)), { running: 1, limit: 9 })
  assert.equal(dispatched.task.assigneeMemberId, members[0].id)
  assert.equal(dispatched.teamOwnerSessionId, ctx.subagents.activations[0].activation.childId)
  const targetAfter = await host.getProject(result.targetProjectId)
  const assignedMember = targetAfter.members.find(member => member.id === members[0].id)
  assert.equal(assignedMember.teamOwnerSessionId, dispatched.teamOwnerSessionId)
  assert.equal(targetAfter.members.filter(member => member.role !== 'lead' && typeof member.teamOwnerSessionId === 'string').length, 1)
})

test('carries a completed report as current only when every native task passes the completion gate', async t => {
  const { host, store, source, request } = await migrationFixture(t)
  const task = await host.createTask({
    projectId: source.project.id,
    title: 'Only completed task',
    acceptance: ['Everything is verified'],
  })
  await approveTask(host, source.project.id, task)
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === source.project.id)
    project.report = {
      outcome: 'completed',
      summary: 'All work is complete.',
      deliverables: ['Verified output'],
      risks: [],
      updatedAt: '2026-12-02T00:00:00.000Z',
    }
    return project
  })

  const result = await host.migrateProjectDirectory(request)
  assert.deepEqual(result.report, { available: true, carryAsCurrent: true, sourceReportOnly: false })
  assert.deepEqual(result.project.report, result.source.report)
  assert.deepEqual(result.project.directoryMigration.sourceReport, result.source.report)
})

test('serializes concurrent migrations, makes repeated migration ids idempotent, and rejects conflicting ids', async t => {
  const { host, ctx, store, source, request } = await migrationFixture(t)
  const controller = ctx.get('sessionController')
  const originalCreate = controller.create.bind(controller)
  let release
  let enteredResolve
  const gate = new Promise(resolve => { release = resolve })
  const entered = new Promise(resolve => { enteredResolve = resolve })
  controller.create = async incoming => {
    enteredResolve()
    await gate
    return originalCreate(incoming)
  }

  const first = host.migrateProjectDirectory(request)
  await entered
  const stagingState = await host.listState()
  assert.equal(stagingState.projects.some(project => project.status === 'staging'), false)
  const sameId = host.migrateProjectDirectory(request)
  await assert.rejects(
    host.migrateProjectDirectory({ ...request, migrationId: 'other-migration' }),
    error => error.code === 'MIGRATION_IN_PROGRESS',
  )
  await assert.rejects(
    host.migrateProjectDirectory({ ...request, directory: source.project.directory }),
    error => error.code === 'MIGRATION_ID_CONFLICT',
  )
  release()
  const [firstResult, repeatedResult] = await Promise.all([first, sameId])
  assert.equal(firstResult.targetProjectId, repeatedResult.targetProjectId)
  assert.deepEqual(firstResult.taskMap, repeatedResult.taskMap)
  assert.equal((await store.read()).projects.length, 2)
  assert.equal(ctx.get('workspaceRegistry').calls.create, 2)

  const repeatedAfterSuccess = await host.migrateProjectDirectory(request)
  assert.equal(repeatedAfterSuccess.targetProjectId, firstResult.targetProjectId)
  assert.equal((await store.read()).projects.length, 2)
  assert.equal(ctx.get('workspaceRegistry').calls.create, 2)
  await assert.rejects(
    host.migrateProjectDirectory({ ...request, migrationId: 'third-migration' }),
    error => error.code === 'PROJECT_MIGRATION_LOCKED',
  )
  await assert.rejects(
    host.migrateProjectDirectory({ projectId: firstResult.targetProjectId, directory: request.directory, migrationId: 'copy-migration' }),
    error => error.code === 'PROJECT_ALREADY_MIGRATED',
  )
})

test('rolls back a failed session clone and removes only the workspace created by that attempt', async t => {
  const { host, ctx, store, source, request } = await migrationFixture(t)
  const registry = ctx.get('workspaceRegistry')
  const sourceWorkspaceId = source.project.importSource.workspaceId
  const unrelated = await registry.create(process.cwd(), 'Unrelated')
  ctx.get('sessionController').create = async () => { throw fakeError('SESSION_CREATE_FAILED', 'injected session failure') }

  await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'SESSION_CLONE_FAILED')
  const state = await store.read()
  assert.equal(state.projects.length, 1)
  assert.equal(state.projects[0].status, 'active')
  assert.equal(state.projects[0].directory, source.project.directory)
  assert.equal(Object.hasOwn(state.projects[0], 'migratedToProjectId'), false)
  assert.ok(registry.get(sourceWorkspaceId))
  assert.ok(registry.get(unrelated.id))
  assert.equal(registry.get(sourceWorkspaceId).id, sourceWorkspaceId)
  assert.equal(registry.deletedWorkspaceIds.length, 1)
  assert.notEqual(registry.deletedWorkspaceIds[0], sourceWorkspaceId)
})

test('removes a newly created workspace when registry creation returns the wrong path', async t => {
  const { host, ctx, store, source, root, request } = await migrationFixture(t)
  const registry = ctx.get('workspaceRegistry')
  const sourceWorkspaceId = source.project.importSource.workspaceId
  const wrongDirectory = join(root, 'wrong-workspace-path')
  await mkdir(wrongDirectory)
  const originalCreate = registry.create.bind(registry)
  let wrongWorkspaceId
  registry.create = async () => {
    const workspace = await originalCreate(wrongDirectory, 'Wrong workspace path')
    wrongWorkspaceId = workspace.id
    return workspace
  }

  await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'WORKSPACE_ATTACH_FAILED')
  assert.equal(typeof wrongWorkspaceId, 'string')
  assert.deepEqual(registry.deletedWorkspaceIds, [wrongWorkspaceId])
  assert.equal(registry.get(wrongWorkspaceId), undefined)
  assert.ok(registry.get(sourceWorkspaceId))
  const state = await store.read()
  assert.equal(state.projects.length, 1)
  assert.equal(state.projects[0].status, 'active')
  assert.equal(Object.hasOwn(state.projects[0], 'directoryMigration'), false)
})

test('rolls back native task replay failures while retaining and reporting new session logs', async t => {
  const { host, ctx, store, source, sourceLead, sourceNativeTasks, request } = await migrationFixture(t, { withTasks: true, withMembers: true })
  const registry = ctx.get('workspaceRegistry')
  const controller = ctx.get('sessionController')
  const originalCreate = controller.create.bind(controller)
  const createdSessionIds = []
  controller.create = async incoming => {
    const created = await originalCreate(incoming)
    createdSessionIds.push(created.sessionId)
    return created
  }
  ctx.agentTeams.failCreateAt = 1

  let failure
  await assert.rejects(host.migrateProjectDirectory(request), error => {
    failure = error
    return error.code === 'TEAM_INVALID_ARGUMENT'
  })
  assert.ok(createdSessionIds.length >= 1)
  assert.ok(failure.details?.warnings?.some(warning => warning.includes(`Migration created Session logs that were retained: ${createdSessionIds[0]}`)))
  assert.ok(ctx.sessions.has(createdSessionIds[0]))
  const state = await store.read()
  assert.equal(state.projects.length, 1)
  assert.equal(state.projects[0].status, 'active')
  assert.equal(state.projects[0].autoAdvance, true)
  assert.equal(Object.hasOwn(state.projects[0], 'directoryMigration'), false)
  assert.deepEqual(ctx.agentTeams.listTasks(sourceLead), sourceNativeTasks)
  assert.equal(registry.deletedWorkspaceIds.length, 1)
})

test('defers member activation until dispatch and preserves a reused target workspace when owner creation fails', async t => {
  const { host, ctx, store, request } = await migrationFixture(t, { withMembers: true, targetWorkspace: true })
  const registry = ctx.get('workspaceRegistry')
  let activationCalls = 0
  ctx.subagents.startActivation = async () => {
    activationCalls += 1
    throw fakeError('ACTIVATION_FAILED', 'injected activation failure')
  }

  const result = await host.migrateProjectDirectory(request)
  assert.equal(result.status, 'ready')
  assert.equal(activationCalls, 0)
  const started = await host.startLead(result.targetProjectId)
  const member = result.project.members.find(candidate => candidate.role !== 'lead')
  const created = await host.createTask({
    projectId: result.targetProjectId,
    title: 'Dispatch after lazy migration',
    acceptance: ['Owner creation failure is reported'],
    assigneeMemberId: member.id,
  })
  await assert.rejects(
    host.dispatchTask({
      projectId: result.targetProjectId,
      taskId: created.task.id,
      expectedRevision: created.task.revision,
    }, ctx.agents.get(started.lead.sessionId)),
    error => error.code === 'MEMBER_OWNER_CREATE_FAILED'
      && error.details?.causeCode === 'ACTIVATION_FAILED',
  )
  assert.equal(activationCalls, 1)
  const state = await store.read()
  assert.equal(state.projects.length, 2)
  assert.equal(state.projects.find(project => project.id === result.targetProjectId).status, 'active')
  assert.ok(registry.get('ws-target-existing'))
  assert.equal(registry.calls.delete, 0)
})

test('maps target workspace attachment failures and preserves the reused registration', async t => {
  const { host, ctx, store, target, request } = await migrationFixture(t, { targetWorkspace: true })
  const registry = ctx.get('workspaceRegistry')
  registry.get('ws-target-existing').attachError = fakeError('ATTACH_FAILED', 'injected attach failure')

  await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'WORKSPACE_ATTACH_FAILED')
  assert.equal((await store.read()).projects.length, 1)
  assert.ok(registry.get('ws-target-existing'))
  assert.equal(registry.calls.delete, 0)
  assert.equal(target, registry.get('ws-target-existing').path)
})

test('rolls back an unstarted migration, restores the source, and retains session logs with a warning', async t => {
  const { host, ctx, store, source, sourceLead, sourceNativeTasks, request } = await migrationFixture(t, { withTasks: true, withMembers: true })
  const registry = ctx.get('workspaceRegistry')
  const sourceWorkspaceId = source.project.importSource.workspaceId
  const result = await host.migrateProjectDirectory(request)
  const owner = await createFirstMemberOwner(host, ctx, result)
  const targetSessionIds = [
    result.project.lead.sessionId,
    owner.sessionId,
  ]

  const rolledBack = await host.rollbackProjectMigration({ projectId: result.targetProjectId, migrationId: MIGRATION_ID })
  assert.equal(rolledBack.status, 'rolled-back')
  assert.equal(rolledBack.rolledBack, true)
  assert.equal(rolledBack.sourceProjectId, source.project.id)
  assert.equal(rolledBack.targetProjectId, result.targetProjectId)
  assert.equal(rolledBack.source.status, 'active')
  assert.equal(rolledBack.source.autoAdvance, true)
  assert.ok(rolledBack.warnings.some(warning => warning.startsWith('Migration created Session logs that were retained: ')))
  assert.ok(rolledBack.warnings.some(warning => warning.includes(result.project.lead.sessionId) && warning.includes(owner.sessionId)))
  assert.deepEqual(registry.archiveSessionCalls, targetSessionIds.map(sessionId => ({
    sessionId,
    options: { stopActivity: true },
  })))

  const state = await store.read()
  assert.equal(state.projects.length, 1)
  const sourceAfter = state.projects[0]
  assert.equal(sourceAfter.id, source.project.id)
  assert.equal(sourceAfter.status, 'active')
  assert.equal(sourceAfter.autoAdvance, true)
  assert.equal(sourceAfter.directoryMigration.state, 'rolled-back')
  assert.equal(sourceAfter.directoryMigration.rollbackAvailable, false)
  assert.equal(Object.hasOwn(sourceAfter, 'migratedToProjectId'), false)
  assert.deepEqual(ctx.agentTeams.listTasks(sourceLead), sourceNativeTasks)
  assert.ok(registry.get(sourceWorkspaceId))
  assert.equal(registry.get(result.project.importSource.workspaceId), undefined)
  for (const sessionId of targetSessionIds) assert.ok(ctx.sessions.has(sessionId))
})

test('rollback detaches retained sessions when session archival is unavailable without deleting a reused workspace', async t => {
  const { host, ctx, source, request } = await migrationFixture(t, { withMembers: true, targetWorkspace: true })
  const registry = ctx.get('workspaceRegistry')
  const result = await host.migrateProjectDirectory(request)
  const owner = await createFirstMemberOwner(host, ctx, result)
  registry.archiveSession = undefined

  const rolledBack = await host.rollbackProjectMigration({ projectId: result.targetProjectId, migrationId: MIGRATION_ID })
  assert.equal(rolledBack.rolledBack, true)
  assert.ok(rolledBack.warnings.some(warning => warning.includes('archiveSession is unavailable')))
  assert.ok(rolledBack.warnings.some(warning => warning.startsWith('Migration created Session logs that were retained: ')
    && warning.includes(result.project.lead.sessionId) && warning.includes(owner.sessionId)))
  assert.ok(rolledBack.warnings.some(warning => warning.includes('were detached from workspaces')))
  assert.equal(registry.calls.delete, 0)
  const reused = registry.get('ws-target-existing')
  assert.ok(reused)
  assert.ok(reused.detachCalls.includes(result.project.lead.sessionId))
  assert.equal(reused.sessionIds.includes(result.project.lead.sessionId), false)
  assert.ok(ctx.sessions.has(result.project.lead.sessionId))
  assert.ok(ctx.sessions.has(owner.sessionId))
  assert.equal((await host.getProject(source.project.id)).status, 'active')
})

test('rollback detaches retained sessions and logs a warning when session archival fails', async t => {
  const { host, ctx, request } = await migrationFixture(t, { withMembers: true, targetWorkspace: true })
  const registry = ctx.get('workspaceRegistry')
  const result = await host.migrateProjectDirectory(request)
  const owner = await createFirstMemberOwner(host, ctx, result)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  registry.options.archiveError = fakeError('ARCHIVE_FAILED', 'injected archive failure')

  const rolledBack = await host.rollbackProjectMigration({ projectId: result.targetProjectId, migrationId: MIGRATION_ID })
  assert.equal(rolledBack.rolledBack, true)
  assert.deepEqual(registry.archiveSessionCalls, [result.project.lead.sessionId, owner.sessionId].map(sessionId => ({
    sessionId,
    options: { stopActivity: true },
  })))
  assert.ok(rolledBack.warnings.some(warning => warning.includes('could not be archived or stopped and may still be active')))
  assert.ok(rolledBack.warnings.some(warning => warning.includes('were detached from workspaces')))
  assert.ok(warnings.some(warning => warning.includes('failed to archive or stop migration-created session')
    && warning.includes(result.project.lead.sessionId)))
  assert.equal(registry.calls.delete, 0)
  const reused = registry.get('ws-target-existing')
  assert.ok(reused)
  assert.ok(reused.detachCalls.includes(result.project.lead.sessionId))
  assert.ok(ctx.sessions.has(result.project.lead.sessionId))
  assert.ok(ctx.sessions.has(owner.sessionId))
})

test('rollback never deletes a pre-existing target workspace and reports deletion failures as warnings', async t => {
  const reused = await migrationFixture(t, { targetWorkspace: true })
  const reusedResult = await reused.host.migrateProjectDirectory(reused.request)
  await reused.host.rollbackProjectMigration({ projectId: reusedResult.targetProjectId, migrationId: MIGRATION_ID })
  assert.ok(reused.ctx.get('workspaceRegistry').get('ws-target-existing'))
  assert.equal(reused.ctx.get('workspaceRegistry').calls.delete, 0)

  const created = await migrationFixture(t)
  const createdResult = await created.host.migrateProjectDirectory(created.request)
  created.ctx.get('workspaceRegistry').options.deleteError = fakeError('DELETE_FAILED', 'injected delete failure')
  const rolledBack = await created.host.rollbackProjectMigration({ projectId: createdResult.targetProjectId, migrationId: MIGRATION_ID })
  assert.equal(rolledBack.rolledBack, true)
  assert.ok(rolledBack.warnings.some(warning => warning.includes('could not be removed: injected delete failure')))
  assert.ok(created.ctx.get('workspaceRegistry').get(createdResult.project.importSource.workspaceId))
})

test('rolls back staging metadata after a Host restart and cleans partial migration resources', async t => {
  const fixture = await migrationFixture(t, { withTasks: true, withMembers: true })
  const { ctx, source, sourceLead, sourceState } = fixture
  const sourceWorkspaceId = source.project.importSource.workspaceId
  const crashed = await crashAfterStaging(t, fixture)
  const { host, store, result, targetId, targetMetaKeys, omittedNativeTaskId } = crashed
  assert.equal(host.projectMigrations.size, 0)
  assert.ok(targetMetaKeys.length > 0)
  assert.ok(omittedNativeTaskId)
  assert.ok(targetMetaKeys.includes(`${targetId}:${omittedNativeTaskId}`))

  const rolledBack = await host.rollbackProjectMigration({ projectId: targetId, migrationId: MIGRATION_ID })
  assert.equal(rolledBack.status, 'rolled-back')
  assert.equal(rolledBack.rolledBack, true)
  assert.equal(rolledBack.source.status, 'active')
  assert.equal(rolledBack.source.autoAdvance, true)
  assert.ok(rolledBack.warnings.some(warning => warning.startsWith('Migration created Session logs that were retained: ')))
  assert.ok(rolledBack.warnings.some(warning => warning.includes(result.project.lead.sessionId)))

  const state = await store.read()
  assert.equal(state.projects.length, 1)
  const sourceAfter = state.projects[0]
  assert.equal(sourceAfter.id, source.project.id)
  assert.equal(sourceAfter.status, 'active')
  assert.equal(sourceAfter.autoAdvance, true)
  assert.equal(sourceAfter.directoryMigration.state, 'rolled-back')
  assert.equal(sourceAfter.directoryMigration.rollbackAvailable, false)
  assert.equal(Object.hasOwn(sourceAfter, 'migratedToProjectId'), false)
  assert.deepEqual(Object.keys(state.taskMeta).filter(key => key.startsWith(`${targetId}:`)), [])
  assert.deepEqual(
    Object.keys(state.taskMeta).filter(key => key.startsWith(`${source.project.id}:`)).sort(),
    Object.keys(sourceState.taskMeta).filter(key => key.startsWith(`${source.project.id}:`)).sort(),
  )

  const registry = ctx.get('workspaceRegistry')
  assert.ok(registry.get(sourceWorkspaceId))
  assert.equal(registry.get(result.workspaceId), undefined)
  assert.ok(registry.deletedWorkspaceIds.includes(result.workspaceId))
  assert.deepEqual(registry.archiveSessionCalls, [{
    sessionId: result.project.lead.sessionId,
    options: { stopActivity: true },
  }])
  assert.ok(ctx.sessions.has(result.project.lead.sessionId))
  assert.equal(ctx.subagents.activations.length, 0)
  for (const member of result.project.members.filter(candidate => candidate.role !== 'lead')) {
    assert.equal(member.sessionId, null)
    assert.equal(Object.hasOwn(member, 'teamOwnerSessionId'), false)
    assert.equal(Object.hasOwn(member, 'live'), false)
  }

  const updated = await host.updateProject({ projectId: source.project.id, name: 'Recovered source is writable' }, sourceLead)
  assert.equal(updated.project.name, 'Recovered source is writable')
})

test('preserves a reused workspace when rolling back staging metadata after a Host restart', async t => {
  const fixture = await migrationFixture(t, { targetWorkspace: true })
  const { ctx, source, sourceLead } = fixture
  const sourceWorkspaceId = source.project.importSource.workspaceId
  const crashed = await crashAfterStaging(t, fixture)
  const { host, store, result, targetId } = crashed
  assert.equal(result.workspaceId, 'ws-target-existing')

  const rolledBack = await host.rollbackProjectMigration({ projectId: targetId, migrationId: MIGRATION_ID })
  assert.equal(rolledBack.rolledBack, true)
  const state = await store.read()
  assert.equal(state.projects.length, 1)
  assert.equal(state.projects[0].status, 'active')
  assert.equal(state.projects[0].directoryMigration.state, 'rolled-back')
  const registry = ctx.get('workspaceRegistry')
  assert.ok(registry.get(sourceWorkspaceId))
  assert.ok(registry.get('ws-target-existing'))
  assert.equal(registry.calls.delete, 0)
  assert.ok(ctx.sessions.has(result.project.lead.sessionId))
  const updated = await host.updateProject({ projectId: source.project.id, goal: 'Recovered with reusable workspace' }, sourceLead)
  assert.equal(updated.project.goal, 'Recovered with reusable workspace')
})

test('rejects rollback after the copied project starts and validates migration ids', async t => {
  const { host, store, source, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const started = await host.startLead(result.targetProjectId)
  assert.equal(started.project.status, 'active')
  assert.equal(started.project.directoryMigration.state, 'activated')
  assert.equal(started.project.directoryMigration.rollbackAvailable, false)
  assert.equal(started.project.lead.sessionId, result.project.lead.sessionId)
  await assert.rejects(
    host.rollbackProjectMigration({ projectId: result.targetProjectId, migrationId: MIGRATION_ID }),
    error => error.code === 'MIGRATION_ALREADY_ACTIVATED',
  )
  assert.equal((await store.read()).projects.length, 2)
  assert.equal((await host.getProject(source.project.id)).status, 'paused')

  const normal = await host.createProject({ name: 'No migration', goal: 'No migration journal', directory: source.project.directory })
  await assert.rejects(
    host.rollbackProjectMigration({ projectId: normal.project.id, migrationId: 'missing' }),
    error => error.code === 'MIGRATION_NOT_FOUND',
  )
  await assert.rejects(
    host.rollbackProjectMigration({ projectId: result.targetProjectId, migrationId: 'wrong' }),
    error => error.code === 'MIGRATION_ID_CONFLICT',
  )
})

test('failed and unauthorized writes keep a ready migration rollbackable, while a successful write activates it', async t => {
  const { host, ctx, source, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const targetLead = ctx.agents.get(result.project.lead.sessionId)
  const assertReady = async () => {
    const project = await host.getProject(targetId)
    assert.equal(project.status, 'ready')
    assert.equal(project.directoryMigration.state, 'ready')
    assert.equal(project.directoryMigration.rollbackAvailable, true)
  }

  await assert.rejects(
    host.updateProject({ projectId: targetId, autoAdvance: 'invalid' }, targetLead),
    error => error.code === 'INVALID_ARGUMENT',
  )
  await assertReady()

  const unrelatedRoot = ctx.createRoot()
  await assert.rejects(
    host.updateProject({ projectId: targetId, name: 'Unauthorized rename' }, unrelatedRoot),
    error => error.code === 'FORBIDDEN',
  )
  await assertReady()

  const updated = await host.updateProject({ projectId: targetId, name: 'Activated by a successful write' }, targetLead)
  assert.equal(updated.project.name, 'Activated by a successful write')
  assert.equal(updated.project.directoryMigration.state, 'activated')
  assert.equal(updated.project.directoryMigration.rollbackAvailable, false)
  await assert.rejects(
    host.rollbackProjectMigration({ projectId: targetId, migrationId: MIGRATION_ID }),
    error => error.code === 'MIGRATION_ALREADY_ACTIVATED',
  )
  assert.equal((await host.getProject(source.project.id)).status, 'paused')
})

test('a failed start does not activate a ready migration, but a successful start does', async t => {
  const { host, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const originalEnsureWorkspace = host.ensureProjectWorkspace.bind(host)
  host.ensureProjectWorkspace = async () => { throw fakeError('WORKSPACE_START_FAILED', 'injected start failure') }

  await assert.rejects(host.startLead(targetId), error => error.code === 'WORKSPACE_START_FAILED')
  const notActivated = await host.getProject(targetId)
  assert.equal(notActivated.status, 'ready')
  assert.equal(notActivated.directoryMigration.state, 'ready')
  assert.equal(notActivated.directoryMigration.rollbackAvailable, true)
  assert.equal(Object.hasOwn(notActivated.directoryMigration, 'leadBootstrapSentAt'), false)

  host.ensureProjectWorkspace = originalEnsureWorkspace
  const started = await host.startLead(targetId)
  assert.equal(started.project.status, 'active')
  assert.equal(started.project.directoryMigration.state, 'activated')
  assert.equal(started.project.directoryMigration.rollbackAvailable, false)
  assert.equal(typeof started.project.directoryMigration.leadBootstrapSentAt, 'string')
})

test('bootstraps an already activated migration lead once and persists the marker across restarts', async t => {
  const { host, ctx, store, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const targetLead = ctx.agents.get(result.project.lead.sessionId)
  assert.equal(targetLead.followups.length, 0)

  const updated = await host.updateProject({
    projectId: targetId,
    goal: 'Continue from an already activated directory copy',
  }, targetLead)
  assert.equal(updated.project.status, 'ready')
  assert.equal(updated.project.directoryMigration.state, 'activated')
  assert.equal(Object.hasOwn(updated.project.directoryMigration, 'leadBootstrapSentAt'), false)

  const started = await host.startLead(targetId)
  assert.equal(started.project.status, 'active')
  assert.equal(started.started, true)
  assert.equal(targetLead.followups.length, 1)
  assert.match(targetLead.followups[0].content[0].text, /Continue leading directory-copy project/)
  assert.match(targetLead.followups[0].content[0].text, /team_plan_tasks/)

  const stored = await store.read()
  const storedTarget = stored.projects.find(project => project.id === targetId)
  assert.equal(typeof storedTarget.directoryMigration.leadBootstrapSentAt, 'string')
  assert.equal(Number.isNaN(Date.parse(storedTarget.directoryMigration.leadBootstrapSentAt)), false)
  const bootstrapSentAt = storedTarget.directoryMigration.leadBootstrapSentAt

  const repeated = await host.startLead(targetId)
  assert.equal(repeated.started, false)
  assert.equal(targetLead.followups.length, 1)
  assert.equal(repeated.project.directoryMigration.leadBootstrapSentAt, bootstrapSentAt)

  await host.dispose()
  const reopenedStore = await MetadataStore.open(ctx)
  const reopened = new TeamHost(ctx, reopenedStore, { subagentProvider: 'spawn' })
  t.after(() => reopened.dispose())
  const repeatedAfterRestart = await reopened.startLead(targetId)
  assert.equal(repeatedAfterRestart.started, false)
  assert.equal(targetLead.followups.length, 1)
  assert.equal(repeatedAfterRestart.project.directoryMigration.leadBootstrapSentAt, bootstrapSentAt)
})

test('a failed bootstrap followup neither activates a ready migration nor writes the marker', async t => {
  const { host, ctx, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const targetLead = ctx.agents.get(result.project.lead.sessionId)
  const originalFollowup = targetLead.followup.bind(targetLead)
  targetLead.followup = () => { throw fakeError('FOLLOWUP_FAILED', 'injected bootstrap followup failure') }

  await assert.rejects(host.startLead(targetId), error => error.code === 'FOLLOWUP_FAILED')
  const failed = await host.getProject(targetId)
  assert.equal(failed.status, 'ready')
  assert.equal(failed.directoryMigration.state, 'ready')
  assert.equal(failed.directoryMigration.rollbackAvailable, true)
  assert.equal(Object.hasOwn(failed.directoryMigration, 'leadBootstrapSentAt'), false)
  assert.equal(targetLead.followups.length, 0)

  targetLead.followup = originalFollowup
  const retried = await host.startLead(targetId)
  assert.equal(retried.project.status, 'active')
  assert.equal(retried.project.directoryMigration.state, 'activated')
  assert.equal(typeof retried.project.directoryMigration.leadBootstrapSentAt, 'string')
  assert.equal(targetLead.followups.length, 1)
})

test('does not send the bootstrap followup when persisting its marker fails', async t => {
  const { host, ctx, store, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const targetLead = ctx.agents.get(result.project.lead.sessionId)
  const originalMutate = store.mutate.bind(store)
  store.mutate = mutator => originalMutate(draft => {
    const value = mutator(draft)
    const target = draft.projects.find(project => project.id === targetId)
    if (typeof target?.directoryMigration?.leadBootstrapSentAt === 'string') {
      throw fakeError('MARKER_PERSIST_FAILED', 'injected bootstrap marker persistence failure')
    }
    return value
  })

  await assert.rejects(host.startLead(targetId), error => error.code === 'MARKER_PERSIST_FAILED')
  store.mutate = originalMutate
  const failed = await host.getProject(targetId)
  assert.equal(failed.status, 'ready')
  assert.equal(failed.directoryMigration.state, 'ready')
  assert.equal(failed.directoryMigration.rollbackAvailable, true)
  assert.equal(Object.hasOwn(failed.directoryMigration, 'leadBootstrapSentAt'), false)
  assert.equal(targetLead.followups.length, 0)
})

test('keeps an activated migration safe when restoring a failed bootstrap also fails', async t => {
  const { host, ctx, store, request } = await migrationFixture(t)
  const result = await host.migrateProjectDirectory(request)
  const targetId = result.targetProjectId
  const targetLead = ctx.agents.get(result.project.lead.sessionId)
  const originalFollowup = targetLead.followup.bind(targetLead)
  targetLead.followup = () => { throw fakeError('FOLLOWUP_FAILED', 'injected bootstrap followup failure') }
  const originalMutate = store.mutate.bind(store)
  store.mutate = mutator => originalMutate(draft => {
    const target = draft.projects.find(project => project.id === targetId)
    const markerBefore = target?.directoryMigration?.leadBootstrapSentAt
    const value = mutator(draft)
    const markerAfter = target?.directoryMigration?.leadBootstrapSentAt
    if (typeof markerBefore === 'string' && markerAfter === undefined) {
      throw fakeError('ROLLBACK_PERSIST_FAILED', 'injected bootstrap rollback persistence failure')
    }
    return value
  })
  const errors = []
  ctx.logger.error = message => errors.push(message)

  await assert.rejects(host.startLead(targetId), error => error.code === 'MIGRATION_BOOTSTRAP_ROLLBACK_FAILED')
  store.mutate = originalMutate
  targetLead.followup = originalFollowup
  const failed = await host.getProject(targetId)
  assert.equal(failed.status, 'active')
  assert.equal(failed.directoryMigration.state, 'activated')
  assert.equal(failed.directoryMigration.rollbackAvailable, false)
  assert.equal(typeof failed.directoryMigration.leadBootstrapSentAt, 'string')
  assert.equal(targetLead.followups.length, 0)
  assert.ok(errors.some(message => message.includes('failed to restore migration bootstrap state')))
})

test('keeps every source project write entry read-only after supersession and skips it in auto-advance', async t => {
  const { host, ctx, store, source, sourceLead, tasks, request } = await migrationFixture(t, { withTasks: true, withMembers: true })
  const result = await host.migrateProjectDirectory(request)
  const sourceAfter = await host.getProject(source.project.id)
  const sourceTaskRevision = ctx.agentTeams.getTask(sourceLead, tasks.first.task.id).revision
  const writes = [
    () => host.updateProject({ projectId: source.project.id, name: 'Changed' }, sourceLead),
    () => host.addMember({ projectId: source.project.id, name: 'New member' }, sourceLead),
    () => host.applyTeam({ projectId: source.project.id, teamId: 'fullstack-product' }, sourceLead),
    () => host.createTask({ projectId: source.project.id, title: 'New task', acceptance: ['Verified'] }, sourceLead),
    () => host.planTasks({ projectId: source.project.id, tasks: [{ key: 'new', title: 'Planned task', acceptance: ['Verified'] }] }, sourceLead),
    () => host.updateTask({ projectId: source.project.id, taskId: tasks.first.task.id, expectedRevision: sourceTaskRevision, action: 'edit', title: 'Changed' }, sourceLead),
    () => host.dispatchTask({ projectId: source.project.id, taskId: tasks.first.task.id, expectedRevision: sourceTaskRevision }, sourceLead),
    () => host.submitTask({ projectId: source.project.id, taskId: tasks.first.task.id, expectedRevision: sourceTaskRevision, evidence: 'Evidence', criteriaIds: [] }, sourceLead),
    () => host.reviewTask({ projectId: source.project.id, taskId: tasks.first.task.id, expectedRevision: sourceTaskRevision, decision: 'approve' }, sourceLead),
    () => host.submitProjectReport({ projectId: source.project.id, outcome: 'completed', summary: 'Report', deliverables: [], risks: [] }, sourceLead),
    () => host.startLead(source.project.id),
  ]
  for (const write of writes) {
    await assert.rejects(write(), error => error.code === 'PROJECT_MIGRATION_LOCKED')
  }
  assert.deepEqual(await host.getProject(source.project.id), sourceAfter)

  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === source.project.id)
    project.status = 'active'
    project.autoAdvance = true
    return project
  })
  const followupsBefore = sourceLead.followups.length
  let dispatchCalls = 0
  const originalDispatch = host.dispatchTask.bind(host)
  host.dispatchTask = async (...args) => {
    dispatchCalls += 1
    return originalDispatch(...args)
  }
  await host.autoAdvanceTick()
  assert.equal(dispatchCalls, 0)
  assert.equal(sourceLead.followups.length, followupsBefore)
  assert.equal(result.project.id, result.targetProjectId)
})

test('blocks migration inspection and execution while an auto-advance tick is in flight', async t => {
  const { host, source, request } = await migrationFixture(t)
  let release
  let enteredResolve
  const gate = new Promise(resolve => { release = resolve })
  const entered = new Promise(resolve => { enteredResolve = resolve })
  host.autoAdvanceProject = async () => {
    enteredResolve()
    await gate
  }

  const tick = host.autoAdvanceTick()
  try {
    await entered
    const inspection = await host.inspectProjectMigration(request)
    assert.equal(inspection.source.running, true)
    assert.equal(inspection.canMigrate, false)
    assert.ok(inspection.blockers.some(blocker => blocker.code === 'PROJECT_RUNNING'))
    await assert.rejects(host.migrateProjectDirectory(request), error => error.code === 'PROJECT_RUNNING')
    assert.equal((await host.getProject(source.project.id)).status, 'active')
  } finally {
    release()
    await tick
  }
})

test('a stale auto-advance snapshot cannot follow up or mutate a superseded source', async t => {
  const { host, store, source, sourceLead } = await migrationFixture(t)
  await host.createTask({
    projectId: source.project.id,
    title: 'Missing acceptance reminder',
    acceptance: [],
  })
  const staleProject = await host.getProject(source.project.id)
  const staleState = await store.read()
  const staleTasks = await host.native.listTasks(staleProject)
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === source.project.id)
    project.status = 'paused'
    project.autoAdvance = false
    project.directoryMigration = {
      migrationId: 'stale-migration',
      state: 'superseded',
      sourceProjectId: project.id,
      targetProjectId: 'stale-target',
      rollbackAvailable: false,
    }
    return project
  })
  const followupsBefore = sourceLead.followups.length
  const originalMutate = store.mutate.bind(store)
  let mutations = 0
  store.mutate = async (...args) => {
    mutations += 1
    return originalMutate(...args)
  }

  await host.autoAdvanceProject(staleProject, sourceLead, staleTasks, staleState)
  assert.equal(mutations, 0)
  assert.equal(sourceLead.followups.length, followupsBefore)
})

test('a stale auto-advance snapshot cannot dispatch ready work from a superseded source', async t => {
  const { host, ctx, store, source, sourceLead, members, request } = await migrationFixture(t, { withMembers: true })
  registerTools(ctx, host)
  await host.createTask({
    projectId: source.project.id,
    title: 'Ready work from a stale snapshot',
    acceptance: ['Ready work is verified'],
    assigneeMemberId: members.implementer.id,
  })
  const staleProject = await host.getProject(source.project.id)
  const staleState = await store.read()
  const staleTasks = await host.native.listTasks(staleProject)
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === source.project.id)
    project.status = 'paused'
    project.autoAdvance = false
    project.directoryMigration = {
      migrationId: request.migrationId,
      state: 'superseded',
      sourceProjectId: project.id,
      targetProjectId: 'stale-target',
      rollbackAvailable: false,
    }
    return project
  })
  const followupsBefore = sourceLead.followups.length
  const toolCallsBefore = ctx.toolExecutionCalls.length
  const originalMutate = store.mutate.bind(store)
  let mutations = 0
  store.mutate = async (...args) => {
    mutations += 1
    return originalMutate(...args)
  }

  await host.autoAdvanceProject(staleProject, sourceLead, staleTasks, staleState)
  assert.equal(mutations, 0)
  assert.equal(ctx.toolExecutionCalls.length, toolCallsBefore)
  assert.equal(sourceLead.followups.length, followupsBefore)
})

test('updateProject(directory) remains available only for completely unstarted and unbound projects', async t => {
  const { host, store, source, target } = await migrationFixture(t)
  const unbound = await host.createProject({ name: 'Unbound', goal: 'Directory can be corrected', directory: source.project.directory })
  const updated = await host.updateProject({ projectId: unbound.project.id, directory: target })
  assert.equal(updated.project.directory, target)
  assert.equal(updated.project.directoryKey, canonicalPathKey(target))

  await assert.rejects(
    host.updateProject({ projectId: source.project.id, directory: target }),
    error => error.code === 'PROJECT_DIRECTORY_IMMUTABLE' && error.status === 409,
  )
  assert.equal((await host.getProject(source.project.id)).directory, source.project.directory)

  const workspaceOnly = await host.createProject({ name: 'Workspace bound', goal: 'Bound directory', directory: source.project.directory })
  await store.mutate(draft => {
    draft.projects.find(project => project.id === workspaceOnly.project.id).importSource = { kind: 'workspace', workspaceId: 'ws-bound', importedAt: '2026-01-01T00:00:00.000Z' }
    return draft
  })
  await assert.rejects(
    host.updateProject({ projectId: workspaceOnly.project.id, directory: target }),
    error => error.code === 'PROJECT_DIRECTORY_IMMUTABLE',
  )

  const memberOnly = await host.createProject({ name: 'Member bound', goal: 'Bound member session', directory: source.project.directory })
  const member = await host.addMember({ projectId: memberOnly.project.id, name: 'Bound member' })
  await store.mutate(draft => {
    const project = draft.projects.find(candidate => candidate.id === memberOnly.project.id)
    project.members.find(candidate => candidate.id === member.member.id).sessionId = 'member-session'
    return project
  })
  await assert.rejects(
    host.updateProject({ projectId: memberOnly.project.id, directory: target }),
    error => error.code === 'PROJECT_DIRECTORY_IMMUTABLE',
  )
})

function mockResponse() {
  let resolve
  const done = new Promise(resolvePromise => { resolve = resolvePromise })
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

function jsonRequest(body, headers = {}) {
  const payload = Buffer.from(JSON.stringify(body))
  const req = Readable.from([payload])
  req.method = 'POST'
  req.headers = { host: '127.0.0.1:9411', 'content-length': String(payload.length), ...headers }
  return req
}

test('HTTP migration actions enforce auth/origin, preserve blocker responses and error codes, and expose rollback warnings', async t => {
  const { host, ctx, source, request } = await migrationFixture(t, { withTasks: true, withMembers: true })
  registerHttpRoute(ctx, host)
  const handler = ctx.routes[0].handler
  const post = async (action, payload, options = {}) => {
    const peer = Object.hasOwn(options, 'peer') ? options.peer : {}
    const headers = options.headers ?? {}
    const response = mockResponse()
    await handler(jsonRequest({ action, payload }, headers), response.res, peer)
    return { status: response.state.status, body: JSON.parse(response.state.body) }
  }

  const unauthenticated = await post('inspectProjectMigration', request, { peer: undefined })
  assert.equal(unauthenticated.status, 401)
  assert.equal(unauthenticated.body.error.code, 'AUTH_REQUIRED')
  const crossOrigin = await post('inspectProjectMigration', request, { headers: { origin: 'http://evil.example' } })
  assert.equal(crossOrigin.status, 403)
  assert.equal(crossOrigin.body.error.code, 'ORIGIN_FORBIDDEN')

  const same = await post('inspectProjectMigration', { ...request, directory: source.project.directory })
  assert.equal(same.status, 200)
  assert.equal(same.body.ok, true)
  assert.equal(same.body.data.canMigrate, false)
  assert.ok(same.body.data.blockers.some(blocker => blocker.code === 'TARGET_DIRECTORY_UNCHANGED'))
  const rejected = await post('migrateProjectDirectory', { ...request, directory: source.project.directory })
  assert.equal(rejected.status, 409)
  assert.equal(rejected.body.error.code, 'TARGET_DIRECTORY_UNCHANGED')
  const missingId = await post('migrateProjectDirectory', { projectId: request.projectId, directory: request.directory })
  assert.equal(missingId.status, 400)
  assert.equal(missingId.body.error.code, 'INVALID_ARGUMENT')
  const unknown = await post('inspectProjectMigration', { ...request, projectId: 'missing-project' })
  assert.equal(unknown.status, 404)
  assert.equal(unknown.body.error.code, 'NOT_FOUND')

  ctx.agentTeams.failCreateAt = 1
  const failed = await post('migrateProjectDirectory', request)
  assert.equal(failed.body.ok, false)
  assert.ok(failed.status >= 400)
  assert.ok(failed.body.error.warnings.some(warning => warning.startsWith('Migration created Session logs that were retained: ')))

  registerTools(ctx, host)
  assert.equal(ctx.toolDefinitions.some(tool => tool.name === 'team_migrate' || tool.name.includes('migrate')), false)
})
