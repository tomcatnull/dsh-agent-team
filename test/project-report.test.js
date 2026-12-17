import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'
import { FakeContext } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  registerTools(ctx, host)
  t.after(() => host.dispose())
  const lead = ctx.createRoot()
  const created = await host.createProject({
    name: 'Project report',
    goal: 'Deliver a verified Chinese report',
    directory: process.cwd(),
  }, lead)
  await host.startLead(created.project.id)
  return { ctx, store, host, lead, projectId: created.project.id }
}

async function createPendingTask(host, projectId, lead, title = 'Report task') {
  return host.createTask({
    projectId,
    title,
    acceptance: [`${title} is completed`],
  }, lead)
}

async function submitAndApprove(host, projectId, task, lead) {
  const submitted = await host.submitTask({
    projectId,
    taskId: task.id,
    expectedRevision: task.revision,
    evidence: 'Task delivery verified',
    criteriaIds: task.acceptance.map(item => item.id),
  }, lead)
  return host.reviewTask({
    projectId,
    taskId: task.id,
    expectedRevision: submitted.task.revision,
    decision: 'approve',
  }, lead)
}

async function claimAndComplete(host, projectId, task, lead) {
  const claimed = await host.updateTask({
    projectId,
    taskId: task.id,
    expectedRevision: task.revision,
    action: 'claim',
  }, lead)
  return submitAndApprove(host, projectId, claimed.task, lead)
}

test('persists a completed lead report and completes the project', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const task = await createPendingTask(host, projectId, lead)
  await claimAndComplete(host, projectId, task.task, lead)
  const result = await host.submitProjectReport({
    projectId,
    outcome: 'completed',
    summary: '  已完成接口与测试，满足项目目标。  ',
    deliverables: [' 交付报告接口 ', ' 全量测试通过 '],
    risks: [],
  }, lead)

  assert.equal(result.project.status, 'completed')
  assert.deepEqual(result.project.report, {
    outcome: 'completed',
    summary: '已完成接口与测试，满足项目目标。',
    deliverables: ['交付报告接口', '全量测试通过'],
    risks: [],
    updatedAt: result.project.report.updatedAt,
  })
  assert.equal(Number.isNaN(Date.parse(result.project.report.updatedAt)), false)
  assert.equal(result.project.updatedAt, result.project.report.updatedAt)

  const stored = await store.read()
  const persisted = stored.projects.find(project => project.id === projectId)
  assert.equal(persisted.status, 'completed')
  assert.deepEqual(persisted.report, result.project.report)

  const reloaded = await MetadataStore.open(ctx)
  t.after(() => reloaded.close())
  const reopened = (await reloaded.read()).projects.find(project => project.id === projectId)
  assert.equal(reopened.status, 'completed')
  assert.deepEqual(reopened.report, result.project.report)
})

test('keeps the project active for needs_changes and blocked reports', async t => {
  for (const outcome of ['needs_changes', 'blocked']) {
    const { host, lead, projectId } = await setup(t)
    await createPendingTask(host, projectId, lead, 'Pending work')
    const result = await host.submitProjectReport({
      projectId,
      outcome,
      summary: outcome === 'blocked' ? '外部依赖阻塞，尚未满足项目目标。' : '仍有需求需要调整。',
      deliverables: [],
      risks: [outcome === 'blocked' ? '外部依赖不可用' : '需要补充验收'],
    }, lead)
    assert.equal(result.project.status, 'active')
    assert.equal(result.project.report.outcome, outcome)
    assert.equal((await host.getProject(projectId)).status, 'active')
  }
})

test('rejects completed reports until at least one task exists and every task passes acceptance review', async t => {
  const { store, host, lead, projectId } = await setup(t)
  const payload = {
    projectId,
    outcome: 'completed',
    summary: '全部任务已完成并满足项目目标。',
    deliverables: ['验证结果'],
    risks: [],
  }
  const isTaskGateConflict = error => error.status === 409 && error.code === 'PROJECT_TASKS_NOT_COMPLETED'

  await host.updateProject({ projectId, status: 'paused' }, lead)
  await assert.rejects(host.submitProjectReport(payload, lead), isTaskGateConflict)
  let stored = (await store.read()).projects.find(project => project.id === projectId)
  assert.equal(stored.status, 'paused')
  assert.equal(stored.report, undefined)

  await host.updateProject({ projectId, status: 'active' }, lead)
  const first = await createPendingTask(host, projectId, lead, 'First task')
  await assert.rejects(host.submitProjectReport(payload, lead), isTaskGateConflict)
  stored = (await store.read()).projects.find(project => project.id === projectId)
  assert.equal(stored.status, 'active')
  assert.equal(stored.report, undefined)

  const claimed = await host.updateTask({
    projectId,
    taskId: first.task.id,
    expectedRevision: first.task.revision,
    action: 'claim',
  }, lead)
  await assert.rejects(host.submitProjectReport(payload, lead), isTaskGateConflict)
  await submitAndApprove(host, projectId, claimed.task, lead)

  const second = await createPendingTask(host, projectId, lead, 'Second task')
  await assert.rejects(host.submitProjectReport(payload, lead), isTaskGateConflict)
  stored = (await store.read()).projects.find(project => project.id === projectId)
  assert.equal(stored.status, 'active')
  assert.equal(stored.report, undefined)

  await claimAndComplete(host, projectId, second.task, lead)
  const submitted = await host.submitProjectReport(payload, lead)
  assert.equal(submitted.project.status, 'completed')
})

test('documents all three completion gates in the project report tool', async t => {
  const { ctx, host, projectId } = await setup(t)
  const reportTool = ctx.toolDefinitions.find(tool => tool.name === 'team_submit_project_report')
  assert.ok(reportTool)
  assert.match(reportTool.description, /status=completed/)
  assert.match(reportTool.description, /every acceptance item done/)
  assert.match(reportTool.description, /reviewStatus=approved/)
  assert.match(reportTool.parameters.outcome.description, /status=completed/)
  assert.match(reportTool.parameters.outcome.description, /all acceptance criteria done/)
  assert.match(reportTool.parameters.outcome.description, /reviewStatus=approved/)
  assert.equal((await host.getProject(projectId)).status, 'active')
})

test('validates report fields before changing project state', async t => {
  const { store, host, lead, projectId } = await setup(t)
  const invalidPayloads = [
    { outcome: 'completed' },
    { outcome: 'done', summary: '结果' },
    { outcome: 'completed', summary: '   ' },
    { outcome: 'completed', summary: '结果', deliverables: 'file.js' },
    { outcome: 'completed', summary: '结果', deliverables: [''] },
    { outcome: 'completed', summary: '结果', risks: [1] },
  ]
  for (const payload of invalidPayloads) {
    await assert.rejects(
      host.submitProjectReport({ projectId, ...payload }, lead),
      error => error.code === 'INVALID_ARGUMENT',
    )
  }
  const stored = (await store.read()).projects.find(project => project.id === projectId)
  assert.equal(stored.status, 'active')
  assert.equal(stored.report, undefined)
})

test('allows only the project lead to submit through the host or tool', async t => {
  const { ctx, host, lead, projectId } = await setup(t)
  const task = await createPendingTask(host, projectId, lead)
  await claimAndComplete(host, projectId, task.task, lead)
  const member = ctx.subagents.createChild(lead)
  const otherLead = ctx.createRoot()
  const payload = {
    projectId,
    outcome: 'completed',
    summary: '已完成并满足项目目标。',
    deliverables: ['验证结果'],
    risks: [],
  }
  for (const caller of [member, otherLead]) {
    await assert.rejects(
      host.submitProjectReport(payload, caller),
      error => error.code === 'FORBIDDEN',
    )
  }
  assert.equal((await host.getProject(projectId)).report, undefined)

  const reportTool = ctx.toolDefinitions.find(tool => tool.name === 'team_submit_project_report')
  await assert.rejects(
    reportTool.execute({
      project_id: projectId,
      outcome: payload.outcome,
      summary: payload.summary,
      deliverables: payload.deliverables,
      risks: payload.risks,
    }, { agent: member }),
    error => error.code === 'FORBIDDEN',
  )
  const submitted = await reportTool.execute({
    project_id: projectId,
    outcome: payload.outcome,
    summary: payload.summary,
    deliverables: payload.deliverables,
    risks: payload.risks,
  }, { agent: lead })
  assert.equal(submitted.project.status, 'completed')
  assert.equal(submitted.project.report.summary, payload.summary)
})
