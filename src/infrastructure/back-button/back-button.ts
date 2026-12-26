// The platform's back button (Android's), bound to a program started. A press is the program's while its view model
// says so, and otherwise the platform's, which leaves the app. The binding follows the view model in the call that
// makes each state, so the button is held and released at once, and a press always reads the current state.
import type * as Tea from '@fgaudo/effect-tea'
import * as Effect from 'effect/Effect'
import * as Opt from 'effect/Option'

/** The button as the platform gives it. */
export type Platform = Readonly<{
  /** The app takes the button: from Android 16, its press and its gesture are the app's, and Android previews nothing. */
  hold: () => void
  /** The platform takes the button back: from Android 16, a gesture previews the way out of the app. */
  release: () => void
  /** Hands each press to `isTaken`, which answers at once whether the press is the app's. Returns what stops it. */
  listen: (isTaken: () => boolean) => () => void
}>

/** A program whose view model gives the message a press sends, while a press is the program's. */
export type Bindable<Message> = Tea.App<Readonly<{ back: Opt.Option<Message> }>, Message>

/**
 * Binds the button to `app` for the scope: held while the view model gives a message, which each press sends. The
 * scope's end releases it, as a run that ends draws nothing more. A view model that throws is a defect: the run holds
 * it already.
 */
export const bound = <Message>(app: Bindable<Message>, platform: Platform) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      let maybeBack: Opt.Option<Message> = Opt.none()
      const follow = () => {
        const next = app.viewModel().back
        if (Opt.isSome(next) && Opt.isNone(maybeBack)) platform.hold()
        if (Opt.isNone(next) && Opt.isSome(maybeBack)) platform.release()
        maybeBack = next
      }
      // Read first: a view model that throws then leaves nothing bound.
      follow()
      const unsubscribe = app.subscribe(follow)
      const stop = platform.listen(() =>
        Opt.match(maybeBack, {
          onNone: () => false,
          onSome: (message) => {
            app.dispatch(message)
            return true
          },
        })
      )
      return () => {
        stop()
        unsubscribe()
        if (Opt.isSome(maybeBack)) platform.release()
      }
    }),
    (unbind) => Effect.sync(unbind),
  )
