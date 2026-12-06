import * as Channel from 'effect/Channel'
import * as Context from 'effect/Context'
import * as Effect from 'effect/Effect'
import * as Opt from 'effect/Option'
import type * as Source from '#libs/source/source.ts'

/**
 * How far the on-screen keyboard covers the window's bottom, in dp, the navigation bar it hides included: what a
 * page drawn edge to edge keeps clear of, since such a window is never resized. 0 while the keyboard is down. It is
 * where the keyboard is going, told as it starts to move: a page keeps clear of it until it has left. The
 * pages observe it directly: a keyboard has no shape for a page to give it.
 */
export class Keyboard extends Context.Service<
  Keyboard,
  {
    readonly insets: Source.Source<number, never>
    /** Puts the keyboard down, and takes the focus from the field it typed in. */
    readonly dismiss: Effect.Effect<void>
  }
>()('d0aa9757a23a2bfb') {}

/** A program's subscription to the keyboard: a message for each inset. */
export const insetsAs = <Message>(
  toMessage: (inset: number) => Message,
): Source.Source<Message, never, never, Keyboard> =>
  Channel.unwrap(Effect.map(Effect.service(Keyboard), ({ insets }) => Channel.map(insets, toMessage)))

/** A program's command to put the keyboard down. It answers nothing. */
export const dismiss = Effect.fn('DismissKeyboard')(
  function*() {
    const keyboard = yield* Keyboard
    yield* keyboard.dismiss
    return Opt.none()
  },
  Effect.withLogSpan('DismissKeyboard'),
)
