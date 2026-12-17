import { useState, type ChangeEvent } from 'react'

import { passingNetwork, type Scope, type StatsCopy } from '../data.js'
import { countLabel } from '../players/metrics.js'
import { FlowBands } from './FlowBands.js'
import { NARROW, WIDE, flowOf, nameLines, narrowLayout, wideLayout, type Rest } from './flow.js'
import { playersByInvolvement, shortName } from './network.js'

const WIDE_LEFT = (WIDE.width - WIDE.cardWidth) / 2
const WIDE_CENTER = WIDE.width / 2
const NARROW_CENTER = NARROW.width / 2
const NARROW_BOTTOM = NARROW.cardTop + NARROW.cardHeight

type Props = { copy: StatsCopy; locale: string; scope: Scope }

export function PassingFlow({ copy, locale, scope }: Props) {
  const [picked, setPicked] = useState<string | null>(null)
  const edges = passingNetwork(scope)
  const names = playersByInvolvement(edges)
  const player = picked !== null && names.includes(picked) ? picked : names.at(0)

  const handlePlayerChange = (event: ChangeEvent<HTMLSelectElement>) => setPicked(event.target.value)

  if (player === undefined) {
    return (
      <section className="section">
        <h2 className="h3">{copy.flow}<span className="dot">.</span></h2>
        <p className="stats-note">{copy.noPlays}</p>
      </section>
    )
  }

  const flow = flowOf(edges, player)
  const wide = wideLayout(flow, copy.others)
  const narrow = narrowLayout(flow)
  const wideName = nameLines(player, WIDE.cardWidth - 32, 44)
  const narrowName = nameLines(player, NARROW.width - 2 * NARROW.cardInset - 40, 46)
  const narrowNameEnd = NARROW.cardTop + 70 + narrowName.size * (1 + 0.92 * (narrowName.lines.length - 1))
  const shared = countLabel(flow.together, copy.sharedForms, locale)
  const restLabel = (rest: Rest) => (rest.partners > 0 ? `${copy.others} (${rest.partners}): ${rest.count}` : null)

  return (
    <section className="section">
      <div className="title-row">
        <h2 className="h3">{copy.flow}<span className="dot">.</span></h2>
        <label className="stats-pick">
          <span>{copy.cols.name}</span>
          <select value={player} onChange={handlePlayerChange}>
            {names.toSorted((first, second) => first.localeCompare(second, locale)).map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="flow">
        <div className="flow__wide">
          <div className="flow__heads">
            <h3>{copy.receivesFrom}</h3>
            <h3>{copy.passesTo}</h3>
          </div>
          <svg className="flow__svg" viewBox={`0 ${-wide.half} ${WIDE.width} ${wide.half * 2}`} role="img" aria-label={`${copy.flow}: ${player}`}>
            <FlowBands bands={wide.bands} />
            <rect x={WIDE_LEFT} y={-WIDE.cardHeight / 2} width={WIDE.cardWidth} height={WIDE.cardHeight} className="flow__card" />
            <text x={WIDE_CENTER} y={-WIDE.cardHeight / 2 + 28} textAnchor="middle" className="flow__name" style={{ fontSize: wideName.size }}>
              {wideName.lines.map((line, index) => (
                <tspan key={index} x={WIDE_CENTER} dy={index === 0 ? wideName.size : wideName.size * 0.92}>{line}</tspan>
              ))}
            </text>
            <text x={WIDE_CENTER} y={-8} textAnchor="middle" className="flow__note">{copy.playsMostWith}</text>
            <text x={WIDE_CENTER} y={30} textAnchor="middle" className="flow__mate">{shortName(flow.mate)}</text>
            <text x={WIDE_CENTER} y={56} textAnchor="middle" className="flow__note">{shared}</text>
            <line x1={WIDE_CENTER} x2={WIDE_CENTER} y1={WIDE.cardHeight / 2 - 92} y2={WIDE.cardHeight / 2 - 14} className="flow__divider" />
            <text x={WIDE_LEFT + 18} y={WIDE.cardHeight / 2 - 46} className="flow__total">{flow.goals}</text>
            <text x={WIDE_LEFT + 18} y={WIDE.cardHeight / 2 - 20} className="flow__note">{copy.cols.goals}</text>
            <text x={WIDE_LEFT + WIDE.cardWidth - 18} y={WIDE.cardHeight / 2 - 46} textAnchor="end" className="flow__total">{flow.assists}</text>
            <text x={WIDE_LEFT + WIDE.cardWidth - 18} y={WIDE.cardHeight / 2 - 20} textAnchor="end" className="flow__note">{copy.cols.assists}</text>
          </svg>
        </div>
        <div className="flow__narrow">
          <div className="flow__heads">
            <h3>{copy.receivesFrom}</h3>
            <span className="flow__rest">{restLabel(narrow.restIn)}</span>
          </div>
          <svg className="flow__svg" viewBox={`0 0 ${NARROW.width} ${NARROW.height}`} role="img" aria-label={`${copy.flow}: ${player}`}>
            <FlowBands bands={narrow.bands} />
            <rect x={NARROW.cardInset} y={NARROW.cardTop} width={NARROW.width - 2 * NARROW.cardInset} height={NARROW.cardHeight} className="flow__card" />
            <text x={NARROW_CENTER} y={NARROW.cardTop + 52} textAnchor="middle">
              <tspan className="flow__total">{flow.goals}</tspan>
              <tspan dx={8} className="flow__note">{copy.cols.goals}</tspan>
            </text>
            <text x={NARROW_CENTER} y={NARROW.cardTop + 70} textAnchor="middle" className="flow__name" style={{ fontSize: narrowName.size }}>
              {narrowName.lines.map((line, index) => (
                <tspan key={index} x={NARROW_CENTER} dy={index === 0 ? narrowName.size : narrowName.size * 0.92}>{line}</tspan>
              ))}
            </text>
            <text x={NARROW_CENTER} y={narrowNameEnd + 34} textAnchor="middle" className="flow__note">{copy.playsMostWith}</text>
            <text x={NARROW_CENTER} y={narrowNameEnd + 68} textAnchor="middle" className="flow__mate">{shortName(flow.mate)}</text>
            <text x={NARROW_CENTER} y={narrowNameEnd + 90} textAnchor="middle" className="flow__note">{shared}</text>
            <text x={NARROW_CENTER} y={NARROW_BOTTOM - 24} textAnchor="middle">
              <tspan className="flow__total">{flow.assists}</tspan>
              <tspan dx={8} className="flow__note">{copy.cols.assists}</tspan>
            </text>
          </svg>
          <div className="flow__heads">
            <h3>{copy.passesTo}</h3>
            <span className="flow__rest">{restLabel(narrow.restOut)}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
