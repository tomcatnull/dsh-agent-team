import assert from 'node:assert/strict'
import test from 'node:test'
import { BUNDLED_EXPERT_CATALOG, BUNDLED_PERSONAS } from '../lib/bundled-experts.js'
import { normalizeExpert } from '../lib/experts.js'
import { TeamHost } from '../lib/host.js'
import { emptyState, MetadataStore } from '../lib/store.js'
import { PRESET_TEAMS } from '../lib/team-presets.js'
import { FakeContext, installAgency } from './helpers/fake-runtime.js'

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

test('listState imports and persists all 331 enabled bundled experts without Agency', async t => {
  const { store, host } = await setup(t)
  const state = await host.listState()

  assert.equal(state.experts.length, 331)
  assert.ok(state.experts.every(expert => expert.enabled === true))
  assert.equal(new Set(state.experts.map(expert => expert.slug)).size, 331)
  assert.deepEqual(state.expertImport, {
    source: 'bundled-agency-agents',
    version: BUNDLED_EXPERT_CATALOG.version,
    revision: 0,
    importedAt: state.expertImport.importedAt,
    count: 331,
  })
  assert.ok(Number.isFinite(Date.parse(state.expertImport.importedAt)))
  assert.equal((await store.read()).experts.length, 331)
  assert.equal((await host.listExperts({})).total, 331)

  const repeated = await host.listState()
  assert.deepEqual(repeated.expertImport, state.expertImport)
  assert.deepEqual(repeated.experts, state.experts)
})

test('all six preset teams apply using bundled experts without Agency', async t => {
  const { host } = await setup(t)
  for (const team of PRESET_TEAMS) {
    const created = await host.createProject({
      name: `Bundled ${team.name}`,
      goal: team.goal,
      directory: process.cwd(),
      teamId: team.id,
    })
    assert.equal(created.added, team.members.length, team.id)
    assert.equal(created.failed, 0, team.id)
    assert.equal(created.project.members.length, team.members.length + 1, team.id)
    assert.equal(created.project.teamSnapshot.kind, 'preset', team.id)
    assert.equal(created.project.teamSnapshot.members.length, team.members.length, team.id)
  }
  assert.equal((await host.listState()).experts.length, 331)
})

test('dispatch uses the bundled persona before any Agency persona service', async t => {
  const { ctx, store, host } = await setup(t)
  const created = await host.createProject({
    name: 'Bundled persona project',
    goal: 'Verify offline persona dispatch',
    directory: process.cwd(),
    teamId: 'fullstack-product',
  })
  const started = await host.startLead(created.project.id)
  const member = started.project.members.find(candidate => candidate.teamSource === 'agency')
  assert.ok(member)
  const persona = BUNDLED_PERSONAS.get(`${member.expertDivision}:${member.expertSlug}`)
  assert.ok(persona)

  let personaCalls = 0
  let remotePromptCalls = 0
  ctx.services.set('agencyAgentsPersona', {
    getPrompt() {
      personaCalls += 1
      throw new Error('Agency persona must not be called for bundled experts')
    },
  })
  ctx.services.set('agencyAgents', {
    getPrompt() {
      remotePromptCalls += 1
      throw new Error('remote Agency persona must not be called for bundled experts')
    },
  })

  const resolved = await host.expertPersonaFor(member, await store.read())
  assert.deepEqual(resolved, { prompt: persona, source: 'bundled', conflict: false })
  const task = await host.createTask({
    projectId: created.project.id,
    title: 'Dispatch with bundled persona',
    assigneeMemberId: member.id,
  })
  const dispatched = await host.dispatchTask({
    projectId: created.project.id,
    taskId: task.task.id,
    expectedRevision: task.task.revision,
  })
  assert.ok(ctx.agents.get(dispatched.sessionId).sections[0].text.includes(persona))
  assert.equal(personaCalls, 0)
  assert.equal(remotePromptCalls, 0)
})

for (const [name, options] of [
  ['throws', { catalogError: new Error('Agency catalog unavailable') }],
  ['returns malformed data', { catalog: { experts: 'invalid', enabled: [], revision: 0 } }],
]) {
  test(`retains all bundled experts without import errors when Agency ${name}`, async t => {
    const { ctx, store, host } = await setup(t)
    const warnings = []
    ctx.logger.warn = message => warnings.push(message)
    installAgency(ctx, options)

    const state = await host.listState()
    assert.equal(state.experts.length, 331)
    assert.equal(state.expertImport.source, 'bundled-agency-agents')
    assert.equal(state.expertImport.count, 331)
    assert.equal(state.expertImport.error, undefined)
    assert.equal(state.expertImport.errorCode, undefined)
    const stored = await store.read()
    assert.equal(stored.experts.length, 331)
    assert.equal(stored.expertImport.error, undefined)
    assert.equal(stored.expertImport.errorCode, undefined)
    assert.ok(warnings.some(message => message.includes('keeping bundled experts')))
  })
}

test('does not replace existing Agency or historical expert state', async t => {
  const existing = normalizeExpert({
    slug: 'historical-expert',
    name: 'Historical name',
    nameEn: 'Historical Expert',
    description: 'Keep this metadata',
    division: 'engineering',
    divisionZh: '工程',
  }, { enabled: true, importedAt: '2026-01-01T00:00:00.000Z' })
  const initialGlobal = {
    ...emptyState(),
    experts: [existing],
    expertImport: {
      source: 'agency-agents',
      version: 'legacy',
      revision: 4,
      importedAt: '2026-01-01T00:00:00.000Z',
      count: 1,
    },
  }
  const { ctx, store, host } = await setup(t, { initialGlobal })
  const calls = installAgency(ctx, {
    catalog: {
      experts: [{ ...existing, name: 'Agency override' }],
      enabled: [existing.slug],
      revision: 5,
    },
  })

  const ensured = await host.ensureExpertsImported()
  assert.deepEqual(ensured.experts, [existing])
  assert.deepEqual(ensured.expertImport, initialGlobal.expertImport)
  assert.equal(calls.catalog, 0)
  assert.deepEqual((await host.importBundledExperts()).experts, [existing])
  assert.deepEqual((await store.read()).experts, [existing])
})

test('optional late Agency import updates metadata without changing enabled state', async t => {
  const { ctx, store, host } = await setup(t)
  await host.listState()
  const bundled = (await store.read()).experts[0]
  await store.mutate(draft => {
    draft.experts.find(expert => expert.slug === bundled.slug).enabled = false
    return draft.experts
  })
  installAgency(ctx, {
    catalog: {
      experts: [{ ...bundled, description: 'Updated by optional Agency import' }],
      enabled: [bundled.slug],
      revision: 9,
    },
  })

  const state = await host.listState()
  const updated = state.experts.find(expert => expert.slug === bundled.slug)
  assert.equal(state.expertImport.source, 'agency-agents')
  assert.equal(state.expertImport.revision, 9)
  assert.equal(updated.description, 'Updated by optional Agency import')
  assert.equal(updated.enabled, false)
  assert.equal(updated.importedAt, bundled.importedAt)
  assert.equal(state.experts.length, 331)
})
