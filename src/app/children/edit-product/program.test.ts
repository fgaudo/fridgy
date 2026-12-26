import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { applyAll, dispatchViolations, stateOf } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as Schema from 'effect/Schema'
import * as fc from 'fast-check'
import * as Expiration from '#app/programs/expiration/program.ts'
import type * as SnackbarProgram from '#app/programs/snackbar/program.ts'
import { nthId } from '#domain/product.test_arbitrary.ts'
import * as Product from '#domain/product.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import { arbitrary as anyDay } from '#libs/dates/day.test_arbitrary.ts'
import * as Day from '#libs/dates/day.ts'
import type { Digit } from '#libs/dates/digit-date-entry.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { held, off, takes, takesOrOff } from '#libs/tea-react/control.ts'
import { messagesSentBy } from '#libs/tea-react/view.test_support.ts'
import { zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import { assertProperty, type Candidates, outcomesOf } from '#libs/testing/update.test_support.ts'
import { editing, gone, loading, message, outcome, saving, state, type Whole } from './program.test_arbitrary.ts'
import {
  type Command,
  type Edited,
  type Event,
  type Failure,
  type Fields,
  type Message,
  program,
  type ViewModel,
} from './program.ts'
import { view } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const Cmd = Data.taggedEnum<Command>()
const Ev = Data.taggedEnum<Event>()
const DateMsg = Data.taggedEnum<Expiration.Message>()

const { outcome: outcomeOf, rejects, step } = outcomesOf(program.update)

const { makeViewModel } = program

const digits: ReadonlyArray<Digit> = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

/** A message of the date, as the page receives it. */
const toDate = (message: Expiration.Message) => ({ _tag: 'Expiration', message } as const)

/** A message of the snackbar, as the page receives it. */
const toSnackbar = (message: SnackbarProgram.Message): Message => ({ _tag: 'Snackbar', message })

/** The fields and the time they are edited at, in every state but `Loading`. */
const editedOf = (s: Whole): Opt.Option<Edited> =>
  s.own.form._tag === 'Loading' ? Opt.none() : Opt.some({ now: s.own.form.now, fields: s.own.form.fields })

const dateOf = (s: Whole) => Opt.getOrThrow(s.children.Expiration).state

const snackbarOf = (s: Whole) => Opt.getOrThrow(s.children.Snackbar).state

/** What the date reads of the page in a state: today, and that it is locked unless the form is edited. */
const readOf = (s: Whole): Expiration.Input => ({
  maybeToday: Opt.map(editedOf(s), ({ now }) => Expiration.todayOf(now)),
  lock: s.own.form._tag === 'Editing' ? 'Open' : 'Locked',
})

/** What the date concludes, as the page reads it. */
const concluded = (s: Whole) => Expiration.program.output(dateOf(s), readOf(s)).conclusion

/**
 * The product "Save" writes: the one made from the name and what the date concludes, when it differs from the
 * stored one by its name or its day.
 */
const savedProduct = (s: Whole, { fields, now }: Edited): Opt.Option<Product.Product> => {
  const output = concluded(s)
  return output._tag === 'Undecided' ? Opt.none() : Opt.filter(
    Product.edit(
      s.own.original,
      { name: fields.name, maybeExpirationDate: output._tag === 'On' ? Opt.some(output.day) : Opt.none() },
      now.zone,
    ),
    (product) =>
      product.name !== s.own.original.name
      || !Equal.equals(product.maybeExpirationDate, s.own.original.maybeExpirationDate),
  )
}

/** "Save", as a frame drawn in that state sends it when it shows `product`. */
const saveShowing = ({ maybeExpirationDate }: Product.Product) => Msg.SaveStarted({ maybeExpirationDate })

/** Whether the page draws its date, once it draws the fields, as the date is when it reads `input`. */
const drawsDate = (s: Whole, input: Expiration.Input) => {
  const viewModel = makeViewModel(s)
  return viewModel._tag === 'Loading'
    || Equal.equals(viewModel.expiration, Expiration.program.makeViewModel(dateOf(s), input))
}

/** Whether the fields differ from the page as it opened: the name as typed, or the date once a key was pressed. */
const isChanged = (s: Whole, fields: Fields) => fields.name !== s.own.original.name || dateOf(s).date._tag !== 'Kept'

/** The whole state with the page's own state changed, its children as they were. */
const withOwn = (s: Whole, own: Whole['own']): Whole => ({ ...s, own })

/** A completion while nothing is being saved. */
const cannotArrive = (msg: Message, before: Whole) => msg._tag === 'Saved' && before.own.form._tag !== 'Saving'

const withFields = fc.oneof(editing, saving, gone)

const shown = withFields.filter((s) => makeViewModel(s)._tag !== 'Loading')

describe('EditProduct update', () => {
  test('is total and deterministic, but for a message that cannot arrive', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      return Equal.equals(outcomeOf(msg, before), outcomeOf(msg, before))
    })
  })

  // The root keeps each visit of the page as an instance: an answer for a visit that is over reaches no later one.
  test('a completion while nothing is being saved is a defect', () => {
    assertProperty([state, outcome], (before, outcome) => {
      fc.pre(before.own.form._tag !== 'Saving')
      expect(() => program.update(Msg.Saved({ outcome }))(before)).toThrow(Tea.InvariantDefect)
      return true
    })
  })

  // The digit keys and the backspace are meant to repeat; the order's key asks for the same order again; a second
  // press of the close button is ignored by the parent, once the page is gone. Until the date's order is known no field
  // is drawn. The field sends a name other than the one shown, so that the message does something.
  test('the view sends what update accepts, all of it, and acts once when sent twice', () => {
    fc.assert(fc.property(state, fc.string({ minLength: 1 }), anyDay, (before, more, date) => {
      const viewModel = makeViewModel(before)
      const text = `${Opt.match(editedOf(before), { onNone: () => '', onSome: ({ fields }) => fields.name })}${more}`
      const shownDays = viewModel._tag !== 'Loading' && viewModel.expiration.result._tag === 'Choosing'
        ? viewModel.expiration.result.choices.map((choice) => choice.date)
        : []
      // The order's key asks for the next order, and no other.
      const next = viewModel._tag !== 'Loading' && viewModel.expiration.order._tag === 'Known'
        ? [DateOrder.next(viewModel.expiration.order.order)]
        : []
      const candidates = {
        NameTyped: [Msg.NameTyped({ value: text })],
        NameCleared: [Msg.NameCleared()],
        FieldsReset: [Msg.FieldsReset()],
        // The expiration shown, and any other: the stored one is shown spelled out, with no choice.
        SaveStarted: [
          Opt.none<Day.Day>(),
          before.own.original.maybeExpirationDate,
          ...[date, ...shownDays].map(Opt.some),
        ].map((maybeExpirationDate) => Msg.SaveStarted({ maybeExpirationDate })),
        Closed: [Msg.Closed()],
        Expiration: [
          ...digits.map((digit) => DateMsg.DigitTyped({ digit })),
          DateMsg.DigitErased(),
          DateMsg.DateCleared(),
          ...[date, ...shownDays].map((day) => DateMsg.DateChosen({ date: day })),
          ...next.map((order) => DateMsg.OrderPicked({ order })),
        ].map(toDate),
        // No control sends these.
        TimeChanged: [],
        Saved: [],
        Snackbar: [],
      } satisfies Candidates<Message>
      expect(dispatchViolations(program.update, {
        state: before,
        held: messagesSentBy<ViewModel, Message>(view, viewModel, text),
        candidates: Object.values(candidates).flat(),
        repeatable: (msg) =>
          msg._tag === 'Closed'
          || (msg._tag === 'Expiration'
            && (msg.message._tag === 'DigitTyped' || msg.message._tag === 'DigitErased'
              || msg.message._tag === 'OrderPicked')),
        withheld: (msg, s) => makeViewModel(s)._tag === 'Loading' && msg._tag !== 'Closed' && msg._tag !== 'Expiration',
      })).toEqual([])
    }))
  })

  test('NameTyped keeps the name as typed, and is rejected while loading, while saving and once the product is gone', () => {
    assertProperty([state, fc.string()], (before, name) => {
      const form = before.own.form
      return form._tag === 'Editing'
        ? Equal.equals(step(Msg.NameTyped({ value: name }), before), {
          rejected: false,
          after: withOwn(before, { ...before.own, form: { ...form, fields: { ...form.fields, name } } }),
          commands: [],
          events: [],
        })
        : rejects(Msg.NameTyped({ value: name }), before)
    })
  })

  test('NameCleared empties the name, and is rejected with no name or off the form', () => {
    assertProperty([state], (before) => {
      const form = before.own.form
      return form._tag === 'Editing' && form.fields.name !== ''
        ? Equal.equals(step(Msg.NameCleared(), before), {
          rejected: false,
          after: withOwn(before, {
            ...before.own,
            form: { ...form, fields: { ...form.fields, name: '' } },
          }),
          commands: [],
          events: [],
        })
        : rejects(Msg.NameCleared(), before)
    })
  })

  test('FieldsReset gives back the stored name and the stored date untouched, once the fields differ from the page as it opened, and is rejected otherwise', () => {
    assertProperty([state], (before) => {
      const form = before.own.form
      if (form._tag !== 'Editing' || !isChanged(before, form.fields)) return rejects(Msg.FieldsReset(), before)
      const { state: after, commands, events } = applyAll(program.update, [Msg.FieldsReset()], before)
      return Equal.equals(
        after.own,
        { ...before.own, form: { ...form, fields: { ...form.fields, name: before.own.original.name } } },
      )
        && Equal.equals(
          dateOf(after),
          Expiration.program.external({ _tag: 'Restarted' }, readOf(before))(dateOf(before)).state,
        )
        && commands.length === 0
        && events.length === 0
    })
  })

  test('SaveStarted saves the product made from the name and what the date concludes, its category kept, once it differs from the stored one, and is rejected otherwise', () => {
    assertProperty([state, maybe(anyDay)], (before, maybeExpirationDate) => {
      const form = before.own.form
      const maybeProduct = Opt.flatMap(editedOf(before), (edited) => savedProduct(before, edited))
      if (form._tag !== 'Editing') {
        return rejects(Msg.SaveStarted({ maybeExpirationDate }), before)
          && Opt.match(maybeProduct, {
            onNone: () => true,
            onSome: (product) => rejects(saveShowing(product), before),
          })
      }
      return Opt.match(maybeProduct, {
        onNone: () => rejects(Msg.SaveStarted({ maybeExpirationDate }), before),
        onSome: (product) => {
          const { state: after, commands, events } = applyAll(program.update, [saveShowing(product)], before)
          return Equal.equals(after.own, {
            ...before.own,
            form: { _tag: 'Saving', now: form.now, fields: form.fields },
          })
            && Equal.equals(commands, [Cmd.Save({ id: before.own.id, product })])
            && events.length === 0
            && DateTime.Equivalence(product.creationDate, before.own.original.creationDate)
            && Equal.equals(product.maybeCategory, before.own.original.maybeCategory)
        },
      })
    })
  })

  // A key, or midnight, may change the day between the frame tapped and the tap.
  test('SaveStarted is rejected when the product expires on another day than the one shown, or never', () => {
    assertProperty([editing, maybe(anyDay)], (before, maybeExpirationDate) => {
      const maybeProduct = Opt.flatMap(editedOf(before), (edited) => savedProduct(before, edited))
      fc.pre(Opt.exists(maybeProduct, (product) => !Equal.equals(product.maybeExpirationDate, maybeExpirationDate)))
      return rejects(Msg.SaveStarted({ maybeExpirationDate }), before)
    })
  })

  test('Closed asks the parent to leave the page, the changes discarded, and is rejected while saving', () => {
    assertProperty([state], (before) =>
      before.own.form._tag === 'Saving'
        ? rejects(Msg.Closed(), before)
        : Equal.equals(step(Msg.Closed(), before), {
          rejected: false,
          after: before,
          commands: [],
          events: [Ev.LeaveRequested()],
        }))
  })

  test('the back button, which the root tells, asks the parent to leave the page, and is held while saving', () => {
    assertProperty([state], (before) => {
      const { state: after, commands, events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      return after === before && commands.length === 0
        && Equal.equals(events, before.own.form._tag === 'Saving' ? [] : [Ev.LeaveRequested()])
    })
  })

  // Android's back gesture previews leaving the page while the output says a press leaves it.
  test('the back button asks to leave the page exactly while the output says that it leaves', () => {
    assertProperty([state], (before) => {
      const { events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      return program.output(before).backLeaves === Equal.equals(events, [Ev.LeaveRequested()])
    })
  })

  describe('the time', () => {
    test('ends the loading with the stored name in the fields, and the date, as it was, reads today and takes input', () => {
      assertProperty([loading, zoned], (before, now) => {
        const { state: after } = applyAll(program.update, [Msg.TimeChanged({ now })], before)
        return Equal.equals(after.own, {
          ...before.own,
          form: { _tag: 'Editing', now, fields: { name: before.own.original.name } },
        })
          && Equal.equals(dateOf(after), dateOf(before))
          && drawsDate(after, { maybeToday: Opt.some(Expiration.todayOf(now)), lock: 'Open' })
      })
    })

    test('is kept by the fields, and its day and zone read by the date', () => {
      assertProperty([withFields, zoned], (before, now) => {
        const { state: after } = applyAll(program.update, [Msg.TimeChanged({ now })], before)
        return Equal.equals(Opt.map(editedOf(after), (edited) => edited.now), Opt.some(now))
          && drawsDate(after, { ...readOf(before), maybeToday: Opt.some(Expiration.todayOf(now)) })
      })
    })
  })

  test('Saved leaves the page once saved, gives the fields back with a snackbar on a failure, and keeps them without input, saying so, once the product is gone, each with a vibration', () => {
    assertProperty([saving, outcome], (before, outcome) => {
      const edited = Opt.getOrThrow(editedOf(before))
      const { state: after, commands, events } = applyAll(program.update, [Msg.Saved({ outcome })], before)
      const toldSnackbar = (failure: Failure) => {
        const { told } = snackbarOf(before)
        return Equal.equals(
          Opt.map(snackbarOf(after).maybeStanding, ({ id, notice }) => ({ id, notice })),
          Opt.some({ id: told, notice: failure }),
        )
          && commands[0] !== undefined && Equal.equals(commands[0], Cmd.Vibrate({ feedback: 'Reject' }))
          && commands.length === 2 && commands[1]?._tag === 'Snackbar'
          && events.length === 0
      }
      switch (outcome._tag) {
        case 'Saved':
          return Equal.equals(after.own, { ...before.own, form: { _tag: 'Editing', ...edited } })
            && Equal.equals(snackbarOf(after), snackbarOf(before))
            && Equal.equals(commands, [Cmd.Vibrate({ feedback: 'Confirm' })])
            && Equal.equals(events, [Ev.LeaveRequested()])
        case 'Failed':
          return Equal.equals(after.own, { ...before.own, form: { _tag: 'Editing', ...edited } })
            && toldSnackbar('SaveFailed')
        case 'Gone':
          return Equal.equals(after.own, { ...before.own, form: { _tag: 'Gone', ...edited } })
            && toldSnackbar('ProductGone')
      }
    })
  })

  // The keyboard covers the keypad.
  test('a press the date takes puts the keyboard down', () => {
    assertProperty([state, anyDay], (before, date) =>
      [
        ...digits.map((digit) => toDate(DateMsg.DigitTyped({ digit }))),
        toDate(DateMsg.DigitErased()),
        toDate(DateMsg.DateCleared()),
        toDate(DateMsg.DateChosen({ date })),
      ].every((msg) => {
        const result = outcomeOf(msg, before)
        return result.rejected
          || Equal.equals(
            result.commands.filter((command) => command._tag === 'DismissKeyboard'),
            [Cmd.DismissKeyboard()],
          )
      }))
  })

  describe('an order not kept', () => {
    const notKept = toDate(DateMsg.OrderNotKept())

    test('is told by a snackbar, over the one standing, and a vibration, while the form is there', () => {
      assertProperty([fc.oneof(editing, saving)], (before) => {
        const { state: after, commands, events } = applyAll(program.update, [notKept], before)
        return Equal.equals(after.own, before.own)
          && Equal.equals(
            Opt.map(snackbarOf(after).maybeStanding, ({ id, notice }) => ({ id, notice })),
            Opt.some({ id: snackbarOf(before).told, notice: 'OrderNotKept' }),
          )
          && Equal.equals(commands[0], Cmd.Vibrate({ feedback: 'Reject' })) && commands[1]?._tag === 'Snackbar'
          && events.length === 0
      })
    })

    // The snackbar telling that the product is gone stands until the page goes.
    test('tells nothing once the product is gone', () => {
      assertProperty([gone], (before) =>
        Equal.equals(applyAll(program.update, [notKept], before), {
          state: before,
          commands: [],
          events: [],
        }))
    })
  })

  describe('a snackbar that has stood its time', () => {
    const expired = (s: Whole) => toSnackbar({ _tag: 'Expired', id: Opt.getOrThrow(snackbarOf(s).maybeStanding).id })

    test('asks to leave the page once the product is gone', () => {
      assertProperty([gone], (before) => {
        const { state: after, events } = applyAll(program.update, [expired(before)], before)
        return Equal.equals(after.own, before.own) && Opt.isNone(snackbarOf(after).maybeStanding)
          && Equal.equals(events, [Ev.LeaveRequested()])
      })
    })

    // An event keeps the timing of its cause: the page has nothing to add.
    test('leaves, and asks nothing, while the form is there', () => {
      assertProperty([fc.oneof(editing, saving)], (before) => {
        fc.pre(Opt.isSome(snackbarOf(before).maybeStanding))
        const { state: after, commands, events } = applyAll(program.update, [expired(before)], before)
        return Equal.equals(after.own, before.own) && Opt.isNone(snackbarOf(after).maybeStanding)
          && commands.length === 0 && events.length === 0
      })
    })
  })
})

// The root drops the page once it is left: it listens for as long as it is there. The back button is the root's.
test('the page listens to the clock in every state, its date to the setting of its order, and times its snackbar', () => {
  assertProperty([state], (s) => {
    const keys = program.subscriptions(s)
    const own = keys.filter((key) => typeof key === 'string')
    const ofDate = keys.filter((key) => typeof key !== 'string' && key._tag === 'Expiration')
    const ofSnackbar = keys.filter((key) => typeof key !== 'string' && key._tag === 'Snackbar')
    const timed = Opt.exists(snackbarOf(s).maybeStanding, ({ maybeUntil }) => Opt.isSome(maybeUntil))
    return Equal.equals(own, ['clock'])
      && ofDate.length === 1
      && ofSnackbar.length === (timed ? 1 : 0)
  })
})

// Guards against the properties above passing only on rejections.
test('the arbitrary states describe a product to save at times, and at times not, and before the order is known', () => {
  const viewModels = fc.sample(editing, 1_000).map(makeViewModel)
  expect(viewModels.some((viewModel) => viewModel._tag === 'Loading')).toBe(true)
  expect(viewModels.some((viewModel) => viewModel._tag === 'Form' && viewModel.save._tag === 'Takes')).toBe(true)
  expect(viewModels.some((viewModel) => viewModel._tag === 'Form' && viewModel.save._tag === 'Off')).toBe(true)
  expect(viewModels.some((viewModel) => viewModel._tag === 'Form' && viewModel.reset._tag === 'Takes')).toBe(true)
  expect(viewModels.some((viewModel) => viewModel._tag === 'Form' && viewModel.reset._tag === 'Off')).toBe(true)
  expect(viewModels.some((viewModel) => viewModel._tag === 'Form' && Opt.isSome(viewModel.snackbar))).toBe(true)
})

describe('the view model', () => {
  // A function in a view model, made anew by each `makeViewModel`, would tell the two apart.
  test('is data: equal states, built apart, have equal view models', () => {
    fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(makeViewModel(one), makeViewModel(other))).toBe(true)
    }))
  })

  // The stored date is drawn as digits in the order in use: the fields wait for it.
  test('draws the app bar alone while loading, and until the date\'s order is known', () => {
    assertProperty([state], (s) => {
      const isWaiting = s.own.form._tag === 'Loading' || Opt.isNone(dateOf(s).maybeOrder)
      return Equal.equals(makeViewModel(s), { _tag: 'Loading', close: Msg.Closed() })
        === isWaiting
    })
  })

  // The date takes no key from the moment the product is being saved: what it concludes is in the product.
  test('shows the name, the stored category, the snackbar, and the date as it reads today and whether the form is locked', () => {
    assertProperty([shown], (s) => {
      const viewModel = makeViewModel(s)
      const edited = Opt.getOrThrow(editedOf(s))
      return viewModel._tag !== 'Loading' && viewModel.name === edited.fields.name
        && Equal.equals(viewModel.maybeCategory, s.own.original.maybeCategory)
        && Equal.equals(viewModel.expiration, Expiration.program.makeViewModel(dateOf(s), readOf(s)))
        && Equal.equals(
          viewModel.snackbar,
          Opt.map(snackbarOf(s).maybeStanding, ({ id, notice, entrance }) => ({ id, notice, entrance })),
        )
    })
  })

  test('offers to close, to type the name, to clear it while there is one, to save exactly while the fields describe a product other than the stored one, and to reset exactly while they differ from the page as it opened', () => {
    assertProperty([shown.filter((s) => s.own.form._tag === 'Editing')], (s) => {
      const viewModel = makeViewModel(s)
      const edited = Opt.getOrThrow(editedOf(s))
      return viewModel._tag === 'Form'
        && Equal.equals(viewModel.close, takes(Msg.Closed()))
        && Equal.equals(viewModel.field, {
          _tag: 'Editable',
          typed: { _tag: 'NameTyped' },
          maybeClear: edited.fields.name !== '' ? Opt.some(takes(Msg.NameCleared())) : Opt.none(),
        })
        && Equal.equals(viewModel.save, takesOrOff(Opt.map(savedProduct(s, edited), saveShowing)))
        && !viewModel.isSaving
        && Equal.equals(viewModel.reset, isChanged(s, edited.fields) ? takes(Msg.FieldsReset()) : off)
    })
  })

  // "Save" keeps its look under the circular indicator, which tells that the product is being saved.
  test('offers nothing while saving, "Save" held and the rest off, and only to close once the product is gone', () => {
    assertProperty([shown.filter((s) => s.own.form._tag !== 'Editing')], (s) => {
      const viewModel = makeViewModel(s)
      const isSaving = s.own.form._tag === 'Saving'
      return viewModel._tag === 'Form'
        && Equal.equals(viewModel.close, isSaving ? off : takes(Msg.Closed()))
        && Equal.equals(viewModel.field, { _tag: 'Disabled' })
        && Equal.equals(viewModel.save, isSaving ? held : off)
        && viewModel.isSaving === isSaving
        && Equal.equals(viewModel.reset, off)
    })
  })

  describe('on a product', () => {
    const id = nthId(1)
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
    const everlasting = Opt.getOrThrow(
      Product.make({ name: 'Salt', creationDate, maybeExpirationDate: Opt.none(), maybeCategory: Opt.none() }),
    )
    /** The page on `original`, its name and its date as given, the date read in `DMY`. */
    const opened = (
      { original = milk, name = original.name, date = { _tag: 'Kept' } }: Readonly<{
        original?: Product.Product
        name?: string
        date?: Expiration.DateForm
      }>,
    ) =>
      stateOf(program, {
        id,
        original,
        form: { _tag: 'Editing', now, fields: { name } },
      }, {
        Expiration: {
          maybeStored: Opt.some(original),
          maybeOrder: Opt.some<DateOrder.DateOrder>('DMY'),
          date,
        },
      })
    const typed = (digits: string): Expiration.DateForm => ({
      _tag: 'Typed',
      entry: { digits, maybeChosenDate: Opt.none() },
    })
    const save = (s: Whole) => {
      const viewModel = makeViewModel(s)
      return viewModel._tag === 'Form' && viewModel.save._tag === 'Takes'
    }

    test('withholds "Save" on the product unchanged, on a blank name and on digits naming no day', () => {
      expect(save(opened({}))).toBe(false)
      expect(save(opened({ name: '  Milk ' }))).toBe(false)
      expect(save(opened({ date: typed('051126') }))).toBe(false)
      expect(save(opened({ name: '   ' }))).toBe(false)
      expect(save(opened({ date: typed('4040') }))).toBe(false)
      expect(save(opened({ original: everlasting, date: typed('') }))).toBe(false)
    })

    test('offers "Save" on each kind of change: the name, the day, the date removed or the date given', () => {
      expect(save(opened({ name: 'Oat milk' }))).toBe(true)
      expect(save(opened({ date: typed('061126') }))).toBe(true)
      expect(save(opened({ date: typed('') }))).toBe(true)
      expect(save(opened({ original: everlasting, date: typed('0612') }))).toBe(true)
    })

    // What "Save" ignores is still a change on the screen: the spacing typed, the digits shown for the stored day.
    test('offers "Reset" on any change, even one "Save" withholds, and not on the page as it opened', () => {
      const reset = (s: Whole) => {
        const viewModel = makeViewModel(s)
        return viewModel._tag === 'Form' && viewModel.reset._tag === 'Takes'
      }
      expect(reset(opened({}))).toBe(false)
      expect(reset(opened({ name: '  Milk ' }))).toBe(true)
      expect(reset(opened({ date: typed('051126') }))).toBe(true)
      expect(reset(opened({ date: typed('4040') }))).toBe(true)
      expect(reset(opened({ original: everlasting, date: typed('') }))).toBe(true)
    })

    test('"Reset" draws the page as it opened', () => {
      const { state: after } = applyAll(
        program.update,
        [Msg.FieldsReset()],
        opened({ name: 'Oat milk', date: typed('0611') }),
      )
      expect(Equal.equals(makeViewModel(after), makeViewModel(opened({})))).toBe(true)
    })

    test('saves the day the digits name, the creation date kept', () => {
      const { commands } = applyAll(
        program.update,
        [Msg.SaveStarted({ maybeExpirationDate: Opt.some(day('2026-11-06')) })],
        opened({ date: typed('061126') }),
      )
      expect(commands).toEqual([
        Cmd.Save({
          id,
          product: Opt.getOrThrow(
            Product.edit(milk, { name: 'Milk', maybeExpirationDate: Opt.some(day('2026-11-06')) }, now.zone),
          ),
        }),
      ])
    })
  })
})

// Guards against a variant that the arbitraries never make.
test('the arbitrary states cover every state, with a snackbar and without', () => {
  const states = fc.sample(state, 1_000)
  expect(states.some((s) => s.own.form._tag === 'Loading')).toBe(true)
  expect(states.some((s) => s.own.form._tag === 'Editing')).toBe(true)
  expect(states.some((s) => s.own.form._tag === 'Saving')).toBe(true)
  expect(states.some((s) => s.own.form._tag === 'Gone')).toBe(true)
  expect(states.some((s) => s.own.form._tag !== 'Gone' && Opt.isSome(snackbarOf(s).maybeStanding))).toBe(true)
  expect(states.some((s) => s.own.form._tag !== 'Loading' && Opt.isNone(snackbarOf(s).maybeStanding))).toBe(true)
})

test('the arbitrary messages cover every message of the page', () => {
  const tags = new Set(fc.sample(message, 1_000).map((msg) => msg._tag))
  expect([...tags].sort()).toEqual(
    [
      'Closed',
      'FieldsReset',
      'NameCleared',
      'NameTyped',
      'SaveStarted',
      'Saved',
      'TimeChanged',
    ],
  )
})
