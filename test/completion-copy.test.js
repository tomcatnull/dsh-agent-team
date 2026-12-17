import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const localeSources = Object.fromEntries(await Promise.all(['zh', 'en'].map(async locale => [
  locale,
  await readFile(new URL(`../locale/${locale}.json`, import.meta.url), 'utf8'),
])))

function extractDeclaration(pattern, description) {
  const match = clientSource.match(pattern)
  assert.ok(match, `client.js must define ${description}`)
  return match[0]
}

function loadLocales() {
  const declarations = ['zhCN', 'en'].map(name => extractDeclaration(
    new RegExp(`^    const ${name} = \\{[\\s\\S]*?^    \\};`, 'm'),
    `the ${name} locale`,
  ))
  const context = {}
  vm.runInNewContext(`${declarations.join('\n')}this.zhCN = zhCN; this.en = en;`, context)
  return { zhCN: context.zhCN, en: context.en }
}

function localeValues(locale) {
  return Object.values(locale).filter(value => typeof value === 'string')
}

test('both locales use unambiguous pending lead review copy without 待验收', () => {
  const { zhCN, en } = loadLocales()
  for (const [name, locale] of Object.entries({ zhCN, en })) {
    for (const value of localeValues(locale)) {
      assert.doesNotMatch(value, /待验收/, `${name} must not use the ambiguous 待验收 label`)
    }
  }
  for (const source of Object.values(localeSources)) {
    assert.doesNotMatch(source, /待验收/)
  }
  assert.doesNotMatch(clientSource, /待验收/)
})

test('status, statistics, and card review labels agree in both locales', () => {
  const { zhCN, en } = loadLocales()
  for (const [name, locale, expected] of [
    ['zhCN', zhCN, '待负责人审核'],
    ['en', en, 'Lead review pending'],
  ]) {
    for (const key of ['status_review', 'statsReview', 'reviewPending']) {
      assert.equal(locale[key], expected, `${name}.${key} must use the unified pending lead review label`)
    }
    assert.ok(
      locale.showMetricsHint.toLowerCase().includes(expected.toLowerCase()),
      `${name}.showMetricsHint must describe the same review state`,
    )
  }
})

test('the Kanban done column still contains only tasks whose status is done', () => {
  const taskStatuses = extractDeclaration(
    /^    const TASK_STATUSES = \[[^\n]+\];/m,
    'TASK_STATUSES',
  )
  const kanban = extractDeclaration(
    /^    function Kanban\([\s\S]*?^    \}/m,
    'Kanban',
  )
  const context = {
    h: (type, props, ...children) => ({ type, props, children }),
    TaskCard: task => ({ type: 'TaskCard', props: { task } }),
    EmptyTasksGuide: () => ({ type: 'EmptyTasksGuide' }),
    translate: (_t, key) => key,
    statusLabel: (_t, status) => status,
  }
  vm.runInNewContext(`${taskStatuses}\n${kanban}\nthis.Kanban = Kanban;`, context)

  const tasks = [
    { id: 'review-task', projectId: 'project-1', status: 'review', reviewStatus: 'approved' },
    { id: 'active-task', projectId: 'project-1', status: 'in_progress', reviewStatus: 'approved' },
    { id: 'unknown-task', projectId: 'project-1', status: 'unexpected', reviewStatus: 'approved' },
    { id: 'done-task', projectId: 'project-1', status: 'done', reviewStatus: 'approved' },
  ]
  const tree = context.Kanban({
    project: { id: 'project-1' },
    tasks,
    t: {},
    locale: 'zh-CN',
    onOpenTask: () => {},
    onStartLead: () => {},
    onOpenLead: () => {},
    busy: '',
  })
  const board = tree.children.find(node => node?.props?.className === 'at-board-wrap').children[0]
  const doneColumn = board.children[0].find(column => column.props.key === 'done')
  assert.ok(doneColumn, 'the Kanban board must retain a done column')
  const doneCards = doneColumn.children[1].children[0]
  assert.deepEqual(doneCards.map(card => card.props.task.id), ['done-task'])
})
