import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, sep } from 'node:path'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { canonicalPathKey } from '../lib/import.js'
import { emptyState, MetadataStore } from '../lib/store.js'
import { FakeContext, installWorkspaces } from './helpers/fake-runtime.js'

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn', ...(options.hostConfig ?? {}) })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function temporaryRoot(t) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-agent-team-import-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

function legacyProject(directory, overrides = {}) {
  const leadMemberId = 'legacy-lead-member'
  return {
    id: 'legacy-project',
    name: 'Legacy project',
    goal: 'Keep the old snapshot readable',
    directory,
    status: 'active',
    lead: { name: 'lead', sessionId: null, memberId: leadMemberId, live: false },
    members: [{
      id: leadMemberId,
      name: 'lead',
      role: 'lead',
      skills: [],
      sessionId: null,
    }, {
      id: 'legacy-executor',
      name: '通用执行者',
      role: 'member',
      skills: [],
      sessionId: null,
    }],
    taskIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

test('lists workspace candidates in registry order with status and existing-project fields', async t => {
  const root = await temporaryRoot(t)
  const first = join(root, 'first')
  const second = join(root, 'second')
  const missing = join(root, 'missing')
  await Promise.all([mkdir(first), mkdir(second)])
  const { ctx, host } = await setup(t)
  const registry = installWorkspaces(ctx, [
    { id: 'ws-second', path: second, title: 'Second', sessionIds: ['s1', 's2'], updatedAt: '2026-02-03T04:05:06.000Z' },
    { id: 'ws-first', path: first, title: 'First', sessionIds: [] },
    { id: 'ws-missing', path: missing, title: 'Missing', status: 'missing-dir' },
  ])
  const created = await host.createProject({ name: 'Existing', goal: 'Already imported', directory: first })

  const listed = await host.listImportCandidates()
  assert.equal(listed.available, true)
  assert.deepEqual(listed.workspaces.map(row => row.workspaceId), ['ws-second', 'ws-first', 'ws-missing'])
  assert.deepEqual(listed.workspaces[0], {
    workspaceId: 'ws-second',
    path: second,
    title: 'Second',
    sessionCount: 2,
    updatedAt: '2026-02-03T04:05:06.000Z',
    status: 'ok',
    importState: 'available',
  })
  assert.equal(listed.workspaces[1].importState, 'imported')
  assert.equal(listed.workspaces[1].existingProjectId, created.project.id)
  assert.equal(listed.workspaces[2].status, 'missing-dir')
  assert.equal(listed.workspaces[2].importState, 'unavailable')
  assert.equal(Object.hasOwn(listed.workspaces[2], 'existingProjectId'), false)
  assert.equal(registry.calls.create, 0)
})

test('returns available false when the workspace service is absent or listing fails', async t => {
  const { ctx, host } = await setup(t)
  ctx.services.delete('workspaceRegistry')
  assert.deepEqual(await host.listImportCandidates(), { workspaces: [], available: false })
  installWorkspaces(ctx, [], { listError: new Error('registry offline') })
  assert.deepEqual(await host.listImportCandidates(), { workspaces: [], available: false })
})

test('canonicalizes status-ok workspace paths before matching existing projects', async t => {
  const root = await temporaryRoot(t)
  const target = join(root, 'target')
  const link = join(root, 'linked')
  await mkdir(target)
  await symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir')
  const { ctx, host } = await setup(t)
  const created = await host.createProject({ name: 'Target project', goal: 'Already imported', directory: target })
  installWorkspaces(ctx, [{ id: 'ws-linked', path: link, title: 'Linked workspace' }])

  const listed = await host.listImportCandidates()
  assert.equal(listed.workspaces[0].path, link)
  assert.equal(listed.workspaces[0].status, 'ok')
  assert.equal(listed.workspaces[0].importState, 'imported')
  assert.equal(listed.workspaces[0].existingProjectId, created.project.id)
})

test('inspects absolute directories with realpath and optional workspace resolution without creating', async t => {
  const root = await temporaryRoot(t)
  const file = join(root, 'not-a-directory.txt')
  await writeFile(file, 'fixture')
  const { ctx, host } = await setup(t)
  const registry = installWorkspaces(ctx, [{ id: 'ws-inspect', path: root, title: 'Inspect' }])

  const inspected = await host.inspectDirectory({ directory: `${root}${sep}.` })
  assert.deepEqual(inspected, {
    directory: `${root}${sep}.`,
    canonicalPath: await realpath(root),
    basename: basename(await realpath(root)),
    workspaceId: 'ws-inspect',
    state: 'available',
  })
  await assert.rejects(host.inspectDirectory({ directory: 'relative/path' }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.inspectDirectory({ directory: join(root, 'missing') }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.inspectDirectory({ directory: file }), error => error.code === 'INVALID_ARGUMENT')
  assert.equal(registry.calls.resolveByPath, 1)
  assert.equal(registry.calls.create, 0)
})

test('deduplicates by workspace id even when the legacy project directory differs', async t => {
  const root = await temporaryRoot(t)
  const legacy = legacyProject(join(root, 'old-missing-directory'), {
    id: 'workspace-match',
    importSource: { kind: 'workspace', workspaceId: 'ws-id', importedAt: '2026-01-01T00:00:00.000Z' },
  })
  const { ctx, host } = await setup(t, { initialGlobal: { ...emptyState(), projects: [legacy] } })
  const registry = installWorkspaces(ctx, [{ id: 'ws-id', path: root, title: 'ById' }])

  const listed = await host.listImportCandidates()
  assert.equal(listed.workspaces[0].importState, 'imported')
  assert.equal(listed.workspaces[0].existingProjectId, legacy.id)
  const inspected = await host.inspectDirectory({ directory: root })
  assert.equal(inspected.state, 'imported')
  assert.equal(inspected.existingProjectId, legacy.id)

  const imported = await host.importProjects({
    items: [{ source: 'workspace', workspaceId: 'ws-id', path: join(root, 'client-controlled') }],
  })
  assert.deepEqual(imported, {
    results: [{ index: 0, status: 'existing', existingProjectId: legacy.id }],
    createdCount: 0,
    existingCount: 1,
    failedCount: 0,
  })
  const stored = await host.store.read()
  assert.equal(stored.projects.length, 1)
  assert.equal(stored.projects[0].directory, legacy.directory)
  assert.equal(registry.calls.create, 0)
})

test('matches canonical directory keys and legacy directory spellings without migrating old snapshots', async t => {
  const root = await temporaryRoot(t)
  const first = join(root, 'first')
  const second = join(root, 'second')
  const third = join(root, 'third')
  await Promise.all([mkdir(first), mkdir(second), mkdir(third)])
  const secondLegacySpelling = process.platform === 'win32'
    ? second.toUpperCase().replaceAll('\\', '/')
    : `${second}${sep}..${sep}${basename(second)}`
  const projects = [
    legacyProject(first, { id: 'canonical-match', directoryKey: canonicalPathKey(await realpath(first)) }),
    legacyProject(secondLegacySpelling, { id: 'legacy-spelling-match' }),
    legacyProject(third, { id: 'legacy-exact-match' }),
  ]
  const { ctx, host } = await setup(t, { initialGlobal: { ...emptyState(), projects } })
  installWorkspaces(ctx, [
    { id: 'ws-first', path: first, title: 'First' },
    { id: 'ws-second', path: second, title: 'Second' },
    { id: 'ws-third', path: third, title: 'Third' },
  ])

  const listed = await host.listImportCandidates()
  assert.deepEqual(listed.workspaces.map(row => row.importState), ['imported', 'imported', 'imported'])
  assert.deepEqual(listed.workspaces.map(row => row.existingProjectId), projects.map(project => project.id))
  for (const project of projects) {
    const inspected = await host.inspectDirectory({ directory: project.directory })
    assert.equal(inspected.state, 'imported')
    assert.equal(inspected.existingProjectId, project.id)
  }
  const imported = await host.importProjects({
    items: ['ws-first', 'ws-second', 'ws-third'].map(workspaceId => ({ source: 'workspace', workspaceId })),
  })
  assert.equal(imported.createdCount, 0)
  assert.equal(imported.existingCount, 3)
  assert.equal(imported.failedCount, 0)
  const stored = await host.store.read()
  assert.equal(stored.version, 1)
  assert.equal(stored.projects.length, 3)
  assert.equal(Object.hasOwn(stored.projects[1], 'directoryKey'), false)
  assert.equal(Object.hasOwn(stored.projects[1], 'importSource'), false)
  const state = await host.listState()
  assert.deepEqual(Object.keys(state).sort(), ['customExperts', 'customTeams', 'expertImport', 'experts', 'overview', 'presetTeams', 'projects', 'settings', 'tasks'])
  assert.equal(state.projects.length, 3)
  assert.equal(Object.hasOwn(state.projects[1], 'directoryKey'), false)
  assert.equal(Object.hasOwn(state.projects[1], 'importSource'), false)
})

test('keeps workspace provenance for a registered local directory and honors explicit metadata', async t => {
  const root = await temporaryRoot(t)
  const explicitDirectory = join(root, 'explicit')
  await mkdir(explicitDirectory)
  const { ctx, host } = await setup(t)
  const registry = installWorkspaces(ctx, [
    { id: 'ws-local', path: root, title: 'Workspace title' },
    { id: 'ws-explicit', path: explicitDirectory, title: 'Ignored workspace title' },
  ])

  const imported = await host.importProjects({ items: [{ source: 'local', directory: root }] })
  assert.equal(imported.createdCount, 1)
  const project = imported.results[0].project
  assert.equal(project.name, 'Workspace title')
  assert.equal(project.goal, '推进「Workspace title」的现有项目')
  assert.equal(project.directory, root)
  assert.equal(project.directoryKey, canonicalPathKey(await realpath(root)))
  assert.equal(project.importSource.kind, 'workspace')
  assert.equal(project.importSource.workspaceId, 'ws-local')
  assert.equal(typeof project.importSource.importedAt, 'string')
  assert.equal(project.lead.sessionId, null)
  assert.equal(project.lead.live, false)
  assert.deepEqual(project.members.map(member => [member.name, member.role]), [['lead', 'lead']])
  assert.equal(project.members[0].docPath, 'docs/agents/lead.md')
  assert.deepEqual(project.taskIds, [])
  assert.equal(ctx.agents.list().length, 0)

  const existing = await host.importProjects({
    items: [{ source: 'workspace', workspaceId: 'ws-local', name: 'Explicit name', goal: 'Explicit goal' }],
  })
  assert.equal(existing.results[0].status, 'existing')
  assert.equal(existing.results[0].existingProjectId, project.id)
  const stored = await host.getProject(project.id)
  assert.equal(stored.name, 'Workspace title')
  assert.equal(stored.goal, '推进「Workspace title」的现有项目')
  const explicit = await host.importProjects({
    items: [{ source: 'local', directory: explicitDirectory, name: 'Explicit name', goal: 'Explicit goal' }],
  })
  assert.equal(explicit.createdCount, 1)
  assert.equal(explicit.results[0].project.name, 'Explicit name')
  assert.equal(explicit.results[0].project.goal, 'Explicit goal')
  assert.equal(explicit.results[0].project.importSource.kind, 'workspace')
  assert.equal(explicit.results[0].project.importSource.workspaceId, 'ws-explicit')
  assert.equal(ctx.agents.list().length, 0)
  assert.equal(registry.calls.create, 0)
})

test('imports an unregistered local directory as a local project shell', async t => {
  const root = await temporaryRoot(t)
  const { ctx, host } = await setup(t)
  ctx.services.delete('workspaceRegistry')
  assert.deepEqual(await host.listImportCandidates(), { workspaces: [], available: false })
  const imported = await host.importProjects({
    items: [{ source: 'local', directory: root, name: 'Local name', goal: 'Local goal' }],
  })
  const project = imported.results[0].project
  assert.equal(project.name, 'Local name')
  assert.equal(project.goal, 'Local goal')
  assert.equal(project.importSource.kind, 'local')
  assert.equal(Object.hasOwn(project.importSource, 'workspaceId'), false)
  assert.equal(ctx.agents.list().length, 0)
})

test('merges same-batch duplicates by workspace id and canonical path', async t => {
  const root = await temporaryRoot(t)
  const { ctx, host } = await setup(t)
  installWorkspaces(ctx, [{ id: 'ws-duplicate', path: root, title: 'Duplicate' }])
  const imported = await host.importProjects({
    items: [
      { source: 'workspace', workspaceId: 'ws-duplicate', name: 'First name' },
      { source: 'workspace', workspaceId: 'ws-duplicate', name: 'Second name' },
      { source: 'local', directory: `${root}${sep}.` },
    ],
  })
  assert.deepEqual(imported.results.map(row => row.status), ['created', 'existing', 'existing'])
  assert.equal(imported.results[1].existingProjectId, imported.results[0].project.id)
  assert.equal(imported.results[2].existingProjectId, imported.results[0].project.id)
  assert.equal(imported.createdCount, 1)
  assert.equal(imported.existingCount, 2)
  assert.equal(imported.failedCount, 0)
  assert.equal((await host.store.read()).projects.length, 1)
})

test('serializes concurrent double-click imports inside store.mutate', async t => {
  const root = await temporaryRoot(t)
  const { host } = await setup(t, { writeDelayMs: 5 })
  installWorkspaces(host.ctx, [{ id: 'ws-concurrent', path: root, title: 'Concurrent' }])
  const payload = { items: [{ source: 'workspace', workspaceId: 'ws-concurrent' }] }
  const [first, second] = await Promise.all([host.importProjects(payload), host.importProjects(payload)])
  assert.deepEqual([first, second].map(result => result.createdCount).sort(), [0, 1])
  assert.deepEqual([first, second].map(result => result.existingCount).sort(), [0, 1])
  assert.equal(first.failedCount + second.failedCount, 0)
  assert.equal((await host.store.read()).projects.length, 1)
})

test('supports partial success and enforces the fifty-item limit', async t => {
  const root = await temporaryRoot(t)
  const first = join(root, 'first')
  const second = join(root, 'second')
  await Promise.all([mkdir(first), mkdir(second)])
  const { ctx, host } = await setup(t)
  const registry = installWorkspaces(ctx, [{ id: 'ws-first', path: first, title: 'First' }])
  const imported = await host.importProjects({
    items: [
      { source: 'workspace', workspaceId: 'ws-first' },
      { source: 'local', directory: 'relative/path' },
      { source: 'workspace', workspaceId: 'ws-missing' },
      { source: 'local', directory: second },
    ],
  })
  assert.deepEqual(imported.results.map(row => row.status), ['created', 'failed', 'failed', 'created'])
  assert.deepEqual(imported.results.map(row => row.index), [0, 1, 2, 3])
  assert.equal(typeof imported.results[1].error, 'string')
  assert.equal(typeof imported.results[2].error, 'string')
  assert.equal(imported.results[1].errorCode, 'INVALID_ARGUMENT')
  assert.equal(imported.results[2].errorCode, 'NOT_FOUND')
  assert.equal(imported.createdCount, 2)
  assert.equal(imported.existingCount, 0)
  assert.equal(imported.failedCount, 2)
  assert.equal((await host.store.read()).projects.length, 2)
  assert.equal(registry.calls.create, 0)
  await assert.rejects(
    host.importProjects({ items: Array.from({ length: 51 }, () => ({ source: 'local', directory: root })) }),
    error => error.code === 'INVALID_ARGUMENT',
  )
})

test('manual creation keeps its behavior and records canonical manual provenance', async t => {
  const root = await temporaryRoot(t)
  const { host } = await setup(t)
  const created = await host.createProject({ name: 'Manual', goal: 'Manual goal', directory: root })
  assert.equal(created.project.lead.sessionId, null)
  assert.equal(created.project.directory, root)
  assert.equal(created.project.directoryKey, canonicalPathKey(await realpath(root)))
  assert.equal(created.project.importSource.kind, 'manual')
  assert.equal(typeof created.project.importSource.importedAt, 'string')
  const started = await host.startLead(created.project.id)
  assert.equal(started.started, true)
  assert.equal(started.project.importSource.kind, 'workspace')
  assert.equal(typeof started.project.importSource.workspaceId, 'string')
  const workspace = host.ctx.get('workspaceRegistry').get(started.project.importSource.workspaceId)
  assert.ok(workspace.sessionIds.includes(started.lead.sessionId))
})

test('normalizes Windows directory keys for case and slash variants', t => {
  if (process.platform !== 'win32') return t.skip('Windows path normalization is platform-specific')
  assert.equal(canonicalPathKey('C:\\Workspace\\Project\\'), canonicalPathKey('c:/workspace/project'))
  assert.equal(canonicalPathKey('C:\\'), canonicalPathKey('c:/'))
})
