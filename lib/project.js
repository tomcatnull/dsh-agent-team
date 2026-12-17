import { randomUUID } from 'node:crypto'
import { conflict } from './errors.js'
import { normalizeModelDefaults } from './model-defaults.js'
import { acceptanceComplete, defaultTaskMeta, taskMetaKey } from './task-view.js'

export function projectIsPublic(project) {
  return project?.status !== 'staging'
}

export function projectIsArchived(project) {
  return project?.status === 'archived' || project?.archived === true
}

export function migrationFingerprint(projectId, directory, allowArchivedSource) {
  return JSON.stringify([projectId, directory, allowArchivedSource === true])
}

export function sourceReportCarriesForward(report, tasks, state, projectId) {
  if (report === undefined || report === null || report.outcome !== 'completed') return false
  if (tasks.length === 0) return false
  return tasks.every(task => {
    const meta = state.taskMeta[taskMetaKey(projectId, task.id)]
    return task.status === 'completed' && acceptanceComplete(meta) && meta?.reviewStatus === 'approved'
  })
}

export function planMigrationTasks(tasks, state, projectId) {
  const byId = new Map(tasks.map(task => [task.id, task]))
  const preservation = new Map()
  const visiting = new Set()

  const canPreserve = task => {
    if (preservation.has(task.id)) return preservation.get(task.id)
    if (visiting.has(task.id)) return false
    const meta = state.taskMeta[taskMetaKey(projectId, task.id)]
    if (task.status !== 'completed' || !acceptanceComplete(meta) || meta?.reviewStatus !== 'approved') {
      preservation.set(task.id, false)
      return false
    }
    visiting.add(task.id)
    const preserved = task.blockedBy.every(dependencyId => {
      const dependency = byId.get(dependencyId)
      return dependency !== undefined && canPreserve(dependency)
    })
    visiting.delete(task.id)
    preservation.set(task.id, preserved)
    return preserved
  }

  const items = tasks.map(sourceTask => {
    const sourceMeta = state.taskMeta[taskMetaKey(projectId, sourceTask.id)]
      ?? defaultTaskMeta(projectId, sourceTask.id)
    const dependsOn = sourceTask.blockedBy.filter(dependencyId => byId.has(dependencyId))
    return {
      sourceTask,
      sourceMeta,
      dependsOn,
      preserveCompleted: canPreserve(sourceTask),
    }
  })
  const completed = items.filter(item => item.sourceTask.status === 'completed')
  return {
    items,
    counts: {
      total: items.length,
      pending: items.filter(item => item.sourceTask.status === 'pending').length,
      inProgress: items.filter(item => item.sourceTask.status === 'in_progress').length,
      completed: completed.length,
      completionPreserved: completed.filter(item => item.preserveCompleted).length,
      completionReopened: completed.filter(item => !item.preserveCompleted).length,
      deletedSkipped: 0,
    },
  }
}

export function createSourceMigrationMarker(source, targetProjectId, migrationId, now) {
  return {
    migrationId,
    state: 'preparing',
    sourceProjectId: source.id,
    targetProjectId,
    rollbackAvailable: false,
    sourceStatusBefore: source.status,
    sourceAutoAdvanceBefore: source.autoAdvance,
    sourceDirectoryMigrationBefore: source.directoryMigration === undefined
      ? null
      : structuredClone(source.directoryMigration),
    createdAt: now,
  }
}

export function createMigrationProject(source, {
  targetProjectId = randomUUID(),
  directory,
  directoryKey,
  workspaceId,
  migrationId,
  carryReport,
  now = new Date().toISOString(),
}) {
  const sourceMembers = Array.isArray(source.members) ? source.members : []
  const leadMemberId = source.lead?.memberId ?? sourceMembers.find(member => member.role === 'lead')?.id ?? randomUUID()
  const members = sourceMembers.map(member => {
    const cloned = structuredClone(member)
    cloned.sessionId = null
    delete cloned.teamOwnerSessionId
    delete cloned.live
    delete cloned.runtime
    if (!Array.isArray(cloned.skills)) cloned.skills = []
    return cloned
  })
  if (!members.some(member => member.id === leadMemberId)) {
    members.unshift({
      id: leadMemberId,
      name: source.lead?.name ?? 'lead',
      role: 'lead',
      skills: [],
      sessionId: null,
    })
  }

  const directoryMigration = {
    migrationId,
    state: 'preparing',
    sourceProjectId: source.id,
    targetProjectId,
    rollbackAvailable: false,
    taskMap: {},
    nativeTaskIds: [],
    createdWorkspaceId: null,
    workspaceRegistrationCreated: false,
    createdLeadSessionId: null,
    createdMemberSessionIds: [],
    sourceStatusBefore: source.status,
    sourceAutoAdvanceBefore: source.autoAdvance,
    sourceDirectoryMigrationBefore: source.directoryMigration === undefined
      ? null
      : structuredClone(source.directoryMigration),
    ...(source.report === undefined || source.report === null
      ? {}
      : { sourceReport: structuredClone(source.report) }),
    createdAt: now,
  }

  return {
    id: targetProjectId,
    name: source.name,
    goal: source.goal,
    directory,
    directoryKey,
    migrationSourceProjectId: source.id,
    status: 'staging',
    autoAdvance: false,
    modelDefaults: normalizeModelDefaults(source.modelDefaults ?? source.teamSnapshot?.modelDefaults),
    ...(source.teamId === undefined ? {} : { teamId: source.teamId }),
    ...(source.teamSnapshot === undefined ? {} : { teamSnapshot: structuredClone(source.teamSnapshot) }),
    lead: {
      ...(source.lead === undefined ? {} : structuredClone(source.lead)),
      name: source.lead?.name ?? 'lead',
      memberId: leadMemberId,
      sessionId: null,
      live: false,
    },
    members,
    taskIds: [],
    importSource: {
      kind: 'workspace',
      workspaceId,
      importedAt: now,
    },
    directoryMigration,
    ...(carryReport && source.report !== undefined && source.report !== null
      ? { report: structuredClone(source.report) }
      : {}),
    createdAt: now,
    updatedAt: now,
  }
}

export function cloneMigrationTaskMeta(sourceMeta, {
  projectId,
  taskId,
  preserveCompleted,
  now = new Date().toISOString(),
}) {
  const meta = structuredClone(sourceMeta)
  meta.id = taskId
  meta.projectId = projectId
  meta.workSessionId = null
  meta.workSessionTitle = null
  meta.reviewStatus = preserveCompleted ? 'approved' : 'none'
  meta.autoAdvanceReviewCycles = 0
  delete meta.nativeCompletionPending
  meta.createdAt = sourceMeta?.createdAt ?? now
  meta.updatedAt = now
  meta.activity = [
    ...(Array.isArray(meta.activity) ? meta.activity : []),
    {
      id: randomUUID(),
      at: now,
      actor: 'system',
      kind: 'migrated',
      message: preserveCompleted
        ? 'Completed task and approved acceptance were preserved by directory migration'
        : 'Task was recreated as pending by directory migration; prior evidence and activity were retained',
    },
  ]
  return meta
}

export function assertMigrationIdMatches(migration, migrationId, projectId) {
  if (migration === undefined || migration === null) {
    throw conflict(`project "${projectId}" has no directory migration`, 'MIGRATION_NOT_FOUND')
  }
  if (migration.migrationId !== migrationId) {
    throw conflict(
      `migration id "${migrationId}" does not match migration "${migration.migrationId}"`,
      'MIGRATION_ID_CONFLICT',
    )
  }
}
