import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import { Keyboard as ReactNativeKeyboard } from 'react-native'
import { Keyboard } from './keyboard.ts'

/** React Native's: it takes the focus from the field that has it, and Android then closes the keyboard. */
export const layer = Layer.succeed(Keyboard, { dismiss: Effect.sync(() => ReactNativeKeyboard.dismiss()) })
