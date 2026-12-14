import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  BUNDLED_EXPERT_CATALOG,
  BUNDLED_EXPERTS,
  BUNDLED_PERSONAS,
} from '../lib/bundled-experts.js'
import { PRESET_TEAMS } from '../lib/team-presets.js'

const EXPERT_FIELDS = [
  'avatar',
  'conflict',
  'custom',
  'description',
  'descriptionEn',
  'division',
  'divisionZh',
  'emoji',
  'enabled',
  'name',
  'nameEn',
  'persona',
  'slug',
]

test('bundled expert JSON parses and matches the exported catalog', async () => {
  const parsed = JSON.parse(
    await readFile(new URL('../data/experts.json', import.meta.url), 'utf8'),
  )
  assert.equal(parsed.source, 'agency-agents')
  assert.equal(parsed.version, '1.4.7')
  assert.equal(parsed.experts.length, 331)
  assert.deepEqual(parsed, BUNDLED_EXPERT_CATALOG)
  assert.deepEqual(BUNDLED_EXPERTS, parsed.experts)
})

test('contains 331 unique, enabled experts with complete metadata', () => {
  assert.equal(BUNDLED_EXPERTS.length, 331)
  assert.equal(new Set(BUNDLED_EXPERTS.map(expert => expert.slug)).size, 331)

  for (const expert of BUNDLED_EXPERTS) {
    assert.deepEqual(Object.keys(expert).sort(), EXPERT_FIELDS)
    assert.equal(expert.enabled, true)
    assert.equal(expert.custom, false)
    assert.equal(typeof expert.conflict, 'boolean')
    assert.ok(expert.avatar === null || Number.isInteger(expert.avatar))
    for (const field of ['slug', 'name', 'nameEn', 'division', 'divisionZh']) {
      assert.equal(typeof expert[field], 'string')
      assert.notEqual(expert[field].trim(), '')
    }
    assert.equal(typeof expert.description, 'string')
    assert.equal(typeof expert.descriptionEn, 'string')
    assert.equal(typeof expert.emoji, 'string')
    assert.equal(typeof expert.persona, 'string')
    assert.notEqual(expert.persona.trim(), '')
    assert.equal(Object.hasOwn(expert, 'importedAt'), false)
  }
})

test('exports every non-empty persona by division and slug', () => {
  assert.ok(BUNDLED_PERSONAS instanceof Map)
  assert.equal(BUNDLED_PERSONAS.size, 331)
  for (const expert of BUNDLED_EXPERTS) {
    const persona = BUNDLED_PERSONAS.get(`${expert.division}:${expert.slug}`)
    assert.equal(persona, expert.persona)
    assert.notEqual(persona.trim(), '')
  }
})

test('all six preset teams resolve every member to a bundled expert and persona', () => {
  assert.equal(PRESET_TEAMS.length, 6)
  const expertsBySlug = new Map(BUNDLED_EXPERTS.map(expert => [expert.slug, expert]))

  for (const team of PRESET_TEAMS) {
    assert.ok(team.members.length > 0)
    for (const member of team.members) {
      const expert = expertsBySlug.get(member.expertSlug)
      assert.ok(expert, `${team.id} is missing bundled expert ${member.expertSlug}`)
      assert.equal(expert.division, member.expertDivision)
      const persona = BUNDLED_PERSONAS.get(`${member.expertDivision}:${member.expertSlug}`)
      assert.equal(typeof persona, 'string')
      assert.notEqual(persona.trim(), '')
    }
  }
})
