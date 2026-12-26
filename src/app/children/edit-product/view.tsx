import * as Tea from '@fgaudo/effect-tea'
import * as Opt from 'effect/Option'
import { Fragment } from 'react'
import { View as Box, type ColorValue, StyleSheet } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import * as Expiration from '#app/programs/expiration/view.tsx'
import { type Control, takes } from '#libs/tea-react/control.ts'
import { handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { button, dock, dockedButtonsTop } from '#material/button.tsx'
import { categoryLeading } from '#material/category-icon.tsx'
import { iconButton } from '#material/icon-button.tsx'
import { keyboardFrame } from '#material/keyboard-frame.tsx'
import { snackbar as drawSnackbar } from '#material/snackbar.tsx'
import { outlinedTextField } from '#material/text-field.tsx'
import { scrolledUnder, topAppBar, topAppBarTitle } from '#material/top-app-bar.tsx'
import { color } from '#styles'
import type { Failure, Message, Model } from './program.ts'

const styles = StyleSheet.create({
  page: { flex: 1 },
  // What an absolute position is measured from: inside what the page keeps clear of.
  frame: { flex: 1 },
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
  save: { flex: 1 },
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

type Form = Model & { _tag: 'Form' }

/** The top app bar of Material's full-screen dialog: its close button and its title. */
const appBar = (close: Control<Message>, containerColor: ColorValue, dispatch: Tea.Dispatch<Message>) => (
  <Fragment key='bar'>
    {topAppBar({
      leading: iconButton({
        icon: 'close',
        label: 'Close',
        tint: 'onSurface',
        press: handlers(dispatch).press(close),
      }),
      title: topAppBarTitle('Edit product'),
      containerColor,
    })}
  </Fragment>
)

/** Material's filled button "Save". The circular indicator replaces its label while the product is saved. */
const saveButton = ({ save, isSaving }: Form, dispatch: Tea.Dispatch<Message>) =>
  button({
    variant: 'Filled',
    label: 'Save',
    press: handlers(dispatch).press(save),
    ...(isSaving ? { busyLabel: 'Saving the product' } : {}),
    style: styles.save,
  })

/** Material's outlined button "Reset", beside "Save": outlined, so that it reads apart from the keys above it. */
const resetButton = ({ reset }: Form, dispatch: Tea.Dispatch<Message>) =>
  button({
    variant: 'Outlined',
    label: 'Reset',
    accessibilityLabel: 'Reset changes',
    icon: 'restart_alt',
    press: handlers(dispatch).press(reset),
  })

/**
 * Material's outlined text field of the name, which shows the model's name and sends what is typed, and the stored
 * category as its leading icon. Not focused when the page opens: the keyboard would cover the keypad, and the user may
 * have come for the date.
 */
const nameField = ({ name, maybeCategory, field }: Form, dispatch: Tea.Dispatch<Message>) =>
  outlinedTextField({
    label: 'Name',
    value: name,
    state: field._tag === 'Editable'
      ? { _tag: 'Editable', onChangeText: (value) => dispatch({ ...field.typed, value }) }
      : { _tag: 'Disabled' },
    enterKeyHint: 'done',
    ...Opt.match(maybeCategory, {
      onNone: () => ({}),
      onSome: (category) => ({ leading: categoryLeading(category) }),
    }),
    ...Opt.match(field._tag === 'Editable' ? field.maybeClear : Opt.none(), {
      onNone: () => ({}),
      onSome: (clear) => ({
        trailing: iconButton({
          icon: 'cancel',
          label: 'Clear name',
          tint: 'onSurfaceVariant',
          press: handlers(dispatch).press(clear),
        }),
      }),
    }),
  })

/**
 * The name at the top, the date centered under it, the keypad's panel at the bottom, where the thumb rests, and
 * "Save" and "Reset" docked under it (`docs/date-entry.md`). The column scrolls when the screen is shorter (the
 * keyboard open, a large font): the dock stays in sight.
 */
const fields = (form: Form, dispatch: Tea.Dispatch<Message>) => {
  const toDate = Tea.forwardTo(dispatch, 'Expiration')
  return [
    // The same element from editing to saving and to gone: the column keeps its scroll, and the bar its color.
    <Fragment key='fields'>
      {scrolledUnder({
        bar: (containerColor) => appBar(form.close, containerColor, dispatch),
        content: (onScroll) => (
          <ScrollView
            keyboardShouldPersistTaps='handled'
            scrollEventThrottle={16}
            contentContainerStyle={styles.column}
            onScroll={onScroll}
          >
            <Box style={styles.form}>
              <Box style={styles.name}>{nameField(form, dispatch)}</Box>
              <Box style={styles.spare} />
              <Box style={styles.room}>{Expiration.result(form.expiration, toDate)}</Box>
            </Box>
            {Expiration.keypad(form.expiration, toDate)}
          </ScrollView>
        ),
      })}
    </Fragment>,
    <Fragment key='dock'>
      {dock([
        <Fragment key='save'>{saveButton(form, dispatch)}</Fragment>,
        <Fragment key='reset'>{resetButton(form, dispatch)}</Fragment>,
      ])}
    </Fragment>,
  ]
}

const failureTexts: Readonly<Record<Failure, string>> = {
  SaveFailed: 'Couldn\'t save the product',
  OrderNotKept: 'Couldn\'t save the date order',
  ProductGone: 'This product no longer exists',
}

/** Material's snackbar 16dp above the docked buttons. Its frame stays, for one that leaves. */
const snackbar = (shown: Form['snackbar']) => (
  <Box
    key='snackbar'
    collapsable={false}
    accessibilityLiveRegion='polite'
    pointerEvents='box-none'
    style={styles.snackbarFrame}
  >
    {Opt.match(shown, {
      onNone: () => null,
      onSome: ({ id, notice, entrance }) =>
        drawSnackbar({ id, text: failureTexts[notice], entrance, style: styles.snackbar }),
    })}
  </Box>
)

/** Material's full-screen dialog, as a page over the one that opened it. */
export const view: View<Model, Message> = memoized((model, dispatch) =>
  keyboardFrame({
    // The date's panel's color while the panel is shown.
    bottomColor: model._tag === 'Loading' ? color.surface : color.surfaceContainer,
    insideColor: color.surface,
    style: styles.page,
    children: (
      <Box style={styles.frame}>
        {model._tag === 'Loading'
          ? [appBar(takes(model.close), color.surface, dispatch)]
          : [...fields(model, dispatch), snackbar(model.snackbar)]}
      </Box>
    ),
  })
)
