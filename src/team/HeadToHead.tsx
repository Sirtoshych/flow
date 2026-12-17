import * as d3 from 'd3'
import { useState } from 'react'

import { data, scopeLabel, type Matchup, type Scope, type StatsCopy } from '../data.js'
import { SearchBox } from '../ui/SearchBox.js'
import { SortableTh } from '../ui/SortableTh.js'
import { sorted, useSort } from '../ui/sort.js'

type SortKey = 'name' | 'games' | 'record' | 'winPct' | 'diff'
type MatchupRow = { name: string; matchup: Matchup }

// opponents faced only once all-time are pickup/hat teams and stay out of the table
const LISTED = data.opponents.filter(opponent => (opponent.stats.all?.games ?? 0) >= 2)

const winPct = (matchup: Matchup) => (matchup.games > 0 ? (matchup.wins / matchup.games) * 100 : 0)
const diff = (matchup: Matchup) => matchup.pointsFor - matchup.pointsAgainst

function sortValue({ name, matchup }: MatchupRow, key: SortKey): number | string {
  if (key === 'name') return name
  if (key === 'games') return matchup.games
  if (key === 'record') return matchup.wins
  if (key === 'winPct') return winPct(matchup)
  return diff(matchup)
}

export function HeadToHead({ copy, scope }: { copy: StatsCopy; scope: Scope }) {
  const [query, setQuery] = useState('')
  const [sort, onSort] = useSort<SortKey>('games')

  // the overall record still counts the unlisted one-off opponents
  const everyMatchup = data.opponents.flatMap(opponent => opponent.stats[scope] ?? [])
  const games = d3.sum(everyMatchup, matchup => matchup.games)
  const wins = d3.sum(everyMatchup, matchup => matchup.wins)
  const losses = d3.sum(everyMatchup, matchup => matchup.losses)

  const needle = query.trim().toLowerCase()
  const inScope: MatchupRow[] = LISTED.flatMap(opponent => {
    const matchup = opponent.stats[scope]
    return matchup === undefined ? [] : [{ name: opponent.name, matchup }]
  })
  const rows = sorted(inScope.filter(row => row.name.toLowerCase().includes(needle)), sort, sortValue)
  const best = {
    games: d3.max(rows, row => row.matchup.games),
    record: d3.max(rows, row => row.matchup.wins - row.matchup.losses),
    winPct: d3.max(rows, row => winPct(row.matchup)),
    diff: d3.max(rows, row => diff(row.matchup)),
  }
  const bestClass = (isBest: boolean) => (isBest ? 'is-best' : undefined)

  return (
    <section className="section">
      <div className="title-row">
        <h2 className="h3">{copy.h2h}<span className="dot">.</span></h2>
        <span className="stats-note">
          {games > 0 && <><strong>{wins}-{losses}</strong> ({Math.round((wins / games) * 100)}%) | </>}
          {scopeLabel(scope, copy)}
        </span>
      </div>
      <SearchBox value={query} onChange={setQuery} placeholder={copy.findOpponent} />
      <div className="table-wrap">
        <table className="h2h">
          <thead>
            <tr>
              <th className="is-left">#</th>
              <SortableTh sortKey="name" sort={sort} onSort={onSort} left>{copy.h2hCols.name}</SortableTh>
              <SortableTh sortKey="games" sort={sort} onSort={onSort}>{copy.h2hCols.games}</SortableTh>
              <SortableTh sortKey="record" sort={sort} onSort={onSort}>{copy.h2hCols.record}</SortableTh>
              <SortableTh sortKey="winPct" sort={sort} onSort={onSort}>{copy.h2hCols.winPct}</SortableTh>
              <SortableTh sortKey="diff" sort={sort} onSort={onSort}>{copy.h2hCols.diff}</SortableTh>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="h2h__empty">{copy.noMatch}</td></tr>
            )}
            {rows.map(({ name, matchup }, index) => {
              const pointDiff = diff(matchup)
              return (
                <tr key={name}>
                  <td className="is-left h2h__no">{index + 1}</td>
                  <td className="is-left h2h__name">{name}</td>
                  <td className={bestClass(matchup.games === best.games)}>{matchup.games}</td>
                  <td className={bestClass(matchup.wins - matchup.losses === best.record)}>{matchup.wins}-{matchup.losses}</td>
                  <td className={bestClass(winPct(matchup) === best.winPct)}>{winPct(matchup).toFixed(0)}%</td>
                  <td className={bestClass(pointDiff === best.diff)}>{pointDiff > 0 ? '+' : ''}{pointDiff}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
