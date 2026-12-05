// Material 3's durations, for the views' motions and the programs' timers that wait for them. The values are
// Compose Material 3's `MotionTokens`.

/** Material's motion durations, in ms (`docs/motion.md`). */
export const duration = {
  short1: 50,
  short2: 100,
  short3: 150,
  short4: 200,
  medium1: 250,
  medium2: 300,
  medium3: 350,
  medium4: 400,
  long1: 450,
  long2: 500,
  long3: 550,
  long4: 600,
  extraLong1: 700,
  extraLong2: 800,
  extraLong3: 900,
  extraLong4: 1000,
} as const

/** How long Material's snackbar stands, in ms: `long` for one with an action. */
export const snackbarDuration = { short: 4000, long: 10000 } as const
