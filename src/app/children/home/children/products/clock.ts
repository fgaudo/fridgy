// The clock of `Products`: the current time, which the statuses of the products that expire derive from. It runs
// while the list is loaded, so that a product that comes to expire finds the time known: `None` until it has ticked.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { every } from '#libs/timers/timers.ts'
import type { State, Step, Transition } from './program.ts'

export type Message = Data.TaggedEnum<{
  TimeChanged: { now: DateTime.Zoned }
}>

const Message = Data.taggedEnum<Message>()

export type Key = 'clock'

/**
 * Whether the time is needed: while the list is loaded, a product in it may expire. Ticking only while one did, the
 * list waited for the first tick each time one came, drawn without rows meanwhile.
 */
const needsClock = ({ list }: State) => list._tag === 'Loaded'

// Expiration statuses derive from the current time: it is refreshed often
// enough for days-long expirations.
export const clock: Tea.Subscription<Message, DateTime.CurrentTimeZone> = every(
  '30 seconds',
  (now) => Message.TimeChanged({ now }),
)

export const subscriptions = (state: State): ReadonlyArray<Key> => needsClock(state) ? ['clock'] : []

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  TimeChanged: ({ now }) => (state) =>
    needsClock(state)
      ? { state: { ...state, maybeNow: Opt.some(now) } }
      : Tea.defect('TimeChanged while the list is not loaded: the clock runs only while it is'),
})

/** The clock stops when the list fails: the time it told goes with it. */
export const listChanged = (state: State): Step => ({
  state: needsClock(state) ? state : { ...state, maybeNow: Opt.none() },
})
