# Design: products added on one screen

Decided with the owner on 3 December 2026, from mockups at 320×640dp between the system bars, and implemented the
same day, the acknowledgement's choreography last ([`product-flight.md`](product-flight.md)). The date's two pieces are those of [`date-entry.md`](date-entry.md), and the lookup that of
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
name's supporting line, and "Scan" where that page has "Reset".

1. **The app bar**, as today: 64dp, `surfaceContainer` once the column scrolls under it, the close button, the title "Add products".
2. **The name's field**, with its supporting line under it.
3. **"Expires on"** over the date, the days offered side by side.
4. **The panel**: the digits as typed, and the keypad.
5. **The dock**, on the panel's color: "Add" and, on its right, "Scan".

### On the reference

The column fits 320×640dp exactly, every size a Material one (`date-entry.md`, "The page"):

| Part                                                                 | Height |
| -------------------------------------------------------------------- | ------ |
| The app bar                                                          | 64     |
| The name: 8 above the field, the field 56, 4, the supporting line 16 | 84     |
| The date: 16, "Expires on" 20, 8, the line of days 56, 12            | 112    |
| The panel: 16, the digits 28, 8, four keys of 56 with 8 between      | 300    |
| The dock: 12, the buttons 56, 12                                     | 80     |
| In all                                                               | 640    |

The keys are Material's medium buttons, and so are the days offered, side by side; the margins are 16dp, a
compact window's. The dock is Material's bottom app bar's height, 80dp. On a taller screen the name and the date are
centered between the app bar and the panel, the first 16dp beyond the reference between them.

These are sizes of the date's own view (`src/app/programs/expiration/view.tsx`), so the page that edits a product
takes them too. It has no supporting line, so it is 20dp shorter.

With the keyboard open on the name, the name and the date are both in sight above the dock: 64 + 84 + 112 + 80 is
340dp, which leaves the keyboard 300dp. The 12dp above the buttons are the dock's, not the keypad's, so that they
stay when the column scrolls the keypad away.

### The name

- Material's outlined field, as today, with its clearing button.
- **The category a scan gave is the field's leading icon**, Material's: Tabler's icon of the category, 24dp, 12dp
  from the field's edge, the text 16dp after it. A screen reader reaches it before the field, as an image named by
  the category ("Dairy"). With no category there is no leading icon. It lasts while the name is edited, and goes
  when the name is emptied, by the keys or the clearing button, when another barcode is scanned, and when the
  product is added (`product-category.md`, "The pages that add and edit a product"). A name retyped whole, without
  emptying the field, keeps it: the icon says so.
- **Never focused by the page.** The keyboard opens when the user taps the field, and only then. It would cover
  the keypad, and the flow the page is built for never types a name.
- The keyboard's key says "Done" and closes the keyboard. So does a tap on the date. On a spot that takes no tap,
  the scroll closes it (`keyboardShouldPersistTaps='handled'`). A key, a day or the order the date takes leaves it
  up in Gesture Handler's scroll, so the page closes it, on the date's `Pressed`: the keyboard covers the keypad.
  The page does not know whether the keyboard is up, so each press asks, and the name loses the focus even when the
  back button had closed the keyboard before.
  The name's clear button keeps it up: the name is emptied to be typed again. Seen on a Galaxy S21 on 6 December
  2026.
- **The supporting line says how a name comes**, while there is none and the device can scan: "Type it, or scan
  its barcode with [Scan]." It ties the scan button, at the bottom, to the field it fills. The other texts stand:
  the lookup's ("Looking up …", the attribution, not found, failed) and "Camera not available. Type the name".
- **[Scan] is the scan button in miniature**, the line's 16dp over its 56dp, every size with it, and its colors:
  a picture of the button, not a text to read. It is not pressed: the only green thing on the page, it points at
  the button. It ends the line, centered on it as Material centers an icon on a line, which puts it on the capitals.
  It does not grow with the font, as an icon does not. A screen reader reads "with the Scan button". Decided with
  the owner on 3 December 2026, after a symbol alone in the text, and a button in small that kept the text legible
  but not the button's proportions. "by tapping" did not fit the reference's line with the period.

### The date

The date's two pieces, as `date-entry.md` gives them, with what follows.

- **No digits read "No expiration"**, as on the page that edits a product, where they showed the order's
  placeholders. The order is still shown by its key, and how to type a date by the hint over the keys.
- The date sits between the name and the panel, 16dp from each, as `date-entry.md` says ("The page").

### "Add" and "Scan"

- **"Add"**, Material's filled button, takes the room the scan button leaves. It adds the product the page
  describes: the name, never expiring with no digits, or expiring on the day chosen. It is off without a name, and
  while the digits name no day. `Started` carries the expiration shown: a tap that arrives once a key, or midnight,
  has changed the day adds nothing.
- **"Scan"** is a button docked beside "Add", of the same size and shape (Material's medium button, 56dp, round),
  in `tertiaryContainer`: the `barcode_scanner` icon and the word. Only "Add" is filled, the action that ends the
  flow. The tertiary is Material's own, a yellow in the vibrant variant; until 4 December 2026 it was the green that marked a
  fresh product. The tertiary keeps it apart from the keypad above, whose order key is `secondaryContainer`, Material's
  tonal button. In the 2025 spec's vibrant scheme the container stays light in the dark scheme too, as
  `primaryContainer` does: Material's, not a fault of the palette. Until 3 December 2026 it was an extended FAB,
  lying flat in the dock, with the FAB's corners; the owner sees it as a button of the dock. It is off until the device is known to scan, and
  during a lookup.
- **Why it has a word.** An icon alone, far from the field it fills, did not say what it does: the owner asked for
  a text. "Scan" with the icon names the action, and the supporting line says what it gives.
- **Why it is in the dock.** It is the first step of the page's flow, so it is under the thumb on a phone of any
  size, and above the keyboard when that is open. Over the panel there is no room for it on the reference: it
  would cover the days offered.
- At a font of 200% both labels still fit the row: "Scan" was chosen short for this.

### The lookup

After a scan, while the barcode is looked up (`open-food-facts-lookup.md`):

- the name is drawn disabled, and the field's trailing place holds the circular indicator with a close icon inside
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
included. Asked for by the owner: quick, the page behind it a little darker. A blur of the page was proposed, and
the owner ruled on 3 December 2026 that it is not needed.

- **It takes every touch.** The owner ruled that nothing is typed or tapped while it plays. The name is read-only
  meanwhile, which closes the keyboard, and the keypad is held.
- **It is a state of the page**, left only when the fridge has gone: `update` rejects what the page's controls send
  meanwhile, and the view only draws that.
- **The system's back button leaves the page.** The product is written: nothing is in the middle of anything.
- **The page under it is the next product's**, with the look it will have when the layer goes, so that nothing
  changes as it fades.
- **One product at a time.** Nothing can be added while it plays, so the fridge holds one product: its list of
  arrivals, the product added while the door is open and the door opened again while it closes all go.
- **The scrim** is Material's: the `scrim` color at 32%.
- **The fridge** is centered in the window, 144dp tall, the disc Home's 40dp. In the window, not in what the page
  keeps clear of the keyboard: a keyboard closing under it does not move it.
- **The screen reader** hears the product's name and expiration from the live region, as today. The fridge is
  hidden from it.

The choreography, about 0.85s where the flight took 1.45s, is `product-flight.md`'s. The layer takes no touch
as it fades.

## The keyboard

- It never opens by itself: not as the page opens, not after a product is added, not after a scan.
- Adding a product closes it, since the name is read-only during the acknowledgement.
- So a user who types names taps the field once for each product. The owner chose this: the flow that scans never
  sees the keyboard.

## The program

`src/app/children/add-products/`: the page, and its modules by concern, the name with its lookup (`name.ts`), the
scanner (`scanner.ts`), and the product with its submission (`submission.ts`).

- **The phases** are `Editing`, `LookingUp { barcode }`, `Scanning`, `Adding { product }` and `Acknowledging`. The
  view model is one record in every phase. Each button is a control (`#libs/tea-react/control.ts`): under the scanner
  and while the page waits (the last two phases), it is held where it would take. The name's field says what it takes:
  `Editable`, `LookingUp` with its cancel, or `ReadOnly`. The scanner is closed, or open with its camera.
- **The date** (`programs/expiration`) is one child for the visit of the page, always there, declared with `child`
  and its flags. A product added tells it `Restarted`, which forgets the digits and keeps the order: a message, not
  another instance, so that the date reads its order once.
- **The date is held, not locked, while the page waits** (`lock: 'Held'` in what it reads of the page). Held, it
  rejects every key and is drawn as it will take: its controls are held, as the page's. Locked
  (`'Locked'`, the page that edits a product, while it saves), it is drawn disabled, but for the order's key. A
  locked keypad under the fridge would have lit up as the layer faded.
- **No digits are "No expiration"** for a product to be, in the date's view model.
- **The product** is the name and its category with what the date concludes: `Never`, `On` a day, or `Undecided`,
  which adds nothing.
- **The clock ticks every 30 seconds**, as on the page that edits a product, and within a second of the phone's wake
  (`dates.md`). The product is created at the last tick. The date reads only the day and the zone. The creation
  date is read for the freshness, where 30 seconds are lost in days, and for the creation's day; the list orders by
  id. A tick every second would draw the whole page every second, for a precision nothing reads (the owner, 4
  December 2026).
- **The fridge** (`children/fridge`) holds one product, and raises `Gone` once it has closed, which ends
  `Acknowledging`. It is there exactly in that phase: the page tells it a product only from `Adding`, and its
  `Admitted` while it is there is a defect. The page keeps the phase rather than reading the fridge's state because
  the date reads whether it is held from the page's own state.
- **The name** is the field's text, empty for no name. It takes what is typed while editing, and a key typed in the
  frame before under the scanner and while a product is added, as `edit-product.md` says ("A key typed in the frame
  before a write is kept"). Read-only under the scanner and while the page waits, it keeps its look; during the
  lookup it is drawn disabled.
- **The category** is the name's concern (`name.ts`), as the lookup gives both: `maybeCategory`, beside the name. A
  product found gives its category, or none; a scan drops it, as it empties the name; a key typed keeps it, unless it
  leaves the name empty; the clearing button drops it; a product added drops it, with the name, and one that could
  not be added keeps both. So `update` keeps one invariant, which a property of the page's tests checks over any
  messages: a category is held only while the name has not been empty since the lookup that gave it.
- **The back button**: closes the scanner; is held while a product is added; otherwise leaves the page.
- **The close button** is under the layer during the acknowledgement, and takes nothing then.
- **The snackbar** stands 16dp above the dock's buttons, over every layer: the page draws it in a frame of its own over the
  window, which keeps clear of the keyboard and the system bars as the page does.

## Elsewhere

- **The page that edits a product** takes the date's new sizes, and the room of its date (above).
- **`motion.md`**: the shared axis between the two steps is gone.

## Seen

On 3 December 2026, on a debug build in the emulator (API 37), on the reference and at 200%, in both themes: the page
as it opens, a name typed with the keyboard open (the name and the date in sight above the dock), one day offered and
two, a product added with a date and without, the acknowledgement over the whole window taking every touch, the
keyboard closed by "Add", the back button leaving during the acknowledgement, a failed add (`bun run
failing-storage`), and the page that edits a product. Both pages fit the reference with no scroll. Not seen: a scan
and its lookup, which the emulator's camera cannot read. The Material sizes were seen the same day on a release, on
the reference (no scroll) and at 200% in the emulator, and on the owner's phone.

The acknowledgement's choreography was seen the same day on a release, on API 37 and API 29, with and without
"Remove animations" (`product-flight.md`, "Verified, and not"). No blur: the owner ruled it out before it was tried.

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
