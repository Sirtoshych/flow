import type { ReactNode } from 'react'

import type { Sort } from './sort.js'

type SortableThProps<K extends string> = {
  sortKey: K
  sort: Sort<K>
  onSort: (key: K) => void
  left?: boolean
  children: ReactNode
}

export function SortableTh<K extends string>({ sortKey, sort, onSort, left = false, children }: SortableThProps<K>) {
  const active = sortKey === sort.key
  const handleClick = () => onSort(sortKey)

  return (
    <th aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} className={left ? 'is-left' : undefined}>
      <button type="button" className="sort-btn" onClick={handleClick}>
        {children}
        {active && <span aria-hidden="true">{sort.dir === 1 ? '↑' : '↓'}</span>}
      </button>
    </th>
  )
}
