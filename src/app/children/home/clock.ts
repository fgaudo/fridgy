// Home's clock: it brings the loaded list's time up to date, which the statuses of the products that expire derive
// from. It runs while a product listed expires.
import * as Tea from '@fgaudo/effect-tea'
import * as Arr from 'effect/Array'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { every } from '#libs/timers/timers.ts'
import type { Item, List } from './list.ts'
import type { State, Transition } from './program.ts'

export type Message = Data.TaggedEnum<{
  TimeChanged: { now: DateTime.Zoned }
}>

const Message = Data.taggedEnum<Message>()

export type Key = 'clock'

const expires = (item: Item) => item._tag === 'Valid' && Opt.isSome(item.product.maybeExpirationDate)

/**
 * Whether the time is needed: while a product listed expires. A tick changes the state, and Home is drawn again with
 * the rows on the screen: a list where nothing expires is not.
 */
const needsClock = (list: List): list is Data.TaggedEnum.Value<List, 'Loaded'> =>
  list._tag === 'Loaded' && Arr.some(list.items, expires)

// Expiration statuses derive from the current time: it is refreshed often
// enough for days-long expirations.
export const clock: Tea.Subscription<Message, DateTime.CurrentTimeZone> = every(
  '30 seconds',
  (now) => Message.TimeChanged({ now }),
)

export const subscriptions = ({ list }: State): ReadonlyArray<Key> => needsClock(list) ? ['clock'] : []

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  TimeChanged: ({ now }) => (state) =>
    needsClock(state.list)
      ? { state: { ...state, list: { ...state.list, now } } }
      : Tea.defect('TimeChanged while no listed product expires: the clock runs only while one does'),
})
