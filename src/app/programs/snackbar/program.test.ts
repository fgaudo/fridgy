import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Arr from 'effect/Array'
import * as Channel from 'effect/Channel'
import * as Clock from 'effect/Clock'
import * as Data from 'effect/Data'
import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as TestClock from 'effect/testing/TestClock'
import * as fc from 'fast-check'
import { TimeToAct } from '#infrastructure/time-to-act/time-to-act.ts'
import { assertProperty, outcomesOf } from '#libs/testing/update.test_support.ts'
import { lasting, none, standing, state as stateOf, until } from './program.test_arbitrary.ts'
import {
  type Command,
  type Event,
  type External,
  type Key,
  type Lasting,
  type Message,
  make,
  type State,
} from './program.ts'

/** The notices of this test's own parent. */
type Notice = 'SaveFailed' | 'Undo'

const Snackbar = make<Notice>()

const notice: fc.Arbitrary<Notice> = fc.constantFrom('SaveFailed', 'Undo')

const state = stateOf(notice)

const Msg = Data.taggedEnum<Message>()
const Cmd = Data.taggedEnum<Command>()
const Ev = Data.taggedEnum<Event<Notice>>()
const Ext = Data.taggedEnum<External<Notice>>()
const KeyOf = Data.taggedEnum<Key>()

const { rejects, step } = outcomesOf(Snackbar.update)

const told = (s: State<Notice>, message: External<Notice>) => Snackbar.external(message)(s)

/** The id of the snackbar standing, if any. */
const idOf = (s: State<Notice>) => Opt.map(s.maybeStanding, ({ id }) => id)

describe('Snackbar', () => {
  // It has no view: its parents draw its view model. No message of the snackbar's own is the user's.
  test('holds no message for a view, and none is missing', () => {
    assertProperty([state], (s) => dispatchViolations(Snackbar.update, { state: s, held: [] }).length === 0)
  })

  test('starts with none told and none standing', () => {
    expect(Snackbar.init).toEqual({ state: { told: 0, maybeStanding: Opt.none() } })
  })

  test('Told shows the notice with the next id, alone or after the one standing, and asks for the time it was told', () => {
    assertProperty(
      [state, notice, lasting],
      (before, shown, lasts) =>
        Equal.equals(told(before, Ext.Told({ notice: shown, lasting: lasts })), {
          state: {
            told: before.told + 1,
            maybeStanding: Opt.some({
              id: before.told,
              notice: shown,
              entrance: Opt.isSome(before.maybeStanding) ? 'AfterAnother' : 'Alone',
              maybeUntil: Opt.none(),
            }),
          },
          commands: [Cmd.Stamp({ id: before.told, lasting: lasts })],
        }),
    )
  })

  // A message of a snackbar names it by its id: one told later never takes what was meant for another.
  test('never gives an id twice', () => {
    const tell = fc.oneof(
      fc.tuple(notice, lasting).map(([notice, lasting]) => Ext.Told({ notice, lasting })),
      fc.constant(Ext.Dismissed()),
    )
    assertProperty([fc.array(tell, { maxLength: 20 })], (tells) => {
      const ids: Array<number> = []
      tells.reduce((s: State<Notice>, message) => {
        const after = told(s, message).state
        if (message._tag === 'Told') Opt.map(idOf(after), (id) => ids.push(id))
        return after
      }, Snackbar.init.state)
      return new Set(ids).size === ids.length
    })
  })

  test('Dismissed takes the snackbar standing away, telling nothing, and leaves the very same state with none', () => {
    assertProperty([state], (before) => {
      const result = told(before, Ext.Dismissed())
      return Opt.isNone(before.maybeStanding)
        ? result.state === before && result.commands === undefined
        : Equal.equals(result, { state: { ...before, maybeStanding: Opt.none() } })
    })
  })

  describe('Stamped', () => {
    test('sets when the snackbar standing leaves', () => {
      assertProperty(
        [standing(notice), until],
        (before, leaves) =>
          Opt.exists(
            before.maybeStanding,
            (shown) =>
              Equal.equals(step(Msg.Stamped({ id: shown.id, until: leaves }), before), {
                rejected: false,
                after: { ...before, maybeStanding: Opt.some({ ...shown, maybeUntil: Opt.some(leaves) }) },
                commands: [],
                events: [],
              }),
          ),
      )
    })

    // A command cannot be cancelled: the stamp of a snackbar replaced or dismissed since arrives late.
    test('is rejected for a snackbar replaced or dismissed', () => {
      assertProperty([state, fc.nat({ max: 30 }), until], (before, id, leaves) => {
        fc.pre(!Opt.contains(idOf(before), id))
        return rejects(Msg.Stamped({ id, until: leaves }), before)
      })
    })
  })

  describe('Expired', () => {
    test('takes the snackbar standing away, and tells its notice', () => {
      assertProperty(
        [standing(notice)],
        (before) =>
          Opt.exists(before.maybeStanding, (shown) =>
            Equal.equals(step(Msg.Expired({ id: shown.id }), before), {
              rejected: false,
              after: { ...before, maybeStanding: Opt.none() },
              commands: [],
              events: [Ev.Expired({ notice: shown.notice })],
            })),
      )
    })

    // Its timer runs only while a snackbar stands, keyed by its id: what it sends after its key went away is lost.
    test('is a defect with no snackbar standing, or for another one', () => {
      assertProperty([state, fc.nat({ max: 30 })], (before, id) => {
        fc.pre(!Opt.contains(idOf(before), id))
        expect(() => Snackbar.update(Msg.Expired({ id }))(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  test('times the snackbar standing once it is stamped, by its id and when it leaves', () => {
    assertProperty([state], (s) =>
      Equal.equals(
        Snackbar.subscriptions(s),
        Opt.match(s.maybeStanding, {
          onNone: () => [],
          onSome: ({ id, maybeUntil }) =>
            Opt.match(maybeUntil, { onNone: () => [], onSome: (leaves) => [KeyOf.Standing({ id, until: leaves })] }),
        }),
      ))
  })

  test('gives its parent the notice standing, with its id', () => {
    assertProperty(
      [state],
      (s) => Equal.equals(Snackbar.output(s), Opt.map(s.maybeStanding, ({ id, notice }) => ({ id, notice }))),
    )
  })

  test('draws the notice standing, with its id and how it entered', () => {
    assertProperty([state], (s) =>
      Equal.equals(
        Snackbar.makeViewModel(s),
        Opt.map(s.maybeStanding, ({ id, notice, entrance }) => ({ id, notice, entrance })),
      ))
  })

  test('is data: equal states, built apart, have equal view models', () => {
    fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(Snackbar.makeViewModel(one), Snackbar.makeViewModel(other))).toBe(true)
    }))
  })

  test('the arbitrary states cover every case', () => {
    const states = fc.sample(state, 1_000)
    const shown = states.flatMap((s) => Opt.toArray(s.maybeStanding))
    expect(states.some((s) => Opt.isNone(s.maybeStanding))).toBe(true)
    expect(shown.some(({ entrance }) => entrance === 'Alone')).toBe(true)
    expect(shown.some(({ entrance }) => entrance === 'AfterAnother')).toBe(true)
    expect(shown.some(({ maybeUntil }) => Opt.isNone(maybeUntil))).toBe(true)
    expect(shown.some(({ maybeUntil }) => Opt.isSome(maybeUntil))).toBe(true)
    expect(fc.sample(none<Notice>(), 10).every((s) => Opt.isNone(s.maybeStanding))).toBe(true)
  })
})

describe('Stamp', () => {
  /** When the snackbar is told to leave, read at a clock standing still, for a user who asks for `asked`. */
  const stamped = (lasting: Lasting, asked: Duration.Duration) =>
    Effect.runPromise(
      Effect.gen(function*() {
        const now = yield* Clock.monotonicTimeNanos
        const message = yield* Snackbar.runCommand(Cmd.Stamp({ id: 2, lasting }))
        return { now, message }
      }).pipe(
        Effect.provide(TestClock.layer()),
        Effect.provideService(TimeToAct, { forControls: (original) => Effect.succeed(Duration.max(original, asked)) }),
      ),
    )

  const asked = fc.integer({ min: 0, max: 120_000 }).map(Duration.millis)

  test('gives one with an action the longer of 10 seconds and the time the user asks for', () =>
    fc.assert(fc.asyncProperty(asked, async (asks) => {
      const { now, message } = await stamped('Long', asks)
      const stands = Duration.max(Duration.seconds(10), asks)
      expect(message).toEqual(Opt.some(Msg.Stamped({ id: 2, until: now + Duration.toNanosUnsafe(stands) })))
    })))

  test('gives one without an action 4 seconds, whatever the user asks for', () =>
    fc.assert(fc.asyncProperty(asked, async (asks) => {
      const { now, message } = await stamped('Short', asks)
      expect(message).toEqual(Opt.some(Msg.Stamped({ id: 2, until: now + 4_000_000_000n })))
    })))
})

describe('the timer', () => {
  /** Runs `subscription` in the background: what it has sent so far, and what it ended with (`None`: still running). */
  const listen = Effect.fnUntraced(function*(subscription: Tea.Subscription<Message>) {
    const heard: { sent: Array<Message>; ended: Opt.Option<Message> } = { sent: [], ended: Opt.none() }
    yield* Effect.forkChild(
      Channel.runForEach(subscription, (value) => Effect.sync(() => heard.sent.push(value))).pipe(
        Effect.tap((done) => Effect.sync(() => (heard.ended = Opt.some(done)))),
      ),
    )
    yield* Effect.yieldNow
    return heard
  })

  const run = <A>(effect: Effect.Effect<A>) => Effect.runPromise(Effect.provide(effect, TestClock.layer()))

  test('ends with Expired once the clock passes when the snackbar leaves, sending nothing before', () =>
    run(Effect.gen(function*() {
      const leaves = (yield* Clock.monotonicTimeNanos) + 4_000_000_000n
      const heard = yield* listen(Snackbar.listen(KeyOf.Standing({ id: 3, until: leaves })))
      yield* TestClock.adjust('3999 millis')
      expect(Opt.isNone(heard.ended)).toBe(true)
      yield* TestClock.adjust('1 millis')
      expect(heard.sent).toEqual([])
      expect(heard.ended).toEqual(Opt.some(Msg.Expired({ id: 3 })))
    })))

  // Hidden under another page past its end, it leaves as soon as the page is back.
  test('ends with Expired at once when the snackbar was to leave already', () =>
    run(Effect.gen(function*() {
      yield* TestClock.adjust('10 seconds')
      const leaves = (yield* Clock.monotonicTimeNanos) - 2_000_000_000n
      const heard = yield* listen(Snackbar.listen(KeyOf.Standing({ id: 5, until: leaves })))
      expect(heard.sent).toEqual([])
      expect(heard.ended).toEqual(Opt.some(Msg.Expired({ id: 5 })))
    })))

  test('ends with Expired after only what is left when the snackbar has stood part of its time', () =>
    run(Effect.gen(function*() {
      const leaves = (yield* Clock.monotonicTimeNanos) + 4_000_000_000n
      yield* TestClock.adjust('3 seconds')
      const heard = yield* listen(Snackbar.listen(KeyOf.Standing({ id: 4, until: leaves })))
      yield* TestClock.adjust('999 millis')
      expect(Opt.isNone(heard.ended)).toBe(true)
      yield* TestClock.adjust('1 millis')
      expect(heard.ended).toEqual(Opt.some(Msg.Expired({ id: 4 })))
    })))

  /** The clock of the test, its time of day `hours` ahead: it was set, and as much time has gone by as before. */
  const clockPut = (hours: number) =>
    Effect.map(Clock.Clock, (clock): Clock.Clock => {
      const millis = () => clock.currentTimeMillisUnsafe() + hours * 3_600_000
      const nanos = () => clock.currentTimeNanosUnsafe() + BigInt(hours) * 3_600_000_000_000n
      return {
        ...clock,
        currentTimeMillisUnsafe: millis,
        currentTimeMillis: Effect.sync(millis),
        currentTimeNanosUnsafe: nanos,
        currentTimeNanos: Effect.sync(nanos),
      }
    })

  // Its page hidden, the timer stops: it starts again as the page is back.
  for (const [put, hours] of [['forward', 1], ['back', -1]] as const) {
    test(`ends with Expired after only what is left when the clock was put ${put} while the snackbar's page was hidden`, () =>
      run(Effect.gen(function*() {
        yield* TestClock.adjust('1 day')
        const shown = told(Snackbar.init.state, Ext.Told({ notice: 'SaveFailed', lasting: 'Short' })).state
        const stamped = yield* Snackbar.runCommand(Cmd.Stamp({ id: 0, lasting: 'Short' })).pipe(
          Effect.provideService(TimeToAct, { forControls: Effect.succeed }),
        )
        const { after } = step(Opt.getOrThrow(stamped), shown)
        yield* TestClock.adjust('3 seconds')
        const heard = yield* listen(Snackbar.listen(Arr.getUnsafe(Snackbar.subscriptions(after), 0))).pipe(
          Effect.provideServiceEffect(Clock.Clock, clockPut(hours)),
        )
        yield* TestClock.adjust('999 millis')
        expect(Opt.isNone(heard.ended)).toBe(true)
        yield* TestClock.adjust('1 millis')
        expect(heard.ended).toEqual(Opt.some(Msg.Expired({ id: 0 })))
      })))
  }
})
