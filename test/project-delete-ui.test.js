import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')

function extractTopLevelFunction(name) {
  const match = clientSource.match(new RegExp(`^    (?:async )?function ${name}\\([\\s\\S]*?^    \\}`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function extractTopLevelConst(name) {
  const match = clientSource.match(new RegExp(`^    const ${name} = Object\\.freeze\\(\\{[\\s\\S]*?^    \\}\\);`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function loadLocales() {
  const declarations = ['zhCN', 'en'].map(name => {
    const match = clientSource.match(new RegExp(`^    const ${name} = \\{[\\s\\S]*?^    \\};`, 'm'))
    assert.ok(match, `client.js must define the ${name} locale`)
    return match[0]
  })
  const context = {}
  vm.runInNewContext(`${declarations.join('\n')}\nthis.zhCN = zhCN; this.en = en;`, context)
  return { zhCN: context.zhCN, en: context.en }
}

function loadDeleteEligibility() {
  const names = ['projectDirectoryMigration', 'isMigrationSourceProject', 'isProjectReadOnly', 'projectDeleteEligibility']
  const context = {}
  vm.runInNewContext(`${names.map(extractTopLevelFunction).join('\n')}\nthis.projectDeleteEligibility = projectDeleteEligibility; this.isProjectReadOnly = isProjectReadOnly;`, context)
  return context
}

function loadErrorFunctions() {
  const context = { translate: (_t, key) => key }
  const declarations = [
    extractTopLevelConst('ERROR_CODE_KEYS'),
    extractTopLevelConst('PROJECT_DELETE_BLOCKER_KEYS'),
    extractTopLevelFunction('localizeError'),
    extractTopLevelFunction('errorFromBody'),
    extractTopLevelFunction('parseResponse'),
  ]
  vm.runInNewContext(`${declarations.join('\n')}\nthis.localizeError = localizeError; this.errorFromBody = errorFromBody; this.parseResponse = parseResponse;`, context)
  return context
}

const emptyProject = () => ({
  id: 'project-1',
  status: 'active',
  lead: { sessionId: null, live: false },
  members: [{ sessionId: null, teamOwnerSessionId: null, runtime: { live: false, running: false } }],
  taskIds: [],
})

test('both locales define the complete project deletion copy', () => {
  const { zhCN, en } = loadLocales()
  const keys = [
    'projectDelete',
    'projectDeleteConfirmTitle',
    'projectDeleteConfirmMessage',
    'projectDeleteConfirm',
    'projectDeleting',
    'projectDeleted',
    'projectDeleteWarnings',
    'projectDeleteConfirmRequired',
    'projectDeleteBlockedNotMigrated',
    'projectDeleteBlockedRunning',
    'projectDeleteBlockedTasks',
    'projectDeleteBlockedNativeState',
  ]
  for (const [name, locale] of Object.entries({ zhCN, en })) {
    for (const key of keys) {
      assert.equal(typeof locale[key], 'string', `${name} must define ${key}`)
      assert.ok(locale[key].trim(), `${name}.${key} must not be empty`)
    }
  }
  for (const text of ['团队列表', '归档', '磁盘目录', 'Session 日志', '不可恢复']) {
    assert.ok(zhCN.projectDeleteConfirmMessage.includes(text), `Chinese confirmation must mention ${text}`)
  }
  for (const text of ['team list', 'archives', 'project directory', 'Session logs', 'cannot be undone']) {
    assert.ok(en.projectDeleteConfirmMessage.includes(text), `English confirmation must mention ${text}`)
  }
})

test('migrated source detection accepts superseded state and migratedToProjectId', () => {
  const { isProjectReadOnly } = loadDeleteEligibility()
  assert.equal(isProjectReadOnly({ directoryMigration: { state: 'superseded' } }), true)
  assert.equal(isProjectReadOnly({ migratedToProjectId: 'copy-1' }), true)
  assert.equal(isProjectReadOnly({ directoryMigration: { state: 'activated', sourceProjectId: 'source-1' }, id: 'copy-1' }), false)
})

test('delete eligibility allows migrated sources and completely unstarted empty projects', () => {
  const { projectDeleteEligibility } = loadDeleteEligibility()
  assert.deepEqual(JSON.parse(JSON.stringify(projectDeleteEligibility(emptyProject(), []))), { allowed: true, reasonKey: '' })
  assert.deepEqual(JSON.parse(JSON.stringify(projectDeleteEligibility({
    ...emptyProject(),
    status: 'paused',
    taskIds: ['task-1'],
    lead: { sessionId: 'lead-1', live: false },
    directoryMigration: { state: 'superseded' },
  }, [{ id: 'task-1' }]))), { allowed: true, reasonKey: '' })
  assert.deepEqual(JSON.parse(JSON.stringify(projectDeleteEligibility({
    ...emptyProject(),
    status: 'paused',
    taskIds: ['task-1'],
    migratedToProjectId: 'copy-1',
  }, [{ id: 'task-1' }]))), { allowed: true, reasonKey: '' })
  assert.deepEqual(JSON.parse(JSON.stringify(projectDeleteEligibility({
    ...emptyProject(),
    status: 'paused',
    taskIds: ['task-1'],
    lead: { sessionId: 'lead-1', live: true, running: false, status: 'idle' },
    members: [{ sessionId: 'member-1', live: true, runtime: { live: true, running: false, status: 'idle' } }],
    directoryMigration: { state: 'superseded' },
  }, [{ id: 'task-1' }]))), { allowed: true, reasonKey: '' })
})

test('delete eligibility blocks running, taskful, started, migrating, and unknown projects with reasons', () => {
  const { projectDeleteEligibility } = loadDeleteEligibility()
  const cases = [
    [{ ...emptyProject(), lead: { sessionId: 'lead-1', live: true, running: true } }, [], 'projectDeleteBlockedRunning'],
    [{ ...emptyProject(), lead: { sessionId: 'lead-1', live: true, status: 'running' } }, [], 'projectDeleteBlockedRunning'],
    [{ ...emptyProject(), members: [{ sessionId: null, runtime: { live: true, running: true } }] }, [], 'projectDeleteBlockedRunning'],
    [{ ...emptyProject(), members: [{ sessionId: null, live: true, status: 'running' }] }, [], 'projectDeleteBlockedRunning'],
    [{ ...emptyProject(), members: [{ sessionId: null, runtime: { live: true, status: 'running' } }] }, [], 'projectDeleteBlockedRunning'],
    [{ ...emptyProject(), taskIds: ['task-1'] }, [], 'projectDeleteBlockedTasks'],
    [{ ...emptyProject() }, [{ id: 'task-1' }], 'projectDeleteBlockedTasks'],
    [{ ...emptyProject(), nativeStateError: { code: 'NATIVE_STATE_UNAVAILABLE' } }, [], 'projectDeleteBlockedNativeState'],
    [{ ...emptyProject(), lead: { sessionId: 'lead-1', live: false } }, [], 'projectDeleteBlockedNotMigrated'],
    [{ ...emptyProject(), lead: { sessionId: 'lead-1', live: true, status: 'idle' } }, [], 'projectDeleteBlockedNotMigrated'],
    [{ ...emptyProject(), directoryMigration: { state: 'activated', sourceProjectId: 'source-1' } }, [], 'projectDeleteBlockedNotMigrated'],
    [{ ...emptyProject(), status: 'completed' }, [], 'projectDeleteBlockedNotMigrated'],
  ]
  for (const [project, tasks, reasonKey] of cases) {
    assert.deepEqual(JSON.parse(JSON.stringify(projectDeleteEligibility(project, tasks))), { allowed: false, reasonKey })
  }
})

test('overview cards and project details expose a small danger delete action with blocked reasons', () => {
  const overview = extractTopLevelFunction('Overview')
  const detail = extractTopLevelFunction('ProjectDetail')
  for (const source of [overview, detail]) {
    assert.match(source, /projectDeleteEligibility/)
    assert.match(source, /small:\s*true,\s*variant:\s*'danger'/)
    assert.match(source, /translate\(t,\s*'projectDelete'\)/)
    assert.match(source, /onDeleteProject\(project\)/)
    assert.match(source, /deleteEligibility\.allowed/)
    assert.match(source, /'aria-describedby':\s*deleteEligibility\.allowed \? undefined : deleteHintId/)
  }
})

test('delete confirmation keeps Dialog accessibility, busy state, and inline errors', () => {
  const confirm = extractTopLevelFunction('ConfirmDialog')
  assert.match(confirm, /describedBy:\s*messageId/)
  assert.match(confirm, /className:\s*'at-confirm-copy',\s*id:\s*messageId/)
  assert.match(confirm, /h\(FormError,\s*\{\s*message:\s*error,\s*id:\s*errorId\s*\}\)/)
  assert.match(confirm, /h\(Button,\s*\{\s*variant:\s*'danger',\s*busy,\s*onClick:\s*onConfirm\s*\}/)
  assert.match(confirm, /disabled:\s*busy/)
})

test('workbench posts explicit confirmation, refreshes, and returns deleted details to overview', () => {
  const workbench = extractTopLevelFunction('Workbench')
  assert.match(workbench, /'deleteProject'/)
  assert.match(workbench, /\{\s*projectId,\s*confirm:\s*true\s*\}/)
  assert.match(workbench, /const refreshed = await refresh\(true\)/)
  assert.match(workbench, /result\.deleted === true/)
  assert.match(workbench, /return \(result && result\.deleted === true\) \|\| !stillPresent \? \{ kind: 'overview' \} : current/)
  assert.match(workbench, /dialog && dialog\.kind === 'deleteProject' && dialogProject \? h\(ConfirmDialog/)
  assert.match(workbench, /action === 'deleteProject' && isMigrationSourceProject\(targetProject\)/)
  assert.match(workbench, /isProjectReadOnly\(targetProject\) && !deleteMigratedSource/)
})

test('delete blockers preserve details.reason and localize every host reason', async () => {
  const { localizeError, parseResponse } = loadErrorFunctions()
  const response = {
    ok: false,
    status: 409,
    json: async () => ({
      ok: false,
      error: {
        code: 'PROJECT_DELETE_BLOCKED',
        message: 'blocked',
        details: { reason: 'has_tasks' },
      },
    }),
  }
  const error = await parseResponse(response, key => key).catch(value => value)
  assert.equal(error.code, 'PROJECT_DELETE_BLOCKED')
  assert.equal(error.deleteReason, 'has_tasks')
  const reasons = {
    not_migrated: 'projectDeleteBlockedNotMigrated',
    running: 'projectDeleteBlockedRunning',
    has_tasks: 'projectDeleteBlockedTasks',
    native_state_unknown: 'projectDeleteBlockedNativeState',
  }
  for (const [reason, key] of Object.entries(reasons)) {
    assert.equal(localizeError({ code: 'PROJECT_DELETE_BLOCKED', deleteReason: reason }, key => key), key)
  }
  assert.equal(localizeError({ code: 'PROJECT_DELETE_CONFIRM_REQUIRED' }, key => key), 'projectDeleteConfirmRequired')
  assert.equal(localizeError({ code: 'PROJECT_NOT_FOUND' }, key => key), 'error_not_found')
})

test('sidebar project filtering remains independent from project deletion', () => {
  const drawerProjects = extractTopLevelFunction('drawerProjects')
  assert.match(drawerProjects, /settings\.drawer\.projectScope === 'all' \|\| project\.status === 'active'/)
  assert.doesNotMatch(drawerProjects, /deleteProject|projectDelete/)
})
