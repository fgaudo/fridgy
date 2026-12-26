import type * as Tea from '@fgaudo/effect-tea'
import { stateOf } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import * as ExpirationArbitrary from '#app/programs/expiration/program.test_arbitrary.ts'
import type * as Expiration from '#app/programs/expiration/program.ts'
import * as SnackbarArbitrary from '#app/programs/snackbar/program.test_arbitrary.ts'
import type * as Snackbar from '#app/programs/snackbar/program.ts'
import { arbitrary as category } from '#domain/category.test_arbitrary.ts'
import { arbitrary as product } from '#domain/product.test_arbitrary.ts'
import { arbitrary as day } from '#libs/dates/day.test_arbitrary.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import * as FridgeArbitrary from './children/fridge/program.test_arbitrary.ts'
import type * as Fridge from './children/fridge/program.ts'
import type { LookupOutcome, Name } from './name.ts'
import { type Failure, type Message, type Phase, program, type State } from './program.ts'
import type { Camera } from './scanner.ts'

const Msg = Data.taggedEnum<Message>()

/** The page's whole state: its own, and its children's. */
export type Whole = Tea.StateOf<typeof program>

/** A barcode as the scanner reads it: EAN-8, UPC-A or EAN-13. */
export const barcode = fc.stringMatching(/^\d{8}$|^\d{12,13}$/)

/** A name, typed most often, or found; digits at times, as a barcode typed. */
const named: fc.Arbitrary<Name> = fc.record({
  text: fc.oneof(fc.string({ minLength: 1 }), fc.stringMatching(/^\d{8,13}$/)),
  maybeCategory: maybe(category),
  maybeUrl: fc.oneof({ arbitrary: fc.constant(Opt.none<string>()), weight: 3 }, fc.webUrl().map(Opt.some)),
}).map((fields): Name => ({ _tag: 'Named', ...fields }))

/** A name, most often, or none, with a lookup's answer or not. */
const name: fc.Arbitrary<Name> = fc.oneof(
  { arbitrary: named, weight: 4 },
  fc.constant<Name>({ _tag: 'Empty' }),
  barcode.map((scanned): Name => ({ _tag: 'NotFound', barcode: scanned })),
  fc.constant<Name>({ _tag: 'Failed' }),
)

export const outcome: fc.Arbitrary<LookupOutcome> = fc.oneof(
  fc.tuple(fc.string({ minLength: 1 }), maybe(category), fc.webUrl()).map((
    [name, maybeCategory, url],
  ): LookupOutcome => ({
    _tag: 'Found',
    name,
    maybeCategory,
    url,
  })),
  fc.constant<LookupOutcome>({ _tag: 'NotFound' }),
  fc.constant<LookupOutcome>({ _tag: 'Failed' }),
)

/**
 * The date of a product to be, and the page's time. Digits are typed only once the clock has ticked: before, the date
 * is as it started. What the date reads is left out: in the page's whole state, the page gives it.
 */
const dated: fc.Arbitrary<readonly [Opt.Option<DateTime.Zoned>, Expiration.State]> = ExpirationArbitrary.timed
  .filter(([, { state }]) => Opt.isNone(state.maybeStored))
  .map(([maybeNow, { state: date }]) =>
    Opt.isSome(maybeNow) ? [maybeNow, date] as const : [maybeNow, { ...date, date: { _tag: 'Kept' } }] as const
  )

/** What the page keeps in every phase, and its children. The fridge is there only while a product is acknowledged. */
type World = Readonly<{
  facts: Omit<State, 'phase'>
  snackbar: Snackbar.State<Failure>
  fridge: Fridge.State
  date: Expiration.State
}>

const world: fc.Arbitrary<World> = fc.tuple(
  fc.constantFrom<Camera>('Checking', 'Available', 'Unavailable'),
  dated,
  SnackbarArbitrary.state(fc.constantFrom<Failure>('AddFailed', 'OrderNotKept')),
  FridgeArbitrary.away,
).map(([camera, [maybeNow, date], snackbar, fridge]) => ({ facts: { camera, maybeNow }, snackbar, fridge, date }))

const whole = ({ facts, snackbar, fridge, date }: World, phase: Phase): Whole =>
  stateOf(program, { ...facts, phase }, { Snackbar: snackbar, Fridge: fridge, Expiration: date })

/** The page once the clock has ticked: a product is made, and added, only then. */
const ticked = world.filter(({ facts }) => Opt.isSome(facts.maybeNow))

export const editing = fc.tuple(world, name).map(([w, name]) => whole(w, { _tag: 'Editing', name }))

// The scanner opened once the device could read barcodes, and a camera that read the code has not failed.
export const lookingUp = fc.tuple(world, barcode).map(([w, barcode]) =>
  whole({ ...w, facts: { ...w.facts, camera: 'Available' } }, { _tag: 'LookingUp', barcode })
)

// The scanner opens once the device can read barcodes; the answer changes then only when the camera fails.
export const scanning = fc.tuple(world, name, fc.constantFrom<Camera>('Available', 'Unavailable')).map((
  [w, name, camera],
) => whole({ ...w, facts: { ...w.facts, camera } }, { _tag: 'Scanning', name }))

export const adding = fc.tuple(ticked, named, product).map(([w, name, product]) =>
  whole(w, { _tag: 'Adding', name, product })
)

// The page under the fridge is the next product's: no digits, which the page takes nothing to change.
export const acknowledging = fc.tuple(ticked, FridgeArbitrary.there).map(([w, fridge]) =>
  whole({ ...w, fridge, date: { ...w.date, date: { _tag: 'Kept' } } }, { _tag: 'Acknowledging' })
)

export const state: fc.Arbitrary<Whole> = fc.oneof(editing, lookingUp, scanning, adding, acknowledging)

/** The page's own messages, as they may arrive. */
export const message: fc.Arbitrary<Message> = fc.oneof(
  fc.constant(Msg.ScanRequested()),
  fc.constant(Msg.ScanClosed()),
  fc.constant(Msg.Closed()),
  fc.constant(Msg.LookupCancelled()),
  fc.webUrl().map((url) => Msg.LinkPressed({ url })),
  fc.constant(Msg.CameraFailed()),
  fc.boolean().map((isAvailable) => Msg.CameraChecked({ isAvailable })),
  fc.string().map((value) => Msg.NameTyped({ value })),
  fc.constant(Msg.NameCleared()),
  maybe(day).map((maybeExpirationDate) => Msg.Started({ maybeExpirationDate })),
  ExpirationArbitrary.message.map((message): Message => ({ _tag: 'Expiration', message })),
  zoned.map((now) => Msg.TimeChanged({ now })),
  fc.string().map((barcode) => Msg.Scanned({ barcode })),
  fc.tuple(barcode, outcome).map(([barcode, outcome]) => Msg.LookedUp({ barcode, outcome })),
  fc.boolean().map((succeeded) => Msg.Completed({ succeeded })),
)
