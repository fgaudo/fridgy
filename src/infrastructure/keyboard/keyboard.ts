import * as Context from 'effect/Context'
import * as Effect from 'effect/Effect'
import * as Opt from 'effect/Option'

/**
 * The on-screen keyboard. Whether it is up is no program's to know: a page keeps clear of it by its frame
 * (`#material/keyboard-frame.tsx`).
 */
export class Keyboard extends Context.Service<
  Keyboard,
  {
    /** Puts the keyboard down, if it is up, and takes the focus from the field it typed in. */
    readonly dismiss: Effect.Effect<void>
  }
>()('d0aa9757a23a2bfb') {}

/** A program's command to put the keyboard down. It answers nothing. */
export const dismiss = Effect.fn('DismissKeyboard')(
  function*() {
    const keyboard = yield* Keyboard
    yield* keyboard.dismiss
    return Opt.none()
  },
  Effect.withLogSpan('DismissKeyboard'),
)
