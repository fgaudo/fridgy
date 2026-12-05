import type * as Data from 'effect/Data'
import * as Match from 'effect/Match'
import { View as Box, type ColorValue, StyleSheet } from 'react-native'
import { color, icon, shape } from '#styles'
import CircularProgress from './CircularProgressNativeComponent.ts'
import { type CategoryIcon, categoryIcon } from './category-icon.tsx'

/** What a product's disc shows. */
export type Disc = Data.TaggedEnum<{
  /** The product's category. How soon it is due is the row's to tell (`docs/freshness.md`). */
  Product: Readonly<{ icon: CategoryIcon }>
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
  Selected: () => ({ fill: color.primary, text: color.onPrimary }),
  Invalid: () => ({ fill: color.errorContainer, text: color.onErrorContainer }),
})

const face = (disc: Disc, tint: ColorValue) =>
  Match.valueTags(disc, {
    Product: (product) => categoryIcon(product.icon, tint),
    Selected: () => icon('check', tint),
    Invalid: () => icon('error', tint),
  })

/** A product's disc, 40dp, as Material's list item draws its leading avatar. */
export const productDisc = (disc: Disc) => {
  const { fill, text } = colorsOf(disc)
  return <Box style={[styles.disc, { backgroundColor: fill }]}>{face(disc, text)}</Box>
}

/**
 * Material's determinate circular progress indicator around the disc, in its own roles: the share of the product's time
 * in the fridge still ahead, from twelve o'clock, clockwise (`docs/freshness.md`). The track is `outlineVariant`, not
 * Material's `secondaryContainer`, which the disc's fill nearly matches.
 */
const ring = (freshness: number) => (
  <CircularProgress
    style={StyleSheet.absoluteFill}
    progress={freshness}
    indicatorColor={color.primary}
    trackColor={color.outlineVariant}
    thickness={RING_WIDTH}
  />
)

/** The list item's avatar: the disc, in a slot that leaves room for a ring, so that every row's text aligns. */
export const productAvatar = (disc: Disc) => <Box style={styles.slot}>{productDisc(disc)}</Box>

/** The avatar of a product due, ringed by the share of its time in the fridge still ahead (`freshness`, 0 to 1). */
export const ringedProductAvatar = (
  { icon, freshness }: Readonly<{ icon: CategoryIcon; freshness: number }>,
) => (
  <Box style={styles.slot}>
    {ring(freshness)}
    {productDisc({ _tag: 'Product', icon })}
  </Box>
)
