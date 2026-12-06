import type { ReactNode } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import { color, type } from '#styles'

// The insets of Compose's `TopAppBar` (`AppBar.kt`, read on 4 December 2026): 4dp at each end of the bar, and 4dp
// around the title, which starts 16dp from the edge, or 56dp after a leading icon button.
const styles = StyleSheet.create({
  bar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  title: { flex: 1, paddingHorizontal: 4 },
  titleFirst: { flex: 1, paddingLeft: 12, paddingRight: 4 },
  titleText: { ...type.titleLargeEmphasized },
  subtitleText: { ...type.labelMedium },
})

/**
 * Material's small top app bar, 64dp, taller when its text grows with the font: an optional leading icon button, the title, and an optional trailing one. What is
 * drawn under them (`layers`) fills the bar, over its `containerColor`.
 */
export const topAppBar = (
  { leading, title, trailing, containerColor, layers }: Readonly<{
    leading?: ReactNode
    title: ReactNode
    trailing?: ReactNode
    containerColor?: ColorValue
    layers?: ReactNode
  }>,
) => (
  <Box style={[styles.bar, { backgroundColor: containerColor }]}>
    {layers}
    {leading}
    <Box style={leading === undefined ? styles.titleFirst : styles.title}>{title}</Box>
    {trailing}
  </Box>
)

/** The bar's title, the page's header, on one line. */
export const topAppBarTitle = (text: string) => (
  <Text accessibilityRole='header' numberOfLines={1} style={[styles.titleText, { color: color.onSurface }]}>
    {text}
  </Text>
)

/**
 * A title and a subtitle under it, on a line each, in the colors of the container they are drawn on. The title is
 * the page's header.
 */
export const topAppBarTitles = (
  { title, subtitle, tint, subtint }: Readonly<{
    title: string
    subtitle: string | undefined
    tint: ColorValue
    subtint: ColorValue
  }>,
) => [
  <Text key='title' accessibilityRole='header' numberOfLines={1} style={[styles.titleText, { color: tint }]}>
    {title}
  </Text>,
  subtitle === undefined
    ? null
    : <Text key='subtitle' numberOfLines={1} style={[styles.subtitleText, { color: subtint }]}>{subtitle}</Text>,
]
