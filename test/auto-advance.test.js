import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { taskMetaKey } from '../lib/task-view.js'
import { registerTools } from '../lib/tools.js'
import { completeMemberAgent, FakeContext, settle } from './helpers/fake-runtime.js'

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn', ...(options.hostConfig ?? {}) })
  registerTools(ctx, host)
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function startedProject(host, name = 'Auto advance') {
  const created = await host.createProject({
    name,
    goal: 'Deliver a verified result',
    directory: process.cwd(),
  })
  const started = await host.startLead(created.project.id)
  const leadAgent = host.ctx.agents.get(started.lead.sessionId)
  await host.addMember({ projectId: created.project.id, name: 'Auto member', role: 'member', skills: ['development'] })
  return { project: await host.getProject(created.project.id), lead: started.lead, leadAgent }
}

async function createReadyTask(host, projectId, extra = {}) {
  return host.createTask({
    projectId,
    title: 'Ready work',
    description: 'Complete and verify the ready work',
    acceptance: ['Ready work is verified'],
    ...extra,
  })
}

async function dispatchAndSubmit(host, ctx, projectId, extra = {}) {
  const created = await createReadyTask(host, projectId, extra)
  const dispatched = await host.dispatchTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
  })
  const owner = ctx.agents.get(dispatched.childId)
  completeMemberAgent(owner, JSON.stringify({
    criteriaIds: created.task.acceptance.map(item => item.id),
    evidence: 'Implemented and verified',
  }))
  await settle()
  await host.store.idle()
  const submitted = (await host.listState()).tasks.find(task => task.id === created.task.id)
  assert.ok(submitted, `auto submission missing for ${created.task.id}: ${JSON.stringify((await host.listState()).tasks)}`)
  return { created, dispatched, owner, teamOwner: ctx.agents.get(dispatched.teamOwnerSessionId), submitted: { task: submitted } }
}

function followupText(agent) {
  return agent.followups.at(-1).content[0].text
}

test('opts into autoAdvance when the lead starts and preserves an explicit disabled setting', async t => {
  const { store, host } = await setup(t)
  const created = await host.createProject({
    name: 'Default on',
    goal: 'Verify the default',
    directory: process.cwd(),
  })
  assert.equal(created.project.autoAdvance, false)
  assert.equal((await store.read()).projects[0].autoAdvance, undefined)

  const imported = await host.importProjects({
    items: [{ source: 'local', directory: fileURLToPath(new URL('../../', import.meta.url)), name: 'Imported default' }],
  })
  assert.equal(imported.results[0].project.autoAdvance, false)

  await store.mutate(draft => {
    delete draft.projects.find(project => project.id === created.project.id).autoAdvance
  })
  assert.equal((await host.getProject(created.project.id)).autoAdvance, false)
  const started = await host.startLead(created.project.id)
  assert.equal(started.project.autoAdvance, true)
  assert.equal((await store.read()).projects.find(project => project.id === created.project.id).autoAdvance, true)

  const explicitlyDisabled = await host.createProject({
    name: 'Explicitly disabled',
    goal: 'Keep automatic advancement off',
    directory: process.cwd(),
  })
  await host.updateProject({ projectId: explicitlyDisabled.project.id, autoAdvance: false })
  const disabledStart = await host.startLead(explicitlyDisabled.project.id)
  assert.equal(disabledStart.project.autoAdvance, false)
  assert.equal((await store.read()).projects.find(project => project.id === explicitlyDisabled.project.id).autoAdvance, false)

  const disabled = await host.updateProject({ projectId: created.project.id, autoAdvance: false })
  assert.equal(disabled.project.autoAdvance, false)
  assert.equal((await store.read()).projects.find(project => project.id === created.project.id).autoAdvance, false)
  const enabled = await host.updateProject({ projectId: created.project.id, autoAdvance: true })
  assert.equal(enabled.project.autoAdvance, true)
  await assert.rejects(
    host.updateProject({ projectId: created.project.id, autoAdvance: 'false' }),
    error => error.code === 'INVALID_ARGUMENT',
  )
})

test('automatically dispatches a ready task through the existing dispatch path', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  const created = await createReadyTask(host, project.id)

  await host.autoAdvanceTick()

  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(ctx.toolExecutionCalls.length, 1)
  const toolCall = ctx.toolExecutionCalls[0]
  assert.equal(toolCall.agent, leadAgent)
  assert.ok(toolCall.signal instanceof AbortSignal)
  assert.equal(toolCall.calls[0].type, 'tool-call')
  assert.equal(toolCall.calls[0].name, 'team_dispatch_task')
  assert.deepEqual(JSON.parse(toolCall.calls[0].arguments), {
    project_id: project.id,
    task_id: created.task.id,
    expected_revision: created.task.revision,
    assignee_member_id: project.members.find(member => member.role === 'member').id,
  })
  const activation = ctx.agents.get(ctx.agentCalls.create[0].sessionId)
  assert.match(activation.followups[0].content[0].text, /Ready work/)
  const nativeTask = ctx.agentTeams.listTasks(leadAgent).find(task => task.id === created.task.id)
  assert.equal(nativeTask.status, 'in_progress')
  assert.equal(nativeTask.ownerId, ctx.subagents.activations.at(-1).activation.childId)
  assert.equal(leadAgent.followups.length, 1)
})

test('pauses for missing acceptance, reminds once, and resumes after team_update_task backfill', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host, 'Missing acceptance')
  const created = await createReadyTask(host, project.id, {
    title: 'Task without criteria',
    acceptance: [],
  })

  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(ctx.toolExecutionCalls.length, 0)
  assert.equal(leadAgent.followups.length, 2)
  const reminder = followupText(leadAgent)
  assert.match(reminder, /缺少验收标准/)
  assert.match(reminder, /team_update_task/)
  assert.ok(reminder.includes(created.task.id))
  assert.ok(reminder.includes('Task without criteria'))

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  assert.equal(ctx.agentCalls.create.length, 0)

  const updateTool = ctx.toolDefinitions.find(tool => tool.name === 'team_update_task')
  const updated = await updateTool.execute({
    project_id: project.id,
    task_id: created.task.id,
    expected_revision: created.task.revision,
    action: 'edit',
    acceptance: ['Task without criteria is verified'],
  }, { agent: leadAgent })
  assert.equal(updated.task.acceptance.length, 1)
  assert.equal(updated.task.acceptance[0].text, 'Task without criteria is verified')

  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(leadAgent.followups.length, 2)
})

test('requires missing acceptance to be backfilled and resubmitted before the completion summary', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host, 'Completed backfill')
  const { created, submitted, teamOwner } = await dispatchAndSubmit(host, ctx, project.id, {
    title: 'Completed without criteria',
    acceptance: [],
  })
  await assert.rejects(
    host.reviewTask({
      projectId: project.id,
      taskId: created.task.id,
      expectedRevision: submitted.task.revision,
      decision: 'approve',
    }, leadAgent),
    error => error.status === 409 && error.code === 'ACCEPTANCE_INCOMPLETE',
  )
  assert.equal(ctx.agentTeams.getTask(leadAgent, created.task.id).status, 'in_progress')

  const returned = await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    decision: 'return',
    feedback: '请补齐验收标准后重新提交审核。',
  }, leadAgent)

  const updateTool = ctx.toolDefinitions.find(tool => tool.name === 'team_update_task')
  const updated = await updateTool.execute({
    project_id: project.id,
    task_id: created.task.id,
    expected_revision: returned.task.revision,
    action: 'edit',
    acceptance: ['Completed result is verified'],
  }, { agent: leadAgent })
  assert.equal(updated.task.status, 'in_progress')
  assert.equal(updated.task.acceptance[0].text, 'Completed result is verified')

  const resubmitted = await host.submitTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: updated.task.revision,
    evidence: 'Completed result is verified',
    criteriaIds: updated.task.acceptance.map(item => item.id),
  }, teamOwner)
  assert.equal(resubmitted.task.status, 'review')
  const approved = await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: resubmitted.task.revision,
    decision: 'approve',
  }, leadAgent)
  assert.equal(approved.task.status, 'done')

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  assert.match(followupText(leadAgent), /全部完成/)
})

test('does not announce completion for historically native-completed tasks with invalid review metadata', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host, 'Historical completion')
  const created = await createReadyTask(host, project.id, { title: 'Historical native completion' })
  const nativeClaim = await ctx.agentTeams.updateTask(leadAgent, {
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    action: 'claim',
  })
  await ctx.agentTeams.updateTask(leadAgent, {
    taskId: created.task.id,
    expectedRevision: nativeClaim.revision,
    action: 'complete',
  })
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(project.id, created.task.id)]
    meta.reviewStatus = 'approved'
    meta.acceptance = []
    return meta
  })

  await host.autoAdvanceTick()
  assert.match(followupText(leadAgent), /reopen/)
  assert.match(followupText(leadAgent), /重新提交并审核/)
  assert.doesNotMatch(followupText(leadAgent), /全部完成/)

  const updateTool = ctx.toolDefinitions.find(tool => tool.name === 'team_update_task')
  const backfilled = await updateTool.execute({
    project_id: project.id,
    task_id: created.task.id,
    expected_revision: ctx.agentTeams.getTask(leadAgent, created.task.id).revision,
    action: 'edit',
    acceptance: ['Historical result is verified'],
  }, { agent: leadAgent })
  assert.equal(backfilled.task.status, 'blocked')
  assert.notEqual(backfilled.task.status, 'done')

  await host.autoAdvanceTick()

  assert.equal(ctx.agentTeams.getTask(leadAgent, created.task.id).status, 'completed')
  assert.equal((await host.listState()).tasks.find(task => task.id === created.task.id).status, 'blocked')
  const followupsBeforeRecovery = leadAgent.followups.slice(1).map(followup => followup.content[0].text).join('\n')
  assert.doesNotMatch(followupsBeforeRecovery, /全部完成/)
  assert.doesNotMatch(followupsBeforeRecovery, /team_submit_project_report/)

  const reopened = await host.updateTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: backfilled.task.revision,
    action: 'reopen',
  }, leadAgent)
  assert.equal(reopened.task.status, 'ready')
  assert.equal(reopened.task.reviewStatus, 'none')
  const claimed = await host.updateTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: reopened.task.revision,
    action: 'claim',
  }, leadAgent)
  const submitted = await host.submitTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Historical result was rechecked',
    criteriaIds: claimed.task.acceptance.map(item => item.id),
  }, leadAgent)
  const approved = await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    decision: 'approve',
  }, leadAgent)
  assert.equal(approved.task.status, 'done')

  await host.autoAdvanceTick()
  assert.match(followupText(leadAgent), /全部完成/)
  assert.match(followupText(leadAgent), /team_submit_project_report/)
})

test('does not silently enable a legacy live project without autoAdvance', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await startedProject(host, 'Legacy enabled')
  await store.mutate(draft => {
    delete draft.projects.find(candidate => candidate.id === project.id).autoAdvance
  })
  await createReadyTask(host, project.id)

  await host.autoAdvanceTick()

  assert.equal(ctx.agentCalls.create.length, 0)
})

test('treats tool execution errors as dispatch failures without bypassing the tool pipeline', async t => {
  const { ctx, host } = await setup(t)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const { project } = await startedProject(host)
  await createReadyTask(host, project.id)
  let executions = 0
  ctx.tools.execute = async input => {
    executions += 1
    ctx.toolExecutionCalls.push(input)
    return {
      results: [{
        isError: true,
        error: { message: 'denied by tool guard', info: { name: 'ToolError', code: 'TOOL_GUARD_DENIED' } },
        content: [],
      }],
      additionalContexts: [],
      concluded: false,
    }
  }

  await host.autoAdvanceTick()
  await host.autoAdvanceTick()
  assert.equal(executions, 1)
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(warnings.filter(message => message.includes('denied by tool guard')).length, 1)
})

test('prefers the stored assignee and skips busy members while falling back to the first idle non-lead', async t => {
  const { ctx, host } = await setup(t)
  const { project } = await startedProject(host)
  const firstMember = project.members.find(member => member.role === 'member')
  const added = await host.addMember({ projectId: project.id, name: 'Second executor', role: 'member' })

  const assigned = await createReadyTask(host, project.id, { assigneeMemberId: added.member.id })
  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal((await host.getProject(project.id)).members.find(member => member.id === added.member.id).runtime.currentTaskId, assigned.task.id)

  const busyTask = await createReadyTask(host, project.id, {
    title: 'Wait for busy member',
    assigneeMemberId: added.member.id,
  })
  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(ctx.agentTeams.listTasks(ctx.agents.get(project.lead.sessionId)).find(task => task.id === busyTask.task.id).status, 'pending')

  const fallback = await createReadyTask(host, project.id, { title: 'Use first idle member' })
  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 2)
  assert.equal((await host.getProject(project.id)).members.find(member => member.id === firstMember.id).runtime.currentTaskId, fallback.task.id)
  const state = await host.listState()
  assert.equal(state.tasks.find(task => task.id === fallback.task.id).assigneeMemberId, firstMember.id)
  assert.equal(state.tasks.find(task => task.id === assigned.task.id).assigneeMemberId, added.member.id)
})

test('does not dispatch or remind while the lead is running', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  await createReadyTask(host, project.id)
  leadAgent.status = 'running'

  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(leadAgent.followups.length, 1)

  leadAgent.status = 'idle'
  const { submitted } = await dispatchAndSubmit(host, ctx, project.id, { title: 'Review without interruption' })
  leadAgent.status = 'running'
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 1)

  leadAgent.status = 'idle'
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  assert.match(followupText(leadAgent), /team_review_task/)
  assert.match(followupText(leadAgent), new RegExp(submitted.task.id))
})

test('deduplicates review reminders by task revision and metadata updatedAt', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  const { submitted } = await dispatchAndSubmit(host, ctx, project.id)

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  assert.match(followupText(leadAgent), /team_review_task/)
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)

  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(project.id, submitted.task.id)]
    meta.updatedAt = '2026-12-14T00:00:01.000Z'
  })
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 3)

  await ctx.agentTeams.updateTask(leadAgent, {
    taskId: submitted.task.id,
    expectedRevision: submitted.task.revision,
    action: 'edit',
    subject: 'Reviewed title',
  })
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 4)
})

test('follows up the original idle owner for changes-requested work and deduplicates by updatedAt', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  const { created, owner, submitted } = await dispatchAndSubmit(host, ctx, project.id)
  await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    decision: 'return',
    feedback: '请补充回归测试证据。',
  })

  await host.autoAdvanceTick()
  assert.equal(owner.followups.length, 2)
  assert.equal(leadAgent.followups.length, 1)
  assert.match(followupText(owner), /请补充回归测试证据。/)
  assert.match(followupText(owner), /"criteriaIds"/)
  assert.match(followupText(owner), /Do not call team_submit_task/)
  assert.match(followupText(owner), new RegExp(created.task.id))
  await host.autoAdvanceTick()
  assert.equal(owner.followups.length, 2)

  completeMemberAgent(owner, JSON.stringify({
    criteriaIds: created.task.acceptance.map(item => item.id),
    evidence: 'Revised and verified',
  }))
  await settle()
  await host.store.idle()

  owner.status = 'running'
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(project.id, created.task.id)]
    meta.reviewStatus = 'changes_requested'
    meta.updatedAt = '2026-12-14T00:00:02.000Z'
  })
  await host.autoAdvanceTick()
  assert.equal(owner.followups.length, 2)

  owner.status = 'idle'
  await host.autoAdvanceTick()
  assert.equal(owner.followups.length, 3)

  ctx.disposeAgent(owner)
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(project.id, created.task.id)]
    meta.reviewStatus = 'changes_requested'
    meta.updatedAt = '2026-12-14T00:00:03.000Z'
  })
  await host.autoAdvanceTick()
  assert.equal(owner.followups.length, 3)
})

test('requests one delivery report per completed task collection and stops after submission', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  const first = await dispatchAndSubmit(host, ctx, project.id, { title: 'First deliverable' })
  await host.reviewTask({
    projectId: project.id,
    taskId: first.created.task.id,
    expectedRevision: first.submitted.task.revision,
    decision: 'approve',
  })

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  assert.match(followupText(leadAgent), /全部完成/)
  assert.match(followupText(leadAgent), /team_submit_project_report/)
  assert.match(followupText(leadAgent), /中文交付报告/)
  assert.match(followupText(leadAgent), /是否满足项目目标/)
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)

  const second = await createReadyTask(host, project.id, { title: 'Second deliverable' })
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  const secondTask = (await host.listState()).tasks.find(task => task.id === second.task.id)
  const secondOwner = ctx.agents.get(secondTask.assigneeSessionId)
  const secondSubmitted = await host.submitTask({
    projectId: project.id,
    taskId: second.task.id,
    expectedRevision: secondTask.revision,
    evidence: 'Second deliverable verified',
    criteriaIds: secondTask.acceptance.map(item => item.id),
  }, secondOwner)
  await host.reviewTask({
    projectId: project.id,
    taskId: second.task.id,
    expectedRevision: secondSubmitted.task.revision,
    decision: 'approve',
  })

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 3)
  assert.match(followupText(leadAgent), /2 个原生任务已全部完成/)
  assert.match(followupText(leadAgent), /team_submit_project_report/)
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 3)

  const submitted = await host.submitProjectReport({
    projectId: project.id,
    outcome: 'completed',
    summary: '两项交付均已完成并满足项目目标。',
    deliverables: ['First deliverable', 'Second deliverable'],
    risks: [],
  }, leadAgent)
  assert.equal(submitted.project.status, 'completed')
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 3)
})

test('keeps native-completed pending-review tasks out of completion reminders until approval', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host, 'Pending native completion')
  const { created, submitted } = await dispatchAndSubmit(host, ctx, project.id)
  const nativeCompleted = await ctx.agentTeams.updateTask(leadAgent, {
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    action: 'complete',
  })
  assert.equal(nativeCompleted.status, 'completed')
  assert.equal((await host.listState()).tasks.find(task => task.id === created.task.id).status, 'review')

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  const reviewReminder = followupText(leadAgent)
  assert.match(reviewReminder, /team_review_task/)
  assert.match(reviewReminder, /任务尚未完成/)
  assert.match(reviewReminder, /审核通过前不要提交 outcome=completed/)
  assert.doesNotMatch(reviewReminder, /全部完成/)
  assert.doesNotMatch(reviewReminder, /team_submit_project_report/)

  const approved = await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: nativeCompleted.revision,
    decision: 'approve',
  }, leadAgent)
  assert.equal(approved.task.status, 'done')
  assert.equal(approved.task.reviewStatus, 'approved')

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 3)
  assert.match(followupText(leadAgent), /全部完成/)
  assert.match(followupText(leadAgent), /team_submit_project_report/)
})

test('does not repeat the report reminder when an active project already has a report', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host, 'Existing report')
  const first = await dispatchAndSubmit(host, ctx, project.id)
  await host.reviewTask({
    projectId: project.id,
    taskId: first.created.task.id,
    expectedRevision: first.submitted.task.revision,
    decision: 'approve',
  })

  await host.submitProjectReport({
    projectId: project.id,
    outcome: 'needs_changes',
    summary: '任务已完成，但项目目标仍需补充验证。',
    deliverables: ['当前实现'],
    risks: ['需要补充回归验证'],
  }, leadAgent)
  assert.equal((await host.getProject(project.id)).status, 'active')

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 1)
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 1)
})

test('does not advance a project with autoAdvance disabled', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  await host.updateProject({ projectId: project.id, autoAdvance: false })
  await createReadyTask(host, project.id)

  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 0)

  await dispatchAndSubmit(host, ctx, project.id, { title: 'Manual review only' })
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 1)
})

test('ignores paused projects and projects without a live lead', async t => {
  const { ctx, host } = await setup(t)
  const paused = await startedProject(host, 'Paused')
  await host.updateProject({ projectId: paused.project.id, status: 'paused' })
  await createReadyTask(host, paused.project.id)

  const offline = await startedProject(host, 'Offline lead')
  await createReadyTask(host, offline.project.id)
  ctx.disposeAgent(offline.leadAgent)

  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(paused.leadAgent.followups.length, 1)
  assert.equal(offline.leadAgent.followups.length, 1)
})

test('warns once for a failed dispatch at the same native revision', async t => {
  const { ctx, store, host } = await setup(t)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const { project, leadAgent } = await startedProject(host)
  const created = await createReadyTask(host, project.id)
  await store.mutate(draft => {
    draft.taskMeta[taskMetaKey(project.id, created.task.id)].assigneeMemberId = 'missing-member'
  })

  await host.autoAdvanceTick()
  assert.equal(warnings.filter(message => message.includes('auto-advance dispatch failed')).length, 1)
  await host.autoAdvanceTick()
  assert.equal(warnings.filter(message => message.includes('auto-advance dispatch failed')).length, 1)
  assert.equal(ctx.agentCalls.create.length, 0)

  await ctx.agentTeams.updateTask(leadAgent, {
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    action: 'edit',
    subject: 'New revision',
  })
  await host.autoAdvanceTick()
  assert.equal(warnings.filter(message => message.includes('auto-advance dispatch failed')).length, 2)
})

test('pauses the whole project and reminds once when any task is blocked', async t => {
  const { ctx, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  const review = await dispatchAndSubmit(host, ctx, project.id, { title: 'Waiting for review' })
  const created = await createReadyTask(host, project.id)
  await host.updateTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    status: 'blocked',
  })
  await createReadyTask(host, project.id, { title: 'Must remain pending' })

  await host.autoAdvanceTick()
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(leadAgent.followups.length, 2)
  assert.match(followupText(leadAgent), /阻塞任务/)
  assert.match(followupText(leadAgent), /项目自动推进已暂停/)
  assert.match(followupText(leadAgent), /不要自动改状态或绕过门禁/)
  assert.doesNotMatch(followupText(leadAgent), /team_review_task/)
  assert.equal(review.owner.followups.length, 1)
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  const nativeTask = ctx.agentTeams.listTasks(leadAgent).find(task => task.id === created.task.id)
  assert.equal(nativeTask.status, 'pending')
  assert.equal(ctx.agentTeams.listTasks(leadAgent).filter(task => task.status === 'pending').length, 2)
})

test('persists autoAdvance=false after three automatic review cycles for one task', async t => {
  const { ctx, store, host } = await setup(t)
  const { project, leadAgent } = await startedProject(host)
  const first = await dispatchAndSubmit(host, ctx, project.id, { title: 'Review loop' })
  let current = first.submitted

  for (let cycle = 1; cycle <= 3; cycle += 1) {
    await host.autoAdvanceTick()
    assert.match(followupText(leadAgent), /team_review_task/)
    const meta = (await store.read()).taskMeta[taskMetaKey(project.id, first.created.task.id)]
    assert.equal(meta.autoAdvanceReviewCycles, cycle)
    if (cycle < 3) {
      await host.reviewTask({
        projectId: project.id,
        taskId: first.created.task.id,
        expectedRevision: current.task.revision,
        decision: 'return',
        feedback: `第 ${cycle} 次退回`,
      })
      await host.autoAdvanceTick()
      current = await host.submitTask({
        projectId: project.id,
        taskId: first.created.task.id,
        expectedRevision: current.task.revision,
        evidence: `第 ${cycle + 1} 次提交`,
        criteriaIds: current.task.acceptance.map(item => item.id),
      }, first.teamOwner)
      await store.mutate(draft => {
        const meta = draft.taskMeta[taskMetaKey(project.id, first.created.task.id)]
        meta.updatedAt = `2026-12-14T00:00:0${cycle + 1}.000Z`
      })
    }
  }

  await host.reviewTask({
    projectId: project.id,
    taskId: first.created.task.id,
    expectedRevision: current.task.revision,
    decision: 'return',
    feedback: '需要第四次审核',
  })
  current = await host.submitTask({
    projectId: project.id,
    taskId: first.created.task.id,
    expectedRevision: current.task.revision,
    evidence: '第四次提交',
    criteriaIds: current.task.acceptance.map(item => item.id),
  }, first.teamOwner)
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(project.id, first.created.task.id)]
    meta.updatedAt = '2026-12-14T00:00:04.000Z'
  })
  const followupsBeforeLimit = leadAgent.followups.length
  await host.autoAdvanceTick()

  assert.equal((await store.read()).projects.find(candidate => candidate.id === project.id).autoAdvance, false)
  assert.equal((await store.read()).taskMeta[taskMetaKey(project.id, first.created.task.id)].autoAdvanceReviewCycles, 3)
  assert.equal(leadAgent.followups.length, followupsBeforeLimit + 1)
  assert.match(followupText(leadAgent), /自动审核循环上限 3 次/)
  assert.match(followupText(leadAgent), /autoAdvance 已持久化关闭/)
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, followupsBeforeLimit + 1)
})

test('limits empty-project planning reminders to one per 30 seconds and three total', async t => {
  const { host } = await setup(t)
  const { leadAgent } = await startedProject(host, 'Planning reminder')
  let now = 1_000_000
  host.autoAdvanceClock = () => now

  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 1)
  now += 29_999
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 1)
  now += 1
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 2)
  assert.match(followupText(leadAgent), /team_plan_tasks/)
  now += 30_000
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 3)
  now += 30_000
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 4)
  now += 30_000
  await host.autoAdvanceTick()
  assert.equal(leadAgent.followups.length, 4)
})

test('serializes overlapping auto-advance ticks', async t => {
  const { host } = await setup(t)
  await startedProject(host, 'Serial tick')
  const originalListTasks = host.native.listTasks.bind(host.native)
  let calls = 0
  let release
  let markEntered
  const gate = new Promise(resolve => { release = resolve })
  const entered = new Promise(resolve => { markEntered = resolve })
  host.native.listTasks = async project => {
    calls += 1
    markEntered()
    await gate
    return originalListTasks(project)
  }

  const first = host.autoAdvanceTick()
  await entered
  const second = host.autoAdvanceTick()
  await second
  assert.equal(calls, 1)
  release()
  await first
  assert.equal(calls, 1)
  await settle()
})

test('starts one auto-advance timer and clears it on disposal', async t => {
  const { host } = await setup(t)
  host.startAutoAdvance(1000)
  const timer = host.autoAdvanceTimer
  assert.ok(timer)
  host.startAutoAdvance(2000)
  assert.equal(host.autoAdvanceTimer, timer)
  await host.dispose()
  assert.equal(host.autoAdvanceTimer, null)
})
