// The spec of the native module (`LongPressModule.kt`), from which React Native's codegen writes its Java
// interface: the codegen reads the file's name and its shape.
import { type CodegenTypes, type TurboModule, TurboModuleRegistry } from 'react-native'

export interface Spec extends TurboModule {
  /** How long a press is held before it is a long press, in milliseconds: the system's setting. */
  getDelay(): number
  /** The setting changed: its new value, in milliseconds. */
  readonly onDelayChanged: CodegenTypes.EventEmitter<number>
}

export default TurboModuleRegistry.getEnforcing<Spec>('LongPress')
