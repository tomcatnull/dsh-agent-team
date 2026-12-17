import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const stylesheet = clientSource.match(/const stylesheet = `([\s\S]*?)`;/)?.[1]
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

function sharedRuleForSelectors(selectors) {
  const rules = cssRules().filter(rule => selectors.every(selector => rule.selectors.includes(selector)))
  assert.equal(rules.length, 1, `${selectors.join(', ')} must share one CSS rule`)
  return rules[0].body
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

test('dialog and drawer share theme tokens and a neutral overlay shadow', () => {
  const sharedOverlay = sharedRuleForSelectors(['.at-dialog', '.at-drawer'])
  for (const token of [
    '--dsw-alias-bg-overlay',
    '--dsw-alias-label-primary',
    '--dsw-alias-border-l2',
    '--dsw-alias-state-idle-primary',
  ]) {
    assert.ok(sharedOverlay.includes(token), `the shared overlay rule must use ${token}`)
  }
  assert.match(sharedOverlay, /(?:^|;)box-shadow:[^;]+color-mix\([^;]+state-idle-primary[^;]+\)/)
  assert.doesNotMatch(sharedOverlay, /--dsw-alias-bg-base/)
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
