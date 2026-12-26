import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { applyAll, dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as References from 'effect/References'
import * as fc from 'fast-check'
import * as Expiration from '#app/programs/expiration/program.ts'
import * as ExpirationView from '#app/programs/expiration/view.tsx'
import * as SnackbarProgram from '#app/programs/snackbar/program.ts'
import { arbitrary as category } from '#domain/category.test_arbitrary.ts'
import type { Category } from '#domain/category.ts'
import * as Product from '#domain/product.ts'
import { BarcodeCamera, BarcodeCameraError } from '#infrastructure/barcode-camera/barcode-camera.ts'
import { type FoundProduct, ProductLookup, ProductLookupError } from '#infrastructure/product-lookup/product-lookup.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import { arbitrary as anyDay } from '#libs/dates/day.test_arbitrary.ts'
import type * as Day from '#libs/dates/day.ts'
import type { Digit } from '#libs/dates/digit-date-entry.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { held, off, takes, takesOrOff } from '#libs/tea-react/control.ts'
import { messagesSentBy, viewsDrawnAgain } from '#libs/tea-react/view.test_support.ts'
import { zone, zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import { assertProperty, type Candidates, outcomesOf } from '#libs/testing/update.test_support.ts'
import * as Fridge from './children/fridge/program.ts'
import * as FridgeView from './children/fridge/view.tsx'
import type { LookupOutcome, Name } from './name.ts'
import {
  acknowledging,
  adding,
  barcode,
  editing,
  lookingUp,
  outcome as lookupOutcome,
  message,
  scanning,
  state,
  type Whole,
} from './program.test_arbitrary.ts'
import { type Command, type Event, type Failure, type Message, program, type State, type ViewModel } from './program.ts'
import { view } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const Cmd = Data.taggedEnum<Command>()
const Ev = Data.taggedEnum<Event>()
const Snackbar = SnackbarProgram.make<Failure>()

const { outcome, rejects, step } = outcomesOf(program.update)

const { makeViewModel } = program

const digits: ReadonlyArray<Digit> = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

/** What the name field sends as the user types `value` into it. */
const typed = (value: string): Message => ({ _tag: 'NameTyped', value })

/** A message of the date's view, as the page receives it. */
const toDate = (message: Expiration.Message) => ({ _tag: 'Expiration', message } as const)

/** The page's own state of a step's, changed. */
const withOwn = (s: Whole, change: Partial<State>): State => ({ ...s.own, ...change })

/** No name, and no lookup's answer to tell. */
const empty: Name = { _tag: 'Empty' }

/** The name in a state: a lookup and an acknowledgement have none. */
const nameOf = ({ own: { phase } }: Whole): Name =>
  phase._tag === 'LookingUp' || phase._tag === 'Acknowledging' ? empty : phase.name

/** The text of the name in a state. */
const textOf = (s: Whole) => {
  const name = nameOf(s)
  return name._tag === 'Named' ? name.text : ''
}

/** The category held in a state. */
const maybeCategoryOf = (s: Whole): Opt.Option<Category> => {
  const name = nameOf(s)
  return name._tag === 'Named' ? name.maybeCategory : Opt.none()
}

/** The page's own state of a step's, taking input with that name. */
const editingWith = (s: Whole, name: Name): State => withOwn(s, { phase: { _tag: 'Editing', name } })

/** The date's state. */
const dateOf = (s: Whole) => Opt.getOrThrow(s.children.Expiration).state

/** The snackbar's state. */
const snackbarOf = (s: Whole) => Opt.getOrThrow(s.children.Snackbar)

/** The fridge's state. */
const fridgeOf = (s: Whole) => Opt.getOrThrow(s.children.Fridge).state

/** Whether the page waits: for a product's write, or for its acknowledgement. */
const isWaiting = ({ own: { phase } }: Whole) => phase._tag === 'Adding' || phase._tag === 'Acknowledging'

/** What the date reads of the page in a state: its clock's day and zone, and that it is held while it waits. */
const readOf = (s: Whole): Expiration.Input => ({
  maybeToday: Opt.map(s.own.maybeNow, Expiration.todayOf),
  lock: isWaiting(s) ? 'Held' : 'Open',
})

/** Whether the page draws its date as the date is when it reads `input`. */
const drawsDate = (s: Whole, input: Expiration.Input) =>
  Equal.equals(makeViewModel(s).date, Expiration.program.makeViewModel(dateOf(s), input))

/**
 * The product the page describes, created at the clock's time: the name with the category held, never expiring with
 * no digits, or expiring on the day the date concludes.
 */
const describedOf = (s: Whole) => {
  const concluded = Expiration.program.output(dateOf(s), readOf(s)).conclusion
  const maybeExpiration = concluded._tag === 'Never'
    ? Opt.some(Opt.none<Day.Day>())
    : concluded._tag === 'On'
    ? Opt.some(Opt.some(concluded.day))
    : Opt.none()
  return Opt.flatMap(maybeExpiration, (maybeExpirationDate) =>
    Opt.flatMap(
      s.own.maybeNow,
      (creationDate) =>
        Product.make({ name: textOf(s), creationDate, maybeExpirationDate, maybeCategory: maybeCategoryOf(s) }),
    ))
}

/** "Add", as a frame drawn in that state sends it when it shows `product`. */
const addShowing = ({ maybeExpirationDate }: Product.Product) => Msg.Started({ maybeExpirationDate })

/** Whether the page reads the camera: while the scanner is open, until it fails. */
const readsCamera = ({ own }: Whole) => own.phase._tag === 'Scanning' && own.camera === 'Available'

/** Whether the page looks `barcode` up. */
const looksUp = ({ own: { phase } }: Whole, code: string) => phase._tag === 'LookingUp' && phase.barcode === code

/**
 * A message that cannot arrive in that state: a completion while no product is being added, the camera's while the
 * page does not read it, a lookup's answer for a barcode it does not look up, or the camera's check once it is
 * known.
 */
const cannotArrive = (msg: Message, before: Whole) =>
  (msg._tag === 'Completed' && before.own.phase._tag !== 'Adding')
  || ((msg._tag === 'Scanned' || msg._tag === 'CameraFailed') && !readsCamera(before))
  || (msg._tag === 'LookedUp' && !looksUp(before, msg.barcode))
  || (msg._tag === 'CameraChecked' && before.own.camera !== 'Checking')

/** The ends of the fridge's timers, as it sends them in that state: the product in, and the fridge gone. */
const fridgeEnds = (s: Whole): ReadonlyArray<Message> => {
  const { fridge } = fridgeOf(s)
  return fridge._tag === 'Open'
    ? [{ _tag: 'Fridge', message: { _tag: 'Arrived', id: fridge.arrival.id } }, {
      _tag: 'Fridge',
      message: { _tag: 'FridgeClosed', id: fridge.arrival.id },
    }]
    : fridge._tag === 'Closing'
    ? [{ _tag: 'Fridge', message: { _tag: 'FridgeClosed', id: fridge.arrival.id } }]
    : []
}

/**
 * What may happen next to the page: a message, "Add" as it is drawn, the answer to the barcode it looks up, or the
 * fridge's timers.
 */
type Action = Readonly<
  | { _tag: 'Message'; message: Message }
  | { _tag: 'Add' }
  | { _tag: 'Answer'; outcome: LookupOutcome }
  | { _tag: 'FridgeEnds' }
>

// The name's messages and a scan come more often than the others: the category's rules are theirs.
const action: fc.Arbitrary<Action> = fc.oneof(
  message.map((message): Action => ({ _tag: 'Message', message })),
  fc.oneof(
    fc.constant(Msg.ScanRequested()),
    barcode.map((scanned) => Msg.Scanned({ barcode: scanned })),
    fc.oneof(fc.string(), fc.constant('')).map(typed),
    fc.constant(Msg.NameCleared()),
    fc.constant(Msg.Completed({ succeeded: true })),
  ).map((message): Action => ({ _tag: 'Message', message })),
  fc.constant<Action>({ _tag: 'Add' }),
  lookupOutcome.map((outcome): Action => ({ _tag: 'Answer', outcome })),
  fc.constant<Action>({ _tag: 'FridgeEnds' }),
)

/** The messages an action sends in a state, but those that cannot arrive there. */
const sentBy = (act: Action, s: Whole): ReadonlyArray<Message> =>
  act._tag === 'Message'
    ? cannotArrive(act.message, s) ? [] : [act.message]
    : act._tag === 'Add'
    ? Opt.toArray(Opt.map(describedOf(s), addShowing))
    : act._tag === 'Answer'
    ? s.own.phase._tag === 'LookingUp'
      ? [Msg.LookedUp({ barcode: s.own.phase.barcode, outcome: act.outcome })]
      : []
    : fridgeEnds(s)

/** The messages `update` accepts, from `start`, of those the actions send, each with the state it leaves. */
const trace = (start: Whole, actions: ReadonlyArray<Action>): ReadonlyArray<readonly [Message, Whole]> => {
  const steps: Array<readonly [Message, Whole]> = []
  let current = start
  for (const act of actions) {
    for (const msg of sentBy(act, current)) {
      const result = outcome(msg, current)
      if (!result.rejected) {
        steps.push([msg, result.after])
        current = result.after
      }
    }
  }
  return steps
}

describe('AddProducts update', () => {
  test('is total and deterministic, but for a message that cannot arrive', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      return Equal.equals(outcome(msg, before), outcome(msg, before))
    })
  })

  test('a message that cannot arrive is a defect', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(cannotArrive(msg, before))
      expect(() => program.update(msg)(before)).toThrow(Tea.InvariantDefect)
      return true
    })
  })

  // Each message the view sends, what the name field gives and the date's keys included, is accepted in the state it
  // was rendered from; sent twice from the same frame, it acts once, but the keypad's digit and erase keys, which are
  // meant to repeat, the order's key, which asks for the same order again, the attribution's link, which opens on
  // every press, and the close button, whose second press the parent ignores once the page is gone. The name already
  // there means nothing. And what the user could ask for and `update` accepts is in the view.
  test('the view sends what update accepts, all of it, and acts once when sent twice', () => {
    fc.assert(fc.property(state, fc.string(), anyDay, (before, inputValue, date) => {
      const viewModel = makeViewModel(before)
      const named = viewModel.date.result._tag === 'Choosing'
        ? viewModel.date.result.choices.map((choice) => choice.date)
        : []
      // The order's key asks for the next order, and no other.
      const next = viewModel.date.order._tag === 'Known' ? [DateOrder.next(viewModel.date.order.order)] : []
      const name = nameOf(before)
      const askable = {
        NameTyped: [Msg.NameTyped({ value: inputValue })],
        NameCleared: [Msg.NameCleared()],
        LookupCancelled: [Msg.LookupCancelled()],
        // The link shown, if any: `update` opens any link in every state, so any other would be reported as missing.
        LinkPressed: name._tag === 'Named'
          ? Opt.toArray(Opt.map(name.maybeUrl, (url) => Msg.LinkPressed({ url })))
          : [],
        ScanRequested: [Msg.ScanRequested()],
        ScanClosed: [Msg.ScanClosed()],
        Closed: [Msg.Closed()],
        // The expiration shown, and any other.
        Started: [Opt.none<Day.Day>(), ...[date, ...named].map(Opt.some)].map((maybeExpirationDate) =>
          Msg.Started({ maybeExpirationDate })
        ),
        Expiration: [
          { _tag: 'DigitErased' } as const,
          { _tag: 'DateCleared' } as const,
          ...digits.map((digit) => ({ _tag: 'DigitTyped', digit } as const)),
          // The days the digits name, and any other.
          ...[date, ...named].map((day) => ({ _tag: 'DateChosen', date: day } as const)),
          ...next.map((order) => ({ _tag: 'OrderPicked', order } as const)),
        ].map(toDate),
        // No control sends these.
        LookedUp: [],
        Scanned: [],
        CameraFailed: [],
        CameraChecked: [],
        TimeChanged: [],
        Completed: [],
        Fridge: [],
        Snackbar: [],
      } satisfies Candidates<Message>
      expect(dispatchViolations(program.update, {
        state: before,
        held: messagesSentBy<ViewModel, Message>(view, viewModel, inputValue),
        candidates: Object.values(askable).flat(),
        repeatable: (msg) =>
          msg._tag === 'Closed' || msg._tag === 'LinkPressed'
          || (msg._tag === 'Expiration'
            && (msg.message._tag === 'DigitTyped' || msg.message._tag === 'DigitErased'
              || msg.message._tag === 'OrderPicked')),
        // The field sends the name it shows, which changes nothing.
        inert: (msg, s) => msg._tag === 'NameTyped' && msg.value === textOf(s),
      })).toEqual([])
    }))
  })

  // Another name than the one shown: held where the field is drawn to type into, a candidate in every state.
  test('draws the name to type into exactly where what is typed over it is stored, once', () => {
    fc.assert(fc.property(state, (before) => {
      const viewModel = makeViewModel(before)
      const over = typed(`${viewModel.name}1`)
      expect(dispatchViolations(program.update, {
        state: before,
        held: viewModel.field._tag === 'Editable' ? [over] : [],
        candidates: [over],
      })).toEqual([])
    }))
  })

  test('the view fills NameTyped with what the name field gives, exactly where the view model draws it to type into', () => {
    fc.assert(fc.property(state, fc.string(), (before, inputValue) => {
      const viewModel = makeViewModel(before)
      const sent: ReadonlyArray<Message> = messagesSentBy<ViewModel, Message>(view, viewModel, inputValue).filter((
        msg,
      ) => msg._tag === 'NameTyped')
      expect(sent).toEqual(viewModel.field._tag === 'Editable' ? [typed(inputValue)] : [])
    }))
  })

  describe('NameTyped', () => {
    // The name is no longer the lookup's, but its category stays until the name is emptied.
    test('stores what is typed, as typed, and drops the lookup\'s answer, while the page takes input', () => {
      assertProperty([editing, fc.oneof(fc.string(), fc.constant(''))], (before, name) => {
        fc.pre(name !== textOf(before))
        return Equal.equals(
          step(typed(name), before).after.own,
          editingWith(
            before,
            name === ''
              ? empty
              : { _tag: 'Named', text: name, maybeCategory: maybeCategoryOf(before), maybeUrl: Opt.none() },
          ),
        )
      })
    })

    test('of the name already there leaves the very same state, the lookup\'s answer kept', () => {
      assertProperty([editing], (before) => {
        const { after, commands, events } = step(typed(textOf(before)), before)
        return after.own === before.own && Equal.equals(after, before) && commands.length === 0
          && events.length === 0
      })
    })

    // Each of them locks the name: a key typed in the frame before may still arrive.
    test('is rejected during a lookup, under the scanner and while the page waits', () => {
      assertProperty(
        [fc.oneof(lookingUp, scanning, adding, acknowledging), fc.string()],
        (before, name) => rejects(typed(name), before),
      )
    })
  })

  test('NameCleared empties the name, drops the lookup\'s answer and the category, and is rejected with no name to clear', () => {
    assertProperty(
      [state],
      (before) =>
        before.own.phase._tag === 'Editing' && textOf(before) !== ''
          ? Equal.equals(step(Msg.NameCleared(), before), {
            rejected: false,
            after: { ...before, own: editingWith(before, empty) },
            commands: [],
            events: [],
          })
          : rejects(Msg.NameCleared(), before),
    )
  })

  test('ScanRequested opens the scanner with the name kept, once the device can read barcodes, while the page takes input', () => {
    assertProperty([state], (before) =>
      before.own.phase._tag === 'Editing' && before.own.camera === 'Available'
        ? Equal.equals(step(Msg.ScanRequested(), before), {
          rejected: false,
          after: { ...before, own: withOwn(before, { phase: { _tag: 'Scanning', name: nameOf(before) } }) },
          commands: [],
          events: [],
        })
        : rejects(Msg.ScanRequested(), before))
  })

  test('ScanClosed closes the scanner with the rest kept', () => {
    assertProperty([state], (before) =>
      before.own.phase._tag === 'Scanning'
        ? Equal.equals(step(Msg.ScanClosed(), before), {
          rejected: false,
          after: { ...before, own: editingWith(before, nameOf(before)) },
          commands: [],
          events: [],
        })
        : rejects(Msg.ScanClosed(), before))
  })

  // Scanning again is how a failed lookup is retried. The answer of an earlier lookup is gone with it.
  test('Scanned empties the name, drops the category, keeps the digits, closes the scanner with a vibration, and waits for the lookup of the barcode', () => {
    assertProperty([scanning, fc.oneof(fc.string(), barcode)], (before, scanned) => {
      fc.pre(readsCamera(before))
      const { after, commands, events } = step(Msg.Scanned({ barcode: scanned }), before)
      return Equal.equals(
        after.own,
        withOwn(before, { phase: { _tag: 'LookingUp', barcode: scanned } }),
      )
        && Equal.equals(dateOf(after).date, dateOf(before).date)
        && Equal.equals(commands, [Cmd.Vibrate({ feedback: 'Confirm' })])
        && events.length === 0
    })
  })

  test('LinkPressed opens its URL in every state, and changes nothing', () => {
    assertProperty([state, fc.webUrl()], (before, url) => {
      const { after, commands, events } = step(Msg.LinkPressed({ url }), before)
      return Equal.equals(after, before) && Equal.equals(commands, [Cmd.OpenLink({ url })]) && events.length === 0
    })
  })

  describe('LookedUp', () => {
    const lookedUp = (before: Whole, result: Message) => {
      const { after, commands, events } = step(result, before)
      return { own: after.own, quiet: commands.length === 0 && events.length === 0 }
    }

    const codeOf = (before: Whole) => before.own.phase._tag === 'LookingUp' ? before.own.phase.barcode : ''

    test('a product found names it, gives its category, and says where the name came from', () => {
      assertProperty(
        [lookingUp, fc.string({ minLength: 1 }), maybe(category), fc.webUrl()],
        (before, name, maybeCategory, url) => {
          const { own, quiet } = lookedUp(
            before,
            Msg.LookedUp({ barcode: codeOf(before), outcome: { _tag: 'Found', name, maybeCategory, url } }),
          )
          return quiet && Equal.equals(
            own,
            editingWith(before, { _tag: 'Named', text: name, maybeCategory, maybeUrl: Opt.some(url) }),
          )
        },
      )
    })

    test('a product unknown leaves the name empty, and says so with the barcode', () => {
      assertProperty([lookingUp], (before) => {
        const code = codeOf(before)
        const { own, quiet } = lookedUp(before, Msg.LookedUp({ barcode: code, outcome: { _tag: 'NotFound' } }))
        return quiet
          && Equal.equals(own, editingWith(before, { _tag: 'NotFound', barcode: code }))
      })
    })

    test('a failed lookup leaves the name empty, and says so', () => {
      assertProperty([lookingUp], (before) => {
        const { own, quiet } = lookedUp(
          before,
          Msg.LookedUp({ barcode: codeOf(before), outcome: { _tag: 'Failed' } }),
        )
        return quiet && Equal.equals(own, editingWith(before, { _tag: 'Failed' }))
      })
    })
  })

  // The runtime interrupts the lookup's subscription: its answer never arrives.
  test('LookupCancelled stops the lookup, the name left empty, and is rejected otherwise', () => {
    assertProperty([state], (before) =>
      before.own.phase._tag === 'LookingUp'
        ? Equal.equals(step(Msg.LookupCancelled(), before), {
          rejected: false,
          after: { ...before, own: editingWith(before, empty) },
          commands: [],
          events: [],
        })
        : rejects(Msg.LookupCancelled(), before))
  })

  // The scanner stays open, saying so, until the user closes it.
  test('CameraFailed makes the camera unavailable, and says so with a vibration', () => {
    assertProperty([scanning], (before) => {
      fc.pre(readsCamera(before))
      const { after, commands } = step(Msg.CameraFailed(), before)
      return Equal.equals(after.own, withOwn(before, { camera: 'Unavailable' }))
        && Equal.equals(commands, [Cmd.Vibrate({ feedback: 'Reject' })])
    })
  })

  // The check is listened to only until it answers.
  describe('CameraChecked', () => {
    test('says whether the device can read barcodes, in any phase, while the camera is being checked', () => {
      assertProperty([state, fc.boolean()], (before, isAvailable) => {
        fc.pre(before.own.camera === 'Checking')
        return Equal.equals(step(Msg.CameraChecked({ isAvailable }), before), {
          rejected: false,
          after: { ...before, own: withOwn(before, { camera: isAvailable ? 'Available' : 'Unavailable' }) },
          commands: [],
          events: [],
        })
      })
    })

    test('is a defect once the camera is known', () => {
      assertProperty([state, fc.boolean()], (before, isAvailable) => {
        fc.pre(before.own.camera !== 'Checking')
        expect(() => program.update(Msg.CameraChecked({ isAvailable }))(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  // The date reads its days from the page's clock.
  test('TimeChanged keeps the time, whose day and zone the date reads', () => {
    assertProperty([state, zoned], (before, now) => {
      const { after } = step(Msg.TimeChanged({ now }), before)
      return Equal.equals(after.own, withOwn(before, { maybeNow: Opt.some(now) }))
        && dateOf(after) === dateOf(before)
        && drawsDate(after, { ...readOf(before), maybeToday: Opt.some(Expiration.todayOf(now)) })
    })
  })

  // The date is drawn anew only when the day or the zone has changed since the last tick.
  test('a tick leaves the very same view model of the date while its day and zone are those of the last', () => {
    assertProperty([state, zoned, zone, fc.integer({ min: 0, max: 7_200 }), fc.boolean()], (
      before,
      other,
      otherZone,
      seconds,
      isSameZone,
    ) => {
      const now = Opt.match(before.own.maybeNow, {
        onNone: () => other,
        onSome: (last) => DateTime.setZone(DateTime.add(last, { seconds }), isSameZone ? last.zone : otherZone),
      })
      const drawn = makeViewModel(before).date
      const { after } = step(Msg.TimeChanged({ now }), before)
      const { date } = makeViewModel(after)
      const isSameToday = Opt.contains(Opt.map(before.own.maybeNow, Expiration.todayOf), Expiration.todayOf(now))
      return !isSameToday || date === drawn
    })
  })

  // Under the fridge, the date already looks as it will once it has gone.
  test('the date takes input but while the page waits, when it is held', () => {
    assertProperty(
      [state],
      (s) =>
        drawsDate(s, {
          maybeToday: Opt.map(s.own.maybeNow, Expiration.todayOf),
          lock: isWaiting(s) ? 'Held' : 'Open',
        }),
    )
  })

  describe('Started', () => {
    // The product is created at the time the page last heard: the rules of a product decide.
    test('adds the product the page describes, with the category held, never expiring with no digits, on the day the date concludes otherwise, and is rejected while it describes none', () => {
      assertProperty([editing, maybe(anyDay)], (before, maybeExpirationDate) =>
        Opt.match(describedOf(before), {
          onNone: () => rejects(Msg.Started({ maybeExpirationDate }), before),
          onSome: (product) => {
            const { after, commands } = step(addShowing(product), before)
            const concluded = Expiration.program.output(dateOf(before), readOf(before)).conclusion
            return Equal.equals(
              after.own,
              withOwn(before, { phase: { _tag: 'Adding', name: nameOf(before), product } }),
            )
              && Equal.equals(commands, [Cmd.Add({ product })])
              && Equal.equals(product.maybeCategory, maybeCategoryOf(before))
              && Equal.equals(
                product.maybeExpirationDate,
                concluded._tag === 'On' ? Opt.some(concluded.day) : Opt.none(),
              )
          },
        }))
    })

    // A key, or midnight, may change the day between the frame tapped and the tap.
    test('is rejected when the product expires on another day than the one shown, or never', () => {
      assertProperty([editing, maybe(anyDay)], (before, maybeExpirationDate) => {
        const maybeProduct = describedOf(before)
        fc.pre(Opt.exists(maybeProduct, (product) => !Equal.equals(product.maybeExpirationDate, maybeExpirationDate)))
        return rejects(Msg.Started({ maybeExpirationDate }), before)
      })
    })

    test('holds the date, its digits kept', () => {
      assertProperty([editing], (before) => {
        const maybeProduct = describedOf(before)
        fc.pre(Opt.isSome(maybeProduct))
        const { after } = step(addShowing(Opt.getOrThrow(maybeProduct)), before)
        return dateOf(after) === dateOf(before) && drawsDate(after, { ...readOf(before), lock: 'Held' })
      })
    })

    test('is rejected during a lookup, under the scanner and while the page waits', () => {
      assertProperty(
        [fc.oneof(lookingUp, scanning, adding, acknowledging), maybe(anyDay)],
        (before, maybeExpirationDate) =>
          rejects(Msg.Started({ maybeExpirationDate }), before)
          && Opt.match(describedOf(before), {
            onNone: () => true,
            onSome: (product) => rejects(addShowing(product), before),
          }),
      )
    })
  })

  describe('Completed', () => {
    // A name kept for a second package would leave "Add" lit on a product with no date.
    test('success sends the product into the fridge, starts the next under it with no name, no category and no digits, and vibrates', () => {
      assertProperty([adding], (before) => {
        if (before.own.phase._tag !== 'Adding') return false
        const { product } = before.own.phase
        const { after, commands } = step(Msg.Completed({ succeeded: true }), before)
        return Equal.equals(
          after.own,
          withOwn(before, { phase: { _tag: 'Acknowledging' } }),
        )
          && Equal.equals(
            dateOf(after),
            Expiration.program.external({ _tag: 'Restarted' }, readOf(before))(dateOf(before)).state,
          )
          && drawsDate(after, readOf(before))
          && Equal.equals(
            fridgeOf(after),
            Fridge.program.external({ _tag: 'Admitted', product })(fridgeOf(before)).state,
          )
          && Equal.equals(commands, [Cmd.Vibrate({ feedback: 'Confirm' })])
      })
    })

    test('failure gives the page back, the name it was adding and the date with its digits taking input, and says so with a snackbar and a vibration', () => {
      assertProperty([adding], (before) => {
        const { after, commands } = step(Msg.Completed({ succeeded: false }), before)
        const { instance, state: snackbar } = snackbarOf(before)
        return Equal.equals(after.own, editingWith(before, nameOf(before)))
          && dateOf(after) === dateOf(before) && drawsDate(after, { ...readOf(before), lock: 'Open' })
          && Equal.equals(
            Snackbar.output(snackbarOf(after).state),
            Opt.some({ id: snackbar.told, notice: 'AddFailed' }),
          )
          && Equal.equals(commands, [
            Cmd.Vibrate({ feedback: 'Reject' }),
            { _tag: 'Snackbar', instance, command: { _tag: 'Stamp', id: snackbar.told, lasting: 'Short' } },
          ])
      })
    })
  })

  // Only a product added brings the fridge: its going ends the acknowledgement.
  test('the fridge gone gives the page back with no name, the date taking input, and nothing else', () => {
    assertProperty([acknowledging], (before) => {
      const { state: after, commands, events } = applyAll(program.update, fridgeEnds(before), before)
      return Equal.equals(after.own, editingWith(before, empty))
        && fridgeOf(after).fridge._tag === 'Away'
        && dateOf(after) === dateOf(before) && drawsDate(after, { ...readOf(before), lock: 'Open' })
        && commands.length === 0 && events.length === 0
    })
  })

  // The keyboard covers the keypad.
  test('a press the date takes puts the keyboard down', () => {
    assertProperty([state, anyDay], (before, date) =>
      [
        ...digits.map((digit) => ({ _tag: 'DigitTyped', digit } as const)),
        { _tag: 'DigitErased' } as const,
        { _tag: 'DateCleared' } as const,
        { _tag: 'DateChosen', date } as const,
      ].map(toDate).every((msg) => {
        const result = outcome(msg, before)
        return result.rejected
          || Equal.equals(
            result.commands.filter((command) => command._tag === 'DismissKeyboard'),
            [Cmd.DismissKeyboard()],
          )
      }))
  })

  // The date hears its setting by itself: a failure to keep the order is the page's to tell.
  describe('the date\'s OrderNotKept', () => {
    test('says so with a snackbar and a vibration, in any state', () => {
      assertProperty([state], (before) => {
        const { after, commands } = step(toDate({ _tag: 'OrderNotKept' }), before)
        const { instance, state: snackbar } = snackbarOf(before)
        return Equal.equals(after.own, before.own)
          && Equal.equals(
            Snackbar.output(snackbarOf(after).state),
            Opt.some({ id: snackbar.told, notice: 'OrderNotKept' }),
          )
          && Equal.equals(commands, [
            Cmd.Vibrate({ feedback: 'Reject' }),
            { _tag: 'Snackbar', instance, command: { _tag: 'Stamp', id: snackbar.told, lasting: 'Short' } },
          ])
      })
    })
  })

  test('Closed asks the parent to leave the page while it takes input, the lookup going on or not, and is rejected otherwise', () => {
    assertProperty([state], (before) => {
      const { phase } = before.own
      if (phase._tag !== 'Editing' && phase._tag !== 'LookingUp') return rejects(Msg.Closed(), before)
      const { after, commands, events } = step(Msg.Closed(), before)
      return Equal.equals(after, before) && commands.length === 0 && Equal.equals(events, [Ev.LeaveRequested()])
    })
  })

  // A product acknowledged is written: nothing is in the middle of anything.
  test('the back button, which the root tells, closes the scanner first, leaves the page otherwise, and is held while adding', () => {
    assertProperty([state], (before) => {
      const { phase } = before.own
      const { state: after, commands, events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      const expected = phase._tag === 'Scanning'
        ? { own: editingWith(before, nameOf(before)), events: [] }
        : phase._tag === 'Adding'
        ? { own: before.own, events: [] }
        : { own: before.own, events: [Ev.LeaveRequested()] }
      return Equal.equals(after.own, expected.own) && commands.length === 0 && Equal.equals(events, expected.events)
    })
  })

  // Android's back gesture previews leaving the page while the output says a press leaves it.
  test('the back button asks to leave the page exactly while the output says that it leaves', () => {
    assertProperty([state], (before) => {
      const { events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      return program.output(before).backLeaves === Equal.equals(events, [Ev.LeaveRequested()])
    })
  })

  // `docs/product-category.md`, "The pages that add and edit a product": its five rules, and the invariant they keep.
  describe('the category', () => {
    /** Whether a category is held. */
    const holds = (s: Whole) => Opt.isSome(maybeCategoryOf(s))

    test('a product found gives its category, or none', () => {
      assertProperty(
        [lookingUp, fc.string({ minLength: 1 }), maybe(category), fc.webUrl()],
        (before, name, maybeCategory, url) => {
          const barcode = before.own.phase._tag === 'LookingUp' ? before.own.phase.barcode : ''
          const { after } = step(
            Msg.LookedUp({ barcode, outcome: { _tag: 'Found', name, maybeCategory, url } }),
            before,
          )
          return Equal.equals(maybeCategoryOf(after), maybeCategory)
        },
      )
    })

    test('a scan drops the category held, as it empties the name', () => {
      assertProperty([scanning, barcode], (before, scanned) => {
        fc.pre(readsCamera(before) && holds(before))
        const { after } = step(Msg.Scanned({ barcode: scanned }), before)
        return Opt.isNone(maybeCategoryOf(after)) && textOf(after) === ''
      })
    })

    test('a key typed keeps it, unless it leaves the name empty', () => {
      assertProperty(
        [editing, fc.oneof(fc.string(), fc.constant(''))],
        (before, name) => {
          fc.pre(holds(before))
          const { after } = step(typed(name), before)
          return Equal.equals(maybeCategoryOf(after), name === '' ? Opt.none() : maybeCategoryOf(before))
        },
      )
    })

    test('the field\'s clear button drops it', () => {
      assertProperty([editing], (before) => {
        fc.pre(holds(before))
        return Opt.isNone(maybeCategoryOf(step(Msg.NameCleared(), before).after))
      })
    })

    test('a product added drops it, with the name; one that could not be added keeps both', () => {
      assertProperty([adding], (before) => {
        fc.pre(holds(before))
        const added = step(Msg.Completed({ succeeded: true }), before).after
        const failed = step(Msg.Completed({ succeeded: false }), before).after
        return Opt.isNone(maybeCategoryOf(added)) && textOf(added) === ''
          && Equal.equals(nameOf(failed), nameOf(before))
      })
    })

    /** Where a trace starts, often from a lookup, whose answer gives a category, and what happens then. */
    const traced = fc.tuple(fc.oneof(state, lookingUp), fc.array(action, { maxLength: 30 }))

    // A state's category came from a lookup before it.
    test('after any messages, a category is held only while the name has not been empty since the lookup that gave it', () => {
      assertProperty([traced], ([start, actions]) => {
        const isHeldRightly = (given: Opt.Option<Category>) => (s: Whole) =>
          Opt.isNone(maybeCategoryOf(s)) || Equal.equals(maybeCategoryOf(s), given)
        const initial = { given: maybeCategoryOf(start), ok: true }
        return trace(start, actions).reduce(({ given, ok }, [msg, after]) => {
          const lookup = msg._tag === 'LookedUp' && msg.outcome._tag === 'Found' ? msg.outcome.maybeCategory : given
          const sinceLookup = textOf(after) === '' ? Opt.none<Category>() : lookup
          return { given: sinceLookup, ok: ok && isHeldRightly(sinceLookup)(after) }
        }, initial).ok
      })
    })

    // Guards against the property above passing only on traces that never hold a category past an edit of the name.
    // More than one in two hundred holds one: enough are drawn never to miss it by chance.
    test('the traces hold a category found, past an edit of the name', () => {
      const traces = fc.sample(traced, 4_000)
      const isEditedPastLookup = ([start, actions]: readonly [Whole, ReadonlyArray<Action>]) =>
        trace(start, actions).some(([msg, after], at, steps) =>
          msg._tag === 'NameTyped' && holds(after)
          && steps.slice(0, at).some(([earlier]) => earlier._tag === 'LookedUp')
        )
      expect(traces.some(isEditedPastLookup)).toBe(true)
    })
  })

  // Guards against the properties above passing only on rejections.
  test('the arbitrary states describe a product at times, and at times not', () => {
    const viewModels = fc.sample(editing, 1_000).map(makeViewModel)
    expect(viewModels.some((viewModel) => viewModel.add._tag === 'Takes')).toBe(true)
    expect(viewModels.some((viewModel) => viewModel.add._tag === 'Off')).toBe(true)
    const dated = fc.sample(editing, 1_000).filter((s) =>
      Opt.exists(describedOf(s), (p) => Opt.isSome(p.maybeExpirationDate))
    )
    expect(dated.length).toBeGreaterThan(0)
  })

  // What the view draws is decided here, so that it is checked for any state.
  describe('the view model', () => {
    test('offers to add exactly while the page describes a product, with its expiration, and the scanner once the device can read barcodes', () => {
      assertProperty([editing], (s) => {
        const viewModel = makeViewModel(s)
        return Equal.equals(viewModel.add, takesOrOff(Opt.map(describedOf(s), addShowing)))
          && Equal.equals(viewModel.scan, s.own.camera === 'Available' ? takes(Msg.ScanRequested()) : off)
      })
    })

    test('offers to clear the name exactly while update accepts it', () => {
      assertProperty([editing], (s) => {
        return Equal.equals(makeViewModel(s).field, {
          _tag: 'Editable',
          typed: { _tag: 'NameTyped' },
          maybeClear: rejects(Msg.NameCleared(), s) ? Opt.none() : Opt.some(takes(Msg.NameCleared())),
        })
      })
    })

    // Drawn on where they were, or where they will be once the page takes input again: nothing changes meanwhile.
    test('under the scanner and while the page waits, holds each of its controls that is on, and turns off the others', () => {
      assertProperty([fc.oneof(scanning, adding, acknowledging)], (s) => {
        const viewModel = makeViewModel(s)
        return Equal.equals(viewModel.close, held)
          && Equal.equals(viewModel.field, {
            _tag: 'ReadOnly',
            maybeClear: textOf(s) !== '' ? Opt.some(held) : Opt.none(),
          })
          && Equal.equals(viewModel.scan, s.own.camera === 'Available' ? held : off)
          && Equal.equals(viewModel.add, Opt.isSome(describedOf(s)) ? held : off)
      })
    })

    test('waits for the lookup exactly while it goes on, offering only to cancel it and to close', () => {
      assertProperty([state], (s) => {
        const viewModel = makeViewModel(s)
        const { phase } = s.own
        return phase._tag === 'LookingUp'
          ? Equal.equals(viewModel, {
            close: takes(Msg.Closed()),
            name: '',
            maybeCategory: Opt.none(),
            field: { _tag: 'LookingUp', cancel: Msg.LookupCancelled() },
            supporting: { _tag: 'LookingUp', barcode: phase.barcode },
            date: Expiration.program.makeViewModel(dateOf(s), readOf(s)),
            add: off,
            scan: off,
            scanner: { _tag: 'Closed' },
            fridge: { _tag: 'Away' },
            snackbar: Snackbar.makeViewModel(snackbarOf(s).state),
          })
          : viewModel.field._tag !== 'LookingUp'
      })
    })

    test('every state draws the name with the category held, the date, the fridge and the snackbar as they stand', () => {
      assertProperty([state], (s) => {
        const viewModel = makeViewModel(s)
        return viewModel.name === textOf(s)
          && Equal.equals(viewModel.maybeCategory, maybeCategoryOf(s))
          && Equal.equals(viewModel.date, Expiration.program.makeViewModel(dateOf(s), readOf(s)))
          && Equal.equals(viewModel.fridge, Fridge.program.makeViewModel(fridgeOf(s)))
          && Equal.equals(viewModel.snackbar, Snackbar.makeViewModel(snackbarOf(s).state))
      })
    })

    test('opens the scanner\'s dialog exactly while scanning, with the camera and its close button', () => {
      assertProperty([state], (s) =>
        Equal.equals(
          makeViewModel(s).scanner,
          s.own.phase._tag === 'Scanning'
            ? { _tag: 'Open', camera: s.own.camera, close: Msg.ScanClosed() }
            : { _tag: 'Closed' },
        ))
    })

    // The fridge comes with a product added, and goes before the page takes input again.
    test('shows the fridge exactly while a product added is acknowledged', () => {
      assertProperty(
        [state],
        (s) => (makeViewModel(s).fridge._tag !== 'Away') === (s.own.phase._tag === 'Acknowledging'),
      )
    })

    // A lookup's text comes from a scan, which needs the camera: it wins when the camera failed on a later opening.
    test('the name\'s supporting text says what the lookup found, that the camera is unavailable, or how a name comes while there is none, in every state', () => {
      assertProperty([state], (s) => {
        const { camera, phase } = s.own
        const name = nameOf(s)
        const expected = phase._tag === 'LookingUp'
          ? { _tag: 'LookingUp', barcode: phase.barcode }
          : name._tag === 'Named' && Opt.isSome(name.maybeUrl)
          ? { _tag: 'FromOpenFoodFacts', open: Msg.LinkPressed({ url: name.maybeUrl.value }) }
          : name._tag === 'NotFound'
          ? { _tag: 'NotOnOpenFoodFacts', barcode: name.barcode }
          : name._tag === 'Failed'
          ? { _tag: 'LookupFailed' }
          : camera === 'Unavailable'
          ? { _tag: 'CameraUnavailable' }
          : camera === 'Available' && name._tag === 'Empty'
          ? { _tag: 'TypeOrScan' }
          : { _tag: 'Nothing' }
        return Equal.equals(makeViewModel(s).supporting, expected)
      })
    })

    test('is data: equal states, built apart, have equal view models', () => {
      fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
        expect(one).not.toBe(other)
        expect(Equal.equals(makeViewModel(one), makeViewModel(other))).toBe(true)
      }))
    })
  })
})

// The library keeps a child's view model while the child keeps its very same state and reads an equal
// value: a key of the keypad draws nothing of the fridge, and a name typed nothing of the date.
test('a step draws the date or the fridge again only when it changes the state of that child, or what the date reads', () => {
  assertProperty([state, message], (before, msg) => {
    fc.pre(!cannotArrive(msg, before))
    const result = outcome(msg, before)
    fc.pre(!result.rejected)
    if (result.rejected) return false
    const { children } = result.after
    const [shownBefore, shownAfter] = [makeViewModel(before), makeViewModel(result.after)]
    const isDateChanged = shownAfter.date !== shownBefore.date
    const mayDateChange = Opt.getOrThrow(children.Expiration) !== Opt.getOrThrow(before.children.Expiration)
      || !Equal.equals(readOf(result.after), readOf(before))
    expect(isDateChanged && !mayDateChange).toBe(false)
    const isFridgeChanged = Opt.getOrThrow(children.Fridge) !== Opt.getOrThrow(before.children.Fridge)
    const drawn = viewsDrawnAgain(view, shownBefore, shownAfter, {
      result: ExpirationView.result,
      keypad: ExpirationView.keypad,
      fridge: FridgeView.view,
    })
    expect(drawn).toEqual([
      ...(isDateChanged ? ['result', 'keypad'] : []),
      ...(isFridgeChanged ? ['fridge'] : []),
    ])
    return true
  })
})

// The back button is the root's, which tells the page each press.
test('the page listens to the clock, to the camera\'s check until it answers, to the camera while the scanner is open until it fails, to the lookup of the barcode it looks up, and to its children\'s', () => {
  assertProperty([state], (s) => {
    const keys = program.subscriptions(s)
    const has = (key: Tea.KeyOf<typeof program>) => keys.some((listed) => Equal.equals(listed, key))
    const { phase } = s.own
    const lookups = keys.filter((key) => typeof key === 'object' && key._tag === 'Lookup')
    const ofChild = <K>(
      name: 'Snackbar' | 'Fridge' | 'Expiration',
      { instance }: Readonly<{ instance: number }>,
      childKeys: ReadonlyArray<K>,
    ) => childKeys.every((key) => keys.some((listed) => Equal.equals(listed, { _tag: name, instance, key })))
    const snackbar = snackbarOf(s)
    const fridge = Opt.getOrThrow(s.children.Fridge)
    const date = Opt.getOrThrow(s.children.Expiration)
    return has('clock')
      && has('camera-check') === (s.own.camera === 'Checking')
      && has('scanner') === readsCamera(s)
      && Equal.equals(lookups, phase._tag === 'LookingUp' ? [{ _tag: 'Lookup', barcode: phase.barcode }] : [])
      && ofChild('Snackbar', snackbar, Snackbar.subscriptions(snackbar.state))
      && ofChild('Fridge', fridge, Fridge.program.subscriptions(fridge.state))
      && ofChild('Expiration', date, Expiration.program.subscriptions(date.state, readOf(s)))
  })
})

test('the camera\'s check ends with whether the device can read barcodes, and sends nothing before', async () => {
  // Typed with every service of the page, of which it reads the camera's only.
  const check = program.listen('camera-check') as Tea.Subscription<Message, BarcodeCamera>
  for (const isAvailable of [true, false]) {
    const [sent, done] = await Effect.runPromise(
      Effect.zip(Channel.runCollect(check), Channel.runDrain(check)).pipe(
        Effect.provideService(BarcodeCamera, { isAvailable: Effect.succeed(isAvailable), barcodes: Channel.never }),
        Effect.provideService(References.MinimumLogLevel, 'None'),
      ),
    )
    expect(sent).toEqual([])
    expect(done).toEqual(Msg.CameraChecked({ isAvailable }))
  }
})

test('the scanner sends each code the camera reads, and ends with its failure', async () => {
  // Typed with every service of the page, of which it reads the camera's only.
  const scanner = program.listen('scanner') as Tea.Subscription<Message, BarcodeCamera>
  const barcodes = Channel.succeed('8076800195057').pipe(
    Channel.concatWith(() => Channel.fail(new BarcodeCameraError({ cause: new Error('Not allowed') }))),
  )
  const [sent, done] = await Effect.runPromise(
    Effect.zip(Channel.runCollect(scanner), Channel.runDrain(scanner)).pipe(
      Effect.provideService(BarcodeCamera, { isAvailable: Effect.succeed(true), barcodes }),
      Effect.provideService(References.MinimumLogLevel, 'None'),
    ),
  )
  expect(sent).toEqual([Msg.Scanned({ barcode: '8076800195057' })])
  expect(done).toEqual(Msg.CameraFailed())
})

describe('the lookup', () => {
  const code = '8076800195057'

  /** The messages the lookup's subscription sends, and the one it ends with, on a service that answers `answer`. */
  const endsWith = async (answer: Effect.Effect<Opt.Option<FoundProduct>, ProductLookupError>) => {
    // Typed with every service of the page, of which it reads the lookup's only.
    const subscription = program.listen({ _tag: 'Lookup', barcode: code }) as Tea.Subscription<Message, ProductLookup>
    const [elements, done] = await Effect.runPromise(
      Effect.zip(Channel.runCollect(subscription), Channel.runDrain(subscription)).pipe(
        Effect.provideService(ProductLookup, { lookup: () => answer }),
        Effect.provideService(References.MinimumLogLevel, 'None'),
      ),
    )
    return { elements, done }
  }

  const found = (
    name: string,
    maybeBrand: Opt.Option<string>,
    maybeCategory: Opt.Option<Category> = Opt.none(),
  ): FoundProduct => ({
    name,
    maybeBrand,
    maybeCategory,
    url: `https://world.openfoodfacts.org/product/${code}`,
  })

  test('names a product found with its first brand in front, unless the name already says it, and gives its category', async () => {
    const cases = [
      [found('Spaghetti n.5', Opt.some('Barilla'), Opt.some('grains')), 'Barilla Spaghetti n.5'],
      [found('Nutella', Opt.some('Nutella'), Opt.some('snacks')), 'Nutella'],
      [found('Coca cola can', Opt.some('Coca Cola'), Opt.some('drinks')), 'Coca cola can'],
      // A brand inside a word of the name is not said by it.
      [found('Marshmallow', Opt.some('Mars')), 'Mars Marshmallow'],
      // A vowel sign is a mark, inside its word: क (ka) is not said by कि (ki).
      [found('कि', Opt.some('क')), 'क कि'],
      [found('Biscotti al cacao', Opt.some('Bio')), 'Bio Biscotti al cacao'],
      [found('Petit Écolier', Opt.some('LU')), 'LU Petit Écolier'],
      [found('Mini M&M\'s', Opt.some('M&M\'s')), 'Mini M&M\'s'],
      [found('Céréales Lion (Nestlé)', Opt.some('nestlé')), 'Céréales Lion (Nestlé)'],
      [found('Milk', Opt.none()), 'Milk'],
    ] as const
    for (const [product, name] of cases) {
      expect(await endsWith(Effect.succeedSome(product))).toEqual({
        elements: [],
        done: Msg.LookedUp({
          barcode: code,
          outcome: { _tag: 'Found', name, maybeCategory: product.maybeCategory, url: product.url },
        }),
      })
    }
  })

  test('ends with a message of its own when the product is unknown, and when the lookup failed', async () => {
    expect(await endsWith(Effect.succeedNone)).toEqual({
      elements: [],
      done: Msg.LookedUp({ barcode: code, outcome: { _tag: 'NotFound' } }),
    })
    expect(await endsWith(Effect.fail(new ProductLookupError({ cause: new Error('Offline') })))).toEqual({
      elements: [],
      done: Msg.LookedUp({ barcode: code, outcome: { _tag: 'Failed' } }),
    })
  })
})
