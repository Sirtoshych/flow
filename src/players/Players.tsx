import { useState, type MouseEvent } from 'react'

import { CURRENT_YEAR, FIRST_YEAR, data, type Scope, type StatsCopy } from '../data.js'
import { SearchBox } from '../ui/SearchBox.js'
import { Segmented } from '../ui/Segmented.js'
import { sorted, useSort } from '../ui/sort.js'
import { Leaders } from './Leaders.js'
import { METRICS, countLabel, fmt, per, yearSpan, type Metric, type RosterRow } from './metrics.js'

const SORT_KEYS = ['name', 'seasons', 'games', 'assists', 'goals', 'total'] as const
type SortKey = (typeof SORT_KEYS)[number]

// a single-season career is a one-off guest unless that season is the current one (a newcomer)
const ROSTER = data.players.filter(player => player.stats.all !== undefined && (player.stats.all.seasons > 1 || player.stats.all.lastYear === CURRENT_YEAR))

const YEARS = Array.from({ length: CURRENT_YEAR - FIRST_YEAR + 1 }, (_, index) => String(FIRST_YEAR + index))

type Props = { copy: StatsCopy; locale: string; scope: Scope }

export function Players({ copy, locale, scope }: Props) {
  const [mode, setMode] = useState<Metric>('total')
  const [query, setQuery] = useState('')
  const [sort, onSort] = useSort<SortKey>('total')
  const [expanded, setExpanded] = useState<string | null>(null)

  const inScope: RosterRow[] = ROSTER.flatMap(player => {
    const bucket = player.stats[scope]
    return bucket === undefined ? [] : [{ player, bucket }]
  })
  const needle = query.trim().toLowerCase()
  const rows = sorted(inScope.filter(row => row.player.name.toLowerCase().includes(needle)), sort, (row, key) =>
    key === 'name' ? row.player.name : key === 'seasons' || key === 'games' ? row.bucket[key] : per(row.bucket, key, mode))
  const maxTotal = Math.max(1, ...rows.map(row => per(row.bucket, 'total', mode)))
  const podium = sort.key === 'total' && sort.dir === -1
  const alt: Metric = mode === 'perGame' ? 'perSeason' : 'perGame'
  const metricOptions = METRICS.map(value => ({ value, label: copy.metrics[value] }))

  const handleSortClick = (event: MouseEvent<HTMLButtonElement>) => {
    const key = SORT_KEYS.find(candidate => candidate === event.currentTarget.value)
    if (key !== undefined) onSort(key)
  }
  const handleRowClick = (event: MouseEvent<HTMLButtonElement>) => {
    const name = event.currentTarget.dataset.player
    if (name !== undefined) setExpanded(current => (current === name ? null : name))
  }

  return (
    <>
      <Leaders copy={copy} locale={locale} rows={inScope} mode={mode} />

      <section className="section">
        <div className="title-row">
          <h2 className="h2">{copy.ranking}<span className="dot">.</span></h2>
          <div className="rank-tools">
            <Segmented label={copy.ranking} className="seg--metric" value={mode} onChange={setMode} options={metricOptions} />
            <SearchBox value={query} onChange={setQuery} placeholder={copy.find} />
          </div>
        </div>

        <div className="rank">
          <div className="rank__head">
            <span className="rank__hash">#</span>
            {SORT_KEYS.map(key => (
              <button key={key} type="button" value={key} aria-pressed={sort.key === key} onClick={handleSortClick} className={`sort-btn rank__sort rank__sort--${key}`}>
                {(key === 'assists' || key === 'goals') && <i className={`swatch swatch--${key}`} />}
                {copy.cols[key]}
                {sort.key === key && <span aria-hidden="true">{sort.dir === 1 ? '↑' : '↓'}</span>}
              </button>
            ))}
          </div>

          {rows.length === 0 && <p className="rank__empty">{copy.noMatch}</p>}
          {rows.map(({ player, bucket }, index) => {
            const open = player.name === expanded
            const total = per(bucket, 'total', mode)
            const yearly = player.yearly[scope] ?? {}
            const cells = [
              { key: 'seasons', value: String(bucket.seasons), sub: undefined },
              { key: 'games', value: String(bucket.games), sub: `${fmt(per(bucket, 'games', 'perSeason'), 'perSeason', locale)} / ${copy.per.perSeason}` },
              { key: 'assists', value: fmt(per(bucket, 'assists', mode), mode, locale), sub: `${fmt(per(bucket, 'assists', alt), alt, locale)} / ${copy.per[alt]}` },
              { key: 'goals', value: fmt(per(bucket, 'goals', mode), mode, locale), sub: `${fmt(per(bucket, 'goals', alt), alt, locale)} / ${copy.per[alt]}` },
            ] as const
            return (
              <div key={player.name} className={`rank__row${open ? ' is-open' : ''}`}>
                <span className={`rank__no${podium && index < 3 ? ` rank__no--${index + 1}` : ''}`}>{index + 1}</span>
                <button type="button" data-player={player.name} aria-expanded={open} onClick={handleRowClick} className="rank__player">
                  <svg className="rank__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                  <span className="rank__name">{player.name}</span>
                  {player.jersey !== null && <span className="rank__tag">#{player.jersey}</span>}
                  <span className="rank__years">
                    {yearSpan(bucket)}
                    <span className="rank__seasons"> | {countLabel(bucket.seasons, copy.seasonForms, locale)}</span>
                  </span>
                </button>
                <div className="rank__nums">
                  {cells.map(cell => (
                    <div key={cell.key} className="rank__cell">
                      <span className="rank__label">{copy.cols[cell.key]}</span>
                      <b>{cell.value}</b>
                      {open && cell.sub !== undefined && <small className="rank__sub">{cell.sub}</small>}
                    </div>
                  ))}
                </div>
                <div className="rank__total">
                  <b>{fmt(total, mode, locale)}</b>
                  {open && <small className="rank__sub">{fmt(per(bucket, 'total', alt), alt, locale)} / {copy.per[alt]}</small>}
                </div>
                <span className="rank__bar" aria-hidden="true" style={{ width: `${Math.max(4, Math.round((total / maxTotal) * 100))}%` }}>
                  <i className="rank__bar-a" style={{ flexGrow: bucket.assists }} />
                  <i className="rank__bar-g" style={{ flexGrow: bucket.goals }} />
                </span>
                {open && (
                  <div className="strip">
                    <div className="strip__cells">
                      {YEARS.map(year => <i key={year} title={`${year}: ${yearly[year] ?? 0}`} className={yearly[year] === undefined ? undefined : 'is-on'} />)}
                    </div>
                    <div className="strip__years">
                      <span>{FIRST_YEAR}</span>
                      <span>{CURRENT_YEAR}</span>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div className="rank__legend">
          <span><i className="swatch swatch--assists" />{copy.cols.assists}</span>
          <span><i className="swatch swatch--goals" />{copy.cols.goals}</span>
        </div>
      </section>
    </>
  )
}
