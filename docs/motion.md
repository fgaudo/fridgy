# Design: motion on React Native

Implemented on 2026-10-30, in `src/app/view.tsx` (the pages) and `src/app/children/home/view.tsx` (the menu), and
seen in the emulator the same day (see "Verified, and not"). Read [`AGENTS.md`](../AGENTS.md), the `views` skill
("Motion") and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing it.

This document tells how the app moves: how a page enters and leaves, how Home's menu opens and closes,
AddProducts' scanner, the snackbars, Home's rows, its top app bar and FAB, the selection's color and the date entry's
toggles. A motion not told here is designed here, or in a doc of its own, before it is drawn ("Later").

AddProducts and EditProduct are Material's full-screen dialogs: a task opened over the page, closed with "×". About
is a page of its own, with a back arrow: Material's shared axis, on Y. Home is kept under the page that opens until
that page covers it, so the page never rises over nothing. What enters decelerates, over `medium4`; what leaves
accelerates, over `short4`.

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
3. **The root animates the pages; a page draws itself whole, as today.** The root wraps each page it draws in an
   `Animated.View` that fills the screen and carries the page's entering and exiting animations. Which page plays
   which motion is a matter of which page is shown: "page" is a role that the root's state keeps, so it is in the
   root. A page's view stays unaware of the motion. The wrapper is keyed by the page's name and its instance.
4. **Pages over Home are drawn in a layer above Home's.** The root draws two layers that fill the screen, Home's
   under the others'. A leaving element keeps its place in the native tree, under the element drawn in its place,
   whatever its `zIndex`: drawn as siblings, About left under Home, and its exit was never seen. In its own layer, a
   page leaving to Home stays above it. The layers are `collapsable={false}`: Fabric drops a view that only lays
   out, and the pages were siblings again.
5. **Home's view animates its menu.** The menu is drawn in an `Animated.View`, with its scale's origin at its top
   right (`transformOrigin`). The scrim has no motion: it is invisible.
6. **Durations, curves and springs are Material's tokens, in `src/styles.ts`.** A view names a token
   (`duration.medium4`, `easing.emphasizedDecelerate`), never a number of milliseconds. The tokens are written in
   `src/libs/material/` (`durations.ts`, `easing.ts`, `springs.ts`), with no React Native, so that a program's timer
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
| Home                     | no motion                                                               | opacity to 0 in `short1`, after a delay of `medium4`        |
| Home's menu              | from opacity 0 and scale 0.8, `medium4`, emphasized decelerate          | to opacity 0 and scale 0.8, `short4`, emphasized accelerate |

Every motion moves `transform` and `opacity` only, which Android composes without laying the page out again. The
dialogs are two worklets of the app, on `translateY`, by the window's height that Reanimated gives when the movement
starts. Reanimated's `SlideInDown` and `SlideOutDown` move the view in the layout instead (`originY`), and laid the
page out on every frame. About rises with `FadeInUp`, from the initial values it is given, and sinks with
`FadeOutDown`, by Reanimated's 25dp: a `Keyframe` would give 30dp, for a difference no one sees. `FadeOut` takes a
delay. The menu is a `Keyframe`, for the scale from 0.8.

Home enters with no motion: going back, it is drawn at once under the page that leaves over it. The page's own
leaving uncovers it.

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
5. **What a page draws is not played again by the page's own entrance or exit.** The root wraps each page in
   Reanimated's `LayoutAnimationConfig`, with `skipEntering` and `skipExiting`. By default, a removed subtree plays
   the exiting animations of the elements in it: Home's snackbar would fade out as Home is held under a dialog, and
   would rise again as Home comes back.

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

Designed on 2026-10-30, after the scanner and the snackbars. Implemented in
`src/app/children/home/children/products/view.tsx`.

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
4. **A row arriving opens its place even as Home enters.** Home is drawn anew when the page over it leaves, and the
   root skips the entering animations of what a page draws as it enters. A product added in AddProducts arrives
   while AddProducts sinks back. So the list is wrapped in its own `LayoutAnimationConfig`, which does not skip
   them: only a row the model says is arriving has an entering animation.
5. **The list and the empty state are layers.** The empty state is drawn in a layer at the top of the scroll's
   content, and the list in a layer above it, both `collapsable={false}`, as the root's pages are. The list leaving
   fades over the empty state. The empty state leaving fades under the rows put back, which cover it as they open.

### The choreographies

| What                      | Enters                                                        | Leaves                                                     |
| ------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| A row                     | from height 0 and opacity 0, `medium4`, emphasized decelerate | to height 0 and opacity 0, `short4`, emphasized accelerate |
| The rows under it         | move down, `medium4`, emphasized decelerate                   | move up, `short4`, emphasized accelerate                   |
| The list, the empty state | no motion                                                     | opacity to 0, `short4`, emphasized accelerate              |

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
   Home itself is drawn anew when a page over it leaves, and its list started at its top under a bar still
   collapsed (seen on a phone, 30 October 2026). So the end of a scroll sends where the list rests (`ScrollEnded { offset }`), and
   the list is drawn from there (`contentOffset`). Android scrolls to `contentOffset` whenever it changes, and it
   changes only to where the list already rests.
4. **Android snaps.** The list snaps to `[0, height of the headline]` (`snapToOffsets`, with `snapToEnd` off), so
   that a scroll never ends with the headline cut, nor the fades halfway. No command scrolls. The price: a fling released before the
   headline is gone stops where the headline is gone, as React Native's snap clamps it there (`flingAndSnap`).
   A second fling scrolls on. A short list that cannot scroll as far as the headline rests where it ends.
   Felt on a phone on 2026-10-30 and kept: released past half the headline the bar collapses, though the small
   title, which fades in late, has barely begun to show.
5. **The color is a layer's opacity.** `PlatformColor` is not a value that can be mixed, so a layer of
   `surfaceContainer` lies under the content of both rows, the small bar and the headline, which are one surface.
   Its opacity follows the collapse.
6. **The selection's bar has the same shape.** Its title, "2 selected", is the headline in the list, and the small
   title once the headline is gone. The headline and the bar take the selection's `secondaryContainer`, at rest and
   scrolled. Its color fades in and out with the rows' ("The selection's color", below).
7. **The FAB loses its label from the drag to the end of the momentum.** `onScrollBeginDrag` sends
   `ScrollStarted`, and `onMomentumScrollEnd`, which Android sends after every touch, even without a fling,
   sends `ScrollEnded` with where the list rests (decision 3). The label fades. The FAB's width follows by a
   layout transition, which moves only the FAB.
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
   from where it is, where an entering and an exiting animation would jump. An element drawn anew (Home, as a page
   over it leaves) takes its opacity at once.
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

Designed on 4 December 2026, and not drawn yet: `ROADMAP.md` has its steps. Until they are done the pages are as
told above: Home is held under a page that opens only until the page covers it, and is drawn anew as the page
leaves.

Drawn anew, Home costs by the row. With 200 products the screen stands still for about a second before the page
sinks: 0.3 s while the JavaScript draws Home, then a frame of 0.6 to 0.75 s that mounts it ("Home drawn anew",
below). Two things are wrong, and neither remedy does for the other: Home is mounted at every return, and a
draw of Home whose list changed costs by the row whatever is on screen.

### Decisions

1. **Home stays mounted under the page over it.** The root draws Home's layer always, and the page over it in the
   layer above. A page that leaves uncovers a Home that is there: nothing is mounted, and the page sinks in the
   frame after the tap (2 ms of JavaScript in a scratch build, "Home kept mounted", below). Home neither enters nor
   leaves: its fade after `medium4` goes, and so does what it was held for. Android's predictive back, which
   shows the page under during the gesture, needs the same.
2. **Under a page, Home is there and nothing else.** It listens to nothing, as today, and the root still honours
   none of its requests. It is to take no touch, the page covering it whole with its surface, and to be hidden
   from a screen reader, its layer `no-hide-descendants`, as AddProducts' page is under its scanner: neither was
   tried.
3. **A Home that is not shown is not drawn again.** The bridge calls the root's view at every state, and each view
   its children's. Home's view is memoized (the `views` skill, "Views"): React draws it again only when Home's
   model is a new one, and the model is the same object while Home keeps its state. Drawn under a page at every
   key typed over it, Home would cost 140 to 160 ms of JavaScript with 200 products, where the key alone takes 14
   ("Home kept mounted", below).
4. **The rows are to be a list that mounts only what is near the screen, and that is a design of its own.**
   Keeping Home mounted ends the standstill. It changes nothing of what the app's opening costs, nor a draw of Home
   whose list did change: both grow with the rows. In a scratch build a FlashList made them the same at any count
   ("The rows in a FlashList", below). Its price is the rows' motion ("Home's rows"): a list that places its cells
   itself, and gives a cell to another row as it scrolls, has no row leaving in the flow, and wants to be told
   before a layout animation, by a call on its ref that a view cannot make. It comes after Home is kept mounted:
   the list then needs to be drawn from where it rests only when the activity is recreated.
5. **The list alone was not enough.** With the FlashList and Home still drawn anew, a page leaving kept up to four
   frames of 31 to 46 ms while it sank, as the list filled.
6. **The product's disc is cut on its own.** It is half of what a row costs to draw and to mount ("What a row
   costs", below), with or without the list.

## Verified, and not

Seen on 2026-10-30, on the emulator's API 37 image, in builds that slowed the motion (About's to 3 s, then every
token ×10), and at the real speed:

- **A leaving page is inert (verified).** A removed element cannot take new props, and needs none. A tap on About's back arrow while About sank over Home sent nothing. A tap
  on the place of Home's row, under the leaving About, did not open the row either. The program does not rely on
  it: a tap that did arrive would be for a visit of About that is over, which the library rejects.
- **About enters over Home, held under it (verified).** Home stays under About as it rises, with its menu, which
  Home's own leaving keeps as it was. Home's layer is under About's, and About's exit plays over the Home drawn
  again (decision 4).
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
- **The FAB (verified).** During a drag it is the icon alone, and it has its label back once the scroll ends.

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

Measured on 2026-12-04, on the same phone, in releases signed with the debug key, with 26, 100 and 200 products,
two or three runs each. A frame is taken from `dumpsys gfxinfo`'s `framestats`, from its intended vsync to its completion.
The frames do not see the JavaScript: a scratch build timed it, from the call of the root's view to a layout
effect of a component around what it returned, which is React's render and Fabric's commit and layout
(`docs/testing.md`, "Many products"). A page leaving is AddProducts closed by Android's back button:

- **Home drawn anew (measured).** As a page leaves, the JavaScript draws Home, then one frame mounts every row, and
  the screen stands still for both before the page sinks. The app's opening does the same, with more of it in
  the JavaScript:

  | Products | A page leaving: JavaScript | Its frame     | The opening: JavaScript | Its frame     |
  | -------- | -------------------------- | ------------- | ----------------------- | ------------- |
  | 26       | 62 to 69 ms                | 85 to 105 ms  | 160 to 195 ms           | 47 to 55 ms   |
  | 100      | 150 to 170 ms              | 305 to 380 ms | 315 to 320 ms           | 160 to 200 ms |
  | 200      | 295 to 305 ms              | 560 to 750 ms | 510 to 530 ms           | 345 to 415 ms |

- **A draw of Home (measured).** Home's list is Products' `list`, memoized: a draw of Home whose list did not
  change draws no row. Such a draw took 2 to 12 ms of JavaScript with 26 products, and 2 to 11 ms with 200. A drag
  across the headline in 600 ms drew all twenty steps of the fade with either, and the scroll's start and end, in
  three runs each way. A draw whose list changed draws every row: 150 to 195 ms with 200 products. The list changes
  at each tick of its clock, every 30 seconds while a product expires (a ring's freshness moves with the time), and
  twice more right after Home is drawn anew (its changes from the storage, the clock).
- **What a row costs (measured).** With 200 products, the JavaScript and the frame together, much the same at
  the opening and as a page leaves: about 900 ms as the row is; 440 to 480 ms without its disc; 850 to 900 ms
  with plain views for Reanimated's; 780 to 920 ms with a plain view for the `Touchable`; 340 to 390 ms with all
  three gone. The disc is half of a row. What in it costs was not told apart: its ring is an SVG, and the month's
  name is asked of `Intl` at every draw (`Day.format`).
- **Home kept mounted (measured, in a scratch build).** The root drew Home's layer always and the page over it in
  the layer above, and gave back the element it had drawn while Home's model was the same object. With 200
  products: a page leaving took 1.5 to 2 ms of JavaScript, and no frame over 30 ms before Home's next draw;
  AddProducts opening, 8 to 11 ms; a key of its keypad, 13 to 15 ms, its frames at a median of 9 ms. Without the
  memo each of them drew Home too, and took 140 to 160 ms. Shown again, Home was drawn twice, 125 to 160 ms each,
  and one of the two came with a frame of 100 to 115 ms as the page's exit ended: by which messages, and why the
  frame, was not looked into.
- **The rows in a FlashList (measured, in a scratch build).** The rows as they are, the headline as the list's
  header, Home drawn anew as today, and no motion looked at. With 200 products: the opening took 91 to 95 ms of
  JavaScript, and no frame over 31 ms; a page leaving, 8 to 17 ms, then up to four frames of 31 to 46 ms as the
  list filled; a draw of Home, 15 ms, and a drag across the headline drew all twenty steps of the fade.

Not yet seen:

- **How the FAB's width moves at the real speed**, and its frames.
- **The selection's color fading on a phone.** On the emulator (API 37, release, Vulkan, 3 December 2026), screen
  captures every 70 ms caught the bar and the row halfway between the surface and `secondaryContainer`, in step,
  both when selected and when deselected, and a row's ripple drawn over its layer. Its feel is the owner's to judge.

- **A row arriving as Home enters.** A product added in AddProducts should open its place as AddProducts sinks
  (decision 4 of "Home's rows"); the frames were not caught.
- **The frames of AddProducts' and EditProduct's snackbars.** Each was seen standing on 2026-10-31, with the
  failures of `bun run failing-storage` ("The failure snackbars" in `docs/testing.md`); their rise was not caught.
- **A snackbar under a page that opens or leaves.** `LayoutAnimationConfig` keeps it still (decision 5 of
  "AddProducts' scanner, and the snackbars"); no frame was caught with a snackbar standing as a page opened.

- **The feel at the real speed.** Each motion was seen in frames of the slowed builds. At 400 ms and 200 ms the
  screenshots catch only the end: whether they feel right is the owner's to judge, on the emulator or a phone.
- **"Remove animations" on every motion but the scanner**, which alone was seen under it (above).
- **The frames of the motions on `minSdkVersion`'s image.** The release ran on API 29 on 2026-10-30
  (`docs/testing.md`): the pages opened and left, the rows opened, the selection's bar took its color and the
  snackbar came, with nothing in logcat. Only the frames were not caught there, as they were on API 37.

## Later

Each of these is designed before it is drawn:

- Android's predictive back.

## What to check in the emulator

On the reference screens of the `android-release` skill, in both themes: each page entering and leaving, by its
button and by Android's back button, at normal speed and in a build that slows the motion (a page's taps are then
easy to try while it leaves). Home under a page as it rises, and never a frame of the surface alone. The menu,
opened and closed by a tap on its item and on the scrim. Then with "Remove animations" on: every motion
instant.
