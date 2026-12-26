import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import * as Effect from 'effect/Effect'
import * as Exit from 'effect/Exit'
import * as Opt from 'effect/Option'
import { bound, type Platform } from './back-button.ts'

type Message = 'Take' | 'Give' | 'BackPressed'

type State = Readonly<{ isTaken: boolean; presses: number }>

type ViewModel = Readonly<{ back: Opt.Option<Message>; presses: number }>

// A program that takes the button while told to, and counts the presses it hears.
const program = Tea.program<{ state: State; viewModel: ViewModel; message: Message }>().make({
  init: { state: { isTaken: false, presses: 0 } },
  update: (message) => (state) =>
    message === 'Take'
      ? { state: { ...state, isTaken: true } }
      : message === 'Give'
      ? { state: { ...state, isTaken: false } }
      : state.isTaken
      ? { state: { ...state, presses: state.presses + 1 } }
      : Tea.defect('BackPressed while the button is not taken'),
  makeViewModel: (state) => ({ back: state.isTaken ? Opt.some('BackPressed') : Opt.none(), presses: state.presses }),
})

/** A platform that records what it is told, and presses the button on demand. */
const fakePlatform = () => {
  const calls: Array<'hold' | 'release'> = []
  let maybeListener: Opt.Option<() => boolean> = Opt.none()
  const platform: Platform = {
    hold: () => {
      calls.push('hold')
    },
    release: () => {
      calls.push('release')
    },
    listen: (isTaken) => {
      maybeListener = Opt.some(isTaken)
      return () => {
        maybeListener = Opt.none()
      }
    },
  }
  /** A press: whether the app took it, or none while nothing listens. */
  const press = () => Opt.map(maybeListener, (isTaken) => isTaken())
  return { calls, platform, press }
}

describe('bound', () => {
  test('holds the button while the view model gives a message, once, and releases it when the view model stops', () =>
    Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const { app } = Tea.start(program)
      const { calls, platform } = fakePlatform()
      yield* bound(app, platform)
      expect(calls).toEqual([])
      app.dispatch('Take')
      app.dispatch('Take')
      expect(calls).toEqual(['hold'])
      app.dispatch('Give')
      expect(calls).toEqual(['hold', 'release'])
    }))))

  test('holds the button at once when the view model gives a message as it is bound', () =>
    Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const { app } = Tea.start(program)
      app.dispatch('Take')
      const { calls, platform } = fakePlatform()
      yield* bound(app, platform)
      expect(calls).toEqual(['hold'])
    }))))

  test('a press sends the view model\'s message while it gives one, and is the platform\'s otherwise', () =>
    Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const { app } = Tea.start(program)
      const { platform, press } = fakePlatform()
      yield* bound(app, platform)
      expect(press()).toEqual(Opt.some(false))
      app.dispatch('Take')
      expect(press()).toEqual(Opt.some(true))
      expect(app.viewModel().presses).toBe(1)
      app.dispatch('Give')
      expect(press()).toEqual(Opt.some(false))
      expect(app.viewModel().presses).toBe(1)
    }))))

  test('the scope\'s end stops listening, releases the button held, and follows the view model no more', async () => {
    const { app } = Tea.start(program)
    const { calls, platform, press } = fakePlatform()
    await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      yield* bound(app, platform)
      app.dispatch('Take')
    })))
    expect(calls).toEqual(['hold', 'release'])
    expect(press()).toEqual(Opt.none())
    app.dispatch('Give')
    app.dispatch('Take')
    expect(calls).toEqual(['hold', 'release'])
  })

  test('a view model that throws as the button is bound is a defect, and leaves nothing bound', async () => {
    const { app } = Tea.start(
      Tea.program<{ state: State; viewModel: ViewModel; message: Message }>().make({
        init: { state: { isTaken: true, presses: 0 } },
        update: () => () => Tea.reject,
        makeViewModel: () => {
          throw new Error('makeViewModel')
        },
      }),
    )
    const { calls, platform, press } = fakePlatform()
    const exit = await Effect.runPromiseExit(Effect.scoped(bound(app, platform)))
    expect(Exit.hasDies(exit)).toBe(true)
    expect(calls).toEqual([])
    expect(press()).toEqual(Opt.none())
  })
})
