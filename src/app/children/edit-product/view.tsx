import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { ActivityIndicator, View as Box, ScrollView, StyleSheet, Text, TextInput } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Expiration from '#app/programs/expiration/view.tsx'
import { handlers, type View } from '#libs/tea-react/tea-react.ts'
import { color, elevation, icon, iconRipple, motion, pressed, shape, type } from '#styles'
import type { Failure, FieldsShown, Message, Model } from './program.ts'

// The page's bottom is held clear of the keyboard or of the navigation bar, whichever reaches further up: the
// keyboard's inset is the window's own, and covers the bar. It is drawn in the date's panel's color while the panel
// is shown. The other edges only keep clear of their bar, on the surface's color.
const bottomEdge = { top: 'off', right: 'off', bottom: 'maximum', left: 'off' } as const

const otherEdges = { top: 'additive', right: 'additive', bottom: 'off', left: 'additive' } as const

const styles = StyleSheet.create({
  // Edge to edge: the page keeps clear of the system bars, and draws its surface under them.
  page: { flex: 1 },
  surface: { flex: 1, backgroundColor: color.surface },
  // What an absolute position is measured from: inside what the page keeps clear of.
  frame: { flex: 1 },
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
  input: {
    ...type.bodyLarge,
    paddingTop: 8,
    paddingBottom: 15,
    paddingLeft: 16,
    paddingRight: 40,
    color: color.onSurface,
  },
  clearName: { position: 'absolute', right: 4 },
  // Under the keypad, on the panel's color, 12dp over and under the buttons, as Material's bottom app bar. The 12dp
  // above are the dock's: the keypad scrolls away under the keyboard.
  dock: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: color.surfaceContainer },
  docked: { width: '100%', maxWidth: 480, alignSelf: 'center', flexDirection: 'row', gap: 16 },
  save: {
    flex: 1,
    minHeight: 56,
    borderRadius: shape.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  // Centered when a large font wraps it.
  buttonLabel: { ...type.labelLarge, textAlign: 'center' },
  // Material's medium button, as tall and as round as "Save" beside it.
  reset: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: shape.full,
  },
  snackbar: {
    position: 'absolute',
    right: 16,
    // 16dp above the dock's buttons.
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

/** Whether the fields take input, and with which controls; if not, whether the product is being saved. */
type Activity = Readonly<
  { _tag: 'Editing'; controls: Model & { _tag: 'Editing' } } | { _tag: 'Saving' } | { _tag: 'Gone' }
>

/** The top app bar of Material's full-screen dialog: its close button and its title. */
const appBar = (maybeClose: Opt.Option<Message>, dispatch: Tea.Dispatch<Message>) => {
  const { on } = handlers(dispatch)
  return (
    <Box key='bar' style={styles.bar}>
      <Touchable
        accessibilityRole='button'
        accessibilityLabel='Close'
        accessibilityState={{ disabled: Opt.isNone(maybeClose) }}
        androidRipple={iconRipple(pressed.onSurface)}
        disabled={Opt.isNone(maybeClose)}
        style={styles.iconButton}
        onPress={Opt.match(maybeClose, { onNone: () => undefined, onSome: on })}
      >
        {icon('close', Opt.isNone(maybeClose) ? color.disabledContent : color.onSurface)}
      </Touchable>
      <Text accessibilityRole='header' numberOfLines={1} style={styles.title}>Edit product</Text>
    </Box>
  )
}

/**
 * Material's filled button "Save", or "Save without date" on an empty date field. The circular indicator replaces
 * its label while the product is saved.
 */
const saveButton = (shown: FieldsShown, activity: Activity, dispatch: Tea.Dispatch<Message>) => {
  const { on } = handlers(dispatch)
  const maybeSave = activity._tag === 'Editing' ? activity.controls.maybeSave : Opt.none()
  const isEnabled = Opt.isSome(maybeSave) || activity._tag === 'Saving'
  return (
    <Touchable
      accessibilityRole='button'
      accessibilityState={{ disabled: Opt.isNone(maybeSave), busy: activity._tag === 'Saving' }}
      androidRipple={{ color: pressed.onPrimary }}
      disabled={Opt.isNone(maybeSave)}
      style={[styles.save, { backgroundColor: isEnabled ? color.primary : color.disabledContainer }]}
      onPress={Opt.match(maybeSave, { onNone: () => undefined, onSome: on })}
    >
      {activity._tag === 'Saving'
        ? <ActivityIndicator accessibilityLabel='Saving the product' color={color.onPrimary} />
        : (
          <Text style={[styles.buttonLabel, { color: isEnabled ? color.onPrimary : color.disabledContent }]}>
            {shown.withoutDate ? 'Save without date' : 'Save'}
          </Text>
        )}
    </Touchable>
  )
}

/**
 * Material's tonal button "Reset", beside "Save": tonal, as it changes only the fields. No icon: on the reference,
 * one wraps "Save without date" onto two lines.
 */
const resetButton = (activity: Activity, dispatch: Tea.Dispatch<Message>) => {
  const { on } = handlers(dispatch)
  const maybeReset = activity._tag === 'Editing' ? activity.controls.maybeReset : Opt.none()
  const tint = Opt.isSome(maybeReset) ? color.onSecondaryContainer : color.disabledContent
  return (
    <Touchable
      accessibilityRole='button'
      accessibilityLabel='Reset changes'
      accessibilityState={{ disabled: Opt.isNone(maybeReset) }}
      androidRipple={{ color: pressed.onSecondaryContainer }}
      disabled={Opt.isNone(maybeReset)}
      style={[styles.reset, {
        backgroundColor: Opt.isSome(maybeReset) ? color.secondaryContainer : color.disabledContainer,
      }]}
      onPress={Opt.match(maybeReset, { onNone: () => undefined, onSome: on })}
    >
      <Text style={[styles.buttonLabel, { color: tint }]}>Reset</Text>
    </Touchable>
  )
}

/**
 * Material's outlined text field of the name, which shows the model's name and sends what is typed. Not focused when
 * the page opens: the keyboard would cover the keypad, and the user may have come for the date.
 */
const nameField = (shown: FieldsShown, activity: Activity, dispatch: Tea.Dispatch<Message>) => {
  const { on } = handlers(dispatch)
  const isEditing = activity._tag === 'Editing'
  const maybeClearName = isEditing ? activity.controls.maybeClearName : Opt.none()
  return (
    <Box style={[styles.field, { borderColor: isEditing ? color.outline : color.disabledContainer }]}>
      <Text style={[styles.label, { color: isEditing ? color.onSurfaceVariant : color.disabledContent }]}>Name</Text>
      <TextInput
        accessibilityLabel='Name'
        value={shown.name}
        editable={isEditing}
        enterKeyHint='done'
        cursorColor={color.primary}
        style={[styles.input, { color: isEditing ? color.onSurface : color.disabledContent }]}
        onChangeText={activity._tag === 'Editing'
          ? (value) => dispatch({ ...activity.controls.nameTyped, value })
          : undefined}
      />
      {Opt.match(maybeClearName, {
        onNone: () => null,
        onSome: (clear) => (
          <Touchable
            accessibilityRole='button'
            accessibilityLabel='Clear name'
            androidRipple={iconRipple(pressed.onSurfaceVariant)}
            style={[styles.iconButton, styles.clearName]}
            onPress={on(clear)}
          >
            {icon('cancel', color.onSurfaceVariant)}
          </Touchable>
        ),
      })}
    </Box>
  )
}

/**
 * The name at the top, the date centered under it, the keypad's panel at the bottom, where the thumb rests, and
 * "Save" and "Reset" docked under it (`docs/date-entry.md`). The column scrolls when the screen is shorter (the
 * keyboard open, a large font): the dock stays in sight.
 */
const fields = (shown: FieldsShown, activity: Activity, dispatch: Tea.Dispatch<Message>) => {
  const toDate = Tea.forwardTo(dispatch, 'Expiration')
  return [
    <ScrollView key='fields' keyboardShouldPersistTaps='handled' contentContainerStyle={styles.column}>
      <Box style={styles.form}>
        <Box style={styles.name}>{nameField(shown, activity, dispatch)}</Box>
        <Box style={styles.spare} />
        <Box style={styles.room}>{Expiration.result(shown.expiration, toDate)}</Box>
      </Box>
      {Expiration.keypad(shown.expiration, toDate)}
    </ScrollView>,
    <Box key='dock' style={styles.dock}>
      <Box style={styles.docked}>
        {saveButton(shown, activity, dispatch)}
        {resetButton(activity, dispatch)}
      </Box>
    </Box>,
  ]
}

const failureTexts: Readonly<Record<Failure, string>> = {
  SaveFailed: 'Couldn\'t save the product',
  OrderNotKept: 'Couldn\'t save the date order',
  ProductGone: 'This product no longer exists',
}

/** Material's snackbar 16dp above the docked buttons, keyed by its id so that the next one is drawn anew. */
const snackbar = (shown: FieldsShown['snackbar']) =>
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

/** Material's full-screen dialog, as a page over the one that opened it. */
export const view: View<Model, Message> = (model, dispatch) => (
  <SafeAreaView
    edges={bottomEdge}
    style={[styles.page, {
      paddingBottom: model.keyboardInset,
      backgroundColor: model._tag === 'Loading' ? color.surface : color.surfaceContainer,
    }]}
  >
    <SafeAreaView edges={otherEdges} style={styles.surface}>
      <Box style={styles.frame}>
        {Match.valueTags(model, {
          Loading: ({ close }) => [appBar(Opt.some(close), dispatch)],
          Editing: (editing) => [
            appBar(Opt.some(editing.close), dispatch),
            ...fields(editing, { _tag: 'Editing', controls: editing }, dispatch),
            snackbar(editing.snackbar),
          ],
          Saving: (saving) => [
            appBar(Opt.none(), dispatch),
            ...fields(saving, { _tag: 'Saving' }, dispatch),
            snackbar(saving.snackbar),
          ],
          Gone: (gone) => [
            appBar(Opt.some(gone.close), dispatch),
            ...fields(gone, { _tag: 'Gone' }, dispatch),
            snackbar(gone.snackbar),
          ],
        })}
      </Box>
    </SafeAreaView>
  </SafeAreaView>
)
