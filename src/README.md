# Source map

An Elm-style app: one global state, a pure `update`, effects as commands and subscriptions, a pure view.
Rules and conventions are in [`AGENTS.md`](../AGENTS.md).

```
src/
├─ entrypoints/
│  ├─ native.tsx         how the app is started on Android: op-sqlite as the storage, the lookup on Open Food
│  │                     Facts through `fetch`, Android's back button, camera, vibrator, keyboard,
│  │                     links and time to take action, the program started here, not by a
│  │                     component, so that a recreated activity keeps the page shown, and drawn by React;
│  │                     the tests pick their own
│  ├─ storage-check.tsx  the storage's check on op-sqlite, an app of its own (`bun run storage-check`)
│  └─ crash/             the screen a crash leaves, with the cause's text (detail.ts) and a button that runs the
│                        program again
│
├─ domain/               the entities and their rules (`Product`): imports nothing but libs/
│
├─ app/                  the application (platform-agnostic)
│  ├─ program.ts         public: the root Program: Home, at most one page over it, there while it is shown, and
│  │                     the back button, told to the page shown
│  ├─ view.tsx           public: the root view: Home always, and the page over it, keyed by its name and
│  │                     its instance
│  ├─ layer.ts           public: the only layer of app/, the stores; needs a `SqlClient`
│  ├─ children/<child>/  a child Program (of the root: a page), of the same shape as the root, at any depth; of
│  │  │                  app/, it imports only its own folder, and the infrastructure's services
│  │  ├─ program.ts · view.tsx   its public API: the only modules its parent imports
│  │  ├─ <concern>.ts · .tsx   a module of a program, or of its view, split by concern (`add-products/`, `home/`),
│  │  │                        private to its folder
│  │  └─ children/<child>/     its own children (`add-products/children/fridge/`)
│  └─ programs/<program>/  a program two programs use, at any depth, of the same shape as a child and used like
│                          one (see "Visibility"): `snackbar/` (Material's snackbar, whose view model its
│                          parents draw: no view) and `expiration/` (the expiration date typed on a keypad, with the
│                          order its digits are read in, which `DateOrderStore` keeps)
│
├─ infrastructure/       what the programs need from outside, used as it is; adapters are `<service>.<backing>.ts`
│  ├─ storage/           the database's engine (op-sqlite on the phone, wa-sqlite in memory for the tests), its
│  │                     schema and migrations, what the stores need of an engine (`check.ts`), and the stores:
│  │                     `ProductStore` in `products.ts`, the list, its changes and the writes, each all or
│  │                     nothing; `DateOrderStore` in `date-order.ts`, the order of a date's digits, on how a
│  │                     setting is read and written, `SettingStore`; `BarcodeCache` in `barcodes.ts`, Open Food
│  │                     Facts' answers, cached
│  ├─ product-lookup/    the lookup of a scanned product: the cache's rules, on the client of Open Food Facts' API
│  │  └─ open-food-facts/    that client: how a code is normalized, asked for, decoded, and what category its
│  │                         tags give
│  ├─ licenses/          the licenses the About page shows, and the two files they are generated in
│  ├─ keyboard/          a platform's fact: putting the keyboard down
│  ├─ links/             a platform's fact: the opening of a link
│  ├─ haptics/           a platform's fact: the vibrations (`docs/haptics.md`)
│  ├─ time-to-act/       a platform's fact: how long the user asks a control that leaves by itself to stay, a
│  │                     snackbar with an action (Android's "Time to take action")
│  ├─ back-button/       the app's own native module, with the spec React Native's codegen reads (`Native*.ts`):
│  │                     the back button that Android's predictive back is told of, which the entrypoint binds to
│  │                     the root's view model
│  └─ barcode-camera/    the app's own native module, with its `Native*.ts` spec: the camera that reads barcodes
│
├─ libs/                 generic, reusable code: what the app adds to effect-tea's bridge to React (tea-react: the
│                        views' handlers, a control that takes a press or takes none, the memo of a child's view,
│                        the renderer that draws the app or a screen in its place, test support),
│                        sources, timers (a zoned clock, a one-shot timer), Material's motion tokens (material-motion), branded
│                        numbers,
│                        dates (a day of the calendar, with no zone; the orders of a date's digits, the days they
│                        name, the rules of typing them on a keypad), test helpers, …
│                        The rules of typing a date have one user, the date entry (`app/programs/expiration`), and
│                        stay here: they know only digits, an order, today and the days the caller allows
├─ material/             Material's components, and the app's own, each drawn once (`#material/…`): functions that
│                        draw one component from their arguments and its handlers, and know no view model; and the
│                        widgets that keep what a widget of the platform keeps (the `views` skill, "What is drawn
│                        once"): the buttons, the dock and the icon buttons, the extended FAB, the small top app bar,
│                        the snackbar, the outlined text field, the page of a form typed on a keypad, the empty state, the product's disc, the frame of a page
│                        that keeps clear of the keyboard, what takes a long press, and the preview of Android's back gesture over a page. The
│                        disc's ring, the preview's surface and scrim, and what reads the keyboard's inset are views
│                        of the app's own, on Android's side, each with the spec React Native's codegen reads
│                        (`*NativeComponent.ts`); the system's delay of a long press is read by a native module
│                        (`Native*.ts`)
├─ palette.generated.ts  the names of Material 3's color roles, whose values, per theme, are Android's resources;
│                        both written by `bun run update-palette`
└─ styles.ts             Material's tokens, which every view and component uses (`#styles`): the color roles, as
                         Android's resources of the theme in use, the type scale, shapes, elevation and the icons
```

The runtime of the Elm architecture is a library, an npm dependency:
[`@fgaudo/effect-tea`](https://github.com/fgaudo/effect-tea).

The text is drawn in the system's fonts: Android has a family for every script, and scales it with the user's font
size. The only fonts the app ships are two of icons, which `bun run update-icons` writes into the Android project's
assets, where React Native finds a family by its file's name. Material Symbols, whole (every icon: a view may name
any), is the app's: a view draws an icon by its name (`icon` in `styles.ts`), which the font turns into its glyph
through a ligature. Tabler's outline icons draw a product's category (`docs/product-category.md`), by codepoint, in
`material/category-icon.tsx`: Material Symbols has no cheese, milk, carrot or meat.

## Reading order

1. `app/program.ts` and `app/view.tsx` — what the app is.
2. `app/children/about/program.ts` — a page in one module: state, messages, `update`, a command, a subscription,
   `makeViewModel`.
3. `app/children/home/program.ts` and the modules beside it — a page split by concern, with a child, declared like
   the pages in the root.
4. `infrastructure/` — what a program needs from the outside world, which it asks as it is:
   `storage/products.ts`, the products' store, and `barcode-camera/`, a fact of the platform with an adapter of
   React Native's; `domain/` — the entities and their rules.
5. `entrypoints/native.tsx` — how everything is wired on the phone.

## Visibility

Dependencies point inwards: `domain/` imports only `libs/`; `infrastructure/` the domain and `libs/`; `material/`
only `libs/` and `styles.ts` (`#styles`); `app/` all of them; the entrypoints everything; `libs/` knows nothing of
the app. Within `app/`, visibility follows the role a file's name gives it. Biome's `noRestrictedImports` rule
(`biome.json`) enforces all of it, in a test as in any other file; a test may also import test-only code, the
adapters, and the test code of a child it reaches (`program.test_*.ts`):

- `styles.ts` is imported only by `app/`, `material/` and the entrypoints, and `material/` only by a program's `.tsx`
  and by the entrypoints: its `.ts` modules draw nothing;

- inside `app/`, imports go downwards only: a program uses its own children, never a parent or a sibling, and a
  child only through its `program.ts` and `view.tsx`, at every depth, never through the modules of its concerns; and the infrastructure's services, which it
  takes as they are;
- a program two programs use lives in the root's `programs/`, whatever their depth, and no other program has a
  `programs/`. Every program reaches one as it reaches a child, through the modules at its root, by
  `#app/programs/<program>/`;
- adapters (`<service>.<backing>.ts`) are imported only by the entrypoints, which pick among alternatives, and
  by tests: a program uses the services;
- from outside `app/`, only its root modules (`program.ts`, `view.tsx`, `layer.ts`);
- test-only code (`*.test_*.ts`, `@fgaudo/effect-tea/testing`) is imported only by tests, so it stays out of
  bundles; outside `app/` a relative import never climbs (in the entrypoints and scripts, at most `../../`):
  another module, or another part, is reached through its alias (`#app/…`, `#domain/…`, `#infrastructure/…`,
  `#libs/…`, `#styles`, `#material/…`, from the `imports` of `package.json`).
