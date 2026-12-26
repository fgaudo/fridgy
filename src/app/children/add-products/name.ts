// The name of `AddProducts`: typed, or the lookup's while a scanned barcode is looked up on Open Food Facts (the phase
// `LookingUp`) and once its answer has come, with the category the lookup gives. The name and the lookup replace each
// other, so they are one concern, and one union.
import * as Tea from '@fgaudo/effect-tea'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as Effect from 'effect/Effect'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { Category } from '#domain/category.ts'
import { type FoundProduct, ProductLookup } from '#infrastructure/product-lookup/product-lookup.ts'
import * as Control from '#libs/tea-react/control.ts'
import type { Command, State, Transition } from './program.ts'

/** The product's name, or none, with what Open Food Facts answered of it for the barcode last scanned. */
export type Name = Data.TaggedEnum<{
  /** No name, and no answer to tell. */
  Empty: object
  /** No name: the product is unknown. `barcode` is told, so that a misread code shows. */
  NotFound: Readonly<{ barcode: string }>
  /** No name: the lookup failed. */
  Failed: object
  Named: Readonly<{
    /** As typed, or as the lookup gave it, and never empty. Whether it is a name is decided when adding. */
    text: string
    /**
     * The category the lookup gave, which the product added takes. A name edited keeps it, until it is emptied
     * (`docs/product-category.md`, "The pages that add and edit a product").
     */
    maybeCategory: Opt.Option<Category>
    /** The product's page, for the attribution, while the name is the one the lookup gave. */
    maybeUrl: Opt.Option<string>
  }>
}>

const Name = Data.taggedEnum<Name>()

export const empty: Name = Name.Empty()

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

/** The name in a state: none during a lookup, nor under the fridge, where the next product has none yet. */
export const nameOf = ({ phase }: State): Name =>
  phase._tag === 'LookingUp' || phase._tag === 'Acknowledging' ? empty : phase.name

/** The name field's text. */
export const textOf = (name: Name): string => name._tag === 'Named' ? name.text : ''

export const maybeCategoryOf = (name: Name): Opt.Option<Category> =>
  name._tag === 'Named' ? name.maybeCategory : Opt.none()

/** The page taking input again, with that name. */
export const editing = (state: State, name: Name): State => ({ ...state, phase: { _tag: 'Editing', name } })

/** The name once `text` is typed over it: no longer the lookup's, but of its category until it is emptied. */
const typedOver = (name: Name, text: string): Name =>
  text === '' ? empty : Name.Named({ text, maybeCategory: maybeCategoryOf(name), maybeUrl: Opt.none() })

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

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  // Every phase but `Editing` locks the name, and rejects a key typed in the frame before (`docs/edit-product.md`).
  // The text already there changes nothing: the lookup's answer stays.
  NameTyped: ({ value }) => (state) =>
    state.phase._tag !== 'Editing'
      ? Tea.reject
      : value === textOf(state.phase.name)
      ? { state }
      : { state: editing(state, typedOver(state.phase.name, value)) },

  // The category goes with the name: the button is how a category that is wrong is dropped.
  NameCleared: () => (state) =>
    state.phase._tag === 'Editing' && state.phase.name._tag === 'Named'
      ? { state: editing(state, empty) }
      : Tea.reject,

  LinkPressed: ({ url }) => (state) => ({ state, commands: [Command.OpenLink({ url })] }),

  // A product found names it; otherwise there is no name, for the user to type.
  LookedUp: ({ barcode, outcome }) => (state) => {
    if (state.phase._tag !== 'LookingUp' || state.phase.barcode !== barcode) {
      return Tea.defect(
        'LookedUp for a barcode that is not being looked up: only the lookup subscription sends it, while its key is in the state',
      )
    }
    const name = Match.valueTags(outcome, {
      Found: ({ name, maybeCategory, url }): Name => Name.Named({ text: name, maybeCategory, maybeUrl: Opt.some(url) }),
      NotFound: (): Name => Name.NotFound({ barcode }),
      Failed: (): Name => Name.Failed(),
    })
    return { state: editing(state, name) }
  },

  // The lookup stops: the runtime interrupts its subscription, whose answer never arrives.
  LookupCancelled: () => (state) => state.phase._tag === 'LookingUp' ? { state: editing(state, empty) } : Tea.reject,
})

export const fieldOf = (state: State): Field => {
  const maybeClear = nameOf(state)._tag === 'Named' ? Opt.some(Control.takes(Message.NameCleared())) : Opt.none()
  return state.phase._tag === 'Editing'
    ? { _tag: 'Editable', typed: { _tag: 'NameTyped' }, maybeClear }
    : state.phase._tag === 'LookingUp'
    ? { _tag: 'LookingUp', cancel: Message.LookupCancelled() }
    : { _tag: 'ReadOnly', maybeClear: Opt.map(maybeClear, Control.holding) }
}

// A lookup's text comes from a scan, which needs the camera: it wins when the camera failed on a later opening.
export const supportingOf = (state: State): Supporting => {
  if (state.phase._tag === 'LookingUp') {
    return { _tag: 'LookingUp', barcode: state.phase.barcode }
  }
  const unlessUnavailable = (supporting: Supporting): Supporting =>
    state.camera === 'Unavailable' ? { _tag: 'CameraUnavailable' } : supporting
  return Match.valueTags(nameOf(state), {
    Empty: () => unlessUnavailable({ _tag: state.camera === 'Available' ? 'TypeOrScan' : 'Nothing' }),
    NotFound: ({ barcode }): Supporting => ({ _tag: 'NotOnOpenFoodFacts', barcode }),
    Failed: (): Supporting => ({ _tag: 'LookupFailed' }),
    Named: ({ maybeUrl }) =>
      Opt.match(maybeUrl, {
        onNone: () => unlessUnavailable({ _tag: 'Nothing' }),
        onSome: (url): Supporting => ({ _tag: 'FromOpenFoodFacts', open: Message.LinkPressed({ url }) }),
      }),
  })
}
