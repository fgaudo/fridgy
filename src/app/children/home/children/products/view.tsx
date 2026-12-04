import type { Dispatch } from '@fgaudo/effect-tea'
import type { ListRenderItem } from '@shopify/flash-list'
import type * as Data from 'effect/Data'
import * as Duration from 'effect/Duration'
import * as Opt from 'effect/Option'
import type { Key, ReactNode } from 'react'
import { View as Box, StyleSheet, Text } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated, {
  type EntryAnimationsValues,
  FadeOut,
  type LayoutAnimation,
  type LayoutAnimationsValues,
  LinearTransition,
  withTiming,
} from 'react-native-reanimated'
import { type Handlers, handlers, memoized, memoizedValue, type View } from '#libs/tea-react/tea-react.ts'
import { emptyState as drawEmptyState, type Kind } from '#material/empty-state.tsx'
import { iconButton as drawIconButton } from '#material/icon-button.tsx'
import { takesOrOff } from '#material/press.ts'
import { productAvatar, ringedProductAvatar } from '#material/product-disc.tsx'
import { snackbar as drawSnackbar } from '#material/snackbar.tsx'
import { color, duration, easing, motion, pressed, type } from '#styles'
import type { ListModel, Presence, ProductModel, Settling } from './list.ts'
import type { Message, Model } from './program.ts'
import type { ItemSelection, NoticeModel } from './selection.ts'
import type { ProductStatus } from './status.ts'

type Look = 'Plain' | 'Error'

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
  snackbar: { width: '100%', maxWidth: 480 },
  emptyState: { alignItems: 'center', gap: 8, paddingHorizontal: 32, paddingTop: 128 },
})

/**
 * The expiration day on a disc colored by the days left, ringed by the time left; in the error's solid colors once
 * expired; an infinity sign when it never ends.
 */
const freshnessBadge = (status: ProductStatus): ReactNode => {
  switch (status._tag) {
    case 'Everlasting':
      return productAvatar({ _tag: 'Undated' })
    case 'Stale':
    case 'ExpiredYesterday':
      return productAvatar({ _tag: 'Expired', date: status.expirationDate })
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
      return ringedProductAvatar({ urgency: 'Now', date: status.expirationDate, freshness: status.freshness })
    case 'ExpiringSoon':
      return ringedProductAvatar({ urgency: 'Soon', date: status.expirationDate, freshness: status.freshness })
    case 'Fresh':
      return ringedProductAvatar({ urgency: 'Later', date: status.expirationDate, freshness: status.freshness })
  }
}

/** What TalkBack reads of the ring, which draws no text. */
const timeLeftText = (status: ProductStatus): Opt.Option<string> => {
  switch (status._tag) {
    case 'Everlasting':
    case 'Stale':
    case 'ExpiredYesterday':
      return Opt.none()
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
    case 'Fresh':
      return Opt.some(`${Math.round(status.freshness * 100)}% of its time left`)
  }
}

const supportingText = (status: ProductStatus) => {
  switch (status._tag) {
    case 'Everlasting':
      return 'No expiration'
    case 'Stale':
      return `Expired ${status.daysAgo} days ago`
    case 'ExpiredYesterday':
      return 'Expired yesterday'
    case 'ExpiringToday':
      return 'Expires today'
    case 'ExpiringTomorrow':
      return 'Expires tomorrow'
    case 'ExpiringSoon':
    case 'Fresh':
      return `Expires in ${status.inDays} days`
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
 * Material's two-line list item, with a leading avatar: 72dp at least, taller when a large font wraps the supporting
 * text. A long press selects it; a tap does what the model says. A row leaving is drawn closed, its frame and
 * opacity at 0, and its layout transition plays the change.
 */
const item = (
  key: Key,
  selection: ItemSelection,
  presence: Presence,
  settling: Settling,
  maybeLongPressDelay: Opt.Option<Duration.Duration>,
  badge: ReactNode,
  headline: string,
  supporting: string,
  maybeNote: Opt.Option<string>,
  look: Look,
  { on }: Handlers<Message>,
) => (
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
    {/* Under the item: Android draws the ripple as the item's background. */}
    <Animated.View
      pointerEvents='none'
      style={[
        styles.selectedLayer,
        motion.selectedContainer[selection.isSelected ? 'Selected' : 'Unselected'],
      ]}
    />
    <Touchable
      accessibilityRole='button'
      accessibilityLabel={[headline, supporting, ...Opt.toArray(maybeNote)].join(', ')}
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
        <Text
          numberOfLines={1}
          style={[styles.headline, { color: selection.isSelected ? color.onSecondaryContainer : color.onSurface }]}
        >
          {headline}
        </Text>
        {/* On the selected row's container, neither `error` nor `onSurfaceVariant` reaches 4.5:1 in the dark scheme. */}
        <Text
          style={[
            styles.supporting,
            {
              color: selection.isSelected
                ? color.onSecondaryContainer
                : look === 'Error'
                ? color.error
                : color.onSurfaceVariant,
            },
          ]}
        >
          {supporting}
        </Text>
      </Box>
    </Touchable>
  </Animated.View>
)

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
    Opt.getOrElse(product.maybeName, () => 'Unnamed product'),
    'Not a valid product',
    Opt.none(),
    'Error',
    events,
  )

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
    freshnessBadge(product.status),
    product.name,
    supportingText(product.status),
    timeLeftText(product.status),
    product.status._tag === 'Stale' || product.status._tag === 'ExpiredYesterday' ? 'Error' : 'Plain',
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
export type SelectionBar = Readonly<{ leading: ReactNode; title: string; trailing: ReactNode }>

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

/** What Home's list is given of the rows: the products, the key of each, and what draws one. */
type Rows = Readonly<{
  data: ReadonlyArray<ProductModel>
  keyExtractor: (product: ProductModel) => string
  renderItem: ListRenderItem<ProductModel>
}>

const keyOf = (product: ProductModel) => `${product.id}`

const noRows: ReadonlyArray<ProductModel> = []

/**
 * The rows, the very same object while the model is the same one: the list draws a row again only for a new item or
 * a new function. A row keeps its product's key, so that it is drawn anew in a cell given to another product.
 */
export const rows = memoizedValue<Model, Message, Rows>((model, dispatch): Rows => {
  const { list } = model
  if (list._tag !== 'Available') {
    return { data: noRows, keyExtractor: keyOf, renderItem: () => null }
  }
  const events = handlers(dispatch)
  return {
    data: list.products,
    keyExtractor: keyOf,
    renderItem: ({ item: product }) => {
      switch (product._tag) {
        case 'Valid':
          return validItem(product, list.settling, list.maybeLongPressDelay, events)
        case 'Invalid':
          return invalidItem(product, list.settling, list.maybeLongPressDelay, events)
      }
    },
  }
})
