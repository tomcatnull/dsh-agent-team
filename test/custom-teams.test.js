import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { emptyState, MetadataStore } from '../lib/store.js'
import { PRESET_TEAMS } from '../lib/team-presets.js'
import { FakeContext, agencyCatalogForTeams, installAgency, settle } from './helpers/fake-runtime.js'

async function setup(t, options = {}) {
  const ctx = new FakeContext(options)
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn', ...(options.hostConfig ?? {}) })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function createExpert(host, overrides = {}) {
  const result = await host.createCustomExpert({
    name: '自定义架构师',
    nameEn: 'Custom Architect',
    description: '负责自定义系统设计',
    emoji: '🧩',
    division: 'engineering',
    divisionZh: '工程',
    role: '架构师',
    skills: ['架构', '验证'],
    persona: '你是自定义架构师，必须给出可验证设计。',
    enabled: true,
    ...overrides,
  })
  return result.expert
}

function customMember(expert, overrides = {}) {
  return {
    id: 'team-custom-architect',
    source: 'custom',
    customExpertId: expert.id,
    duty: '设计系统',
    ...overrides,
  }
}

async function createStartedProject(host, overrides = {}) {
  const created = await host.createProject({
    name: 'Team project',
    goal: 'Verify team behavior',
    directory: process.cwd(),
    ...overrides,
  })
  return host.startLead(created.project.id)
}

test('defines six verified eight-member presets with stable identities and suggested leads', () => {
  assert.equal(PRESET_TEAMS.length, 6)
  assert.deepEqual(PRESET_TEAMS.map(team => team.id), [
    'fullstack-product',
    'quality-security',
    'growth',
    'data-strategy',
    'game-production',
    'game-development',
  ])
  const ids = new Set()
  for (const team of PRESET_TEAMS) {
    assert.equal(team.version, team.id === 'fullstack-product' ? 2 : 1)
    assert.equal(team.members.length, 8)
    assert.equal(team.members.filter(member => member.suggestedLead === true).length, 1)
    assert.ok(team.name && team.description && team.goal && team.icon)
    assert.ok(Array.isArray(team.tags))
    const teamSlugs = new Set()
    for (const member of team.members) {
      assert.equal(member.source, 'agency')
      assert.ok(member.expertSlug)
      assert.ok(member.expertDivision)
      assert.equal(ids.has(member.id), false)
      ids.add(member.id)
      assert.equal(teamSlugs.has(member.expertSlug), false)
      teamSlugs.add(member.expertSlug)
    }
    assert.equal(teamSlugs.size, 8)
  }
  assert.equal(ids.size, 48)
  assert.equal(PRESET_TEAMS.find(team => team.id === 'data-strategy').members
    .find(member => member.expertSlug === 'business-strategist').expertDivision, 'specialized')
  for (const teamId of ['fullstack-product', 'game-development']) {
    const team = PRESET_TEAMS.find(candidate => candidate.id === teamId)
    assert.ok(team.members.some(member => member.expertDivision === 'testing'), teamId)
  }
})

test('keeps only the backend architect in fullstack-product and includes test automation', () => {
  const fullstack = PRESET_TEAMS.find(team => team.id === 'fullstack-product')
  const architects = fullstack.members.filter(member => member.expertSlug.includes('architect'))
  assert.deepEqual(architects.map(member => member.expertSlug), ['engineering-backend-architect'])

  const testAutomation = fullstack.members.find(member => member.expertSlug === 'testing-test-automation-engineer')
  assert.ok(testAutomation)
  assert.equal(testAutomation.id, 'fullstack-product-test-automation-engineer')
  assert.equal(testAutomation.expertDivision, 'testing')
  assert.equal(testAutomation.duty, '建设自动化测试、回归验证与交付质量门禁。')
  assert.equal(fullstack.members.some(member => member.expertSlug === 'engineering-software-architect'), false)
  assert.equal(fullstack.members.length, 8)
  assert.equal(fullstack.members.filter(member => member.suggestedLead === true).length, 1)
})

test('resolves every game-development preset member from verified Agency expert identities', async t => {
  const verifiedExperts = [
    { slug: 'unity-architect', division: 'game-development', name: 'Unity Architect' },
    { slug: 'unreal-systems-engineer', division: 'game-development', name: 'Unreal Systems Engineer' },
    { slug: 'godot-gameplay-scripter', division: 'game-development', name: 'Godot Gameplay Scripter' },
    { slug: 'godot-multiplayer-engineer', division: 'game-development', name: 'Godot Multiplayer Engineer' },
    { slug: 'godot-shader-developer', division: 'game-development', name: 'Godot Shader Developer' },
    { slug: 'engineering-senior-developer', division: 'engineering', name: 'Senior Developer' },
    { slug: 'engineering-code-reviewer', division: 'engineering', name: 'Code Reviewer' },
    { slug: 'testing-performance-benchmarker', division: 'testing', name: 'Performance Benchmarker' },
  ]
  const { ctx, host } = await setup(t)
  installAgency(ctx, {
    catalog: {
      experts: verifiedExperts.map(expert => ({
        ...expert,
        nameEn: expert.name,
        description: `Verified Agency expert ${expert.slug}`,
        descriptionEn: `Verified Agency expert ${expert.slug}`,
        emoji: '🧪',
        divisionZh: expert.division,
        custom: false,
        avatar: null,
        conflict: false,
      })),
      enabled: verifiedExperts.map(expert => expert.slug),
      revision: 1,
    },
  })
  const created = await host.createProject({
    name: 'Game development preset project',
    goal: 'Verify game engineering team resolution',
    directory: process.cwd(),
    teamId: 'game-development',
  })
  const members = created.project.members.filter(member => member.role !== 'lead')
  assert.equal(created.project.lead.name, 'Unity Architect')
  assert.equal(created.project.teamSnapshot.kind, 'preset')
  assert.equal(created.project.teamSnapshot.members.length, 8)
  assert.equal(members.length, 8)
  assert.equal(created.added, 8)
  assert.equal(created.failed, 0)
  assert.equal(new Set(members.map(member => member.teamMemberId)).size, 8)
  assert.deepEqual(
    members.map(member => `${member.expertDivision}/${member.expertSlug}`).sort(),
    verifiedExperts.map(expert => `${expert.division}/${expert.slug}`).sort(),
  )
})

test('creates and updates custom teams/experts with CAS and protects referenced experts', async t => {
  const { host, store } = await setup(t)
  const expert = await createExpert(host)
  assert.match(expert.slug, /^custom-[0-9a-f-]+$/)
  assert.equal(expert.revision, 1)

  const created = await host.createCustomTeam({
    name: '自定义团队',
    description: '测试团队',
    goal: '验证 CRUD 与 CAS',
    tags: ['测试', '自定义'],
    members: [customMember(expert)],
  })
  const team = created.team
  assert.equal(team.revision, 1)
  assert.equal(team.members[0].source, 'custom')

  const updatedExpert = await host.updateCustomExpert({
    customExpertId: expert.id,
    expectedRevision: 1,
    persona: '更新后的自定义人格。',
  })
  assert.equal(updatedExpert.expert.revision, 2)
  assert.equal(updatedExpert.expert.persona, '更新后的自定义人格。')

  const updatedTeam = await host.updateCustomTeam({
    teamId: team.id,
    expectedRevision: 1,
    name: '自定义团队 v2',
  })
  assert.equal(updatedTeam.team.revision, 2)
  assert.equal(updatedTeam.team.members[0].id, team.members[0].id)

  await assert.rejects(
    host.updateCustomTeam({ teamId: team.id, expectedRevision: 1, name: '过期更新' }),
    error => error.code === 'CUSTOM_TEAM_REVISION_CONFLICT' && error.status === 409,
  )
  await assert.rejects(
    host.updateCustomExpert({ customExpertId: expert.id, expectedRevision: 1, name: '过期专家' }),
    error => error.code === 'CUSTOM_EXPERT_REVISION_CONFLICT' && error.status === 409,
  )
  await assert.rejects(
    host.deleteCustomExpert({ customExpertId: expert.id, expectedRevision: 2 }),
    error => error.code === 'CUSTOM_EXPERT_IN_USE' && error.status === 409,
  )

  const replaced = await host.updateCustomTeam({
    teamId: team.id,
    expectedRevision: 2,
    members: [{ id: 'manual-reviewer', source: 'manual', name: '审查员', skills: ['review'] }],
  })
  assert.equal(replaced.team.revision, 3)
  assert.deepEqual(await host.deleteCustomExpert({ customExpertId: expert.id, expectedRevision: 2 }), {
    deleted: true,
    customExpertId: expert.id,
  })
  await assert.rejects(
    host.deleteCustomTeam({ teamId: team.id, expectedRevision: 2 }),
    error => error.code === 'CUSTOM_TEAM_REVISION_CONFLICT',
  )
  assert.deepEqual(await host.deleteCustomTeam({ teamId: team.id, expectedRevision: 3 }), {
    deleted: true,
    teamId: team.id,
  })
  const state = await store.read()
  assert.deepEqual(state.customTeams, [])
  assert.deepEqual(state.customExperts, [])
})

test('validates names, member references, skill arrays, and non-empty personas', async t => {
  const { host, store } = await setup(t)
  await assert.rejects(host.createCustomExpert({
    name: '',
    division: 'engineering',
    persona: '人格',
  }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.createCustomExpert({
    name: '专家',
    division: 'engineering',
    skills: 'not-an-array',
    persona: '人格',
  }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.createCustomExpert({
    name: '专家',
    division: 'engineering',
    persona: '   ',
  }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.createCustomTeam({
    name: '空团队',
    goal: '目标',
    members: [],
  }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.createCustomTeam({
    name: '坏引用',
    goal: '目标',
    members: [{ source: 'custom', customExpertId: 'missing' }],
  }), error => error.code === 'INVALID_ARGUMENT')
  await assert.rejects(host.createCustomTeam({
    name: '坏技能',
    goal: '目标',
    members: [{ source: 'manual', name: '成员', skills: 'bad' }],
  }), error => error.code === 'INVALID_ARGUMENT')
  assert.deepEqual((await store.read()).customTeams, [])
  assert.deepEqual((await store.read()).customExperts, [])
})

test('enforces case-insensitive unique names and unique team member identities', async t => {
  const { host } = await setup(t)
  const expert = await createExpert(host, { name: 'Same Expert' })
  await assert.rejects(
    host.createCustomExpert({ name: ' same expert ', division: 'engineering', persona: '人格' }),
    error => error.code === 'CUSTOM_EXPERT_NAME_CONFLICT' && error.status === 409,
  )
  const team = await host.createCustomTeam({
    name: 'Same Team',
    goal: '目标',
    members: [customMember(expert)],
  })
  await assert.rejects(
    host.createCustomTeam({
      name: ' same team ',
      goal: '目标',
      members: [{ source: 'manual', name: '成员' }],
    }),
    error => error.code === 'CUSTOM_TEAM_NAME_CONFLICT' && error.status === 409,
  )
  await assert.rejects(
    host.updateCustomTeam({
      teamId: team.team.id,
      expectedRevision: 1,
      members: [customMember(expert, { id: 'first' }), customMember(expert, { id: 'second' })],
    }),
    error => error.code === 'INVALID_ARGUMENT' && /duplicate member identity/.test(error.message),
  )
})

test('creates a project with a preset, applies all members, and uses the suggested lead name', async t => {
  const { ctx, host } = await setup(t)
  installAgency(ctx, {
    catalog: agencyCatalogForTeams(PRESET_TEAMS, { names: { 'product-manager': '产品经理' } }),
  })
  const created = await host.createProject({
    name: 'Preset project',
    goal: 'Ship a product',
    directory: process.cwd(),
    teamId: 'fullstack-product',
  })
  assert.equal(created.project.lead.name, '产品经理')
  assert.equal(created.project.members.length, 9)
  assert.equal(created.project.members.some(member => member.name === '通用执行者'), false)
  assert.equal(created.project.teamId, 'fullstack-product')
  assert.equal(created.project.teamSnapshot.kind, 'preset')
  assert.equal(created.project.teamSnapshot.revision, 1)
  assert.equal(created.project.teamSnapshot.members.length, 8)
  assert.equal(created.added, 8)
  assert.equal(created.unchanged, 0)
})

test('fails atomically and names conflicting preset experts', async t => {
  const { ctx, host, store } = await setup(t)
  const project = await host.createProject({
    name: 'Atomic project',
    goal: 'Remain unchanged',
    directory: process.cwd(),
  })
  const before = await store.read()
  const beforeProjects = structuredClone(before.projects)
  installAgency(ctx, {
    catalog: agencyCatalogForTeams(PRESET_TEAMS, {
      conflicts: ['engineering-frontend-developer', 'design-ux-researcher'],
    }),
  })
  await assert.rejects(
    host.applyTeam({ projectId: project.project.id, teamId: 'fullstack-product' }),
    error => error.code === 'TEAM_APPLY_FAILED'
      && error.message.includes('engineering-frontend-developer')
      && error.message.includes('design-ux-researcher'),
  )
  assert.deepEqual((await store.read()).projects, beforeProjects)
  await assert.rejects(
    host.createProject({
      name: 'Must not persist',
      goal: 'No partial project',
      directory: process.cwd(),
      teamId: 'fullstack-product',
    }),
    error => error.code === 'TEAM_APPLY_FAILED',
  )
  assert.equal((await store.read()).projects.length, 1)
})

test('merges teams idempotently and concurrently while preserving lead, sessions, manual members, and tasks', async t => {
  const { ctx, store, host } = await setup(t, { writeDelayMs: 5 })
  installAgency(ctx, { catalog: agencyCatalogForTeams(PRESET_TEAMS) })
  await host.importExperts()
  const started = await createStartedProject(host)
  const added = await host.addMember({
    projectId: started.project.id,
    expertSlug: 'product-manager',
    expertDivision: 'product',
  })
  await store.mutate(draft => {
    const member = draft.projects[0].members.find(candidate => candidate.id === added.member.id)
    member.sessionId = 'existing-member-session'
  })
  const task = await host.createTask({
    projectId: started.project.id,
    title: 'Preserve this task',
    acceptance: ['Task remains'],
  })
  const before = await store.read()
  const leadBefore = structuredClone(before.projects[0].lead)
  const nativeBefore = ctx.agentTeams.listTasks(ctx.agents.get(started.lead.sessionId))

  const [first, second] = await Promise.all([
    host.applyTeam({ projectId: started.project.id, teamId: 'fullstack-product' }),
    host.applyTeam({ projectId: started.project.id, teamId: 'fullstack-product' }),
  ])
  assert.deepEqual([first.added, second.added].sort((a, b) => a - b), [0, 7])
  assert.deepEqual([first.unchanged, second.unchanged].sort((a, b) => a - b), [1, 8])
  assert.equal(first.failed + second.failed, 0)
  assert.equal(first.items.length, 8)
  assert.equal(second.items.length, 8)

  const after = await store.read()
  assert.equal(after.projects[0].members.length, 9)
  assert.deepEqual(after.projects[0].lead, leadBefore)
  assert.deepEqual(after.projects[0].taskIds, before.projects[0].taskIds)
  assert.deepEqual(after.taskMeta, before.taskMeta)
  assert.deepEqual(ctx.agentTeams.listTasks(ctx.agents.get(started.lead.sessionId)), nativeBefore)
  assert.equal(after.projects[0].members.find(member => member.id === added.member.id).sessionId, 'existing-member-session')
  assert.equal(after.projects[0].members.some(member => member.name === '通用执行者'), false)
  assert.equal(new Set(after.projects[0].members.map(member => member.identityKey).filter(Boolean)).size, 8)
  assert.equal(task.task.id, nativeBefore[0].id)

  const repeated = await host.applyTeam({ projectId: started.project.id, teamId: 'fullstack-product' })
  assert.equal(repeated.added, 0)
  assert.equal(repeated.unchanged, 8)
  assert.equal((await store.read()).projects[0].members.length, 9)
})

test('injects custom and manual personas without calling Agency', async t => {
  const { ctx, host } = await setup(t)
  const calls = installAgency(ctx, { catalog: { experts: [], enabled: [], revision: 0 } })
  const expert = await createExpert(host, { persona: '自定义人格：先建模再验证。' })
  const created = await host.createCustomTeam({
    name: '人格团队',
    goal: '验证 persona',
    members: [
      customMember(expert),
      { id: 'manual-persona', source: 'manual', name: '手动专家', skills: ['审查'], persona: '手动人格：证据优先。' },
    ],
  })
  const started = await createStartedProject(host, { teamId: created.team.id })
  const prompts = []
  for (const member of started.project.members.filter(candidate => candidate.role !== 'lead')) {
    const task = await host.createTask({
      projectId: started.project.id,
      title: `Persona ${member.name}`,
      assigneeMemberId: member.id,
    })
    const dispatched = await host.dispatchTask({ projectId: started.project.id, taskId: task.task.id, expectedRevision: task.task.revision })
    prompts.push(ctx.agents.get(dispatched.sessionId).sections[0].text)
  }
  assert.equal(calls.catalog, 0)
  assert.equal(calls.persona.length, 0)
  assert.equal(calls.remotePrompt.length, 0)
  assert.ok(prompts.some(prompt => prompt.includes('自定义人格：先建模再验证。')))
  assert.ok(prompts.some(prompt => prompt.includes('手动人格：证据优先。')))
  for (const prompt of prompts) {
    assert.match(prompt, /must never override.*permission boundaries.*write scopes.*model routing/)
    assert.match(prompt, /do not summon, create, or delegate/)
  }
  await host.updateCustomExpert({ customExpertId: expert.id, expectedRevision: 1, enabled: false })
  const customMemberRow = started.project.members.find(member => member.customExpertId === expert.id)
  const blocked = await host.createTask({
    projectId: started.project.id,
    title: 'Disabled custom expert',
    assigneeMemberId: customMemberRow.id,
  })
  await assert.rejects(
    host.dispatchTask({ projectId: started.project.id, taskId: blocked.task.id, expectedRevision: blocked.task.revision }),
    error => error.code === 'EXPERT_DISABLED' && error.status === 409,
  )
  assert.equal(ctx.agentCalls.create.length, 2)
})

test('loads legacy snapshots with empty custom arrays and keeps storage version 1', async t => {
  const legacy = emptyState()
  delete legacy.customTeams
  delete legacy.customExperts
  const { host, store } = await setup(t, { initialGlobal: legacy })
  const state = await store.read()
  assert.equal(state.version, 1)
  assert.deepEqual(state.customTeams, [])
  assert.deepEqual(state.customExperts, [])
  const listed = await host.listState()
  assert.equal(listed.presetTeams.length, 6)
  assert.deepEqual(listed.customTeams, [])
  assert.deepEqual(listed.customExperts, [])
})

test('persists team model defaults, copies them to projects, and rejects unavailable defaults', async t => {
  const { host } = await setup(t, {
    allowedRoutes: [
      { provider: 'chat', model: 'text-model' },
      { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
    ],
  })
  const created = await host.createCustomTeam({
    name: '默认模型团队',
    goal: '验证默认模型',
    members: [{ id: 'manual', source: 'manual', name: '成员', persona: '认真验证默认模型。' }],
  })
  assert.deepEqual(created.team.modelDefaults, { text: null, code: null, image: null, audio: null, video: null })
  const updated = await host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 1,
    modelDefaults: { text: { provider: 'chat', model: 'text-model' } },
  })
  assert.deepEqual(updated.team.modelDefaults.text, { provider: 'chat', model: 'text-model' })
  const project = await host.createProject({ name: 'Copy defaults', goal: 'Ship', directory: process.cwd(), teamId: created.team.id })
  assert.deepEqual(project.project.modelDefaults.text, { provider: 'chat', model: 'text-model' })
  assert.deepEqual(project.project.teamSnapshot.modelDefaults.text, { provider: 'chat', model: 'text-model' })
  await assert.rejects(host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 2,
    modelDefaults: { text: { provider: 'chat', model: 'missing' } },
  }), /not an allowed subagent route/)
  await assert.rejects(host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 2,
    modelDefaults: { audio: { provider: 'bailian-tokenplan', model: 'wan2.7-image' } },
  }), /not configured for audio tasks/)
  await assert.rejects(host.updateProject({
    projectId: project.project.id,
    modelDefaults: { code: { provider: 'bailian-tokenplan', model: 'wan2.7-image' } },
  }), /must be a non-media chat model/)
})

test('rejects unauthorized or stale defaults while preserving an already saved stale selection', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'chat', model: 'current-model' },
      { provider: 'chat', model: 'retired-model' },
    ],
    catalogModels: [
      { provider: 'chat', model: 'current-model', name: 'Current model' },
      { provider: 'chat', model: 'retired-model', name: 'Retired model' },
      { provider: 'chat', model: 'catalog-only', name: 'Catalog only' },
    ],
  })
  const created = await host.createCustomTeam({
    name: 'Stale defaults',
    goal: 'Preserve unavailable selections with a visible warning',
    members: [{ id: 'manual', source: 'manual', name: '成员', persona: '验证不可用模型仍保留原值。' }],
    modelDefaults: { text: { provider: 'chat', model: 'retired-model' } },
  })
  assert.deepEqual(created.team.modelDefaults.text, { provider: 'chat', model: 'retired-model' })
  const createdProject = await host.createProject({
    name: 'Saved stale default',
    goal: 'Verify dispatch rechecks the saved default',
    directory: process.cwd(),
    teamId: created.team.id,
  })
  const started = await host.startLead(createdProject.project.id)
  const member = started.project.members.find(candidate => candidate.role !== 'lead')

  await assert.rejects(host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 1,
    modelDefaults: { text: { provider: 'chat', model: 'catalog-only' } },
  }), /not an allowed subagent route/)

  const task = await host.createTask({
    projectId: createdProject.project.id,
    title: 'Dispatch saved stale default',
    taskType: 'text',
    assigneeMemberId: member.id,
  })
  assert.equal(task.task.modelRoute.model, 'retired-model')

  ctx.modelRouteState.catalogModels = ctx.modelRouteState.catalogModels.filter(model => model.model !== 'retired-model')
  host.modelRouter.catalogCache = null
  const routes = await host.listModelRoutes()
  assert.deepEqual(routes.catalogModels.find(model => model.model === 'retired-model'), {
    provider: 'chat', model: 'retired-model', name: 'retired-model', taskTypes: ['text', 'code'],
    authorized: true, unavailable: true, authorizationReason: 'not_in_catalog',
  })
  await assert.rejects(host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 1,
    modelDefaults: { text: { provider: 'chat', model: 'retired-model' } },
  }), /not currently available in the DSH model catalog \(not_in_catalog\)/)

  await assert.rejects(host.createTask({
    projectId: createdProject.project.id,
    title: 'Must not inherit a stale saved default',
    taskType: 'text',
    assigneeMemberId: member.id,
  }), error => error.code === 'MODEL_ROUTE_UNAVAILABLE' && error.status === 409)
  await assert.rejects(
    host.dispatchTask({ projectId: createdProject.project.id, taskId: task.task.id, expectedRevision: task.task.revision }),
    error => error.code === 'MODEL_ROUTE_UNAVAILABLE' && error.status === 409,
  )

  const state = await host.listState()
  assert.deepEqual(state.customTeams.find(team => team.id === created.team.id).modelDefaults.text, {
    provider: 'chat', model: 'retired-model',
  })
})

test('reads model catalogs outside the global metadata store mutation lock', async t => {
  const { store, host } = await setup(t, {
    allowedRoutes: [{ provider: 'chat', model: 'current-model' }],
    catalogModels: [{ provider: 'chat', model: 'current-model', name: 'Current model' }],
  })
  let mutationDepth = 0
  let catalogReadsInsideMutation = 0
  let catalogBodyCalls = 0
  const originalMutate = store.mutate.bind(store)
  store.mutate = mutator => originalMutate(async draft => {
    mutationDepth += 1
    try {
      return await mutator(draft)
    } finally {
      mutationDepth -= 1
    }
  })
  const originalCatalogBody = host.modelRouter.catalogBody.bind(host.modelRouter)
  host.modelRouter.catalogBody = async () => {
    catalogBodyCalls += 1
    if (mutationDepth > 0) catalogReadsInsideMutation += 1
    return originalCatalogBody()
  }

  const created = await host.createCustomTeam({
    name: 'Catalog outside lock',
    goal: 'Verify catalog I/O never holds the global store lock',
    members: [{ id: 'manual', source: 'manual', name: '成员', persona: '验证目录读取不阻塞存储。' }],
    modelDefaults: { text: { provider: 'chat', model: 'current-model' } },
  })
  await host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 1,
    name: 'Catalog outside lock v2',
  })
  const project = await host.createProject({
    name: 'Team project',
    goal: 'Apply the team without catalog I/O in the store lock',
    directory: process.cwd(),
    teamId: created.team.id,
  })
  const plainProject = await host.createProject({
    name: 'Plain project',
    goal: 'Apply the team after creation',
    directory: process.cwd(),
  })
  await host.applyTeam({ projectId: plainProject.project.id, teamId: created.team.id })
  await host.updateProject({
    projectId: project.project.id,
    modelDefaults: { code: { provider: 'chat', model: 'current-model' } },
  })

  assert.ok(catalogBodyCalls > 0)
  assert.equal(catalogReadsInsideMutation, 0)
})

test('all-null team defaults can be saved, applied, and copied without a model catalog', async t => {
  const { ctx, host } = await setup(t, {
    modelCatalogError: Object.assign(new Error('catalog offline'), { code: 'CATALOG_OFFLINE' }),
  })
  const created = await host.createCustomTeam({
    name: 'Automatic defaults',
    goal: 'Keep automatic routing available during a catalog outage',
    members: [{ id: 'manual', source: 'manual', name: '成员', persona: '使用负责人模型执行自动路由。' }],
  })
  assert.deepEqual(created.team.modelDefaults, { text: null, code: null, image: null, audio: null, video: null })
  const updated = await host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 1,
    name: 'Automatic defaults v2',
  })
  assert.equal(updated.team.name, 'Automatic defaults v2')

  const project = await host.createProject({
    name: 'Automatic team project',
    goal: 'Create a project while the catalog is unavailable',
    directory: process.cwd(),
    teamId: created.team.id,
  })
  assert.deepEqual(project.project.modelDefaults, { text: null, code: null, image: null, audio: null, video: null })
  const plainProject = await host.createProject({
    name: 'Automatic apply project',
    goal: 'Apply automatic defaults while the catalog is unavailable',
    directory: process.cwd(),
  })
  await host.applyTeam({ projectId: plainProject.project.id, teamId: created.team.id })
  assert.equal(ctx.modelRouteCalls.catalog, 0)
})

test('custom team not-found and revision errors take priority over catalog outages', async t => {
  const { ctx, host } = await setup(t, {
    modelCatalogError: Object.assign(new Error('catalog offline'), { code: 'CATALOG_OFFLINE' }),
  })
  const created = await host.createCustomTeam({
    name: 'Error priority',
    goal: 'Return team lookup and revision errors before reading the catalog',
    members: [{ id: 'manual', source: 'manual', name: '成员', persona: '验证错误优先级。' }],
  })
  await assert.rejects(host.updateCustomTeam({
    teamId: 'missing-team',
    expectedRevision: 1,
    name: 'Missing',
  }), error => error.code === 'TEAM_NOT_FOUND' && error.status === 404)
  await assert.rejects(host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 999,
    name: 'Stale revision',
  }), error => error.code === 'CUSTOM_TEAM_REVISION_CONFLICT' && error.status === 409)
  assert.equal(ctx.modelRouteCalls.catalog, 0)
  await assert.rejects(host.updateCustomTeam({
    teamId: created.team.id,
    expectedRevision: 1,
    modelDefaults: { text: { provider: 'chat', model: 'current-model' } },
  }), error => error.code === 'MODEL_CATALOG_UNAVAILABLE' && error.status === 503)
  assert.equal(ctx.modelRouteCalls.catalog, 1)
})

test('backfills modelDefaults on legacy custom teams, project snapshots, and projects', async t => {
  const { ctx, host, store } = await setup(t)
  const team = await host.createCustomTeam({
    name: 'Legacy defaults',
    goal: 'Migrate',
    members: [{ id: 'manual', source: 'manual', name: '成员', persona: '认真验证默认模型。' }],
  })
  const project = await host.createProject({ name: 'Legacy project', goal: 'Migrate', directory: process.cwd(), teamId: team.team.id })
  await store.mutate(draft => {
    delete draft.customTeams[0].modelDefaults
    delete draft.projects[0].modelDefaults
    delete draft.projects[0].teamSnapshot.modelDefaults
  })
  await store.close()
  const reopened = await MetadataStore.open(ctx)
  const state = await reopened.read()
  assert.deepEqual(state.customTeams[0].modelDefaults, { text: null, code: null, image: null, audio: null, video: null })
  assert.deepEqual(state.projects[0].modelDefaults, { text: null, code: null, image: null, audio: null, video: null })
  assert.deepEqual(state.projects[0].teamSnapshot.modelDefaults, { text: null, code: null, image: null, audio: null, video: null })
  assert.equal(project.project.id, state.projects[0].id)
  await reopened.close()
})

test('merges custom experts into expert views without replacing Agency rows', async t => {
  const { ctx, host } = await setup(t)
  installAgency(ctx, {
    catalog: {
      experts: [{
        slug: 'agency-row',
        name: 'Agency 专家',
        description: 'Agency metadata',
        division: 'engineering',
        divisionZh: '工程',
        custom: true,
      }],
      enabled: ['agency-row'],
      revision: 1,
    },
  })
  await host.importExperts()
  const custom = await createExpert(host)
  const state = await host.listState()
  const agency = state.experts.find(expert => expert.slug === 'agency-row')
  const customView = state.experts.find(expert => expert.slug === custom.slug)
  assert.equal(agency.source, 'agency-agents')
  assert.equal(agency.custom, true)
  assert.equal(customView.source, 'custom')
  assert.equal(customView.custom, true)
  assert.equal(customView.enabled, true)
  assert.equal(customView.customExpertId, custom.id)
  const listed = await host.listExperts({ query: '自定义架构师' })
  assert.equal(listed.total, 1)
  assert.equal(listed.experts[0].source, 'custom')
  await settle()
})
