# Design: searching the list

Not implemented yet: this document is the plan, to be turned into code and then pruned to the design, the facts
verified and the decisions, as `edit-product.md` was. The code it touches is Home's child
`src/app/children/home/children/products/` (the query, the rows shown, the selection), Home
(`src/app/children/home/`: the top app bar in its search mode, and the keyboard) and a new module of
`src/libs/strings/` (the matching rule). Read [`AGENTS.md`](../AGENTS.md), the `add-program` and `views` skills and
the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing them. The facts about the
code marked **checked** were checked against the tree on 2026-12-04; check them again before relying on them.

## What it does

A search icon in Home's top app bar turns the bar into a search field. As the user types, the list shows only
the products whose name contains what was typed, at once, with no request and no delay. The rest of Home keeps
working on the rows shown: a tap opens a product, a long press selects, the contextual bar deletes, the snackbar
undoes. The back button, the bar's back arrow or clearing the field bring the full list back.

Out of scope: filtering by expiration (chips for "expired", "expiring soon", "never expires"), searching other
fields than the name, sorting, highlighting the match in a row, remembering the last search across launches, and a
search on the pages that add or edit a product (see "Later").

## Decisions

Taken on the owner's request for a simple design. The reasons and the alternatives are in "Open points, and what
was decided".

1. **The filter is pure and in memory.** The list is a fridge's, tens of rows. The rows shown are computed from
   the stored list and the query in `makeModel`, as derived data is. No service, no command, no subscription
   searches. There is no request that a deletion could overlap with, and nothing to debounce or cancel.
2. **The query belongs to `Products`**, Home's child, not to Home. Which rows are shown, how many, which can be
   selected and what "nothing here" means are the list's concerns. Home only draws, in its bar, the pieces the
   child gives it, as it draws the selection's bar and the subtitle.
3. **The selection locks the search.** While products are selected or being deleted, the contextual bar takes
   the top app bar's place, and the search field with it. The query cannot change, and the search cannot open or
   close, until the selection is cleared or the deletion is over. This is the only concurrency rule needed: every
   selected row is a row shown, by construction (see "Concurrency").
4. **A keystroke moves no row.** Typing redraws the list at once, without the entrance and exit of rows that a
   change of the storage plays. A filter that changed on every keystroke, with its rows opening and closing their
   places, would never be still. The storage's changes (a deletion, an undo, a product added) keep their motion,
   among the rows shown.
5. **The search stays open under another page.** Opening a product from the filtered list and coming back shows
   the same search; so does adding a product. The query is state of the page. Home is always there in the root,
   and keeps it under another page like the rest of its state.
6. **Matching is by name, forgiving on case and accents.** Every word typed must be somewhere in the name, in any
   order. The rule knows nothing of products and lives in `src/libs/strings/`.

## The user's experience

1. **Opening.** At rest, Home's bar has a search icon button before the overflow menu's. It is there only while
   there are products to search: not while the list loads, failed to load, or is empty. A tap turns the bar into
   a search bar: a leading back arrow, the field with the placeholder "Search products", and nothing trailing. The
   field takes the focus, so the keyboard comes up.
2. **Typing.** Each keystroke redraws the list with the rows whose name matches, at once, in the list's order (by
   expiration). A trailing clear button (`close`) is there while the field has text. The search bar draws no
   subtitle. The contextual bar says "2 of 7 items" while a filter is on (see 4). Rows without a name (stored data
   that cannot be read) never match: they are hidden while a filter is on, and come back with the full list. A
   query of spaces alone filters nothing.
3. **Nothing matches.** When no product's name matches, the list's place shows an empty state of its own: the
   `search_off` icon, of the `Missing` kind, the title "No products match" and the text "Try a shorter name, or
   add the product with the button below.". The add button stays through the search: not finding a product is the
   moment to add it. When the storage itself is empty, the usual "Nothing in the fridge" is shown under the search
   bar, since there is nothing to match.
4. **Selecting and deleting.** A long press on a row shown selects it. The contextual bar replaces the search bar,
   as it replaces Home's own bar: "2 selected", clear and delete, over the list still filtered, with the subtitle
   "2 of 7 items". The query cannot be touched until the selection ends. Clearing the selection brings the search
   bar back, with the query as it was; the field takes the focus again, and the keyboard comes back (see "Open
   points"). Deleting plays as it does without a search: the rows close their place where they are among the rows
   shown, and the contextual bar says "Deleting…" until the storage answers. Then the search bar is back, and the
   snackbar offers to undo. An undo puts the products back. Those that match arrive in their place; those that no
   longer match (the query changed meanwhile) are back, but hidden.
5. **Opening a product.** A tap on a row shown opens the page that edits it. On return, a product renamed so that
   it no longer matches is no longer in the list, and one whose expiration changed is in its new place. Neither
   move is animated, as the move of a row after an edit is not.
6. **Closing.** The back arrow and the back button close the search: the query is forgotten, and the full list is
   back at once. The clear button empties the field and keeps the search open, the field focused. The keyboard's
   search key submits nothing: the list already shows the matches (see "Open points").

## The program: `Products` (`src/app/children/home/children/products/`)

The search is one more state machine, beside the list, the selection and the clock, in a module of its own,
`search.ts`, beside `list.ts`, `selection.ts` and `clock.ts`:

```ts
type Search = Data.TaggedEnum<{
  Closed: object
  Open: Readonly<{ query: string }>
}>
```

- **The query is the text as typed**, never trimmed or folded in the state. The field is controlled (the `views`
  skill, "Messages"): its value is the query, and `update` accepts any text (the guide: a message is never rejected
  by its value). What it filters by is derived: `TextSearch.fromString(query)`, `None` for a blank query, which
  filters nothing.
- **Messages**, from the view unless said otherwise: `SearchOpened`, `SearchClosed`, `QueryCleared`, and
  `QueryTyped { value }`, which the model holds without its value (`queryTyped`) and the field fills. The back
  button is the external message `BackPressed`, which Home tells while `Products`' output says that a press is its
  own (**checked**: Home's `external`).
- **`update`:**
  - `SearchOpened`: accepted while the search is `Closed`, the list is `Loaded` with at least one item and the
    selection is `Idle`; otherwise rejected (the icon is withheld). Opens with an empty query.
  - `QueryTyped`: stored while `Open` and `Idle`, whatever the text; rejected while a selection exists (see
    "Concurrency": the field is not on screen).
  - `QueryCleared`: accepted while `Open`, `Idle` and the query has text (the clear button is withheld on an empty
    field). Empties the query. The field keeps its focus, as a controlled field does.
  - `SearchClosed`: accepted while `Open` and `Idle`, to `Closed`.
  - `BackPressed`: goes to the selection while one is shown, as it does now (**checked**: `backPressed` in
    `selection.ts` clears a selection and holds the press while it is being deleted). Otherwise, while the search
    is `Open`, it closes it. Otherwise it is a defect, since Home tells the press only while the output says so.
  - `ItemSelected` and `EditRequested` take only an id among the **rows shown**: a listed item whose name matches
    the filter. Both already reject an id the storage has removed (**checked**: `ItemSelected` by `isSelectable`,
    `EditRequested` by looking the id up among the valid listed items, both in `selection.ts`). A tap on a row that
    a keystroke has since hidden becomes one more such case.
  - `ListChanged` keeps in the selection the ids that still exist **and are still shown**, in place of "still
    exist" (**checked**: `listChanged` in `selection.ts` keeps the ids still listed, and leaves a deletion in
    progress alone). Nothing writes a name while Home is shown, so no change can hide a selected row. The rule makes
    the invariant hold whatever a future writer does.
  - Nothing else changes: the selection, the deletion, the undo, the arrivals and departures are computed on the
    whole stored list.
- **`makeModel`:** the rows are `rowsOf(list)`, the whole list in order with the rows leaving where they were,
  **then** filtered by the query on each row's name (`Valid`: `product.name`; `Invalid`: `maybeName`). Filtering
  after placing keeps a leaving row right after the last row shown that preceded it, even when the row it followed
  is hidden. `maybeAfter` names a row of the whole list, and an anchor not found puts the row first, which would be
  wrong among the rows shown (**checked** in `rowsOf`, `list.ts`).
  The list's model gains a case: `NoMatches` when a filter is on and no **item** matches. Rows only leaving go with
  the list's fade, as the last rows do when the storage empties (**checked**: `List.model` gives `Empty` as soon as
  no item is stored). `Empty` stays the storage's, and wins. `Available` gains `maybeMatching: Option<PositiveInteger>`,
  the count of items matching while a filter is on, for the subtitle "2 of 7 items"; `total` stays the stored
  count. The model gains:

  ```ts
  search: Data.TaggedEnum<{
    /** `maybeOpen` while there are products to search and nothing is selected. */
    Closed: { maybeOpen: Opt.Option<Message> }
    Open: {
      query: string
      /** Filled by the field with its text. */
      queryTyped: Readonly<{ _tag: 'QueryTyped' }>
      maybeClear: Opt.Option<Message>
      close: Message
    }
    /** Open, under the contextual bar: nothing of it is drawn, nothing of it can be sent. */
    Covered: object
  }>
  ```

- **The back button** is the root's subscription, told down as `BackPressed` (the `add-program` skill).
  `Products`' output, `takesBack`, holds while the list shows a selection (**checked**: `showsSelection`). It holds
  also while the search is `Open`: the press goes to the selection while there is one, then to the search.
- **Performance:** the names are folded by every `makeModel`, once per row: a normalization and a regular
  expression per name, for tens of rows. Keeping the folded names in the state would be derived data, and is not
  worth an exception to the rule at this size. Should a fridge of hundreds stutter while typing, fold them in
  `ListChanged`, as part of the item: when the list changes, not the query.

## The view, to be designed

The view is designed as the `views` skill says before it is drawn: its look in this document, its motion in
[`motion.md`](motion.md), with the facts each relies on and the day each was seen. What that design must decide:

- **The bar's search mode.** `Products` gives Home two more pieces, as it gives `selectionBar` and `subtitle`
  (**checked**: both in `products/view.tsx`, drawn by Home's view): the button that opens the search, or nothing,
  and the search bar's row, or nothing. Home picks the shape in this order: the selection's bar, the search bar,
  its own. Home's bar is the small bar over a headline that is the top of the list, in the `ScrollView`; the
  headline's height drives the collapse and the snap (**checked**: `HeadlineLaidOut` and `collapseAt` in Home's
  `program.ts`; `motion.md`, "Home's top app bar and its FAB"). Whether the search bar keeps the headline, and
  what then becomes of the collapse and the snap, is to decide; it may change Home's program.
- **The field.** A controlled field, drawn by a component of `src/material/`, which keeps its focus as the
  platform's does. The one there is the outlined field (`outlinedTextField`, `text-field.tsx`), with its label above
  it, on the surface: a search bar's field is Material's search bar, not an outlined field. Its name for TalkBack is
  its hint (the `views` skill, "Screen readers"). It takes the focus when it is drawn.
- **The menu.** The bar is drawn above the menu's scrim (**checked**: `zIndex` 2 and 1 in Home's `view.tsx`), so an
  icon button in the bar is pressed while the menu is open: the overflow button is drawn held then. The search
  button must not open the search under an open menu. Whether the view holds it, as it holds the overflow button,
  or the model withholds it, is to decide; the view test's `withheld` says which. While the search is open, the
  overflow button is not drawn.
- **The keyboard.** Home has no field, and does not keep clear of the keyboard. With the search it does, as
  the `views` skill says: it observes `Keyboard` (`src/infrastructure/keyboard`) and holds `keyboardInset`, so that
  the FAB and the snackbar stay above the keyboard. The window is never resized (**checked**: the manifest asks
  for `adjustResize`, and the window is drawn edge to edge). A change of Home's state and subscriptions.
- **The rows on a keystroke** appear and vanish with no motion (decision 4). A `Listed` row has no entering or
  exiting animation (**checked**: `item` in `products/view.tsx`). While rows settle, though, the rows that stay
  move by a layout transition (`rowMotion.staying`), for `long2` after a change of the storage (`list.ts`): a
  keystroke within that time would move them. A row `Arriving` or `Leaving` that the filter hides, then shows,
  is a case to decide too.
- **The list and the no-matches state** replace each other with the list's fade (**checked**: `fadingOut`, on the
  list's layer and the empty states, in `products/view.tsx`). Typing past the last match and back within the fade
  stacks a fading list under a new one. Whether they swap at once while the search is open, keeping the fades for
  the storage's changes, is to decide on the device, with fast typing.
- **The bar's change of shape**, opening and closing the search: a motion that decides nothing, the platform's
  (the `views` skill, "Motion"), designed in `motion.md` with Material's tokens.
- **What to check**, on a release, on the reference screen and at 200%, and with TalkBack: that Android's back
  button, with the keyboard up, closes the keyboard first; what the keyboard's search key does; that the FAB and
  the snackbar stay above the keyboard.

## The matching rule (`src/libs/strings/text-search.ts`)

Generic, knowing nothing of products. A `Query` is a branded non-empty array of folded words, made by
`fromString(text): Option<Query>` (`None` for a text with no word). `matches(query)(text): boolean` holds when every
word of the query is a substring of the folded text. Folding is NFD, the combining marks removed (`\p{M}`), then
`toLowerCase()`: "cafe" finds "Café", "LATTE" finds "Latte intero", "int lat" finds it too. A word is a run of what
`\s+` does not split. The fold keeps digits and punctuation, so "h₂o" is typed as stored (**checked**:
`NormalizedString` is NFC, which keeps `₂`, and its tests say so).

Properties to test: a text matches itself and any one of its words; matching is unchanged by the case and the
accents of either side; the empty and the blank query are `None`; a query of two words matches in either order.

Not in the domain: `Product.name` is one field the rule applies to, and `Invalid` rows apply it to a bare string.
A `Product.matches` would be a one-line alias with nothing of the domain in it.

## Concurrency

There is no asynchronous search: the filter is a pure function of two pieces of state, so no answer can arrive
late and nothing needs cancelling. What remains is the query changing while the selection and the deletion act on
the rows, and the storage changing under both. The rule, in one table (the search's controls per state of the
selection):

| selection \ search | `Closed`                              | `Open`                                            |
| ------------------ | ------------------------------------- | ------------------------------------------------- |
| `Idle`             | search icon in the bar; whole list    | field, clear, close, back button; filtered list   |
| `Selecting`        | contextual bar, no search icon        | contextual bar over the field (`Covered`); frozen |
| `Deleting`         | contextual bar, "Deleting…", disabled | the same, until the deletion completes            |

- **The invariant: every selected id names a row shown.** It holds at every step. `ItemSelected` takes only a row
  shown; `ListChanged` drops from the selection what is no longer shown; the query cannot change while a selection
  exists; the search cannot open or close while one exists. Closing would only widen the rows shown, but a rule
  with no exception is easier to test. So "Delete" never deletes a row the user cannot see, and the count in the
  contextual bar is the count of checks on screen.
- **The lock is the states that exist.** The owner's suggestion, blocking the search during a delete, needs no new
  state. `Selecting` and `Deleting` are states only their own messages leave, and the search's messages are
  rejected in them. `Deleting` is left only by its completion (**checked**: the comment on `Selection`), so the lock
  lasts exactly as long as the deletion, with no id to match the answer to.
- **A keystroke on the frame of a long press.** A key typed between a long press that selects and the frame that
  replaces the bar is a `QueryTyped` while `Selecting`, which is rejected. The field may show that character until
  its native view takes the model's value (the `views` skill, "Messages"). Then the contextual bar replaces it, and
  when the selection ends the field is drawn from the state's query. The one case where the guide's rule and the
  lock disagree, bounded to a frame.
- **The storage changing while filtering.** `ListChanged` replaces the items, and the filter applies to the new
  ones in `makeModel`. A product added on another page shows on return if it matches; one deleted leaves; the
  selection is pruned as said. A change can reach the page in more messages than one before a frame (**checked**:
  the comment in `ListChanged`, `list.ts`). The arrivals and departures are untouched, and the filter adds no state
  to them.
- **An undo after the query changed.** `Deleted` ends the lock, and the user may type before tapping "Undo", so the
  restored products may not match. They are back in the storage, hidden by the filter. The snackbar is honest (the
  deletion was undone: the products are back), the storage is the truth, and closing the search shows it. Locking
  the search while the snackbar stands (ten seconds) was judged worse than this edge.
- **Hidden pages.** Home's subscriptions, its child's with them, run only while Home is shown, and the root tells
  a press of the back button to the page shown (**checked**: Home's `listening` and the root's `external`, in
  `src/app/program.ts`). So the search never takes a press from the page over Home. The storage's change caused by
  an edit or an add reaches Home when it is shown again.

## Open points, and what was decided

- **Where the query lives.** In Home, the bar's owner, or in `Products`, the list's. In Home, every keystroke would
  go down to `Products` as an external message, and `Products` would keep the query too, to filter: the same state
  in two programs, which the `add-program` skill names as the mark of a wrong boundary. Home would also have to
  read the child's selection to hide the field, which a parent never does. **Decided: `Products`**, which gives
  Home the pieces, as it does for the selection, and already takes the back button for its selection through its
  output.
- **Live filtering against a search request.** A list in the store that took the query (`WHERE name LIKE`) would
  restart its subscription on every keystroke (the key would hold the query), reload the list each time, lose the
  arrivals and departures across keystrokes, match case-insensitively for ASCII only and know nothing of accents.
  In memory, the filter is pure and instant, and the whole concurrency of a request (an answer older than the
  query, a delete between a request and its answer) does not exist. **Decided: in memory**, as decision 1.
- **What the selection does to the search.** (a) Let the query change while selecting, and deselect what the
  filter hides: typing would silently change what "Delete" deletes. (b) Keep hidden rows selected: "Delete" would
  delete rows the user cannot see. (c) Lock the query while a selection exists, which Material's contextual action
  bar does by replacing the bar. **Decided: (c)**, the simplest and the safest, as decision 3.
- **The subtitle in search mode.** The search bar's row is the field's. A second line for a count would take
  height from a screen with the keyboard up, for a number the list already shows. **Decided: no subtitle in the
  search bar.** The contextual bar says "2 of 7 items" while a filter is on, and the no-matches state says the
  rest.
- **The keyboard's search key.** The list is live, so the key has nothing to submit. Users may expect it to
  dismiss the keyboard. **Decided: nothing is sent on it**; whether it dismisses the keyboard is the field's, and is
  decided with the view, once seen on the device.
- **Matching: prefix of a word or substring.** A prefix match ("lat" finds "Latte", "tte" does not) is what search
  views usually do. A substring match is more forgiving in a list of a few dozen names, where the user may remember
  the middle of one ("parm" for "Grana parmigiano"). **Decided: substring**, every word of the query anywhere in
  the name.
- **Chips for the expiration.** "Expired", "Expiring this week", "Never expires" are a second criterion with the
  same shape (a filter on the rows shown, locked by the selection) and the same questions (what the empty state
  says, what the count counts). Left out to keep this change to the text. The state is shaped so that a second
  criterion joins the query in `Search.Open`, and the rows shown are those that pass both.
- **The focus when the search bar comes back.** After a selection, the field is drawn anew, and takes the focus as
  it is drawn: the keyboard comes back with the bar. Avoiding it needs the state to say whether the field is to be
  focused (set by `SearchOpened`, cleared by `ItemSelected`). **Decided: focused again**, the search being what the
  user was doing; the flag if the owner finds the keyboard's return in the way.
- **Searching while the storage is empty or unreadable.** The icon is withheld: there is nothing to search. A
  search already open stays open when the storage empties under it, and shows the storage's empty state.

## Tests

- `src/libs/strings/text-search.test.ts`: the properties in "The matching rule", with an arbitrary of queries in
  `text-search.test_arbitrary.ts`.
- `products/program.test_arbitrary.ts`: `search` (`Closed`, `Open` with any string) in `state`, the new messages in
  `message`, and helpers for the rows shown. The test that the arbitraries cover every variant of the state lists
  the new ones.
- `products/program.test.ts`: one test per new message, as the existing ones. `SearchOpened` opens only while
  closed, loaded with items and idle. `QueryTyped` is stored, whatever the text, while open and idle, and is
  rejected otherwise. `QueryCleared` empties the query only while there is text. `SearchClosed` closes while open
  and idle. The back button closes the search while no selection is shown, and is a defect when neither is.
  `ItemSelected` and `EditRequested` are rejected on an id hidden by the filter. `ListChanged` keeps exactly the
  selected ids still shown. The model: the rows shown are exactly the rows of the whole order whose name matches,
  in order, the leaving ones included; `NoMatches` exactly when a filter is on and no item matches;
  `maybeMatching` counts the items shown while a filter is on; `search` is `Covered` exactly while a selection
  exists and the search is open, and has `maybeOpen` exactly when the list has items and nothing is selected. The
  output's test gains the open search. The invariant "every selected id is shown" is a property over `applyAll` of
  arbitrary message sequences from any valid state.
- `home/program.test.ts`: the view test's `askable` gains the search's messages, and `withheld` the cases the model
  hides on purpose (the search's messages while a selection exists, the rows hidden by the filter, and the menu's
  case, as decided in "The view, to be designed"). The test that the view reaches the messages `update` can reject
  lists them. Home's keyboard is tested as the pages that keep clear of it are.
- `src/app/user.test_support.ts`: `openSearch`, `typeQuery(text)`, `clearQuery`, `closeSearch`, and a scenario in
  the root's tests: search, select a match, delete, undo, close, with each list the storage would send heard
  (`hearList`).

## Documentation

With the change: `README.md`, the status paragraph (searching the list); `src/README.md`, `libs/` (the text search)
and the concerns of Products' folder (the query); the `views` skill, where it lists the pieces `Products` gives
Home (the search button and the search bar); `docs/motion.md`, the bar's search mode. This document is then pruned
to what was built.

## Later, not in this change

- Filter chips on the expiration, as a second criterion of the same search.
- A FLIP of the rows, for a row that moves or stops matching after an edit.
- Highlighting the matched text in a row's headline.
- The keyboard's search key dismissing the keyboard, if the field does not.
