const GENERIC_EXECUTOR_NAME = '通用执行者'
const EXECUTOR_IDENTITY_FIELDS = Object.freeze([
  'source',
  'expertSlug',
  'customExpertId',
  'identityKey',
  'teamSource',
])

function taskSessionTitlePart(value) {
  return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : ''
}

export function leadSessionTitle(project) {
  const projectName = taskSessionTitlePart(project?.name)
  return Array.from(`【团队负责人】${projectName}`).slice(0, 120).join('')
}

export function taskSessionTitle(member, task) {
  const memberName = taskSessionTitlePart(member?.name)
  const taskSubject = taskSessionTitlePart(task?.subject)
  return Array.from(`【团队任务】${memberName}的${taskSubject}`).slice(0, 120).join('')
}

function hasIdentityValue(value) {
  return value !== undefined && value !== null && value !== ''
}

export function isGenericExecutor(member) {
  if (member?.name !== GENERIC_EXECUTOR_NAME || member?.role !== 'member') return false
  return EXECUTOR_IDENTITY_FIELDS.every(field => !hasIdentityValue(member[field]))
}

function pathSegment(value, fallback) {
  const text = typeof value === 'string' ? value : ''
  const cleaned = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
  return cleaned || fallback
}

export function memberDocPath(member, project) {
  if (typeof member?.id === 'string' && member.id !== '' && member.id === project?.lead?.memberId) {
    return 'docs/agents/lead.md'
  }
  if (member?.source === 'custom' || member?.teamSource === 'custom'
    || hasIdentityValue(member?.customExpertId)) {
    const id = pathSegment(member.customExpertId ?? member.id, 'unknown')
    return `docs/agents/custom-${id}.md`
  }
  if (member?.source === 'agency' || member?.teamSource === 'agency'
    || member?.expertSource === 'agency-agents'
    || (hasIdentityValue(member?.expertSlug) && !hasIdentityValue(member?.customExpertId))) {
    const division = pathSegment(member.expertDivision ?? member.division, 'agency')
    const slug = pathSegment(member.expertSlug ?? member.id, 'member')
    return `docs/agents/${division}-${slug}.md`
  }
  return `docs/agents/member-${pathSegment(member?.id, 'unknown')}.md`
}

const TASK_CATEGORIES = Object.freeze([
  {
    key: 'testing',
    weight: 160,
    task: [/测试|回归|验收|质量门禁|单元测试|端到端|性能测试/i,
      /(?:^|[^a-z])(tests?|testing|qa|regression|acceptance|quality|e2e|benchmark)(?:[^a-z]|$)/i],
    member: [/测试|回归|验收|质量|单元测试|端到端|性能/i,
      /(?:^|[^a-z])(tests?|testing|qa|regression|acceptance|quality|e2e|benchmark)(?:[^a-z]|$)/i],
  },
  {
    key: 'product-ux',
    weight: 140,
    task: [/文档|需求|说明|交接|规格|产品|用户体验/i,
      /(?:^|[^a-z])(docs?|documentation|requirements?|specs?|handoff|product|ux|user experience)(?:[^a-z]|$)/i],
    member: [/产品|需求|文档|设计|用户体验|交互/i,
      /(?:^|[^a-z])(product|ux|user experience|design|docs?|documentation|requirements?)(?:[^a-z]|$)/i],
  },
  {
    key: 'frontend',
    weight: 120,
    task: [/前端|网页|浏览器界面/i,
      /(?:^|[^a-z])(frontend|front-end|react|vue|angular|browser)(?:[^a-z]|$)/i],
    member: [/前端|网页|浏览器/i,
      /(?:^|[^a-z])(frontend|front-end|react|vue|angular|browser)(?:[^a-z]|$)/i],
  },
  {
    key: 'backend',
    weight: 120,
    task: [/后端|服务端|接口|服务器|数据库/i,
      /(?:^|[^a-z])(backend|back-end|server|api|database)(?:[^a-z]|$)/i],
    member: [/后端|服务端|接口|服务器|数据库/i,
      /(?:^|[^a-z])(backend|back-end|server|api|database)(?:[^a-z]|$)/i],
  },
  {
    key: 'mobile',
    weight: 120,
    task: [/移动端|手机|安卓|苹果|跨端/i,
      /(?:^|[^a-z])(mobile|android|ios|flutter|react native)(?:[^a-z]|$)/i],
    member: [/移动端|手机|安卓|苹果|跨端/i,
      /(?:^|[^a-z])(mobile|android|ios|flutter|react native)(?:[^a-z]|$)/i],
  },
])

function matchCount(patterns, text) {
  return patterns.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0)
}

function memberText(member) {
  return [
    member.name,
    member.role,
    member.duty,
    ...(Array.isArray(member.skills) ? member.skills : []),
    member.expertDivision,
    member.expertDivisionZh,
    member.expertSlug,
    member.identityKey,
    member.source,
    member.teamSource,
  ].filter(value => typeof value === 'string').join(' ').toLowerCase()
}

function isSeniorDeveloper(member) {
  return /senior|lead developer|tech lead|高级开发|资深开发/i.test(memberText(member))
}

export function selectExecutorReplacement(task, meta, candidates) {
  const taskText = [task.subject, task.description, meta?.taskType]
    .filter(value => typeof value === 'string')
    .join(' ')
    .toLowerCase()
  const tokens = [...new Set(taskText.match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [])]
    .filter(token => token.length >= 3)
  let best
  let bestScore = -1
  for (const candidate of candidates) {
    const text = memberText(candidate)
    let score = 0
    for (const category of TASK_CATEGORIES) {
      const taskMatches = matchCount(category.task, taskText)
      if (taskMatches === 0) continue
      const memberMatches = matchCount(category.member, text)
      if (memberMatches > 0) score += category.weight + taskMatches * 8 + memberMatches * 12
    }
    if (meta?.taskType !== undefined && text.includes(String(meta.taskType).toLowerCase())) score += 12
    for (const token of tokens) {
      if (text.includes(token)) score += 3
    }
    if (isSeniorDeveloper(candidate)) score += 1
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }
  return best ?? candidates[0]
}
