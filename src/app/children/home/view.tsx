import * as Tea from '@fgaudo/effect-tea'
import { FlashList } from '@shopify/flash-list'
import { View as Box, StyleSheet, Text } from 'react-native'
import { type NativeGestureFinalizeEvent, ScrollView, Touchable } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeOut, Keyframe, LinearTransition } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type Handlers, handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { iconButton } from '#material/icon-button.tsx'
import { held, takes } from '#material/press.ts'
import { topAppBar, topAppBarTitles } from '#material/top-app-bar.tsx'
import { color, duration, easing, elevation, icon, motion, pressed, shape, type } from '#styles'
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
  scrolled: { ...StyleSheet.absoluteFill, backgroundColor: color.surfaceContainer },
  selected: { ...StyleSheet.absoluteFill, backgroundColor: color.secondaryContainer },
  // The medium bar's lower row: as tall as its text, which grows with the user's font size.
  headline: { minHeight: 48, justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 20 },
  headlineTitle: { ...type.headlineMediumEmphasized },
  headlineSubtitle: { ...type.labelLarge },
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
  fabSlot: { position: 'absolute', right: 0, bottom: 16 },
  fab: {
    marginRight: 16,
    overflow: 'hidden',
    borderRadius: shape.large,
    backgroundColor: color.primaryContainer,
    elevation: elevation.level3,
  },
  fabContent: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  fabLabel: { ...type.labelLarge, marginLeft: 12, color: color.onPrimaryContainer },
})

// The curves of Compose's medium top app bar: its small title shows late, its color darkens early.
const titleAlpha = easing.topAppBarTitle.factory()

const containerAlpha = easing.legacyAccelerate.factory()

// The headline's top is cut by the list's edge from the first pixel: it is gone, quickly at first, by half the
// collapse, so that little of it is seen cut.
const headlineFade = easing.standardDecelerate.factory()

const headlineAlpha = (collapse: number) => 1 - headlineFade(Math.min(collapse * 2, 1))

const labelEntering = FadeIn.duration(duration.short4).easing(easing.standardDecelerate).delay(duration.short2)

const labelExiting = FadeOut.duration(duration.short2).easing(easing.standardAccelerate)

const fabGrowing = LinearTransition.duration(duration.medium4).easing(easing.emphasizedDecelerate)

const fabShrinking = LinearTransition.duration(duration.short4).easing(easing.emphasizedAccelerate)

/**
 * Material's extended FAB: an icon and its action. After a move down the list it is the icon alone, to leave the
 * products in view.
 */
const addButton = (model: Model, { on }: Handlers<Message>) => (
  <Animated.View layout={model.fab._tag === 'Icon' ? fabShrinking : fabGrowing} style={styles.fab}>
    <Touchable
      accessibilityRole='button'
      accessibilityLabel='Add products'
      androidRipple={{ color: pressed.onPrimaryContainer }}
      style={styles.fabContent}
      onPress={on(model.add)}
    >
      {icon('add', color.onPrimaryContainer)}
      {model.fab._tag === 'Icon' ? null : (
        <Animated.View key='label' entering={labelEntering} exiting={labelExiting}>
          <Text numberOfLines={1} style={styles.fabLabel}>Add products</Text>
        </Animated.View>
      )}
    </Touchable>
  </Animated.View>
)

const menuEntering = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.8 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: easing.emphasizedDecelerate },
}).duration(duration.medium4)

const menuExiting = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 0.8 }], easing: easing.emphasizedAccelerate },
}).duration(duration.short4)

/** What closes the menu: a tap anywhere but on it. A screen reader closes it with the back button, as Android's. */
const scrim = (menu: Model['menu'], { on }: Handlers<Message>) =>
  menu._tag === 'Open'
    ? <Touchable importantForAccessibility='no' style={styles.scrim} onPress={on(menu.close)} />
    : null

/** Material's menu, under the bar's trailing icon button: drawn in the bar, whose height it follows. */
const menu = (menu: Model['menu'], { on }: Handlers<Message>) =>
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

/**
 * The page: Material's medium top app bar over the products' list, and the FAB with the snackbar above it. The bar's
 * lower row, the headline, is the top of the list: it fades as it scrolls out from under the small bar, whose title
 * and color fade in (`docs/motion.md`). The contextual bar of the selected products takes the bar's shape, in its
 * own colors.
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
  // Over both rows of the bar, which are one surface. The selection's color covers the scroll's, and does not change.
  const containerColor = [
    <Box key='scrolled' style={[styles.scrolled, { opacity: containerAlpha(model.collapse) }]} />,
    <Animated.View
      key='selected'
      style={[styles.selected, motion.selectedContainer[selection === undefined ? 'Unselected' : 'Selected']]}
    />,
  ]
  // What lies under the open menu, which a screen reader leaves as Android's own menus do.
  const under = model.menu._tag === 'Open' ? 'no-hide-descendants' : 'auto'
  return (
    <SafeAreaView style={styles.page}>
      <Box style={styles.frame}>
        <Box pointerEvents='box-none' style={[styles.bar, model.menu._tag === 'Open' ? styles.barOpen : undefined]}>
          <Box importantForAccessibility={under}>
            {topAppBar({
              leading: selection?.leading,
              // It repeats the headline, which a screen reader reads.
              title: (
                <Box importantForAccessibility='no-hide-descendants' style={{ opacity: titleAlpha(model.collapse) }}>
                  {topAppBarTitles({ title, subtitle, tint: onBar, subtint: onBarVariant })}
                </Box>
              ),
              trailing: selection === undefined
                ? iconButton({
                  icon: 'more_vert',
                  label: 'More options',
                  tint: 'onSurface',
                  press: model.menu._tag === 'Closed' ? takes(on(model.menu.open)) : held,
                })
                : selection.trailing,
              containerColor: color.surface,
              layers: containerColor,
            })}
          </Box>
          {menu(model.menu, events)}
        </Box>
        <Box style={styles.list}>
          <Box
            collapsable={false}
            importantForAccessibility={under}
            pointerEvents='box-none'
            style={styles.emptyLayer}
          >
            {Products.emptyState(model.products, toProducts)}
          </Box>
          {/* The scroll is Home's: the list hands these props to its scroll view (`docs/motion.md`, "Home's rows in a list"). */}
          <FlashList
            key={model.listKey}
            {...Products.rows(model.products, toProducts)}
            // Gesture Handler's, so that a drag it takes cancels the row's tap (`docs/motion.md`, "Home's rows in a list").
            renderScrollComponent={ScrollView}
            contentContainerStyle={styles.listContent}
            // It would move the scroll when a row above the screen changes, with no word to the program.
            maintainVisibleContentPosition={{ disabled: true }}
            importantForAccessibility={under}
            scrollEnabled={model.menu._tag === 'Closed'}
            scrollEventThrottle={16}
            snapToOffsets={model.snap._tag === 'Snapping' ? model.snap.offsets : undefined}
            snapToEnd={false}
            onLayout={(event) => dispatch({ ...model.listLaidOut, height: event.nativeEvent.layout.height })}
            onContentSizeChange={(_width, height) => dispatch({ ...model.contentSized, height })}
            onScroll={(event) =>
              dispatch({
                ...model.scrolled,
                offset: event.nativeEvent.contentOffset.y,
                velocity: event.nativeEvent.velocity?.y ?? 0,
              })}
            onScrollBeginDrag={on(model.scrollStarted)}
            onScrollEndDrag={on(model.scrollReleased)}
            onMomentumScrollEnd={on(model.scrollEnded)}
            // Gesture Handler's, which hears a drag that Android cancels: React Native's scroll view tells nothing of
            // it (`docs/motion.md`, "Home's top app bar and its FAB"). FlashList hands these to its scroll view.
            overrideProps={{
              onFinalize: (event: NativeGestureFinalizeEvent) =>
                dispatch({ ...model.touchEnded, canceled: event.canceled }),
            }}
            ListHeaderComponent={
              <Box
                style={styles.headline}
                onLayout={(event) => dispatch({ ...model.headlineLaidOut, height: event.nativeEvent.layout.height })}
              >
                {containerColor}
                <Box style={{ opacity: headlineAlpha(model.collapse) }}>
                  <Text accessibilityRole='header' numberOfLines={1} style={[styles.headlineTitle, { color: onBar }]}>
                    {title}
                  </Text>
                  {subtitle === undefined
                    ? null
                    : (
                      <Text numberOfLines={1} style={[styles.headlineSubtitle, { color: onBarVariant }]}>
                        {subtitle}
                      </Text>
                    )}
                </Box>
              </Box>
            }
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
        <Box importantForAccessibility={under} style={styles.fabSlot}>{addButton(model, events)}</Box>
        {scrim(model.menu, events)}
      </Box>
    </SafeAreaView>
  )
})
