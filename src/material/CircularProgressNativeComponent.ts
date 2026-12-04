// The spec of Material's determinate circular progress indicator, which Android draws (`CircularProgressView.kt`).
// React Native's codegen writes its interface from it: the codegen reads the file's name and its shape.
import { type CodegenTypes, type ColorValue, codegenNativeComponent, type ViewProps } from 'react-native'

export interface NativeProps extends ViewProps {
  /** The share drawn by the active indicator, from 0 to 1. */
  progress: CodegenTypes.Float
  indicatorColor: ColorValue
  trackColor: ColorValue
  /** The stroke's width, in dp. */
  thickness: CodegenTypes.Float
}

/** A track around the view's frame, and an arc on it from twelve o'clock, clockwise, with round caps. */
export default codegenNativeComponent<NativeProps>('CircularProgress')
