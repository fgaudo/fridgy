import type * as Tea from '@fgaudo/effect-tea'
import * as Channel from 'effect/Channel'
import * as DateTime from 'effect/DateTime'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Opt from 'effect/Option'

/**
 * A clock: it sends the current time, in the `CurrentTimeZone`, at once, then again once `interval` has passed since
 * the last time sent, or once the clock is before it, and never ends. It reads the time every second, so `interval`
 * counts in whole seconds. The first tick is immediate because a clock is wanted for the time now, not one interval
 * from now.
 */
export const every = <Message>(
  interval: Duration.Input,
  toMessage: (now: DateTime.Zoned) => Message,
): Tea.Subscription<Message, DateTime.CurrentTimeZone> =>
  Channel.unwrap(Effect.sync(() => {
    let maybeLast = Opt.none<DateTime.Zoned>()
    const isDue = (now: DateTime.Zoned) =>
      Opt.match(maybeLast, {
        onNone: () => true,
        onSome: (last) =>
          DateTime.isLessThan(now, last)
          || DateTime.isGreaterThanOrEqualTo(now, DateTime.addDuration(last, interval)),
      })
    // Not one sleep of `interval`, which a phone's deep sleep makes late (`docs/dates.md`).
    const next = Effect.gen(function*() {
      let now = yield* DateTime.nowInCurrentZone
      while (!isDue(now)) {
        yield* Effect.sleep('1 second')
        now = yield* DateTime.nowInCurrentZone
      }
      maybeLast = Opt.some(now)
      return toMessage(now)
    })
    return Channel.forever(Channel.fromEffect(next))
  }))

/** Ends with `message` once `duration` has passed, and sends nothing before. */
export const after = <Message>(duration: Duration.Input, message: Message): Tea.Subscription<Message, never> =>
  Channel.fromEffectDone(Effect.as(Effect.sleep(duration), message))
