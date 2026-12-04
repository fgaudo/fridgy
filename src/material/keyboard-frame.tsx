import type { ReactNode } from 'react'
import { type ColorValue, type StyleProp, StyleSheet, type ViewStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

// The bottom is held clear of the keyboard or of the navigation bar, whichever reaches further up: the keyboard's
// inset is the window's own, and covers the bar. The other edges only keep clear of their bar.
const bottomEdge = { top: 'off', right: 'off', bottom: 'maximum', left: 'off' } as const

const otherEdges = { top: 'additive', right: 'additive', bottom: 'off', left: 'additive' } as const

const styles = StyleSheet.create({ inside: { flex: 1 } })

/**
 * A page's frame that keeps clear of the keyboard and of the system bars (the `views` skill, "Messages"). What it
 * keeps clear of at the bottom is drawn in `bottomColor`, and what it holds on `insideColor`. Where it stands is the
 * page's (`style`).
 */
export const keyboardFrame = (
  { keyboardInset, bottomColor, insideColor, pointerEvents, style, children }: Readonly<{
    keyboardInset: number
    bottomColor?: ColorValue
    insideColor?: ColorValue
    pointerEvents?: 'box-none'
    style: StyleProp<ViewStyle>
    children: ReactNode
  }>,
) => (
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
