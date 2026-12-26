import * as Tea from '@fgaudo/effect-tea'
import { FlashList } from '@shopify/flash-list'
import * as Opt from 'effect/Option'
import { View as Box, StyleSheet, Text } from 'react-native'
import { ScrollView, Touchable } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeOut, Keyframe, LayoutAnimationConfig } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { held, takes, takesOrOff } from '#libs/tea-react/control.ts'
import { type Handlers, handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { extendedFab, fabOverScroll } from '#material/fab.tsx'
import { iconButton } from '#material/icon-button.tsx'
import { scrolledUnder, topAppBar, topAppBarTitles } from '#material/top-app-bar.tsx'
import { touchableOf } from '#material/touchable.ts'
import { color, duration, easing, elevation, icon, pressed, shape, type } from '#styles'
import * as Products from './children/products/view.tsx'
import type { Message, Model } from './program.ts'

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
const scrim = (menu: Model['menu'], { on }: Handlers<Message>) =>
  menu._tag === 'Open'
    ? <Touchable importantForAccessibility='no' style={styles.scrim} onPress={on(menu.close)} />
    : null

/** Material's menu, under the bar's trailing icon button: drawn in the bar, whose height it follows. */
const menu = (menu: Model['menu'], { on }: Handlers<Message>) => {
  if (menu._tag !== 'Open') {
    return null
  }
  // Disabled over a selection that started while the menu was open.
  const press = takesOrOff(Opt.map(menu.maybeRequestInfo, on))
  const isOff = press._tag === 'Off'
  return (
    <Animated.View entering={menuEntering} exiting={menuExiting} style={styles.menu}>
      <Touchable
        accessibilityRole='menuitem'
        accessibilityLabel='About'
        accessibilityState={{ disabled: isOff }}
        androidRipple={{ color: pressed.onSurface }}
        style={styles.menuItem}
        {...touchableOf(press)}
      >
        {icon('info', isOff ? color.disabledContent : color.onSurfaceVariant)}
        <Text style={[styles.menuItemText, isOff ? { color: color.disabledContent } : undefined]}>About</Text>
      </Touchable>
    </Animated.View>
  )
}

/**
 * The page: Material's small top app bar, its title and the count, over the products' list, and the FAB with the
 * snackbar above it. The list scrolls under the bar, which takes a container's color from it, and the FAB is its icon
 * alone while the list moves down. The contextual bar of the selected products is the same bar, in its own colors,
 * and the FAB fades away while it stands.
 */
export const view: View<Model, Message> = memoized((model, dispatch) => {
  const events = handlers(dispatch)
  const { on } = events
  const toProducts = Tea.forwardTo(dispatch, 'Products')
  const selection = Products.selectionBar(model.products, toProducts)
  const subtitle = Products.subtitle(model.products)
  const snackbar = Products.snackbar(model.products, toProducts)
  const title = selection === undefined ? 'Fridgy' : selection.title
  const onBar = selection === undefined ? color.onSurface : color.onSecondaryContainer
  const onBarVariant = selection === undefined ? color.onSurfaceVariant : onBar
  // What lies under the open menu, which a screen reader leaves as Android's own menus do.
  const under = model.menu._tag === 'Open' ? 'no-hide-descendants' : 'auto'
  return (
    <SafeAreaView style={styles.page}>
      <Box style={styles.frame}>
        {scrolledUnder({
          // A selection's container wins over the scroll's.
          bar: (containerColor) => (
            <Box pointerEvents='box-none' style={[styles.bar, model.menu._tag === 'Open' ? styles.barOpen : undefined]}>
              <Box importantForAccessibility={under}>
                {topAppBar({
                  leading: selection?.leading,
                  title: topAppBarTitles({ title, subtitle, tint: onBar, subtint: onBarVariant }),
                  trailing: selection === undefined
                    ? iconButton({
                      icon: 'more_vert',
                      label: 'More options',
                      tint: 'onSurface',
                      press: model.menu._tag === 'Closed' ? takes(on(model.menu.open)) : held,
                    })
                    : selection.trailing,
                  containerColor: selection === undefined ? containerColor : color.secondaryContainer,
                })}
              </Box>
              {menu(model.menu, events)}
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
                      {Products.emptyState(model.products, toProducts)}
                    </Box>
                    <FlashList
                      {...Products.rows(model.products, toProducts)}
                      // Gesture Handler's, so that a drag it takes cancels the row's tap (`docs/motion.md`, "Home's
                      // rows", decision 2).
                      renderScrollComponent={ScrollView}
                      contentContainerStyle={styles.listContent}
                      // Nothing but a finger moves the scroll: it would move it when a row above the screen changes.
                      maintainVisibleContentPosition={{ disabled: true }}
                      importantForAccessibility={under}
                      scrollEnabled={model.menu._tag !== 'Open'}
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
                    {snackbar}
                  </Box>
                </>
              ),
              fab: (isExtended) => (
                <Box importantForAccessibility={under} pointerEvents='box-none' style={styles.fabSlot}>
                  {model.add._tag === 'Shown'
                    ? (
                      <Animated.View entering={fabEntering} exiting={fabExiting}>
                        {/* The label fades with the FAB, not on its own. */}
                        <LayoutAnimationConfig skipEntering skipExiting>
                          {extendedFab({
                            icon: 'add',
                            label: 'Add products',
                            isExtended,
                            onPress: on(model.add.request),
                          })}
                        </LayoutAnimationConfig>
                      </Animated.View>
                    )
                    : null}
                </Box>
              ),
            }),
        })}
        {scrim(model.menu, events)}
      </Box>
    </SafeAreaView>
  )
})
