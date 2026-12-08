import { BackHandler } from 'react-native'
import type { Platform } from './back-button.ts'
import NativeBackButton from './NativeBackButton.ts'

/**
 * Android's back button, through React Native's dispatcher, whose listener answers whether a press is the app's: when
 * it is not, React Native leaves. The app's native module tells Android which, before a gesture starts, so that
 * Android previews the way out.
 */
export const platform: Platform = {
  hold: () => NativeBackButton.hold(),
  release: () => NativeBackButton.release(),
  listen: (isTaken) => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', isTaken)
    return () => subscription.remove()
  },
}
