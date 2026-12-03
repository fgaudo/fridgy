import * as Opt from 'effect/Option'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import Animated, {
  type EntryAnimationsValues,
  Keyframe,
  type LayoutAnimation,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import type { Product } from '#domain/product.ts'
import * as Day from '#libs/dates/day.ts'
import type { View } from '#libs/tea-react/tea-react.ts'
import { color, duration, easing, shape, type } from '#styles'
import type { Due, Message, Model } from './program.ts'

// No weekday: a date read off a package has none.
const formatDay = (date: Day.Day) => Day.format(date, { day: 'numeric', month: 'short', year: 'numeric' })

const styles = StyleSheet.create({
  // Heard, not seen: the product's flight shows what was added.
  announcement: { position: 'absolute', opacity: 0 },
  layer: StyleSheet.absoluteFill,
  // Material's scrim.
  scrim: { ...StyleSheet.absoluteFill, opacity: 0.32, backgroundColor: color.scrim },
  // Centred in the window, whatever the keyboard does under it.
  stage: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  fridge: { height: 96, aspectRatio: 5 / 8, transformOrigin: 'bottom' },
  body: { flex: 1, transformOrigin: 'bottom' },
  freezer: {
    flex: 1,
    borderWidth: 1.5,
    borderTopLeftRadius: shape.small,
    borderTopRightRadius: shape.small,
    borderColor: color.primary,
    backgroundColor: color.primaryContainer,
  },
  compartment: {
    flex: 2,
    marginTop: -1.5,
    borderWidth: 1.5,
    borderBottomLeftRadius: shape.small,
    borderBottomRightRadius: shape.small,
    borderColor: color.primary,
    // Lit: the lightest of the surfaces, under any disc.
    backgroundColor: color.surfaceContainerLowest,
  },
  // Over the compartment's border, hinged on its right.
  door: {
    position: 'absolute',
    top: -1.5,
    right: -1.5,
    bottom: -1.5,
    left: -1.5,
    borderWidth: 1.5,
    borderBottomLeftRadius: shape.small,
    borderBottomRightRadius: shape.small,
    borderColor: color.primary,
    backgroundColor: color.primaryContainer,
    transformOrigin: 'right',
  },
  handle: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 4,
    height: 16,
    borderRadius: shape.full,
    backgroundColor: color.onPrimaryContainer,
  },
  doorHandle: { top: 12, height: 24 },
  slot: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Home's disc, without its ring. Where it rests, inside: the flight ends there, and never shows it.
  disc: {
    width: 40,
    height: 40,
    borderRadius: shape.full,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0,
    transform: [{ scale: 0.2 }],
  },
  discDay: { ...type.titleSmall, lineHeight: 16 },
  discMonth: { ...type.labelSmall, lineHeight: 12 },
})

// The product entering the fridge (`docs/product-flight.md`). The scrim darkens the page, the fridge appears, its door
// opens, the product's disc comes in from the left edge and shrinks into it. The door closes behind it, the fridge
// settles, and the layer fades.
const scrimAppearing = new Keyframe({
  0: { opacity: 0 },
  100: { opacity: 0.32, easing: easing.standardDecelerate },
}).duration(duration.medium2)

const fridgeAppearing = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.emphasizedDecelerate },
}).duration(duration.medium2)

const layerLeaving = new Keyframe({
  0: { opacity: 1 },
  100: { opacity: 0, easing: easing.standardAccelerate },
}).duration(duration.short4)

const fridgeSettling = new Keyframe({
  0: { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
  30: { transform: [{ translateY: -6 }, { rotate: '-3deg' }], easing: easing.standard },
  65: { transform: [{ translateY: 0 }, { rotate: '2deg' }], easing: easing.standard },
  100: { transform: [{ translateY: 0 }, { rotate: '0deg' }], easing: easing.standard },
})
  .delay(duration.short4)
  .duration(duration.medium1)

// The door turns out of the fridge, in a perspective.
const doorClosed = [{ perspective: 300 }, { rotateY: '0deg' }]

const doorOpen = [{ perspective: 300 }, { rotateY: '100deg' }]

// Once the fridge has appeared.
const doorOpening = new Keyframe({
  0: { transform: doorClosed },
  100: { transform: doorOpen, easing: easing.standard },
})
  .delay(duration.medium2)
  .duration(duration.short4)

const doorClosing = new Keyframe({
  0: { transform: doorOpen },
  100: { transform: doorClosed, easing: easing.standard },
}).duration(duration.short4)

/**
 * The disc's flight into the compartment, where it shrinks and fades in the last `short4`. It starts a window's width
 * to the left, past the edge: its global origin reads 0 when the fridge mounts with it. It waits for the fridge to
 * appear.
 */
const flight = (values: EntryAnimationsValues): LayoutAnimation => {
  'worklet'
  const delay = duration.medium2
  const shrinking = delay + duration.long2 - duration.short4
  const shrink = { duration: duration.short4, easing: easing.emphasizedAccelerate }
  return {
    initialValues: {
      opacity: 1,
      transform: [{ translateX: -values.windowWidth }, { scale: 1 }],
    },
    animations: {
      opacity: withDelay(shrinking, withTiming(0, shrink)),
      transform: [
        {
          translateX: withDelay(
            delay,
            withTiming(0, { duration: duration.long2, easing: easing.emphasizedDecelerate }),
          ),
        },
        { scale: withDelay(shrinking, withTiming(0.2, shrink)) },
      ],
    },
  }
}

/** The product added, heard by a screen reader from a live region, which is announced when its text changes. */
const announcement = (model: Model) => (
  <Text accessibilityLiveRegion='polite' style={styles.announcement}>
    {model._tag === 'Away' ? '' : announced(model.product)}
  </Text>
)

const announced = ({ name, maybeExpirationDate }: Product) =>
  `${name} added. ${
    Opt.match(maybeExpirationDate, {
      onNone: () => 'No expiration',
      onSome: (date) => `Expires ${formatDay(date)}`,
    })
  }`

type Colors = Readonly<{ fill: ColorValue; text: ColorValue }>

/** The colors of Home's disc, by when the product is due (`docs/freshness.md`). */
const dueColors: Readonly<Record<Due['_tag'], Colors>> = {
  Never: { fill: color.surfaceContainerHighest, text: color.onSurface },
  Now: { fill: color.errorContainer, text: color.onErrorContainer },
  Soon: { fill: color.primaryContainer, text: color.onPrimaryContainer },
  Later: { fill: color.tertiaryContainer, text: color.onTertiaryContainer },
}

/**
 * A product's disc, as Home's list draws it: its expiration day and month, or an infinity sign when it never ends. Its
 * text keeps its size whatever the font, as Home's does.
 */
const disc = (due: Due) => {
  const { fill, text } = dueColors[due._tag]
  return (
    <Animated.View entering={flight} style={[styles.disc, { backgroundColor: fill }]}>
      {due._tag === 'Never'
        ? <Text allowFontScaling={false} style={[type.titleMedium, { color: text }]}>∞</Text>
        : [
          <Text key='day' allowFontScaling={false} style={[styles.discDay, { color: text }]}>
            {Day.toParts(due.expirationDate).day}
          </Text>,
          <Text key='month' allowFontScaling={false} style={[styles.discMonth, { color: text }]}>
            {Day.format(due.expirationDate, { month: 'short' })}
          </Text>,
        ]}
    </Animated.View>
  )
}

/**
 * The layer over the page, while a product enters the fridge: the scrim, which takes every touch, and the fridge in the
 * middle of the window. The product's disc flies into its compartment, between the inside and the door. The fridge's
 * body is drawn anew as it starts closing, which plays the settle.
 */
const layer = (model: Model) =>
  model._tag === 'Away' ? null : (
    <Animated.View key={`layer-${model.visit}`} exiting={layerLeaving} style={styles.layer}>
      <Animated.View entering={scrimAppearing} style={styles.scrim} />
      <Box
        pointerEvents='none'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        style={styles.stage}
      >
        <Animated.View entering={fridgeAppearing} style={styles.fridge}>
          <Animated.View
            key={model._tag}
            {...(model._tag === 'Closing' ? { entering: fridgeSettling } : {})}
            style={styles.body}
          >
            <Box style={styles.freezer}>
              <Box style={styles.handle} />
            </Box>
            <Box style={styles.compartment}>
              {model._tag === 'Open' ? <Box key='product' style={styles.slot}>{disc(model.due)}</Box> : null}
              <Animated.View
                entering={model._tag === 'Open' ? doorOpening : doorClosing}
                style={[styles.door, { transform: model._tag === 'Open' ? doorOpen : doorClosed }]}
              >
                <Box style={[styles.handle, styles.doorHandle]} />
              </Animated.View>
            </Box>
          </Animated.View>
        </Animated.View>
      </Box>
    </Animated.View>
  )

/**
 * The announcement of the product added, and the layer, as siblings for the page to place over the whole window, which
 * they fill. It sends nothing.
 */
export const view: View<Model, Message> = (model) => (
  <>
    {announcement(model)}
    {layer(model)}
  </>
)
