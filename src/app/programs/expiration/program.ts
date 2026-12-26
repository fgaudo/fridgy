// The expiration date of a product, typed as digits on a keypad and read in the order the user writes dates in
// (`docs/edit-product.md`, `docs/date-entry.md`): of a product to be, or of a stored one, whose date is kept until a
// key is pressed. Its page tells it today and whether it takes input, and starts it anew. It reads, as the output,
// the day the date concludes and whether the date is still as it started.
import * as Tea from '@fgaudo/effect-tea'
import * as Arr from 'effect/Array'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Product from '#domain/product.ts'
import { delaysAs, type LongPress } from '#infrastructure/long-press/long-press.ts'
import { DateOrderStore } from '#infrastructure/storage/date-order.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import * as DigitDateEntry from '#libs/dates/digit-date-entry.ts'
import type * as DigitDates from '#libs/dates/digit-dates.ts'

export type { Digit } from '#libs/dates/digit-date-entry.ts'

type Digit = DigitDateEntry.Digit

/** The stored product whose expiration is edited: none for a product to be. */
export type Flags = Readonly<{ maybeStored: Opt.Option<Product.Product> }>

/**
 * Whether the date takes a key, as its page says. `Held` takes none, and is drawn as it will take again: the page
 * waits a moment, and nothing should change as it ends. `Locked` takes none, and is drawn disabled.
 */
export type Input = 'Taken' | 'Held' | 'Locked'

/**
 * All a date reads of the time: today in the device's zone, and the zone, which a stored product's creation day
 * depends on. A clock's tick that changes neither is nothing new.
 */
export type Today = Readonly<{ day: Day.Day; zone: DateTime.TimeZone }>

/** Today, as of `now`. */
export const todayOf = (now: DateTime.Zoned): Today => ({ day: Day.fromDateTime(now), zone: now.zone })

/**
 * What the page tells: today, once its clock has ticked, and whether the date takes input; or that the date starts
 * anew, as it started, for the page's next product.
 */
export type External = Data.TaggedEnum<{
  PageChanged: Readonly<{ maybeToday: Opt.Option<Today>; input: Input }>
  Restarted: object
}>

/** The date, as stored until a key is pressed, then as typed. */
export type DateForm = Data.TaggedEnum<{
  /** The stored expiration, or none: shown spelled out, whatever the order. */
  Kept: object
  Typed: Readonly<{ entry: DigitDateEntry.Entry }>
}>

export type State = Readonly<{
  maybeStored: Opt.Option<Product.Product>
  /** What the page told last: no day and a locked date, until it tells. */
  page: Readonly<{ maybeToday: Opt.Option<Today>; input: Input }>
  /** The order the digits of a date are read in, once the setting has been read. */
  maybeOrder: Opt.Option<DateOrder.DateOrder>
  date: DateForm
  /** How long the backspace is held before it clears the date: the system's setting, once told. */
  maybeLongPressDelay: Opt.Option<Duration.Duration>
}>

export type Message = Data.TaggedEnum<{
  // From the view.
  DigitTyped: { digit: Digit }
  DigitErased: object
  /** The backspace, held: erases every digit. */
  DateCleared: object
  /** Picks, among the days offered, the one the product expires on. */
  DateChosen: { date: Day.Day }
  /** The order's key: the order the digits are read in, kept for every date to come. */
  OrderPicked: { order: DateOrder.DateOrder }
  // From subscriptions.
  /** The order kept: the setting reports it as the date is first shown, and after every pick. */
  OrderChanged: { order: DateOrder.DateOrder }
  LongPressDelayChanged: { delay: Duration.Duration }
  // From commands.
  OrderKept: { succeeded: boolean }
}>

const Message = Data.taggedEnum<Message>()

export type Command = Data.TaggedEnum<{
  /** Keeps the order the digits of a date are read in, which the setting then reports. */
  KeepOrder: { order: DateOrder.DateOrder }
}>

const Command = Data.taggedEnum<Command>()

export type Event = Data.TaggedEnum<{
  /** A key, a day or the order was pressed, and taken. */
  Pressed: object
  /** The order picked could not be kept: it stays in use for this date, and the page says so. */
  OrderNotKept: object
}>

const Event = Data.taggedEnum<Event>()

/** What the date concludes, for the page to make a product of. */
export type Conclusion = Data.TaggedEnum<{
  /** The digits name no day yet, or the order they are read in is not known. */
  Undecided: object
  /** No digits: the product never expires. */
  Never: object
  On: Readonly<{ day: Day.Day }>
}>

const Conclusion = Data.taggedEnum<Conclusion>()

/** The expiration a product takes from what the date concludes: `None` while undecided, `Some(None)` for never. */
export const maybeExpirationOf = (conclusion: Conclusion): Opt.Option<Opt.Option<Day.Day>> =>
  Match.valueTags(conclusion, {
    Undecided: () => Opt.none(),
    Never: () => Opt.some(Opt.none()),
    On: ({ day }) => Opt.some(Opt.some(day)),
  })

export const isSameExpiration = Opt.makeEquivalence((a: Day.Day, b: Day.Day) => a === b)

export type Output = Readonly<{
  conclusion: Conclusion
  /** Whether the date is as it started, or as `Restarted` made it: no key has been pressed since. */
  isKept: boolean
}>

export type Key = 'date-order' | 'long-press'

/** How a piece of a day proposed is drawn: as typed, or as inferred, the day adding it. */
export type Tone = 'Typed' | 'Added'

/** A part of a day proposed, spelled out, its pieces typed apart from those the day adds. */
export type DatePart = Data.TaggedEnum<{
  /** Its number: the digits typed for it, as typed, then those the day adds; all added when none was typed. */
  Day: Readonly<{ typed: string; added: string }>
  /** Its name: typed only when its digits were typed whole. */
  Month: Readonly<{ tone: Tone }>
  /** In four digits: the century, added; then, of the last two, those typed and those added. */
  Year: Readonly<{ century: string; typed: string; added: string }>
}>

/**
 * A control of the date: one that takes its message, one held while the page waits, drawn as it will take, or one
 * off, where its rule does not apply.
 */
export type Control = Data.TaggedEnum<{ Takes: Readonly<{ message: Message }>; Held: object; Off: object }>

/** A day offered, as its parts in the order in use: the chosen one, or one to pick. */
export type DateChoice = Readonly<{
  date: Day.Day
  parts: ReadonlyArray<DatePart>
  choice: Data.TaggedEnum<{ Chosen: object; Offered: Readonly<{ choose: Control }> }>
}>

/** The keypad's keys, each on exactly where its rule applies. */
export type Keys = Readonly<{
  /** By digit: off past a date's longest, and where no digits after it can name a day. */
  typeDigit: Readonly<Record<Digit, Control>>
  /** Off with nothing to erase. */
  eraseDigit: Control
  /** The backspace held. Off with nothing to clear. */
  clearDate: Control
  /** How long the backspace is held before it clears: `None` until the system has told it, a moment after the date shows. */
  maybeHoldDelay: Opt.Option<Duration.Duration>
}>

export type Model = Readonly<{
  /**
   * The order's key: `Unknown` until the setting has been read, a moment after the date is first shown; then the
   * order in use, and the next one to read the digits in, while the date takes input.
   */
  order: Data.TaggedEnum<{
    Unknown: object
    Known: Readonly<{ order: DateOrder.DateOrder; next: Control }>
  }>
  /**
   * The digits as typed: nothing until the order is known; how to type a date, before a digit; or, on the untouched
   * stored date, that a new date changes it.
   */
  typing: Data.TaggedEnum<{
    Blank: object
    Hint: Readonly<{ order: DateOrder.DateOrder }>
    Digits: Readonly<{ digits: string }>
    TypeToChange: object
  }>
  /**
   * The date they name: nothing until the order is known; the order's placeholders while they name no day yet; the
   * untouched stored date; no expiration, with no digits; the days offered, the one named chosen; or that they name
   * none, and no digits typed after them can.
   */
  result: Data.TaggedEnum<{
    Blank: object
    Placeholder: Readonly<{ order: DateOrder.DateOrder }>
    Stored: Readonly<{ date: Day.Day }>
    NoExpiration: object
    Choosing: Readonly<{ order: DateOrder.DateOrder; choices: Arr.NonEmptyReadonlyArray<DateChoice> }>
    NamingNothing: object
  }>
  /** None while the date is locked: its controls are drawn disabled. */
  maybeKeys: Opt.Option<Keys>
}>

/** The typed entry, and none while the date is kept: a digit starts a new date. */
const entryOf = (state: State): DigitDateEntry.Entry =>
  state.date._tag === 'Typed' ? state.date.entry : DigitDateEntry.empty

/** The stored date, while it is kept untouched. */
const maybeKeptDate = (state: State): Opt.Option<Day.Day> =>
  state.date._tag === 'Kept'
    ? Opt.flatMap(state.maybeStored, (stored) => stored.maybeExpirationDate)
    : Opt.none()

/**
 * The days a product may expire on: one made now, not before today; a stored one, as the domain lets it be edited.
 * A past day may then be entered with its year: the user may be correcting a typo.
 */
const isAllowed = (state: State, today: Today): (date: Day.Day) => boolean =>
  Opt.match(state.maybeStored, {
    onNone: () => Product.canExpireOn(today.day),
    onSome: (stored) => Product.canBeEditedToExpireOn(stored, today.zone),
  })

/** What reading the digits needs: none until the page has told today and the setting the order. */
const maybeReading = (state: State) => Opt.all({ today: state.page.maybeToday, order: state.maybeOrder })

/** The days offered, read in the order in use, among those the product may expire on. */
const offeredOf = (state: State): DigitDateEntry.Offered =>
  Opt.match(maybeReading(state), {
    onNone: () => ({ _tag: 'Nothing' }),
    onSome: ({ today, order }) => DigitDateEntry.offered(entryOf(state), today.day, order, isAllowed(state, today)),
  })

/** Whether the digits, or more typed after them, name a day the product may expire on. */
const canCompleteDate = (state: State): boolean =>
  Opt.match(maybeReading(state), {
    onNone: () => false,
    onSome: ({ today, order }) => DigitDateEntry.canComplete(entryOf(state), today.day, order, isAllowed(state, today)),
  })

/** The day the typed digits name: the one picked, while they still name it, or else the one offered named. */
const maybeNamedDate = (state: State): Opt.Option<Day.Day> => DigitDateEntry.named(entryOf(state), offeredOf(state))

/**
 * Whether the keypad takes a key: while the page says so, once the order is known. The stored date cannot be shown
 * as digits before, nor a key applied to them.
 */
const takesInput = (state: State) => state.page.input === 'Taken' && Opt.isSome(state.maybeOrder)

/**
 * The state in another order. Typed digits are cleared: read in another order, they could name another day
 * unnoticed. The untouched stored date stays, spelled out.
 */
const readIn = (state: State, order: DateOrder.DateOrder): State => ({
  ...state,
  maybeOrder: Opt.some(order),
  date: state.date._tag === 'Typed' ? { _tag: 'Typed', entry: DigitDateEntry.empty } : state.date,
})

/** A key that removes digits: on the untouched stored date, the date itself, seen whole. */
const removing = (key: (entry: DigitDateEntry.Entry) => Opt.Option<DigitDateEntry.Entry>) => (state: State) =>
  Opt.isSome(maybeKeptDate(state)) ? Opt.some(DigitDateEntry.empty) : key(entryOf(state))

/** The date changed by a key of the keypad, or rejected when the key does not apply. */
const keyed = (
  state: State,
  key: (state: State) => Opt.Option<DigitDateEntry.Entry>,
): Tea.Transition<State, Command, Event> =>
  takesInput(state)
    ? Opt.match(key(state), {
      onNone: () => Tea.reject,
      onSome: (entry) => ({ state: { ...state, date: { _tag: 'Typed', entry } }, events: [Event.Pressed()] }),
    })
    : Tea.reject

/**
 * The entry with `digit` typed, while it, or more digits typed after it, can name a day the product may expire on:
 * a digit that leads to no date is not taken.
 */
const typingDigit = (digit: Digit) => (state: State): Opt.Option<DigitDateEntry.Entry> =>
  Opt.filter(
    DigitDateEntry.typeDigit(digit)(entryOf(state)),
    (entry) =>
      Opt.exists(
        maybeReading(state),
        ({ today, order }) => DigitDateEntry.canComplete(entry, today.day, order, isAllowed(state, today)),
      ),
  )

const onEntry = (key: (entry: DigitDateEntry.Entry) => Opt.Option<DigitDateEntry.Entry>) => (state: State) =>
  key(entryOf(state))

const erasing = removing(DigitDateEntry.eraseDigit)

const clearing = removing(DigitDateEntry.clear)

/** The parts of a day offered, in the order in use, as the digits fall in them. */
const partsOf = ({ date, parts }: DigitDates.Reading, order: DateOrder.DateOrder): ReadonlyArray<DatePart> => {
  const values = Day.toParts(date)
  return DateOrder.fieldsIn[order].map((field): DatePart => {
    const { typed, length } = parts[field]
    return Match.value(field).pipe(
      Match.when('day', (): DatePart => ({
        _tag: 'Day',
        typed,
        // A part typed in fewer digits than it takes is begun: the day adds the rest of its digits.
        added: typed === '' ? String(values.day) : String(values.day).padStart(length, '0').slice(typed.length),
      })),
      Match.when('month', (): DatePart => ({
        _tag: 'Month',
        tone: typed !== '' && typed.length === length ? 'Typed' : 'Added',
      })),
      Match.when('year', (): DatePart => {
        const year = String(values.year).padStart(4, '0')
        return { _tag: 'Year', century: year.slice(0, 2), typed, added: year.slice(2 + typed.length) }
      }),
      Match.exhaustive,
    )
  })
}

const dateOrder: Tea.Subscription<Message, DateOrderStore> = Channel.unwrap(
  Effect.map(
    Effect.service(DateOrderStore),
    ({ changes }) => Channel.map(changes, (order) => Message.OrderChanged({ order })),
  ),
)

const longPress: Tea.Subscription<Message, LongPress> = delaysAs((delay) => Message.LongPressDelayChanged({ delay }))

const keepOrder = Effect.fn('KeepOrder')(
  function*({ order }: Readonly<{ order: DateOrder.DateOrder }>) {
    const { set } = yield* DateOrderStore
    yield* set(order).pipe(
      Effect.tapError((error) => Effect.logWarning('Could not keep the date order', error.cause)),
    )
    yield* Effect.logInfo('Kept the date order', { order })
  },
  Effect.match({
    onSuccess: () => Message.OrderKept({ succeeded: true }),
    onFailure: () => Message.OrderKept({ succeeded: false }),
  }),
  Effect.asSome,
  Effect.withLogSpan('KeepOrder'),
)

/** A value for each digit, in the keypad's record. */
const byDigit = <A>(of: (digit: Digit) => A): Readonly<Record<Digit, A>> => ({
  '0': of('0'),
  '1': of('1'),
  '2': of('2'),
  '3': of('3'),
  '4': of('4'),
  '5': of('5'),
  '6': of('6'),
  '7': of('7'),
  '8': of('8'),
  '9': of('9'),
})

const { make } = Tea.program<{
  state: State
  model: Model
  message: Message
  command: Command
  event: Event
  external: External
  flags: Flags
  output: Output
  key: Key
}>()

export const program = make({
  init: ({ maybeStored }) => ({
    state: {
      maybeStored,
      page: { maybeToday: Opt.none(), input: 'Locked' },
      maybeOrder: Opt.none(),
      date: { _tag: 'Kept' },
      maybeLongPressDelay: Opt.none(),
    },
  }),

  external: Match.typeTags<External, (state: State) => Tea.Step<State, Command, Event>>()({
    // Told only what is new: the library tells again where the page's state gives another value.
    PageChanged: ({ maybeToday, input }) => (state) => ({ state: { ...state, page: { maybeToday, input } } }),
    // The order is the setting's, and stays.
    Restarted: () => (state) => ({ state: { ...state, date: { _tag: 'Kept' } } }),
  }),

  update: Match.typeTags<Message, (state: State) => Tea.Transition<State, Command, Event>>()({
    // On the untouched stored date, a digit starts a new date.
    DigitTyped: ({ digit }) => (state) => keyed(state, typingDigit(digit)),

    DigitErased: () => (state) => keyed(state, erasing),

    DateCleared: () => (state) => keyed(state, clearing),

    DateChosen: ({ date }) => (state) => keyed(state, onEntry(DigitDateEntry.choose(date, offeredOf(state)))),

    // Only another order than the one in use. The order applies at once, and is kept for the dates to come: the
    // setting then reports it back, unchanged.
    OrderPicked: ({ order }) => (state) =>
      takesInput(state) && !Opt.contains(state.maybeOrder, order)
        ? {
          state: readIn(state, order),
          commands: [Command.KeepOrder({ order })],
          events: [Event.Pressed()],
        }
        : Tea.reject,

    // Another order reported clears the typed digits, as a pick does. Two picks in a row may report the first
    // after the second has applied: the digits typed in between are not read in it.
    OrderChanged: ({ order }) => (state) => ({
      state: Opt.contains(state.maybeOrder, order) ? state : readIn(state, order),
    }),

    LongPressDelayChanged: ({ delay }) => (state) => ({ state: { ...state, maybeLongPressDelay: Opt.some(delay) } }),

    // The order picked stays in use either way: only the failure to keep it is told.
    OrderKept: ({ succeeded }) => (state) => succeeded ? { state } : { state, events: [Event.OrderNotKept()] },
  }),

  runCommand: Match.typeTags<Command>()({ KeepOrder: keepOrder }),

  subscriptions: () => ['date-order', 'long-press'],

  listen: Match.type<Key>().pipe(
    Match.when('date-order', () => dateOrder),
    Match.when('long-press', () => longPress),
    Match.exhaustive,
  ),

  // The stored date stands until a key is pressed, whatever the order.
  output: (state) => ({
    conclusion: state.date._tag === 'Kept'
      ? Opt.match(Opt.flatMap(state.maybeStored, (stored) => stored.maybeExpirationDate), {
        onNone: () => Conclusion.Never(),
        onSome: (day) => Conclusion.On({ day }),
      })
      : state.date.entry.digits === ''
      ? Conclusion.Never()
      : Opt.match(maybeNamedDate(state), {
        onNone: () => Conclusion.Undecided(),
        onSome: (day) => Conclusion.On({ day }),
      }),
    isKept: state.date._tag === 'Kept',
  }),

  makeModel: (state) => {
    const entry = entryOf(state)
    const offered = offeredOf(state)
    const maybeNamed = DigitDateEntry.named(entry, offered)
    // A control is on where its rule applies, once the order is known: held, unless the date takes input.
    const control = (maybeMessage: Opt.Option<Message>): Control =>
      Opt.isNone(state.maybeOrder) || Opt.isNone(maybeMessage)
        ? { _tag: 'Off' }
        : state.page.input === 'Taken'
        ? { _tag: 'Takes', message: maybeMessage.value }
        : { _tag: 'Held' }
    const maybeChoosing = Opt.flatMap(state.maybeOrder, (order) =>
      Opt.map(
        Arr.match(
          DigitDateEntry.readingsOf(offered).map((reading): DateChoice => ({
            date: reading.date,
            parts: partsOf(reading, order),
            choice: Opt.contains(maybeNamed, reading.date)
              ? { _tag: 'Chosen' }
              : { _tag: 'Offered', choose: control(Opt.some(Message.DateChosen({ date: reading.date }))) },
          })),
          { onEmpty: Opt.none, onNonEmpty: Opt.some },
        ),
        (choices): Model['result'] => ({ _tag: 'Choosing', order, choices }),
      ))
    const isKept = state.date._tag === 'Kept' && Opt.isSome(state.maybeStored)
    return {
      order: Opt.match(state.maybeOrder, {
        onNone: (): Model['order'] => ({ _tag: 'Unknown' }),
        onSome: (order): Model['order'] => ({
          _tag: 'Known',
          order,
          next: control(Opt.some(Message.OrderPicked({ order: DateOrder.next(order) }))),
        }),
      }),
      typing: isKept
        ? { _tag: 'TypeToChange' }
        : Opt.match(state.maybeOrder, {
          onNone: (): Model['typing'] => ({ _tag: 'Blank' }),
          onSome: (order): Model['typing'] =>
            entry.digits === '' ? { _tag: 'Hint', order } : { _tag: 'Digits', digits: entry.digits },
        }),
      // The stored date is spelled out: its digits would read two ways, and it needs no order.
      result: isKept
        ? Opt.match(maybeKeptDate(state), {
          onNone: (): Model['result'] => ({ _tag: 'NoExpiration' }),
          onSome: (date): Model['result'] => ({ _tag: 'Stored', date }),
        })
        : Opt.isSome(maybeChoosing)
        ? maybeChoosing.value
        // No digits on a stored product: it is saved never expiring, as the untouched date of one that never did.
        : entry.digits === '' && Opt.isSome(state.maybeStored)
        ? { _tag: 'NoExpiration' }
        : Opt.match(state.maybeOrder, {
          onNone: (): Model['result'] => ({ _tag: 'Blank' }),
          // A product to be with no digits never expires, as it is added.
          onSome: (order): Model['result'] =>
            entry.digits === ''
              ? { _tag: 'NoExpiration' }
              : canCompleteDate(state)
              ? { _tag: 'Placeholder', order }
              : { _tag: 'NamingNothing' },
        }),
      // A key is on exactly where its rule applies. None is on until the order is known, a moment after the date is
      // first shown, nor a digit until the page has told today.
      maybeKeys: state.page.input === 'Locked' ? Opt.none() : Opt.some({
        typeDigit: byDigit((digit) => control(Opt.map(typingDigit(digit)(state), () => Message.DigitTyped({ digit })))),
        eraseDigit: control(Opt.map(erasing(state), () => Message.DigitErased())),
        clearDate: control(Opt.map(clearing(state), () => Message.DateCleared())),
        maybeHoldDelay: state.maybeLongPressDelay,
      }),
    }
  },
})
