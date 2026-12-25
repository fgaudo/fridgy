import { createContext, type ReactNode, useContext, useState } from 'react'
import { type ColorValue, type StyleProp, StyleSheet, type ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import KeyboardInsets from './KeyboardInsetsNativeComponent.ts'

// The bottom is held clear of the keyboard or of the navigation bar, whichever reaches further up: the keyboard's
// inset is the window's own, and covers the bar. The other edges only keep clear of their bar.
const bottomEdge = { top: 'off', right: 'off', bottom: 'maximum', left: 'off' } as const

const otherEdges = { top: 'additive', right: 'additive', bottom: 'off', left: 'additive' } as const

const styles = StyleSheet.create({
  inside: { flex: 1 },
  // In the window, whose frames it hears, and in nothing's way.
  reader: { position: 'absolute', width: 0, height: 0 },
})

const KeyboardInset = createContext(0)

/**
 * What keeps the keyboard's inset for every `keyboardFrame` under it, mounted once, around the app. An activity
 * recreated mounts it anew: it starts at 0, and is told the inset there is with its first frame.
 */
export const KeyboardInsetProvider = ({ children }: Readonly<{ children: ReactNode }>) => {
  const [inset, setInset] = useState(0)
  return (
    <KeyboardInset value={inset}>
      <KeyboardInsets style={styles.reader} onInsetChange={(event) => setInset(event.nativeEvent.inset)} />
      {children}
    </KeyboardInset>
  )
}

type KeyboardFrameProps = Readonly<{
  bottomColor?: ColorValue
  insideColor?: ColorValue
  pointerEvents?: 'box-none'
  style: StyleProp<ViewStyle>
  children: ReactNode
}>

const KeyboardFrame = ({ bottomColor, insideColor, pointerEvents, style, children }: KeyboardFrameProps) => {
  const keyboardInset = useContext(KeyboardInset)
  return (
    <SafeAreaView
      edges={bottomEdge}
      pointerEvents={pointerEvents}
      style={[style, { paddingBottom: keyboardInset, backgroundColor: bottomColor }]}
    >
      <SafeAreaView
        edges={otherEdges}
        pointerEvents={pointerEvents}
        style={[styles.inside, { backgroundColor: insideColor }]}
      >
        {children}
      </SafeAreaView>
    </SafeAreaView>
  )
}

/**
 * A page's frame that keeps clear of the keyboard and of the system bars (the `views` skill, "Messages"). What it
 * keeps clear of at the bottom is drawn in `bottomColor`, and what it holds on `insideColor`. Where it stands is the
 * page's (`style`).
 */
export const keyboardFrame = (props: KeyboardFrameProps) => <KeyboardFrame {...props} />
