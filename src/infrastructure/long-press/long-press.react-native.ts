import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Queue from 'effect/Queue'
import * as Stream from 'effect/Stream'
import * as Source from '#libs/source/source.ts'
import { LongPress } from './long-press.ts'
import NativeLongPress from './NativeLongPress.ts'

/** Android's "Touch & hold delay", read and observed by the app's native module. */
export const layer = Layer.succeed(LongPress, {
  delays: Source.fromStream(
    Stream.callback<Duration.Duration>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const subscription = NativeLongPress.onDelayChanged((millis) => {
            Queue.offerUnsafe(queue, Duration.millis(millis))
          })
          Queue.offerUnsafe(queue, Duration.millis(NativeLongPress.getDelay()))
          return subscription
        }),
        (subscription) => Effect.sync(() => subscription.remove()),
      )
    ).pipe(Stream.changes),
  ),
})
