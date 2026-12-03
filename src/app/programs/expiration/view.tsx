import type * as Tea from '@fgaudo/effect-tea'
import * as Duration from 'effect/Duration'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { handlers, type View } from '#libs/tea-react/tea-react.ts'
import { color, icon, pressed, shape, type } from '#styles'
import type { Control, DateChoice, DatePart, Digit, Keys, Message, Model, Tone } from './program.ts'

// No weekday: a date read off a package has none.
const formatDay = (date: Day.Day) => Day.format(date, { day: 'numeric', month: 'short', year: 'numeric' })

// The month's name as the stored date spells it.
const formatMonth = (date: Day.Day) => Day.format(date, { month: 'short' })

// What comes between the parts of a day proposed: `12 Dec 2026`, `Dec 12, 2026`, `2026 Dec 12`.
const separators: Readonly<Record<DateOrder.DateOrder, readonly [string, string]>> = {
  DMY: [' ', ' '],
  MDY: [' ', ', '],
  YMD: [' ', ' '],
}

const placeholders: Readonly<Record<DateOrder.Field, string>> = { day: 'DD', month: 'MM', year: 'YY' }

const hints: Readonly<Record<DateOrder.DateOrder, string>> = {
  DMY: 'Day and month, then year if needed',
  MDY: 'Month and day, then year if needed',
  YMD: 'Year if needed, then month and day',
}

const orderTitles: Readonly<Record<DateOrder.DateOrder, string>> = {
  DMY: 'day, month, year',
  MDY: 'month, day, year',
  YMD: 'year, month, day',
}

const rows: ReadonlyArray<ReadonlyArray<Digit>> = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']]

const styles = StyleSheet.create({
  label: { ...type.labelMedium, color: color.onSurfaceVariant },
  // As tall as its digits, whatever it shows: the keys under it do not move.
  typing: { minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  digits: { ...type.titleLarge, letterSpacing: 2, color: color.onSurface },
  typingText: { ...type.bodyMedium, textAlign: 'center', color: color.onSurfaceVariant },
  result: { alignSelf: 'stretch', gap: 8 },
  // One line, as tall as a toggle in every state: nothing moves as a second day comes or goes.
  dates: { flexDirection: 'row', gap: 8 },
  big: { flex: 1, minHeight: 40, justifyContent: 'center' },
  bigText: { ...type.headlineLarge, textAlign: 'center' },
  // Material's small outlined toggle button, side by side. Half the line each, a lone one included.
  toggle: {
    flexBasis: '50%',
    flexShrink: 1,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: shape.full,
    borderWidth: 1,
  },
  toggleText: { ...type.labelLarge, textAlign: 'center' },
  error: { ...type.titleMedium, flex: 1, minHeight: 40, textAlignVertical: 'center', color: color.error },
  // The top of the page's panel: the page docks its buttons under it, on the same color.
  keypad: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderTopLeftRadius: shape.extraLarge,
    borderTopRightRadius: shape.extraLarge,
    backgroundColor: color.surfaceContainer,
  },
  keys: { gap: 8, width: '100%', maxWidth: 480, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  // Material's medium button.
  key: { flex: 1, minHeight: 56, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
  keyLabel: { ...type.headlineSmall },
  // At its size, whatever the font: a key's width is fixed, and the display shows the same order in its placeholders,
  // which grow.
  orderLabel: { ...type.labelLarge },
})

/** Whether a control is drawn on: one held is drawn as it will take. */
const isOn = (control: Control) => control._tag !== 'Off'

/** What a control sends when pressed: only one that takes. */
const onPress = (control: Control, dispatch: Tea.Dispatch<Message>) =>
  control._tag === 'Takes' ? handlers(dispatch).on(control.message) : undefined

const activate = [{ name: 'activate' }] as const

// Pressed, a small button's 40dp reach Material's 48dp of touch.
const toggleSlop = { top: 4, bottom: 4 } as const

type Tint = typeof color.onSurface

/**
 * A toggle's container, then what was typed and what the day adds. The chosen one is filled with the same orange in
 * both schemes. Its added digits take the secondary's fixed variant: the primary's is too close to its typed digits.
 */
const lookOf = (isChosen: boolean, isLocked: boolean): Readonly<{ container: ColorValue; typed: Tint; added: Tint }> =>
  isLocked
    ? {
      container: isChosen ? color.disabledContainer : 'transparent',
      typed: color.disabledContent,
      added: color.disabledContent,
    }
    : isChosen
    ? { container: color.primaryFixed, typed: color.onPrimaryFixed, added: color.onSecondaryFixedVariant }
    : { container: 'transparent', typed: color.onSurface, added: color.outline }

/**
 * A day offered, as a toggle: spelled out, what was typed in full, what the day adds dimmer. The separators were not
 * typed, so they are added. The chosen one is filled at once: its text changes with the fill, and would vanish on the
 * dark surface during a fade.
 */
const toggle = (
  { date, parts, choice }: DateChoice,
  order: DateOrder.DateOrder,
  isLocked: boolean,
  dispatch: Tea.Dispatch<Message>,
) => {
  const choose: Control = choice._tag === 'Offered' ? choice.choose : { _tag: 'Off' }
  const isChosen = choice._tag === 'Chosen'
  // The chosen day stays enabled, as Material's selected segment: a tap shows its ripple and changes nothing.
  const isDisabled = isChosen ? isLocked : choose._tag !== 'Takes'
  const { container, typed, added } = lookOf(isChosen, isLocked)
  const tones: Readonly<Record<Tone, Tint>> = { Typed: typed, Added: added }
  const piece = (key: string, text: string, tint: Tint) => <Text key={key} style={{ color: tint }}>{text}</Text>
  const drawn = (part: DatePart) =>
    Match.valueTags(part, {
      Day: (day) => [piece('day-typed', day.typed, typed), piece('day-added', day.added, added)],
      Month: ({ tone }) => [piece('month', formatMonth(date), tones[tone])],
      Year: (year) => [
        piece('year-century', year.century, added),
        piece('year-typed', year.typed, typed),
        piece('year-added', year.added, added),
      ],
    })
  return (
    <Touchable
      key={date}
      accessibilityRole='button'
      accessibilityLabel={formatDay(date)}
      accessibilityState={{ selected: isChosen, disabled: isDisabled }}
      // An unchosen day's, kept once chosen: the press that chooses it would otherwise lose its ripple (`pressed`).
      androidRipple={{ color: pressed.onSurface }}
      disabled={isDisabled}
      hitSlop={toggleSlop}
      style={[styles.toggle, { backgroundColor: container, borderColor: isChosen ? container : color.outlineVariant }]}
      onPress={onPress(choose, dispatch)}
    >
      <Text style={styles.toggleText}>
        {parts.map((part, index) => [
          index === 0 ? null : piece(`separator-${index}`, separators[order][index - 1] ?? '', added),
          ...drawn(part),
        ])}
      </Text>
    </Touchable>
  )
}

/**
 * "Expires on" over the date the digits name, across the page: the days to pick among, as toggles; the order's
 * placeholders while they name none yet; the stored date, spelled out; or the error.
 */
export const result: View<Model, Message> = (model, dispatch) => {
  const big = (content: string, tint: typeof color.onSurface) => (
    <Box style={styles.big} key='big'>
      <Text style={[styles.bigText, { color: tint }]}>{content}</Text>
    </Box>
  )
  return (
    <Box key='date-result' style={styles.result}>
      <Text style={styles.label}>Expires on</Text>
      {/* Drawn at once: a fade here delayed the first key's date (`docs/motion.md`). */}
      <Box style={styles.dates}>
        {Match.valueTags(model.result, {
          Blank: () => big(' ', color.onSurface),
          Placeholder: ({ order }) =>
            big(DateOrder.fieldsIn[order].map((field) => placeholders[field]).join(' / '), color.outline),
          Stored: ({ date }) => big(formatDay(date), color.onSurface),
          NoExpiration: () => big('No expiration', color.onSurface),
          Choosing: ({ order, choices }) =>
            choices.map((choice) => toggle(choice, order, Opt.isNone(model.maybeKeys), dispatch)),
          NamingNothing: () => <Text style={styles.error}>Not an upcoming date</Text>,
        })}
      </Box>
    </Box>
  )
}

/**
 * A keypad of the app's own, always where the thumb expects it: Material's tonal buttons in a button group's pills,
 * under the digits as typed, never cut: how to read them is the result's.
 * The order's key, a function key as on a calculator, shows the order in use and reads the digits in the next.
 */
export const keypad: View<Model, Message> = (model, dispatch) => {
  const off: Control = { _tag: 'Off' }
  const key = (
    id: string,
    label: ReactNode,
    title: string,
    look: Readonly<{ container: ColorValue; layer: typeof pressed.onSurface }>,
    press: Control,
    hold: Control = off,
    maybeHoldDelay: Opt.Option<Duration.Duration> = Opt.none(),
  ) => (
    // Not exclusive, and taken as the finger lands: each key follows its own finger, where a button that is exclusive
    // lets one finger press at a time (`docs/date-entry.md`). A screen reader's double tap is the one action declared,
    // so it needs no reading of the event.
    <Touchable
      key={id}
      exclusive={false}
      accessibilityRole='button'
      accessibilityLabel={title}
      accessibilityState={{ disabled: press._tag !== 'Takes' }}
      accessibilityActions={activate}
      onAccessibilityAction={onPress(press, dispatch)}
      androidRipple={{ color: look.layer }}
      disabled={press._tag !== 'Takes' && hold._tag !== 'Takes'}
      style={[styles.key, { backgroundColor: isOn(press) ? look.container : color.disabledContainer }]}
      onPressIn={onPress(press, dispatch)}
      // Until the system has told its delay, a hold waits Gesture Handler's own.
      delayLongPress={Opt.getOrUndefined(Opt.map(maybeHoldDelay, Duration.toMillis))}
      onLongPress={onPress(hold, dispatch)}
    >
      {label}
    </Touchable>
  )
  const tintOf = (control: Control) => (isOn(control) ? color.onSurface : color.disabledContent)
  const tonal = { container: color.surfaceContainerHighest, layer: pressed.onSurface }
  const keyOf = (of: (keys: Keys) => Control) => Opt.match(model.maybeKeys, { onNone: () => off, onSome: of })
  const digitKey = (digit: Digit) => {
    const press = keyOf(({ typeDigit }) => typeDigit[digit])
    return key(digit, <Text style={[styles.keyLabel, { color: tintOf(press) }]}>{digit}</Text>, digit, tonal, press)
  }
  const orderKey = Match.valueTags(model.order, {
    Unknown: () => key('order', null, 'Date order', tonal, off),
    Known: ({ order, next }) =>
      key(
        'order',
        <Text
          allowFontScaling={false}
          style={[styles.orderLabel, { color: isOn(next) ? color.onSecondaryContainer : color.disabledContent }]}
        >
          {DateOrder.fieldsIn[order].map((field) => placeholders[field]).join('/')}
        </Text>,
        `Date order: ${orderTitles[order]}. Change`,
        { container: color.secondaryContainer, layer: pressed.onSecondaryContainer },
        next,
      ),
  })
  const erase = keyOf(({ eraseDigit }) => eraseDigit)
  const clear = keyOf(({ clearDate }) => clearDate)
  const clearDelay = Opt.flatMap(model.maybeKeys, ({ maybeHoldDelay }) => maybeHoldDelay)
  return (
    <Box key='keypad' style={styles.keypad}>
      <Box style={styles.keys}>
        <Box style={styles.typing}>
          {/* Keyed by what it shows: Fabric keeps a label that a reused text no longer gives. */}
          {Match.valueTags(model.typing, {
            Blank: () => null,
            Hint: ({ order }) => <Text key='hint' style={styles.typingText}>{hints[order]}</Text>,
            Digits: ({ digits }) => (
              <Text key='digits' accessibilityLabel={`Typed ${digits}`} style={styles.digits}>{digits}</Text>
            ),
            TypeToChange: () => <Text key='change' style={styles.typingText}>Type a new date to change it</Text>,
          })}
        </Box>
        {rows.map((row) => <Box key={row.join('')} style={styles.row}>{row.map(digitKey)}</Box>)}
        <Box style={styles.row}>
          {orderKey}
          {digitKey('0')}
          {key('erase', icon('backspace', tintOf(erase)), 'Backspace. Hold to clear', tonal, erase, clear, clearDelay)}
        </Box>
      </Box>
    </Box>
  )
}
