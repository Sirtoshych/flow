import * as d3 from 'd3'
import { useState, type MouseEvent } from 'react'

import { passingNetwork, scopeLabel, type Scope, type StatsCopy } from '../data.js'
import { playersByInvolvement, shortName } from './network.js'

const TOP_PAIRS = 10
const HEAT_STEPS = [1, 5, 10, 20, 30]
const HEAT_LABELS = ['0', ...HEAT_STEPS.map(step => `${step}+`)]

const heat = (count: number) => HEAT_STEPS.filter(step => count >= step).length

type Pair = { from: string; to: string }

export function PassingNetwork({ copy, scope }: { copy: StatsCopy; scope: Scope }) {
  const [picked, setPicked] = useState<Pair | null>(null)
  const edges = passingNetwork(scope)
  const names = playersByInvolvement(d3.sort(edges, (first, second) => second.count - first.count).slice(0, TOP_PAIRS))
  const counts = new Map(edges.map(edge => [`${edge.from}|${edge.to}`, edge.count]))
  const count = (from: string, to: string) => counts.get(`${from}|${to}`) ?? 0
  const pair: Pair | undefined = picked ?? d3.greatest(edges, edge => edge.count)

  const handleCellOver = (event: MouseEvent<HTMLTableSectionElement>) => {
    if (!(event.target instanceof Element)) return
    const cell = event.target.closest('td')
    const from = cell?.dataset.from
    const to = cell?.dataset.to
    if (from !== undefined && to !== undefined && from !== to) setPicked({ from, to })
  }

  return (
    <section className="section">
      <div className="title-row">
        <h2 className="h3">{copy.network}<span className="dot">.</span></h2>
        <span className="stats-note">{scopeLabel(scope, copy)}</span>
      </div>
      {pair === undefined ? (
        <p className="stats-note">{copy.noPlays}</p>
      ) : (
        <div className="net-panel">
          <div className="table-wrap net-panel__matrix">
            <table className="matrix">
              <thead>
                <tr>
                  <th className="matrix__axis">
                    <span>{copy.axisCols}</span>
                    <span>{copy.axisRows}</span>
                  </th>
                  {names.map(name => <th key={name} scope="col"><span>{shortName(name)}</span></th>)}
                </tr>
              </thead>
              <tbody onMouseOver={handleCellOver}>
                {names.map(from => (
                  <tr key={from}>
                    <th scope="row">{shortName(from)}</th>
                    {names.map(to => {
                      const value = count(from, to)
                      const active = from === pair.from && to === pair.to
                      return (
                        <td key={to} data-from={from} data-to={to} className={`heat-${from === to ? 'self' : heat(value)}${active ? ' is-active' : ''}`}>
                          {value > 0 ? value : ''}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <aside className="net-side">
            <span className="net-side__label">{copy.passer}</span>
            <span className="net-side__name">{shortName(pair.from)}</span>
            <span className="net-side__label">{copy.scorer}</span>
            <span className="net-side__name">{shortName(pair.to)}</span>
            <b className="net-side__count">{count(pair.from, pair.to)}</b>
            <dl className="net-side__rows">
              <div>
                <dt>{copy.reverse}</dt>
                <dd>{count(pair.to, pair.from)}</dd>
              </div>
              <div>
                <dt>{copy.duo}</dt>
                <dd>{count(pair.from, pair.to) + count(pair.to, pair.from)}</dd>
              </div>
            </dl>
            <div className="heat-legend" aria-hidden="true">
              {HEAT_LABELS.map((label, index) => (
                <span key={label}>
                  <i className={`heat-${index}`} />
                  {label}
                </span>
              ))}
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}
