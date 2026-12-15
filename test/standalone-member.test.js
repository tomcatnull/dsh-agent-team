import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { completeMemberAgent, FakeContext, settle } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  const created = await host.createProject({ name: 'Standalone members', goal: 'Isolate member sessions', directory: process.cwd() })
  const started = await host.startLead(created.project.id)
  const added = await host.addMember({ projectId: created.project.id, name: 'Worker', role: 'member', persona: '成员人格仅进入独立会话。' })
  return { ctx, store, host, project: started.project, lead: ctx.agents.get(started.lead.sessionId), member: added.member }
}

async function finish(ctx, host, dispatched, acceptance, evidence = 'Verified') {
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({
    criteriaIds: acceptance.map(item => item.id),
    evidence,
  }))
  await settle()
  await host.store.idle()
}

test('creates an attached standalone member session and returns only compact identifiers', async t => {
  const { ctx, host, project, member } = await setup(t)
  const created = await host.createTask({
    projectId: project.id,
    title: 'Standalone work',
    acceptance: ['Standalone result verified'],
    assigneeMemberId: member.id,
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  const options = ctx.agentCalls.create.at(-1)
  assert.deepEqual(options.meta, { cwd: project.directory })
  assert.equal(Object.hasOwn(options.meta, 'parentSession'), false)
  assert.equal(options.sessionId, dispatched.sessionId)
  assert.equal(dispatched.childId, dispatched.sessionId)
  assert.equal(ctx.agents.get(dispatched.sessionId).session.header.parentSession, undefined)
  assert.notEqual(ctx.agents.get(dispatched.sessionId).session.header.origin, 'subagent')
  assert.notEqual(dispatched.teamOwnerSessionId, dispatched.sessionId)
  const proxy = ctx.agents.get(dispatched.teamOwnerSessionId)
  assert.equal(proxy.session.header.parentSession, project.lead.sessionId)
  assert.equal(proxy.session.header.origin, 'subagent')
  assert.equal(ctx.subagents.rootOf(proxy), ctx.agents.get(project.lead.sessionId))
  assert.equal(ctx.subagents.rootOf(ctx.agents.get(dispatched.sessionId)), ctx.agents.get(dispatched.sessionId))
  assert.equal(dispatched.task.assigneeSessionId, dispatched.teamOwnerSessionId)
  assert.equal(ctx.subagents.activations.at(-1).activation.disposed, false)
  assert.doesNotMatch(ctx.subagents.activations.at(-1).spec.prompt[0].text, /成员人格仅进入独立会话/)
  await assert.rejects(ctx.agentTeams.updateTask(ctx.agents.get(project.lead.sessionId), {
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    action: 'reassign',
    owner: dispatched.sessionId,
  }), error => error.code === 'TEAM_TASK_INVALID_OWNER')
  const workspace = ctx.get('workspaceRegistry').get(project.importSource.workspaceId)
  assert.ok(workspace.sessionIds.includes(dispatched.sessionId))
  assert.equal(dispatched.output, undefined)
  assert.equal(dispatched.persona, undefined)
  assert.doesNotMatch(JSON.stringify(dispatched), /成员人格仅进入独立会话/)
  await finish(ctx, host, dispatched, created.task.acceptance)
  const task = (await host.listState()).tasks.find(row => row.id === created.task.id)
  assert.equal(task.reviewStatus, 'pending')
  assert.equal(task.evidence.at(-1).value, 'Verified')
})

test('reuses one standalone session per member and isolates different members', async t => {
  const { ctx, host, project, member } = await setup(t)
  const second = await host.addMember({ projectId: project.id, name: 'Second worker', role: 'member' })
  const firstTask = await host.createTask({ projectId: project.id, title: 'First', acceptance: ['First done'], assigneeMemberId: member.id })
  const first = await host.dispatchTask({ projectId: project.id, taskId: firstTask.task.id, expectedRevision: firstTask.task.revision })
  await finish(ctx, host, first, firstTask.task.acceptance)
  const secondTask = await host.createTask({ projectId: project.id, title: 'Second', acceptance: ['Second done'], assigneeMemberId: member.id })
  const reused = await host.dispatchTask({ projectId: project.id, taskId: secondTask.task.id, expectedRevision: secondTask.task.revision })
  assert.equal(reused.sessionId, first.sessionId)
  assert.equal(reused.teamOwnerSessionId, first.teamOwnerSessionId)
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(ctx.subagents.activations.length, 1)
  const otherTask = await host.createTask({ projectId: project.id, title: 'Other', acceptance: ['Other done'], assigneeMemberId: second.member.id })
  const other = await host.dispatchTask({ projectId: project.id, taskId: otherTask.task.id, expectedRevision: otherTask.task.revision })
  assert.notEqual(other.sessionId, first.sessionId)
  assert.notEqual(other.teamOwnerSessionId, first.teamOwnerSessionId)
  assert.equal(ctx.agentCalls.create.length, 2)
  assert.equal(ctx.subagents.activations.length, 2)
})

test('replaces a legacy subagent reference with a fresh standalone session', async t => {
  const { ctx, host, project, lead, member } = await setup(t)
  const legacy = ctx.subagents.createChild(lead)
  await host.store.mutate(draft => {
    draft.projects.find(row => row.id === project.id).members.find(row => row.id === member.id).sessionId = legacy.id
  })
  const created = await host.createTask({ projectId: project.id, title: 'Replace legacy', acceptance: ['Replaced'], assigneeMemberId: member.id })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  assert.notEqual(dispatched.sessionId, legacy.id)
  assert.equal(dispatched.teamOwnerSessionId, legacy.id)
  assert.equal(ctx.agents.get(legacy.id), legacy)
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.equal(ctx.subagents.activations.length, 0)
  assert.equal(ctx.agents.get(dispatched.sessionId).session.header.parentSession, undefined)
})

test('resumes a cold standalone session but replaces an archived one', async t => {
  const { ctx, host, project, member } = await setup(t)
  const coldId = 'cold-standalone-member'
  ctx.sessions.set(coldId, { id: coldId, header: { id: coldId, cwd: project.directory }, projection: { enabled: false, tasks: [] } })
  await host.store.mutate(draft => {
    draft.projects.find(row => row.id === project.id).members.find(row => row.id === member.id).sessionId = coldId
  })
  const created = await host.createTask({ projectId: project.id, title: 'Resume cold', acceptance: ['Resumed'], assigneeMemberId: member.id })
  const resumed = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  assert.equal(resumed.sessionId, coldId)
  assert.equal(ctx.agentCalls.resume.at(-1).resumeSessionId, coldId)
  await finish(ctx, host, resumed, created.task.acceptance)

  ctx.disposeAgent(ctx.agents.get(coldId))
  ctx.get('workspaceRegistry').archivedSessionIds.push(coldId)
  const next = await host.createTask({ projectId: project.id, title: 'Replace archived', acceptance: ['Fresh'], assigneeMemberId: member.id })
  const fresh = await host.dispatchTask({ projectId: project.id, taskId: next.task.id, expectedRevision: next.task.revision })
  assert.notEqual(fresh.sessionId, coldId)
  assert.equal(fresh.teamOwnerSessionId, resumed.teamOwnerSessionId)
  assert.equal(ctx.agentCalls.resume.length, 1)
})

test('manual return immediately schedules rework in the standalone work session', async t => {
  const { ctx, host, project, lead } = await setup(t)
  const created = await host.createTask({
    projectId: project.id,
    title: 'Manual return',
    acceptance: ['Revised result verified'],
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  await finish(ctx, host, dispatched, created.task.acceptance, 'Initial delivery')
  lead.status = 'running'
  const returned = await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    decision: 'return',
    feedback: '请立即补充验证。',
  })
  assert.equal(returned.task.reviewStatus, 'changes_requested')
  const work = ctx.agents.get(dispatched.sessionId)
  assert.equal(work.followups.length, 2)
  assert.match(work.followups.at(-1).content[0].text, /请立即补充验证。/)
  assert.equal(lead.followups.length, 1)
  completeMemberAgent(work, JSON.stringify({
    criteriaIds: created.task.acceptance.map(item => item.id),
    evidence: 'Revised and verified',
  }))
  await settle()
  await host.store.idle()
  assert.equal((await host.listState()).tasks.find(task => task.id === created.task.id).reviewStatus, 'pending')
})

test('rejects intermediate JSON when the final assistant message is invalid', async t => {
  const { ctx, host, project } = await setup(t)
  const created = await host.createTask({
    projectId: project.id,
    title: 'Final message only',
    acceptance: ['Final JSON verified'],
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), 'Final response without delivery JSON', {
    priorTexts: [JSON.stringify({ criteriaIds: created.task.acceptance.map(item => item.id), evidence: 'Intermediate only' })],
  })
  await settle()
  await host.store.idle()
  const state = await host.listState()
  const task = state.tasks.find(row => row.id === created.task.id)
  assert.equal(task.status, 'blocked')
  assert.equal(task.reviewStatus, 'blocked')
  assert.match(task.feedback, /final assistant message.*intermediate messages are not accepted/)
  assert.equal(task.assigneeSessionId, null)
})
