import { describe, expect, test } from 'bun:test'
import { dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as References from 'effect/References'
import * as Schema from 'effect/Schema'
import * as Stream from 'effect/Stream'
import * as fc from 'fast-check'
import { arbitrary as product } from '#domain/product.test_arbitrary.ts'
import * as Product from '#domain/product.ts'
import { delay } from '#infrastructure/long-press/long-press.test_arbitrary.ts'
import { LongPress } from '#infrastructure/long-press/long-press.ts'
import { DateOrderStore, DateOrderWriteError } from '#infrastructure/storage/date-order.ts'
import { arbitrary as order } from '#libs/dates/date-order.test_arbitrary.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import { arbitrary as anyDay } from '#libs/dates/day.test_arbitrary.ts'
import * as Day from '#libs/dates/day.ts'
import * as DigitDateEntry from '#libs/dates/digit-date-entry.ts'
import * as DigitDates from '#libs/dates/digit-dates.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { fromStream } from '#libs/source/source.ts'
import type { View } from '#libs/tea-react/tea-react.ts'
import { messagesSentBy } from '#libs/tea-react/view.test_support.ts'
import { assertProperty, outcomesOf } from '#libs/testing/update.test_support.ts'
import { concludingNever, concludingOn, digit, external, message, state, undecided } from './program.test_arbitrary.ts'
import {
  type Command,
  type Conclusion,
  type Control,
  type DateChoice,
  type DatePart,
  type Digit,
  type Event,
  type Message,
  type Model,
  program,
  type State,
  type Today,
  type Tone,
  todayOf,
} from './program.ts'
import { keypad, result } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const Cmd = Data.taggedEnum<Command>()
const Ev = Data.taggedEnum<Event>()
const Out = Data.taggedEnum<Conclusion>()

/** A day's number: the digits typed, as typed, then those the day adds. */
const dayPart = (typed: string, added: string): DatePart => ({ _tag: 'Day', typed, added })

/** A month's name, typed or added. */
const monthPart = (tone: Tone): DatePart => ({ _tag: 'Month', tone })

/** A year in four digits: the century, then the digits typed and those the day adds. */
const yearPart = (century: string, typed: string, added: string): DatePart => ({ _tag: 'Year', century, typed, added })

const { outcome, rejects, step } = outcomesOf(program.update)

const { makeModel } = program

/** The date's pieces, which its pages place apart. */
const view: View<Model, Message> = (model, dispatch) => [
  result(model, dispatch),
  keypad(model, dispatch),
]

const digits: ReadonlyArray<Digit> = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

const storedDate = (s: State) => Opt.flatMap(s.maybeStored, (stored) => stored.maybeExpirationDate)

/** The digits typed: none while the stored date is kept. */
const entryShown = (s: State): DigitDateEntry.Entry => s.date._tag === 'Typed' ? s.date.entry : DigitDateEntry.empty

/** The stored date, kept untouched. */
const keptDate = (s: State) => s.date._tag === 'Kept' ? storedDate(s) : Opt.none()

/** Whether the date shows the stored product's own, untouched. */
const isKept = (s: State) => s.date._tag === 'Kept' && Opt.isSome(s.maybeStored)

/** The days a product may expire on: one to be, from today; a stored one, as the domain lets it be edited. */
const allows = (s: State, today: Today) =>
  Opt.match(s.maybeStored, {
    onNone: () => Product.canExpireOn(today.day),
    onSome: (stored) => Product.canBeEditedToExpireOn(stored, today.zone),
  })

/** The days the digits name, read in the order in use from the day the page told, that the product may expire on. */
const offeredOf = (s: State): DigitDateEntry.Offered =>
  Opt.match(Opt.all([s.page.maybeToday, s.maybeOrder]), {
    onNone: () => ({ _tag: 'Nothing' }),
    onSome: ([today, order]) => DigitDateEntry.offered(entryShown(s), today.day, order, allows(s, today)),
  })

/** The days offered, in the order shown. */
const offeredDates = (s: State): ReadonlyArray<Day.Day> =>
  DigitDateEntry.readingsOf(offeredOf(s)).map(({ date }) => date)

/** Whether more digits typed after those shown can name a day the product may expire on. */
const canCompleteDate = (s: State) =>
  Opt.match(Opt.all([s.page.maybeToday, s.maybeOrder]), {
    onNone: () => false,
    onSome: ([today, order]) => DigitDateEntry.canComplete(entryShown(s), today.day, order, allows(s, today)),
  })

/** Whether `digits`, or more typed after them, name a day the product may expire on, from the day the page told. */
const leadsToADay = (s: State, digits: string) =>
  Opt.match(Opt.all([s.page.maybeToday, s.maybeOrder]), {
    onNone: () => false,
    onSome: ([today, order]) =>
      DigitDateEntry.canComplete({ ...DigitDateEntry.empty, digits }, today.day, order, allows(s, today)),
  })

const namedDate = (s: State) => DigitDateEntry.named(entryShown(s), offeredOf(s))

/** Whether the keypad and the days offered take a press: the page says so, and the order is known. */
const takesInput = (s: State) => s.page.input === 'Taken' && Opt.isSome(s.maybeOrder)

/**
 * A control where its rule gives `maybeMessage`: off where it gives none or the order is not known, held unless the
 * date takes input.
 */
const controlOf = (s: State, maybeMessage: Opt.Option<Message>): Control =>
  Opt.isNone(s.maybeOrder) || Opt.isNone(maybeMessage)
    ? { _tag: 'Off' }
    : s.page.input === 'Taken'
    ? { _tag: 'Takes', message: maybeMessage.value }
    : { _tag: 'Held' }

const withEntry = (s: State, entry: DigitDateEntry.Entry): State => ({ ...s, date: { _tag: 'Typed', entry } })

const taking = state.filter(takesInput)

const notTaking = state.filter((s) => !takesInput(s))

const notTold = state.filter((s) => s.page.input !== 'Taken')

/** The messages of the view, any day among them. */
const ofTheView = (date: Day.Day, picked: DateOrder.DateOrder): ReadonlyArray<Message> => [
  ...digits.map((digit) => Msg.DigitTyped({ digit })),
  Msg.DigitErased(),
  Msg.DateCleared(),
  Msg.DateChosen({ date }),
  Msg.OrderPicked({ order: picked }),
]

describe('Expiration update', () => {
  // Nothing rules a message out: what the view, the setting and the command send may arrive in any state.
  test('answers every message in every state, the same way each time, with no defect', () => {
    assertProperty([state, message], (before, msg) => Equal.equals(outcome(msg, before), outcome(msg, before)))
  })

  // The digit keys and the backspace are meant to repeat.
  test('the view sends what update accepts, all of it, and acts once when sent twice', () => {
    fc.assert(fc.property(state, anyDay, (before, date) => {
      const candidates = [
        ...digits.map((digit) => Msg.DigitTyped({ digit })),
        Msg.DigitErased(),
        Msg.DateCleared(),
        ...[date, ...offeredDates(before)].map((day) => Msg.DateChosen({ date: day })),
        // The order's key reads the digits in the next order, and no other.
        ...Opt.toArray(Opt.map(before.maybeOrder, (order) => Msg.OrderPicked({ order: DateOrder.next(order) }))),
      ]
      expect(dispatchViolations(program.update, {
        state: before,
        held: messagesSentBy<Model, Message>(view, makeModel(before)),
        candidates,
        repeatable: (msg) => msg._tag === 'DigitTyped' || msg._tag === 'DigitErased',
      })).toEqual([])
    }))
  })

  test('starts locked, with no day, no order and no delay of a long press, the stored date kept', () => {
    assertProperty([maybe(product)], (maybeStored) =>
      Equal.equals(program.init({ maybeStored }), {
        state: {
          maybeStored,
          page: { maybeToday: Opt.none(), input: 'Locked' },
          maybeOrder: Opt.none(),
          date: { _tag: 'Kept' },
          maybeLongPressDelay: Opt.none(),
        },
      }))
  })

  describe('the keypad', () => {
    // A digit that no digits after it can make a day would leave the user typing towards nothing.
    test('types a digit after those typed and forgets the day picked, while it or more digits can name a day, up to the longest date', () => {
      assertProperty([taking, digit], (before, typed) => {
        const shown = entryShown(before).digits
        return shown.length < DigitDates.MAX_DIGITS && leadsToADay(before, shown + typed)
          ? Equal.equals(step(Msg.DigitTyped({ digit: typed }), before), {
            rejected: false,
            after: withEntry(before, { digits: shown + typed, maybeChosenDate: Opt.none() }),
            commands: [],
            events: [Ev.Pressed()],
          })
          : rejects(Msg.DigitTyped({ digit: typed }), before)
      })
    })

    test('erases the last digit typed and forgets the day picked, or is rejected when there is nothing to erase', () => {
      assertProperty([taking], (before) => {
        fc.pre(Opt.isNone(keptDate(before)))
        const shown = entryShown(before).digits
        return shown === ''
          ? rejects(Msg.DigitErased(), before)
          : Equal.equals(
            step(Msg.DigitErased(), before).after,
            withEntry(before, { digits: shown.slice(0, -1), maybeChosenDate: Opt.none() }),
          )
      })
    })

    test('held, clears every digit typed and forgets the day picked, or is rejected when there is nothing to clear', () => {
      assertProperty([taking], (before) => {
        fc.pre(Opt.isNone(keptDate(before)))
        return entryShown(before).digits === ''
          ? rejects(Msg.DateCleared(), before)
          : Equal.equals(step(Msg.DateCleared(), before).after, withEntry(before, DigitDateEntry.empty))
      })
    })

    // The stored date is seen whole, spelled out: no digit of it is there to erase.
    test('on the untouched stored date, a digit starts a new date, and the backspace, pressed or held, removes the date', () => {
      assertProperty([taking, digit], (before, typed) => {
        fc.pre(Opt.isSome(keptDate(before)))
        return (leadsToADay(before, typed)
          ? Equal.equals(
            step(Msg.DigitTyped({ digit: typed }), before).after,
            withEntry(before, { digits: typed, maybeChosenDate: Opt.none() }),
          )
          : rejects(Msg.DigitTyped({ digit: typed }), before))
          && Equal.equals(step(Msg.DigitErased(), before).after, withEntry(before, DigitDateEntry.empty))
          && Equal.equals(step(Msg.DateCleared(), before).after, withEntry(before, DigitDateEntry.empty))
      })
    })

    test('is rejected while the page\'s form is locked, and until the order is known', () => {
      assertProperty(
        [notTaking, digit],
        (before, typed) =>
          rejects(Msg.DigitTyped({ digit: typed }), before) && rejects(Msg.DigitErased(), before)
          && rejects(Msg.DateCleared(), before),
      )
    })
  })

  describe('DateChosen', () => {
    test('picks a day the digits name, unless the date already names it, and is rejected on any other day', () => {
      assertProperty([taking, anyDay], (before, other) => {
        const offered = offeredDates(before)
        return [...offered, other].every((date) => {
          const msg = Msg.DateChosen({ date })
          return offered.includes(date) && !Opt.contains(namedDate(before), date)
            ? Equal.equals(
              step(msg, before).after,
              withEntry(before, { ...entryShown(before), maybeChosenDate: Opt.some(date) }),
            )
            : rejects(msg, before)
        })
      })
    })

    test('is rejected while the page\'s form is locked, and until the order is known', () => {
      assertProperty([notTaking, anyDay], (before, date) => rejects(Msg.DateChosen({ date }), before))
    })
  })

  // The pick applies at once, and is kept in the setting, which reports it back. Typed digits read in another order
  // could name another day unnoticed.
  test('OrderPicked takes another order than the one in use and keeps it, clearing the digits typed, while the date takes input, and is rejected otherwise', () => {
    assertProperty([state, order], (before, picked) =>
      takesInput(before) && !Opt.contains(before.maybeOrder, picked)
        ? Equal.equals(step(Msg.OrderPicked({ order: picked }), before), {
          rejected: false,
          after: {
            ...before,
            maybeOrder: Opt.some(picked),
            date: before.date._tag === 'Typed' ? { _tag: 'Typed', entry: DigitDateEntry.empty } : before.date,
          },
          commands: [Cmd.KeepOrder({ order: picked })],
          events: [Ev.Pressed()],
        })
        : rejects(Msg.OrderPicked({ order: picked }), before))
  })

  // The page puts the keyboard down when the date is pressed: it covers the keypad.
  test('tells the page of every key, day and order it takes, and of none it rejects', () => {
    assertProperty([state, digit, anyDay, order], (before, typed, other, picked) =>
      [
        Msg.DigitTyped({ digit: typed }),
        Msg.DigitErased(),
        Msg.DateCleared(),
        ...[other, ...offeredDates(before)].map((date) => Msg.DateChosen({ date })),
        Msg.OrderPicked({ order: picked }),
      ].every((msg) => {
        const result = outcome(msg, before)
        return result.rejected || Equal.equals(result.events, [Ev.Pressed()])
      }))
  })

  // Two picks in a row may report the first after the second has applied: digits typed in between are not read in it.
  test('OrderChanged keeps another order in any state, clearing the typed digits, and leaves the very same state on the order in use', () => {
    assertProperty([state, order], (before, changed) => {
      const result = step(Msg.OrderChanged({ order: changed }), before)
      return Opt.contains(before.maybeOrder, changed)
        ? result.after === before
        : Equal.equals(result, {
          rejected: false,
          after: {
            ...before,
            maybeOrder: Opt.some(changed),
            date: before.date._tag === 'Typed' ? { _tag: 'Typed', entry: DigitDateEntry.empty } : before.date,
          },
          commands: [],
          events: [],
        })
    })
  })

  test('LongPressDelayChanged keeps the delay, in any state', () => {
    assertProperty([state, delay], (before, delay) =>
      Equal.equals(step(Msg.LongPressDelayChanged({ delay }), before), {
        rejected: false,
        after: { ...before, maybeLongPressDelay: Opt.some(delay) },
        commands: [],
        events: [],
      }))
  })

  test('OrderKept changes nothing, and tells the page when the order could not be kept, in any state', () => {
    assertProperty(
      [state, fc.boolean()],
      (before, succeeded) =>
        Equal.equals(step(Msg.OrderKept({ succeeded }), before), {
          rejected: false,
          after: before,
          commands: [],
          events: succeeded ? [] : [Ev.OrderNotKept()],
        }),
    )
  })
})

describe('what the page tells', () => {
  test('PageChanged keeps the day, the zone and the input it is told, in any state', () => {
    assertProperty([state, external], (before, told) => {
      fc.pre(told._tag === 'PageChanged')
      return Equal.equals(program.external(told)(before), {
        state: { ...before, page: { maybeToday: told.maybeToday, input: told.input } },
      })
    })
  })

  // The order is the setting's.
  test('Restarted starts the date anew as it started, the stored date kept and the digits forgotten, the order and what the page told kept, in any state', () => {
    assertProperty([state], (before) =>
      Equal.equals(program.external({ _tag: 'Restarted' })(before), {
        state: { ...before, date: { _tag: 'Kept' } },
      }))
  })

  test('a date held or locked rejects every message of the view, and still takes the order reported, the end of its keeping and the delay of a long press', () => {
    assertProperty(
      [notTold, anyDay, order, fc.boolean(), delay],
      (before, date, picked, succeeded, delay) =>
        ofTheView(date, picked).every((msg) => rejects(msg, before))
        && !rejects(Msg.OrderChanged({ order: picked }), before)
        && !rejects(Msg.OrderKept({ succeeded }), before)
        && !rejects(Msg.LongPressDelayChanged({ delay }), before),
    )
  })
})

describe('the output', () => {
  // It is not read from the digits: the order may not be known yet, and the stored date need not be allowed.
  test('the stored date stands while kept, whatever the order, and a product with none never expires', () => {
    assertProperty([state], (s) => {
      fc.pre(s.date._tag === 'Kept')
      return Equal.equals(
        program.output(s).conclusion,
        Opt.match(storedDate(s), { onNone: () => Out.Never(), onSome: (day) => Out.On({ day }) }),
      )
    })
  })

  test('typed, no digits never expire, digits that name one allowed day or a picked one are on it, and the others are undecided', () => {
    assertProperty([state], (s) => {
      fc.pre(s.date._tag === 'Typed')
      return Equal.equals(
        program.output(s).conclusion,
        entryShown(s).digits === ''
          ? Out.Never()
          : Opt.match(namedDate(s), { onNone: () => Out.Undecided(), onSome: (day) => Out.On({ day }) }),
      )
    })
  })

  test('says the date is kept exactly while no key has been pressed since it started', () => {
    assertProperty([state], (s) => program.output(s).isKept === (s.date._tag === 'Kept'))
  })

  test('the arbitraries of each conclusion conclude it', () => {
    assertProperty([concludingOn], (s) => program.output(s).conclusion._tag === 'On')
    assertProperty([undecided], (s) => program.output(s).conclusion._tag === 'Undecided')
    assertProperty([concludingNever], (s) => program.output(s).conclusion._tag === 'Never')
  })
})

test('listens to the date order and the delay of a long press in every state', () => {
  assertProperty([state], (s) => Equal.equals(program.subscriptions(s), ['date-order', 'long-press']))
})

describe('the date order', () => {
  test('is heard as the setting reports it', async () => {
    const heard = await Effect.runPromise(
      Effect.gen(function*() {
        const sent: Array<Message> = []
        yield* Effect.forkChild(
          Channel.runForEach(program.listen('date-order'), (msg) => Effect.sync(() => sent.push(msg))),
        )
        yield* Effect.yieldNow
        return sent
      }).pipe(
        Effect.provideService(DateOrderStore, {
          changes: fromStream(Stream.fromIterable<DateOrder.DateOrder>(['DMY', 'YMD'])),
          set: () => Effect.void,
        }),
        Effect.provideService(LongPress, { delays: Channel.never }),
      ),
    )
    expect(heard).toEqual([Msg.OrderChanged({ order: 'DMY' }), Msg.OrderChanged({ order: 'YMD' })])
  })

  test('is kept by KeepOrder, which tells whether it could be', async () => {
    const kept: Array<DateOrder.DateOrder> = []
    const keep = (set: (order: DateOrder.DateOrder) => Effect.Effect<void, DateOrderWriteError>) =>
      Effect.runPromise(
        program.runCommand(Cmd.KeepOrder({ order: 'MDY' })).pipe(
          Effect.provideService(DateOrderStore, { changes: Channel.never, set }),
          Effect.provideService(References.MinimumLogLevel, 'None'),
        ),
      )
    expect(await keep((order) => Effect.sync(() => kept.push(order)))).toEqual(
      Opt.some(Msg.OrderKept({ succeeded: true })),
    )
    expect(kept).toEqual(['MDY'])
    expect(await keep(() => Effect.fail(new DateOrderWriteError({ cause: 'full' })))).toEqual(
      Opt.some(Msg.OrderKept({ succeeded: false })),
    )
  })
})

// Guards against the properties above passing only on a few cases.
test('the arbitrary states cover every case', () => {
  const states = fc.sample(state, 2_000)
  const models = states.map(makeModel)
  const choices = models.flatMap((model) => model.result._tag === 'Choosing' ? model.result.choices : [])
  const typings = new Set(models.map((model) => model.typing._tag))
  const results = new Set(models.map((model) => model.result._tag))
  expect(states.some((s) => Opt.isNone(s.maybeStored))).toBe(true)
  expect(states.some((s) => Opt.isSome(storedDate(s)))).toBe(true)
  expect(states.some((s) => Opt.isSome(s.maybeStored) && Opt.isNone(storedDate(s)))).toBe(true)
  expect(states.some((s) => Opt.isNone(s.maybeOrder))).toBe(true)
  expect(states.some((s) => Opt.isNone(s.page.maybeToday))).toBe(true)
  expect(states.some((s) => s.page.input === 'Held' && Opt.isSome(s.maybeOrder))).toBe(true)
  expect(states.some((s) => s.page.input === 'Locked')).toBe(true)
  expect(states.some((s) => takesInput(s))).toBe(true)
  expect(states.some((s) => s.date._tag === 'Kept' && Opt.isSome(storedDate(s)) && takesInput(s))).toBe(true)
  expect(states.some((s) => s.date._tag === 'Typed' && Opt.isSome(s.maybeStored))).toBe(true)
  expect(states.some((s) => s.date._tag === 'Typed' && Opt.isNone(s.maybeStored))).toBe(true)
  expect([...typings].sort()).toEqual(['Blank', 'Digits', 'Hint', 'TypeToChange'])
  expect([...results].sort()).toEqual(['Blank', 'Choosing', 'NamingNothing', 'NoExpiration', 'Placeholder', 'Stored'])
  const pieces = choices.flatMap(({ parts }) => parts)
  // Every piece typed: a day, a month and a year typed whole.
  expect(
    choices.some(({ parts }) =>
      parts.every((part) => part._tag === 'Month' ? part.tone === 'Typed' : part.typed !== '' && part.added === '')
    ),
  ).toBe(true)
  // A day not typed, typed whole and begun; a month typed and added; a year not typed, typed whole and begun.
  expect(pieces.some((part) => part._tag === 'Day' && part.typed === '')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Day' && part.typed !== '' && part.added === '')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Day' && part.typed !== '' && part.added !== '')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Month' && part.tone === 'Typed')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Month' && part.tone === 'Added')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Year' && part.typed === '')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Year' && part.typed !== '' && part.added === '')).toBe(true)
  expect(pieces.some((part) => part._tag === 'Year' && part.typed !== '' && part.added !== '')).toBe(true)
  expect(models.some((model) => model.result._tag === 'Choosing' && model.result.order !== 'DMY')).toBe(true)
  expect(choices.some((choice) => choice.choice._tag === 'Chosen')).toBe(true)
  expect(
    models.some((model) =>
      model.result._tag === 'Choosing' && model.result.choices.length === 2
      && model.result.choices.some((choice) => choice.choice._tag === 'Chosen')
    ),
  ).toBe(true)
  expect(choices.some((choice) => choice.choice._tag === 'Offered' && choice.choice.choose._tag === 'Takes'))
    .toBe(true)
  expect(choices.some((choice) => choice.choice._tag === 'Offered' && choice.choice.choose._tag === 'Held'))
    .toBe(true)
  expect(states.some((s) => program.output(s).conclusion._tag === 'On')).toBe(true)
  expect(states.some((s) => program.output(s).conclusion._tag === 'Never')).toBe(true)
  expect(states.some((s) => program.output(s).conclusion._tag === 'Undecided')).toBe(true)
})

describe('the model', () => {
  // A function in a model, made anew by each `makeModel`, would tell the two apart.
  test('is data: equal states, built apart, have equal models', () => {
    fc.assert(fc.property(fc.integer(), (seed) => {
      const [one] = fc.sample(state, { seed, numRuns: 1 })
      const [other] = fc.sample(state, { seed, numRuns: 1 })
      if (one === undefined || other === undefined) throw new Error('Nothing sampled')
      expect(one).not.toBe(other)
      expect(Equal.equals(makeModel(one), makeModel(other))).toBe(true)
    }))
  })

  test('shows the order unknown until it is, then the order in use and the next, held unless the date takes input', () => {
    assertProperty([state], (s) =>
      Equal.equals(
        makeModel(s).order,
        Opt.match(s.maybeOrder, {
          onNone: () => ({ _tag: 'Unknown' }),
          onSome: (current) => {
            const next = Msg.OrderPicked({ order: DateOrder.next(current) })
            return { _tag: 'Known', order: current, next: controlOf(s, Opt.some(next)) }
          },
        }),
      ))
  })

  // Its digits would read two ways, and the order may not be known yet.
  test('shows the untouched stored date spelled out, or that there is none, and that a new date changes it, whatever the order', () => {
    assertProperty([state], (s) => {
      fc.pre(isKept(s))
      const model = makeModel(s)
      return Equal.equals(
        model.result,
        Opt.match(storedDate(s), {
          onNone: () => ({ _tag: 'NoExpiration' }),
          onSome: (date) => ({ _tag: 'Stored', date }),
        }),
      ) && model.typing._tag === 'TypeToChange'
    })
  })

  test('shows nothing until the order is known, but the untouched stored date', () => {
    assertProperty([state], (s) => {
      fc.pre(Opt.isNone(s.maybeOrder) && !isKept(s))
      const model = makeModel(s)
      return model.typing._tag === 'Blank' && model.result._tag === 'Blank'
    })
  })

  test('shows the digits as typed, and how to type a date before the first', () => {
    assertProperty([state], (s) => {
      fc.pre(Opt.isSome(s.maybeOrder) && !isKept(s))
      const typed = entryShown(s).digits
      return Equal.equals(
        makeModel(s).typing,
        typed === '' ? { _tag: 'Hint', order: Opt.getOrThrow(s.maybeOrder) } : { _tag: 'Digits', digits: typed },
      )
    })
  })

  // The days can be picked only while the date takes input. No digits are no expiration: a product is added, or
  // saved, never expiring.
  test('shows the days the digits name, the one named chosen; with none, no expiration; the placeholders while they name none yet, or that no more digits can name one', () => {
    assertProperty([state], (s) => {
      fc.pre(!isKept(s) && Opt.isSome(s.maybeOrder))
      const offered = offeredDates(s)
      const { result } = makeModel(s)
      return offered.length === 0
        ? Equal.equals(
          result,
          entryShown(s).digits === ''
            ? { _tag: 'NoExpiration' }
            : canCompleteDate(s)
            ? { _tag: 'Placeholder', order: Opt.getOrThrow(s.maybeOrder) }
            : { _tag: 'NamingNothing' },
        )
        : result._tag === 'Choosing' && Equal.equals(
          result.choices.map(({ date, choice }) => ({ date, choice })),
          offered.map((date) => ({
            date,
            choice: Opt.contains(namedDate(s), date)
              ? { _tag: 'Chosen' }
              : { _tag: 'Offered', choose: controlOf(s, Opt.some(Msg.DateChosen({ date }))) },
          })),
        )
    })
  })

  // A part begun keeps what was typed, the rest inferred. A month's name tells nothing of which of its digits were.
  test('spells each day offered in the order: its day as typed then added, or its number; its month typed only when typed whole; its year in four digits, the century added', () => {
    assertProperty([state], (s) => {
      const { result } = makeModel(s)
      fc.pre(result._tag === 'Choosing')
      const order = Opt.getOrThrow(s.maybeOrder)
      const readings = DigitDateEntry.readingsOf(offeredOf(s))
      return result.order === order && result.choices.length === readings.length
        && result.choices.every(({ date, parts }, at) => {
          const values = Day.toParts(date)
          const reading = readings[at]
          return reading !== undefined && reading.date === date && parts.length === 3
            && parts.every((part, index) => {
              const field = DateOrder.fieldsIn[order][index]
              const { typed, length } = field === undefined ? { typed: '', length: 0 } : reading.parts[field]
              const isWhole = typed !== '' && typed.length === length
              return Match.valueTags(part, {
                Day: (day) =>
                  field === 'day' && day.typed === typed && Number(day.typed + day.added) === values.day
                  && (typed === ''
                    ? day.added === String(values.day)
                    : isWhole
                    ? day.added === ''
                    : (day.typed + day.added).length === length),
                Month: ({ tone }) => field === 'month' && tone === (isWhole ? 'Typed' : 'Added'),
                Year: (year) =>
                  field === 'year' && year.typed === typed && year.century.length === 2
                  && year.century + year.typed + year.added === String(values.year).padStart(4, '0'),
              })
            })
        })
    })
  })

  test('holds no keys while the date is locked; otherwise each key on exactly where its rule applies, once the order is known, and held unless the date takes input', () => {
    assertProperty([state, digit], (s, typed) => {
      const { maybeKeys } = makeModel(s)
      if (s.page.input === 'Locked') return Opt.isNone(maybeKeys)
      const entry = entryShown(s)
      const where = <A>(maybe: Opt.Option<A>, msg: Message) => controlOf(s, Opt.map(maybe, () => msg))
      // The untouched stored date is removed whole.
      const removing = (key: (entry: DigitDateEntry.Entry) => Opt.Option<DigitDateEntry.Entry>) =>
        Opt.isSome(keptDate(s)) ? Opt.some(DigitDateEntry.empty) : key(entry)
      return Opt.exists(maybeKeys, (keys) =>
        Equal.equals(
          keys.typeDigit[typed],
          where(
            Opt.filter(DigitDateEntry.typeDigit(typed)(entry), ({ digits }) => leadsToADay(s, digits)),
            Msg.DigitTyped({ digit: typed }),
          ),
        )
        && Equal.equals(keys.eraseDigit, where(removing(DigitDateEntry.eraseDigit), Msg.DigitErased()))
        && Equal.equals(keys.clearDate, where(removing(DigitDateEntry.clear), Msg.DateCleared())))
    })
  })

  test('holds the backspace as long as the system says before it clears, once it has said', () => {
    assertProperty([state], (s) =>
      Opt.match(makeModel(s).maybeKeys, {
        onNone: () => true,
        onSome: ({ maybeHoldDelay }) => Equal.equals(maybeHoldDelay, s.maybeLongPressDelay),
      }))
  })

  test('draws nothing to press while the date is held or locked', () => {
    assertProperty([notTold], (s) => messagesSentBy<Model, Message>(view, makeModel(s)).length === 0)
  })

  describe('on a product', () => {
    const creationDate = DateTime.makeZonedUnsafe('2026-10-20T10:00:00Z', { timeZone: 'Europe/Rome' })
    const now = DateTime.makeZonedUnsafe('2026-10-28T12:00:00Z', { timeZone: 'Europe/Rome' })
    const day = Schema.decodeSync(Day.Schema)
    const milk = Opt.getOrThrow(
      Product.make({
        name: 'Milk',
        creationDate,
        maybeExpirationDate: Opt.some(day('2026-11-05')),
        maybeCategory: Opt.none(),
      }),
    )
    const opened: State = {
      maybeStored: Opt.some(milk),
      page: { maybeToday: Opt.some(todayOf(now)), input: 'Taken' },
      maybeOrder: Opt.some('DMY'),
      date: { _tag: 'Kept' },
      maybeLongPressDelay: Opt.none(),
    }
    const typed = (digits: string, from: State = opened): State =>
      withEntry(from, { digits, maybeChosenDate: Opt.none() })
    const toBe: State = { ...opened, maybeStored: Opt.none() }
    const strip = (s: State) => makeModel(s).result
    const choice = (date: Day.Day, parts: ReadonlyArray<DatePart>, isChosen = true): DateChoice => ({
      date,
      parts,
      choice: isChosen
        ? { _tag: 'Chosen' }
        : { _tag: 'Offered', choose: { _tag: 'Takes', message: Msg.DateChosen({ date }) } },
    })

    // A day typed with its year may be past: a typo corrected, or a product bought past its date.
    test('offers a stored product a day between the creation day and today, and never a day before the creation day', () => {
      expect(strip(typed('221026'))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [choice(day('2026-10-22'), [dayPart('22', ''), monthPart('Typed'), yearPart('20', '26', '')])],
      })
      expect(strip(typed('201026'))._tag).toBe('Choosing')
      expect(strip(typed('191026'))).toEqual({ _tag: 'NamingNothing' })
    })

    test('offers a product to be today and the days after, and never a day before today', () => {
      expect(strip(typed('281026', toBe))._tag).toBe('Choosing')
      expect(strip(typed('271026', toBe))).toEqual({ _tag: 'NamingNothing' })
      expect(program.output(typed('281026', toBe)).conclusion).toEqual(Out.On({ day: day('2026-10-28') }))
    })

    // Typing a date with its year, the fifth digit names no day: a year of one digit. The sixth may name one past.
    test('shows the nearest day ahead while more digits can name one, chosen, and that the digits name none once none can', () => {
      expect(strip(typed('06112'))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [choice(day('2026-11-06'), [dayPart('06', ''), monthPart('Typed'), yearPart('20', '2', '6')])],
      })
      expect(program.output(typed('06112')).conclusion).toEqual(Out.On({ day: day('2026-11-06') }))
      expect(strip(typed('061120'))).toEqual({ _tag: 'NamingNothing' })
      expect(strip(typed('06111'))).toEqual({ _tag: 'NamingNothing' })
      expect(strip(typed('00'))).toEqual({ _tag: 'NamingNothing' })
    })

    // Today is 28 October 2026: `11` names November 11, or January 1; `0511`, year first, May 11 alone.
    test('shows, when the digits name two either way, the nearest chosen and the other to pick, and the one day they name chosen, spelled out, their parts typed apart', () => {
      expect(strip(typed('11'))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [
          choice(day('2026-11-11'), [dayPart('11', ''), monthPart('Added'), yearPart('20', '', '26')]),
          choice(day('2027-01-01'), [dayPart('1', ''), monthPart('Typed'), yearPart('20', '', '27')], false),
        ],
      })
      expect(strip({ ...typed('0511'), maybeOrder: Opt.some('YMD') })).toEqual({
        _tag: 'Choosing',
        order: 'YMD',
        choices: [choice(day('2027-05-11'), [yearPart('20', '', '27'), monthPart('Typed'), dayPart('11', '')])],
      })
    })

    // `1` names November 1, and begins November 10 to 19; `10` names November 10, and begins January 1 (`1/0▒`);
    // `121` names January 12, and begins November 12.
    test('shows the day the digits name chosen, then the nearest other day more digits would name, to pick', () => {
      expect(strip(typed('1'))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [
          choice(day('2026-11-01'), [dayPart('1', ''), monthPart('Added'), yearPart('20', '', '26')]),
          choice(day('2026-11-10'), [dayPart('1', '0'), monthPart('Added'), yearPart('20', '', '26')], false),
        ],
      })
      expect(strip(typed('10'))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [
          choice(day('2026-11-10'), [dayPart('10', ''), monthPart('Added'), yearPart('20', '', '26')]),
          choice(day('2027-01-01'), [dayPart('1', ''), monthPart('Added'), yearPart('20', '', '27')], false),
        ],
      })
      expect(strip(typed('121'))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [
          choice(day('2027-01-12'), [dayPart('12', ''), monthPart('Typed'), yearPart('20', '', '27')]),
          choice(day('2026-11-12'), [dayPart('12', ''), monthPart('Added'), yearPart('20', '', '26')], false),
        ],
      })
      expect(strip({ ...typed('012'), maybeOrder: Opt.some('MDY') })).toEqual({
        _tag: 'Choosing',
        order: 'MDY',
        choices: [
          choice(day('2027-01-02'), [monthPart('Typed'), dayPart('2', ''), yearPart('20', '', '27')]),
          choice(day('2027-01-20'), [monthPart('Typed'), dayPart('2', '0'), yearPart('20', '', '27')], false),
        ],
      })
      expect(strip({ ...typed('27011'), maybeOrder: Opt.some('YMD') })).toEqual({
        _tag: 'Choosing',
        order: 'YMD',
        choices: [
          choice(day('2027-01-01'), [yearPart('20', '27', ''), monthPart('Typed'), dayPart('1', '')]),
          choice(day('2027-01-10'), [yearPart('20', '27', ''), monthPart('Typed'), dayPart('1', '0')], false),
        ],
      })
    })

    // Month first, `1` alone is January, and begins October to December: this month, from today, the 28th.
    test('shows a month typed alone, month first, on its nearest day, the day not typed as its number', () => {
      expect(strip({ ...typed('1'), maybeOrder: Opt.some('MDY') })).toEqual({
        _tag: 'Choosing',
        order: 'MDY',
        choices: [
          choice(day('2027-01-01'), [monthPart('Typed'), dayPart('', '1'), yearPart('20', '', '27')]),
          choice(day('2026-10-28'), [monthPart('Added'), dayPart('', '28'), yearPart('20', '', '26')], false),
        ],
      })
      expect(strip({ ...typed('12'), maybeOrder: Opt.some('MDY') })).toEqual({
        _tag: 'Choosing',
        order: 'MDY',
        choices: [
          choice(day('2026-12-01'), [monthPart('Typed'), dayPart('', '1'), yearPart('20', '', '26')]),
          choice(day('2027-01-02'), [monthPart('Typed'), dayPart('2', ''), yearPart('20', '', '27')], false),
        ],
      })
    })

    test('concludes on the day the digits name until the day begun is picked, then on it', () => {
      expect(program.output(typed('1')).conclusion).toEqual(Out.On({ day: day('2026-11-01') }))
      const picked = step(Msg.DateChosen({ date: day('2026-11-10') }), typed('1')).after
      expect(program.output(picked).conclusion).toEqual(Out.On({ day: day('2026-11-10') }))
      expect(makeModel(picked).result).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [
          choice(day('2026-11-01'), [dayPart('1', ''), monthPart('Added'), yearPart('20', '', '26')], false),
          choice(day('2026-11-10'), [dayPart('1', '0'), monthPart('Added'), yearPart('20', '', '26')]),
        ],
      })
    })

    // A year of two digits is read from 50 years before today's to 49 after: in 2099, `01` is 2101.
    test('at the turn of a century, takes the digits of a year of the next one, and not those of a year past', () => {
      const late: State = {
        ...toBe,
        page: {
          ...toBe.page,
          maybeToday: Opt.some(
            todayOf(DateTime.makeZonedUnsafe('2099-12-03T12:00:00Z', { timeZone: 'Europe/Rome' })),
          ),
        },
      }
      expect(strip(typed('010201', late))).toEqual({
        _tag: 'Choosing',
        order: 'DMY',
        choices: [choice(day('2101-02-01'), [dayPart('01', ''), monthPart('Typed'), yearPart('21', '01', '')])],
      })
      expect(rejects(Msg.DigitTyped({ digit: '0' }), typed('0102', late))).toBe(false)
      expect(rejects(Msg.DigitTyped({ digit: '9' }), typed('0102', late))).toBe(true)
    })

    test('spells the untouched stored date out in any order, that a new date changes it, and no expiration with no digits', () => {
      const shown = (s: State) => makeModel(s)
      expect(shown(opened).result).toEqual({ _tag: 'Stored', date: day('2026-11-05') })
      expect(shown({ ...opened, maybeOrder: Opt.some('MDY') }).result).toEqual({
        _tag: 'Stored',
        date: day('2026-11-05'),
      })
      expect(shown(opened).typing).toEqual({ _tag: 'TypeToChange' })
      expect(shown(typed('')).result).toEqual({ _tag: 'NoExpiration' })
      expect(shown(typed('', toBe)).result).toEqual({ _tag: 'NoExpiration' })
      expect(shown(typed('051')).typing).toEqual({ _tag: 'Digits', digits: '051' })
    })

    test('another order clears the digits typed, and keeps the untouched stored date', () => {
      const picked = (s: State) => step(Msg.OrderPicked({ order: 'MDY' }), s).after
      expect(makeModel(picked(typed('0511'))).typing).toEqual({ _tag: 'Hint', order: 'MDY' })
      expect(program.output(picked(opened)).conclusion).toEqual(Out.On({ day: day('2026-11-05') }))
    })

    test('concludes on the stored date while untouched, whatever the order, and never once its digits are cleared', () => {
      expect(program.output(opened).conclusion).toEqual(Out.On({ day: day('2026-11-05') }))
      expect(program.output({ ...opened, maybeOrder: Opt.none() }).conclusion).toEqual(
        Out.On({ day: day('2026-11-05') }),
      )
      expect(program.output(typed('')).conclusion).toEqual(Out.Never())
      expect(program.output(typed('0611')).conclusion).toEqual(Out.On({ day: day('2026-11-06') }))
      expect(program.output(typed('061120')).conclusion).toEqual(Out.Undecided())
    })
  })
})
