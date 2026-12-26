# Source map

One global state, a pure `update`, effects as commands and subscriptions, a pure view. Rules and conventions are in
[`AGENTS.md`](../AGENTS.md).

```
src/
├─ entrypoints/
│  ├─ native.tsx         the app on Android: picks the adapters, starts the program (not from a component, so that a
│  │                     recreated activity keeps the page shown) and draws it by React
│  ├─ storage-check.tsx  the storage's check on op-sqlite, an app of its own (`bun run storage-check`)
│  └─ crash/             the screen a crash leaves: the cause's text, and a button that runs the program again
│
├─ domain/               the entities and their rules (`Product`)
│
├─ app/                  the application, platform-agnostic
│  ├─ program.ts         the root Program: Home, at most one page over it, and the back button, told to that page
│  ├─ view.tsx           the root view
│  ├─ layer.ts           the only layer of app/: the stores, on a `SqlClient`
│  ├─ children/<child>/  a page, a Program of the same shape as the root
│  │  ├─ program.ts · view.tsx   its public API: the only modules its parent imports
│  │  ├─ <concern>.ts · .tsx     a module of the program or of its view, private to the folder
│  │  └─ children/<child>/       its own children (`add-products/children/fridge/`)
│  └─ programs/<program>/  a program two programs use: `snackbar/` (no view: its parents draw its view model) and
│                          `expiration/` (the date typed on a keypad, and the order its digits are read in)
│
├─ infrastructure/       what the programs need from outside; adapters are `<service>.<backing>.ts`
│  ├─ storage/           the engine (op-sqlite on the phone, wa-sqlite in memory for the tests), the schema and the
│  │                     migrations, what the stores need of an engine (`check.ts`), and the stores: `ProductStore`
│  │                     (`products.ts`), `DateOrderStore` (`date-order.ts`) on `SettingStore` (`settings.ts`), and
│  │                     `BarcodeCache` (`barcodes.ts`), Open Food Facts' answers
│  ├─ product-lookup/    the lookup of a scanned product: the cache's rules, on the client of Open Food Facts
│  │  └─ open-food-facts/    that client, and what category a product's tags give
│  ├─ barcode-camera/    the camera that reads barcodes, a native module of the app
│  ├─ back-button/       the back button held by the app, a native module: the entrypoint binds it to the root
│  ├─ haptics/ · keyboard/ · links/   the vibrations (`docs/haptics.md`), putting the keyboard down, opening a link
│  ├─ time-to-act/       how long the user asks a control that leaves by itself to stay (Android's "Time to take action")
│  └─ licenses/          the licenses About shows, and the two files they are generated in
│
├─ libs/                 generic code: the bridge to React's additions (tea-react), sources, timers, Material's motion
│                        tokens (material-motion), branded numbers, strings, test helpers, and dates: a day with no zone,
│                        and the rules of typing one on a keypad, which know only digits, an order, today and the days
│                        the caller allows
├─ material/             Material's components and the app's own, each drawn once, and the widgets that keep what the
│                        platform's keep (the `views` skill, "What is drawn once"). `*NativeComponent.ts` and
│                        `Native*.ts` are the specs React Native's codegen reads, here as in infrastructure/
├─ palette.generated.ts  the names of Material's color roles, whose values are Android's resources
└─ styles.ts             Material's tokens (`#styles`): color roles, type scale, shapes, elevation, motion, icons
```

The text is drawn in the system's fonts. The app ships two fonts of icons, which `bun run update-icons` writes into the
Android project's assets, where React Native finds a family by its file's name. Material Symbols is the app's, whole: a
view draws an icon by its name. Tabler's outline icons draw a product's category, by codepoint
(`docs/product-category.md`, "The icons").

## Reading order

1. `app/program.ts` and `app/view.tsx`: what the app is.
2. `app/children/about/program.ts`: a page in one module.
3. `app/children/home/program.ts` and the modules beside it: a page split by concern, with a child.
4. `infrastructure/storage/products.ts`, a store, and `infrastructure/barcode-camera/`, a fact of the platform;
   `domain/`, the entities and their rules.
5. `entrypoints/native.tsx`: how everything is wired on the phone.

## Visibility

Dependencies point inwards. Biome's `noRestrictedImports` (`biome.json`) enforces what follows, in tests too:

- `libs/` knows nothing of the app. `domain/` imports only `libs/`; `infrastructure/`, the domain and `libs/`;
  `material/`, `libs/` and `#styles`; `app/`, all of them; the entrypoints, everything.
- `styles.ts` is imported only by `app/`, `material/` and the entrypoints, and `material/` only by a program's `.tsx`
  and the entrypoints.
- Inside `app/`, imports go downwards: a program uses its own children, never a parent or a sibling, and a child only
  through its `program.ts` and `view.tsx`.
- A program of the root's `programs/`, the only ones, is reached by `#app/programs/<program>/`, through the same two
  modules.
- From outside `app/`, only its root modules are imported (`program.ts`, `view.tsx`, `layer.ts`).
- Adapters are imported only by the entrypoints and by tests.
- Test-only code (`*.test_*.ts`, `fast-check`, `@fgaudo/effect-tea/testing`) is imported only by tests, which may also
  import that of a child they reach (`program.test_*.ts`).
- Outside `app/` a relative import never climbs (in the entrypoints and scripts, at most `../../`): another module, or
  another part, is reached through its alias.
