import type * as Data from 'effect/Data'
import * as Match from 'effect/Match'
import { View as Box, type ColorValue, StyleSheet } from 'react-native'
import { color, icon, shape } from '#styles'
import CircularProgress from './CircularProgressNativeComponent.ts'
import { type CategoryIcon, categoryIcon } from './category-icon.tsx'

/** What a product's disc shows. */
export type Disc = Data.TaggedEnum<{
  /** The product's category, on the surface's container: it never expires (`docs/freshness.md`). */
  Product: Readonly<{ icon: CategoryIcon }>
  /** The product's category, in the green's container: it asks nothing yet. */
  Fresh: Readonly<{ icon: CategoryIcon }>
  /** The product's category, in the red's container: it is to be eaten within days. */
  Due: Readonly<{ icon: CategoryIcon }>
  /** The product's category, in the amber's container: it is through most of its life. */
  GettingOld: Readonly<{ icon: CategoryIcon }>
  /** The product's category, in the solid red of its pill: it has expired. */
  Expired: Readonly<{ icon: CategoryIcon }>
  /** A check: its row is selected. */
  Selected: object
  /** An icon in the error's colors: stored data that is not a product. */
  Invalid: object
}>

const RING_WIDTH = 3

// The disc, 40dp, a gap of 2dp, and the ring.
const SLOT = 40 + 2 * (2 + RING_WIDTH)

const styles = StyleSheet.create({
  slot: { width: SLOT, height: SLOT, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 40, height: 40, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
})

type Colors = Readonly<{ fill: ColorValue; text: ColorValue }>

const colorsOf = Match.typeTags<Disc, Colors>()({
  Product: () => ({ fill: color.surfaceContainerHighest, text: color.onSurface }),
  Fresh: () => ({ fill: color.freshContainer, text: color.onFreshContainer }),
  Due: () => ({ fill: color.dueContainer, text: color.onDueContainer }),
  GettingOld: () => ({ fill: color.gettingOldContainer, text: color.onGettingOldContainer }),
  Expired: () => ({ fill: color.expired, text: color.onExpired }),
  Selected: () => ({ fill: color.primary, text: color.onPrimary }),
  Invalid: () => ({ fill: color.errorContainer, text: color.onErrorContainer }),
})

const face = (disc: Disc, tint: ColorValue) =>
  Match.valueTags(disc, {
    Product: (product) => categoryIcon(product.icon, tint),
    Fresh: (product) => categoryIcon(product.icon, tint),
    Due: (product) => categoryIcon(product.icon, tint),
    GettingOld: (product) => categoryIcon(product.icon, tint),
    Expired: (product) => categoryIcon(product.icon, tint),
    Selected: () => icon('check', tint),
    Invalid: () => icon('error', tint),
  })

/** A product's disc, 40dp, as Material's list item draws its leading avatar. */
export const productDisc = (disc: Disc) => {
  const { fill, text } = colorsOf(disc)
  return <Box style={[styles.disc, { backgroundColor: fill }]}>{face(disc, text)}</Box>
}

/** What a product's ring shows: the share of its time in the fridge still ahead, 0 to 1, or that it is over. */
export type Ring = Data.TaggedEnum<{
  /** In green: the product asks nothing yet. */
  Fresh: Readonly<{ freshness: number }>
  /** In amber: the product is through most of its life. */
  GettingOld: Readonly<{ freshness: number }>
  /** In red: the product is to be eaten within days. */
  Due: Readonly<{ freshness: number }>
  /** A whole ring, in the red of an expired product. */
  Expired: object
}>

type RingColors = Readonly<{ progress: number; indicator: ColorValue; track: ColorValue }>

// On a disc in its container, the track is `secondaryContainer`, as the arc's tone is made for.
const ringColorsOf = Match.typeTags<Ring, RingColors>()({
  Fresh: ({ freshness }) => ({ progress: freshness, indicator: color.freshRing, track: color.secondaryContainer }),
  GettingOld: ({ freshness }) => ({
    progress: freshness,
    indicator: color.gettingOldRing,
    track: color.secondaryContainer,
  }),
  Due: ({ freshness }) => ({ progress: freshness, indicator: color.dueRing, track: color.secondaryContainer }),
  Expired: () => ({ progress: 1, indicator: color.expired, track: color.expired }),
})

/**
 * Material's determinate circular progress indicator around the disc: the share of the product's time in the fridge
 * still ahead, from twelve o'clock, clockwise, or whole once it has expired (`docs/freshness.md`).
 */
const ring = (shown: Ring) => {
  const { progress, indicator, track } = ringColorsOf(shown)
  return (
    <CircularProgress
      style={StyleSheet.absoluteFill}
      progress={progress}
      indicatorColor={indicator}
      trackColor={track}
      thickness={RING_WIDTH}
    />
  )
}

/** The list item's avatar: the disc, in a slot that leaves room for a ring, so that every row's text aligns. */
export const productAvatar = (disc: Disc) => <Box style={styles.slot}>{productDisc(disc)}</Box>

/** The avatar of a product that expires, ringed by its time in the fridge, its disc in the ring's colors. */
export const ringedProductAvatar = (
  { icon, ring: shown }: Readonly<{ icon: CategoryIcon; ring: Ring }>,
) => (
  <Box style={styles.slot}>
    {ring(shown)}
    {productDisc({ _tag: shown._tag, icon })}
  </Box>
)
