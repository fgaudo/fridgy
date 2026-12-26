import type { Control } from '#libs/tea-react/control.ts'

/** What a `Touchable` is given of a control. */
export const touchableOf = (press: Control<() => void>) => ({
  disabled: press._tag !== 'Takes',
  onPress: press._tag === 'Takes' ? press.action : undefined,
})
