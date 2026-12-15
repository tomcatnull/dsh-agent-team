import { TeamHost } from './lib/host.js'
import { registerHttpRoute } from './lib/http.js'
import { MetadataStore } from './lib/store.js'
import { registerTools } from './lib/tools.js'
import { validateConfig } from './lib/validation.js'

export const inject = [
  'storage',
  'webServer',
  'tools',
  'subagents',
  'subagentModelSelection',
  'agents',
  'agentDefaultModel',
  'agentTeams',
  'sessionData',
  'sessionProjections',
  'systemPrompt',
]

export async function apply(ctx, config = {}) {
  const normalizedConfig = validateConfig(config)
  const store = await MetadataStore.open(ctx, normalizedConfig.storageBackend)
  const host = new TeamHost(ctx, store, normalizedConfig)
  ctx.effect(() => () => host.dispose(), 'dsh-agent-team.lifecycle')
  void host.renameExistingLeadSessions().catch(error => {
    ctx.logger?.warn?.(`dsh-agent-team: failed to rename existing lead sessions: ${String(error)}`)
  })
  void host.syncPresetTeams().catch(error => {
    ctx.logger?.warn?.(`dsh-agent-team: failed to synchronize preset teams: ${String(error)}`)
  })
  host.startAutoAdvance()
  ctx.effect(() => registerHttpRoute(ctx, host), 'dsh-agent-team.http')
  registerTools(ctx, host)
  void host.ensureExpertsImported().catch(error => {
    ctx.logger?.warn?.(`dsh-agent-team: failed to import Agency experts: ${String(error)}`)
  })
  ctx.on('agent/disposed', ({ agent }) => {
    void host.onAgentDisposed(agent).catch(error => {
      ctx.logger?.warn?.(`dsh-agent-team: failed to update disposed lead state: ${String(error)}`)
    })
  })
}
