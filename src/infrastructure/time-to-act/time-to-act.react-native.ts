import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import { AccessibilityInfo } from 'react-native'
import { TimeToAct } from './time-to-act.ts'

/**
 * `AccessibilityManager.getRecommendedTimeoutMillis`, asked for content with controls. Its promise never rejects.
 * Without an accessibility manager it answers 0, and before Android 10 the original: the original is kept as the
 * least.
 */
export const layer = Layer.succeed(TimeToAct, {
  forControls: (original) =>
    Effect.map(
      Effect.promise(() => AccessibilityInfo.getRecommendedTimeoutMillis(Duration.toMillis(original))),
      (recommended) => Duration.max(original, Duration.millis(recommended)),
    ),
})
