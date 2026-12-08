# Design: motion on React Native

Implemented on 2026-10-30, in `src/app/view.tsx` (the pages) and `src/app/children/home/view.tsx` (the menu), and
seen in the emulator the same day (see "Verified, and not"). Read [`AGENTS.md`](../AGENTS.md), the `views` skill
("Motion") and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing it.

This document tells how the app moves: how a page enters and leaves, how Home's menu opens and closes,
AddProducts' scanner, the snackbars, Home's rows, its top app bar and FAB, the selection's color, the date entry's
toggles, and what Android's back gesture previews. A motion not told here is designed here, or in a doc of its own,
before it is drawn ("Later").

AddProducts and EditProduct are Material's full-screen dialogs: a task opened over the page, closed with "×". About
is a page of its own, with a back arrow: Material's shared axis, on Y. Home is always there, under the page over it:
a page rises over it and sinks back to it. What enters decelerates, over `medium4`; what leaves accelerates, over
`short4`.

## Decisions

1. **The platform drives the pages and the menu.** The program decides by none of them: where a page or the menu
   stands on its way changes nothing of what `update` does. That is the question of "Who drives it" in the `views`
   skill. No state gains a phase. A page that the root stops drawing leaves. A menu that the model closes leaves.
2. **Reanimated's layout animations draw them.** An element takes its entering and exiting animations as props
   (`entering`, `exiting`), which a pure view can give. The exiting animation keeps a removed element on screen
   until it ends. React Native's own `Animated` holds its values
   in mutable objects, and `LayoutAnimation` is a global call. Neither fits a view that is a function of its model.
   Reanimated 4.7.1, with `react-native-worklets` 0.13.1, is the release whose peers include React Native 0.88
   (checked on npm on 2026-10-30). The release builds compile a native module. That needs the emulator pass of
   the `android-release` skill, on `minSdkVersion`'s image too.
3. **The root animates the pages; a page draws itself whole.** The root wraps each page over Home in an
   `Animated.View` that fills the screen and carries the page's entering and exiting animations. Which page plays
   which motion is a matter of which page is shown: "page" is a role that the root's state keeps, so it is in the
   root. A page's view stays unaware of the motion. The wrapper is keyed by the page's name and its instance. Home
   has no motion: it is there under every page ("Home under the page over it").
4. **Pages over Home are drawn in a layer above Home's.** The root draws two layers that fill the screen, Home's
   under the pages'. A leaving element keeps its place in the native tree, under the element drawn in its place,
   whatever its `zIndex`. In its own layer, a page leaving to Home stays above it. The layers are
   `collapsable={false}`: Fabric drops a view that only lays out, and the pages would be Home's siblings.
5. **Home's view animates its menu.** The menu is drawn in an `Animated.View`, with its scale's origin at its top
   right (`transformOrigin`). The scrim has no motion: it is invisible.
6. **Durations, curves and springs are Material's tokens, in `src/styles.ts`.** A view names a token
   (`duration.medium4`, `easing.emphasizedDecelerate`), never a number of milliseconds. The tokens are written in
   `src/libs/material-motion/` (`durations.ts`, `easing.ts`, `springs.ts`), with no React Native, so that a program's timer
   that waits for a motion to end (the fridge's phases) names the same tokens. Their values are
   Compose Material 3's (`MotionTokens`, `StandardMotionTokens`, `ExpressiveMotionTokens` in androidx), read on
   3 December 2026, the whole scale of each. `src/styles.ts` makes them Reanimated's: an easing for an animation
   (`easing`), and one for a CSS transition.

   **The motion scheme is Material 3 Expressive's**, as the palette's spec (2025) is: its spatial springs, for what
   moves or changes shape, overshoot a little (`fastSpatial`: damping 0.6, stiffness 800, about 9.5%). A CSS
   transition has no spring: `curveOf` turns one into a duration and a curve of evenly spaced positions, which
   Reanimated draws as a `linear()` easing. It is the spring released from rest, cut where it settles within 1% of
   its end, as Compose's own threshold, with two positions per frame at 60fps, so that the overshoot keeps its peak.
   Expressive's `fastSpatial` lasts 285 ms so.

## The choreographies

| What                     | Enters                                                                  | Leaves                                                      |
| ------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| AddProducts, EditProduct | from `translateY` the window's height, `medium4`, emphasized decelerate | to the window's height, `short4`, emphasized accelerate     |
| About                    | from opacity 0 and `translateY` 30dp, `medium4`, emphasized decelerate  | to opacity 0 and 30dp, `short4`, emphasized accelerate      |
| Home's menu              | from opacity 0 and scale 0.8, `medium4`, emphasized decelerate          | to opacity 0 and scale 0.8, `short4`, emphasized accelerate |

Every motion moves `transform` and `opacity` only, which Android composes without laying the page out again. The
dialogs are two worklets of the app, on `translateY`, by the window's height that Reanimated gives when the movement
starts. Reanimated's `SlideInDown` and `SlideOutDown` move the view in the layout instead (`originY`), and laid the
page out on every frame. About rises with `FadeInUp`, from the initial values it is given, and sinks with
`FadeOutDown`, by Reanimated's 25dp: a `Keyframe` would give 30dp, for a difference no one sees. `FadeOut` takes a
delay. The menu is a `Keyframe`, for the scale from 0.8.

Home has no motion: the page's own leaving uncovers it.

## Reduced motion

Decided with the owner on 2026-10-30: **instant, as Android's own transitions are.** Android's "Remove animations"
sets the animator's duration scale to 0. Reanimated's `ReduceMotion.System`, its default, then skips to the end.
Nothing is in the model. Fades in their place would need the setting as a source of the platform, observed by the root, and a tag in every model that
animates, for a look the platform already decides.

## AddProducts' scanner, and the snackbars

Designed on 2026-10-30, after the pages and the menu, with the same decisions: the platform drives them, as
Reanimated's layout animations on `transform` and `opacity`, with Material's tokens, instant under "Remove
animations". Implemented in `src/app/children/add-products/view.tsx`; the snackbars in `src/material/snackbar.tsx`,
which AddProducts, EditProduct and Home (drawn by `Products`) place, each from the model of its page's child
`Snackbar` (`src/app/programs/snackbar/`).

### Decisions

1. **AddProducts is one screen** (`add-products.md`), drawn the same in every phase: nothing plays between them. The
   scanner is a `collapsable={false}` layer over it, as the root's pages are, so that it leaves over the page. The
   page stays under the scanner, its controls as they were and hidden from a screen reader. Over the window, the
   fridge's layer (`product-flight.md`), and over everything, the snackbar's frame.
2. **The scanner moves as the full-screen dialogs do.** Its two worklets are the pages' (`motion.fullScreenDialog`, now
   in `src/styles.ts`, a look of Material's that the root and AddProducts both draw). The camera's area holds a cover
   of the surface's color, over the camera and under the viewfinder's frame. It fades out on entering, after
   `medium4`, over `short4`, on the standard curve, and stays at opacity 0. It takes no touch.
3. **The snackbar's motion is Material's, in `src/material/snackbar.tsx`**, which draws the snackbar of the three pages
   that show one: an entering animation for each `entrance`, and one exiting. The snackbar is keyed by its `id`, never
   used again, so the next one enters as the last one leaves, even when it tells the same.
4. **A snackbar's ghost keeps its place.** A leaving element keeps its last frame in its parent. In a column above
   the FAB that it sized, Home's snackbar would shrink the column as it left, and its ghost would drop onto the FAB.
   So Home draws it at the bottom of a layer that ends 16dp above the FAB, whose size never changes.
   AddProducts' and EditProduct's stand at an absolute place in their frame already.
5. **What a page draws is not played again by the page's own entrance or exit.** The root wraps Home and each page
   in Reanimated's `LayoutAnimationConfig`, with `skipEntering` and `skipExiting`. By default, a subtree mounted
   plays the entering animations of the elements in it, and one removed their exiting animations: a page's snackbar
   would fade out on its own as the page sinks. Home is
   mounted once, and its snackbar stands still under a page that opens and leaves.

### The choreographies

| What                     | Enters                                                             | Leaves                                                           |
| ------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| The scanner              | as the dialogs                                                     | as the dialogs                                                   |
| The scanner's cover      | opacity from 1 to 0, after `medium4`, over `short4`, standard      | (leaves with the scanner)                                        |
| A snackbar               | from opacity 0 and `translateY` 8dp, `short3`, standard decelerate | to opacity 0 and `translateY` 8dp, `short2`, standard accelerate |
| A snackbar after another | the same, after a delay of `short2`                                | the same                                                         |

The snackbar leaves by a `Keyframe`, for its 8dp: `FadeOutDown`'s 25dp would be
three times what it rises. The cover is a `Keyframe` too, for its delay before it fades.

Its tokens, Material's:

| Token                | Value                        |
| -------------------- | ---------------------------- |
| `short2`             | 100 ms                       |
| `short3`             | 150 ms                       |
| `standard`           | `cubic-bezier(0.2, 0, 0, 1)` |
| `standardDecelerate` | `cubic-bezier(0, 0, 0, 1)`   |
| `standardAccelerate` | `cubic-bezier(0.3, 0, 1, 1)` |

## Home's rows

Drawn in a list on 4 December 2026, and recycled with no motion on 6 December 2026. The rows and the empty state are
in `src/app/children/home/children/products/view.tsx`; the list, in `src/app/children/home/view.tsx`.

### Decisions

1. **The rows have no motion.** A product deleted leaves the list's data at once, and one added, or put back by
   "Undo", is in it at once: the rows under it take their new place in the same frame. Products' state holds the
   items alone. The owner decided on 6 December 2026, before a release, that Home's list scrolls as Android scrolls
   it, and gave up the rows opening and closing their place: a row's entering animation needed the row keyed by
   its product (decision 3).
2. **The list is a FlashList, which Home's view draws.** It mounts the rows within 250dp of the screen: 17 of 200
   on the phone. So the app's opening and a draw of Home cost the same at any count. The scroll is Android's, and
   Home's program knows nothing of it: the list sends no scroll or layout event to the program.
   Products gives its rows as the list's data (`rows`): the products and the groups' headers, the key and the kind
   of each (FlashList recycles a cell for a row of its kind, and estimates their heights apart), and the function
   that draws one. They are the same object while Products' model is the same one (`memoizedValue`, in
   `#libs/tea-react/tea-react.ts`). FlashList draws a cell again only for a new item or a new function, so a draw of
   Home that changes nothing of Products draws no row.
   Its scroll view is Gesture Handler's (`renderScrollComponent`), so that a drag it takes cancels the row's tap.
   Android's own scroll view takes a touch that lands while its edge still stretches, and tells no parent: React
   Native's, under a row's `Touchable`, let a fling started at the list's end press the row it began on. Seen on a
   Galaxy S21 on 6 December 2026, and gone with Gesture Handler's (`ScrollView.java` of Android 15, read that day).
   A drag cancels only a press under one of its own fingers: Gesture Handler cancels a handler only for another
   that shares a pointer with it (`GestureHandlerOrchestrator.kt`, 3.5.1). So a second finger's tap on a row, while
   another drags the list, opens the row, where Android's scroll view gives that finger to the scroll. Seen on a
   Galaxy S21 on 6 December 2026, with two fingers injected, six times in six. The owner gave it up that day: a row
   kept from its presses while a finger held the list needed the program to hear the scroll view's gesture.
   A finger on a coasting list is the scroll view's at once: Android's `ScrollView` takes a touch while its
   scroller runs, and Gesture Handler's scroll gesture activates and cancels the row's press under that finger
   (`tryIntercept` in `NativeViewGestureHandler.kt`, 3.5.1). Seen on the S21 and on the emulator (API 37),
   6 December 2026: a tap on a coasting list stopped it and opened no row, every time. The scroll view takes a touch
   until its scroller has finished, a little after the last scroll event: on About's list, measured on the S21
   that day from the list's last scroll event to a tap injected after a fling, up to 29 ms after it, and none from
   37 ms.
3. **A cell's views go to the row that enters it.** A row's frame is a plain view with no key. FlashList gives a
   cell that leaves its window to the row that enters it, under the cell's own React key, and React updates the
   cell's views in place: a fling mounts no view once the cells are made. A row keyed by its product's id was
   mounted anew in each cell given to it, eight native views with a ring ("The disc on the phone", below), in the
   frames of the fling, and FlashList mounts only 250dp ahead, 40 ms of a fling at 6dp a millisecond. A fast fling
   on the phone then left the list without rows for about half a second (the owner's report, 6 December 2026).
   Nothing of a row is kept by its views: the selection's color is drawn at once ("The selection's color"), and
   Gesture Handler's button keeps no press through a scroll, which cancels it (decision 2). `drawDistance` is
   FlashList's own: no recording of a fling found a row missing ("A fast fling, recycled", below).
4. **FlashList does not move the scroll.** Its `maintainVisibleContentPosition` is on by default: it shifts the
   scroll when a row above the screen changes, with no word to the program. It is `disabled`. Nothing but a finger
   moves the scroll.
5. **The list and the empty state are layers.** The empty state is a layer under the list, at the top of the list's
   frame, `collapsable={false}` as the root's pages are: FlashList's content is its own to lay out. The list is
   mounted in every state, with no rows when there is none. The last rows deleted uncover the empty state, and rows
   put back cover it, at once.
6. **The list is as wide as the screen, and a row at most 480dp, centered.** A drag scrolls it from either edge.
7. **The list has no header.** The page's title is the bar's, above the list ("Home's top app bar and its FAB").
8. **A recreated activity draws the list at its top**: Home is mounted anew.
9. **A screen reader reads the rows in order.** FlashList keeps its cells in the order it made them, not the
   rows'. The accessibility tree lists them from the top of the screen down, each with its name and its long
   click, and TalkBack goes through them one by one, scrolling the list past the rows mounted.
10. **A group's header is a row.** The list is in groups (`docs/freshness.md`, "The order"), and a group's header is
    an item of the list's data, of a kind of its own (`getItemType`), so that FlashList recycles a header's cell
    for a header. It comes with its group's first row and goes with its last. The groups depend on the clock,
    which changes them at midnight only: a row that changes group then moves, as an edited row does
    (`docs/edit-product.md`).
11. **The tests see every row.** The preload's `FlashList` (`libs/testing/preload.test_support.ts`), which About's
    tests use too, is a scroll view of its header and every item: `messagesSentBy` calls what each row holds,
    mounted on a phone or not.

## Home's rows opening and closing their place

Designed on 8 December 2026, and not yet drawn: `ROADMAP.md` holds the steps that draw it. Until then Home's rows
have no motion, as "Home's rows" tells. The owner asked on 6 December 2026 for what the rows did until that day: a
deleted row closes its place and the rows under it move up; a row put back by "Undo", or added from AddProducts,
opens its place; a group's header does as its rows; the last rows fade over the empty state; the selection's color
fades in and out. The rows stay recycled ("Home's rows", decision 3): no row is keyed by its product.

What was seen of it is a scratch build's, on the emulator ("Verified, and not"). Nothing of it was seen on a phone.

### Decisions

1. **A cell keeps its row while the row is in the list's window.** FlashList gives each cell a React key of its
   own, and remembers which row holds it by the row's key (`keyExtractor`): a draw gives a row the cell it had,
   before any other row is served (`RenderStackManager.ts`, 2.3.3, read on 8 December 2026). A cell goes to another
   row only when its row leaves the window, 250dp off the screen, or the list's data. So a motion on a cell's views
   is its row's own for as long as the row is there. The one moment to guard is the draw that gives the cell
   another row.
2. **The program keeps a row that arrives or leaves as a phase, and the platform plays it.** That is the question
   of "Who drives it" in the `views` skill. Products' state keeps the rows a change of the storage brought in, and
   the rows it took out, each where it was shown. A timer ends both after `long2`, 500 ms: longer than the opening
   (`medium4`) and the closing (`short4`). The model gives each row its presence (`Arriving`, `Listed`, `Leaving`),
   and the list whether its rows settle (`Opening`, `Closing`, `Still`; the shorter motion, closing, wins when rows
   arrive and leave at once). The phase is the program's because only the program has the row. A deleted row is no
   longer in the storage's list, and FlashList gives the cell of a row that left the data to another row in the
   same draw: the platform alone has nothing left to play the row on. The phase also decides: a row leaving takes
   no tap and is not selected. Where a row stands on its way is the platform's, and no state holds it. A list shown
   for the first time appears whole. A product added on a page arrives once Home is shown again: Home listens to
   nothing under a page. The state and its tests are those of the parent of `dade32ee`.
3. **Reanimated's layout animations draw it, as they draw the pages.** A row's frame is an `Animated.View` that
   clips its item. An arriving row's frame takes an entering animation, from a height of 0 to the height it is laid
   out at: a height to `auto` is not a value that Reanimated's CSS can interpolate. A leaving row stays in the
   list's data, drawn closed, at a height and an opacity of 0, and a layout transition plays the change. FlashList
   measures every cell after each draw (the layout effect of `RecyclerView.tsx`), so it is told nothing: in the
   draw that closes or opens a row it lays the rows under at their new place, and each of them takes a layout
   transition while the rows settle, and moves there from where it was. These animations move a view's frame on
   the UI thread, and lay nothing out. A height animated in the layout would reach FlashList, which places its
   cells from JavaScript, a frame or more late, and the rows under would trail it.
   It rests on Fabric flattening FlashList's cell, a plain view that only lays out: the row's frame is then a
   direct child of the list's content, and a cell's new `top` is the frame's own move.
4. **A widget keeps, for each cell, the row its views last drew.** A widget of `src/material/` draws the row's
   frame: a component, which a `view.tsx` holds none of. It keeps what Android's `RecyclerView` keeps in a view
   holder: the row the cell's views drew last, and whether a motion may be on them. Nothing of the app's state is
   in it, and the program's tests see none of it. At each draw:
   - the same row as at the last draw keeps its views, which take the motion the model names;
   - another row takes the views as they are, drawn at once: no layout transition and no fade is given in that
     draw;
   - but another row takes new views when the old ones may carry a motion, or when it arrives as the rows begin to
     settle. The frame then gets a new key, a count of the cell's, never the product's, and React makes its views.

   Views may carry a motion when they drew a row that arrived or left, or a row that was in the cell since before
   the rows began to settle. Only such a row takes the list's layout transition. A row that a scroll brings into
   the window while the rows settle is drawn in its place at once, open if it is arriving, and its cell is
   recycled as at rest. So a fling makes views only for the cells that were moving when it began: once each, the
   cells of the window at most, about 20.

   Leaving the transition out of the draw is not enough for views that move. Reanimated gives a view whose layout
   transition runs that same transition for its next change of frame, with the `layout` prop gone too
   (`getRetargetLayoutAnimationConfig`, `LayoutAnimationsProxyCommon.cpp`, 4.7.1, read on 8 December 2026). A cell
   given another row in the middle of its transition flew to that row's place, and a fling left the list empty,
   with rows crossing it ("Verified, and not"). And an entering animation plays only on a new element.

   FlashList's own hooks for a cell are not needed. `useRecyclingState` is a ref reset when its dependencies
   change, with a state that asks the list to lay out again (`useRecyclingState.ts`, `useLayoutState.ts`). The
   widget compares the row with the last one as it draws, and asks for no layout.
   `prepareForLayoutAnimationRender` is for React Native's `LayoutAnimation`.
5. **The cell's `top` is not moved by a CSS transition.** It would need no new views: a transition left out of a
   draw moves nothing. Tried, with the cell an `Animated.View` (`CellRendererComponent`) and a transition of `top`
   while the rows settle, and dropped. After the rows had settled, the row under the one deleted stayed covered by
   the next one until something drew the list again: FlashList places its cells in two draws, the second with the
   heights it measured, and the second did not reach the views. And views dropped as decision 4 says faded inside
   their cell, over the row that entered it.
6. **FlashList still does not move the scroll** ("Home's rows", decision 4). A row deleted above the screen makes
   the rows on screen rise from where they are.
7. **A group's header moves as a row.** It arrives while every row of its group arrives, leaves while every one
   leaves, and stays otherwise, drawn by the same widget with the same motions. Its cell goes to headers alone. A
   row leaving stays in its group, after the row it followed there, or first when that row was in another.
8. **The last rows fade over the empty state, and rows put back cover it.** When the last rows are deleted the
   list has no rows at once: none is kept leaving. FlashList drops every cell, and each row's frame has an exiting
   animation, a fade: the rows fade together over the empty state, as they were, a selected one in the selection's
   color. Rows put back over the empty state all arrive, and open their place while the empty state's own exiting
   fade plays under them. A row leaving has no exiting animation: it is closed already. The views that decision 4
   drops fade too, where they were: off the screen, since their row has left the window. That rests on the
   flattened cell too (decisions 3 and 5).
9. **The selection's color fades, and never on a cell given another row.** A row selected, and the bar that turns
   contextual, take `secondaryContainer` and lose it by a fade, together. `PlatformColor` is not a value that can
   be mixed, so the color is a layer over the row's surface, and over the bar's, at an opacity of 1 while selected
   and 0 otherwise, with Reanimated's CSS transition on the opacity. A transition starts from the opacity drawn: a
   row deselected in the middle of its fade turns back from where it is. The row's layer lies under its
   `Touchable`, whose ripple Android draws as the item's background. The widget of decision 4 draws the row's
   layer: in the draw that gives the cell another row, the layer's style holds the opacity alone, and the color is
   there at once. The text, the avatar's check and the bar's icons change at once: the error's and
   `onSurfaceVariant`'s supporting text read below 4.5:1 on the fading container in the dark scheme, for the
   `short3` of the fade, on a row deselected.
10. **A screen reader is told nothing of the motion.** A row leaving is hidden from it at once: it is gone, and its
    closed frame must take no focus. A row arriving is in the tree at once, with its name and its actions. The
    snackbar tells of the deletion, in its live region.
11. **Reduced motion is instant**, as every motion of the app ("Reduced motion"). The program's phase lasts its
    500 ms all the same, with the row leaving drawn closed.
12. **What neither arrives nor leaves has no motion.** An edited row that changes place, and a row that changes
    group at midnight, jump.

### The choreographies

| What                                    | Enters                                                        | Leaves                                                     |
| --------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| A row, a group's header                 | from height 0 and opacity 0, `medium4`, emphasized decelerate | to height 0 and opacity 0, `short4`, emphasized accelerate |
| The rows under it                       | move down, `medium4`, emphasized decelerate                   | move up, `short4`, emphasized accelerate                   |
| The last rows, the empty state          | no motion                                                     | opacity to 0, `short4`, emphasized accelerate              |
| The selection's layer, on a row and bar | opacity from 0 to 1, `short4`, standard decelerate            | opacity from 1 to 0, `short3`, standard accelerate         |

### What a fling shows after a change

While JavaScript draws, Android goes on scrolling, and FlashList mounts only 250dp ahead: a fling that meets a
draw of every mounted row can outrun the rows. Today's rows show it only in a fling begun as the deletion lands.
The design adds to that draw (every row told that the rows settle, the transitions started) and makes the views of
decision 4: on the emulator a fling begun 150 ms after the tap that deletes still showed a band of the list empty,
for 4 or 5 frames, and one begun 300 ms after showed none ("Verified, and not"). A hand takes about that long from
the bar's button to the list. What a phone shows is not known, and the first step of `ROADMAP.md` measures it
before anything is drawn.

## Home's top app bar and its FAB

Drawn on 6 December 2026, in `src/app/children/home/view.tsx`. The owner decided that day that Home's list scrolls
as Android scrolls it, and that Home's program knows nothing of the scroll: its own state is whether its menu is
open.

### Decisions

1. **The bar is Material's small one, pinned.** `topAppBar`, with `topAppBarTitles`: "Fridgy" and the count under
   it, always drawn, 64dp, or as tall as its text at a larger font. The list scrolls under it.
2. **It takes its color from the scroll, as every page's bar does.** It is on `color.surface` while the list is at
   its top, and on `surfaceContainer` once the list scrolls under it ("A top app bar over what scrolls", below).
   The program hears nothing of it.
3. **The selection's bar is the same bar**, on `secondaryContainer`, its title "2 selected", whatever the scroll.
   Its color changes with the rows', at once ("The selection's color", below).
4. **One title for a screen reader.** The bar's title is the page's header: `topAppBarTitles` gives it the
   header's role. The count follows it.
5. **The FAB is its icon alone while the list moves down**, and extended when it moves up or is at its top
   ("An extended FAB over what scrolls", below). The program hears nothing of it.
6. **The FAB fades away while a selection stands**, and fades back once it is cleared or deleted. Asked for by the
   owner on 8 December 2026: the selection's actions are the bar's, and adding is not one of them. Its model is
   `Hidden` then, and `update` rejects a tap sent from a frame drawn before. The FAB keeps whether it is extended,
   which its scroll view holds. The bar's menu is hidden too: the selection's bar has no overflow button. A menu
   already open when a selection starts stays until closed, its item disabled.

| What    | Enters                                        | Leaves                                      |
| ------- | --------------------------------------------- | ------------------------------------------- |
| The FAB | opacity from 0, `short4`, standard decelerate | opacity to 0, `short3`, standard accelerate |

Nothing of the bar moves but the menu (the table at the top).

## A top app bar over what scrolls

Drawn on 6 December 2026, in `src/material/top-app-bar.tsx` (`scrolledUnder`), for every page with a bar over a
scrolling column or list: Home, About, AddProducts and EditProduct.

1. **The bar takes `surfaceContainer` once its content scrolls under it**, and `surface` while the content is at
   its top, as Material's small top app bar does. The color changes at once.
2. **The platform keeps it, not a program.** Whether the content is scrolled under the bar is its scroll view's,
   as the offset is (`AGENTS.md`: what the platform keeps is no state of the app). A widget of `src/material/`
   keeps it, beside the scroll view: it draws the bar on the color it gives, and the content with the handler of
   its scroll view's `onScroll`. It is mounted and dropped with the scroll view.
3. **An activity recreated starts both at the top.** A change of the theme recreates the activity: the scroll view
   is mounted anew at its top, and sends no scroll event, while the program keeps running. A fact kept in a
   program's state stayed "scrolled", and the bar kept its color over a list at its top. The widget is mounted
   anew with the scroll view, at the top.
4. **A content that gets shorter scrolls back with an event.** When Home's list gets shorter than the screen,
   Android pulls the scroll back to its top and the list sends a scroll event at offset 0, with the new content's
   height (seen on 6 December 2026, "The bar over what scrolls", below).
5. **A page that changes case keeps the widget in place.** EditProduct's column is the same element while editing,
   saving and gone: the column keeps its scroll, and the bar its color.

## An extended FAB over what scrolls

Drawn on 6 December 2026, in `src/material/fab.tsx` (`fabOverScroll`, `extendedFab`), for Home's FAB.

1. **The FAB is its icon alone while the content moves down**, and extended when it moves up, or at its top.
   Material lets an extended FAB shrink to its icon when the content scrolls down, and extend again when it scrolls
   up ("Extended FAB", "Behavior", read on m3.material.io on 6 December 2026), to leave the content the room it
   covers. It says nothing of a content at rest: until a move up, the FAB stays as it is.
2. **A widget beside the scroll view keeps it**, as `scrolledUnder` keeps the bar's color ("A top app bar over
   what scrolls"), and for the same reasons. It is mounted and dropped with the scroll view: an activity recreated
   starts it extended, at the top. A list that gets shorter than the screen sends a scroll event at offset 0, which
   extends it. They are two widgets, since every page's bar takes its color from the scroll and only Home has a
   FAB: Home's list calls both handlers from its `onScroll`.
3. **Each scroll event decides alone.** The widget waits for no end of a fling, which React Native guesses 75 to
   200 ms after the list has stopped, and for no end of a drag, which React Native 0.88 does not send when Android
   cancels one (0.89 is said to send it, react/react-native#59286: not checked here). A drag cancelled leaves the
   FAB as it is, as Material's.
4. **The way is the sign of the event's speed**, `velocity.y`, past a least speed of 0.05 dp a millisecond. React
   Native makes it at each change of the scroll: the change of the offset over the time since the last change, in
   dp a millisecond, positive down the list (`OnScrollDispatchHelper.kt` and `ScrollEvent.kt`, React Native 0.88.1,
   read on 6 December 2026). FlashList hands the event on as it is. The change of the offset between two events is
   not read: it is a distance by event, which the screen's rate and the events' throttle change, where the least
   speed is a speed, and measured as one; and the widget would keep the last offset beside its fact. The speed has
   one fault: a scroll view's first change is taken from `Int.MIN_VALUE`, and overflows to a move up. A scroll
   view's first move is down from its top, where the FAB is extended already, and the next event mends it.
   The least speed is Android's least fling, 50 dp a second (`ViewConfiguration`). It was measured on the S21 on
   6 December 2026, with the owner's finger: a finger lifted from the list rolled it back by a dp or less, in one to
   three events of the other sign, at most 0.037 dp a millisecond. With no least speed, a slow drag down would
   extend the FAB as the finger leaves. A fling goes at 1 to 6. A drag slower than the least speed all along (one,
   at about 0.02) leaves the FAB as it is.
5. **The FAB's width follows by a layout transition of its own.** The label leaves with a fade, and the FAB's
   width follows it. Reanimated moves a view's frame within its parent, so the FAB's slot is as wide as the page,
   the FAB at its end: the slot keeps its size, the FAB's left edge moves, and its right edge stays. The label
   leaves the accessibility tree with it, and the FAB keeps its `accessibilityLabel`.
6. **A move that changes the way draws again what the widget holds**, the list with it, once. Any other scroll
   event sets the same value, and React draws nothing.

| What            | Enters                                                        | Leaves                                      |
| --------------- | ------------------------------------------------------------- | ------------------------------------------- |
| The FAB's label | opacity from 0, `short4`, standard decelerate, after `short2` | opacity to 0, `short2`, standard accelerate |
| The FAB's width | grows, `medium4`, emphasized decelerate                       | shrinks, `short4`, emphasized accelerate    |

## The selection's color

Asked for by the owner on 3 December 2026, in Home's view and Products' view.

A row selected, and the bar that turns contextual, take `secondaryContainer`, and lose it when deselected, at once,
on the row and on the bar together. A row's views are recycled ("Home's rows", decision 3): a transition of the
row's color would play on a cell given to another row as it scrolls in, from the color of the row it held.

1. **The row's container is its frame's background**, under its `Touchable`: Android draws Gesture Handler's ripple
   as the item's background, which a container drawn inside it would cover.
2. **The text, the avatar's check and the bar's icons change with it.** On the selected container they take
   `onSecondaryContainer`: neither `error` nor `onSurfaceVariant` reaches 4.5:1 on it in the dark scheme.

## The date entry

Designed with the owner on 3 December 2026. Implemented in `src/app/programs/expiration/view.tsx`.

Nothing in the date entry fades, and only the chosen toggle's shape moves: what a key or a tap changes is drawn
at once, typing being quick.

- **The kind of what the date shows** (the stored date spelled out, "No expiration", or the date being typed)
  changes at once. A crossfade of 200 ms was tried: the old kind, leaving on a standard accelerate curve, stayed
  nearly opaque for most of it, and a key's change looked late.
- **The chosen toggle's container** changes at once. It is filled with `primary`, and its text takes the colors drawn
  on it (`date-entry.md`). A fade would change the text at once and the fill later: the dark text of the chosen
  toggle would vanish for a moment on the dark scheme's surface.
- **The chosen toggle's shape is the one thing that moves** (asked by the owner on 3 December 2026). In Material's
  connected button group the chosen toggle is round, the others keep 8dp inner corners; drawn at once, a round
  toggle beside a square-cornered one looked odd. Its inner corners grow from 8dp to 28dp as it is chosen, and the
  one it leaves shrinks back, together, while the fill and the text change at once, as above.
  - **The platform drives it**, with Reanimated's CSS transition on the four corners (`motion.toggleShape`). Start,
    end and duration are known at the tap. A key draws every toggle anew, with its corners at once: a toggle is keyed
    by the digits and its day. Keyed by its day alone, a day offered both before and after a key (`1` then `12` in
    `MDY`: today goes from second to first, and is chosen) played the transition as the digits changed.
  - **The fast spatial spring**, both ways, as Compose's toggle buttons: 285 ms, the corners passing their end by
    about 9.5% before they settle (decision 6). On the chosen toggle the overshoot is not seen: past 28dp, the two
    corners on a side are longer than the toggle, and Android scales them back to a half circle (measured frame by
    frame on 3 December 2026: the corner reaches its end in about 5 frames, and does not pass it). The toggle left
    should dip about 1dp under its 8dp before it settles, which was not measured.
  - **The corners are numbers, never `shape.full`**: 28dp, half the toggle's 56dp. A transition needs two numbers,
    and Android scales every radius down when two on a side overflow it. A font large enough to grow the toggle
    past 40dp leaves its round corners a little short of a half circle.

## Home under the page over it

Designed and drawn on 4 December 2026, in `src/app/program.ts` and `src/app/view.tsx`.

### Decisions

1. **Home stays mounted under the page over it.** The root's model holds Home's always, and the page over it when
   there is one. The root draws Home's layer always, and the page in the layer above. A page that leaves uncovers a
   Home that is there: nothing is mounted, and the page sinks in the frame after the tap. Home neither enters nor
   leaves. Android's predictive back, which shows the page under during the gesture, needs the same.
2. **Under a page, Home is there and nothing else.** It listens to nothing, and the root honours none of its
   requests. Its layer takes no touch (`pointerEvents` `none`) and is hidden from a screen reader
   (`no-hide-descendants`), as AddProducts' page is under its scanner.
3. **A Home that is not shown is not drawn again.** The bridge calls the root's view at every state, and each view
   its children's. Home's view is memoized (the `views` skill, "Views"): React draws it again only when Home's
   model is a new one, and the model is the same object while Home keeps its state. Drawn under a page at every
   key typed over it, Home with every row mounted cost 140 to 160 ms of JavaScript with 200 products, where the key
   alone takes 5 to 17.
4. **A message that changes nothing keeps the very same state.** As Home is shown again, its subscriptions start
   over: the storage sends the list, and the system the delay of a long press, as they were. Neither changes
   Products' state, and Home is not drawn. The clock's first tick is a new time: while a product expires, it draws
   the rows mounted ("The rows in a list", below).
5. **Home costs by the rows near the screen, not by the products.** The list mounts and draws only those ("Home's
   rows", decision 5). With every row mounted, the app's opening and a draw of Home grew with the products ("The
   app's opening", "A draw of Home", below). The product's disc is half of what a row costs, and is cut on its own.

## Android's predictive back

Designed on 4 December 2026, and drawn on 5 December 2026: the way out of the app by Android (decisions 2 to 4), and
a page's preview by the widget of `src/material/back-preview.tsx`, whose native views are `BackPreview*` in
`android/app/src/main/java/net/gaudo/fridgy/backbutton/`.

Predictive back shows where a back gesture leads while the finger still holds it. Released, it goes there. Taken
back to the edge, nothing has happened. Out of an app, Android draws it: the app's window shrinks over the launcher.
Inside an app, the app draws it.

### Decisions

1. **From Android 16, where Android turns it on.** An app that targets API 36 or more has predictive back on
   Android 16 and later with nothing in its manifest, and its activity's `onBackPressed` is not called there
   (fact 1). On Android 13 to 15 the manifest has to ask for it (`android:enableOnBackInvokedCallback`), and the
   app does not: a press arrives as it always did, and nothing is previewed (fact 10). The app is checked on the
   target's image and on `minSdkVersion`'s (the `android-release` skill): the first has the gesture, the second has
   not, and no version between them is checked. Asking for it on an earlier Android is the owner's to add, and
   was not tried: there React Native registers no callback and `onBackPressed` is no longer called, so the app's
   callback (decision 4) would be the press's only way.
2. **Out of the app, Android's own preview.** The button is the app's only while the root's model gives the
   message a press sends: while no program takes the press, the platform leaves the app. Android has to know it
   before the gesture starts, and not at the press: it previews the way out only for a window with no callback of
   its own (fact 3). So holding and releasing the button reach the platform, in the call that makes the state
   (`src/infrastructure/back-button`). The native module's `hold` registers the app's callback, and its `release`
   takes it away. React Native's own callback, always there, is removed
   (decision 3).
3. **React Native's callback is removed, by reflection, until React Native lets it be disabled.** From Android 16
   `ReactActivity` registers a callback that is always enabled, kept in a private field (fact 2). `MainActivity`
   finds it as it is created, among `ReactActivity`'s fields, by its type, and removes it from the dispatcher
   (fact 4). R8 renames the field: a name is not looked for. Anything but one field of that type is a defect as the
   app starts, on Android 16 and later, where the target's image sees it at every upgrade of React Native. A
   proposal to React Native registers the callback disabled and gives it to the activity (fact 2): when a release
   has it, the reflection goes. Rejected: an activity of the app's own in place of `ReactActivity`, about 150 lines
   that follow each release; `android:enableOnBackInvokedCallback="false"`, which leaves React Native's callback
   where it is.
4. **The app's callback hears the gesture, and tells the press as today.** It is Android's
   `OnBackAnimationCallback`, on the activity's `OnBackInvokedDispatcher`, at the default priority, there while the
   button is held (fact 5). A release of the gesture is a press: it goes through React Native's
   `hardwareBackPress`, which the adapter hears on every version. Below Android 16 nothing is registered, and the
   press arrives through `onBackPressed`. The held state outlives an activity: one recreated has another window,
   and registers its callback again (fact 9). The keyboard takes the gesture before the app, by itself (fact 8).
5. **The platform drives the preview.** Where the gesture stands changes nothing of what `update` does. The
   program hears of a press when the gesture is released, and of nothing when it is taken back. So the preview is
   no state ("Who drives it", the `views` skill). A widget of `src/material/` keeps it, as a field keeps its focus:
   native views that draw from the gesture's progress, with no JavaScript run while the finger moves. Material's
   own components do the same (`MaterialBackOrchestrator`). Rejected: the progress in the model, a message at each
   frame, which the program would decide by none of and draw at each; a Reanimated shared value fed by the gesture,
   a component with a hook and the same native source, for what the native view draws alone.
6. **A gesture previews only what its press does.** A press leaves the app, leaves the page over Home, closes
   something in the page shown, or is held. The first is Android's to preview (decision 2). The second is the
   app's: a page over Home says in its `output` whether a press leaves it (`backLeaves`), by the predicate its
   `external` answers the press by, and the root's model gives it to the page's layer. While it is false
   (AddProducts' scanner open, a write under way) the gesture shows nothing, and its release is the press of today.
   Home previews nothing: its menu and its selection close at the release. A test of each page holds the two
   together: a press asks to leave exactly while the output says so.
7. **The page shrinks as a surface, over a scrim.** It is Android's pattern for a surface that detaches
   (fact 11), and what Android draws of the whole app on the way out: the same gesture says the same at both
   levels. Every page over Home previews so, a dialog or About. The page's surface is Home's color, so a scrim
   under it tells the two apart, in both themes.
8. **Released, the page leaves by its own exit, from where it stands.** The surface keeps its scale, its shift and
   its corners, inside the element that plays the exit ("The choreographies"): the dialogs sink and About fades as
   they do at a tap, smaller. Material's bottom sheet slides out at the scale of its preview too
   (`MaterialBottomContainerBackHelper`). The scrim fades out over the exit's `short4`.
9. **Taken back, Android brings the preview to rest.** After a release short of the threshold, Android keeps
   sending the progress, down to 0 (fact 6). The widget follows it, and animates nothing itself.
10. **A preview is never left standing.** The press of a release may find the page in another state: an answer
    arrived first, and the press is now held. The page stays, and its `backLeaves` is false: a surface told so
    goes back to rest, over `short2`, Material's time for a cancelled preview, by the `standard` curve.
11. **"Remove animations" leaves the preview.** With the setting on, Android's own preview still follows the
    finger, and the progress arrives the same (fact 7). The preview is the finger's, and stays. The return and the
    exit are instant, as "Reduced motion" says.
12. **With three buttons, the same, without the shift.** On Android 17 a held back button previews: Android
    sends a progress that it animates itself, from no edge (fact 7). The surface scales and does not shift.

### The choreography

The progress Android gives is linear with the finger. It is eased by `cubic-bezier(0.1, 0.1, 0, 1)`, the curve of
Android's own previews, before anything is drawn by it (fact 11).

| What        | At rest        | At the gesture's end                                                |
| ----------- | -------------- | ------------------------------------------------------------------- |
| The surface | scale 1        | scale 0.9, about its center                                         |
|             | no shift       | X: 5% of its width less 8dp, away from the edge swiped              |
|             |                | Y: toward the finger's vertical travel, at most 24dp, as Material's |
|             | square corners | corners of 28dp, the shape scale's `extraLarge`                     |
| The scrim   | opacity 0      | the `scrim` role at 32%, Material's scrim                           |

The numbers of the scale and the shifts are `MaterialMainContainerBackHelper`'s, which leave the surface 8dp from
the edge. They are the pattern's, and the native views hold them, as Material's own hold them. The corners and the
scrim are the app's choice: 28dp is the corner of Material's dialogs and sheets.

The scrim is the layer of the pages over Home, which never leaves. The surface is drawn inside the element that
carries the page's entering and exiting animations, around the page: its transform and the exit's compose. Neither
moves a view that React Native or Reanimated moves.

Both are React Native's own view (`ReactViewGroup`), with its props, and draw the preview on their canvas, around
what React draws: the surface scales and clips it, the scrim fills under it. Neither sets a property of the view:
React Native sets a view's transform anew when its layout changes (`BaseViewManager`), and Reanimated plays the exit
on the element around. The held button's callback finds them in the window as the gesture starts, and tells each
the gesture; one whose page a press does not leave ignores it. The durations and the curves are the tokens, given
as props. The progress's curve, the scale and the shifts are the pattern's, held in Kotlin as Material holds them.

### Facts

Each was checked on 4 December 2026, and those the app's code relies on were seen again in the app on
5 December 2026. "The emulator" is the API 37 image, with gesture navigation
(`adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural`) and the
release. What Android decides for a gesture is in the log, after `adb shell cmd protolog_configuration logcat
enable WM_DEBUG_BACK_PREVIEW WM_SHELL_BACK_PREVIEW`: `CoreBackPreview` tells the callback of the window, with its
priority, and `ShellBackPreview` the type of the navigation. A swipe slow enough to capture half way is
`adb shell input swipe 2 1000 700 1000 4000`. One taken back is a sequence of `input motionevent`, `DOWN` at the
edge, `MOVE`s out and back, and `UP` at the edge, run in one `adb shell` with a `sleep 0.04` between the moves:
without the pauses the whole gesture takes 100 ms, a fling, and Android goes back.

1. **Android 16 turns predictive back on for an app that targets API 36 or more**: the system's animations play,
   `onBackPressed` is not called and `KEYCODE_BACK` is not dispatched
   ([Android 16's behavior changes](https://developer.android.com/about/versions/16/behavior-changes-16)).
   Android 17's behavior changes say nothing of back.
2. **React Native 0.88.1 registers an `OnBackPressedCallback` that is always enabled**, in `ReactActivity`'s
   `onCreate`, where the device and the target are both API 36 or more (`AndroidVersion.isAtLeastTargetSdk36`).
   It calls `onBackPressed`, which sends `hardwareBackPress`. `BackHandler` has neither a way to disable it nor the
   gesture's progress. A proposal registers it disabled, lets JavaScript ask for the press, gives the callback to
   the activity and leaves the progress to libraries (the RFC
   [react-native-community/discussions-and-proposals#1036](https://github.com/react-native-community/discussions-and-proposals/pull/1036)
   and the draft [react/react-native#59292](https://github.com/react/react-native/pull/59292)): neither is merged.
3. **With that callback, Android previews nothing (seen).** On Home, the window's callback has priority 0, and a
   swipe is a `TYPE_CALLBACK`: half way, the window had not moved, and only Android's arrow was drawn. Android's
   Settings, with the system's callback alone (priority -1), is a `TYPE_RETURN_TO_HOME`, and shrank over the
   launcher.
4. **Without it, Android previews the way out (seen).** `ReactActivity` declares one field whose type is
   `OnBackPressedCallback`, which R8 had named `r0` in a scratch build. With its `remove()` called after
   `super.onCreate`, as `MainActivity` does, a swipe on Home is a `TYPE_RETURN_TO_HOME` whose window callback is
   the system's, at priority -1, and Home shrinks over the launcher. Taken back to the edge, the app stays.
5. **A callback of the app's hears the gesture (seen).** An `OnBackAnimationCallback` registered on the
   activity's `onBackInvokedDispatcher` at `PRIORITY_DEFAULT`, as `BackButtonModule` does while the button is
   held: Android tells a `TYPE_CALLBACK` with an animation callback at priority 0. Over AddProducts, in a scratch
   build that logged it: `onBackStarted` with the edge and the touch, then `onBackProgressed` at every frame, 222 in
   3.9 s, linear with the finger (0.63 at 631 of 960 pixels), and `onBackInvoked` at the release.
   `reactActivityDelegate.onBackPressed()` there sends the press to React Native's dispatcher: over a page, over Home's menu and
   over its selection, the gesture moves nothing, and its release does what the button does. Taken back to the
   edge, it does nothing.
6. **A gesture taken back comes to rest by itself (seen).** Dragged to the middle, back to the edge and released:
   the progress went on down to 0, a frame at a time for about 170 ms, and `onBackCancelled` came after it.
7. **Three buttons, and "Remove animations" (seen).** With three buttons, a back button held 2.5 s over
   AddProducts: `onBackStarted` with the edge `EDGE_NONE` and the touch at 0 (the reference says `NaN`), a progress
   that went from 0 to 0.99 in 0.7 s by itself, and `onBackInvoked` at the release. With Android's three scales at
   0, and gestures: the progress came as with them at 1, and after a gesture taken back it was 0 at once. Android's
   Settings still followed the finger half way.
8. **The keyboard takes the gesture first (seen).** With the keyboard open over AddProducts, a swipe closed the
   keyboard, and the app's callback heard nothing. The next swipe was the app's.
9. **A callback is its window's.** A change of the navigation's overlay gave the activity another window (seen,
   in `dumpsys window`), as a change of the theme does, which recreates it, and a callback is registered on a
   window's dispatcher. `BackButtonModule` registers the held button's on the activity in front once it is resumed,
   and takes it away when that activity is destroyed. After either change with a page open, a swipe's release left
   the page, and the next swipe previewed the way out (seen).
10. **On Android 15 the app has no predictive back (seen, on a Galaxy S21).** The release, at target 37, with
    nothing in its manifest: Android's back button closed AddProducts. React Native registers no callback below
    API 36, so the press came through `onBackPressed`.
11. **Material's numbers.** `MaterialMainContainerBackHelper` scales to 0.9, shifts by half the width freed less
    8dp, to the right for a swipe from the left edge, and vertically by the finger's travel over the height, up to
    24dp. `MaterialBackAnimationHelper` eases the progress by `PathInterpolator(0.1f, 0.1f, 0, 1)`, and cancels
    over `motionDurationShort2`
    ([material-components-android](https://github.com/material-components/material-components-android/tree/master/lib/java/com/google/android/material/motion),
    `master`). Android's design page gives the same scale, margin and curve for a surface
    ([Predictive back](https://developer.android.com/design/ui/mobile/guides/patterns/predictive-back)).

### Seen as drawn

Seen on 5 December 2026, on the emulator's API 37 image on Vulkan, with the release signed with the debug key, on
the reference screen, at the real speed and in a build with every duration token ×10:

- **The preview (seen).** Over AddProducts, EditProduct and About, a swipe from the left edge shrinks the page toward
  the right, one from the right edge toward the left, and both toward the finger's vertical travel, the corners
  rounding, over the scrim. At the gesture's end, measured in the frames: 22dp from the edge swiped and 8dp from the
  other, Material's 24dp and 8dp with the progress short of 1. Taken back, it came to rest with the finger.
- **The page's exit from a preview (seen, slowed).** Released, About faded and sank, and AddProducts sank, from the
  scale and the place the gesture left them in: no jump between the frame of the release and the next. The scrim
  faded with them.
- **A draw of React over a surface the gesture holds (seen, slowed).** A product added on AddProducts, and the
  gesture held while it flew into the fridge: the fridge's phases were drawn inside the preview, which kept its
  place. A snackbar and the clock's tick were not tried: the fridge draws more, and more often.
- **The scanner open (seen).** Over AddProducts' scanner, the gesture showed only Android's arrow, and its release
  closed the scanner.
- **A page that leaves by itself during a gesture (seen).** EditProduct, in a scratch build whose save waited 3 s:
  a gesture started during the save showed nothing, and the page left with the finger down. The release then did
  nothing: Android ended the navigation (`TYPE_CALLBACK`, `triggerBack=true`), called no callback of the app's, and
  the app stayed on Home.
- **A change of the theme with a page open (seen).** After it, the gesture previewed the page. In the dark scheme
  the page's edge is faint, the surface (#180B00) over Home under the scrim (#110800): the shape and the corners
  tell the page.
- **Three buttons (seen).** A held back button shrank the page in place, with no shift, and the release played the
  exit.
- **"Remove animations" (seen).** With the three scales at 0 and the app restarted, the page entered at once, the
  preview followed the finger, the release left at once, and a gesture taken back was at rest at once.
- **The frames (measured).** `dumpsys gfxinfo`, over two rounds of a gesture taken back and one released on each
  page, at the real speed: 841 frames, a median of 5 ms, a 90th percentile of 5 ms, 1.55% late, the pages' openings
  among them.
- **`minSdkVersion`'s image (seen).** On API 29 the back button closed AddProducts, EditProduct, About and Home's
  menu, and left the app from Home, with nothing in logcat.

Not seen:

- **The frames on a phone.** The owner's Galaxy S21 stops at Android 15, which previews nothing (decision 1).
- **Decision 10, a press that finds the page held.** The answer would have to arrive between the release and the
  press, which `adb` cannot time.

## Verified, and not

Seen on 2026-10-30, on the emulator's API 37 image, in builds that slowed the motion (About's to 3 s, then every
token ×10), and at the real speed:

- **A leaving page is inert (verified).** A removed element cannot take new props, and needs none. A tap on About's back arrow while About sank over Home sent nothing. A tap
  on the place of Home's row, under the leaving About, did not open the row either. The program does not rely on
  it: a tap that did arrive would be for a visit of About that is over, which the library rejects.
- **About enters over Home (verified).** Home stays under About as it rises, and its menu closes under About.
  Home's layer is under About's, and About's exit plays over Home (decision 4). Seen again on a phone on
  4 December 2026, with Home kept mounted.
- **The dialogs and the menu (verified).** AddProducts and EditProduct rise over Home and sink back over it. Their
  surface is Home's: no edge is seen, only the content moving. The menu grows from its top
  right corner and shrinks back into it.
- **An interrupted movement (verified).** EditProduct, closed with Android's back button while it rose, sank from
  where it was, without jumping to the top first.
- **The frames (measured).** `adb shell dumpsys gfxinfo`, over three openings and closings of each. With the
  image's OpenGL renderer, which the emulator translates for the host's GPU, nothing keeps 60 fps: Android's
  Settings, flung, has a median frame of 18 ms, 12 ms of it on the GPU, and a native scroll of About the same. The
  motions stayed at that floor (90th percentile: About 26 ms, the menu 36 ms, the dialogs 25 ms). With
  `SlideInDown`, the dialogs' 90th percentile was 65 ms. On Vulkan (`debug.hwui.renderer` set to `skiavk`, as the
  `android-release` skill says), the GPU takes 1 ms: About scrolls at a median of 8 ms (90th percentile 10 ms), and
  AddProducts opens and closes at 6 ms (90th percentile 14 ms), under a 60 Hz frame. How smooth they are on a
  phone is not measured.
- **About's opening (measured).** On Vulkan, in a release, five openings each. The 142 license cards, all in a
  `ScrollView`, mounted in the first frame: one frame of 150 to 350 ms, felt as a tap that waits, before the page
  rose. So they are a list that draws only what is near the screen ("About's list", below).
- **The tests (verified).** `bun test` cannot load Reanimated. The preload (`libs/testing/preload.test_support.ts`)
  replaces it, as it replaces React Native: `Animated.View` becomes its name, and the builders become values that
  the tests ignore.
- **The bundle (verified).** Worklets' plugin (`react-native-worklets/plugin`) is the last in `babel.config.cjs`.
  `bun run bundle` and `hermesc` compile it.

Seen on 2026-10-30, on the same image and on Vulkan, for AddProducts' scanner and the snackbars (in a
build with every token ×10, then at the real speed):

- **The scanner (verified).** It rises opaque over the page, the viewfinder's frame already drawn. The cover
  holds the surface's color until the scanner is in place, then fades to the camera (the emulator's webcam). It
  sinks back over the page, with the camera still in it.
- **Home's snackbar (verified).** "Product deleted" rises 16dp above the FAB, and the FAB does not move. Undone, it
  sinks where it stood, and a second tap on "Undo" while it left sent nothing. A second deletion's snackbar waits
  for the first to leave, then rises in its place.
- **"Remove animations" (verified).** With Android's three scales at 0, the scanner was in place, its cover gone,
  a quarter of a second after the tap.
- **The frames (measured).** `dumpsys gfxinfo`, three times each, at the real speed. The scanner's closing: under 40 ms, most frames
  under 12 ms. Its opening: most frames under 12 ms, and one to three of 100 to 400 ms as the camera starts,
  which is the emulator's webcam: on a phone (Galaxy S21, Android 15, 2026-10-30) the rise loses nothing. Home's
  deletions and undos, with their snackbars: a median of 8 ms, none over 29 ms, with the list's rows changing too.

Seen on 6 December 2026, on the emulator (API 37, the reference screen, three-button navigation), in a release
signed with the debug key, with 200 products, for Home's top app bar and its FAB:

- **The bar and the FAB (seen).** At the list's top and scrolled, at a font of 100% and of 200%: "Fridgy" and
  "200 items" in the small bar. A row long pressed turned the same bar into
  "1 selected" on `secondaryContainer`. A change of the theme with the list scrolled brought it back at its top.
- **The empty state (seen).** 128dp under the bar, at 100% and at 200%, its text ending above the FAB.
- **A screen reader (seen).** `uiautomator dump` gives the bar's title the class of a group's header,
  `android.view.View`, where the count is a `TextView`: React Native draws a header so, and sets `isHeading`, which
  the dump does not print. With the menu open, the dump holds its item alone, and no row.
- **One fling from the top (seen).** `adb shell input swipe` at Android's top fling speed, four times each. The
  first fling after the app opened stopped about 50 rows down, on the products of 17 to 20 December, every time.
  Once the list had been scrolled to its end and back, one fling reached its end, every time. FlashList's estimate
  of the content counts every row (`LayoutManager.ts`, 2.3.3); the cause was not found.

Seen on 6 December 2026, on the Galaxy S21 at 120 Hz, in a release signed with the debug key, for the extended FAB
over what scrolls:

- **The way (seen).** With 200 products, by `adb shell input swipe`: a slow drag down left the FAB its icon, 56dp,
  and a slow drag up extended it; a fling down shrank it, and a fling up extended it while the list still moved.
  The FAB's node held "Add products" both ways (`uiautomator dump`).
- **Its motion (seen).** `screenrecord`, the FAB's edges read from each frame: its right edge stayed 16dp from the
  screen's in every frame, and its left edge moved with no jump, over about 200 ms as it shrank and 350 ms as it grew.
- **An activity recreated (seen).** With the list scrolled and the FAB its icon, a change of the theme
  (`cmd uimode night`, each way) showed the list at its top and the FAB extended.
- **A list that gets shorter than the screen (seen).** With 12 products, scrolled to the end and the FAB its icon,
  six deleted at once left the list at its top and the FAB extended. Twelve, since 190 rows are not selected by hand.
- **TalkBack (seen in part).** On the emulator (API 37, TalkBack 17), with the FAB its icon, TalkBack's log holds the
  FAB's event with its description, "Add products". What it spoke was not logged: the injected tap passed TalkBack
  and pressed the FAB.

Seen and measured on 6 December 2026, on a Galaxy S21 (Android 15, 120 Hz, 450 dpi), in a release signed with the
debug key, with 200 products, the rows recycled as "Home's rows" tells. The recordings are
`adb shell screenrecord --size 540x1200`, every frame read back, and a frame without a row is a band of the list
with a run of empty lines a row tall:

- **A fast fling, recycled (measured).** Four flings down from the top, then four up
  (`adb shell input swipe 540 1900 540 300 40`, and back, 1.2 s apart), three runs, the app started anew before
  each: 0.28 to 0.47% of the frames late, the 99th percentile 10 to 11 ms (18 ms in one run, the phone drawing at
  60 Hz), no missed vsync. In the 3,199 frames recorded, and in a run of one fling left to coast and eleven more,
  no row was missing: the longest run of empty lines was half a row. The owner, flinging by hand, saw no gap.
- **One fling from the top (seen).** On the phone, one fling from the top of a list just opened, and one from the
  top of a list flung to its end and back, stopped at the same place, about 60 rows down, on the products of 6 to
  17 January.
- **Deleted, put back and added (seen).** A row deleted on screen: its selection's color left in one frame as the
  deletion ended, and the row its place in another, 84 ms later, the rows under it a row higher, those above it
  where they were. "Undo" put it back in one frame. A product added on AddProducts, which sank over Home: the count
  under the bar changed as it sank, and the rows on screen stayed where they were.
- **The accessibility tree (seen).** After a fling, `uiautomator dump --compressed` listed the rows from the top of
  the screen down, each with its name, its click and its long click.

Seen on 6 December 2026, on the same Galaxy S21, in releases signed with the debug key, for "A top app bar over
what scrolls". The bar's color is a pixel of the bar against one of a row's surface:

- **The bar over what scrolls (seen).** Home with 12 products: the bar on the surface at the top, on
  `surfaceContainer` at the list's end, on `secondaryContainer` with a row selected. Five rows deleted at the list's
  end left 695dp of content in a list 713dp tall: the list sent a scroll event at offset 0 (twice in two runs, read
  in a scratch build that logged the list's events), and the bar was on the surface. With 30 products scrolled, a
  change of the theme drew the list at its top with no scroll event, and the bar on the surface; About the same.
  AddProducts with the keyboard up, its column scrolled: the bar on `surfaceContainer`. EditProduct was not tried.

Measured on 2026-12-04, on the same phone, in a release signed with the debug key, each run three times, by
`adb shell input swipe`, with `dumpsys gfxinfo` reset before each. The flings: four fast ones down from About's
top, then four up. The gentle gestures: slow drags, then light flings, stopping short of the top.

- **About's list (measured).** React Native's `FlatList` mounts new cards in batches, ten by default, and the UI
  thread, creating their views, missed the frame: on the flings, 4.4 to 5.2% of the frames late, the 99th
  percentile 27 to 28 ms. One card a batch: 1.0 to 1.35% and 13 ms on the flings, 0.45 to 1.2% and 12 ms on the
  gentle gestures. FlashList (`@shopify/flash-list`), which recycles the views of the cards that leave the
  screen: 0.9 to 1.4% and 14 to 15 ms on the flings, 0.5 to 0.8% and 10 to 11 ms on the gentle gestures, which
  the owner felt smoother. No missed vsync in any run. Screen captures during longer flings, down and back to the
  top, found every card drawn.
- **About's opening on the phone (measured).** Five openings and closings from Home, twice: with FlashList, 3.2
  to 3.5% of the frames late, the worst 34 to 38 ms. With one card a batch of a `FlatList`, 3.9 to 4.0%, the
  worst 44 to 46 ms.
- **No wobble (seen).** Recordings frame by frame on the emulator (API 37, release, Vulkan) found no card moving
  against a fast fling, and, in a slow drag at full resolution, no text moving within its card. The jolts the
  owner felt on the phone were the late frames above. `maintainVisibleContentPosition`, tried on the `FlatList`,
  changed nothing the owner saw.

Measured on 2026-12-04, on the same phone, in releases signed with the debug key, with every row in a
`ScrollView`, with 26, 100 and 200 products, two or three runs each. A frame is taken from `dumpsys gfxinfo`'s `framestats`, from its intended vsync to its completion.
The frames do not see the JavaScript: a scratch build timed it, from the call of the root's view to a layout
effect of a component around what it returned, which is React's render and Fabric's commit and layout
(`docs/testing.md`, "Many products"). A page leaving is AddProducts closed by Android's back button:

- **The app's opening (measured).** The JavaScript draws Home, then one frame mounts every row, and the screen
  stands still for both:

  | Products | JavaScript    | Its frame     |
  | -------- | ------------- | ------------- |
  | 26       | 160 to 195 ms | 47 to 55 ms   |
  | 100      | 315 to 320 ms | 160 to 200 ms |
  | 200      | 510 to 530 ms | 345 to 415 ms |

- **A draw of Home (measured).** Products' rows were a memoized view: a draw of Home whose list did not change
  drew no row. Such a draw took 2 to 12 ms of JavaScript with 26 products, and 2 to 11 ms with 200. A draw whose
  list changed drew every row: 150 to 195 ms with 200 products. The list changes
  at each tick of its clock, every 30 seconds while a product expires (a ring's freshness moves with the time), and
  at the clock's first tick as Home is shown again.
- **What a row costs (measured).** With 200 products, the JavaScript and the frame of the opening together, and
  much the same when Home was drawn anew as a page left: about 900 ms as the row is; 440 to 480 ms without its
  disc; 850 to 900 ms with plain views for Reanimated's; 780 to 920 ms with a plain view for the `Touchable`; 340
  to 390 ms with all three gone. The disc was half of a row: "The disc on the phone", below, tells its parts
  apart.
- **Home kept mounted (measured).** In a release of 4 December 2026, with 200 products and the JavaScript timed as
  above. AddProducts leaving, eleven runs: 1.6 to 4.3 ms of JavaScript, and the page sank in the frame after the
  press, its frames under 20 ms but for one of 39 ms in one run. Then the clock's first tick drew every row, 155
  to 175 ms of JavaScript, and its frame, 78 to 110 ms, came as the exit ended, 190 to 210 ms after the press. No
  other message drew Home. AddProducts opening: 8 to 18 ms, no frame over 32 ms. A key of its keypad, sixteen
  presses: 5 to 17 ms, Home never drawn, the frames at a median of 9 ms, the 99th percentile 21 ms, no vsync
  missed.
- **Under a page (verified).** On the same phone, under AddProducts, EditProduct and About: the accessibility tree
  that a screen reader reads (`uiautomator dump --compressed`) holds nothing of Home, as it holds no row under
  Home's open menu, hidden the same way and checked with TalkBack on the emulator (`docs/testing.md`, 4 December
  2026). TalkBack itself was not driven over a page. Taps on AddProducts, over three of Home's rows, sent nothing.
  Home's snackbar, "Product deleted", stood still under AddProducts as it rose and as it sank, and did not rise
  again.

Seen and measured on 2026-12-04, on the same phone at 120 Hz and 450 dpi, for the design of "Home's rows" in a
list: scratch builds, not kept, with Home's `ScrollView` a FlashList 2.3.3 as "Home's rows" tells. The motions were seen in
recordings of the screen: of a `dev` build with every token ×10, and of releases at the real speed. The figures are
of releases signed with the debug key, with 200 products, the JavaScript timed as above:

- **The rows in a list (measured).** The app's opening, four runs: 88 to 114 ms of JavaScript to the first
  layout effect, 130 to 148 ms to the end of its task, FlashList filling the screen in passes after it; no frame
  over 34 ms. Every row in a `ScrollView` took 510 to 530 ms, then a frame of 345 to 415 ms. A tick of the clock,
  which draws the mounted rows: 15 to 17 ms, for 150 to 195 ms with every row mounted. A draw of Home with no row
  drawn: 2 to 8 ms. AddProducts leaving: 1 to 6 ms, then the clock's first tick, 15 to 16 ms.
- **A fling (measured).** Four fast flings down from the top, then four up
  (`adb shell input swipe 540 1900 540 500 100`, and back, 1.2 s apart), three runs of each build, with
  `dumpsys gfxinfo` reset before each. The frames it counts late, and the 99th percentile:

  | The rows                               | Late     | 99th percentile |
  | -------------------------------------- | -------- | --------------- |
  | every row mounted, in a `ScrollView`   | 0.2–0.4% | 10 to 17 ms     |
  | in the list, keyed (nine runs)         | 0.4–1.7% | 16 to 20 ms     |
  | in the list, keyed, without their disc | 0.3%     | 12 to 13 ms     |
  | in the list, not keyed: recycled views | 0.4%     | 12 to 18 ms     |

  The worst frame of the keyed rows was 23 to 53 ms. Three of the `ScrollView`'s six runs had a frame of 85 to
  113 ms, as long as a tick of the clock that draws every row: which they were was not looked into. Slow drags and
  light flings lost 0.7 to 1.0% in the `ScrollView`, 0.8 to 1.6% keyed, 0.7 to 0.9% without the disc, and 0.6 to 0.9% recycled.
- **The accessibility tree (seen).** After scrolls both ways and a fling, `uiautomator dump --compressed` listed
  the rows from the top of the screen down, each with its name, what it says of its day and of its time left, its
  click and its long click.

Seen and measured on 2026-12-04, with the rows drawn in the list as "Home's rows" tells. On the same phone, in a
release signed with the debug key, with 200 products, the JavaScript timed as above. On the emulator (API 37, the
reference screen, a release on Vulkan) in a build with every token ×10, recorded frame by frame; then on API 29's
image at the real speed:

- **The list on the phone (measured).** The app's opening, sixteen runs: 86 to 116 ms of JavaScript to the first
  layout effect. Its task ended 131 to 144 ms after the draw began, but in six runs where a second draw of Home
  came before it ended, at 213 to 242 ms. No frame of the app over 34 ms, but one of 44 ms in one run. A tick of
  the clock, three ticks: 15 to 18 ms. The flings of "A fling", three runs, with the disc's ring in SVG: 1.1 to
  1.6% of the frames late, the 99th percentile 19 to 21 ms, the worst frame 36 to 42 ms, one missed vsync in all
  three. The owner, on the same phone and the same release, found the list's scroll good.
- **A screen wider than a phone (seen).** On the emulator 640dp wide (`wm density 270`): the rows 480dp wide,
  centered, under the selection's color of the bar, from edge to edge.
- **TalkBack (seen).** With 30 products, from the first row, 26 swipes put its focus on the 27th row, and 31 on
  the FAB after the last, the list scrolling past the rows mounted.
- **`minSdkVersion`'s image (seen).** On API 29: the list flung to its end, a row deleted
  there and put back by "Undo", with nothing in logcat.

Measured on 2026-12-04, on the same phone at 120 Hz, for the product's disc: releases signed with the debug key,
with 200 products, each a scratch build but the one drawn. The flings of "A fling", the app started anew before each
run:

- **The disc on the phone (measured).** The frames late, and the 99th percentile:

  | The disc                                         | Runs | Late       | 99th percentile |
  | ------------------------------------------------ | ---- | ---------- | --------------- |
  | the ring in SVG, the day and the month two texts | 3    | 0.95–1.72% | 18 to 20 ms     |
  | the same, the month a constant                   | 3    | 0.80–1.15% | 18 to 19 ms     |
  | no ring                                          | 3    | 0.43–0.57% | 16 to 17 ms     |
  | the ring a view of the app's own                 | 3    | 0.43–0.70% | 18 to 19 ms     |
  | the same, the month a constant                   | 3    | 0.64–0.87% | 16 to 18 ms     |
  | the ring a view, the day and the month one text  | 6    | 0.43–0.80% | 16 to 19 ms     |
  | no disc                                          | 6    | 0.29–0.57% | 14 to 15 ms     |

  The sixth row is the disc as drawn. The runs of one build differ by 0.3 points or more, and one run of six
  without any disc lost more than 0.5%: no change of the disc keeps every run under it. What the disc still costs is three
  of a row's eight native views, its fill, its ring and its text.
- **What a frame of the fling does (measured).** A trace of the UI thread (`docs/testing.md`, "Many products"),
  with the ring a view. Most frames over 12 ms spent 6 to 10 ms in the Choreographer's animation callbacks: Fabric
  mounting the views of the rows nearing the screen, created ahead of their mount and then updated and laid out.
  The creation of a text took 0.39 ms, of a plain view 0.25 ms, of Gesture Handler's button 0.42 ms, of the ring's
  view 0.21 ms. The draw and the GPU took 1 to 5 ms.
- **Why the SVG cost (read in its source, 15.16.0).** On Android, `react-native-svg`'s view draws its content into
  a bitmap of its own, on the CPU, the first time it is drawn (`SvgView.onDraw`). Every ring was one, paid by each
  row nearing the screen. The app's view draws the track and the arc on the canvas, which the GPU draws.
- **The month (measured).** Making an `Intl.DateTimeFormat` at each call, 200 calls took 57 to 59 ms of
  JavaScript, and 200 calls of a formatter made once 0.4 to 0.8 ms. It cost the JavaScript, not the frames (the
  table). `Day.format` keeps one formatter for each set of options, always in English.
- **The disc's look (seen).** In the dark scheme, over the same products at the same scroll, the rings of the view
  and of the SVG: the same arcs, from twelve o'clock clockwise with round caps, on the same track; the pixels
  differ by one, on the arc's edges. The day and the month, one text, stand where the two texts stood, one
  physical pixel to the right. On the reference screen (`wm density 540`) at a font of 200%, and in the light
  scheme: the disc 40dp, its date inside it, the rings as `docs/freshness.md` tells.

Seen and measured on 8 December 2026, on the emulator (API 37, 320dp wide, Vulkan at 60 Hz), for "Home's rows
opening and closing their place": scratch builds, not kept, of the state and the views of the parent of `dade32ee`
on that day's code, the rows not keyed and their frame drawn as decision 4 tells, with 200 products. The motions
were seen in recordings of a `dev` build with every token ×10, and of releases signed with the debug key at the
real speed:

- **A row deleted and put back (seen).** At both speeds: the row's color faded, the row closed its place from
  below as it faded, and the rows under it rose with it. Once the rows had settled, each row stood in its place.
  "Undo" opened the row's place in a cell that had drawn another row, the rows under it moving down, and no trace
  of the row the cell held.
- **A group, and the whole list (seen).** At ×10, with five products: the two rows of a group deleted, their
  header closed with them, and came back with them. Every row deleted: they faded together over the empty state,
  in the selection's color. Put back, they opened over the empty state as it faded.
- **A fling while the rows settle (seen).** At ×10, a row deleted and the list flung down and back within the
  5 s the rows then settle for. With new views for every cell given another row: each row in its place, in every
  frame looked at. With the views kept and the layout transition left out of the draw that changes the row: the
  list empty for whole frames, and rows crossing it and lying over others.
- **The selection's color on a recycled cell (seen).** At ×10, three rows selected, flung away and back. With the
  transition given at every draw, the rows came back faint, and filled in the frames after. With the transition left out of
  the draw that changes the row, they came back full in the first frame, while the list still moved, and
  Reanimated logged no warning. A row selected and deselected in its place still faded both ways.
- **A fling at rest (measured).** `adb shell input swipe 480 1700 480 300 40`, four down and four up, 1.2 s apart,
  three runs, the app started anew before each. Today's code: 0.42 to 1.27% of the frames late. The design: 0.42
  to 0.63%. No missed vsync in either, of about 475 frames a run.
- **A fling after a deletion (measured).** A row selected, then the tap on the bar's delete and a fling down
  (`input swipe 480 1450 480 300 40`) in one `adb shell`, with a pause between them; the screen recorded
  (`screenrecord --size 480x1088`), and every frame read back for its longest run of lines with nothing drawn in
  the list's area. A row is 108 lines there, and a list with every row drawn has runs of 44. Two runs each, about 210 frames a
  run; the frames with a run of 100 lines or more:

  | The fling begins        | Today's code | The design |
  | ----------------------- | ------------ | ---------- |
  | with the tap (12 ms on) | 8 to 9       | 14 to 15   |
  | 150 ms after it         | none         | 4 to 5     |
  | 300 ms after it         | none         | none       |

  No row was out of place in the frames looked at. With new views for every cell given another row while the rows
  settle, in place of decision 4's fewer, the first case took 15 frames; the others were not measured.
- **A transition of the cell's `top` (seen, and dropped).** Decision 5. In a release, after a row deleted had
  left, the row under it was covered by the next one until "Undo" drew the list again. The row "Undo" put back
  opened under the fading text of the row its cell had held.

Not yet seen:

- **Home's rows opening and closing their place, on a phone.** Every figure above is the emulator's. Nor: a
  product added on AddProducts, opening its place as the page sinks; many rows put back at once; "Remove
  animations"; a font of 200%; the dark theme; what TalkBack does with a row that leaves.

- **What TalkBack says over the rows of the list.** Its focus was seen going a row at a time; its speech was not
  logged.
- **The frames of AddProducts' and EditProduct's snackbars.** Each was seen standing on 2026-10-31, with the
  failures of `bun run failing-storage` ("The failure snackbars" in `docs/testing.md`); their rise was not caught.

- **The feel at the real speed.** Each motion was seen in frames of the slowed builds. At 400 ms and 200 ms the
  screenshots catch only the end: whether they feel right is the owner's to judge, on the emulator or a phone.
- **"Remove animations" on every motion but the scanner**, which alone was seen under it (above).
- **The frames of the motions on `minSdkVersion`'s image.** The release ran on API 29 on 2026-10-30
  (`docs/testing.md`): the pages opened and left, the selection's bar took its color and the
  snackbar came, with nothing in logcat. Only the frames were not caught there, as they were on API 37.

## Later

Each of these is designed before it is drawn:

- AddProducts' scanner under Android's predictive back. A press closes it, and it leaves as the dialogs do: it
  could preview as a page does. Whether the camera's view follows a transform is not known.

## What to check in the emulator

On the reference screens of the `android-release` skill, in both themes: each page entering and leaving, by its
button and by Android's back button, at normal speed and in a build that slows the motion (a page's taps are then
easy to try while it leaves). Home under a page as it rises, and never a frame of the surface alone. The menu,
opened and closed by a tap on its item and on the scrim. Android's back gesture over each page, held half way,
taken back and released. Then with "Remove animations" on: every motion
instant.
