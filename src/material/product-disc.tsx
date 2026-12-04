import type * as Data from 'effect/Data'
import * as Match from 'effect/Match'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import * as Day from '#libs/dates/day.ts'
import { color, icon, shape, type } from '#styles'

/** How soon a product that has not expired is due: the disc's color (`docs/freshness.md`). */
export type Urgency = 'Now' | 'Soon' | 'Later'

/** What a product's disc shows. */
export type Disc = Data.TaggedEnum<{
  /** The expiration day, colored by how soon it is due. */
  Due: Readonly<{ urgency: Urgency; date: Day.Day }>
  /** The expiration day, in the error's solid colors. */
  Expired: Readonly<{ date: Day.Day }>
  /** An infinity sign: the product has no expiration. */
  Undated: object
  /** A check: its row is selected. */
  Selected: object
  /** An icon in the error's colors: stored data that is not a product. */
  Invalid: object
}>

const RING_WIDTH = 3

// The disc, 40dp, a gap of 2dp, and the ring.
const SLOT = 40 + 2 * (2 + RING_WIDTH)

const RING_RADIUS = (SLOT - RING_WIDTH) / 2

const RING_LENGTH = 2 * Math.PI * RING_RADIUS

const styles = StyleSheet.create({
  slot: { width: SLOT, height: SLOT, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 40, height: 40, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
  day: { ...type.titleSmall, lineHeight: 16 },
  month: { ...type.labelSmall, lineHeight: 12 },
})

type Colors = Readonly<{ fill: ColorValue; text: ColorValue }>

const urgencies: Readonly<Record<Urgency, Readonly<{ disc: Colors; arc: ColorValue }>>> = {
  Now: {
    disc: { fill: color.expiringNowContainer, text: color.onExpiringNowContainer },
    arc: color.expiringNow,
  },
  Soon: {
    disc: { fill: color.expiringSoonContainer, text: color.onExpiringSoonContainer },
    arc: color.expiringSoon,
  },
  Later: { disc: { fill: color.freshContainer, text: color.onFreshContainer }, arc: color.fresh },
}

const colorsOf = Match.typeTags<Disc, Colors>()({
  Due: ({ urgency }) => urgencies[urgency].disc,
  // Louder than the container of a product about to expire.
  Expired: () => ({ fill: color.expired, text: color.onExpired }),
  Undated: () => ({ fill: color.surfaceContainerHighest, text: color.onSurface }),
  Selected: () => ({ fill: color.primary, text: color.onPrimary }),
  Invalid: () => ({ fill: color.errorContainer, text: color.onErrorContainer }),
})

/** The day and month, at their size whatever the font, as an icon: the disc keeps its 40dp. */
const day = (date: Day.Day, tint: ColorValue) => [
  <Text key='day' allowFontScaling={false} style={[styles.day, { color: tint }]}>{Day.toParts(date).day}</Text>,
  <Text key='month' allowFontScaling={false} style={[styles.month, { color: tint }]}>
    {Day.format(date, { month: 'short' })}
  </Text>,
]

const face = (disc: Disc, tint: ColorValue) =>
  Match.valueTags(disc, {
    Due: ({ date }) => day(date, tint),
    Expired: ({ date }) => day(date, tint),
    Undated: () => <Text allowFontScaling={false} style={[type.titleMedium, { color: tint }]}>∞</Text>,
    Selected: () => icon('check', tint),
    Invalid: () => icon('error', tint),
  })

/** A product's disc, 40dp, as Material's list item draws its leading avatar. */
export const productDisc = (disc: Disc) => {
  const { fill, text } = colorsOf(disc)
  return <Box style={[styles.disc, { backgroundColor: fill }]}>{face(disc, text)}</Box>
}

/**
 * Material's determinate circular progress indicator around the disc: the share of the product's time in the fridge
 * still ahead, from twelve o'clock, clockwise (`docs/freshness.md`).
 */
const ring = (freshness: number, arc: ColorValue) => (
  <Svg width={SLOT} height={SLOT} style={StyleSheet.absoluteFill}>
    <Circle
      cx={SLOT / 2}
      cy={SLOT / 2}
      r={RING_RADIUS}
      fill='none'
      stroke={color.secondaryContainer}
      strokeWidth={RING_WIDTH}
    />
    <Circle
      cx={SLOT / 2}
      cy={SLOT / 2}
      r={RING_RADIUS}
      fill='none'
      stroke={arc}
      strokeWidth={RING_WIDTH}
      strokeLinecap='round'
      strokeDasharray={[RING_LENGTH * freshness, RING_LENGTH]}
      transform={`rotate(-90 ${SLOT / 2} ${SLOT / 2})`}
    />
  </Svg>
)

/** The list item's avatar: the disc, in a slot that leaves room for a ring, so that every row's text aligns. */
export const productAvatar = (disc: Disc) => <Box style={styles.slot}>{productDisc(disc)}</Box>

/** The avatar of a product due, ringed by the share of its time in the fridge still ahead (`freshness`, 0 to 1). */
export const ringedProductAvatar = (
  { urgency, date, freshness }: Readonly<{ urgency: Urgency; date: Day.Day; freshness: number }>,
) => (
  <Box style={styles.slot}>
    {ring(freshness, urgencies[urgency].arc)}
    {productDisc({ _tag: 'Due', urgency, date })}
  </Box>
)
