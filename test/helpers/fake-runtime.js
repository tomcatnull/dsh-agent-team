import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { win32 } from 'node:path'

export function fakeError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

export function modelCatalog(models = [], options = {}) {
  const groups = []
  const byProvider = new Map()
  for (const model of models) {
    let group = byProvider.get(model.provider)
    if (group === undefined) {
      group = { id: model.provider, name: model.provider, models: [] }
      byProvider.set(model.provider, group)
      groups.push(group)
    }
    group.models.push({
      id: model.model,
      name: model.name ?? model.model,
      ...(model.description === undefined ? {} : { description: model.description }),
      ...(model.reasoning === undefined ? {} : { reasoning: structuredClone(model.reasoning) }),
      ...(model.badge === undefined ? {} : { badge: structuredClone(model.badge) }),
    })
  }
  return {
    default: options.default ?? { provider: 'fake', model: 'fake-model' },
    routableProviders: options.routableProviders ?? groups.map(group => group.id),
    groups,
    failures: structuredClone(options.failures ?? []),
  }
}

class FakeUnit {
  constructor(backend, global = null) {
    this.backend = backend
    this.global = global
    this.closed = false
  }

  async loadAll() {
    return { tables: {}, global: structuredClone(this.global) }
  }

  async setGlobal(value) {
    if (this.backend.writeDelayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, this.backend.writeDelayMs))
    }
    this.global = structuredClone(value)
    this.backend.global = structuredClone(value)
  }

  async close() {
    this.closed = true
  }
}

class FakeBackend {
  constructor({ writeDelayMs = 0, initialGlobal = null } = {}) {
    this.global = structuredClone(initialGlobal)
    this.writeDelayMs = writeDelayMs
    this.units = []
    this.kv = {
      open: async descriptor => {
        const unit = new FakeUnit(this, structuredClone(this.global))
        unit.descriptor = descriptor
        this.units.push(unit)
        return unit
      },
    }
  }

  async close() {}
}

class FakeBackendRegistry {
  constructor(backend) {
    this.backend = backend
  }

  names() {
    return ['json']
  }

  get(name) {
    if (name !== 'json') throw fakeError('backend-not-found', `unknown backend ${name}`)
    return this.backend
  }
}

function workspacePathKey(value) {
  if (typeof value !== 'string') return ''
  if (process.platform === 'win32') {
    return win32.normalize(value).replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase()
  }
  return value.replace(/\/+$/, '')
}

class FakeWorkspace {
  constructor(row) {
    this.id = row.id
    this.path = row.path
    this.title = row.title ?? row.id
    this.createdAt = row.createdAt ?? '2026-01-01T00:00:00.000Z'
    this.updatedAt = row.updatedAt ?? '2026-01-02T00:00:00.000Z'
    this.sessionIds = [...(row.sessionIds ?? [])]
    this.statusValue = row.status ?? 'ok'
    this.attachCalls = []
    this.detachCalls = []
  }

  async status() {
    return typeof this.statusValue === 'function' ? this.statusValue() : this.statusValue
  }

  async attachSession(sessionId) {
    this.attachCalls.push(sessionId)
    if (this.attachError !== undefined) throw this.attachError
    if (!this.sessionIds.includes(sessionId)) this.sessionIds.push(sessionId)
  }

  async detachSession(sessionId) {
    this.detachCalls.push(sessionId)
    if (this.detachError !== undefined) throw this.detachError
    this.sessionIds = this.sessionIds.filter(id => id !== sessionId)
  }
}

class FakeWorkspaceRegistry {
  constructor(rows, options = {}) {
    this.workspaces = rows.map(row => row instanceof FakeWorkspace ? row : new FakeWorkspace(row))
    this.options = options
    this.archivedSessionIds = [...(options.archivedSessionIds ?? [])]
    this.archiveSessionCalls = []
    this.deletedWorkspaceIds = []
    this.calls = { list: 0, get: 0, resolveByPath: 0, create: 0, delete: 0 }
  }

  list() {
    this.calls.list += 1
    if (this.options.listError !== undefined) throw this.options.listError
    return [...this.workspaces]
  }

  get(id) {
    this.calls.get += 1
    return this.workspaces.find(workspace => workspace.id === id)
  }

  async resolveByPath(directory) {
    this.calls.resolveByPath += 1
    const canonicalPath = await realpath(directory)
    const key = workspacePathKey(canonicalPath)
    return this.workspaces.find(workspace => workspacePathKey(workspace.path) === key)
  }

  async create(path, title) {
    this.calls.create += 1
    if (this.options.createError !== undefined) throw this.options.createError
    if (this.options.allowCreate !== true) {
      throw fakeError('WORKSPACE_CREATE_FORBIDDEN', 'import tests must not create workspaces')
    }
    const canonicalPath = await realpath(path)
    const key = workspacePathKey(canonicalPath)
    const existing = this.workspaces.find(workspace => workspacePathKey(workspace.path) === key)
    if (existing !== undefined) return existing
    const workspace = new FakeWorkspace({
      id: `ws-${randomUUID()}`,
      path: canonicalPath,
      title: title ?? canonicalPath,
    })
    this.workspaces.unshift(workspace)
    return workspace
  }

  async delete(id) {
    this.calls.delete += 1
    if (this.options.deleteError !== undefined) throw this.options.deleteError
    const index = this.workspaces.findIndex(workspace => workspace.id === id)
    if (index < 0) return false
    this.deletedWorkspaceIds.push(id)
    this.workspaces.splice(index, 1)
    return true
  }

  async archiveSession(sessionId, options) {
    this.archiveSessionCalls.push({ sessionId, options })
    if (this.options.archiveError !== undefined) throw this.options.archiveError
    if (!this.archivedSessionIds.includes(sessionId)) this.archivedSessionIds.push(sessionId)
  }
}

function taskView(board, task) {
  const ready = task.status === 'pending'
    && task.blockedBy.every(id => board.tasks.find(candidate => candidate.id === id)?.status === 'completed')
  return {
    ...structuredClone(task),
    ready,
    writeScopeWarnings: [],
  }
}

class FakeAgentTeams {
  constructor(ctx) {
    this.ctx = ctx
    this.boards = new Map()
  }

  board(rootId) {
    let board = this.boards.get(rootId)
    if (board === undefined) {
      board = { enabled: false, tasks: [], nextTaskNumber: 1 }
      this.boards.set(rootId, board)
    }
    return board
  }

  isEnabled(agent) {
    return this.board(this.ctx.subagents.rootOf(agent).id).enabled
  }

  async setEnabled(agent, enabled) {
    const root = this.ctx.subagents.rootOf(agent)
    if (root !== agent) throw fakeError('TEAM_LEAD_REQUIRED', 'only the root can enable Team mode')
    this.board(root.id).enabled = enabled
  }

  async createTask(caller, request) {
    const root = this.ctx.subagents.rootOf(caller)
    const board = this.board(root.id)
    if (!board.enabled) throw fakeError('TEAM_DISABLED', 'Team mode is disabled')
    if (this.failCreateAt === board.nextTaskNumber) throw fakeError('TEAM_INVALID_ARGUMENT', 'injected create failure')
    const task = {
      id: `task-${board.nextTaskNumber++}`,
      revision: 1,
      subject: request.subject,
      description: request.description,
      status: 'pending',
      blockedBy: [...(request.blockedBy ?? [])],
      writeScopes: [...(request.writeScopes ?? [])],
    }
    board.tasks.push(task)
    return taskView(board, task)
  }

  listTasks(caller) {
    const board = this.board(this.ctx.subagents.rootOf(caller).id)
    if (!board.enabled) throw fakeError('TEAM_DISABLED', 'Team mode is disabled')
    return board.tasks.filter(task => task.status !== 'deleted').map(task => taskView(board, task))
  }

  getTask(caller, taskId) {
    const board = this.board(this.ctx.subagents.rootOf(caller).id)
    const task = board.tasks.find(candidate => candidate.id === taskId)
    if (task === undefined) throw fakeError('TEAM_TASK_NOT_FOUND', `missing task ${taskId}`)
    return taskView(board, task)
  }

  async updateTask(caller, request) {
    const root = this.ctx.subagents.rootOf(caller)
    const board = this.board(root.id)
    const task = board.tasks.find(candidate => candidate.id === request.taskId)
    if (task === undefined) throw fakeError('TEAM_TASK_NOT_FOUND', `missing task ${request.taskId}`)
    if (task.revision !== request.expectedRevision) {
      throw fakeError('TEAM_TASK_STALE_REVISION', `stale task ${task.id}`)
    }
    if (task.status === 'deleted') throw fakeError('TEAM_TASK_DELETED', `deleted task ${task.id}`)
    const lead = caller.id === root.id
    const owner = task.ownerId === caller.id
    const authorize = () => {
      if (!lead && !owner) throw fakeError('TEAM_TASK_UNAUTHORIZED', 'lead or owner required')
    }
    switch (request.action) {
      case 'claim': {
        if (task.status !== 'pending') throw fakeError('TEAM_TASK_INVALID_TRANSITION', 'claim requires pending')
        if (!taskView(board, task).ready) throw fakeError('TEAM_TASK_BLOCKED', 'task is blocked')
        task.status = 'in_progress'
        task.ownerId = caller.id
        task.ownerName = 'lead'
        break
      }
      case 'release':
        authorize()
        if (task.status !== 'in_progress') throw fakeError('TEAM_TASK_INVALID_TRANSITION', 'release requires in_progress')
        task.status = 'pending'
        delete task.ownerId
        delete task.ownerName
        break
      case 'edit':
        authorize()
        if (request.subject !== undefined) task.subject = request.subject
        if (request.description !== undefined) task.description = request.description
        if (request.writeScopes !== undefined) task.writeScopes = [...request.writeScopes]
        break
      case 'set_dependencies':
        authorize()
        task.blockedBy = [...request.blockedBy]
        break
      case 'complete':
        authorize()
        if (task.status !== 'in_progress') throw fakeError('TEAM_TASK_INVALID_TRANSITION', 'complete requires in_progress')
        task.status = 'completed'
        break
      case 'reopen':
        authorize()
        if (task.status !== 'completed') throw fakeError('TEAM_TASK_INVALID_TRANSITION', 'reopen requires completed')
        task.status = 'pending'
        delete task.ownerId
        delete task.ownerName
        break
      case 'reassign': {
        if (!lead) throw fakeError('TEAM_LEAD_REQUIRED', 'only lead can reassign')
        if (task.status !== 'pending' && task.status !== 'in_progress') {
          throw fakeError('TEAM_TASK_INVALID_TRANSITION', 'reassign requires pending or in_progress')
        }
        if (request.owner === undefined) {
          task.status = 'pending'
          delete task.ownerId
          delete task.ownerName
          break
        }
        const ownerAgent = this.ctx.agents.get(request.owner)
        if (ownerAgent === undefined || this.ctx.subagents.rootOf(ownerAgent) !== root) {
          throw fakeError('TEAM_TASK_INVALID_OWNER', 'owner must be the team root or a continuable descendant')
        }
        if (!taskView(board, task).ready) throw fakeError('TEAM_TASK_BLOCKED', 'task is blocked')
        task.status = 'in_progress'
        task.ownerId = request.owner
        task.ownerName = request.owner === root.id ? 'lead' : `member-${request.owner}`
        break
      }
      case 'delete':
        authorize()
        task.status = 'deleted'
        break
      default:
        throw fakeError('TEAM_INVALID_ARGUMENT', `unknown action ${request.action}`)
    }
    task.revision += 1
    return taskView(board, task)
  }
}

function createAgent(ctx, id, selection = ctx.agentDefaultModel.currentSelection(), cwd, meta = {}, driveFollowups = false) {
  const sections = []
  const stored = ctx.sessions.get(id)
  const events = structuredClone(stored?.events ?? [])
  let seq = stored?.seq ?? events.reduce((latest, event) => Math.max(latest, event.seq ?? 0), 0)
  let turn = events.reduce((latest, event) => Math.max(latest, event.type === 'turn/start' ? event.data.turn : 0), 0)
  const session = {
    ...(stored ?? {}),
    id,
    header: { id, ...(cwd === undefined ? {} : { cwd }), ...(stored?.header ?? {}), ...meta },
    events,
    seq,
    readEvents: async (fromSeq = 0) => structuredClone(events.filter(event => event.seq >= fromSeq)),
    snapshotEvents: (fromSeq = 0) => structuredClone(events.filter(event => event.seq >= fromSeq)),
  }
  const appendEvent = (type, data) => {
    const event = { type, seq: ++seq, time: Date.now(), data: structuredClone(data) }
    events.push(event)
    session.seq = seq
    return event
  }
  ctx.sessions.set(id, session)
  let selected = selection === null || selection === undefined ? undefined : { ...selection }
  const idleWaiters = []
  let pendingRuns = 0
  const agent = {
    id,
    status: 'idle',
    followups: [],
    sections,
    session,
    model: {
      current: () => selected === undefined ? undefined : { ...selected },
      select(next) {
        selected = { ...next }
        appendEvent('model/selection', selected)
      },
    },
    ctx: {
      systemPrompt: {
        getSectionOrder: () => 10,
        section: definition => {
          sections.push(definition)
          return () => {
            const index = sections.indexOf(definition)
            if (index >= 0) sections.splice(index, 1)
          }
        },
      },
    },
    followup(message) {
      agent.followups.push(message)
      turn += 1
      appendEvent('turn/start', { turn })
      appendEvent('user/message', message)
      pendingRuns += 1
      if (driveFollowups) agent.status = 'running'
    },
    whenIdle() {
      if (pendingRuns === 0) return Promise.resolve()
      return new Promise(resolve => idleWaiters.push(resolve))
    },
    finishForDisposal() {
      pendingRuns = 0
      agent.status = 'idle'
      for (const resolve of idleWaiters.splice(0)) resolve()
    },
  }
  ctx.agents.register(agent)
  return agent
}

export function completeMemberAgent(agent, text = '', { reason = { kind: 'completed' }, priorTexts = [] } = {}) {
  if (typeof agent.finishForDisposal !== 'function') throw new Error('agent is not a fake runtime agent')
  const events = agent.session.events
  const turn = events.reduce((latest, event) => Math.max(latest, event.type === 'turn/start' ? event.data.turn : 0), 0)
  const append = (type, data) => {
    const event = { type, seq: ++agent.session.seq, time: Date.now(), data: structuredClone(data) }
    events.push(event)
    return event
  }
  for (const priorText of priorTexts) {
    append('assistant/message', {
      turn,
      step: 1,
      message: { role: 'assistant', content: [{ type: 'text', text: priorText }] },
      stream: [],
    })
  }
  if (text !== '') {
    append('assistant/message', {
      turn,
      step: 1,
      message: { role: 'assistant', content: [{ type: 'text', text }] },
      stream: [],
    })
  }
  append('turn/end', { turn, reason })
  agent.finishForDisposal()
}

class FakeSubagents {
  constructor(ctx, { maxActiveSubagents = 9 } = {}) {
    this.ctx = ctx
    this.parents = new Map()
    this.activations = []
    this.maxActiveSubagents = maxActiveSubagents
  }

  rootOf(agent) {
    let current = agent
    const seen = new Set()
    while (this.parents.has(current.id) && !seen.has(current.id)) {
      seen.add(current.id)
      current = this.ctx.agents.get(this.parents.get(current.id)) ?? current
    }
    return current
  }

  namesOf(agent) {
    return { self: this.rootOf(agent) === agent ? 'lead' : `member-${agent.id}` }
  }

  capacityOf() {
    return {
      running: this.activations.filter(entry => !entry.activation.disposed).length,
      limit: this.maxActiveSubagents,
    }
  }

  async startActivation(spec) {
    const capacity = this.capacityOf(spec.parent)
    if (capacity.running >= capacity.limit) {
      throw fakeError('ACTIVATION_LIMIT_REACHED', `subagent activation capacity is exhausted (occupied ${capacity.running}/${capacity.limit})`)
    }
    const childId = randomUUID()
    this.parents.set(childId, spec.parent.id)
    const child = createAgent(this.ctx, childId, spec.parent.model.current(), spec.cwd, {
      parentSession: spec.parent.id,
      origin: 'subagent',
    })
    let resolve
    let reject
    const result = new Promise((res, rej) => { resolve = res; reject = rej })
    const activation = {
      childId,
      name: spec.name ?? `member-${childId}`,
      result,
      disposed: false,
      resolve(value) { resolve(value) },
      reject(error) { reject(error) },
      async dispose() { activation.disposed = true },
    }
    this.activations.push({ activation, spec, child })
    return activation
  }

  createChild(parent) {
    const childId = randomUUID()
    this.parents.set(childId, parent.id)
    return createAgent(this.ctx, childId, parent.model.current(), undefined, {
      parentSession: parent.id,
      origin: 'subagent',
    })
  }
}

export class FakeContext {
  constructor({
    writeDelayMs = 0,
    allowedRoutes = [],
    catalogModels,
    modelCatalog: catalog = null,
    modelCatalogError,
    modelSelectionError,
    llmModels,
    llmError,
    initialGlobal = null,
    maxActiveSubagents = 9,
  } = {}) {
    this.backend = new FakeBackend({ writeDelayMs, initialGlobal })
    this.storage = { backend: new FakeBackendRegistry(this.backend) }
    this.agentMap = new Map()
    this.agentOrder = []
    this.effects = []
    this.listeners = new Map()
    this.toolDefinitions = []
    this.toolExecutionCalls = []
    this.routes = []
    this.sessions = new Map()
    this.services = new Map()
    this.agentCalls = { create: [], resume: [] }
    this.modelRouteCalls = {
      allowedRoutes: 0,
      catalog: 0,
      listModels: [],
      isModelInCatalog: [],
      resolveModelInfo: [],
    }
    this.modelRouteState = {
      allowedRoutes,
      catalogModels: catalogModels ?? (Array.isArray(allowedRoutes)
        ? allowedRoutes.map(route => ({ provider: route.provider, model: route.model, name: route.model }))
        : []),
      catalog,
      catalogError: modelCatalogError,
      selectionError: modelSelectionError,
      llmModels,
      llmError,
    }
    this.sessionControllerCalls = { create: [], resolveAgent: [], rename: [] }
    this.sessionTitles = new Map()
    this.logger = { error() {}, warn() {} }
    this.agents = {
      get: id => this.agentMap.get(id),
      list: () => this.agentOrder.map(id => this.agentMap.get(id)).filter(Boolean),
      register: agent => {
        if (this.agentMap.has(agent.id)) {
          throw fakeError('SessionAlreadyOwnedError', `session "${agent.id}" already has a live agent`)
        }
        this.agentMap.set(agent.id, agent)
        this.agentOrder.push(agent.id)
        return () => this.disposeAgent(agent)
      },
      create: async options => {
        this.agentCalls.create.push(options)
        const agent = createAgent(
          this,
          options.sessionId,
          options.agentOptions ?? this.agentDefaultModel.currentSelection(),
          options.meta?.cwd,
          options.meta ?? {},
          true,
        )
        await options.setup?.(agent.ctx, agent)
        let disposed = false
        return {
          agent,
          dispose: async () => {
            if (disposed) return
            disposed = true
            this.disposeAgent(agent)
          },
        }
      },
      resume: async options => {
        this.agentCalls.resume.push(options)
        const agent = createAgent(
          this,
          options.resumeSessionId,
          options.agentOptions ?? this.agentDefaultModel.currentSelection(),
          this.sessions.get(options.resumeSessionId)?.header?.cwd,
          {},
          true,
        )
        await options.setup?.(agent.ctx, agent)
        let disposed = false
        return {
          agent,
          dispose: async () => {
            if (disposed) return
            disposed = true
            this.disposeAgent(agent)
          },
        }
      },
    }
    this.agentDefaultModel = { currentSelection: () => ({ provider: 'fake', model: 'fake-model' }) }
    this.subagentModelSelection = {
      allowedRoutes: () => {
        this.modelRouteCalls.allowedRoutes += 1
        if (this.modelRouteState.selectionError !== undefined) throw this.modelRouteState.selectionError
        const value = typeof this.modelRouteState.allowedRoutes === 'function'
          ? this.modelRouteState.allowedRoutes()
          : this.modelRouteState.allowedRoutes
        return structuredClone(value)
      },
    }
    this.services.set('modelController', {
      catalog: async () => {
        this.modelRouteCalls.catalog += 1
        if (this.modelRouteState.catalogError !== undefined) throw this.modelRouteState.catalogError
        return structuredClone(this.modelRouteState.catalog ?? modelCatalog(this.modelRouteState.catalogModels))
      },
    })
    this.services.set('llm', {
      listModels: async provider => {
        this.modelRouteCalls.listModels.push(provider)
        if (this.modelRouteState.llmError !== undefined) throw this.modelRouteState.llmError
        if (this.modelRouteState.llmModels !== undefined) {
          const models = typeof this.modelRouteState.llmModels === 'function'
            ? await this.modelRouteState.llmModels(provider)
            : this.modelRouteState.llmModels
          return structuredClone(models)
        }
        return this.modelRouteState.catalogModels
          .filter(model => model.provider === provider)
          .map(model => ({ provider, id: model.model, name: model.name ?? model.model }))
      },
      isModelInCatalog: async (provider, model) => {
        this.modelRouteCalls.isModelInCatalog.push({ provider, model })
        if (this.modelRouteState.llmError !== undefined) throw this.modelRouteState.llmError
        return this.modelRouteState.catalogModels.some(candidate => candidate.provider === provider && candidate.model === model)
      },
      resolveModelInfo: async (provider, model) => {
        this.modelRouteCalls.resolveModelInfo.push({ provider, model })
        if (this.modelRouteState.llmError !== undefined) throw this.modelRouteState.llmError
        const candidate = this.modelRouteState.catalogModels.find(entry => entry.provider === provider && entry.model === model)
        if (candidate === undefined) throw fakeError('LLM_MODEL_NOT_FOUND', `unknown model ${provider}/${model}`)
        return structuredClone({ provider, id: model, name: candidate.name ?? model })
      },
    })
    this.subagents = new FakeSubagents(this, { maxActiveSubagents })
    this.agentTeams = new FakeAgentTeams(this)
    this.sessionData = {
      open: async id => this.sessions.get(id) ?? { id, projection: { enabled: false, tasks: [] } },
    }
    this.sessionProjections = {
      getProjections: subject => {
        if (subject.session !== undefined) {
          const board = this.agentTeams.board(subject.id)
          return { values: { agentTeam: { enabled: board.enabled, tasks: board.tasks.filter(task => task.status !== 'deleted').map(task => taskView(board, task)) } } }
        }
        return { values: { agentTeam: subject.projection } }
      },
    }
    this.tools = {
      getAll: scope => scope === undefined ? [...this.toolDefinitions] : [...this.toolDefinitions],
      execute: async input => {
        this.toolExecutionCalls.push(input)
        const results = []
        for (const call of input.calls) {
          const definition = this.toolDefinitions.find(candidate => candidate.name === call.name)
          if (definition === undefined) {
            results.push({
              isError: true,
              error: { message: `unknown tool "${call.name}"`, info: { name: 'ToolError', code: 'UNKNOWN_TOOL' } },
              content: [],
            })
            continue
          }
          try {
            const value = await definition.execute(JSON.parse(call.arguments), {
              agent: input.agent,
              signal: input.signal,
              deferContext() {},
              concludeTurn() {},
            })
            results.push({ isError: false, value, content: [] })
          } catch (error) {
            results.push({
              isError: true,
              error: {
                message: error instanceof Error ? error.message : String(error),
                info: { name: 'ToolError', code: error.code },
              },
              content: [],
            })
          }
        }
        return { results, additionalContexts: [], concluded: false }
      },
      register: definition => {
        this.toolDefinitions.push(definition)
        return () => {
          const index = this.toolDefinitions.indexOf(definition)
          if (index >= 0) this.toolDefinitions.splice(index, 1)
        }
      },
    }
    this.webServer = {
      register: route => {
        this.routes.push(route)
        return () => {
          const index = this.routes.indexOf(route)
          if (index >= 0) this.routes.splice(index, 1)
        }
      },
    }
    this.services.set('workspaceRegistry', new FakeWorkspaceRegistry([], { allowCreate: true }))
    this.services.set('sessionController', {
      create: async request => {
        this.sessionControllerCalls.create.push(request)
        const sessionId = randomUUID()
        const workspace = this.get('workspaceRegistry')?.get(request.workspaceId)
        if (workspace !== undefined) await workspace.attachSession(sessionId)
        const cwd = workspace?.path ?? request.cwd
        this.sessions.set(sessionId, { id: sessionId, header: { id: sessionId, ...(cwd === undefined ? {} : { cwd }) }, projection: { enabled: false, tasks: [] } })
        createAgent(this, sessionId, this.agentDefaultModel.currentSelection(), cwd)
        return { sessionId }
      },
      resolveAgent: async sessionId => {
        this.sessionControllerCalls.resolveAgent.push(sessionId)
        const agent = this.agents.get(sessionId)
        return agent === undefined
          ? { error: fakeError('session/not-found', `session "${sessionId}" has no live agent`) }
          : { agent }
      },
      rename: async request => {
        this.sessionControllerCalls.rename.push(request)
        this.sessionTitles.set(request.sessionId, request.title)
        const session = this.sessions.get(request.sessionId)
        if (session !== undefined) session.title = request.title
        return { title: request.title, seq: (session?.seq ?? 0) + 1 }
      },
    })
  }

  get(name) {
    return this.services.get(name)
  }

  effect(callback) {
    const cleanup = callback()
    this.effects.push(cleanup)
    return typeof cleanup === 'function' ? cleanup : () => {}
  }

  on(event, listener) {
    const rows = this.listeners.get(event) ?? []
    rows.push(listener)
    this.listeners.set(event, rows)
    return () => {
      const index = rows.indexOf(listener)
      if (index >= 0) rows.splice(index, 1)
    }
  }

  emit(event, payload) {
    for (const listener of this.listeners.get(event) ?? []) listener(payload)
  }

  disposeAgent(agent) {
    agent.finishForDisposal?.()
    this.agentMap.delete(agent.id)
    this.agentOrder = this.agentOrder.filter(id => id !== agent.id)
    this.emit('agent/disposed', { agent })
  }

  createRoot(id = randomUUID()) {
    return createAgent(this, id, this.agentDefaultModel.currentSelection(), process.cwd())
  }

  async dispose() {
    for (const cleanup of this.effects.splice(0).reverse()) await cleanup?.()
  }
}

export async function settle() {
  await new Promise(resolve => setImmediate(resolve))
  await new Promise(resolve => setImmediate(resolve))
}

export function agencyCatalogForTeams(teams, { missing = [], conflicts = [], names = {} } = {}) {
  const excluded = new Set(missing)
  const conflicted = new Set(conflicts)
  const rows = []
  const seen = new Set()
  for (const team of teams) {
    for (const member of team.members) {
      if (member.source !== 'agency' || seen.has(member.expertSlug) || excluded.has(member.expertSlug)) continue
      seen.add(member.expertSlug)
      rows.push({
        slug: member.expertSlug,
        name: names[member.expertSlug] ?? member.expertSlug,
        nameEn: member.expertSlug,
        description: `Agency fixture for ${member.expertSlug}`,
        descriptionEn: `Agency fixture for ${member.expertSlug}`,
        emoji: '🧪',
        division: member.expertDivision,
        divisionZh: member.expertDivision,
        custom: false,
        avatar: null,
        conflict: conflicted.has(member.expertSlug),
      })
    }
  }
  return { experts: rows, enabled: rows.map(row => row.slug), revision: 1 }
}

export function installAgency(ctx, options = {}) {
  const calls = { catalog: 0, remoteCatalog: 0, persona: [], remotePrompt: [] }
  const catalog = options.catalog ?? { experts: [], enabled: [], revision: 0 }
  const prompts = options.prompts ?? new Map()
  const readPrompt = async (slug, division, locale, remote = false) => {
    const row = { slug, division, locale }
    if (remote) calls.remotePrompt.push(row)
    else calls.persona.push(row)
    if (options.personaError !== undefined) throw options.personaError
    const value = prompts.has(slug) ? prompts.get(slug) : `中文专家人格：${slug}`
    if (value instanceof Error) throw value
    return { prompt: typeof value === 'function' ? await value({ slug, division, locale }) : value }
  }
  if (options.remoteOnly !== true) {
    ctx.services.set('agencyAgentsLibrary', {
      version: options.version ?? '',
      async catalog() {
        calls.catalog += 1
        if (options.catalogError !== undefined) throw options.catalogError
        return structuredClone(typeof catalog === 'function' ? await catalog() : catalog)
      },
    })
    if (options.noPersona !== true) {
      ctx.services.set('agencyAgentsPersona', {
        getPrompt: (slug, division, locale) => readPrompt(slug, division, locale),
      })
    }
  }
  if (options.remote === true || options.remoteOnly === true) {
    ctx.services.set('agencyAgents', {
      async getCatalog() {
        calls.remoteCatalog += 1
        if (options.catalogError !== undefined) throw options.catalogError
        return structuredClone(typeof catalog === 'function' ? await catalog() : catalog)
      },
      getPrompt: (slug, division) => readPrompt(slug, division, undefined, true),
    })
  }
  return calls
}

export function installWorkspaces(ctx, rows = [], options = {}) {
  const registry = new FakeWorkspaceRegistry(rows, options)
  ctx.services.set('workspaceRegistry', registry)
  return registry
}
