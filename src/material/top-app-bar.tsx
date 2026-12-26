import { type ReactNode, useState } from 'react'
import {
  View as Box,
  type ColorValue,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  Text,
} from 'react-native'
import type { Control } from '#libs/tea-react/control.ts'
import { color, type } from '#styles'
import { iconButton } from './icon-button.tsx'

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
 * Material's small top app bar, 64dp, taller when its text grows with the font: an optional leading icon button, the
 * title, and an optional trailing one.
 */
export const topAppBar = (
  { leading, title, trailing, containerColor }: Readonly<{
    leading?: ReactNode
    title: ReactNode
    trailing?: ReactNode
    containerColor?: ColorValue
  }>,
) => (
  <Box style={[styles.bar, { backgroundColor: containerColor }]}>
    {leading}
    <Box style={leading === undefined ? styles.titleFirst : styles.title}>{title}</Box>
    {trailing}
  </Box>
)

/** What a scroll view's `onScroll` calls. */
export type OnScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => void

type ScrolledUnderProps = Readonly<{
  /** The bar, drawn on the container it is given. */
  bar: (containerColor: ColorValue) => ReactNode
  /** What scrolls under the bar, whose scroll view calls `onScroll`. */
  content: (onScroll: OnScroll) => ReactNode
}>

// Whether the content is scrolled under the bar belongs to its scroll view, as the offset does: it is kept here, and
// mounted and dropped with the scroll view. An activity recreated mounts both anew at the top, and sends no scroll
// event. A content that gets shorter, which Android scrolls back, sends one (`docs/motion.md`, "A top app bar over
// what scrolls").
const ScrolledUnder = ({ bar, content }: ScrolledUnderProps) => {
  const [isScrolledUnder, setScrolledUnder] = useState(false)
  return (
    <>
      {bar(isScrolledUnder ? color.surfaceContainer : color.surface)}
      {content((event) => setScrolledUnder(event.nativeEvent.contentOffset.y > 0))}
    </>
  )
}

/**
 * Material's top app bar over what scrolls under it: the bar on the surface while the content is at its top, on
 * `surfaceContainer` once the content scrolls under it.
 */
export const scrolledUnder = (props: ScrolledUnderProps) => <ScrolledUnder {...props} />

/** The bar's title, the page's header, on one line. */
export const topAppBarTitle = (text: string) => (
  <Text accessibilityRole='header' numberOfLines={1} style={[styles.titleText, { color: color.onSurface }]}>
    {text}
  </Text>
)

/** The top app bar of Material's full-screen dialog: its close button and its title. */
export const dialogTopAppBar = (
  { title, close, containerColor }: Readonly<{
    title: string
    close: Control<() => void>
    containerColor: ColorValue
  }>,
) =>
  topAppBar({
    leading: iconButton({ icon: 'close', label: 'Close', tint: 'onSurface', press: close }),
    title: topAppBarTitle(title),
    containerColor,
  })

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
