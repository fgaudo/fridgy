import type * as Tea from '@fgaudo/effect-tea'
import * as Duration from 'effect/Duration'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { color, icon, motion, pressed, shape, type } from '#styles'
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
  label: { ...type.titleSmall, color: color.onSurface },
  // As tall as its digits, whatever it shows: the keys under it do not move.
  typing: { minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  digits: { ...type.titleLarge, letterSpacing: 2, color: color.onSurface },
  typingText: { ...type.bodyMedium, textAlign: 'center', color: color.onSurfaceVariant },
  result: { alignSelf: 'stretch', gap: 8 },
  // One line, as tall as a toggle in every state: nothing moves as a second day comes or goes.
  dates: { flexDirection: 'row', gap: 2 },
  big: { flex: 1, minHeight: 56, justifyContent: 'center' },
  bigText: { ...type.headlineLarge, textAlign: 'center' },
  // Material's medium outlined toggle buttons, in a connected button group, with a small one's 16dp sides: a date
  // spelled out fits half the reference's line. Half the line each, a lone one included.
  toggle: {
    flexBasis: '50%',
    flexShrink: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  toggleText: { ...type.titleMedium, textAlign: 'center' },
  // The weight tells the typed digits from the added ones even where their colors are alike, as on the chosen toggle.
  Typed: { fontWeight: '700' },
  Added: { fontWeight: '500' },
  error: { ...type.titleMedium, flex: 1, minHeight: 56, textAlignVertical: 'center', color: color.error },
  // The top of the page's panel: the page docks its buttons under it, on the same color, with the 16dp between.
  keypad: {
    paddingTop: 16,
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

/** What a key does when held, and its title for a screen reader. */
type Hold = Readonly<{ control: Control; title: string; maybeDelay: Opt.Option<Duration.Duration> }>

/** Touchable, its corners moved by a CSS transition. */
const MorphingTouchable = Animated.createAnimatedComponent(Touchable)

// A round corner is half the toggle's 56dp, not `shape.full`: a transition needs two numbers, and Android scales
// every radius down when two on a side overflow it, which would square the inner 8dp.
const roundCorner = 28

/** A corner of a toggle: round outside the group and on the chosen toggle, Material's 8dp inside the group. */
const cornerOf = (isInner: boolean, isChosen: boolean) => isInner && !isChosen ? shape.small : roundCorner

type Tint = typeof color.onSurface

/**
 * A toggle's container, then what was typed and what the day adds. The chosen one is Material's selected filled
 * toggle. No role on `primary` is far enough from `onPrimary` to be read, so both tones take it, and the weight tells
 * them apart.
 */
const lookOf = (isChosen: boolean, isLocked: boolean): Readonly<{ container: ColorValue } & Record<Tone, Tint>> =>
  isLocked
    ? {
      container: isChosen ? color.disabledContainer : 'transparent',
      Typed: color.disabledContent,
      Added: color.disabledContent,
    }
    : isChosen
    ? { container: color.primary, Typed: color.onPrimary, Added: color.onPrimary }
    : { container: 'transparent', Typed: color.onSurface, Added: color.onSurfaceVariant }

/**
 * A day offered, as a toggle: spelled out, what was typed in full, what the day adds dimmer. The separators were not
 * typed, so they are added. The chosen one is filled at once: its text changes with the fill, and would vanish on the
 * dark surface during a fade.
 */
const toggle = (
  { date, parts, choice }: DateChoice,
  order: DateOrder.DateOrder,
  digits: string,
  isLocked: boolean,
  inner: Readonly<{ start: boolean; end: boolean }>,
  dispatch: Tea.Dispatch<Message>,
) => {
  const choose: Control = choice._tag === 'Offered' ? choice.choose : { _tag: 'Off' }
  const isChosen = choice._tag === 'Chosen'
  // The chosen day stays enabled, as Material's selected segment: a tap shows its ripple and changes nothing.
  const isDisabled = isChosen ? isLocked : choose._tag !== 'Takes'
  const look = lookOf(isChosen, isLocked)
  const piece = (key: string, text: string, tone: Tone) => (
    <Text key={key} style={[styles[tone], { color: look[tone] }]}>{text}</Text>
  )
  const drawn = (part: DatePart) =>
    Match.valueTags(part, {
      Day: (day) => [piece('day-typed', day.typed, 'Typed'), piece('day-added', day.added, 'Added')],
      Month: ({ tone }) => [piece('month', formatMonth(date), tone)],
      Year: (year) => [
        piece('year-century', year.century, 'Added'),
        piece('year-typed', year.typed, 'Typed'),
        piece('year-added', year.added, 'Added'),
      ],
    })
  return (
    // Keyed by the digits too: a day still offered after a key, often moved to the other side, is drawn anew with its
    // corners at once. Only a tap moves them.
    <MorphingTouchable
      key={`${digits}:${date}`}
      accessibilityRole='button'
      accessibilityLabel={formatDay(date)}
      accessibilityState={{ selected: isChosen, disabled: isDisabled }}
      // An unchosen day's, kept once chosen: the press that chooses it would otherwise lose its ripple (`pressed`).
      androidRipple={{ color: pressed.onSurface }}
      disabled={isDisabled}
      style={[
        styles.toggle,
        motion.toggleShape,
        {
          borderTopStartRadius: cornerOf(inner.start, isChosen),
          borderBottomStartRadius: cornerOf(inner.start, isChosen),
          borderTopEndRadius: cornerOf(inner.end, isChosen),
          borderBottomEndRadius: cornerOf(inner.end, isChosen),
          backgroundColor: look.container,
          borderColor: isChosen ? look.container : color.outlineVariant,
        },
      ]}
      onPress={onPress(choose, dispatch)}
    >
      <Text style={styles.toggleText}>
        {parts.map((part, index) => [
          index === 0 ? null : piece(`separator-${index}`, separators[order][index - 1] ?? '', 'Added'),
          ...drawn(part),
        ])}
      </Text>
    </MorphingTouchable>
  )
}

/**
 * What "Add" or "Save" would keep when no day is offered, drawn as the chosen toggle alone: the line looks the same
 * before the first digit and after it. Nothing to choose, so nothing to press.
 */
const alone = (text: string, isLocked: boolean) => {
  const look = lookOf(true, isLocked)
  return (
    <Box
      key='alone'
      style={[
        styles.toggle,
        { borderRadius: roundCorner, backgroundColor: look.container, borderColor: look.container },
      ]}
    >
      <Text style={[styles.toggleText, styles.Added, { color: look.Added }]}>{text}</Text>
    </Box>
  )
}

/**
 * "Expires on" over the date the digits name, across the page: the days to pick among, as toggles; the order's
 * placeholders while they name none yet; what would be kept, the stored date or none, as the chosen toggle alone; or
 * the error.
 */
export const result: View<Model, Message> = memoized((model, dispatch) => {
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
          Stored: ({ date }) => alone(formatDay(date), Opt.isNone(model.maybeKeys)),
          NoExpiration: () => alone('No expiration', Opt.isNone(model.maybeKeys)),
          Choosing: ({ order, choices }) =>
            choices.map((choice, index) =>
              toggle(
                choice,
                order,
                model.typing._tag === 'Digits' ? model.typing.digits : '',
                Opt.isNone(model.maybeKeys),
                { start: index > 0, end: index < choices.length - 1 },
                dispatch,
              )
            ),
          NamingNothing: () => <Text style={styles.error}>Not an upcoming date</Text>,
        })}
      </Box>
    </Box>
  )
})

/**
 * A keypad of the app's own, always where the thumb expects it: Material's tonal buttons in a button group's pills,
 * under the digits as typed, never cut: how to read them is the result's.
 * The order's key, a function key as on a calculator, shows the order in use and reads the digits in the next.
 */
export const keypad: View<Model, Message> = memoized((model, dispatch) => {
  const off: Control = { _tag: 'Off' }
  const key = (
    id: string,
    label: ReactNode,
    title: string,
    look: Readonly<{ container: ColorValue; layer: typeof pressed.onSurface }>,
    press: Control,
    maybeHold: Opt.Option<Hold> = Opt.none(),
  ) => {
    const hold = Opt.match(maybeHold, { onNone: () => off, onSome: ({ control }) => control })
    return (
      // Not exclusive, and taken as the finger lands: each key follows its own finger, where a button that is
      // exclusive lets one finger press at a time (`docs/date-entry.md`). A screen reader asks for the press and the
      // hold as actions, its double tap and its double tap held.
      <Touchable
        key={id}
        exclusive={false}
        accessibilityRole='button'
        accessibilityLabel={title}
        accessibilityState={{ disabled: press._tag !== 'Takes' }}
        accessibilityActions={Opt.match(maybeHold, {
          onNone: () => activate,
          onSome: ({ title }) => [...activate, { name: 'longpress', label: title }],
        })}
        onAccessibilityAction={(event) =>
          onPress(event.nativeEvent.actionName === 'longpress' ? hold : press, dispatch)?.()}
        androidRipple={{ color: look.layer }}
        disabled={press._tag !== 'Takes' && hold._tag !== 'Takes'}
        style={[styles.key, { backgroundColor: isOn(press) ? look.container : color.disabledContainer }]}
        onPressIn={onPress(press, dispatch)}
        // Until the system has told its delay, a hold waits Gesture Handler's own.
        delayLongPress={Opt.getOrUndefined(
          Opt.map(Opt.flatMap(maybeHold, ({ maybeDelay }) => maybeDelay), Duration.toMillis),
        )}
        onLongPress={onPress(hold, dispatch)}
      >
        {label}
      </Touchable>
    )
  }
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
        {/* A live region: a screen reader hears what it shows as it changes, each digit typed. */}
        <Box collapsable={false} accessibilityLiveRegion='polite' style={styles.typing}>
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
          {key(
            'erase',
            icon('backspace', tintOf(erase)),
            'Backspace',
            tonal,
            erase,
            Opt.some({ control: clear, title: 'Clear', maybeDelay: clearDelay }),
          )}
        </Box>
      </Box>
    </Box>
  )
})
