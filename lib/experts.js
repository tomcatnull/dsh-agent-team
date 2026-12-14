import { TeamPluginError, invalid } from './errors.js'
import { isPlainObject } from './validation.js'

export const EXPERT_SOURCE = 'agency-agents'
export const BUNDLED_EXPERT_SOURCE = 'bundled-agency-agents'

/** Stable Agency 1.4.7 division order; unknown divisions sort after these. */
export const EXPERT_DIVISIONS = Object.freeze([
  'academic',
  'company',
  'design',
  'engineering',
  'finance',
  'game-development',
  'gis',
  'healthcare',
  'hr',
  'legal',
  'marketing',
  'paid-media',
  'product',
  'project-management',
  'research',
  'sales',
  'security',
  'spatial-computing',
  'specialized',
  'support',
  'supply-chain',
  'testing',
])

const DIVISION_INDEX = new Map(EXPERT_DIVISIONS.map((division, index) => [division, index]))

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function defaultExpertImport() {
  return { source: '', version: '', revision: 0, importedAt: '', count: 0 }
}

export function normalizeExpert(value, options = {}) {
  const source = isPlainObject(value) ? value : {}
  const slug = text(source.slug)
  if (slug === '') throw invalid('expert slug must be a non-empty string')
  const division = text(source.division)
  const nameEn = text(source.nameEn)
  const descriptionEn = text(source.descriptionEn)
  return {
    slug,
    name: text(source.name) || nameEn || slug,
    nameEn: nameEn || text(source.name) || slug,
    description: text(source.description) || descriptionEn,
    descriptionEn,
    emoji: text(source.emoji),
    division,
    divisionZh: text(source.divisionZh) || division,
    custom: source.custom === true,
    avatar: Number.isInteger(source.avatar) ? source.avatar : null,
    conflict: source.conflict === true,
    enabled: options.enabled === true,
    importedAt: typeof options.importedAt === 'string'
      ? options.importedAt
      : new Date().toISOString(),
  }
}

export function normalizeExpertImport(value) {
  const source = isPlainObject(value) ? value : {}
  const normalized = defaultExpertImport()
  normalized.source = text(source.source)
  normalized.version = text(source.version)
  normalized.revision = Number.isSafeInteger(source.revision) && source.revision >= 0 ? source.revision : 0
  normalized.importedAt = text(source.importedAt)
  normalized.count = Number.isSafeInteger(source.count) && source.count >= 0 ? source.count : 0
  if (source.error !== undefined && source.error !== null && text(source.error) !== '') {
    normalized.error = text(source.error)
  }
  if (source.errorCode !== undefined && source.errorCode !== null && text(source.errorCode) !== '') {
    normalized.errorCode = text(source.errorCode)
  }
  return normalized
}

export function sortExperts(experts) {
  const unique = new Map()
  for (const expert of experts) {
    if (isPlainObject(expert) && text(expert.slug) !== '' && !unique.has(expert.slug)) {
      unique.set(expert.slug, expert)
    }
  }
  return [...unique.values()].sort((left, right) => {
    const leftDivision = DIVISION_INDEX.get(left.division) ?? EXPERT_DIVISIONS.length
    const rightDivision = DIVISION_INDEX.get(right.division) ?? EXPERT_DIVISIONS.length
    if (leftDivision !== rightDivision) return leftDivision - rightDivision
    if (left.division !== right.division) return left.division.localeCompare(right.division)
    const byName = left.name.localeCompare(right.name, 'zh-CN')
    if (byName !== 0) return byName
    return left.slug.localeCompare(right.slug)
  })
}

export function normalizeExpertCatalog(catalog) {
  if (!isPlainObject(catalog) || !Array.isArray(catalog.experts)) {
    throw new TeamPluginError('AGENCY_CATALOG_INVALID', 'Agency returned an invalid expert catalog', 502)
  }
  const enabled = new Set(
    Array.isArray(catalog.enabled) ? catalog.enabled.filter(slug => typeof slug === 'string') : [],
  )
  const now = new Date().toISOString()
  const experts = []
  for (const value of catalog.experts) {
    try {
      experts.push(normalizeExpert(value, { enabled: enabled.has(value?.slug), importedAt: now }))
    } catch {
      // A malformed third-party row must not prevent the rest of the catalog from importing.
    }
  }
  return {
    experts: sortExperts(experts),
    revision: Number.isSafeInteger(catalog.revision) && catalog.revision >= 0 ? catalog.revision : 0,
    version: text(catalog.version),
  }
}

/** Upsert complete source metadata while retaining each slug's first import time. */
export function mergeImportedExperts(existing, incoming, { preserveEnabled = false } = {}) {
  const merged = new Map()
  for (const expert of sortExperts(existing)) merged.set(expert.slug, structuredClone(expert))
  for (const expert of incoming) {
    const previous = merged.get(expert.slug)
    merged.set(expert.slug, {
      ...structuredClone(expert),
      importedAt: previous?.importedAt || expert.importedAt,
      enabled: preserveEnabled && previous !== undefined ? previous.enabled : expert.enabled,
    })
  }
  return sortExperts([...merged.values()])
}

export function filterExperts(experts, { division = '', query = '' } = {}) {
  const divisionQuery = text(division).toLowerCase()
  const search = text(query).toLowerCase()
  return experts.filter(expert => {
    if (divisionQuery !== '') {
      const matchesDivision = expert.division.toLowerCase() === divisionQuery
        || expert.divisionZh.toLowerCase() === divisionQuery
      if (!matchesDivision) return false
    }
    if (search === '') return true
    return [
      expert.slug,
      expert.name,
      expert.nameEn,
      expert.description,
      expert.descriptionEn,
      expert.division,
      expert.divisionZh,
    ].some(value => value.toLowerCase().includes(search))
  })
}

/** Combine imported Agency rows with plugin-owned custom experts without replacing Agency rows. */
export function mergeExpertViews(experts, customExperts) {
  const agency = experts.map(expert => ({ ...structuredClone(expert), source: EXPERT_SOURCE }))
  const custom = customExperts.map(expert => ({
    id: expert.id,
    slug: expert.slug,
    name: expert.name,
    nameEn: expert.nameEn || expert.name,
    description: expert.description,
    descriptionEn: '',
    emoji: expert.emoji,
    division: expert.division,
    divisionZh: expert.divisionZh,
    custom: true,
    avatar: null,
    conflict: false,
    enabled: expert.enabled,
    importedAt: expert.createdAt,
    source: 'custom',
    customExpertId: expert.id,
    role: expert.role,
    skills: [...expert.skills],
    persona: expert.persona,
    revision: expert.revision,
    createdAt: expert.createdAt,
    updatedAt: expert.updatedAt,
  }))
  return sortExperts([...agency, ...custom])
}
