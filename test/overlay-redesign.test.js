import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const stylesheet = clientSource.match(/const stylesheet = `([\s\S]*?)`;/)?.[1]
const themeTokenStylesheet = await readFile(new URL('./fixtures/dsh-theme-tokens.css', import.meta.url), 'utf8')
assert.ok(stylesheet, 'client.js must define the overlay stylesheet')

function extractTopLevelFunction(name) {
  const match = clientSource.match(new RegExp(`^    (?:async )?function ${name}\\([\\s\\S]*?^    \\}`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function cssRules() {
  return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(match => ({
    selectors: match[1].split(',').map(selector => selector.trim()),
    body: match[2],
  }))
}

function ruleForSelector(selector) {
  const rules = cssRules().filter(rule => rule.selectors.includes(selector))
  assert.equal(rules.length, 1, `${selector} must have one dedicated CSS rule`)
  return rules[0].body
}

function backgroundRuleForSelector(selector) {
  const rules = cssRules()
    .filter(rule => rule.selectors.includes(selector))
    .map(rule => rule.body)
    .filter(body => /(?:^|;)background:/.test(body))
  assert.equal(rules.length, 1, `${selector} must have one background-painting rule`)
  return rules[0]
}

function sharedRuleForSelectors(selectors) {
  const rules = cssRules().filter(rule => selectors.every(selector => rule.selectors.includes(selector)))
  assert.equal(rules.length, 1, `${selectors.join(', ')} must share one CSS rule`)
  return rules[0].body
}

function themeVariables(dark = false) {
  const variables = {}
  for (const match of themeTokenStylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].replace(/\/\*[\s\S]*?\*\//g, '').trim()
    if (selector !== 'body' && !(dark && selector === 'body[data-ds-dark-theme]')) continue
    for (const declaration of match[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      variables[declaration[1]] = declaration[2].trim()
    }
  }
  return variables
}

function resolveCssValue(value, variables, seen = new Set()) {
  const trimmed = value.trim()
  const variable = trimmed.match(/^var\((--[\w-]+)(?:,([\s\S]*))?\)$/)
  if (!variable) return trimmed
  const [, name, fallback] = variable
  assert.ok(!seen.has(name), `theme token ${name} must not be cyclic`)
  if (Object.hasOwn(variables, name)) {
    const nextSeen = new Set(seen)
    nextSeen.add(name)
    return resolveCssValue(variables[name], variables, nextSeen)
  }
  assert.notEqual(fallback, undefined, `theme token ${name} must be defined or have a fallback`)
  return resolveCssValue(fallback, variables, seen)
}

function resolveRgb(value, variables) {
  const resolved = resolveCssValue(value, variables)
  const match = resolved.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/)
  assert.ok(match, `${resolved} must be an opaque rgb color`)
  return match.slice(1).map(Number)
}

function mobileStyleBlockContaining(token) {
  const opener = '@media(max-width:680px){'
  let searchFrom = 0
  while (searchFrom < stylesheet.length) {
    const start = stylesheet.indexOf(opener, searchFrom)
    if (start === -1) break
    const contentStart = start + opener.length
    let depth = 1
    let end = contentStart
    while (end < stylesheet.length && depth > 0) {
      if (stylesheet[end] === '{') depth += 1
      else if (stylesheet[end] === '}') depth -= 1
      end += 1
    }
    assert.equal(depth, 0, 'the mobile media query must be balanced')
    const block = stylesheet.slice(contentStart, end - 1)
    if (block.includes(token)) return block
    searchFrom = end
  }
  assert.fail(`the mobile styles must retain ${token}`)
}

test('dialog, drawer, and migration backdrops are transparent without an active blur', () => {
  const sharedBackdrop = sharedRuleForSelectors([
    '.at-dialog-backdrop',
    '.at-drawer-backdrop',
    '.at-migration-dialog-backdrop',
  ])
  assert.match(sharedBackdrop, /(?:^|;)background:transparent(?:;|$)/)
  assert.doesNotMatch(sharedBackdrop, /backdrop-filter\s*:\s*(?!none\b)[^;]+/)
  assert.doesNotMatch(stylesheet, /\.at-(?:dialog|drawer|migration-dialog)-backdrop[^{}]*\{[^}]*rgba\(/)
})

test('dialog and drawer share the raised surface token and a neutral shadow', () => {
  const sharedOverlay = sharedRuleForSelectors(['.at-dialog', '.at-drawer'])
  assert.match(sharedOverlay, /(?:^|;)--at-surface:var\(--dsw-alias-bg-layer-1,var\(--dsw-alias-bg-base\)\)(?:;|$)/)
  assert.match(sharedOverlay, /(?:^|;)background:var\(--at-surface\)(?:;|$)/)
  assert.doesNotMatch(sharedOverlay, /--dsw-alias-bg-overlay/, 'the gray overlay token must not paint the panel surface')
  for (const token of [
    '--dsw-alias-label-primary',
    '--dsw-alias-border-l2',
    '--dsw-alias-state-idle-primary',
  ]) {
    assert.ok(sharedOverlay.includes(token), `the shared overlay rule must use ${token}`)
  }
  assert.match(sharedOverlay, /(?:^|;)box-shadow:[^;]+color-mix\([^;]+state-idle-primary[^;]+\)/)
})

test('sticky footers and docked errors use the same surface as their dialog', () => {
  for (const selector of ['.at-dialog-footer', '.at-form-error', '.at-import-footer', '.at-team-editor-footer']) {
    const body = backgroundRuleForSelector(selector)
    assert.match(body, /(?:^|;)background:var\(--at-surface\)(?:;|$)/, `${selector} must inherit the panel surface`)
    assert.doesNotMatch(body, /--dsw-alias-bg-overlay/, `${selector} must not use the gray overlay token`)
  }

  const formError = extractTopLevelFunction('FormError')
  assert.match(formError, /className:\s*`at-dialog-error\$\{docked \? ' at-form-error' : ''\}`/)
  assert.match(formError, /role:\s*'alert'/)
})

test('DSH light and dark token values keep bg-overlay visually distinct from raised surfaces', () => {
  const expected = {
    light: {
      base: [255, 255, 255],
      layer1: [255, 255, 255],
      overlay: [233, 236, 242],
    },
    dark: {
      base: [21, 21, 23],
      layer1: [35, 35, 36],
      overlay: [97, 102, 107],
    },
  }

  for (const [scheme, colors] of Object.entries(expected)) {
    const variables = themeVariables(scheme === 'dark')
    const resolved = Object.fromEntries(Object.entries(colors).map(([name]) => [
      name,
      resolveRgb(`var(--dsw-alias-bg-${name === 'layer1' ? 'layer-1' : name})`, variables),
    ]))
    assert.deepEqual(resolved, colors, `${scheme} token values must retain their intended surface semantics`)
    assert.notDeepEqual(resolved.overlay, resolved.layer1, `${scheme} bg-overlay must not be mistaken for the raised surface`)
    assert.notDeepEqual(resolved.overlay, resolved.base, `${scheme} bg-overlay must not be mistaken for the application base`)
    assert.ok(Math.max(...resolved.overlay) - Math.min(...resolved.overlay) <= 12, `${scheme} bg-overlay must remain a neutral gray surface`)
  }
})

test('the overlay surface resolves to bg-layer-1 with a bg-base fallback in both themes', () => {
  const sharedOverlay = sharedRuleForSelectors(['.at-dialog', '.at-drawer'])
  const surface = sharedOverlay.match(/(?:^|;)--at-surface:([^;]+);/)?.[1]
  assert.ok(surface, 'dialog and drawer must define --at-surface')

  for (const [scheme, expected] of Object.entries({
    light: { layer1: [255, 255, 255], base: [255, 255, 255] },
    dark: { layer1: [35, 35, 36], base: [21, 21, 23] },
  })) {
    const variables = themeVariables(scheme === 'dark')
    assert.deepEqual(resolveRgb(surface, variables), expected.layer1)
    delete variables['--dsw-alias-bg-layer-1']
    assert.deepEqual(resolveRgb(surface, variables), expected.base, `${scheme} must fall back to bg-base, never bg-overlay`)
  }
})

test('expanded drawer projects use a brand tint and leading indicator', () => {
  const expanded = ruleForSelector('.at-drawer-project-toggle[aria-expanded="true"]')
  assert.match(expanded, /background:color-mix\(in srgb,var\(--dsw-alias-brand-primary[^;]+7%,transparent\)/)
  assert.match(expanded, /box-shadow:inset 3px 0 0 var\(--dsw-alias-brand-primary/)
})

test('migration risks use warning semantics while blockers remain errors', () => {
  const risk = cssRules()
    .filter(rule => rule.selectors.includes('.at-migration-risk'))
    .map(rule => rule.body)
    .find(body => body.includes('--dsw-alias-state-warn-primary'))
  assert.ok(risk, 'the migration risk area must have warning-colored styles')
  assert.match(risk, /--dsw-alias-state-warn-primary/)
  assert.match(risk, /background:color-mix\(in srgb,var\(--dsw-alias-state-warn-primary[^;]+8%,/)
  assert.match(risk, /var\(--dsw-alias-bg-layer-1,var\(--dsw-alias-bg-base\)\)/)
  assert.doesNotMatch(risk, /--dsw-alias-bg-overlay/)
  assert.match(risk, /color:var\(--dsw-alias-label-primary/)
  assert.doesNotMatch(risk, /--dsw-alias-state-error-primary/)

  const blockers = ruleForSelector('.at-migration-blockers')
  assert.match(blockers, /--dsw-alias-state-error-primary/)
  assert.match(extractTopLevelFunction('ProjectMigrationDialog'), /className:\s*'at-migration-blockers',\s*role:\s*'alert'/)
})

test('mobile overlays retain safe areas, 44px targets, full-screen dialogs, and contained scrolling', () => {
  const mobile = mobileStyleBlockContaining('safe-area-inset-top')
  assert.match(
    mobile,
    /\.at-dialog\.at-import-dialog[^{}]*\{[^}]*height:100vh;height:100dvh;max-height:100vh;max-height:100dvh/,
  )
  assert.match(mobile, /padding-top:calc\(18px \+ env\(safe-area-inset-top,0px\)\)/)
  assert.match(mobile, /padding-bottom:calc\(18px \+ env\(safe-area-inset-bottom,0px\)\)/)
  assert.match(mobile, /#at-team-drawer[^{}]*\{[^}]*padding-left:env\(safe-area-inset-left,0px\)/)
  assert.match(mobile, /#at-team-drawer[^{}]*\{[^}]*padding-right:env\(safe-area-inset-right,0px\)/)
  assert.match(mobile, /\.at-dialog-head \.at-icon-button,\.at-drawer-header \.at-icon-button\{[^}]*width:44px;height:44px;min-width:44px;min-height:44px/)
  assert.match(sharedRuleForSelectors(['.at-dialog', '.at-drawer']), /(?:^|;)overscroll-behavior:contain(?:;|$)/)
})

test('dialog stays accessible while the drawer backdrop is hidden and both expose busy state', () => {
  const dialog = extractTopLevelFunction('Dialog')
  const dialogBackdrop = dialog.match(/return h\('div', \{([\s\S]*?)\}, h\('section'/)?.[1]
  assert.ok(dialogBackdrop, 'Dialog must retain a backdrop node')
  assert.match(dialogBackdrop, /at-dialog-backdrop/)
  assert.doesNotMatch(dialogBackdrop, /'aria-hidden'/, 'the Dialog backdrop must not hide its role=dialog child')
  assert.match(dialog, /role: 'dialog',\s*'aria-modal': true/)
  assert.match(dialog, /'aria-describedby': describedBy/)
  assert.match(dialog, /'aria-busy': busy \? true : undefined/)

  const confirmDialog = extractTopLevelFunction('ConfirmDialog')
  assert.match(confirmDialog, /describedBy: messageId/)
  assert.match(confirmDialog, /className:\s*'at-confirm-copy',\s*id:\s*messageId/)

  const drawer = extractTopLevelFunction('TeamDrawer')
  assert.match(drawer, /className:\s*'at-drawer-backdrop',\s*'aria-hidden': true/)
  assert.match(drawer, /'aria-busy': snapshot\.refreshing \|\| !snapshot\.loaded \? true : undefined/)
})

test('migration phase changes refocus the current content and describe the dialog', () => {
  const migration = extractTopLevelFunction('ProjectMigrationDialog')
  assert.match(migration, /const descriptionId = `\$\{formId\}-description`/)
  assert.match(migration, /focusKey: phase,\s*describedBy: descriptionId/)
  assert.ok((migration.match(/id: descriptionId/g) || []).length >= 4, 'every migration phase must expose its description')
  assert.ok((migration.match(/data-autofocus': 'true'/g) || []).length >= 4, 'every migration phase must provide a focus target')
  assert.match(extractTopLevelFunction('Dialog'), /\}, \[titleId, title, focusKey\]\)/)
})
