import * as Context from 'effect/Context'
import type * as Duration from 'effect/Duration'
import type * as Effect from 'effect/Effect'

/**
 * Android's "Time to take action": how long the user asks a control that leaves by itself to stay. A snackbar with
 * an action is one.
 */
export class TimeToAct extends Context.Service<
  TimeToAct,
  {
    /** The longer of `original` and the user's time to take action. Read anew each time: the setting may change. */
    readonly forControls: (original: Duration.Duration) => Effect.Effect<Duration.Duration>
  }
>()('0b7479f22bee9257') {}
