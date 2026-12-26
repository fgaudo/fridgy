import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { type Driver, dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Arr from 'effect/Array'
import * as DateTime from 'effect/DateTime'
import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as References from 'effect/References'
import * as Schema from 'effect/Schema'
import * as TestClock from 'effect/testing/TestClock'
import * as fc from 'fast-check'
import { isValidElement, type ReactNode } from 'react'
import { nthId } from '#domain/product.test_arbitrary.ts'
import type * as Product from '#domain/product.ts'
import { DateOrderStore, DateOrderWriteError } from '#infrastructure/storage/date-order.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { viewsDrawnAgain } from '#libs/tea-react/view.test_support.ts'
import { tagPath } from '#libs/testing/tag-path.test_support.ts'
import * as AboutView from './children/about/view.tsx'
import * as AddProductsView from './children/add-products/view.tsx'
import * as EditProductView from './children/edit-product/view.tsx'
import * as Home from './children/home/program.ts'
import * as HomeView from './children/home/view.tsx'
import { state, type Whole } from './program.test_arbitrary.ts'
import { type Command, type Message, program, type ViewModel } from './program.ts'
import type * as Expiration from './programs/expiration/program.ts'
import {
  addProduct,
  back,
  cancelLookup,
  clearDate,
  clearName,
  closeAbout,
  closeAddProducts,
  deleteSelected,
  driven,
  expirationShown,
  fridgeGone,
  hear,
  hearCamera,
  hearLicenses,
  hearList,
  hearOrder,
  hearTime,
  instanceShown,
  listenedIn,
  loadEditPage,
  nextOrder,
  openAbout,
  openAddProducts,
  openMenu,
  openScanner,
  orderShown,
  pendingWork,
  perform,
  rehearsed,
  requestInfo,
  type State,
  saveProduct,
  scan,
  selectFirstProduct,
  stored,
  storedNow,
  tapFirstProduct,
  typeDay,
  typeDigit,
  typeEditedName,
  typeName,
  type User,
  undoDeletion,
} from './user.test_support.ts'
import { view } from './view.tsx'

const day = Schema.decodeSync(Day.Schema)

const isAdd = (command: Command) => tagPath(command) === 'AddProducts › Add'

const isDelete = (command: Command) => tagPath(command) === 'Home › Delete'

const isSave = (command: Command) => tagPath(command) === 'EditProduct › Save'

const isKeepOrder = (command: Command) => tagPath(command).endsWith(' › Expiration › KeepOrder')

/** Runs the write of the order picked on a storage that refuses it, as a full disk does. */
const failToKeepOrder = (user: User) =>
  user.run(isKeepOrder).pipe(
    Effect.updateService(DateOrderStore, (store) => ({
      ...store,
      set: () => Effect.fail(new DateOrderWriteError({ cause: 'refused by the test' })),
    })),
    // The command warns of the failure.
    Effect.provideService(References.MinimumLogLevel, 'Error'),
  )

/** The product that an `Add` of the page that adds products carries. */
const productAdded = (command: Command): Product.Product =>
  Opt.getOrThrowWith(
    command._tag === 'AddProducts' && command.command._tag === 'Add' ? Opt.some(command.command.product) : Opt.none(),
    () => new Error(`${tagPath(command)} adds no product`),
  )

/** A product's name, as the user reads it. */
const nameOf = (product: Product.Product): string => product.name

/** The id and the product that a `Save` of the page that edits a product carries. */
const productSaved = (command: Command): Readonly<{ id: Product.ProductId; product: Product.Product }> =>
  Opt.getOrThrowWith(
    command._tag === 'EditProduct' && command.command._tag === 'Save' ? Opt.some(command.command) : Opt.none(),
    () => new Error(`${tagPath(command)} saves no product`),
  )

/** The page the view model draws. */
const shown = (user: User) => Effect.map(user.viewModel, ({ page }) => page._tag)

/** Home's view model, while Home is shown. */
const homeShown = ({ home, page }: ViewModel): Opt.Option<Home.ViewModel> =>
  page._tag === 'Home' ? Opt.some(home) : Opt.none()

/** Whether a press of the back button leaves the page shown over Home, as the root's view model gives it. */
const backLeavesShown = ({ page }: ViewModel): Opt.Option<boolean> =>
  page._tag === 'Home' ? Opt.none() : Opt.some(page.backLeaves)

/** Home's list, while Home is shown: each valid product's id, name and whether it expires, in order. */
const rowsOf = (viewModel: ViewModel) =>
  Opt.map(homeShown(viewModel), ({ list }) =>
    list._tag === 'Available'
      ? list.rows.flatMap((
        row,
      ): ReadonlyArray<Readonly<{ id: Product.ProductId; name: string; expires: boolean }>> =>
        row._tag === 'Valid'
          ? [{ id: row.id, name: row.name, expires: row.status._tag !== 'Everlasting' }]
          : []
      )
      : [])

/** Home's list as the user sees it, while Home is shown. */
const listed = (user: User) => Effect.map(user.viewModel, rowsOf)

/** The names of the valid products in Home's list, while Home is shown. */
const listedNames = (user: User) => Effect.map(listed(user), Opt.map(Arr.map(({ name }) => name)))

/** What the contextual top app bar offers for the selection, while Home shows its list. */
const deletionShown = (viewModel: ViewModel) =>
  Opt.flatMap(
    homeShown(viewModel),
    ({ list }) => list._tag === 'Available' ? Opt.some(list.deletion._tag) : Opt.none(),
  )

/** The days the date's digits name, as the toggles under them offer them. */
const daysNamed = (viewModel: ViewModel) =>
  Opt.match(expirationShown(viewModel), {
    onNone: () => [],
    onSome: ({ result }) => result._tag === 'Choosing' ? result.choices.map(({ date }) => date) : [],
  })

/** Adds Milk, which never expires, with no digits, and leaves the page: Home lists it, under the first id. */
const addMilk = Effect.fnUntraced(function*(user: User) {
  yield* perform(user, [openAddProducts, typeName('Milk')])
  // The page adds a product only once it knows the time.
  yield* hearTime(user, 'AddProducts › clock')
  yield* user.send(addProduct)
  const milk = productAdded(yield* user.run(isAdd))
  yield* back(user)
  yield* hearList(user, [stored(1, milk)])
  return milk
})

/**
 * Adds Salt, which never expires, then Milk, which expires at the end of 2050, under the first and the second id.
 * Home lists Milk first, as the storage orders them.
 */
const addSaltAndMilk = Effect.fnUntraced(function*(user: User) {
  yield* perform(user, [openAddProducts, typeName('Salt')])
  yield* hearTime(user, 'AddProducts › clock')
  yield* user.send(addProduct)
  const salt = productAdded(yield* user.run(isAdd))
  yield* fridgeGone(user, 0)
  // The page takes input again once the fridge has gone.
  yield* user.send(typeName('Milk'))
  yield* hearOrder(user, 'DMY')
  yield* typeDay(user, day('2050-12-31'))
  yield* user.send(addProduct)
  const milk = productAdded(yield* user.run(isAdd))
  yield* back(user)
  yield* hearList(user, [stored(2, milk), stored(1, salt)])
  // The list is drawn once the time is known: Milk expires.
  yield* hearTime(user, 'Home › clock')
})

describe('Navigation', () => {
  test('starts on Home, with no page over it', () => {
    expect(program.init.state.own).toEqual({ maybePage: Opt.none() })
    expect(program.makeViewModel(program.init.state).page._tag).toBe('Home')
  })

  test('starts Home as Home starts, with no command', () => {
    expect(program.makeViewModel(program.init.state).home).toEqual(Home.program.makeViewModel(Home.program.init.state))
    expect(program.init.commands ?? []).toEqual([])
    expect(Home.program.init.commands ?? []).toEqual([])
  })

  test('Home opens About over it, which listens to the load of its licenses until it answers', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, openAbout)
      expect(yield* shown(user)).toBe('About')
      expect(yield* user.pending).toEqual([])
      expect(listenedIn(yield* user.state)).toEqual(['About › licenses'])
      yield* hearLicenses(user)
      expect(listenedIn(yield* user.state)).toEqual([])
    })))

  // The menu's item tapped twice from the same frame: the second tap reaches a
  // state that has moved on, which the program ignores.
  test('About opens once on a double tap', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openMenu)
      const entry = requestInfo(yield* user.viewModel)
      yield* user.send(() => entry)
      const state = yield* user.state
      expect(yield* shown(user)).toBe('About')
      // Home, and About once.
      expect(state.starts).toBe(2)
      expect(Opt.map(entry, (message) => program.update(message)(state) === Tea.reject)).toEqual(Opt.some(true))
    })))

  // React reuses an element of the same type in the same place: a page drawn in another's, or in an earlier visit's
  // of its own, would keep its native views, and the text of their fields.
  test('Home is drawn always, and each page over it in an element of its own, keyed by its name and its instance, which each visit has anew', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const keysOf = (node: ReactNode): ReadonlyArray<string> =>
        typeof node === 'object' && node !== null && Symbol.iterator in node
          ? Arr.flatMap(Arr.fromIterable(node), keysOf)
          : isValidElement<{ children?: ReactNode }>(node)
          ? [...(node.key === null ? [] : [node.key]), ...keysOf(node.props.children)]
          : []
      const drawn = Effect.map(
        user.viewModel,
        (viewModel) =>
          keysOf(view(viewModel, () => undefined)).filter((key) => /^(Home|AddProducts|EditProduct|About)/.test(key)),
      )
      expect(yield* drawn).toEqual(['Home'])
      yield* perform(user, openAbout)
      const first = yield* instanceShown(user)
      expect(yield* drawn).toEqual(['Home', `About-${first}`])
      yield* back(user)
      expect(yield* drawn).toEqual(['Home'])
      yield* perform(user, openAbout)
      const second = yield* instanceShown(user)
      expect(second).not.toBe(first)
      expect(yield* drawn).toEqual(['Home', `About-${second}`])
    })))

  test('under a page, Home is hidden from a screen reader and takes no touch, and on Home it is neither', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const homeLayer = Effect.map(user.viewModel, (viewModel) => {
        const drawn: ReactNode = view(viewModel, () => undefined)
        const layer = Arr.fromIterable(drawn as Iterable<ReactNode>).find((node) =>
          isValidElement(node) && node.key === 'Home'
        )
        const { importantForAccessibility, pointerEvents } = isValidElement<Record<string, unknown>>(layer)
          ? layer.props
          : {}
        return { importantForAccessibility, pointerEvents }
      })
      const shownLayer = { importantForAccessibility: 'auto', pointerEvents: 'box-none' }
      const coveredLayer = { importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' }
      expect(yield* homeLayer).toEqual(shownLayer)
      yield* user.send(openAddProducts)
      expect(yield* homeLayer).toEqual(coveredLayer)
      yield* back(user)
      expect(yield* homeLayer).toEqual(shownLayer)
      yield* perform(user, openAbout)
      expect(yield* homeLayer).toEqual(coveredLayer)
      yield* back(user)
      yield* addMilk(user)
      expect(yield* homeLayer).toEqual(shownLayer)
      yield* user.send(tapFirstProduct)
      expect(yield* homeLayer).toEqual(coveredLayer)
      yield* loadEditPage(user)
      expect(yield* homeLayer).toEqual(coveredLayer)
    })))

  // Drawn under a page at each key typed over it, Home would cost by its rows (`docs/motion.md`, "Home under the page
  // over it"). Its menu, which closes as About opens, is the one change of Home's own here. Shown again, Home hears
  // its subscriptions anew: the storage tells again what it has.
  test('Home is drawn again only when its view model is a new one: not as a page opens over it, at each step of the page, nor as the page leaves and Home hears again what it has', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const views = {
        Home: HomeView.view,
        AddProducts: AddProductsView.view,
        EditProduct: EditProductView.view,
        About: AboutView.view,
      }
      const steps: Array<Readonly<{ isHomeNew: boolean; isHomeDrawn: boolean }>> = []
      const step = Effect.fnUntraced(function*<E, R>(act: Effect.Effect<unknown, E, R>) {
        const before = yield* user.viewModel
        yield* act
        const after = yield* user.viewModel
        steps.push({
          isHomeNew: after.home !== before.home,
          isHomeDrawn: viewsDrawnAgain(view, before, after, views).includes('Home'),
        })
      })
      const milk = yield* addMilk(user)
      yield* step(user.send(openAddProducts))
      yield* step(hearCamera(user))
      yield* step(user.send(typeName('Salt')))
      yield* step(hearTime(user, 'AddProducts › clock'))
      yield* step(hearOrder(user, 'DMY'))
      yield* step(user.send(typeDigit('3')))
      yield* step(user.send(addProduct))
      yield* step(user.run(isAdd))
      yield* step(back(user))
      yield* user.send(openMenu)
      yield* step(user.send(requestInfo))
      yield* step(hearLicenses(user))
      yield* step(back(user))
      yield* step(hearList(user, [stored(1, milk)]))
      yield* step(user.send(tapFirstProduct))
      yield* step(loadEditPage(user))
      yield* step(user.send(typeEditedName('Oat milk')))
      yield* step(back(user))
      yield* step(hearList(user, [stored(1, milk)]))
      yield* step(hearList(user, []))
      expect(steps.map(({ isHomeNew }) => isHomeNew)).toEqual([
        ...Arr.replicate(false, 9),
        true,
        ...Arr.replicate(false, 8),
        true,
      ])
      expect(steps.every(({ isHomeNew, isHomeDrawn }) => isHomeDrawn === isHomeNew)).toBe(true)
    })))

  test('back from About returns to Home, as it was', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, openAbout)
      yield* back(user)
      expect(yield* shown(user)).toBe('Home')
      expect(yield* user.pending).toEqual([])
      // Opening About closed the menu: Home is otherwise untouched.
      expect(Opt.map(homeShown(yield* user.viewModel), ({ menu }) => menu._tag)).toEqual(Opt.some('Closed'))
    })))

  test('back on Home first closes what is open', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openMenu)
      yield* back(user)
      expect(yield* shown(user)).toBe('Home')
      expect(Opt.map(homeShown(yield* user.viewModel), ({ menu }) => menu._tag)).toEqual(Opt.some('Closed'))
      expect(yield* user.pending).toEqual([])
    })))

  // The add button tapped twice from the same frame: the second tap asks Home again, which changes nothing.
  test('Home opens the page that adds products over it, once on a double tap', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const add = openAddProducts(yield* user.viewModel)
      yield* user.send(() => add)
      const opened = (yield* user.state).own
      yield* user.send(() => add)
      expect((yield* user.state).own).toBe(opened)
      expect(yield* shown(user)).toBe('AddProducts')
      expect(yield* user.pending).toEqual([])
    })))

  test('the page adds the product named, which never expires, and Home lists what the storage sends once it is left', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const milk = yield* addMilk(user)
      expect(nameOf(milk)).toBe('Milk')
      expect(milk.maybeExpirationDate).toEqual(Opt.none())
      expect(yield* shown(user)).toBe('Home')
      expect(yield* listedNames(user)).toEqual(Opt.some(['Milk']))
    })))

  test('a barcode read by the scanner is looked up, and the product found names the product added', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openAddProducts)
      // The scanner is offered once the page knows that the device can read barcodes.
      yield* hearCamera(user)
      yield* scan(user, '4006381333931')
      yield* hear(user, 'AddProducts › Lookup', {
        _tag: 'AddProducts',
        instance: yield* instanceShown(user),
        message: {
          _tag: 'LookedUp',
          barcode: '4006381333931',
          outcome: {
            _tag: 'Found',
            name: 'Milk',
            maybeCategory: Opt.none(),
            url: 'https://world.openfoodfacts.org/product/4006381333931',
          },
        },
      })
      yield* hearTime(user, 'AddProducts › clock')
      yield* user.send(addProduct)
      expect(nameOf(productAdded(yield* user.run(isAdd)))).toBe('Milk')
    })))

  // Open Food Facts' names are often edited: the icon lasts until the name is emptied (`docs/product-category.md`).
  test('a product scanned, its name edited, is added with the category its lookup gave, which the storage keeps', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const categoryShown = Effect.map(
        user.viewModel,
        ({ page }) => page._tag === 'AddProducts' ? page.viewModel.maybeCategory : Opt.none(),
      )
      yield* user.send(openAddProducts)
      yield* hearCamera(user)
      yield* scan(user, '8000430133035')
      yield* hear(user, 'AddProducts › Lookup', {
        _tag: 'AddProducts',
        instance: yield* instanceShown(user),
        message: {
          _tag: 'LookedUp',
          barcode: '8000430133035',
          outcome: {
            _tag: 'Found',
            name: 'Mozzarella',
            maybeCategory: Opt.some('dairy'),
            url: 'https://world.openfoodfacts.org/product/8000430133035',
          },
        },
      })
      yield* user.send(typeName('Mozzarella di bufala'))
      expect(yield* categoryShown).toEqual(Opt.some('dairy'))
      yield* hearTime(user, 'AddProducts › clock')
      yield* user.send(addProduct)
      yield* user.run(isAdd)
      expect(yield* categoryShown).toEqual(Opt.none())
      expect(Arr.map(yield* storedNow, ({ maybeName, maybeCategory }) => ({ maybeName, maybeCategory }))).toEqual([
        { maybeName: Opt.some('Mozzarella di bufala'), maybeCategory: Opt.some('dairy') },
      ])
    })))

  // The name typed before the scan is gone: nothing is added before the user has seen the answer.
  test('a barcode unknown to Open Food Facts leaves the name to type before the product can be added', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, [openAddProducts, typeName('Bread')])
      yield* hearCamera(user)
      yield* scan(user, '4006381333931')
      yield* hear(user, 'AddProducts › Lookup', {
        _tag: 'AddProducts',
        instance: yield* instanceShown(user),
        message: { _tag: 'LookedUp', barcode: '4006381333931', outcome: { _tag: 'NotFound' } },
      })
      yield* hearTime(user, 'AddProducts › clock')
      expect(addProduct(yield* user.viewModel)).toEqual(Opt.none())
      yield* perform(user, [typeName('Milk'), addProduct])
      expect(nameOf(productAdded(yield* user.run(isAdd)))).toBe('Milk')
    })))

  // The page waits for the lookup: the name it would add may be replaced a moment later.
  test('a lookup cancelled stops, and leaves the name to type before the product can be added', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const looksUp = Effect.map(user.state, (state) => listenedIn(state).includes('AddProducts › Lookup'))
      yield* user.send(openAddProducts)
      yield* hearCamera(user)
      yield* hearTime(user, 'AddProducts › clock')
      yield* scan(user, '4006381333931')
      expect(yield* looksUp).toBe(true)
      expect(addProduct(yield* user.viewModel)).toEqual(Opt.none())
      yield* user.send(cancelLookup)
      expect(yield* looksUp).toBe(false)
      expect(addProduct(yield* user.viewModel)).toEqual(Opt.none())
      yield* perform(user, [typeName('Milk'), addProduct])
      expect(nameOf(productAdded(yield* user.run(isAdd)))).toBe('Milk')
    })))

  // A name kept for a second package would leave "Add" lit on a product with no date.
  test('a product added leaves the next with no name and no digits, added once the fridge has gone, created at the time the page knows then', () =>
    rehearsed(
      Effect.fnUntraced(function*(user) {
        yield* perform(user, [openAddProducts, typeName('Milk')])
        yield* hearTime(user, 'AddProducts › clock')
        yield* hearOrder(user, 'DMY')
        yield* typeDay(user, day('2026-11-02'))
        yield* user.send(addProduct)
        const first = productAdded(yield* user.run(isAdd))
        expect(first.maybeExpirationDate).toEqual(Opt.some(day('2026-11-02')))
        const { page } = yield* user.viewModel
        expect(
          page._tag === 'AddProducts'
            && [page.viewModel.field._tag, page.viewModel.name, page.viewModel.date.result._tag],
        )
          .toEqual(['ReadOnly', '', 'NoExpiration'])
        expect(typeName('Milk')(yield* user.viewModel)).toEqual(Opt.none())
        // A moment later, as the fridge goes.
        yield* TestClock.adjust(Duration.seconds(1))
        yield* fridgeGone(user, 0)
        yield* hearTime(user, 'AddProducts › clock')
        yield* perform(user, [typeName('Milk'), addProduct])
        const second = productAdded(yield* user.run(isAdd))
        expect([nameOf(first), nameOf(second)]).toEqual(['Milk', 'Milk'])
        expect(second.maybeExpirationDate).toEqual(Opt.none())
        expect(DateTime.isLessThan(first.creationDate, second.creationDate)).toBe(true)
      }),
      { maybeTime: Opt.some(DateTime.makeUnsafe('2026-10-30T09:00:00Z')) },
    ))

  test('the order the date\'s key changes to is kept, and the digits are read in it once the storage reports it', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, [openAddProducts, typeName('Milk')])
      yield* hearTime(user, 'AddProducts › clock')
      yield* hearOrder(user, 'DMY')
      yield* user.send(nextOrder)
      expect(orderShown(yield* user.viewModel)).toEqual(Opt.some('DMY'))
      expect(yield* user.run(isKeepOrder)).toMatchObject({ command: { command: { order: 'MDY' } } })
      yield* hearOrder(user, 'MDY')
      expect(orderShown(yield* user.viewModel)).toEqual(Opt.some('MDY'))
      // December 31, month first. Read day first, the digits name a 31st month.
      yield* perform(user, Arr.map([...'1231'], (digit) => typeDigit(digit as Expiration.Digit)))
      const named = daysNamed(yield* user.viewModel).map(Day.toParts)
      expect(named.some(({ month, day }) => month === 12 && day === 31)).toBe(true)
    })))

  test('an order that could not be kept leaves the one in use and the digits typed, and a snackbar says so', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openAddProducts)
      yield* hearTime(user, 'AddProducts › clock')
      yield* hearOrder(user, 'DMY')
      yield* perform(user, [typeDigit('2'), typeDigit('7')])
      const before = expirationShown(yield* user.viewModel)
      yield* user.send(nextOrder)
      yield* failToKeepOrder(user)
      expect(expirationShown(yield* user.viewModel)).toEqual(before)
      const { page } = yield* user.viewModel
      expect(page._tag === 'AddProducts' && Opt.map(page.viewModel.snackbar, ({ notice }) => notice)).toEqual(
        Opt.some('OrderNotKept'),
      )
      yield* user.run((command) => tagPath(command) === 'AddProducts › Snackbar › Stamp')
    })))

  test('a product named anew, once the name is cleared, is added under its new name', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, [openAddProducts, typeName('Milk')])
      yield* hearTime(user, 'AddProducts › clock')
      yield* perform(user, [clearName, typeName('Bread'), addProduct])
      expect(nameOf(productAdded(yield* user.run(isAdd)))).toBe('Bread')
    })))

  // A double tap asks Home again under the page it opened, which changes nothing.
  test('a tap on a product opens the page that edits it over Home, once on a double tap, with the product once loaded', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      const tap = tapFirstProduct(yield* user.viewModel)
      yield* user.send(() => tap)
      const opened = (yield* user.state).own
      yield* user.send(() => tap)
      expect((yield* user.state).own).toBe(opened)
      const loading = (yield* user.viewModel).page
      expect(loading._tag === 'EditProduct' && loading.viewModel._tag).toBe('Loading')
      yield* loadEditPage(user)
      const { page } = yield* user.viewModel
      expect(page._tag === 'EditProduct' && page.viewModel._tag === 'Form' && page.viewModel.name).toBe('Milk')
    })))

  // Two fingers in the same frame, on a product's row and on "Add products": the second tap asks from a Home the
  // first one covered, and the page it would open is never started.
  test('two taps of one frame, on different controls, open the first page only', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      const drawn = yield* user.viewModel
      const tapProduct = tapFirstProduct(drawn)
      const tapAdd = openAddProducts(drawn)
      yield* user.send(() => tapProduct)
      const opened = yield* user.state
      yield* user.send(() => tapAdd)
      const after = yield* user.state
      expect(after.own).toBe(opened.own)
      expect(after.starts).toBe(opened.starts)
      expect(yield* shown(user)).toBe('EditProduct')
      yield* loadEditPage(user)
    })))

  test('a product renamed is saved under its id with its new name, and the page leaves', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* perform(user, [typeEditedName('Oat milk'), saveProduct])
      const { id, product } = productSaved(yield* user.run(isSave))
      expect([id, nameOf(product)]).toEqual([nthId(2), 'Oat milk'])
      expect(yield* shown(user)).toBe('Home')
    })))

  test('a product whose expiration is cleared, the backspace held, is saved never expiring, under its name', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* perform(user, [clearDate, saveProduct])
      const { id, product } = productSaved(yield* user.run(isSave))
      expect([id, nameOf(product), product.maybeExpirationDate]).toEqual([nthId(2), 'Milk', Opt.none()])
    })))

  test('back from the page that edits a product leaves it, the product as it was', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      const before = yield* listed(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* user.send(typeEditedName('Oat milk'))
      yield* back(user)
      expect(yield* shown(user)).toBe('Home')
      expect(yield* pendingWork(user)).toEqual([])
      expect(yield* listed(user)).toEqual(before)
    })))

  // What Android's back gesture previews: a page says whether a press leaves it, and the root's view model carries it.
  test('the view model says that back leaves About, and not Home, where the gesture is the platform\'s', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.none())
      yield* perform(user, openAbout)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(true))
      yield* hearLicenses(user)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(true))
    })))

  test('the view model says that back leaves the page that adds products, but not while its scanner is open or a product is being added', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openAddProducts)
      yield* hearCamera(user)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(true))
      yield* user.send(openScanner)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(false))
      yield* back(user)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(true))
      yield* user.send(typeName('Milk'))
      yield* hearTime(user, 'AddProducts › clock')
      yield* user.send(addProduct)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(false))
      // Once written, the product is acknowledged under the fridge, and the page is left as before.
      yield* user.run(isAdd)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(true))
    })))

  test('the view model says that back leaves the page that edits a product, but not while it is being saved', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(true))
      yield* perform(user, [typeEditedName('Oat milk'), saveProduct])
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.some(false))
      yield* user.run(isSave)
      expect(backLeavesShown(yield* user.viewModel)).toEqual(Opt.none())
    })))

  // The deletion completes before the storage's change reaches the list: the frame still shows the product, whose
  // tap opens it.
  test('a product deleted before its page saves it keeps the page, which says so, until its snackbar leaves', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addMilk(user)
      yield* perform(user, [selectFirstProduct, deleteSelected])
      yield* user.run((command) => tagPath(command) === 'Home › Delete')
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* perform(user, [typeEditedName('Oat milk'), saveProduct])
      yield* user.run(isSave)
      const gone = (yield* user.viewModel).page
      expect(
        gone._tag === 'EditProduct' && gone.viewModel._tag === 'Form'
          && [gone.viewModel.field._tag, gone.viewModel.close._tag],
      )
        .toEqual(['Disabled', 'Takes'])
      expect((yield* user.pending).map(tagPath)).toContain('EditProduct › Vibrate')
      yield* user.run((command) => tagPath(command) === 'EditProduct › Snackbar › Stamp')
      const notice = Opt.getOrThrow(
        gone._tag === 'EditProduct' && gone.viewModel._tag === 'Form' ? gone.viewModel.snackbar : Opt.none(),
      )
      expect(notice.notice).toBe('ProductGone')
      yield* hear(user, 'EditProduct › Snackbar › Standing', {
        _tag: 'EditProduct',
        instance: yield* instanceShown(user),
        message: { _tag: 'Snackbar', message: { _tag: 'Expired', id: notice.id } },
      })
      expect(yield* shown(user)).toBe('Home')
      // The deletion's own notice, told while the page was opened.
      yield* user.run((command) => tagPath(command) === 'Home › Snackbar › Stamp')
    })))

  test('a tap on a product while it is selected deselects it, and opens nothing', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      yield* user.send(selectFirstProduct)
      yield* user.send(tapFirstProduct)
      expect(yield* shown(user)).toBe('Home')
      expect(deletionShown(yield* user.viewModel)).toEqual(Opt.some('NothingSelected'))
    })))

  test('back on Home clears the selection, and stays on Home', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      yield* user.send(selectFirstProduct)
      yield* back(user)
      expect(yield* shown(user)).toBe('Home')
      expect(deletionShown(yield* user.viewModel)).toEqual(Opt.some('NothingSelected'))
    })))

  test('a product deleted from the list is restored as it was when the deletion is undone in time', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const standing = Effect.map(
        user.state,
        (state) => listenedIn(state).includes('Home › Snackbar › Standing'),
      )
      const milk = yield* addMilk(user)
      yield* perform(user, [selectFirstProduct, deleteSelected])
      yield* user.run(isDelete)
      yield* hearList(user, [])
      expect(yield* listedNames(user)).toEqual(Opt.some([]))
      // The snackbar's timer runs once the time it was told at has been read.
      expect(yield* standing).toBe(false)
      yield* user.run((command) => tagPath(command) === 'Home › Snackbar › Stamp')
      expect(yield* standing).toBe(true)
      yield* user.send(undoDeletion)
      expect(yield* standing).toBe(false)
      expect(yield* user.run((command) => tagPath(command) === 'Home › Restore')).toMatchObject({
        command: { products: [milk] },
      })
    })))
})

// Each visit of a page over Home is another instance of its program: an answer, or a tap of a frame, for a visit that
// is over reaches no later one.
describe('Visits', () => {
  // Found on 22 November 2026: the write's answer went to the page of the same name, and the date of the second
  // visit, not there yet, died of it.
  test('an order that could not be kept once the page that edits a product is left is told to no one, and the next visit stays as it starts', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addMilk(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* user.send(nextOrder)
      yield* back(user)
      // The order is asked for all the same.
      expect(yield* pendingWork(user)).toMatchObject([{ command: { command: { _tag: 'KeepOrder', order: 'MDY' } } }])
      yield* user.send(tapFirstProduct)
      const started = yield* user.viewModel
      yield* failToKeepOrder(user)
      expect((yield* user.ignored).map(tagPath)).toEqual(['EditProduct › Expiration › OrderNotKept'])
      expect(yield* user.viewModel).toEqual(started)
    })))

  test('About left while its licenses load stops the load, and opened again is loaded by its own', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, openAbout)
      yield* back(user)
      expect(listenedIn(yield* user.state)).not.toContain('About › licenses')
      yield* perform(user, openAbout)
      yield* hearLicenses(user)
      const { page } = yield* user.viewModel
      expect(page._tag === 'About' && page.viewModel.licenses._tag).toBe('Loaded')
    })))

  test('the page that adds products, left before its camera check answered, stops it, and opened again knows its camera by its own', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openAddProducts)
      yield* back(user)
      expect(listenedIn(yield* user.state)).not.toContain('AddProducts › camera-check')
      yield* user.send(openAddProducts)
      yield* hearCamera(user)
      const { page } = yield* user.viewModel
      expect(page._tag === 'AddProducts' && page.viewModel.scan._tag).toBe('Takes')
    })))

  test('the page that edits a product, opened again before its order could not be kept, shows its fields by its own', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addMilk(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* user.send(nextOrder)
      yield* back(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      yield* failToKeepOrder(user)
      expect((yield* user.ignored).map(tagPath)).toEqual(['EditProduct › Expiration › OrderNotKept'])
      const { page } = yield* user.viewModel
      expect(page._tag === 'EditProduct' && page.viewModel._tag === 'Form' && page.viewModel.name).toBe('Milk')
    })))

  // About's back button, drawn in the first visit's last frame and tapped once the second visit is shown.
  test('a tap of a frame of a visit that is over is rejected, and the same tap of the visit under way is taken', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* perform(user, openAbout)
      const first = closeAbout(yield* user.viewModel)
      yield* back(user)
      yield* perform(user, openAbout)
      const second = closeAbout(yield* user.viewModel)
      // The same message of About, for another instance.
      expect(Opt.map(first, (tap) => ({ ...tap, instance: 0 }))).toEqual(
        Opt.map(second, (tap) => ({ ...tap, instance: 0 })),
      )
      expect(first).not.toEqual(second)
      const state = yield* user.state
      expect(Opt.map(first, (message) => program.update(message)(state) === Tea.reject)).toEqual(Opt.some(true))
      expect(Opt.map(second, (message) => program.update(message)(state) === Tea.reject)).toEqual(Opt.some(false))
    })))

  // The close button tapped twice from the same frame: the first tap leaves the page, and the second is for a
  // visit that is over.
  test('a page asking to be left twice is left once', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* user.send(openAddProducts)
      const close = closeAddProducts(yield* user.viewModel)
      yield* user.send(() => close)
      const left = yield* user.state
      expect(left.own).toEqual({ maybePage: Opt.none() })
      expect(Opt.map(close, (message) => program.update(message)(left) === Tea.reject)).toEqual(Opt.some(true))
    })))
})

// A tap may arrive after the state its frame was drawn for: it does what the frame said, or nothing.
describe('Taps that arrive late', () => {
  const beforeMidnight = { maybeTime: Opt.some(DateTime.makeUnsafe('2026-12-24T23:59:40Z')) }

  /** The clock of the page that `path` names ticks, just after midnight. */
  const passMidnight = Effect.fnUntraced(function*(user: User, path: Parameters<typeof hearTime>[1]) {
    yield* TestClock.adjust(Duration.seconds(30))
    yield* hearTime(user, path)
  })

  const isRejected = (user: User, tap: Opt.Option<Message>) =>
    Effect.map(user.state, (state) => program.update(Opt.getOrThrow(tap))(state) === Tea.reject)

  // `24` names December 24 until midnight, then January 24.
  test('"Add" tapped as midnight changes the day the digits name adds nothing, and tapped again adds the day then shown', () =>
    rehearsed(
      Effect.fnUntraced(function*(user) {
        yield* perform(user, [openAddProducts, typeName('Milk')])
        yield* hearTime(user, 'AddProducts › clock')
        yield* hearOrder(user, 'DMY')
        yield* perform(user, [typeDigit('2'), typeDigit('4')])
        const before = yield* user.viewModel
        expect(daysNamed(before)[0]).toBe(day('2026-12-24'))
        yield* passMidnight(user, 'AddProducts › clock')
        expect(yield* isRejected(user, addProduct(before))).toBe(true)
        expect(daysNamed(yield* user.viewModel)[0]).toBe(day('2027-01-24'))
        yield* user.send(addProduct)
        expect(productAdded(yield* user.run(isAdd)).maybeExpirationDate).toEqual(Opt.some(day('2027-01-24')))
      }),
      beforeMidnight,
    ))

  test('"Save" tapped as midnight changes the day the digits name saves nothing, and tapped again saves the day then shown', () =>
    rehearsed(
      Effect.fnUntraced(function*(user) {
        yield* addMilk(user)
        yield* user.send(tapFirstProduct)
        yield* loadEditPage(user)
        yield* perform(user, [typeDigit('2'), typeDigit('4')])
        const before = yield* user.viewModel
        expect(daysNamed(before)[0]).toBe(day('2026-12-24'))
        yield* passMidnight(user, 'EditProduct › clock')
        expect(yield* isRejected(user, saveProduct(before))).toBe(true)
        expect(daysNamed(yield* user.viewModel)[0]).toBe(day('2027-01-24'))
        yield* user.send(saveProduct)
        expect(productSaved(yield* user.run(isSave)).product.maybeExpirationDate).toEqual(
          Opt.some(day('2027-01-24')),
        )
      }),
      beforeMidnight,
    ))

  // The time a product is created at moves with every tick: it is no reason to lose a tap.
  test('"Add" tapped as the clock ticks, the expiration shown still the same, adds the product', () =>
    rehearsed(
      Effect.fnUntraced(function*(user) {
        yield* perform(user, [openAddProducts, typeName('Milk')])
        yield* hearTime(user, 'AddProducts › clock')
        const before = yield* user.viewModel
        yield* passMidnight(user, 'AddProducts › clock')
        yield* user.send(() => addProduct(before))
        expect(nameOf(productAdded(yield* user.run(isAdd)))).toBe('Milk')
      }),
      beforeMidnight,
    ))

  // The last frame drawn before the second deletion ends still offers to put Milk back.
  test('"Undo" tapped on a deletion\'s snackbar as a later one\'s takes its place puts nothing back', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addSaltAndMilk(user)
      yield* perform(user, [selectFirstProduct, deleteSelected])
      yield* user.run(isDelete)
      yield* hearList(user, yield* storedNow)
      expect(yield* listedNames(user)).toEqual(Opt.some(['Salt']))
      yield* perform(user, [selectFirstProduct, deleteSelected])
      const undoMilk = undoDeletion(yield* user.viewModel)
      yield* user.run(isDelete)
      expect(yield* isRejected(user, undoMilk)).toBe(true)
      // The later deletion's own is taken.
      yield* user.send(undoDeletion)
      yield* user.runAll
      expect((yield* storedNow).map(({ maybeName }) => maybeName)).toEqual([Opt.some('Salt')])
    })))

  // Two fingers, or a tap as the menu opens: the page covers Home with its menu open.
  test('"Add products" tapped as the menu opens leaves no menu open on the way back', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const add = openAddProducts(yield* user.viewModel)
      yield* user.send(openMenu)
      yield* user.send(() => add)
      yield* back(user)
      expect(Opt.map(homeShown(yield* user.viewModel), ({ menu }) => menu._tag)).toEqual(Opt.some('Closed'))
    })))

  test('a product tapped as the menu opens leaves no menu open on the way back', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addMilk(user)
      const tap = tapFirstProduct(yield* user.viewModel)
      yield* user.send(openMenu)
      yield* user.send(() => tap)
      yield* back(user)
      expect(Opt.map(homeShown(yield* user.viewModel), ({ menu }) => menu._tag)).toEqual(Opt.some('Closed'))
    })))
})

// In UTC, it is already October 31 in New York at 20:30, and still October 29 in Tokyo at 08:30.
describe('Days, in a zone far from UTC', () => {
  const october30 = day('2026-10-30')

  const cases = [
    { zone: 'America/New_York', time: DateTime.makeUnsafe('2026-10-31T00:30:00Z') },
    { zone: 'Asia/Tokyo', time: DateTime.makeUnsafe('2026-10-29T23:30:00Z') },
  ]

  /** The statuses of Home's rows, once the list is shown. */
  const statuses = (viewModel: ViewModel) =>
    Opt.match(homeShown(viewModel), {
      onNone: () => [],
      onSome: ({ list }) =>
        list._tag === 'Available'
          ? list.rows.flatMap((row) => row._tag === 'Header' ? [] : [row._tag === 'Valid' ? row.status._tag : row._tag])
          : [],
    })

  for (const { zone, time } of cases) {
    test(`today is typed with its year and offered, and a product expiring today expires today, in ${zone}`, () =>
      rehearsed(
        Effect.fnUntraced(function*(user) {
          yield* perform(user, [openAddProducts, typeName('Milk')])
          yield* hearTime(user, 'AddProducts › clock')
          yield* hearOrder(user, 'DMY')
          yield* typeDay(user, october30)
          expect(daysNamed(yield* user.viewModel)).toEqual([october30])
          yield* user.send(addProduct)
          const milk = productAdded(yield* user.run(isAdd))
          yield* back(user)
          yield* hearList(user, [stored(1, milk)])
          yield* hearTime(user, 'Home › clock')
          expect(statuses(yield* user.viewModel)).toEqual(['ExpiringToday'])
        }),
        { zone, maybeTime: Opt.some(time) },
      ))
  }
})

describe('Subscriptions', () => {
  /** Whether every key of the state is the page's, by its name. */
  const listensTo = (state: State, page: ViewModel['page']['_tag']) =>
    listenedIn(state).every((key) => key.startsWith(`${page} › `))

  test('Home listens while it is shown', () => {
    expect(listenedIn(program.init.state).length).toBeGreaterThan(0)
    expect(listensTo(program.init.state, 'Home')).toBe(true)
  })

  // Home hears nothing under a page: a product added there reaches its list as the page leaves.
  test('while a page is shown over Home, the app listens to that page alone, and to Home again once it is left', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const listening = (page: ViewModel['page']['_tag']) => Effect.map(user.state, (state) => listensTo(state, page))
      yield* user.send(openAddProducts)
      expect(yield* listening('AddProducts')).toBe(true)
      yield* back(user)
      expect(yield* listening('Home')).toBe(true)
      yield* perform(user, openAbout)
      expect(yield* listening('About')).toBe(true)
      yield* back(user)
      expect(yield* listening('Home')).toBe(true)
      yield* addMilk(user)
      yield* user.send(tapFirstProduct)
      yield* loadEditPage(user)
      expect(yield* listening('EditProduct')).toBe(true)
      yield* back(user)
      expect(yield* listening('Home')).toBe(true)
    })))

  // A selection opens no page: the FAB and the menu give way to its actions. The list is as it was.
  test('Home keeps its state under a page, and listens to the same again once the page is left', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      yield* addMilk(user)
      const before = yield* user.viewModel
      const keys = listenedIn(yield* user.state)
      yield* user.send(openAddProducts)
      yield* back(user)
      expect(yield* user.viewModel).toEqual(before)
      expect(listenedIn(yield* user.state)).toEqual(keys)
    })))
})

describe('The back button', () => {
  /** Whether the root's view model gives a press of the back button: otherwise the platform leaves the app. */
  const takesBack = (user: User) => Effect.map(user.viewModel, ({ back }) => Opt.isSome(back))

  // The root takes it for the page shown: over Home always, and on Home while it says that it has something to close.
  test('a press is the app\'s only while a page is over Home, or Home has something to close', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const isTaken = takesBack(user)
      expect(yield* isTaken).toBe(false)
      yield* user.send(openMenu)
      expect(yield* isTaken).toBe(true)
      yield* back(user)
      expect(yield* isTaken).toBe(false)
      yield* perform(user, openAbout)
      expect(yield* isTaken).toBe(true)
      yield* back(user)
      expect(yield* isTaken).toBe(false)
      yield* user.send(openAddProducts)
      expect(yield* isTaken).toBe(true)
    })))

  test('a press while nothing takes it is rejected, and the view model gives none then', () => {
    expect(program.makeViewModel(program.init.state).back).toEqual(Opt.none())
    expect(program.update({ _tag: 'BackPressed' })(program.init.state)).toBe(Tea.reject)
  })

  test('back on Home closes the menu, or clears the selection, and then is the platform\'s', () =>
    rehearsed(Effect.fnUntraced(function*(user) {
      const isTaken = takesBack(user)
      yield* addMilk(user)
      yield* user.send(openMenu)
      yield* back(user)
      expect(Opt.map(homeShown(yield* user.viewModel), ({ menu }) => menu._tag)).toEqual(Opt.some('Closed'))
      expect(yield* isTaken).toBe(false)
      yield* user.send(selectFirstProduct)
      const viewModel = yield* user.viewModel
      expect(Opt.map(homeShown(viewModel), ({ menu, add }) => [menu._tag, add._tag])).toEqual(
        Opt.some(['Hidden', 'Hidden']),
      )
      expect(deletionShown(viewModel)).toEqual(Opt.some('Possible'))
      yield* back(user)
      const cleared = yield* user.viewModel
      expect(deletionShown(cleared)).toEqual(Opt.some('NothingSelected'))
      expect(Opt.map(homeShown(cleared), ({ menu, add }) => [menu._tag, add._tag])).toEqual(
        Opt.some(['Closed', 'Shown']),
      )
      expect(yield* isTaken).toBe(false)
    })))
})

describe('The view model of any state', () => {
  /** Whether the page shown is in the middle of a write, and holds the press. */
  const writes = ({ own, children: { Home, AddProducts, EditProduct } }: Whole) =>
    (Opt.isNone(own.maybePage) && Opt.exists(Home, ({ state }) => state.own.selection._tag === 'Deleting'))
    || Opt.exists(AddProducts, ({ state }) => state.own.phase._tag === 'Adding')
    || Opt.exists(EditProduct, ({ state }) => state.own.form._tag === 'Saving')

  const isScanning = ({ children: { AddProducts } }: Whole) =>
    Opt.exists(AddProducts, ({ state }) => state.own.phase._tag === 'Scanning')

  // The root's own message alone: each page's test checks the page's.
  test('gives the press of the back button that update accepts, wherever it does, and sent twice it acts once, but under the scanner, or not at all during a write', () => {
    fc.assert(fc.property(state, (before) => {
      expect(dispatchViolations(program.update, {
        state: before,
        held: Opt.toArray(program.makeViewModel(before).back),
        candidates: [{ _tag: 'BackPressed' }],
        // That the page holds the press then is its own test's to check.
        inert: (_, s) => writes(s),
        // The first press closes the scanner, and the second leaves its page.
        repeatable: (_, s) => isScanning(s),
      })).toEqual([])
    }))
  })

  // A function in a view model, made anew by each `makeViewModel`, would tell the two apart.
  test('is data: equal states, built apart, have equal view models', () => {
    fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(program.makeViewModel(one), program.makeViewModel(other))).toBe(true)
    }))
  })

  // Guards against the properties above passing on some cases only.
  test('the arbitrary state covers every page, a write on each that writes, the scanner, and Home with and without something to close', () => {
    const cases = new Set(
      fc.sample(state, 1_000).map((s) => {
        const { back, page } = program.makeViewModel(s)
        return [page._tag, back._tag, ...(writes(s) ? ['writing'] : []), ...(isScanning(s) ? ['scanning'] : [])]
          .join(' ')
      }),
    )
    expect([...cases]).toEqual(expect.arrayContaining([
      'Home None',
      'Home Some',
      'Home Some writing',
      'AddProducts Some',
      'AddProducts Some writing',
      'AddProducts Some scanning',
      'EditProduct Some',
      'EditProduct Some writing',
      'About Some',
    ]))
  })
})

// The rest of this file hears what each subscription would send. Here the app runs whole, as on the device: its
// subscriptions read the storage that its commands write, in real time.
describe('The app, running', () => {
  /** Home's list, once it shows the products named `names`, in this order. */
  const listing = (names: ReadonlyArray<string>) => (viewModel: ViewModel) =>
    Opt.filter(
      rowsOf(viewModel),
      (rows) => rows.length === names.length && rows.every(({ name }, index) => name === names[index]),
    )

  /** Adds Milk, never expiring, and closes the page once the fridge has gone. */
  const addMilk = Effect.fnUntraced(function*(driver: Driver<ViewModel, Message>) {
    yield* driver.send(openAddProducts)
    yield* driver.send(typeName('Milk'))
    yield* driver.send(addProduct)
    yield* driver.send(closeAddProducts)
  })

  test('a product added on its page is listed on Home as the storage reads it back', () =>
    driven(Effect.fnUntraced(function*(driver) {
      yield* addMilk(driver)
      expect(yield* driver.waitFor(listing(['Milk']))).toHaveLength(1)
    })))

  test('a product renamed on its page is listed on Home under its new name and its id', () =>
    driven(Effect.fnUntraced(function*(driver) {
      yield* addMilk(driver)
      const [before] = yield* driver.waitFor(listing(['Milk']))
      yield* driver.send(tapFirstProduct)
      yield* driver.send(typeEditedName('Oat milk'))
      yield* driver.send(saveProduct)
      const [after] = yield* driver.waitFor(listing(['Oat milk']))
      expect(after?.id).toBe(before?.id)
    })))

  // The setting alone changes the order in use: the key's press comes back from the storage.
  test('the order\'s key puts the next order in use, on the page and on the next one opened', () =>
    driven(Effect.fnUntraced(function*(driver) {
      yield* driver.send(openAddProducts)
      const first = yield* driver.waitFor(orderShown)
      yield* driver.send(nextOrder)
      const second = yield* driver.waitFor((viewModel) => Opt.filter(orderShown(viewModel), (order) => order !== first))
      expect(second).toBe(DateOrder.next(first))
      yield* driver.send(closeAddProducts)
      yield* driver.send(openAddProducts)
      expect(yield* driver.waitFor(orderShown)).toBe(second)
    })))
})
