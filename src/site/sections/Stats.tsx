import { useState, type ChangeEvent, type MouseEvent } from 'react'

import { CURRENT_YEAR, FIRST_YEAR, PLAYING_SURFACES, SERIES, SERIES_KEYS, SURFACES, data, type Scope, type Series, type Surface } from '../../data.js'
import { Players } from '../../players/Players.js'
import { Team } from '../../team/Team.js'
import { Segmented } from '../../ui/Segmented.js'
import { asset } from '../data.js'
import type { Copy, Lang } from '../i18n.js'
import { pageHref } from '../pages.js'
import { LOCALE } from '../time.js'
import { Nav } from './Nav.js'

const TABS = ['players', 'team'] as const
type Tab = (typeof TABS)[number]

type Props = { copy: Copy; lang: Lang }

export function Stats({ copy, lang }: Props) {
  const [tab, setTab] = useState<Tab>('players')
  const [surface, setSurface] = useState<Surface>('all')
  const [series, setSeries] = useState<Series | 'all'>('all')
  const scope: Scope = series === 'all' ? surface : series
  const text = copy.stats
  const surfaceOptions = SURFACES.map(value => ({ value, label: text.surfaces[value] }))

  const handleTabClick = (event: MouseEvent<HTMLButtonElement>) => {
    const picked = TABS.find(id => id === event.currentTarget.value)
    if (picked !== undefined) setTab(picked)
  }
  const handleSurfaceChange = (nextSurface: Surface) => {
    setSurface(nextSurface)
    setSeries('all')
  }
  const handleSeriesChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const picked = SERIES_KEYS.find(key => key === event.target.value)
    setSeries(picked ?? 'all')
    if (picked !== undefined) setSurface(SERIES[picked].surface)
  }

  return (
    <>
      <header className="stats-hero">
        <img src={asset('hero/hero-dive.webp')} alt="" className="cover stats-hero__photo" fetchPriority="high" />
        <Nav copy={copy} lang={lang} page="stats" />
        <div className="stats-hero__body">
          <div className="stats-hero__text">
            <span className="stats-hero__eyebrow">Flow Wrocław | {text.cols.seasons} {FIRST_YEAR}–{CURRENT_YEAR}</span>
            <h1 className="stats-hero__title">{text.title}<span className="ice">.</span></h1>
            <div role="tablist" className="stats-tabs">
              {TABS.map(id => (
                <button key={id} type="button" role="tab" value={id} aria-selected={tab === id} onClick={handleTabClick}>
                  {text.tabs[id]}
                </button>
              ))}
            </div>
          </div>
          <a href={pageHref(lang, 'home')} className="stats-hero__badge">
            <img src={asset('flow-badge.webp')} alt="Flow Wrocław" />
          </a>
        </div>
      </header>

      <div className="stats-bar">
        <Segmented label={text.surface} className="seg--bar" value={surface} onChange={handleSurfaceChange} options={surfaceOptions} />
        <label className="stats-bar__series">
          <span>{text.tournament}</span>
          <select value={series} onChange={handleSeriesChange}>
            <option value="all">{text.allTournaments}</option>
            {PLAYING_SURFACES.map(playing => (
              <optgroup key={playing} label={text.surfaces[playing]}>
                {SERIES_KEYS.filter(key => SERIES[key].surface === playing).map(key => (
                  <option key={key} value={key}>{SERIES[key].label}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <p className="stats-note stats-source">
        {text.source} {data.generatedAt}
        <br />
        {text.disclaimer}
      </p>

      <main className="main main--stats">
        {tab === 'players' ? <Players copy={text} locale={LOCALE[lang]} scope={scope} /> : <Team copy={text} locale={LOCALE[lang]} scope={scope} />}
      </main>
    </>
  )
}
