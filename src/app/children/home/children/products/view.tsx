import type { Dispatch } from '@fgaudo/effect-tea'
import type { ListRenderItem } from '@shopify/flash-list'
import type * as Data from 'effect/Data'
import * as Duration from 'effect/Duration'
import * as Opt from 'effect/Option'
import type { Key, ReactNode } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated, {
  type EntryAnimationsValues,
  FadeOut,
  type LayoutAnimation,
  type LayoutAnimationsValues,
  LinearTransition,
  withTiming,
} from 'react-native-reanimated'
import * as Day from '#libs/dates/day.ts'
import { type Handlers, handlers, memoized, memoizedValue, type View } from '#libs/tea-react/tea-react.ts'
import { type CategoryIcon, categoryNames } from '#material/category-icon.tsx'
import { emptyState as drawEmptyState, type Kind } from '#material/empty-state.tsx'
import { iconButton as drawIconButton } from '#material/icon-button.tsx'
import { listSubheader } from '#material/list-subheader.tsx'
import { takesOrOff } from '#material/press.ts'
import { productAvatar, ringedProductAvatar } from '#material/product-disc.tsx'
import { snackbar as drawSnackbar } from '#material/snackbar.tsx'
import { color, duration, easing, motion, pressed, shape, type } from '#styles'
import type { HeaderModel, Heading, ListModel, Presence, ProductModel, RowModel, Settling, Summary } from './list.ts'
import type { Message, Model } from './program.ts'
import type { ItemSelection, NoticeModel } from './selection.ts'
import type { DateShown, ProductStatus, Span } from './status.ts'

/** The role a text of the row is drawn in, unless the row is selected. */
type Tone = 'Plain' | 'Variant' | 'Error'

/** A supporting text of the row, and its tone. */
type Shown = Readonly<{ text: string; tone: Tone }>

/** How soon a product is due: a pill of its color around the time left, but `Later`, plain. */
type Due = 'Expired' | 'Now' | 'Soon' | 'Later'

/** The time left, and how soon that is. */
type Sign = Readonly<{ text: string; due: Due }>

const styles = StyleSheet.create({
  // At most 480dp wide, centered: the list is as wide as the screen, for the headline's color.
  row: { width: '100%', maxWidth: 480, alignSelf: 'center', overflow: 'hidden', backgroundColor: color.surface },
  selectedLayer: { ...StyleSheet.absoluteFill, backgroundColor: color.secondaryContainer },
  rowClosed: { height: 0, opacity: 0 },
  item: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 8,
    paddingLeft: 16,
    paddingRight: 24,
  },
  itemText: { flex: 1 },
  headline: { ...type.bodyLarge },
  supporting: { ...type.bodyMedium },
  // The plain sign keeps the pill's padding, so that every sign ends at the same edge.
  sign: { ...type.labelSmall, paddingHorizontal: 8, paddingVertical: 2, borderRadius: shape.full, overflow: 'hidden' },
  snackbar: { width: '100%', maxWidth: 480 },
  emptyState: { alignItems: 'center', gap: 8, paddingHorizontal: 32, paddingTop: 128 },
})

const tones: Readonly<Record<Tone, ColorValue>> = {
  Plain: color.onSurface,
  Variant: color.onSurfaceVariant,
  Error: color.error,
}

// On the selected row's container, neither `error` nor `onSurfaceVariant` reaches 4.5:1 in the dark scheme.
const tintOf = (selection: ItemSelection, tone: Tone) => selection.isSelected ? color.onSecondaryContainer : tones[tone]

const pills: Readonly<Record<Exclude<Due, 'Later'>, Readonly<{ fill: ColorValue; text: ColorValue }>>> = {
  Expired: { fill: color.expired, text: color.onExpired },
  Now: { fill: color.expiringNowContainer, text: color.onExpiringNowContainer },
  Soon: { fill: color.expiringSoonContainer, text: color.onExpiringSoonContainer },
}

/** The time left: in its pill, the same selected or not; plain once it is far, in the row's tint. */
const signStyle = (selection: ItemSelection, due: Due) =>
  due === 'Later'
    ? { color: tintOf(selection, 'Variant') }
    : { color: pills[due].text, backgroundColor: pills[due].fill }

/** The product's category on its disc, ringed by its time left while it has some. */
const freshnessBadge = (status: ProductStatus, icon: CategoryIcon): ReactNode => {
  switch (status._tag) {
    case 'Everlasting':
    case 'Stale':
    case 'ExpiredYesterday':
      return productAvatar({ _tag: 'Product', icon })
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
    case 'GettingOld':
    case 'Fresh':
      return ringedProductAvatar({ icon, freshness: status.freshness })
  }
}

/** What TalkBack reads of the ring, which draws no text. */
const ringText = (status: ProductStatus): Opt.Option<string> => {
  switch (status._tag) {
    case 'Everlasting':
    case 'Stale':
    case 'ExpiredYesterday':
      return Opt.none()
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
    case 'GettingOld':
    case 'Fresh':
      return Opt.some(`${Math.round(status.freshness * 100)}% of its time left`)
  }
}

// The short month, and no weekday: a date read off a package has none.
const formatDate = ({ day, withYear }: DateShown) =>
  Day.format(day, withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' })

/** The expiration date, under the name: none for a product that never expires. */
const dateOf = (status: ProductStatus): Opt.Option<Shown> => {
  switch (status._tag) {
    case 'Everlasting':
      return Opt.none()
    case 'Stale':
    case 'ExpiredYesterday':
      return Opt.some({ text: `Expired ${formatDate(status.expirationDate)}`, tone: 'Error' })
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
    case 'GettingOld':
    case 'Fresh':
      return Opt.some({ text: `Expires ${formatDate(status.expirationDate)}`, tone: 'Variant' })
  }
}

const spanSign = (span: Span) => {
  switch (span._tag) {
    case 'Days':
      return `${span.count}d`
    case 'Weeks':
      return `${span.count}w`
    case 'Months':
      return `${span.count}mo`
    case 'Years':
      return `${span.count}y`
  }
}

/** The time left, the row's trailing supporting text, by the table of `docs/freshness.md`: none without an end. */
const signOf = (status: ProductStatus): Opt.Option<Sign> => {
  switch (status._tag) {
    case 'Everlasting':
      return Opt.none()
    case 'Stale':
      return Opt.some({ text: `${spanSign(status.ago)} ago`, due: 'Expired' })
    case 'ExpiredYesterday':
      return Opt.some({ text: '1d ago', due: 'Expired' })
    case 'ExpiringToday':
      return Opt.some({ text: 'today', due: 'Now' })
    case 'ExpiringTomorrow':
      return Opt.some({ text: '1d', due: 'Now' })
    case 'ExpiringSoon':
      return Opt.some({ text: spanSign(status.left), due: 'Soon' })
    // Its group's header says why it is high: its sign asks nothing more (`docs/freshness.md`, "The order").
    case 'GettingOld':
    case 'Fresh':
      return Opt.some({ text: spanSign(status.left), due: 'Later' })
  }
}

// Every span the model gives counts 2 at least.
const spanWords = (span: Span) => {
  switch (span._tag) {
    case 'Days':
      return `${span.count} days`
    case 'Weeks':
      return `${span.count} weeks`
    case 'Months':
      return `${span.count} months`
    case 'Years':
      return `${span.count} years`
  }
}

/** The time left as a screen reader hears it, in words: never the sign. */
const timeLeftWords = (status: ProductStatus) => {
  switch (status._tag) {
    case 'Everlasting':
      return 'no expiration'
    case 'Stale':
      return `${spanWords(status.ago)} ago`
    case 'ExpiredYesterday':
      return 'yesterday'
    case 'ExpiringToday':
      return 'today'
    case 'ExpiringTomorrow':
      return 'tomorrow'
    case 'ExpiringSoon':
    case 'GettingOld':
    case 'Fresh':
      return `in ${spanWords(status.left)}`
  }
}

/** The list item's leading avatar, which turns into a check once the item is selected, as Material's lists do. */
const avatar = (selection: ItemSelection, badge: ReactNode) =>
  selection.isSelected ? productAvatar({ _tag: 'Selected' }) : badge

const opening = { duration: duration.medium4, easing: easing.emphasizedDecelerate }

const closing = { duration: duration.short4, easing: easing.emphasizedAccelerate }

// The choreography of Home's rows, in `docs/motion.md`. A row's frame clips its item, so its height uncovers it.
const rowMotion = {
  arriving: (values: EntryAnimationsValues): LayoutAnimation => {
    'worklet'
    return {
      initialValues: { height: 0, opacity: 0 },
      animations: { height: withTiming(values.targetHeight, opening), opacity: withTiming(1, opening) },
    }
  },
  leaving: (values: LayoutAnimationsValues): LayoutAnimation => {
    'worklet'
    return {
      initialValues: {
        originX: values.currentOriginX,
        originY: values.currentOriginY,
        width: values.currentWidth,
        height: values.currentHeight,
        opacity: 1,
      },
      animations: {
        originX: withTiming(values.targetOriginX, closing),
        originY: withTiming(values.targetOriginY, closing),
        width: withTiming(values.targetWidth, closing),
        height: withTiming(values.targetHeight, closing),
        opacity: withTiming(0, closing),
      },
    }
  },
  // A layout animation moves its own view only: the rows that stay follow the one that opens or closes.
  staying: {
    Still: {},
    Opening: { layout: LinearTransition.duration(opening.duration).easing(opening.easing) },
    Closing: { layout: LinearTransition.duration(closing.duration).easing(closing.easing) },
  },
} as const

/** What fades out of the list's place: the list over the empty state, the empty state under the rows put back. */
const fadingOut = FadeOut.duration(duration.short4).easing(easing.emphasizedAccelerate)

/**
 * A row of the list, which clips what it holds. A row leaving is drawn closed, its frame and opacity at 0, and its
 * layout transition plays the change.
 */
const frame = (key: Key, presence: Presence, settling: Settling, content: ReactNode) => (
  <Animated.View
    key={key}
    {...(presence === 'Leaving' ? { layout: rowMotion.leaving } : rowMotion.staying[settling])}
    {...(presence === 'Arriving' ? { entering: rowMotion.arriving } : {})}
    {
      // The list's fade, row by row. A row leaving is closed already.
      ...(presence === 'Leaving' ? {} : { exiting: fadingOut })
    }
    style={[styles.row, presence === 'Leaving' ? styles.rowClosed : undefined]}
  >
    {content}
  </Animated.View>
)

/**
 * Material's two-line list item, with a leading avatar and a trailing supporting text, both centered: 72dp at least,
 * taller when a large font wraps the supporting text. A long press selects it; a tap does what the model says.
 */
const item = (
  key: Key,
  selection: ItemSelection,
  presence: Presence,
  settling: Settling,
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  badge: ReactNode,
  headline: string,
  maybeSupporting: Opt.Option<Shown>,
  maybeSign: Opt.Option<Sign>,
  label: string,
  { on }: Handlers<Message>,
) =>
  frame(
    key,
    presence,
    settling,
    [
      // Under the item: Android draws the ripple as the item's background.
      <Animated.View
        key='selected'
        pointerEvents='none'
        style={[
          styles.selectedLayer,
          motion.selectedContainer[selection.isSelected ? 'Selected' : 'Unselected'],
        ]}
      />,
      <Touchable
        key='item'
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityState={{ selected: selection.isSelected }}
        // A screen reader asks for the long press as this action, its double tap held.
        accessibilityActions={Opt.match(selection.maybeToggle, {
          onNone: () => [],
          onSome: () => [{ name: 'longpress', label: selection.isSelected ? 'Deselect' : 'Select' }],
        })}
        onAccessibilityAction={Opt.match(selection.maybeToggle, { onNone: () => undefined, onSome: on })}
        // One color, selected or not: the press that selects it would otherwise lose its ripple (`pressed`).
        androidRipple={{ color: pressed.onSurface }}
        disabled={Opt.isNone(selection.maybeTap) && Opt.isNone(selection.maybeToggle)}
        style={styles.item}
        // Until the system has told its delay, a press waits Gesture Handler's own.
        delayLongPress={Opt.getOrUndefined(Opt.map(maybeLongPressDelay, Duration.toMillis))}
        onLongPress={Opt.match(selection.maybeToggle, { onNone: () => undefined, onSome: on })}
        onPress={Opt.match(selection.maybeTap, { onNone: () => undefined, onSome: on })}
      >
        {avatar(selection, badge)}
        <Box style={styles.itemText}>
          <Text numberOfLines={1} style={[styles.headline, { color: tintOf(selection, 'Plain') }]}>
            {headline}
          </Text>
          {Opt.match(maybeSupporting, {
            onNone: () => null,
            onSome: ({ text, tone }) => (
              <Text style={[styles.supporting, { color: tintOf(selection, tone) }]}>{text}</Text>
            ),
          })}
        </Box>
        {Opt.match(maybeSign, {
          onNone: () => null,
          onSome: ({ text, due }) => <Text style={[styles.sign, signStyle(selection, due)]}>{text}</Text>,
        })}
      </Touchable>,
    ],
  )

const headings: Readonly<Record<Heading, string>> = { GettingOld: 'Getting old', Later: 'Later' }

/** A group's header, Material's list subheader, arriving and leaving as a row does. */
const header = ({ heading, presence }: HeaderModel, settling: Settling) =>
  frame(`header-${heading}`, presence, settling, listSubheader(headings[heading]))

const headlineOf = (maybeName: Opt.Option<string>) => Opt.getOrElse(maybeName, () => 'Unnamed product')

const invalidText = 'Not a valid product'

/** Stored data that is not a product: it can still be selected and deleted, so that the list can be cleaned. */
const invalidItem = (
  product: Data.TaggedEnum.Value<ProductModel, 'Invalid'>,
  settling: Settling,
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  events: Handlers<Message>,
) =>
  item(
    product.id,
    product.selection,
    product.presence,
    settling,
    maybeLongPressDelay,
    productAvatar({ _tag: 'Invalid' }),
    headlineOf(product.maybeName),
    Opt.some({ text: invalidText, tone: 'Error' }),
    Opt.none(),
    `${headlineOf(product.maybeName)}, ${invalidText}`,
    events,
  )

/** The row in words: the name, the category, the date, the time left and, with a ring, the share of it left. */
const labelOf = ({ name, maybeCategory, status }: Data.TaggedEnum.Value<ProductModel, 'Valid'>) =>
  [
    name,
    ...Opt.toArray(Opt.map(maybeCategory, (category) => categoryNames[category])),
    ...Opt.toArray(Opt.map(dateOf(status), ({ text }) => text)),
    timeLeftWords(status),
    ...Opt.toArray(ringText(status)),
  ].join(', ')

const validItem = (
  product: Data.TaggedEnum.Value<ProductModel, 'Valid'>,
  settling: Settling,
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  events: Handlers<Message>,
) =>
  item(
    product.id,
    product.selection,
    product.presence,
    settling,
    maybeLongPressDelay,
    freshnessBadge(product.status, Opt.getOrElse(product.maybeCategory, (): CategoryIcon => 'generic')),
    product.name,
    dateOf(product.status),
    signOf(product.status),
    labelOf(product),
    events,
  )

const iconButton = (name: string, label: string, maybeMessage: Opt.Option<Message>, { on }: Handlers<Message>) =>
  drawIconButton({
    icon: name,
    label,
    tint: 'onSecondaryContainer',
    press: takesOrOff(Opt.map(maybeMessage, on)),
  })

/** The pieces of the contextual top app bar: its leading and trailing icon buttons, and its title. */
type SelectionBar = Readonly<{ leading: ReactNode; title: string; trailing: ReactNode }>

/** Material's contextual top app bar, as pieces Home draws in its bar's shape. Nothing while no product is selected. */
export const selectionBar = (model: Model, dispatch: Dispatch<Message>): SelectionBar | undefined => {
  if (model.list._tag !== 'Available' || model.list.deletion._tag === 'NothingSelected') {
    return undefined
  }
  const events = handlers(dispatch)
  const { deletion } = model.list
  return {
    leading: iconButton(
      'close',
      'Clear selection',
      deletion._tag === 'Possible' ? Opt.some(deletion.clearSelection) : Opt.none(),
      events,
    ),
    title: deletion._tag === 'Possible' ? `${deletion.count} selected` : 'Deleting…',
    trailing: iconButton(
      'delete',
      'Delete',
      deletion._tag === 'Possible' ? Opt.some(deletion.deleteSelected) : Opt.none(),
      events,
    ),
  }
}

const noticeText = (notice: NoticeModel) => {
  switch (notice._tag) {
    case 'Deleted':
      return notice.count === 1 ? 'Product deleted' : `${notice.count} products deleted`
    case 'DeleteFailed':
      return 'Couldn\'t delete the products'
    case 'RestoreFailed':
      return 'Couldn\'t put the products back'
  }
}

/** Material's snackbar, with its undo while the products deleted can be put back. */
export const snackbar: View<Model, Message> = memoized((model, dispatch) =>
  Opt.match(model.snackbar, {
    onNone: () => undefined,
    onSome: ({ id, notice, entrance }) => {
      const { on } = handlers(dispatch)
      const maybeUndo = notice._tag === 'Deleted' ? notice.maybeUndo : Opt.none()
      return drawSnackbar({
        id,
        text: noticeText(notice),
        entrance,
        action: Opt.getOrUndefined(Opt.map(maybeUndo, (undo) => ({ label: 'Undo', onPress: on(undo) }))),
        style: styles.snackbar,
      })
    },
  })
)

/** Material's empty state, fading out of the list's place. */
const fadingEmptyState = (key: string, kind: Kind, icon: string, title: string, text: string) => (
  <Animated.View key={key} exiting={fadingOut} style={styles.emptyState}>
    {drawEmptyState({ kind, icon, title, text })}
  </Animated.View>
)

const subtitleOf = (summary: Summary) => {
  switch (summary._tag) {
    case 'Total':
      return summary.total === 1 ? '1 item' : `${summary.total} items`
    case 'Attention':
      return [
        ...Opt.toArray(Opt.map(summary.maybeDue, (count) => `${count} due`)),
        ...Opt.toArray(Opt.map(summary.maybeGettingOld, (count) => `${count} getting old`)),
      ].join(' · ')
  }
}

/** The top app bar's subtitle, in the bar so that it stays in view while the list scrolls. Nothing without a list. */
export const subtitle = (model: Model): string | undefined =>
  model.list._tag === 'Available' ? subtitleOf(model.list.summary) : undefined

const missing = (list: ListModel) => {
  switch (list._tag) {
    case 'Initial':
    case 'Available':
      return null
    case 'Error':
      return fadingEmptyState('error', 'Failed', 'error', 'Could not load the products', 'Try opening Fridgy again.')
    case 'Empty':
      return fadingEmptyState(
        'empty',
        'Missing',
        'kitchen',
        'Nothing in the fridge',
        'Add what you buy with the button below.',
      )
  }
}

/** Why there is no list, in a layer under it: what fades out of the list's place stays under the rows put back. */
export const emptyState: View<Model, Message> = memoized((model) => missing(model.list))

/** What Home's list is given of the rows: the products and the headers, the key and the kind of each, and what draws one. */
type Rows = Readonly<{
  data: ReadonlyArray<RowModel>
  keyExtractor: (row: RowModel) => string
  getItemType: (row: RowModel) => string
  renderItem: ListRenderItem<RowModel>
}>

const keyOf = (row: RowModel) => row._tag === 'Header' ? `header-${row.heading}` : `${row.id}`

// FlashList recycles a cell for a row of the same kind, and estimates their heights apart.
const kindOf = (row: RowModel) => row._tag === 'Header' ? 'header' : 'product'

const noRows: ReadonlyArray<RowModel> = []

/**
 * The rows, the very same object while the model is the same one: the list draws a row again only for a new item or
 * a new function. A row keeps its product's key, so that it is drawn anew in a cell given to another product.
 */
export const rows = memoizedValue<Model, Message, Rows>((model, dispatch): Rows => {
  const { list } = model
  if (list._tag !== 'Available') {
    return { data: noRows, keyExtractor: keyOf, getItemType: kindOf, renderItem: () => null }
  }
  const events = handlers(dispatch)
  return {
    data: list.rows,
    keyExtractor: keyOf,
    getItemType: kindOf,
    renderItem: ({ item: row }) => {
      switch (row._tag) {
        case 'Valid':
          return validItem(row, list.settling, list.maybeLongPressDelay, events)
        case 'Invalid':
          return invalidItem(row, list.settling, list.maybeLongPressDelay, events)
        case 'Header':
          return header(row, list.settling)
      }
    },
  }
})
