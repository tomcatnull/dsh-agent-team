import { randomUUID } from 'node:crypto'
import { conflict, invalid } from './errors.js'
import { EXPERT_DIVISIONS, EXPERT_SOURCE } from './experts.js'
import { cloneModelDefaults, emptyModelDefaults, normalizeModelDefaults } from './model-defaults.js'
import { PRESET_TEAMS } from './team-presets.js'
import {
  enumValue,
  normalizeSkills,
  optionalString,
  requireId,
  requireObject,
  requireString,
} from './validation.js'

export const MAX_CUSTOM_TEAMS = 200
export const MAX_CUSTOM_EXPERTS = 500
export const MAX_TEAM_MEMBERS = 50

const TEAM_FIELDS = Object.freeze(['name', 'description', 'goal', 'tags', 'members', 'modelDefaults'])
const EXPERT_FIELDS = Object.freeze([
  'name',
  'nameEn',
  'description',
  'emoji',
  'division',
  'divisionZh',
  'role',
  'skills',
  'persona',
  'enabled',
])
const MEMBER_FIELDS = Object.freeze([
  'id',
  'source',
  'expertSlug',
  'expertDivision',
  'customExpertId',
  'name',
  'role',
  'skills',
  'duty',
  'persona',
  'suggestedLead',
])

function now() {
  return new Date().toISOString()
}

function storedRevision(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) throw invalid(`${name} must be a positive safe integer`)
  return value
}

function storedTimestamp(value, name) {
  const text = requireString(value, name, { max: 100 })
  if (!Number.isFinite(Date.parse(text))) throw invalid(`${name} must be an ISO timestamp`)
  return text
}

function payloadFields(input, nestedKey, allowed) {
  const source = requireObject(input)
  const nested = source[nestedKey]
  const values = nested === undefined ? {} : requireObject(nested, nestedKey)
  const merged = { ...values }
  for (const [key, value] of Object.entries(source)) {
    if (key === nestedKey || allowed.includes(key)) merged[key] = value
  }
  return merged
}

function normalizeTags(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw invalid('tags must be an array of strings')
  if (value.length > 20) throw invalid('tags must contain at most 20 item(s)')
  return [...new Set(value.map((tag, index) => requireString(tag, `tags[${index}]`, { max: 50 })))]
}

function normalizeSuggestedLead(value, name) {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw invalid(`${name} must be a boolean`)
  return value
}

function normalizeMember(value, index, { existing, customExperts, stored = false }) {
  const source = requireObject(value, `members[${index}]`)
  const memberSource = enumValue(source.source, `members[${index}].source`, ['agency', 'custom', 'manual'])
  let id = source.id === undefined ? undefined : requireId(source.id, `members[${index}].id`)
  if (id === undefined && existing !== undefined) id = existing.id
  if (id === undefined) id = randomUUID()
  if (stored && source.id === undefined) throw invalid(`members[${index}].id is required`)
  const previous = existing?.id === id ? existing : undefined
  const expertSlug = optionalString(source.expertSlug, `members[${index}].expertSlug`, { max: 200 })
  const expertDivision = optionalString(source.expertDivision, `members[${index}].expertDivision`, { max: 200 })
  const customExpertId = optionalString(source.customExpertId, `members[${index}].customExpertId`, { max: 200 })
  const duty = optionalString(source.duty ?? previous?.duty, `members[${index}].duty`, { max: 200 })
  const suggestedLead = normalizeSuggestedLead(source.suggestedLead ?? previous?.suggestedLead, `members[${index}].suggestedLead`)
  const skills = source.skills === undefined && previous?.skills === undefined
    ? undefined
    : normalizeSkills(source.skills ?? previous?.skills)
  const persona = source.persona === undefined && previous?.persona !== undefined
    ? previous.persona
    : source.persona === undefined || source.persona === null
      ? ''
      : requireString(source.persona, `members[${index}].persona`, { max: 32_768 })

  if (memberSource === 'agency') {
    const slug = expertSlug || previous?.expertSlug || ''
    const division = expertDivision || previous?.expertDivision || ''
    if (slug === '') throw invalid(`members[${index}].expertSlug is required for an Agency member`)
    if (division === '') throw invalid(`members[${index}].expertDivision is required for an Agency member`)
    if (customExpertId !== '') throw invalid(`members[${index}].customExpertId is only valid for a custom expert member`)
    return {
      id,
      source: memberSource,
      expertSlug: slug,
      expertDivision: division,
      ...(source.name === undefined && previous?.name === undefined
        ? {}
        : { name: optionalString(source.name ?? previous?.name, `members[${index}].name`, { max: 100 }) }),
      ...(source.role === undefined && previous?.role === undefined
        ? {}
        : { role: optionalString(source.role ?? previous?.role, `members[${index}].role`, { max: 200 }) }),
      ...(skills === undefined ? {} : { skills }),
      duty,
      ...(suggestedLead === undefined ? {} : { suggestedLead }),
    }
  }

  if (memberSource === 'custom') {
    const customId = customExpertId || previous?.customExpertId || ''
    if (customId === '') throw invalid(`members[${index}].customExpertId is required for a custom expert member`)
    const expert = customExperts?.find(candidate => candidate.id === customId)
    if (!stored && expert === undefined) {
      throw invalid(`members[${index}] references unknown custom expert "${customId}"`)
    }
    if (!stored && expert?.enabled === false) {
      throw invalid(`members[${index}] references disabled custom expert "${customId}"`)
    }
    return {
      id,
      source: memberSource,
      customExpertId: customId,
      expertSlug: expertSlug || previous?.expertSlug || expert?.slug || '',
      expertDivision: expertDivision || previous?.expertDivision || expert?.division || '',
      ...(source.name === undefined && previous?.name === undefined
        ? {}
        : { name: optionalString(source.name ?? previous?.name, `members[${index}].name`, { max: 100 }) }),
      ...(source.role === undefined && previous?.role === undefined
        ? {}
        : { role: optionalString(source.role ?? previous?.role, `members[${index}].role`, { max: 200 }) }),
      ...(skills === undefined ? {} : { skills }),
      duty,
      ...(suggestedLead === undefined ? {} : { suggestedLead }),
    }
  }

  if (expertSlug !== '' || expertDivision !== '' || customExpertId !== '') {
    throw invalid(`members[${index}] is manual and must not contain expert references`)
  }
  const name = source.name === undefined && previous?.name !== undefined
    ? previous.name
    : requireString(source.name, `members[${index}].name`, { max: 100 })
  return {
    id,
    source: memberSource,
    name,
    role: optionalString(source.role ?? previous?.role, `members[${index}].role`, { max: 200 }),
    skills: skills ?? [],
    duty,
    persona,
    ...(suggestedLead === undefined ? {} : { suggestedLead }),
  }
}

function normalizeMembers(value, { existing, customExperts, stored = false }) {
  if (!Array.isArray(value)) throw invalid('members must be an array')
  if (value.length === 0) throw invalid('members must contain at least one member')
  if (value.length > MAX_TEAM_MEMBERS) throw invalid(`members must contain at most ${MAX_TEAM_MEMBERS} item(s)`)
  return value.map((member, index) => normalizeMember(member, index, {
    existing: existing?.members?.[index],
    customExperts,
    stored,
  }))
}

export function normalizeCustomExpertInput(value, { existing, at = now() } = {}) {
  const source = payloadFields(value, 'expert', EXPERT_FIELDS)
  const id = existing?.id ?? randomUUID()
  const name = source.name === undefined && existing?.name !== undefined
    ? existing.name
    : requireString(source.name, 'name', { max: 100 })
  const persona = source.persona === undefined && existing?.persona !== undefined
    ? existing.persona
    : requireString(source.persona, 'persona', { max: 32_768 })
  if (source.skills !== undefined && !Array.isArray(source.skills)) throw invalid('skills must be an array of strings')
  if (source.enabled !== undefined && typeof source.enabled !== 'boolean') throw invalid('enabled must be a boolean')
  const division = source.division === undefined && existing?.division !== undefined
    ? existing.division
    : enumValue(source.division, 'division', EXPERT_DIVISIONS)
  return {
    id,
    slug: existing?.slug ?? `custom-${id}`,
    name,
    nameEn: optionalString(source.nameEn ?? existing?.nameEn, 'nameEn', { max: 200 }),
    description: optionalString(source.description ?? existing?.description, 'description', { max: 2000 }),
    emoji: optionalString(source.emoji ?? existing?.emoji, 'emoji', { max: 16 }) || '🧩',
    division,
    divisionZh: optionalString(source.divisionZh ?? existing?.divisionZh, 'divisionZh', { max: 200 }) || division,
    role: optionalString(source.role ?? existing?.role, 'role', { max: 200 }),
    skills: normalizeSkills(source.skills ?? existing?.skills),
    persona,
    enabled: source.enabled ?? existing?.enabled ?? true,
    revision: existing?.revision ?? 1,
    createdAt: existing?.createdAt ?? at,
    updatedAt: at,
  }
}

export function normalizeStoredCustomExpert(value) {
  const source = requireObject(value, 'customExpert')
  const normalized = normalizeCustomExpertInput(source, { at: source.updatedAt })
  return {
    ...normalized,
    id: requireId(source.id, 'customExpert.id'),
    slug: requireString(source.slug, 'customExpert.slug', { max: 200 }),
    revision: storedRevision(source.revision, 'customExpert.revision'),
    createdAt: storedTimestamp(source.createdAt, 'customExpert.createdAt'),
    updatedAt: storedTimestamp(source.updatedAt, 'customExpert.updatedAt'),
  }
}

export function normalizeCustomTeamInput(value, {
  existing,
  customExperts,
  at = now(),
  stored = false,
} = {}) {
  const source = payloadFields(value, 'team', TEAM_FIELDS)
  const name = source.name === undefined && existing?.name !== undefined
    ? existing.name
    : requireString(source.name, 'name', { max: 100 })
  const goal = source.goal === undefined && existing?.goal !== undefined
    ? existing.goal
    : requireString(source.goal, 'goal', { max: 16_384 })
  return {
    id: existing?.id ?? randomUUID(),
    name,
    description: optionalString(source.description ?? existing?.description, 'description', { max: 2000 }),
    goal,
    tags: normalizeTags(source.tags ?? existing?.tags),
    modelDefaults: normalizeModelDefaults(source.modelDefaults === undefined ? existing?.modelDefaults : source.modelDefaults),
    revision: existing?.revision ?? 1,
    createdAt: existing?.createdAt ?? at,
    updatedAt: at,
    members: normalizeMembers(source.members ?? existing?.members, { existing, customExperts, stored }),
  }
}

export function normalizeStoredCustomTeam(value) {
  const source = requireObject(value, 'customTeam')
  const normalized = normalizeCustomTeamInput(source, { at: source.updatedAt, stored: true })
  return {
    ...normalized,
    id: requireId(source.id, 'customTeam.id'),
    revision: storedRevision(source.revision, 'customTeam.revision'),
    createdAt: storedTimestamp(source.createdAt, 'customTeam.createdAt'),
    updatedAt: storedTimestamp(source.updatedAt, 'customTeam.updatedAt'),
  }
}

export function resolveTeamDefinition(state, teamId) {
  const id = requireId(teamId, 'teamId')
  const custom = state.customTeams?.find(team => team.id === id)
  if (custom !== undefined) return { ...structuredClone(custom), kind: 'custom' }
  const preset = PRESET_TEAMS.find(team => team.id === id)
  if (preset !== undefined) {
    return { ...structuredClone(preset), kind: 'preset', revision: 1, modelDefaults: emptyModelDefaults() }
  }
  throw new TeamNotFoundError(id)
}

class TeamNotFoundError extends Error {
  constructor(teamId) {
    super(`team "${teamId}" was not found`)
    this.code = 'TEAM_NOT_FOUND'
    this.status = 404
  }
}

export function teamMemberIdentity(member) {
  if (member?.source === 'custom' || member?.customExpertId !== undefined && member.customExpertId !== '') {
    return `custom:${member.customExpertId}`
  }
  if (member?.source === 'agency' || member?.expertSlug !== undefined && member.expertSlug !== '') {
    return `agency:${member.expertDivision ?? ''}:${member.expertSlug ?? ''}`
  }
  if (member?.source === 'manual' || member?.teamMemberId !== undefined) {
    return `manual:${member.teamMemberId ?? member.id}`
  }
  if (member?.id !== undefined) return `manual:${member.id}`
  return ''
}

export function projectMemberIdentity(member) {
  if (member?.identityKey !== undefined && member.identityKey !== '') return member.identityKey
  return teamMemberIdentity(member)
}

function emptyCounts() {
  return { added: 0, unchanged: 0, skipped: 0, failed: 0 }
}

function memberMetadata(definition, expert, source) {
  const divisionZh = expert?.divisionZh || expert?.division || ''
  return {
    name: definition.name || expert?.name || definition.id,
    role: definition.role || divisionZh || '专家',
    skills: definition.skills === undefined
      ? [...(expert?.skills ?? (divisionZh === '' ? [] : [divisionZh]))]
      : [...definition.skills],
    duty: definition.duty || '',
    ...(definition.suggestedLead === undefined ? {} : { suggestedLead: definition.suggestedLead }),
  }
}

function resolvedMember(definition, expert, source, at) {
  const metadata = memberMetadata(definition, expert, source)
  if (source === 'agency') {
    return {
      ...metadata,
      expertSlug: definition.expertSlug,
      expertSource: EXPERT_SOURCE,
      expertEmoji: expert.emoji,
      expertDivision: definition.expertDivision,
      expertDivisionZh: expert.divisionZh,
      expertDescription: expert.description,
      teamSource: 'agency',
    }
  }
  if (source === 'custom') {
    return {
      ...metadata,
      customExpertId: expert.id,
      expertSlug: expert.slug,
      expertSource: 'custom',
      expertEmoji: expert.emoji,
      expertDivision: expert.division,
      expertDivisionZh: expert.divisionZh,
      expertDescription: expert.description,
      personaSnapshot: expert.persona,
      teamSource: 'custom',
    }
  }
  return {
    ...metadata,
    personaSnapshot: definition.persona || '',
    teamSource: 'manual',
  }
}

function findAgencyExpert(state, definition) {
  return state.experts.find(expert => expert.slug === definition.expertSlug
    && (definition.expertDivision === '' || expert.division === definition.expertDivision))
}

function findCustomExpert(state, definition) {
  return state.customExperts.find(expert => expert.id === definition.customExpertId)
}

export function planTeamApplication(state, project, team, at = now()) {
  if (!Array.isArray(team.members) || team.members.length === 0) {
    throw invalid(`team "${team.name}" must contain at least one member`)
  }
  const issues = []
  const items = []
  const operations = []
  const snapshotMembers = []
  const counts = emptyCounts()
  const seen = new Set()

  for (const definition of team.members) {
    const identityKey = teamMemberIdentity(definition)
    if (identityKey === '') {
      issues.push({ teamMemberId: definition.id, reason: 'member has no valid identity reference' })
      counts.failed += 1
      items.push({ teamMemberId: definition.id, status: 'failed', name: definition.name || definition.id, reason: 'invalid member reference' })
      continue
    }
    if (seen.has(identityKey)) {
      counts.skipped += 1
      items.push({
        teamMemberId: definition.id,
        status: 'skipped',
        name: definition.name || definition.expertSlug || definition.customExpertId || definition.id,
        reason: 'duplicate member identity in team',
      })
      continue
    }
    seen.add(identityKey)

    let expert
    let member
    let issue
    if (definition.source === 'agency') {
      expert = findAgencyExpert(state, definition)
      if (expert === undefined) {
        issue = `missing Agency expert "${definition.expertDivision}/${definition.expertSlug}"`
      } else if (expert.conflict === true) {
        issue = `Agency expert "${definition.expertDivision}/${definition.expertSlug}" has a name conflict`
      } else {
        member = resolvedMember(definition, expert, 'agency', at)
      }
    } else if (definition.source === 'custom') {
      expert = findCustomExpert(state, definition)
      if (expert === undefined) {
        issue = `missing custom expert "${definition.customExpertId}"`
      } else if (expert.enabled === false) {
        issue = `custom expert "${expert.name}" is disabled`
      } else {
        member = resolvedMember(definition, expert, 'custom', at)
      }
    } else if (definition.source === 'manual') {
      member = resolvedMember(definition, null, 'manual', at)
    } else {
      issue = `unsupported member source "${String(definition.source)}"`
    }

    if (issue !== undefined) {
      issues.push({ teamMemberId: definition.id, reason: issue })
      counts.failed += 1
      items.push({
        teamMemberId: definition.id,
        status: 'failed',
        name: definition.name || definition.expertSlug || definition.customExpertId || definition.id,
        reason: issue,
      })
      continue
    }

    const existing = project.members.find(candidate => projectMemberIdentity(candidate) === identityKey)
      ?? (definition.source === 'agency'
        ? project.members.find(candidate => candidate.customExpertId === undefined
          && candidate.expertSlug === definition.expertSlug
          && (candidate.expertDivision === undefined || candidate.expertDivision === ''
            || candidate.expertDivision === definition.expertDivision))
        : undefined)
    if (existing !== undefined) {
      const reused = {
        ...existing,
        ...member,
        id: existing.id,
        sessionId: existing.sessionId,
        identityKey,
        teamMemberId: definition.id,
      }
      operations.push({ status: 'unchanged', member: reused })
      snapshotMembers.push({
        teamMemberId: definition.id,
        identityKey,
        memberId: existing.id,
        source: definition.source,
        name: reused.name,
        role: reused.role,
        skills: [...reused.skills],
        duty: reused.duty,
        ...(reused.personaSnapshot === undefined ? {} : { personaSnapshot: reused.personaSnapshot }),
      })
      counts.unchanged += 1
      items.push({
        teamMemberId: definition.id,
        status: 'unchanged',
        memberId: existing.id,
        name: reused.name,
        reason: 'existing member reused',
      })
      continue
    }

    const created = {
      ...member,
      id: randomUUID(),
      sessionId: null,
      identityKey,
      teamMemberId: definition.id,
    }
    operations.push({ status: 'added', member: created })
    snapshotMembers.push({
      teamMemberId: definition.id,
      identityKey,
      memberId: created.id,
      source: definition.source,
      name: created.name,
      role: created.role,
      skills: [...created.skills],
      duty: created.duty,
      ...(created.personaSnapshot === undefined ? {} : { personaSnapshot: created.personaSnapshot }),
    })
    counts.added += 1
    items.push({
      teamMemberId: definition.id,
      status: 'added',
      memberId: created.id,
      name: created.name,
    })
  }

  if (issues.length > 0) {
    throw conflict(
      `cannot apply team "${team.name}": ${issues.map(issue => issue.reason).join('; ')}`,
      'TEAM_APPLY_FAILED',
    )
  }

  return {
    counts,
    items,
    operations,
    snapshot: {
      id: team.id,
      kind: team.kind,
      version: team.version ?? 1,
      name: team.name,
      revision: team.revision,
      appliedAt: at,
      modelDefaults: cloneModelDefaults(team.modelDefaults),
      members: snapshotMembers,
    },
  }
}

export function applyTeamPlan(project, team, plan, at = now()) {
  for (const operation of plan.operations) {
    if (operation.status === 'added') {
      project.members.push(operation.member)
    } else {
      const existing = project.members.find(member => member.id === operation.member.id)
      if (existing !== undefined) Object.assign(existing, operation.member)
    }
  }
  project.teamId = team.id
  project.teamSnapshot = plan.snapshot
  project.modelDefaults = cloneModelDefaults(plan.snapshot.modelDefaults)
  project.updatedAt = at
}

export function customExpertMember(expert, overrides = {}) {
  const memberId = overrides.id ?? randomUUID()
  const definition = {
    id: memberId,
    source: 'custom',
    customExpertId: expert.id,
    name: overrides.name,
    role: overrides.role,
    skills: overrides.skills,
    duty: overrides.duty ?? '',
  }
  return {
    ...resolvedMember(definition, expert, 'custom', now()),
    id: memberId,
    sessionId: null,
    identityKey: `custom:${expert.id}`,
    teamMemberId: definition.id,
  }
}
