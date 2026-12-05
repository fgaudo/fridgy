// The spec of the scrim under the pages over another, which Android draws (`BackPreviewScrimView.kt`). React Native's
// codegen writes its interface from it: the codegen reads the file's name and its shape.
import { type CodegenTypes, type ColorValue, codegenNativeComponent, type ViewProps } from 'react-native'

export interface NativeProps extends ViewProps {
  /** Whether a back gesture previews the leaving of the page it holds. */
  previews: boolean
  scrimColor: ColorValue
  /** The scrim's opacity at the gesture's end, from 0 to 1. */
  scrimOpacity: CodegenTypes.Float
  /** How long a preview that is no more takes to come back to rest, in ms. */
  restDuration: CodegenTypes.Int32
  /** Its curve, as a cubic Bézier's control points. */
  restEasing: ReadonlyArray<CodegenTypes.Float>
  /** How long the scrim takes to fade once the gesture is released, in ms: the page's exit. */
  leaveDuration: CodegenTypes.Int32
  /** Its curve, as a cubic Bézier's control points. */
  leaveEasing: ReadonlyArray<CodegenTypes.Float>
}

/** A view that holds the pages, and darkens what lies under them as a back gesture previews a page's leaving. */
export default codegenNativeComponent<NativeProps>('BackPreviewScrim')
