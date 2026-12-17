import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import { isGenericExecutor, memberDocPath, selectExecutorReplacement, taskSessionTitle } from '../lib/members.js'
import { dispatchInstruction, initialLeadInstruction, leadSystemPrompt, migrationLeadInstruction } from '../lib/prompt.js'
import { MetadataStore } from '../lib/store.js'
import { FakeContext } from './helpers/fake-runtime.js'

test('recognizes only the legacy identity-less generic executor', () => {
  const generic = { id: 'executor', name: '通用执行者', role: 'member', skills: [] }
  assert.equal(isGenericExecutor(generic), true)
  assert.equal(isGenericExecutor({ ...generic, role: 'lead' }), false)
  assert.equal(isGenericExecutor({ ...generic, name: '其他执行者' }), false)
  for (const field of ['source', 'expertSlug', 'customExpertId', 'identityKey', 'teamSource']) {
    assert.equal(isGenericExecutor({ ...generic, [field]: 'identified' }), false)
    assert.equal(isGenericExecutor({ ...generic, [field]: '' }), true)
  }
})

test('formats task session titles and collapses member and task whitespace', () => {
  assert.equal(taskSessionTitle({ name: 'Worker' }, { subject: 'Implement feature' }), '【团队任务】Worker的Implement feature')
  assert.equal(
    taskSessionTitle({ name: '  前端\n 工程师  ' }, { subject: ' 实现\r\n 页面   交互 ' }),
    '【团队任务】前端 工程师的实现 页面 交互',
  )
  assert.equal(taskSessionTitle({ name: '测试工程师' }, { subject: '回归验证' }), '【团队任务】测试工程师的回归验证')
})

test('truncates task session titles to 120 characters without splitting surrogate pairs', () => {
  const title = taskSessionTitle({ name: '工程师' }, { subject: '🙂'.repeat(200) })
  assert.equal([...title].length, 120)
  assert.ok(title.startsWith('【团队任务】工程师的'))
  assert.equal([...title].at(-1), '🙂')
})

test('builds stable sanitized document paths for lead, Agency, custom, and manual members', () => {
  const project = { lead: { memberId: 'lead-1' } }
  assert.equal(memberDocPath({ id: 'lead-1', role: 'lead' }, project), 'docs/agents/lead.md')
  assert.equal(memberDocPath({ id: 'lead-1', role: 'coordinator' }, project), 'docs/agents/lead.md')
  assert.equal(memberDocPath({
    id: 'agency-1',
    source: 'agency',
    expertDivision: 'Engineering/Team',
    expertSlug: 'Frontend Developer',
  }, project), 'docs/agents/engineering-team-frontend-developer.md')
  assert.equal(memberDocPath({
    id: 'custom-1',
    source: 'custom',
    customExpertId: 'custom/id',
    expertSlug: 'ignored-for-custom-path',
  }, project), 'docs/agents/custom-custom-id.md')
  assert.equal(memberDocPath({ id: 'member 1', role: 'member' }, project), 'docs/agents/member-member-1.md')
  const manualLeadPath = memberDocPath({ id: 'manual-lead', role: 'lead' }, project)
  const otherManualLeadPath = memberDocPath({ id: 'manual-lead-2', role: 'lead' }, project)
  assert.equal(manualLeadPath, 'docs/agents/member-manual-lead.md')
  assert.equal(otherManualLeadPath, 'docs/agents/member-manual-lead-2.md')
  assert.equal(new Set([
    memberDocPath({ id: 'lead-1', role: 'lead' }, project),
    manualLeadPath,
    otherManualLeadPath,
  ]).size, 3)
  assert.equal(memberDocPath({
    id: 'legacy-agency',
    teamSource: 'agency',
    expertDivision: 'design',
    expertSlug: '../ux/researcher',
  }, project), 'docs/agents/design-ux-researcher.md')
})

test('scores replacement members by task category and falls back to senior development', () => {
  const candidates = [
    { id: 'junior', name: 'Junior', role: '开发', skills: ['开发'] },
    { id: 'tester', name: '测试工程师', role: '测试', skills: ['测试', '回归', '验收'] },
    { id: 'product', name: '产品经理', role: '产品', skills: ['需求', '文档', '产品'] },
    { id: 'frontend', name: '前端开发', role: '前端', skills: ['前端', 'React'] },
    { id: 'backend', name: '后端开发', role: '后端', skills: ['后端', 'API'] },
    { id: 'mobile', name: '移动开发', role: '移动端', skills: ['Android', 'iOS'] },
    { id: 'senior', name: '高级开发', role: '架构', skills: ['架构', '工程规范'] },
  ]
  const cases = [
    ['执行回归测试', '覆盖核心流程', 'tester'],
    ['编写需求文档', '补充产品说明', 'product'],
    ['实现前端页面', '完成交互', 'frontend'],
    ['实现后端接口', '完成服务', 'backend'],
    ['实现移动端页面', '适配手机', 'mobile'],
    ['整理未知工作', '没有领域关键词', 'senior'],
  ]
  for (const [subject, description, expected] of cases) {
    assert.equal(selectExecutorReplacement({ subject, description }, { taskType: 'code' }, candidates).id, expected)
  }
  assert.equal(selectExecutorReplacement({ subject: '未知工作', description: '' }, {}, candidates.slice(0, 1)).id, 'junior')
})

test('adds document ownership to lead and dispatch prompts', () => {
  const project = { id: 'project-1', name: 'Docs', goal: 'Document work', directory: process.cwd() }
  const member = { id: 'member-1', name: 'Writer', role: 'member', skills: [] }
  const task = { id: 'task-1', subject: 'Write docs', description: 'Document the change', writeScopes: [] }
  const prompt = dispatchInstruction(project, task, member, [], null, 'docs/agents/member-member-1.md')
  assert.match(prompt, /docs\/agents\/member-member-1\.md/)
  assert.match(prompt, /task summary, modified files, tests\/evidence, and any blockers or handoff/)
  assert.match(prompt, /Do not write or modify any other member's document/)
  assert.match(prompt, /The lead may write only docs\/agents\/lead\.md/)
  assert.match(prompt, /evidence.*explicitly references/)
  assert.match(leadSystemPrompt(project), /never create or rely on a generic executor/)
  assert.match(leadSystemPrompt(project), /You may write only docs\/agents\/lead\.md/)
  assert.match(leadSystemPrompt(project), /Testing members are responsible for executing validation, recording test evidence, and satisfying acceptance criteria/)
  assert.match(leadSystemPrompt(project), /overall review and final acceptance; never substitute for testing members or fabricate validation results/)
  assert.match(initialLeadInstruction(project), /each non-lead member must write only their own assigned docs\/agents path/)
  assert.match(initialLeadInstruction(project), /you perform overall review and final acceptance and must not replace testing members or fabricate validation results/)
  assert.match(prompt, /If you are a testing member, execute the validation yourself and record actual test evidence/)
  assert.match(prompt, /the Team Lead performs overall review and final acceptance/)
})

test('lead prompts reject completion until native completion, acceptance, and approval gates all pass', () => {
  const project = {
    id: 'project-1',
    name: 'Completion semantics',
    goal: 'Use the same completion gate as the board',
    directory: process.cwd(),
    migrationSourceProjectId: 'source-project',
  }
  const prompts = [
    leadSystemPrompt(project),
    initialLeadInstruction(project),
    migrationLeadInstruction(project),
  ]
  for (const prompt of prompts) {
    assert.match(prompt, /a submitted delivery, all acceptance items marked done, or passing tests do not by themselves mean the task is complete/)
    assert.match(prompt, /native status="completed" is insufficient without review approval/)
    assert.match(prompt, /Only native status="completed" AND at least one acceptance criterion with every item done AND reviewStatus="approved" counts as completed\/done/)
    assert.match(prompt, /reviewStatus is pending, changes_requested, or none/)
    assert.match(prompt, /never as completed\/done/)
    assert.match(prompt, /never submit an outcome="completed" project report/)
  }
})

test('returns docPath in project output without persisting it', async t => {
  const ctx = new FakeContext()
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn' })
  t.after(() => host.dispose())
  const created = await host.createProject({ name: 'Path output', goal: 'Do not persist paths', directory: process.cwd() })
  assert.equal(created.project.members[0].docPath, 'docs/agents/lead.md')
  const stored = await store.read()
  assert.equal(Object.hasOwn(stored.projects[0].members[0], 'docPath'), false)
})
