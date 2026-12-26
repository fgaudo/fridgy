// A control on the screen. A view model holds one with a message, a component one with a callback, which `handlers`
// (`tea-react.ts`) makes of it.
import type * as Data from 'effect/Data'
import * as Opt from 'effect/Option'

/** What a control does with a press: it takes it, or takes none. */
export type Control<A> = Data.TaggedEnum<{
  Takes: Readonly<{ action: A }>
  /** It takes nothing for a moment, and is drawn as if it took: nothing changes on the screen meanwhile. */
  Held: object
  /** What it does cannot be done now: it is drawn disabled. */
  Off: object
}>

export const takes = <A>(action: A): Control<A> => ({ _tag: 'Takes', action })

export const held: Control<never> = { _tag: 'Held' }

export const off: Control<never> = { _tag: 'Off' }

/** A control that takes while there is an action, and is off otherwise. */
export const takesOrOff = <A>(maybeAction: Opt.Option<A>): Control<A> =>
  Opt.match(maybeAction, { onNone: () => off, onSome: takes })

/** `control`, taking nothing for a moment: held where it would take, and off where it is off. */
export const holding = <A>(control: Control<A>): Control<never> => control._tag === 'Off' ? off : held

export const map = <A, B>(control: Control<A>, f: (action: A) => B): Control<B> =>
  control._tag === 'Takes' ? takes(f(control.action)) : control
