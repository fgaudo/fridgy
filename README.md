# Fridgy

Fridgy keeps track of the food in your fridge and of when it expires. It is an Android app written in TypeScript and
drawn with [React Native](https://reactnative.dev), with a strictly functional, [Elm](https://elm-lang.org)-style
architecture.

> **Status:** work in progress. Done: the product list, adding products (typed, or scanned and named from Open Food
> Facts), editing one, and the About page. What is to be done is in [`ROADMAP.md`](ROADMAP.md); what these documents say
> that is not so yet, or that nothing has checked, under "Known gaps" in [`AGENTS.md`](AGENTS.md).

**Privacy:** scanning a barcode sends the barcode, the phone's language and its IP address to Open Food Facts; nothing
else leaves the phone. The whole of it is in [`PRIVACY.md`](PRIVACY.md), the policy the store listing links to.

## Stack

|                            |                                                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Language                   | TypeScript, with the Effect language service (`@effect/tsgo`)                                                          |
| Effects, services, streams | [Effect](https://effect.website) v4                                                                                    |
| View                       | [React Native](https://reactnative.dev) (written in TSX), on Hermes                                                    |
| Storage                    | SQLite, through [op-sqlite](https://github.com/OP-Engineering/op-sqlite)                                               |
| Barcodes                   | [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp) on CameraX, in a native module of the app                          |
| Motion                     | [Reanimated](https://docs.swmansion.com/react-native-reanimated/)'s layout animations                                  |
| Touch                      | [Gesture Handler](https://docs.swmansion.com/react-native-gesture-handler/)'s buttons, with Android's own ripple       |
| Long lists                 | [FlashList](https://shopify.github.io/flash-list/), which recycles its cells, for Home's products and About's licenses |
| Bundler                    | Metro, with Babel                                                                                                      |
| Runtime, tests             | [Bun](https://bun.com), with [fast-check](https://fast-check.dev) for property tests                                   |
| Lint                       | [Biome](https://biomejs.dev), and [Oxlint](https://oxc.rs) for uses of deprecated APIs                                 |

## Getting started

Requirements: [Bun](https://bun.com), Node.js 22.13 or later, a JDK 21 and the Android SDK (`ANDROID_HOME`), from
Android Studio or its command-line tools. Gradle installs the NDK. Node is for React Native's build alone (its command
line, Metro, the codegen): everything of the project's own runs on Bun.

```bash
bun install
```

It also writes the icon fonts into the Android project's assets (`bun run update-icons`).

### Build the Android app

```bash
cd android && ./gradlew assembleDebug
```

builds `android/app/build/outputs/apk/debug/app-debug.apk`, which `adb install` puts on a phone or an emulator. Every
build but `dev` carries its JavaScript, compiled to Hermes bytecode, and runs without Metro's server. Gradle runs on
`JAVA_HOME`'s JDK. `-PreactNativeArchitectures=x86_64` builds for the emulator only, in a fraction of the time.

### Develop on a device

The `dev` build loads the JavaScript from Metro, over USB, and reloads it when a file is saved: Gradle runs again only
after a change of the native side. It is an app of its own, "Fridgy dev" (`net.gaudo.fridgy.dev`), beside the app and
its data.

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
emulator's host at `10.0.2.2`: refuse it, and set the dev menu's "Debug server host" to `localhost:8081`. A view is a
function, not a React component, so a change to one reloads the whole app: the page shown and the text typed are lost,
the stored products are not.

The app needs Android 10 (API 29), and its pages are laid out for a screen 320dp wide with 640dp between the system
bars. Why, and how the app is released, is in the [`android-release`](.agents/skills/android-release/SKILL.md) skill;
how it is tested, in [`docs/testing.md`](docs/testing.md).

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

A file named `*.generated.*` is written by a command and never edited by hand: change what it is made from and run the
command again.

## Architecture

The whole app is one Elm-style program:

- a **single global state**, changed only by a pure `update(message)(state)`;
- **effects as data**: `update` returns _commands_, which the program's `runCommand` turns into Effects that may produce
  a message, and _subscriptions_ turn the outside world (database changes, the scanner, a clock) into messages;
- a **pure view**: `makeViewModel` projects the state onto what the view needs, and the view turns that view model into
  React Native elements, with no state and no hooks of its own.

The runtime is [`@fgaudo/effect-tea`](https://github.com/fgaudo/effect-tea), a library of its own, whose package holds
its guide. On top of plain Elm, `update` rejects what does not apply, so a double tap is harmless; its testing tools
check that the view sends only what `update` accepts, and all of it; and pages are composed by declaring them.

What the app adds:

- **The root owns navigation**: Home, always there, and at most one page over it, which a page asks for, or asks to
  leave, through events (Elm's "OutMsg").
- **An asynchronous operation is a state that waits for its completion**, which only that state accepts.
- **Bugs crash the app**; expected errors are typed and handled with Effect. A crash shows a screen with the cause's
  text, which can be copied, and a button that restarts the app. The cause goes to the log too, and nothing leaves the
  phone.

The code is a tree of programs of the same shape (`src/app/`), over the entities (`src/domain/`), the services
(`src/infrastructure/`) and Material's components (`src/material/`). The entrypoint (`src/entrypoints/native.tsx`) picks
the database's engine, the HTTP client and the platform's adapters; the tests pick their own.
[`src/README.md`](src/README.md) has the map, a reading order and the import boundaries.

## Tests

Tests sit next to the code they test (`*.test.ts`) and are mostly property tests: fast-check generates thousands of
states and messages, and checks among others that `update` throws only on a message that cannot arrive, that every
message the real view can send is accepted, and acts once when sent twice unless it is meant to repeat, and that what
the stores write reads back as itself.

## Contributing

The rules of the codebase are in [`AGENTS.md`](AGENTS.md), for people and coding agents alike. The procedures (adding a
program or a service, writing a view, releasing) are skills under `.agents/skills/`, plain Markdown. The designs of
larger features, with the facts they rely on, are under `docs/`.
