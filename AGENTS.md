# Fridgy — guide for coding agents

The rules that apply to every change. What the app is and its commands are in [`README.md`](README.md); the source tree,
a reading order and the import boundaries in [`src/README.md`](src/README.md). Read "Known gaps" before working.

Procedures are skills, plain Markdown under `.agents/skills/`; the design of a feature is in `docs/`. Read the one for
the task before starting it:

| Before…                                                                                                                                      | read                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| adding a page or a child, changing how a parent declares one, or who hears the back button                                                   | [`add-program`](.agents/skills/add-program/SKILL.md)         |
| adding a service, an adapter or a migration                                                                                                  | [`add-service`](.agents/skills/add-service/SKILL.md)         |
| editing a view (a program's `.tsx`), `src/styles.ts`, a component of `src/material/`, the palette, or how a page keeps clear of the keyboard | [`views`](.agents/skills/views/SKILL.md)                     |
| building for Android, upgrading React Native, releasing                                                                                      | [`android-release`](.agents/skills/android-release/SKILL.md) |
| touching a date, a day or the clock                                                                                                          | [`docs/dates.md`](docs/dates.md)                             |

Before changing a program, read the runtime's guide: `node_modules/@fgaudo/effect-tea/skills/effect-tea/SKILL.md` is its
index, and `site/guide/` in the package is the library's specification. Its rules are rules of this app, and are not
repeated here. Its advice is followed too, except where this file or a skill says otherwise, or where the case it gives
for leaving it holds. Never patch the library from here: a change to it is made in `github.com/fgaudo/effect-tea`,
released, then upgraded to.

## Language

Code, comments, identifiers, commit messages and `.md` files are in **English**.

## Commits

A commit made with an AI agent ends with an `Assisted-by: <model>` trailer, never `Co-Authored-By`: the author is the
person who commits. A clear subject is usually enough: a body says why, or what the diff and the docs do not.

## Tooling enforces a lot

- Biome: the import boundaries ("Visibility" in `src/README.md`), in tests too, and test-only code kept out of bundles.
- The typecheck: views that send only their program's messages, and the Effect language service's rules (no `console`,
  `Date`, `Math.random`, `fetch` or timers inside Effect; hashed service keys).
- Oxlint: no deprecated API.

When one of them reports an error, the rule is intended: fix the code, never work around the check. A document says that
a rule is enforced only once its tool has been seen to fail on a breach, in a scratch file. A rule no tool checks is a
review's, and says so where it is written.

## Architecture rules

Every program is a folder of the same shape: the root (`src/app`), a page (a child of the root) and a child of a page.
The ones to copy are `src/app/children/home` and `src/app/children/about`.

- **Expected errors are typed, bugs crash.** An expected failure goes through Effect's error channel
  (`Effect.tryPromise`, `Effect.try`; no `try/catch`, no bare Promise), and a subscription's is a message of its own. A
  violated invariant is a defect (`Effect.die`, `Tea.defect(reason)`), never silenced, retried or turned into a message.
  Crash reporting goes around `run` (`Effect.onErrorIf`) and never recovers. What a view draws rules no message out: a
  tap that does not apply is rejected, never a defect.
- **One global state, no local view state, no mutable singletons.** Effects only in commands and subscriptions. A
  program's `.tsx` holds no React component and calls no hook. What the platform keeps by itself (a scroll, a focus, a
  motion the program does not decide by) is left to it, or to a widget of `src/material/` (the `views` skill).
- **Parts that read each other's state are one program, however long**, split into modules by concern. A part with a
  state of its own, which the page reads only as a value it declares, is a child (the `add-program` skill).
- **What a program needs from outside is a service of `src/infrastructure/`, asked for as it is.** `src/app/` holds no
  service, adapter or layer but the root's. A program learns about writes from the storage's changes alone, never from
  what a write answers. What a service's type says, stores, adapters and migrations: the `add-service` skill.
- **The domain decides what an entity is.** A new one is made with its `make` (`Product.make`). A form lets the user
  submit only what `make` accepts, by asking the domain's rules (`Product.canExpireOn`), never repeating them, and the
  command carries the entity. `fromSnapshot` only reads stored data, and is more forgiving: what was stored can still be
  shown and deleted.
- **Shared things move up, never sideways.** What two programs have in common moves up when its truth lies outside them,
  so that a copy changed on its own would be a bug. Where they may legitimately differ, it is written twice, never
  shared through parameters that describe the caller.
  - A rule of an entity goes to `src/domain`.
  - How a thing is done (the schema, how a product is written, a platform call longer than a line) goes to
    `src/infrastructure`.
  - A token or a component goes to `src/styles.ts` or `src/material/` (the `views` skill, "What is drawn once").
  - A whole program two programs use goes to the root's `programs/`, whatever their depth. They are `snackbar` and
    `expiration`.
- **A released migration never changes**, and between two releases the schema's changes go into one migration.
- **Choices of the platform exist only in `src/entrypoints/` and in tests.** Shared code never branches on
  `process.env.NODE_ENV` or `Platform.OS`. The entrypoint and `src/app/user.test_support.ts` each pick their adapters by
  the adapter's own module, never by the order of a merge: a missing choice fails the typecheck.
- **`src/libs/` is generic**: it knows nothing of the app. A branded type with a rule is a `Schema`
  (`Schema.Int.pipe(Schema.brand(…))`, `.check(…)`), with its type, `make` (an `Option`) and `makeUnsafe` (only for
  values valid by construction) derived from it. `Brand.make` is only for a generic type, `Brand.nominal` for a brand
  without a rule. A constructor that converts its input first is named after it (`NormalizedString.fromString`).
- **Export only what is used**, plus a library module's intended API: a review checks it.
- **Only what can be tested is supported.** The `android-release` skill, "What the app is checked on", gives every
  dimension the app varies along the value it is checked at. A value moves only as the skill says, checked in the
  emulator first, with the docs. What a user can reach and no check covers is a known gap until it is checked, or the
  app is kept from it.

## Tests

- What is checked where, and why, is `docs/testing.md`. A check goes in the lowest layer that can make it.
- `bun:test` and fast-check properties, in a `*.test.ts` next to the module. A property the code does not satisfy yet
  stays as `test.failing`, with the bug in its name.
- A test's name says what it checks. When a change touches a test, or what it tests, check that its name, its `describe`
  and its comments still say what the assertions check.
- Code used only by tests is in `*.test_<kind>.ts` files (`test_arbitrary`, `test_support`). A branded or domain type
  has a `*.test_arbitrary.ts` producing only valid values. Generators are built from them, never from `*Unsafe`
  constructors.
- A program's `program.test.ts` tests it as the guide's "Testing" says (the `add-program` skill, "Tests"). The root's
  tests act like a user (`src/app/user.test_support.ts`). Most use `rehearse`: the commands run over a database in
  memory, and the test writes what each subscription would send. A few use `drive`, which runs the whole app. Two
  things are checked in any state, which `src/app/program.test_arbitrary.ts` makes: the back button, and that the view
  model is data.
- Each store, and each adapter `bun test` can load, has its own test. An adapter of the platform is seen on the
  emulator. Reads and writes that only tests need go in the storage's test support, never into a service.

## Conventions

- Imports are relative within a part of the project and downwards (in the entrypoints and scripts, up to `../../`).
  Another part is reached by its alias, from the `imports` of `package.json`, never through `tsconfig` paths.
- Effect modules are namespaces (`import * as Effect from 'effect/Effect'`), with `Arr`, `Opt`, `Req`, `T` for `Array`,
  `Option`, `Request`, `Tuple`. Unions are `Data.TaggedEnum`, matched with `Match`.
- A function that returns an effect made with `Effect.gen` is an `Effect.fn('Name')`, with what would follow it in a
  `pipe` as its further arguments; `Effect.fnUntraced` where it runs often. An effect that takes no arguments (a layer,
  a migration) stays an `Effect.gen`.
- Nothing deprecated, of any dependency, in code, tests or scripts: a use found in passing is replaced.
- A file a tool writes is named `<name>.generated.<ext>` and never edited by hand: change what it is made from and run
  its command (`README.md`, "Development"). dprint and Biome skip it. The launcher icons and the icon fonts, whose names
  their tools fix, are the exceptions to the name; the fonts are not committed.
- Format only the files you changed (`bunx dprint fmt <files>`). CI checks the whole tree, but for the Android resources
  and `assets/`.
- Comments only for what the code cannot say: a reason, an invariant the types do not show, a platform behaviour relied
  upon, a choice that would look like a mistake. Never a repetition of names, of the next line, of a type's shape or of
  this file. A design is told once, in `docs/`: the code points at it.
- A comment is read once, at a glance: short sentences, one fact each, in the order the reader needs them. A header
  comment names the concern and its states in two or three lines: the behaviour is told where it lives. A doc comment on
  a view function says what it draws and the one choice that is not obvious.
- No blank lines between the statements of a block. Blank lines separate declarations, object entries of large tables
  (`update`'s handlers) and `describe`/`test` calls.
- Logging only where effects run: `error` for a bug right before the app dies, `warn` for a handled failure with its
  cause, `info` for rare events, `debug` for the detail of an operation. The run of the program logs nothing of its own.
  Commands carry `Effect.withLogSpan`.
- Documentation is part of the change: update `README.md`, `src/README.md`, this file, the skills and `docs/` when what
  they describe changes, and remove what is no longer true.
- A document says what is, and git what was. A design says what is drawn and why, with the facts it relies on and the
  day each was checked. When its subject changes it is rewritten, never headed by a note, and tells nothing of an
  earlier build.

## Known gaps (verify before working)

Something these documents say that is not so yet, or that nothing has checked: a rule the code does not keep, a fact
relied upon and never tried, a fault that stays. An item says what does not hold, and names the step of `ROADMAP.md`
that closes it when there is one. It is removed when it holds.

- TalkBack 17.0.0, the emulator image's, hears each letter typed in a name field, then the whole text "replaced" by
  itself (the `views` skill, "Screen readers"). TalkBack 17.0.1 is said to have fixed it (react/react-native#48233, 27
  July 2026; Google's issue 445102895): not checked here.
- The scanner has read a code only on the emulator, through the host's webcam, on 30 October 2026. Not yet tried: a
  phone's own camera, and a code read after an activity recreated with the scanner on.
- The date's order changes once it is written (`docs/edit-product.md`, "The date order's setting"). Whether the key
  answers with no delay that is noticed is not yet tried on a phone, whose disk is slower than the emulator's.
- The clock is right within a second of the phone's wake (`docs/dates.md`): not yet tried on a phone off its charger,
  which alone sleeps deep. To try it, leave "Add products" open for a few hours across midnight, unlock, and at once
  type the number of the day before: yesterday is not offered.
- Within a user's reach, and checked by nothing: more than 200 products.
- No release signed with the upload key has run yet. The release has run signed with the debug key, on the emulator (API
  37 and API 29) and on a Galaxy S21.
- A long press that ends, or a tap on the menu button that arrives, just after a page has covered Home still selects the
  product, or opens the menu, under the page: the user finds it on the way back. It takes two fingers within a frame.
  The long press was tried on the emulator by `adb`, whose taps may have come too late, and not seen; the menu was not
  tried. Ruling it out would tell Home that a page covers it, and draw it again as every page opens and closes.
- A view that enters could stay unseen, by two faults of Reanimated open on 26 December 2026 ("Any time" in
  `ROADMAP.md`).
  - With "Remove animations" on, it stays at opacity 0 if its layout changes just as it enters
    ([#12021](https://github.com/software-mansion/react-native-reanimated/issues/12021)): the scanner opened with the
    keyboard up, or the FAB. The scanner was whole 10 times out of 10 in the `dev` build; the FAB was not tried.
  - With the animations on, it stays partly transparent, or short of its place, if a draw comes just as its motion ends
    ([#12053](https://github.com/software-mansion/react-native-reanimated/issues/12053)): not tried.
- As the app starts, Home's first frame is drawn under the system bars, its title over the clock, and the next one in
  its place: `SafeAreaView` learns the insets once it is in the window. One frame, 17 ms, under the splash's end, in a
  recording of the release on API 37 (26 December 2026).
- After a change of the font size with the app open, React Native lays pages out with the text measured at the old size
  until the process ends: a page scrolls a little, or cuts its last row (the `android-release` skill, "Supported screen
  sizes"). Not fixed from here.
- At a density of 420, which many Pixels have, Home's "today" is drawn "toda" in its pill once its row has been selected,
  and stays so after the selection is cleared and through a change of the theme, until the app restarts. Seen on the
  release of `2026.12.0`, on the emulator (API 37, 1080x1920, 30 December 2026); not at 440 nor at 480. The cause is not
  known. "1d ago" stayed whole when selected; the rows of the other pills were not selected, and the other pages were not looked at.
- At a font of 200%, on the reference, the date's "No expiration" breaks inside its word ("No expir / ation"): half its
  line is too narrow. Nothing is cut, and the owner accepted it for the release of 6 December 2026.
