import { describe, expect, test } from 'bun:test'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Opt from 'effect/Option'
import * as References from 'effect/References'
import { check } from './check.ts'
import { DateOrderStore } from './date-order.ts'
import { ProductStore } from './products.ts'
import * as SqliteMemory from './sqlite.memory.test_support.ts'

/** The step the check failed at, on `engine`, or `None` when it passed. */
const failedStep = (engine: typeof SqliteMemory.layer, within: Duration.Input) =>
  Effect.runPromise(
    check(within).pipe(
      Effect.flip,
      Effect.map((failure) => failure.step),
      Effect.option,
      Effect.provide(Layer.mergeAll(ProductStore.layer, DateOrderStore.layer).pipe(Layer.provideMerge(engine))),
      Effect.provideService(References.MinimumLogLevel, 'Warn'),
    ),
  )

describe('check', () => {
  test('passes on an engine that tells the lists of every write, and refuses one it has no room for', async () => {
    expect(await failedStep(SqliteMemory.layer, '5 seconds')).toEqual(Opt.none())
  })

  test('fails at the first write when the engine tells no one of it', async () => {
    expect(await failedStep(SqliteMemory.layerSilent, '200 millis')).toEqual(Opt.some('the product added'))
  })
})
