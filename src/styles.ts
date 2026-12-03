// Material 3: the color roles of `palette.generated.ts`, and here its type scale, shapes and elevation, with its
// icons. Views use only these, as Material's components do: never a hex, a font size or a radius of their own.
import { createElement, type ReactNode } from 'react'
import { type ColorValue, PlatformColor, StyleSheet, Text, type TextStyle, type ViewStyle } from 'react-native'
import {
  type CSSTransitionProperties,
  cubicBezier,
  Easing,
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  FadeInUp,
  Keyframe,
  type LayoutAnimation,
  linear,
  withTiming,
} from 'react-native-reanimated'
import { duration } from '#libs/material/durations.ts'
import { type CubicBezier, easing as curves } from '#libs/material/easing.ts'
import { curveOf, motionScheme } from '#libs/material/springs.ts'
import { pressedRoles, roles } from './palette.generated.ts'

export { duration }

/**
 * Each role as Android's color resource, which holds a value per scheme: Android picks the system's theme, and a
 * change of it recreates the activity, which draws the views again in the other scheme. A view names a role, never
 * a scheme; the disabled roles are Material's, on-surface at 38% (`disabledContent`) and 12% (`disabledContainer`).
 */
export const color = Object.fromEntries(
  Object.entries(roles).map(([role, resource]) => [role, PlatformColor(`@color/${resource}`)]),
) as Readonly<Record<keyof typeof roles, ColorValue>>

/** A pressed state layer, as Android's color resource: Gesture Handler's ripple takes no color that may be null. */
type StateLayer = ReturnType<typeof PlatformColor>

/**
 * Material's pressed state layer, by the role of the content it lies under: the color of a button's ripple
 * (`androidRipple={{ color: pressed.onSurface }}`), the role at 10%. It stays the same when the press changes the
 * button's look: Gesture Handler draws a new ripple for a new color, and loses the one under the finger.
 */
export const pressed = Object.fromEntries(
  Object.entries(pressedRoles).map(([role, resource]) => [role, PlatformColor(`@color/${resource}`)]),
) as Readonly<Record<keyof typeof pressedRoles, StateLayer>>

/** An icon button's ripple: Material's state layer is a 40dp circle, centered in the button's 48dp of touch. */
export const iconRipple = (layer: StateLayer) => ({ color: layer, borderless: true, radius: 20 }) as const

/** Material's type scale, in sp: Android scales it with the user's font size. */
export const type = StyleSheet.create({
  displayLarge: { fontSize: 57, lineHeight: 64, letterSpacing: -0.25 },
  headlineLarge: { fontSize: 32, lineHeight: 40 },
  headlineMedium: { fontSize: 28, lineHeight: 36 },
  headlineMediumEmphasized: { fontSize: 28, lineHeight: 36, fontWeight: '500' },
  headlineSmall: { fontSize: 24, lineHeight: 32 },
  titleLarge: { fontSize: 22, lineHeight: 28 },
  titleLargeEmphasized: { fontSize: 22, lineHeight: 28, fontWeight: '500' },
  titleMedium: { fontSize: 16, lineHeight: 24, letterSpacing: 0.15, fontWeight: '500' },
  titleSmall: { fontSize: 14, lineHeight: 20, letterSpacing: 0.1, fontWeight: '500' },
  bodyLarge: { fontSize: 16, lineHeight: 24, letterSpacing: 0.5 },
  bodyMedium: { fontSize: 14, lineHeight: 20, letterSpacing: 0.25 },
  bodySmall: { fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  labelLarge: { fontSize: 14, lineHeight: 20, letterSpacing: 0.1, fontWeight: '500' },
  labelMedium: { fontSize: 12, lineHeight: 16, letterSpacing: 0.5, fontWeight: '500' },
  labelSmall: { fontSize: 11, lineHeight: 16, letterSpacing: 0.5, fontWeight: '500' },
})

/** Material's shape scale: corner radii in dp. */
export const shape = {
  extraSmall: 4,
  small: 8,
  medium: 12,
  large: 16,
  extraLarge: 28,
  full: 9999,
} as const

/** Material's elevation levels, as Android's shadows. */
export const elevation = { level1: 1, level2: 3, level3: 6, level4: 8 } as const

const eachCurve = <A>(make: (curve: CubicBezier) => A) =>
  Object.fromEntries(Object.entries(curves).map(([name, curve]) => [name, make(curve)])) as Readonly<
    Record<keyof typeof curves, A>
  >

/** Material's easing curves, for Reanimated's animations: what enters decelerates, what leaves accelerates. */
export const easing = eachCurve((curve) => Easing.bezier(...curve))

/** Material's easing curves, for Reanimated's CSS transitions. */
const transitionEasing = eachCurve((curve) => cubicBezier(...curve))

// The app's motion scheme: Material 3 Expressive's, as the palette's spec (`docs/motion.md`, "Material's tokens").
const scheme = motionScheme.expressive

/** A spring as a CSS transition's duration and curve: a transition has no spring of its own. */
const springTransition = (spring: typeof scheme.fastSpatial) => {
  const { duration: springDuration, points } = curveOf(spring)
  return { transitionDuration: springDuration, transitionTimingFunction: linear(...points) }
}

// Material's full-screen dialog: it rises from the bottom edge, and sinks back to it. A `translateY`, not
// Reanimated's `SlideInDown`, which moves the view in the layout and lays the page out again on every frame.
const fullScreenDialog = {
  entering: (values: EntryAnimationsValues): LayoutAnimation => {
    'worklet'
    return {
      initialValues: { translateY: values.windowHeight },
      animations: {
        translateY: withTiming(0, { duration: duration.medium4, easing: easing.emphasizedDecelerate }),
      },
    }
  },
  exiting: (values: ExitAnimationsValues): LayoutAnimation => {
    'worklet'
    return {
      initialValues: { translateY: 0 },
      animations: {
        translateY: withTiming(values.windowHeight, { duration: duration.short4, easing: easing.emphasizedAccelerate }),
      },
    }
  },
}

const snackbarEntering = () =>
  FadeInUp.withInitialValues({ opacity: 0, translateY: 8 })
    .duration(duration.short3)
    .easing(easing.standardDecelerate)

// Material's snackbar: it rises by 8dp in fading in, and sinks by as much in fading out. One that comes after
// another waits for that one to leave.
const snackbar = {
  entering: { Alone: snackbarEntering(), AfterAnother: snackbarEntering().delay(duration.short2) },
  exiting: new Keyframe({
    0: { opacity: 1, transform: [{ translateY: 0 }] },
    100: { opacity: 0, transform: [{ translateY: 8 }], easing: easing.standardAccelerate },
  }).duration(duration.short2),
} as const

// The opacity of a selected element's layer of `secondaryContainer`: `PlatformColor` cannot be mixed
// ("The selection's color" in `docs/motion.md`).
const selectedContainer = {
  Selected: {
    opacity: 1,
    transitionProperty: 'opacity',
    transitionDuration: duration.short4,
    transitionTimingFunction: transitionEasing.standardDecelerate,
  },
  Unselected: {
    opacity: 0,
    transitionProperty: 'opacity',
    transitionDuration: duration.short3,
    transitionTimingFunction: transitionEasing.standardAccelerate,
  },
} as const

// A toggle's corners as it is chosen in a connected button group, and as it is left: Material's fast spatial spring,
// as Compose's toggle buttons ("The date entry" in `docs/motion.md`).
const toggleShape: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: [
    'borderTopStartRadius',
    'borderBottomStartRadius',
    'borderTopEndRadius',
    'borderBottomEndRadius',
  ],
  ...springTransition(scheme.fastSpatial),
}

/** The motions of Material's components that more than one page draws (`docs/motion.md`). */
export const motion = { fullScreenDialog, snackbar, selectedContainer, toggleShape } as const

const iconStyle = StyleSheet.create({
  // The font's family is its file's name, in the app's assets (`bun run update-icons`).
  icon: { fontFamily: 'MaterialSymbolsRounded', fontSize: 24, lineHeight: 24, includeFontPadding: false },
})

/**
 * A Material Symbol by its name, which the font draws as one glyph through a ligature. Decoration: the element that
 * holds it carries the label. Its size is in dp, as Android's own icons: a large font grows the text beside it, never
 * the icon.
 */
export const icon = (name: string, tint: ColorValue, style?: TextStyle): ReactNode =>
  createElement(
    Text,
    {
      allowFontScaling: false,
      style: [iconStyle.icon, { color: tint }, style],
      accessible: false,
      importantForAccessibility: 'no',
    },
    name,
  )
