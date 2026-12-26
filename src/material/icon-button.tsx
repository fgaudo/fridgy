import { ActivityIndicator, StyleSheet } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import type { Control } from '#libs/tea-react/control.ts'
import { color, icon, pressed, shape } from '#styles'
import { touchableOf } from './touchable.ts'

/** The role an icon is drawn in. Its state layer is the ripple. */
type ContentRole = keyof typeof color & keyof typeof pressed

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: shape.full, alignItems: 'center', justifyContent: 'center' },
  // The circular indicator, around the icon.
  indicator: { position: 'absolute' },
  smallIcon: { fontSize: 20, lineHeight: 20 },
})

// Material's state layer is a 40dp circle, centered in the button's 48dp of touch.
const ripple = (role: ContentRole) => ({ color: pressed[role], borderless: true, radius: 20 }) as const

/** Material's standard icon button: an icon in `tint`, labelled for a screen reader, dimmed while it is `Off`. */
export const iconButton = (
  { icon: name, label, tint, press }: Readonly<
    { icon: string; label: string; tint: ContentRole; press: Control<() => void> }
  >,
) => (
  <Touchable
    accessibilityRole='button'
    accessibilityLabel={label}
    accessibilityState={{ disabled: press._tag !== 'Takes' }}
    androidRipple={ripple(tint)}
    style={styles.button}
    {...touchableOf(press)}
  >
    {icon(name, press._tag === 'Off' ? color.disabledContent : color[tint])}
  </Touchable>
)

/**
 * An icon button inside Material's circular indicator. The indicator spins while what the button stops goes on. The
 * icon is 20dp, inside the indicator's 40dp.
 */
export const busyIconButton = (
  { icon: name, label, tint, onPress }: Readonly<
    { icon: string; label: string; tint: ContentRole; onPress: () => void }
  >,
) => (
  <Touchable
    accessibilityRole='button'
    accessibilityLabel={label}
    androidRipple={ripple(tint)}
    style={styles.button}
    onPress={onPress}
  >
    <ActivityIndicator size={40} color={color.primary} style={styles.indicator} />
    {icon(name, color[tint], styles.smallIcon)}
  </Touchable>
)
