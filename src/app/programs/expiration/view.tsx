import type * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, Pressable, StyleSheet, Text } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { handlers, type View } from '#libs/tea-react/tea-react.ts'
import { color, duration, easing, icon, shape, type } from '#styles'
import type { DateChoice, DatePart, Digit, Message, Model, Tone } from './program.ts'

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

// A crossfade (`docs/motion.md`): what leaves keeps its place in the native tree while what comes is drawn there.
const fade = {
  entering: FadeIn.duration(duration.short4).easing(easing.standardDecelerate),
  exiting: FadeOut.duration(duration.short4).easing(easing.standardAccelerate),
}

const rows: ReadonlyArray<ReadonlyArray<Digit>> = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']]

const styles = StyleSheet.create({
  label: { ...type.labelMedium, color: color.onSurfaceVariant },
  // As tall as its digits, whatever it shows: the keys under it do not move.
  typing: { minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  digits: { ...type.titleLarge, letterSpacing: 2, color: color.onSurface },
  typingText: { ...type.bodyMedium, textAlign: 'center', color: color.onSurfaceVariant },
  // As tall as "Expires on" and two dates, the most offered: nothing moves as a second comes or goes.
  result: { alignSelf: 'stretch', minHeight: 16 + 2 * (8 + 56), gap: 8 },
  dates: { gap: 8 },
  // The chosen toggle's container, a layer of its own: it fades in and out as the choice moves.
  fill: { ...StyleSheet.absoluteFill, borderRadius: shape.large, backgroundColor: color.surfaceContainerHighest },
  big: { ...type.dateDisplay, textAlign: 'center' },
  // Material's outlined toggle, scaled to the date it holds.
  toggle: {
    alignSelf: 'stretch',
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: shape.large,
    borderWidth: 1,
  },
  error: { ...type.titleMedium, minHeight: 56, textAlignVertical: 'center', color: color.error },
  // The top of the page's panel: the page docks its button under it, on the same color. Its keys are 56dp on the
  // reference, 80dp at the most, and take two thirds of the height a screen has beyond it (`docs/date-entry.md`),
  // against the one third of the room above, which grows by 1. Its basis is its content's: Yoga, in a scroll's
  // content, ignored a `flexBasis` and grew the panel from its padding.
  keypad: {
    flexGrow: 2,
    maxHeight: 16 + 28 + 8 + 4 * 80 + 3 * 8 + 16,
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 24,
    borderTopLeftRadius: shape.extraLarge,
    borderTopRightRadius: shape.extraLarge,
    backgroundColor: color.surfaceContainer,
  },
  keys: { flexGrow: 1, minHeight: 28 + 8 + 4 * 56 + 3 * 8, gap: 8, width: '100%', maxWidth: 480, alignSelf: 'center' },
  row: { flex: 1, flexDirection: 'row', gap: 8 },
  key: { flex: 1, minHeight: 56, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
  keyLabel: { ...type.headlineSmall },
  // At its size, whatever the font: a key's width is fixed, and the display shows the same order in its placeholders,
  // which grow.
  orderLabel: { ...type.labelLarge },
})

/**
 * A day offered, as a toggle: spelled out, what was typed in full, what the day adds dimmer. The separators were not
 * typed, so they are added.
 */
const toggle = (
  { date, parts, choice }: DateChoice,
  order: DateOrder.DateOrder,
  isLocked: boolean,
  dispatch: Tea.Dispatch<Message>,
) => {
  const { on } = handlers(dispatch)
  const maybeChoose = choice._tag === 'Offered' ? choice.maybeChoose : Opt.none()
  const isChosen = choice._tag === 'Chosen'
  // The same whether chosen or not: the choice is the container's color alone, which fades. Both read on either
  // ground, in both schemes: the added digits at 4.9:1 at the least.
  const typed = isLocked ? color.disabledContent : color.onSurface
  const added = isLocked ? color.disabledContent : color.onSurfaceVariant
  const tones: Readonly<Record<Tone, typeof color.onSurface>> = { Typed: typed, Added: added }
  const piece = (key: string, text: string, tint: typeof color.onSurface) => (
    <Text key={key} style={{ color: tint }}>{text}</Text>
  )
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
    <Pressable
      key={date}
      accessibilityRole='button'
      accessibilityLabel={formatDay(date)}
      accessibilityState={{ selected: isChosen, disabled: isLocked }}
      style={[styles.toggle, { borderColor: color.outlineVariant }]}
      onPress={Opt.match(maybeChoose, { onNone: () => undefined, onSome: on })}
    >
      {isChosen ? <Animated.View key='fill' {...fade} pointerEvents='none' style={styles.fill} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.big}>
        {parts.map((part, index) => [
          index === 0 ? null : piece(`separator-${index}`, separators[order][index - 1] ?? '', added),
          ...drawn(part),
        ])}
      </Text>
    </Pressable>
  )
}

/**
 * "Expires on" over the date the digits name, across the page: the days to pick among, as toggles; the order's
 * placeholders while they name none yet; the stored date, spelled out; or the error.
 */
export const result: View<Model, Message> = (model, dispatch) => {
  const big = (content: string, tint: typeof color.onSurface) => (
    <Box style={[styles.toggle, { borderColor: 'transparent' }]} key='big'>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.big, { color: tint }]}>{content}</Text>
    </Box>
  )
  return (
    <Box key='date-result' style={styles.result}>
      <Text style={styles.label}>Expires on</Text>
      {/* Keyed by what it shows: the stored date, none, or the date being typed, which crossfade. */}
      <Animated.View
        key={model.result._tag === 'Stored' ? 'stored' : model.result._tag === 'NoExpiration' ? 'none' : 'typed'}
        {...fade}
        style={styles.dates}
      >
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
      </Animated.View>
    </Box>
  )
}

/**
 * A keypad of the app's own, always where the thumb expects it: Material's tonal buttons in a button group's pills,
 * under the digits as typed, never cut: how to read them is the result's.
 * The order's key, a function key as on a calculator, shows the order in use and reads the digits in the next.
 */
export const keypad: View<Model, Message> = (model, dispatch) => {
  const { on } = handlers(dispatch)
  const key = (
    id: string,
    label: ReactNode,
    title: string,
    look: Readonly<{ container: typeof color.onSurface }>,
    maybePress: Opt.Option<Message>,
    maybeHold: Opt.Option<Message> = Opt.none(),
  ) => (
    <Pressable
      key={id}
      accessibilityRole='button'
      accessibilityLabel={title}
      accessibilityState={{ disabled: Opt.isNone(maybePress) }}
      style={[styles.key, { backgroundColor: Opt.isSome(maybePress) ? look.container : color.disabledContainer }]}
      onPress={Opt.match(maybePress, { onNone: () => undefined, onSome: on })}
      onLongPress={Opt.match(maybeHold, { onNone: () => undefined, onSome: on })}
    >
      {label}
    </Pressable>
  )
  const tintOf = (maybe: Opt.Option<unknown>) => (Opt.isSome(maybe) ? color.onSurface : color.disabledContent)
  const tonal = { container: color.surfaceContainerHighest }
  const digitKey = (digit: Digit) => {
    const maybeMessage = Opt.flatMap(model.maybeKeys, ({ typeDigit }) => typeDigit[digit])
    return key(
      digit,
      <Text style={[styles.keyLabel, { color: tintOf(maybeMessage) }]}>{digit}</Text>,
      digit,
      tonal,
      maybeMessage,
    )
  }
  const orderKey = Match.valueTags(model.order, {
    Unknown: () => key('order', null, 'Date order', tonal, Opt.none()),
    Known: ({ order, maybeNext }) =>
      key(
        'order',
        <Text
          allowFontScaling={false}
          style={[styles.orderLabel, {
            color: Opt.isSome(maybeNext) ? color.onSecondaryContainer : color.disabledContent,
          }]}
        >
          {DateOrder.fieldsIn[order].map((field) => placeholders[field]).join('/')}
        </Text>,
        `Date order: ${orderTitles[order]}. Change`,
        { container: color.secondaryContainer },
        maybeNext,
      ),
  })
  const erase = Opt.flatMap(model.maybeKeys, ({ maybeEraseDigit }) => maybeEraseDigit)
  const clear = Opt.flatMap(model.maybeKeys, ({ maybeClearDate }) => maybeClearDate)
  return (
    <Box key='keypad' style={styles.keypad}>
      <Box style={styles.keys}>
        <Box style={styles.typing}>
          {Match.valueTags(model.typing, {
            Blank: () => null,
            Hint: ({ order }) => <Text style={styles.typingText}>{hints[order]}</Text>,
            Digits: ({ digits }) => <Text accessibilityLabel={`Typed ${digits}`} style={styles.digits}>{digits}</Text>,
            TypeToChange: () => <Text style={styles.typingText}>Type a new date to change it</Text>,
          })}
        </Box>
        {rows.map((row) => <Box key={row.join('')} style={styles.row}>{row.map(digitKey)}</Box>)}
        <Box style={styles.row}>
          {orderKey}
          {digitKey('0')}
          {key('erase', icon('backspace', tintOf(erase)), 'Backspace. Hold to clear', tonal, erase, clear)}
        </Box>
      </Box>
    </Box>
  )
}
