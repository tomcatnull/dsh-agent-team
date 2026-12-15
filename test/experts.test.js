import assert from 'node:assert/strict'
import test from 'node:test'
import { EXPERT_DIVISIONS, mergeImportedExperts, normalizeExpertCatalog } from '../lib/experts.js'
import { TeamHost } from '../lib/host.js'
import { MetadataStore } from '../lib/store.js'
import { completeMemberAgent, FakeContext, installAgency, settle } from './helpers/fake-runtime.js'

const DIVISION_ZH = {
  academic: '学术',
  company: '公司经营',
  design: '设计',
  engineering: '工程',
  finance: '金融',
  'game-development': '游戏开发',
  gis: '地理信息',
  healthcare: '医疗健康',
  hr: '人力资源',
  legal: '法务',
  marketing: '市场营销',
  'paid-media': '付费媒体',
  product: '产品',
  'project-management': '项目管理',
  research: '研究',
  sales: '销售',
  security: '安全',
  'spatial-computing': '空间计算',
  specialized: '专业',
  support: '支持',
  'supply-chain': '供应链',
  testing: '测试',
}

function makeExpert(index, overrides = {}) {
  const division = EXPERT_DIVISIONS[index % EXPERT_DIVISIONS.length]
  return {
    slug: `expert-${index}`,
    name: `专家${String(index).padStart(3, '0')}`,
    nameEn: `Expert ${index}`,
    description: `领域说明${index}`,
    descriptionEn: `Domain description ${index}`,
    emoji: '🧩',
    division,
    divisionZh: DIVISION_ZH[division],
    custom: false,
    avatar: index % 36,
    conflict: false,
    ...overrides,
  }
}

function makeCatalog(count = 331, duplicates = 0) {
  const experts = Array.from({ length: count }, (_, index) => makeExpert(index))
  for (let index = 0; index < duplicates; index += 1) {
    experts.push(structuredClone(experts[index % count]))
  }
  return { experts, enabled: experts.slice(0, 3).map(expert => expert.slug), revision: 17 }
}

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function createStartedProject(host) {
  const created = await host.createProject({
    name: 'Expert project',
    goal: 'Verify expert import and dispatch',
    directory: process.cwd(),
  })
  return host.startLead(created.project.id)
}

async function addExpertMember(host, project, slug = 'expert-0', division = 'academic') {
  return host.addMember({ projectId: project.id, expertSlug: slug, expertDivision: division })
}

test('normalizes, deduplicates, and sorts 331 Agency experts by division and Chinese name', () => {
  const normalized = normalizeExpertCatalog(makeCatalog(331, 12))
  assert.equal(normalized.experts.length, 331)
  assert.equal(new Set(normalized.experts.map(expert => expert.slug)).size, 331)
  assert.deepEqual([...new Set(normalized.experts.map(expert => expert.division))], EXPERT_DIVISIONS)
  assert.equal(normalized.experts[0].enabled, true)
  assert.equal(normalized.experts[3].enabled, false)
  assert.equal(new Set(normalized.experts.map(expert => expert.importedAt)).size, 1)
  assert.ok(Number.isFinite(Date.parse(normalized.experts[0].importedAt)))

  const existing = [{ ...normalized.experts[0], name: '旧名', importedAt: '2026-01-01T00:00:00.000Z' }]
  const merged = mergeImportedExperts(existing, normalized.experts)
  assert.equal(merged.length, 331)
  assert.equal(merged[0].name, normalized.experts[0].name)
  assert.equal(merged[0].importedAt, '2026-01-01T00:00:00.000Z')
})

test('imports the full catalog, upserts metadata, and preserves importedAt', async t => {
  const { ctx, store, host } = await setup(t)
  const catalog = makeCatalog(331, 8)
  installAgency(ctx, { catalog, version: '1.4.7' })
  const first = await host.importExperts()
  assert.equal(first.experts.length, 331)
  assert.deepEqual(Object.keys(first.experts[0]).sort(), [
    'avatar',
    'conflict',
    'custom',
    'description',
    'descriptionEn',
    'division',
    'divisionZh',
    'emoji',
    'enabled',
    'importedAt',
    'name',
    'nameEn',
    'slug',
  ])
  assert.deepEqual(first.expertImport, {
    source: 'agency-agents',
    version: '1.4.7',
    revision: 17,
    importedAt: first.expertImport.importedAt,
    count: 331,
  })
  const importedAt = first.experts[0].importedAt
  catalog.experts[0].description = '更新后的中文领域说明'
  catalog.revision = 18
  const second = await host.importExperts()
  assert.equal(second.experts[0].description, '更新后的中文领域说明')
  assert.equal(second.experts[0].importedAt, importedAt)
  assert.equal(second.expertImport.revision, 18)
  assert.equal((await store.read()).experts.length, 331)
  assert.equal(ctx.backend.global.experts.length, 331)
})

test('returns AGENCY_UNAVAILABLE without losing state and retries when Agency arrives later', async t => {
  const { ctx, store, host } = await setup(t)
  await assert.rejects(
    host.importExperts(),
    error => error.code === 'AGENCY_UNAVAILABLE' && error.status === 503,
  )
  const failed = await store.read()
  assert.deepEqual(failed.experts, [])
  assert.equal(failed.expertImport.source, 'agency-agents')
  assert.equal(failed.expertImport.errorCode, 'AGENCY_UNAVAILABLE')
  assert.match(failed.expertImport.error, /agencyAgentsLibrary is unavailable/)

  installAgency(ctx, { catalog: makeCatalog(1) })
  const state = await host.listState()
  assert.equal(state.experts.length, 332)
  assert.equal(state.expertImport.count, 332)
  assert.equal(state.expertImport.error, undefined)
  assert.equal(state.expertImport.errorCode, undefined)
})

test('records AGENCY_CATALOG_INVALID when Agency returns a malformed catalog', async t => {
  const { ctx, store, host } = await setup(t)
  installAgency(ctx, { catalog: { experts: 'invalid', enabled: [], revision: 0 } })
  await assert.rejects(
    host.importExperts(),
    error => error.code === 'AGENCY_CATALOG_INVALID' && error.status === 502,
  )
  const state = await store.read()
  assert.equal(state.expertImport.errorCode, 'AGENCY_CATALOG_INVALID')
  assert.match(state.expertImport.error, /invalid expert catalog/)
})

test('adds Chinese expert members idempotently and rejects new conflicting members', async t => {
  const { ctx, store, host } = await setup(t)
  const catalog = makeCatalog(2)
  catalog.experts[1].conflict = true
  installAgency(ctx, { catalog })
  await host.importExperts()
  const { project } = await createStartedProject(host)

  const added = await host.addMember({
    projectId: project.id,
    expertSlug: 'expert-0',
    expertDivision: 'academic',
    name: '忽略手动名称',
  })
  const member = added.member
  assert.equal(member.name, '专家000')
  assert.equal(member.role, '学术')
  assert.deepEqual(member.skills, ['学术'])
  assert.equal(member.expertSlug, 'expert-0')
  assert.equal(member.expertSource, 'agency-agents')
  assert.equal(member.expertEmoji, '🧩')
  assert.equal(member.expertDivision, 'academic')
  assert.equal(member.expertDivisionZh, '学术')
  assert.equal(member.expertDescription, '领域说明0')

  const repeated = await host.addMember({
    projectId: project.id,
    expert: { slug: 'expert-0', division: 'academic' },
  })
  assert.equal(repeated.member.id, member.id)
  assert.equal(repeated.project.members.filter(candidate => candidate.expertSlug === 'expert-0').length, 1)

  const manual = await host.addMember({ projectId: project.id, name: '手动成员', role: 'reviewer', skills: ['testing'] })
  assert.equal(manual.member.name, '手动成员')
  assert.equal(manual.member.expertSlug, undefined)

  await assert.rejects(
    addExpertMember(host, project, 'expert-1', 'company'),
    error => error.code === 'EXPERT_CONFLICT' && error.status === 409,
  )
  await assert.rejects(
    addExpertMember(host, project, 'missing-expert'),
    error => error.code === 'EXPERT_NOT_FOUND' && error.status === 404,
  )
})

test('prepends the Chinese persona to dispatch and caches it per division and slug', async t => {
  const { ctx, store, host } = await setup(t)
  const calls = installAgency(ctx, {
    catalog: makeCatalog(1),
    prompts: new Map([['expert-0', '你是中文工程专家，请给出可验证实现。']]),
  })
  await host.importExperts()
  const { project } = await createStartedProject(host)
  const { member } = await addExpertMember(host, project)
  for (const title of ['First expert task', 'Second expert task']) {
    const created = await host.createTask({
      projectId: project.id,
      title,
      assigneeMemberId: member.id,
    })
    const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
    if (title === 'First expert task') {
      completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({ criteriaIds: [], evidence: 'First delivery' }))
      await settle()
      await store.idle()
    }
  }
  assert.equal(calls.persona.length, 1)
  assert.deepEqual([...host.expertPrompts.keys()], ['agency:academic:expert-0'])
  assert.deepEqual(calls.persona[0], { slug: 'expert-0', division: 'academic', locale: 'zh' })
  for (const row of (await host.getProject(project.id)).members.filter(candidate => candidate.id === member.id)) {
    const text = ctx.agents.get(row.sessionId).sections[0].text
    assert.match(text, /你是中文工程专家/)
    assert.match(text, /do not summon, create, or delegate/)
  }
})

test('falls back to the Remote persona service when the Host persona service is absent', async t => {
  const { ctx, host } = await setup(t)
  const calls = installAgency(ctx, {
    catalog: makeCatalog(1),
    remoteOnly: true,
    prompts: new Map([['expert-0', ' Remote 中文人格 ']]),
  })
  await host.importExperts()
  assert.equal(calls.remoteCatalog, 1)
  const { project } = await createStartedProject(host)
  const { member } = await addExpertMember(host, project)
  const created = await host.createTask({ projectId: project.id, title: 'Remote persona', assigneeMemberId: member.id })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  assert.equal(calls.remotePrompt.length, 1)
  assert.match(ctx.agents.get(dispatched.sessionId).sections[0].text, /Remote 中文人格/)
})

test('uses the expert description and logs the reason when both persona services fail', async t => {
  const { ctx, host } = await setup(t)
  installAgency(ctx, { catalog: makeCatalog(1), personaError: new Error('persona unavailable') })
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  await host.importExperts()
  const { project } = await createStartedProject(host)
  const { member } = await addExpertMember(host, project)
  const created = await host.createTask({ projectId: project.id, title: 'Fallback persona', assigneeMemberId: member.id })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  assert.equal(dispatched.task.status, 'in_progress')
  assert.match(ctx.agents.get(dispatched.sessionId).sections[0].text, /领域说明0/)
  assert.ok(warnings.some(message => message.includes('persona unavailable') && message.includes('description fallback')))
})

test('keeps historical expert members but rejects new dispatch after an Agency conflict', async t => {
  const { ctx, host } = await setup(t)
  const catalog = makeCatalog(1)
  installAgency(ctx, { catalog })
  await host.importExperts()
  const { project } = await createStartedProject(host)
  const { member } = await addExpertMember(host, project)
  catalog.experts[0].conflict = true
  await host.importExperts()
  assert.equal((await host.getProject(project.id)).members.find(candidate => candidate.id === member.id).expertSlug, 'expert-0')
  const created = await host.createTask({ projectId: project.id, title: 'Conflict warning', assigneeMemberId: member.id })
  await assert.rejects(
    host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision }),
    error => error.code === 'EXPERT_CONFLICT' && error.status === 409,
  )
  assert.equal(ctx.agentCalls.create.length, 0)
})
