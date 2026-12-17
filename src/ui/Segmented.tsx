import type { MouseEvent } from 'react'

type SegmentedProps<T extends string> = {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className: string
}

export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const picked = options.find(option => option.value === event.currentTarget.value)
    if (picked !== undefined) onChange(picked.value)
  }

  return (
    <div role="radiogroup" aria-label={label} className={`seg ${className}`}>
      {options.map(option => (
        <button key={option.value} type="button" role="radio" value={option.value} aria-checked={option.value === value} onClick={handleClick}>
          {option.label}
        </button>
      ))}
    </div>
  )
}
