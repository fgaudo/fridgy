# Design: products added on one screen

The page `src/app/children/add-products/`. The date's two pieces are told in [`date-entry.md`](date-entry.md), the
lookup in [`open-food-facts-lookup.md`](open-food-facts-lookup.md), the acknowledgement's choreography in
[`product-flight.md`](product-flight.md). Read [`AGENTS.md`](../AGENTS.md), the `views` and `add-program` skills and the
guide of the runtime before changing the page.

Decided with the owner on 3 December 2026: everything a product needs is seen at once, and one button adds it. The page
is built around the flow that takes the fewest taps: **scan, date, "Add"**. Everything else costs a tap more, as typing
or correcting a name does.

## The page

One column, the same as the page that edits a product (`formPage`): the app bar with the close button and "Add
products"; the name's field, with its supporting line; "Expires on" over the date; the panel with the digits and the
keypad; the dock, on the panel's color, with "Add" and, on its right, "Scan".

### On the reference

The column fits 320×640dp exactly, every size a Material one:

| Part                                                                 | Height |
| -------------------------------------------------------------------- | ------ |
| The app bar                                                          | 64     |
| The name: 8 above the field, the field 56, 4, the supporting line 16 | 84     |
| The date: 16, "Expires on" 20, 8, the line of days 56, 12            | 112    |
| The panel: 16, the digits 28, 8, four keys of 56 with 8 between      | 300    |
| The dock: 12, the buttons 56, 12                                     | 80     |
| In all                                                               | 640    |

The margins are 16dp. The page that edits a product has no supporting line, and is 20dp shorter. With the keyboard open
on the name, the name and the date are both in sight above the dock: 340dp, which leaves the keyboard 300dp. The 12dp
above the buttons are the dock's, so that they stay when the column scrolls the keypad away.

### The name

- **The category a scan gave is the field's leading icon**, Material's: 24dp, 12dp from the field's edge, the text 16dp
  after it. A screen reader reaches it before the field, as an image named by the category ("Dairy"). How long it lasts
  is in [`product-category.md`](product-category.md), "The pages that add and edit a product".
- **Never focused by the page**: not as it opens, not after a product or a scan. The keyboard opens only at a tap on the
  field: it would cover the keypad, and the flow the page is built for never types a name. So a user who types names
  taps the field once for each product, as the owner chose.
- The keyboard's key says "Done" and closes it. So does a tap on the date: a press that Gesture Handler takes leaves the
  keyboard up, over the keypad, so the page closes it, on the date's `Pressed`. The page does not know whether the
  keyboard is up: each press asks. Elsewhere the scroll closes it (`keyboardShouldPersistTaps='handled'`). The name's
  clear button keeps it up: the name is emptied to be typed again. Seen on a Galaxy S21 on 6 December 2026.
- **The supporting line says how a name comes**, while there is none and the device can scan: "Type it, or scan its
  barcode with [Scan]." Its other texts are the lookup's and "Camera not available. Type the name".
- **[Scan] is the scan button in miniature**, the line's 16dp over its 56dp, every size with it: a picture that points
  at the button, not a text to read. It is centered on the line, and does not grow with the font, as an icon does not. A
  screen reader reads "with the Scan button".

### "Add" and "Scan"

- **"Add"**, Material's filled button, takes the room "Scan" leaves. It adds the product the page describes: never
  expiring with no digits, or expiring on the day chosen. It is off without a name, and while the digits name no day.
  `Started` carries the expiration shown: a tap that arrives once a key, or midnight, has changed the day adds nothing.
- **"Scan"** has the same size and shape, in `tertiaryContainer`: only "Add" is filled, the action that ends the flow,
  and the tertiary keeps it apart from the order's key above, in `secondaryContainer`. In the 2025 spec's vibrant scheme
  the container stays light in the dark scheme too: Material's, not a fault of the palette. It is off until the device
  is known to scan, and during a lookup.
- It has a word, which an icon alone, far from the field it fills, did not replace: "Scan", short enough to fit the row
  at a font of 200%. It is in the dock, under the thumb on a phone of any size and above the keyboard: it is the flow's
  first step.

### The lookup and the scanner

While a barcode is looked up, the name is drawn disabled, and the field's trailing place holds the circular indicator
with a close icon inside it ("Cancel lookup"). "Add" and "Scan" are off. **The keypad takes digits**: the date is typed
while the name comes.

The scanner is Material's full-screen dialog over the page. A barcode read replaces the name and keeps the digits.

## A product added

1. **"Add"** starts the write. The page takes nothing while it runs, and keeps its look (`product-flight.md`).
2. **A failure** gives the page back, with its name and its digits, under the snackbar.
3. **A success** is acknowledged over the whole page, and the page under it is already the next product's, as it opened.
   A name kept for a second package would leave "Add" lit on a product with no date.

### The acknowledgement

The fridge of `product-flight.md`, in a layer over the whole window, the app bar included.

- **It takes every touch**, as the owner ruled. The name is read-only meanwhile, which closes the keyboard, and the date
  is held.
- **It is a state of the page**, left only when the fridge has gone: `update` rejects what the page's controls send
  meanwhile.
- **The system's back button leaves the page**: the product is written.
- The scrim is Material's, the `scrim` color at 32%. The fridge is centered in the window, not in what the keyboard
  leaves, so that a keyboard closing does not move it. The screen reader hears the product's name and expiration from
  the live region, and the fridge is hidden from it.

## The program

- **The phases** are `Editing { name }`, `LookingUp { barcode }`, `Scanning { name }`, `Adding { name, product }` and
  `Acknowledging`. The view model is one record in every phase. Under the scanner and in the last two phases each button
  is held where it would take. The name's field is `Editable`, `LookingUp` with its cancel, or `ReadOnly`, which keeps
  its look.
- **The date** is one child for the visit of the page. A product added tells it `Restarted`, which forgets the digits
  and keeps the order: a message, not another instance, so that the date reads its order once.
- **The date is held, not locked, while the page waits** (`lock: 'Held'`): it rejects every key and is drawn as it will
  take. Locked (`'Locked'`, the page that edits a product, while it saves), it is drawn disabled, but for the order's
  key. A locked keypad under the fridge would have lit up as the layer faded.
- **The product** is the name and its category with what the date concludes: `Never`, `On` a day, or `Undecided`, which
  adds nothing.
- **The clock ticks every 30 seconds** (`dates.md`), and the product is created at the last tick. The creation date is
  read for the freshness, where 30 seconds are lost in days, and for its day; the list orders by id. A tick every second
  would draw the whole page each time, for a precision nothing reads (the owner, 4 December 2026).
- **The fridge** is there exactly in `Acknowledging`: the page tells it a product only from `Adding`, and its `Gone`
  ends the phase. The page keeps the phase rather than reading the fridge's state, because the date reads whether it is
  held from the page's own state.
- **The name** is one union with what the lookup answered (`Name`, in `name.ts`): `Empty`, `NotFound { barcode }` and
  `Failed`, with no name, or `Named`, with its text, the category the lookup gave and, until the text changes, the
  product's page. A lookup and an acknowledgement hold none: there is no name to empty as they start, nor to give back.
- **What is typed** is taken in `Editing` alone. Every other phase locks it, and rejects a key typed in the frame
  before (`edit-product.md`, "A name locked rejects a key typed in the frame before"): a scanner closed without a code
  gives back the name it opened on, and an addition that fails the name it was adding.
- **The back button** closes the scanner, is held while a product is added, and otherwise leaves the page. The close
  button is under the layer during the acknowledgement, and takes nothing then.
- **The snackbar** stands 16dp above the dock's buttons, over every layer: the page draws it in a frame of its own over
  the window, which keeps clear of the keyboard and the system bars.

## Ruled out

- **Scan as an icon in the name's field**: too far from the thumb on a large phone, for what is used the most. **As a
  FAB over the panel**: on the reference it covers the days offered.
- **"Scan name"**: a barcode is scanned, not a name. **"Scan barcode"**: it does not fit the row at a font of 200%.
- **A keypad of four columns** (`1 2 3 ⌫`, `4 5 6` and the order's key, `7 8 9 0`): it moves `0` from where a phone's
  keypad has it.
- **The name focused as the page opens, and after each product**: the keyboard rose and fell at every scan.
- **"Cancel" in the dock during a lookup**, in the place of "Add": a tap meant for one could land on the other as the
  lookup ends.
