import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { createElement, Fragment } from 'react'
import { memoized, memoizedValue, type View } from './tea-react.ts'
import { messagesSentBy, viewsDrawnAgain } from './view.test_support.ts'

type Part = Readonly<{ text: string; tap: string }>

type Model = Readonly<{ left: Part; right: Part }>

type Message = Readonly<{ _tag: 'Left'; message: string }> | Readonly<{ _tag: 'Right'; message: string }>

const part = memoized<Part, string>((model, dispatch) =>
  createElement('Text', { onPress: () => dispatch(model.tap) }, model.text)
)

/** Two parts, each with the dispatch of its own that `Tea.forwardTo` makes. */
const view: View<Model, Message> = (model, dispatch) =>
  createElement(
    Fragment,
    null,
    part(model.left, Tea.forwardTo(dispatch, 'Left')),
    part(model.right, Tea.forwardTo(dispatch, 'Right')),
  )

const first: Model = { left: { text: 'left', tap: 'left tapped' }, right: { text: 'right', tap: 'right tapped' } }

describe('memoized', () => {
  test('draws again only the parts whose model is a new one', () => {
    const named = { part }
    expect(viewsDrawnAgain(view, first, first, named)).toEqual([])
    expect(viewsDrawnAgain(view, first, { ...first }, named)).toEqual([])
    expect(viewsDrawnAgain(view, first, { ...first, right: { ...first.right } }, named)).toEqual(['part'])
    expect(viewsDrawnAgain(view, first, { left: { ...first.left }, right: { ...first.right } }, named))
      .toEqual(['part', 'part'])
  })

  test('draws a part again at every draw when its dispatch is a new function', () => {
    const wrapped: View<Model, Message> = (model, dispatch) =>
      createElement('View', null, part(model.left, (message) => dispatch({ _tag: 'Left', message })))
    expect(viewsDrawnAgain(wrapped, first, first, { part })).toEqual(['part'])
  })

  test('draws a part again in another place', () => {
    const moved: View<Model, Message> = (model, dispatch) =>
      createElement(
        'View',
        null,
        model === first
          ? part(model.left, Tea.forwardTo(dispatch, 'Left'))
          : createElement('View', null, part(model.left, Tea.forwardTo(dispatch, 'Left'))),
      )
    expect(viewsDrawnAgain(moved, first, { ...first }, { part })).toEqual(['part'])
  })

  test('sends what the parts send, each through its dispatch', () => {
    expect(messagesSentBy(view, first)).toEqual([
      { _tag: 'Left', message: 'left tapped' },
      { _tag: 'Right', message: 'right tapped' },
    ])
  })
})

describe('memoizedValue', () => {
  const made: Array<Part> = []
  const tapOf = memoizedValue<Part, string, Readonly<{ tap: () => void }>>((model, dispatch) => {
    made.push(model)
    return { tap: () => dispatch(model.tap) }
  })
  const dispatch = (_message: string) => {}

  test('is the very same value for the same model and dispatch, made once', () => {
    made.length = 0
    expect(tapOf(first.left, dispatch)).toBe(tapOf(first.left, dispatch))
    expect(made).toEqual([first.left])
  })

  test('is made again for a new model, even an equal one', () => {
    const copy = { ...first.left }
    expect(tapOf(copy, dispatch)).not.toBe(tapOf(first.left, dispatch))
  })

  test('is made again for a new dispatch, and sends through it', () => {
    const sent: Array<string> = []
    const before = tapOf(first.right, dispatch)
    const after = tapOf(first.right, (message) => sent.push(message))
    expect(after).not.toBe(before)
    after.tap()
    expect(sent).toEqual(['right tapped'])
  })
})
