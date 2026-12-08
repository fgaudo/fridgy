# Fridgy

Fridgy keeps track of the food in your fridge and of when it expires. It is an Android app written in TypeScript
and drawn with [React Native](https://reactnative.dev), with a strictly functional, [Elm](https://elm-lang.org)-style
architecture.

> **Status:** work in progress. The main page (product list, selecting products, expiration tracking), the page
> that adds products one after another, on one screen (the name, typed or scanned, and the expiration date, typed as
> digits in the order of day, month and year the user keeps, from which the user picks the day they meant), the page
> that edits a product (opened with a tap on it, its name and its expiration date, typed on the same keypad) and the
> About page (version, links, licenses) are done, with navigation between them and Android's back button, and the
> barcode scanner names a product from Open Food Facts. What moves, and how, is in [`docs/motion.md`](docs/motion.md).
> What is to be done is in [`ROADMAP.md`](ROADMAP.md); what these documents say that is not so yet, or that nothing
> has checked, under "Known gaps" in [`AGENTS.md`](AGENTS.md).

**Privacy:** scanning a barcode sends the barcode, the phone's language and its IP address to Open Food Facts;
nothing else leaves the phone. The whole of it is in [`PRIVACY.md`](PRIVACY.md), the policy the store listing links to.

## Stack

|                            |                                                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Language                   | TypeScript, with the Effect language service (`@effect/tsgo`)                                                          |
| Effects, services, streams | [Effect](https://effect.website) v4                                                                                    |
| View                       | [React Native](https://reactnative.dev) (written in TSX), on Hermes                                                    |
| Storage                    | SQLite, through [op-sqlite](https://github.com/OP-Engineering/op-sqlite)                                               |
| Barcodes                   | [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp) on CameraX, in a native module of the app                          |
| Motion                     | [Reanimated](https://docs.swmansion.com/react-native-reanimated/)'s layout animations                                  |
| Keyboard                   | [Keyboard Controller](https://kirillzyusko.github.io/react-native-keyboard-controller/), to read and dismiss it        |
| Touch                      | [Gesture Handler](https://docs.swmansion.com/react-native-gesture-handler/)'s buttons, with Android's own ripple       |
| Long lists                 | [FlashList](https://shopify.github.io/flash-list/), which recycles its cells, for Home's products and About's licenses |
| Bundler                    | Metro, with Babel                                                                                                      |
| Runtime, tests             | [Bun](https://bun.com), with [fast-check](https://fast-check.dev) for property tests                                   |
| Lint                       | [Biome](https://biomejs.dev), and [Oxlint](https://oxc.rs) for uses of deprecated APIs                                 |

## Getting started

Requirements: [Bun](https://bun.com), Node.js 22.13 or later, a JDK 21 and the Android SDK (`ANDROID_HOME`), from
Android Studio or from its command-line tools; Gradle installs the NDK the native modules need. Node is a tool of React Native's build, as the JDK is: its command line, Metro, the
autolinking and the codegen, which Gradle runs, are supported on Node only. Everything of the project's own (the
tests, the scripts, the packages) runs on Bun.

```bash
bun install
```

It also writes the icon fonts into the Android project's assets (`bun run update-icons`): Android reads TrueType.
Material Symbols' package ships WOFF2, which the command decompresses; Tabler's ships TrueType, which it copies.

The About page lists what the app ships, with its licenses, from two files in
`src/infrastructure/licenses/`: `bun run update-licenses` writes the npm packages, those of the JavaScript bundle
(from Metro's source map) and those of the icon fonts, and `bun run update-android-licenses` the Android libraries (with Gradle) and, from a
list kept by hand in `scripts/licenses.ts`, what the native libraries compile in. Both fail on a license outside
the ones the app may ship with, being AGPL (`ALLOWED`, there). Commit the files when they change.

### Build the Android app

```bash
cd android && ./gradlew assembleDebug
```

builds `android/app/build/outputs/apk/debug/app-debug.apk`, which `adb install` puts on a phone or an emulator.
Every build but `dev` carries its JavaScript bundle, compiled to Hermes bytecode: the app runs without Metro's
server. Gradle runs on `JAVA_HOME`'s JDK (Android Studio's `jbr` is one). Add `-PreactNativeArchitectures=x86_64` to build
for the emulator only, in a fraction of the time.

### Develop on a device

The `dev` build loads the JavaScript from Metro, over USB, and reloads it when a file is saved: Gradle runs again
only after a change of the native side. It is an app of its own, "Fridgy dev" (`net.gaudo.fridgy.dev`), beside the
app and its data.

```bash
cd android && ./gradlew installDev
```

```bash
adb reverse tcp:8081 tcp:8081
```

```bash
bun run start
```

`adb reverse` lasts until the device is unplugged. On Android 17 the app asks for "nearby devices" to reach the
emulator's host at `10.0.2.2`; refuse it, and set the dev menu's "Debug server host" to `localhost:8081`, which
`adb reverse` serves. A view is a function, not a React component, so a change to one
reloads the whole app rather than refreshing it in place: the page shown and the text typed are lost, the stored
products are not.

The app needs Android 10 (API 29). Its pages are laid out for a screen 320dp wide with 640dp between the system
bars, which every page fits without scrolling: a page scrolls when the screen is shorter than it, as the keyboard
or a large font makes it. Why these versions, how the icons are generated and how a release is versioned, built
and tagged is in [`.agents/skills/android-release/SKILL.md`](.agents/skills/android-release/SKILL.md); how the app
is tested, and why a release is checked where it is, in [`docs/testing.md`](docs/testing.md).

## Development

| Command                           |                                                                                                            |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `bun run typecheck`               | Type-check the project                                                                                     |
| `bun run test`                    | Run the tests                                                                                              |
| `bun run lint`                    | Lint, including the import boundaries and the order of imports, and fail on deprecated APIs                |
| `bun run start`                   | Start Metro, which serves the JavaScript to the `dev` build                                                |
| `bun run bundle`                  | Write Metro's bundle of the app into `out/`, which CI compiles with Hermes (`docs/testing.md`)             |
| `bun run failing-storage <mode>`  | Make the debug build's writes fail on the device `adb` reaches, to see their snackbars (`docs/testing.md`) |
| `bun run fill-storage <count>`    | Replace the debug build's products with `count` others on the device `adb` reaches (`docs/testing.md`)     |
| `bun run storage-check`           | Check op-sqlite, the phone's engine, on the device or emulator that `adb` reaches (`docs/testing.md`)      |
| `bun run open-food-facts-check`   | Check that Open Food Facts' live server still answers as the app reads it (`docs/testing.md`)              |
| `bun audit`                       | Check the dependencies for known vulnerabilities, from the lockfile                                        |
| `bunx dprint fmt <files>`         | Format the files you changed; CI checks the whole tree with `bunx dprint check`                            |
| `bun run update-licenses`         | Regenerate the About page's list of the npm packages, from Metro's bundle and the icon fonts               |
| `bun run update-android-licenses` | Regenerate its list of the Android libraries, with Gradle                                                  |
| `bun run update-palette`          | Regenerate the colors of both themes, Android's resources and their names, from `scripts/palette.ts`       |
| `bun run update-icons`            | Write the icon fonts, Material Symbols and Tabler, into the Android project's assets, as TrueType          |
| `bun run update-assets`           | Regenerate the Android launcher icons and the splash's color from `assets/logo.svg` and `logo-dark.svg`    |

A file named `*.generated.*` is written by a command and never edited by hand: change what it is made from and
run the command again.

## Architecture

The whole app is one Elm-style program:

- a **single global state**, changed only by a pure `update(message)(state)`;
- **effects as data**: `update` returns _commands_ (data that the program's `runCommand` turns into Effects
  that may produce a message), and _subscriptions_ turn the outside world (database changes, the scanner, a
  clock) into messages;
- a **pure view**: `makeModel` projects the state onto what the view needs, and the view turns that model
  into React Native elements, with no state and no hooks of its own.

The runtime is [`@fgaudo/effect-tea`](https://github.com/fgaudo/effect-tea), a library of its own. On top of
plain Elm, `update` rejects what does not apply, so a double tap is harmless; its testing tools check that the
view sends only what `update` accepts, and all of it; and pages are composed by declaring them. Its guide,
which the package holds, explains how.

What the app adds:

- **The root owns navigation**: Home, always there, and at most one page over it. Pages ask for it through
  events (Elm's "OutMsg"), e.g. to open About, the page that adds products or the one that edits a product, or
  to be left. A page that cannot start the same way every time starts from flags: the page that edits a product,
  from the product tapped.
- **An asynchronous operation is a state that waits for its completion**, which only that state accepts.
- **Bugs crash the app**; expected errors are typed and handled with Effect. A crash shows a screen with the
  cause's text, which can be copied, and a button that restarts the app; the cause goes to the log too, and nothing
  leaves the phone.

How the code is organized:

- **A tree of programs** (`src/app/`), all of the same shape: the root, its pages and their children are each a
  folder with a program, its view, a module for each of its concerns once it is split, and its own `children/`. Each
  imports nothing of a sibling; Biome enforces the boundaries.
- **Services and adapters** are the infrastructure's (`src/infrastructure/`), and a program asks for them as they
  are. A store (the products', the order of a date's digits) has one implementation, on SQLite; what has alternatives
  (the scanner, the lookup on Open Food Facts) is a service with an adapter for each. `src/app/`
  holds no layer but the root's, which provides the stores.
- **Shared code moves up**: the entities (`Product`) to `src/domain/`, how things are done (the database's
  schema, how a product is written) to `src/infrastructure/`, Material's tokens to `src/styles.ts` and its
  components to `src/material/`, a whole program two programs use to the root's `programs/` (the snackbar, and the
  expiration date typed on a keypad).
- **The entrypoint** (`src/entrypoints/native.tsx`) picks what has alternatives: the database's engine, the HTTP
  client, the lookup on Open Food Facts, and the platform's camera, vibrator, keyboard, long press and links. The
  tests pick their own. It binds the back button to the root's model: a press is the app's while the model gives
  the message it sends.
- **Views** are TSX, following Material 3, drawn by the runtime's bridge to React (`@fgaudo/effect-tea/react`);
  `src/libs/tea-react/` adds the views' handlers and what shows the app, or the crash screen in its place. A view
  is a function and never a component; a component is only a widget of `src/material/` that keeps what the
  platform's own widgets keep, as a field its focus, and nothing of the app.

See [`src/README.md`](src/README.md) for a map of the source tree, a suggested reading order and the import
boundaries.

## Tests

Tests sit next to the code they test (`*.test.ts`) and are mostly property tests: fast-check generates
thousands of states and messages and checks that the rules hold for all of them. Every branded type and
domain type has a `*.test_arbitrary.ts` file with its generators. Among others, the tests check that:

- `update` is deterministic, and throws only on a message that cannot arrive (an operation's completion
  outside it), which is a bug that ends the run;
- every message the real view can send, in any state, is accepted by `update`, and acts only once when
  sent twice (a double tap), unless it is meant to repeat;
- a stored product reads back as the same product;
- the products' store keeps its promises on SQLite with the real migrations: what is written reads back as
  itself, a write is all or nothing, deletions remove exactly what they should and an undone one puts its products
  back, Home's list is ordered and sees every write; the date order's store and the lookup's cache keep theirs, each
  checked by its own test.

## Contributing

The rules of the codebase are in [`AGENTS.md`](AGENTS.md), written for both people and coding agents; the
procedures (adding a program or a service, writing a view, releasing) are skills under `.agents/skills/`,
plain Markdown that any agent reads. The designs of larger features, with the facts they rely on (an external
API's behaviour, checked against it), are under `docs/`. Code, comments and documentation are in English.
