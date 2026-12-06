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
   that waits for a motion to end (the fridge's phases, the rows that settle) names the same tokens. Their values are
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
   would fade out on its own as the page sinks, and Home's FAB would fade its label in as the app opens. Home is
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

Designed on 2026-10-30, after the scanner and the snackbars, and drawn in a list on 4 December 2026. The rows and
the empty state are in `src/app/children/home/children/products/view.tsx`; the list, in `src/app/children/home/view.tsx`.

### Decisions

1. **The platform drives them, from the model's phase.** Products' state already keeps each row's presence and
   ends it with `RowsSettled`, after 500 ms. A row arriving is a new element, so it takes an entering animation. A
   row leaving stays the same element: it turns to a height of 0 and an opacity of 0, and a layout transition plays
   the change. A height to `auto` is not a value that React Native, nor Reanimated's CSS, can interpolate.
2. **Every row is clipped by its own frame.** The row's `Animated.View` has `overflow: hidden`, and its height is
   what Reanimated animates. The list item inside keeps its own height: the row's frame uncovers it from the top
   as it opens, and covers it back as it closes.
3. **The rows that stay move by layout transitions.** A layout animation moves only its own view: the rows under
   one that opens are at their new place at once. Each row takes Reanimated's `LinearTransition`, so that it moves
   from where it was. Its duration and curve follow the row that changes: the model's `settling` says `Opening`
   while a row arrives, `Closing` while one leaves (the shorter motion wins when both happen), and `Still`
   otherwise, when no row has a layout transition. Reanimated publishes a changed `layout` prop before the commit
   that moves the views (`getSnapshotBeforeUpdate`), so the transition of a change is the one drawn with it.
4. **A product added on a page arrives once Home is shown again.** Home listens to nothing under a page: the
   storage's change reaches its list as the page leaves, and the row opens its place in a list already mounted. The
   root's `LayoutAnimationConfig` skips only what mounts with it, as the app opens: only a row the model says is
   arriving has an entering animation.
5. **The list is a FlashList, which Home's view draws.** It mounts the rows within 250dp of the screen: 17 of 200
   on the phone. So the app's opening and a draw of Home cost the same at any count. The scroll is Home's: the
   list has every prop of the scroll, and FlashList hands them to its scroll view (read in its source, 2.3.3).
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
   that shares a pointer with it (`GestureHandlerOrchestrator.kt`, 3.5.1). A second finger's tap on a row while
   another drags the list would open it, where Android's scroll view gives that finger to the scroll. So a row takes
   no press while the list moves, from the drag to the end of its momentum, or to the drag's cancel ("Home's top
   app bar and its FAB", decision 7): Home tells Products (`ScrollChanged`),
   whose rows then offer neither their tap nor their long press, and whose `update` rejects one sent just before.
   Seen on the S21 on 6 December 2026, with two fingers injected: a tap while another finger dragged opened the row
   six times in six, and none once the rows took nothing. A finger held on a row while another flings leaves the
   list still, as on Android, since the scroll follows its first finger: that tap opens the row.
6. **A row keeps its key, and no row is ever drawn with another's views.** FlashList recycles: a cell that leaves
   its window is given to the row that enters it, under the cell's own React key, a counter. What the cell holds is
   the row's element, keyed by the product's id: for another id React draws it anew. So a row is mounted as it
   nears the screen, and FlashList only says where. An arriving row is a new element, which its entering animation
   needs. A row mounted takes its selection's color at once, as "The selection's color" asks of an element drawn
   anew.
   The price is the scroll: a row nearing the screen creates its native views on the UI thread, in the frames of
   the fling, eight of them with a ring ("The disc on the phone", below). A fast fling loses 0.4 to 0.8% of its
   frames, where every row mounted in a `ScrollView` lost 0.2 to 0.4%, and 0.3 to 0.6% with the rows drawn without
   their disc. The owner accepted it on 4 December 2026. About's list loses 0.9 to 1.4%, and the owner felt it
   smooth. Without the key, the views are recycled and a fling loses 0.4%. The motions were not tried so. By
   how React and Reanimated work, each would need a guard of its own: a recycled row is no new element and plays no
   entering animation; its selection's color would fade as it scrolls in; a row given another's place during the
   500 ms that the rows settle would fly there by its layout transition. FlashList's remedy,
   `prepareForLayoutAnimationRender()`, is a call on its ref, and holds for one commit.
7. **FlashList is told nothing of the rows' motion.** A row leaving stays in the data, closed, and is drawn out by
   its layout transition. A row arriving has its entering animation. The rows that stay have their
   `LinearTransition` while the rows settle. It rests on the key (decision 6), and on Fabric flattening
   FlashList's cell: the cell is a plain view, laid out at an absolute `top`, and is no native view. The row's
   `Animated.View` is a direct child of the list's content, so a cell's new `top` is the row's own frame moving,
   and its layout transition plays (seen in the view hierarchy, `adb shell dumpsys activity`). A release of
   FlashList or of React Native that keeps the cell as a view would leave the rows under a closing one to jump:
   the emulator's pass looks at it ("What to check in the emulator").
8. **FlashList does not move the scroll.** Its `maintainVisibleContentPosition` is on by default: it shifts the
   scroll when a row above the screen changes, with no word to the program. With it, a row deleted above the screen
   made the rows on screen jump down by a row and slide back. It is `disabled`: they rise from where they are, and
   the scroll stays known to the program ("Home's top app bar and its FAB", decision 3).
9. **The list and the empty state are layers, and the list's fade is its rows'.** The empty state is a layer under
   the list, at the top of the list's frame, `collapsable={false}` as the root's pages are: FlashList's content is
   its own to lay out. The list is mounted in every state, with no rows when there is none: its header, the
   headline, is then always the same element. No element is "the list" to fade, so each row that is not leaving
   takes the fade as its exiting animation: rows removed together fade together, over the empty state. A row
   leaving takes none: it is closed already, and Reanimated warns of an exiting animation on an opacity the row is
   drawn with. The empty state leaving fades under the rows put back, which cover it as they open. A row unmounted
   as its cell is given away fades too, off the screen: its cost in a fling was not told apart from none.
10. **The list is as wide as the screen, and a row at most 480dp, centered.** The headline's color, the
    selection's, reaches both edges.
11. **The headline is the list's header.** FlashList draws its header in the scroll's content, before the rows,
    and never unmounts it (read in its source). The snap, `snapToEnd` and the scroll's events are the scroll
    view's. The content's height is FlashList's estimate: the rows measured, and for the others the average of the
    last five measured, 200dp before any. The program reads it only where the list cannot scroll as far as the
    headline: every row is then mounted and measured, and the height is exact.
12. **A recreated activity draws the list at its top, under an expanded bar**: Home is mounted anew.
13. **A screen reader reads the rows in order.** FlashList keeps its cells in the order it made them, not the
    rows'. The accessibility tree lists them from the top of the screen down, each with its name and its long
    click, and TalkBack goes through them one by one, scrolling the list past the rows mounted.
14. **A group's header moves as a row.** The list is in groups (`docs/freshness.md`, "The order"), and a group's
    header is an item of the list's data, keyed by its group, in a frame of a row's: it arrives while every row of
    its group arrives, leaves while every one leaves, and stays otherwise, with the same motions as a row. A row
    leaving stays in its group, after the row it followed there, or first when that row was in another. The groups
    depend on the clock, which changes them at midnight only: a row that changes group then jumps, as an edited row
    does (`docs/edit-product.md`).
15. **The tests see every row.** The preload's `FlashList` (`libs/testing/preload.test_support.ts`), which About's
    tests use too, is a scroll view of its header and every item: `messagesSentBy` calls what each row holds,
    mounted on a phone or not.

### The choreographies

| What                           | Enters                                                        | Leaves                                                     |
| ------------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------- |
| A row, a group's header        | from height 0 and opacity 0, `medium4`, emphasized decelerate | to height 0 and opacity 0, `short4`, emphasized accelerate |
| The rows under it              | move down, `medium4`, emphasized decelerate                   | move up, `short4`, emphasized accelerate                   |
| The last rows, the empty state | no motion                                                     | opacity to 0, `short4`, emphasized accelerate              |

A row leaving is a layout transition of its own, a worklet that also fades it. A row that came back while it left
opens again with the transition of the rows that stay, and is drawn opaque at once.

## Home's top app bar and its FAB

Designed on 2026-10-30, after the rows. Implemented in `src/app/children/home/view.tsx` and `program.ts`.

### Decisions

1. **The headline is the top of the list, and the platform scrolls it.** The title is not morphed, which would
   lay it out again on every frame. It is drawn in the scroll's content, above the rows, in
   `headlineMediumEmphasized` with its subtitle. Android scrolls it out from under the bar's icons, on the UI
   thread. This is what Compose's medium bar does (`TwoRowsTopAppBar`): its lower row, with the large title, goes up
   and out. The bar above the list is the small one, 64dp, or as tall as its title at a larger font: its icons, and its title.
2. **The fades follow the finger, and the program draws them.** What the program decides by is whether the bar
   is collapsed: a new size of the list under a collapsed bar draws it anew (decision 3). The fades between the two shapes decide nothing: by "Who drives it" in
   the `views` skill they could be the platform's, on the UI thread. They are kept in the program because they
   were measured and seen on a phone ("The bar's frames" and "The lag", below), not because the rule asks for it.
   Their frames hold up to 200 products. Their steps do not: each is a draw of Home, which costs by the row, and
   with 200 products four of the twenty are drawn ("A draw of Home", below).
   The state holds how far the bar has collapsed (`collapse`, from 0 to 1): how much of the headline is out of
   view. The headline fades out by half the collapse, quickly at first (standard decelerate). The list's edge cuts its top
   from the first pixel, and a fade over the whole collapse showed it cut and opaque (seen on the emulator, 30 October 2026). The
   fades also follow the scroll a frame or two late, since the program draws them: the quicker fade hides that too.
   The small title fades in
   late, and the bar's color early, by the curves of Compose's bar (`easing.topAppBarTitle`, its `TopTitleAlphaEasing`, and
   `easing.legacyAccelerate`, its `FastOutLinearInEasing`). The collapse is held in twentieths. Each step draws Home again, so a whole collapse is at most
   twenty frames, and a scroll outside the headline draws none.
3. **The scroll reaches the program as About's does.** The view sends the offset on every scroll event, filling
   the model's `Scrolled`, and `update` keeps only the collapse: the state changes only when the collapse reaches
   another step. The headline's height is sent by its layout (`HeadlineLaidOut`), since it grows with the user's
   font size. Until it is measured, the bar is expanded and does not snap. The scroll is the view's, and no service
   observes it.
   The list's own height (`ListLaidOut`) and its content's (`ContentSized`) are measured too. Android moves the
   scroll with no scroll event in two cases. A list that gets shorter (products deleted) is pulled back within its
   end: the bar then collapses no further than the list can scroll. A new size of the screen or of the font (a new
   height of the list or the headline) put the list back at its top on the emulator (30 October 2026), under a bar still collapsed: a
   headline row without its title, and the small title above it. The scroll is not known after that, so the program
   makes it known. Under a collapsed bar, such a change gives the list a new `key`: React draws it anew at its top,
   and the bar expands. An expanded bar needs nothing.
   A recreated activity (a change of the theme) mounts Home anew. The safe area gives the system bars' insets a
   moment after the first layout, so the list is laid out 76dp taller, then back: a new height, and Home draws the
   list at its top under an expanded bar (seen on a phone, three times, 4 December 2026).
4. **Android snaps.** The list snaps to its top and to the end of the headline (`snapToOffsets`, with `snapToEnd`
   off), so that a scroll never ends with the headline cut, nor the fades halfway. No command scrolls. React
   Native's snap (`flingAndSnap` in `ReactScrollView.kt`, React Native 0.88.1) picks by the fling's direction: any
   fling down from the top collapses the bar, however short. A release with no fling goes to the nearer offset. A
   fling released before the last offset stops at it. With the headline's end as the last offset, a fling from the
   top stopped there, and a second fling was needed to scroll on. So the offsets go on past the headline, a dp apart,
   to the list's end: a fling ends within a dp of where Android's own would. React sends them to Android only when
   they change, since it compares an array prop element by element (`defaultDiffer` in
   `ReactNativeAttributePayload.js`). A short list that cannot scroll as far as the headline rests where it ends.
   Felt on a phone on 2026-10-30 and kept: released past half the headline the bar collapses, though the small
   title, which fades in late, has barely begun to show.
5. **The color is a layer's opacity.** `PlatformColor` is not a value that can be mixed, so a layer of
   `surfaceContainer` lies under the content of both rows, the small bar and the headline, which are one surface.
   Its opacity follows the collapse.
6. **The selection's bar has the same shape.** Its title, "2 selected", is the headline in the list, and the small
   title once the headline is gone. The headline and the bar take the selection's `secondaryContainer`, at rest and
   scrolled. Its color fades in and out with the rows' ("The selection's color", below).
7. **The FAB follows the way the list moves, and the rows its phases.** The FAB is the icon alone after a move down
   the list, and extended after a move up, or at the list's top (a collapse of 0). Material asks for no more: its
   guidelines ("Extended FAB", "Behavior", read on m3.material.io on 6 December 2026) let the extended FAB become a
   FAB when scrolling down and extend again when scrolling up, and say nothing of a list at rest. A list drawn anew
   at its top (decision 3), or pulled back to it with no scroll event, shows it extended.
   The way comes with each scroll event, with no wait, and an event lost is mended by the next. `Scrolled` carries
   the event's `velocity.y` with the offset. React Native makes it at each change of the scroll, the change of the
   offset over the time since the last one, in dp a millisecond, positive down the list (`OnScrollDispatchHelper.kt`
   and `ScrollEvent.kt`, React Native 0.88.1). FlashList hands the event on as it is (`RecyclerView.js`, 2.3.3).
   Seen on the S21 on 6 December 2026: positive through a fling down, negative through one up. A scroll view's first
   difference is taken from `Int.MIN_VALUE`, and overflows to the wrong sign. Not seen on the S21: from a list just
   mounted, the first event to reach the program, at 230 to 250 dp, had the right sign. The next event would mend it.
   The state holds the way the list last moved below its top, up at first, and changes only when the way or the
   collapse does. Any other scroll event keeps the very same state and draws no frame. The offset is not kept to
   tell the way: every event would then be a new state, and a draw of Home ("A draw of Home", below).
   Counted on the S21 on 6 December 2026, in a scratch build that logged each draw: a fling down from the top drew
   Home once for the bar's collapse and the FAB together, and a fling back up once for the FAB and at each step of
   the bar. The rows' phase drew it once more at the drag's start and at the momentum's end.
   A scroll slower than 0.05 dp a millisecond tells no way, as slow as Android's least fling, 50 dp a second
   (`ViewConfiguration`), though Android measures a fling over the gesture and this is a frame's. Measured on the S21 on 6 December 2026, with the owner's finger. A finger held still on the
   list sent almost no event, and none of the other sign. A finger lifted from the list rolled it back by a dp or
   less, in one to three events of the other sign, at most 0.037 dp a millisecond: with no least speed, a slow drag
   down would extend the FAB as the finger leaves. Five slow drags went at 0.004 to 0.18 dp a millisecond. Four
   passed 0.05 many times, from their first events but in one. The slowest, about 0.02, never did, and leaves the
   FAB as it was: its speed is the lift's. A fling goes at 1 to 6. A scroll at the list's
   top tells no way either: the bounce back from past the top moves down the list, and drew Home for a FAB that
   does not change.
   The end of a momentum is no word to wait for. Android's `ScrollView` tells none, so React Native guesses it:
   after the release it looks every 20 ms, and sends `onMomentumScrollEnd` after three looks with no scroll
   (`handlePostTouchScrolling`, `ReactScrollView.kt`, 0.88.1), 75 to 130 ms after the last scroll by the screen's
   rate, read in the source and not measured. With the label's delay of `short2` the FAB stayed an icon about
   200 ms after the list had stopped: the owner's report of 6 December 2026, when the FAB waited for that end.
   The rows still do, by the scroll's phases. The scroll is at rest, under the finger, or
   carried by its momentum. `onScrollBeginDrag` sends `ScrollStarted`, `onScrollEndDrag` sends `ScrollReleased`,
   and `onMomentumScrollEnd` sends `ScrollEnded`. Android sends that end after every release, even without a fling.
   The model holds the three in every state, and only a momentum ends. React Native may send the end of a momentum
   after the next drag has begun, since it waits for its three looks. Only a touch
   that the scroll view takes at once cancels the wait, as one on a fling still running. A finger on a row, once the
   fling has stopped, leaves it waiting (`handlePostTouchScrolling` in `ReactScrollView.kt`, React
   Native 0.88). Seen on a phone on 4 December 2026, once in about 140 pairs of flings timed by `uinput`: the end
   came 2 ms after the drag's start, and the scroll rested through the second fling. That end is
   ignored. The FAB's label fades. Its width follows by a layout transition, which moves only the FAB. The list
   drawn anew (decision 3) is at rest: the old list's end of momentum never comes, and the rows, which take no press
   while the list moves ("Home's rows in a list", decision 5), would wait for it.
   A drag that Android cancels ends there, with no release and no momentum. Android cancels a touch whose window
   leaves under the finger: seen on 6 December 2026 with Home pressed while a finger dragged, on the emulator (API
   37) and on the S21, and with the screen turned off, on the emulator. `ReactScrollView.kt` (React Native 0.88.1)
   sends `onScrollEndDrag` on `ACTION_UP` alone. On `ACTION_CANCEL` it sends nothing, and keeps the drag until the
   next touch is lifted, which then sends a release and a momentum's end. Until then the rows took no press: the
   first tap after the cancel was lost, on both. Gesture Handler's scroll view ends its
   gesture on the cancel and says so. Its `onFinalize`, which FlashList hands to its scroll view through
   `overrideProps`, sends `TouchEnded` with `canceled`, and a cancelled touch rests a drag. The late release and end
   are then ignored. The list stays where the drag left it, between the snap's offsets: the snap is the release's.
   The back gesture never cancels a drag. A touch that starts at the edge is the system's as soon as it moves more
   sideways than down, before the list takes it: seen on the emulator with gesture navigation, a finger jumping from
   the edge by 30 to 200 px, more sideways than up. React Native 0.89 ends a cancelled drag as a release
   ([react/react-native#59286](https://github.com/react/react-native/pull/59286), in `v0.89.0-rc.0` and not in
   0.88.1, checked on 6 December 2026).
8. **One headline for a screen reader.** The headline in the list is the header. The small title repeats it, and is
   hidden from accessibility.

### The choreographies

The headline, the small title and the color follow the scroll (decision 2), and have no duration.

| What            | Enters                                                        | Leaves                                      |
| --------------- | ------------------------------------------------------------- | ------------------------------------------- |
| The FAB's label | opacity from 0, `short4`, standard decelerate, after `short2` | opacity to 0, `short2`, standard accelerate |
| The FAB's width | grows, `medium4`, emphasized decelerate                       | shrinks, `short4`, emphasized accelerate    |

## The selection's color

Asked for by the owner on 3 December 2026. Implemented in `src/styles.ts` (`motion.selectedContainer`), Home's view
and Products' view.

A row selected, and the bar that turns contextual, take `secondaryContainer`, and lose it when deselected. The color
fades, on the row and on the bar together, instead of changing at once.

1. **The color is a layer's opacity.** `PlatformColor` is not a value that can be mixed, as with the bar's scroll. A
   layer of `secondaryContainer` lies over the surface of each row, and over the bar's two rows, above the scroll's
   `surfaceContainer`. Its opacity is 1 while selected and 0 otherwise.
2. **The platform drives it, with Reanimated's CSS transition on the opacity.** The start, the end and the duration
   are known when the selection changes. The state keeps no phase: the view gives the opacity, and the transition
   that the new value names. A transition starts from the opacity drawn, so a row deselected in mid-fade turns back
   from where it is, where an entering and an exiting animation would jump. An element drawn anew takes its opacity
   at once.
3. **The row's layer lies under its `Touchable`.** Android draws Gesture Handler's ripple as the item's background:
   a layer inside it would cover the ripple.
4. **The text, the avatar's check and the bar's icons change at once.** `onSurface` and `onSecondaryContainer`
   read on both containers. The error's and `onSurfaceVariant`'s supporting text, back at once on a row deselected,
   read below 4.5:1 on the fading container in the dark scheme, for the `short3` of the fade.

| What                     | Selected                                       | Deselected                                     |
| ------------------------ | ---------------------------------------------- | ---------------------------------------------- |
| The container of a row   | opacity from 0 to 1, `short4`, standard decel. | opacity from 1 to 0, `short3`, standard accel. |
| The container of the bar | the same, with the rows                        | the same, with the rows                        |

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
2. **Out of the app, Android's own preview.** The button is the app's only while it is observed, as the
   `BackButton` service says: while no program takes the press, the platform leaves the app. Android has to know it
   before the gesture starts, and not at the press: it previews the way out only for a window with no callback of
   its own (fact 3). So holding and releasing the button reach the platform. The adapter's `hold` registers the
   app's callback, and its `release` takes it away. React Native's own callback, always there, is removed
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
   `reactActivityDelegate.onBackPressed()` there sends the press to the adapter: over a page, over Home's menu and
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

Seen on 2026-10-30, on the same image and on Vulkan, for Home's rows (in a build with every token and the settling
timer ×10, then at the real speed):

- **A row leaving (verified).** Deleted in the middle of the list, it fades and its frame covers it from the
  bottom, while the row under it rises in step. Two rows apart close their places at once.
- **A row arriving (verified).** Put back by "Undo", it opens its place at the end of the list as it fades in, and
  ends at its full height and opacity.
- **The last rows (verified).** Deleting every row fades the whole list over the empty state. "Undo" brings the
  rows back opening, over the empty state that fades out under them. The rows' surface hides the part of the disc
  they cover, for the 200 ms of the fade.
- **The frames (measured).** Three deletions and undos, at the real speed: a median of 7 ms, the 90th percentile
  15 ms, 9 frames out of 138 over 16 ms.

Seen on 2026-10-30, on the same image, for Home's top app bar and FAB (a debug build, on the reference screen at a
font scale of 1.3, with seven, then twelve products, at the real speed):

- **The two shapes (verified).** At rest, the headline "Fridgy" and "7 items" lie under the small bar's icon, on
  the surface. Scrolled past it, the small bar holds "Fridgy" and "7 items" on `surfaceContainer`. A fling back to
  the top expands it again. The selection's bar takes both shapes, in `secondaryContainer`.
- **The fades (verified).** Halfway through a drag, the headline is half faded as it rises, the small title only
  begins to show, and both rows have begun to darken, as one surface.
- **The snap (verified).** Released halfway with no speed, the list went back to its top. Drags of 30dp and 60dp
  from the top, released with some speed, ended with the headline just out of view.
- **A fling from the top (verified).** On twelve products, it stopped with the headline just out of view, as
  decision 4 says.
- **A new screen and font (verified).** Collapsed on the reference screen at 1.3, then back to the emulator's own
  screen at 1.0: the list was drawn anew at its top, the bar expanded with one title, and the list scrolled and
  collapsed the bar again.

Measured on 2026-12-03, on a Galaxy S21 (Android 15, 120 Hz), in a release signed with the debug key, with 26
products. Each gesture was sent by `adb shell input swipe` three times, with `dumpsys gfxinfo` reset before each:

- **The bar's frames (measured).** A slow drag across the headline, up or down: 0.7 to 1.5% of the frames late, a
  median of 6 to 8 ms, the 99th percentile 12 to 14 ms. A fling from the top and the fling back: 1 to 3% late, a
  median of 9 ms, the 99th percentile 11 to 13 ms. No missed vsync in any run.
- **A late draw lags, and drops no frame (measured).** A drag in the middle of the list, under the collapsed bar,
  where the program draws nothing, lost as many frames (1.1 to 1.4%). Android's Settings, with the same gestures,
  lost 0.4 to 2.6%, at a median of 6 ms: Home's frames cost more, from its rows, and still meet the deadline.
- **The lag (seen).** The owner, on the same phone, saw no reason to change how the bar follows the scroll. So the
  scroll stays a message, and nothing moves to the UI thread.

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

Measured on 2026-12-04, on the same phone at 120 Hz, in a release signed with the debug key, with 26, 50, 100
and 200 products written by `bun run fill-storage` (`docs/testing.md`, "Many products"). The bar's gestures are
those above, three runs each; a page leaving is AddProducts opened by its FAB and closed by Android's back button,
five times:

- **The bar's frames, up to 200 products (measured).** A slow drag across the headline: 0.7 to 1.9% of the frames
  late, a median of 5 to 9 ms, the 99th percentile 10 to 20 ms. A fling from the top and back: 0.4 to 2.1% late,
  the 99th percentile 9 to 15 ms. A drag under the collapsed bar: 0.9 to 2.7% late, the 99th percentile 11 to
  21 ms. One missed vsync in all 36 runs, at 200. The medians grow from 5 to 9 ms with the rows, and still meet
  the deadline.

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
  drew no row. Such a draw took 2 to 12 ms of JavaScript with 26 products, and 2 to 11 ms with 200. A drag
  across the headline in 600 ms drew all twenty steps of the fade with either, and the scroll's start and end, in
  three runs each way. A draw whose list changed drew every row: 150 to 195 ms with 200 products. The list changes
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
- **A product added, as its page leaves (seen).** On the same phone, with 200 products, recorded at 15 frames a
  second: AddProducts sank over Home, then Home stood as it was for about 0.3 s, and the row opened its place after
  that, behind the clock's draw and the list's, each of every row.
- **Under a page (verified).** On the same phone, under AddProducts, EditProduct and About: the accessibility tree
  that a screen reader reads (`uiautomator dump --compressed`) holds nothing of Home, as it holds no row under
  Home's open menu, hidden the same way and checked with TalkBack on the emulator (`docs/testing.md`, 4 December
  2026). TalkBack itself was not driven over a page. Taps on AddProducts, over three of Home's rows, sent nothing.
  Home's snackbar, "Product deleted", stood still under AddProducts as it rose and as it sank, and did not rise
  again.

Seen and measured on 2026-12-04, on the same phone at 120 Hz and 450 dpi, for the design of "Home's rows" in a
list: scratch builds, not kept, with Home's `ScrollView` a FlashList 2.3.3 as decisions 5 to 11 tell. The motions were seen in
recordings of the screen: of a `dev` build with every token ×10, and of releases at the real speed. The figures are
of releases signed with the debug key, with 200 products, the JavaScript timed as above:

- **The rows in a list (measured).** The app's opening, four runs: 88 to 114 ms of JavaScript to the first
  layout effect, 130 to 148 ms to the end of its task, FlashList filling the screen in passes after it; no frame
  over 34 ms. Every row in a `ScrollView` took 510 to 530 ms, then a frame of 345 to 415 ms. A tick of the clock,
  which draws the mounted rows: 15 to 17 ms, for 150 to 195 ms with every row mounted. A draw of Home with no row drawn, at a step of the bar's
  fade: 2 to 8 ms. AddProducts leaving: 1 to 6 ms, then the clock's first tick, 15 to 16 ms.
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
  light flings lost 0.7 to 1.0% in the `ScrollView`, 0.8 to 1.6% keyed, 0.7 to 0.9% without the disc, and 0.6 to 0.9% recycled. With
  the exiting animation on each row and without it, the keyed rows lost 0.4 to 1.7% and 0.6 to 1.1%.
- **A cell is given to another row (seen).** A component around each row, in a `dev` build, logged its mounts and
  the ids it was drawn with. With 200 products 17 rows were mounted at the top. A product put back by "Undo" was
  drawn in the cell of a row pushed out of the window, under that cell's key. The row inside, keyed by its id, was
  mounted anew, and its entering animation played.
- **The rows' motion (seen).** A row deleted on screen closed its place while it faded, and the rows under it rose
  in step. Put back by "Undo", it opened its place as it faded in, and the rows under it moved down in step. A row
  deleted above the screen: the rows on screen rose by its height, from where they were. With FlashList's
  `maintainVisibleContentPosition` left on, they jumped down by a row first, and slid back. A product added on
  AddProducts was opening its place in the frame the page left the screen, recorded at 30 frames a second.
- **The cell is flattened (seen).** In the view hierarchy the children of the list's content were the rows'
  `Animated.View`s, each at its cell's `top`, with no view of the cell between.
- **The row that left (seen).** When the closed row leaves the data, 500 ms after the change, the rows under it
  moved by one physical pixel, once. FlashList rounds each height it measures to a pixel and keeps its layouts by
  index; at 450 dpi a row of 72dp is 202.5 px. Six selected rows in a column showed no seam between them.
- **The last rows (seen).** Three products deleted together faded over the empty state, drawn under them. "Undo"
  brought them back opening, over the empty state fading out. Before each row had its exiting animation, they
  vanished at once.
- **The headline and the snap (seen).** With 200 products: a drag released short of half the headline went back
  to the top, and one past half ended with the headline just out of view, under the small title, at a font of 200%
  too. At 200%, flings down and back up ended at the top under an expanded bar. With 10 products, four deleted under the
  collapsed bar left a list shorter than the screen: it was pulled to its top, and the bar expanded, with one
  title.
- **A recreated activity (seen).** The theme changed twice, with the list scrolled under a collapsed bar: each
  time the list was at its top under an expanded bar, with one title.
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
- **The rows' motion (seen).** A row deleted in the middle of the list closed its place as it faded, its frame
  covering it from the bottom, and the row under it rose in step. Put back by "Undo", it opened from the top as it
  faded in, and the rows under it moved down in step.
- **A list emptied while it is scrolled (seen).** Ten products, selected with the list scrolled to its end under a
  collapsed bar, then deleted: in the next frame recorded the list was at its top under an expanded bar, and the
  rows faded there together, over the empty state. "Undo" brought them back opening, over the empty state fading
  out.
- **A screen wider than a phone (seen).** On the emulator 640dp wide (`wm density 270`): the rows 480dp wide,
  centered, under the selection's color of the bar and the headline, from edge to edge.
- **TalkBack (seen).** With 30 products, from the first row, 26 swipes put its focus on the 27th row, and 31 on
  the FAB after the last, the list scrolling past the rows mounted. On an empty list the focus went from the
  headline to the empty state's title.
- **`minSdkVersion`'s image (seen).** On API 29: the list flung to its end under a collapsed bar, a row deleted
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
  view 0.21 ms. The draw and the GPU took 1 to 5 ms. Without the rows' exiting animation, the callbacks took as
  long.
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

Not yet seen:

- **What TalkBack says over the rows of the list.** Its focus was seen going a row at a time; its speech was not
  logged.
- **How the FAB's width moves at the real speed**, and its frames.
- **The selection's color fading on a phone.** On the emulator (API 37, release, Vulkan, 3 December 2026), screen
  captures every 70 ms caught the bar and the row halfway between the surface and `secondaryContainer`, in step,
  both when selected and when deselected, and a row's ripple drawn over its layer. Its feel is the owner's to judge.

- **The frames of AddProducts' and EditProduct's snackbars.** Each was seen standing on 2026-10-31, with the
  failures of `bun run failing-storage` ("The failure snackbars" in `docs/testing.md`); their rise was not caught.

- **The feel at the real speed.** Each motion was seen in frames of the slowed builds. At 400 ms and 200 ms the
  screenshots catch only the end: whether they feel right is the owner's to judge, on the emulator or a phone.
- **"Remove animations" on every motion but the scanner**, which alone was seen under it (above).
- **The frames of the motions on `minSdkVersion`'s image.** The release ran on API 29 on 2026-10-30
  (`docs/testing.md`): the pages opened and left, the rows opened, the selection's bar took its color and the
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

Home's rows, in a build that slows the motion: the rows under a row that closes rise in step with it, and never
jump ("Home's rows", decision 7).
