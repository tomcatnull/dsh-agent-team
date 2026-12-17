export class TeamPluginError extends Error {
  constructor(code, message, status = 400, details) {
    super(message)
    this.name = 'TeamPluginError'
    this.code = code
    this.status = status
    if (details !== undefined) this.details = details
  }
}

const NATIVE_ERROR_STATUS = {
  TEAM_LEAD_REQUIRED: 403,
  TEAM_TASK_UNAUTHORIZED: 403,
  UNAUTHORIZED: 403,
  TEAM_TASK_NOT_FOUND: 404,
  TEAM_MEMBER_NOT_FOUND: 404,
  TEAM_TASK_STALE_REVISION: 409,
  TEAM_TASK_ALREADY_CLAIMED: 409,
  TEAM_TASK_BLOCKED: 409,
  TEAM_TASK_INVALID_TRANSITION: 409,
  TEAM_TASK_HAS_DEPENDENTS: 409,
  TEAM_TASK_DELETED: 409,
  TEAM_DISABLED: 409,
  TEAM_INVALID_ARGUMENT: 400,
  TEAM_INVALID_WRITE_SCOPE: 400,
  TEAM_TASK_DEPENDENCY_CYCLE: 400,
  TEAM_TASK_LIMIT: 409,
  NO_PROVIDER: 409,
  INVALID_MODEL_SELECTION_SETTINGS: 409,
}

export function asTeamPluginError(error) {
  if (error instanceof TeamPluginError) return error
  const code = typeof error?.code === 'string' ? error.code : 'INTERNAL'
  const message = error instanceof Error ? error.message : String(error)
  const status = NATIVE_ERROR_STATUS[code] ?? (statusForCode(code) ?? 500)
  return new TeamPluginError(code, message, status)
}

function statusForCode(code) {
  if (code.startsWith('INVALID_') || code.endsWith('_INVALID')) return 400
  if (code.endsWith('_NOT_FOUND')) return 404
  if (code.endsWith('_FORBIDDEN')) return 403
  if (code.endsWith('_CONFLICT')) return 409
  return undefined
}

export function invalid(message, details) {
  return new TeamPluginError('INVALID_ARGUMENT', message, 400, details)
}

export function notFound(message) {
  return new TeamPluginError('NOT_FOUND', message, 404)
}

export function forbidden(message) {
  return new TeamPluginError('FORBIDDEN', message, 403)
}

export function conflict(message, code = 'CONFLICT') {
  return new TeamPluginError(code, message, 409)
}
