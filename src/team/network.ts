import type { Edge } from '../data.js'

export function shortName(name: string): string {
  const parts = name.split(' ')
  return `${parts[0].charAt(0)}. ${parts.at(-1) ?? ''}`
}

export function playersByInvolvement(edges: Edge[]): string[] {
  const involvement = new Map<string, number>()
  for (const edge of edges) for (const name of [edge.from, edge.to]) involvement.set(name, (involvement.get(name) ?? 0) + edge.count)
  return [...involvement].sort((first, second) => second[1] - first[1]).map(([name]) => name)
}
