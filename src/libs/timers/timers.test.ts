import { describe, expect, test } from 'bun:test'
import * as Channel from 'effect/Channel'
import * as Clock from 'effect/Clock'
import * as DateTime from 'effect/DateTime'
import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Opt from 'effect/Option'
import * as TestClock from 'effect/testing/TestClock'
import * as Timers from './timers.ts'

/** Runs `subscription` in the background: what it has sent so far, and what it ended with (`None`: still running). */
const listen = Effect.fnUntraced(
  function*<A, R>(subscription: Channel.Channel<A, never, A, unknown, unknown, unknown, R>) {
    const heard: { sent: Array<A>; ended: Opt.Option<A> } = { sent: [], ended: Opt.none() }
    yield* Effect.forkChild(
      Channel.runForEach(subscription, (value) => Effect.sync(() => heard.sent.push(value))).pipe(
        Effect.tap((done) => Effect.sync(() => (heard.ended = Opt.some(done)))),
      ),
    )
    yield* Effect.yieldNow
    return heard
  },
)

const tokyo = DateTime.zoneMakeNamedUnsafe('Asia/Tokyo')

const run = <A>(effect: Effect.Effect<A, never, DateTime.CurrentTimeZone>) =>
  Effect.runPromise(
    Effect.provide(effect, TestClock.layer()).pipe(Effect.provideService(DateTime.CurrentTimeZone, tokyo)),
  )

describe('every', () => {
  test('sends the time in the current zone at once, then at each interval, and does not end', () =>
    run(Effect.gen(function*() {
      const start = DateTime.setZone(yield* DateTime.now, tokyo)
      const heard = yield* listen(Timers.every('30 seconds', (now) => now))
      expect(heard.sent).toEqual([start])
      yield* TestClock.adjust('29 seconds')
      expect(heard.sent).toEqual([start])
      yield* TestClock.adjust('1 second')
      yield* TestClock.adjust('30 seconds')
      expect(heard.sent).toEqual([start, DateTime.add(start, { seconds: 30 }), DateTime.add(start, { seconds: 60 })])
      expect(Opt.isNone(heard.ended)).toBe(true)
    })))

  test('one clock listened to twice sends the time at once each time', () =>
    run(Effect.gen(function*() {
      const clock = Timers.every('30 seconds', (now) => now)
      const first = yield* listen(clock)
      yield* TestClock.adjust('5 seconds')
      const second = yield* listen(clock)
      expect(first.sent.length).toBe(1)
      expect(second.sent.length).toBe(1)
    })))

  /**
   * What `every` sends on a phone whose time is moved by `move` while its sleeps stand still: they count the time of
   * the test's clock, as React Native's timers count one that stops in deep sleep.
   */
  const listenOnPhone = Effect.fnUntraced(function*(interval: Duration.Input) {
    const awake = yield* Clock.Clock
    const phone = { ahead: 0 }
    const currentTimeMillisUnsafe = () => awake.currentTimeMillisUnsafe() + phone.ahead
    const heard = yield* listen(Timers.every(interval, DateTime.toEpochMillis)).pipe(
      Effect.provideService(Clock.Clock, {
        ...awake,
        sleep: (duration) => awake.sleep(duration),
        currentTimeMillisUnsafe,
        currentTimeMillis: Effect.sync(currentTimeMillisUnsafe),
      }),
    )
    return {
      sent: heard.sent,
      now: Effect.sync(currentTimeMillisUnsafe),
      move: (by: Duration.Input) => Effect.sync(() => (phone.ahead += Duration.toMillis(by))),
    }
  })

  test('sends the time within a second of a wake, though no sleep counted the time asleep', () =>
    run(Effect.gen(function*() {
      const { sent, now, move } = yield* listenOnPhone('30 seconds')
      yield* TestClock.adjust('5 seconds')
      expect(sent.length).toBe(1)
      yield* move('8 hours')
      yield* TestClock.adjust('1 second')
      expect(sent.length).toBe(2)
      expect(sent[1]).toBe(yield* now)
      // The interval starts again from there.
      yield* TestClock.adjust('29 seconds')
      expect(sent.length).toBe(2)
      yield* TestClock.adjust('1 second')
      expect(sent.length).toBe(3)
    })))

  test('sends the time within a second of the clock put back, and not each second after', () =>
    run(Effect.gen(function*() {
      const { sent, now, move } = yield* listenOnPhone('30 seconds')
      yield* move('-1 days')
      yield* TestClock.adjust('1 second')
      expect(sent.length).toBe(2)
      expect(sent[1]).toBe(yield* now)
      yield* TestClock.adjust('29 seconds')
      expect(sent.length).toBe(2)
    })))
})

describe('after', () => {
  test('sends nothing before the duration, and ends with its message exactly when it has passed', () =>
    run(Effect.gen(function*() {
      const heard = yield* listen(Timers.after('500 millis', 'done'))
      yield* TestClock.adjust('499 millis')
      expect(Opt.isNone(heard.ended)).toBe(true)
      yield* TestClock.adjust('1 millis')
      expect(heard.sent).toEqual([])
      expect(heard.ended).toEqual(Opt.some('done'))
    })))
})
