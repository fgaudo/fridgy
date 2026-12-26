# Design: how the app is tested

Decided on 2026-10-28, for the WebView; redrawn on 2026-10-29 for React Native. This document says which checks
the app has, what each one covers and what none of them does, and why a release is checked where it is. How a test
is written is in [`AGENTS.md`](../AGENTS.md) ("Tests") and in the guide of
the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`; the commands, and how the emulator is set up, are in the
`android-release` skill. What it relies on and nothing has checked yet is under "Known gaps" in `AGENTS.md`,
not here.

## Decisions

- **Layers, each for what the others cannot reach.** The tests on every change cover the logic and what the
  views send; the bundle check covers what Metro and Hermes make of the code; the Android build covers what Gradle
  compiles of the native side; one pass in the emulator covers what is drawn and what only Android has. A check
  that a lower layer can make is never made in a higher one, which costs more and tells less.
- **The views are tested as functions, not rendered.** A view is a pure function of its view model, so its test draws
  it and calls every callback it holds (`messagesSentBy`), checking that it sends only what `update` accepts, and
  all of it. Nothing renders it: `bun test` cannot load React Native, whose modules are Flow, and the preload
  replaces them with their names. What a view looks like is the emulator's to show.
- **The bundle is checked without Android's toolchain.** Gradle compiles the JavaScript in two steps, Metro's bundle
  and Hermes' bytecode of it, and either can fail on code the typecheck accepts: a module Metro cannot resolve, a
  syntax Hermes rejects (`import.meta`, which `babel.config.cjs` replaces). CI makes both steps on every push, in a
  few seconds, without the NDK.
- **The native side is compiled when what it is made from changes.** The app's own native modules are Kotlin,
  built on the interfaces the codegen makes, beside the modules the autolinking takes from `node_modules`: none of
  it is in the bundle. Only a change of `android/`, of a dependency or of a spec breaks it, and a build takes about
  ten minutes on GitHub's runner without Gradle's cache (4 December 2026). So CI builds the debug APK for x86_64 in
  a workflow of its own, run on those changes only, and by hand.
- **The lowest Android is tested only when what differs between Android versions changes.** From Android 10 to the
  target, what differs is the system: the insets, the back dispatcher, the permissions, the backup. Those change
  with `minSdkVersion`, with React Native and with its native modules, not with the app's pages. So a release is
  checked on the target image; the lowest image is checked after a change of one of those three, and the result
  stays true until the next.
- **A doubt about the platform is settled once.** Whether a vibration feels like the constant it stands for,
  whether a backup restores the database: a fact of Android, checked in one emulator pass, written down (in the
  design that depends on it, or in the code's comment) and taken off "Known gaps". What the emulator pass repeats
  at every release is only what a change of the app can break.

## The layers

| Layer                                                                | When                                                                                                     | Covers                                                                                                                                                                                                                                                          | Does not cover                                                                            |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The tests (`bun test`, typecheck, lint)                              | every change                                                                                             | every program's transitions, commands and subscriptions; what every view sends; every store and the lookup on Open Food Facts through its own test; the domain; the root as a user, its commands over a database in memory and the whole app in a few scenarios | the entrypoint, the native modules, op-sqlite, the bundle, a screen                       |
| The bundle check (`bun run bundle`)                                  | every push (CI)                                                                                          | that Metro resolves every module from both entrypoints, that Hermes compiles the result, that the About page lists the bundle's packages, each under a license the app may ship with, and that the palette's files are what `scripts/palette.ts` makes          | running it                                                                                |
| The Android build (`./gradlew assembleDebug`)                        | a change of `android/`, a dependency or a spec (CI), for x86_64                                          | that the app's native modules, the codegen, the autolinking and the Gradle scripts compile, and that Gradle bundles the JavaScript                                                                                                                              | the other architectures, R8 and a release's build types; running it                       |
| The storage's check (`bun run storage-check`)                        | before a release, and after a change of op-sqlite's client, of op-sqlite, of Effect or of the migrations | on the device that `adb` reaches, that op-sqlite reads back a write, that its update hook tells every list of an insert, an update and a delete, and that a write with no room left fails as an error                                                           | what the stores' own tests check, on wa-sqlite                                            |
| The daily check of Open Food Facts (`bun run open-food-facts-check`) | every day (`.github/workflows/open-food-facts.yml`), and from the Actions tab                            | that the live server answers six products as the app's client reads them, each with its category, and that the taxonomy of the food groups is the one the mapping reads                                                                                         | the app, the cache, a product other than the six, the search endpoint                     |
| The emulator, on the target image                                    | before a release, by hand                                                                                | the release build as a user runs it: what is drawn, on the reference screens and at 200%, and what only Android has (the skill's list)                                                                                                                          | the lowest Android, unless `minSdkVersion`, React Native or a native module changed since |

### The tests on every change

What `AGENTS.md` "Tests" describes. They are the layer that grows with the app: a behaviour is specified here
first, and the layers above only confirm that the bundle and the platform carry it.

### The bundle check

`bun run bundle` writes Metro's bundle of `src/entrypoints/native.tsx` into `out/`, and CI compiles it with the
`hermesc` that React Native ships. CI does the same for `src/entrypoints/storage-check.tsx`, the entry of the
`storageCheck` build, which `bun run bundle` leaves out. It runs nothing: a module that fails when it is loaded (a global Hermes lacks,
read at the top of a module) passes it, and shows on the emulator.

### The Android build

`.github/workflows/android.yml` runs `./gradlew assembleDebug -PreactNativeArchitectures=x86_64` from a fresh
checkout, with Gradle's cache, on a push or a pull request that changes `android/`, `package.json`, `bun.lock` or a
spec (`Native*.ts`, `*NativeComponent.ts`), and from the Actions tab (`workflow_dispatch`). It compiles what no other check does: the app's
own Kotlin (`backbutton/`, `barcodecamera/`, `circularprogress/`, `keyboardinsets/`, `longpress/`), the interfaces the codegen makes
from the specs, the modules the autolinking links, and `build.gradle`. It runs nothing, and builds
neither the release nor `storageCheck`, which the emulator pass and the storage's check build.

### The storage's check

Every test runs on wa-sqlite, and the phone on op-sqlite, through a client written here
(`src/infrastructure/storage/sqlite.op-sqlite.ts`). Two things of that client no test sees. Its update hook is what
tells every list of a write: without it, nothing on screen would change after one. Its `rollback` is what makes a
write refused by a full storage an error: without it, the app would crash. `bun run storage-check` builds the
check (`src/infrastructure/storage/check.ts`) as an app of its own, the `storageCheck` build type, built as the
release is and beside the app and its data. It installs the app on the device or emulator that `adb` reaches
(`ANDROID_SERIAL` picks one when there are several) and starts it on an empty database. It fails unless every step
happens in time: a product added with a category, edited and deleted, and a setting changed, each seen by the list
open since the start. Then the database is held at the pages it has (`PRAGMA max_page_count`), and two writes are
refused: one that ends the transaction by itself, which the check sees, and one that leaves it open. The first is a
statement of the check's own: the stores' only one of that kind, a delete, takes no new page. Nothing of either may
stay, and with room again a write goes through. The same check runs in `bun test` on wa-sqlite, where it also fails on
an engine whose hook is off. The stores' whole tests do not run on the device: they need `bun:test`, and what they
check beyond the hook and the rollback is SQLite's, the same on both engines.

### The daily check of Open Food Facts

Every test of the lookup answers for the server: none reaches it. The app cannot tell that the API changed, since it
reports nothing. `bun run open-food-facts-check` asks the live server, through the app's own client and its own
mapping of tags (`scripts/open-food-facts-check.ts`), for the six products of `product-category.md`, "The daily
check", and reads the taxonomy of the food groups. It fails in one of two ways, and says which. Unreachable: a
request had no answer, a `429` or a `5xx` after three tries a minute apart. Changed: a product not found, or mapped
elsewhere, or a broad food group the mapping neither reads nor leaves out on purpose; each difference has a line.
`--base-url` points the products' requests at another server.

`.github/workflows/open-food-facts.yml` runs it every day, at 05:37 UTC, and from the Actions tab. It reads the
repository and writes nothing. A failed run is told by GitHub, by email, to whoever last changed its `cron`. The check
finds a change and repairs nothing: a phone keeps the mapping it shipped with until the next release.

### The emulator, on the target image

A pass before a release, by hand, on the AVD of the target API, on the reference screens, with the release build
(the `android-release` skill says how to build it and sign it with the debug key for the emulator: a debug build
runs the same bundle, but starts slower and draws React Native's red screen on an error). Its checklist is in the
skill ("The emulator"), and holds what a change of the app can break: the pages, the motions once they exist, the
colors of the states, the failure snackbars, the start and the splash, the system bars, the back button and its
gesture, the keyboard and the font at 200%, the long press, the scanner (its permission, its camera, a code read:
the app's native module does them, and the tests' scanner reads nothing by itself). What is not on it and concerns
Android (a module's behaviour, the backup, a setting of the system) is a doubt to settle once, listed under "Known
gaps" in `AGENTS.md` until it is.

### The failure snackbars

The storage on a phone does not fail on demand, so the programs' tests are the only automatic check of a
failure's snackbar. To look at them, `bun run failing-storage writes` gives the database of the app that `adb`
reaches triggers that make every write of a product or a setting fail, while reads still work. The app must be a
debug build: the script goes through `run-as`, which a release refuses. It stops the app, which is then opened
again. Then:

- add a product on the page that adds products: `Couldn't add the product`, 16dp above the dock's buttons, which does not
  move, the name and the digits kept;
- edit a product and save it: `Couldn't save the product`, 16dp above the dock's buttons;
- pick another date order, on either page: `Couldn't save the date order`, the order's key and the digits as they were;
- select a product on Home and delete it: `Couldn't delete the products`.

With `writes-but-deletes`, a deletion goes through and its "Undo" fails: `Couldn't put the products back`.
`off` removes the triggers. `This product no longer exists` cannot be reached at will: nothing else writes while
the edit page is open, and only a tap on a row drawn between a deletion's end and the storage's change opens a
product that is gone. The tests of the edit page's `Gone` state cover it, and the root's, which taps so.

### Many products

Home is checked with 200 products (the `android-release` skill, "What the app is checked on"). `bun run
fill-storage 200` replaces the products of the debug build on the device `adb` reaches with 200 others: names of
every length, each category and none, days from five ago to two months ahead, one in seven without a day, entered up
to 200 days ago, so that Home's groups are all seen. It goes through `run-as`, as
`failing-storage` does, and stops the app. Frames are measured on a release: one signed with the debug key
(`android-release`, "The emulator") has the debug build's application id and key, and `adb install -r` of it over
the debug build keeps the products. Then `adb shell dumpsys gfxinfo net.gaudo.fridgy`, reset before each gesture,
as `docs/motion.md` says.

Home's rows, recycled, are checked by fast flings recorded on the phone (`docs/motion.md`, "A fast fling,
recycled"): `adb shell screenrecord` writes each frame, and no frame read back has a band of the list empty a row
tall where the list has rows. A fling of the owner's hand is the last word, since the fault it checks was seen
under a finger.

Home's row with the category's disc and the time left in its trailing text, measured on 5 December 2026 with 200
products, in releases signed with the debug key, by the flings of `docs/motion.md` ("A fling"), three runs each: on
the Galaxy S21 at 120 Hz, 0.31 to 0.77% of the frames late, the 99th percentile 17 to 20 ms, one vsync missed in
all three; the disc with the day and the month lost 0.43 to 0.80%, at 16 to 19 ms ("The disc on the phone"). On the
emulator (API 37, the reference screen, Vulkan at 60 Hz), 0.16% late in each run, the 99th percentile 16 to
21 ms, no vsync missed.

The frames do not see the JavaScript, which draws before a frame mounts what it drew: with many rows it is the
larger part, and a draw that makes no frame late still shows late. A scratch build, never committed, times it in
`#libs/tea-react/renderer.ts`: the view given to `Draw` is wrapped in one that reads `performance.now()`, calls the
view, and returns what it drew inside a component whose layout effect logs the time since
(`adb logcat -s ReactNativeJS`). That is React's render and Fabric's commit and layout, for each state drawn. A
`setTimeout` of 0, set as the view is called, logs when the draw's task ends; a number on each draw tells apart the
logs of draws that follow each other.

What the UI thread does in a late frame is seen in a trace. Android records the app's own sections only for a
build that says it may be profiled: a scratch build adds `<profileable android:shell="true" />` to the manifest's
`application`. Then `adb shell "atrace -a net.gaudo.fridgy -b 32768 -t 9 view gfx input sched freq >
/data/local/tmp/fling.trace"`, the gestures sent meanwhile, and the file pulled: it is text, one line for each
section's start and end. React Native's sections (`MountItemDispatcher::mountViews`,
`SurfaceMountingManager::createViewUnsafe(<view>)`) are nested in the Choreographer's `animation`.
`dumpsys gfxinfo net.gaudo.fridgy framestats` splits each frame into its phases, but holds only the latest
frames: read during a run, it adds to the load, so the share of late frames comes from runs without it.

### The lowest Android

The same pass, on the AVD of `minSdkVersion`, after a change of `minSdkVersion`, of React Native or of a native
module, and after the first release of each of those. Its result is written in the commit that made the change.

## Verified, and not

- Verified on 2026-10-29, in the emulator on API 37: the debug build and the release (minified, signed with the
  debug key). Home, the selection and the deletion with "Undo", both steps of the page that adds products, the
  page that edits a product, About, Android's back button on each page and out of the app. The pass found two
  bugs, fixed the same day: the vibrations needed `VIBRATE`, which Capacitor's plugin had declared, and a refused
  vibration crashed the app; the FAB stood under the navigation bar.
- Verified on 2026-10-30, in the emulator on API 29, `minSdkVersion`'s Google Play image for x86_64: the release
  build (minified, signed with the debug key). Home, the page that adds products, the scanner (the permission,
  which API 29 asks as "allow" or "deny" alone, the camera opening, the preview drawn under the app's own views),
  the selection and the deletion with "Undo", the page that edits a product, About's list, Android's back button
  on each page and out of the app. The storage opened again after a recreated activity. Nothing in the app's
  logcat; the migration ran. The pass found no bug of its own, and showed that AddProducts' buttons stand under
  the keyboard there too.
- Verified on 2026-10-31, in the emulator on API 37, with the debug build and `bun run failing-storage`: each
  failure's snackbar of "The failure snackbars". The pass found one bug, fixed the same day: on the first step of
  the page that adds products, the snackbar covered the scan FAB.
- Verified on 2026-10-31, in the emulator on API 37, with the release build: both reference screens, the font at
  200% and the keyboard open on each field. On 320×712dp the second step of the page that adds products scrolls by
  10dp and the page that edits a product by 14dp, of the 14dp that the profile's cutout takes: both fit the
  reference. The pass found three bugs at 200%, fixed the same day: the day and month spilled out of a product's
  disc; the label of an outlined field covered its text; on the first step of the page that adds products, its two
  docked buttons left the name 13dp under the app bar, with the keyboard open.
- Verified on 2026-12-03, in the emulator on API 37, with the debug build, on the reference and at 200%, in both
  themes: the page that adds products on one screen (`add-products.md`), a name typed with the keyboard open, one
  day offered and two, a product added with a date and without, the acknowledgement taking every touch, the back
  button during it, a failed add with `bun run failing-storage`; and the page that edits a product, at the date's
  new sizes. Both fit the reference with no scroll. The pass found three bugs, fixed the same day: a day offered was
  2dp taller than its 44dp; at 200% the keypad's rows shrank under their keys and overlapped; the hint over the keys
  kept the label of the digits it replaced, for a screen reader. Not seen: a scan and its lookup, which the
  emulator's camera cannot read without a webcam.
- Verified on 2026-12-04, in the emulator on API 37, with the debug build and TalkBack 17, on the reference: what
  the `views` skill's "Screen readers" says, on Home, its menu and its selection, AddProducts, EditProduct and
  About. The pass found and fixed: the backspace's clearing and a row's selection could not be asked for; a snackbar,
  and the digits typed, were not heard; Home's menu item was out of reach, and the scrim said "Unlabelled"; a field
  was read by its label instead of its text. Not seen: the attribution of a lookup, and a snackbar's "Undo" reached
  in time ("Known gaps" in `AGENTS.md`).
- Verified on 2026-12-03, in the emulator on API 37, with `bun run storage-check`: the check passes on op-sqlite,
  and with the update hook removed from `sqlite.op-sqlite.ts` it fails at its first write.
- Verified on 2026-12-05, in the emulator on API 37, with `bun run storage-check`: the check passes with the
  column `category` in the first migration, its product written and read back with a category.
- Verified on 2026-12-26, in the emulator on API 37: the storage's check passes with the expiration in the product's
  row. With `rollback` removed from `sqlite.op-sqlite.ts` it fails at the dates refused with no room left, and with one
  that does nothing at the list read after the refusals.
- Verified on 2026-12-25, in the emulator on API 37, with the debug build and `/data` full
  (files made by `fallocate` in `/data/local/tmp`, in a loop, since Android frees some space by itself), a product
  deleted on Home says `Couldn't delete the products`, where without `rollback` the app crashes; closed and opened
  again on the full storage, the app lists every product, and with space again the deletion goes through.
- Verified on 2026-12-05, with `bun run open-food-facts-check` from a development machine: it passes against the
  live server; with Nutella expected as `drinks` it fails as changed and names it; with
  `--base-url http://127.0.0.1:9` it fails as unreachable after two minutes. The same day, the workflow run from
  GitHub's Actions tab passed on a runner, with no request limited.
- Verified on 2026-12-04, in the emulator on API 37, with the release build: the scanner across a recreated
  activity, a change of the theme or of the font size with its camera on and with its permission's dialog up
  (`open-food-facts-lookup.md`, "Verified, and not"). The pass found two bugs, fixed the same day: the camera
  stayed closed, the frame black; and the permission's answer was lost, so the scanner never opened again until
  the app restarted. Not seen: a code read after it, which the virtual scene cannot show.
- Verified on 2026-12-26, on the reference, in the emulator on API 37 and on API 29: the dock follows the keyboard on
  both pages that have a field, in every case of the skill's list ("The emulator"), by the bounds of its button and of
  the keyboard. All of it on the debug build, and a change of the theme on the release too. On the tablet, API 37, the
  dock follows it through a turn with the keyboard up. The build before, whose inset came from a library's events,
  left the dock in mid-screen after a change of the theme.
- Verified on 2026-12-26, in the emulator on API 37, with the debug build, on rows written into its database: products
  created in the years 12026 and before 0, and at the end of 9999, are listed as "Not a valid product", and one was
  deleted; those created on the first and the last instant allowed are listed, and the first opens on its page. A name
  of a direction mark alone reads "Undefined name". With "Add products" open and `26` typed on 26 December, the clock
  moved a day ahead (`adb shell cmd alarm set-time <millis>`) offers 26 January within 1.3 seconds, and moved back
  offers today again. Not seen: a phone's deep sleep ("Known gaps" in `AGENTS.md`).
- Verified on 2026-12-26, in the emulator on API 37, on the reference, with the release build and the app in Arabic:
  Home, its menu and its selection, the page that adds products, the page that edits a product and About read from left
  to right, the keypad 1 2 3, and products named in Arabic and Hebrew are drawn whole, or end in an ellipsis on a row too
  narrow. The build before, with `supportsRtl="true"`, mirrored them.
