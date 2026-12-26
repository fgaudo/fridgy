---
name: android-release
description: How to build Fridgy for Android with React Native, which Android versions it supports and why, how to regenerate the launcher icons and the icon fonts, how a release is checked in the emulator, and how to version, tag and release. Use when building the Android app, upgrading React Native or a native module, changing minSdkVersion, or making a release.
---

# Android and releases

What is checked where, and why, is [`docs/testing.md`](../../../docs/testing.md); this skill holds the commands.

## Build

```bash
cd android && ./gradlew assembleDebug
```

```bash
cd android && ./gradlew bundleRelease
```

The Android project is `android/`, React Native's own, whose Gradle plugin bundles the JavaScript with Metro and
compiles it to Hermes bytecode. Its build types:

- `debug`: `android/app/build/outputs/apk/debug/app-debug.apk`, signed with React Native's public debug key;
- `release`: an unsigned AAB in `android/app/build/outputs/bundle/release/`, minified by R8;
- `storageCheck`: the storage's check (`bun run storage-check`, `docs/testing.md`), built as the release is, signed with
  the debug key, an app of its own, never released;
- `dev`: the debug build without its bundle, which loads the JavaScript from Metro (README, "Develop on a device"). It
  is for writing code, never for judging speed or a release.

Gradle runs on `JAVA_HOME`'s JDK, a 21, and installs the NDK on the first build. `-PreactNativeArchitectures=x86_64`
builds for the emulator only. Without Android Studio, the SDK comes from its command-line tools: `android sdk install`
(`sdkmanager` is deprecated; `--no-metrics` keeps it from reporting usage to Google) takes `platform-tools`, `emulator`,
`platforms/android-37.0`, `build-tools/37.0.0` and `system-images/android-37.0/google_apis_playstore/x86_64`.

The app's own native modules are in `android/app/src/main/java/net/gaudo/fridgy/`, registered in `MainApplication.kt`:
`barcodecamera`, `backbutton` (with the views that preview its gesture), `longpress`, `circularprogress` and
`keyboardinsets`. They are written on the interfaces React Native's codegen makes from the specs under `src`, the files
named `Native*.ts` and `*NativeComponent.ts`. After a new spec file, delete `android/app/.cxx`: CMake keeps the
configuration it made before, and the app starts without the module (`TurboModuleRegistry.getEnforcing(...):
'BarcodeCamera' could not be found`).

The JavaScript alone is checked by `bun run bundle` and `hermesc`, as CI does (`docs/testing.md`, "The bundle check"):

```bash
node_modules/hermes-compiler/hermesc/linux64-bin/hermesc -emit-binary -O -out out/index.android.hbc out/index.android.bundle
```

On Windows, a path longer than 260 characters breaks the native build (`ninja: Filename longer than 260 characters`):
keep the checkout's path short. A worktree under `.claude/worktrees/` is too deep for `react-native-safe-area-context`.

## What the app is checked on

Only what can be tested is supported. Every dimension the app varies along has here the value it is checked at. One that
a user can reach and nothing checks is under "Known gaps" in `AGENTS.md`, until it is checked or the app is kept from
it.

| Dimension                   | Checked at                                                                                                                                                                                                                                                                                  | Where                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| The Android version         | the target's image at every release; `minSdkVersion`'s after a change of it, of React Native or of a native module                                                                                                                                                                          | "Supported Android versions"       |
| The screen                  | the reference, 320dp wide with 640dp between the system bars, upright                                                                                                                                                                                                                       | "Supported screen sizes"           |
| The font                    | 100% and 200%, on the reference                                                                                                                                                                                                                                                             | "Supported screen sizes"           |
| How many products           | 200, by `bun run fill-storage`, on a phone: a page leaving, the opening and a draw of Home hold; a fast fling, recorded, never leaves the list without its rows (`docs/motion.md`, "A fast fling, recycled")                                                                                | `docs/testing.md`, "Many products" |
| An activity recreated       | a change of the theme with a page open; a change of the theme with Home or About scrolled, which comes back at its top, its bar on the surface; the keyboard and the scanner, after a change of the theme or of the font size; the scanner's permission, asked across a change of the theme | "The emulator"                     |
| A screen reader             | TalkBack, on the target's image, on the reference                                                                                                                                                                                                                                           | "The emulator"                     |
| The direction of the layout | from left to right in every language, with the app in Arabic                                                                                                                                                                                                                                | "The emulator"                     |
| A screen wider than a phone | the target's tablet and foldable, upright and turned, folded and unfolded; a window at least 320dp wide                                                                                                                                                                                     | "Supported screen sizes"           |

## Supported Android versions

The app needs Android 10 (API 29). A version is supported only if the app can be tested on it, in the emulator, on a
Google Play image for x86_64, and below API 28 those are x86 only. React Native runs from API 24, so `minSdkVersion` 29
(`android/build.gradle`) is the app's choice: lowering it is a decision for the author, checked in the emulator first,
with `README.md` and this file.

`compileSdkVersion` and `targetSdkVersion` are 37; `buildToolsVersion` and the NDK are those of React Native's template
for the release in use (`@react-native-community/template`, its `android/build.gradle`). They move with an upgrade of
React Native. React Native, its CLI, its Babel preset, its Metro config and the template move together, at one version.

An upgrade is checked in the emulator on the target, and is a known gap in `AGENTS.md` until it is. It also checks
`MainActivity`, which removes React Native's back callback by reflection (`docs/motion.md`, "Android's predictive back",
decision 3). The app stops as it starts if `ReactActivity` declares other than one field of the type
`OnBackPressedCallback`. A swipe on Home that leaves the app without shrinking it over the launcher says that React
Native registers another callback. A release of React Native that lets the callback be disabled ends the reflection.

## Supported screen sizes

The pages are laid out for a reference screen **320dp wide, with 640dp between the system bars**, which the app draws
under, and every page fits it without scrolling. The width is Android's "normal" bucket and the narrowest phone still
made; the height, that of the smallest phone frame in common use (Figma's "Android Small", 360×640dp). No height below
it is guaranteed: the keyboard, the "Font size" and "Display size" settings and a split screen shorten any phone's
viewport. There a page's column scrolls, and its main action stays docked in sight.

- **Narrower**: the manifest declares the width (`android:requiresSmallestWidthDp="320"`), which only the Play Store
  reads. An APK installs anywhere, and no phone made today is narrower.
- **Upright**: the activity asks for it (`android:screenOrientation="portrait"`). On a screen whose smallest width is
  600dp or more, Android ignores it, with `resizeableActivity` and the aspect ratios, for an app that targets API 36 or
  later: the app fills the display and turns with it. The opt-out of API 36
  (`PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`) is gone at target 37 (Android's "Restrictions on orientation and
  resizability are ignored", read on 4 December 2026): the exceptions left are a game, and the user's own choice in the
  device's aspect ratio settings. Below Android 16 the lock holds there too.
- **A window** keeps the reference's width: `<layout android:minWidth="320dp" />`, which Android 16 honours at 600dp and
  more. Without it a free window went down to 220dp, where "Add" broke into a letter a line. In a split screen whose
  divider is dragged closer, Android lays the app out wider than its part and slides the rest off the screen.

The sizes move only as the versions do: checked in the emulator first, with `README.md`, the `views` skill and this
file.

In the emulator, the two checks are on one screen:

- **the reference**, where the app is developed and no page scrolls: on the Pixel 6 of the target's AVD,
  `adb shell wm size 960x2178` and `wm density 480`, with the three-button navigation bar (`adb shell cmd overlay
  enable-exclusive --category com.android.internal.systemui.navbar.threebutton`). That is 320×726dp, of which the status
  bar takes 38dp, for the display's cutout, and the buttons 48dp. On a profile without a cutout the status bar is 24dp,
  and the size `960x2136`;
- **the worst case**, the reference with the font at 200% (`adb shell settings put system font_scale 2.0`) and the
  keyboard open on each field: no text is clipped or covers another, every page reaches its main action, and the field
  being typed stays in sight. A page may scroll there, and look crowded. 200% is WCAG's "Resize text" (1.4.4), and the
  reference is what a phone of today shows at the largest "Display size". A smaller screen at 200% is one no phone sold
  today makes, and is not checked.

Every change to a view is looked at on the reference; one that touches layout or text, on the worst case too. The
release's pass covers both, whole. `wm size reset`, `wm density reset` and `font_scale 1.0` give the AVD its own screen
back.

After every change of the font size, restart the app (`adb shell am force-stop net.gaudo.fridgy`) before judging a
layout. React Native keeps the text measurements of the old size while the process lives: from 200% to 100% a page
measured 9dp too tall and scrolled, from 100% to 200% 16dp too short and cut the keypad's last row (3 December 2026,
React Native 0.88).

A screen wider than a phone is checked on two AVDs of the target's image, made by `avdmanager` with `-d pixel_tablet`
(1280×800dp) and `-d pixel_9_pro_fold` (852×883dp unfolded), with the GPU of "The emulator":

- **turned**: `adb shell wm user-rotation lock 0` and `lock 1` turn the display, `wm user-rotation free` gives it back
  to the sensor. Each page upright and turned; a turn with the keyboard up, with the scanner on, with the fridge
  playing, with a selection and with the snackbar up. The content is at most 480dp wide, centered, and the bars and
  panels reach both edges. Turned, with the keyboard up, the column scrolls and the dock stays above the keyboard. The
  scanner's preview stays fixed on the panel: `wm` turns the display, not the device;
- **folded and unfolded**: `adb shell cmd device_state state 0` folds, `state 2` unfolds. Folded, the emulator sleeps:
  `adb shell input keyevent WAKEUP`, after `adb shell locksettings set-disabled true`. The page, its text and the
  keyboard pass from one screen to the other; folded, the lock holds again. `screencap` takes one of the two displays by
  `-d`, with the ids of `adb shell dumpsys SurfaceFlinger --display-id`;
- **a narrow window**: `adb shell settings put global enable_freeform_support 1`, then `adb shell am start
  --windowingMode 5 -n net.gaudo.fridgy/.MainActivity` opens a free window, and `adb shell am task resize <task> <left>
  <top> <right> <bottom>` (the task's id in `adb shell am stack list`) asks for a narrower one: it stays 320dp wide;
- **a split screen**: `adb shell dumpsys activity service SystemUIService WMShell splitscreen moveToSideStage <task> 0`
  splits the screen with the app under it, `exitSplitScreen <task>` ends it. Turned, the halves are side by side.

## The emulator

The pass of `docs/testing.md` ("The emulator, on the target image") runs on the AVD of `targetSdkVersion`'s Google Play
image, with the release signed with the debug key, after `./gradlew assembleRelease` (both tools are in the SDK's
`build-tools/<version>/`; `apksigner` runs on `JAVA_HOME`'s Java):

```bash
zipalign -f -p 4 app-release-unsigned.apk aligned.apk
```

```bash
apksigner sign --ks android/app/debug.keystore --ks-pass pass:android --key-pass pass:android --out signed.apk aligned.apk
```

A debug build runs the same bundle, but starts in about five seconds and draws React Native's red screen on an error; on
Android 17 it also asks for "nearby devices", which can be refused. Before installing a release over a debug build,
`adb uninstall net.gaudo.fridgy`: they share the key, but an older schema fails on the first read. Not to measure over
`fill-storage`'s products, which an install over the same schema keeps (`docs/testing.md`, "Many products").

### Setting it up

- **The host's GPU.** An AVD made by `avdmanager` has `hw.gpu.mode=auto`, with which the emulator may draw in software
  (`Switching to software rendering` in its log, SwiftShader in `adb shell dumpsys SurfaceFlinger | grep GLES`). Set
  `hw.gpu.enabled=yes` and `hw.gpu.mode=host` in the AVD's `config.ini`, or start it with `-gpu host`.
- **Vulkan, before judging a motion**, once after each boot, then restart the app. The image draws with OpenGL, under
  which every app runs at about 18 ms a frame; on Vulkan, which recent phones use, at 60 fps (`docs/motion.md`, "The
  frames"):

  ```bash
  adb shell setprop debug.hwui.renderer skiavk
  ```

- **On a GNOME Wayland session**, an emulator that freezes every few seconds until GNOME says "Emulator is not
  responding" has lost X11 events: it ships its own `libX11-xcb.so.1` but loads the system's `libX11.so.6`, and with
  libX11 1.8.13 the two disagree on a private struct
  ([GNOME/mutter#3543](https://gitlab.gnome.org/GNOME/mutter/-/issues/3543), Google's issue 563833202). Move the bundled
  library aside, again after every update of the emulator (`grep libX11-xcb /proc/$(pgrep qemu-system)/maps` shows which
  one runs). Mutter's `check-alive-timeout` at 0 hides the freezes and leaves the events lost:

  ```bash
  mv ~/Android/Sdk/emulator/lib64/qt/lib/libX11-xcb.so.1 ~/Android/Sdk/emulator/lib64/qt/lib/libX11-xcb.so.1.bak
  ```

### Looking at a motion or a gesture

- Reanimated reads Android's "Remove animations" (the three `*_scale` settings of `adb shell settings put global`) as
  the app starts: after changing it, restart the app.
- `adb shell dumpsys gfxinfo net.gaudo.fridgy` gives the frame times (`reset` before).
- A motion is judged frame by frame from a recording: `adb exec-out screenrecord --bugreport --output-format=frames
  --size 480x1088 - > frames.raw` writes each frame raw, only when the screen changes: its length, then width, height,
  stride and format, each a little-endian 32-bit integer, then RGB. `--bugreport` stamps each with its time and number.
  Android 10's recorder keeps about 40 fps: `gfxinfo` says whether the app dropped a frame.
- A gesture timed to the millisecond goes through `adb shell uinput file.jsonl`, since `adb shell input` takes about 50
  ms a call and SELinux keeps the shell from `/dev/input`. The file has one JSON command a line: a `register` of a
  touchscreen (`INPUT_PROP_DIRECT`, the `ABS_MT_*` axes over the screen's pixels), then `inject` of the events and
  `delay` in ms. Android adds the device about a second after the `register` (Galaxy S21, 4 December 2026).
- The JavaScript's log is `adb logcat -s ReactNativeJS` (the entrypoint logs from `Info` up).
  `adb shell dumpsys vibrator_manager` lists each vibration with its usage and whether the system ignored it.
- The backup: `adb shell bmgr enable true`, `bmgr transport com.android.localtransport/.LocalTransport`,
  `bmgr backupnow net.gaudo.fridgy`, then uninstall and reinstall. It brings `databases/`, with the products, back (seen
  on 6 December 2026, API 37).

### The pass

On both screens of "Supported screen sizes":

- the app starts: the splash on the surface's color, then Home, in the light and the dark theme
  (`adb shell cmd uimode night yes`), the system bars' icons readable on both; a change of the theme while a page is
  open redraws it in the other scheme, on the same page;
- the system bars: the app bars sit below the top inset and the content above the navigation bar, on every page;
- the back button, on every page: with something to close it closes it, with the keyboard open it closes the keyboard,
  with nothing left it leaves the page, and from Home it leaves the app;
- the back gesture, with gesture navigation: on Home, with nothing open, a swipe shrinks the app over the launcher; over
  a page that a press leaves, the page shrinks over a scrim, and its release plays the page's exit from where it stands;
  elsewhere it moves nothing, and its release does what the button does; taken back to the edge, it does nothing, out of
  the app too; after a change of the theme with a page open, the same. With three buttons, a held back button shrinks
  the page in place. `docs/motion.md` ("Android's predictive back", "Facts") says how a gesture is made from `adb` and
  how the log tells which Android decided;
- the screens: on the reference no page scrolls; the worst case, as "Supported screen sizes" says;
- the keyboard, on each page with a field: what is docked at the bottom sits right above it, and once it is closed goes
  back down, before the keyboard has slid away. Nothing but this pass checks it:
  - closed by the back button and its gesture, by a digit of the date and by "Add";
  - made taller by its emoji (on Android 10, by their search);
  - after a change of the theme or of the font size with the keyboard up, which recreate the activity, with the app in
    front and away;
  - on a page opened as the keyboard leaves: a row of Home tapped right after "Close", which
    `adb shell settings put global animator_duration_scale 10` gives the time for.

  `uiautomator dump` gives the bounds of the docked button, and `dumpsys window` the keyboard's (`type=ime`; on Android
  10, `contentTopInsets` in `dumpsys input_method`). Android 10 refuses `cmd uimode night`: its battery saver turns the
  dark theme on (`dumpsys battery unplug`, then `settings put global low_power 1`);
- each page and each state a change touched: Home's list and its colors of freshness, the selection and the deletion
  with "Undo", the page that adds products, the page that edits a product, About;
- each failure's snackbar, on a debug build, as `docs/testing.md` ("The failure snackbars") says;
- a long press selects without delivering the tap that opens the product, and vibrates. It waits Android's "Touch & hold
  delay" (`adb shell settings put secure long_press_timeout 1500`; `delete` restores it, which the app sees once
  restarted), on Home's rows and on the date's backspace, and a change of the setting applies while the app runs;
- the scanner: its permission is asked on the first opening, a refusal says "Camera not available. Type the name", and a
  code held to the camera closes it and names the product. A change of the theme or of the font size with the scanner on
  leaves its preview drawn; one with its permission's dialog up opens it once allowed, or says "Camera not available"
  once refused. The emulator's back camera is the host's webcam with `emulator -avd <avd> -camera-back webcam0`, which
  reads a code shown on a phone's screen. Without a webcam, the virtual scene shows the preview but no code, and a
  scratch `BarcodeCamera` in `native.tsx`, never committed, that answers a barcode a moment after the scanner opens,
  checks all that follows the camera;
- with TalkBack, each page: every control heard with its role and name; the fields with their text and their name, each
  letter typed heard (then as "replaced": "Known gaps" in `AGENTS.md`); a product's row and the date's backspace with
  their held action ("Double-tap and hold to Select", "to Clear"); the digits as they are typed, the product added, the
  snackbar's text and "Undo" as it appears; nothing under Home's open menu, and its item reached; each link of About and
  the 48dp of a card's repository; the scanner's attribution, "From Open Food Facts", as a link of its own;
- with the app in Arabic (`adb shell cmd locale set-app-locales net.gaudo.fridgy --locales ar`; `--locales ""` gives the
  phone's language back), nothing is mirrored: the date's keypad reads 1 2 3, and the help under the name reads in its
  order. A product named in Arabic or Hebrew is drawn whole, its letters from right to left, at the left of its row;
- on the tablet and the foldable, the turns, the fold and the narrow window of "Supported screen sizes".

### Driving TalkBack

From `adb`, as a finger, through the emulator's console (API 37's image, TalkBack 17, 4 December 2026):

- turn it on with `adb shell settings put secure enabled_accessibility_services
  com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService` and
  `settings put secure accessibility_enabled 1` (an empty list and `0` turn it off). Grant it its notifications first
  (`adb shell pm grant com.google.android.marvin.talkback android.permission.POST_NOTIFICATIONS`), or its dialog asks at
  each start;
- what it says is in the log once its settings ("Advanced settings", "Developer settings") have the log output level at
  "Verbose": `adb logcat | grep -o 'Speaking fragment text="[^"]*"'`. "Display speech output" writes it on screen too,
  in a window that takes the touches of the bottom of the screen;
- `uiautomator dump` restarts TalkBack, and its focus is lost: read the screen with `screencap`, where its focus is
  green;
- `adb shell input` reaches the app past TalkBack at times: a touch goes through the console, on the panel's
  coordinates, 0 to 32767 on each axis of the 1080x2400 panel, over which the reference's 960x2178 is scaled by
  2400/2178 and centered:

  ```bash
  adb emu event send EV_ABS:ABS_MT_SLOT:0 EV_ABS:ABS_MT_TRACKING_ID:7 EV_ABS:ABS_MT_POSITION_X:16384 EV_ABS:ABS_MT_POSITION_Y:16384 EV_ABS:ABS_MT_PRESSURE:50 EV_KEY:BTN_TOUCH:1 EV_SYN:0:0
  ```

  ```bash
  adb emu event send EV_ABS:ABS_MT_PRESSURE:0 EV_ABS:ABS_MT_TRACKING_ID:-1 EV_KEY:BTN_TOUCH:0 EV_SYN:0:0
  ```

- a touch and its lift explore what is under it; two, 50 ms apart, are the double tap that activates what has the focus,
  wherever they land; the second held 1.5 s is the held double tap. Moves (`ABS_MT_POSITION_X` alone, then `EV_SYN:0:0`)
  between them make a swipe: to the right, the next item;
- a debug build's LogBox, the bar of warnings at the bottom, takes TalkBack's focus, and with it a press of the back
  button: dismiss it, or judge the release.

## Icons, splash and the icon fonts

The launcher icons in `android/app/src/main/res` are generated from `assets/logo.svg` by `@capacitor/assets`, run with
`bunx`, on the app's surface color (`surface` in `scripts/palette.ts`). After a change of a logo or of a surface color,
run it and commit the files it changed:

```bash
bun run update-assets
```

The command also undoes what the generator does beside: it puts `AndroidManifest.xml` back as it was, and removes the
splash images. The generator writes no `<monochrome>` layer, which Android 13's themed icons draw by its alpha: the
command writes `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml` again, with the foreground as that layer,
since the logo is drawn on a transparent ground. Android draws the splash itself, with the launcher icon, on the
surface's color (`values-v31/styles.xml` from Android 12, `values/styles.xml` before), which the command writes into
`values/splash.generated.xml` and `values-night/splash.generated.xml`.

The icon fonts, in `android/app/src/main/assets/fonts/`, are not committed: `bun install` writes them
(`bun run update-icons`). `MaterialSymbolsRounded.ttf`, 15 MB, every icon, is decompressed from its package's WOFF2,
which Android cannot read. `TablerIcons.ttf`, 2 MB, is copied as its package ships it. Its glyphs are drawn by
codepoint, which a test compares with the package's CSS (`src/material/category-icon.test.ts`): an upgrade that moves
one fails it.

## Licenses

The About page lists what the release ships, in two files of `src/infrastructure/licenses/`, committed when they change:

- `bun run update-licenses`, which CI checks: the packages of Metro's bundle and of the icon fonts, which no bundle
  holds (`FONT_PACKAGES` in `scripts/licenses.ts`);
- `bun run update-android-licenses`, which needs Gradle: the Android libraries, from their POMs, and what no POM
  describes, listed by hand in `nativeEntries` (`scripts/licenses.ts`), the C and C++ compiled into the native libraries
  and the modules built from sources. After an upgrade of React Native, of Fresco, of op-sqlite or of the NDK,
  `nativeEntries` is read again, as its comment says.

Both fail on a license outside `ALLOWED`, the ones an AGPL app may ship with: a new one is the author's decision, never
a line added to pass. A package whose package.json declares no license, as Tabler's font, takes the one read by hand
from its license file, in `LICENSES_READ`, at its version: an upgrade stops the generation until the file is read again.

Fresco depends on Bolts' tasks 1.4.0, under BSD with Facebook's PATENTS, which Meta relicensed under MIT in 2018 without
publishing a release ([meta/fresco#2257](https://github.com/meta/fresco/issues/2257)). `android/bolts-tasks` is that MIT
code (`provenance.json` holds its commit and each file's git blob id), built as a module, which
`android/app/build.gradle` puts in the place of `com.parse.bolts:bolts-tasks`. Should Fresco drop Bolts, or a release of
it under MIT appear, the module goes.

## Version and release

The version is `YEAR.MONTH.N`, N counting the releases of the month from 0 (`2026.10.0`, `2026.10.1`, `2026.11.0`), with
no leading zeros, which `package.json` rejects. A release:

1. sets the version only in `package.json`; `android/app/build.gradle` reads it as `versionName` and derives the
   `versionCode`, `YEAR * 10000 + MONTH * 100 + N` (20261000), always higher than the last one, as the Play Store
   requires;
2. regenerates the licenses ("Licenses", above), and commits the files when they change;
3. runs `bun run typecheck`, `bun run test`, `bun run lint`, the bundle check and `bun run storage-check`;
4. runs the pass above on the target image, on the release build; every item under "Known gaps" that the emulator can
   settle is settled then, and removed;
5. is built (`./gradlew bundleRelease`) and uploaded to the Play Console as an AAB signed with the upload key of the
   previous releases (Play App Signing holds the app's key; `build.gradle` signs no release), with the AAB's size noted,
   and the console brought up to date with it: the store listing (screenshots and description of the app as it is, the
   "What's new" text), the Data safety form (the developer collects nothing; the camera, for the scanner; a scanned
   barcode is sent to Open Food Facts), the privacy policy's URL
   (`https://github.com/fgaudo/fridgy/blob/main/PRIVACY.md`, the one About links) and no link to the old docs site
   (`fgaudo.github.io/fridgy`, gone). The owner signs the AAB from the repository's root, since the key and its passwords never leave their hands; `jarsigner` asks for the passwords (`keytool -list -keystore <upload.keystore>` gives the alias):

   ```bash
   jarsigner -keystore <upload.keystore> -signedjar android/app/build/outputs/bundle/release/fridgy.aab android/app/build/outputs/bundle/release/app-release.aab <alias>
   ```

6. is tagged in git (`v2026.10.0`). From then on, the migrations it holds never change (the `add-service` skill,
   "Migrations").

### The first release of this app

It replaces 1.0.8 (August 2025, another codebase: SvelteKit, Capacitor 7, minSdkVersion 23), the one on the Play Store,
as an update: its `versionCode` over 1.0.8's 10. Decided, and to be done before it:

- **The products of 1.0.8 are not carried over** (28 October 2026). It kept them in a native SQLite database
  (`fridgy.db`), which nothing in this app reads, with `allowBackup="false"`. The "What's new" text says that the
  products are to be entered again.
- `minSdkVersion` goes from 23 to 29: phones on Android 6 to 9 keep 1.0.8 and get no update, which the Play Console
  reports.
- **It ships on React Native**, not on the WebView the app was first written for (29 October 2026). The items of "Known
  gaps" in `AGENTS.md` that concern the move (motion) are settled or accepted by the author before it.

Remove this section once the release is out.
