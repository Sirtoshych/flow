import type { Bucket, Player, StatsCopy } from '../data.js'

export type Metric = 'total' | 'perGame' | 'perSeason'
export type Stat = 'assists' | 'goals' | 'total'
export type RosterRow = { player: Player; bucket: Bucket }

export const METRICS: Metric[] = ['total', 'perGame', 'perSeason']

const DIGITS: Record<Metric, number> = { total: 0, perGame: 2, perSeason: 1 }

export function per(bucket: Bucket, stat: Stat | 'games', mode: Metric): number {
  if (mode === 'total') return bucket[stat]
  const divisor = mode === 'perGame' ? bucket.games : bucket.seasons
  return divisor > 0 ? bucket[stat] / divisor : 0
}

export const fmt = (value: number, mode: Metric, locale: string) =>
  value.toLocaleString(locale, { minimumFractionDigits: DIGITS[mode], maximumFractionDigits: DIGITS[mode] })

export const yearSpan = (bucket: Bucket) => (bucket.firstYear === bucket.lastYear ? `${bucket.firstYear}` : `${bucket.firstYear}–${bucket.lastYear}`)

export function countLabel(count: number, forms: StatsCopy['seasonForms'], locale: string): string {
  const rule = new Intl.PluralRules(locale).select(count)
  const word = rule === 'one' || rule === 'few' || rule === 'many' ? forms[rule] : forms.other
  return `${count} ${word}`
}
