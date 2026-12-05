// The spec of a page's surface under Android's back gesture, which Android draws (`BackPreviewSurfaceView.kt`).
// React Native's codegen writes its interface from it: the codegen reads the file's name and its shape.
import { type CodegenTypes, codegenNativeComponent, type ViewProps } from 'react-native'

export interface NativeProps extends ViewProps {
  /** Whether a back gesture previews the page's leaving. */
  previews: boolean
  /** The corners' radius at the gesture's end, in dp. */
  cornerRadius: CodegenTypes.Float
  /** How long a preview that is no more takes to come back to rest, in ms. */
  restDuration: CodegenTypes.Int32
  /** Its curve, as a cubic Bézier's control points. */
  restEasing: ReadonlyArray<CodegenTypes.Float>
}

/** A view around the page, which shrinks over the page under it as a back gesture previews the page's leaving. */
export default codegenNativeComponent<NativeProps>('BackPreviewSurface')
