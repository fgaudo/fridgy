import { type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import Animated, { FadeInUp, Keyframe } from 'react-native-reanimated'
import { color, duration, easing, elevation, pressed, shape, type } from '#styles'

const styles = StyleSheet.create({
  snackbar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 16,
    borderRadius: shape.extraSmall,
    backgroundColor: color.inverseSurface,
    elevation: elevation.level3,
  },
  withAction: { paddingRight: 8 },
  text: { ...type.bodyMedium, flex: 1, paddingVertical: 14, color: color.inverseOnSurface },
  action: { height: 40, paddingHorizontal: 12, justifyContent: 'center', borderRadius: shape.full },
  actionText: { ...type.labelLarge, color: color.inversePrimary },
})

const entering = () =>
  FadeInUp.withInitialValues({ opacity: 0, translateY: 8 })
    .duration(duration.short3)
    .easing(easing.standardDecelerate)

// It rises by 8dp in fading in, and sinks by as much in fading out. One that comes after another waits for that one
// to leave.
const motion = {
  entering: { Alone: entering(), AfterAnother: entering().delay(duration.short2) },
  exiting: new Keyframe({
    0: { opacity: 1, transform: [{ translateY: 0 }] },
    100: { opacity: 0, transform: [{ translateY: 8 }], easing: easing.standardAccelerate },
  }).duration(duration.short2),
} as const

/** Whether a snackbar is the first shown, or comes after another, which it waits for to leave. */
type Entrance = keyof typeof motion.entering

export type Snackbar = Readonly<{
  id: number
  text: string
  entrance: Entrance
  action?: Readonly<{ label: string; onPress: () => void }> | undefined
  style?: StyleProp<ViewStyle>
}>

/**
 * Material's snackbar: its text, and an optional action. Drawn anew for each `id`, with its motion. Where it stands is
 * the page's (`style`); one that leaves stays where it stood. The page's frame that holds it is the live region: a
 * screen reader announces a view added to one, and not one that is a live region itself.
 */
export const snackbar = ({ id, text, entrance, action, style }: Snackbar) => (
  <Animated.View
    key={`snackbar-${id}`}
    entering={motion.entering[entrance]}
    exiting={motion.exiting}
    style={[styles.snackbar, action === undefined ? undefined : styles.withAction, style]}
  >
    <Text style={styles.text}>{text}</Text>
    {action === undefined ? null : (
      <Touchable
        accessibilityRole='button'
        androidRipple={{ color: pressed.inversePrimary }}
        // 40dp tall, as Material's text button; its touch target is 48dp, the snackbar's height.
        hitSlop={{ top: 4, bottom: 4 }}
        style={styles.action}
        onPress={action.onPress}
      >
        <Text style={styles.actionText}>{action.label}</Text>
      </Touchable>
    )}
  </Animated.View>
)
