// The clock of `Products`: the current time, which the statuses of the products that expire derive from. It runs
// only while a product shown, listed or leaving, expires: `None` until it has ticked, and again once no product
// needs it.
import * as Tea from '@fgaudo/effect-tea'
import * as Arr from 'effect/Array'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { every } from '#libs/timers/timers.ts'
import type { Item } from './list.ts'
import type { State, Step, Transition } from './program.ts'

export type Message = Data.TaggedEnum<{
  TimeChanged: { now: DateTime.Zoned }
}>

const Message = Data.taggedEnum<Message>()

export type Key = 'clock'

const expires = (item: Item) => item._tag === 'Valid' && Opt.isSome(item.product.maybeExpirationDate)

/** Whether the time is needed: while a product shown expires, listed or leaving. */
const needsClock = ({ list }: State) =>
  list._tag === 'Loaded'
  && (Arr.some(list.items, expires) || Arr.some(list.departures, (departure) => expires(departure.item)))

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
      : Tea.defect('TimeChanged while no listed product expires: the clock runs only while one does'),
})

/** The clock stops with the last product that expires: the time it told goes with it. */
export const listChanged = (state: State): Step => ({
  state: needsClock(state) ? state : { ...state, maybeNow: Opt.none() },
})
