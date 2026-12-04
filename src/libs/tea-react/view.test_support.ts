import * as React from 'react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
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
}

const callComponent = (component: (props: unknown) => ReactNode, props: unknown): ReactNode => {
  const previous = internals.H
  internals.H = firstDraw
  try {
    return component(props)
  } finally {
    internals.H = previous
  }
}

/**
 * Draws `view` for `model` and calls every `on…` callback in the tree: a text input's `onChangeText` with
 * `inputValue`, `onContentSizeChange` with a size of nothing, the others with a fake event of a scroll to the top,
 * which is also a layout of nothing. Returns the messages the callbacks sent, the writes into inputs included.
 * Function components are called as React would. The views use no hooks; a widget of `src/material/` that keeps
 * something is drawn as it is at first.
 */
export const messagesSentBy = <Model, Message>(
  view: View<Model, Message>,
  model: Model,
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
    if (typeof type === 'function') {
      visit(callComponent(type as (props: unknown) => ReactNode, props))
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
  visit(view(model, (message) => {
    sent.push(message)
  }))
  return sent
}
