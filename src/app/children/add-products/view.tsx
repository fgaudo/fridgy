import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { Fragment, type ReactNode } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, { Keyframe } from 'react-native-reanimated'
import * as Expiration from '#app/programs/expiration/view.tsx'
import CameraPreview from '#infrastructure/barcode-camera/BarcodeCameraPreviewNativeComponent.ts'
import { handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { button, buttonMiniature, dock, dockedButtonsTop } from '#material/button.tsx'
import { categoryLeading } from '#material/category-icon.tsx'
import { busyIconButton, iconButton } from '#material/icon-button.tsx'
import { keyboardFrame } from '#material/keyboard-frame.tsx'
import { held, off, type Press, takes } from '#material/press.ts'
import { snackbar as drawSnackbar } from '#material/snackbar.tsx'
import { type FieldState, outlinedTextField } from '#material/text-field.tsx'
import { scrolledUnder, topAppBar, topAppBarTitle } from '#material/top-app-bar.tsx'
import { color, duration, easing, icon, motion, shape, type } from '#styles'
import * as Fridge from './children/fridge/view.tsx'
import type { NameTyped, Supporting } from './name.ts'
import type { Failure, Message, Model, PageShown, SnackbarShown } from './program.ts'

const styles = StyleSheet.create({
  // The whole window, which the fridge's layer and the snackbar's frame cover.
  window: { flex: 1 },
  page: { flex: 1 },
  // What an absolute position is measured from: inside what the page keeps clear of.
  frame: { flex: 1 },
  over: StyleSheet.absoluteFill,
  layer: StyleSheet.absoluteFill,
  dialog: { ...StyleSheet.absoluteFill, backgroundColor: color.surface },
  column: { flexGrow: 1 },
  // The name and the date, centered between the app bar and the panel in what a taller screen adds.
  form: { flexGrow: 1, justifyContent: 'center' },
  name: { width: '100%', maxWidth: 480 + 2 * 16, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8 },
  // 16dp to 32dp between the name and the date: the spare height fills it first, then centers the two.
  spare: { flexGrow: 1, maxHeight: 16 },
  room: {
    width: '100%',
    maxWidth: 480 + 2 * 16,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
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
  // 16dp above the dock's buttons, at most 480dp wide, centered.
  snackbarFrame: {
    position: 'absolute',
    right: 0,
    bottom: dockedButtonsTop + 16,
    left: 0,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  snackbar: { width: '100%', maxWidth: 480 },
})

// The scanner rises opaque, then shows the camera.
const reveal = new Keyframe({
  0: { opacity: 1 },
  100: { opacity: 0, easing: easing.standard },
})
  .delay(duration.medium4)
  .duration(duration.short4)

/** A control that takes its message, or takes none (`#material/press.ts`). */
type Control = Readonly<{ _tag: 'Takes'; message: Message } | { _tag: 'Held' } | { _tag: 'Off' }>

const offControl: Control = { _tag: 'Off' }

const control = (maybeMessage: Opt.Option<Message>): Control =>
  Opt.match(maybeMessage, {
    onNone: () => offControl,
    onSome: (message): Control => ({ _tag: 'Takes', message }),
  })

const press = (shown: Control, dispatch: Tea.Dispatch<Message>): Press =>
  shown._tag === 'Takes' ? takes(handlers(dispatch).on(shown.message)) : shown._tag === 'Held' ? held : off

/** What the name's field does: it takes what is typed, waits for the lookup, or is read-only. */
type Field =
  | { _tag: 'Editing'; nameTyped: NameTyped; clear: Control }
  | { _tag: 'LookingUp'; cancel: Message }
  | { _tag: 'ReadOnly'; clear: Control }

/** The page's controls, by the model's case. */
type Controls = Readonly<{ close: Control; field: Field; add: Control; scan: Control }>

const controlsOf = (model: Model): Controls =>
  Match.valueTags(model, {
    Editing: (editing): Controls => ({
      close: control(Opt.some(editing.close)),
      field: { _tag: 'Editing', nameTyped: editing.nameTyped, clear: control(editing.maybeClearName) },
      add: control(editing.maybeAdd),
      scan: control(editing.maybeScan),
    }),
    LookingUp: (lookingUp): Controls => ({
      close: control(Opt.some(lookingUp.close)),
      field: { _tag: 'LookingUp', cancel: lookingUp.cancelLookup },
      add: offControl,
      scan: offControl,
    }),
    Scanning: (held): Controls => heldControls(held),
    Waiting: (held): Controls => heldControls(held),
  })

const heldControls = ({ clearName, add, scan }: Model & { _tag: 'Scanning' | 'Waiting' }): Controls => ({
  close: { _tag: 'Held' },
  field: { _tag: 'ReadOnly', clear: { _tag: clearName } },
  add: { _tag: add },
  scan: { _tag: scan },
})

/** The top app bar of Material's full-screen dialog: its leading icon button and its title. */
const appBar = (
  title: string,
  iconName: string,
  iconTitle: string,
  shown: Control,
  containerColor: ColorValue,
  dispatch: Tea.Dispatch<Message>,
) =>
  topAppBar({
    leading: iconButton({ icon: iconName, label: iconTitle, tint: 'onSurface', press: press(shown, dispatch) }),
    title: topAppBarTitle(title),
    containerColor,
  })

/**
 * The field's supporting text. The line is there even when empty, so that a text appearing moves nothing. It is a
 * live region: a screen reader hears each text that comes, a lookup's start and end, and the hint to type or scan
 * each time the field is left empty.
 */
const supportingText = (supporting: Supporting, dispatch: Tea.Dispatch<Message>) => (
  <Box collapsable={false} accessibilityLiveRegion='polite' style={styles.supportingLine}>
    <Text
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
    : field.clear._tag === 'Off'
    ? {}
    : {
      trailing: iconButton({
        icon: 'cancel',
        label: 'Clear name',
        tint: 'onSurfaceVariant',
        press: press(field.clear, dispatch),
      }),
    }

/**
 * Material's outlined text field of the name, which shows the model's name and sends what is typed, and the category
 * the product would take as its leading icon. Never focused by the page: the keyboard would cover the keypad.
 * Read-only, it keeps its look but during the lookup, whose name it waits for, and closes the keyboard.
 */
const nameField = (shown: PageShown, field: Field, dispatch: Tea.Dispatch<Message>) => (
  <Box>
    {outlinedTextField({
      label: 'Name',
      value: shown.name,
      state: Match.valueTags(field, {
        Editing: ({ nameTyped }): FieldState => ({
          _tag: 'Editable',
          onChangeText: (value: string) => dispatch({ ...nameTyped, value }),
        }),
        LookingUp: (): FieldState => ({ _tag: 'Disabled' }),
        ReadOnly: (): FieldState => ({ _tag: 'ReadOnly' }),
      }),
      enterKeyHint: 'done',
      ...Opt.match(shown.maybeCategory, {
        onNone: () => ({}),
        onSome: (category) => ({ leading: categoryLeading(category) }),
      }),
      ...trailing(field, dispatch),
    })}
    {supportingText(shown.supporting, dispatch)}
  </Box>
)

/** Material's filled button that adds the product, as wide as the scan button leaves it. */
const addButton = (shown: Control, dispatch: Tea.Dispatch<Message>) =>
  button({ variant: 'Filled', label: 'Add', press: press(shown, dispatch), style: styles.add })

/** The button that opens the scanner, docked beside "Add" in the tertiary's color: the first step of the page's flow. */
const scanButton = (shown: Control, dispatch: Tea.Dispatch<Message>) =>
  button({
    variant: 'Tertiary',
    label: 'Scan',
    accessibilityLabel: 'Scan barcode',
    icon: 'barcode_scanner',
    press: press(shown, dispatch),
  })

/**
 * The page (`docs/add-products.md`): the name under the app bar, the date centered under it, the keypad's panel at
 * the bottom, and "Add" and "Scan" docked under it. The column scrolls when the screen is shorter (the keyboard open,
 * a large font): the dock stays in sight.
 */
const page = (shown: PageShown, controls: Controls, dispatch: Tea.Dispatch<Message>) => {
  const toDate = Tea.forwardTo(dispatch, 'Expiration')
  return [
    <Fragment key='column'>
      {scrolledUnder({
        bar: (containerColor) => (
          <Box>{appBar('Add products', 'close', 'Close', controls.close, containerColor, dispatch)}</Box>
        ),
        content: (onScroll) => (
          <ScrollView
            keyboardShouldPersistTaps='handled'
            scrollEventThrottle={16}
            contentContainerStyle={styles.column}
            onScroll={onScroll}
          >
            <Box style={styles.form}>
              <Box style={styles.name}>{nameField(shown, controls.field, dispatch)}</Box>
              <Box style={styles.spare} />
              <Box style={styles.room}>{Expiration.result(shown.date, toDate)}</Box>
            </Box>
            {Expiration.keypad(shown.date, toDate)}
          </ScrollView>
        ),
      })}
    </Fragment>,
    <Fragment key='dock'>
      {dock([
        <Fragment key='add'>{addButton(controls.add, dispatch)}</Fragment>,
        <Fragment key='scan'>{scanButton(controls.scan, dispatch)}</Fragment>,
      ])}
    </Fragment>,
  ]
}

/**
 * Material's full-screen dialog over the page: the camera under a frame to hold the code in, or why there is none.
 * The camera draws itself while the program reads it, under a cover that fades once the dialog is in place.
 */
const scanner = (model: Model & { _tag: 'Scanning' }, dispatch: Tea.Dispatch<Message>) => (
  <Animated.View key='scanner' {...motion.fullScreenDialog} style={styles.dialog}>
    {appBar('Scan barcode', 'close', 'Close', control(Opt.some(model.closeScanner)), color.surface, dispatch)}
    {model.camera === 'Available'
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

/** Material's snackbar 16dp above the dock. Its frame stays, for one that leaves. */
const snackbar = (shown: SnackbarShown) => (
  <Box collapsable={false} accessibilityLiveRegion='polite' pointerEvents='box-none' style={styles.snackbarFrame}>
    {Opt.match(shown, {
      onNone: () => null,
      onSome: ({ id, notice, entrance }) =>
        drawSnackbar({ id, text: failureTexts[notice], entrance, style: styles.snackbar }),
    })}
  </Box>
)

/** What the page keeps clear of, for a frame drawn over it: the snackbar's, which follows the dock. */
const clearOf = (keyboardInset: number, content: ReactNode) =>
  keyboardFrame({
    keyboardInset,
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
export const view: View<Model, Message> = memoized((model, dispatch) => (
  <Box style={styles.window}>
    {keyboardFrame({
      keyboardInset: model.keyboardInset,
      // The panel's color, which the dock is on.
      bottomColor: color.surfaceContainer,
      insideColor: color.surface,
      style: styles.page,
      children: (
        <Box style={styles.frame}>
          {/* Under the scanner, the page is hidden from a screen reader, as the dialog hides it from sight. */}
          <Box
            importantForAccessibility={model._tag === 'Scanning' ? 'no-hide-descendants' : 'auto'}
            style={styles.frame}
          >
            {page(model, controlsOf(model), dispatch)}
          </Box>
          {layer('scanner', model._tag === 'Scanning' ? scanner(model, dispatch) : null)}
        </Box>
      ),
    })}
    {Fridge.view(model.fridge, Tea.forwardTo(dispatch, 'Fridge'))}
    {clearOf(model.keyboardInset, snackbar(model.snackbar))}
  </Box>
))
