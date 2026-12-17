import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')

function extractTopLevelFunction(name) {
  const match = clientSource.match(new RegExp(`^    (?:async )?function ${name}\\([\\s\\S]*?^    \\}`, 'm'))
  assert.ok(match, `client.js must define ${name}`)
  return match[0]
}

function mobileStyleBlockContaining(token) {
  const opener = '@media(max-width:680px){'
  let searchFrom = 0
  while (searchFrom < clientSource.length) {
    const start = clientSource.indexOf(opener, searchFrom)
    if (start === -1) break
    const contentStart = start + opener.length
    let depth = 1
    let end = contentStart
    while (end < clientSource.length && depth > 0) {
      if (clientSource[end] === '{') depth += 1
      else if (clientSource[end] === '}') depth -= 1
      end += 1
    }
    assert.equal(depth, 0, 'the mobile media query must be balanced')
    const block = clientSource.slice(contentStart, end - 1)
    if (block.includes(token)) return block
    searchFrom = end
  }
  assert.fail(`the mobile styles must retain ${token}`)
}

const migrationBackdropRules = [...clientSource.matchAll(/^[ \t]*\.at-migration-dialog-backdrop\s*\{([^}]*)\}/gm)]
const genericBackdropRules = [...clientSource.matchAll(/^[ \t]*\.at-dialog-backdrop\s*\{([^}]*)\}/gm)]
const transparentBackdropRules = [...clientSource.matchAll(/^[ \t]*\.at-dialog-backdrop,\.at-drawer-backdrop,\.at-migration-dialog-backdrop\s*\{([^}]*)\}/gm)]

test('the migration backdrop has one dedicated CSS rule', () => {
  assert.equal(migrationBackdropRules.length, 1)
  assert.match(migrationBackdropRules[0][1], /(?:^|;)padding:20px(?:;|$)/)
})

test('the migration and generic dialog backdrops stay transparent', () => {
  assert.equal(transparentBackdropRules.length, 1)
  assert.match(transparentBackdropRules[0][1], /(?:^|;)background:transparent(?:;|$)/)
  assert.match(transparentBackdropRules[0][1], /(?:^|;)backdrop-filter:none(?:;|$)/)
  assert.doesNotMatch(migrationBackdropRules[0][1], /rgba\(|backdrop-filter/)

  assert.equal(genericBackdropRules.length, 1)
  assert.equal(
    genericBackdropRules[0][1],
    'position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto',
  )
})

test('the mobile migration dialog and backdrop layout rules remain in place', () => {
  const mobileBlock = mobileStyleBlockContaining('.at-dialog.at-migration-dialog')
  assert.match(
    mobileBlock,
    /\.at-dialog\.at-migration-dialog[^{}]*\{[^}]*width:100vw;max-width:none;height:100dvh;max-height:100dvh;border:0;border-radius:0/,
  )

  const backdropRule = mobileBlock.match(/([^{}]*\.at-migration-dialog-backdrop[^{}]*)\{([^}]*)\}/)
  assert.ok(backdropRule, 'the mobile styles must retain the migration backdrop selector')
  assert.match(backdropRule[2], /padding:0;align-items:stretch;justify-content:stretch/)
})

test('the migration dialog remains bound to the shared Dialog backdrop hook', () => {
  const dialogSource = extractTopLevelFunction('Dialog')
  assert.match(dialogSource, /backdropClassName = ''/)
  assert.ok(dialogSource.includes("className: `at-dialog-backdrop${backdropClassName ? ` ${backdropClassName}` : ''}`"))

  const migrationDialogSource = extractTopLevelFunction('ProjectMigrationDialog')
  assert.match(
    migrationDialogSource,
    /h\(Dialog,\s*\{[\s\S]*?className:\s*'at-migration-dialog',\s*backdropClassName:\s*'at-migration-dialog-backdrop'/,
  )
})
