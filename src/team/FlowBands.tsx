import type { Band } from './flow.js'

export function FlowBands({ bands }: { bands: Band[] }) {
  return (
    <>
      {bands.map(band => (
        <g key={band.key} className={`flow__row flow__row--${band.kind}`}>
          <path d={band.area} className="flow__band" />
          <text x={band.labelAt.x} y={band.labelAt.y} textAnchor={band.labelAt.anchor} className="flow__label">{band.label}</text>
          <text x={band.countAt.x} y={band.countAt.y} textAnchor={band.countAt.anchor} className="flow__count">{band.count}</text>
        </g>
      ))}
    </>
  )
}
