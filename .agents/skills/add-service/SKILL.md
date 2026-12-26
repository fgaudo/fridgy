---
name: add-service
description: How to add a service of the infrastructure to Fridgy (a store on the storage, a fact of the platform, an external API), its adapters and its test, how an entrypoint and a test pick among alternative adapters, and how a database migration is added. Use when a program needs something from outside (storage, the platform, a library), when adding or changing an adapter, or when adding a database migration.
---

# Add a service

What a program needs from outside is in `src/infrastructure/`, and the program lists it as it is. The examples to copy
are `storage/date-order.ts` (a setting read over time and written), `barcode-camera/` (a fact of the platform) and
`product-lookup/` (an external API behind a cache).

## Which kind

- **A store** (`ProductStore`, `DateOrderStore`): a `Context.Service` with its `make` and its `layer` in one module,
  `src/infrastructure/storage/<store>.ts`, on `SqlClient`. It has one implementation: what changes from the phone to a
  test is the engine under it.
- **A service with alternatives** (the platform's `BarcodeCamera`, `Haptics`, `Keyboard`, `Links` and `TimeToAct`; the
  `ProductLookup`, which a test answers itself): a folder with the service and one adapter per backing.
- **What runs nothing** (a file of the build, a constant) is a module, not a service: the licenses
  (`#infrastructure/licenses/licenses.ts`), the version (`#package.json`).

A service is shaped for the programs that use it. When one needs it shaped otherwise, it gets a module of its own in the
infrastructure, written on the existing one.

```
src/infrastructure/<service>/
├─ <service>.ts                 the service: a Context.Service, its requests and errors
├─ <service>.<backing>.ts       an adapter: the layer that provides it, named after what backs it
└─ <service>.<backing>.test.ts  that adapter's test
```

## The service

```ts
export class BarcodeCamera extends Context.Service<BarcodeCamera, {
  readonly isAvailable: Effect.Effect<boolean>
  readonly barcodes: Source<string, never, BarcodeCameraError>
}>()('bb6cd6526e6fa91c') {}
```

- The key is hashed from the module's path: the typecheck rejects any other, and gives the one it expects.
- The type says how the data ends. One value, a one-off read included, is an `Effect<A, E>`. On-going observation is a
  `Source<A, Done, E>` (`#libs/source`), `Done` being `never` for one that never ends.
- Expected failures are typed errors (`Data.TaggedError`); a violated invariant is a defect.
- A program learns about writes from the storage's changes, never from what a write answers. A store takes a domain
  `Snapshot`, returns `UnvalidatedSnapshot`s, which the program validates with `Product.fromSnapshot`, and never reads
  domain fields. A write that touches several rows does so in one transaction (`ProductStore.deleteAll`).
- Document each member: what it does, when it fails, what observing it turns on (the camera).

The program reads the service in a command or a subscription, never in `update` or the view. When every program uses it
the same way, that use is written once in the service's module, and the programs take it: `dismiss` (`keyboard.ts`),
`vibrate` (`haptics.ts`), `openLink` (`links.ts`).

## The adapter

`<service>.<backing>.ts` exports `layer`, a thin wrapper on what backs it.

- What the stores share (the schema, the migrations, how a setting is read and written: `SettingStore`) is in
  `src/infrastructure/storage`. What a setting's text stands for is its store's own (`date-order.ts`).
- A library's stream becomes a `Source` with `Source.fromStream`, which keeps listening once the stream has ended.
- An external API's client is a module of its own, the only one that knows the API's shape, in the folder of the service
  it backs (`OpenFoodFacts`). The adapter wraps it, and also exports its layer without the client (`layerOnClient`), so
  that its test gives it a fake one.

## Where the adapter is provided

- A store: `src/app/layer.ts` merges it.
- An adapter: the layers leave it out, as they do the `SqlClient`'s engine and the `HttpClient`.
  `src/entrypoints/native.tsx` imports the adapter's own module, never one that would load the alternatives too, and
  `src/app/user.test_support.ts` gives its own. A missing choice fails the typecheck.

## The test

Each implementation's test checks it directly, with `checkOnFreshLayer` properties
(`#libs/testing/fresh-layer.test_support.ts`), over `#infrastructure/storage/sqlite.memory.test_support.ts`. What a test
needs beyond the service (reading back a write, a row no write of the app makes) comes from the storage's test support
(`products.test_support.ts`, `settings.test_support.ts`, `barcodes.test_support.ts`), never from the service. An adapter
of the platform, which `bun test` cannot load, is seen on the emulator (`docs/testing.md`); what it builds on that the
platform does not hold is tested apart, over a platform the test fakes (`bound`, in `back-button.test.ts`).

## Migrations

A migration that a release holds never changes: a phone has run it, and the migrator, which knows a migration by its
number, would not run it again. A fix of it is a new one. A migration written since the last release is changed in place
until the next: between two releases the schema has one new migration at most, and every change of the schema goes into
it.

- **Which are released**: those the last `v<version>` tag holds
  (`git show <tag>:src/infrastructure/storage/migrations.ts`). With no such tag, none is: the tags `1.0.x` are another
  codebase, whose database this app never read.
- **A device that ran a migration since changed** keeps its schema, and its queries fail. Clear its data
  (`adb shell pm clear net.gaudo.fridgy`), which deletes its products: on a phone, ask its owner before.
  `bun run storage-check` clears its own app before each run.

Table and column names come from `schema.ts`.
