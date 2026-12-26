# Design: searching the list

Not implemented: a plan, which waits in `ROADMAP.md` ("Search in Home's list"). It touches Home (`src/app/children/home/`)
and a new module of `src/libs/strings/`, the matching rule. Read [`AGENTS.md`](../AGENTS.md), the `add-program` and `views`
skills and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before building it. What it says of the
code was checked on 4 December 2026, and of Home's rows and empty states on 26 December 2026: check it again. Once built, it is
pruned to what was built.

## What it does

A search icon in Home's top app bar turns the bar into a search field. As the user types, the list shows only the
products whose name contains what was typed, at once. The rest of Home keeps working on the rows shown: a tap opens a
product, a long press selects, the contextual bar deletes, the snackbar undoes. The back button or the bar's back arrow
bring the full list back.

Out of scope: filtering by expiration, searching other fields than the name, sorting, highlighting the match in a row,
remembering the last search across launches, and a search on the pages that add or edit a product.

## Decisions

1. **The filter is pure and in memory.** The list is a fridge's, tens of rows: the rows shown are derived in
   `makeViewModel` from the stored list and the query. Nothing is requested, so there is nothing to debounce or cancel,
   and no answer can come late. A list in the store that took the query (`WHERE name LIKE`) would start over at every
   key, ignore the case of ASCII only and know nothing of accents. Should a fridge of hundreds stutter while typing, the
   names are folded as the list changes instead of at each step.
2. **The query is a concern of Home**, in a module of its own beside the list, the selection and the clock, which read each
   other's state. The state keeps the text as typed. The search is `Closed`, or `Open` with its query. The view model
   tells it `Closed` with the button that opens it, `Open` with the field, or `Covered` by the contextual bar.
3. **The selection locks the search.** While products are selected or being deleted, the contextual bar takes the search
   bar's place: the query cannot change, and the search cannot open or close. So every selected row is a row shown
   ("Concurrency"). Letting the query change would either deselect what it hides, and silently change what "Delete"
   deletes, or keep it selected, and delete rows the user cannot see.
4. **A key moves no row.** Typing redraws the list at once, with no motion, as every change of Home's rows does
   ([`motion.md`](motion.md), "Home's rows").
5. **The search stays open under another page.** Opening a product from the filtered list, or adding one, and coming back
   shows the same search: the query is the page's state.
6. **Matching is by name, forgiving on case and accents**: every word typed must be somewhere in the name, in any order. A
   substring, not the prefix of a word: the user may remember the middle of a name ("parm" for "Grana parmigiano").
7. **The contextual bar counts what is shown**, "2 of 7 items", while a filter is on. The search bar has no subtitle: a
   second line would take height from a screen with the keyboard up, for a number the list already shows.
8. **The field is focused again after a selection**, and the keyboard comes back with it: the search is what the user was
   doing. Should the owner find it in the way, the state says whether the field is to be focused.
9. **The keyboard's search key submits nothing**: the list is live. Whether it dismisses the keyboard is decided with the
   view, once seen on the device.
10. **Nothing to search, no icon.** It is there only while the list has products: not while it loads, failed to load, or is
    empty. A search already open stays open when the storage empties under it, and shows the storage's empty state.

## The user's experience

1. **Opening.** Home's bar has a search icon button before the overflow menu's. A tap turns the bar into a search bar: a
   leading back arrow, and the field, focused, with the placeholder "Search products".
2. **Typing.** Each key redraws the list with the rows whose name matches, in the list's order. A trailing clear button
   (`close`) is there while the field has text. Rows without a name (stored data that cannot be read) never match. A query
   of spaces alone filters nothing.
3. **Nothing matches.** The list's place shows an empty state of its own: the `search_off` icon, of the `Missing` kind, the
   title "No products match" and the text "Try a shorter name, or add the product with the button below.". The add button
   stays through the search: not finding a product is the moment to add it. When the storage itself is empty, the usual
   "Nothing in the fridge" is shown under the search bar.
4. **Selecting and deleting.** A long press on a row shown selects it, and the contextual bar replaces the search bar:
   "2 selected", clear and delete, with the subtitle "2 of 7 items", over the list still filtered. Clearing the selection
   brings the search bar back, with the query as it was. Deleting plays as it does without a search; then the search bar is
   back, and the snackbar offers to undo. An undo puts the products back: those that no longer match are back, but hidden.
5. **Opening a product.** On return, a product renamed so that it no longer matches is not in the list, and one whose
   expiration changed is in its new place.
6. **Closing.** The back arrow and the back button close the search: the query is forgotten, and the full list is back. The
   clear button empties the field and keeps the search open, the field focused.

## The view, to be designed

The view is designed as the `views` skill says before it is drawn: its look here, its motion in `motion.md` with
Material's tokens, with the facts each relies on and the day each was seen. What that design must decide, and hold to:

- **The bar's search mode.** Home's view picks the shape in this order: the selection's bar, the search bar, its own.
  Where the search bar stands, in the place of the pinned bar or under it, is to decide, and how the bar changes shape: a
  motion that decides nothing, the platform's.
- **The field** is controlled, drawn by a component of `src/material/`, which keeps its focus and takes it when it is
  drawn. It is Material's search bar, not the outlined field there is (`text-field.tsx`). Its name for TalkBack is its hint
  (the `views` skill, "Screen readers").
- **The menu.** The bar is drawn above the menu's scrim, so its buttons can be pressed while the menu is open: the view
  model holds the search button then, as it holds the overflow button. While the search is open, the overflow button is
  not drawn.
- **The keyboard.** Home has no field today. With one, its view is drawn in a `keyboardFrame`
  (`#material/keyboard-frame.tsx`), so that the FAB and the snackbar stay above the keyboard.
- **What to check**, on a release, on the reference screen and at 200%, and with TalkBack: that Android's back button, with
  the keyboard up, closes the keyboard first; what the keyboard's search key does; that the FAB and the snackbar stay above
  the keyboard.

## The matching rule

Generic, in `src/libs/strings/`, knowing nothing of products: `Product.name` is one field it applies to, and `Invalid` rows
apply it to a bare string. A query is the folded words of a text, one at least, or nothing for a text with no word. It
matches a text when every word is a substring of the folded text. Folding is NFD, the combining marks removed (`\p{M}`),
then `toLowerCase()`: "cafe" finds "Café", and "int lat" finds "Latte intero". Words are split by `\s+`. Digits and
punctuation are kept, so "h₂o" is typed as stored (`NormalizedString` is NFC, which keeps `₂`).

To test: a text matches itself and any one of its words; the case and the accents of either side change nothing; the empty
and the blank query are none; two words match in either order.

## Concurrency

What remains is the query changing while the selection and the deletion act on the rows, and the storage changing under
both:

| selection \ search | `Closed`                              | `Open`                                            |
| ------------------ | ------------------------------------- | ------------------------------------------------- |
| `Idle`             | search icon in the bar; whole list    | field, clear, close, back button; filtered list   |
| `Selecting`        | contextual bar, no search icon        | contextual bar over the field (`Covered`); frozen |
| `Deleting`         | contextual bar, "Deleting…", disabled | the same, until the deletion completes            |

- **The invariant: every selected id names a row shown**, a property over any sequence of messages. A selection, and a tap that opens a product, take only a
  row shown; a change of the list drops from the selection what is no longer shown; the query cannot change, nor the
  search open or close, while a selection exists. So "Delete" never deletes a row the user cannot see, and the contextual
  bar's count is that of the checks on screen.
- **The lock is the states that exist.** `Selecting` and `Deleting` are left only by their own messages, and the search's
  are rejected in them. `Deleting` is left only by its completion, so the lock lasts as long as the deletion.
- **A key on the frame of a long press**, typed before the bar is replaced, is rejected. The field may show it until its
  native view takes the view model's value (the `views` skill, "Messages"): bounded to a frame.
- **The storage changing while filtering.** The filter applies to the new items.
- **An undo after the query changed.** The products are back in the storage, hidden by the filter: the snackbar is honest,
  and closing the search shows them. Locking the search while the snackbar stands was judged worse.
- **Under another page**, Home listens to nothing and is told no press of the back button, so the search takes none from
  the page over it.

## Later, not in this change

- Filter chips on the expiration ("Expired", "Expiring this week", "Never expires"): a second criterion that joins the query
  in the open search, locked by the selection too. The rows shown are those that pass both.
- Highlighting the matched text in a row's headline.
