// Material 3's easing curves, as the control points of a cubic Bézier: what React Native's and Reanimated's curves
// are made from. The values are Compose Material 3's `MotionTokens`.

/** A cubic Bézier's control points, `x1, y1, x2, y2`, from (0, 0) to (1, 1). */
export type CubicBezier = readonly [x1: number, y1: number, x2: number, y2: number]

/**
 * Material's easing curves. `standard` is for what begins and ends on screen, `emphasized` for what enters or leaves
 * it, their `decelerate` for what enters and `accelerate` for what leaves. Material's `emphasized` is a path of two
 * curves; this is Compose's single-curve stand-in for it.
 */
export const easing = {
  standard: [0.2, 0, 0, 1],
  standardDecelerate: [0, 0, 0, 1],
  standardAccelerate: [0.3, 0, 1, 1],
  emphasized: [0.2, 0, 0, 1],
  emphasizedDecelerate: [0.05, 0.7, 0.1, 1],
  emphasizedAccelerate: [0.3, 0, 0.8, 0.15],
  legacy: [0.4, 0, 0.2, 1],
  legacyDecelerate: [0, 0, 0.2, 1],
  legacyAccelerate: [0.4, 0, 1, 1],
  linear: [0, 0, 1, 1],
  // Not a token: Compose's medium and large top app bars fade their small title in by it, so that it shows late
  // (`TopTitleAlphaEasing`, `AppBar.kt` in androidx, read on 4 December 2026).
  topAppBarTitle: [0.8, 0, 0.8, 0.15],
} as const satisfies Readonly<Record<string, CubicBezier>>
