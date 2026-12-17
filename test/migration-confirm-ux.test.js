import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')

function extractTopLevelFunction(name) {
  const match = clientSource.match(new RegExp(`^    function ${name}\\([\\s\\S]*?^    \\}`, 'm'))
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
  assert.match(riskStyle, /--dsw-alias-state-error-primary/)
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
