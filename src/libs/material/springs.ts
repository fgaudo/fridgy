// Material 3's springs, by motion scheme, and the curve a spring draws, for what can only take a duration and a
// curve (a CSS transition). The values are Compose Material 3's `StandardMotionTokens` and `ExpressiveMotionTokens`.

/** A spring of unit mass, from rest: how much it oscillates (1 not at all), and how fast. */
export type Spring = Readonly<{ dampingRatio: number; stiffness: number }>

/** A motion scheme's springs: `spatial` for what moves or changes shape, `effects` for color and opacity. */
export type MotionScheme = Readonly<
  Record<'fastSpatial' | 'defaultSpatial' | 'slowSpatial' | 'fastEffects' | 'defaultEffects' | 'slowEffects', Spring>
>

/** Material's two motion schemes. `expressive` overshoots on its spatial springs; its effects are `standard`'s. */
export const motionScheme: Readonly<Record<'standard' | 'expressive', MotionScheme>> = {
  standard: {
    fastSpatial: { dampingRatio: 0.9, stiffness: 1400 },
    defaultSpatial: { dampingRatio: 0.9, stiffness: 700 },
    slowSpatial: { dampingRatio: 0.9, stiffness: 300 },
    fastEffects: { dampingRatio: 1, stiffness: 3800 },
    defaultEffects: { dampingRatio: 1, stiffness: 1600 },
    slowEffects: { dampingRatio: 1, stiffness: 800 },
  },
  expressive: {
    fastSpatial: { dampingRatio: 0.6, stiffness: 800 },
    defaultSpatial: { dampingRatio: 0.8, stiffness: 380 },
    slowSpatial: { dampingRatio: 0.8, stiffness: 200 },
    fastEffects: { dampingRatio: 1, stiffness: 3800 },
    defaultEffects: { dampingRatio: 1, stiffness: 1600 },
    slowEffects: { dampingRatio: 1, stiffness: 800 },
  },
}

/** A spring's motion from 0 to 1, as a duration in ms and the positions evenly spaced over it. */
export type SpringCurve = Readonly<{ duration: number; points: ReadonlyArray<number> }>

// Compose's `Spring.DefaultDisplacementThreshold`: a spring this close to its end has settled.
const settledWithin = 0.01

// Positions per second of the curve: two per frame at 60fps, enough to keep an overshoot's peak.
const pointsPerSecond = 120

/** How far from its end a spring released from 0 is, at `t` seconds: -1 at the start. */
const offsetAt = ({ dampingRatio: zeta, stiffness }: Spring) => {
  const omega = Math.sqrt(stiffness)
  if (zeta < 1) {
    const damped = omega * Math.sqrt(1 - zeta * zeta)
    return (t: number) =>
      -Math.exp(-zeta * omega * t) * (Math.cos(damped * t) + (zeta * omega / damped) * Math.sin(damped * t))
  }
  if (zeta === 1) {
    return (t: number) => -(1 + omega * t) * Math.exp(-omega * t)
  }
  const root = Math.sqrt(zeta * zeta - 1)
  const slow = -omega * (zeta - root)
  const fast = -omega * (zeta + root)
  return (t: number) => (fast * Math.exp(slow * t) - slow * Math.exp(fast * t)) / (slow - fast)
}

/**
 * The seconds a spring takes to settle. An oscillating one is past it once its envelope is, so that a swing passing
 * through the end does not count. One that does not oscillate approaches its end without crossing it.
 */
const settlingTime = (spring: Spring) => {
  const { dampingRatio: zeta, stiffness } = spring
  const omega = Math.sqrt(stiffness)
  if (zeta < 1) {
    return Math.log(1 / (settledWithin * Math.sqrt(1 - zeta * zeta))) / (zeta * omega)
  }
  const offset = offsetAt(spring)
  const step = 0.001
  let t = 0
  while (Math.abs(offset(t)) >= settledWithin) {
    t += step
  }
  return t
}

/**
 * The curve a spring draws from 0 to 1, to give a transition that takes a duration and a curve. It ends at 1
 * exactly: what is left at the settling time is under the threshold. A spring that does not move is a bug.
 */
export const curveOf = (spring: Spring): SpringCurve => {
  if (!(spring.dampingRatio > 0 && spring.stiffness > 0)) {
    throw new RangeError(`A spring needs a positive damping ratio and stiffness: ${JSON.stringify(spring)}`)
  }
  const seconds = settlingTime(spring)
  const count = Math.max(2, Math.ceil(seconds * pointsPerSecond) + 1)
  const offset = offsetAt(spring)
  const points = Array.from(
    { length: count },
    (_, index) => index === count - 1 ? 1 : 1 + offset((seconds * index) / (count - 1)),
  )
  return { duration: Math.ceil(seconds * 1000), points }
}
