import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { FakeContext } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function startProject(host, name) {
  const created = await host.createProject({
    name,
    goal: 'Verify stale lead state isolation',
    directory: process.cwd(),
  })
  const started = await host.startLead(created.project.id)
  return started.project
}

test('listState isolates an unavailable lead session and preserves healthy project tasks', async t => {
  const { ctx, store, host } = await setup(t)
  const stale = await startProject(host, 'Stale lead')
  const healthy = await startProject(host, 'Healthy lead')
  const created = await host.createTask({
    projectId: healthy.id,
    title: 'Healthy task',
    acceptance: ['Healthy project remains usable'],
  })

  ctx.disposeAgent(ctx.agents.get(stale.lead.sessionId))
  ctx.sessions.delete(stale.lead.sessionId)
  const open = ctx.sessionData.open.bind(ctx.sessionData)
  ctx.sessionData.open = async (sessionId, options) => {
    if (sessionId === stale.lead.sessionId) throw new Error('session data no longer exists')
    return open(sessionId, options)
  }

  const state = await host.listState()
  assert.equal(state.projects.length, 2)
  assert.equal(state.overview.projects, 2)
  assert.equal(state.overview.totalTasks, 1)
  assert.equal(state.overview.doneTasks, 0)

  const staleOutput = state.projects.find(project => project.id === stale.id)
  assert.deepEqual(staleOutput.nativeStateError, {
    code: 'NATIVE_STATE_UNAVAILABLE',
    message: `cannot read lead session "${stale.lead.sessionId}"`,
  })
  assert.equal(staleOutput.nativeStateRecoverable, true)
  assert.equal(staleOutput.lead.live, false)
  assert.deepEqual(staleOutput.taskIds, [])

  const healthyOutput = state.projects.find(project => project.id === healthy.id)
  assert.equal(healthyOutput.nativeStateError, null)
  assert.equal(healthyOutput.nativeStateRecoverable, false)
  assert.equal(healthyOutput.lead.live, true)
  assert.deepEqual(healthyOutput.taskIds, [created.task.id])
  assert.deepEqual(state.tasks.map(task => task.id), [created.task.id])
  assert.equal(state.tasks[0].projectId, healthy.id)

  const persisted = await store.read()
  assert.equal(Object.hasOwn(persisted.projects.find(project => project.id === stale.id), 'nativeStateError'), false)
})

test('listState isolates corrupt native state without marking it recoverable', async t => {
  const { ctx, host } = await setup(t)
  const corrupt = await startProject(host, 'Corrupt lead')
  const healthy = await startProject(host, 'Healthy lead')
  const created = await host.createTask({
    projectId: healthy.id,
    title: 'Still available',
    acceptance: ['Healthy task survives corrupt sibling'],
  })

  const corruptSession = ctx.sessions.get(corrupt.lead.sessionId)
  corruptSession.projection = { failure: 'corrupt agentTeam projection' }
  ctx.disposeAgent(ctx.agents.get(corrupt.lead.sessionId))

  const state = await host.listState()
  const corruptOutput = state.projects.find(project => project.id === corrupt.id)
  assert.deepEqual(corruptOutput.nativeStateError, {
    code: 'NATIVE_STATE_CORRUPT',
    message: 'corrupt agentTeam projection',
  })
  assert.equal(corruptOutput.nativeStateRecoverable, false)
  assert.equal(corruptOutput.lead.live, false)
  assert.deepEqual(corruptOutput.taskIds, [])

  const healthyOutput = state.projects.find(project => project.id === healthy.id)
  assert.equal(healthyOutput.nativeStateError, null)
  assert.equal(healthyOutput.nativeStateRecoverable, false)
  assert.equal(healthyOutput.lead.live, true)
  assert.deepEqual(healthyOutput.taskIds, [created.task.id])
  assert.deepEqual(state.tasks.map(task => task.id), [created.task.id])
  assert.equal(state.overview.totalTasks, 1)
})

test('listState rethrows unknown native state errors', async t => {
  const { host } = await setup(t)
  await startProject(host, 'Unknown failure')
  const failure = new Error('unexpected native backend failure')
  host.native.listTasks = async () => { throw failure }

  await assert.rejects(host.listState(), error => error === failure)
})
