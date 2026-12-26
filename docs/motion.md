# Design: motion on React Native

How the app moves: the pages, Home's menu, AddProducts' scanner, the snackbars, Home's rows, its top app bar and FAB,
the selection's color, the date entry's toggles, and what Android's back gesture previews. The product entering the
fridge has its own document ([`product-flight.md`](product-flight.md)). A motion told in neither is designed before it
is drawn, here or in a doc of its own. Read [`AGENTS.md`](../AGENTS.md), the `views` skill ("Motion") and the guide of
the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing one.

AddProducts and EditProduct are Material's full-screen dialogs: a task opened over the page, closed with "×". About is
a page of its own, with a back arrow: Material's shared axis, on Y. Home is always there, under the page over it. What
enters decelerates, over `medium4`; what leaves accelerates, over `short4`.

## Decisions

1. **The platform drives the pages and the menu.** Where one stands on its way changes nothing of what `update` does
   ("Who drives it", the `views` skill), so no state gains a phase.
2. **Reanimated's layout animations draw them.** An element takes them as props (`entering`, `exiting`), which a pure
   view can give, and the exiting one keeps a removed element on screen until it ends. React Native's `Animated` holds
   its values in mutable objects, and its `LayoutAnimation` is a global call: neither fits a view that is a function of
   its view model. Reanimated 4.7, with `react-native-worklets` 0.13, has React Native 0.88 in its peers (npm, 26
   December 2026). It is a native module: an upgrade needs the emulator pass of the `android-release` skill, on
   `minSdkVersion`'s image too.
3. **The root animates the pages; a page draws itself whole**, unaware of the motion: which page is shown is the
   root's state. The root wraps each page over Home in an `Animated.View` that fills the screen, keyed by the page's
   name and its instance.
4. **Pages over Home are drawn in a layer above Home's.** A leaving element keeps its place in the native tree, under
   the element drawn in its place, whatever its `zIndex`: in its own layer, a page leaving to Home stays above it.
   Home's layer is `collapsable={false}`, since Fabric drops a view that only lays out.
5. **Home's view animates its menu**, whose scale starts at its top right. The scrim, invisible, has no motion.
6. **What a page draws is not played again by the page's own entrance or exit.** By default, a subtree mounted plays the
   entering animations of the elements in it, and one removed their exiting ones: a page's snackbar would fade out on
   its own as the page sinks. The root wraps Home and each page in Reanimated's `LayoutAnimationConfig`, with
   `skipEntering` and `skipExiting`.

## Material's tokens

A view names a token (`duration.medium4`, `easing.emphasizedDecelerate`), never a number of milliseconds. The tokens
are in `src/libs/material-motion/`, with no React Native, so that a program's timer that waits for a motion to end (the
fridge's phases) names the same ones; `src/styles.ts` makes them Reanimated's. Their values are Compose Material 3's
(`MotionTokens`, `StandardMotionTokens`, `ExpressiveMotionTokens` in androidx), read on 3 December 2026.

**The motion scheme is Material 3 Expressive's**, as the palette's spec (2025) is: its spatial springs, for what moves
or changes shape, overshoot a little (`fastSpatial`: damping 0.6, stiffness 800, about 9.5%). A CSS transition has no
spring: `curveOf` turns one into a duration and a `linear()` easing. It is cut where the spring settles within 1% of its
end, Compose's own threshold, with two positions per frame at 60fps, so that the overshoot keeps its peak. `fastSpatial`
lasts 285 ms so.

## The choreographies

| What                         | Enters                                                                   | Leaves                                                           |
| ---------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| AddProducts, EditProduct     | from `translateY` the window's height, `medium4`, emphasized decelerate  | to the window's height, `short4`, emphasized accelerate          |
| About                        | from opacity 0 and `translateY` 30dp, `medium4`, emphasized decelerate   | to opacity 0 and 25dp, `short4`, emphasized accelerate           |
| Home's menu                  | from opacity 0 and scale 0.8, `medium4`, emphasized decelerate           | to opacity 0 and scale 0.8, `short4`, emphasized accelerate      |
| The scanner                  | as the dialogs                                                           | as the dialogs                                                   |
| The scanner's cover          | opacity from 1 to 0, after `medium4`, over `short4`, standard            | (leaves with the scanner)                                        |
| A snackbar                   | from opacity 0 and `translateY` 8dp, `short3`, standard decelerate       | to opacity 0 and `translateY` 8dp, `short2`, standard accelerate |
| A snackbar after another     | the same, after a delay of `short2`                                      | the same                                                         |
| Home's FAB, at a selection   | (the selection ends) opacity from 0, `short4`, standard decelerate       | (it starts) opacity to 0, `short3`, standard accelerate          |
| The FAB's label, at a scroll | (extended) opacity from 0, `short4`, standard decelerate, after `short2` | (the icon alone) opacity to 0, `short2`, standard accelerate     |
| The FAB's width, at a scroll | (extended) grows, `medium4`, emphasized decelerate                       | (the icon alone) shrinks, `short4`, emphasized accelerate        |

But for the FAB's width, what enters or leaves moves `transform` and `opacity` only, which Android composes without
laying the page out again. So the dialogs are two worklets of the app: Reanimated's `SlideInDown` and `SlideOutDown`
move the view in the layout, and laid the page out on every frame. About sinks by the 25dp of Reanimated's
`FadeOutDown`.

## Reduced motion

Decided with the owner on 30 October 2026: **instant, as Android's own transitions are.** Android's "Remove animations"
sets the animator's duration scale to 0, and Reanimated's `ReduceMotion.System`, its default, then skips to the end. It
needs Reanimated 4.7.2 or later: before it, a view that enters could stay at opacity 0
([#11174](https://github.com/software-mansion/react-native-reanimated/issues/11174)). One whose layout changes just as
it enters still could ("Known gaps" in `AGENTS.md`). The `dev` build shows such a fault best: its JavaScript is slower,
and the fault is one of timing.

Nothing is in the view model. Fades in the motions' place would need a tag in every view model that animates, for a look
the platform already decides.

## AddProducts' scanner, and the snackbars

1. **The scanner is a `collapsable={false}` layer over the page**, so that it leaves over it. The page stays under it,
   its controls as they were, hidden from a screen reader. Over the window comes the fridge's layer, and over
   everything the snackbar's frame.
2. **The scanner moves as the dialogs do** (`motion.fullScreenDialog`). A cover of the surface's color lies over the
   camera and under the viewfinder's frame until the scanner is in place, then fades out, and stays at opacity 0. It
   takes no touch.
3. **The snackbar's motion is Material's, in `src/material/snackbar.tsx`**, for the three pages that show one. The
   snackbar is keyed by its `id`, never used again, so the next one enters as the last one leaves, even when it tells
   the same.
4. **A snackbar's ghost keeps its place.** A leaving element keeps its last frame in its parent: in a column above the
   FAB that it sized, it would drop onto the FAB as the column shrank. So Home draws it at the bottom of a layer that
   ends 16dp above the FAB, whose size never changes. AddProducts' and EditProduct's stand at an absolute place in their
   frame already.

## Home's rows

1. **The rows have no motion.** A product deleted leaves the list at once, and one added, or put back by "Undo", is in
   it at once. The owner decided on 6 December 2026 that Home's list scrolls as Android scrolls it, and gave up the rows
   opening and closing their place: an entering animation needs the row keyed by its product (decision 3). A design that
   kept the rows recycled was tried and dropped on 8 December 2026: a fling begun 150 ms after a deletion still showed a
   band of the list empty for 4 or 5 frames (in git, at `a1316252`).
2. **The list is a FlashList, whose scroll view is Gesture Handler's.** It mounts the rows within 250dp of the screen,
   17 of 200 on the phone, so the app's opening and a draw of Home cost the same at any count. It sends the program no
   scroll or layout event.
   - FlashList draws a cell again only for a new item or a new function. Each draw of Home makes them anew (`rows`), so
     a change of Home's state, its menu's too, draws the rows mounted ("The menu over the rows", below). They are made
     outside what the bar's and the FAB's widgets draw again as the list scrolls, which draws no row.
   - With `renderScrollComponent`, a drag that Gesture Handler's scroll view takes cancels the row's tap. Android's own
     takes a touch that lands while its edge still stretches, and tells no parent (`ScrollView.java`, Android 15): with
     React Native's, a fling started at the list's end pressed the row it began on (Galaxy S21, 6 December 2026).
   - A drag cancels only a press under one of its own fingers (`GestureHandlerOrchestrator.kt`, 3.5.1): a second
     finger's tap on a row, while another drags the list, opens the row. The owner accepted it on 6 December 2026: to
     prevent it, the program would have to hear the scroll view's gesture.
   - A tap on a coasting list stops it and opens no row (`tryIntercept` in `NativeViewGestureHandler.kt`, 3.5.1; seen on
     the S21 and on API 37, 6 December 2026). The scroll view takes a touch until its scroller has finished, up to about
     30 ms after the last scroll event.
3. **A cell's views go to the row that enters it.** A row's frame is a plain view with no key: React updates the cell's
   views in place, and a fling mounts no view once the cells are made. Rows keyed by their product were mounted anew in
   each cell, and a fast fling on the phone left the list without rows for about half a second (6 December 2026). So
   nothing of a row is kept by its views: the selection's color is drawn at once, and Gesture Handler's button keeps no
   press through a scroll. `drawDistance` is FlashList's own.
4. **FlashList does not move the scroll.** Its `maintainVisibleContentPosition`, on by default, shifts the scroll when a
   row above the screen changes: it is `disabled`. Nothing but a finger moves the scroll.
5. **The list and the empty state are layers.** The empty state is under the list, at the top of its frame,
   `collapsable={false}`: FlashList's content is its own to lay out. The list is mounted in every state, with no rows
   when there is none.
6. **The list is as wide as the screen, and a row at most 480dp, centered.** A drag scrolls it from either edge.
7. **A recreated activity draws the list at its top**: Home is mounted anew.
8. **A screen reader reads the rows in order**, from the top of the screen down, though FlashList keeps its cells in the
   order it made them. TalkBack goes through them one by one, scrolling the list past the rows mounted (seen on
   4 December 2026).
9. **A group's header is a row** (`docs/freshness.md`, "The order"), of a kind of its own (`getItemType`), so that a
   header's cell is recycled for a header. It comes with its group's first row and goes with its last. The groups depend
   on the clock, which changes them at midnight only.
10. **The tests see every row.** The preload's `FlashList` (`libs/testing/preload.test_support.ts`), which About's tests
    use too, is a scroll view of its header and every item.

## Home's top app bar and its FAB

The owner decided on 6 December 2026 that Home's program knows nothing of the scroll.

1. **The bar is Material's small one, pinned**: "Fridgy" and the count under it, 64dp, or as tall as its text at a
   larger font. The list scrolls under it, and has no header of its own.
2. **It takes its color from the scroll**, as every page's bar does ("A top app bar over what scrolls").
3. **The selection's bar is the same bar**, on `secondaryContainer`, its title "2 selected", whatever the scroll.
4. **One title for a screen reader.** The bar's title has the header's role (`topAppBarTitles`), and the count follows
   it.
5. **The FAB is its icon alone while the list moves down** ("An extended FAB over what scrolls").
6. **The FAB fades away while a selection stands**, asked for by the owner on 8 December 2026: the selection's actions
   are the bar's, and adding is not one of them. Its view model is `Hidden` then, and `update` rejects a tap sent from a
   frame drawn before. It keeps whether it is extended, which its scroll view holds.
7. **The selection's bar has no overflow button.** A selection that starts with the menu open, by a second finger, takes
   the menu away. While products are deleted and the list shows none, emptied or not read, the bar is Home's own, and
   its overflow button is held until the deletion ends.

## A top app bar over what scrolls

For every page with a bar over a scrolling column or list (`scrolledUnder`, `src/material/top-app-bar.tsx`).

1. **The bar takes `surfaceContainer` once its content scrolls under it**, and `surface` while the content is at its
   top, at once, as Material's small top app bar does.
2. **The platform keeps it, not a program.** Whether the content is scrolled under the bar is its scroll view's, as the
   offset is. A widget keeps it beside the scroll view, mounted and dropped with it.
3. **An activity recreated starts both at the top.** The scroll view is mounted anew at its top, and sends no scroll
   event, while the program keeps running: a fact kept in a program's state stayed "scrolled".
4. **A content that gets shorter scrolls back with an event.** When Home's list gets shorter than the screen, Android
   pulls the scroll back to its top, and the list sends a scroll event at offset 0 (Galaxy S21, 6 December 2026).
5. **A page that changes case keeps the widget in place.** EditProduct's column is the same element while editing,
   saving and gone, so it keeps its scroll, and the bar its color.

## An extended FAB over what scrolls

For Home's FAB (`fabOverScroll`, `extendedFab`, `src/material/fab.tsx`).

1. **The FAB is its icon alone while the content moves down**, and extended when it moves up, or at its top, to leave
   the content the room it covers ("Extended FAB", "Behavior", on m3.material.io, read on 6 December 2026). Material says
   nothing of a content at rest: until a move up, the FAB stays as it is.
2. **A widget beside the scroll view keeps it**, as `scrolledUnder` keeps the bar's color, and for the same reasons. They
   are two widgets, since every page's bar takes its color from the scroll and only Home has a FAB: Home's list calls
   both handlers from its `onScroll`.
3. **Each scroll event decides alone.** The widget waits for no end of a fling, which React Native guesses 75 to 200 ms
   after the list has stopped, and for no end of a drag, which React Native 0.88 does not send when Android cancels one
   (0.89 is said to, react/react-native#59286: not checked here).
4. **The way is the sign of the event's speed**, `velocity.y`, past a least speed of 0.05 dp a millisecond.
   - React Native gives it at each change of the scroll, in dp a millisecond, positive down the list
     (`OnScrollDispatchHelper.kt`, `ScrollEvent.kt`, 0.88.1). The change of the offset between two events is not read:
     it is a distance by event, which the screen's rate and the events' throttle change.
   - The least speed is Android's least fling, 50 dp a second (`ViewConfiguration`). A finger lifted from the list rolls
     it back by a dp or less, at most at 0.037 dp a millisecond (measured on the S21, 6 December 2026): with no least
     speed, a slow drag down would extend the FAB as the finger leaves. A fling goes at 1 to 6. A drag slower than the
     least speed all along leaves the FAB as it is.
   - A scroll view's first change is taken from `Int.MIN_VALUE`, and overflows to a move up. The first move is down from
     the top, where the FAB is extended already, and the next event mends it.
5. **The FAB's width follows by a layout transition of its own.** Reanimated moves a view's frame within its parent, so
   the FAB's slot is as wide as the page, the FAB at its end: its left edge moves, and its right edge stays. The label
   leaves the accessibility tree, and the FAB keeps its `accessibilityLabel`.
6. **A move that changes the way draws again what the widget holds**, the list with it, once. Any other scroll event
   sets the same value, and React draws nothing.

## The selection's color

A row selected, and the bar that turns contextual, take `secondaryContainer`, and lose it, at once and together: the
owner asked for the color on 3 December 2026. A transition of it would play on a recycled cell as another row scrolls in
("Home's rows", decision 3).

1. **The row's container is its frame's background**, under its `Touchable`: Android draws Gesture Handler's ripple as
   the item's background, which a container drawn inside it would cover.
2. **The text and the bar's icons change with it**, to `onSecondaryContainer`: neither `error` nor
   `onSurfaceVariant` reaches 4.5:1 on the selected container in the dark scheme.

## The date entry

Designed with the owner on 3 December 2026, in `src/app/programs/expiration/view.tsx`. Nothing in it fades, and only the
chosen toggle's shape moves: what a key or a tap changes is drawn at once, typing being quick.

- **What the date shows** (the stored date, "No expiration", or the date being typed) changes at once. In a crossfade of
  200 ms the old kind stayed nearly opaque for most of it, and a key's change looked late.
- **The chosen toggle's container** changes at once, with its text's color. If the fill faded, the text, dark at once,
  would vanish for a moment on the dark scheme's surface.
- **The chosen toggle's inner corners move**, from 8dp to 28dp, and back on the one it leaves: in Material's connected
  button group the chosen toggle is round.
  - It is Reanimated's CSS transition on the four corners (`motion.toggleShape`), by the fast spatial spring both ways,
    as Compose's toggle buttons. The overshoot is not seen on the chosen toggle, since past 28dp Android scales the
    corners back to a half circle. The toggle left should dip about 1dp under its 8dp, which was not measured.
  - A toggle is keyed by the digits and its day, so that a key draws every toggle anew, with its corners at once. Keyed
    by its day alone, a day offered both before and after a key played the transition as the digits changed.
  - The corners are numbers, 28dp being half the toggle's 56dp, never `shape.full`: a transition needs two numbers, and
    Android scales every radius down when two on a side overflow it. A font large enough to grow the toggle past 40dp
    leaves its round corners a little short of a half circle.

## Home under the page over it

1. **Home stays mounted under the page over it.** The root's view model always holds Home's. A page that leaves uncovers
   a Home that is there: nothing is mounted, and the page sinks in the frame after the tap. Android's predictive back
   needs the same.
2. **Under a page, Home is there and nothing else.** It listens to nothing, and the root honours none of its requests.
   Its layer takes no touch (`pointerEvents` `none`) and is hidden from a screen reader (`no-hide-descendants`).
3. **A Home that is not shown is not drawn again.** Its view is memoized (the `views` skill, "Views"), and its view
   model is the same object while Home keeps its state. Drawn at every key typed over it, with every row mounted, it
   cost 140 to 160 ms of JavaScript with 200 products, where the key alone takes 5 to 17.
4. **A message that changes nothing keeps the very same state.** As Home is shown again its subscriptions start over,
   and the storage sends the list as it was: Home is not drawn. The clock's first tick is a new time: while a product
   expires, it draws the rows mounted.

## Android's predictive back

Predictive back shows where a back gesture leads while the finger still holds it. Released, it goes there. Taken back
to the edge, nothing has happened. Out of an app, Android draws it: the app's window shrinks over the launcher. Inside
an app, the app draws it: here a widget, `src/material/back-preview.tsx`, whose native views are `BackPreview*` in
`android/app/src/main/java/net/gaudo/fridgy/backbutton/`.

### Decisions

1. **From Android 16, where Android turns it on** (fact 1). On Android 13 to 15 the manifest has to ask for it
   (`android:enableOnBackInvokedCallback`), and the app does not: a press arrives through `onBackPressed`, and nothing is
   previewed (fact 10). No version between `minSdkVersion` and the target is checked. Asking for it on an earlier Android
   is the owner's to add, and was not tried: there React Native registers no callback and `onBackPressed` is no longer
   called, so the app's callback (decision 4) would be the press's only way.
2. **Out of the app, Android's own preview.** Android previews the way out only for a window with no callback of its own
   (fact 3), and has to know before the gesture starts. So holding and releasing the button reach the platform in the call
   that makes the state (`src/infrastructure/back-button`), and it is held only while the root's view model gives the
   message a press sends: the native module's `hold` registers the app's callback, and its `release` takes it away.
3. **React Native's callback is removed, by reflection, until React Native lets it be disabled.** It is always enabled,
   in a private field of `ReactActivity` (fact 2). `MainActivity` finds the field by its type, since R8 renames it, and
   removes the callback from the dispatcher (fact 4). Anything but one field of that type is a defect as the app starts,
   on Android 16 and later, where the target's image sees it at every upgrade of React Native. When a release has the
   proposal of fact 2, the reflection goes. Rejected: an activity of the app's own in place of `ReactActivity`, about 150
   lines that follow each release; `android:enableOnBackInvokedCallback="false"`, which leaves the callback where it is.
4. **The app's callback hears the gesture, and tells the press as on every version.** It is Android's
   `OnBackAnimationCallback`, at the default priority, there while the button is held (fact 5). A release of the gesture
   goes through React Native's `hardwareBackPress`, which the adapter hears. An activity recreated has another window,
   and registers it again (fact 9). The keyboard takes the gesture before the app (fact 8).
5. **The platform drives the preview**: where the gesture stands changes nothing of what `update` does. A widget keeps it:
   native views that draw from the gesture's progress, with no JavaScript run while the finger moves, as Material's own.
   Rejected: the progress in the view model, a message at each frame; a Reanimated shared value, a component with a hook
   over the same native source.
6. **A gesture previews only what its press does.** A page over Home says in its `output` whether a press leaves it
   (`backLeaves`), by the predicate its `external` answers the press by, and the root's view model gives it to the
   page's layer. While it is false (AddProducts' scanner open, a write under way) the gesture shows nothing, and its
   release is a plain press. Home previews nothing: its menu and its selection close at the release. A test of each page
   holds the two together: a press asks to leave exactly while the output says so.
7. **The page shrinks as a surface, over a scrim**: Android's pattern for a surface that detaches (fact 11), and what
   Android draws of the whole app on the way out. Every page over Home previews so. The page's surface is Home's color:
   the scrim tells the two apart.
8. **Released, the page leaves by its own exit, from where it stands.** The surface keeps its scale, its shift and its
   corners, inside the element that plays the exit, as Material's bottom sheet does (`MaterialBottomContainerBackHelper`).
   The scrim fades out over the exit's `short4`.
9. **Taken back, Android brings the preview to rest**, sending the progress down to 0 (fact 6). The widget follows it,
   and animates nothing itself.
10. **A preview is never left standing.** The press of a release may find the page in another state: an answer arrived
    first, and the press is now held. The page stays, its `backLeaves` is false, and a surface told so goes back to rest
    over `short2`, Material's time for a cancelled preview, by the `standard` curve.
11. **"Remove animations" leaves the preview**, which is the finger's, as Android's own (fact 7). The return and the exit
    are instant.
12. **With three buttons, the same, without the shift**: a held back button previews from no edge (fact 7).

### The choreography

The progress Android gives is linear with the finger. It is eased by `cubic-bezier(0.1, 0.1, 0, 1)`, the curve of
Android's own previews (fact 11).

| What        | At rest        | At the gesture's end                                                |
| ----------- | -------------- | ------------------------------------------------------------------- |
| The surface | scale 1        | scale 0.9, about its center                                         |
|             | no shift       | X: 5% of its width less 8dp, away from the edge swiped              |
|             |                | Y: toward the finger's vertical travel, at most 24dp, as Material's |
|             | square corners | corners of 28dp, the shape scale's `extraLarge`                     |
| The scrim   | opacity 0      | the `scrim` role at 32%, Material's scrim                           |

The curve, the scale and the shifts are the pattern's, held in Kotlin as Material holds them. The corners and the scrim
are the app's choice (28dp is the corner of Material's dialogs and sheets), given as props with the durations and the
curves, which are the tokens.

The scrim is the layer of the pages over Home, which never leaves; the surface is around the page, inside the element that
plays its entrance and its exit. Both draw the preview on their canvas, and set no property of the view: React Native sets a
view's transform anew when its layout changes (`BaseViewManager`), and Reanimated plays the exit on the element around.

### Facts

Checked on 4 December 2026, and those the code relies on seen again in the app on 5 December 2026, on the API 37 image,
on the release, with gesture navigation:

```bash
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural
```

What Android decides for a gesture is in the log: `CoreBackPreview` tells the callback of the window, with its priority,
and `ShellBackPreview` the type of the navigation.

```bash
adb shell cmd protolog_configuration logcat enable WM_DEBUG_BACK_PREVIEW WM_SHELL_BACK_PREVIEW
```

A swipe slow enough to capture half way is `adb shell input swipe 2 1000 700 1000 4000`. One taken back is a sequence of
`input motionevent`, `DOWN` at the edge, `MOVE`s out and back, and `UP` at the edge, run in one `adb shell` with a
`sleep 0.04` between the moves: without the pauses it is a fling, and Android goes back.

1. **Android 16 turns predictive back on for an app that targets API 36 or more**, with nothing in its manifest:
   `onBackPressed` is not called and `KEYCODE_BACK` is not dispatched
   ([Android 16's behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)). Android 17's
   say nothing of back.
2. **React Native 0.88.1 registers an `OnBackPressedCallback` that is always enabled**, in `ReactActivity`'s `onCreate`,
   where the device and the target are both API 36 or more. `BackHandler` has neither a way to disable it nor the
   gesture's progress. A proposal registers it disabled and gives it to the activity (the RFC
   [react-native-community/discussions-and-proposals#1036](https://github.com/react-native-community/discussions-and-proposals/pull/1036)
   and the draft [react/react-native#59292](https://github.com/react/react-native/pull/59292)): neither is merged.
3. **With that callback, Android previews nothing**: a swipe on Home is a `TYPE_CALLBACK`, at priority 0, and the window
   does not move. With the system's callback alone (priority -1) it is a `TYPE_RETURN_TO_HOME`.
4. **Without it, Android previews the way out**: with the callback's `remove()` called after `super.onCreate`, a swipe
   shrinks Home over the launcher, and taken back to the edge, the app stays.
5. **A callback of the app's hears the gesture**: an `OnBackAnimationCallback` registered on the activity's
   `onBackInvokedDispatcher` at `PRIORITY_DEFAULT`. It gets `onBackStarted` with the edge and the touch,
   `onBackProgressed` at every frame, linear with the finger, and `onBackInvoked` at the release.
   `reactActivityDelegate.onBackPressed()` there sends the press to React Native's dispatcher.
6. **A gesture taken back comes to rest by itself**: the progress goes on down to 0, a frame at a time for about 170 ms,
   and `onBackCancelled` comes after it.
7. **Three buttons, and "Remove animations".** A held back button gives `onBackStarted` with `EDGE_NONE`, a progress that
   goes to 0.99 in 0.7 s by itself, and `onBackInvoked` at the release. With Android's three scales at 0 the progress
   comes the same, and after a gesture taken back it is 0 at once.
8. **The keyboard takes the gesture first**: a swipe closes it, and the app's callback hears nothing.
9. **A callback is its window's.** A change of the theme, or of the navigation's overlay, gives the activity another
   window. `BackButtonModule` registers the held button's on the activity in front once it is resumed, and takes it away
   when that activity is destroyed.
10. **On Android 15 the app has no predictive back** (Galaxy S21, the release at target 37). React Native registers no
    callback below API 36, and the press comes through `onBackPressed`.
11. **Material's numbers** are `MaterialMainContainerBackHelper`'s, and the curve and the time of a cancelled preview
    `MaterialBackAnimationHelper`'s
    ([material-components-android](https://github.com/material-components/material-components-android/tree/master/lib/java/com/google/android/material/motion),
    `master`). Android's design page gives the same for a surface
    ([Predictive back](https://developer.android.com/design/ui/mobile/guides/patterns/predictive-back)).
12. **A page that leaves by itself during a gesture ends it.** Android calls no callback of the app's at the release, and
    the app stays on Home.

## Measured

What a later choice compares with. The phone is a Galaxy S21 (Android 15, 120 Hz, 450 dpi), the builds releases signed
with the debug key, with 200 products, and the frames `dumpsys gfxinfo`'s, reset before each run. How the JavaScript is
timed, and a trace taken, is in `docs/testing.md`, "Many products".

- **The frames.** On the emulator's OpenGL renderer nothing keeps 60 fps: Android's Settings, flung, has a median frame
  of 18 ms. On Vulkan (the `android-release` skill, "The emulator") the pages open and close at a median of 6 ms (90th
  percentile 14 ms), and the back gesture's preview at 5 ms, 1.55% late. The scanner's opening has one to three frames of
  100 to 400 ms as the emulator's webcam starts; on the phone it loses nothing.
- **A fling.** Four fast flings down from the top, then four up (`adb shell input swipe 540 1900 540 500 100`, and back,
  1.2 s apart), three runs, the app started anew before each. On 4 December 2026, the rows recycled lost 0.4% of the
  frames, the 99th percentile 12 to 18 ms; keyed by their product, 0.4 to 1.7%, at 16 to 20 ms.
- **A fast fling, recycled.** The same with `adb shell input swipe 540 1900 540 300 40`, on 6 December 2026: 0.28 to
  0.47% of the frames late, the 99th percentile 10 to 11 ms (18 ms in one run, the phone
  drawing at 60 Hz), no missed vsync. Recorded meanwhile
  (`adb shell screenrecord --size 540x1200`), every frame read back: a frame without a row is a band of the list with a
  run of empty lines a row tall. None in 3,199 frames; the longest run was half a row.
- **The rows in a list**, on 4 December 2026, in JavaScript: the app's opening took 86 to 116 ms, no frame over 44 ms, where
  every row mounted took 510 to 530 ms, then a frame of 345 to 415; a tick of the clock, which draws the rows mounted, 15
  to 18 ms, for 150 to 195; a draw of Home with no row drawn, 2 to 8 ms; AddProducts leaving, 1 to 6 ms; a key of its
  keypad, 5 to 17 ms.
- **The menu over the rows.** The menu is Home's state, so it draws the rows mounted. On the emulator (API 37, Vulkan),
  on 26 December 2026, the median beside that of a build whose menu drew no row: 5.5 and 3.3 ms as the menu opens, 4.8
  and 2.5 as it closes, 7.7 and 5.6 as About opens over it, with no vsync missed. Not measured on a phone. Should the
  menu or About be seen to open late, the list's view model is to be kept while the list is the same (the guide's "Keep
  the view model of a row while the row is the same"), and so are the rows made of it (`rows`): `memoizedValue`, in git
  at `1f059257`, kept them.
- **The disc on the phone.** The flings of "A fling", on 4 December 2026:

  | The disc                                            | Late       | 99th percentile |
  | --------------------------------------------------- | ---------- | --------------- |
  | the ring in SVG, two texts                          | 0.95–1.72% | 18 to 20 ms     |
  | no ring                                             | 0.43–0.57% | 16 to 17 ms     |
  | the ring a view of the app's own, the date one text | 0.43–0.80% | 16 to 19 ms     |
  | no disc                                             | 0.29–0.57% | 14 to 15 ms     |

  The runs of one build differ by 0.3 points or more. `react-native-svg`'s view draws its content into a bitmap of its
  own, on the CPU, the first time it is drawn (`SvgView.onDraw`, 15.16.0): every ring was one, paid by each row nearing
  the screen. The app's view draws the track and the arc on the canvas, which the GPU draws. The late frames spend their
  time mounting the views of the rows nearing the screen, 0.2 to 0.4 ms each to create: a row costs by its native views.
- **A formatter made once.** Making an `Intl.DateTimeFormat` at each call, 200 calls took 57 to 59 ms of JavaScript, and
  200 calls of one 0.4 to 0.8 ms: `Day.format` keeps one for each set of options.
- **About's list.** Its 142 cards, all mounted in the first frame of a `ScrollView`, made one of 150 to 350 ms on the
  emulator, felt as a tap that waits: so they are a FlashList. React Native's `FlatList`, which mounts new cards in batches,
  lost 4.4 to 5.2% of the frames of the flings on the phone, where FlashList lost 0.9 to 1.4%. With one card a batch it lost 1.0 to
  1.35%, but the owner felt FlashList smoother on gentle gestures (4 December 2026).
- **One fling from the top.** On the emulator the first fling after the app opens stops about 50 rows down, and reaches
  the end once the list has been scrolled to it and back. The cause was not found. On the phone the two stop at the same
  place.

## Not yet seen

- **What TalkBack says over the rows of the list**, and over the FAB while it is its icon: its focus was seen going a row
  at a time, and its log held the FAB's description, "Add products"; its speech was not logged.
- **The feel of the motions at the real speed**, which is the owner's to judge.
- **TalkBack over a page**: that it reaches nothing of Home was read in the accessibility tree, not heard.
- **A snackbar, or the clock's tick, drawn while a back gesture holds the page**: only the fridge was tried.
- **The bar's color on EditProduct** as its column scrolls.
- **The rise of AddProducts' and EditProduct's failure snackbars**: each was seen standing (`docs/testing.md`, "The
  failure snackbars").
- **The frames of the motions on `minSdkVersion`'s image.**
- **The frames of the back gesture on a phone**: the owner's stops at Android 15, which previews nothing.
- **A press that finds the page held** (predictive back, decision 10): the answer would have to arrive between the
  release and the press, which `adb` cannot time.

## Later

Designed before it is drawn: AddProducts' scanner under Android's predictive back. A press closes it, and it leaves as
the dialogs do: it could preview as a page does. Whether the camera's view follows a transform is not known.

## What to check in the emulator

On the reference screens of the `android-release` skill, in both themes, at normal speed and in a build with every
duration token ×10 (a page's taps are then easy to try while it leaves):

- each page entering and leaving, by its button and by Android's back button, and closed while it still enters: it sinks
  from where it is. Home under a page as it rises, and never a frame of the surface alone. A tap on a leaving page, or
  under it, does nothing;
- the menu, opened, and closed by a tap on its item and on the scrim;
- the scanner, its cover fading once it is in place; Home's snackbar over a FAB that does not move, and a second one
  after it;
- Android's back gesture over each page, held half way, taken back and released: the exit starts with no jump. Over the
  fridge while it plays, the preview keeps its place;
- with "Remove animations" on, every motion instant, and every view whole.
