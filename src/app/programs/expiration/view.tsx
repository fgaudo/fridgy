import type * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { handlers, type View } from '#libs/tea-react/tea-react.ts'
import { color, icon, shape, type } from '#styles'
import type { DateChoice, Digit, Message, Model } from './program.ts'

// No weekday: a date read off a package has none, and two chips must fit a row of the narrowest phone.
const formatDay = (date: Day.Day) => Day.format(date, { day: 'numeric', month: 'short', year: 'numeric' })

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
  display: { ...type.dateDisplay, color: color.onSurface },
  // As tall as a chip, whatever it shows: the cluster above it stays where it is.
  line: { alignSelf: 'stretch', minHeight: 32, marginTop: 12, alignItems: 'center', justifyContent: 'center' },
  lineText: { ...type.bodySmall, textAlign: 'center', paddingHorizontal: 16 },
  day: { ...type.bodyLarge, textAlign: 'center', color: color.onSurface },
  chipRow: { alignSelf: 'stretch', flexGrow: 0 },
  chips: { flexGrow: 1, justifyContent: 'center', gap: 8 },
  chip: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 16,
    borderRadius: shape.small,
    borderWidth: 1,
  },
  chipLabel: { ...type.labelLarge },
  // The top of the page's panel: the page docks its button under it, on the same color. Its keys are 56dp on the
  // reference, 80dp at the most, and take two thirds of the height a screen has beyond it (`docs/date-entry.md`),
  // against the one third of the room above, which grows by 1. Its basis is its content's: Yoga, in a scroll's
  // content, ignored a `flexBasis` and grew the panel from its padding.
  keypad: {
    flexGrow: 2,
    maxHeight: 16 + 4 * 80 + 3 * 8 + 16,
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 24,
    borderTopLeftRadius: shape.extraLarge,
    borderTopRightRadius: shape.extraLarge,
    backgroundColor: color.surfaceContainer,
  },
  keys: { flexGrow: 1, minHeight: 4 * 56 + 3 * 8, gap: 8, width: '100%', maxWidth: 480, alignSelf: 'center' },
  row: { flex: 1, flexDirection: 'row', gap: 8 },
  key: { flex: 1, minHeight: 56, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
  keyLabel: { ...type.headlineSmall },
  // At its size, whatever the font: a key's width is fixed, and the display shows the same order in its placeholders,
  // which grow.
  orderLabel: { ...type.labelLarge },
})

/**
 * "Expires on" over the display: the digits as typed, and the parts of the date still missing as placeholders in a
 * dimmer tone; or the stored date spelled out. Shrunk only to fit its line, as a calculator's display.
 */
export const display: View<Model, Message> = (model) => {
  const shown = Match.valueTags(model.display, {
    Blank: () => ({ text: ' ' as ReactNode, spoken: '' }),
    Digits: ({ typed, missing }) => ({
      text: [
        typed,
        missing.length === 0 ? null : (
          <Text key='missing' style={{ color: color.outline }}>
            {`${typed === '' ? '' : ' / '}${missing.map((field) => placeholders[field]).join(' / ')}`}
          </Text>
        ),
      ],
      spoken: typed === '' ? 'empty' : typed,
    }),
    Stored: ({ date }) => ({ text: formatDay(date), spoken: formatDay(date) }),
    NoExpiration: () => ({ text: 'No expiration', spoken: 'no expiration' }),
  })
  return (
    <Box key='date-display' accessible accessibilityLabel={`Expires on, ${shown.spoken}`}>
      <Text style={styles.label}>Expires on</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.display}>{shown.text}</Text>
    </Box>
  )
}

/** Material's filter chip of a day the digits name. */
const chip = ({ date, choice }: DateChoice, isLocked: boolean, dispatch: Tea.Dispatch<Message>) => {
  const { on } = handlers(dispatch)
  const maybeChoose = choice._tag === 'Offered' ? choice.maybeChoose : Opt.none()
  const isChosen = choice._tag === 'Chosen'
  const tint = isLocked ? color.disabledContent : isChosen ? color.onSecondaryContainer : color.onSurfaceVariant
  return (
    <Pressable
      key={date}
      accessibilityRole='button'
      accessibilityState={{ selected: isChosen, disabled: isLocked }}
      style={[styles.chip, {
        borderColor: isChosen ? color.secondaryContainer : color.outlineVariant,
        backgroundColor: isChosen ? color.secondaryContainer : 'transparent',
      }]}
      onPress={Opt.match(maybeChoose, { onNone: () => undefined, onSome: on })}
    >
      {icon(isChosen ? 'check' : 'event', tint, { fontSize: 18, lineHeight: 18 })}
      <Text style={[styles.chipLabel, { color: isChosen ? color.onSecondaryContainer : color.onSurface }]}>
        {formatDay(date)}
      </Text>
    </Pressable>
  )
}

/** Under the display, centered across the page, what it means: a line of text, or the chips of the days to pick. */
export const line: View<Model, Message> = (model, dispatch) => {
  const text = (content: string, tint: typeof color.onSurface) => (
    <Text style={[styles.lineText, { color: tint }]}>{content}</Text>
  )
  return (
    <Box key='date-line' style={styles.line}>
      {Match.valueTags(model.line, {
        Blank: () => null,
        Hint: ({ order }) => text(hints[order], color.onSurfaceVariant),
        TypeToChange: () => text('Type a new date to change it', color.onSurfaceVariant),
        Naming: ({ date }) => <Text style={styles.day}>{formatDay(date)}</Text>,
        Choosing: ({ choices }) => (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipRow}
            contentContainerStyle={styles.chips}
          >
            {choices.map((choice) => chip(choice, Opt.isNone(model.maybeKeys), dispatch))}
          </ScrollView>
        ),
        NamingNothing: () => text('Not an upcoming date', color.error),
      })}
    </Box>
  )
}

/**
 * A keypad of the app's own, always where the thumb expects it: Material's tonal buttons in a button group's pills.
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
    const maybeMessage = Opt.flatMap(
      model.maybeKeys,
      ({ maybeTypeDigit }) => Opt.map(maybeTypeDigit, (typeDigit) => typeDigit[digit]),
    )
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
