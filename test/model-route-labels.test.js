import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')

const translations = {
  modelDefaultsAuthorized: '已授权',
  modelDefaultsUnauthorized: '未授权，请在 Plugins → Subagent 中启用',
  modelDefaultsUnavailable: '不可用',
  modelDefaultsNotInCatalog: '不可用（已不在模型目录中）',
  modelDefaultsCatalogUnavailable: '不可用（模型目录加载失败）',
  modelRouteStatusReady: '已就绪',
  modelRouteStatusUnavailable: '不可用',
  modelRouteStatusUnknown: '未提供',
}

function functionDeclarationCount(name) {
  return [...clientSource.matchAll(new RegExp(`\\bfunction\\s+${name}\\(`, 'g'))].length
}

function extractFunction(name) {
  const match = clientSource.match(new RegExp(`^    function ${name}\\([\\s\\S]*?^    }`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function loadRouteLabelHelpers() {
  const names = [
    'modelRouteDisplayName',
    'modelDefaultsStatusLabel',
    'modelRouteOptionLabel',
    'taskModelRouteStatusLabel',
  ]
  const context = {
    translate: (_t, key) => translations[key] || key,
  }
  vm.runInNewContext(`${names.map(extractFunction).join('\n')}\n${names.map(name => `this.__${name} = ${name};`).join('\n')}`, context)
  return Object.fromEntries(names.map(name => [name, context[`__${name}`]]))
}

test('catalog and task model route status helpers have distinct names', () => {
  assert.equal(functionDeclarationCount('modelDefaultsStatusLabel'), 1)
  assert.equal(functionDeclarationCount('taskModelRouteStatusLabel'), 1)
  assert.equal(functionDeclarationCount('modelRouteStatusLabel'), 0)
})

test('team default model options show catalog authorization instead of a uniform unknown label', () => {
  const { modelRouteOptionLabel } = loadRouteLabelHelpers()
  const base = {
    provider: 'chat',
    model: 'chat-model',
    name: 'Chat model',
    taskTypes: ['text', 'code'],
    authorized: true,
    unavailable: false,
    authorizationReason: 'allowed',
  }
  const labels = [
    modelRouteOptionLabel(null, base),
    modelRouteOptionLabel(null, {
      ...base,
      model: 'catalog-only',
      name: 'Catalog only',
      authorized: false,
      unavailable: true,
      authorizationReason: 'not_allowed',
    }),
    modelRouteOptionLabel(null, {
      ...base,
      model: 'retired-model',
      name: 'Retired model',
      unavailable: true,
      authorizationReason: 'not_in_catalog',
    }),
    modelRouteOptionLabel(null, {
      ...base,
      model: 'broken-model',
      name: 'Broken model',
      unavailable: true,
      authorizationReason: 'catalog_unavailable',
    }),
  ]

  assert.deepEqual(labels, [
    'chat / Chat model（已授权）',
    'chat / Catalog only（未授权，请在 Plugins → Subagent 中启用；不可用）',
    'chat / Retired model（不可用（已不在模型目录中））',
    'chat / Broken model（不可用（模型目录加载失败））',
  ])
  assert.equal(new Set(labels).size, labels.length)
  for (const label of labels) assert.doesNotMatch(label, /未提供/)
})

test('task model route badges retain ready, unavailable, and unknown states', () => {
  const { taskModelRouteStatusLabel } = loadRouteLabelHelpers()
  assert.equal(taskModelRouteStatusLabel(null, null), '未提供')
  assert.equal(taskModelRouteStatusLabel(null, undefined), '未提供')
  assert.equal(taskModelRouteStatusLabel(null, { status: 'ready' }), '已就绪')
  assert.equal(taskModelRouteStatusLabel(null, { status: 'unavailable' }), '不可用')
  assert.equal(taskModelRouteStatusLabel(null, { status: 'unexpected' }), '未提供')
})
