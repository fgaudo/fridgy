import type * as Data from 'effect/Data'
import type { ReactNode } from 'react'
import { View as Box, StyleSheet, Text, TextInput, type TextInputProps } from 'react-native'
import { color, shape, type } from '#styles'

const styles = StyleSheet.create({
  field: { minHeight: 56, justifyContent: 'center', borderRadius: shape.extraSmall, borderWidth: 1 },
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
})

/** What a field does with what is typed: it takes it, it shows its text as it is, or it is disabled. */
export type FieldState = Data.TaggedEnum<{
  Editable: Readonly<{ onChangeText: (text: string) => void }>
  ReadOnly: object
  Disabled: object
}>

/**
 * Material's outlined text field, on the surface: its label, the text it is given, and an optional trailing icon
 * button. Read-only, it keeps its look.
 */
export const outlinedTextField = (
  { label, value, state, enterKeyHint, trailing }: Readonly<{
    label: string
    value: string
    state: FieldState
    enterKeyHint: TextInputProps['enterKeyHint']
    trailing?: ReactNode
  }>,
) => {
  const looksEnabled = state._tag !== 'Disabled'
  return (
    <Box style={[styles.field, { borderColor: looksEnabled ? color.outline : color.disabledContainer }]}>
      <Text style={[styles.label, { color: looksEnabled ? color.onSurfaceVariant : color.disabledContent }]}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        editable={state._tag === 'Editable'}
        enterKeyHint={enterKeyHint}
        cursorColor={color.primary}
        style={[styles.input, { color: looksEnabled ? color.onSurface : color.disabledContent }]}
        onChangeText={state._tag === 'Editable' ? state.onChangeText : undefined}
      />
      {trailing === undefined ? null : <Box style={styles.trailing}>{trailing}</Box>}
    </Box>
  )
}
