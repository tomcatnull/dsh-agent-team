import assert from 'node:assert/strict'
import test from 'node:test'
import { TeamHost } from '../lib/host.js'
import {
  TASK_TYPES,
  classifyMediaModel,
  discoverGenerationTools,
  inferTaskType,
  resolveModelRoute,
} from '../lib/model-router.js'
import { MetadataStore } from '../lib/store.js'
import { validateConfig } from '../lib/validation.js'
import { completeMemberAgent, FakeContext, settle } from './helpers/fake-runtime.js'

const IMAGE = 'bailian-tokenplan/wan2.7-image'
const IMAGE_PRO = 'bailian-tokenplan/wan2.7-image-pro'
const AUDIO = 'bailian-tokenplan/qwen-audio-3.0-tts-plus'
const VIDEO = 'bailian-tokenplan/wan3.0-video'
const LEAD = { provider: 'fake', model: 'fake-model', reasoningEffort: 'high' }

function generationTool(name, taskType, models, modelParameter = 'model') {
  const properties = { prompt: { type: 'string', description: `Prompt for ${taskType} generation.` } }
  if (modelParameter !== null) properties[modelParameter] = { type: 'string', enum: models }
  return {
    name,
    description: `Generate ${taskType} output from a text prompt.`,
    parameters: { type: 'object', properties },
    output: { schema: { type: 'object' }, render: () => [] },
    execute: async () => ({}),
  }
}

async function setup(t, { allowedRoutes = [], hostConfig = {} } = {}) {
  const ctx = new FakeContext({ allowedRoutes })
  const store = await MetadataStore.open(ctx)
  const host = new TeamHost(ctx, store, { subagentProvider: 'spawn', ...hostConfig })
  t.after(() => host.dispose())
  return { ctx, store, host }
}

async function startedProject(host, name = 'Routing') {
  const created = await host.createProject({ name, goal: 'Verify routing', directory: process.cwd() })
  const started = await host.startLead(created.project.id)
  await host.addMember({ projectId: created.project.id, name: 'Routing member', role: 'member', skills: ['media'] })
  return { project: await host.getProject(created.project.id), lead: started.lead }
}

function taskFrom(state, projectId, taskId) {
  return state.tasks.find(task => task.projectId === projectId && task.id === taskId)
}

test('infers task types and recognizes only explicit provider/model media capabilities', () => {
  assert.deepEqual(TASK_TYPES, ['text', 'code', 'image', 'audio', 'video'])
  assert.equal(inferTaskType('Implement a parser', 'Handle nested input'), 'code')
  assert.equal(inferTaskType('Generate an image', 'Draw a logo'), 'image')
  assert.equal(inferTaskType(' synthesize speech ', 'Read the announcement'), 'audio')
  assert.equal(inferTaskType('Render a video', 'Create an animation'), 'video')
  assert.equal(inferTaskType('Write release notes', 'Summarize the changes'), 'text')
  assert.equal(inferTaskType('生成一张海报', '绘制城市夜景'), 'image')
  assert.equal(classifyMediaModel('bailian-tokenplan', 'wan2.7-image'), 'image')
  assert.equal(classifyMediaModel('bailian-tokenplan', 'qwen-audio-3.0-tts-plus'), 'audio')
  assert.equal(classifyMediaModel('bailian-tokenplan', 'happywan'), 'video')
  assert.equal(classifyMediaModel('another-provider', 'wan2.7-image'), null)
  assert.equal(classifyMediaModel('bailian-tokenplan', 'qwen-audio-3.0-asr'), null)
  assert.equal(classifyMediaModel('custom', 'image-x', [
    { provider: 'custom', model: 'image-x', capabilities: ['image'] },
  ]), 'image')
})

test('accepts explicit modelRouting capability extensions and rejects malformed configuration', () => {
  const config = validateConfig({
    modelRouting: { models: [{ provider: 'custom', model: 'image-x', capabilities: ['image', 'video'] }] },
  })
  assert.deepEqual(config.modelRouting.models, [
    { provider: 'custom', model: 'image-x', capabilities: ['image', 'video'] },
  ])
  assert.throws(() => validateConfig({
    modelRouting: { models: [{ provider: 'custom', model: 'image-x', capabilities: ['unknown'] }] },
  }), /taskType must be one of|capabilities/)
  assert.throws(() => validateConfig({
    modelRouting: { models: [{ provider: 'custom', model: 'image-x', capabilities: ['image', 'image'] }] },
  }), /must not repeat/)
})

test('discovers generation tools from names, descriptions, and schemas without treating readers as generators', () => {
  const tools = [
    { name: 'draw_asset', description: 'Create artwork', parameters: { type: 'object', properties: {} } },
    generationTool('speech', 'audio', [AUDIO.split('/')[1]], 'model_id'),
    { name: 'render_clip', description: 'Produce a movie', parameters: { type: 'object', properties: { modelId: { type: 'string', enum: ['wan3.0-video'] } } } },
    { name: 'read_image', description: 'Read an image file', parameters: { type: 'object', properties: {} } },
    { name: 'generic', description: 'Run a utility', parameters: { type: 'object', properties: { prompt: { type: 'string', description: 'Image generation prompt' } } } },
  ]
  const discovered = discoverGenerationTools(tools)
  assert.deepEqual(discovered.image.map(tool => tool.name), ['draw_asset', 'generic'])
  assert.deepEqual(discovered.audio.map(tool => tool.name), ['speech'])
  assert.equal(discovered.audio[0].modelParameter, 'model_id')
  assert.deepEqual(discovered.audio[0].models, ['qwen-audio-3.0-tts-plus'])
  assert.deepEqual(discovered.video.map(tool => tool.name), ['render_clip'])
  assert.equal(discovered.video[0].modelParameter, 'modelId')
})

test('resolves chat inheritance and validates allowed text/code defaults and overrides', () => {
  const inherited = resolveModelRoute({ leadSelection: LEAD, title: 'Write notes' })
  assert.equal(inherited.status, 'ready')
  assert.equal(inherited.executor, 'chat')
  assert.equal(inherited.provider, 'fake')
  assert.equal(inherited.model, 'fake-model')
  assert.equal(inherited.reasoningEffort, 'high')
  assert.equal(inherited.classificationSource, 'default')
  assert.equal(inherited.modelDefaultSource, 'lead')
  assert.equal(resolveModelRoute({ leadSelection: LEAD, taskType: 'code' }).classificationSource, 'lead')
  assert.equal(resolveModelRoute({ leadSelection: LEAD, title: 'Implement a parser' }).classificationSource, 'heuristic')
  assert.throws(
    () => resolveModelRoute({ leadSelection: LEAD, taskType: 'text', modelProvider: 'fake', model: 'fake-model' }),
    /not an allowed subagent route/,
  )
  assert.equal(resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'text',
    modelProvider: 'fake',
    model: 'fake-model',
    allowedRoutes: [{ provider: 'fake', model: 'fake-model' }],
  }).modelDefaultSource, 'task')
  const teamDefault = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'code',
    modelDefaults: { code: { provider: 'chat', model: 'coder' } },
    allowedRoutes: [{ provider: 'chat', model: 'coder' }],
  })
  assert.equal(teamDefault.provider, 'chat')
  assert.equal(teamDefault.model, 'coder')
  assert.equal(teamDefault.modelDefaultSource, 'team')
  const taskOverride = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'code',
    modelDefaults: { code: { provider: 'chat', model: 'coder' } },
    modelProvider: 'chat',
    model: 'reviewer',
    allowedRoutes: [{ provider: 'chat', model: 'coder' }, { provider: 'chat', model: 'reviewer' }],
  })
  assert.equal(taskOverride.model, 'reviewer')
  assert.equal(taskOverride.modelDefaultSource, 'task')
  assert.throws(
    () => resolveModelRoute({ leadSelection: LEAD, taskType: 'code', model: 'other-model' }),
    /not an allowed subagent route/,
  )
  assert.throws(() => resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'text',
    model: 'wan2.7-image',
    allowedRoutes: [{ provider: 'bailian-tokenplan', model: 'wan2.7-image' }],
  }), /must be a non-media chat model/)
})

test('uses text then code defaults for media chat orchestration and keeps media default precedence', () => {
  const allowedRoutes = [
    { provider: 'chat', model: 'text-model' },
    { provider: 'chat', model: 'code-model' },
    { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
    { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' },
  ]
  const tools = [generationTool('image_generate', 'image', ['wan2.7-image', 'wan2.7-image-pro'])]
  const route = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    modelDefaults: {
      text: { provider: 'chat', model: 'text-model' },
      code: { provider: 'chat', model: 'code-model' },
      image: { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' },
    },
    allowedRoutes,
    tools,
  })
  assert.equal(route.model, 'wan2.7-image-pro')
  assert.equal(route.modelDefaultSource, 'team')
  assert.deepEqual(route.orchestrationModel, { provider: 'chat', model: 'text-model' })
  const codeOrchestration = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    modelDefaults: { code: { provider: 'chat', model: 'code-model' } },
    allowedRoutes,
    tools,
  })
  assert.deepEqual(codeOrchestration.orchestrationModel, { provider: 'chat', model: 'code-model' })
  const override = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    modelDefaults: { image: { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' } },
    model: 'wan2.7-image',
    allowedRoutes,
    tools,
  })
  assert.equal(override.model, 'wan2.7-image')
  assert.equal(override.modelDefaultSource, 'task')
  assert.throws(() => resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    modelDefaults: { image: { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' } },
    allowedRoutes,
    tools: [generationTool('image_generate', 'image', ['wan2.7-image'])],
  }), /not accepted by any available image generation tool/)
})

test('intersects tool model enums with allowed media routes in allowed-list order', () => {
  const allowedRoutes = [
    { provider: 'bailian-tokenplan', model: 'qwen-image-3.0-pro' },
    { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
    { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' },
  ]
  const route = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    allowedRoutes,
    tools: [generationTool('image_generate', 'image', ['wan2.7-image', 'wan2.7-image-pro'])],
  })
  assert.equal(route.status, 'ready')
  assert.equal(route.provider, 'bailian-tokenplan')
  assert.equal(route.model, 'wan2.7-image')
  assert.equal(route.toolName, 'image_generate')
  assert.equal(route.classificationSource, 'lead')
})

test('does not let tool enums grant capability and fails closed for unknown or unauthorized models', () => {
  const route = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    allowedRoutes: [{ provider: 'another-provider', model: 'wan2.7-image' }],
    tools: [generationTool('image_generate', 'image', ['wan2.7-image'])],
  })
  assert.equal(route.status, 'unavailable')
  assert.match(route.reason, /explicitly mapped/)
  assert.throws(() => resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    model: 'custom-image',
    allowedRoutes: [],
    tools: [generationTool('image_generate', 'image', ['custom-image'])],
  }), /not an allowed subagent route/)
})

test('uses a tool-default route without claiming a selected provider/model when the tool has no model parameter', () => {
  const route = resolveModelRoute({
    leadSelection: LEAD,
    taskType: 'image',
    allowedRoutes: [],
    tools: [generationTool('image_default', 'image', [], null)],
  })
  assert.equal(route.status, 'ready')
  assert.equal(route.toolName, 'image_default')
  assert.equal(Object.hasOwn(route, 'provider'), false)
  assert.equal(Object.hasOwn(route, 'model'), false)
  assert.match(route.reason, /tool-default model/)
})

test('creates blocked media tasks without tools and clears the block when a tool appears before dispatch', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [{ provider: 'bailian-tokenplan', model: 'wan2.7-image' }],
  })
  const { project } = await startedProject(host)
  const created = await host.createTask({
    projectId: project.id,
    title: 'Generate a product image',
    taskType: 'image',
  })
  assert.equal(created.task.taskType, 'image')
  assert.equal(created.task.status, 'blocked')
  assert.equal(created.task.reviewStatus, 'blocked')
  assert.equal(created.task.modelRoute.status, 'unavailable')
  assert.match(created.task.feedback, /No active image generation tool/)
  await assert.rejects(
    host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision }),
    error => error.code === 'MODEL_ROUTE_UNAVAILABLE',
  )
  assert.equal(ctx.agentCalls.create.length, 0)

  ctx.tools.register(generationTool('image_generate', 'image', ['wan2.7-image']))
  const dispatched = await host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
  })
  assert.equal(dispatched.task.status, 'in_progress')
  assert.equal(dispatched.task.reviewStatus, 'none')
  assert.equal(dispatched.task.modelRoute.status, 'ready')
  assert.equal(dispatched.task.modelRoute.toolName, 'image_generate')
  assert.deepEqual(ctx.agentCalls.create.at(-1).agentOptions, { provider: 'fake', model: 'fake-model' })
  assert.match(ctx.agents.get(dispatched.sessionId).followups[0].content[0].text, /Generation tool: image_generate/)
  assert.match(ctx.agents.get(dispatched.sessionId).followups[0].content[0].text, /bailian-tokenplan\/wan2\.7-image/)
})

test('routes image, audio, and video tasks to their matching tools with orchestration agentOptions', async t => {
  const { ctx, store, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
      { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-tts-plus' },
      { provider: 'bailian-tokenplan', model: 'wan3.0-video' },
    ],
  })
  ctx.tools.register(generationTool('image_generate', 'image', ['wan2.7-image']))
  ctx.tools.register(generationTool('audio_generate', 'audio', ['qwen-audio-3.0-tts-plus']))
  ctx.tools.register(generationTool('video_generate', 'video', ['wan3.0-video']))
  const { project } = await startedProject(host)
  for (const [taskType, toolName] of [['image', 'image_generate'], ['audio', 'audio_generate'], ['video', 'video_generate']]) {
    const created = await host.createTask({ projectId: project.id, title: `${taskType} output`, taskType })
    assert.equal(created.task.modelRoute.status, 'ready')
    assert.equal(created.task.modelRoute.toolName, toolName)
    const dispatched = await host.dispatchTask({
      projectId: project.id,
      taskId: created.task.id,
      expectedRevision: created.task.revision,
    })
    assert.equal(dispatched.task.status, 'in_progress')
    assert.deepEqual(ctx.agentCalls.create.at(-1).agentOptions, { provider: 'fake', model: 'fake-model' })
    assert.match(ctx.agents.get(dispatched.sessionId).followups.at(-1).content[0].text, new RegExp(`Generation tool: ${toolName}`))
    completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({ criteriaIds: [], evidence: `${taskType} generated` }))
    await settle()
    await store.idle()
  }
})

test('validates explicit media models against task type, allowed routes, and tool enums', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
      { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' },
      { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-tts-plus' },
    ],
  })
  ctx.tools.register(generationTool('image_generate', 'image', ['wan2.7-image']))
  const { project } = await startedProject(host)
  await assert.rejects(host.createTask({
    projectId: project.id,
    title: 'Wrong type',
    taskType: 'image',
    model: 'qwen-audio-3.0-tts-plus',
  }), /not explicitly mapped to image generation/)
  await assert.rejects(host.createTask({
    projectId: project.id,
    title: 'Wrong tool enum',
    taskType: 'image',
    model: 'wan2.7-image-pro',
  }), /not accepted by any available image generation tool/)
  await assert.rejects(host.createTask({
    projectId: project.id,
    title: 'Wrong provider',
    taskType: 'image',
    modelProvider: 'other',
    model: 'wan2.7-image',
  }), /not an allowed subagent route/)
  await assert.rejects(host.createTask({
    projectId: project.id,
    title: 'Text override',
    taskType: 'text',
    modelProvider: 'other',
    model: 'other-model',
  }), /not an allowed subagent route/)
})

test('lists chat, allowed media models, and visible generation tools without leaking extra route fields', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'bailian-tokenplan', model: 'wan2.7-image', apiKey: 'never-return-this' },
      { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-tts-plus' },
      { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-asr' },
    ],
  })
  ctx.tools.register(generationTool('image_generate', 'image', ['wan2.7-image']))
  const { project } = await startedProject(host)
  const lead = ctx.agents.get(project.lead.sessionId)
  const routes = host.listModelRoutes(lead)
  assert.deepEqual(routes.chat, { provider: 'fake', model: 'fake-model' })
  assert.deepEqual(routes.allowedModels, [
    { provider: 'bailian-tokenplan', model: 'wan2.7-image', taskTypes: ['image'] },
    { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-tts-plus', taskTypes: ['audio'] },
    { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-asr', taskTypes: ['text', 'code'] },
  ])
  assert.deepEqual(routes.mediaModels.image, [{ provider: 'bailian-tokenplan', model: 'wan2.7-image' }])
  assert.deepEqual(routes.mediaModels.audio, [{ provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-tts-plus' }])
  assert.deepEqual(routes.mediaModels.video, [])
  assert.equal(routes.generationTools.image[0].name, 'image_generate')
  assert.equal(JSON.stringify(routes).includes('never-return-this'), false)
})

test('persists and updates routing metadata through planning, updates, and reload', async t => {
  const { ctx, store, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
      { provider: 'bailian-tokenplan', model: 'qwen-audio-3.0-tts-plus' },
    ],
  })
  ctx.tools.register(generationTool('image_generate', 'image', ['wan2.7-image']))
  ctx.tools.register(generationTool('audio_generate', 'audio', ['qwen-audio-3.0-tts-plus']))
  const { project } = await startedProject(host)
  const planned = await host.planTasks({
    projectId: project.id,
    tasks: [{
      key: 'asset',
      title: 'Create an asset',
      taskType: 'image',
      modelProvider: 'bailian-tokenplan',
      model: 'wan2.7-image',
      acceptance: ['Generated asset matches the requested content'],
    }],
  })
  const taskId = planned.keyToTaskId.asset
  let state = await host.listState()
  let task = taskFrom(state, project.id, taskId)
  assert.equal(task.taskType, 'image')
  assert.equal(task.modelRoute.toolName, 'image_generate')
  const updated = await host.updateTask({
    projectId: project.id,
    taskId,
    expectedRevision: task.revision,
    taskType: 'audio',
    model: 'qwen-audio-3.0-tts-plus',
  })
  assert.equal(updated.task.taskType, 'audio')
  assert.equal(updated.task.modelRoute.toolName, 'audio_generate')

  const lead = ctx.agents.get(project.lead.sessionId)
  const nativeTasks = ctx.agentTeams.listTasks(lead)
  await store.close()
  const reopened = await MetadataStore.open(ctx)
  const restoredHost = new TeamHost(ctx, reopened, { subagentProvider: 'spawn' })
  t.after(() => restoredHost.dispose())
  ctx.agentMap.delete(project.lead.sessionId)
  ctx.agentOrder = ctx.agentOrder.filter(id => id !== project.lead.sessionId)
  ctx.sessions.set(project.lead.sessionId, { id: project.lead.sessionId, projection: { enabled: false, tasks: nativeTasks } })
  state = await restoredHost.listState()
  task = taskFrom(state, project.id, taskId)
  assert.equal(task.taskType, 'audio')
  assert.equal(task.modelRoute.toolName, 'audio_generate')
  assert.equal(task.modelRoute.model, 'qwen-audio-3.0-tts-plus')
})

test('writes team text/code defaults and explicit task overrides into member agentOptions', async t => {
  const { ctx, store, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'chat', model: 'text-model' },
      { provider: 'chat', model: 'code-model' },
      { provider: 'chat', model: 'override-model' },
    ],
  })
  const team = await host.createCustomTeam({
    name: 'Default models',
    goal: 'Verify member model selection',
    members: [{ id: 'router', source: 'manual', name: 'Router', persona: 'Route tasks carefully.' }],
    modelDefaults: {
      text: { provider: 'chat', model: 'text-model' },
      code: { provider: 'chat', model: 'code-model' },
    },
  })
  const created = await host.createProject({ name: 'Defaults', goal: 'Ship', directory: process.cwd(), teamId: team.team.id })
  assert.deepEqual(created.project.modelDefaults.text, { provider: 'chat', model: 'text-model' })
  assert.deepEqual(created.project.teamSnapshot.modelDefaults.code, { provider: 'chat', model: 'code-model' })
  const started = await host.startLead(created.project.id)
  const member = started.project.members.find(candidate => candidate.role !== 'lead')
  const textTask = await host.createTask({
    projectId: created.project.id,
    title: 'Write notes',
    taskType: 'text',
    assigneeMemberId: member.id,
  })
  assert.equal(textTask.task.modelRoute.modelDefaultSource, 'team')
  const textDispatch = await host.dispatchTask({ projectId: created.project.id, taskId: textTask.task.id, expectedRevision: textTask.task.revision })
  assert.deepEqual(ctx.agentCalls.create.at(-1).agentOptions, { provider: 'chat', model: 'text-model' })
  completeMemberAgent(ctx.agents.get(textDispatch.sessionId), JSON.stringify({ criteriaIds: [], evidence: 'text done' }))
  await settle()

  const codeTask = await host.createTask({
    projectId: created.project.id,
    title: 'Implement parser',
    taskType: 'code',
    assigneeMemberId: member.id,
    modelProvider: 'chat',
    model: 'override-model',
  })
  assert.equal(codeTask.task.modelRoute.modelDefaultSource, 'task')
  const codeDispatch = await host.dispatchTask({ projectId: created.project.id, taskId: codeTask.task.id, expectedRevision: codeTask.task.revision })
  assert.deepEqual(ctx.agentCalls.create.at(-1).agentOptions, { provider: 'chat', model: 'override-model' })
  assert.equal(codeDispatch.task.modelRoute.modelDefaultSource, 'task')
  const state = await store.read()
  assert.deepEqual(Object.values(state.taskMeta).find(meta => meta.id === codeTask.task.id).modelRequest, {
    provider: 'chat',
    model: 'override-model',
  })
})

test('re-resolves pending tasks with updated project defaults and uses media defaults for tools', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [
      { provider: 'chat', model: 'text-model' },
      { provider: 'chat', model: 'updated-model' },
      { provider: 'bailian-tokenplan', model: 'wan2.7-image' },
      { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' },
    ],
  })
  ctx.tools.register(generationTool('image_generate', 'image', ['wan2.7-image', 'wan2.7-image-pro']))
  const created = await host.createProject({ name: 'Updated defaults', goal: 'Ship', directory: process.cwd() })
  const started = await host.startLead(created.project.id)
  await host.addMember({ projectId: created.project.id, name: 'Worker' })
  const project = await host.getProject(created.project.id)
  const member = project.members.find(candidate => candidate.role !== 'lead')
  const pending = await host.createTask({ projectId: project.id, title: 'Pending text', taskType: 'text', assigneeMemberId: member.id })
  await host.updateProject({
    projectId: project.id,
    modelDefaults: {
      text: { provider: 'chat', model: 'updated-model' },
      image: { provider: 'bailian-tokenplan', model: 'wan2.7-image-pro' },
    },
  })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: pending.task.id, expectedRevision: pending.task.revision })
  assert.equal(dispatched.task.modelRoute.model, 'updated-model')
  assert.deepEqual(ctx.agentCalls.create.at(-1).agentOptions, { provider: 'chat', model: 'updated-model' })
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({ criteriaIds: [], evidence: 'updated' }))
  await settle()

  const media = await host.createTask({ projectId: project.id, title: 'Product image', taskType: 'image', assigneeMemberId: member.id })
  assert.equal(media.task.modelRoute.model, 'wan2.7-image-pro')
  assert.equal(media.task.modelRoute.modelDefaultSource, 'team')
  assert.deepEqual(media.task.modelRoute.orchestrationModel, { provider: 'chat', model: 'updated-model' })
  const mediaDispatch = await host.dispatchTask({ projectId: project.id, taskId: media.task.id, expectedRevision: media.task.revision })
  assert.deepEqual(ctx.agentCalls.create.at(-1).agentOptions, { provider: 'chat', model: 'updated-model' })
  assert.match(ctx.agents.get(mediaDispatch.sessionId).followups.at(-1).content[0].text, /Generation model: wan2\.7-image-pro/)
})

test('blocks media dispatch when the generation tool is not visible in the member scope', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [{ provider: 'bailian-tokenplan', model: 'wan2.7-image' }],
  })
  const { project } = await startedProject(host)
  const lead = ctx.agents.get(project.lead.sessionId)
  const tool = generationTool('image_generate', 'image', ['wan2.7-image'])
  ctx.tools.register(tool)
  const created = await host.createTask({ projectId: project.id, title: 'Scoped image', taskType: 'image' })
  ctx.tools.getAll = scope => scope?.id === lead.id ? [tool] : []

  await assert.rejects(
    host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision }),
    error => error.code === 'MODEL_ROUTE_UNAVAILABLE',
  )
  const state = await host.listState()
  const task = taskFrom(state, project.id, created.task.id)
  assert.equal(task.status, 'blocked')
  assert.equal(task.reviewStatus, 'blocked')
  assert.match(task.feedback, /No active image generation tool/)
  assert.equal(ctx.agentTeams.listTasks(lead)[0].status, 'pending')
  assert.equal(ctx.agentTeams.listTasks(lead)[0].ownerId, undefined)
  assert.equal(ctx.agentCalls.create.length, 1)
  assert.equal(ctx.agents.get(ctx.agentCalls.create[0].sessionId), undefined)
})

test('blocks media rework before followup when the member loses tool visibility', async t => {
  const { ctx, host } = await setup(t, {
    allowedRoutes: [{ provider: 'bailian-tokenplan', model: 'wan2.7-image' }],
  })
  const { project } = await startedProject(host)
  const lead = ctx.agents.get(project.lead.sessionId)
  const tool = generationTool('image_generate', 'image', ['wan2.7-image'])
  ctx.tools.register(tool)
  const created = await host.createTask({ projectId: project.id, title: 'Rework image', taskType: 'image' })
  const dispatched = await host.dispatchTask({ projectId: project.id, taskId: created.task.id, expectedRevision: created.task.revision })
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({ criteriaIds: [], evidence: 'image done' }))
  await settle()
  ctx.tools.getAll = scope => scope?.id === lead.id ? [tool] : []

  await host.reviewTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: dispatched.task.revision,
    decision: 'return',
    feedback: 'Revise the image',
  })
  const state = await host.listState()
  const task = taskFrom(state, project.id, created.task.id)
  assert.equal(task.status, 'blocked')
  assert.equal(task.reviewStatus, 'blocked')
  assert.equal(ctx.agents.get(dispatched.sessionId).followups.length, 1)
})

test('stores image and file attachment metadata as evidence when no text is returned', async t => {
  const { ctx, store, host } = await setup(t)
  const { project } = await startedProject(host)
  const created = await host.createTask({ projectId: project.id, title: 'Return attachments' })
  const dispatched = await host.dispatchTask({
    projectId: project.id,
    taskId: created.task.id,
    expectedRevision: created.task.revision,
  })
  completeMemberAgent(ctx.agents.get(dispatched.sessionId), JSON.stringify({
    criteriaIds: [],
    evidence: 'image-1 file-1 result.bin',
  }))
  await settle()
  await store.idle()
  const state = await host.listState()
  const task = taskFrom(state, project.id, dispatched.task.id)
  assert.equal(task.status, 'review')
  assert.match(task.evidence.at(-1).value, /image-1/)
  assert.match(task.evidence.at(-1).value, /file-1/)
  assert.match(task.evidence.at(-1).value, /result\.bin/)
  assert.doesNotMatch(task.evidence.at(-1).value, /without textual output/)
})
