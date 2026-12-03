# Design: products added on one screen

Decided with the owner on 3 December 2026, from mockups at 320×640dp between the system bars, and implemented the
same day, but for the acknowledgement's choreography and its blur: until the step of [`ROADMAP.md`](../ROADMAP.md)
that draws them, the fridge on its layer plays the flight of [`product-flight.md`](product-flight.md), 96dp tall,
over the scrim alone. The date's two pieces are those of [`date-entry.md`](date-entry.md), and the lookup that of
[`open-food-facts-lookup.md`](open-food-facts-lookup.md). Read [`AGENTS.md`](../AGENTS.md), the `views` and
`add-program` skills and the guide of the runtime before changing the page.

## Why

The page that adds products asked for the name on a first step and for the date on a second, with two ways out of
the first ("Set expiration", "Add without date") and a way back from the second. The owner asked for one screen:
everything a product needs is seen at once, and one button adds it.

The page is built around one flow, which takes the fewest taps: **scan, date, "Add"**. Everything else costs a tap
more, as typing or correcting a name does.

## The page

One column, read from the top. It is the column of the page that edits a product (`edit-product.md`), with the
name's supporting line and the scan button.

1. **The app bar**, as today: 64dp, the close button, the title "Add products".
2. **The name's field**, with its supporting line under it.
3. **"Expires on"** over the date, with the room for two days offered.
4. **The panel**: the digits as typed, and the keypad.
5. **The dock**, on the panel's color: "Add" and, on its right, "Scan".

### On the reference

The column fits 320×640dp with 4dp to spare, which go above the panel:

| Part                                                                | Height |
| ------------------------------------------------------------------- | ------ |
| The app bar                                                         | 64     |
| The name: 8 above the field, the field 56, the supporting line 16   | 80     |
| The gap under the name                                              | 24     |
| The date: "Expires on" 16, then two days, each 8 under 44           | 120    |
| The panel: 12, the digits 28, 8, four keys of 48 with 8 between, 12 | 276    |
| The dock: the buttons 56, then 16                                   | 72     |
| In all                                                              | 636    |

What makes it fit, against the sizes of `date-entry.md`:

- **A day offered is 44dp tall, its text `headlineLarge` (32/40)**, where it was 56dp and 40/44. Its touch target
  stays 48dp (`hitSlop`). The owner allowed smaller dates for the gap under the name: without the gap, the name and
  the dates read as one cramped block.
- **A key is 48dp on the reference**, where it was 56dp, and still grows to 80dp on a taller screen, by the rule of
  `date-entry.md` ("The panel"). On the owner's phone the keys are about 70dp.
- **The panel's padding is 12dp** above and below, where it was 16dp.

These are sizes of the date's own view (`src/app/programs/expiration/view.tsx`), so the page that edits a product
takes them too. It has no supporting line, and its date takes the same room: 24dp under the name, centered down to
the panel. Its optical centering (16dp above the date, 34dp under it) made it 6dp taller than the reference.

A toggle has no vertical padding: its 40dp line and its border, inside its 44dp, made it 46dp with 2dp of padding,
and the second day offered touched the panel.

With the keyboard open on the name, the name and the date are both in sight above the dock: 64 + 80 + 24 + 120 +
72 is 360dp, which leaves the keyboard 280dp.

### The name

- Material's outlined field, as today, with its clearing button.
- **Never focused by the page.** The keyboard opens when the user taps the field, and only then. It would cover
  the keypad, and the flow the page is built for never types a name.
- The keyboard's key says "Done" and closes the keyboard. So does a tap on the date, which the scroll gives for
  free (`keyboardShouldPersistTaps='handled'`).
- **The supporting line says how a name comes**, while there is none and the device can scan: "Type it, or scan
  its barcode". It ties the scan button, at the bottom, to the field it fills. The other texts stand: the lookup's
  ("Looking up …", the attribution, not found, failed) and "Camera not available. Type the name".

### The date

The date's two pieces, as `date-entry.md` gives them, with what follows.

- **No digits read "No expiration"**, as on the page that edits a product, where they showed the order's
  placeholders. The order is still shown by its key, and how to type a date by the hint over the keys.
- The date is centered in the room between the name and the panel, which grows on a taller screen as
  `date-entry.md` says.

### "Add" and "Scan"

- **"Add"**, Material's filled button, takes the room the scan button leaves. It adds the product the page
  describes: the name, never expiring with no digits, or expiring on the day chosen. It is off without a name, and
  while two days are offered and none is chosen.
- **"Scan"** is Material's extended FAB, in the tertiary's color: the `barcode_scanner` icon and the word. It lies
  flat in the dock, as a FAB does in Material's bottom app bar. It is off until the device is known to scan, and
  during a lookup.
- **Why it has a word.** An icon alone, far from the field it fills, did not say what it does: the owner asked for
  a text. "Scan" with the icon names the action, and the supporting line says what it gives.
- **Why it is in the dock.** It is the first step of the page's flow, so it is under the thumb on a phone of any
  size, and above the keyboard when that is open. Over the panel there is no room for it on the reference: it
  would cover the days offered.
- At a font of 200% both labels still fit the row: "Scan" was chosen short for this.

### The lookup

After a scan, while the barcode is looked up (`open-food-facts-lookup.md`):

- the name is read-only, and the field's trailing place holds the circular indicator with a clearing icon inside
  it, which cancels the lookup ("Cancel lookup");
- the supporting line says "Looking up …";
- **the keypad takes digits**: the date is typed while the name comes;
- "Add" is off, since there is no name, and "Scan" is off.

### The scanner

Material's full-screen dialog over the page, as today. The page under it keeps the name and the digits. A barcode
read replaces the name and keeps the digits.

## A product added

1. **"Add"** starts the write. The page takes nothing while it runs, and keeps its look, with no circular
   indicator: the write takes a frame or two (`product-flight.md`).
2. **A failure** gives the page back, with its name and its digits, under the snackbar.
3. **A success** is acknowledged over the whole page, and the page under it is already the next product's: no
   name, no digits, as it opened. A name kept for a second package would leave "Add" lit on a product with no
   date.

### The acknowledgement

The fridge of `product-flight.md`, moved from the first step's room to a layer over the whole page, the app bar
included. Asked for by the owner: quick, the page behind it a little darker and blurred.

- **It takes every touch.** The owner ruled that nothing is typed or tapped while it plays. The name is read-only
  meanwhile, which closes the keyboard, and the keypad is locked.
- **It is a state of the page**, left only when the fridge has gone: `update` rejects what the page's controls send
  meanwhile, and the view only draws that.
- **The system's back button leaves the page.** The product is written: nothing is in the middle of anything.
- **The page under it is the next product's**, with the look it will have when the layer goes, so that nothing
  changes as it fades.
- **One product at a time.** Nothing can be added while it plays, so the fridge holds one product: its list of
  arrivals, the product added while the door is open and the door opened again while it closes all go.
- **The scrim** is Material's: the `scrim` color at 32%.
- **The blur** is of the page under the layer, where Android can (API 31 and later, `filter` of React Native).
  Below it, Android 10 and 11, the scrim alone. See "To check first".
- **The fridge** is centered in the window, 144dp tall, the disc Home's 40dp. In the window, not in what the page
  keeps clear of the keyboard: a keyboard closing under it does not move it.
- **The screen reader** hears the product's name and expiration from the live region, as today. The fridge is
  hidden from it.

The choreography, about 0.85s where the flight took 1.45s. The durations and the curves are those of
`src/styles.ts`; the numbers are a proposal, to be judged on the emulator and on the owner's phone.

| Phase                                                               | Duration  | Starts at                       |
| ------------------------------------------------------------------- | --------- | ------------------------------- |
| 1. The scrim and the blur fade in; the fridge appears, door opening | `short4`  | 0                               |
| 2. The disc flies in from the left edge                             | `medium4` | `short2`                        |
| 2. It shrinks and fades, into the compartment                       | `short3`  | the last `short3` of its flight |
| `Arrived`: the product is in                                        |           | `short2` + `medium4` (500 ms)   |
| 3. The door closes                                                  | `short3`  | its arrival                     |
| `FridgeClosed`: the page takes input again                          |           | `short3` after arrival (650 ms) |
| 4. The layer fades away, taking no touch                            | `short4`  | on its removal                  |

The settle (the hop and the sway) goes: it was a quarter of a second of a page that now waits.

With Android's "Remove animations" the layer appears, stays for the timers and goes, as the fridge does today.

## The keyboard

- It never opens by itself: not as the page opens, not after a product is added, not after a scan.
- Adding a product closes it, since the name is read-only during the acknowledgement.
- So a user who types names taps the field once for each product. The owner chose this: the flow that scans never
  sees the keyboard.

## The program

`src/app/children/add-products/`: the page, and its modules by concern, the name with its lookup (`name.ts`), the
scanner (`scanner.ts`), and the product with its submission (`submission.ts`).

- **The phases** are `Editing`, `LookingUp { barcode }`, `Scanning`, `Adding { product }` and `Acknowledging`. The
  model has a case for each that the view tells apart: `Editing`, `LookingUp`, `Scanning`, and `Waiting` for the
  last two, which the fridge's model tells apart.
- **The date** (`programs/expiration`) is one child for the visit of the page, always there, declared with `child`
  and its flags. A product added tells it `Restarted`, which forgets the digits and keeps the order: a message, not
  another instance, so that the date reads its order once.
- **The date is held, not locked, while the page waits** (`input: 'Held'` in what the page tells it). Held, it
  rejects every key and is drawn as it will take: each control of its model is `Takes`, `Held` or `Off`. Locked
  (`'Locked'`, the page that edits a product, while it saves), it is drawn disabled. A locked keypad under the
  fridge would have lit up as the layer faded.
- **No digits are "No expiration"** for a product to be, in the date's model.
- **The product** is the name with what the date concludes: `Never`, `On` a day, or `Undecided`, which adds nothing.
- **The fridge** (`children/fridge`) holds one product, and raises `Gone` once it has closed, which ends
  `Acknowledging`. It is there exactly in that phase: the page tells it a product only from `Adding`, and its
  `Admitted` while it is there is a defect. The page keeps the phase rather than reading the fridge's state because
  it tells the date whether it is held, from its own state.
- **The name** takes what is typed while editing, and under the scanner a key typed in the frame before. Read-only
  under the scanner and while the page waits, it keeps its look; during the lookup it is drawn disabled.
- **The back button**: closes the scanner; is held while a product is added; otherwise leaves the page.
- **The close button** is under the layer during the acknowledgement, and takes nothing then.
- **The snackbar** stands 16dp above the dock, over every layer: the page draws it in a frame of its own over the
  window, which keeps clear of the keyboard and the system bars as the page does.

## Elsewhere

- **The page that edits a product** takes the date's new sizes, and the room of its date (above).
- **`motion.md`**: the shared axis between the two steps is gone.

## Seen

On 3 December 2026, on a debug build in the emulator (API 37), on the reference and at 200%, in both themes: the page
as it opens, a name typed with the keyboard open (the name and the date in sight above the dock), one day offered and
two, a product added with a date and without, the acknowledgement over the whole window taking every touch, the
keyboard closed by "Add", the back button leaving during the acknowledgement, a failed add (`bun run
failing-storage`), and the page that edits a product. Both pages fit the reference with no scroll. Of the 4dp to
spare, the keys take two thirds, by the rule of `date-entry.md`: two days offered end about 1dp above the panel. Not
seen: a scan and its lookup, which the emulator's camera cannot read; the owner's phone, `ROADMAP.md`.

## To check first

- **That the blur can be animated.** React Native's `filter` blurs a view on Android 12 and later. Whether
  Reanimated animates its radius on the page's content, on the UI thread, is not known. If it does not, or drops
  frames on the emulator, the blur goes and the scrim alone darkens the page, on every Android: a blur that
  snaps in is worse than none.
- **The lowest Android** (API 29, the `android-release` skill): the scrim alone, the page still read under it.

## Ruled out

- **"Set expiration" and "Add without date"**: two buttons for what the digits already say.
- **Scan as an icon in the name's field**: too far from the thumb on a large phone, for what is used the most.
- **Scan as a FAB over the panel**: no room on the reference, where it covers the days offered.
- **"Scan name"**: a barcode is scanned, not a name. **"Scan barcode"**: with "Add" beside it, it does not fit the
  row at a font of 200%.
- **A keypad of four columns** (`1 2 3 ⌫`, `4 5 6` and the order's key, `7 8 9 0`): it fits the reference with
  nothing made smaller, and moves `0` from where a phone's keypad has it.
- **An acknowledgement that lets touches through**, the first proposal: the owner ruled that the page waits.
- **The name kept after a product is added**, as the first step kept it for a second package: on one screen it
  leaves "Add" lit on a product with no date, one tap away.
- **The name focused as the page opens, and after each product**: the keyboard rose and fell at every scan.
- **"Cancel" in the dock during a lookup**, where "Add without date" had it: it would take the place of "Add",
  and a tap meant for one could land on the other as the lookup ends.
