import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { applyAll, dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import * as Licenses from '#infrastructure/licenses/licenses.ts'
import { messagesSentBy } from '#libs/tea-react/view.test_support.ts'
import { assertProperty, outcomesOf } from '#libs/testing/update.test_support.ts'
import { license, licenses, state } from './program.test_arbitrary.ts'
import { type Command, type Event, type Message, program, type State, type ViewModel } from './program.ts'
import { view } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const Ev = Data.taggedEnum<Event>()
const Cmd = Data.taggedEnum<Command>()

const { outcome, step } = outcomesOf(program.update)

const { makeViewModel } = program

/** The messages that `viewModel` holds, in the order the view draws them. */
const messagesOf = (viewModel: ViewModel): ReadonlyArray<Message> => [
  viewModel.back,
  viewModel.links.license,
  viewModel.links.source,
  viewModel.links.openFoodFacts,
  viewModel.links.openDatabaseLicense,
  viewModel.links.privacyPolicy,
  viewModel.links.issues,
  ...(viewModel.licenses._tag === 'Loaded'
    ? viewModel.licenses.cards.flatMap((card) => Opt.toArray(Opt.map(card.maybeRepository, ({ open }) => open)))
    : []),
]

/** A message that may arrive in `before`: a load's answer only while it loads. */
const arriving = (before: State): fc.Arbitrary<Message> =>
  fc.oneof(
    fc.constant(Msg.Closed()),
    fc.webUrl().map((url) => Msg.LinkPressed({ url })),
    ...(before.licenses._tag === 'Loading' ? [licenses.map((items) => Msg.LicensesLoaded({ licenses: items }))] : []),
  )

const arrival = state.chain((before) => arriving(before).map((message) => [before, message] as const))

const loadingLicenses = state.map((s): State => ({ ...s, licenses: { _tag: 'Loading' } }))

const loadedLicenses = state.filter((s) => s.licenses._tag === 'Loaded')

describe('About update', () => {
  test('accepts every message that may arrive, and is deterministic', () => {
    assertProperty(
      [arrival],
      ([before, msg]) => !outcome(msg, before).rejected && Equal.equals(outcome(msg, before), outcome(msg, before)),
    )
  })

  // Going back asks the parent to leave on every tap: the parent removes the page on the first one, so a second
  // tap from the same frame goes to a visit that is over, and the library drops it. A link opens on every press.
  test('the view model holds what update accepts, all of it, and acts once when sent twice', () => {
    fc.assert(fc.property(state, (before) => {
      expect(dispatchViolations(program.update, {
        state: before,
        held: messagesOf(makeViewModel(before)),
        candidates: [Msg.Closed()],
        repeatable: (msg) => msg._tag === 'Closed' || msg._tag === 'LinkPressed',
      })).toEqual([])
    }))
  })

  test('the view sends what its view model holds', () => {
    assertProperty([state], (before) => {
      const viewModel = makeViewModel(before)
      return Equal.equals(messagesSentBy<ViewModel, Message>(view, viewModel), messagesOf(viewModel))
    })
  })

  test('LicensesLoaded stores the licenses while they load, and touches nothing else', () => {
    assertProperty([loadingLicenses, licenses], (before, items) => {
      const { after, commands } = step(Msg.LicensesLoaded({ licenses: items }), before)
      return Equal.equals(after, { ...before, licenses: { _tag: 'Loaded', items } }) && commands.length === 0
    })
  })

  // The load is listened to only until it answers.
  test('LicensesLoaded once the licenses are loaded is a defect', () => {
    fc.assert(fc.property(loadedLicenses, licenses, (before, items) => {
      expect(() => program.update(Msg.LicensesLoaded({ licenses: items }))(before)).toThrow(Tea.InvariantDefect)
    }))
  })

  test('Closed asks the parent to leave the page, and changes nothing', () => {
    assertProperty([state], (before) => {
      const { after, events } = step(Msg.Closed(), before)
      return Equal.equals(after, before) && Equal.equals(events, [Ev.LeaveRequested()])
    })
  })

  test('the back button, which the root tells, asks the parent to leave the page, and changes nothing', () => {
    assertProperty([state], (before) => {
      const { state: after, commands, events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      return after === before && Equal.equals(events, [Ev.LeaveRequested()]) && commands.length === 0
    })
  })

  // Android's back gesture previews leaving the page while the output says a press leaves it.
  test('the back button asks to leave the page exactly while the output says that it leaves', () => {
    assertProperty([state], (before) => {
      const { events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      return program.output(before).backLeaves === Equal.equals(events, [Ev.LeaveRequested()])
    })
  })

  test('LinkPressed opens its URL, and changes nothing', () => {
    assertProperty([state, fc.webUrl()], (before, url) => {
      const { after, commands, events } = step(Msg.LinkPressed({ url }), before)
      return after === before && Equal.equals(commands, [Cmd.OpenLink({ url })]) && events.length === 0
    })
  })

  describe('the view model', () => {
    const blank = fc.string({ unit: fc.constantFrom(' ', '\t', '\n'), maxLength: 3 })
    const visible = (text: string) => text.trim().length > 0
    /** The card of one loaded license. */
    const cardOf = (l: Licenses.License) => {
      const { licenses } = makeViewModel({ licenses: { _tag: 'Loaded', items: [l] } })
      return licenses._tag === 'Loaded' && licenses.cards[0] !== undefined
        ? licenses.cards[0]
        : Tea.defect('one license makes one card')
    }

    test('shows the licenses once they are loaded, and nothing before', () => {
      assertProperty([state], (s) => {
        const viewModel = makeViewModel(s)
        return viewModel.licenses._tag === s.licenses._tag
          && (viewModel.licenses._tag !== 'Loaded' || s.licenses._tag !== 'Loaded'
            || viewModel.licenses.cards.length === s.licenses.items.length)
      })
    })

    test('is data: two equal states built apart make equal view models', () => {
      fc.assert(
        fc.property(fc.clone(state, 2), ([one, other]) => {
          expect(one).not.toBe(other)
          expect(Equal.equals(makeViewModel(one), makeViewModel(other))).toBe(true)
        }),
        { numRuns: 20 },
      )
    })

    test('a card is titled by the package name when the license has no visible name', () => {
      assertProperty([license, fc.oneof(blank, fc.string())], (l, name) => {
        const card = cardOf({ ...l, name: Opt.some(name) })
        return card.title === (visible(name) ? name : l.packageName) && card.key === l.packageName
      })
    })

    test('a card shows only the visible fields, the publisher or else the email, and opens its repository', () => {
      assertProperty([license], (l) => {
        const card = cardOf(l)
        const shown = (field: Opt.Option<string>) => Opt.filter(field, visible)
        const expectedLines = [shown(l.copyright), Opt.orElse(shown(l.publisher), () => shown(l.email))].flatMap(
          Opt.toArray,
        )
        return Equal.equals(card.maybeLicenses, shown(l.licenses))
          && Equal.equals(card.maybeDescription, shown(l.description))
          && Equal.equals(
            card.maybeRepository,
            Opt.map(shown(l.repository), (url) => ({ url, open: Msg.LinkPressed({ url }) })),
          )
          && Equal.equals(card.lines, expectedLines)
      })
    })
  })
})

test('the page listens to the load of the licenses exactly while they load', () => {
  assertProperty(
    [state],
    (s) => Equal.equals(program.subscriptions(s), s.licenses._tag === 'Loading' ? ['licenses'] : []),
  )
})

test('the load of the licenses ends with every license, and sends nothing before', async () => {
  const load = program.listen('licenses')
  const [sent, done, all] = await Effect.runPromise(
    Effect.all([Channel.runCollect(load), Channel.runDrain(load), Licenses.all]),
  )
  expect(all.length).toBeGreaterThan(0)
  expect(sent).toEqual([])
  expect(Equal.equals(done, Msg.LicensesLoaded({ licenses: all }))).toBe(true)
})

test('arbitraries cover every variant of the state', () => {
  const tags = new Set(
    fc.sample(state, 300).map((s) => `licenses:${s.licenses._tag}`),
  )
  expect([...tags].sort()).toEqual(['licenses:Loaded', 'licenses:Loading'])
})
