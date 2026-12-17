import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { taskMetaKey } from '../lib/task-view.js'
import { registerTools } from '../lib/tools.js'
import { FakeContext } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  registerTools(ctx, host)
  const lead = ctx.createRoot()
  const created = await host.createProject({
    name: 'Completion gate',
    goal: 'Verify the completion gate',
    directory: process.cwd(),
  }, lead)
  await host.startLead(created.project.id)
  t.after(() => host.dispose())
  return { ctx, store, host, lead, projectId: created.project.id }
}

async function createClaimedTask(host, lead, projectId, acceptance) {
  const created = await host.createTask({
    projectId,
    title: 'Gated task',
    description: 'Complete and review the gated task',
    acceptance,
  }, lead)
  const claimed = await host.updateTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
    action: 'claim',
  }, lead)
  return { created, claimed }
}

function nativeTask(ctx, lead, taskId) {
  return ctx.agentTeams.getTask(lead, taskId)
}

async function forceNativeCompleted(ctx, lead, task) {
  const claimed = await ctx.agentTeams.updateTask(lead, {
    taskId: task.id,
    expectedRevision: task.revision,
    action: 'claim',
  })
  return ctx.agentTeams.updateTask(lead, {
    taskId: task.id,
    expectedRevision: claimed.revision,
    action: 'complete',
  })
}

test('normal submission and approval still complete the native task exactly once', async t => {
  const { ctx, host, lead, projectId } = await setup(t)
  const { created, claimed } = await createClaimedTask(host, lead, projectId, ['Verified result'])
  const submitted = await host.submitTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Implemented and verified',
    criteriaIds: claimed.task.acceptance.map(item => item.id),
  }, lead)
  assert.equal(submitted.task.status, 'review')
  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'in_progress')

  const approved = await host.reviewTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: submitted.task.revision,
    decision: 'approve',
  }, lead)
  assert.equal(approved.task.status, 'done')
  assert.equal(approved.task.reviewStatus, 'approved')
  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'completed')

  await assert.rejects(
    host.reviewTask({
      projectId,
      taskId: created.task.id,
      expectedRevision: approved.task.revision,
      decision: 'approve',
    }, lead),
    error => error.status === 409 && error.code === 'TASK_NOT_PENDING_REVIEW',
  )
  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'completed')
})

test('rejects approval for an empty-acceptance submission and leaves native work in progress', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const { created, claimed } = await createClaimedTask(host, lead, projectId, [])
  const submitted = await host.submitTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Delivered without criteria',
    criteriaIds: [],
  }, lead)
  assert.equal(submitted.task.status, 'review')

  await assert.rejects(
    host.reviewTask({
      projectId,
      taskId: created.task.id,
      expectedRevision: submitted.task.revision,
      decision: 'approve',
    }, lead),
    error => error.status === 409 && error.code === 'ACCEPTANCE_INCOMPLETE',
  )
  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'in_progress')
  const meta = (await store.read()).taskMeta[taskMetaKey(projectId, created.task.id)]
  assert.equal(meta.reviewStatus, 'pending')
  assert.equal(meta.nativeCompletionPending, undefined)
})

test('rejects approval when any acceptance criterion is incomplete', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const { created, claimed } = await createClaimedTask(host, lead, projectId, ['First result', 'Second result'])
  const submitted = await host.submitTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Both results were reported',
    criteriaIds: claimed.task.acceptance.map(item => item.id),
  }, lead)
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(projectId, created.task.id)]
    meta.acceptance[1].done = false
    return meta
  })

  await assert.rejects(
    host.reviewTask({
      projectId,
      taskId: created.task.id,
      expectedRevision: submitted.task.revision,
      decision: 'approve',
    }, lead),
    error => error.status === 409 && error.code === 'ACCEPTANCE_INCOMPLETE',
  )
  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'in_progress')
})

test('public team_update_task cannot bypass review with action complete', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const { created, claimed } = await createClaimedTask(host, lead, projectId, ['Verified result'])
  await store.mutate(draft => {
    const meta = draft.taskMeta[taskMetaKey(projectId, created.task.id)]
    meta.acceptance = meta.acceptance.map(item => ({ ...item, done: true }))
    return meta
  })
  const updateTool = ctx.toolDefinitions.find(tool => tool.name === 'team_update_task')
  assert.equal(updateTool.parameters.action.enum.includes('complete'), false)

  await assert.rejects(
    updateTool.execute({
      project_id: projectId,
      task_id: created.task.id,
      expected_revision: claimed.task.revision,
      action: 'complete',
    }, { agent: lead }),
    error => error.status === 409 && error.code === 'TASK_COMPLETION_REQUIRES_REVIEW',
  )
  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'in_progress')
})

test('historical native completions without a valid acceptance review never count as done', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const variants = [
    {
      name: 'missing acceptance',
      mutate(meta) { delete meta.acceptance },
    },
    {
      name: 'unreviewed completion',
      mutate(meta) {
        meta.reviewStatus = 'none'
        meta.acceptance = meta.acceptance.map(item => ({ ...item, done: true }))
      },
    },
    {
      name: 'approved but incomplete acceptance',
      mutate(meta) {
        meta.reviewStatus = 'approved'
        meta.acceptance[0].done = false
      },
    },
  ]
  const taskIds = []
  for (const variant of variants) {
    const created = await host.createTask({
      projectId,
      title: variant.name,
      acceptance: ['Verified result'],
    }, lead)
    taskIds.push(created.task.id)
    const completed = await forceNativeCompleted(ctx, lead, created.task)
    assert.equal(completed.status, 'completed')
    await store.mutate(draft => {
      const meta = draft.taskMeta[taskMetaKey(projectId, created.task.id)]
      variant.mutate(meta)
      return meta
    })
  }

  const state = await host.listState()
  for (const taskId of taskIds) {
    assert.equal(state.tasks.find(task => task.id === taskId).status, 'blocked', taskId)
  }
  assert.equal(state.overview.doneTasks, 0)
  assert.equal(state.overview.completionRate, 0)

  await assert.rejects(
    host.submitProjectReport({
      projectId,
      outcome: 'completed',
      summary: '历史原生状态不能作为项目完成依据。',
      deliverables: [],
      risks: [],
    }, lead),
    error => error.status === 409 && error.code === 'PROJECT_TASKS_NOT_COMPLETED',
  )
  assert.equal((await store.read()).projects.find(project => project.id === projectId).report, undefined)
})

test('keeps native-completed tasks under review until the lead approves the delivery', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const { created, claimed } = await createClaimedTask(host, lead, projectId, ['Verified result'])
  const submitted = await host.submitTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Implemented and verified',
    criteriaIds: claimed.task.acceptance.map(item => item.id),
  }, lead)
  assert.equal(submitted.task.status, 'review')
  assert.equal(submitted.task.reviewStatus, 'pending')
  assert.equal(submitted.task.acceptance.every(item => item.done === true), true)
  const completed = await ctx.agentTeams.updateTask(lead, {
    taskId: submitted.task.id,
    expectedRevision: submitted.task.revision,
    action: 'complete',
  })
  assert.equal(completed.status, 'completed')

  const state = await host.listState()
  assert.equal(state.tasks.find(task => task.id === created.task.id).status, 'review')
  assert.equal(state.overview.doneTasks, 0)
  assert.equal(state.overview.completionRate, 0)

  await assert.rejects(
    host.submitProjectReport({
      projectId,
      outcome: 'completed',
      summary: '原生任务已完成，但尚未审核通过。',
      deliverables: [],
      risks: [],
    }, lead),
    error => error.status === 409 && error.code === 'PROJECT_TASKS_NOT_COMPLETED',
  )
  const stored = (await store.read()).projects.find(project => project.id === projectId)
  assert.equal(stored.status, 'active')
  assert.equal(stored.report, undefined)
})

test('a failed approved metadata write leaves a native-completed task visibly blocked', async t => {
  const { ctx, store, host, lead, projectId } = await setup(t)
  const { created, claimed } = await createClaimedTask(host, lead, projectId, ['Verified result'])
  const submitted = await host.submitTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: claimed.task.revision,
    evidence: 'Implemented and verified',
    criteriaIds: claimed.task.acceptance.map(item => item.id),
  }, lead)
  const key = taskMetaKey(projectId, created.task.id)
  const originalMutate = store.mutate.bind(store)
  let injected = false
  store.mutate = async callback => {
    if (!injected) {
      const snapshot = await store.read()
      if (snapshot.taskMeta[key]?.nativeCompletionPending === true) {
        injected = true
        const error = new Error('injected approved metadata write failure')
        error.code = 'INJECTED_STORE_FAILURE'
        throw error
      }
    }
    return originalMutate(callback)
  }

  try {
    await assert.rejects(
      host.reviewTask({
        projectId,
        taskId: created.task.id,
        expectedRevision: submitted.task.revision,
        decision: 'approve',
      }, lead),
      error => error.status === 500 && error.code === 'TASK_COMPLETION_METADATA_WRITE_FAILED',
    )
  } finally {
    store.mutate = originalMutate
  }

  assert.equal(nativeTask(ctx, lead, created.task.id).status, 'completed')
  const state = await host.listState()
  assert.equal(state.tasks.find(task => task.id === created.task.id).status, 'blocked')
  assert.equal(state.overview.doneTasks, 0)
  const meta = (await store.read()).taskMeta[key]
  assert.equal(meta.reviewStatus, 'pending')
  assert.equal(meta.nativeCompletionPending, true)

  const recovered = await host.reviewTask({
    projectId,
    taskId: created.task.id,
    expectedRevision: nativeTask(ctx, lead, created.task.id).revision,
    decision: 'approve',
  }, lead)
  assert.equal(recovered.task.status, 'done')
  assert.equal((await store.read()).taskMeta[key].nativeCompletionPending, undefined)
})
