import { useState, type MouseEvent } from 'react'

import type { Bucket, StatsCopy } from '../data.js'
import { fmt, per, type Metric, type RosterRow } from './metrics.js'

type Board = { key: 'games' | 'assists' | 'goals'; rank: (bucket: Bucket) => number; show: (bucket: Bucket) => string }

type Props = { copy: StatsCopy; locale: string; rows: RosterRow[]; mode: Metric }

export function Leaders({ copy, locale, rows, mode }: Props) {
  const [active, setActive] = useState(0)
  const boards: Board[] = [
    { key: 'games', rank: bucket => bucket.games, show: bucket => String(bucket.games) },
    { key: 'assists', rank: bucket => per(bucket, 'assists', mode), show: bucket => fmt(per(bucket, 'assists', mode), mode, locale) },
    { key: 'goals', rank: bucket => per(bucket, 'goals', mode), show: bucket => fmt(per(bucket, 'goals', mode), mode, locale) },
  ]

  const handleTabClick = (event: MouseEvent<HTMLButtonElement>) => setActive(Number(event.currentTarget.value))

  return (
    <section className="leaders">
      <div role="tablist" className="leaders__tabs">
        {boards.map(({ key }, index) => (
          <button key={key} type="button" role="tab" value={index} aria-selected={index === active} onClick={handleTabClick}>
            {copy.cols[key]}
          </button>
        ))}
      </div>
      <div className="ach__grid">
        {boards.map(({ key, rank, show }, index) => (
          <div key={key} className={`ach__card${index === active ? ' is-active' : ''}`}>
            <div className="ach__head">
              <span className="ach__kicker">{key === 'games' || mode === 'total' ? copy.most : `${copy.most} | ${copy.metrics[mode]}`}</span>
              <span className="ach__title">{copy.cols[key]}</span>
            </div>
            {rows.toSorted((first, second) => rank(second.bucket) - rank(first.bucket)).slice(0, 3).map(({ player, bucket }, place) => (
              <div key={player.name} className={`medal-row${place === 0 ? ' leaders__top' : ''}`}>
                <b>{show(bucket)}</b>
                <span>{player.name}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
