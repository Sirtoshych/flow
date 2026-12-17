import * as d3 from 'd3'

import type { Edge } from '../data.js'
import { shortName } from './network.js'

type Counts = [string, number][]
type Kind = 'top' | 'plain' | 'rest'
type Spot = { x: number; y: number; anchor: 'start' | 'middle' | 'end' }

export type Band = {
  key: string
  kind: Kind
  label: string
  count: number
  area: string
  labelAt: Spot
  countAt: Spot
}
export type Rest = { partners: number; count: number }
export type Flow = { incoming: Counts; outgoing: Counts; goals: number; assists: number; mate: string; together: number }

export const WIDE = { width: 1000, cardWidth: 230, cardHeight: 460 }
const WIDE_STACK = 340
const WIDE_ROW_MIN = 30
const WIDE_ROW_GAP = 12
const WIDE_PAD = 16
const WIDE_PARTNERS = 6
const WIDE_CARD_LEFT = (WIDE.width - WIDE.cardWidth) / 2

export const NARROW = { width: 360, height: 718, cardTop: 190, cardHeight: 330, cardInset: 16 }
const NARROW_BAND = 128
const NARROW_PARTNERS = 4
const NARROW_COLUMN = NARROW.width / NARROW_PARTNERS
const NARROW_BAND_MIN = 8

type WideSide = { id: string; labelX: number; countX: number; anchor: 'start' | 'end'; outerX: number; innerX: number }

const LEFT: WideSide = { id: 'in', labelX: 178, countX: 190, anchor: 'end', outerX: 240, innerX: WIDE_CARD_LEFT + 2 }
const RIGHT: WideSide = { id: 'out', labelX: 822, countX: 768, anchor: 'start', outerX: 760, innerX: WIDE_CARD_LEFT + WIDE.cardWidth - 2 }

const kindOf = (index: number): Kind => (index === 0 ? 'top' : 'plain')

export function flowOf(edges: Edge[], player: string): Flow {
  const incoming = edges.filter(edge => edge.to === player).map((edge): [string, number] => [edge.from, edge.count])
  const outgoing = edges.filter(edge => edge.from === player).map((edge): [string, number] => [edge.to, edge.count])
  const shared = d3.rollup([...incoming, ...outgoing], pairs => d3.sum(pairs, ([, count]) => count), ([name]) => name)
  const [mate, together] = d3.greatest(shared, ([, count]) => count) ?? ['', 0]
  return { incoming, outgoing, goals: d3.sum(incoming, ([, count]) => count), assists: d3.sum(outgoing, ([, count]) => count), mate, together }
}

function split(counts: Counts, limit: number): { shown: Counts; rest: Rest } {
  const sorted = d3.sort(counts, ([, count]) => -count)
  const rest = sorted.slice(limit)
  return { shown: sorted.slice(0, limit), rest: { partners: rest.length, count: d3.sum(rest, ([, count]) => count) } }
}

function wideSide(counts: Counts, side: WideSide, scale: number, othersLabel: string): { bands: Band[]; half: number } {
  const { shown, rest } = split(counts, WIDE_PARTNERS)
  const rows = shown.map(([name, count], index) => ({ key: name, label: shortName(name), count, kind: kindOf(index) }))
  if (rest.partners > 0) rows.push({ key: 'rest', label: `${othersLabel} (${rest.partners})`, count: rest.count, kind: 'rest' })
  const heights = rows.map(row => Math.max(row.count * scale, WIDE_ROW_MIN))
  const half = (d3.sum(heights) + WIDE_ROW_GAP * Math.max(0, rows.length - 1)) / 2
  const mid = (side.outerX + side.innerX) / 2
  const bands: Band[] = []
  let outer = -half
  let inner = (-d3.sum(rows, row => row.count) * scale) / 2
  for (const [index, row] of rows.entries()) {
    const thickness = row.count * scale
    const top = outer + (heights[index] - thickness) / 2
    const outerY = top + thickness / 2
    bands.push({
      ...row,
      key: `${side.id}-${row.key}`,
      area:
        `M${side.outerX},${top}C${mid},${top} ${mid},${inner} ${side.innerX},${inner}` +
        `V${inner + thickness}C${mid},${inner + thickness} ${mid},${top + thickness} ${side.outerX},${top + thickness}Z`,
      labelAt: { x: side.labelX, y: outerY, anchor: side.anchor },
      countAt: { x: side.countX, y: outerY, anchor: 'start' },
    })
    outer += heights[index] + WIDE_ROW_GAP
    inner += thickness
  }
  return { bands, half }
}

export function wideLayout(flow: Flow, othersLabel: string): { bands: Band[]; half: number } {
  const scale = WIDE_STACK / Math.max(flow.goals, flow.assists)
  const left = wideSide(flow.incoming, LEFT, scale, othersLabel)
  const right = wideSide(flow.outgoing, RIGHT, scale, othersLabel)
  return { bands: [...left.bands, ...right.bands], half: Math.max(WIDE.cardHeight / 2, left.half, right.half) + WIDE_PAD }
}

function narrowSide(shown: Counts, scale: number, inward: boolean): Band[] {
  const widths = shown.map(([, count]) => Math.max(count * scale, NARROW_BAND_MIN))
  const cardY = inward ? NARROW.cardTop : NARROW.cardTop + NARROW.cardHeight
  const columnY = inward ? cardY - NARROW_BAND : cardY + NARROW_BAND
  const midY = (cardY + columnY) / 2
  const countY = inward ? columnY - 40 : columnY + 26
  const bands: Band[] = []
  let edge = (NARROW.width - d3.sum(widths)) / 2
  for (const [index, [name, count]] of shown.entries()) {
    const width = widths[index]
    const columnX = NARROW_COLUMN * (index + 0.5)
    const cardX = edge + width / 2
    const half = width / 2
    bands.push({
      key: `${inward ? 'in' : 'out'}-${name}`,
      kind: kindOf(index),
      label: shortName(name),
      count,
      area:
        `M${columnX - half},${columnY}C${columnX - half},${midY} ${cardX - half},${midY} ${cardX - half},${cardY}` +
        `H${cardX + half}C${cardX + half},${midY} ${columnX + half},${midY} ${columnX + half},${columnY}Z`,
      countAt: { x: columnX, y: countY, anchor: 'middle' },
      labelAt: { x: columnX, y: countY + 24, anchor: 'middle' },
    })
    edge += width
  }
  return bands
}

export function narrowLayout(flow: Flow): { bands: Band[]; restIn: Rest; restOut: Rest } {
  const incoming = split(flow.incoming, NARROW_PARTNERS)
  const outgoing = split(flow.outgoing, NARROW_PARTNERS)
  const shown = [...incoming.shown, ...outgoing.shown]
  const widest = Math.max(d3.sum(incoming.shown, ([, count]) => count), d3.sum(outgoing.shown, ([, count]) => count))
  const scale = Math.min((0.75 * (NARROW.width - 2 * NARROW.cardInset)) / widest, (NARROW_COLUMN - 14) / (d3.max(shown, ([, count]) => count) ?? 1))
  return {
    bands: [...narrowSide(incoming.shown, scale, true), ...narrowSide(outgoing.shown, scale, false)],
    restIn: incoming.rest,
    restOut: outgoing.rest,
  }
}

export function nameLines(name: string, width: number, maxSize: number): { lines: string[]; size: number } {
  const [first, ...rest] = name.split(' ')
  const lines = [first, rest.join(' ')].filter(line => line !== '')
  // Big Shoulders Display caps average ~0.42em wide
  const size = Math.min(maxSize, width / (0.42 * Math.max(...lines.map(line => line.length))))
  return { lines, size }
}
