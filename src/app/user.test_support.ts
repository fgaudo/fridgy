// The root's tests act like a user: each message is one the shown page's model holds, never one built by hand.
// Nothing runs by itself. A command runs when the test says so, on the app's layer over a database in memory. A
// subscription never runs: the test writes what it sends, which its store's or its program's tests check.
// `driven` runs the whole app instead, subscriptions included.
import type * as Tea from '@fgaudo/effect-tea'
import { type Driver, drive, type Rehearsal, rehearse } from '@fgaudo/effect-tea/testing'
import * as Arr from 'effect/Array'
import * as Channel from 'effect/Channel'
import * as DateTime from 'effect/DateTime'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Opt from 'effect/Option'
import * as References from 'effect/References'
import * as Result from 'effect/Result'
import * as TestClock from 'effect/testing/TestClock'
import { nthId } from '#domain/product.test_arbitrary.ts'
import type * as Product from '#domain/product.ts'
import { BarcodeCamera } from '#infrastructure/barcode-camera/barcode-camera.ts'
import { Haptics } from '#infrastructure/haptics/haptics.ts'
import { Keyboard } from '#infrastructure/keyboard/keyboard.ts'
import { Links } from '#infrastructure/links/links.ts'
import { LongPress } from '#infrastructure/long-press/long-press.ts'
import { ProductLookup } from '#infrastructure/product-lookup/product-lookup.ts'
import { ProductStore, type StoredProduct } from '#infrastructure/storage/products.ts'
import * as SqliteMemory from '#infrastructure/storage/sqlite.memory.test_support.ts'
import { TimeToAct } from '#infrastructure/time-to-act/time-to-act.ts'
import type { DateOrder } from '#libs/dates/date-order.ts'
import type * as Day from '#libs/dates/day.ts'
import * as DigitDates from '#libs/dates/digit-dates.ts'
import { tagPath } from '#libs/testing/tag-path.test_support.ts'
import type * as About from './children/about/program.ts'
import type * as AddProducts from './children/add-products/program.ts'
import type * as EditProduct from './children/edit-product/program.ts'
import type * as Home from './children/home/program.ts'
import * as App from './layer.ts'
import { type Command, type Message, type Model, program } from './program.ts'
import type * as Expiration from './programs/expiration/program.ts'

/** The whole state of the app: the root's own, and the pages the library keeps. */
export type State = Tea.StateOf<typeof program>

/** What the app's commands and subscriptions need: what the test's layer gives. `drive` runs both. */
type Deps = Tea.CommandServicesOf<typeof program> | Tea.SubscriptionServicesOf<typeof program>

export type User = Rehearsal<
  State,
  Model,
  Message,
  Command,
  never,
  Tea.CommandServicesOf<typeof program>
>

/** A message of the shown page, when its model holds it, as the root receives it. */
export type Choice = (model: Model) => Opt.Option<Message>

// The models hold each program's own messages: wrapped here as the view's `forwardTo` wraps them, a page over Home
// by the number of its instance.
const onHome = (pick: (model: Home.Model) => Opt.Option<Home.Message>): Choice => ({ home, page }) =>
  page._tag === 'Home' ? Opt.map(pick(home), (message) => ({ _tag: 'Home', message })) : Opt.none()

const onAddProducts = (pick: (model: AddProducts.Model) => Opt.Option<AddProducts.Message>): Choice => ({ page }) =>
  page._tag === 'AddProducts'
    ? Opt.map(pick(page.model), (message) => ({ _tag: 'AddProducts', instance: page.instance, message }))
    : Opt.none()

const onEditProduct = (pick: (model: EditProduct.Model) => Opt.Option<EditProduct.Message>): Choice => ({ page }) =>
  page._tag === 'EditProduct'
    ? Opt.map(pick(page.model), (message) => ({ _tag: 'EditProduct', instance: page.instance, message }))
    : Opt.none()

const onAbout = (pick: (model: About.Model) => Opt.Option<About.Message>): Choice => ({ page }) =>
  page._tag === 'About'
    ? Opt.map(pick(page.model), (message) => ({ _tag: 'About', instance: page.instance, message }))
    : Opt.none()

/** The number of the instance of the page shown over Home, which each visit has anew: the test fails on Home. */
export const instanceShown = (user: User) =>
  Effect.flatMap(
    user.model,
    ({ page }) =>
      page._tag === 'Home' ? Effect.die(new Error('Home is shown: no page is visited')) : Effect.succeed(page.instance),
  )

/** A key by what it is, without its data: its tag, then those of what it wraps (`Home › Products › changes`). */
const keyPath = (key: unknown): string =>
  typeof key === 'string'
    ? key
    : typeof key === 'object' && key !== null && '_tag' in key && typeof key._tag === 'string'
    ? 'key' in key ? `${key._tag} › ${keyPath(key.key)}` : key._tag
    : String(key)

/** What the app listens to in a state, each key by what it is. */
export const listenedIn = (state: State) => Arr.map(program.subscriptions(state), keyPath)

// A key is selected by its path among those of the current state: the test fails when none, or more than one, is
// under it.
/** `message`, as the subscription that `path` names would send it: the subscription does not run. */
export const hear = (user: User, path: string, message: Message) => user.hear((key) => keyPath(key) === path, message)

/** What `wrap` makes of the current model, as the subscription that `path` names would send it. */
const hearAs = Effect.fnUntraced(function*(user: User, path: string, wrap: Choice) {
  const message = Opt.getOrThrowWith(wrap(yield* user.model), () => new Error(`${path} is not the shown page's`))
  yield* user.hear((key) => keyPath(key) === path, message)
})

/** The clocks of the pages, by their keys: what each sends at `now`. */
const clocks = {
  'AddProducts › clock': (now: DateTime.Zoned) => onAddProducts(() => Opt.some({ _tag: 'TimeChanged', now })),
  'EditProduct › clock': (now: DateTime.Zoned) => onEditProduct(() => Opt.some({ _tag: 'TimeChanged', now })),
  'Home › Products › clock': (now: DateTime.Zoned) => onProducts(() => Opt.some({ _tag: 'TimeChanged', now })),
}

/** The time now, in the device's zone, as the clock that `path` names sends it. */
export const hearTime = Effect.fnUntraced(function*(user: User, path: keyof typeof clocks) {
  yield* hearAs(user, path, clocks[path](yield* DateTime.nowInCurrentZone))
})

/**
 * `message`, to the date of the page shown, wrapped as the root receives it: while the page that edits a product loads
 * it too, before its fields are shown.
 */
const toExpiration = (message: Expiration.Message): Choice => ({ page }) =>
  page._tag === 'AddProducts'
    ? Opt.some({ _tag: 'AddProducts', instance: page.instance, message: { _tag: 'Expiration', message } })
    : page._tag === 'EditProduct'
    ? Opt.some({ _tag: 'EditProduct', instance: page.instance, message: { _tag: 'Expiration', message } })
    : Opt.none()

/** `order`, as the storage sends it to the date of the page shown. */
export const hearOrder = Effect.fnUntraced(function*(user: User, order: DateOrder) {
  const { page } = yield* user.model
  yield* hearAs(user, `${page._tag} › Expiration › date-order`, toExpiration({ _tag: 'OrderChanged', order }))
})

/** `product`, as the storage sends it, under the `n`th id. */
export const stored = (
  n: number,
  { name, creationDate, maybeExpirationDate, maybeCategory }: Product.Product,
): StoredProduct => ({
  id: nthId(n),
  maybeName: Opt.some(name),
  maybeCreationDate: Opt.some(creationDate),
  maybeExpirationDate: Opt.some(maybeExpirationDate),
  maybeCategory,
})

/** What the storage holds now, as its list: a subscription never runs, so a test reads the store itself. */
export const storedNow = Effect.gen(function*() {
  const { changes } = yield* ProductStore
  // `changes` never ends: it is stopped once the first list has arrived.
  const result = yield* Effect.flatMap(Channel.runHead(changes), Effect.fromOption).pipe(Effect.orDie)
  return yield* Result.match(result, {
    onFailure: () => Effect.die(new Error('the storage could not be read')),
    onSuccess: Effect.succeed,
  })
})

/** `products`, in this order, as the storage sends them to Home's list, with the time now. */
export const hearList = Effect.fnUntraced(function*(user: User, products: ReadonlyArray<StoredProduct>) {
  const now = yield* DateTime.nowInCurrentZone
  yield* hearAs(
    user,
    'Home › Products › changes',
    onProducts(() => Opt.some({ _tag: 'ListChanged', result: Result.succeed(products), now })),
  )
})

export const openMenu = onHome(({ menu }) => menu._tag === 'Closed' ? Opt.some(menu.open) : Opt.none())

export const requestInfo = onHome(({ menu }) => menu._tag === 'Open' ? menu.maybeRequestInfo : Opt.none())

/** About is reached from Home's menu. */
export const openAbout = [openMenu, requestInfo]

/** About's own back button, in the top app bar. */
export const closeAbout = onAbout(({ back }) => Opt.some(back))

/** The page that adds products is reached from Home's button, while it is shown. */
export const openAddProducts = onHome(({ add }) => add._tag === 'Shown' ? Opt.some(add.request) : Opt.none())

/** The close button of the page that adds products, while it takes it. */
export const closeAddProducts = onAddProducts((form) =>
  form._tag === 'Editing' || form._tag === 'LookingUp' ? Opt.some(form.close) : Opt.none()
)

/** The answer to the page that adds products, which asks when it opens whether the device can read barcodes. */
export const checkCamera = (user: User) => user.run((command) => tagPath(command) === 'AddProducts › CheckCamera')

// Home's child draws its pieces in Home: its messages are wrapped twice.
type ProductsMessage = Extract<Home.Message, { _tag: 'Products' }>['message']

const onProducts = (pick: (model: Home.Model['products']) => Opt.Option<ProductsMessage>): Choice =>
  onHome(({ products }) => Opt.map(pick(products), (message) => ({ _tag: 'Products', message })))

/** `delay`, as the system tells it for a long press. */
export const hearLongPressDelay = (user: User, delay: Duration.Duration) =>
  hearAs(user, 'Home › Products › long-press', onProducts(() => Opt.some({ _tag: 'LongPressDelayChanged', delay })))

/** What the first product of the list, under the headers, sends for a gesture. */
const onFirstProduct = (gesture: 'maybeToggle' | 'maybeTap') =>
  onProducts(({ list }) =>
    list._tag === 'Available'
      ? Arr.findFirst(list.rows, (row) => row._tag === 'Header' ? Opt.none() : row.selection[gesture])
      : Opt.none()
  )

/** A long press on the first product of the list, which selects it. */
export const selectFirstProduct = onFirstProduct('maybeToggle')

/** A tap on the first product of the list: it opens the product, or toggles it once something is selected. */
export const tapFirstProduct = onFirstProduct('maybeTap')

/** The contextual top app bar's delete button. */
export const deleteSelected = onProducts(({ list }) =>
  list._tag === 'Available' && list.deletion._tag === 'Possible' ? Opt.some(list.deletion.deleteSelected) : Opt.none()
)

/** The snackbar's "Undo", while the last deletion can be undone. */
export const undoDeletion = onProducts(({ snackbar }) =>
  Opt.flatMap(snackbar, ({ notice }) => notice._tag === 'Deleted' ? notice.maybeUndo : Opt.none())
)

/** What the name field gives as the user types `name`, while it takes input. */
export const typeName = (name: string) =>
  onAddProducts((form) => form._tag === 'Editing' ? Opt.some({ ...form.nameTyped, value: name }) : Opt.none())

/** The name field's clear button, while there is a name. */
export const clearName = onAddProducts((form) => form._tag === 'Editing' ? form.maybeClearName : Opt.none())

/** The scan button, while the camera is on. */
export const openScanner = onAddProducts((form) => form._tag === 'Editing' ? form.maybeScan : Opt.none())

/** Opens the scanner, which reads `barcode`: the page then looks it up. */
export const scan = Effect.fnUntraced(function*(user: User, barcode: string) {
  yield* user.send(openScanner)
  const instance = yield* instanceShown(user)
  yield* hear(user, 'AddProducts › scanner', { _tag: 'AddProducts', instance, message: { _tag: 'Scanned', barcode } })
})

/** The name field's cancel, while a scanned barcode is looked up. */
export const cancelLookup = onAddProducts((form) =>
  form._tag === 'LookingUp' ? Opt.some(form.cancelLookup) : Opt.none()
)

/** "Add", while the page describes a product: never expiring with no digits. */
export const addProduct = onAddProducts((form) => form._tag === 'Editing' ? form.maybeAdd : Opt.none())

/** The product added as the `id`th on the page, in the fridge and the fridge gone: the timers' ends, as they send them. */
export const fridgeGone = Effect.fnUntraced(function*(user: User, id: number) {
  yield* hearAs(
    user,
    'AddProducts › Fridge › Arriving',
    onAddProducts(() => Opt.some({ _tag: 'Fridge', message: { _tag: 'Arrived', id } })),
  )
  yield* hearAs(
    user,
    'AddProducts › Fridge › Closing',
    onAddProducts(() => Opt.some({ _tag: 'Fridge', message: { _tag: 'FridgeClosed', id } })),
  )
})

/** The expiration date's controls, on either page that shows them: the page's child, wrapped as its view wraps it. */
const onExpiration = (pick: (model: Expiration.Model) => Opt.Option<Expiration.Message>): Choice => (model) =>
  model.page._tag === 'AddProducts'
    ? onAddProducts((form) => Opt.map(pick(form.date), (message) => ({ _tag: 'Expiration', message })))(model)
    : onEditProduct((form) =>
      form._tag === 'Editing'
        ? Opt.map(pick(form.expiration), (message) => ({ _tag: 'Expiration', message }))
        : Opt.none()
    )(model)

/** What a control of the date sends, while it takes. */
const takes = (control: Expiration.Control): Opt.Option<Expiration.Message> =>
  control._tag === 'Takes' ? Opt.some(control.message) : Opt.none()

/** The keypad's key of a digit, while it can be typed. */
export const typeDigit = (digit: Expiration.Digit) =>
  onExpiration(({ maybeKeys }) => Opt.flatMap(maybeKeys, ({ typeDigit }) => takes(typeDigit[digit])))

/** The keypad's backspace, held, while there is a date to clear. */
export const clearDate = onExpiration(({ maybeKeys }) => Opt.flatMap(maybeKeys, ({ clearDate }) => takes(clearDate)))

/** The order's key, which reads the digits in the next order, once the order is known. */
export const nextOrder = onExpiration(({ order }) => order._tag === 'Known' ? takes(order.next) : Opt.none())

/** The expiration's model, on either page that shows it. */
export const expirationShown = ({ page }: Model): Opt.Option<Expiration.Model> =>
  page._tag === 'AddProducts'
    ? Opt.some(page.model.date)
    : page._tag === 'EditProduct' && page.model._tag !== 'Loading'
    ? Opt.some(page.model.expiration)
    : Opt.none()

/** The order the date's digits are read in, once the page shows it. */
export const orderShown = (model: Model): Opt.Option<DateOrder> =>
  Opt.flatMap(expirationShown(model), ({ order }) => order._tag === 'Known' ? Opt.some(order.order) : Opt.none())

/** Types `day` on the keypad, in the order the page shows. */
export const typeDay = Effect.fnUntraced(function*(user: User, day: Day.Day) {
  const order = Opt.getOrThrowWith(orderShown(yield* user.model), () => new Error('The order is not shown'))
  yield* perform(user, Arr.map([...DigitDates.digitsOf(day, order)], (digit) => typeDigit(digit as Expiration.Digit)))
})

/** The page that edits a product shows its fields once it knows the time and `order`, that of a date's digits. */
export const loadEditPage = Effect.fnUntraced(function*(user: User, order: DateOrder = 'DMY') {
  yield* hearTime(user, 'EditProduct › clock')
  yield* hearOrder(user, order)
})

/** What the name field gives as the user types `name`, while it takes input. */
export const typeEditedName = (name: string) =>
  onEditProduct((form) => form._tag === 'Editing' ? Opt.some({ ...form.nameTyped, value: name }) : Opt.none())

/** "Save", on the page that edits a product, once the fields describe a product other than the stored one. */
export const saveProduct = onEditProduct((form) => form._tag === 'Editing' ? form.maybeSave : Opt.none())

/** Sends each message in turn, each from the model the previous one left. */
export const perform = Effect.fnUntraced(function*(user: User, choices: ReadonlyArray<Choice>) {
  for (const choice of choices) {
    yield* user.send(choice)
  }
})

/**
 * A press of the back button, as the entrypoint sends it from the root's model: the test fails when the model gives
 * none, as while no program takes the press and the platform leaves the app.
 */
export const back = (user: User) => user.send(({ back }) => back)

// A device whose keyboard is never up: to put it down does nothing, and answers nothing.
const keyboard = Layer.succeed(Keyboard, { dismiss: Effect.void })

// A device that never tells its delay of a long press: a press waits Gesture Handler's own.
const longPress = Layer.succeed(LongPress, { delays: Channel.never })

// A device without a vibrator: a vibration does nothing, and answers nothing.
const haptics = Layer.succeed(Haptics, { perform: () => Effect.void })

// A device that opens no link: a press does nothing that a test sees.
const links = Layer.succeed(Links, { open: () => Effect.void })

// A user who asks for no more time to take action than a snackbar's own.
const timeToAct = Layer.succeed(TimeToAct, { forControls: Effect.succeed })

/** Whether the command only acts on the device, of any page: a vibration, or the keyboard put down. */
const isOfDevice = (command: Command) => /› (Vibrate|DismissKeyboard)$/.test(tagPath(command))

/** The commands still pending that would write or answer: what those of the device are not. */
export const pendingWork = (user: User) => Effect.map(user.pending, Arr.filter((command) => !isOfDevice(command)))

/** Runs the commands of the device still pending: what a scenario leaves of them is not its concern. */
const runDevice = (user: User): Effect.Effect<void, never, Deps> =>
  Effect.flatMap(
    user.pending,
    (pending) => Arr.some(pending, isOfDevice) ? Effect.andThen(user.run(isOfDevice), runDevice(user)) : Effect.void,
  )

// A device that reads barcodes, whose camera reads nothing by itself: the barcodes are heard through `hear`.
const barcodeCamera = Layer.succeed(BarcodeCamera, { isAvailable: Effect.succeed(true), barcodes: Channel.never })

// A lookup that never answers by itself: its answers are heard through `hear`.
const productLookup = Layer.succeed(ProductLookup, { lookup: () => Effect.never })

// The app's stores, over a database in memory, and the test's own device. A service left out fails the typecheck
// of `rehearsed`.
const layer = Layer.mergeAll(
  App.layer.pipe(Layer.provide(SqliteMemory.layer)),
  barcodeCamera,
  haptics,
  keyboard,
  links,
  longPress,
  productLookup,
  timeToAct,
)

/**
 * Rehearses the app from its start; fails when a command other than the device's (a vibration, the keyboard put
 * down) is still pending at the end. The device is in `zone`, UTC unless given. At `time`, a test clock stands still: a timer never ends.
 */
export const rehearsed = <A>(
  scenario: (user: User) => Effect.Effect<A, never, Deps>,
  { zone = 'UTC', maybeTime = Opt.none() }: Readonly<{ zone?: string; maybeTime?: Opt.Option<DateTime.Utc> }> = {},
) =>
  Effect.runPromise(
    rehearse(program, (user) => Effect.tap(scenario(user), () => runDevice(user))).pipe(
      Effect.provide(layer),
      Effect.provideService(DateTime.CurrentTimeZone, DateTime.zoneMakeNamedUnsafe(zone)),
      (rehearsal) =>
        Opt.match(maybeTime, {
          onNone: () => rehearsal,
          onSome: (time) =>
            Effect.andThen(TestClock.setTime(DateTime.toEpochMillis(time)), rehearsal).pipe(
              Effect.provide(TestClock.layer()),
            ),
        }),
      // Every rehearsal builds a storage, which logs that it is ready: only warnings are worth showing.
      Effect.provideService(References.MinimumLogLevel, 'Warn'),
    ),
  )

/** Runs the whole app from its start, its subscriptions included, on the same device, in UTC. */
export const driven = <A>(scenario: (driver: Driver<Model, Message>) => Effect.Effect<A, never, Deps>) =>
  Effect.runPromise(
    drive(program, scenario).pipe(
      Effect.provide(layer),
      Effect.provideService(DateTime.CurrentTimeZone, DateTime.zoneMakeNamedUnsafe('UTC')),
      Effect.provideService(References.MinimumLogLevel, 'Warn'),
    ),
  )
