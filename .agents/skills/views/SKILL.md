---
name: views
description: How Fridgy's views are written - TSX drawn by React Native as a pure function of the model, messages attached from the model, Material 3 through the tokens of src/styles.ts (color roles, type scale, shapes, elevation, icons) and the components of src/material/. Use when creating or editing a view.tsx, src/styles.ts, a component of src/material/ or the palette, or how a page keeps clear of the keyboard.
---

# Views

TSX is held by the `view.tsx` files, by `src/material/` ("What is drawn once") and by the entrypoint that mounts
React; React Native draws the views through effect-tea's bridge to React (`@fgaudo/effect-tea/react`). A view is a
pure function of the model: no state, no hooks, no effects, no reading of the clock or of the platform. `Root`,
which `#libs/tea-react/renderer.ts` makes, draws the app with the bridge's `Draw`, inside an error boundary that
gives what a view throws to `app.die`, or the screen a crash leaves in its place.

Nothing in a `view.tsx` is a React component, and nothing in it calls a hook: every view is a function that
returns elements. That is the rule of a `view.tsx`, not of everything React draws. Two things are no state of the
app, and it forbids neither:

- **a view drawn again only when its model is a new one.** The guide foresees a view memoized on its model and
  its dispatch ("Children's views", in "Composition"): a child's model is the same object while the child keeps
  its state, and `Tea.forwardTo` gives the same dispatch in every draw. Every view a parent draws with a child's
  model is declared through `memoized` (`#libs/tea-react/tea-react.ts`), which draws it in a `React.memo`: a
  page's view, `Products.emptyState` and `Products.snackbar`, the fridge's, the date's `result` and `keypad`. What a
  parent reads of a child as values, as Products' `selectionBar` and `subtitle`, is computed at each draw of the
  parent. What it gives a widget that compares it by identity, as Home's list its rows and the function that draws
  one (Products' `rows`), is made through `memoizedValue`: the same value while the model and the dispatch are. A parent gives the child's view the dispatch of `Tea.forwardTo`, never a lambda, which is a new function
  in every draw. A memoized view takes no ref: where one is asked of a child (Reanimated's
  `LayoutAnimationConfig` with `skipExiting`, in the root's `whole`), the child is a view of the parent's;
- **a widget that keeps what a widget of the platform keeps**, as a field keeps its focus, a top app bar
  whether its content is scrolled under it (`scrolledUnder`), an extended FAB whether it is extended
  (`fabOverScroll`), a page's frame how far the keyboard covers the window (`keyboardFrame`), and what takes a
  long press how long the system waits for one (`holdable`). It is a component of
  `src/material/`: it holds no data of the app and decides nothing, and could ship in a UI library as it is. What
  the program is to know of it reaches the handlers the view gives it.

## The model decides, the view draws

A view matches the model's tags and formats its values; it never decides. Before writing a condition in a view,
ask whether it reads a tag the model gives (`model.result._tag === 'NamingNothing'`: drawing) or computes one from
data (`model.digits === ''`, `choices.length === 0`, `text.trim().length > 0`, a fallback such as "the name, or
else the id": deciding). A decision moves to `makeModel`, as a case named for what the screen shows
(`Placeholder | Choosing | NamingNothing`, `Loading | Loaded`, `ExpiringToday | ExpiringTomorrow | Fresh { inDays }`),
and gets a property in `program.test.ts` ("the model", e.g. "shows under the digits the
days they name, the one named chosen, the placeholders while they name none yet, or that no more digits can name
one"). A boolean in a model is a fact the view draws two ways, and nothing more: a row's `isSelected`. It is a tag instead when the view would turn it back into cases, or combine it with another boolean,
and when one of its cases carries a message.

What a button does with a press is a `Control` (`#libs/tea-react/control.ts`), for every program: `Takes { action }`;
`Held`, which takes nothing for a moment and is drawn as if it took, so that nothing changes meanwhile; `Off`, drawn
disabled. The model holds a `Control<Message>` for each button that is drawn while it takes nothing, and the view
gives it whole. A button that takes whenever it is drawn is its message (About's back button, the lookup's cancel). An
`Option` is for what is not drawn at all (a snackbar's "Undo"; the name's clear button, an `Option` of a `Control`),
and for a row's gestures, which draw nothing. The date's keys are an `Option` as a whole: none while the date is
locked, which its view draws disabled. Home's buttons are the exception, until step 5 of `ROADMAP.md`: the
menu's, its item, and the two of the selection's bar are still an `Option`, or a case of the menu's.

What stays in the view: texts, formatting (`formatDay`; a month's name, drawn in the tone the model gives),
styles and layout, and matching two tags to one look (a date's toggle, disabled while the form is locked and filled
when chosen). The model holds exactly what the view draws: a field no view reads is removed.

## Messages

- Attach the model's messages with `handlers(dispatch)` (`#libs/tea-react/tea-react.ts`): `press(model.save)` for a
  control, `on(menu.close)` for a message, where the model's case is matched. A view never builds a message:
  it sends what the model holds, and a control shown where `update` rejects its message is a bug the tests find.
  A dispatch applies its message before it returns: when a callback returns, `update` has seen it.
- What a callback carries (a field's text, a layout's height) fills a message the model holds without its value:
  `onChangeText={(value) => dispatch({ ...field.typed, value })}`. The view
  copies the value as the element gives it: it combines none, compares none and converts none.
- A text field the user types into is controlled, as the guide draws one ("A controlled element", in "Bridges"):
  its `value` is the model's text, and `onChangeText` fills the `NameTyped` its model holds. The program clears
  or replaces the text (a clearing, a scan) in its state alone: the field keeps its focus, and the keyboard stays
  up. React Native's field tells the program of a key after it has shown it, and effect-tea's bridge promises
  nothing of what a controlled `TextInput` shows until its native view takes the model's value: a key the state
  rejects may show until then. A field is locked by the shape of the state, as the guide says. Tried on a release,
  on a Galaxy S21 (Android 15, Gboard), on 2 December 2026: fast typing, the keyboard's corrections and
  suggestions, swiping, an accent by a long press, the delete key held, a clearing and a scan, with no key lost,
  none taken back, and the cursor where it was. The emulator's keyboard and `adb shell input text` compose
  nothing, and prove nothing of this. What the program types into (the digits the keypad fills) is no field: a
  `Text`.
- A parent's view hands each child's view its own dispatch, `Tea.forwardTo(dispatch, '<Child>')` (with its id
  for a child by id), and the child's model whole; it never reads the model's fields. The child draws its pieces
  where the parent leaves room (Products' list in Home, its subtitle and selection bar in Home's top app bar; the
  date's result and its keypad, in each page that types a date), or its whole screen (the root draws Home, and the page over it). A child without
  a view (the snackbar) is drawn by its parent's view from its model, which the parent's model holds.
- An element keyed by what it shows (a snackbar, by its `id`) is drawn anew when that changes. The root keys each
  page by its name and its instance, which each visit has anew: React reuses an element of the same type in the
  same place, and a page drawn in another's, or in an earlier visit's, would keep its native views, and their
  focus.
- A page draws itself whole: a `SafeAreaView` with the surface's color, keeping clear of the system bars (the app
  is drawn edge to edge), and a frame inside it, from which an absolute position is measured (a menu, a snackbar):
  an absolute position ignores the padding of its parent.
- A page with a field keeps clear of the keyboard itself, so that what is docked at the bottom stays in sight: the
  window of an app drawn edge to edge is never resized, whatever `windowSoftInputMode` asks for. It is drawn in a
  `keyboardFrame` (`#material/keyboard-frame.tsx`), and no program knows whether the keyboard is up. The frame's
  bottom keeps clear of the keyboard or of the navigation bar, whichever reaches further up, never of their sum: the
  keyboard's inset covers the bar.
- The inset is kept by one widget, `KeyboardInsetProvider`, which the entrypoint mounts around the app. A native view
  of the app's own (`KeyboardInsetsView.kt`) reads it from the window before each frame, and tells it when it has
  changed. So nothing is missed: an activity recreated by a change of the theme makes the view anew, and the view
  tells the inset it finds, where the events of a library, or React Native's own, tell only what changes after.
  Android gives the window the inset the keyboard is going to as it starts to move: a keyboard sliding away covers
  the page it leaves, and one told once it has gone would leave the page's bottom in mid-air.

## Motion

The motions are told in `docs/motion.md`, and the product entering the fridge in `docs/product-flight.md`. A motion
takes two choices, in this order:

- **Who drives it.** The question is the guide's, in "Structuring a program" ("Leave to the platform what it keeps
  by itself", "Move by equal steps an animation that the program decides by"): does the program decide by the
  motion? It does when where the motion stands changes what `update` does, what it accepts or what comes next.
  - A motion the program decides by is state, and moves by equal steps: a subscription sends one message for each
    step, only while something moves, and the message carries no time. No motion of the app is one today.
  - A motion that decides nothing is the platform's, on the UI thread: an entering or exiting animation declared on
    the element (Reanimated's layout animations take one as a prop, which a pure view can give), on `transform` and
    `opacity`, or a widget of `src/material/` that keeps its motion as a field keeps its focus (the preview of
    Android's back gesture, `#material/back-preview.tsx`, native views that follow the finger). The state keeps the
    phase the program decides by ("open", "closing": AddProducts' `Fridge`), never a
    position.
  - Where the platform can keep it and the program could too, either is right, and in the state a test sees it.

  Whether the destination is known as the motion starts is not the question, nor whether the platform is easily
  made to do it.
- **What it says.** A motion tells what happened (a product entering the fridge, a row closing its place), and is
  designed once, in `docs/`, with its phases and durations, before it is drawn. Durations, curves and springs are
  Material's tokens, named in `src/styles.ts` from `src/libs/material-motion/` (the durations, which a program's timer that
  waits for a motion uses too; the easing curves; the springs of the motion scheme, Expressive's), never a number in
  a view or a timer. A CSS transition takes a spring as `curveOf` draws it. Android's "Remove animations" makes them instant, as
  Android's own are: Reanimated's default.

## Material 3

A control is the Material component that does its job, built to that component's spec (colors, size, shape,
elevation): a list of things is a list, not cards, where a tap opens an item, a long press selects it, and once
something is selected a tap selects too (Products' `maybeTap`); an action of the page is a FAB or a top app bar's
icon button; a secondary action is an item of the bar's overflow menu (a navigation drawer is for five or more
destinations); selected things turn the top app bar into a contextual one with their actions; something undone in
a few seconds (a deletion) gets a snackbar with its action, never a dialog; what only informs (a failure) is a
snackbar without an action, drawn by the page, never Android's toast; a choice among a few values is a segmented
button or a row of filter chips, the one taken drawn selected, and the action that commits a step is a filled
button where the thumb rests, whose label says what it does ("Add", "Save"), never a chip nor a key of the
keypad, which types the date's digits and picks the order they are read in, and nothing else. An empty state is an icon on a 96dp disc in a role's container
colors (`primaryContainer` for what is merely missing, `errorContainer` for what could not be read), a
`headlineSmall` title and a `bodyLarge` text. Every top app bar is the small one, with the emphasized title, 64dp,
its title 16dp from the edge, or 56dp after a leading icon button, as Compose's `TopAppBar`; a bar holds text, so
64dp is its minimum height. It is the surface's color at rest and `surfaceContainer` once the page scrolls under
it, by `scrolledUnder` (`#material/top-app-bar.tsx`), which keeps that fact beside the scroll view: no program
hears the scroll (`docs/motion.md`, "A top app bar over what scrolls"). Home's extended FAB is its icon alone
while the list moves down, by `fabOverScroll` (`#material/fab.tsx`), kept so too (`docs/motion.md`, "An extended
FAB over what scrolls"). A menu opened from a bar's icon button is drawn in the bar's flow,
its top 8dp above the bar's lower edge: under the button in a bar 64dp tall, and within the bar's bounds, which
TalkBack needs ("Screen readers").
A page is laid out for the reference screen, 320dp wide and 640dp between the system bars (the `android-release` skill, "Supported screen sizes"): it fits the reference without scrolling, and a column that
docks a button at the bottom scrolls (`ScrollView`) when the screen is shorter than its content, as the keyboard or
a large font makes it. Every size is Material's, the same on every screen: what does not fit the reference is
rethought, never shrunk under Material's sizes, and no control grows to fill a taller screen. The height a screen
has beyond the reference is left where the page's composition puts it (on the pages that type a date, up to 16dp
between the name and the date, the rest centering them between the app bar and the panel), and nothing appears or
vanishes with the height (`docs/date-entry.md`). Wider than a phone, the content is at most
480dp wide, centered, and what is drawn edge to edge (a panel's color) still reaches both edges. The tokens are in
`src/styles.ts` (`#styles`):

- colors are Material's roles (`color.primaryContainer`), Android's color resources of both schemes
  (`palette.generated.xml` in `values/` and `values-night/`), which Android picks by the system's theme, named by
  `PlatformColor`. They are generated from the key colors in `scripts/palette.ts`: change those and run
  `bun run update-palette`, never the generated files. Android's dynamic color is ignored, by choice: the theme is
  the app's own palette on every phone, so that the colors of the days left keep their contrast on surfaces that are
  known. A meaning of the app's own, the freshness of a product, has Material's custom colors
  (`fresh`, a green, `gettingOld`, an amber, and `due`, the error's red, each a disc's container under its `on`
  role and a ring's arc; `expired` and `onExpired`), never a role of
  the theme, whose accents would carry it wherever they are drawn (`docs/freshness.md`). What is drawn on a role takes its `on` role
  (`primaryContainer` under `onPrimaryContainer`); dimmed text is `onSurfaceVariant`; a disabled control's content
  is `disabledContent` and its container `disabledContainer` (on-surface at 38% and 12%, Material's); a pressed
  element's ripple is the state layer of its content's role (`pressed.onPrimary`, the role at 10%). A view names
  the role and never a hex or a scheme: a change of the system's theme recreates the activity, which draws the same
  model again in the other scheme;
- text sizes are the type scale (`type.titleMedium`, `type.bodySmall`, `type.labelLarge`), in sp, which Android
  scales with the user's font size; radii the shape scale (`shape.medium`, `shape.full`); shadows the elevation
  levels (`elevation.level3`, a FAB's). A box that holds text has a minimum height and Material's padding, never a
  fixed height, so that a large font grows it: an outlined field's label is in the flow, above its text. A shape whose
  size Material fixes (the 40dp disc of a product) keeps its text at its size instead (`allowFontScaling={false}`),
  as an icon does, when text that grows says the same (the row's supporting text);
- icons are Material Symbols, drawn by name (`icon('more_vert', color.onSurface)`), 24dp as they come, whatever the
  font, as Android's own: decoration, so the element that holds an icon carries the label
  (`accessibilityLabel='More options'`), and an icon beside a label adds nothing. A control pointed at from a line of
  text is drawn there in miniature, scaled whole from its own sizes, never redrawn at the text's (the scan button in
  Add's supporting line). A product's category is the one icon that is not: Tabler's, by its codepoint, from
  `categoryIcon` (`#material/category-icon.tsx`), whose cases are the categories and the generic icon, beside what a
  screen reader calls each (`categoryLeading` gives both to a text field). Where it stands for something the user is to hear of (the name field's leading
  icon), the element that holds it is an image named by the category;
- what can be pressed is Gesture Handler's `Touchable`, with its role (`accessibilityRole='button'`), its state
  (`accessibilityState={{ disabled, selected }}`), `disabled` while it takes nothing, and a ripple in the state layer
  of its content (`androidRipple={{ color: pressed.onPrimary }}`; an icon button's is Material's 40dp circle, in
  `#material/icon-button.tsx`). The ripple keeps its color when the press changes the look (a row selected, a day
  chosen): a new color is a new ripple, and the one under the finger is lost. Not React Native's `Pressable`: its ripple ignores the corners of the shape, and a parent that clips
  them drops the touches of a `hitSlop`. Keys typed in a run, with two fingers (the date's keypad), are not
  `exclusive` (`docs/date-entry.md`). What takes a long press is a `holdable` (`#material/holdable.tsx`), a `Touchable` that waits
  Android's "Touch & hold delay": Gesture Handler's own delay is a constant. One widget reads the setting,
  `LongPressDelayProvider`, which the entrypoint mounts around the app, and no program knows it. A scroll view that holds one is Gesture Handler's (`ScrollView`, or a
  FlashList's `renderScrollComponent`): React Native's can take a drag and leave the tap to fire
  (`docs/motion.md`, "Home's rows", decision 2). No tool checks it: a review does. Its drag cancels only a press
  under its own finger: a second finger's tap on a row, while another drags Home's list, opens the row. With
  `keyboardShouldPersistTaps='handled'`, a tap a `Touchable` takes leaves the keyboard up: a page that wants it down
  puts it down, by the `Keyboard` service's `dismiss` (`docs/add-products.md`, "The name").

## Screen readers

Every control is reached and heard with TalkBack, and asked for with its gestures. How a view declares it:

- a `Touchable` takes no name from the text it holds: it has its `accessibilityLabel`, the text it shows (Home's
  menu item, "About"); without one TalkBack says "Unlabelled";
- a gesture beyond the tap is an action, which TalkBack's double tap held asks for: `accessibilityActions` lists
  `longpress` with what it does (`label: 'Select'`, `'Clear'`), and `onAccessibilityAction` sends its message by
  `event.nativeEvent.actionName` (a product's row, the date's backspace). A key taken as the finger lands
  (`onPressIn`) declares `activate` too, which its double tap asks for;
- what appears is heard from a live region that stays, `accessibilityLiveRegion='polite'` with
  `collapsable={false}`: Android announces a view added to one, or a text changed in it, and not a view that comes
  as a live region itself, and Fabric flattens a box that only lays out, its live region with it. The frame that
  holds a page's snackbar is one, the date's typed digits, the fridge's announcement of the product added, and
  the line under AddProducts' name, which tells a lookup's progress and outcome. A
  snackbar with an action stands for Android's "Time to take action" when it is longer than its own 10 seconds
  (`TimeToAct`), so that a finger exploring the screen reaches the action;
- what lies under something open is hidden: its siblings take `importantForAccessibility='no-hide-descendants'`
  while it is open (Home's bar, list, snackbar and FAB under the menu; AddProducts' page under the scanner), and a
  scrim takes `importantForAccessibility='no'`, so TalkBack never lands on it. The back button closes what is open,
  as Android's own menus;
- a view drawn outside a parent's bounds is out of TalkBack's reach, even where a finger reaches it: Android
  marks it not visible. Home's menu is in the bar's flow, and the bar gives back with its margin the height it adds;
- a text field's name is its hint, never its `accessibilityLabel`, which TalkBack reads instead of the text typed:
  `accessibilityHint` for a field with text ("Butter. Edit box. Name"), and the platform's hint, a `placeholder`
  that is not drawn, for an empty one ("Name. Edit box"). The label drawn above is hidden from TalkBack
  (`#material/text-field.tsx`);
- a text field is controlled ("Messages"). React Native writes a `TextInput`'s whole text again whenever its
  `value` changes, the text just typed included. TalkBack 17.0.0 hears that after each letter as the whole text
  "replaced" by itself ("Butter replaced Butter"), as a field of any React Native app; TalkBack 17.0.1 is said to
  hear the letter alone (`AGENTS.md`, "Known gaps"). A field that kept what is typed and was told only a text of the
  model's own, by the command React Native's field sends, never showed the name a scan wrote: it was dropped on
  5 December 2026, the owner keeping the field simple rather than working around a screen reader's fault;
- a link in a sentence is a nested `Text` with `accessibilityRole='link'` and its `onPress`: TalkBack reaches it as
  an item of its own ("Open Food Facts. Link"). Its touch target is the line, as WCAG 2.5.8 allows a link in a
  sentence. A link alone on its line is 48dp tall to the touch, its margins giving back what its padding takes
  (About's repository of a card);
- a page that opens is heard where TalkBack's focus lands: its first control ("Close. Button") and the heading
  after it, or the heading (About). A live region the page fills is heard too: the date's hint, on AddProducts.

Seen with TalkBack 17, on API 37's image, on a debug build, on 4 December 2026 (the `android-release` skill, "The
emulator"). A field's leading icon, a category's, heard as "Dairy. Image" by touch and before the field, on 5 December 2026: the input
starts after the icon, since Android orders siblings for TalkBack by where they stand, and a field drawn over the
icon took its touch and came first.

## What is drawn once

A look that Material's spec or the app's design fixes is written once: never in each view that draws it, and never
under `src/libs/`, which knows nothing of the app.

- **A token** (a color role, a size of the type scale, a shape, an elevation, a duration, a curve) is in
  `src/styles.ts`.
- **A component** (an icon button, a small top app bar, a snackbar's container and text, an outlined text field,
  a dock's button, an empty state's disc, a product's disc, a list's subheader, the page of a form typed on a keypad) is in `src/material/`, reached as `#material/…`: a
  function that draws one component from its arguments and its handlers. It takes what it draws (a label, an
  icon's name, whether it is disabled) and what each of its events calls. It knows no model, no message and no
  dispatch: a button takes a `Control<() => void>`, which the view makes of the model's with `handlers(dispatch)`
  (`press(model.save)`). It names the tokens of `src/styles.ts`, and no
  view writes its sizes again. Where it stands (a flex, a margin, an absolute place) is the view's, given as its
  `style`, never its look. A look the app gives a meaning has cases of its own, which the view maps its model's to:
  the product's disc takes a `Disc` (due `Now`, `Soon` or `Later`, `Expired`, …), never the domain's status, which
  `src/material/` does not import.
- **A widget that keeps something** is a React component there, with state or hooks, only for what a widget of the
  platform keeps: a field's focus, a motion that decides nothing. It holds no data of the app and decides nothing.
  The test: it could ship in a UI library as it is. `messagesSentBy` draws it as it is at first: its hooks are
  given their initial values, and what it keeps changes no message it sends.

The outlined text field is one: it keeps its focus, as the platform's field does, and draws it as Material's spec
has it, its outline 2dp and it and the label in `primary`. The program never hears of the focus. A selection's
handles and highlight are the platform's, drawn in `primary` by the theme (`colorAccent` and
`colorControlActivated` in `AppTheme`), in both schemes. The text stops 16dp before the trailing icon, which stands
12dp from the edge. Seen on a debug build, on a Galaxy S21, on 4 December 2026: the focus, and a selection in
either scheme.

"Written twice" is for what two views may legitimately differ in: a line of layout, where a page puts its
snackbar over its own controls, how it composes its column. What Material's spec fixes may not differ. Nor may a
composition that the design makes one for two pages: AddProducts and EditProduct are one form (`docs/date-entry.md`),
drawn by `formPage`, their snackbar's frame by `snackbarOverDock` (`#material/form-page.tsx`). Each page gives them
what they draw, never which page it is: a flag that would name one is the sign that something is the page's. What
differs is the page's: its field, its buttons, what it draws over the form, and the frame the snackbar is measured
from.

## Checking

The program's `program.test.ts` draws the real view for arbitrary states and checks, with `dispatchViolations` and
`messagesSentBy` (`#libs/tea-react/view.test_support.ts`), that every message it sends is accepted and that nothing
the user could ask for is missing (see the `add-program` skill). A parent's checks, with `viewsDrawnAgain`, that a
step draws a child's views again only when it changes that child's state: Home's and AddProducts' do. What it looks like is seen in the emulator (the
`android-release` skill): build, install, and look at each state the change touches on the reference screen, where the
app is developed, and, when the change touches layout or text, on the worst case, at 200%.
