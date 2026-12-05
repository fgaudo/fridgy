import type * as Data from 'effect/Data'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import {
  View as Box,
  codegenNativeCommands,
  StyleSheet,
  Text,
  TextInput,
  type TextInputChangeEvent,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native'
import { color, shape, type } from '#styles'

// The command React Native's own controlled field sends. A start and an end of -1 leave the selection as it is.
const commands = codegenNativeCommands<
  Readonly<{
    setTextAndSelection: (
      input: TextInputInstance,
      mostRecentEventCount: number,
      text: string,
      start: number,
      end: number,
    ) => void
  }>
>({ supportedCommands: ['setTextAndSelection'] })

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
  input: { ...type.bodyLarge, paddingTop: 9, paddingBottom: 16, paddingHorizontal: 16 },
  // The icon 12dp from the edge, the text 16dp from the icon, as Material's spec has them.
  besideTrailing: { paddingRight: 52 },
  trailing: { position: 'absolute', right: 0 },
})

/** What a field does with what is typed: it takes it, it shows its text as it is, or it is disabled. */
export type FieldState = Data.TaggedEnum<{
  Editable: Readonly<{ onChangeText: (text: string) => void }>
  ReadOnly: object
  Disabled: object
}>

type Props = Readonly<{
  label: string
  value: string
  state: FieldState
  enterKeyHint: TextInputProps['enterKeyHint']
  trailing?: ReactNode
}>

// It keeps its focus as the platform's field does: the focus is no state of the app (the `views` skill, "What is
// drawn once"). It keeps its text too, and is told `value` only when it differs from what was typed (the `views`
// skill, "Screen readers").
const OutlinedTextField = ({ label, value, state, enterKeyHint, trailing }: Props) => {
  const [hasFocus, setHasFocus] = useState(false)
  // Never changed: a new `defaultValue` replaces the whole text, as a new `value` does.
  const [initialText] = useState(value)
  const input = useRef<TextInputInstance>(null)
  const typed = useRef(value)
  // The platform's count of the changes typed: a text sent with an older count arrives late, and is dropped.
  const eventCount = useRef(0)
  useLayoutEffect(() => {
    if (value === typed.current || input.current === null) return
    commands.setTextAndSelection(input.current, eventCount.current, value, -1, -1)
    typed.current = value
  }, [value])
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
      <TextInput
        // The label as a screen reader's hint, which it reads after the text, and as the platform's, which it reads in
        // an empty field. The label drawn above shows it: the platform's hint is not drawn.
        accessibilityHint={label}
        placeholder={label}
        placeholderTextColor='transparent'
        ref={input}
        defaultValue={initialText}
        editable={state._tag === 'Editable'}
        enterKeyHint={enterKeyHint}
        cursorColor={color.primary}
        style={[
          styles.input,
          trailing === undefined ? null : styles.besideTrailing,
          { color: looksEnabled ? color.onSurface : color.disabledContent },
        ]}
        onChange={(event: TextInputChangeEvent) => {
          typed.current = event.nativeEvent.text
          eventCount.current = event.nativeEvent.eventCount
        }}
        onChangeText={state._tag === 'Editable' ? state.onChangeText : undefined}
        onFocus={() => setHasFocus(true)}
        onBlur={() => setHasFocus(false)}
      />
      {trailing === undefined ? null : <Box style={styles.trailing}>{trailing}</Box>}
    </Box>
  )
}

/**
 * Material's outlined text field, on the surface: its label, the text it is given, and an optional trailing icon
 * button. Focused, its outline is 2dp and it and the label are in primary. Read-only, it keeps its look.
 */
export const outlinedTextField = (props: Props) => <OutlinedTextField {...props} />
