# Design: the product added enters the fridge

The acknowledgement of a product added ([`add-products.md`](add-products.md), "The acknowledgement"): a layer over the
whole page, one product at a time, in about 0.85s. The code is `src/app/children/add-products/children/fridge`. Read
[`AGENTS.md`](../AGENTS.md), the `views` and `add-program` skills and the guide of the runtime,
`node_modules/@fgaudo/effect-tea/site/guide/`, before changing it.

## Decisions

- **The platform interpolates; the state holds the phases**: `Away`, `Open` while the product is on its way, or
  `Closing` behind it. Every motion of a phase is known when the phase starts, so each is a Reanimated layout animation,
  and nothing of it (where the disc is, the door's angle) is in the state. Timers end the phases: `Arrived`, then
  `FridgeClosed`, after which the fridge raises `Gone`, and the page takes input again.
- **One product at a time.** The page takes nothing while the fridge plays, and telling it another product meanwhile is a
  defect. Each product goes by its number among those added this visit of the page (`added`), which keys the layer: one
  that comes back while the last fades is drawn apart from it.
- **It starts when the write has completed**, not when the button is pressed: a failed write would otherwise have to undo
  it.
- **The page stays still while the write runs**, a frame or two. Its controls take nothing then, but keep their look, with
  no circular indicator: greyed for those frames, they flashed at every add.
- **The product is its disc**, the one that leads its row in Home's list, without the ring (`docs/freshness.md`): it shows
  how the product will be listed, at one size whatever the name, where a long name did not fit. It shrinks into the
  fridge's lower compartment, between its inside, the lightest surface in the light theme and the darkest in the dark one,
  and its door.
- **It is the only acknowledgement on screen**, over Material's scrim, which takes every touch. No blur: the owner ruled
  on 3 December 2026 that the scrim is enough. A screen reader hears the product's name and expiration from a live region,
  drawn invisible in every state; the fridge is hidden from it.
- **Motion is Material's**: durations and curves from `src/styles.ts`, never a number of milliseconds in a view.

## The choreography

| Phase                                                                          | Duration  | Starts at                       |
| ------------------------------------------------------------------------------ | --------- | ------------------------------- |
| 1. The scrim fades in to 32%; the fridge appears: opacity 0 → 1, scale 0.9 → 1 | `short4`  | 0                               |
| 1. The door opens, hinged on its right (`rotateY` 100°)                        | `short4`  | 0                               |
| 2. The disc flies in from the left edge                                        | `medium4` | `short2`                        |
| 2. It shrinks to 0.2 and fades, into the compartment                           | `short3`  | the last `short3` of its flight |
| `Arrived`: the product is in                                                   |           | `short2` + `medium4` (500 ms)   |
| 3. The door closes behind it                                                   | `short3`  | its arrival                     |
| `FridgeClosed`: the fridge goes, the page takes input                          |           | `short3` after arrival (650 ms) |
| 4. The layer fades away, the scrim with it                                     | `short4`  | on its removal (850 ms)         |

The flight takes the emphasized decelerate curve: the disc crosses most of the way at once, then eases to the fridge. It
shrinks by the emphasized accelerate. The door takes the standard curve, the appearance the emphasized decelerate, the
fading the standard accelerate. Nothing settles after the door: it would be a page that waits.

Under Android's "Remove animations" the fridge appears open, stays for the timers, closed for the last `short3`, and goes,
all at once. Reanimated reads the setting as the app starts.

The fridge, 144dp tall, is centred in the window, whatever the keyboard does under it. The door is keyed by the phase, so
that closing plays its motion. The disc rests inside the compartment invisible, as its flight leaves it, until its arrival
removes it.

## Verified, and not

Seen on 3 December 2026 in the emulator, on a release, frame by frame (the `android-release` skill, "The emulator"): on
API 37 in both themes, 850 ms from the scrim's first frame to its last, no frame dropped; on API 29 the same, no janky
frame; with "Remove animations", on both, as above.
