---
name: views
description: How Fridgy's views are written - TSX drawn by React Native as a pure function of the view model, messages attached from the view model, Material 3 through the tokens of src/styles.ts (color roles, type scale, shapes, elevation, icons) and the components of src/material/. Use when creating or editing a program's .tsx, src/styles.ts, a component of src/material/ or the palette, or how a page keeps clear of the keyboard.
---

# Views

TSX is held by a program's `view.tsx`, and the modules it is split into (Home's `rows.tsx`), by `src/material/` and by the
entrypoint that mounts React. A view is a pure function of the view model: no state, no hooks, no effects, no reading of
the clock or of the platform. `Root` (`#libs/tea-react/renderer.ts`) draws the app with the bridge of
`@fgaudo/effect-tea/react`, inside an error boundary that gives what a view throws to `app.die`, or the screen a crash
leaves in its place.

Nothing in a program's `.tsx` is a React component, and nothing in it calls a hook: every view is a function that returns
elements. Two things are no state of the app, and the rule forbids neither:

- **a view drawn again only when its view model is a new one.** A child's view model is the same object while the child
  keeps its state and reads an equal value, and `Tea.forwardTo` gives the same dispatch in every draw (the
  guide, "Children's views", in "Composition"). Every view a parent draws with a child's view model is declared through
  `memoized` (`#libs/tea-react/tea-react.ts`). A parent gives it the dispatch of `Tea.forwardTo`, never a lambda, which
  is a new function in every draw. A memoized view takes no ref: where one is asked of a child (Reanimated's
  `LayoutAnimationConfig` with `skipExiting`, in the root's `whole`), the child is a view of the parent's. FlashList
  compares a list's rows, and the function that draws one, by identity: Home makes them (`rows`) at the top of its draw,
  not in what `scrolledUnder` and `fabOverScroll` draw again as the content scrolls;
- **a widget that keeps what a widget of the platform keeps**, in `src/material/` ("What is drawn once"): a field its
  focus, a top app bar whether its content is scrolled under it (`scrolledUnder`), an extended FAB whether it is extended
  (`fabOverScroll`), a page's frame how far the keyboard covers the window (`keyboardFrame`), what takes a long press how
  long the system waits for one (`holdable`). What the program is to know of it reaches the handlers the view gives it.

## The view model decides, the view draws

A view matches the view model's tags and formats its values; it never decides. Before writing a condition in a view, ask
whether it reads a tag the view model gives (`viewModel.result._tag === 'NamingNothing'`: drawing) or computes one from
data (`viewModel.digits === ''`, `choices.length === 0`, a fallback such as "the name, or else the id": deciding). A
decision moves to `makeViewModel`, as a case named for what the screen shows (`Placeholder | Choosing | NamingNothing`),
and gets a property in `program.test.ts` ("the view model"). A boolean in a view model is a fact the view draws two
ways, and nothing more: a row's `isSelected`. It is a tag instead when the view would turn it back into cases, or
combine it with another boolean, and when one of its cases carries a message.

What a button does with a press is a `Control` (`#libs/tea-react/control.ts`), for every program: `Takes { action }`;
`Held`, which takes nothing for a moment and is drawn as if it took; `Off`, drawn disabled. The view model holds a
`Control<Message>` for each button that is drawn while it takes nothing, and the view gives it whole. A button that takes
whenever it is drawn is its message (About's back button). An `Option` is for what is not drawn at all (a snackbar's
"Undo"; the name's clear button, an `Option` of a `Control`), and for a row's gestures, which draw nothing. The date's keys
are an `Option` as a whole: none while the date is locked, which its view draws disabled.

What stays in the view: texts, formatting (`formatDay`), styles and layout, and matching two tags to one look. The view
model holds exactly what the view draws: a field no view reads is removed.

## Messages

- Attach the view model's messages with `handlers(dispatch)` (`#libs/tea-react/tea-react.ts`): `press(viewModel.save)`
  for a control, `on(menu.close)` for a message, where the view model's case is matched. A view never builds a message:
  it sends what the view model holds, and a control shown where `update` rejects its message is a bug the tests find. A
  dispatch applies its message before it returns.
- What a callback carries (a field's text, a layout's height) fills a message the view model holds without its value:
  `onChangeText={(value) => dispatch({ ...field.typed, value })}`. The view copies the value as the element gives it: it
  combines none, compares none and converts none.
- A text field the user types into is controlled (the guide, "A controlled element", in "Bridges"). The program clears or
  replaces the text (a clearing, a scan) in its state alone: the field keeps its focus, and the keyboard stays up. A key the
  state rejects may show until the native view takes the view model's value. A field is locked by the shape of the
  state. On a phone (Galaxy S21, Android 15, Gboard, 2 December 2026) no key was lost and the cursor stayed, with
  corrections, swiping and accents; the emulator's keyboard and `adb shell input text` compose nothing, and prove
  nothing of this. What the program types into (the digits the keypad fills) is no field: a `Text`.
- A parent's view hands each child's view its own dispatch, `Tea.forwardTo(dispatch, '<Child>')` (with its id for a child
  by id), and the child's view model whole; it never reads the view model's fields. The child draws its pieces where the
  parent leaves room (the date's result and its keypad), or its whole screen. A child without a view (the snackbar) is
  drawn by its parent's view from its view model.
- An element keyed by what it shows (a snackbar, by its `id`) is drawn anew when that changes. The root keys each page by
  its name and its instance: React reuses an element of the same type in the same place, and a page drawn in an earlier
  visit's would keep its native views, and their focus.
- A page draws itself whole: a `SafeAreaView` with the surface's color, keeping clear of the system bars (the app is drawn
  edge to edge), and a frame inside it, from which an absolute position is measured (a menu, a snackbar): an absolute
  position ignores the padding of its parent.
- A page with a field is drawn in a `keyboardFrame` (`#material/keyboard-frame.tsx`), so that what is docked at the bottom
  stays in sight: the window of an app drawn edge to edge is never resized, whatever `windowSoftInputMode` asks for. The
  frame's bottom keeps clear of the keyboard or of the navigation bar, whichever reaches further up, never of their sum: the
  keyboard's inset covers the bar. No program knows whether the keyboard is up.
- The inset is kept by one widget, `KeyboardInsetProvider`, which the entrypoint mounts around the app. A native view of
  the app's own (`KeyboardInsetsView.kt`) reads it from the window before each frame. So an activity recreated by a change
  of the theme finds the inset that is there, where the events of a library, or React Native's own, tell only what changes
  after. Android gives the inset the keyboard is going to as it starts to move: the page's bottom is never left in mid-air.

## Motion

The motions are told in `docs/motion.md`, and the product entering the fridge in `docs/product-flight.md`. A motion takes
two choices, in this order:

- **Who drives it.** The guide's question ("Leave to the platform what it keeps by itself" and "Move by equal steps an
  animation that the program decides by", in "Structuring a program"): does where the motion stands change what `update`
  does, what it accepts or what comes next?
  - If so, it is state, and moves by equal steps: a subscription sends one message for each step, only while something
    moves, and the message carries no time. No motion of the app is one today.
  - If not, it is the platform's, on the UI thread: an entering or exiting animation declared on the element (Reanimated's
    layout animations), on `transform` and `opacity`, or a widget of `src/material/` that keeps its motion
    (`#material/back-preview.tsx`). The state keeps the phase the program decides by (the fridge's "open", "closing"), never
    a position.
  - Where the platform can keep it and the program could too, either is right, and in the state a test sees it.

  Whether the destination is known as the motion starts is not the question, nor whether the platform is easily made to do
  it.
- **What it says.** A motion tells what happened (a product entering the fridge), and is designed once, in `docs/`, with its
  phases and durations, before it is drawn. Durations, curves and springs are Material's tokens, named in `src/styles.ts`
  from `src/libs/material-motion/`, never a number in a view or a timer (`docs/motion.md`, "Material's tokens"). Android's
  "Remove animations" makes them instant: Reanimated's default.

## Material 3

A control is the Material component that does its job, built to that component's spec (colors, size, shape, elevation):

- a list of things is a list, not cards: a tap opens an item, a long press selects it, and once something is selected a tap
  selects too (Home's `maybeTap`). Selected things turn the top app bar into a contextual one with their actions;
- an action of the page is a FAB or a top app bar's icon button, a secondary one an item of the bar's overflow menu (a
  navigation drawer is for five or more destinations). The action that commits a step is a filled button where the thumb
  rests, whose label says what it does ("Add", "Save"), never a chip nor a key of the keypad, which types the date's digits
  and picks the order they are read in, and nothing else;
- something undone in a few seconds (a deletion) gets a snackbar with its action, never a dialog; what only informs (a
  failure) is a snackbar without an action, drawn by the page, never Android's toast;
- a choice among a few values is a segmented button or a row of filter chips, the one taken drawn selected;
- an empty state is an icon on a 96dp disc in a role's container colors (`primaryContainer` for what is merely missing,
  `errorContainer` for what could not be read), a `headlineSmall` title and a `bodyLarge` text;
- every top app bar is the small one, with the emphasized title, 64dp at least, its title 16dp from the edge, or 56dp after
  a leading icon button, as Compose's `TopAppBar`. It is the surface's color at rest and `surfaceContainer` once the page
  scrolls under it, by `scrolledUnder`, and Home's extended FAB is its icon alone while the list moves down, by
  `fabOverScroll`: no program hears the scroll (`docs/motion.md`, "A top app bar over what scrolls", "An extended FAB over
  what scrolls");
- a menu opened from a bar's icon button is drawn in the bar's flow, its top 8dp above the bar's lower edge: under the
  button, and within the bar's bounds, which TalkBack needs ("Screen readers").

A page is laid out for the reference screen, 320dp wide and 640dp between the system bars (the `android-release` skill,
"Supported screen sizes"): it fits it without scrolling, and a column that docks a button at the bottom scrolls
(`ScrollView`) when the screen is shorter than its content, as the keyboard or a large font makes it. Every size is
Material's, the same on every screen: what does not fit the reference is rethought, never shrunk under Material's sizes, and
no control grows to fill a taller screen. The height a screen has beyond the reference is left where the page's composition
puts it, and nothing appears or vanishes with the height (`docs/date-entry.md`). Wider than a phone, the content is at most
480dp wide, centered, and what is drawn edge to edge (a panel's color) still reaches both edges.

The tokens are in `src/styles.ts` (`#styles`):

- **Colors are Material's roles** (`color.primaryContainer`), Android's color resources of both schemes, which Android picks
  by the system's theme, named by `PlatformColor`. A view names the role and never a hex or a scheme: a change of the theme
  recreates the activity, which draws the same view model again.
  - They are generated from the key colors in `scripts/palette.ts`: change those and run `bun run update-palette`, never the
    generated files. Android's dynamic color is ignored, by choice: the colors of the days left keep their contrast on
    surfaces that are known.
  - What is drawn on a role takes its `on` role; dimmed text is `onSurfaceVariant`; a disabled control's content is
    `disabledContent` and its container `disabledContainer` (on-surface at 38% and 12%, Material's); a pressed element's
    ripple is the state layer of its content's role (`pressed.onPrimary`, the role at 10%).
  - A meaning of the app's own, the freshness of a product, has Material's custom colors (`fresh`, `gettingOld`, `due`,
    `expired`), never a role of the theme, whose accents would carry it wherever they are drawn (`docs/freshness.md`).
- **Text sizes are the type scale** (`type.titleMedium`), in sp, which Android scales with the user's font size; radii the
  shape scale (`shape.medium`); shadows the elevation levels (`elevation.level3`, a FAB's). A box that holds text has a
  minimum height and Material's padding, never a fixed height, so that a large font grows it: an outlined field's label is in
  the flow, above its text. A shape whose size Material fixes (the 40dp disc of a product) keeps its text at its size instead
  (`allowFontScaling={false}`), when text that grows says the same.
- **Icons are Material Symbols**, drawn by name (`icon('more_vert', color.onSurface)`), 24dp whatever the font. They are
  decoration: the element that holds one carries the label, and an icon beside a label adds nothing. A control pointed at
  from a line of text is drawn there in miniature, scaled whole from its own sizes, never redrawn at the text's. A product's
  category is Tabler's instead (`categoryIcon`, `#material/category-icon.tsx`, beside what a screen reader calls each). Where
  it stands for something the user is to hear of (the name field's leading icon, `categoryLeading`), the element that holds it
  is an image named by the category.
- **What can be pressed is Gesture Handler's `Touchable`**, with its role (`accessibilityRole='button'`), its state
  (`accessibilityState={{ disabled, selected }}`), `disabled` while it takes nothing, and a ripple in the state layer of its
  content (`androidRipple={{ color: pressed.onPrimary }}`; an icon button's is Material's 40dp circle).
  - Not React Native's `Pressable`: its ripple ignores the corners of the shape, and a parent that clips them drops the
    touches of a `hitSlop`.
  - The ripple keeps its color when the press changes the look (a row selected, a day chosen): a new color is a new ripple,
    and the one under the finger is lost.
  - Keys typed in a run, with two fingers (the date's keypad), are not `exclusive` (`docs/date-entry.md`).
  - What takes a long press is a `holdable` (`#material/holdable.tsx`), which waits Android's "Touch & hold delay": Gesture
    Handler's own is a constant. One widget reads the setting, `LongPressDelayProvider`, which the entrypoint mounts around
    the app, and no program knows it.
  - A scroll view that holds a `Touchable` is Gesture Handler's (`ScrollView`, or a FlashList's `renderScrollComponent`):
    React Native's can take a drag and leave the tap to fire (`docs/motion.md`, "Home's rows", decision 2). No tool checks
    it: a review does.
  - With `keyboardShouldPersistTaps='handled'`, a tap a `Touchable` takes leaves the keyboard up: a page that wants it down
    puts it down, by the `Keyboard` service's `dismiss` (`docs/add-products.md`, "The name").

## Screen readers

Every control is reached and heard with TalkBack, and asked for with its gestures. How a view declares it:

- a `Touchable` takes no name from the text it holds: it has its `accessibilityLabel`, the text it shows. Without one
  TalkBack says "Unlabelled";
- a gesture beyond the tap is an action, which TalkBack's double tap held asks for: `accessibilityActions` lists
  `longpress` with what it does (`label: 'Select'`, `'Clear'`), and `onAccessibilityAction` sends its message by
  `event.nativeEvent.actionName`. A key taken as the finger lands (`onPressIn`) declares `activate` too, which its double tap
  asks for;
- what appears is heard from a live region that stays, `accessibilityLiveRegion='polite'` with `collapsable={false}`.
  Android announces a view added to one, or a text changed in it, and not a view that comes as a live region itself; Fabric
  flattens a box that only lays out, its live region with it. They are the frame that holds a page's snackbar, the date's
  typed digits, the fridge's announcement of the product added, and the line under AddProducts' name. A snackbar with an
  action stands for Android's "Time to take action" when it is longer than its own 10 seconds (`TimeToAct`), so that a
  finger exploring the screen reaches the action;
- what lies under something open is hidden: its siblings take `importantForAccessibility='no-hide-descendants'` while it is
  open, and a scrim takes `importantForAccessibility='no'`, so TalkBack never lands on it. The back button closes what is
  open, as Android's own menus;
- a view drawn outside a parent's bounds is out of TalkBack's reach, even where a finger reaches it: Android marks it not
  visible. Home's menu is in the bar's flow, and the bar gives back with its margin the height it adds;
- a text field's name is its hint, never its `accessibilityLabel`, which TalkBack reads instead of the text typed:
  `accessibilityHint` for a field with text ("Butter. Edit box. Name"), and the platform's hint, a `placeholder` that is not
  drawn, for an empty one ("Name. Edit box"). The label drawn above is hidden from TalkBack (`#material/text-field.tsx`);
- a controlled field is heard, after each letter, as its whole text "replaced" by itself: React Native writes a
  `TextInput`'s whole text again whenever its `value` changes, and TalkBack 17.0.0 reads that so (`AGENTS.md`, "Known gaps").
  A field that kept what is typed never showed the name a scan wrote: the owner dropped it on 5 December 2026, keeping the
  field simple rather than working around a screen reader's fault;
- a link in a sentence is a nested `Text` with `accessibilityRole='link'` and its `onPress`: TalkBack reaches it as an item
  of its own. Its touch target is the line, as WCAG 2.5.8 allows. A link alone on its line is 48dp tall to the touch, its
  margins giving back what its padding takes (About's repository of a card);
- Android orders siblings for TalkBack by where they stand: a field's input starts after its leading icon, since one drawn
  over the icon took its touch and came first;
- a page that opens is heard where TalkBack's focus lands: its first control ("Close. Button") and the heading after it, or
  the heading (About). A live region the page fills is heard too: the date's hint, on AddProducts.

Seen with TalkBack 17 on API 37's image, on 4 and 5 December 2026 (the `android-release` skill, "The emulator").

## What is drawn once

A look that Material's spec or the app's design fixes is written once: never in each view that draws it, and never under
`src/libs/`, which knows nothing of the app.

- **A token** (a color role, a size of the type scale, a shape, an elevation, a duration, a curve) is in `src/styles.ts`.
- **A component** is in `src/material/`, reached as `#material/…`: a function that draws one from its arguments and its
  handlers. It takes what it draws (a label, an icon's name) and what each of its events calls, and knows no view model,
  no message and no dispatch: a button takes a `Control<() => void>`, which the view makes of the view model's with
  `press(viewModel.save)`. It names the tokens, and no view writes its sizes again. Where it stands (a flex, a margin,
  an absolute place) is the view's, given as its `style`, never its look. A look the app gives a meaning has cases of
  its own, which the view maps its view model's to: the product's disc takes a `Disc`, never the domain's status, which
  `src/material/` does not import.
- **A widget that keeps something** is a React component there, with state or hooks, only for what a widget of the platform
  keeps: a field's focus, a motion that decides nothing. It holds no data of the app and decides nothing. The test: it could
  ship in a UI library as it is. `messagesSentBy` draws it as it is at first: what it keeps changes no message it sends.

The outlined text field is one: it keeps its focus, and the program never hears of it. A selection's handles and highlight
are the platform's, drawn in `primary` by the theme (`colorAccent` and `colorControlActivated` in `AppTheme`).

"Written twice" is for what two views may legitimately differ in: a line of layout, where a page puts its snackbar over its
own controls, how it composes its column. What Material's spec fixes may not differ. Nor may a composition that the design
makes one for two pages: AddProducts and EditProduct are one form (`docs/date-entry.md`), drawn by `formPage`, their
snackbar's frame by `snackbarOverDock` (`#material/form-page.tsx`). Each page gives them what they draw, never which page it
is: a flag that would name one is the sign that something is the page's (its field, its buttons, what it draws over the form,
the frame the snackbar is measured from).

## Checking

The program's `program.test.ts` draws the real view for arbitrary states and checks, with `dispatchViolations` and
`messagesSentBy` (`#libs/tea-react/view.test_support.ts`), that every message it sends is accepted and that nothing the user
could ask for is missing (the `add-program` skill). A parent's checks, with `viewsDrawnAgain`, that a step draws a child's
views again only when it changes that child's state. What it looks like is seen in the emulator (the `android-release`
skill): each state the change touches, on the reference screen and, when the change touches layout or text, on the worst case,
at 200%.
