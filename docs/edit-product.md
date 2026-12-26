# Design: editing a product

The page `src/app/children/edit-product/`, the date entry's program `src/app/programs/expiration/` and its rules in
`src/libs/dates/`, and the writes behind them. How the date is drawn is [`date-entry.md`](date-entry.md); how the page
rises and sinks, [`motion.md`](motion.md). Read [`AGENTS.md`](../AGENTS.md), the `add-program`, `add-service` and
`views` skills and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing them.

## What it does

A tap on a product in Home opens a page that shows its name and its expiration date, lets the user change either or
remove the expiration, and saves the product under its id. The name field shows the stored category, which the page
cannot change ([`product-category.md`](product-category.md)).

Out of scope: the scanner and the lookup on this page, deleting from it, changing the creation date, repairing stored
data that is not a product (`Invalid` rows).

## Decisions

1. **A tap on a row opens the page; a long press selects.** Once something is selected, a tap selects too, as Material's
   lists do.
2. **The creation date stays what it was**: the UI shows it only as the start of the life the disc's ring draws, and a
   form for it would need a second date entry.
3. **The date entry is one program**, which both pages declare as a child.
4. **Leaving the page discards the changes without asking.** The app has no dialog, and prefers an undo to a
   confirmation; here there is nothing to undo, and the edits are short to redo. Should the owner want one, it is a
   state of the page, closed by the back button first.
5. **"Save" is a filled button docked at the bottom**, where the thumb rests, as "Add" is, not a text button in the app
   bar.
6. **"Reset"**, beside it, gives the fields back as the page opened them, without asking. It is outlined: tonal, it
   would read as one more key, like the order's above it. "Save" says only "Save": "Save without date" wrapped beside it
   on the reference.
7. **Any day from the creation's on is allowed**, a past one included: the user may be correcting a typo, or recording a
   product bought past its date.

## The user's experience

1. **From Home.** A tap on a valid product's row opens "Edit product". While something is selected, a tap on any row, an
   `Invalid` one included, selects or deselects it. While nothing is, a tap does nothing on an `Invalid` row. It does
   nothing while a deletion is in progress.
2. **The page.** Material's full-screen dialog, laid out as the page that adds products is. The name's field holds the
   product's name and a clear button, and is not focused: the keyboard would cover the keypad, and the user may have
   come for the date. The fields appear once the order and the time are known, a moment after the page opens.
3. **The date.** `date-entry.md`, "The date" and "The digits". The keyboard goes down at a tap on the date, and stays up
   at the name's clear button (`add-products.md`, "The name").
4. **Saving.** "Save" is enabled only while the fields describe a valid product that differs from the stored one. A tap
   disables every control, puts Material's circular indicator in the button, and writes the product; then the page
   leaves, and Home shows the product in its new place. The snackbars leave by themselves after 4 seconds:
   - the write failed: `Couldn't save the product`, and the form is back;
   - nothing is stored under the id any more: `This product no longer exists`, every control disabled but the close
     button, and the page leaves when the snackbar does;
   - an order that could not be kept: `Couldn't save the date order`, the date keeping the order and the digits it had.
5. **Resetting.** "Reset" is enabled while the fields differ from the page as it opened, so where "Save" may not be: a
   name retyped with other spacing, digits that name no day, or digits naming the stored day. The order of the digits
   and the keyboard stay as they were.
6. **Leaving.** The close button and the back button leave the page, also while it says that the product no longer
   exists. While the product is being saved, the first is disabled and a press of the second is held.

## The date entry: what is shared, and what is not

By the criterion of `AGENTS.md` ("Shared things move up"):

- **The rules of typing a date** know nothing of the app: `src/libs/dates/digit-date-entry.ts`. An `Entry` is the digits
  and the day picked among those they name. `typeDigit`, `eraseDigit` and `clear` answer the entry after a key, or
  `None` when the key does not apply, and drop the day picked. `offered` reads the days the digits name; `named` is the
  day picked while still offered, or else the day offered named; `choose` answers `None` for a day not offered or
  already named. A `None` is `reject` in `update` and a key withheld in the view model. `canComplete` tries, for each
  way to cut the digits, only the latest year, which is enough because a later day is allowed wherever an earlier one
  is.
- **The date's state machine, its view model and its view** are the child `programs/expiration`. Its flags are the
  stored product or none. Its `input` is today, the zone and `lock`, so that a tick that changes none of them changes
  nothing of it. Its `output` is what it concludes (`conclusion`: `Undecided`, `Never` or `On { day }`) and whether the
  date is as it started (`isKept`). "Reset" tells it `Restarted`. An order that could not be kept is its event,
  `OrderNotKept`, which the page tells in its snackbar.
- **The form** is drawn once (`#material/form-page.tsx`). The name's field, the dock's buttons and the view model that
  holds the page's own messages are each page's. A program for the name was left out: on the page that adds, the name is
  the lookup's for a while.

## The program

A page of the root, started from flags, with the date and the snackbar as children. Its state is
`{ id, original, form }`, the form one union: `Loading | Editing | Saving | Gone`.

- **The flags are the id and the product the row shows.** The page never reads the product again: nothing writes it
  while the page is shown, since Home's subscriptions stop and its commands only insert or delete. The storage has the
  last word when the page saves.
- **`Loading` waits for the clock, and the view model stays `Loading`**, the app bar alone, **until the date's order is
  known** too. Without the time, no day is offered, and there is no zone to edit the product in; without the order, the
  keypad takes no key. The date's child is there from the start, to read the order meanwhile.
- **`Kept` is a state of the child's date, not digits computed once**: digits on their own read two ways (`03/02/2027`).
  A digit starts a new entry; the backspace removes a stored date whole, to `Typed` with no digits.
- **The untouched stored date names the stored expiration itself**, which an edit allows even before the creation's day
  in the phone's zone (`docs/dates.md`).
- **"Reset" is measured on the fields, "Save" on the product.** `Product.edit` normalizes the name, so other spacing is
  no change. The page makes the product from the name and the child's `output`, in `update` and in `makeViewModel`,
  never from a copy of the date.
- **"Save" says the expiration shown.** `SaveStarted` carries it, and is rejected once a key, or midnight, has changed
  the day. It does not carry the product: a tap would be lost for a letter typed in the frame before.
- **A name locked rejects a key typed in the frame before.** React Native draws the lock later than `update` sets it, so
  a key may still arrive during the write. Kept, it would be shown and not be in what is written. Rejected, it is taken
  back: React Native gives the field the view model's text, during the write and after its failure. Seen on both pages,
  on the emulator (API 37, 26 December 2026), where the field, already drawn locked, dropped the key before `update`. A
  failure gives back the name it was writing.
- **`Gone` tells its own failure**: the page stays, taking no input, until its snackbar has stood its time; the
  snackbar's `Expired` then asks to leave. An order not kept is not told over it.
- **The clock ticks every 30 seconds**, as Home's: only today and the zone are needed.
- **While `Saving` and `Gone`** the page's controls are off, but two: the close button takes in `Gone`, and "Save" is
  held while `Saving`, under the indicator that `isSaving` draws in it. The date is then `Locked`: drawn disabled but
  for the order's key. No acknowledgement: the page leaves, and the list shows the change.

## Home

Home raises the event `EditRequested { id, product }`, the product taken from the item in `update`, so that the root
reads nothing of Home's state. The view model decides what a tap does (`maybeTap`, made by `itemSelectionOf` in
`selection.ts`): opening, the row's toggle, or nothing. A row's move in the list after an edit is a jump (`motion.md`,
"Home's rows").

## The write: `ProductStore.update` (`src/infrastructure/storage/products.ts`)

`update(id, snapshot)` replaces what is under the id with the snapshot, in one `UPDATE … RETURNING` of the whole row,
the creation date included, unchanged: that the page keeps it stays the page's decision. It fails with
`ProductsWriteError` when the storage could not be written, and with `ProductNotStored` when no row has the id: the
product was deleted since it was opened, an expected state of the world.

- **Not `repository.update`** of the `SqlModel` repository: it turns the `NoSuchElementError` of a missing row into a
  defect (`node_modules/effect/dist/sql/SqlModel.js`, read on 4 December 2026).
- SQLite gives a new row the id of the last one deleted (`INTEGER PRIMARY KEY`, no `AUTOINCREMENT`), but no product is
  added while the page is shown.

### The date order's setting

The order the digits are read in is kept by `DateOrderStore` (`src/infrastructure/storage/date-order.ts`), on
`SettingStore`. The setting is the only source of the order in use: the key only asks it to keep the next order, and the
date reads its digits in it once `changes` reports it. Until the report, a moment after the press, the date is still in
the old order:

- two presses ask for the same order, and change it once;
- a digit typed is read in the old order, then cleared with the others;
- a product added or saved takes the day shown, and its digits are cleared while it is written. Should that write then
  fail, the page comes back with no expiration, in place of the digits.

## Later

- Deleting from the page (an overflow item in the app bar, with Home's snackbar on return).
- The scanner and the lookup on this page, to rename a product from its barcode.
- Editing the creation date ("bought on"): a third use of `programs/expiration`, or a program of its own where its rules
  differ.
- A transition for a row that moves in Home's list.
