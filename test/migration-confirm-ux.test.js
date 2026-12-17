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

const migrationDialogSource = extractTopLevelFunction('ProjectMigrationDialog')
const confirmPhaseSource = migrationDialogSource.match(/^      \} else if \(phase === 'confirm'\) \{[\s\S]*?^      \} else \{/m)?.[0]
assert.ok(confirmPhaseSource, 'ProjectMigrationDialog must render a confirmation phase')

function extractArrowFunction(name, { async = true } = {}) {
  const asyncKeyword = async ? 'async ' : ''
  const match = migrationDialogSource.match(new RegExp(`^      const ${name} = ${asyncKeyword}\\([\\s\\S]*?^      \\};`, 'm'))
  assert.ok(match, `ProjectMigrationDialog must define ${name}`)
  return match[0]
}

function loadArrowFunction(name, context, options) {
  vm.runInNewContext(`${extractArrowFunction(name, options)}\nthis.__${name} = ${name};`, context)
  return context[`__${name}`]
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

function loadMigrationErrorFunctions() {
  const { zhCN } = loadLocales()
  const declarations = [
    extractTopLevelConst('ERROR_CODE_KEYS'),
    'const zhCN = __zhCN;',
    ...['translate', 'migrationServerMessages', 'migrationServerWarnings', 'localizeMigrationError', 'errorFromBody', 'parseResponse']
      .map(name => extractTopLevelFunction(name)),
  ]
  const context = { __zhCN: zhCN }
  vm.runInNewContext(`${declarations.join('\n')}\nthis.localizeMigrationError = localizeMigrationError; this.parseResponse = parseResponse;`, context)
  return { zhCN, localizeMigrationError: context.localizeMigrationError, parseResponse: context.parseResponse }
}

test('migration confirmation uses one boolean acknowledgement instead of per-item checkboxes', () => {
  for (const removed of ['confirmations', 'confirmationItems', 'toggleConfirmation', 'allConfirmed']) {
    assert.doesNotMatch(migrationDialogSource, new RegExp(removed, 'i'), `${removed} must be removed`)
  }

  assert.match(migrationDialogSource, /const\s+\[acknowledged,\s*setAcknowledged\]\s*=\s*React\.useState\(false\)/)
  assert.equal([...confirmPhaseSource.matchAll(/type:\s*['"]checkbox['"]/g)].length, 1)
  assert.match(migrationDialogSource, /checked:\s*acknowledged\b/)
  assert.match(migrationDialogSource, /setAcknowledged\(event\.target\.checked\)/)
  assert.match(confirmPhaseSource, /migrationConfirmAcknowledge/)
  assert.match(extractArrowFunction('resetInspection', { async: false }), /setAcknowledged\(false\)/)
  assert.match(extractArrowFunction('inspectDirectory'), /setAcknowledged\(false\)/)
  assert.match(confirmPhaseSource, /resetInspection\(\);\s*setPhase\('select'\)/)
})

test('the confirmation risk area retains all five original migration limitations', () => {
  const riskArea = confirmPhaseSource.match(/className:\s*['"]at-migration-risk['"][\s\S]*?h\('label'/)?.[0]
  assert.ok(riskArea, 'the confirmation phase must render a dedicated migration risk area')
  assert.match(riskArea, /migrationConfirmRiskTitle/)
  for (const key of [
    'migrationConfirmNoFiles',
    'migrationConfirmProjects',
    'migrationConfirmTaskIds',
    'migrationConfirmTaskStates',
    'migrationConfirmContext',
  ]) {
    assert.match(riskArea, new RegExp(`['"]${key}['"]`), `${key} must remain visible in the risk area`)
  }

  const riskStyle = clientSource.match(/^\.at-migration-risk\{[^}]+\}/m)?.[0]
  assert.ok(riskStyle, 'the migration risk area must have dedicated styles')
  assert.match(riskStyle, /--dsw-alias-state-warn-primary/)
  assert.doesNotMatch(riskStyle, /--dsw-alias-state-error-primary/)
})

test('migration risk copy avoids internal task-state identifiers in both locales', () => {
  const { zhCN, en } = loadLocales()
  for (const [name, locale] of Object.entries({ zhCN, en })) {
    for (const key of [
      'migrationConfirmNoFiles',
      'migrationConfirmProjects',
      'migrationConfirmTaskIds',
      'migrationConfirmTaskStates',
      'migrationConfirmContext',
    ]) {
      assert.equal(typeof locale[key], 'string', `${name} must define ${key}`)
      assert.doesNotMatch(locale[key], /in_progress|completed|pending/i, `${name}.${key} must use user-facing copy`)
    }
  }
})

test('localizeMigrationError shows known Chinese reasons, server details, warnings, and error codes', () => {
  const { zhCN, localizeMigrationError } = loadMigrationErrorFunctions()
  const message = localizeMigrationError({
    code: 'SESSION_CLONE_FAILED',
    serverMessage: '服务端消息',
    serverDetail: '服务端详情',
    serverWarnings: ['迁移会话日志已保留', '服务端消息'],
  }, key => key)
  const lines = message.split('\n')
  assert.equal(lines[0], zhCN.migrationErrorSessionClone)
  assert.ok(lines.includes(zhCN.migrationErrorServerDetail.replace('{message}', '服务端消息')))
  assert.ok(lines.includes(zhCN.migrationErrorServerDetail.replace('{message}', '服务端详情')))
  assert.equal(lines.filter(line => line === zhCN.migrationErrorServerWarning.replace('{message}', '迁移会话日志已保留')).length, 1)
  assert.equal(lines.at(-1), zhCN.migrationErrorCode.replace('{code}', 'SESSION_CLONE_FAILED'))
})

test('localizeMigrationError preserves unknown server messages instead of hiding them as a generic error', () => {
  const { zhCN, localizeMigrationError } = loadMigrationErrorFunctions()
  const message = localizeMigrationError({
    code: 'FUTURE_MIGRATION_ERROR',
    serverMessage: '服务端返回了新的失败原因',
    serverWarnings: ['仍有会话活动'],
  }, key => key)
  assert.equal(message.split('\n')[0], '服务端返回了新的失败原因')
  assert.match(message, /服务端警告：仍有会话活动/)
  assert.match(message, /错误码：FUTURE_MIGRATION_ERROR/)
  assert.doesNotMatch(message, new RegExp(zhCN.error_general))
})

test('localizeMigrationError uses the Chinese network-error message and retains the code', () => {
  const { zhCN, localizeMigrationError } = loadMigrationErrorFunctions()
  const message = localizeMigrationError({ code: 'NETWORK_ERROR', message: 'Failed to fetch' }, key => key)
  assert.deepEqual(message.split('\n'), [
    zhCN.error_network,
    zhCN.migrationErrorCode.replace('{code}', 'NETWORK_ERROR'),
  ])
})

test('parseResponse preserves and deduplicates server warnings from error responses', async () => {
  const { parseResponse } = loadMigrationErrorFunctions()
  const response = {
    ok: false,
    status: 500,
    json: async () => ({
      ok: false,
      warnings: ['顶层警告', '重复警告'],
      error: {
        code: 'MIGRATION_STATE_LOST',
        message: '服务端消息',
        detail: { message: '嵌套详情' },
        warnings: ['嵌套警告', '重复警告'],
      },
    }),
  }
  await assert.rejects(parseResponse(response, key => key), error => {
    assert.equal(error.code, 'MIGRATION_STATE_LOST')
    assert.equal(error.serverMessage, '服务端消息')
    assert.equal(error.serverDetail, '嵌套详情')
    assert.deepEqual([...error.serverWarnings], ['顶层警告', '重复警告', '嵌套警告'])
    return true
  })
})

test('the acknowledgement label is non-empty in both Chinese and English locales', () => {
  const { zhCN, en } = loadLocales()
  for (const [name, locale] of Object.entries({ zhCN, en })) {
    assert.equal(typeof locale.migrationConfirmAcknowledge, 'string', `${name} must define migrationConfirmAcknowledge`)
    assert.ok(locale.migrationConfirmAcknowledge.trim(), `${name} acknowledgement text must not be empty`)
  }
})

test('startMigration returns without side effects until the risks are acknowledged', async () => {
  const startSource = extractArrowFunction('startMigration')
  assert.match(startSource, /!acknowledged/)
  assert.match(confirmPhaseSource, /disabled:\s*pending\s*\|\|\s*!canContinue\s*\|\|\s*!acknowledged/)

  let migrationCalls = 0
  let stateChanges = 0
  const context = {
    pending: false,
    submitLockRef: { current: false },
    inspection: { canonicalPath: '/target' },
    acknowledged: false,
    setSubmitting: () => { stateChanges += 1 },
    setActionError: () => { stateChanges += 1 },
    setPhase: () => { stateChanges += 1 },
    onMigrate: () => { migrationCalls += 1 },
  }
  await loadArrowFunction('startMigration', context)()

  assert.equal(migrationCalls, 0)
  assert.equal(stateChanges, 0)
  assert.equal(context.submitLockRef.current, false)
})

test('an acknowledged migration still sends the explicit task-change confirmation', async () => {
  const requests = []
  const phases = []
  const submitting = []
  const context = {
    pending: false,
    submitLockRef: { current: false },
    inspection: { canonicalPath: '/target' },
    acknowledged: true,
    project: { id: 'source-project' },
    migrationId: 'migration-1',
    t: key => key,
    translate: (_t, key) => key,
    setSubmitting: value => submitting.push(value),
    setActionError: () => {},
    setPhase: value => phases.push(value),
    setResult: () => {},
    onMigrate: async request => {
      requests.push(request)
      return { targetProjectId: 'copy-project' }
    },
    mountedRef: { current: true },
    normalizeProjectMigrationResult: value => value,
    localizeError: error => String(error),
  }
  await loadArrowFunction('startMigration', context)()

  assert.match(extractArrowFunction('startMigration'), /confirmTaskChanges:\s*true/)
  assert.deepEqual(JSON.parse(JSON.stringify(requests)), [{
    projectId: 'source-project',
    directory: '/target',
    migrationId: 'migration-1',
    confirmTaskChanges: true,
  }])
  assert.deepEqual(phases, ['running', 'success'])
  assert.deepEqual(submitting, [true, false])
  assert.equal(context.submitLockRef.current, false)
})

test('preflight blockers and the back-to-edit flow remain enforced', () => {
  assert.match(migrationDialogSource, /const preflightBlockers = inspection \? \[/)
  assert.match(migrationDialogSource, /\.\.\.inspection\.blockers/)
  assert.match(migrationDialogSource, /!preflightBlockers\.length/)
  assert.match(confirmPhaseSource, /className:\s*['"]at-migration-blockers['"]/)
  assert.match(confirmPhaseSource, /migrationBackEdit/)
  assert.match(confirmPhaseSource, /resetInspection\(\);\s*setPhase\('select'\)/)

  const errors = []
  const phases = []
  const context = {
    pending: false,
    inspection: { canonicalPath: '/target' },
    canContinue: false,
    migrationId: 'migration-1',
    t: key => key,
    translate: (_t, key) => key,
    setActionError: key => errors.push(key),
    setPhase: value => phases.push(value),
    setMigrationId: () => assert.fail('a blocked preflight must not allocate a migration id'),
  }
  loadArrowFunction('continueToConfirm', context, { async: false })()

  assert.deepEqual(errors, ['migrationPreflightBlocked'])
  assert.deepEqual(phases, [])
})

test('rollback remains guarded and targets the copied project with the same migration id', async () => {
  const requestSource = extractArrowFunction('requestRollback', { async: false })
  assert.match(requestSource, /!result/)
  assert.match(requestSource, /!result\.rollbackAvailable/)
  assert.match(requestSource, /rollbackComplete/)

  const blockedConfirmations = []
  loadArrowFunction('requestRollback', {
    pending: false,
    result: { rollbackAvailable: false },
    rollbackComplete: false,
    setActionError: () => {},
    setConfirmingRollback: value => blockedConfirmations.push(value),
  }, { async: false })()
  assert.deepEqual(blockedConfirmations, [])

  const allowedConfirmations = []
  loadArrowFunction('requestRollback', {
    pending: false,
    result: { rollbackAvailable: true },
    rollbackComplete: false,
    setActionError: () => {},
    setConfirmingRollback: value => allowedConfirmations.push(value),
  }, { async: false })()
  assert.deepEqual(allowedConfirmations, [true])

  const requests = []
  const state = []
  const context = {
    rollingBack: false,
    submitLockRef: { current: false },
    result: { targetProjectId: 'copy-project' },
    migrationId: 'migration-1',
    setRollingBack: value => state.push(['rollingBack', value]),
    setActionError: () => {},
    onRollback: async request => requests.push(request),
    mountedRef: { current: true },
    setRollbackComplete: value => state.push(['complete', value]),
    setConfirmingRollback: value => state.push(['confirming', value]),
    localizeError: error => String(error),
  }
  await loadArrowFunction('confirmRollback', context)()

  assert.deepEqual(JSON.parse(JSON.stringify(requests)), [{ projectId: 'copy-project', migrationId: 'migration-1' }])
  assert.deepEqual(state, [
    ['rollingBack', true],
    ['complete', true],
    ['confirming', false],
    ['rollingBack', false],
  ])
  assert.match(migrationDialogSource, /onConfirm:\s*confirmRollback/)
  assert.match(migrationDialogSource, /onClick:\s*requestRollback/)
})
