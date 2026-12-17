import { randomUUID } from 'node:crypto'

export function taskMetaKey(projectId, taskId) {
  return `${projectId}:${taskId}`
}

export function defaultTaskMeta(projectId, taskId, now = new Date().toISOString()) {
  return {
    id: taskId,
    projectId,
    priority: 'medium',
    taskType: 'text',
    modelRoute: null,
    assigneeMemberId: null,
    workSessionId: null,
    workSessionTitle: null,
    acceptance: [],
    evidence: [],
    feedback: '',
    reviewStatus: 'none',
    autoAdvanceReviewCycles: 0,
    activity: [{
      id: randomUUID(),
      at: now,
      actor: 'system',
      kind: 'created',
      message: 'Task created in the native Agent Teams board',
    }],
    createdAt: now,
    updatedAt: now,
  }
}

export function acceptanceComplete(meta) {
  return Array.isArray(meta?.acceptance)
    && meta.acceptance.length > 0
    && meta.acceptance.every(item => item?.done === true)
}

export function isTaskComplete(task, meta) {
  return task?.status === 'completed'
    && acceptanceComplete(meta)
    && meta?.reviewStatus === 'approved'
}

export function mapTaskStatus(task, meta) {
  if (meta?.modelRoute?.status === 'unavailable') return 'blocked'
  if (meta?.reviewStatus === 'blocked') return 'blocked'
  if (task?.status === 'completed' && meta?.nativeCompletionPending === true) return 'blocked'
  if (isTaskComplete(task, meta)) return 'done'
  if (task.status === 'completed') {
    if (meta?.reviewStatus === 'pending') return 'review'
    if (meta?.reviewStatus === 'changes_requested') return 'in_progress'
    return 'blocked'
  }
  if (task.status === 'in_progress') return meta?.reviewStatus === 'pending' ? 'review' : 'in_progress'
  if (task.status === 'pending') return task.ready ? 'ready' : 'blocked'
  return task.status
}

export function mergeTask(project, task, storedMeta) {
  const meta = storedMeta ?? defaultTaskMeta(project.id, task.id)
  const ownerMember = task.ownerId === undefined
    ? undefined
    : project.members.find(member => member.teamOwnerSessionId === task.ownerId)
      ?? project.members.find(member => member.sessionId === task.ownerId)
  const plannedMember = meta.assigneeMemberId === null || meta.assigneeMemberId === undefined
    ? undefined
    : project.members.find(member => member.id === meta.assigneeMemberId)
  const assigneeMemberId = task.status === 'completed' && plannedMember !== undefined
    ? plannedMember.id
    : ownerMember?.id ?? plannedMember?.id ?? null
  return {
    id: task.id,
    projectId: project.id,
    title: task.subject,
    description: task.description,
    status: mapTaskStatus(task, meta),
    priority: meta.priority,
    taskType: meta.taskType ?? 'text',
    modelRoute: meta.modelRoute === null || meta.modelRoute === undefined ? null : structuredClone(meta.modelRoute),
    assigneeMemberId,
    assigneeSessionId: task.ownerId ?? null,
    workSessionId: meta.workSessionId ?? null,
    workSessionTitle: meta.workSessionTitle ?? null,
    dependsOn: [...task.blockedBy],
    acceptance: structuredClone(meta.acceptance ?? []),
    evidence: structuredClone(meta.evidence ?? []),
    feedback: meta.feedback ?? '',
    activity: structuredClone(meta.activity ?? []),
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    revision: task.revision,
    ready: task.ready,
    writeScopes: [...task.writeScopes],
    ownerName: task.ownerName ?? null,
    reviewStatus: meta.reviewStatus ?? 'none',
  }
}

export function computeOverview(projects, tasks) {
  const totalTasks = tasks.length
  const doneTasks = tasks.filter(task => task.status === 'done').length
  return {
    projects: projects.length,
    totalTasks,
    activeTasks: tasks.filter(task => task.status === 'in_progress' || task.status === 'review').length,
    reviewTasks: tasks.filter(task => task.status === 'review').length,
    blockedTasks: tasks.filter(task => task.status === 'blocked').length,
    doneTasks,
    completionRate: totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 10_000) / 100,
  }
}
