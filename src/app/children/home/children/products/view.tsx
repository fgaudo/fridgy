import type { Dispatch } from '@fgaudo/effect-tea'
import type { ListRenderItem } from '@shopify/flash-list'
import type * as Data from 'effect/Data'
import * as Duration from 'effect/Duration'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import * as Day from '#libs/dates/day.ts'
import { type Handlers, handlers, memoized, memoizedValue, type View } from '#libs/tea-react/tea-react.ts'
import { type CategoryIcon, categoryNames } from '#material/category-icon.tsx'
import { emptyState as drawEmptyState, type Kind } from '#material/empty-state.tsx'
import { iconButton as drawIconButton } from '#material/icon-button.tsx'
import { listSubheader } from '#material/list-subheader.tsx'
import { takesOrOff } from '#material/press.ts'
import { productAvatar, ringedProductAvatar } from '#material/product-disc.tsx'
import { snackbar as drawSnackbar } from '#material/snackbar.tsx'
import { color, pressed, shape, type } from '#styles'
import type { Group, HeaderModel, ListModel, ProductModel, RowModel } from './list.ts'
import type { Message, Model } from './program.ts'
import type { ItemSelection, NoticeModel } from './selection.ts'
import type { DateShown, ProductStatus, Span } from './status.ts'

/** The role a text of the row is drawn in, unless the row is selected. */
type Tone = 'Plain' | 'Variant' | 'Error'

/** A supporting text of the row, and its tone. */
type Shown = Readonly<{ text: string; tone: Tone }>

/** The pill around the time left: red once the product has expired, the generic one otherwise. */
type Pill = 'Expired' | 'Neutral'

/** The time left, and its pill. */
type Sign = Readonly<{ text: string; pill: Pill }>

const styles = StyleSheet.create({
  // At most 480dp wide, centered: the list is as wide as the screen, which a drag scrolls from either edge.
  row: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: color.surface },
  rowSelected: { backgroundColor: color.secondaryContainer },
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

// `Neutral` is the disc's own color: the ring and the group tell how soon a product is due.
const pills: Readonly<Record<Pill, Readonly<{ fill: ColorValue; text: ColorValue }>>> = {
  Expired: { fill: color.expired, text: color.onExpired },
  Neutral: { fill: color.surfaceContainerHighest, text: color.onSurfaceVariant },
}

/** The time left, in its pill, the same selected or not. */
const signStyle = (pill: Pill) => ({ color: pills[pill].text, backgroundColor: pills[pill].fill })

/**
 * The product's category on its disc, ringed by its time left: in green while it is fresh, in amber while it is getting
 * old, in red while it is due, and whole on a red disc once it has expired.
 */
const freshnessBadge = (status: ProductStatus, icon: CategoryIcon): ReactNode => {
  switch (status._tag) {
    case 'Everlasting':
      return productAvatar({ _tag: 'Product', icon })
    case 'Stale':
    case 'ExpiredYesterday':
      return ringedProductAvatar({ icon, ring: { _tag: 'Expired' } })
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
      return ringedProductAvatar({ icon, ring: { _tag: 'Due', freshness: status.freshness } })
    case 'GettingOld':
      return ringedProductAvatar({ icon, ring: { _tag: 'GettingOld', freshness: status.freshness } })
    case 'Fresh':
      return ringedProductAvatar({ icon, ring: { _tag: 'Fresh', freshness: status.freshness } })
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
      return Opt.some({ text: `${spanSign(status.ago)} ago`, pill: 'Expired' })
    case 'ExpiredYesterday':
      return Opt.some({ text: '1d ago', pill: 'Expired' })
    case 'ExpiringToday':
      return Opt.some({ text: 'today', pill: 'Neutral' })
    case 'ExpiringTomorrow':
      return Opt.some({ text: '1d', pill: 'Neutral' })
    case 'ExpiringSoon':
    case 'GettingOld':
    case 'Fresh':
      return Opt.some({ text: spanSign(status.left), pill: 'Neutral' })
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

/**
 * A row of the list, in the selection's container while selected. It has no key: FlashList gives a cell's views to the
 * row that enters it.
 */
const frame = (isSelected: boolean, content: ReactNode) => (
  <Box style={[styles.row, isSelected ? styles.rowSelected : undefined]}>{content}</Box>
)

/**
 * Material's two-line list item, with a leading avatar and a trailing supporting text, both centered: 72dp at least,
 * taller when a large font wraps the supporting text. A long press selects it; a tap does what the model says.
 */
const item = (
  selection: ItemSelection,
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  badge: ReactNode,
  headline: string,
  maybeSupporting: Opt.Option<Shown>,
  maybeSign: Opt.Option<Sign>,
  label: string,
  { on }: Handlers<Message>,
) =>
  frame(
    selection.isSelected,
    <Touchable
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
        onSome: ({ text, pill }) => <Text style={[styles.sign, signStyle(pill)]}>{text}</Text>,
      })}
    </Touchable>,
  )

const headings: Readonly<Record<Group, string>> = {
  Expired: 'Expired',
  Due: 'Due',
  GettingOld: 'Getting old',
  Fresh: 'Fresh',
}

/** A group's header, Material's list subheader with its count. */
const header = ({ group, count }: HeaderModel) => frame(false, listSubheader(`${count} ${headings[group]}`))

const headlineOf = (maybeName: Opt.Option<string>) => Opt.getOrElse(maybeName, () => 'Unnamed product')

const invalidText = 'Not a valid product'

/** Stored data that is not a product: it can still be selected and deleted, so that the list can be cleaned. */
const invalidItem = (
  product: Data.TaggedEnum.Value<ProductModel, 'Invalid'>,
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  events: Handlers<Message>,
) =>
  item(
    product.selection,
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
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  events: Handlers<Message>,
) =>
  item(
    product.selection,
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

/** Material's empty state, in the list's place. */
const emptyStateOf = (kind: Kind, icon: string, title: string, text: string) => (
  <Box style={styles.emptyState}>{drawEmptyState({ kind, icon, title, text })}</Box>
)

const subtitleOf = (list: Data.TaggedEnum.Value<ListModel, 'Available'>) =>
  list.total === 1 ? '1 item' : `${list.total} items`

/** The top app bar's subtitle, in the bar so that it stays in view while the list scrolls. Nothing without a list. */
export const subtitle = (model: Model): string | undefined =>
  model.list._tag === 'Available' ? subtitleOf(model.list) : undefined

const missing = (list: ListModel) => {
  switch (list._tag) {
    case 'Initial':
    case 'Available':
      return null
    case 'Error':
      return emptyStateOf('Failed', 'error', 'Could not load the products', 'Try opening Fridgy again.')
    case 'Empty':
      return emptyStateOf(
        'Missing',
        'kitchen',
        'Nothing in the fridge',
        'Add what you buy with the button below.',
      )
  }
}

/** Why there is no list, in a layer under it. */
export const emptyState: View<Model, Message> = memoized((model) => missing(model.list))

/** What Home's list is given of the rows: the products and the headers, the key and the kind of each, and what draws one. */
type Rows = Readonly<{
  data: ReadonlyArray<RowModel>
  keyExtractor: (row: RowModel) => string
  getItemType: (row: RowModel) => string
  renderItem: ListRenderItem<RowModel>
}>

const keyOf = (row: RowModel) => row._tag === 'Header' ? `header-${row.group}` : `${row.id}`

// FlashList recycles a cell for a row of the same kind, and estimates their heights apart.
const kindOf = (row: RowModel) => row._tag === 'Header' ? 'header' : 'product'

const noRows: ReadonlyArray<RowModel> = []

/**
 * The rows, the very same object while the model is the same one: the list draws a row again only for a new item or
 * a new function.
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
          return validItem(row, list.maybeLongPressDelay, events)
        case 'Invalid':
          return invalidItem(row, list.maybeLongPressDelay, events)
        case 'Header':
          return header(row)
      }
    },
  }
})
