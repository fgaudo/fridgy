import type * as Tea from '@fgaudo/effect-tea'
import type { View } from '@fgaudo/effect-tea/react'
import { createElement, memo } from 'react'

export type { View } from '@fgaudo/effect-tea/react'

/**
 * React's callbacks for the messages in the model. A message is read as the callback is made, so a view writes
 * `on(model.menu.open)` where the case of `model.menu` is narrowed, whatever the callback is called with. A
 * message that the model holds without its value is filled where the element gives it:
 * `(text) => dispatch({ ...model.nameTyped, value: text })`.
 */
export const handlers = <Message>(dispatch: Tea.Dispatch<Message>) => ({
  on: (message: Message) => () => dispatch(message),
})

export type Handlers<Message> = ReturnType<typeof handlers<Message>>

/**
 * `view`, drawn again only when its model or its dispatch is a new one: React keeps what it drew otherwise. For a
 * view a parent draws with a child's model, which the library keeps while the child keeps its state, and with the
 * dispatch of `Tea.forwardTo`, the same in every draw. It draws a component, which takes no ref.
 */
export const memoized = <Model, Message>(view: View<Model, Message>): View<Model, Message> => {
  const Drawn = memo((props: Readonly<{ model: Model; dispatch: Tea.Dispatch<Message> }>) =>
    view(props.model, props.dispatch)
  )
  return (model, dispatch) => createElement(Drawn, { model, dispatch })
}
