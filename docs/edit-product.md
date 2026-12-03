# Design: editing a product

> **Written for the web build.** This design predates the move to React Native (2026-10-29). What it decides of
> the program, its states, messages and services stands; what it says of the view (snabbdom, `styles.css`, the
> WebView, Capacitor, the browser) describes the web build, and is drawn again on React Native as the `views`
> skill says.
>
> **The date's layout is redrawn** by [`date-entry.md`](date-entry.md), decided and implemented on 3 December
> 2026: where the two differ, that one decides.

Implemented on 2026-10-28, and seen on Android in the emulator the same day (see "Verified, and not"). The code is
the page `src/app/children/edit-product/`, the date entry's program
`src/app/programs/expiration/` and its rules in `src/libs/dates/`, the snackbar's program
`src/app/programs/snackbar/`, the tap on a row in `src/app/children/home/children/products/`, `ProductStore.update`
and `DateOrderStore` in `src/infrastructure/storage/`. Read [`AGENTS.md`](../AGENTS.md), the `add-program`,
`add-service` and `views` skills and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`,
before changing them. The facts about the code below marked **verified** were checked against the tree on
2026-10-28; re-check them before relying on them.

## What it does

A tap on a product in Home opens a page that shows its name and its expiration date, lets the user change either
or remove the expiration, and saves the product under its id; Home's list then shows it changed, in its new
place. Out of scope: the scanner and the lookup on Open Food Facts on this page, deleting from this page, changing
the creation date, repairing stored data that is not a product (`Invalid` rows), a confirmation before discarding
changes, animating a row that moves in Home's list after an edit (see "Later").

## Decisions

Taken with the owner before the work started; the reasons and the alternatives are in "Open points, and what was
decided".

1. A tap on a product's row in Home opens the page; a long press keeps selecting. Once something is selected, a
   tap selects too, as Material's lists do.
2. The page edits the name and the expiration date; the creation date stays what it was.
3. The date entry (the toggles of the days the digits name, the digits as typed, the keypad) is
   one program, `src/app/programs/expiration/`, with its view and the setting of its order, which both pages
   declare as a child; the rules of typing a date are functions of `src/libs/dates/digit-date-entry.ts`. Taken
   first as "only the rules shared", and replaced on 2026-11-26 (see "Sharing the date entry").
4. Leaving the page discards the changes without asking.
5. The page's "Save" is a filled button at the bottom, where the thumb rests, as the steps of `add-products`
   have theirs, not a text button in the app bar as Material's full-screen dialog draws it.
6. "Reset", an outlined button beside "Save" where `add-products` has "Scan", gives the fields back as the page opened
   them, without asking. Decided with the owner on 3 December 2026 (see "Resetting the fields").

## The user's experience

1. **From Home.** A tap on a valid product's row opens "Edit product", which rises from the bottom over Home
   as the page that adds products does. A long press selects the row; once a selection exists, a tap on any row
   selects or deselects it, `Invalid` rows included, and opens nothing; the contextual bar's close button ends the
   selection and gives taps their meaning back. While nothing is selected, a tap does nothing on a row that is
   leaving and on an `Invalid` row (it can only be deleted), and while a deletion is in progress.
2. **The page.** Material's full-screen dialog, laid out as the page that adds products is, read from the
   top: the app bar with its close button and the title "Edit product"; the name's outlined text field, with
   the product's name in it and a clear button, not focused (the keyboard would cover the keypad, and the user
   may have come for the date); under it, "Expires on" over the stored date spelled out ("No expiration" for a
   product that never expires); at the bottom, the keypad's panel, with the digits typed over the keys, and the
   filled button "Save" and the outlined "Reset" docked under it (`date-entry.md`). The fields appear once the order and the time are known, a moment after the page opens (see "The
   program"). The fields' column scrolls when the screen is shorter than it (the keyboard open, a large font), as
   the `android-release` skill says of every page, and the dock stays in sight, above the navigation bar or the
   keyboard.
3. **The date and the digits**, as on the page that adds products: on the untouched stored date, the date spelled
   out, and over the keys "Type a new date to change it"; then the digits as typed over the keys (the hint before
   the first), and as the date the toggles of the days proposed (`date-entry.md`, "Which days"), one chosen
   already, the placeholders before the first digit. A digit after which no day the product may expire on can be named is not taken.
4. **The date.** The keypad types and erases the digits, as on the page that adds products, and the backspace held
   clears them. On the untouched stored date, a digit starts a new date, and the backspace, pressed or held, removes
   the date, which removes the expiration: its digits are not shown, so none of them is erased. A product that never
   expired gets one by typing. The order's key reads the digits in the next order; digits already typed are
   cleared, and the untouched stored date stays, spelled out (`date-entry.md`). The days offered are those the digits name on or after the day the product was
   created, or on or after its stored date (`Product.canBeEditedToExpireOn`, `docs/dates.md`): a past date can be
   entered with its year, since the user may be correcting a typo or recording a product bought past its date;
   without a year, a day is the next one on or after today, digits alone are a day or a month as the order says
   (`date-entry.md`, "Which days"), and the toggles start from the day nearest today, as `DigitDates.datesOf` reads
   them. The days are the device's.
5. **Saving.** The button reads "Save", whatever the change: the date line says "No expiration" when the date is
   removed, as "Add" does on the page that adds products. The
   button is enabled only while the fields describe a valid product (`Product.edit` accepts it)
   that differs from the stored one. A tap disables every control, shows the circular indicator in the button
   and writes the product; when the write has completed, the page leaves, and Home shows the product changed,
   where its new expiration orders it. When the write fails, the page gives the form back and a snackbar says
   `Couldn't save the product`; when nothing is stored under the id any more, the page keeps the form, every
   control disabled but the close button, and its snackbar says `This product no longer exists`; the page leaves
   when that snackbar does. A snackbar of the page leaves by itself after 4 seconds, 16dp above the dock's
   buttons, which it never covers.
6. **Resetting.** "Reset" is enabled while the fields differ from the page as it opened: the name as typed, or the
   date once a key was pressed on it. It is enabled where "Save" is not, on a name retyped with other spacing,
   digits that name no day, or digits naming the stored day. A tap puts the stored name back and the stored date
   untouched, spelled out; the order of the digits stays. The keyboard stays as it was.
7. **Leaving.** The app bar's close button and the back button leave the page, the changes discarded, without
   asking, also while it says that the product no longer exists. While the product is being saved, the close
   button is disabled and a press of the back button is held: the page is not left in the middle of a write.

## The date entry: what is shared, and what is not

Typing a date as digits is done by two pages. A program never imports a sibling, so what the two pages have in
common either moves up, a whole program to the root's `programs/`, or is written twice. The criterion, now in
`AGENTS.md`, applied layer by layer: a thing is shared when its truth lies outside the pages that use it, so
that a copy changed on its own would be a bug; it is written twice when the pages may legitimately differ in it,
and sharing it would take parameters that describe the caller.

- **The rules of typing a date** (which keys apply, which days the digits name, which one is the date) know
  nothing of the app: `src/libs/dates/digit-date-entry.ts`, generic as everything under `libs/`. An `Entry` is
  the digits and the day picked among those they name; `typeDigit`, `eraseDigit` and `clear` answer the entry
  after a key, or `None` when the key does not apply (a date's longest already typed, nothing to erase or clear),
  and drop the day picked, as new digits name other days; `offered` reads the days the digits name, in an order
  from a day, among those allowed, each with how the digits fall in its parts: the day named, and the nearest other
  day more digits would name, cut another way, or the other of two read either way (`date-entry.md`, "Which days");
  `named` is the day picked while still offered, or else the day offered named;
  `choose` answers `None` when the day is not offered or is the one already named, so that a tap on the chosen
  toggle does nothing; `canComplete` says whether more digits can still name a day allowed, so that a date half
  typed is not shown as a wrong one. It tries, for each way to cut the digits and each day and month they agree
  with, only the latest year, which is enough because a later day is allowed wherever an earlier one is
  (**verified** against every way of typing more digits after five or more, and against `nearestCompletion` for
  any count of digits where no day before today is allowed, in every order). `digit-dates.ts` has the inverse of `datesOf` for a date's longest form, `digitsOf`
  (`DDMMYY` in `DMY`), with the property that `datesOf(digitsOf(date, order), today, order)` is `[date]` for
  every order, and every today whose window holds the date's year (**verified** on `datesOf`: of the four ways to
  cut six digits, only two digits of day and two of month leave the year 0 or 2 digits, so six digits name one day
  at most). A year is two digits since 3 December 2026, read from 50 years before today's to 49 after
  (`date-entry.md`). In the date's
  program, a rule answering `None` is `reject` in `update` and a key withheld in the model, so that the model
  agrees with `update` by construction; `dispatchViolations` checks it on the real view.
- **The date's state machine, its model and its view** (the date as stored or typed, the order and its
  setting, the toggles, the digits and the keypad) are one program,
  `src/app/programs/expiration/`, a child of both pages. Its page tells it the time and whether the form is
  locked (`PageChanged`, by its declaration's `tell`), starts it from the stored product or none (its flags),
  and reads as its `output` what it concludes (`conclusion`: `Undecided`, `Never` or `On { day }`) and whether the
  date is as it started (`isKept`). "Reset" tells it `Restarted`, which makes it `Kept` again. An order that could not be
  kept is its event, `OrderNotKept`, which the page tells in its snackbar.
- **The composition** (which pieces, in what order, where the button is and what it reads, the model that holds
  the page's own messages) is each page's. Each page places the date's view in its column.

## The program (`src/app/children/edit-product/`)

A page of the root, started from flags: a program that declares `flags` has an `init` that is a function of
them, and the root declares the page a child that is there while it is shown, with the flags its
`Page.EditProduct` carries from Home's event. Same shape as every program; its children are the date
(`Expiration`, always there, so that it reads the order of a date's digits while the page waits for the clock, and
locked unless the form is edited) and the snackbar (`Snackbar`). Its own state is `{ id, original, keyboardInset, form }`, the
form one union: `Loading | Editing | Saving | Gone`.

- **The flags are the id and the product the row shows**, valid by construction. The page edits what the user
  saw, and never reads the product again: nothing else writes it while the page is shown (Home's deletion and its
  undo act only from Home, which is under the page), and the storage still has the last word when the page saves
  (see "The service").
- **`Loading` waits for the clock alone, and the model stays `Loading` until the date's order is known.**
  Without today, no day is offered, so the stored date would show "Not an upcoming date" and "Save" would be
  withheld for a frame; the first tick makes the form `Editing`, and the date's child starts then, its date
  `Kept`. The order comes from the child's setting, a moment after it starts, and the keypad takes no key without
  it: until the child's model shows the order known, the page's model is `Loading`, the app bar alone.
  `add-products` draws the date with the order unknown, since it starts with no digits.
- **`Kept` is a state of the child's date, not digits computed once.** The untouched date is shown spelled out,
  whatever the order, and holds no digits: digits on their own read two ways (`03/02/2027`). A digit on `Kept`
  starts a new entry; the backspace, pressed or held, removes a stored date whole, to `Typed` with no digits, and has
  nothing to remove from a product that never expires. A `Some` from a rule becomes `Typed { entry }`.
- **The untouched stored date names the stored expiration itself**, not the day its digits name, and an edit
  allows it even when it falls before the creation's day in the zone the phone is in now (`docs/dates.md`).
  "Changed" compares the made product, not the typed text: `Product.edit` normalizes the name, so a name retyped
  with other spacing is not a change. The page makes it from the name and the child's `output`, in `update` and
  in `makeModel`, never from a copy of the date.
- **"Reset" is measured on the fields, "Save" on the product.** `FieldsReset` is accepted exactly where it changes
  the state: the name differs from the stored one as typed, or the date's `isKept` is false. It sets the name back
  and tells the date `Restarted`, in one step.
- **Only a completion leaves `Saving`**: its controls are disabled, `Saved` outside it is a defect, and a key
  typed just before is kept, as `add-products` does. `Saved` leaves the page; `Failed` gives the form back with
  the snackbar; `Gone` enters `Gone`.
- **`Gone` tells its own failure.** How the user learns of a child's failure stays in that child, so the page
  stays, the form shown and taking no input, until its snackbar has stood its time; the snackbar's `Expired`
  event then asks to be left with `LeaveRequested`, as the close and back buttons do at once. Its snackbar stands
  until the page goes: an order not kept is not told over it.
- **Subscriptions**, always on while the page is there, which is while it is shown: the clock every 30 seconds,
  as Products' (only `today` is needed, for a date typed without a year; `add-products` ticks every second
  because the creation date is taken from it, which this page never does); the keyboard. The changes of the date
  order's setting are the date's own subscription, and the snackbar's timer the snackbar's.
- **The back button** is the root's, which tells the page each press (`external`): the press leaves the page, or
  is held while saving, so that the platform does not leave the app.
- **The view** is the app bar and the name field of `add-products`, the latter without the scanner's button and
  the supporting text, the date's pieces (`programs/expiration/view.tsx`: the result and the keypad, placed as
  `date-entry.md` says), the snackbar and the dock's buttons, the controls disabled while `Saving` and
  `Gone` (the close button stays in `Gone`). `Loading` draws the app bar alone. The root keys the page by its name
  and its instance, rising and sinking as `AddProducts` does. No acknowledgement: the page leaves, and the list shows
  the change.

## Home and its child

`Products` raises the event `EditRequested { id, product }`, the product taken from the item in `update`, so that
no parent reads the child's state; `Home` forwards it, and the root shows the page (it honours Home's requests
only while Home is shown, so a double tap opens it once). The model decides what a tap does (`maybeTap` in
`ItemSelection`): opening a `Valid` row while nothing is selected, the row's toggle while selecting, nothing
while deleting and on a leaving row; the view attaches whatever message it holds to `click`.

## The write: `ProductStore.update` (`src/infrastructure/storage/products.ts`)

The page's command asks the products' store. `update(id, snapshot)` writes the snapshot under the id, its
expiration added, changed or removed with it, in one transaction; the pages see the change through the store's
`changes`, not through the write. It fails with `ProductsWriteError` when the storage could not be written and
with `ProductNotStored` when nothing is stored under the id: the product was deleted since it was opened, an
expected state of the world. A plain effect: one product is saved at a time. The id is a `ProductId`, which only
the store makes, from a row it read: an id that names no row is one whose product was deleted. SQLite gives a new
row the id of the last one deleted (`INTEGER PRIMARY KEY`, no `AUTOINCREMENT`), but no product is added while the
page is shown.

In one transaction: the product's row is updated and read back with `SqlSchema.findOneOption` (`None` ends the
transaction, nothing written), then the expiration is upserted, or deleted when the snapshot has none.

- **Not `repository.update`** of the `SqlModel` repository: **verified** in
  `node_modules/effect/dist/sql/SqlModel.js`, it turns the `NoSuchElementError` of a missing row into a defect
  (`Effect.catchTag("NoSuchElementError", Effect.die)`), and a product deleted since it was opened is an expected
  state of the world, not a bug.
- The upsert relies on `product_expiration.product_id` being `UNIQUE` (**verified** in `migrations.ts`), which
  is already what makes "a product has at most one expiration" true. No migration was needed: the schema does
  not change.
- The creation date is written too, unchanged: the store replaces what is under the id with the snapshot, so
  that what is written reads back as itself and nothing else, and the page's decision to keep the creation date
  stays the page's.

### The date order's setting

The order the digits are read in is kept by `DateOrderStore` (`src/infrastructure/storage/date-order.ts`), which
the date's program (`src/app/programs/expiration/`) asks as it is, and both pages reach through their child. It
holds the setting's key and what its text stands for (the order's `Schema`, the fall-back to the device's locale),
on `SettingStore`, and gives the order's `changes` and a `set`, as `ProductStore` does on the `SqlClient`.

## Open points, and what was decided

- **Sharing the date entry.** Its state, `update` handlers, model and view pieces are about 400 lines in
  `add-products`, which the new page needed nearly as they are. Three ways were weighed with the owner. (a) Share
  only the rules, in `libs/`, and write the rest twice: the state is the rules' `Entry`, the handlers are four
  lines that delegate, the model's fifty lines agree with `update` by construction in each page, and what is truly
  written twice is the view's two hundred lines of TSX, which the utilities of `styles.css` cut to the markup
  alone. (b) A shared child program, in the `programs/` that `AGENTS.md` defines for a program two programs use
  (`src/app/programs/date-entry/`, both pages declaring it as a child): ruled out by the `add-program` skill's own
  test, a child whose state the parent would have to copy down and back up is not one, and `add-products` needs
  the day named in its own `update` to submit, so it would copy it from every event, and hand down the clock, the
  order and the lower bound. (c) A module under `src/app` with no program of its own, holding the model fragments
  and the view pieces generic in the page's message, which the pages fill with their own messages: nothing copied
  up or down and the model agreeing with `update` by the same rules, but a kind of thing `AGENTS.md` rules out
  ("never shared through parameters that describe the caller", "never as fragments of model or view"), and
  pieces that already needed two parameters describing the caller (what the empty strip reads as, whether the
  page takes input), the mark of two things made one. Decided first: (a), two uses being too few to know what a
  third would need. **Decided on 2026-11-26: (b)**, `src/app/programs/expiration/`. What ruled it out is gone: a
  child's `output` gives the page the day the date concludes on, read in its `update` with no copy, and its
  declaration's `tell` hands down the clock and the lock from the page's state. The order and its setting are the
  child's own, and the lower bound follows from its flags, the stored product or none. The pages share a state
  machine, not only its pieces, and one setting's service replaces two.
- **A tap to open, a long press to select.** Before this change a tap on a row did nothing. Material's lists open
  an item on a tap, select on a long press, and once in selection mode select on a tap: the one behaviour of Home
  this change altered. To check on the device (not in the browser): that Android's long press, which fires
  `contextmenu`, does not also deliver a `click` on release; should it, the row's `click` must be withheld for
  the press that selected it.
- **Discarding changes without asking.** Material's full-screen dialog may confirm before discarding. The app has
  no dialog yet, and prefers an undo to a confirmation; here there is nothing to undo, so the choice is between
  asking and losing a few keystrokes. **Decided: no confirmation**, the edits are short to redo. If the owner
  wants one, it is a state of the page (`ConfirmingDiscard`), closed by the back button first, as the Guide's
  rule for a page's back button says.
- **Resetting the fields.** Three places were weighed: the dock, beside "Save", as "Scan" is beside "Add"; a text
  button at the right of the app bar, where Material's full-screen dialog puts its action; a restore button on each
  field. **Decided: the dock**, the same dock as the page that adds products, in reach of the thumb. The app bar
  is out of reach, and the name's trailing button already clears it. "Reset" is outlined, not filled: it only changes
  the fields. It was tonal at first, in `secondaryContainer`, the color of the order's key 12dp above it, with the
  keys' height and shape: it read as one more key. Outlined, the one shape on the panel with no fill, it reads as the
  dock's, and the panel needs no divider nor a tone of its own for the dock (both weighed). Decided with the owner on
  3 December 2026. It is built as "Scan" is, `restart_alt` and the word. "Save" no longer says "Save without date": that
  label wrapped beside "Reset" on the reference, and the date line already says "No expiration", as on the page that
  adds products, which dropped "Add without date" too. Decided with the owner on 3 December 2026. There is no undo and no confirmation, for the reason leaving has none: the edits are short to
  redo. An undo would need the date to give back the digits it forgot.
- **Dates in the past.** Allowing any day from the creation day on means the chips may offer a day already past,
  which the list will show expired at once. The alternative, only days from today, would forbid correcting a
  product whose date was mistyped as a later one after it had passed, and recording a product bought past its
  date. **Decided: from the creation day**, the domain's own rule.
- **Which fields.** The creation date is not editable: nothing in the UI shows it as a date, only as the
  start of the life the badge's disc colors, and a form for it would need a second date entry. Changing the
  expiration of an old product stretches or shrinks that life, which is what the disc's color means.
- **The product in the flags, not re-read.** The page trusts the row the user tapped. A product that changes
  under the page cannot happen today (nothing writes while Home is covered: `Products`' subscriptions, its
  snackbar's timer included, run only while Home is shown, and its commands only insert or delete, never touch
  another id),
  and the storage still refuses a save of a deleted product (`ProductNotStored`). Observing the product from the
  page would add a read service for a case the write already handles, and tell it no better than `Gone` does.
- **The fields a moment late.** `Loading` draws the app bar alone until the clock and the date's setting answer, a
  database read of a few milliseconds under the page's entrance transition. The alternative, drawing the fields
  with a keypad that takes nothing and a wrong line for a frame, was judged worse than an honest state.
- **The row's move in the list.** After an edit, Home's list comes back with the product in its new place
  (ordered by expiration, the store's `changes`), which snabbdom moves without a transition: a jump. Acceptable for now;
  a FLIP of the rows, measured in hooks as `gatherAndFly` measures, is in "Later".
- **The keyboard over the keypad.** While the name field is focused, the keyboard takes the bottom of the
  viewport (the WebView shrinks: `innerHeight` 914 to 578 on a Pixel 6, seen in the emulator on 2026-10-28), so
  the keypad's panel and the button are below the fold; a tap on the date field (read-only, `inputMode: 'none'`) dismisses it, and the column scrolls
  meanwhile.

## Verified, and not

The rules, the page, `Products`, the products' store (the update, and the list seeing an update) and the root's
scenarios are tested (`bun test`); the whole flow was seen in a browser, on the reference screen too (320×640 and
320×533). On Android, in the emulator on 2026-10-28 (API 29 and 37, the Capacitor 9 build): a long press selects
the row and no tap opens the product; a tap opens it; the back button, with the keyboard open, closes the
keyboard first, then the page; on 320×712dp the page fits, and on 320×533dp with the font at 200% its column
scrolls to "Save", keyboard open or not.

## Later, not in this change

- Deleting from the page (an overflow item in the app bar, with Home's snackbar on return).
- The scanner and the lookup on this page, to rename a product from its barcode.
- Editing the creation date ("bought on"), with the disc's meaning in mind: a third use of
  `programs/expiration`, or a program of its own where its rules differ.
- A transition for a row that moves in Home's list.
- A confirmation before discarding changes, should the owner want one.
