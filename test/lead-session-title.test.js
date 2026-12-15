import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { leadSessionTitle } from '../lib/members.js'
import { MetadataStore } from '../lib/store.js'
import { FakeContext } from './helpers/fake-runtime.js'

async function setup(t) {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function createProject(host, name = '示例项目', caller) {
  return host.createProject({
    name,
    goal: '验证负责人会话命名',
    directory: process.cwd(),
  }, caller)
}

async function attachColdLead(ctx, store, project, sessionId) {
  ctx.sessions.set(sessionId, {
    id: sessionId,
    header: { id: sessionId, cwd: project.directory },
    projection: { enabled: false, tasks: [] },
  })
  await store.mutate(draft => {
    const target = draft.projects.find(candidate => candidate.id === project.id)
    target.lead.sessionId = sessionId
    target.members.find(member => member.id === target.lead.memberId).sessionId = sessionId
    return target
  })
}

test('formats Chinese lead session titles and collapses project whitespace', () => {
  assert.equal(leadSessionTitle({ name: '示例项目' }), '【团队负责人】示例项目')
  assert.equal(leadSessionTitle({ name: '  中文\n 项目\t 名  ' }), '【团队负责人】中文 项目 名')
  assert.equal(leadSessionTitle({ name: 'English   project' }), '【团队负责人】English project')
  assert.equal(leadSessionTitle({}), '【团队负责人】')
})

test('truncates lead session titles to 120 Unicode code points without splitting surrogate pairs', () => {
  const title = leadSessionTitle({ name: '🙂'.repeat(200) })
  assert.equal([...title].length, 120)
  assert.ok(title.startsWith('【团队负责人】'))
  assert.equal([...title].at(-1), '🙂')
  assert.equal(title.includes('\uFFFD'), false)
})

test('renames a newly created lead session after persisting its identity', async t => {
  const { ctx, store, host } = await setup(t)
  const created = await createProject(host, '新建\n 项目')
  const controller = ctx.get('sessionController')
  const rename = controller.rename.bind(controller)
  controller.rename = async request => {
    const { project } = await host.storedProject(created.project.id)
    assert.equal(project.lead.sessionId, request.sessionId)
    return rename(request)
  }

  const started = await host.startLead(created.project.id)

  assert.deepEqual(ctx.sessionControllerCalls.rename, [{
    sessionId: started.lead.sessionId,
    title: '【团队负责人】新建 项目',
  }])
  assert.equal(ctx.sessionTitles.get(started.lead.sessionId), '【团队负责人】新建 项目')
  assert.equal(ctx.sessions.get(started.lead.sessionId).title, '【团队负责人】新建 项目')
  const persisted = await store.read()
  assert.equal(persisted.projects[0].lead.sessionId, started.lead.sessionId)
})

test('renames a cold lead session when it is resumed', async t => {
  const { ctx, store, host } = await setup(t)
  const created = await createProject(host, '冷恢复项目')
  const sessionId = 'cold-lead-title-session'
  await attachColdLead(ctx, store, created.project, sessionId)
  ctx.sessionTitles.set(sessionId, '旧标题')
  ctx.sessions.get(sessionId).title = '旧标题'

  const started = await host.startLead(created.project.id)

  assert.equal(started.lead.sessionId, sessionId)
  assert.equal(ctx.agentCalls.resume.length, 1)
  assert.equal(ctx.agentCalls.resume[0].resumeSessionId, sessionId)
  assert.deepEqual(ctx.sessionControllerCalls.rename, [{
    sessionId,
    title: '【团队负责人】冷恢复项目',
  }])
  assert.equal(ctx.sessionTitles.get(sessionId), '【团队负责人】冷恢复项目')
})

test('retries title correction for an already live lead session', async t => {
  const { ctx, host } = await setup(t)
  const root = ctx.createRoot()
  const created = await createProject(host, '已运行项目', root)
  await host.startLead(created.project.id)
  ctx.sessionTitles.set(root.id, '旧标题')
  ctx.sessions.get(root.id).title = '旧标题'

  const started = await host.startLead(created.project.id)

  assert.equal(started.started, false)
  assert.equal(started.lead.sessionId, root.id)
  assert.equal(ctx.sessionControllerCalls.rename.length, 2)
  assert.deepEqual(ctx.sessionControllerCalls.rename.at(-1), {
    sessionId: root.id,
    title: '【团队负责人】已运行项目',
  })
  assert.equal(ctx.sessionTitles.get(root.id), '【团队负责人】已运行项目')
})

test('synchronizes the lead session title when the project name changes', async t => {
  const { ctx, host } = await setup(t)
  const created = await createProject(host, '原项目名')
  const started = await host.startLead(created.project.id)

  const updated = await host.updateProject({
    projectId: created.project.id,
    name: '  新\n 项目   名  ',
  })

  assert.equal(updated.project.name, '新\n 项目   名')
  assert.deepEqual(ctx.sessionControllerCalls.rename.at(-1), {
    sessionId: started.lead.sessionId,
    title: '【团队负责人】新 项目 名',
  })
  assert.equal(ctx.sessionTitles.get(started.lead.sessionId), '【团队负责人】新 项目 名')
  const renameCount = ctx.sessionControllerCalls.rename.length
  await host.updateProject({ projectId: created.project.id, name: updated.project.name })
  assert.equal(ctx.sessionControllerCalls.rename.length, renameCount)
})

test('does not rename a lead session when the project has no session id', async t => {
  const { ctx, host } = await setup(t)
  const created = await createProject(host, '无会话项目')

  const updated = await host.updateProject({ projectId: created.project.id, name: '仍未启动' })

  assert.equal(updated.project.name, '仍未启动')
  assert.equal(updated.project.lead.sessionId, null)
  assert.deepEqual(ctx.sessionControllerCalls.rename, [])
})

test('continues lead startup when renaming the session fails', async t => {
  const { ctx, host } = await setup(t)
  const created = await createProject(host, '改名失败项目')
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  ctx.get('sessionController').rename = async () => { throw new Error('injected lead rename failure') }

  const started = await host.startLead(created.project.id)

  assert.equal(started.lead.live, true)
  assert.equal((await host.getProject(created.project.id)).lead.sessionId, started.lead.sessionId)
  assert.equal(ctx.agents.get(started.lead.sessionId).followups.length, 1)
  assert.ok(warnings.some(message => message.includes('failed to rename lead session')
    && message.includes('injected lead rename failure')))
})

test('continues lead startup when session rename is unavailable', async t => {
  const { ctx, host } = await setup(t)
  const created = await createProject(host, '缺少改名服务')
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  ctx.services.delete('sessionController')

  const started = await host.startLead(created.project.id)

  assert.equal(started.lead.live, true)
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(ctx.agents.get(started.lead.sessionId).followups.length, 1)
  assert.ok(warnings.some(message => message.includes('sessionController.rename is unavailable')
    && message.includes('lead session')))
})

test('continues a cold project rename when session rename fails', async t => {
  const { ctx, store, host } = await setup(t)
  const created = await createProject(host, '冷会话原项目名')
  const sessionId = 'cold-project-rename-session'
  await attachColdLead(ctx, store, created.project, sessionId)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const controller = ctx.get('sessionController')
  controller.rename = async request => {
    ctx.sessionControllerCalls.rename.push(request)
    throw new Error('injected cold rename failure')
  }

  const updated = await host.updateProject({ projectId: created.project.id, name: '冷会话新项目名' })

  assert.equal(updated.project.name, '冷会话新项目名')
  assert.equal(updated.project.lead.sessionId, sessionId)
  assert.equal(updated.project.lead.live, false)
  assert.deepEqual(ctx.sessionControllerCalls.rename, [{
    sessionId,
    title: '【团队负责人】冷会话新项目名',
  }])
  assert.ok(warnings.some(message => message.includes('failed to rename lead session')
    && message.includes('injected cold rename failure')))
})

test('corrects old titles for existing live lead sessions on plugin load', async t => {
  const { ctx, host } = await setup(t)
  const root = ctx.createRoot()
  const created = await createProject(host, '加载时旧标题', root)
  ctx.sessionTitles.set(root.id, '旧标题')
  ctx.sessions.get(root.id).title = '旧标题'

  await host.renameExistingLeadSessions()

  assert.deepEqual(ctx.sessionControllerCalls.rename, [{
    sessionId: root.id,
    title: '【团队负责人】加载时旧标题',
  }])
  assert.equal(ctx.sessionTitles.get(root.id), '【团队负责人】加载时旧标题')
  assert.equal(ctx.sessions.get(root.id).title, '【团队负责人】加载时旧标题')
  assert.equal(ctx.agents.get(root.id), root)
  assert.equal((await host.getProject(created.project.id)).lead.sessionId, root.id)
})

test('skips cold, stale, and archived lead sessions during load-time title repair', async t => {
  const { ctx, store, host } = await setup(t)
  const cold = await createProject(host, '冷会话跳过')
  await attachColdLead(ctx, store, cold.project, 'cold-load-title-session')
  const stale = await createProject(host, '失效会话跳过')
  await store.mutate(draft => {
    const target = draft.projects.find(project => project.id === stale.project.id)
    target.lead.sessionId = 'missing-load-title-session'
    target.lead.live = true
    return target
  })
  const archivedRoot = ctx.createRoot()
  const archived = await createProject(host, '归档会话跳过', archivedRoot)
  ctx.get('workspaceRegistry').archivedSessionIds.push(archivedRoot.id)

  await host.renameExistingLeadSessions()

  assert.deepEqual(ctx.sessionControllerCalls.rename, [])
  assert.equal(ctx.agentCalls.resume.length, 0)
  assert.equal(ctx.agentCalls.create.length, 0)
  assert.equal(ctx.agents.get(archivedRoot.id), archivedRoot)
  assert.equal((await host.getProject(archived.project.id)).lead.sessionId, archivedRoot.id)
})

test('continues load-time title repair when one project fails', async t => {
  const { ctx, host } = await setup(t)
  const failedRoot = ctx.createRoot()
  const failed = await createProject(host, '失败项目', failedRoot)
  const healthyRoot = ctx.createRoot()
  const healthy = await createProject(host, '健康项目', healthyRoot)
  const warnings = []
  ctx.logger.warn = message => warnings.push(message)
  const renameLeadSession = host.renameLeadSession.bind(host)
  host.renameLeadSession = async (sessionId, project) => {
    if (project.id === failed.project.id) throw new Error('injected existing lead rename failure')
    return renameLeadSession(sessionId, project)
  }

  await host.renameExistingLeadSessions()

  assert.equal(ctx.sessionControllerCalls.rename.length, 1)
  assert.deepEqual(ctx.sessionControllerCalls.rename[0], {
    sessionId: healthyRoot.id,
    title: '【团队负责人】健康项目',
  })
  assert.equal(ctx.sessionTitles.get(healthyRoot.id), '【团队负责人】健康项目')
  assert.ok(warnings.some(message => message.includes('failed to rename existing lead session')
    && message.includes(failed.project.id)
    && message.includes('injected existing lead rename failure')))
})
