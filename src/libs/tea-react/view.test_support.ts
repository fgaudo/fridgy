import * as React from 'react'
import { type Context, isValidElement, type ReactElement, type ReactNode } from 'react'
import type { View } from './tea-react.ts'

// React reads the hooks of the component being drawn from this slot: a renderer fills it while it calls one.
const internals = (React as unknown as Readonly<{
  __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown }
}>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE

// A widget's hooks on its first draw, whose updates go nowhere: what it keeps changes no message it sends. A hook
// it does not list fails the test.
const firstDraw = {
  useState: (initial: unknown) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useRef: (initial: unknown) => ({ current: initial }),
  useContext: (context: Context<unknown>) => (context as unknown as { _currentValue: unknown })._currentValue,
}

type Component = (props: unknown) => ReactNode

// What `memo` makes: an object that holds the component it draws.
type Memo = Readonly<{ $$typeof: symbol; type: Component }>

const isMemo = (type: unknown): type is Memo =>
  typeof type === 'object' && type !== null && '$$typeof' in type && type.$$typeof === Symbol.for('react.memo')

/** What `component` draws for `props`, its hooks being `hooks`: those of a widget's first draw unless given. */
export const callComponent = (
  component: Component,
  props: unknown,
  hooks: Readonly<Record<string, unknown>> = firstDraw,
): ReactNode => {
  const previous = internals.H
  internals.H = hooks
  try {
    return component(props)
  } finally {
    internals.H = previous
  }
}

/**
 * Draws `view` for `viewModel` and calls every `on…` callback in the tree: a text input's `onChangeText` with
 * `inputValue`, `onContentSizeChange` with a size of nothing, the others with a fake event of a scroll to the top,
 * which is also a layout of nothing. Returns the messages the callbacks sent, the
 * writes into inputs included.
 * Function components are called as React would, a memoized view's too. The views use no hooks; a widget of
 * `src/material/` that keeps something is drawn as it is at first.
 */
export const messagesSentBy = <ViewModel, Message>(
  view: View<ViewModel, Message>,
  viewModel: ViewModel,
  inputValue = '',
): ReadonlyArray<Message> => {
  const sent: Array<Message> = []
  const event = {
    nativeEvent: {
      contentOffset: { x: 0, y: 0 },
      layout: { x: 0, y: 0, width: 0, height: 0 },
      text: inputValue,
    },
    preventDefault: () => {},
    stopPropagation: () => {},
  }
  const visit = (node: ReactNode): void => {
    if (Array.isArray(node)) {
      for (const child of node) visit(child)
      return
    }
    if (!isValidElement(node)) return
    const { type, props } = node as ReactElement<Record<string, unknown>>
    if (typeof type === 'function' || isMemo(type)) {
      visit(callComponent(isMemo(type) ? type.type : type as Component, props))
      return
    }
    for (const [name, value] of Object.entries(props)) {
      if (!name.startsWith('on') || typeof value !== 'function') continue
      if (name === 'onChangeText') value(inputValue)
      else if (name === 'onContentSizeChange') value(0, 0)
      else value(event)
    }
    visit(props['children'] as ReactNode)
  }
  visit(view(viewModel, (message) => {
    sent.push(message)
  }))
  return sent
}

// The props React compares a memoized component's by: the same names, each the same value.
const isShallowEqual = (a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((name) => Object.is(a[name], b[name]))

/**
 * The memoized views (`memoized`, `#libs/tea-react/tea-react.ts`) that React draws again as `view` goes from the
 * view model `before` to `after`, by their names in `named`, in the order drawn. `view` itself is drawn whole. The tree
 * is walked as React reconciles it: an element is the one drawn before when its type and its key, or else its
 * place, are the same down from the root. A memoized view is skipped, and all it draws, when it is that element and
 * its props are the same values; one that is drawn anew is drawn. Both are drawn with one dispatch, as the bridge
 * gives its own.
 */
export const viewsDrawnAgain = <ViewModel, Message>(
  view: View<ViewModel, Message>,
  before: ViewModel,
  after: ViewModel,
  named: Readonly<Record<string, (viewModel: never, dispatch: never) => ReactNode>>,
): ReadonlyArray<string> => {
  const names = new Map<unknown, string>()
  for (const [name, memoizedView] of Object.entries(named)) {
    const drawn = memoizedView(undefined as never, undefined as never)
    if (!isValidElement(drawn) || !isMemo(drawn.type)) throw new Error(`${name} is not a memoized view`)
    names.set(drawn.type, name)
  }
  // Each type has a number, so that a place is written as a string.
  const numbers = new Map<unknown, number>()
  const numberOf = (type: unknown) => {
    const number = numbers.get(type) ?? numbers.size
    numbers.set(type, number)
    return number
  }
  const walk = (
    root: ReactNode,
    previous: ReadonlyMap<string, Readonly<Record<string, unknown>>>,
  ) => {
    const memoized = new Map<string, Readonly<Record<string, unknown>>>()
    const drawn: Array<string> = []
    const visit = (node: ReactNode, place: string): void => {
      if (Array.isArray(node)) {
        node.forEach((child: ReactNode, index) => {
          const key = isValidElement(child) && child.key !== null ? `key ${child.key}` : `#${index}`
          visit(child, `${place}/${key}`)
        })
        return
      }
      if (!isValidElement(node)) return
      const { type, props } = node as ReactElement<Record<string, unknown>>
      const here = `${place}<${numberOf(type)}>`
      if (isMemo(type)) {
        memoized.set(here, props)
        const last = previous.get(here)
        if (last !== undefined && isShallowEqual(last, props)) return
        drawn.push(names.get(type) ?? 'a view not named')
        visit(callComponent(type.type, props), here)
        return
      }
      if (typeof type === 'function') {
        visit(callComponent(type as Component, props), here)
        return
      }
      visit(props['children'] as ReactNode, here)
    }
    visit(root, '')
    return { memoized, drawn }
  }
  // The view given is drawn whole, memoized or not.
  const dispatch = () => {}
  const drawnWhole = (viewModel: ViewModel) => {
    const drawn = view(viewModel, dispatch)
    return isValidElement<Record<string, unknown>>(drawn) && isMemo(drawn.type)
      ? callComponent(drawn.type.type, drawn.props)
      : drawn
  }
  const first = walk(drawnWhole(before), new Map())
  return walk(drawnWhole(after), first.memoized).drawn
}
