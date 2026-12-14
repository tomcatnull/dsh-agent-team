import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { emptyState, MetadataStore } from '../lib/store.js'
import { FakeContext } from './helpers/fake-runtime.js'

function assertDefaultSettings(settings) {
  assert.equal(settings.revision, 1)
  assert.equal(typeof settings.updatedAt, 'string')
  assert.equal(new Date(settings.updatedAt).toISOString(), settings.updatedAt)
  assert.deepEqual(settings.drawer, {
    projectScope: 'active',
    sort: 'attention',
    density: 'compact',
    showMetrics: true,
    autoExpandFirst: false,
  })
  assert.equal(settings.refreshIntervalMs, 5_000)
}

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

test('empty state includes independent default settings without changing storage version', () => {
  const first = emptyState()
  const second = emptyState()
  assert.equal(first.version, 1)
  assertDefaultSettings(first.settings)
  assert.deepEqual(first.experts, [])
  assert.deepEqual(first.expertImport, { source: '', version: '', revision: 0, importedAt: '', count: 0 })
  first.settings.drawer.sort = 'name'
  assertDefaultSettings(second.settings)
})

test('opens a legacy KV snapshot with default settings and storage version 1', async t => {
  const ctx = new FakeContext({
    initialGlobal: { version: 1, projects: [], taskMeta: {} },
  })
  const store = await MetadataStore.open(ctx)
  t.after(() => store.close())
  assert.equal(store.unit.descriptor.version, 1)
  const state = await store.read()
  assert.equal(state.version, 1)
  assertDefaultSettings(state.settings)
  assert.deepEqual(state.experts, [])
  assert.deepEqual(state.expertImport, { source: '', version: '', revision: 0, importedAt: '', count: 0 })
})

test('merges a legal partial settings update, increments revision, and persists it', async t => {
  const { ctx, store, host } = await setup(t)
  const before = (await host.listState()).settings
  const updated = await host.updateSettings({
    expectedSettingsRevision: before.revision,
    settings: {
      drawer: { sort: 'recent', showMetrics: false },
      refreshIntervalMs: 0,
    },
  })
  assert.equal(updated.settings.revision, before.revision + 1)
  assert.equal(new Date(updated.settings.updatedAt).toISOString(), updated.settings.updatedAt)
  assert.deepEqual(updated.settings.drawer, {
    ...before.drawer,
    sort: 'recent',
    showMetrics: false,
  })
  assert.equal(updated.settings.refreshIntervalMs, 0)
  assert.deepEqual((await store.read()).settings, updated.settings)
  assert.deepEqual(ctx.backend.global.settings, updated.settings)
  assert.equal(ctx.backend.global.version, 1)

  updated.settings.drawer.sort = 'name'
  assert.equal((await store.read()).settings.drawer.sort, 'recent')
})

test('rejects invalid enums, unknown fields, and invalid refresh intervals without writing', async t => {
  const { ctx, host } = await setup(t)
  const invalidUpdates = [
    { name: 'project scope', settings: { drawer: { projectScope: 'missing' } } },
    { name: 'sort', settings: { drawer: { sort: 'oldest' } } },
    { name: 'density', settings: { drawer: { density: 'wide' } } },
    { name: 'boolean', settings: { drawer: { showMetrics: 1 } } },
    { name: 'unknown drawer field', settings: { drawer: { fontSize: 12 } } },
    { name: 'unknown settings field', settings: { theme: 'dark' } },
    { name: 'small refresh interval', settings: { refreshIntervalMs: 4_999 } },
    { name: 'large refresh interval', settings: { refreshIntervalMs: 300_001 } },
    { name: 'fractional refresh interval', settings: { refreshIntervalMs: 5_000.5 } },
    { name: 'unknown payload field', settings: {}, extra: true },
  ]
  for (const item of invalidUpdates) {
    await assert.rejects(
      host.updateSettings({ expectedSettingsRevision: 1, ...item }),
      error => error.code === 'INVALID_ARGUMENT' && error.status === 400,
      item.name,
    )
  }
  await assert.rejects(
    host.updateSettings({ expectedSettingsRevision: 0, settings: {} }),
    error => error.code === 'INVALID_ARGUMENT',
  )
  await assert.rejects(
    host.updateSettings({ expectedSettingsRevision: 1 }),
    error => error.code === 'INVALID_ARGUMENT',
  )
  assert.equal(ctx.backend.global, null)
  const state = await host.listState()
  assertDefaultSettings(state.settings)
})

test('returns SETTINGS_REVISION_CONFLICT for stale and concurrent updates', async t => {
  const { host } = await setup(t)
  const first = await host.updateSettings({
    expectedSettingsRevision: 1,
    settings: { drawer: { sort: 'name' } },
  })
  assert.equal(first.settings.revision, 2)
  await assert.rejects(
    host.updateSettings({ expectedSettingsRevision: 1, settings: { drawer: { density: 'comfortable' } } }),
    error => error.code === 'SETTINGS_REVISION_CONFLICT' && error.status === 409,
  )
  assert.equal((await host.listState()).settings.revision, 2)

  const concurrent = await Promise.allSettled([
    host.updateSettings({ expectedSettingsRevision: 2, settings: { drawer: { sort: 'recent' } } }),
    host.updateSettings({ expectedSettingsRevision: 2, settings: { drawer: { density: 'comfortable' } } }),
  ])
  assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1)
  const rejected = concurrent.find(result => result.status === 'rejected')
  assert.equal(rejected.reason.code, 'SETTINGS_REVISION_CONFLICT')
  assert.equal((await host.listState()).settings.revision, 3)
})

test('restores updated settings from the KV snapshot after reopening', async t => {
  const { ctx, store, host } = await setup(t, { writeDelayMs: 1 })
  const updated = await host.updateSettings({
    expectedSettingsRevision: 1,
    settings: {
      drawer: { projectScope: 'all', density: 'comfortable', autoExpandFirst: true },
      refreshIntervalMs: 30_000,
    },
  })
  await store.close()
  const reopened = await MetadataStore.open(ctx)
  const restoredHost = new TeamHost(ctx, reopened, { subagentProvider: 'spawn' })
  t.after(() => restoredHost.dispose())
  const state = await restoredHost.listState()
  assert.deepEqual(state.settings, updated.settings)
  assert.deepEqual(ctx.backend.global.settings, updated.settings)
})
