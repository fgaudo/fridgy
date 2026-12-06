import { type ReactNode, useState } from 'react'
import { type NativeScrollEvent, StyleSheet, Text } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated'
import { color, duration, easing, elevation, icon, pressed, shape, type } from '#styles'
import type { OnScroll } from './top-app-bar.tsx'

const styles = StyleSheet.create({
  fab: {
    overflow: 'hidden',
    borderRadius: shape.large,
    backgroundColor: color.primaryContainer,
    elevation: elevation.level3,
  },
  content: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  label: { ...type.labelLarge, marginLeft: 12, color: color.onPrimaryContainer },
})

const labelEntering = FadeIn.duration(duration.short4).easing(easing.standardDecelerate).delay(duration.short2)

const labelExiting = FadeOut.duration(duration.short2).easing(easing.standardAccelerate)

const growing = LinearTransition.duration(duration.medium4).easing(easing.emphasizedDecelerate)

const shrinking = LinearTransition.duration(duration.short4).easing(easing.emphasizedAccelerate)

/**
 * Material's extended FAB: an icon and its label, or the icon alone while it is not extended. Its width follows by a
 * layout transition of its own: whatever holds it keeps its size, or the FAB jumps before it moves.
 */
export const extendedFab = (
  { icon: name, label, isExtended, onPress }: Readonly<
    { icon: string; label: string; isExtended: boolean; onPress: () => void }
  >,
) => (
  <Animated.View layout={isExtended ? growing : shrinking} style={styles.fab}>
    <Touchable
      accessibilityRole='button'
      accessibilityLabel={label}
      androidRipple={{ color: pressed.onPrimaryContainer }}
      style={styles.content}
      onPress={onPress}
    >
      {icon(name, color.onPrimaryContainer)}
      {isExtended
        ? (
          <Animated.View key='label' entering={labelEntering} exiting={labelExiting}>
            <Text numberOfLines={1} style={styles.label}>{label}</Text>
          </Animated.View>
        )
        : null}
    </Touchable>
  </Animated.View>
)

// In dp a millisecond, as React Native gives a scroll's speed. A finger lifted from the list rolls it back slower
// than this (`docs/motion.md`, "An extended FAB over what scrolls").
const leastSpeed = 0.05

/**
 * Whether the FAB is extended after a scroll event: at the top, or after a move up. A move down shrinks it. A move
 * slower than the least speed keeps it as it is.
 */
export const isExtendedAfter = (
  isExtended: boolean,
  { contentOffset, velocity }: Pick<NativeScrollEvent, 'contentOffset' | 'velocity'>,
) =>
  contentOffset.y <= 0
    ? true
    : velocity === undefined || Math.abs(velocity.y) < leastSpeed
    ? isExtended
    : velocity.y < 0

type FabOverScrollProps = Readonly<{
  /** What scrolls, whose scroll view calls `onScroll`. */
  content: (onScroll: OnScroll) => ReactNode
  /** The FAB, extended or not. */
  fab: (isExtended: boolean) => ReactNode
}>

// Whether the FAB is extended belongs to the scroll view, as the offset does: it is kept here, and mounted and
// dropped with the scroll view. An activity recreated mounts both anew at the top. A content that gets shorter than
// the screen sends a scroll event at the top (`docs/motion.md`, "An extended FAB over what scrolls").
const FabOverScroll = ({ content, fab }: FabOverScrollProps) => {
  const [isExtended, setExtended] = useState(true)
  return (
    <>
      {content((event) => setExtended((was) => isExtendedAfter(was, event.nativeEvent)))}
      {fab(isExtended)}
    </>
  )
}

/**
 * Material's extended FAB over what scrolls: the icon alone once the content moves down, and extended when it moves
 * up or is at its top.
 */
export const fabOverScroll = (props: FabOverScrollProps) => <FabOverScroll {...props} />
