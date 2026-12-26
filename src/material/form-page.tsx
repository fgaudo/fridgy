import * as Opt from 'effect/Option'
import type { ReactNode } from 'react'
import { View as Box, StyleSheet } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import type { Control } from '#libs/tea-react/control.ts'
import { dock, dockedButtonsTop } from './button.tsx'
import { type Snackbar, snackbar } from './snackbar.tsx'
import { dialogTopAppBar, scrolledUnder } from './top-app-bar.tsx'

const styles = StyleSheet.create({
  column: { flexGrow: 1 },
  // The field and the result, centered between the app bar and the panel in what a taller screen adds.
  form: { flexGrow: 1, justifyContent: 'center' },
  field: { width: '100%', maxWidth: 480 + 2 * 16, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8 },
  // 16dp to 32dp between the field and the result: the spare height fills it first, then centers the two.
  spare: { flexGrow: 1, maxHeight: 16 },
  result: {
    width: '100%',
    maxWidth: 480 + 2 * 16,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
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

/**
 * A form typed on a keypad, as Material's full-screen dialog (`docs/date-entry.md`): the field under the app bar, the
 * keypad's result centered under it, the keypad's panel at the bottom, where the thumb rests, and the buttons docked
 * under it. The column scrolls when the screen is shorter (the keyboard open, a large font): the dock stays in sight.
 */
export const formPage = (
  { title, close, field, result, keypad, buttons }: Readonly<{
    title: string
    close: Control<() => void>
    field: ReactNode
    result: ReactNode
    keypad: ReactNode
    buttons: ReactNode
  }>,
) => (
  <>
    {scrolledUnder({
      bar: (containerColor) => dialogTopAppBar({ title, close, containerColor }),
      content: (onScroll) => (
        <ScrollView
          keyboardShouldPersistTaps='handled'
          scrollEventThrottle={16}
          contentContainerStyle={styles.column}
          onScroll={onScroll}
        >
          <Box style={styles.form}>
            <Box style={styles.field}>{field}</Box>
            <Box style={styles.spare} />
            <Box style={styles.result}>{result}</Box>
          </Box>
          {keypad}
        </ScrollView>
      ),
    })}
    {dock(buttons)}
  </>
)

/**
 * The frame of a snackbar 16dp above the dock's buttons, and the snackbar while there is one. The frame stays, for one
 * that leaves. It stands in the page's own frame, whose bottom is the dock's.
 */
export const snackbarOverDock = (maybeSnackbar: Opt.Option<Omit<Snackbar, 'style'>>) => (
  <Box collapsable={false} accessibilityLiveRegion='polite' pointerEvents='box-none' style={styles.snackbarFrame}>
    {Opt.match(maybeSnackbar, {
      onNone: () =>
        null,
      onSome: (shown) =>
        snackbar({ ...shown, style: styles.snackbar }),
    })}
  </Box>
)
