import { FlashList } from '@shopify/flash-list'
import type * as Data from 'effect/Data'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, StyleSheet, Text } from 'react-native'
import { ScrollView, Touchable } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeOut, Keyframe, LayoutAnimationConfig } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { Control } from '#libs/tea-react/control.ts'
import { type Handlers, handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { emptyState as drawEmptyState, type Kind } from '#material/empty-state.tsx'
import { extendedFab, fabOverScroll } from '#material/fab.tsx'
import { iconButton } from '#material/icon-button.tsx'
import { snackbar as drawSnackbar } from '#material/snackbar.tsx'
import { scrolledUnder, topAppBar, topAppBarTitles } from '#material/top-app-bar.tsx'
import { color, duration, easing, elevation, icon, pressed, shape, type } from '#styles'
import type { ListViewModel } from './list.ts'
import type { Message, ViewModel } from './program.ts'
import { rows } from './rows.tsx'
import type { NoticeViewModel } from './selection.ts'

// A menu of one 48dp item, between its 8dp paddings: no font size changes it.
const menuHeight = 64

const menuOverlap = 8

const styles = StyleSheet.create({
  // Edge to edge: the page keeps clear of the system bars, and draws its surface under them.
  page: { flex: 1, backgroundColor: color.surface },
  // What an absolute position is measured from: inside the bars.
  frame: { flex: 1 },
  bar: { zIndex: 2 },
  // The open menu is in the bar's flow, inside its bounds: Android hides from a screen reader a view drawn outside
  // a parent's. The margin gives back what it adds, so the list stays where it is.
  barOpen: { marginBottom: -(menuHeight - menuOverlap) },
  // The list's frame, under the bar: the empty state is a layer under the list, at the top of its frame.
  list: { flex: 1 },
  emptyLayer: { position: 'absolute', top: 0, right: 0, left: 0 },
  emptyState: { alignItems: 'center', gap: 8, paddingHorizontal: 32, paddingTop: 128 },
  // Clear of the FAB, below the last row.
  listContent: { paddingBottom: 96 },
  scrim: { ...StyleSheet.absoluteFill, zIndex: 1 },
  // Its top 8dp above the bar's lower edge: under the icon button that opens it, in a bar 64dp tall.
  menu: {
    alignSelf: 'flex-end',
    marginTop: -menuOverlap,
    marginRight: 4,
    minWidth: 112,
    paddingVertical: 8,
    // It grows from the icon button that opens it.
    transformOrigin: 'top right',
    borderRadius: shape.extraSmall,
    backgroundColor: color.surfaceContainer,
    elevation: elevation.level2,
  },
  menuItem: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingRight: 24 },
  menuItemText: { ...type.labelLarge, color: color.onSurface },
  // 16dp above the FAB. Its size never changes: a snackbar that leaves keeps its place in it.
  snackbarLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 88,
    left: 0,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  snackbar: { width: '100%', maxWidth: 480 },
  // As wide as the page, so that the FAB's width changes and not its parent's: its right edge stays as it moves.
  fabSlot: { position: 'absolute', right: 0, bottom: 16, left: 0, alignItems: 'flex-end', paddingRight: 16 },
})

const menuEntering = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.8 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.emphasizedDecelerate },
}).duration(duration.medium4)

const menuExiting = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 0.8 }], easing: easing.emphasizedAccelerate },
}).duration(duration.short4)

// The FAB gives way to a selection's actions (`docs/motion.md`, "Home's top app bar and its FAB").
const fabEntering = FadeIn.duration(duration.short4).easing(easing.standardDecelerate)

const fabExiting = FadeOut.duration(duration.short3).easing(easing.standardAccelerate)

/** What closes the menu: a tap anywhere but on it. A screen reader closes it with the back button, as Android's. */
const scrim = (menu: ViewModel['menu'], { on }: Handlers<Message>) =>
  menu._tag === 'Open'
    ? <Touchable importantForAccessibility='no' style={styles.scrim} onPress={on(menu.close)} />
    : null

/** Material's menu, under the bar's trailing icon button: drawn in the bar, whose height it follows. */
const menu = (menu: ViewModel['menu'], { on }: Handlers<Message>) =>
  menu._tag === 'Open'
    ? (
      <Animated.View entering={menuEntering} exiting={menuExiting} style={styles.menu}>
        <Touchable
          accessibilityRole='menuitem'
          accessibilityLabel='About'
          androidRipple={{ color: pressed.onSurface }}
          style={styles.menuItem}
          onPress={on(menu.requestInfo)}
        >
          {icon('info', color.onSurfaceVariant)}
          <Text style={styles.menuItemText}>About</Text>
        </Touchable>
      </Animated.View>
    )
    : null

/** The bar's overflow button, which opens the menu: nothing in the selection's bar. */
const menuButton = (menu: ViewModel['menu'], { press }: Handlers<Message>) =>
  menu._tag === 'Hidden'
    ? null
    : iconButton({ icon: 'more_vert', label: 'More options', tint: 'onSurface', press: press(menu.open) })

/** The pieces of the contextual top app bar: its leading and trailing icon buttons, and its title. */
type SelectionBar = Readonly<{ leading: ReactNode; title: string; trailing: ReactNode }>

/** Material's contextual top app bar, as pieces of the page's bar. Nothing while no product is selected. */
const selectionBar = (list: ListViewModel, { press }: Handlers<Message>): SelectionBar | undefined => {
  if (list._tag !== 'Available' || list.deletion._tag === 'NothingSelected') {
    return undefined
  }
  const { deletion } = list
  const button = (icon: string, label: string, control: Control<Message>) =>
    iconButton({ icon, label, tint: 'onSecondaryContainer', press: press(control) })
  return {
    leading: button('close', 'Clear selection', deletion.clearSelection),
    title: deletion._tag === 'Possible' ? `${deletion.count} selected` : 'Deleting…',
    trailing: button('delete', 'Delete', deletion.deleteSelected),
  }
}

const subtitleOf = (list: Data.TaggedEnum.Value<ListViewModel, 'Available'>) =>
  list.total === 1 ? '1 item' : `${list.total} items`

const noticeText = (notice: NoticeViewModel) => {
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
const snackbar = (snackbar: ViewModel['snackbar'], { on }: Handlers<Message>) =>
  Opt.match(snackbar, {
    onNone: () => null,
    onSome: ({ id, notice, entrance }) => {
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

/** Material's empty state, in the list's place. */
const emptyStateOf = (kind: Kind, icon: string, title: string, text: string) => (
  <Box style={styles.emptyState}>{drawEmptyState({ kind, icon, title, text })}</Box>
)

/** Why there is no list, in a layer under it. */
const emptyState = (list: ListViewModel) => {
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

/**
 * The page: Material's small top app bar, its title and the count, over the products' list, and the FAB with the
 * snackbar above it. The list scrolls under the bar, which takes a container's color from it, and the FAB is its icon
 * alone while the list moves down. The contextual bar of the selected products is the same bar, in its own colors,
 * and the FAB fades away while it stands.
 */
export const view: View<ViewModel, Message> = memoized((viewModel, dispatch) => {
  const events = handlers(dispatch)
  const { on } = events
  const selection = selectionBar(viewModel.list, events)
  // Made here, not where the list is drawn: a scroll that changes the bar or the FAB draws the list again, and not its
  // rows.
  const listed = rows(viewModel.list, events)
  const title = selection === undefined ? 'Fridgy' : selection.title
  const onBar = selection === undefined ? color.onSurface : color.onSecondaryContainer
  const onBarVariant = selection === undefined ? color.onSurfaceVariant : onBar
  // What lies under the open menu, which a screen reader leaves as Android's own menus do.
  const under = viewModel.menu._tag === 'Open' ? 'no-hide-descendants' : 'auto'
  return (
    <SafeAreaView style={styles.page}>
      <Box style={styles.frame}>
        {scrolledUnder({
          // A selection's container wins over the scroll's.
          bar: (containerColor) => (
            <Box
              pointerEvents='box-none'
              style={[styles.bar, viewModel.menu._tag === 'Open' ? styles.barOpen : undefined]}
            >
              <Box importantForAccessibility={under}>
                {topAppBar({
                  leading: selection?.leading,
                  title: topAppBarTitles({
                    title,
                    subtitle: viewModel.list._tag === 'Available' ? subtitleOf(viewModel.list) : undefined,
                    tint: onBar,
                    subtint: onBarVariant,
                  }),
                  trailing: selection === undefined ? menuButton(viewModel.menu, events) : selection.trailing,
                  containerColor: selection === undefined ? containerColor : color.secondaryContainer,
                })}
              </Box>
              {menu(viewModel.menu, events)}
            </Box>
          ),
          content: (onBarScroll) =>
            fabOverScroll({
              content: (onFabScroll) => (
                <>
                  <Box style={styles.list}>
                    <Box
                      collapsable={false}
                      importantForAccessibility={under}
                      pointerEvents='box-none'
                      style={styles.emptyLayer}
                    >
                      {emptyState(viewModel.list)}
                    </Box>
                    <FlashList
                      {...listed}
                      // Gesture Handler's, so that a drag it takes cancels the row's tap (`docs/motion.md`, "Home's
                      // rows", decision 2).
                      renderScrollComponent={ScrollView}
                      contentContainerStyle={styles.listContent}
                      // Nothing but a finger moves the scroll: it would move it when a row above the screen changes.
                      maintainVisibleContentPosition={{ disabled: true }}
                      importantForAccessibility={under}
                      scrollEnabled={viewModel.menu._tag !== 'Open'}
                      scrollEventThrottle={16}
                      onScroll={(event) => {
                        onBarScroll(event)
                        onFabScroll(event)
                      }}
                    />
                  </Box>
                  <Box
                    collapsable={false}
                    accessibilityLiveRegion='polite'
                    importantForAccessibility={under}
                    pointerEvents='box-none'
                    style={styles.snackbarLayer}
                  >
                    {snackbar(viewModel.snackbar, events)}
                  </Box>
                </>
              ),
              fab: (isExtended) => (
                <Box importantForAccessibility={under} pointerEvents='box-none' style={styles.fabSlot}>
                  {viewModel.add._tag === 'Shown'
                    ? (
                      <Animated.View entering={fabEntering} exiting={fabExiting}>
                        {/* The label fades with the FAB, not on its own. */}
                        <LayoutAnimationConfig skipEntering skipExiting>
                          {extendedFab({
                            icon: 'add',
                            label: 'Add products',
                            isExtended,
                            onPress: on(viewModel.add.request),
                          })}
                        </LayoutAnimationConfig>
                      </Animated.View>
                    )
                    : null}
                </Box>
              ),
            }),
        })}
        {scrim(viewModel.menu, events)}
      </Box>
    </SafeAreaView>
  )
})
