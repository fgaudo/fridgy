import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { createElement, Fragment } from 'react'
import { memoized, type View } from './tea-react.ts'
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
