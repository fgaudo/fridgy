// The spec of the view that reads the window's inset of the keyboard, on Android (`KeyboardInsetsView.kt`). React
// Native's codegen writes its interface from it: the codegen reads the file's name and its shape.
import { type CodegenTypes, codegenNativeComponent, type ViewProps } from 'react-native'

/** How far the keyboard covers the window's bottom, in dp, the navigation bar it hides included. */
type InsetChange = Readonly<{ inset: CodegenTypes.Double }>

export interface NativeProps extends ViewProps {
  /** Called with the inset found at first, then with each other one, as the keyboard starts to move. */
  onInsetChange: CodegenTypes.DirectEventHandler<InsetChange>
}

/** A view that draws nothing. */
export default codegenNativeComponent<NativeProps>('KeyboardInsets')
