import * as Data from 'effect/Data'
import * as Opt from 'effect/Option'

/**
 * What a control does with a tap: it calls its handler, or takes none. One that takes none is drawn disabled
 * (`Off`), or as it is (`Held`), so that nothing changes while it takes nothing for a moment.
 */
export type Press = Data.TaggedEnum<{
  Takes: Readonly<{ onPress: () => void }>
  Held: object
  Off: object
}>

const Press = Data.taggedEnum<Press>()

export const takes = (onPress: () => void): Press => Press.Takes({ onPress })

export const held: Press = Press.Held()

export const off: Press = Press.Off()

/** A control that takes a tap when there is a handler, and is disabled otherwise. */
export const takesOrOff = (maybeOnPress: Opt.Option<() => void>): Press =>
  Opt.match(maybeOnPress, { onNone: () => off, onSome: takes })

/** What a `Touchable` is given of a press. */
export const touchableOf = (press: Press) => ({
  disabled: press._tag !== 'Takes',
  onPress: press._tag === 'Takes' ? press.onPress : undefined,
})
