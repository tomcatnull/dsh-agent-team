import { readFile } from 'node:fs/promises'

export const BUNDLED_EXPERT_CATALOG = JSON.parse(
  await readFile(new URL('../data/experts.json', import.meta.url), 'utf8'),
)

export const BUNDLED_EXPERTS = BUNDLED_EXPERT_CATALOG.experts

export const BUNDLED_PERSONAS = new Map(
  BUNDLED_EXPERTS.map(expert => [`${expert.division}:${expert.slug}`, expert.persona]),
)
