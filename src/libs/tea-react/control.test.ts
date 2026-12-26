import { describe, expect, test } from 'bun:test'
import * as Opt from 'effect/Option'
import * as Control from './control.ts'
import { handlers } from './tea-react.ts'

const all = [Control.takes('save'), Control.held, Control.off]

describe('a control', () => {
  test('takes while there is an action, and is off otherwise', () => {
    expect(Control.takesOrOff(Opt.some('save'))).toEqual(Control.takes('save'))
    expect(Control.takesOrOff(Opt.none())).toEqual(Control.off)
  })

  test('taking nothing for a moment, is held where it would take, and stays off where it is off', () => {
    expect(all.map(Control.holding)).toEqual([Control.held, Control.held, Control.off])
  })

  test('given to a view, sends its message when pressed, and is held or off as it was', () => {
    const sent: Array<string> = []
    const { press } = handlers<string>((message) => {
      sent.push(message)
    })
    const [taking, ...others] = all.map(press)
    expect(others).toEqual([Control.held, Control.off])
    expect(sent).toEqual([])
    if (taking?._tag === 'Takes') taking.action()
    expect(sent).toEqual(['save'])
  })
})
