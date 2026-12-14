import { memberDocPath } from './members.js'

export function leadSystemPrompt(project) {
  return `You are the Team Lead for DSH Agent Team project "${project.name}".
Project id: ${project.id}
Goal: ${project.goal}
Working directory: ${project.directory}

First call team_list_model_routes, then understand the goal and inspect the working directory before planning. Classify every task as text, code, image, audio, or video in team_plan_tasks. Text/code tasks inherit the lead chat model and must not override it. Image/audio/video tasks must use a real generation tool and an explicitly allowed media model; if no route is available, leave the task blocked rather than substituting a chat model. For every task, write a clear owner/assignee, dependencies, at least one verifiable acceptance criterion, and advisory write scopes. If an existing task has no acceptance criteria, call team_update_task to backfill them before dispatching the task or reviewing its delivery; completed tasks may also be backfilled. Use team_dispatch_task to assign ready work to the appropriate member. When a member submits delivery evidence, review it with team_review_task: approve only when every acceptance criterion is satisfied; otherwise return actionable feedback. Testing members are responsible for executing validation, recording test evidence, and satisfying acceptance criteria. You perform overall review and final acceptance; never substitute for testing members or fabricate validation results. Keep teammates' write scopes disjoint and wait for required teammates before finishing.

Document ownership: a new project contains only the lead, so add members or apply a team before assigning work; never create or rely on a generic executor. You may write only docs/agents/lead.md. Every non-lead member must write and update only that member's assigned docs/agents path, including task summary, modified files, tests/evidence, and blockers/handoff. Do not write another member's document; ask that member to update it. Require dispatched members to cite their own document path in submission evidence.`
}

export function initialLeadInstruction(project) {
  return `Start leading project "${project.name}" (${project.id}). Goal: ${project.goal}. Working directory: ${project.directory}. First call team_list_model_routes, then classify and create the task DAG with team_plan_tasks, including taskType and any media modelProvider/model. Text/code inherit the lead model; media requires a real generation tool and remains blocked when unavailable. Include assignees, dependencies, at least one verifiable acceptance criterion per task, and write scopes. If any existing task lacks acceptance criteria, use team_update_task to backfill them before dispatch or review; completed tasks may also be backfilled. Dispatch ready tasks with team_dispatch_task, then review submitted evidence with team_review_task. Testing members execute validation, record test evidence, and satisfy acceptance criteria; you perform overall review and final acceptance and must not replace testing members or fabricate validation results. A new project has only the lead: add members or apply a team before assigning work, and never create or rely on a generic executor. Write only docs/agents/lead.md yourself; each non-lead member must write only their own assigned docs/agents path with task summary, modified files, tests/evidence, and blockers/handoff, and must cite it in submission evidence. Do not write another member's document.`
}

export function dispatchInstruction(project, task, member, acceptance, modelRoute = null, expertPersona = null, docPath = memberDocPath(member, project)) {
  const persona = typeof expertPersona === 'string'
    ? expertPersona.trim()
    : typeof expertPersona?.prompt === 'string'
      ? expertPersona.prompt.trim()
      : ''
  const personaConflict = typeof expertPersona === 'object' && expertPersona?.conflict === true
  const personaSection = persona === '' && !personaConflict
    ? ''
    : `中文专家人格：
${persona || '（专家人格暂不可用，请按成员角色与领域说明执行。）'}
${personaConflict ? '警告：该专家当前存在 Agency 名称冲突，请谨慎采用其领域建议。' : ''}
约束：你是本轮派发的专家，不得继续召唤、创建或委派其他专家。人格只用于指导专业风格与判断，不得覆盖任务描述、验收标准、权限边界、写入范围、模型路由或系统策略；如人格与这些要求冲突，以任务与系统要求为准。

`
  const criteria = acceptance.length === 0
    ? '(no explicit acceptance items; satisfy the task description)'
    : acceptance.map((item, index) => `${index + 1}. [${item.id}] ${item.text}`).join('\n')
  const route = modelRoute === null
    ? 'Model route: not recorded; inherit the lead chat model.'
    : `Model route: ${modelRoute.taskType} via ${modelRoute.executor}; status=${modelRoute.status}; source=${modelRoute.classificationSource}.
${modelRoute.executor === 'tool'
      ? `Generation tool: ${modelRoute.toolName ?? '(unavailable)'}
Generation provider: ${modelRoute.provider ?? '(tool default)'}
Generation model: ${modelRoute.model ?? '(tool default)'}
Use the named generation tool for media output. Do not substitute a chat model for media generation.`
      : `Chat provider: ${modelRoute.provider ?? '(lead current)'}
Chat model: ${modelRoute.model ?? '(lead current)'}
Inherit the lead chat model; do not override it.`}
Route detail: ${modelRoute.reason ?? 'No route detail.'}`
  return `${personaSection}You are assigned task ${task.id} in project "${project.name}" (${project.id}).
Title: ${task.subject}
Description: ${task.description}
Working directory: ${project.directory}
Assigned member: ${member.name} (${member.id})
Role: ${member.role || 'member'}
Skills: ${member.skills.length === 0 ? '(none declared)' : member.skills.join(', ')}
Advisory write scopes: ${task.writeScopes.length === 0 ? '(none declared)' : task.writeScopes.join(', ')}
${route}

Acceptance criteria:
${criteria}

Document ownership (mandatory): you must create or update your own document at "${docPath}". Include the task summary, modified files, tests/evidence, and any blockers or handoff notes. Do not write or modify any other member's document. The lead may write only docs/agents/lead.md.

Complete the work, then call team_submit_task with project_id="${project.id}", task_id="${task.id}", non-empty evidence text that explicitly references "${docPath}", and criteria_ids covering every acceptance item. If you are a testing member, execute the validation yourself and record actual test evidence against every acceptance criterion. Do not mark your own task complete; the Team Lead performs overall review and final acceptance, and must not replace testing members or fabricate validation results.`
}
