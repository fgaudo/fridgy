import { Fragment, type ReactNode } from 'react'
import {
  ActivityIndicator,
  View as Box,
  type ColorValue,
  type StyleProp,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import type { Control } from '#libs/tea-react/control.ts'
import { color, icon as drawIcon, pressed, shape, type } from '#styles'
import { touchableOf } from './touchable.ts'

// Material's medium button, at a scale. At 1 it is 56dp tall at least: a large font grows it. Its miniature is the
// button scaled whole.
const shapeAt = (scale: number) =>
  ({
    minHeight: 56 * scale,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8 * scale,
    paddingHorizontal: 24 * scale,
    borderRadius: shape.full,
  }) as const

const labelAt = (scale: number) =>
  ({
    fontSize: type.labelLarge.fontSize * scale,
    lineHeight: type.labelLarge.lineHeight * scale,
    letterSpacing: type.labelLarge.letterSpacing * scale,
    fontWeight: type.labelLarge.fontWeight,
  }) as const

const DOCK_PADDING = 12

/** How far the dock's buttons reach above its bottom. What a page draws over the dock stands above that. */
export const dockedButtonsTop = DOCK_PADDING + 56

const styles = StyleSheet.create({
  button: shapeAt(1),
  label: labelAt(1),
  // On the panel's color, 12dp over and under the buttons, as Material's bottom app bar. The 12dp above are the
  // dock's: the keypad scrolls away under the keyboard.
  dock: { paddingHorizontal: 16, paddingVertical: DOCK_PADDING, backgroundColor: color.surfaceContainer },
  docked: { width: '100%', maxWidth: 480, alignSelf: 'center', flexDirection: 'row', gap: 16 },
})

/**
 * The buttons of the app: Material's filled one, the tertiary's tonal one, and the outlined one, whose content is
 * `onSurfaceVariant` so that it reads apart from the keys above it.
 */
type Variant = 'Filled' | 'Tertiary' | 'Outlined'

const looks = {
  Filled: { container: color.primary, content: 'onPrimary' },
  Tertiary: { container: color.tertiaryContainer, content: 'onTertiaryContainer' },
  Outlined: { container: undefined, content: 'onSurfaceVariant' },
} as const

/** The container of a variant, or its outline, in `disabled` when given. */
const edgeOf = (variant: Variant, disabled: ColorValue | undefined, scale: number): ViewStyle =>
  variant === 'Outlined'
    ? { borderWidth: scale, borderColor: disabled ?? color.outlineVariant }
    : { backgroundColor: disabled ?? looks[variant].container }

/**
 * A medium button: its label, after an optional icon. While `busyLabel` is given, Material's circular indicator takes
 * the label's place, and carries that label. Where it stands in its row or column is the page's (`style`).
 */
export const button = (
  { variant, label, accessibilityLabel, icon, press, busyLabel, style }: Readonly<{
    variant: Variant
    label: string
    accessibilityLabel?: string
    icon?: string
    press: Control<() => void>
    busyLabel?: string
    style?: StyleProp<ViewStyle>
  }>,
) => {
  const look = looks[variant]
  const isOff = press._tag === 'Off'
  const content = isOff ? color.disabledContent : color[look.content]
  const edge = edgeOf(variant, isOff ? color.disabledContainer : undefined, 1)
  return (
    <Touchable
      accessibilityRole='button'
      // Never left out: Fabric keeps the "busy" it adds to a label once there is none.
      accessibilityLabel={busyLabel ?? accessibilityLabel ?? label}
      accessibilityState={{ disabled: press._tag !== 'Takes', busy: busyLabel !== undefined }}
      androidRipple={{ color: pressed[look.content] }}
      style={[styles.button, edge, style]}
      {...touchableOf(press)}
    >
      {busyLabel === undefined
        ? [
          icon === undefined ? null : <Fragment key='icon'>{drawIcon(icon, content)}</Fragment>,
          <Text key='label' style={[styles.label, { color: content }]}>{label}</Text>,
        ]
        : <ActivityIndicator accessibilityLabel={busyLabel} color={content} />}
    </Touchable>
  )
}

/**
 * A picture of a button, scaled whole to a line of text `height` dp tall, as the text that points at the button draws
 * it: its text keeps its size whatever the font, as an icon. Decoration: the line's text says what it is.
 */
export const buttonMiniature = (
  { variant, label, icon, height }: Readonly<{ variant: Variant; label: string; icon?: string; height: number }>,
) => {
  const scale = height / 56
  const content = color[looks[variant].content]
  return (
    <Box importantForAccessibility='no-hide-descendants' style={[shapeAt(scale), edgeOf(variant, undefined, scale)]}>
      {icon === undefined ? null : drawIcon(icon, content, { fontSize: 24 * scale, lineHeight: 24 * scale })}
      <Text allowFontScaling={false} style={[labelAt(scale), { color: content }]}>{label}</Text>
    </Box>
  )
}

/** The buttons docked under a page's keypad, in a row at most 480dp wide. */
export const dock = (buttons: ReactNode) => (
  <Box style={styles.dock}>
    <Box style={styles.docked}>{buttons}</Box>
  </Box>
)
