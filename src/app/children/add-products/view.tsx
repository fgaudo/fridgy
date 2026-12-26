import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, StyleSheet, Text } from 'react-native'
import Animated, { Keyframe } from 'react-native-reanimated'
import * as Expiration from '#app/programs/expiration/view.tsx'
import CameraPreview from '#infrastructure/barcode-camera/BarcodeCameraPreviewNativeComponent.ts'
import { type Control, takes } from '#libs/tea-react/control.ts'
import { handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { button, buttonMiniature } from '#material/button.tsx'
import { categoryLeading } from '#material/category-icon.tsx'
import { formPage, snackbarOverDock } from '#material/form-page.tsx'
import { busyIconButton, iconButton } from '#material/icon-button.tsx'
import { keyboardFrame } from '#material/keyboard-frame.tsx'
import { type FieldState, outlinedTextField } from '#material/text-field.tsx'
import { dialogTopAppBar } from '#material/top-app-bar.tsx'
import { color, duration, easing, icon, motion, shape, type } from '#styles'
import * as Fridge from './children/fridge/view.tsx'
import type { Field, Supporting } from './name.ts'
import type { Failure, Message, SnackbarShown, ViewModel } from './program.ts'
import type { Dialog } from './scanner.ts'

const styles = StyleSheet.create({
  // The whole window, which the fridge's layer and the snackbar's frame cover.
  window: { flex: 1 },
  page: { flex: 1 },
  // What an absolute position is measured from: inside what the page keeps clear of.
  frame: { flex: 1 },
  over: StyleSheet.absoluteFill,
  layer: StyleSheet.absoluteFill,
  dialog: { ...StyleSheet.absoluteFill, backgroundColor: color.surface },
  // The supporting text, and after it the scan button's miniature, centered on its line.
  supportingLine: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 4, paddingHorizontal: 16 },
  supporting: { ...type.bodySmall, flexShrink: 1, minHeight: 16, color: color.onSurfaceVariant },
  link: { color: color.primary, textDecorationLine: 'underline' },
  // The miniature and the period after it, with no space between, as after a word.
  miniatureEnd: { flexDirection: 'row', alignItems: 'center' },
  period: { ...type.bodySmall, color: color.onSurfaceVariant },
  add: { flex: 1 },
  scanner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32 },
  scannerText: { ...type.bodyMedium, textAlign: 'center', color: color.onSurfaceVariant },
  viewfinder: {
    width: 288,
    maxWidth: '100%',
    height: 176,
    borderRadius: shape.large,
    borderWidth: 2,
    borderColor: color.inverseOnSurface,
  },
  cover: { ...StyleSheet.absoluteFill, opacity: 0, backgroundColor: color.surface },
  scannerHint: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 24 },
})

// The scanner rises opaque, then shows the camera.
const reveal = new Keyframe({
  0: { opacity: 1 },
  100: { opacity: 0, easing: easing.standard },
})
  .delay(duration.medium4)
  .duration(duration.short4)

/**
 * The field's supporting text. The line is there even when empty, so that a text appearing moves nothing. It is a
 * live region: a screen reader hears each text that comes, a lookup's start and end, and the hint to type or scan
 * each time the field is left empty.
 */
const supportingText = (supporting: Supporting, dispatch: Tea.Dispatch<Message>) => (
  <Box collapsable={false} accessibilityLiveRegion='polite' style={styles.supportingLine}>
    {/* Keyed by what it shows: Fabric keeps a label that a reused text no longer gives. */}
    <Text
      key={supporting._tag}
      style={styles.supporting}
      accessibilityLabel={supporting._tag === 'TypeOrScan'
        ? 'Type it, or scan its barcode with the Scan button.'
        : undefined}
    >
      {Match.valueTags(supporting, {
        Nothing: () => '',
        TypeOrScan: () => 'Type it, or scan its barcode with',
        CameraUnavailable: () => 'Camera not available. Type the name',
        LookingUp: ({ barcode }) => `Looking up ${barcode}…`,
        // The attribution Open Food Facts' licence asks for, with the product's page.
        FromOpenFoodFacts: ({ open }) => [
          'From ',
          <Text key='link' style={styles.link} accessibilityRole='link' onPress={handlers(dispatch).on(open)}>
            Open Food Facts
          </Text>,
        ],
        NotOnOpenFoodFacts: ({ barcode }) => `${barcode} isn't on Open Food Facts. Type the name`,
        LookupFailed: () => 'Couldn\'t reach Open Food Facts. Type the name',
      })}
    </Text>
    {supporting._tag === 'TypeOrScan' ? scanMiniature : null}
  </Box>
)

/** The scan button in miniature, after the line that names it: it ties the line to the button. */
// The line's label reads it: on its own, a screen reader would read "Scan" and the period apart.
const scanMiniature = (
  <Box importantForAccessibility='no-hide-descendants' style={styles.miniatureEnd}>
    {buttonMiniature({ variant: 'Tertiary', label: 'Scan', icon: 'barcode_scanner', height: 16 })}
    <Text style={styles.period}>.</Text>
  </Box>
)

/** The field's trailing button: the clearing one, or, during the lookup, its cancel inside the circular indicator. */
const trailing = (field: Field, dispatch: Tea.Dispatch<Message>) =>
  field._tag === 'LookingUp'
    ? {
      trailing: busyIconButton({
        icon: 'close',
        label: 'Cancel lookup',
        tint: 'onSurfaceVariant',
        onPress: handlers(dispatch).on(field.cancel),
      }),
    }
    : Opt.match(field.maybeClear, {
      onNone: () => ({}),
      onSome: (clear) => ({
        trailing: iconButton({
          icon: 'cancel',
          label: 'Clear name',
          tint: 'onSurfaceVariant',
          press: handlers(dispatch).press(clear),
        }),
      }),
    })

/**
 * Material's outlined text field of the name, which shows the view model's name and sends what is typed, and the
 * category the product would take as its leading icon. Never focused by the page: the keyboard would cover the keypad.
 * Read-only, it keeps its look but during the lookup, whose name it waits for, and closes the keyboard.
 */
const nameField = ({ name, maybeCategory, field, supporting }: ViewModel, dispatch: Tea.Dispatch<Message>) => (
  <Box>
    {outlinedTextField({
      label: 'Name',
      value: name,
      state: Match.valueTags(field, {
        Editable: ({ typed }): FieldState => ({
          _tag: 'Editable',
          onChangeText: (value: string) => dispatch({ ...typed, value }),
        }),
        LookingUp: (): FieldState => ({ _tag: 'Disabled' }),
        ReadOnly: (): FieldState => ({ _tag: 'ReadOnly' }),
      }),
      enterKeyHint: 'done',
      ...Opt.match(maybeCategory, {
        onNone: () => ({}),
        onSome: (category) => ({ leading: categoryLeading(category) }),
      }),
      ...trailing(field, dispatch),
    })}
    {supportingText(supporting, dispatch)}
  </Box>
)

/** Material's filled button that adds the product, as wide as the scan button leaves it. */
const addButton = (add: Control<Message>, dispatch: Tea.Dispatch<Message>) =>
  button({ variant: 'Filled', label: 'Add', press: handlers(dispatch).press(add), style: styles.add })

/** The button that opens the scanner, docked beside "Add" in the tertiary's color: the first step of the page's flow. */
const scanButton = (scan: Control<Message>, dispatch: Tea.Dispatch<Message>) =>
  button({
    variant: 'Tertiary',
    label: 'Scan',
    accessibilityLabel: 'Scan barcode',
    icon: 'barcode_scanner',
    press: handlers(dispatch).press(scan),
  })

/** The page (`docs/add-products.md`): the form, with "Add" and "Scan" docked under it. */
const page = (viewModel: ViewModel, dispatch: Tea.Dispatch<Message>) => {
  const toDate = Tea.forwardTo(dispatch, 'Expiration')
  return formPage({
    title: 'Add products',
    close: handlers(dispatch).press(viewModel.close),
    field: nameField(viewModel, dispatch),
    result: Expiration.result(viewModel.date, toDate),
    keypad: Expiration.keypad(viewModel.date, toDate),
    buttons: (
      <>
        {addButton(viewModel.add, dispatch)}
        {scanButton(viewModel.scan, dispatch)}
      </>
    ),
  })
}

/**
 * Material's full-screen dialog over the page: the camera under a frame to hold the code in, or why there is none.
 * The camera draws itself while the program reads it, under a cover that fades once the dialog is in place.
 */
const scanner = ({ camera, close }: Dialog & { _tag: 'Open' }, dispatch: Tea.Dispatch<Message>) => (
  <Animated.View key='scanner' {...motion.fullScreenDialog} style={styles.dialog}>
    {dialogTopAppBar({
      title: 'Scan barcode',
      close: handlers(dispatch).press(takes(close)),
      containerColor: color.surface,
    })}
    {camera === 'Available'
      ? [
        <Box key='camera' style={styles.scanner}>
          <CameraPreview style={StyleSheet.absoluteFill} />
          <Animated.View entering={reveal} pointerEvents='none' style={styles.cover} />
          <Box style={styles.viewfinder} />
        </Box>,
        <Box key='hint' style={styles.scannerHint}>
          <Text style={styles.scannerText}>Point the camera at a barcode</Text>
        </Box>,
      ]
      : (
        <Box key='unavailable' style={styles.scanner}>
          {icon('no_photography', color.onSurfaceVariant, { fontSize: 36, lineHeight: 36 })}
          <Text style={styles.scannerText}>Camera not available. Type the name</Text>
        </Box>
      )}
  </Animated.View>
)

const failureTexts: Readonly<Record<Failure, string>> = {
  AddFailed: 'Couldn\'t add the product',
  OrderNotKept: 'Couldn\'t save the date order',
}

const snackbar = (shown: SnackbarShown) =>
  snackbarOverDock(Opt.map(shown, ({ id, notice, entrance }) => ({ id, text: failureTexts[notice], entrance })))

/** What the page keeps clear of, for a frame drawn over it: the snackbar's, which follows the dock. */
const clearOf = (content: ReactNode) =>
  keyboardFrame({
    pointerEvents: 'box-none',
    style: styles.over,
    children: <Box pointerEvents='box-none' style={styles.frame}>{content}</Box>,
  })

// What leaves stays where it was in the native tree, under what is drawn in its place: the scanner leaving stays
// over the page. Fabric drops a view that only lays out: `collapsable` keeps it.
const layer = (name: string, drawn: ReactNode) => (
  <Box key={name} collapsable={false} pointerEvents='box-none' style={styles.layer}>{drawn}</Box>
)

/**
 * Material's full-screen dialog, as a page over the one that opened it. Over it, the scanner's dialog; over the whole
 * window, the fridge's layer, centered in it whatever the keyboard does; and over everything, the snackbar.
 */
export const view: View<ViewModel, Message> = memoized((viewModel, dispatch) => (
  <Box style={styles.window}>
    {keyboardFrame({
      // The panel's color, which the dock is on.
      bottomColor: color.surfaceContainer,
      insideColor: color.surface,
      style: styles.page,
      children: (
        <Box style={styles.frame}>
          {/* Under the scanner, the page is hidden from a screen reader, as the dialog hides it from sight. */}
          <Box
            importantForAccessibility={viewModel.scanner._tag === 'Open' ? 'no-hide-descendants' : 'auto'}
            style={styles.frame}
          >
            {page(viewModel, dispatch)}
          </Box>
          {layer('scanner', viewModel.scanner._tag === 'Open' ? scanner(viewModel.scanner, dispatch) : null)}
        </Box>
      ),
    })}
    {Fridge.view(viewModel.fridge, Tea.forwardTo(dispatch, 'Fridge'))}
    {clearOf(snackbar(viewModel.snackbar))}
  </Box>
))
