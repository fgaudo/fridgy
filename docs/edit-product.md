# Design: editing a product

The code is the page `src/app/children/edit-product/`, the date entry's program `src/app/programs/expiration/` and
its rules in `src/libs/dates/`, the snackbar's program `src/app/programs/snackbar/`, the tap on a row in
`src/app/children/home/children/products/`, `ProductStore.update` and `DateOrderStore` in
`src/infrastructure/storage/`. Read [`AGENTS.md`](../AGENTS.md), the `add-program`, `add-service` and `views` skills
and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing them. How the date is
laid out and drawn, on this page as on the page that adds products, is [`date-entry.md`](date-entry.md); how the
page rises and sinks, [`motion.md`](motion.md). This document does not repeat them. The facts about the code below
marked **verified** were checked against the tree on 4 December 2026; re-check them before relying on them.

## What it does

A tap on a product in Home opens a page that shows its name and its expiration date, lets the user change either
or remove the expiration, and saves the product under its id; Home's list then shows it changed, in its new
place. The name field shows the stored category as its leading icon, as the page that adds products does
(`add-products.md`, "The name"); the page cannot change it, and `Product.edit` keeps it
(`product-category.md`). Out of scope: the scanner and the lookup on Open Food Facts on this page, deleting from this page, changing
the creation date, repairing stored data that is not a product (`Invalid` rows), a confirmation before discarding
changes, animating a row that moves in Home's list after an edit (see "Later").

## Decisions

Taken with the owner; the reasons are in "Why it is so".

1. A tap on a product's row in Home opens the page; a long press selects. Once something is selected, a tap
   selects too, as Material's lists do.
2. The page edits the name and the expiration date; the creation date stays what it was.
3. The date entry (the toggles of the days the digits name, the digits as typed, the keypad, the order and its
   setting) is one program, `src/app/programs/expiration/`, which both pages declare as a child; the rules of
   typing a date are functions of `src/libs/dates/digit-date-entry.ts`. Decided on 2026-11-26.
4. Leaving the page discards the changes without asking.
5. The page's "Save" is a filled button docked at the bottom, where the thumb rests, as the page that adds products
   has "Add", not a text button in the app bar as Material's full-screen dialog draws it.
6. "Reset", an outlined button beside "Save" where the page that adds products has "Scan", gives the fields back as
   the page opened them, without asking. Decided on 3 December 2026.

## The user's experience

1. **From Home.** A tap on a valid product's row opens "Edit product", which rises from the bottom over Home as the
   page that adds products does (`motion.md`). A long press selects the row; once a selection exists, a tap on any
   row selects or deselects it, `Invalid` rows included, and opens nothing; the contextual bar's close button ends
   the selection and gives taps their meaning back. While nothing is selected, a tap does nothing on a row that is
   leaving and on an `Invalid` row (it can only be deleted), and while a deletion is in progress.
2. **The page.** Material's full-screen dialog, laid out as the page that adds products is (`date-entry.md`, "The
   page"). Read from the top: the app bar with its close button and the title "Edit product"; the name's outlined
   text field, with the product's name in it and a clear button while it holds one, not focused (the keyboard would
   cover the keypad, and the user may have come for the date); "Expires on" over the stored date spelled out ("No
   expiration" for a product that never expires); the keypad's panel, with the digits over the keys; and, docked
   under it, the filled button "Save" and the outlined "Reset". The fields appear once the order and the time are
   known, a moment after the page opens (see "The program"). The column scrolls when the screen is shorter than it
   (the keyboard open, a large font), and the dock stays in sight, above the navigation bar or the keyboard.
3. **The date.** The keypad types and erases digits, and the toggles show the days they name, as on the page that
   adds products (`date-entry.md`, "The date", "The digits"). On the untouched stored date (`date-entry.md`, "Edit
   product, the stored date untouched"), a digit starts a new date, and the backspace, pressed or held, removes the
   date, which removes the expiration: its digits are not shown, so none of them is erased. A product that never
   expired gets one by typing. The order's key asks for the next order; once it is kept, digits typed are cleared, and
   the untouched stored date stays, spelled out. The days offered are those on or after the day the product was
   created, or on or after its stored date (`Product.canBeEditedToExpireOn`, `docs/dates.md`): a past date can be
   entered with its year, since the user may be correcting a typo or recording a product bought past its date. The
   days are the device's. The keyboard goes down at a tap on the date, and stays up at the name's clear button, as
   on the page that adds products (`add-products.md`, "The name").
4. **Saving.** The button reads "Save", whatever the change: the date says "No expiration" when it is removed. It
   is enabled only while the fields describe a valid product (`Product.edit` accepts it) that differs from the
   stored one. A tap disables every control, puts Material's circular indicator in the button in place of its
   label, and writes the product; when the write has completed, the page leaves, and Home shows the product changed,
   where its new expiration orders it. When the write fails, the page gives the form back and a snackbar says
   `Couldn't save the product`; when nothing is stored under the id any more, the page keeps the form, every
   control disabled but the close button, and its snackbar says `This product no longer exists`; the page leaves
   when that snackbar does. An order that could not be kept says `Couldn't save the date order`, and the date keeps
   the order and the digits it had. A snackbar of the page leaves by itself after 4 seconds, 16dp above the dock's
   buttons, which it never covers.
5. **Resetting.** "Reset" is enabled while the fields differ from the page as it opened: the name as typed, or the
   date once a key was pressed on it. It is enabled where "Save" is not, on a name retyped with other spacing,
   digits that name no day, or digits naming the stored day. A tap puts the stored name back and the stored date
   untouched, spelled out; the order of the digits stays. The keyboard stays as it was.
6. **Leaving.** The app bar's close button and the back button leave the page, the changes discarded, without
   asking, also while it says that the product no longer exists. While the product is being saved, the close
   button is disabled and a press of the back button is held: the page is not left in the middle of a write.

## The date entry: what is shared, and what is not

Typing a date as digits is done by two pages. A program never imports a sibling, so what the two pages have in
common either moves up, a whole program to the root's `programs/`, or is written twice. The criterion of
`AGENTS.md`, applied layer by layer: a thing is shared when its truth lies outside the pages that use it, so that a
copy changed on its own would be a bug; it is written twice when the pages may legitimately differ in it, and
sharing it would take parameters that describe the caller.

- **The rules of typing a date** (which keys apply, which days the digits name, which one is the date) know
  nothing of the app: `src/libs/dates/digit-date-entry.ts`, generic as everything under `libs/`. An `Entry` is the
  digits and the day picked among those they name; `typeDigit`, `eraseDigit` and `clear` answer the entry after a
  key, or `None` when the key does not apply (a date's longest already typed, nothing to erase or clear), and drop
  the day picked, as new digits name other days; `offered` reads the days the digits name, in an order from a day,
  among those allowed, each with how the digits fall in its parts (`date-entry.md`, "Which days"); `named` is the
  day picked while still offered, or else the day offered named; `choose` answers `None` when the day is not
  offered or is the one already named, so that a tap on the chosen toggle does nothing; `canComplete` says whether
  more digits can still name a day allowed, so that a digit leading to no date is not taken. It tries, for each way
  to cut the digits and each day and month they agree with, only the latest year, which is enough because a later
  day is allowed wherever an earlier one is (**verified** against every way of typing more digits after five or
  more, and against `nearestCompletion` for any count of digits where no day before today is allowed, in every
  order). `digit-dates.ts` has the inverse of `datesOf` for a date's longest form, `digitsOf` (`DDMMYY` in `DMY`),
  with the property that `datesOf(digitsOf(date, order), today, order)` is `[date]` for every order, and every
  today whose window holds the date's year (**verified** on `datesOf`: of the four ways to cut six digits, only two
  digits of day and two of month leave the year 0 or 2 digits, so six digits name one day at most). A year is two
  digits, read from 50 years before today's to 49 after (`date-entry.md`). In the date's program, a rule answering
  `None` is `reject` in `update` and a key withheld in the model, so that the model agrees with `update` by
  construction; `dispatchViolations` checks it on the real view.
- **The date's state machine, its model and its view** (the date as stored or typed, the order and its setting,
  the toggles, the digits and the keypad) are one program, `src/app/programs/expiration/`, a child of both pages.
  Its page starts it from the stored product or none (its flags), tells it today and the zone, which are all it
  reads of the clock, and whether the form takes input (`PageChanged`, by its declaration's `tell`): a tick that
  changes neither tells it nothing. The page reads as its `output` what it concludes (`conclusion`:
  `Undecided`, `Never` or `On { day }`) and whether the date is as it started (`isKept`). "Reset" tells it
  `Restarted`, which makes it `Kept` again. An order that could not be kept is its event, `OrderNotKept`, which the
  page tells in its snackbar. Its view gives two pieces, the result and the keypad, which the form places.
- **The form** (which pieces, in what order, and where the snackbar stands over the dock) is drawn once
  (`#material/form-page.tsx`). The name's field, the dock's buttons and what they read, and the model that holds the
  page's own messages are each page's. A program for the name was left out: on the page that adds, the name is the
  lookup's for a while, and the page that edits has none of it.

## The program (`src/app/children/edit-product/`)

A page of the root, started from flags: the root declares it a child that is there while it is shown
(`Tea.childWhen`), with the flags its `Page.EditProduct` carries from Home's event. Same shape as every program; its
children are the date (`Expiration`) and the snackbar (`Snackbar`). Its own state is
`{ id, original, form }`, the form one union: `Loading | Editing | Saving | Gone`.

- **The flags are the id and the product the row shows**, valid by construction. The page edits what the user saw,
  and never reads the product again (see "Why it is so"); the storage still has the last word when the page saves
  (see "The write").
- **The date's child is there from the start**, so that it reads the order of a date's digits while the page waits
  for the clock. It is told no time and `Locked` until the first tick, and `Taken` only while the form is `Editing`.
- **`Loading` waits for the clock, and the model stays `Loading` until the date's order is known.** Without today,
  no day is offered, so the stored date would show "Not an upcoming date" and "Save" would be withheld for a frame;
  the first tick makes the form `Editing`. The order comes from the child's setting, and the keypad takes no key
  without it: until the child's model shows the order known, the page's model is `Loading`, the app bar alone. The
  page that adds products draws the date with the order unknown, since it starts with no digits.
- **`Kept` is a state of the child's date, not digits computed once.** The untouched date is shown spelled out,
  whatever the order, and holds no digits: digits on their own read two ways (`03/02/2027`). A digit on `Kept`
  starts a new entry; the backspace, pressed or held, removes a stored date whole, to `Typed` with no digits, and
  has nothing to remove from a product that never expires. A `Some` from a rule becomes `Typed { entry }`.
- **The untouched stored date names the stored expiration itself**, not the day its digits name, and an edit
  allows it even when it falls before the creation's day in the zone the phone is in now (`docs/dates.md`).
  "Changed" compares the made product, not the typed text: `Product.edit` normalizes the name, so a name retyped
  with other spacing is not a change. The page makes it from the name and the child's `output`, in `update` and in
  `makeModel`, never from a copy of the date.
- **"Reset" is measured on the fields, "Save" on the product.** `FieldsReset` is accepted exactly where it changes
  the state: the name differs from the stored one as typed, or the date's `isKept` is false. It sets the name back
  and tells the date `Restarted`, in one step.
- **"Save" says the expiration shown.** `SaveStarted` carries it, and is rejected once a key, or midnight, has changed
  the day. It does not carry the product: a tap would be lost for a letter typed in the frame before.
- **Only a completion leaves `Saving`**: its controls are disabled, and `Saved` outside it is a defect. `Saved`
  leaves the page; `Failed` gives the form back with the snackbar; `Gone` enters `Gone`.
- **A key typed in the frame before a write is kept.** It may arrive during the write, and the field, which holds its
  own text, shows it: the name stores it, and a failure gives the name back as the field shows it. The page that adds
  products does the same while it adds (`add-products.md`), and empties the name on a success.
- **`Gone` tells its own failure.** How the user learns of a child's failure stays in that child, so the page
  stays, the form shown and taking no input, until its snackbar has stood its time; the snackbar's `Expired` event
  then asks to be left with `LeaveRequested`, as the close and back buttons do at once. Its snackbar stands until
  the page goes: an order not kept is not told over it.
- **Subscriptions**, always on while the page is there, which is while it is shown: the clock every 30 seconds, as
  Products' (only today and the zone are needed, for a date typed without a year and the zone the product is
  edited in). The changes of the date order's setting are the date's own subscription, and the snackbar's timer
  the snackbar's.
- **The back button** is the root's, which tells the page each press (`external`): the press leaves the page, or
  is held while saving, so that the platform does not leave the app.
- **The view** (`view.tsx`) is the form that AddProducts draws too (`formPage`, `#material/form-page.tsx`): the app
  bar, which takes `surfaceContainer` once the column scrolls under it; in a `ScrollView`, the name field and the
  date's result, then the date's keypad; and the dock with "Save" and "Reset". The snackbar is over it. Its model is `Loading`, the app bar alone, or `Form`, the fields with
  their controls. While `Saving` and `Gone`, the page's own are off, but two: the close button takes in `Gone`, and
  "Save" is held while `Saving`, under the circular indicator that `isSaving` draws in it. The date is then `Locked`:
  it takes nothing, and is drawn disabled but for the order's key, which keeps its look. The root keys the page by its
  name and its instance. No acknowledgement: the page leaves, and the list shows the change.

## Home and its child

`Products` raises the event `EditRequested { id, product }`, the product taken from the item in `update`, so that
no parent reads the child's state; `Home` closes its menu and forwards it, and the root shows the page (it honours
Home's requests only while Home is shown, so a double tap opens it once). The model decides what a tap does
(`maybeTap`, made by `itemSelectionOf` in `selection.ts`): opening a `Valid` row while nothing is selected, the row's
toggle while selecting, nothing while deleting. The view gives it to the row's `onPress`, and the long press's toggle
to its `onLongPress`, on a `holdable` (`#material/holdable.tsx`).

## The write: `ProductStore.update` (`src/infrastructure/storage/products.ts`)

The page's command asks the products' store. `update(id, snapshot)` writes the snapshot under the id, its
expiration added, changed or removed with it, all or nothing; the pages see the change through the store's
`changes`, not through the write. It fails with `ProductsWriteError` when the storage could not be written and with
`ProductNotStored` when nothing is stored under the id: the product was deleted since it was opened, an expected
state of the world. A plain effect: one product is saved at a time. The id is a `ProductId`, which only the store
makes, from a row it read: an id that names no row is one whose product was deleted. SQLite gives a new row the id
of the last one deleted (`INTEGER PRIMARY KEY`, no `AUTOINCREMENT`), but no product is added while the page is
shown.

One statement, with no transaction of its own: an `UPDATE` of the product's whole row, its expiration included, with
`RETURNING`, read with `SqlSchema.findOneOption` (`None`: no row has the id, and nothing is written).

- **Not `repository.update`** of the `SqlModel` repository: **verified** in
  `node_modules/effect/dist/sql/SqlModel.js`, it turns the `NoSuchElementError` of a missing row into a defect
  (`Effect.catchTag("NoSuchElementError", Effect.die)`), and a product deleted since it was opened is an expected
  state of the world, not a bug.
- The creation date is written too, unchanged: the store replaces what is under the id with the snapshot, so that
  what is written reads back as itself and nothing else, and the page's decision to keep the creation date stays
  the page's.

### The date order's setting

The order the digits are read in is kept by `DateOrderStore` (`src/infrastructure/storage/date-order.ts`), which
the date's program asks as it is, and both pages reach through their child. It holds the setting's key and how its
text is read (the order's `Schema`, the fall-back to the device's locale), on `SettingStore`, and gives the order's
`changes` and a `set`.

The setting is the only source of the order in use. The key only asks the setting to keep the next order, and the
date reads its digits in it once `changes` reports it: the order in use is always the one the setting reports. Until
the report, a moment after the press, the date is still in the old order:

- two presses ask for the same order, and change it once;
- a digit typed is read in the old order, then cleared with the others;
- a product added or saved takes the day shown, and its digits are cleared while it is written. Should that write then
  fail, the page comes back with no expiration, in place of the digits.

## Why it is so

- **A shared child for the date.** The date's state, `update` handlers, model and view are what both pages need
  nearly as they are. Writing all but the rules twice would copy a state machine; a module of model fragments and
  view pieces generic in the page's message is what `AGENTS.md` rules out ("never as fragments of model or view").
  A child program is not a copy of state down and back up: its `output` gives the page the day the date concludes
  on, read in the page's `update`, and its declaration's `tell` hands down the clock and the lock from the page's
  state. The order and its setting are the child's own, and the lower bound of the days follows from its flags,
  the stored product or none.
- **A tap to open, a long press to select.** Material's lists open an item on a tap, select on a long press, and
  once in selection mode select on a tap. That a long press delivers no tap is checked by the `android-release`
  skill's pass.
- **Discarding changes without asking.** Material's full-screen dialog may confirm before discarding. The app has
  no dialog, and prefers an undo to a confirmation; here there is nothing to undo, and the edits are short to redo.
  Should the owner want one, it is a state of the page (`ConfirmingDiscard`), closed by the back button first, as
  the guide's rule for a page's back button says.
- **"Reset" in the dock, outlined.** The dock is in reach of the thumb, as on the page that adds products; the app
  bar is not, and a restore button on each field would crowd them, the name's trailing button already clearing it.
  "Reset" is outlined, not filled: it only changes the fields. Tonal, in `secondaryContainer`, it would take the
  color of the order's key above it, with the keys' height and shape, and read as one more key; outlined, the one
  shape on the panel with no fill, it reads as the dock's, and the panel needs no divider nor a tone of its own for
  the dock. It is built as "Scan" is, `restart_alt` and the word. "Save" says only "Save": "Save without date"
  wrapped beside "Reset" on the reference, and the date already says "No expiration". There is no undo and no
  confirmation, for the reason leaving has none; an undo would need the date to give back the digits it forgot.
- **Dates in the past.** Allowing any day from the creation day on means the toggles may offer a day already past,
  which the list will show expired at once. Only days from today would forbid correcting a product whose date was
  mistyped as a later one after it had passed, and recording a product bought past its date. The domain's own rule
  decides: from the creation day.
- **Which fields.** The creation date is not editable: nothing in the UI shows it as a date, only as the start of
  the life the badge's ring draws, and a form for it would need a second date entry. Changing the expiration of
  an old product stretches or shrinks that life, which is what the ring shows.
- **The product in the flags, not re-read.** The page trusts the row the user tapped. Nothing writes the product
  while the page is shown: Home's subscriptions, its snackbar's timer included, run only while Home is shown (the
  root's `listening`), and its commands only insert or delete, never touch another id. The storage still refuses
  a save of a deleted product (`ProductNotStored`). Observing the product from the page would add a read service
  for a case the write already handles, and tell it no better than `Gone` does.
- **The fields a moment late.** `Loading` draws the app bar alone until the clock and the date's setting answer, a
  database read under the page's entrance. Drawing the fields with a keypad that takes nothing and a wrong line for
  a frame was judged worse than an honest state.
- **The row's move in the list.** After an edit, Home's list comes back with the product in its new place (ordered
  by expiration, the store's `changes`). Home's rows have no motion (`motion.md`, "Home's rows"), so an edited row
  jumps there.

## Verified, and not

The rules, the page, `Products`, the products' store (the update, and the list seeing an update) and the root's
scenarios are tested (`bun test`). On Android, the page is part of the `android-release` skill's pass; each pass
run, with its day and what it found, is in `docs/testing.md` ("Verified, and not"), and the date's layout on this
page in `date-entry.md` ("Seen").

## Later

- Deleting from the page (an overflow item in the app bar, with Home's snackbar on return).
- The scanner and the lookup on this page, to rename a product from its barcode.
- Editing the creation date ("bought on"), with the disc's meaning in mind: a third use of `programs/expiration`,
  or a program of its own where its rules differ.
- A transition for a row that moves in Home's list.
- A confirmation before discarding changes, should the owner want one.
