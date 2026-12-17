import type { Scope, StatsCopy } from '../data.js'
import { HeadToHead } from './HeadToHead.js'
import { PassingFlow } from './PassingFlow.js'

export function Team({ copy, locale, scope }: { copy: StatsCopy; locale: string; scope: Scope }) {
  return (
    <>
      <PassingFlow copy={copy} locale={locale} scope={scope} />
      <HeadToHead copy={copy} scope={scope} />
    </>
  )
}
