import { conflict, notFound, TeamPluginError } from './errors.js'

export class NativeTeams {
  constructor(ctx) {
    this.ctx = ctx
  }

  liveAgent(project) {
    const sessionId = project.lead.sessionId
    if (sessionId === null || sessionId === undefined) return undefined
    return this.ctx.agents.get(sessionId)
  }

  requireLiveLead(project) {
    const agent = this.liveAgent(project)
    if (agent === undefined) {
      throw conflict(`project "${project.id}" has no live lead; call startLead first`, 'LEAD_NOT_LIVE')
    }
    if (this.ctx.subagents.rootOf(agent) !== agent) {
      throw conflict(`project "${project.id}" lead is not a subagent tree root`, 'LEAD_NOT_ROOT')
    }
    return agent
  }

  async listTasks(project) {
    const sessionId = project.lead.sessionId
    if (sessionId === null || sessionId === undefined) return []
    const live = this.liveAgent(project)
    if (live !== undefined) {
      if (this.ctx.subagents.rootOf(live) !== live) {
        throw conflict(`project "${project.id}" lead is not a subagent tree root`, 'LEAD_NOT_ROOT')
      }
      if (!this.ctx.agentTeams.isEnabled(live)) {
        const snapshot = this.ctx.sessionProjections.getProjections(live.session, ['agentTeam'])
        if (snapshot.error !== undefined) {
          throw new TeamPluginError('NATIVE_STATE_CORRUPT', String(snapshot.error), 500)
        }
        const view = snapshot.values?.agentTeam
        if (view === undefined) return []
        if (view.failure !== undefined) {
          throw new TeamPluginError('NATIVE_STATE_CORRUPT', view.failure, 500)
        }
        return view.tasks.filter(task => task.status !== 'deleted')
      }
      return this.ctx.agentTeams.listTasks(live).filter(task => task.status !== 'deleted')
    }

    let data
    try {
      data = await this.ctx.sessionData.open(sessionId, { mode: 'read' })
    } catch (error) {
      throw new TeamPluginError('NATIVE_STATE_UNAVAILABLE', `cannot read lead session "${sessionId}"`, 500, { cause: error })
    }
    const snapshot = this.ctx.sessionProjections.getProjections(data, ['agentTeam'])
    if (snapshot.error !== undefined) {
      throw new TeamPluginError('NATIVE_STATE_CORRUPT', String(snapshot.error), 500)
    }
    const view = snapshot.values?.agentTeam
    if (view === undefined) return []
    if (view.failure !== undefined) {
      throw new TeamPluginError('NATIVE_STATE_CORRUPT', view.failure, 500)
    }
    return view.tasks.filter(task => task.status !== 'deleted')
  }

  async getTask(project, taskId) {
    const task = (await this.listTasks(project)).find(candidate => candidate.id === taskId)
    if (task === undefined) throw notFound(`task "${taskId}" was not found in project "${project.id}"`)
    return task
  }
}
