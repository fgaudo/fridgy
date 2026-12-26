# Design: vibrations

In `src/infrastructure/haptics` and the programs that vibrate. Read [`AGENTS.md`](../AGENTS.md), the `add-service` skill
and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing it.

## Decisions

- **Few vibrations, each with one meaning.** Material defers to Android's haptics principles: less is more, the same
  effect for the same kind of event, and no haptics rather than buzzy ones. The app has three (`Feedback`), named after
  Android's `HapticFeedbackConstants`.
- **A vibration is a command, started by `update`**: its transition decides it, as it decides a snackbar, so the
  programs' tests check it. A program lists `Haptics` directly: a feedback means the same to every page.
- **React Native's `Vibration` plays it**, as patterns (`haptics.react-native.ts`): a short pulse for `Confirm`, a longer
  one for `LongPress`, two for `Reject`. They stand for the system's constants (`View.performHapticFeedback`), which
  React Native does not reach: a small native module would, would respect "Touch feedback" on every version, and would
  give the keypad a key click. The app declares `VIBRATE` for them.
- **A vibration the platform refuses** is a `HapticsError`, which the programs log as a warning and go past.

## What vibrates

| Feedback    | When                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| `LongPress` | a long press on a row of Home's list, whether it selects the row or deselects it                     |
| `Confirm`   | a product added; a product edited and saved; the selected products deleted; a barcode read           |
| `Reject`    | every failure a snackbar tells (add, save, delete, undo, date order, product gone); the camera fails |

A barcode read vibrates because the phone is then pointed at the product, not looked at. A product that is gone when
saved is a `Reject`: the save did not happen. An undo that fails while a later deletion offers its own undo vibrates and
tells nothing: its snackbar would take that offer away, and those products would be lost for good.

## What does not, and why

- **Taps**, one that selects a row included: the state layer's ripple answers them. Android vibrates on a long press, not
  on a tap.
- **The keypad's keys.** A key click should last 10 to 20 ms: a longer one is buzzy at typing speed.
- **The undo, a lookup's answer, opening and closing a page.** They change what is shown, which says enough.

## Verified, and not

- Felt on a phone (Galaxy S21, Android 15) on 30 October 2026: each pattern feels like the constant it stands for.
- With "Touch feedback" off, Android 17 dropped the app's vibrations and Android 10 played them (28 October 2026, by
  `dumpsys vibrator_manager`, `dumpsys vibrator` on Android 10), but with other waveforms than these: not seen since. The
  system's vibration switch was not tried.
