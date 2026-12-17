import { randomUUID } from 'node:crypto'
import { realpath, stat } from 'node:fs/promises'
import { posix, win32 } from 'node:path'
import { invalid } from './errors.js'
import { cloneModelDefaults, emptyModelDefaults } from './model-defaults.js'

export function canonicalPathKey(value) {
  if (typeof value !== 'string' || value.trim() === '') return ''
  const directory = value.trim()
  if (process.platform === 'win32') {
    if (!win32.isAbsolute(directory)) return ''
    let key = win32.normalize(directory).replaceAll('\\', '/')
    const uncRoot = /^\/\/[^/]+\/[^/]+\/?$/.test(key)
    key = key.replace(/\/+$/, '')
    if (/^[A-Za-z]:$/.test(key)) key += '/'
    else if (uncRoot) key += '/'
    return key.toLowerCase()
  }
  if (!posix.isAbsolute(directory)) return ''
  let key = posix.normalize(directory)
  if (key.length > 1) key = key.replace(/\/+$/, '')
  return key
}

export async function canonicalizeDirectory(directory) {
  let canonicalPath
  try {
    canonicalPath = await realpath(directory)
  } catch {
    throw invalid(`directory does not exist or cannot be accessed: ${directory}`)
  }
  try {
    const info = await stat(canonicalPath)
    if (!info.isDirectory()) throw invalid('directory must refer to an existing directory')
  } catch (error) {
    if (error?.code === 'INVALID_ARGUMENT') throw error
    throw invalid(`directory does not exist or cannot be accessed: ${directory}`)
  }
  return canonicalPath
}

export function createProjectShell({
  name,
  goal,
  directory,
  directoryKey,
  importSource,
  leadName = 'lead',
  leadSessionId = null,
  includeExecutor = false,
  autoAdvance,
  modelDefaults,
  now = new Date().toISOString(),
}) {
  const projectId = randomUUID()
  const leadMemberId = randomUUID()
  const executorMemberId = randomUUID()
  return {
    id: projectId,
    name,
    goal,
    directory,
    directoryKey,
    importSource,
    status: 'active',
    modelDefaults: modelDefaults === undefined ? emptyModelDefaults() : cloneModelDefaults(modelDefaults),
    ...(autoAdvance === undefined ? {} : { autoAdvance }),
    lead: {
      name: leadName,
      sessionId: leadSessionId,
      memberId: leadMemberId,
      live: leadSessionId !== null,
    },
    members: [{
      id: leadMemberId,
      name: leadName,
      role: 'lead',
      skills: [],
      sessionId: leadSessionId,
    }, ...(includeExecutor ? [{
      id: executorMemberId,
      name: '通用执行者',
      role: 'member',
      skills: [],
      sessionId: null,
    }] : [])],
    taskIds: [],
    createdAt: now,
    updatedAt: now,
  }
}

function addFirst(map, key, project) {
  if (key !== '' && !map.has(key)) map.set(key, project)
}

export async function buildProjectIndex(projects, { canonicalizeLegacy = false } = {}) {
  const byWorkspaceId = new Map()
  const byDirectory = new Map()
  for (const project of projects) {
    if (project === null || typeof project !== 'object') continue
    const workspaceId = project.importSource?.workspaceId
    if (typeof workspaceId === 'string' && workspaceId !== '') {
      addFirst(byWorkspaceId, workspaceId, project)
    }
    const storedKey = canonicalPathKey(project.directoryKey)
    const directoryKey = canonicalPathKey(project.directory)
    addFirst(byDirectory, storedKey, project)
    addFirst(byDirectory, directoryKey, project)
    if (canonicalizeLegacy && storedKey === '' && directoryKey !== '') {
      try {
        addFirst(byDirectory, canonicalPathKey(await realpath(project.directory)), project)
      } catch {
        // Legacy projects may point at a directory that no longer exists.
      }
    }
  }
  return { byWorkspaceId, byDirectory }
}

export function findExistingProject(index, identity) {
  if (typeof identity.workspaceId === 'string' && identity.workspaceId !== '') {
    const project = index.byWorkspaceId.get(identity.workspaceId)
    if (project !== undefined) return project
  }
  const directoryKey = canonicalPathKey(identity.directoryKey) || canonicalPathKey(identity.directory)
  return directoryKey === '' ? undefined : index.byDirectory.get(directoryKey)
}
