---
name: android-release
description: How to build Fridgy for Android with React Native, which Android versions it supports and why, how to regenerate the launcher icons and the icon fonts, how a release is checked in the emulator, and how to version, tag and release. Use when building the Android app, upgrading React Native or a native module, changing minSdkVersion, or making a release.
---

# Android and releases

What is checked where, and why, is [`docs/testing.md`](../../../docs/testing.md); this skill holds the
commands.

## Build

The Android project is `android/`, React Native's own, whose Gradle plugin bundles the JavaScript of
`src/entrypoints/native.tsx` with Metro and compiles it to Hermes bytecode. Every variant but `dev` carries its bundle
(`debuggableVariants = ["dev"]` in `android/app/build.gradle`): no other build needs Metro's server.

```bash
cd android && ./gradlew assembleDebug
```

```bash
cd android && ./gradlew bundleRelease
```

The debug APK is `android/app/build/outputs/apk/debug/app-debug.apk`, signed with React Native's public debug key;
the release, an unsigned AAB in `android/app/build/outputs/bundle/release/`, minified by R8. A third build type,
`storageCheck`, is the storage's check (`bun run storage-check`, `docs/testing.md`): the release's build, signed
with the debug key, of `src/entrypoints/storage-check.tsx`, under its own application id, never released. A
fourth, `dev`, is the debug build without its bundle, under `.dev`: it loads the JavaScript from Metro (`bun run start`, after `adb reverse tcp:8081 tcp:8081`), at the module
`src/entrypoints/native` that `MainApplication.kt` names, and reloads on a save (README, "Develop on a device"). It
is for writing code, never for judging speed or a release. Gradle
runs on `JAVA_HOME`'s JDK, a 21 (Android Studio's `jbr`, or a distribution's), and installs the NDK the native modules need
on the first build. Without Android Studio, the SDK comes from its command-line tools: `android sdk install`
(`sdkmanager` is deprecated; `--no-metrics` keeps it from reporting usage to Google) takes `platform-tools`,
`emulator`, `platforms/android-37.0`, `build-tools/37.0.0` and the AVD's image,
`system-images/android-37.0/google_apis_playstore/x86_64`.
`-PreactNativeArchitectures=x86_64` builds for the emulator only, in a fraction of the time. The native modules
(op-sqlite, the safe area, Gesture Handler) are linked from `node_modules` by React Native's CLI, which Gradle runs from the
repository's root. The app's own, registered in `MainApplication.kt`, are the camera that reads barcodes (CameraX
and zxing-cpp, in `android/app/src/main/java/net/gaudo/fridgy/barcodecamera`), the back button held by the app,
which Android's predictive back is told of, with the views that preview its gesture over a page (`.../backbutton`), the system's delay of a long press (`.../longpress`),
Material's circular progress indicator, the ring of a product's disc (`.../circularprogress`), and the view that reads
the keyboard's inset (`.../keyboardinsets`).
They are written on the interfaces that React Native's codegen makes, in `net.gaudo.fridgy.specs`, from the specs
it finds under `src`, the files named `Native*.ts` and `*NativeComponent.ts` (`codegenConfig` in `package.json`),
on every build. After a new spec file, delete `android/app/.cxx`: CMake keeps
the configuration it made before the generated code existed, and the app then starts without the module
(`TurboModuleRegistry.getEnforcing(...): 'BarcodeCamera' could not be found`).

The JavaScript alone, without Android's toolchain, is checked by `bun run bundle` (Metro's bundle into `out/`) and
`hermesc` (`node_modules/hermes-compiler/hermesc/<platform>/hermesc -emit-binary -O -out out/index.android.hbc
out/index.android.bundle`), as CI does: a module Metro cannot resolve, or a syntax Hermes rejects, fails there.
CI also builds the debug APK for x86_64 when `android/`, a dependency or a spec changes (`docs/testing.md`, "The
Android build"): the release and `storageCheck` are built only by hand.

On Windows, a path longer than 260 characters breaks the native build (`ninja: Filename longer than 260
characters`): the C++ of a module is compiled under `android/app/.cxx`, with the module's own path in the object's.
Keep the checkout's path short (a worktree under `.claude/worktrees/` is too deep for `react-native-safe-area-context`).

## What the app is checked on

Only what can be tested is supported (`AGENTS.md`). Every dimension the app varies along has here the value it is
checked at. One that a user can reach and nothing checks is under "Known gaps" in `AGENTS.md`, with its step in
`ROADMAP.md`, until it is checked or the app is kept from it.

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

The app needs Android 10 (API 29). An Android version is supported only if the app can be tested on it, in the
Android emulator, on a Google Play image for x86_64: below API 28, Google's Play images are x86 only, at 32 bits.
The web build needed Android System WebView too, which Android 7 to 9 lack: API 29 was the lowest version that met
both. React Native runs from API 24, so `minSdkVersion` 29 (`android/build.gradle`) is now the app's choice, not
the platform's: lowering it is a decision for the author, checked in the emulator first, with `README.md` and this
file.

`compileSdkVersion` and `targetSdkVersion` are 37, `buildToolsVersion` and the NDK those of React Native's template
for the release in use (`@react-native-community/template`, its `android/build.gradle`). They move with an upgrade
of React Native, checked in the emulator on the new target; an upgrade not yet checked is listed under "Known gaps"
in `AGENTS.md` until it is. On the target's image an upgrade also checks `MainActivity`, which removes React
Native's back callback by reflection (`docs/motion.md`, "Android's predictive back", decision 3): the app stops as
it starts if `ReactActivity` declares other than one field of the type `OnBackPressedCallback`, and a swipe on Home
that leaves the app without shrinking it over the launcher says that React Native registers another callback. A
release of React Native that lets the callback be disabled ends the reflection. React Native, its CLI, its Babel
preset, its Metro config and the template move
together, at one version.

## Supported screen sizes

The pages are laid out for a reference screen **320dp wide, with 640dp between the system bars** (the status bar
and the navigation bar, which the app draws under), and every page fits it without scrolling. The width is
Android's "normal" bucket and the narrowest phone still made; the height is that of the smallest phone frame in
common use (Figma's "Android Small", 360×640dp), no phone narrower than that frame being taller than it.
No height below the reference is guaranteed: the keyboard, the user's "Font size" and "Display size" settings (up
to 200% of text) and split-screen shorten any phone's viewport, so a page's column scrolls when the screen is
shorter than its content (the page that adds products, the page that edits a product), while the page's main
action stays docked under it, in sight ("Add" and "Scan", "Save" and "Reset").
The manifest declares the width (`<supports-screens android:requiresSmallestWidthDp="320" />`), which only the Play
Store reads, to hide the app from narrower devices: an APK installs anywhere, and today no phone is narrower. The
activity is held upright (`android:screenOrientation="portrait"`): the pages are a column. The lock holds only on
a screen whose smallest width is under 600dp. On a wider one (a tablet, an unfolded phone) Android ignores
`screenOrientation`, `resizeableActivity` and the aspect ratios of an app that targets API 36 or later, in full
screen and in a window: the app fills the display, and turns with it. The opt-out that API 36 had
(`PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`) is gone at target 37, and the only exceptions are a game and the
user's own choice in the device's aspect ratio settings (Android's "Restrictions on orientation and resizability
are ignored", read on 4 December 2026). Below Android 16 the lock holds there too: on a tablet of API 29 the whole
display turned upright for the app. A window keeps the reference's width:
`<layout android:minWidth="320dp" />` on the activity, which Android 16 honours at 600dp and more. A free window
stays 320dp wide; without it, it went down to 220dp, where "Add" broke into a letter a line. In a split screen whose
divider is dragged closer, Android lays the app out wider than its part and slides the rest off the screen. The
sizes move only as the versions above do: checked in the emulator first, with `README.md`, `AGENTS.md`, the `views`
skill and this file.

In the emulator, the two checks are on one screen:

- **the reference**, where the app is developed, and where no page scrolls: on the Pixel 6 of the target's AVD,
  `adb shell wm size 960x2178` and `wm density 480`, with the three-button navigation bar
  (`adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton`). That is
  320×726dp: the status bar takes 38dp there, for the display's cutout, and the three buttons 48dp, which leaves
  640dp between them. On a profile without a cutout the status bar is 24dp, and the screen 320×712dp
  (`wm size 960x2136`);
- **the worst case**, the reference with the font at 200% (`adb shell settings put system font_scale 2.0`) and the
  keyboard open on each field: no text is clipped or covers another, every page reaches its main action, and the
  field being typed stays in sight. A page may scroll there, and look crowded. The 200% is the "Resize text" of
  WCAG (1.4.4), which asks for no loss of content or function, not for the same look; and the reference is what a
  phone of today shows at the largest "Display size". A smaller screen at 200% (a 16:9 phone, 320×533dp) is a
  combination no phone sold today makes, and is not checked.

Every change to a view is looked at on the reference; one that touches layout or text (a field, a row, a button, a
shape of fixed size) on the worst case too. The release's pass covers both, whole. `wm size reset`,
`wm density reset` and `font_scale 1.0` give the AVD its own screen back, where the pages look as most phones show
them.

After every change of the font size, restart the app (`adb shell am force-stop net.gaudo.fridgy`) before judging
a layout. React Native keeps the text measurements it made at the old size while the process lives: from 200% to
100% a page measured 9dp taller than its content and scrolled, from 100% to 200% 16dp shorter and cut the keypad's
last row. A restart measures anew. Seen on 3 December 2026, React Native 0.88; a user who changes the font with the
app open sees it until Android ends the process.

A screen wider than a phone is checked on two AVDs of the target's image, made by `avdmanager` with
`-d pixel_tablet` (1280×800dp) and `-d pixel_9_pro_fold` (852×883dp unfolded), with the GPU of "The emulator":

- **turned**: `adb shell wm user-rotation lock 0` and `lock 1` turn the display, and `wm user-rotation free` gives it
  back to the sensor. Each page upright and turned; a turn with the keyboard up, with the scanner on, with the
  fridge playing, with a selection and with the snackbar up. The pages keep their content at most 480dp wide,
  centered, and the bars and panels reach both edges. Turned, with the keyboard up, the column scrolls and the dock
  stays above the keyboard, as below the reference. The scanner's preview stays fixed on the panel, as a camera does:
  `wm` turns the display, not the device;
- **folded and unfolded**: `adb shell cmd device_state state 0` folds, `state 2` unfolds. Folded, the emulator
  sleeps whatever Android's "Continue using apps on fold" says: `adb shell input keyevent WAKEUP`, after
  `adb shell locksettings set-disabled true`. The page, its text and the keyboard pass from one screen to the
  other; folded, under 600dp, the lock holds again. The device has two displays: `screencap` takes one by `-d`,
  with the ids of `adb shell dumpsys SurfaceFlinger --display-id`;
- **a narrow window**: `adb shell settings put global enable_freeform_support 1`, then
  `adb shell am start --windowingMode 5 -n net.gaudo.fridgy/.MainActivity` opens a free window, and
  `adb shell am task resize <task> <left> <top> <right> <bottom>` (the task's id in `adb shell am stack list`)
  asks for a narrower one: the window stays 320dp wide;
- **a split screen**: `adb shell dumpsys activity service SystemUIService WMShell splitscreen moveToSideStage <task> 0`
  splits the screen with the app under it, and `exitSplitScreen <task>` ends it. Turned, the halves are side by
  side; the divider dragged to 260dp left the app 1147dp wide, offset to show its right edge.

Seen on 4 December 2026, on the release signed with the debug key, with 30 products: every page and state above, on
both AVDs, with nothing in logcat.

## The emulator

The pass of `docs/testing.md` ("The emulator, on the target image") runs on the AVD of `targetSdkVersion`'s Google
Play image, with the release build signed with the debug key, which the emulator installs:

```bash
zipalign -f -p 4 app-release-unsigned.apk aligned.apk
```

```bash
apksigner sign --ks android/app/debug.keystore --ks-pass pass:android --key-pass pass:android --out signed.apk aligned.apk
```

(both in the SDK's `build-tools/<version>/`, after `./gradlew assembleRelease`; `apksigner` runs on `JAVA_HOME`'s
Java). A debug build runs the same bundle, but starts in about five seconds and draws React Native's red screen on
an error; on Android 17 it also asks for "nearby devices", looking for Metro's server, which can be refused. The
lowest version (`minSdkVersion`'s image) is checked only after a change of `minSdkVersion`, of React Native or of a
native module.

Before judging a motion, switch Android's renderer to Vulkan, once after each boot of the emulator, then restart the
app:

```bash
adb shell setprop debug.hwui.renderer skiavk
```

The image draws with OpenGL (`skiagl`), which the emulator translates call by call for the host's GPU: every app,
Android's Settings too, then runs at about 18 ms a frame, under 60 fps. On Vulkan, which recent phones use, the
motions run at 60 fps (`docs/motion.md`, "The frames"). The property is lost at the next boot: a Google Play image
has no root to make it last. `adb shell dumpsys gfxinfo net.gaudo.fridgy` gives the frame times (`reset` before).

The emulator must draw on the host's GPU: an AVD made by `avdmanager` has `hw.gpu.mode=auto`, with which the
emulator may decide the host's drivers are unsafe and draw in software (`Switching to software rendering` in its
log, SwiftShader in `adb shell dumpsys SurfaceFlinger | grep GLES`). Set `hw.gpu.enabled=yes` and
`hw.gpu.mode=host` in the AVD's `config.ini`, or start it with `-gpu host`.

On a GNOME Wayland session, an emulator that freezes every few seconds, touches ignored, until GNOME says
"Emulator is not responding", has lost X11 events. The emulator ships its own `libX11-xcb.so.1` but loads the
system's `libX11.so.6`, and with libX11 1.8.13 the two disagree on a private struct. Qt then never owns the event
queue, and some events, the window manager's pings among them, are read into a queue nobody reads
([GNOME/mutter#3543](https://gitlab.gnome.org/GNOME/mutter/-/issues/3543), Google's issue 563833202). Move the
bundled library aside, so that the system's is loaded, and do it again after every update of the emulator:

```bash
mv ~/Android/Sdk/emulator/lib64/qt/lib/libX11-xcb.so.1 ~/Android/Sdk/emulator/lib64/qt/lib/libX11-xcb.so.1.bak
```

`grep libX11-xcb /proc/$(pgrep qemu-system)/maps` shows which one runs. Mutter's `check-alive-timeout` at 0 stopped
the freezes too, but it leaves the events lost, and turns off GNOME's warning for every other application.

Android's "Remove animations" (the three `*_scale` settings of `adb shell settings put global`) is read by
Reanimated as the app starts: after changing it, restart the app before judging a motion.

A motion is judged frame by frame from a recording: `adb exec-out screenrecord --bugreport --output-format=frames
--size 480x1088 - > frames.raw` writes each frame raw (its length, then width, height, stride and format, each a
little-endian 32-bit integer, then RGB), only when the screen changes, and `--bugreport` stamps each frame with its
time and number. Android 10's recorder keeps about 40 fps: `gfxinfo` says whether the app dropped a frame.

A gesture timed to the millisecond goes through `uinput`. `adb shell input` takes about 50 ms a call, and SELinux
keeps the shell from writing to `/dev/input`. `adb shell uinput file.jsonl` reads one JSON command a line: a
`register` of a touchscreen (`INPUT_PROP_DIRECT`, the `ABS_MT_*` axes over the screen's pixels), then `inject` of
the events and `delay` in ms, which it keeps to the millisecond (seen with `getevent -lt`, on a Galaxy S21,
4 December 2026). Android adds the device about a second after the `register`. A scratch build that logs the
list's events to `adb logcat -s ReactNativeJS` tells their order.

The pass, on both screens of "Supported screen sizes":

- the app starts: the splash on the surface's color, then Home, in the light and the dark theme
  (`adb shell cmd uimode night yes`), the system bars' icons readable on both; a change of the theme while a page is
  open redraws it in the other scheme, on the same page;
- the system bars: the app bars sit below the top inset and the content above the navigation bar, on every
  page;
- the back button, on every page: with something to close it closes it, with the keyboard open it closes
  the keyboard, with nothing left it leaves the page, and from Home it leaves the app;
- the back gesture, with gesture navigation: on Home, with nothing open, a swipe shrinks the app over the launcher;
  over a page that a press leaves, the page shrinks over a scrim, and its release plays the page's exit from where
  it stands; elsewhere it moves nothing, and its release does what the button does; taken back to the edge, it
  does nothing, out of the app too; after a change of the theme with a page open, the same. With three buttons, a
  held back button shrinks the page in place; `docs/motion.md` ("Android's
  predictive back", "Facts") says how a gesture is made from `adb` and how the log tells which Android decided;
- the screens: on the reference no page scrolls; on the worst case, with the keyboard open on each field, no text
  is clipped or covers another, every page reaches its main action, and the field being typed stays in sight;
- the keyboard, on each page with a field: what is docked at the bottom sits right above it, and once it is
  closed goes back down, before the keyboard has slid away. Nothing but this pass checks it:
  - closed by the back button and its gesture, by a digit of the date and by "Add";
  - made taller by its emoji (on Android 10, by their search);
  - after a change of the theme or of the font size with the keyboard up, which recreate the activity, with the app
    in front and away;
  - on a page opened as the keyboard leaves: a row of Home tapped right after "Close", which `adb shell settings put
    global animator_duration_scale 10` gives the time for.

  `uiautomator dump` gives the bounds of the docked button, and `dumpsys window` the keyboard's (`type=ime`; on
  Android 10, `contentTopInsets` in `dumpsys input_method`). Android 10 refuses `cmd uimode night`: its battery saver
  turns the dark theme on (`dumpsys battery unplug`, then `settings put global low_power 1`);
- each page and each state a change touched: Home's list and its colors of freshness, the selection and the
  deletion with "Undo", both steps of the page that adds products, the page that edits a product, About;
- each failure's snackbar, on a debug build, as `docs/testing.md` ("The failure snackbars") says;
- a long press selects without delivering the tap that opens the product, and vibrates; it waits Android's "Touch &
  hold delay" (`adb shell settings put secure long_press_timeout 1500`; `delete` restores it, which the app sees once
  restarted), on Home's rows and on the date's backspace, and a change of the setting applies while the app runs;
- the scanner: its permission is asked on the first opening, a refusal says "Camera not available. Type the name",
  and a code held to the camera (the emulator's back camera is the host's webcam with
  `emulator -avd <avd> -camera-back webcam0`; a code shown on a phone's screen reads; without a webcam, a scratch
  `BarcodeCamera` in `native.tsx`, never committed, that answers a barcode a moment after the scanner opens, checks
  all that follows the camera) closes it and names the
  product, and with TalkBack its attribution, "From Open Food Facts", is a link of its own (not yet tried, "Known
  gaps" in `AGENTS.md`: it is drawn as About's links are, which TalkBack reaches); a change of the theme or of the
  font size with the scanner on leaves its preview drawn, and one with its permission's dialog up opens it once
  allowed, or says "Camera not available" once refused (`docs/open-food-facts-lookup.md`). Without a webcam, the
  emulator's virtual scene shows the preview, but no code to read;
- with TalkBack, each page: every control heard with its role and name, the fields with their text and their name,
  each letter typed in a field heard (then as "replaced": "Known gaps" in `AGENTS.md`), a product's row and the date's backspace with their held action ("Double-tap and hold to Select", "to Clear"),
  the digits as they are typed, the product added, the snackbar's text and "Undo" as it appears, nothing under
  Home's open menu and its item reached, each link of About and the 48dp of a card's repository (the `views` skill,
  "Screen readers");
- with the app in Arabic (`adb shell cmd locale set-app-locales net.gaudo.fridgy --locales ar`; `--locales ""` gives
  the phone's language back), nothing is mirrored: the date's keypad reads 1 2 3, and the help under the name reads in
  its order. A product named in Arabic or Hebrew is drawn whole, its letters from right to left, at the left of its row;
- on the tablet and the foldable, the turns, the fold and the narrow window of "Supported screen sizes".

TalkBack is driven from `adb` as a finger, through the emulator's console. Seen on API 37's image, TalkBack 17, on
4 December 2026:

- turned on with `adb shell settings put secure enabled_accessibility_services
  com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService` and `settings put secure
  accessibility_enabled 1` (an empty list and `0` turn it off). Grant it its notifications first
  (`adb shell pm grant com.google.android.marvin.talkback android.permission.POST_NOTIFICATIONS`), or its
  dialog asks at each start;
- what it says is in the log once its developer settings (TalkBack's settings, "Advanced settings", "Developer
  settings") have the log output level at "Verbose": `adb logcat | grep -o 'Speaking fragment text="[^"]*"'`.
  "Display speech output", on the first page of its settings, writes it on screen too, in a window that takes the
  touches of the bottom of the screen;
- `uiautomator dump` turns TalkBack off and on again, and its focus is lost: read the screen with `screencap`, where
  TalkBack draws its focus in green. `adb shell input tap` and `input swipe` reach the app past TalkBack at times:
  a touch goes through the console, on the panel's coordinates, 0 to 32767 on each axis of the 1080x2400 panel, over
  which the reference's 960x2178 is scaled by 2400/2178 and centered:

```bash
adb emu event send EV_ABS:ABS_MT_SLOT:0 EV_ABS:ABS_MT_TRACKING_ID:7 EV_ABS:ABS_MT_POSITION_X:16384 EV_ABS:ABS_MT_POSITION_Y:16384 EV_ABS:ABS_MT_PRESSURE:50 EV_KEY:BTN_TOUCH:1 EV_SYN:0:0
```

```bash
adb emu event send EV_ABS:ABS_MT_PRESSURE:0 EV_ABS:ABS_MT_TRACKING_ID:-1 EV_KEY:BTN_TOUCH:0 EV_SYN:0:0
```

A touch and its lift explore what is under it; two, 50 ms apart, are the double tap that activates what has the
focus, wherever they land; the second held 1.5 s is the held double tap. Moves (`ABS_MT_POSITION_X` alone, then
`EV_SYN:0:0`) between them make a swipe: to the right, the next item;

- a debug build's LogBox, the bar of warnings at the bottom, takes TalkBack's focus, and with it a press of the back
  button: dismiss it, or judge the release.

The app installs over a debug build only after `adb uninstall net.gaudo.fridgy`: the two are signed with the same
key, but an install over an older schema fails on the first read, so start from a clean state anyway. The JavaScript's
log is `adb logcat -s ReactNativeJS` (the entrypoint logs from `Info` up). A vibration's delivery:
`adb shell dumpsys vibrator_manager` lists each one with its usage and whether the system ignored it. The backup:
`adb shell bmgr enable true`, `bmgr transport com.android.localtransport/.LocalTransport`,
`bmgr backupnow net.gaudo.fridgy`, then uninstall and reinstall: `restoreAtInstall` brings `databases/`, with
the products, back (seen on 6 December 2026, API 37, on the release signed with the debug key).

## Icons, splash and the icon fonts

The launcher icons in `android/app/src/main/res` are generated from `assets/logo.svg` by `@capacitor/assets` (a
generator of plain Android resources, run with `bunx`), on the app's surface color (`surface` in
`scripts/palette.ts`):

```bash
bun run update-assets
```

The command puts `AndroidManifest.xml` back as it was, since the generator reformats it, and removes the splash
images it also writes, which the app does not draw. These files are the exception to `*.generated.*` naming: their
tool fixes their names. The generator writes no `<monochrome>` layer, which Android 13's themed icons draw: the
command writes `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml` again, with the foreground as that
layer. It serves as one because the logo is drawn on a transparent ground, and Android draws the layer by its alpha
alone. Seen on the API 37 emulator on 5 December 2026: with "Wallpaper & style", "Icons", "Minimal", the Pixel
launcher themes the icon on the home screen, not in the list of apps. Android draws the splash itself, with the launcher icon, on the surface's color: from
Android 12 on `windowSplashScreenBackground` (`values-v31/styles.xml`), before it on the window's background
(`values/styles.xml`). The same command writes that color, both surfaces, into `values/splash.generated.xml` and
`values-night/splash.generated.xml`. After a change of a logo or of a surface color, run the command and commit the
files it changed.

The icon fonts, in `android/app/src/main/assets/fonts/`, are not committed: `bun install` writes them
(`bun run update-icons`). `MaterialSymbolsRounded.ttf` is decompressed from its package's WOFF2, which Android cannot
read. It is 15 MB, every icon: a view may name any. `TablerIcons.ttf` is copied as its package ships it, 2 MB: the
whole set, of which the app draws ten (`docs/product-category.md`, "The icons"). Its glyphs are drawn by codepoint,
which a test compares with the package's CSS (`src/material/category-icon.test.ts`): an upgrade that moves one
fails it.

## Licenses

The About page lists what the release ships: the packages of Metro's bundle and of the icon fonts, which no bundle
and no library holds (`bun run update-licenses`, which CI checks; `FONT_PACKAGES` in `scripts/licenses.ts`), and the Android libraries, as AboutLibraries' Gradle plugin exports them from their POMs, with what no POM
describes, listed by hand in `nativeEntries` (`scripts/licenses.ts`): the C and C++ compiled into the native libraries
(React Native's, Hermes', Fresco's, op-sqlite's SQLite, the NDK's libc++) and the modules built from sources
(`bun run update-android-licenses`, which needs Gradle). Both fail on a license outside `ALLOWED`, the ones an AGPL
app may ship with: a new one is the author's decision, never a line added to pass. A package whose package.json
declares no license, as Tabler's font, takes the one read by hand from its license file, in `LICENSES_READ`, at its
version: an upgrade stops the generation until the file is read again. After an upgrade of React Native,
of Fresco, of op-sqlite or of the NDK, `nativeEntries` is read again, as its comment says.

Fresco depends on Bolts' tasks 1.4.0, under BSD with Facebook's PATENTS, which Meta relicensed under MIT in 2018
without publishing a release ([meta/fresco#2257](https://github.com/meta/fresco/issues/2257)). `android/bolts-tasks` is
that MIT code, which entered the repository as the commit of the relicensing has it (`provenance.json` holds the
commit and each file's git blob id there; the license allows changing it, and a change shows in the history), built
as a module of the app; `android/app/build.gradle` puts it in
the place of `com.parse.bolts:bolts-tasks` for every library that asks for it. Should Fresco drop Bolts, or a release
of it under MIT appear, the module goes.

## Version and release

The version is `YEAR.MONTH.N`, N counting the releases of the month from 0 (`2026.10.0`, `2026.10.1`,
`2026.11.0`), with no leading zeros, which `package.json` rejects. A release:

1. sets the version only in `package.json`, which the About page shows; `android/app/build.gradle` reads it as
   `versionName` and derives the `versionCode`, `YEAR * 10000 + MONTH * 100 + N` (20261000), always higher
   than the last one, as the Play Store requires;
2. regenerates the licenses shown on the About page, `bun run update-licenses` and `bun run update-android-licenses`
   ("Licenses" below), and commits the files when they change;
3. runs `bun run typecheck`, `bun run test`, `bun run lint` and the bundle check; CI
   (`.github/workflows/checks.yml`) runs the same checks on the push, and `.github/workflows/android.yml` the
   debug build for x86_64 on every change of `android/`, a dependency or a spec;
4. runs the emulator pass above on the target image, on the release build; every item under "Known gaps" that the
   emulator can settle is settled then, and removed;
5. is built (`./gradlew bundleRelease`) and uploaded to the Play Console as an AAB signed with the upload key of the
   previous releases (Play App Signing holds the app's key; `build.gradle` signs no release), with the AAB's size
   noted, and the console brought up to date with it: the store listing (screenshots and description of the app as
   it is, the "What's new" text), the Data safety form (the developer collects nothing; the camera, for the scanner;
   a scanned barcode is sent to Open Food Facts), the privacy policy's URL
   (`https://github.com/fgaudo/fridgy/blob/main/PRIVACY.md`, the one About links) and no link to the old docs site
   (`fgaudo.github.io/fridgy`, gone);
6. is tagged in git (`v2026.10.0`). From then on, the migrations it holds never change (the `add-service` skill,
   "Migrations").

### The first release of this app

It replaces 1.0.8 (August 2025, another codebase: SvelteKit, Capacitor 7, minSdkVersion 23), the one on the
Play Store, as an update: its `versionCode` over 1.0.8's 10. Decided, and to be done before it:

- **The products of 1.0.8 are not carried over.** 1.0.8 kept them in a native SQLite database (`fridgy.db`,
  written by its own `SQLiteOpenHelper`), which nothing in this app reads, and it had `allowBackup="false"`,
  so no backup brings them back either. Decided on 2026-10-28: no import; the "What's new" text says that the
  products are to be entered again.
- `minSdkVersion` goes from 23 to 29 ("Supported Android versions"): phones on Android 6 to 9 keep 1.0.8 and
  get no update, which the Play Console reports.
- **It ships on React Native**, not on the WebView the app was first written for (decided on 2026-10-29). The
  items of "Known gaps" in `AGENTS.md` that concern the move (motion) are settled or accepted by
  the author before it.

Remove this section once the release is out.
