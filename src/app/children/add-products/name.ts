// The name of `AddProducts`: typed, or the lookup's while a scanned barcode is looked up on Open Food Facts (the phase
// `LookingUp`) and once its answer has come, with the category the lookup gives. The name and the lookup replace each
// other, so they are one concern.
import * as Tea from '@fgaudo/effect-tea'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as Effect from 'effect/Effect'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { Category } from '#domain/category.ts'
import { type FoundProduct, ProductLookup } from '#infrastructure/product-lookup/product-lookup.ts'
import * as Control from '#libs/tea-react/control.ts'
import type { Command, Event, State, Tell, Transition } from './program.ts'

/**
 * Open Food Facts' answer for the barcode last scanned. While it is not `Idle`, the name is the lookup's: the
 * product's name, or none. Typing, clearing or scanning makes it `Idle` again.
 */
export type Lookup = Data.TaggedEnum<{
  /** Nothing scanned, the name changed since, or the lookup still going on (the phase `LookingUp`). */
  Idle: object
  /** `url` is the product's page, for the attribution. */
  Found: Readonly<{ url: string }>
  /** `barcode` is told, so that a misread code shows. */
  NotFound: Readonly<{ barcode: string }>
  Failed: object
}>

/** What the lookup answered: the product's name as the page proposes it, never empty, its category and its page. */
export type LookupOutcome = Data.TaggedEnum<{
  Found: Readonly<{ name: string; maybeCategory: Opt.Option<Category>; url: string }>
  NotFound: object
  Failed: object
}>

export type Message = Data.TaggedEnum<{
  // From the view.
  /** The name field's text, as the field gives it. */
  NameTyped: { value: string }
  /** The name field's clear button: empties the name. */
  NameCleared: object
  /** The field's cancel, while a scanned barcode is looked up: the name stays empty. */
  LookupCancelled: object
  /** The attribution's link, which opens `url` on every press. */
  LinkPressed: { url: string }
  // From subscriptions.
  LookedUp: { barcode: string; outcome: LookupOutcome }
}>

const Message = Data.taggedEnum<Message>()

const Command = Data.taggedEnum<Command>()

/** The lookup of a barcode, keyed by it: a cancel, or the page left, interrupts it. */
type LookupKey = Data.TaggedEnum<{ Lookup: { barcode: string } }>

const LookupKey = Data.taggedEnum<LookupKey>()

export type Key = LookupKey

/** The line under the name field: how a name comes, what the lookup found, or that the name can only be typed. */
export type Supporting = Data.TaggedEnum<{
  Nothing: object
  /** No name yet, and the device can scan: the scan button, far from the field, fills it. */
  TypeOrScan: object
  CameraUnavailable: object
  LookingUp: Readonly<{ barcode: string }>
  /** The name comes from Open Food Facts: `open` opens the product's page there. */
  FromOpenFoodFacts: Readonly<{ open: Message }>
  NotOnOpenFoodFacts: Readonly<{ barcode: string }>
  LookupFailed: object
}>

/** What the name's field takes. `maybeClear` is its clear button, drawn while there is a name. */
export type Field = Data.TaggedEnum<{
  /** `typed` is what the field gives, filled by the view. */
  Editable: Readonly<{ typed: Readonly<{ _tag: 'NameTyped' }>; maybeClear: Opt.Option<Control.Control<Message>> }>
  /** The barcode is looked up: the field waits for its name, and only the cancel takes. */
  LookingUp: Readonly<{ cancel: Message }>
  /** The page takes nothing for a moment: the field keeps its look, and the keyboard closes. */
  ReadOnly: Readonly<{ maybeClear: Opt.Option<Control.Control<Message>> }>
}>

const hasName = (state: State) => state.name !== ''

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Whether `name` says `brand` as words of its own, whatever their case: `Mars` is not said by `Marshmallow`.
const says = (name: string, brand: string) =>
  new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])${escaped(brand)}(?![\\p{L}\\p{M}\\p{N}])`, 'iu').test(name)

/** The first brand, then the name, unless the name already says the brand. */
const composeName = ({ name, maybeBrand }: FoundProduct): string =>
  Opt.match(maybeBrand, {
    onNone: () => name,
    onSome: (brand) => says(name, brand) ? name : `${brand} ${name}`,
  })

// It answers once.
export const lookup = (barcode: string): Tea.Subscription<Message, ProductLookup> =>
  Channel.fromEffectDone(
    Effect.gen(function*() {
      const { lookup } = yield* ProductLookup
      return yield* lookup(barcode).pipe(
        Effect.map(Opt.match({
          onNone: () => Message.LookedUp({ barcode, outcome: { _tag: 'NotFound' } }),
          onSome: (found) =>
            Message.LookedUp({
              barcode,
              outcome: { _tag: 'Found', name: composeName(found), maybeCategory: found.maybeCategory, url: found.url },
            }),
        })),
        Effect.catchTag('ProductLookupError', (error) =>
          Effect.logWarning('Could not look the product up', error.cause).pipe(
            Effect.as(Message.LookedUp({ barcode, outcome: { _tag: 'Failed' } })),
          )),
      )
    }).pipe(Effect.withLogSpan('Lookup')),
  )

export const subscriptions = (state: State): ReadonlyArray<Key> =>
  state.phase._tag === 'LookingUp' ? [LookupKey.Lookup({ barcode: state.phase.barcode })] : []

/**
 * A barcode read: the name is emptied, and the lookup's until it answers, and the category goes with it. Nothing is
 * added under it before the user has seen the answer.
 */
export const lookingUp = (state: State, barcode: string): Tea.Step<State, Command, Event, Tell> => ({
  state: {
    ...state,
    phase: { _tag: 'LookingUp', barcode },
    name: '',
    lookup: { _tag: 'Idle' },
    maybeCategory: Opt.none(),
  },
})

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  // Under the scanner and while adding, the field still takes a key typed in the frame before, as the page that edits
  // a product does (`docs/edit-product.md`). Not during a lookup, whose name is the scan's, nor during the
  // acknowledgement, the page under it already the next product's. A name that changes is no longer the lookup's,
  // whose answer is dropped. Its category stays, the name edited, until the name is emptied.
  NameTyped: ({ value }) => (state) =>
    state.phase._tag !== 'Editing' && state.phase._tag !== 'Scanning' && state.phase._tag !== 'Adding'
      ? Tea.reject
      : value === state.name
      ? { state }
      : {
        state: {
          ...state,
          name: value,
          lookup: { _tag: 'Idle' },
          maybeCategory: value === '' ? Opt.none() : state.maybeCategory,
        },
      },

  // The category goes with the name: the button is how a category that is wrong is dropped.
  NameCleared: () => (state) =>
    state.phase._tag === 'Editing' && hasName(state)
      ? { state: { ...state, name: '', lookup: { _tag: 'Idle' }, maybeCategory: Opt.none() } }
      : Tea.reject,

  LinkPressed: ({ url }) => (state) => ({ state, commands: [Command.OpenLink({ url })] }),

  // A product found names it; otherwise the name stays empty, for the user to type.
  LookedUp: ({ barcode, outcome }) => (state) => {
    if (state.phase._tag !== 'LookingUp' || state.phase.barcode !== barcode) {
      return Tea.defect(
        'LookedUp for a barcode that is not being looked up: only the lookup subscription sends it, while its key is in the state',
      )
    }
    const editing: State = { ...state, phase: { _tag: 'Editing' } }
    return {
      state: Match.valueTags(outcome, {
        Found: ({ name, maybeCategory, url }): State => ({
          ...editing,
          name,
          lookup: { _tag: 'Found', url },
          maybeCategory,
        }),
        NotFound: (): State => ({ ...editing, lookup: { _tag: 'NotFound', barcode } }),
        Failed: (): State => ({ ...editing, lookup: { _tag: 'Failed' } }),
      }),
    }
  },

  // The lookup stops: the runtime interrupts its subscription, whose answer never arrives. The name stays
  // empty.
  LookupCancelled: () => (state) =>
    state.phase._tag === 'LookingUp' ? { state: { ...state, phase: { _tag: 'Editing' } } } : Tea.reject,
})

export const fieldOf = (state: State): Field => {
  const maybeClear = hasName(state) ? Opt.some(Control.takes(Message.NameCleared())) : Opt.none()
  return state.phase._tag === 'Editing'
    ? { _tag: 'Editable', typed: { _tag: 'NameTyped' }, maybeClear }
    : state.phase._tag === 'LookingUp'
    ? { _tag: 'LookingUp', cancel: Message.LookupCancelled() }
    : { _tag: 'ReadOnly', maybeClear: Opt.map(maybeClear, Control.holding) }
}

// A lookup's text comes from a scan, which needs the camera: it wins when the camera failed on a later opening.
export const supportingOf = (state: State): Supporting =>
  state.phase._tag === 'LookingUp'
    ? { _tag: 'LookingUp', barcode: state.phase.barcode }
    : Match.valueTags(state.lookup, {
      Idle: (): Supporting =>
        state.camera === 'Unavailable'
          ? { _tag: 'CameraUnavailable' }
          : state.camera === 'Available' && !hasName(state)
          ? { _tag: 'TypeOrScan' }
          : { _tag: 'Nothing' },
      Found: ({ url }): Supporting => ({ _tag: 'FromOpenFoodFacts', open: Message.LinkPressed({ url }) }),
      NotFound: ({ barcode }): Supporting => ({ _tag: 'NotOnOpenFoodFacts', barcode }),
      Failed: (): Supporting => ({ _tag: 'LookupFailed' }),
    })
