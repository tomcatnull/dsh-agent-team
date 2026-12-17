import assert from 'node:assert/strict'
import test from 'node:test'
import { computeOverview, defaultTaskMeta, mapTaskStatus, mergeTask } from '../lib/task-view.js'

const project = { id: 'project-1', members: [] }

function nativeTask(status = 'completed', overrides = {}) {
  return {
    id: 'task-1',
    subject: 'Verify completion mapping',
    description: 'Verify completion mapping',
    status,
    blockedBy: [],
    writeScopes: [],
    revision: 1,
    ready: status === 'pending',
    ...overrides,
  }
}

function taskMeta(overrides = {}) {
  return {
    ...defaultTaskMeta(project.id, 'task-1', '2026-12-17T00:00:00.000Z'),
    acceptance: [{ id: 'criterion-1', text: 'Result is verified', done: true }],
    reviewStatus: 'approved',
    modelRoute: { status: 'available' },
    ...overrides,
  }
}

test('maps done only for native completed, fully accepted, and approved tasks', () => {
  const cases = [
    ['all completion conditions are met', {}, 'done'],
    ['acceptance is empty', { acceptance: [] }, 'blocked'],
    ['acceptance is missing', { acceptance: undefined }, 'blocked'],
    ['only part of acceptance is done', {
      acceptance: [
        { id: 'criterion-1', text: 'First result', done: true },
        { id: 'criterion-2', text: 'Second result', done: false },
      ],
    }, 'blocked'],
    ['review has not happened', { reviewStatus: 'none' }, 'blocked'],
    ['review is pending', { reviewStatus: 'pending' }, 'review'],
    ['changes were requested', { reviewStatus: 'changes_requested' }, 'in_progress'],
    ['review is blocked', { reviewStatus: 'blocked' }, 'blocked'],
    ['native completion metadata is unresolved', { nativeCompletionPending: true }, 'blocked'],
    ['model route is unavailable', { modelRoute: { status: 'unavailable' } }, 'blocked'],
  ]

  for (const [name, overrides, expected] of cases) {
    assert.equal(mapTaskStatus(nativeTask(), taskMeta(overrides)), expected, name)
  }
})

test('preserves ordinary native task mappings and blocked-route precedence', () => {
  assert.equal(mapTaskStatus(nativeTask('in_progress'), taskMeta({ reviewStatus: 'pending' })), 'review')
  assert.equal(mapTaskStatus(nativeTask('in_progress'), taskMeta({ reviewStatus: 'changes_requested' })), 'in_progress')
  assert.equal(mapTaskStatus(nativeTask('in_progress'), taskMeta({ reviewStatus: 'none' })), 'in_progress')
  assert.equal(mapTaskStatus(nativeTask('pending', { ready: true }), taskMeta({ reviewStatus: 'none' })), 'ready')
  assert.equal(mapTaskStatus(nativeTask('pending', { ready: false }), taskMeta({ reviewStatus: 'none' })), 'blocked')
  assert.equal(mapTaskStatus(
    nativeTask('in_progress'),
    taskMeta({ reviewStatus: 'pending', modelRoute: { status: 'unavailable' } }),
  ), 'blocked')
})

test('mergeTask exposes the gated status and computeOverview counts only valid done tasks', () => {
  const done = mergeTask(project, nativeTask(), taskMeta())
  const review = mergeTask(project, nativeTask('in_progress', { id: 'task-2' }), taskMeta({
    acceptance: [],
    reviewStatus: 'pending',
  }))
  const blocked = mergeTask(project, nativeTask('completed', { id: 'task-3' }), taskMeta({
    reviewStatus: 'approved',
    acceptance: [{ id: 'criterion-1', text: 'Not verified', done: false }],
  }))

  assert.equal(done.status, 'done')
  assert.equal(done.reviewStatus, 'approved')
  assert.equal(review.status, 'review')
  assert.equal(blocked.status, 'blocked')
  assert.deepEqual(computeOverview([project], [done, review, blocked]), {
    projects: 1,
    totalTasks: 3,
    activeTasks: 1,
    reviewTasks: 1,
    blockedTasks: 1,
    doneTasks: 1,
    completionRate: 33.33,
  })
})
