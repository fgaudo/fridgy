import type * as Data from 'effect/Data'
import { type ReactNode, useState } from 'react'
import { View as Box, type ColorValue, StyleSheet, Text, TextInput, type TextInputProps } from 'react-native'
import { color, shape, type } from '#styles'

// The outline is drawn over the field, not as its border: its width grows when focused, and the text stays put.
// Offsets count from the field's outer edge.
const styles = StyleSheet.create({
  field: { minHeight: 56, justifyContent: 'center' },
  outline: { ...StyleSheet.absoluteFill, borderRadius: shape.extraSmall },
  // Above the text, in the flow: a large font grows the field instead of covering the text. It rises 8dp over the
  // outline, which its surface hides.
  label: {
    ...type.bodySmall,
    alignSelf: 'flex-start',
    marginTop: -8,
    marginLeft: 13,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
  },
  // The outline's padding is the input's: a tap anywhere under the label focuses it.
  input: { ...type.bodyLarge, paddingTop: 8, paddingBottom: 16, paddingHorizontal: 16 },
  // Each icon 12dp from its edge, the text 16dp from the icon, as Material's spec has them. The trailing icon is
  // the center of a button 48dp wide. The input starts after the leading icon, not under it: Android orders siblings
  // for a screen reader by where they stand, and a finger exploring finds the topmost.
  besideLeading: { marginLeft: 52, paddingLeft: 0 },
  besideTrailing: { paddingRight: 52 },
  leading: { position: 'absolute', left: 12 },
  trailing: { position: 'absolute', right: 0 },
})

/** What a field does with what is typed: it takes it, it shows its text as it is, or it is disabled. */
export type FieldState = Data.TaggedEnum<{
  Editable: Readonly<{ onChangeText: (text: string) => void }>
  ReadOnly: object
  Disabled: object
}>

/** An icon before the text, drawn in the tint the field gives it, and the name a screen reader reaches it by. */
export type Leading = Readonly<{ icon: (tint: ColorValue) => ReactNode; label: string }>

type Props = Readonly<{
  label: string
  value: string
  state: FieldState
  enterKeyHint: TextInputProps['enterKeyHint']
  leading?: Leading
  trailing?: ReactNode
}>

// It keeps its focus as the platform's field does: the focus is no state of the app (the `views` skill, "What is
// drawn once"). Its text is the view model's: React Native writes it again at each key, which TalkBack hears as a
// replacement (the `views` skill, "Screen readers").
const OutlinedTextField = ({ label, value, state, enterKeyHint, leading, trailing }: Props) => {
  const [hasFocus, setHasFocus] = useState(false)
  const looksEnabled = state._tag !== 'Disabled'
  const focused = hasFocus && state._tag === 'Editable'
  return (
    <Box style={styles.field}>
      <Box
        pointerEvents='none'
        style={[styles.outline, {
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? color.primary : looksEnabled ? color.outline : color.disabledContainer,
        }]}
      />
      {/* A screen reader hears it from the field, after the text, as it hears Material's own field. */}
      <Text
        importantForAccessibility='no'
        style={[styles.label, {
          color: focused ? color.primary : looksEnabled ? color.onSurfaceVariant : color.disabledContent,
        }]}
      >
        {label}
      </Text>
      {leading === undefined ? null : (
        // Heard before the field, as an image.
        <Box accessible accessibilityRole='image' accessibilityLabel={leading.label} style={styles.leading}>
          {leading.icon(looksEnabled ? color.onSurfaceVariant : color.disabledContent)}
        </Box>
      )}
      <TextInput
        // The label as a screen reader's hint, which it reads after the text, and as the platform's, which it reads in
        // an empty field. The label drawn above shows it: the platform's hint is not drawn.
        accessibilityHint={label}
        placeholder={label}
        placeholderTextColor='transparent'
        value={value}
        editable={state._tag === 'Editable'}
        enterKeyHint={enterKeyHint}
        cursorColor={color.primary}
        style={[
          styles.input,
          leading === undefined ? null : styles.besideLeading,
          trailing === undefined ? null : styles.besideTrailing,
          { color: looksEnabled ? color.onSurface : color.disabledContent },
        ]}
        onChangeText={state._tag === 'Editable' ? state.onChangeText : undefined}
        onFocus={() => setHasFocus(true)}
        onBlur={() => setHasFocus(false)}
      />
      {trailing === undefined ? null : <Box style={styles.trailing}>{trailing}</Box>}
    </Box>
  )
}

/**
 * Material's outlined text field, on the surface: its label, the text it is given, an optional leading icon and an
 * optional trailing icon button. Focused, its outline is 2dp and it and the label are in primary. Read-only, it keeps
 * its look.
 */
export const outlinedTextField = (props: Props) => <OutlinedTextField {...props} />
