import { TeamPluginError, asTeamPluginError, invalid, notFound } from './errors.js'
import { requireObject, requireString } from './validation.js'

export const API_PATH = '/api/dsh-agent-team'
export const USAGE_PATHS = Object.freeze({
  summary: `${API_PATH}/usage/summary`,
  project: `${API_PATH}/usage/project`,
  member: `${API_PATH}/usage/member`,
  task: `${API_PATH}/usage/task`,
})
export const MAX_BODY_BYTES = 1024 * 1024

function sendJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  })
  res.end(text)
}

function canonicalHost(value) {
  try {
    return new URL(`http://${value}`).host.toLowerCase()
  } catch {
    return null
  }
}

function validateOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined) return
  if (typeof origin !== 'string' || origin.trim().length === 0) {
    throw new TeamPluginError('ORIGIN_FORBIDDEN', 'Origin is invalid', 403)
  }
  let originHost
  try {
    originHost = new URL(origin).host.toLowerCase()
  } catch {
    throw new TeamPluginError('ORIGIN_FORBIDDEN', 'Origin is invalid', 403)
  }
  const requestHost = canonicalHost(req.headers.host)
  if (requestHost === null || originHost !== requestHost) {
    throw new TeamPluginError('ORIGIN_FORBIDDEN', 'Origin must match the request host', 403)
  }
}

async function readBody(req) {
  const declared = req.headers['content-length']
  if (declared !== undefined) {
    const length = Number(declared)
    if (!Number.isSafeInteger(length) || length < 0) throw invalid('Content-Length is invalid')
    if (length > MAX_BODY_BYTES) {
      throw new TeamPluginError('BODY_TOO_LARGE', `request body must be at most ${MAX_BODY_BYTES} bytes`, 413)
    }
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_BODY_BYTES) {
      throw new TeamPluginError('BODY_TOO_LARGE', `request body must be at most ${MAX_BODY_BYTES} bytes`, 413)
    }
    chunks.push(buffer)
  }
  if (total === 0) throw invalid('request body must contain JSON')
  const text = Buffer.concat(chunks).toString('utf8')
  try {
    return JSON.parse(text)
  } catch (error) {
    throw invalid('request body is not valid JSON')
  }
}

const ACTIONS = new Set([
  'createProject',
  'updateProject',
  'deleteProject',
  'addMember',
  'createTask',
  'updateTask',
  'startLead',
  'dispatchTask',
  'submitTask',
  'reviewTask',
  'submitProjectReport',
  'updateSettings',
  'importExperts',
  'listImportCandidates',
  'inspectDirectory',
  'importProjects',
  'createCustomTeam',
  'updateCustomTeam',
  'deleteCustomTeam',
  'createCustomExpert',
  'updateCustomExpert',
  'deleteCustomExpert',
  'applyTeam',
  'listModelRoutes',
  'inspectProjectMigration',
  'migrateProjectDirectory',
  'rollbackProjectMigration',
])

function requestAddress(req) {
  try {
    return new URL(req.url ?? API_PATH, 'http://localhost')
  } catch {
    throw invalid('request URL is invalid')
  }
}

function usageQuery(url) {
  const query = {}
  for (const key of ['range', 'from', 'to', 'basis', 'projectId', 'memberId', 'taskId']) {
    const values = url.searchParams.getAll(key)
    if (values.length > 1) throw invalid(`query parameter "${key}" must not be repeated`)
    if (values.length === 1) query[key] = values[0]
  }
  return query
}

function usageScope(pathname) {
  return Object.entries(USAGE_PATHS).find(([, path]) => path === pathname)?.[0] ?? null
}

export function createHttpHandler(ctx, host) {
  return async (req, res, peer) => {
    try {
      if (peer === undefined) {
        throw new TeamPluginError('AUTH_REQUIRED', 'authentication is required', 401)
      }
      validateOrigin(req)
      const url = requestAddress(req)
      if (req.method === 'GET') {
        const scope = usageScope(url.pathname)
        if (url.pathname === API_PATH) {
          sendJson(res, 200, { ok: true, data: await host.listState() })
        } else if (scope !== null) {
          sendJson(res, 200, { ok: true, data: await host.getUsage(scope, usageQuery(url)) })
        } else {
          throw notFound('route was not found')
        }
        return
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', url.pathname === API_PATH ? 'GET, POST' : 'GET')
        throw new TeamPluginError('METHOD_NOT_ALLOWED', 'only GET and POST are supported', 405)
      }
      if (url.pathname !== API_PATH) {
        res.setHeader('Allow', 'GET')
        throw new TeamPluginError('METHOD_NOT_ALLOWED', 'only GET is supported', 405)
      }
      const body = requireObject(await readBody(req), 'body')
      const action = requireString(body.action, 'action', { max: 100 })
      if (!ACTIONS.has(action)) throw invalid(`unknown action "${action}"`)
      const payload = body.payload === undefined ? {} : requireObject(body.payload, 'payload')
      let data
      switch (action) {
        case 'createProject': data = (await host.createProject(payload)).project; break
        case 'updateProject': data = await host.updateProject(payload); break
        case 'deleteProject': data = await host.deleteProject(payload); break
        case 'addMember': data = await host.addMember(payload); break
        case 'createTask': data = await host.createTask(payload); break
        case 'updateTask': data = await host.updateTask(payload); break
        case 'startLead': data = await host.startLead(payload.projectId); break
        case 'dispatchTask': data = await host.dispatchTask(payload); break
        case 'submitTask': data = await host.submitTask(payload); break
        case 'reviewTask': data = await host.reviewTask(payload); break
        case 'submitProjectReport': data = await host.submitProjectReport(payload); break
        case 'updateSettings': data = await host.updateSettings(payload); break
        case 'importExperts': data = await host.importExperts(); break
        case 'listImportCandidates': data = await host.listImportCandidates(); break
        case 'inspectDirectory': data = await host.inspectDirectory(payload); break
        case 'importProjects': data = await host.importProjects(payload); break
        case 'createCustomTeam': data = await host.createCustomTeam(payload); break
        case 'updateCustomTeam': data = await host.updateCustomTeam(payload); break
        case 'deleteCustomTeam': data = await host.deleteCustomTeam(payload); break
        case 'createCustomExpert': data = await host.createCustomExpert(payload); break
        case 'updateCustomExpert': data = await host.updateCustomExpert(payload); break
        case 'deleteCustomExpert': data = await host.deleteCustomExpert(payload); break
        case 'applyTeam': data = await host.applyTeam(payload); break
        case 'listModelRoutes': data = await host.listModelRoutes(); break
        case 'inspectProjectMigration': data = await host.inspectProjectMigration(payload); break
        case 'migrateProjectDirectory': data = await host.migrateProjectDirectory(payload); break
        case 'rollbackProjectMigration': data = await host.rollbackProjectMigration(payload); break
        default: throw invalid(`unknown action "${action}"`)
      }
      sendJson(res, 200, { ok: true, data })
    } catch (error) {
      const normalized = asTeamPluginError(error)
      if (normalized.status >= 500) ctx.logger?.error?.(normalized)
      sendJson(res, normalized.status, {
        ok: false,
        error: {
          code: normalized.code,
          message: normalized.message,
          ...(Array.isArray(normalized.details?.warnings) ? { warnings: normalized.details.warnings } : {}),
        },
        ...(Array.isArray(normalized.details?.warnings) ? { warnings: normalized.details.warnings } : {}),
      })
    }
  }
}

export function registerHttpRoute(ctx, host) {
  const handler = createHttpHandler(ctx, host)
  const disposers = [API_PATH, ...Object.values(USAGE_PATHS)].map(path => ctx.webServer.register({
    kind: 'exact',
    path,
    auth: 'required',
    handler,
  }))
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
