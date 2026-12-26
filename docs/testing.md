# Design: how the app is tested

Which checks the app has, what each covers and what none does, and why a release is checked where it is. How a test is
written is in [`AGENTS.md`](../AGENTS.md) ("Tests") and in the guide of the runtime,
`node_modules/@fgaudo/effect-tea/site/guide/`; the commands, and how the emulator is set up, in the `android-release`
skill. What the app relies on and nothing has checked yet is under "Known gaps" in `AGENTS.md`.

## Decisions

- **Layers, each for what the others cannot reach.** A check that a lower layer can make is never made in a higher one,
  which costs more and tells less.
- **The views are tested as functions, not rendered.** A test draws the view and calls every callback it holds
  (`messagesSentBy`), checking that it sends only what `update` accepts, and all of it. `bun test` cannot load React
  Native, whose modules are Flow: the preload replaces them with their names (`libs/testing/preload.test_support.ts`).
  What a view looks like is the emulator's to show.
- **The bundle is checked without Android's toolchain.** Metro's bundle and Hermes' bytecode of it can each fail on code
  the typecheck accepts: a module Metro cannot resolve, a syntax Hermes rejects (`import.meta`, which `babel.config.cjs`
  replaces). CI makes both on every push, in a few seconds.
- **The native side is compiled when what it is made from changes**: `android/`, a dependency or a spec. A build takes
  about ten minutes on GitHub's runner without Gradle's cache (4 December 2026).
- **The lowest Android is tested only when what differs between Android versions changes**: the insets, the back
  dispatcher, the permissions, the backup. Those change with `minSdkVersion`, with React Native and with its native
  modules, not with the app's pages.
- **A doubt about the platform is settled once**, in one emulator pass, written down (in the design that depends on it,
  or in the code's comment) and taken off "Known gaps". What the pass repeats at every release is only what a change of
  the app can break.

## The layers

| Layer                                                                | When                                                                                                     | Covers                                                                                                                                  | Does not cover                                                                            |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The tests (`bun test`, typecheck, lint)                              | every change                                                                                             | every program and what its view sends; the stores and the lookup; the domain; the root as a user                                        | the entrypoint, the native modules, op-sqlite, the bundle, a screen                       |
| The bundle check (`bun run bundle`)                                  | every push (CI)                                                                                          | that Metro and Hermes make a bundle of both entrypoints; that the npm licenses and the palette's files are up to date                   | running it                                                                                |
| The Android build (`./gradlew assembleDebug`)                        | a change of `android/`, a dependency or a spec (CI), for x86_64                                          | that the app's native modules, the codegen, the autolinking and the Gradle scripts compile                                              | the other architectures, R8 and a release's build types; running it                       |
| The storage's check (`bun run storage-check`)                        | before a release, and after a change of op-sqlite's client, of op-sqlite, of Effect or of the migrations | on the device `adb` reaches, that op-sqlite reads back a write, tells every list of it, and fails as an error a write with no room left | what the stores' own tests check, on wa-sqlite                                            |
| The daily check of Open Food Facts (`bun run open-food-facts-check`) | every day (CI), and from the Actions tab                                                                 | that the live server answers six products as the app reads them, and that the taxonomy of the food groups is the one the mapping reads  | the app, the cache, a product other than the six, the search endpoint                     |
| The emulator, on the target image                                    | before a release, by hand                                                                                | the release as a user runs it: what is drawn, on the reference screens and at 200%, and what only Android has                           | the lowest Android, unless `minSdkVersion`, React Native or a native module changed since |

### The bundle check

`bun run bundle` writes Metro's bundle of `src/entrypoints/native.tsx` into `out/`, and CI compiles it with the
`hermesc` that React Native ships. CI does the same for `src/entrypoints/storage-check.tsx`, which `bun run bundle`
leaves out. It runs nothing: a module that fails when it is loaded (a global Hermes lacks, read at its top) passes it,
and shows on the emulator.

### The Android build

`.github/workflows/android.yml` builds the debug APK for x86_64, on the changes above and from the Actions tab. It runs
nothing, and builds neither the release nor `storageCheck`, which are built only by hand.

### The storage's check

Every test runs on wa-sqlite, and the phone on op-sqlite, through a client written here
(`src/infrastructure/storage/sqlite.op-sqlite.ts`). Two things of that client no test sees. Its update hook tells every
list of a write: without it, nothing on screen would change after one. Its `rollback` makes a write refused by a full
storage an error: without it, the app would crash.

`bun run storage-check` builds the check (`src/infrastructure/storage/check.ts`) as an app of its own, installs it on
the device `adb` reaches (`ANDROID_SERIAL` picks one of several) and starts it on an empty database. A product is added
with a category, edited and deleted, and a setting changed, each seen by the list open since the start. Then the
database is held at the pages it has (`PRAGMA max_page_count`), and two writes are refused: one that ends the
transaction by itself, and one that leaves it open. Nothing of either may stay, and with room again a write goes
through. The same check runs in `bun test`, on wa-sqlite. With the hook, or `rollback`, removed from the client it was
seen to fail (3 and 26 December 2026).

### The daily check of Open Food Facts

Every test of the lookup answers for the server: none reaches it. What the check asks, and the two ways it fails, is in
`product-category.md`, "The daily check". `--base-url` points the products' requests at another server:
`http://127.0.0.1:9` makes it fail as unreachable.

### The emulator, on the target image

A pass before a release, by hand, on the AVD of the target API, with the release build. Its checklist is in the
`android-release` skill ("The pass"), and holds what a change of the app can break. What is not on it and concerns
Android is a doubt to settle once.

### The failure snackbars

The storage on a phone does not fail on demand. `bun run failing-storage writes` gives the database of the app that
`adb` reaches triggers that make every write of a product or a setting fail, while reads still work. The app must be a
debug build: the script goes through `run-as`, which a release refuses. It stops the app, which is then opened again.
Then:

- add a product: `Couldn't add the product`, 16dp above the dock's buttons, which do not move, the name and the digits
  kept;
- edit a product and save it: `Couldn't save the product`, in the same place;
- pick another date order, on either page: `Couldn't save the date order`, the order's key and the digits as they were;
- select a product on Home and delete it: `Couldn't delete the products`.

With `writes-but-deletes`, a deletion goes through and its "Undo" fails: `Couldn't put the products back`. `off` removes
the triggers. `This product no longer exists` cannot be reached at will: only a tap on a row drawn between a deletion's
end and the storage's change opens a product that is gone. The tests cover it, the edit page's and the root's.

### Many products

`bun run fill-storage 200` replaces the products of the debug build on the device `adb` reaches with 200 others: names
of every length, each category and none, days from five ago to two months ahead, one in seven without a day, entered up
to 200 days ago, so that Home's groups are all seen. It goes through `run-as`, and stops the app. Frames are measured on
a release: one signed with the debug key (the `android-release` skill, "The emulator"), installed over the debug build
by `adb install -r`, keeps the products. Then `adb shell dumpsys gfxinfo net.gaudo.fridgy`, reset before each gesture.

Home's rows, recycled, are checked by fast flings recorded on the phone (`docs/motion.md`, "A fast fling, recycled"): no
frame read back has a band of the list empty a row tall where the list has rows. A fling of the owner's hand is the last
word.

What a later choice compares with is in `docs/motion.md`, "Measured". Home's row with the category's disc and the time
left, before it had its pill and was recycled, on 5 December 2026, by the flings of its "A fling": on the Galaxy S21 at
120 Hz, 0.31 to 0.77% of the frames late, the 99th percentile 17 to 20 ms; on the emulator (API 37, Vulkan at 60 Hz),
0.16% late, the 99th percentile 16 to 21 ms.

**The JavaScript**, which draws before a frame mounts what it drew, does not show in the frames, and with many rows it
is the larger part. A scratch build, never committed, times it in `#libs/tea-react/renderer.ts`: the view given to
`Draw` is wrapped in one that reads `performance.now()`, calls the view, and returns what it drew inside a component
whose layout effect logs the time since (`adb logcat -s ReactNativeJS`): React's render and Fabric's commit and layout,
for each state drawn. A `setTimeout` of 0, set as the view is called, logs when the draw's task ends; a number on each
draw tells apart those that follow each other.

**What the UI thread does in a late frame** is seen in a trace. Android records the app's own sections only for a build
that may be profiled: a scratch build adds `<profileable android:shell="true" />` to the manifest's `application`. Then
`adb shell "atrace -a net.gaudo.fridgy -b 32768 -t 9 view gfx input sched freq > /data/local/tmp/fling.trace"`, the
gestures sent meanwhile, and the file pulled: text, one line for each section's start and end. React Native's
(`MountItemDispatcher::mountViews`, `SurfaceMountingManager::createViewUnsafe(<view>)`) are nested in the
Choreographer's `animation`. `dumpsys gfxinfo net.gaudo.fridgy framestats` splits each of the latest frames into its
phases, but adds to the load: the share of late frames comes from runs without it.

### The lowest Android

The same pass, on the AVD of `minSdkVersion`, after a change of `minSdkVersion`, of React Native or of a native module,
and after the first release of each of those. Its result is written in the commit that made the change.

## Verified, and not

The last whole pass, or the last time each was seen, and what was not:

- **The target, API 37**: the release's pass on 29 October 2026, the font at 200% with the keyboard on 31 October, and
  the pages as they are now, on one screen, on 3 December, on the debug build and, for the sizes, on a release and on
  the owner's phone. On 26 December, on the release, part of the pass: the flow of adding, editing and deleting, the two
  themes, 200%, the scanner refused and allowed, a turn, a fold and a narrow window.
- **The lowest, API 29**: the release's pass on 30 October 2026, with the scanner's permission, which API 29 asks as
  "allow" or "deny" alone. Since then, only what a change touched, last on 26 December.
- **The failure snackbars**: 26 December 2026, a failed add, save and deletion. The date order's and the failed "Undo"'s:
  31 October.
- **The storage's check**: 26 December 2026. With `/data` full (files made by `fallocate` in `/data/local/tmp`, in a
  loop, since Android frees some space by itself), a deletion says `Couldn't delete the products` and the app opened
  again lists every product (25 December).
- **The daily check**: 5 December 2026, from a development machine and on a runner; with an expectation made wrong it
  failed as changed.
- **TalkBack 17**: 4 December 2026, on Home, its menu and its selection, AddProducts, EditProduct and About. Not seen: a
  lookup's attribution, and a snackbar's "Undo" reached in time ("Known gaps" in `AGENTS.md`).
- **The scanner across a recreated activity**: 4 December 2026 (`open-food-facts-lookup.md`, "Verified, and not"). Not
  seen: a code read after it.
- **The dock over the keyboard**, in every case of the skill's list: 26 December 2026, on API 37 and API 29, and on the
  tablet through a turn.
- **Rows no version writes**: 26 December 2026. Products created in the years 12026 and before 0 are listed as "Not a
  valid product" and can be deleted; a name of a direction mark alone reads "Undefined name".
- **The clock moved a day ahead and back** (`adb shell cmd alarm set-time <millis>`) with "Add products" open: 26
  December 2026, the days offered follow within 1.3 seconds. Not seen: a phone's deep sleep ("Known gaps" in
  `AGENTS.md`).
- **The app in Arabic**: 26 December 2026, on the release: nothing is mirrored, and names in Arabic and Hebrew are drawn
  whole, or end in an ellipsis on a row too narrow.
- **The tablet and the foldable**: 4 December 2026, every page and state of the `android-release` skill's list, on the
  release, with 30 products.
