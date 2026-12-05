# Design: the product added enters the fridge

Redesigned for React Native on 2026-10-30, moved on 3 December 2026 to a layer over the whole page, one product at
a time, as [`add-products.md`](add-products.md) says ("The acknowledgement"), and made quicker the same day: about
0.85s where it took 1.45s, the fridge larger, its settle gone. The code is `src/app/children/add-products/children/fridge`, a child of the page
that adds products. The web build's choreography (the letters of the name gathering into a package,
which flew on an arc) is gone: its measuring of the DOM has no counterpart in a pure view. Read
[`AGENTS.md`](../AGENTS.md), the `views` and `add-program` skills and the guide of the runtime,
`node_modules/@fgaudo/effect-tea/site/guide/`, before changing it.

## Decisions

- **The platform interpolates; the state holds the phases.** The fridge is `Away`, `Open` while the product is on
  its way into it, or `Closing` behind it (`Fridge` in the child's `program.ts`). Every motion of a phase is known
  when the phase starts, so each is a Reanimated layout animation, declared on the element, on the UI thread.
  Nothing of it (where the disc is, the door's angle) is in the state. Timers end the phases: `Arrived`, then
  `FridgeClosed`, after which the fridge raises `Gone`, and the page takes input again.
- **One product at a time.** The page takes nothing while the fridge plays, so the fridge holds one product; the
  page telling it another while it is there is a defect. Each product goes by its number among those added this
  visit of the page (the child's `added`), which names the visit of the fridge: one that comes back while the last
  fades is drawn apart from it.
- **It starts when the write has completed**, not when the button is pressed: a failed write would otherwise have
  to undo it.
- **The product is its disc.** What flies in, from the window's left edge, is the disc that leads its row in Home's
  list, without the ring (`docs/freshness.md`): the category's icon, or the generic one, in the colors of the days
  left, by the same `Product.expirationStatus`. It shows what entered the fridge and how it will be listed, at one
  size whatever the name. A name flew first: a long one did not fit. The disc shrinks into the fridge's lower
  compartment, between its inside and its door. The inside is the lightest surface, under any disc.
- **It is the only acknowledgement on screen**, on a layer over the whole page, Material's scrim under it, which
  takes every touch. No blur: the owner ruled on 3 December 2026 that the scrim is enough. A screen reader hears the product's name and expiration from a live region, drawn invisible in
  every state; the fridge is hidden from it.
- **The page stays still while the write runs.** The write takes a frame or two. Its controls take nothing then,
  but keep their look, with no circular indicator: greyed for those frames, they flashed at every add.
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

The flight decelerates (emphasized decelerate): the disc crosses most of the way at once, then eases to the
fridge, and shrinks as it reaches it (emphasized accelerate). The door takes the standard curve, the appearance the
emphasized decelerate, the fading the standard accelerate. The settle that followed the door (a hop and a sway)
is gone: it was a quarter of a second of a page that waits.

Android's "Remove animations" makes every motion instant, as Reanimated does, from the app's next start: the fridge appears open, stays for
the timers, closed for the last `short3`, and goes.

## Where things are, in the code

- **State and model** (`children/fridge/program.ts`): `fridge` and `added`. The page tells the child each product
  added, `Admitted { product, today }`, the day of the page's clock then, and the child raises `Gone` once it has
  closed, which ends the page's `Acknowledging`. The page's model shows the child's in every phase.
- **View** (`children/fridge/view.tsx`): a layer the page draws over the whole window, the scrim and the fridge
  centred in it, 144dp tall, whatever the keyboard does under it. The layer is keyed by its visit (the product's
  number), so that one fading away and the next stand apart; the door by the phase, so that closing plays its
  motion. The disc rests inside the compartment invisible, as its flight leaves it, until its arrival removes
  it. The model gives the product, whose category the disc shows, and its `Due`, counted from the day it was added
  on: the fridge needs no clock of its own.

## Verified, and not

The quicker choreography was seen on 3 December 2026 in the emulator, on a release signed with the debug key, on
the reference, with the host's GPU and Vulkan, frame by frame from screen recordings (the `android-release` skill, "The emulator"):

- **API 37**: the layer from the scrim's first frame to its last in 850 ms, at 60 fps with no frame dropped; the
  disc crossing most of the way in its first frames and easing into the compartment. In the dark theme too, where
  the compartment's inside is the darkest surface, not the lightest, and the disc reads on it.
- **API 29**: the same choreography. Android 10's recorder keeps about 40 fps, while `gfxinfo` counted no janky
  frame, 5 ms at the median.
- **"Remove animations"**, on both: the fridge appeared open, closed 500 ms later and went about 150 ms after that,
  at once.

The first flight was seen in the emulator (API 36, debug build, Vulkan) on 2026-10-30: one add, and three in a row.
