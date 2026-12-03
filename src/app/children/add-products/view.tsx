import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { ActivityIndicator, View as Box, ScrollView, StyleSheet, Text, TextInput } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated, { Keyframe } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Expiration from '#app/programs/expiration/view.tsx'
import CameraPreview from '#infrastructure/barcode-camera/BarcodeCameraPreviewNativeComponent.ts'
import { handlers, type View } from '#libs/tea-react/tea-react.ts'
import { color, duration, easing, elevation, icon, iconRipple, motion, pressed, shape, type } from '#styles'
import * as Fridge from './children/fridge/view.tsx'
import type { NameTyped, Supporting } from './name.ts'
import type { Failure, Message, Model, PageShown, SnackbarShown } from './program.ts'

// The page's bottom is held clear of the keyboard or of the navigation bar, whichever reaches further up: the
// keyboard's inset is the window's own, and covers the bar. It is drawn in the panel's color, which the dock is on.
// The other edges only keep clear of their bar, on the surface's color.
const bottomEdge = { top: 'off', right: 'off', bottom: 'maximum', left: 'off' } as const

const otherEdges = { top: 'additive', right: 'additive', bottom: 'off', left: 'additive' } as const

/** The scan button's miniature in the supporting line: the line's 16dp over the button's 56dp. */
const miniature = 16 / 56

/** The scan button's shape and label at a scale, so that its miniature is the button, every size with it. */
const scanShape = (scale: number) =>
  ({
    minHeight: 56 * scale,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8 * scale,
    paddingHorizontal: 24 * scale,
    borderRadius: shape.full,
  }) as const

const scanLabel = (scale: number) =>
  ({
    fontSize: type.labelLarge.fontSize * scale,
    lineHeight: type.labelLarge.lineHeight * scale,
    letterSpacing: type.labelLarge.letterSpacing * scale,
    fontWeight: type.labelLarge.fontWeight,
  }) as const

const styles = StyleSheet.create({
  // The whole window, which the fridge's layer and the snackbar's frame cover.
  window: { flex: 1 },
  // Edge to edge: the page keeps clear of the system bars, and draws its surface under them.
  page: { flex: 1, backgroundColor: color.surfaceContainer },
  surface: { flex: 1, backgroundColor: color.surface },
  // What an absolute position is measured from: inside what the page keeps clear of.
  frame: { flex: 1 },
  over: StyleSheet.absoluteFill,
  layer: StyleSheet.absoluteFill,
  dialog: { ...StyleSheet.absoluteFill, backgroundColor: color.surface },
  bar: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  title: { ...type.titleLargeEmphasized, flex: 1, paddingHorizontal: 4, color: color.onSurface },
  iconButton: { width: 48, height: 48, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
  column: { flexGrow: 1 },
  // The name and the date, centered between the app bar and the panel in what a taller screen adds.
  form: { flexGrow: 1, justifyContent: 'center' },
  name: { width: '100%', maxWidth: 480 + 2 * 16, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8 },
  // 16dp to 32dp between the name and the date: the spare height fills it first, then centers the two.
  spare: { flexGrow: 1, maxHeight: 16 },
  room: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 },
  field: {
    minHeight: 56,
    justifyContent: 'center',
    borderRadius: shape.extraSmall,
    borderWidth: 1,
  },
  // Above the text, in the flow: a large font grows the field instead of covering the text. It rises 9dp over the
  // outline, which its surface hides.
  label: {
    ...type.bodySmall,
    alignSelf: 'flex-start',
    marginTop: -9,
    marginLeft: 12,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
  },
  // The outline's padding is the input's: a tap anywhere under the label focuses it.
  input: { ...type.bodyLarge, paddingTop: 8, paddingBottom: 15, paddingLeft: 16, paddingRight: 40 },
  trailing: { position: 'absolute', right: 4 },
  // The circular indicator around the cancel's icon.
  spinner: { position: 'absolute' },
  // The supporting text, and after it the scan button's miniature, centered on its line.
  supportingLine: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 4, paddingHorizontal: 16 },
  supporting: { ...type.bodySmall, flexShrink: 1, minHeight: 16, color: color.onSurfaceVariant },
  link: { color: color.primary, textDecorationLine: 'underline' },
  // The scan button scaled to the supporting line's 16dp, every size with it: a picture of the button, not a text.
  miniature: { ...scanShape(miniature), backgroundColor: color.tertiaryContainer },
  // The miniature and the period after it, with no space between, as after a word.
  miniatureEnd: { flexDirection: 'row', alignItems: 'center' },
  period: { ...type.bodySmall, color: color.onSurfaceVariant },
  miniatureIcon: { fontSize: 24 * miniature, lineHeight: 24 * miniature },
  miniatureLabel: { ...scanLabel(miniature), color: color.onTertiaryContainer },
  // Under the keypad, on the panel's color, 12dp over and under the buttons, as Material's bottom app bar. The 12dp
  // above are the dock's: the keypad scrolls away under the keyboard.
  dock: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: color.surfaceContainer },
  docked: { width: '100%', maxWidth: 480, alignSelf: 'center', flexDirection: 'row', gap: 16 },
  add: {
    flex: 1,
    minHeight: 56,
    borderRadius: shape.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  // Material's medium button with a leading icon, as tall and as round as "Add" beside it.
  scan: scanShape(1),
  buttonLabel: { ...type.labelLarge },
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
  // 16dp above the dock's buttons.
  snackbar: {
    position: 'absolute',
    right: 16,
    bottom: 12 + 56 + 16,
    left: 16,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: shape.extraSmall,
    backgroundColor: color.inverseSurface,
    elevation: elevation.level3,
  },
  snackbarText: { ...type.bodyMedium, paddingVertical: 14, color: color.inverseOnSurface },
})

// The scanner rises opaque, then shows the camera.
const reveal = new Keyframe({
  0: { opacity: 1 },
  100: { opacity: 0, easing: easing.standard },
})
  .delay(duration.medium4)
  .duration(duration.short4)

/**
 * A control that takes a tap, or takes none. One that takes none is drawn disabled, or as it was while the page takes
 * nothing for a moment (`Held`), so that nothing changes meanwhile.
 */
type Control = Readonly<{ _tag: 'Takes'; message: Message } | { _tag: 'Held' } | { _tag: 'Off' }>

const off: Control = { _tag: 'Off' }

const control = (maybeMessage: Opt.Option<Message>): Control =>
  Opt.match(maybeMessage, {
    onNone: () => off,
    onSome: (message): Control => ({ _tag: 'Takes', message }),
  })

const heldIf = (isOn: boolean): Control => isOn ? { _tag: 'Held' } : off

const press = (shown: Control, dispatch: Tea.Dispatch<Message>) =>
  shown._tag === 'Takes' ? handlers(dispatch).on(shown.message) : undefined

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
      add: off,
      scan: off,
    }),
    Scanning: (held): Controls => heldControls(held),
    Waiting: (held): Controls => heldControls(held),
  })

const heldControls = ({ hasName, canAdd, canScan }: Model & { _tag: 'Scanning' | 'Waiting' }): Controls => ({
  close: { _tag: 'Held' },
  field: { _tag: 'ReadOnly', clear: heldIf(hasName) },
  add: heldIf(canAdd),
  scan: heldIf(canScan),
})

/** The top app bar of Material's full-screen dialog: its leading icon button and its title. */
const appBar = (
  title: string,
  iconName: string,
  iconTitle: string,
  shown: Control,
  dispatch: Tea.Dispatch<Message>,
) => (
  <Box style={styles.bar}>
    <Touchable
      accessibilityRole='button'
      accessibilityLabel={iconTitle}
      accessibilityState={{ disabled: shown._tag !== 'Takes' }}
      androidRipple={iconRipple(pressed.onSurface)}
      disabled={shown._tag !== 'Takes'}
      style={styles.iconButton}
      onPress={press(shown, dispatch)}
    >
      {icon(iconName, shown._tag === 'Off' ? color.disabledContent : color.onSurface)}
    </Touchable>
    <Text accessibilityRole='header' numberOfLines={1} style={styles.title}>{title}</Text>
  </Box>
)

/** The field's supporting text. The line is there even when empty, so that a text appearing moves nothing. */
const supportingText = (supporting: Supporting, dispatch: Tea.Dispatch<Message>) => (
  <Box style={styles.supportingLine}>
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
    <Box style={styles.miniature}>
      {icon('barcode_scanner', color.onTertiaryContainer, styles.miniatureIcon)}
      <Text allowFontScaling={false} style={styles.miniatureLabel}>Scan</Text>
    </Box>
    <Text style={styles.period}>.</Text>
  </Box>
)

/** The field's trailing button: the clearing one, or, during the lookup, its cancel inside the circular indicator. */
const trailing = (field: Field, dispatch: Tea.Dispatch<Message>) =>
  field._tag === 'LookingUp'
    ? (
      <Touchable
        accessibilityRole='button'
        accessibilityLabel='Cancel lookup'
        androidRipple={iconRipple(pressed.onSurfaceVariant)}
        style={[styles.iconButton, styles.trailing]}
        onPress={handlers(dispatch).on(field.cancel)}
      >
        <ActivityIndicator size={40} color={color.primary} style={styles.spinner} />
        {icon('close', color.onSurfaceVariant, { fontSize: 20, lineHeight: 20 })}
      </Touchable>
    )
    : field.clear._tag === 'Off'
    ? null
    : (
      <Touchable
        accessibilityRole='button'
        accessibilityLabel='Clear name'
        accessibilityState={{ disabled: field.clear._tag !== 'Takes' }}
        androidRipple={iconRipple(pressed.onSurfaceVariant)}
        disabled={field.clear._tag !== 'Takes'}
        style={[styles.iconButton, styles.trailing]}
        onPress={press(field.clear, dispatch)}
      >
        {icon('cancel', color.onSurfaceVariant)}
      </Touchable>
    )

/**
 * Material's outlined text field of the name, which shows the model's name and sends what is typed. Never focused by
 * the page: the keyboard would cover the keypad. Read-only, it keeps its look but during the lookup, whose name it
 * waits for, and closes the keyboard.
 */
const nameField = (shown: PageShown, field: Field, dispatch: Tea.Dispatch<Message>) => {
  const looksEnabled = field._tag !== 'LookingUp'
  return (
    <Box>
      <Box style={[styles.field, { borderColor: looksEnabled ? color.outline : color.disabledContainer }]}>
        <Text style={[styles.label, { color: looksEnabled ? color.onSurfaceVariant : color.disabledContent }]}>
          Name
        </Text>
        <TextInput
          accessibilityLabel='Name'
          value={shown.name}
          editable={field._tag === 'Editing'}
          enterKeyHint='done'
          cursorColor={color.primary}
          style={[styles.input, { color: looksEnabled ? color.onSurface : color.disabledContent }]}
          onChangeText={field._tag === 'Editing' ? (value) => dispatch({ ...field.nameTyped, value }) : undefined}
        />
        {trailing(field, dispatch)}
      </Box>
      {supportingText(shown.supporting, dispatch)}
    </Box>
  )
}

/** Material's filled button that adds the product, as wide as the scan button leaves it. */
const addButton = (shown: Control, dispatch: Tea.Dispatch<Message>) => {
  const isOn = shown._tag !== 'Off'
  return (
    <Touchable
      accessibilityRole='button'
      accessibilityState={{ disabled: shown._tag !== 'Takes' }}
      androidRipple={{ color: pressed.onPrimary }}
      disabled={shown._tag !== 'Takes'}
      style={[styles.add, { backgroundColor: isOn ? color.primary : color.disabledContainer }]}
      onPress={press(shown, dispatch)}
    >
      <Text style={[styles.buttonLabel, { color: isOn ? color.onPrimary : color.disabledContent }]}>Add</Text>
    </Touchable>
  )
}

/** The button that opens the scanner, docked beside "Add" in the tertiary's color: the first step of the page's flow. */
const scanButton = (shown: Control, dispatch: Tea.Dispatch<Message>) => {
  const isOn = shown._tag !== 'Off'
  const tint = isOn ? color.onTertiaryContainer : color.disabledContent
  return (
    <Touchable
      accessibilityRole='button'
      accessibilityLabel='Scan barcode'
      accessibilityState={{ disabled: shown._tag !== 'Takes' }}
      androidRipple={{ color: pressed.onTertiaryContainer }}
      disabled={shown._tag !== 'Takes'}
      style={[styles.scan, { backgroundColor: isOn ? color.tertiaryContainer : color.disabledContainer }]}
      onPress={press(shown, dispatch)}
    >
      {icon('barcode_scanner', tint)}
      <Text style={[styles.buttonLabel, { color: tint }]}>Scan</Text>
    </Touchable>
  )
}

/**
 * The page (`docs/add-products.md`): the name under the app bar, the date centered under it, the keypad's panel at
 * the bottom, and "Add" and "Scan" docked under it. The column scrolls when the screen is shorter (the keyboard open,
 * a large font): the dock stays in sight.
 */
const page = (shown: PageShown, controls: Controls, dispatch: Tea.Dispatch<Message>) => {
  const toDate = Tea.forwardTo(dispatch, 'Expiration')
  return [
    <Box key='bar'>{appBar('Add products', 'close', 'Close', controls.close, dispatch)}</Box>,
    <ScrollView key='column' keyboardShouldPersistTaps='handled' contentContainerStyle={styles.column}>
      <Box style={styles.form}>
        <Box style={styles.name}>{nameField(shown, controls.field, dispatch)}</Box>
        <Box style={styles.spare} />
        <Box style={styles.room}>{Expiration.result(shown.date, toDate)}</Box>
      </Box>
      {Expiration.keypad(shown.date, toDate)}
    </ScrollView>,
    <Box key='dock' style={styles.dock}>
      <Box style={styles.docked}>
        {addButton(controls.add, dispatch)}
        {scanButton(controls.scan, dispatch)}
      </Box>
    </Box>,
  ]
}

/**
 * Material's full-screen dialog over the page: the camera under a frame to hold the code in, or why there is none.
 * The camera draws itself while the program reads it, under a cover that fades once the dialog is in place.
 */
const scanner = (model: Model & { _tag: 'Scanning' }, dispatch: Tea.Dispatch<Message>) => (
  <Animated.View key='scanner' {...motion.fullScreenDialog} style={styles.dialog}>
    {appBar('Scan barcode', 'close', 'Close', control(Opt.some(model.closeScanner)), dispatch)}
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

/** Material's snackbar 16dp above the dock, drawn anew for each id. One that leaves stays where it stood. */
const snackbar = (shown: SnackbarShown) =>
  Opt.match(shown, {
    onNone: () => null,
    onSome: ({ id, notice, entrance }) => (
      <Animated.View
        key={`snackbar-${id}`}
        entering={motion.snackbar.entering[entrance]}
        exiting={motion.snackbar.exiting}
        accessibilityLiveRegion='polite'
        style={styles.snackbar}
      >
        <Text style={styles.snackbarText}>{failureTexts[notice]}</Text>
      </Animated.View>
    ),
  })

/** What the page keeps clear of, for a frame drawn over it: the snackbar's, which follows the dock. */
const clearOf = (keyboardInset: number, content: ReactNode) => (
  <SafeAreaView edges={bottomEdge} pointerEvents='box-none' style={[styles.over, { paddingBottom: keyboardInset }]}>
    <SafeAreaView edges={otherEdges} pointerEvents='box-none' style={styles.frame}>
      <Box pointerEvents='box-none' style={styles.frame}>{content}</Box>
    </SafeAreaView>
  </SafeAreaView>
)

// What leaves stays where it was in the native tree, under what is drawn in its place: the scanner leaving stays
// over the page. Fabric drops a view that only lays out: `collapsable` keeps it.
const layer = (name: string, drawn: ReactNode) => (
  <Box key={name} collapsable={false} pointerEvents='box-none' style={styles.layer}>{drawn}</Box>
)

/**
 * Material's full-screen dialog, as a page over the one that opened it. Over it, the scanner's dialog; over the whole
 * window, the fridge's layer, centered in it whatever the keyboard does; and over everything, the snackbar.
 */
export const view: View<Model, Message> = (model, dispatch) => (
  <Box style={styles.window}>
    <SafeAreaView edges={bottomEdge} style={[styles.page, { paddingBottom: model.keyboardInset }]}>
      <SafeAreaView edges={otherEdges} style={styles.surface}>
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
      </SafeAreaView>
    </SafeAreaView>
    {Fridge.view(model.fridge, Tea.forwardTo(dispatch, 'Fridge'))}
    {clearOf(model.keyboardInset, snackbar(model.snackbar))}
  </Box>
)
