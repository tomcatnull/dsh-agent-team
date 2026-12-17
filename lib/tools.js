import { TASK_TYPES } from './model-router.js'

function jsonOutput() {
  return {
    schema: { type: 'object', additionalProperties: true },
    render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
  }
}

function tool(name, description, parameters, execute, concurrencySafe = false) {
  return {
    name,
    description,
    parameters,
    output: jsonOutput(),
    isConcurrencySafe: () => concurrencySafe,
    execute,
  }
}

const PROJECT_ID = { type: 'string', required: true, description: 'Project id.' }
const TASK_ID = { type: 'string', required: true, description: 'Native Agent Teams task id.' }
const TEAM_MEMBER = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Stable member id within the team; generated when omitted.' },
    source: { type: 'string', required: true, enum: ['agency', 'custom', 'manual'] },
    expertSlug: { type: 'string', description: 'Required Agency expert slug for source=agency.' },
    expertDivision: { type: 'string', description: 'Required Agency division for source=agency.' },
    customExpertId: { type: 'string', description: 'Required custom expert id for source=custom.' },
    name: { type: 'string', description: 'Optional display-name override; required for manual members.' },
    role: { type: 'string', description: 'Optional role override.' },
    skills: { type: 'array', items: { type: 'string' }, description: 'Optional skill-name array.' },
    duty: { type: 'string', description: 'Optional team duty.' },
    persona: { type: 'string', description: 'Optional non-empty persona for manual members.' },
    suggestedLead: { type: 'boolean', description: 'Use this member name as the default lead when creating a project.' },
  },
}
const MODEL_DEFAULT_FIELDS = {
  provider: { type: 'string', required: true, description: 'Allowed model provider id.' },
  model: { type: 'string', required: true, description: 'Allowed model id.' },
}
const TEAM_FIELDS = {
  type: 'object',
  properties: {
    name: { type: 'string', required: true, description: 'Team name.' },
    description: { type: 'string', description: 'Short team description.' },
    goal: { type: 'string', required: true, description: 'Outcome the team should achieve.' },
    tags: { type: 'array', items: { type: 'string' }, description: 'Up to 20 team tags.' },
    members: { type: 'array', required: true, items: TEAM_MEMBER, description: 'One to fifty team members.' },
    modelDefaults: {
      type: 'object',
      description: 'Default model by task type. Each value is null for automatic/inherited routing or an allowed provider/model pair.',
      properties: {
        text: { type: ['object', 'null'], required: true, properties: MODEL_DEFAULT_FIELDS, description: 'Text task default; null inherits automatic routing.' },
        code: { type: ['object', 'null'], required: true, properties: MODEL_DEFAULT_FIELDS, description: 'Code task default; null inherits automatic routing.' },
        image: { type: ['object', 'null'], required: true, properties: MODEL_DEFAULT_FIELDS, description: 'Image generation default; null uses automatic routing.' },
        audio: { type: ['object', 'null'], required: true, properties: MODEL_DEFAULT_FIELDS, description: 'Audio generation default; null uses automatic routing.' },
        video: { type: ['object', 'null'], required: true, properties: MODEL_DEFAULT_FIELDS, description: 'Video generation default; null uses automatic routing.' },
      },
    },
  },
}
const CUSTOM_EXPERT_FIELDS = {
  type: 'object',
  properties: {
    name: { type: 'string', required: true, description: 'Custom expert display name.' },
    nameEn: { type: 'string', description: 'Optional English display name.' },
    description: { type: 'string', description: 'Short domain description.' },
    emoji: { type: 'string', description: 'Optional emoji icon.' },
    division: { type: 'string', required: true, description: 'Agency division key.' },
    divisionZh: { type: 'string', description: 'Optional Chinese division label.' },
    role: { type: 'string', description: 'Optional role description.' },
    skills: { type: 'array', items: { type: 'string' }, description: 'Skill-name array.' },
    persona: { type: 'string', required: true, description: 'Non-empty custom expert persona.' },
    enabled: { type: 'boolean', description: 'Whether the expert may be added to teams.' },
  },
}

export function registerTools(ctx, host) {
  const definitions = [
    tool('team_create_project', 'Create a project and bind its lead to the calling Agent Team root.', {
      name: { type: 'string', required: true, description: 'Project name.' },
      goal: { type: 'string', required: true, description: 'Outcome the project must achieve.' },
      directory: { type: 'string', required: true, description: 'Existing absolute working directory.' },
      lead_name: { type: 'string', description: 'Optional lead display name; defaults to lead.' },
      team_id: { type: 'string', description: 'Optional preset or custom team id to apply while creating the project.' },
    }, async (args, exec) => host.createProject({
      name: args.name,
      goal: args.goal,
      directory: args.directory,
      ...(args.lead_name === undefined ? {} : { leadName: args.lead_name }),
      ...(args.team_id === undefined ? {} : { teamId: args.team_id }),
    }, exec.agent)),

    tool('team_list_projects', 'List projects visible to the Agent Team workbench.', {},
      async () => ({ projects: await host.listProjects() }), true),

    tool('team_list_experts', 'List imported Agency experts, optionally filtered by division and a name/description query.', {
      division: { type: 'string', description: 'Optional division key or Chinese division label.' },
      query: { type: 'string', description: 'Optional case-insensitive name, slug, or description search.' },
    }, async args => host.listExperts({
      ...(args.division === undefined ? {} : { division: args.division }),
      ...(args.query === undefined ? {} : { query: args.query }),
    }), true),

    tool('team_list_teams', 'List built-in preset teams and saved custom teams.', {},
      async () => {
        const state = await host.listState()
        return { presetTeams: state.presetTeams, customTeams: state.customTeams }
      }, true),

    tool('team_save_team', 'Create a custom team or update an existing custom team with compare-and-set revision control.', {
      action: { type: 'string', required: true, enum: ['create', 'update'] },
      team_id: { type: 'string', description: 'Custom team id; required for update.' },
      expected_revision: { type: 'integer', description: 'Current team revision; required for update.' },
      team: TEAM_FIELDS,
    }, async args => args.action === 'create'
      ? host.createCustomTeam(args.team ?? {})
      : host.updateCustomTeam({
        teamId: args.team_id,
        expectedRevision: args.expected_revision,
        ...(args.team ?? {}),
      })),

    tool('team_delete_team', 'Delete a custom team by id and current revision. Preset teams cannot be deleted.', {
      team_id: { type: 'string', required: true, description: 'Custom team id.' },
      expected_revision: { type: 'integer', required: true, description: 'Current team revision.' },
    }, async args => host.deleteCustomTeam({ teamId: args.team_id, expectedRevision: args.expected_revision })),

    tool('team_save_custom_expert', 'Create a custom expert or update one with compare-and-set revision control.', {
      action: { type: 'string', required: true, enum: ['create', 'update'] },
      custom_expert_id: { type: 'string', description: 'Custom expert id; required for update.' },
      expected_revision: { type: 'integer', description: 'Current custom expert revision; required for update.' },
      expert: CUSTOM_EXPERT_FIELDS,
    }, async args => args.action === 'create'
      ? host.createCustomExpert(args.expert ?? {})
      : host.updateCustomExpert({
        customExpertId: args.custom_expert_id,
        expectedRevision: args.expected_revision,
        ...(args.expert ?? {}),
      })),

    tool('team_delete_custom_expert', 'Delete a custom expert by id and current revision; teams referencing it block deletion.', {
      custom_expert_id: { type: 'string', required: true, description: 'Custom expert id.' },
      expected_revision: { type: 'integer', required: true, description: 'Current custom expert revision.' },
    }, async args => host.deleteCustomExpert({
      customExpertId: args.custom_expert_id,
      expectedRevision: args.expected_revision,
    })),

    tool('team_apply_team', 'Apply a preset or custom team to a project, merging members idempotently while preserving the lead, sessions, and tasks.', {
      project_id: PROJECT_ID,
      team_id: { type: 'string', required: true, description: 'Preset or custom team id.' },
    }, async (args, exec) => host.applyTeam({ projectId: args.project_id, teamId: args.team_id }, exec.agent)),

    tool('team_list_model_routes', 'Read the lead chat model, full DSH model catalog with authorization and task capabilities, and visible generation tools before planning or dispatching tasks. Only authorized catalog models that remain available are selectable. Task explicit modelProvider/model overrides project modelDefaults; otherwise the matching task-type default is used before automatic routing.', {},
      async (_args, exec) => host.listModelRoutes(exec.agent), true),

    tool('team_get_project', 'Read one project with its members, lead and native task ids.', {
      project_id: PROJECT_ID,
    }, async (args, exec) => host.getProject(args.project_id), true),

    tool('team_delete_project', 'Delete a migrated source project or a completely unstarted empty project. Associated Sessions are stopped and archived; directories, Session logs, and native task history are preserved.', {
      project_id: PROJECT_ID,
      confirm: { type: 'boolean', description: 'Must be true to confirm project deletion.' },
    }, async (args, exec) => host.deleteProject({ projectId: args.project_id, confirm: args.confirm }, exec.agent)),

    tool('team_add_member', 'Add a manual member or an imported Agency expert to a project lead\'s team.', {
      project_id: PROJECT_ID,
      name: { type: 'string', description: 'Manual member display name; required when expert_slug is omitted.' },
      role: { type: 'string', description: 'Optional role description.' },
      skills: { type: 'array', items: { type: 'string' }, description: 'Optional skill names.' },
      expert_slug: { type: 'string', description: 'Imported Agency expert slug; expert metadata supplies the member name, role, and skills.' },
      expert_division: { type: 'string', description: 'Optional expert division key for disambiguation.' },
      custom_expert_id: { type: 'string', description: 'Custom expert id; cannot be combined with expert_slug.' },
      persona: { type: 'string', description: 'Optional non-empty persona for a manual member.' },
    }, async (args, exec) => host.addMember({
      projectId: args.project_id,
      ...(args.name === undefined ? {} : { name: args.name }),
      ...(args.role === undefined ? {} : { role: args.role }),
      ...(args.skills === undefined ? {} : { skills: args.skills }),
      ...(args.expert_slug === undefined ? {} : { expertSlug: args.expert_slug }),
      ...(args.expert_division === undefined ? {} : { expertDivision: args.expert_division }),
      ...(args.custom_expert_id === undefined ? {} : { customExpertId: args.custom_expert_id }),
      ...(args.persona === undefined ? {} : { persona: args.persona }),
    }, exec.agent)),

    tool('team_plan_tasks', 'Create a topologically ordered task plan. Classify each item as text, code, image, audio, or video. Task modelProvider/model overrides the matching project modelDefaults entry; otherwise defaults or automatic routing apply.', {
      project_id: PROJECT_ID,
      tasks: {
        type: 'array',
        required: true,
        description: 'Plan items. dependsOnKeys may reference later items; unknown keys and cycles are rejected.',
        items: {
          type: 'object',
          properties: {
            key: { type: 'string', required: true, description: 'Unique plan-local key.' },
            title: { type: 'string', required: true, description: 'Task title.' },
            description: { type: 'string', description: 'Task details; defaults to the title.' },
            taskType: { type: 'string', enum: TASK_TYPES, description: 'Task capability class; omit to infer from title and description.' },
            modelProvider: { type: 'string', description: 'Optional task model provider override; text/code require an allowed non-media chat route.' },
            model: { type: 'string', description: 'Optional task model override; media must match the task capability and a visible generation tool.' },
            priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
            assignee: { type: 'string', description: 'Member id, name, or session id.' },
            dependsOnKeys: { type: 'array', items: { type: 'string' }, description: 'Plan-local dependency keys.' },
            acceptance: { type: 'array', required: true, minItems: 1, items: { type: 'string' }, description: 'One or more verifiable acceptance criteria; required for every planned task.' },
            writeScopes: { type: 'array', items: { type: 'string' }, description: 'Advisory workspace-relative write scopes.' },
          },
        },
      },
    }, async (args, exec) => host.planTasks({ projectId: args.project_id, tasks: args.tasks }, exec.agent, exec.signal)),

    tool('team_update_task', 'Update native task details/dependencies/state and task routing metadata with compare-and-set revisions.', {
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      expected_revision: { type: 'integer', required: true, description: 'Current native task revision.' },
      action: { type: 'string', enum: ['claim', 'release', 'edit', 'set_dependencies', 'reopen', 'reassign', 'delete'] },
      title: { type: 'string', description: 'Replacement title for edit.' },
      description: { type: 'string', description: 'Replacement description for edit.' },
      taskType: { type: 'string', enum: TASK_TYPES, description: 'Replacement task capability class; omit to keep the current class.' },
      modelProvider: { type: 'string', description: 'Replacement task model provider override; text/code require an allowed non-media chat route.' },
      model: { type: 'string', description: 'Replacement task model override; media must match the task capability and a visible generation tool.' },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      assignee_member_id: { type: 'string', description: 'Planned member id, or reassign target when action=reassign.' },
      depends_on: { type: 'array', items: { type: 'string' }, description: 'Complete native dependency id list.' },
      write_scopes: { type: 'array', items: { type: 'string' }, description: 'Advisory workspace-relative write scopes.' },
      acceptance: { type: 'array', items: { type: 'string' }, description: 'Replacement acceptance criteria; use at least one verifiable criterion to backfill missing criteria.' },
      feedback: { type: 'string', description: 'Optional feedback stored with task metadata.' },
    }, async (args, exec) => host.updateTask({
      projectId: args.project_id,
      taskId: args.task_id,
      expectedRevision: args.expected_revision,
      ...(args.action === undefined ? {} : { action: args.action }),
      ...(args.title === undefined ? {} : { title: args.title }),
      ...(args.description === undefined ? {} : { description: args.description }),
      ...(args.taskType === undefined ? {} : { taskType: args.taskType }),
      ...(args.modelProvider === undefined ? {} : { modelProvider: args.modelProvider }),
      ...(args.model === undefined ? {} : { model: args.model }),
      ...(args.priority === undefined ? {} : { priority: args.priority }),
      ...(args.assignee_member_id === undefined ? {} : { assigneeMemberId: args.assignee_member_id }),
      ...(args.depends_on === undefined ? {} : { dependsOn: args.depends_on }),
      ...(args.write_scopes === undefined ? {} : { writeScopes: args.write_scopes }),
      ...(args.acceptance === undefined ? {} : { acceptance: args.acceptance }),
      ...(args.feedback === undefined ? {} : { feedback: args.feedback }),
    }, exec.agent, exec.signal)),

    tool('team_dispatch_task', 'Dispatch a ready task through the subagent provider. The route is re-resolved at dispatch; unavailable media routes are rejected.', {
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      expected_revision: { type: 'integer', required: true, description: 'Current native task revision.' },
      assignee_member_id: { type: 'string', description: 'Optional member id; defaults to the planned assignee.' },
      taskType: { type: 'string', enum: TASK_TYPES, description: 'Optional task capability class override.' },
      modelProvider: { type: 'string', description: 'Optional task model provider override; text/code require an allowed non-media chat route.' },
      model: { type: 'string', description: 'Optional task model override; media must match the task capability and a visible generation tool.' },
    }, async (args, exec) => host.dispatchTask({
      projectId: args.project_id,
      taskId: args.task_id,
      expectedRevision: args.expected_revision,
      ...(args.assignee_member_id === undefined ? {} : { assigneeMemberId: args.assignee_member_id }),
      ...(args.taskType === undefined ? {} : { taskType: args.taskType }),
      ...(args.modelProvider === undefined ? {} : { modelProvider: args.modelProvider }),
      ...(args.model === undefined ? {} : { model: args.model }),
    }, exec.agent, exec.signal)),

    tool('team_submit_task', 'Submit delivery evidence for lead review; every acceptance criterion must be covered.', {
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      expected_revision: { type: 'integer', required: true, description: 'Current native task revision.' },
      evidence: { type: 'string', required: true, description: 'Non-empty delivery note, test result, or file evidence.' },
      criteria_ids: { type: 'array', items: { type: 'string' }, description: 'All acceptance item ids satisfied by this submission.' },
    }, async (args, exec) => host.submitTask({
      projectId: args.project_id,
      taskId: args.task_id,
      expectedRevision: args.expected_revision,
      evidence: args.evidence,
      ...(args.criteria_ids === undefined ? {} : { criteriaIds: args.criteria_ids }),
    }, exec.agent, exec.signal)),

    tool('team_review_task', 'Approve a pending delivery or return it with actionable feedback.', {
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      expected_revision: { type: 'integer', required: true, description: 'Current native task revision.' },
      decision: { type: 'string', required: true, enum: ['approve', 'return'] },
      feedback: { type: 'string', description: 'Optional review feedback.' },
    }, async (args, exec) => host.reviewTask({
      projectId: args.project_id,
      taskId: args.task_id,
      expectedRevision: args.expected_revision,
      decision: args.decision,
      ...(args.feedback === undefined ? {} : { feedback: args.feedback }),
    }, exec.agent, exec.signal)),

    tool('team_submit_project_report', 'Submit the lead\'s Chinese delivery report only when at least one native task exists and every native task has status=completed, at least one acceptance criterion with every acceptance item done, and reviewStatus=approved; users see the completed work and how it meets the project goal.', {
      project_id: PROJECT_ID,
      outcome: { type: 'string', required: true, enum: ['completed', 'needs_changes', 'blocked'], description: 'Use completed only when the project goal and acceptance requirements are met, at least one native task exists, and every native task has status=completed, all acceptance criteria done, and reviewStatus=approved.' },
      summary: { type: 'string', required: true, description: 'Non-empty Chinese summary of completed work and whether it satisfies the project goal.' },
      deliverables: { type: 'array', items: { type: 'string' }, description: 'Concrete deliverables such as implemented features, files, or verified results.' },
      risks: { type: 'array', items: { type: 'string' }, description: 'Remaining risks, blockers, or follow-up requirements; use an empty array when none.' },
    }, async (args, exec) => host.submitProjectReport({
      projectId: args.project_id,
      outcome: args.outcome,
      summary: args.summary,
      ...(args.deliverables === undefined ? {} : { deliverables: args.deliverables }),
      ...(args.risks === undefined ? {} : { risks: args.risks }),
    }, exec.agent)),
  ]

  for (const definition of definitions) {
    ctx.effect(() => ctx.tools.register(definition), `dsh-agent-team.tool.${definition.name}`)
  }
}
