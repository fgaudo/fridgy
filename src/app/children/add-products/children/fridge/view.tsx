import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { View as Box, StyleSheet, Text } from 'react-native'
import Animated, {
  type EntryAnimationsValues,
  Keyframe,
  type LayoutAnimation,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import type { Product } from '#domain/product.ts'
import * as Day from '#libs/dates/day.ts'
import { memoized, type View } from '#libs/tea-react/tea-react.ts'
import type { CategoryIcon } from '#material/category-icon.tsx'
import { type Disc, productDisc } from '#material/product-disc.tsx'
import { color, duration, easing, shape } from '#styles'
import type { Due, Message, Model } from './program.ts'

// No weekday: a date read off a package has none.
const formatDay = (date: Day.Day) => Day.format(date, { day: 'numeric', month: 'short', year: 'numeric' })

// The fridge's outline, which its parts overlap.
const border = 2

const styles = StyleSheet.create({
  // Heard, not seen: the product's flight shows what was added.
  announcement: { position: 'absolute', opacity: 0 },
  layer: StyleSheet.absoluteFill,
  // Material's scrim.
  scrim: { ...StyleSheet.absoluteFill, opacity: 0.32, backgroundColor: color.scrim },
  // Centred in the window, whatever the keyboard does under it.
  stage: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  fridge: { height: 144, aspectRatio: 5 / 8 },
  freezer: {
    flex: 1,
    borderWidth: border,
    borderTopLeftRadius: shape.small,
    borderTopRightRadius: shape.small,
    borderColor: color.primary,
    backgroundColor: color.primaryContainer,
  },
  compartment: {
    flex: 2,
    marginTop: -border,
    borderWidth: border,
    borderBottomLeftRadius: shape.small,
    borderBottomRightRadius: shape.small,
    borderColor: color.primary,
    // Lit: the lightest of the surfaces, under any disc.
    backgroundColor: color.surfaceContainerLowest,
  },
  // Over the compartment's border, hinged on its right.
  door: {
    position: 'absolute',
    top: -border,
    right: -border,
    bottom: -border,
    left: -border,
    borderWidth: border,
    borderBottomLeftRadius: shape.small,
    borderBottomRightRadius: shape.small,
    borderColor: color.primary,
    backgroundColor: color.primaryContainer,
    transformOrigin: 'right',
  },
  handle: {
    position: 'absolute',
    top: 12,
    left: 12,
    width: 6,
    height: 24,
    borderRadius: shape.full,
    backgroundColor: color.onPrimaryContainer,
  },
  doorHandle: { top: 18, height: 36 },
  slot: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Where the disc rests, inside: the flight ends there, and never shows it.
  disc: { opacity: 0, transform: [{ scale: 0.2 }] },
})

// The product entering the fridge (`docs/product-flight.md`). The scrim darkens the page as the fridge appears, its
// door opening, and the product's disc comes in from the left edge and shrinks into it. The door closes behind it,
// and the layer fades.
const scrimAppearing = new Keyframe({
  0: { opacity: 0 },
  100: { opacity: 0.32, easing: easing.standardDecelerate },
}).duration(duration.short4)

const fridgeAppearing = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.emphasizedDecelerate },
}).duration(duration.short4)

const layerLeaving = new Keyframe({
  0: { opacity: 1 },
  100: { opacity: 0, easing: easing.standardAccelerate },
}).duration(duration.short4)

// The door turns out of the fridge, in a perspective.
const doorClosed = [{ perspective: 450 }, { rotateY: '0deg' }]

const doorOpen = [{ perspective: 450 }, { rotateY: '100deg' }]

// As the fridge appears.
const doorOpening = new Keyframe({
  0: { transform: doorClosed },
  100: { transform: doorOpen, easing: easing.standard },
}).duration(duration.short4)

const doorClosing = new Keyframe({
  0: { transform: doorOpen },
  100: { transform: doorClosed, easing: easing.standard },
}).duration(duration.short3)

/**
 * The disc's flight into the compartment, where it shrinks and fades in the last `short3`. It starts a window's width
 * to the left, past the edge: its global origin reads 0 when the fridge mounts with it. It sets off while the
 * fridge appears.
 */
const flight = (values: EntryAnimationsValues): LayoutAnimation => {
  'worklet'
  const delay = duration.short2
  const shrinking = delay + duration.medium4 - duration.short3
  const shrink = { duration: duration.short3, easing: easing.emphasizedAccelerate }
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
            withTiming(0, { duration: duration.medium4, easing: easing.emphasizedDecelerate }),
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

const discOf = (due: Due, icon: CategoryIcon) =>
  Match.valueTags(due, {
    Never: (): Disc => ({ _tag: 'Undated', icon }),
    Now: (): Disc => ({ _tag: 'Due', urgency: 'Now', icon }),
    Soon: (): Disc => ({ _tag: 'Due', urgency: 'Soon', icon }),
    Later: (): Disc => ({ _tag: 'Due', urgency: 'Later', icon }),
  })

/** A product's disc, as Home's list draws it, without its ring: its category's icon, or the generic one. */
const disc = (due: Due, { maybeCategory }: Product) => (
  <Animated.View entering={flight} style={styles.disc}>
    {productDisc(discOf(due, Opt.getOrElse(maybeCategory, (): CategoryIcon => 'generic')))}
  </Animated.View>
)

/**
 * The layer over the page, while a product enters the fridge: the scrim, which takes every touch, and the fridge in the
 * middle of the window. The product's disc flies into its compartment, between the inside and the door. The door is
 * drawn anew as the fridge starts closing, which plays its closing.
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
          <Box style={styles.freezer}>
            <Box style={styles.handle} />
          </Box>
          <Box style={styles.compartment}>
            {model._tag === 'Open'
              ? <Box key='product' style={styles.slot}>{disc(model.due, model.product)}</Box>
              : null}
            <Animated.View
              key={model._tag}
              entering={model._tag === 'Open' ? doorOpening : doorClosing}
              style={[styles.door, { transform: model._tag === 'Open' ? doorOpen : doorClosed }]}
            >
              <Box style={[styles.handle, styles.doorHandle]} />
            </Animated.View>
          </Box>
        </Animated.View>
      </Box>
    </Animated.View>
  )

/**
 * The announcement of the product added, and the layer, as siblings for the page to place over the whole window, which
 * they fill. It sends nothing.
 */
export const view: View<Model, Message> = memoized((model) => (
  <>
    {announcement(model)}
    {layer(model)}
  </>
))
