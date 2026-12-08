// The app on Android, through React Native: op-sqlite as the storage, `fetch` as the HTTP client of the lookup on
// Open Food Facts, Android's back button, camera, vibrator, keyboard, long press, links and time to take action, drawn by React, and the screen a
// crash leaves.
import * as Tea from '@fgaudo/effect-tea'
import * as Cause from 'effect/Cause'
import * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as FetchHttpClient from 'effect/http/FetchHttpClient'
import * as Layer from 'effect/Layer'
import * as References from 'effect/References'
import { AppRegistry, StyleSheet } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import * as AppLayer from '#app/layer.ts'
import * as App from '#app/program.ts'
import { view } from '#app/view.tsx'
import * as BackButtonReactNative from '#infrastructure/back-button/back-button.react-native.ts'
import * as BackButton from '#infrastructure/back-button/back-button.ts'
import * as BarcodeCameraReactNative from '#infrastructure/barcode-camera/barcode-camera.react-native.ts'
import * as HapticsReactNative from '#infrastructure/haptics/haptics.react-native.ts'
import * as KeyboardReactNative from '#infrastructure/keyboard/keyboard.react-native.ts'
import * as LinksReactNative from '#infrastructure/links/links.react-native.ts'
import * as LongPressReactNative from '#infrastructure/long-press/long-press.react-native.ts'
import * as ProductLookupOpenFoodFacts from '#infrastructure/product-lookup/product-lookup.open-food-facts.ts'
import * as SqliteOpSqlite from '#infrastructure/storage/sqlite.op-sqlite.ts'
import * as TimeToActReactNative from '#infrastructure/time-to-act/time-to-act.react-native.ts'
import * as Renderer from '#libs/tea-react/renderer.ts'
import { detail } from './crash/detail.ts'
import * as Crash from './crash/view.tsx'

const layer = Layer.mergeAll(
  Layer.mergeAll(AppLayer.layer, ProductLookupOpenFoodFacts.layer).pipe(
    Layer.provide([SqliteOpSqlite.layer, FetchHttpClient.layer]),
  ),
  BarcodeCameraReactNative.layer,
  HapticsReactNative.layer,
  KeyboardReactNative.layer,
  LongPressReactNative.layer,
  LinksReactNative.layer,
  TimeToActReactNative.layer,
  DateTime.layerCurrentZoneLocal,
  Layer.succeed(References.MinimumLogLevel, 'Info'),
)

const { Root, draw, show } = Renderer.make(view)

// The program is started here, not by effect-tea's `Host`, whose run lives as long as it is mounted. A change of the
// system's theme recreates the activity, which mounts `Root` again, and the page shown must stay.
// The program never ends by itself: an end that is not an interruption is a bug. Its cause goes to the log, and the
// crash screen takes the page's place, with the cause's text. Its button starts the program again, from its `init`, and runs it on a fresh
// layer: a restart from scratch, with no native code. A second press of it starts nothing. The back button is bound to
// the run: its end releases the button, and a restart binds it again.
const start = (): void => {
  let hasRestarted = false
  const restart = () => {
    if (hasRestarted) return
    hasRestarted = true
    start()
  }
  const { app, run } = Tea.start(App.program)
  draw(app)
  Effect.runFork(
    BackButton.bound(app, BackButtonReactNative.platform).pipe(
      Effect.andThen(run),
      Effect.scoped,
      Effect.provide(layer),
      Effect.tapCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.void
          : Effect.logError('The app crashed', cause).pipe(
            Effect.andThen(Effect.sync(() => show(Crash.view(detail(cause), restart)))),
          )
      ),
    ),
  )
}

start()

// One provider measures the system bars and the other the keyboard, which the pages keep clear of. The app draws
// under both bars (`edgeToEdgeEnabled` in `android/gradle.properties`): the keyboard's height is then the window's
// own inset, the navigation bar it hides included, and a page keeps clear of the larger of the two. Edge to edge,
// the keyboard's provider takes both bars as translucent and never pads the content itself, as the pages do; it
// warns when told so again by its props. Gesture Handler's root runs every button,
// and lets each key of the date's keypad follow its own finger (`docs/date-entry.md`).
AppRegistry.registerComponent(
  'Fridgy',
  () => () => (
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <Root />
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  ),
)
