// The spec of the native module (`BackButtonModule.kt`), from which React Native's codegen writes its Java
// interface: the codegen reads the file's name and its shape.
import { type TurboModule, TurboModuleRegistry } from 'react-native'

export interface Spec extends TurboModule {
  /** The app takes the button: from Android 16, its press and its gesture are the app's, and Android previews nothing. */
  hold(): void
  /** The platform takes the button back: from Android 16, a gesture previews the way out of the app. */
  release(): void
}

export default TurboModuleRegistry.getEnforcing<Spec>('BackButton')
