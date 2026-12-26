import * as Tea from '@fgaudo/effect-tea'
import * as Opt from 'effect/Option'
import { View as Box, StyleSheet } from 'react-native'
import * as Expiration from '#app/programs/expiration/view.tsx'
import { takes } from '#libs/tea-react/control.ts'
import { handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { button } from '#material/button.tsx'
import { categoryLeading } from '#material/category-icon.tsx'
import { formPage, snackbarOverDock } from '#material/form-page.tsx'
import { iconButton } from '#material/icon-button.tsx'
import { keyboardFrame } from '#material/keyboard-frame.tsx'
import { outlinedTextField } from '#material/text-field.tsx'
import { dialogTopAppBar } from '#material/top-app-bar.tsx'
import { color } from '#styles'
import type { Failure, Message, ViewModel } from './program.ts'

const styles = StyleSheet.create({
  page: { flex: 1 },
  // What an absolute position is measured from: inside what the page keeps clear of.
  frame: { flex: 1 },
  save: { flex: 1 },
})

const title = 'Edit product'

type Form = ViewModel & { _tag: 'Form' }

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
 * Material's outlined text field of the name, which shows the view model's name and sends what is typed, and the stored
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

/** The form (`docs/edit-product.md`), with "Save" and "Reset" docked under it. */
const page = (form: Form, dispatch: Tea.Dispatch<Message>) => {
  const toDate = Tea.forwardTo(dispatch, 'Expiration')
  return formPage({
    title,
    close: handlers(dispatch).press(form.close),
    field: nameField(form, dispatch),
    result: Expiration.result(form.expiration, toDate),
    keypad: Expiration.keypad(form.expiration, toDate),
    buttons: (
      <>
        {saveButton(form, dispatch)}
        {resetButton(form, dispatch)}
      </>
    ),
  })
}

const failureTexts: Readonly<Record<Failure, string>> = {
  SaveFailed: 'Couldn\'t save the product',
  OrderNotKept: 'Couldn\'t save the date order',
  ProductGone: 'This product no longer exists',
}

const snackbar = (shown: Form['snackbar']) =>
  snackbarOverDock(Opt.map(shown, ({ id, notice, entrance }) => ({ id, text: failureTexts[notice], entrance })))

/** Material's full-screen dialog, as a page over the one that opened it. */
export const view: View<ViewModel, Message> = memoized((viewModel, dispatch) =>
  keyboardFrame({
    // The date's panel's color while the panel is shown.
    bottomColor: viewModel._tag === 'Loading' ? color.surface : color.surfaceContainer,
    insideColor: color.surface,
    style: styles.page,
    children: (
      <Box style={styles.frame}>
        {viewModel._tag === 'Loading'
          ? dialogTopAppBar({
            title,
            close: handlers(dispatch).press(takes(viewModel.close)),
            containerColor: color.surface,
          })
          : (
            // The same element from editing to saving and to gone: the column keeps its scroll, and the bar its color.
            <>
              {page(viewModel, dispatch)}
              {snackbar(viewModel.snackbar)}
            </>
          )}
      </Box>
    ),
  })
)
