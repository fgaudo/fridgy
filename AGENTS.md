# Fridgy — guide for coding agents

What the app is and its commands are in [`README.md`](README.md); the source tree, a reading order and the
import boundaries are in [`src/README.md`](src/README.md). This file holds the rules that apply to every change.
Read "Known gaps" before working.

Procedures live in skills, plain Markdown that any agent or person reads, under `.agents/skills/`, and the design
of a feature in `docs/`. Read the one for the task before starting it:

| Before…                                                                                                                                      | read                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| adding a page or a child, changing how a parent declares one, or who hears the back button                                                   | [`add-program`](.agents/skills/add-program/SKILL.md)         |
| adding a service, an adapter or a migration                                                                                                  | [`add-service`](.agents/skills/add-service/SKILL.md)         |
| editing a view (a program's `.tsx`), `src/styles.ts`, a component of `src/material/`, the palette, or how a page keeps clear of the keyboard | [`views`](.agents/skills/views/SKILL.md)                     |
| building for Android, upgrading React Native, releasing                                                                                      | [`android-release`](.agents/skills/android-release/SKILL.md) |
| touching a date, a day or the clock                                                                                                          | [`docs/dates.md`](docs/dates.md)                             |

Before changing a program, read the runtime's guide, which the package holds at the version installed:
`node_modules/@fgaudo/effect-tea/skills/effect-tea/SKILL.md` says where each thing is, and the guide itself,
`site/guide/` in the package, is the library's specification. Its rules (intents instead of toggles, an operation
as a state that only its completion leaves, a message never rejected by its value, what an element gives as a
message the view fills, a view model that holds no function and shows less than `update` accepts and never more, one
state machine per concern with no derived data, a view that draws and never decides, `reject` for a message that
may arrive and a defect for one that cannot, when a program splits into children and by what, how a program's tests
are written) are rules of this app, and are not repeated here. Never patch the library from here: a change to it is
made in `github.com/fgaudo/effect-tea`, released and then upgraded to.

## Language

All code, comments, identifiers, commit messages and `.md` files are in **English**.

## Commits

A commit made with an AI agent ends with an `Assisted-by: <model>` trailer, never `Co-Authored-By`: the author
is the person who commits. A clear subject is usually enough: a body only says why, or what the diff and the docs
do not, never what they already describe.

## Tooling enforces a lot

Biome enforces the import boundaries ("Visibility" in `src/README.md`), in a test as in any other file, and
keeps test-only code (`*.test_*.ts`, `@fgaudo/effect-tea/testing`) out of bundles and relative imports short. The
typecheck enforces the strict typing of views (`dispatch` only takes the program's own messages) and the Effect
language service's rules (no `console`, `Date`, `Math.random`, `fetch` or timers inside Effect; hashed service
keys). Oxlint fails on a deprecated API. When one of them reports an error, the rule is intended: fix the code, do
not work around the check.

A rule is said to be enforced, here or in another document, only once its tool has been seen to fail on a breach
of it, tried in a scratch file that is not committed: a configuration that reads right proves nothing. A rule no
tool checks is a review's, and says so where it is written.

## Architecture rules

Every program has the same shape, whatever its depth: a folder holding `program.ts` and its tests, `view.tsx`
unless its parent draws its view model (the snackbar's), a module for each of its concerns once it is split (a `.ts`, or
a `.tsx` for a part of the view, as Home's `rows.tsx`), and `children/`. The root (`src/app`), a page (a child of the
root: Home, or the one page shown over it) and a child of a page are all such folders; "page" names a role in the UI,
kept by the root's state, not a kind of program. The root alone also has `programs/`, for a program two programs use.
The programs to copy are `src/app/children/home` and `src/app/children/about`.

- **Expected errors are typed, bugs crash.** Expected failures go through Effect's error channel
  (`Effect.tryPromise`, `Effect.try`; no `try/catch`, no bare Promises), and a subscription's failure is a
  message of its own. A violated invariant is a defect (`Effect.die`, or `Tea.defect(reason)` where the guide
  throws), never silenced, retried or turned into a message; crash reporting goes around `run`
  (`Effect.onErrorIf`) and never recovers from it. An invariant is the state's, kept by the run, never the
  view's: what a view draws, the motion and the hit-testing included, rules no message out, so a tap and an
  event raised for one are rejected, never a defect.
- **One global state, no local view state, no mutable singletons.** Effects only in commands and subscriptions:
  `update`, `makeViewModel` and views are pure. A view is a function of its view model: a program's `.tsx` holds no
  React component and calls no hook. What the platform keeps by itself (a list's scroll, a field's focus, a motion the
  program does not decide by) is left to it, and is no state of the app. So the rule of a view forbids neither a view
  drawn again only when its view model is a new one, nor a widget of `src/material/` that keeps what a widget of the
  platform keeps (the `views` skill, "Views").
- **A service says in its type how its data ends.** One value is an `Effect<A, E>`; values over time are a
  `Source<A, Done, E>` (`libs/source`), `Done` being `never` for one that never ends. Only on-going observation
  is a `Source`; a one-off read is an `Effect`.
- **Parts that read each other's state stay one program, however long**, split into modules by concern once it
  is large, as the guide's "Splitting a program" says: `add-products` (the name with its lookup, the scanner, the
  submission) and `home` (the list, the selection with the menu, the clock). A part with a state of its own, which the
  page reads only as a value it declares, if at all, is a child: the date (`programs/expiration`, whose `output` the
  page makes a product of) and the fridge (`add-products/children/fridge`, told each product added).
- **What a program needs from outside is the infrastructure's, and it asks for it as it is.** `src/app/` holds no
  service, adapter or layer but the root's. A store (`ProductStore`, `DateOrderStore`, in
  `src/infrastructure/storage/`) has one implementation, on `SqlClient`. What has alternatives is a service with an
  adapter for each: the platform's facts (`barcode-camera`, `haptics`, `keyboard`, `links`, `time-to-act`) and the
  lookup on Open Food Facts (`product-lookup`), which a test answers itself. The back button is no service: the
  platform asks at each press whether it is the app's, and only the current state can answer, so the entrypoint
  binds it to the root's view model (`src/infrastructure/back-button`), whose `back` a test sends. What runs nothing, a
  file of the build or a constant, is a module (`src/infrastructure/licenses`, `#package.json`), never a service. A
  program learns about writes from the storage's changes alone, never from what a write answers. A store takes a domain
  `Snapshot` and returns `UnvalidatedSnapshot`s, and never reads domain fields.
- **The domain decides what an entity is.** A new one is made with its `make` (`Product.make`), and a form
  lets the user submit only what `make` accepts, asking the domain's rules (`Product.canExpireOn`) rather than
  repeating them; the command carries the entity, valid by construction. `fromSnapshot` only reads stored data,
  and is more forgiving, so that what was stored can still be shown and deleted.
- **Shared things move up, never sideways.** The rules of an entity to `src/domain`; how things are done (the
  schema, how a product is written, a platform call longer than a line) to `src/infrastructure`. A program never
  imports a sibling; an adapter stays a thin wrapper on what backs it. A thing
  two programs have in common moves up when its truth lies outside them, so that a copy changed on its own
  would be a bug: a rule of the domain; a token of Material's (a color role, a size of the type scale, a
  duration), in `src/styles.ts`; a component whose look Material's spec or the app's design fixes (an icon
  button, a top app bar, a snackbar, a text field), in `src/material/`, as a function that draws it from its
  arguments and its handlers, and knows no view model. A page's composition moves up too when the design makes two pages
  one: the form of a product (`formPage`). Where they may legitimately differ (where a page puts its snackbar, how it
  composes its column), it is written twice, never shared through parameters that describe the caller; what Material's
  spec fixes may not differ, and is never written twice. The one
  thing of the app that moves up as it is, is a whole program: used by two programs, it lives in the root's
  `programs/`, whatever their depth, so that a third user elsewhere moves nothing. Each uses it as a child,
  through the modules at its root, never as fragments of view model or view. They are `snackbar` and `expiration`.
  Every program reaches one by `#app/programs/<program>/`.
- **One storage per setup; a released migration never changes.** Every store is written once, on `SqlClient`; the
  entrypoint provides the engine. A phone has run the migrations of its release, so a migration a release holds is
  never changed, and a fix is a new one. Until a release holds it, a migration is changed in place: between two
  releases the schema's changes go into the one migration the next release adds, never into a second. The
  `add-service` skill says how to tell which migrations are released.
- **Choices of the platform exist only in `src/entrypoints/` and in tests.** Shared code never branches on
  `process.env.NODE_ENV` or `Platform.OS`. `src/app/layer.ts` provides the stores; what has alternatives (the
  `SqlClient`, the `HttpClient`, every service with adapters) is left out of it, and the entrypoint imports the
  adapter it picks by its own module, as `src/app/user.test_support.ts` gives its own. Neither replaces a service
  by the order of a merge: a missing choice fails the typecheck.
- **`src/libs/` is generic**: no knowledge of the app. A branded type with a rule is a `Schema`
  (`Schema.Int.pipe(Schema.brand(…))`, `.check(…)`), with its type, `make` (an `Option`) and `makeUnsafe`
  (only for values valid by construction) derived from it; `Brand.make` only for a generic type,
  `Brand.nominal` for a brand without a rule. A constructor that converts its input first is named after it
  (`NormalizedString.fromString`). Export only what is used, plus a library module's intended API: no tool checks
  it, a review does.
- **Only what can be tested is supported.** Every dimension the app varies along has the value it is checked at,
  in the `android-release` skill ("What the app is checked on"): the Android version (`minSdkVersion`, the target
  SDK), the screen (the reference, 320dp wide, 640dp between the system bars, which every page fits without
  scrolling), the font, how many products, an activity recreated while a native resource is open, a screen
  reader, a screen wider than a phone, the direction of the layout. A value moves only as the skill
  says, checked in the emulator first, with the docs. What a user can reach and no check covers is not supported: it
  is a known gap until it is checked, or the app is kept from it.

## Tests

- What is checked where (the tests on every change, the app on the emulator), what each layer covers and why, is
  `docs/testing.md`. A check goes in the lowest layer that
  can make it.
- `bun:test` and fast-check property tests, in a `*.test.ts` next to the module. A property the code does not
  satisfy yet stays as `test.failing` with the bug in its name.
- A test's name says what it checks. When a change touches a test, or what it tests, check that its name, its
  `describe` and its comments still say what the assertions check.
- Code used only by tests lives in `*.test_<kind>.ts` files (`test_arbitrary`,
  `test_support`): Biome lets only `*.test.ts` and other `*.test_*.ts` files import them, and `bun test` does
  not run them. Branded and domain types have a `*.test_arbitrary.ts` producing only valid values; generators
  are built from them, never from `*Unsafe` constructors.
- Every program's `program.test.ts` tests it as the guide's "Testing" says, with the helpers of `libs/testing/`;
  the root's tests act like a user (`src/app/user.test_support.ts`). Most use `rehearse`: the commands run over a
  database in memory, and no subscription runs, so the test writes what each would send. A few use `drive`, which
  runs the whole app. What a subscription sends is tested with its store or its program. A view is drawn without being rendered (`messagesSentBy`, `libs/tea-react/view.test_support.ts`): `bun test` cannot load
  React Native, whose modules the preload replaces with their names (`libs/testing/preload.test_support.ts`).
- Each store, and each implementation of a service that `bun test` can load, has its own test (`products.test.ts`,
  `date-order.test.ts`, `product-lookup.open-food-facts.test.ts`). An adapter of the platform is seen on the emulator
  instead (the `add-service` skill). What a test needs beyond the service comes from the storage's own test
  support (`products.test_support.ts`, `settings.test_support.ts`, `barcodes.test_support.ts`): reads and writes
  that only tests need never go into a service.

## Conventions

- Imports: relative within a part of the project and downwards (in the entrypoints and scripts, up to `../../`);
  another module or part through its alias, from the `imports` of `package.json` (`#app/…`, `#domain/…`,
  `#libs/…`, `#infrastructure/…`, `#styles`, `#material/…`), never through `tsconfig` paths.
- Effect modules as namespaces (`import * as Effect from 'effect/Effect'`), with `Arr`, `Opt`, `Req`, `T` for
  `Array`, `Option`, `Request`, `Tuple`. Unions with `Data.TaggedEnum`, matched with `Match`.
- A function that returns an effect made with `Effect.gen` is an `Effect.fn('Name')` instead, with what would
  follow it in a `pipe` as its further arguments; `Effect.fnUntraced` where it runs often. An effect that takes
  no arguments (a layer, a migration) stays an `Effect.gen`.
- Nothing deprecated, of any dependency, in code, tests or scripts: use what the deprecation names instead, and
  replace a use found in passing.
- A file a tool writes is never edited by hand: change what it is made from and run the tool again. Such a file
  is named `<name>.generated.<ext>` (`src/palette.generated.ts` and the Android project's `palette.generated.xml`,
  by `bun run update-palette`;
  the licenses' `licenses.npm.generated.json` and `licenses.android.generated.json`, in `src/infrastructure/licenses`,
  by `bun run update-licenses`
  and `bun run update-android-licenses`), and a new one is too; dprint and Biome skip them.
  The files whose name their tool fixes are the exception: the launcher icons (by `bun run update-assets`), and
  the icon fonts, `MaterialSymbolsRounded.ttf` and `TablerIcons.ttf` in the Android project's assets (by
  `bun run update-icons`, and not committed).
- Format only the files you changed (`bunx dprint fmt <files>`); CI checks the whole tree (`bunx dprint check`),
  which leaves out the Android resources and `assets/`.
- Comments only for what the code cannot say: a reason, an invariant the types do not show, a platform
  behaviour relied upon, a choice that would look like a mistake. Never a repetition of names, of the next
  line, of a type's shape or of this file. A design (a choreography, a layout, why a widget is Material's) is
  told once, in `docs/`; the code points at it and keeps only what it needs on the spot.
- A comment is written to be read once, at a glance: short sentences, one fact each, in the order the reader
  needs them; no chain of clauses hinged on colons and commas. A header comment names the concern and its
  states in two or three lines, no more: the behaviour is told where it lives, on the state, the message or
  the handler. A doc comment on a view function says what it draws and the one choice that is not obvious.
- No blank lines between the statements of a block; blank lines separate declarations, object entries of
  large tables (`update`'s handlers) and `describe`/`test` calls.
- Logging only where effects run: `error` for a bug right before the app dies, `warn` for a handled failure
  with its cause, `info` for rare events, `debug` for the detail of an operation. The run of
  the program logs nothing of its own. Commands carry `Effect.withLogSpan`.
- Documentation is part of the change: update `README.md`, `src/README.md`, this file and the skills when what
  they describe changes, and remove what is no longer true.
- A document says what is, and git what was. A design in `docs/` says what is drawn and why, with the facts it
  relies on and the day each was checked. When its subject is drawn again it is rewritten, never headed by a
  note, and it tells nothing of an earlier build.

## Known gaps (verify before working)

A known gap is something these documents say that is not so yet, or that nothing has checked: a rule the code does
not keep, a fact relied upon and never tried, a fault that stays. An item says what does not hold, and names the
step of `ROADMAP.md` that closes it when there is one; it is removed when it holds.

- TalkBack 17.0.0, the emulator image's, hears each letter typed in a name field, then the whole text "replaced"
  by itself: React Native writes a controlled `TextInput`'s whole text again at each key, and that TalkBack reads it
  as a replacement (the `views` skill, "Screen readers"). TalkBack 17.0.1 is said to have fixed it
  (react/react-native#48233, 27 July 2026; Google's issue 445102895): not checked here.
- With TalkBack, not yet tried: the scanner's attribution, "From Open Food Facts", reached as a link of its own, and
  a snackbar's "Undo" reached before the snackbar leaves (the `views` skill, "Screen readers";
  `docs/testing.md`, "Verified, and not").
- The scanner has read a code only on the emulator, through the host's webcam, on 30 October 2026
  (`docs/open-food-facts-lookup.md`, "Verified, and not"): a phone's own camera is not yet tried, nor a code read
  after an activity recreated with the scanner on.
- The date's order changes once it is written (`docs/edit-product.md`, "The date order's setting"): whether the key
  answers with no delay that is noticed is not yet tried on a phone, whose disk is slower than the emulator's.
- The clock is right within a second of the phone's wake (`docs/dates.md`): not yet tried on a phone off its charger,
  which alone sleeps deep. To try it, leave "Add products" open for a few hours across midnight, unlock, and at once
  type the number of the day before: yesterday is not offered.
- Within a user's reach, and checked by nothing (the `android-release` skill, "What the app is checked on"): more
  than 200 products.
- No release signed with the upload key has run yet. The release has run signed with the debug key, on the emulator
  (API 37 and API 29) and on a Galaxy S21.
- A long press that ends, or a tap on the menu button that arrives, just after a page has covered Home still selects
  the product, or opens the menu, under the page: the user finds it on the way back. It takes two fingers within a
  frame. Only the long press was tried on the emulator, by `adb`, whose taps may have come too late: it was not seen.
  Ruling it out would tell Home and its list that a page covers them, and draw them again as every page opens and
  closes.
- A view that enters could still stay unseen, by two faults of Reanimated open on 26 December 2026. With "Remove
  animations" on, it stays at opacity 0 if its layout changes just as it enters
  ([#12021](https://github.com/software-mansion/react-native-reanimated/issues/12021)): the scanner opened with the
  keyboard up, or the FAB. With the animations on, it stays partly transparent, or short of its
  place, if a draw comes just as its motion ends
  ([#12053](https://github.com/software-mansion/react-native-reanimated/issues/12053)). The scanner, opened so, was
  whole 10 times out of 10 in the `dev` build; the FAB's case and #12053 were not tried ("Any time" in `ROADMAP.md`).
- After a change of the font size with the app open, React Native lays pages out with the text measured at the old
  size until the process ends: a page scrolls a little, or cuts its last row (the `android-release` skill, after
  "Supported screen sizes"). Not fixed from here.
- At a font of 200%, on the reference, the date's "No expiration" breaks inside its word ("No expir / ation"): it
  keeps the first half of its line (`docs/date-entry.md`), too narrow for "expiration". Nothing is cut, and the owner
  accepted it for the release of 6 December 2026.
