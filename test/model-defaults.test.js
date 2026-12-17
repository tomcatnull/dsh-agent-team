import assert from 'node:assert/strict'
import test from 'node:test'
import { createProjectShell } from '../lib/import.js'
import { cloneModelDefaults, emptyModelDefaults, normalizeModelDefaults } from '../lib/model-defaults.js'
import { clonePresetTeams } from '../lib/team-presets.js'

test('normalizes missing defaults, preserves nulls, and clones selections independently', () => {
  assert.deepEqual(emptyModelDefaults(), { text: null, code: null, image: null, audio: null, video: null })
  assert.deepEqual(normalizeModelDefaults(undefined), emptyModelDefaults())
  const source = { text: { provider: ' chat ', model: ' 文本模型 ' }, code: null }
  const normalized = normalizeModelDefaults(source)
  assert.deepEqual(normalized, {
    text: { provider: 'chat', model: '文本模型' },
    code: null,
    image: null,
    audio: null,
    video: null,
  })
  const cloned = cloneModelDefaults(normalized)
  cloned.text.model = 'changed'
  assert.equal(normalized.text.model, '文本模型')
  assert.notEqual(normalized.text, cloned.text)
})

test('rejects unknown keys, malformed selections, and ill-formed Unicode without splitting characters', () => {
  assert.throws(() => normalizeModelDefaults({ unknown: null }), /unknown modelDefaults key/)
  assert.throws(() => normalizeModelDefaults({ text: { provider: 'chat', model: 'model', extra: true } }), /unknown modelDefaults.text key/)
  assert.throws(() => normalizeModelDefaults({ text: [] }), /must be null or an object/)
  assert.throws(() => normalizeModelDefaults({ text: { provider: '', model: 'model' } }), /must not be empty/)
  assert.throws(() => normalizeModelDefaults({ text: { provider: 'chat', model: '\ud800' } }), /well-formed Unicode/)
  const emoji = '🧠'.repeat(200)
  assert.equal(normalizeModelDefaults({ text: { provider: emoji, model: emoji } }).text.provider, emoji)
})

test('project shells and preset outputs always carry complete empty defaults', () => {
  const project = createProjectShell({ name: 'Shell', goal: 'Goal', directory: process.cwd(), directoryKey: process.cwd() })
  assert.deepEqual(project.modelDefaults, emptyModelDefaults())
  const selected = createProjectShell({
    name: 'Shell',
    goal: 'Goal',
    directory: process.cwd(),
    directoryKey: process.cwd(),
    modelDefaults: { code: { provider: 'chat', model: 'coder' } },
  })
  assert.deepEqual(selected.modelDefaults.code, { provider: 'chat', model: 'coder' })
  for (const team of clonePresetTeams()) assert.deepEqual(team.modelDefaults, emptyModelDefaults())
})
