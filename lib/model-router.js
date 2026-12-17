import { invalid, TeamPluginError } from './errors.js'
import { normalizeModelDefaults } from './model-defaults.js'

export const TASK_TYPES = Object.freeze(['text', 'code', 'image', 'audio', 'video'])
export const MEDIA_TASK_TYPES = Object.freeze(['image', 'audio', 'video'])
export const MODEL_CATALOG_CACHE_TTL_MS = 1000

// DSH 0.3.0-rc.1 exposes text/image input modalities, not media generation.
// These explicit IDs are generation-model capabilities, never chat routes.
export const BUILTIN_MEDIA_MODEL_CAPABILITIES = Object.freeze({
  'bailian-tokenplan/wan2.7-image': Object.freeze(['image']),
  'bailian-tokenplan/wan2.7-image-pro': Object.freeze(['image']),
  'bailian-tokenplan/qwen-image-3.0-pro': Object.freeze(['image']),
  'bailian-tokenplan/qwen-audio-3.0-tts-plus': Object.freeze(['audio']),
  'bailian-tokenplan/qwen-audio-3.0-realtime-plus': Object.freeze(['audio']),
  'bailian-tokenplan/wan3.0-video': Object.freeze(['video']),
  'bailian-tokenplan/happywan': Object.freeze(['video']),
})

const CODE_PATTERN = /\b(?:code|coding|program|programming|implement|implementation|refactor|bug|fix|function|api|script|debug|test)\b|代码|编码|编程|实现|重构|修复|函数|接口|脚本|调试|测试/i
const IMAGE_SUBJECT_PATTERN = /\b(?:image|picture|illustration|logo|poster|icon|artwork)\b|图片|图像|插画|海报|图标|logo/i
const IMAGE_ACTION_PATTERN = /\b(?:generate|generation|create|draw|drawing|render|produce|make|edit)\b|生成|绘制|渲染|制作|生图|修图/i
const AUDIO_SUBJECT_PATTERN = /\b(?:audio|speech|voice|sound|music|tts|narration|voiceover)\b|音频|语音|声音|音乐|配音|朗读/i
const AUDIO_ACTION_PATTERN = /\b(?:generate|generation|synthesize|synthesis|create|render|produce|compose|speak|clone)\b|生成|合成|制作|录制|配音|朗读/i
const VIDEO_SUBJECT_PATTERN = /\b(?:video|animation|film|movie|clip)\b|视频|动画|影片|片段/i
const VIDEO_ACTION_PATTERN = /\b(?:generate|generation|create|render|produce|make|animate|compose)\b|生成|渲染|制作|拍摄/i

function stringValue(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function serviceOf(ctx, name) {
  const service = typeof ctx?.get === 'function' ? ctx.get(name) : undefined
  return service ?? ctx?.[name]
}

function routeKey(provider, model) {
  return `${provider}\u0000${model}`
}

function modelCatalogError(message) {
  return new TeamPluginError('MODEL_CATALOG_UNAVAILABLE', message, 503)
}

function selectionOf(value) {
  const provider = stringValue(value?.provider)
  const model = stringValue(value?.model)
  if (provider === '' || model === '') return null
  const reasoningEffort = stringValue(value?.reasoningEffort)
  return {
    provider,
    model,
    ...(reasoningEffort === '' ? {} : { reasoningEffort }),
  }
}

function allowedRouteList(value) {
  if (!Array.isArray(value)) return []
  return value.map(selectionOf).filter(route => route !== null)
}

function configuredRouteList(value) {
  return Array.isArray(value) ? value : []
}

function routeTaskTypes(route, configuredModels = []) {
  const capabilities = new Set()
  let configured = false
  for (const candidate of configuredRouteList(configuredModels)) {
    if (candidate?.provider !== route.provider || candidate?.model !== route.model) continue
    configured = true
    for (const capability of Array.isArray(candidate.capabilities) ? candidate.capabilities : []) {
      if (TASK_TYPES.includes(capability)) capabilities.add(capability)
    }
  }
  for (const capability of BUILTIN_MEDIA_MODEL_CAPABILITIES[`${route.provider}/${route.model}`] ?? []) {
    capabilities.add(capability)
  }
  if (!configured && capabilities.size === 0) {
    capabilities.add('text')
    capabilities.add('code')
  }
  return TASK_TYPES.filter(taskType => capabilities.has(taskType))
}

function findRoute(routes, provider, model) {
  return routes.find(route => (provider === '' || route.provider === provider)
    && (model === '' || route.model === model))
}

function chatSelection(route) {
  return route === undefined ? null : selectionOf(route)
}

export function inferTaskType(title, description) {
  const text = `${stringValue(title)} ${stringValue(description)}`
  if (CODE_PATTERN.test(text)) return 'code'
  if (IMAGE_SUBJECT_PATTERN.test(text) && IMAGE_ACTION_PATTERN.test(text)) return 'image'
  if (AUDIO_SUBJECT_PATTERN.test(text) && AUDIO_ACTION_PATTERN.test(text)) return 'audio'
  if (VIDEO_SUBJECT_PATTERN.test(text) && VIDEO_ACTION_PATTERN.test(text)) return 'video'
  return 'text'
}

export function normalizeTaskType(value, title, description) {
  if (value === undefined || value === null || value === '') return inferTaskType(title, description)
  if (!TASK_TYPES.includes(value)) throw invalid(`taskType must be one of: ${TASK_TYPES.join(', ')}`)
  return value
}

export function mediaCapabilitiesOf(provider, model, configuredModels = []) {
  const normalizedProvider = stringValue(provider)
  const normalizedModel = stringValue(model)
  const capabilities = new Set(BUILTIN_MEDIA_MODEL_CAPABILITIES[`${normalizedProvider}/${normalizedModel}`] ?? [])
  for (const route of configuredRouteList(configuredModels)) {
    if (route?.provider !== normalizedProvider || route?.model !== normalizedModel) continue
    for (const capability of Array.isArray(route.capabilities) ? route.capabilities : []) {
      if (MEDIA_TASK_TYPES.includes(capability)) capabilities.add(capability)
    }
  }
  return MEDIA_TASK_TYPES.filter(taskType => capabilities.has(taskType))
}

export function classifyMediaModel(provider, model, configuredModels = []) {
  return mediaCapabilitiesOf(provider, model, configuredModels)[0] ?? null
}

function schemaText(value, depth = 0) {
  if (depth > 4 || value === null || typeof value !== 'object') return ''
  const parts = []
  for (const key of ['name', 'title', 'description']) {
    const text = stringValue(value[key])
    if (text !== '') parts.push(text)
  }
  if (value.properties !== null && typeof value.properties === 'object') {
    for (const [name, schema] of Object.entries(value.properties)) {
      parts.push(name, schemaText(schema, depth + 1))
    }
  }
  if (Array.isArray(value.items)) {
    for (const item of value.items) parts.push(schemaText(item, depth + 1))
  } else if (value.items !== null && typeof value.items === 'object') {
    parts.push(schemaText(value.items, depth + 1))
  }
  return parts.join(' ')
}

function modelParameterOf(tool) {
  const properties = tool?.parameters?.properties
  if (properties === null || typeof properties !== 'object' || Array.isArray(properties)) return null
  for (const name of ['model', 'model_id', 'modelId']) {
    const schema = properties[name]
    if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) continue
    const models = Array.isArray(schema.enum)
      ? [...new Set(schema.enum.map(stringValue).filter(Boolean))]
      : []
    const defaultModel = stringValue(schema.default) || stringValue(schema.const) || models[0] || ''
    return {
      name,
      models,
      ...(defaultModel === '' ? {} : { defaultModel }),
    }
  }
  return null
}

function generationTypesOf(tool) {
  const name = stringValue(tool?.name).replaceAll(/[_-]+/g, ' ')
  const description = stringValue(tool?.description)
  const schema = schemaText(tool?.parameters)
  const text = `${name} ${description} ${schema}`
  const types = []
  if (IMAGE_SUBJECT_PATTERN.test(text) && IMAGE_ACTION_PATTERN.test(text)) types.push('image')
  if (AUDIO_SUBJECT_PATTERN.test(text) && AUDIO_ACTION_PATTERN.test(text)) types.push('audio')
  if (VIDEO_SUBJECT_PATTERN.test(text) && VIDEO_ACTION_PATTERN.test(text)) types.push('video')
  return types
}

export function discoverGenerationTools(tools) {
  const grouped = { image: [], audio: [], video: [] }
  for (const tool of Array.isArray(tools) ? tools : []) {
    const taskTypes = generationTypesOf(tool)
    if (taskTypes.length === 0) continue
    const parameter = modelParameterOf(tool)
    const descriptor = {
      name: stringValue(tool?.name),
      description: stringValue(tool?.description).slice(0, 500),
      ...(parameter === null ? {} : {
        modelParameter: parameter.name,
        models: [...parameter.models],
        ...(parameter.defaultModel === undefined ? {} : { defaultModel: parameter.defaultModel }),
      }),
    }
    for (const taskType of taskTypes) grouped[taskType].push(descriptor)
  }
  return grouped
}

function unavailable(taskType, reason, selection, classificationSource, modelDefaultSource, orchestrationModel) {
  return {
    status: 'unavailable',
    taskType,
    executor: 'tool',
    ...(selection === null ? {} : { provider: selection.provider, model: selection.model }),
    reason,
    classificationSource,
    modelDefaultSource,
    orchestrationModel,
  }
}

function toolAcceptsModel(tool, selection) {
  return tool.modelParameter !== undefined
    && (tool.models === undefined || tool.models.length === 0 || tool.models.includes(selection.model))
}

export function resolveModelRoute({
  leadSelection,
  title = '',
  description = '',
  taskType,
  modelProvider,
  model,
  modelDefaults,
  tools = [],
  allowedRoutes = [],
  configuredModels = [],
} = {}) {
  const explicitTaskType = taskType !== undefined && taskType !== null && taskType !== ''
  const resolvedTaskType = normalizeTaskType(taskType, title, description)
  const classificationSource = explicitTaskType ? 'lead' : resolvedTaskType === 'text' ? 'default' : 'heuristic'
  const current = selectionOf(leadSelection)
  const defaults = normalizeModelDefaults(modelDefaults)
  const requestedProvider = stringValue(modelProvider)
  const requestedModel = stringValue(model)
  const hasTaskModel = requestedProvider !== '' || requestedModel !== ''

  if (resolvedTaskType === 'text' || resolvedTaskType === 'code') {
    let selected = null
    let modelDefaultSource = 'lead'
    if (hasTaskModel) {
      modelDefaultSource = 'task'
      const routes = allowedRouteList(allowedRoutes)
      const route = findRoute(routes, requestedProvider, requestedModel)
      if (route === undefined) {
        throw invalid(`model ${requestedProvider || '(any provider)'}/${requestedModel || '(any model)'} is not an allowed subagent route`)
      }
      const taskTypes = routeTaskTypes(route, configuredModels)
      if (taskTypes.some(taskType => MEDIA_TASK_TYPES.includes(taskType))) {
        throw invalid(`text/code model ${route.provider}/${route.model} must be a non-media chat model`)
      }
      if (!taskTypes.includes(resolvedTaskType)) {
        throw invalid(`model ${route.provider}/${route.model} is not configured for ${resolvedTaskType} tasks`)
      }
      selected = chatSelection(route)
    } else if (defaults[resolvedTaskType] !== null) {
      modelDefaultSource = 'team'
      const route = findRoute(allowedRouteList(allowedRoutes), defaults[resolvedTaskType].provider, defaults[resolvedTaskType].model)
      if (route === undefined) {
        throw invalid(`team default model ${defaults[resolvedTaskType].provider}/${defaults[resolvedTaskType].model} is not an allowed subagent route`)
      }
      const taskTypes = routeTaskTypes(route, configuredModels)
      if (taskTypes.some(taskType => MEDIA_TASK_TYPES.includes(taskType))) {
        throw invalid(`team default model ${route.provider}/${route.model} must be a non-media chat model`)
      }
      if (!taskTypes.includes(resolvedTaskType)) {
        throw invalid(`team default model ${route.provider}/${route.model} is not configured for ${resolvedTaskType} tasks`)
      }
      selected = chatSelection(route)
    } else {
      selected = current
    }

    if (current === null) {
      if (selected !== null) {
        return {
          status: 'ready',
          taskType: resolvedTaskType,
          executor: 'chat',
          provider: selected.provider,
          model: selected.model,
          ...(selected.reasoningEffort === undefined ? {} : { reasoningEffort: selected.reasoningEffort }),
          reason: `Uses the ${modelDefaultSource} chat model ${selected.provider}/${selected.model}.`,
          classificationSource,
          modelDefaultSource,
          orchestrationModel: { ...selected },
        }
      }
      return {
        status: 'unavailable',
        taskType: resolvedTaskType,
        executor: 'chat',
        reason: 'The lead has no current chat model to inherit.',
        classificationSource,
        modelDefaultSource,
        orchestrationModel: null,
      }
    }
    if (selected === null) selected = current
    const sourceDescription = modelDefaultSource === 'task'
      ? 'task override'
      : modelDefaultSource === 'team'
        ? 'team default'
        : 'lead chat model inheritance'
    return {
      status: 'ready',
      taskType: resolvedTaskType,
      executor: 'chat',
      provider: selected.provider,
      model: selected.model,
      ...(selected.reasoningEffort === undefined ? {} : { reasoningEffort: selected.reasoningEffort }),
      reason: `Uses ${sourceDescription} ${selected.provider}/${selected.model}.`,
      classificationSource,
      modelDefaultSource,
      orchestrationModel: { ...selected },
    }
  }

  const routes = allowedRouteList(allowedRoutes)
  const teamDefault = defaults[resolvedTaskType]
  let selected = null
  let modelDefaultSource = 'lead'
  if (hasTaskModel) {
    modelDefaultSource = 'task'
    if (requestedModel !== '') {
      const matches = routes.filter(route => route.model === requestedModel
        && (requestedProvider === '' || route.provider === requestedProvider))
      if (matches.length === 0) {
        throw invalid(`model ${requestedProvider || '(any provider)'}/${requestedModel} is not an allowed subagent route`)
      }
      selected = matches[0]
    } else {
      selected = routes.find(route => route.provider === requestedProvider
        && classifyMediaModel(route.provider, route.model, configuredModels) === resolvedTaskType) ?? null
      if (selected === null) {
        throw invalid(`provider ${requestedProvider} has no allowed model mapped to ${resolvedTaskType} generation`)
      }
    }
    if (classifyMediaModel(selected.provider, selected.model, configuredModels) !== resolvedTaskType) {
      throw invalid(`model ${selected.provider}/${selected.model} is not explicitly mapped to ${resolvedTaskType} generation`)
    }
  } else if (teamDefault !== null) {
    modelDefaultSource = 'team'
    selected = findRoute(routes, teamDefault.provider, teamDefault.model) ?? null
    if (selected === null) {
      throw invalid(`team default model ${teamDefault.provider}/${teamDefault.model} is not an allowed subagent route`)
    }
    if (classifyMediaModel(selected.provider, selected.model, configuredModels) !== resolvedTaskType) {
      throw invalid(`team default model ${selected.provider}/${selected.model} is not explicitly mapped to ${resolvedTaskType} generation`)
    }
  }

  let orchestrationModel = current
  for (const chatTaskType of ['text', 'code']) {
    const chatDefault = defaults[chatTaskType]
    if (chatDefault === null) continue
    const chatRoute = findRoute(routes, chatDefault.provider, chatDefault.model)
    if (chatRoute === undefined) {
      throw invalid(`team default model ${chatDefault.provider}/${chatDefault.model} is not an allowed subagent route`)
    }
    const taskTypes = routeTaskTypes(chatRoute, configuredModels)
    if (taskTypes.some(taskType => MEDIA_TASK_TYPES.includes(taskType)) || !taskTypes.includes(chatTaskType)) {
      throw invalid(`team default model ${chatRoute.provider}/${chatRoute.model} must be an allowed non-media ${chatTaskType} chat model`)
    }
    orchestrationModel = chatSelection(chatRoute)
    break
  }

  if (orchestrationModel === null) {
    return unavailable(resolvedTaskType, 'No text/code default or lead chat model is available to orchestrate the generation tool.', selected, classificationSource, modelDefaultSource, null)
  }

  const generationTools = discoverGenerationTools(tools)[resolvedTaskType]
  if (generationTools.length === 0) {
    return unavailable(resolvedTaskType, `No active ${resolvedTaskType} generation tool is available to the lead.`, selected, classificationSource, modelDefaultSource, orchestrationModel)
  }

  if (selected === null && modelDefaultSource === 'lead') {
    selected = routes.find(route => classifyMediaModel(route.provider, route.model, configuredModels) === resolvedTaskType
      && generationTools.some(tool => toolAcceptsModel(tool, route))) ?? null
  }

  const toolDefault = generationTools.find(tool => tool.modelParameter === undefined)
  if (selected === null && toolDefault !== undefined && !hasTaskModel && teamDefault === null) {
    return {
      status: 'ready',
      taskType: resolvedTaskType,
      executor: 'tool',
      toolName: toolDefault.name,
      reason: `Uses generation tool ${toolDefault.name} with its tool-default model; the child uses ${orchestrationModel.provider}/${orchestrationModel.model} for chat orchestration.`,
      classificationSource,
      modelDefaultSource: 'tool',
      orchestrationModel: { ...orchestrationModel },
    }
  }

  if (selected === null) {
    const hasCapableRoute = routes.some(route => classifyMediaModel(route.provider, route.model, configuredModels) === resolvedTaskType)
    return unavailable(
      resolvedTaskType,
      hasCapableRoute
        ? `No ${resolvedTaskType} generation tool accepts an allowed, explicitly mapped model.`
        : `No allowed subagent model is explicitly mapped to ${resolvedTaskType} generation.`,
      null,
      classificationSource,
      modelDefaultSource,
      orchestrationModel,
    )
  }

  const tool = generationTools.find(candidate => toolAcceptsModel(candidate, selected))
  if (tool === undefined) {
    if (modelDefaultSource === 'task' || modelDefaultSource === 'team') {
      throw invalid(`model ${selected.provider}/${selected.model} is not accepted by any available ${resolvedTaskType} generation tool`)
    }
    return unavailable(resolvedTaskType, `No ${resolvedTaskType} generation tool accepts the allowed model ${selected.provider}/${selected.model}.`, selected, classificationSource, modelDefaultSource, orchestrationModel)
  }

  return {
    status: 'ready',
    taskType: resolvedTaskType,
    executor: 'tool',
    provider: selected.provider,
    model: selected.model,
    toolName: tool.name,
    reason: `Uses generation tool ${tool.name} with allowed model ${selected.provider}/${selected.model}; the child uses ${orchestrationModel.provider}/${orchestrationModel.model} for chat orchestration.`,
    classificationSource,
    modelDefaultSource,
    orchestrationModel: { ...orchestrationModel },
  }
}

export class ModelRouter {
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.configuredModels = configuredRouteList(config?.models)
    this.catalogCache = null
    this.catalogInflight = null
  }

  currentSelection(lead) {
    return selectionOf(lead?.model?.current?.())
  }

  allowedRouteState() {
    const service = serviceOf(this.ctx, 'subagentModelSelection')
    if (service === undefined || service === null) return { routes: [], settingsDisabled: false }
    const routes = service.allowedRoutes?.()
    return {
      routes: allowedRouteList(routes),
      settingsDisabled: routes === undefined,
    }
  }

  allowedRoutes() {
    return this.allowedRouteState().routes
  }

  modelsForAllowedRoutes(routes) {
    const models = []
    const seen = new Set()
    for (const route of routes) {
      const key = routeKey(route.provider, route.model)
      if (seen.has(key)) continue
      seen.add(key)
      models.push({
        provider: route.provider,
        model: route.model,
        taskTypes: routeTaskTypes(route, this.configuredModels),
      })
    }
    return models
  }

  availableModels() {
    return this.modelsForAllowedRoutes(this.allowedRoutes())
  }

  async catalogBody() {
    const now = Date.now()
    if (this.catalogCache !== null && this.catalogCache.expiresAt > now) return this.catalogCache.value
    if (this.catalogInflight !== null) return this.catalogInflight
    const controller = serviceOf(this.ctx, 'modelController')
    if (controller === undefined || controller === null || typeof controller.catalog !== 'function') {
      throw modelCatalogError('The DSH model catalog service is unavailable.')
    }

    const run = Promise.resolve()
      .then(() => controller.catalog())
      .then(catalog => {
        if (catalog === null || typeof catalog !== 'object' || !Array.isArray(catalog.groups)) {
          throw modelCatalogError('The DSH model catalog returned an invalid response.')
        }
        return catalog
      })
      .catch(() => {
        throw modelCatalogError('Failed to read the DSH model catalog.')
      })
    this.catalogInflight = run
    try {
      const catalog = await run
      this.catalogCache = { value: catalog, expiresAt: Date.now() + MODEL_CATALOG_CACHE_TTL_MS }
      return catalog
    } finally {
      if (this.catalogInflight === run) this.catalogInflight = null
    }
  }

  catalogStateFrom(catalog) {
    if (catalog === null || typeof catalog !== 'object' || !Array.isArray(catalog.groups)) {
      throw modelCatalogError('The DSH model catalog returned an invalid response.')
    }
    const authorization = this.allowedRouteState()

    const catalogFailures = Array.isArray(catalog.failures)
      ? catalog.failures.map(failure => ({
        id: stringValue(failure?.id),
        name: stringValue(failure?.name) || stringValue(failure?.id),
        message: stringValue(failure?.message),
      })).filter(failure => failure.id !== '')
      : []
    const failedProviders = new Set(catalogFailures.map(failure => failure.id))
    const authorizedRoutes = new Map()
    for (const route of authorization.routes) {
      const key = routeKey(route.provider, route.model)
      if (!authorizedRoutes.has(key)) authorizedRoutes.set(key, route)
    }

    const catalogModels = []
    const seen = new Set()
    for (const group of catalog.groups) {
      const provider = stringValue(group?.id)
      if (provider === '' || !Array.isArray(group?.models)) {
        throw modelCatalogError('The DSH model catalog returned an invalid provider group.')
      }
      for (const entry of group.models) {
        const model = stringValue(entry?.id)
        if (model === '') throw modelCatalogError('The DSH model catalog returned an invalid model entry.')
        const key = routeKey(provider, model)
        if (seen.has(key)) continue
        seen.add(key)
        const authorized = authorizedRoutes.has(key)
        const unavailable = !authorized || failedProviders.has(provider)
        const authorizationReason = !authorized
          ? authorization.settingsDisabled ? 'settings_disabled' : 'not_allowed'
          : failedProviders.has(provider) ? 'catalog_unavailable' : 'allowed'
        catalogModels.push({
          provider,
          model,
          name: stringValue(entry?.name) || model,
          taskTypes: routeTaskTypes({ provider, model }, this.configuredModels),
          authorized,
          unavailable,
          authorizationReason,
        })
      }
    }

    for (const route of authorization.routes) {
      const key = routeKey(route.provider, route.model)
      if (seen.has(key)) continue
      seen.add(key)
      catalogModels.push({
        provider: route.provider,
        model: route.model,
        name: route.model,
        taskTypes: routeTaskTypes(route, this.configuredModels),
        authorized: true,
        unavailable: true,
        authorizationReason: failedProviders.has(route.provider) ? 'catalog_unavailable' : 'not_in_catalog',
      })
    }

    return {
      catalogModels,
      allowedModels: this.modelsForAllowedRoutes(authorization.routes),
      catalogFailures,
    }
  }

  async catalogState() {
    return this.catalogStateFrom(await this.catalogBody())
  }

  async catalogModels() {
    return (await this.catalogState()).catalogModels
  }

  toolsFor(lead) {
    if (lead === undefined || lead === null) return []
    try {
      return this.ctx.tools?.getAll?.(lead) ?? []
    } catch {
      // A missing selected tool root is equivalent to no visible generation tool.
      return []
    }
  }

  resolveTaskRoute({ lead, title, description, taskType, modelProvider, model, modelDefaults, toolsAgent }) {
    return resolveModelRoute({
      leadSelection: this.currentSelection(lead),
      title,
      description,
      taskType,
      modelProvider,
      model,
      modelDefaults,
      tools: this.toolsFor(toolsAgent ?? lead),
      allowedRoutes: this.allowedRoutes(),
      configuredModels: this.configuredModels,
    })
  }

  async listModelRoutes(lead) {
    const resolvedLead = lead ?? this.ctx.agents?.currentInitiator?.()
    const catalog = await this.catalogState()
    const mediaModels = { image: [], audio: [], video: [] }
    for (const route of catalog.catalogModels) {
      if (!route.authorized || route.unavailable) continue
      for (const taskType of route.taskTypes) {
        if (MEDIA_TASK_TYPES.includes(taskType)) mediaModels[taskType].push({ provider: route.provider, model: route.model })
      }
    }
    return {
      chat: this.currentSelection(resolvedLead),
      allowedModels: catalog.allowedModels,
      catalogModels: catalog.catalogModels,
      catalogFailures: catalog.catalogFailures,
      mediaModels,
      generationTools: discoverGenerationTools(this.toolsFor(resolvedLead)),
    }
  }
}
