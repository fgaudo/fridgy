import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import { BackHandler } from 'react-native'
import { BackButton, observed } from './back-button.ts'
import NativeBackButton from './NativeBackButton.ts'

/**
 * Android's back button, through React Native's dispatcher: a press is the app's while the button is held, and
 * otherwise the platform's, which leaves the app. The app's native module tells Android which, before a gesture
 * starts, so that Android previews the way out.
 */
export const layer = Layer.effect(
  BackButton,
  Effect.gen(function*() {
    // The handler answers React Native synchronously whether the press is the app's. A press that comes after a
    // release, from a callback the native module has not taken away yet, is answered no, and React Native leaves.
    let isHeld = false
    const { presses, press } = yield* observed(
      Effect.sync(() => {
        isHeld = true
        NativeBackButton.hold()
      }),
      Effect.sync(() => {
        isHeld = false
        NativeBackButton.release()
      }),
    )
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        BackHandler.addEventListener('hardwareBackPress', () => {
          if (isHeld) press()
          return isHeld
        })
      ),
      (subscription) => Effect.sync(() => subscription.remove()),
    )
    return { presses }
  }),
)
