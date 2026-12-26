import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { createElement, Fragment } from 'react'
import { memoized, type View } from './tea-react.ts'
import { messagesSentBy, viewsDrawnAgain } from './view.test_support.ts'

type Part = Readonly<{ text: string; tap: string }>

type ViewModel = Readonly<{ left: Part; right: Part }>

type Message = Readonly<{ _tag: 'Left'; message: string }> | Readonly<{ _tag: 'Right'; message: string }>

const part = memoized<Part, string>((viewModel, dispatch) =>
  createElement('Text', { onPress: () => dispatch(viewModel.tap) }, viewModel.text)
)

/** Two parts, each with the dispatch of its own that `Tea.forwardTo` makes. */
const view: View<ViewModel, Message> = (viewModel, dispatch) =>
  createElement(
    Fragment,
    null,
    part(viewModel.left, Tea.forwardTo(dispatch, 'Left')),
    part(viewModel.right, Tea.forwardTo(dispatch, 'Right')),
  )

const first: ViewModel = { left: { text: 'left', tap: 'left tapped' }, right: { text: 'right', tap: 'right tapped' } }

describe('memoized', () => {
  test('draws again only the parts whose view model is a new one', () => {
    const named = { part }
    expect(viewsDrawnAgain(view, first, first, named)).toEqual([])
    expect(viewsDrawnAgain(view, first, { ...first }, named)).toEqual([])
    expect(viewsDrawnAgain(view, first, { ...first, right: { ...first.right } }, named)).toEqual(['part'])
    expect(viewsDrawnAgain(view, first, { left: { ...first.left }, right: { ...first.right } }, named))
      .toEqual(['part', 'part'])
  })

  test('draws a part again at every draw when its dispatch is a new function', () => {
    const wrapped: View<ViewModel, Message> = (viewModel, dispatch) =>
      createElement('View', null, part(viewModel.left, (message) => dispatch({ _tag: 'Left', message })))
    expect(viewsDrawnAgain(wrapped, first, first, { part })).toEqual(['part'])
  })

  test('draws a part again in another place', () => {
    const moved: View<ViewModel, Message> = (viewModel, dispatch) =>
      createElement(
        'View',
        null,
        viewModel === first
          ? part(viewModel.left, Tea.forwardTo(dispatch, 'Left'))
          : createElement('View', null, part(viewModel.left, Tea.forwardTo(dispatch, 'Left'))),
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
