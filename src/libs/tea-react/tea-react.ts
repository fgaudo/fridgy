import type * as Tea from '@fgaudo/effect-tea'
import type { View } from '@fgaudo/effect-tea/react'
import { createElement, memo } from 'react'
import * as Control from './control.ts'

export type { View } from '@fgaudo/effect-tea/react'

/**
 * React's callbacks for the messages in the view model. A message is read as the callback is made, so a view writes
 * `on(viewModel.menu.open)` where the case of `viewModel.menu` is narrowed, whatever the callback is called with. A
 * message that the view model holds without its value is filled where the element gives it:
 * `(text) => dispatch({ ...field.typed, value: text })`. `press` turns a control of the view model into the one a
 * component of `src/material/` takes.
 */
export const handlers = <Message>(dispatch: Tea.Dispatch<Message>) => ({
  on: (message: Message) => () => dispatch(message),
  press: (control: Control.Control<Message>): Control.Control<() => void> =>
    Control.map(control, (message) => () => dispatch(message)),
})

export type Handlers<Message> = ReturnType<typeof handlers<Message>>

/**
 * `view`, drawn again only when its view model or its dispatch is a new one: React keeps what it drew otherwise. For a
 * view a parent draws with a child's view model, which the library keeps while the child keeps its state, and with the
 * dispatch of `Tea.forwardTo`, the same in every draw. It draws a component, which takes no ref.
 */
export const memoized = <ViewModel, Message>(view: View<ViewModel, Message>): View<ViewModel, Message> => {
  const Drawn = memo((props: Readonly<{ viewModel: ViewModel; dispatch: Tea.Dispatch<Message> }>) =>
    view(props.viewModel, props.dispatch)
  )
  return (viewModel, dispatch) => createElement(Drawn, { viewModel, dispatch })
}
